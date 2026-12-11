/* The Satin catalog v1 (#407) through the real renderer: opting in, the wire checks, the checks of resolved values, a
   mixed surface, names, the session's locale, and the failures the contract names. */
import { Activity, StrictMode, Suspense, use, useLayoutEffect } from 'react';
import { renderToString } from 'react-dom/server';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { DataModel, signal } from '@a2ui/web_core';
import { ThemeProvider, createTheme } from '@satin-glass/react';
import { A2uiSurfaces, useA2ui, type A2uiReport, type A2uiSession, type OutboundEnvelope } from '../src';
import { BASIC_CATALOG_IDS, type AdditionalCatalog } from '../src/catalogs';
import { satinCatalogV1, SATIN_CATALOG_V1_ID } from '../src/satin';
import { recordProblem, RecordSchema } from '../src/satin/schema';
import { a11y, components, create, data, mount } from './helpers';
import { CURRENT, schemaFile, validator } from './schemas';

const S = { '@catalogId': SATIN_CATALOG_V1_ID };
const V1_BASIC = BASIC_CATALOG_IDS['1.0'], V09_BASIC = BASIC_CATALOG_IDS['0.9'];
const EUR = { kind: 'currency', currency: 'EUR' };

function session(opts: Parameters<typeof mount>[0] = {}, lang = 'en') {
  const reports: A2uiReport[] = [], out: OutboundEnvelope[] = [];
  const m = mount({ additionalCatalogs: [satinCatalogV1], onReport: (r) => reports.push(r), onOutbound: (e) => out.push(e), ...opts }, lang);
  const diagnostics = (code: string) => reports.filter((r) => r.kind === 'diagnostic' && r.code === code);
  const errors = () => reports.filter((r) => r.kind === 'error');
  const sentErrors = () => out.filter((e) => 'error' in e);
  return { ...m, reports, out, diagnostics, errors, sentErrors };
}
const root = (...children: string[]) => ({ id: 'root', component: 'Column', children });
const table = (extra: Record<string, unknown> = {}) => ({
  id: 't', component: 'Table', ...S, caption: 'Orders', rowKey: 'id', sortable: true,
  columns: [{ key: 'id', label: 'Order' }, { key: 'total', label: 'Total', format: EUR }],
  rows: [{ id: 'a', total: 30 }, { id: 'b', total: 10 }, { id: 'c', total: 20 }], ...extra,
});
const facts = (extra: Record<string, unknown> = {}) => ({ id: 'f', component: 'Facts', ...S, label: 'Booking', items: [{ label: 'Reference', value: 'AB12' }], ...extra });
const stat = (extra: Record<string, unknown> = {}) => ({ id: 'st', component: 'Stat', ...S, label: 'Revenue', value: 1200, format: { kind: 'number' }, ...extra });
const grid = (name: string | RegExp = 'Orders') => screen.getByRole('grid', { name });
const bodyRows = () => Array.from(grid().querySelectorAll('tbody tr')).map((tr) => Array.from(tr.children).map((c) => c.textContent));

describe('opting in', () => {
  it('advertises the catalog under 1.0 only, and only when added', () => {
    const v09 = { supportedCatalogIds: [V09_BASIC] };
    expect(mount().session().capabilities()).toEqual({ '1.0': { supportedCatalogIds: [V1_BASIC] }, 'v0.9.1': v09, 'v0.9': v09 });
    expect(session().session().capabilities()).toEqual({ '1.0': { supportedCatalogIds: [V1_BASIC, SATIN_CATALOG_V1_ID] }, 'v0.9.1': v09, 'v0.9': v09 });
    /* v1.0 not enabled: the catalog is neither registered nor advertised */
    const only09 = session({ versions: ['0.9'] });
    expect(only09.session().capabilities()).toEqual({ 'v0.9.1': v09, 'v0.9': v09 });
    expect(only09.session().processor.catalogs.map((c) => c.id)).toEqual([V09_BASIC]);
    /* the same catalog twice is registered once */
    expect(session({ additionalCatalogs: [satinCatalogV1, satinCatalogV1] }).session().processor.catalogs.map((c) => c.id)).toEqual([V1_BASIC, V09_BASIC, SATIN_CATALOG_V1_ID]);
  });

  it('without it, a Satin component is an unknown type, drawn as nothing', () => {
    const m = mount();
    m.feed(create('1.0'), components('1.0', [root('t'), table()]));
    expect(screen.queryByRole('grid')).toBeNull();
  });

  it('changing the catalogs starts a new session on commit; the session handle stays', () => {
    const m = session();
    const handle = m.session();
    m.feed(create('1.0'), components('1.0', [root('t'), table()]));
    expect(grid()).toBeTruthy();
    /* a new array with the same catalog: the same session */
    m.rerenderWith({ additionalCatalogs: [satinCatalogV1] });
    expect(grid()).toBeTruthy();
    m.rerenderWith({});
    expect(screen.queryByRole('grid')).toBeNull();
    expect(m.session()).toBe(handle);
    expect(handle.surfaces).toEqual([]);
    expect(handle.capabilities()['1.0'].supportedCatalogIds).toEqual([V1_BASIC]);
    m.rerenderWith({ additionalCatalogs: [satinCatalogV1] });
    m.feed(create('1.0'), components('1.0', [root('t'), table()]));
    expect(grid()).toBeTruthy();
  });
});

describe('a mixed surface', () => {
  it('draws a basic Column holding a Satin Table, Facts and Stat', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('title', 't', 'f', 'st'), { id: 'title', component: 'Text', text: 'This week' }, table(), facts(), stat()]));
    expect(screen.getByText('This week')).toBeTruthy();
    /* the table: its visible caption is its name; numbers in the format, aligned at the end */
    expect(screen.getByText('Orders')).toBeTruthy();
    expect(bodyRows()).toEqual([['a', '€30.00'], ['b', '€10.00'], ['c', '€20.00']]);
    expect(grid().querySelector('td')!.getAttribute('data-align')).toBe('end');
    /* the facts: a group named by its label, a copy button per value named by its term */
    const group = screen.getByRole('group', { name: 'Booking' });
    expect(within(group).getByText('AB12')).toBeTruthy();
    expect(within(group).getByRole('button', { name: 'Copy Reference' })).toBeTruthy();
    /* the stat */
    expect(m.container.querySelector('.sg-stat__value')!.textContent).toBe('1,200');
    expect(m.reports).toEqual([]);
    expect(m.out).toEqual([]);
  });

  it('runs a function call in a Satin component in the surface\'s default catalog; the published schemas take the same Table', () => {
    const t = table({ caption: { '@call': 'formatString', args: { value: 'Orders: ${/n}' } } }), payload = [root('t'), t];
    /* JSON Schema: the basic catalog is the surface's default (the common types' catalog.json), Satin at its own ID */
    const ajv = validator(schemaFile('catalogs/basic/catalog.json'));
    ajv.addSchema(structuredClone(satinCatalogV1.document));
    expect(ajv.getSchema(`${SATIN_CATALOG_V1_ID}#/components/Table`)!(t)).toBe(true);
    expect(ajv.getSchema(`${CURRENT}#/components/Column`)!(payload[0])).toBe(true);
    /* the processor */
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { n: 3 } }), components('1.0', payload));
    expect(grid('Orders: 3')).toBeTruthy();
    expect(m.errors()).toEqual([]);
  });
});

describe('checked on the wire', () => {
  const cases: [string, Record<string, unknown>][] = [
    ['a Table without a caption', table({ caption: undefined })],
    ['a Table without a rowKey', table({ rowKey: undefined })],
    ['a Table with a column key used twice', table({ columns: [{ key: 'id', label: 'A' }, { key: 'id', label: 'B' }] })],
    ['a Table with no columns', table({ columns: [] })],
    ['a Table with a cell that is an object', table({ rows: [{ id: 'a', total: { n: 1 } }] })],
    ['a Table with a field named with @', table({ rows: [{ id: 'a', '@path': '/x' }] })],
    ['a Table with a currency format without its currency', table({ columns: [{ key: 'id', label: 'A', format: { kind: 'currency' } }] })],
    ['a Table with a percent format without percentOf', table({ columns: [{ key: 'id', label: 'A', format: { kind: 'percent' } }] })],
    ['a Table with a time zone on a date', table({ columns: [{ key: 'id', label: 'A', format: { kind: 'date', timeZone: 'UTC' } }] })],
    ['a Table with checks', table({ '@checks': [{ condition: true, message: 'x' }] })],
    ['a Table with an action', table({ action: { event: { name: 'open' } } })],
    ['a Table with a style', table({ style: { color: 'red' } })],
    ['Facts without items', facts({ items: undefined })],
    ['Facts with a bound label in an item', facts({ items: [{ label: { '@path': '/l' }, value: 1 }] })],
    ['Facts with a value that is a list', facts({ items: [{ label: 'A', value: [1] }] })],
    ['a Stat without a format', stat({ format: undefined })],
    ['a Stat with a date format', stat({ format: { kind: 'date' } })],
    ['a Stat with a value written as a string', stat({ value: '1200' })],
    ['a Stat with an unknown deltaMeaning', stat({ delta: 1, deltaMeaning: 'up-is-good' })],
  ];
  it.each(cases)('refuses %s, and says so to the agent and the app', (_, component) => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root(component.id as string), component]));
    expect(m.container.querySelector('.sg-table, .sg-kv, .sg-stat')).toBeNull();
    expect(m.errors()).toHaveLength(1);
    expect(m.sentErrors()).toHaveLength(1);
    expect((m.sentErrors()[0] as { error: { code: string } }).error.code).toBe('VALIDATION_FAILED');
  });

  it('takes the @accessibility mixin, literal values, bindings and calls', () => {
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { rows: [{ id: 1, total: 5 }], items: [{ label: 'Paid', value: 0.25, format: { kind: 'percent', percentOf: 'fraction' } }], v: 3, d: -1 } }), components('1.0', [
      root('t', 'f', 'st'), table({ rows: { '@path': '/rows' }, ...a11y('1.0', 'Orders this week') }), facts({ label: undefined, items: { '@path': '/items' } }),
      stat({ value: { '@path': '/v' }, delta: { '@path': '/d' }, deltaFormat: { kind: 'percent', percentOf: 'whole' }, comparison: 'vs last week', deltaMeaning: 'increase-is-good' }),
    ]));
    expect(m.errors()).toEqual([]);
    expect(screen.getByRole('grid', { name: 'Orders this week' }).querySelectorAll('tbody tr')).toHaveLength(1);
    expect(screen.getByText('25%')).toBeTruthy();
    expect(m.container.querySelector('.sg-stat__delta')!.textContent).toContain('-1%');
  });
});

describe('checked when resolved', () => {
  it('a Table: missing shows skeleton rows, the wrong shape keeps the last good drawing (said once per shape), valid draws', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('t'), table({ rows: { '@path': '/rows' } })]));
    /* missing: Satin's loading state, under the caption and the headers */
    expect(grid().closest('.sg-table')!.getAttribute('aria-busy')).toBe('true');
    expect(grid().querySelectorAll('tbody tr[aria-hidden="true"]').length).toBeGreaterThan(0);
    /* the wrong shape with nothing drawn yet: still loading, and reported */
    m.feed(data('1.0', 'not a list', 's', '/rows'));
    expect(grid().closest('.sg-table')!.getAttribute('aria-busy')).toBe('true');
    expect(m.diagnostics('invalid-data')).toHaveLength(1);
    /* valid: drawn */
    m.feed(data('1.0', [{ id: 'a', total: 1 }, { id: 'b', total: 2 }], 's', '/rows'));
    expect(bodyRows()).toEqual([['a', '€1.00'], ['b', '€2.00']]);
    /* the wrong shape again (two rows with one key, then a total that is text): the last drawing stays; each shape is
       said once */
    m.feed(data('1.0', [{ id: 'a', total: 1 }, { id: 'a', total: 2 }], 's', '/rows'));
    m.feed(data('1.0', [{ id: 'a', total: 1 }, { id: 'a', total: 3 }], 's', '/rows'));
    m.feed(data('1.0', [{ id: 'a', total: 'one' }], 's', '/rows'));
    expect(bodyRows()).toEqual([['a', '€1.00'], ['b', '€2.00']]);
    const said = m.diagnostics('invalid-data').map((d) => (d as { message: string }).message);
    expect(said).toHaveLength(3);
    expect(said[1]).toMatch(/two rows have the "id" "a"/);
    expect(said[2]).toMatch(/row 1, column "total": a currency value must be a finite number/);
    expect(said.every((s) => s.includes("component 't'"))).toBe(true);
    /* valid again */
    m.feed(data('1.0', [{ id: 'c', total: 4 }], 's', '/rows'));
    expect(bodyRows()).toEqual([['c', '€4.00']]);
    /* missing again: loading */
    m.feed(data('1.0', null, 's', '/rows'));
    expect(grid().closest('.sg-table')!.getAttribute('aria-busy')).toBe('true');
  });

  it('a Stat: missing, then the wrong type, then valid', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('st'), stat({ value: { '@path': '/v' } })]));
    const box = () => m.container.querySelector('.sg-stat')!;
    expect(box().getAttribute('aria-busy')).toBe('true');
    expect(box().textContent).toContain('Revenue');
    m.feed(data('1.0', 'lots', 's', '/v'));
    expect(box().getAttribute('aria-busy')).toBe('true');
    expect(m.diagnostics('invalid-data')).toHaveLength(1);
    m.feed(data('1.0', 42, 's', '/v'));
    expect(box().getAttribute('aria-busy')).toBeNull();
    expect(box().querySelector('.sg-stat__value')!.textContent).toBe('42');
    m.feed(data('1.0', 'lots', 's', '/v'));
    expect(box().querySelector('.sg-stat__value')!.textContent).toBe('42');
    expect(m.diagnostics('invalid-data')).toHaveLength(2);
  });

  it('Facts: missing, then the wrong shape, then valid; a bound label not there yet is loading too', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('f'), facts({ label: { '@path': '/label' }, items: { '@path': '/items' } })]));
    expect(screen.getByText('Loading')).toBeTruthy();
    expect(m.container.querySelector('[aria-busy="true"]')).not.toBeNull();
    m.feed(data('1.0', { label: 'Order', items: [{ label: 'Total', value: 'x', format: { kind: 'currency', currency: 'EUR' } }] }));
    expect(m.diagnostics('invalid-data')).toHaveLength(1);
    expect(m.container.querySelector('.sg-kv')).toBeNull();
    m.feed(data('1.0', [{ label: 'Total', value: 12.5, format: { kind: 'currency', currency: 'EUR' } }, { label: 'Note', value: null }], 's', '/items'));
    const group = screen.getByRole('group', { name: 'Order' });
    expect(within(group).getByText('€12.50')).toBeTruthy();
    /* a missing value: Satin's empty value, with no copy button */
    expect(within(group).queryByRole('button', { name: 'Copy Note' })).toBeNull();
    m.feed(data('1.0', [{ label: 'Total', value: 1, format: { kind: 'clock' } }], 's', '/items'));
    expect(within(group).getByText('€12.50')).toBeTruthy();
    expect((m.diagnostics('invalid-data')[1] as { message: string }).message).toMatch(/format is not one this catalog defines/);
  });
});

describe('a bound row changed', () => {
  it('keeps the sort and the focus on the row with the same rowKey', () => {
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { rows: [{ id: 'a', total: 30 }, { id: 'b', total: 10 }, { id: 'c', total: 20 }] } }),
      components('1.0', [root('t'), table({ rows: { '@path': '/rows' } })]));
    /* sorted by total, ascending: b, c, a */
    act(() => { fireEvent.click(within(grid()).getByRole('button', { name: /Total/ })); });
    expect(bodyRows().map((r) => r[0])).toEqual(['b', 'c', 'a']);
    /* focus a cell of row b */
    const cellB = within(grid()).getByText('b');
    act(() => { cellB.focus(); });
    expect(document.activeElement).toBe(cellB);
    /* one row changes: b's total rises above a's; the order follows the sort, the focus stays on b */
    m.feed(data('1.0', 40, 's', '/rows/1/total'));
    expect(bodyRows()).toEqual([['c', '€20.00'], ['a', '€30.00'], ['b', '€40.00']]);
    expect(document.activeElement?.textContent).toBe('b');
    expect(document.activeElement?.closest('tr')?.textContent).toBe('b€40.00');
    expect(grid().querySelector('th[aria-sort="ascending"]')!.textContent).toContain('Total');
  });

  it('sorts by the raw values, a missing value last', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('t'), table({
      columns: [{ key: 'id', label: 'Order' }, { key: 'day', label: 'Day', format: { kind: 'date' } }],
      rows: [{ id: 'a', day: '2026-02-01' }, { id: 'b', day: null }, { id: 'c', day: '2025-12-31' }],
    })]));
    act(() => { fireEvent.click(within(grid()).getByRole('button', { name: /Day/ })); });
    expect(bodyRows().map((r) => r[0])).toEqual(['c', 'a', 'b']);
    act(() => { fireEvent.click(within(grid()).getByRole('button', { name: /Day/ })); });
    expect(bodyRows().map((r) => r[0])).toEqual(['a', 'c', 'b']);
  });
});

describe('long tables', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, total: i }));
  it('scrolls inside a fixed height past 50 rows', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('t'), table({ rows: rows(50) })]));
    expect((grid().closest('.sg-table') as HTMLElement).style.maxHeight).toBe('');
    m.feed(components('1.0', [table({ rows: rows(51) })]));
    expect((grid().closest('.sg-table') as HTMLElement).style.maxHeight).toBe('480px');
    expect(m.diagnostics('rows-cut')).toEqual([]);
  });

  it('draws the first 5,000 of more rows, says so in the session\'s words, and reports it once', () => {
    const m = session({ locale: 'ko' });
    m.feed(create('1.0'), components('1.0', [root('t'), table({ rows: rows(12000) })]));
    expect(screen.getByText('행 12,000개 중 5,000개 표시')).toBeTruthy();
    expect(grid().getAttribute('aria-rowcount')).toBe('5001');
    m.feed(components('1.0', [table({ rows: rows(12001), caption: 'Orders' })]));
    expect(m.diagnostics('rows-cut')).toHaveLength(1);
    const en = session();
    en.feed(create('1.0'), components('1.0', [root('t'), table({ rows: rows(5001) })]));
    expect(screen.getByText('Showing 5,000 of 5,001 rows')).toBeTruthy();
  });
});

describe('names', () => {
  it('a label that holds the caption as words names the table', () => {
    session().feed(create('1.0'), components('1.0', [root('t'), table(a11y('1.0', 'Orders this week'))]));
    expect(grid('Orders this week')).toBeTruthy();
  });

  it('a conflicting label: the caption still names the table, the label names the group around it, and it is reported', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('t', 'f', 'st'), table(a11y('1.0', 'Quarterly revenue')), facts(a11y('1.0', 'Trip')), stat(a11y('1.0', 'Income'))]));
    expect(grid('Orders')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Quarterly revenue' }).contains(grid())).toBe(true);
    expect(screen.getByRole('group', { name: 'Booking' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Trip' }).contains(screen.getByRole('group', { name: 'Booking' }))).toBe(true);
    expect(screen.getByRole('group', { name: 'Income' }).textContent).toContain('Revenue');
    expect(m.diagnostics('label-conflict').map((d) => (d as { componentId: string }).componentId).sort()).toEqual(['f', 'st', 't']);
    /* the focus targets keep names that hold their visible text: sort headers, copy buttons */
    expect(within(grid()).getByRole('button', { name: /^Total/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copy Reference' })).toBeTruthy();
  });

  it('a Stat or Facts with a label that holds the visible one is a group of that name', () => {
    session().feed(create('1.0'), components('1.0', [root('f', 'st'), facts(a11y('1.0', 'Booking details')), stat(a11y('1.0', 'Revenue this week'))]));
    expect(screen.getByRole('group', { name: 'Booking details' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Revenue this week' }).classList.contains('sg-stat')).toBe(true);
  });
});

describe('formats, in the session\'s locale', () => {
  const values = (locale: string, lang: string) => {
    const m = session({ locale }, lang);
    m.feed(create('1.0'), components('1.0', [root('f', 'st'), facts({ items: [
      { label: 'Amount', value: 1234.5, format: { kind: 'currency', currency: 'EUR' } },
      { label: 'Share', value: 12.5, format: { kind: 'percent', percentOf: 'whole' } },
      { label: 'Day', value: '2026-03-01', format: { kind: 'date' } },
      { label: 'At', value: '2026-03-01T12:00:00Z', format: { kind: 'datetime', timeZone: 'Asia/Seoul' } },
      { label: 'Code', value: 12345, format: { kind: 'text' } },
    ] }), stat({ value: 1000, delta: 25, deltaMeaning: 'increase-is-good' })]));
    const kv = Array.from(m.container.querySelectorAll('.sg-kv__value')).map((e) => e.textContent);
    const copy = Array.from(m.container.querySelectorAll('.sg-kv__copy')).map((e) => e.getAttribute('aria-label'));
    const said = m.container.querySelector('.sg-stat__delta .sg-visually-hidden')!.textContent!.trim();
    return { kv, copy, said, m };
  };
  const fmt = (locale: string) => ({
    amount: new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(1234.5),
    day: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(Date.UTC(2026, 2, 1)),
    at: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(Date.parse('2026-03-01T12:00:00Z')),
  });

  it('English in a Korean theme', () => {
    const { kv, copy, said } = values('en', 'ko');
    const f = fmt('en');
    expect(kv).toEqual([f.amount, '12.5%', f.day, f.at, '12345']);
    expect(copy[0]).toBe('Copy Amount');
    expect(said).toBe('Up');
  });

  it('Korean in an English theme', () => {
    const { kv, copy, said } = values('ko', 'en');
    const f = fmt('ko');
    expect(kv).toEqual([f.amount, '12.5%', f.day, f.at, '12345']);
    expect(copy[0]).toBe('Amount 복사');
    expect(said).toBe('증가');
  });

  it('a placeholder before the name arrives says Loading in the session\'s language', () => {
    const m = session({ locale: 'ko' }, 'en');
    m.feed(create('1.0'), components('1.0', [root('st'), stat({ label: { '@path': '/l' } })]));
    const word = screen.getByText('불러오는 중');
    expect(word.getAttribute('lang')).toBe('ko');
    expect(word.closest('[aria-busy="true"]')).not.toBeNull();
  });
});

describe('a Stat\'s change', () => {
  const tone = (extra: Record<string, unknown>) => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('st'), stat(extra)]));
    const d = m.container.querySelector('.sg-stat__delta')!;
    return { good: d.getAttribute('data-good'), text: d.textContent, arrow: d.querySelector('path')!.getAttribute('d') };
  };
  it('is neutral by default: a rise is not shown as good', () => {
    const t = tone({ delta: 5 });
    expect(t.good).toBe('neutral');
    expect(t.text).toBe('Up +5');
  });
  it('takes its direction from the raw change, and its meaning from the agent', () => {
    expect(tone({ delta: 5, deltaMeaning: 'increase-is-good' }).good).toBe('good');
    expect(tone({ delta: 5, deltaMeaning: 'decrease-is-good' }).good).toBe('bad');
    expect(tone({ delta: -5, deltaMeaning: 'decrease-is-good' })).toMatchObject({ good: 'good', text: 'Down -5' });
    expect(tone({ delta: 0, deltaMeaning: 'increase-is-good' })).toMatchObject({ good: 'neutral', text: 'No change 0' });
    /* written in its own format, the direction still from the number */
    expect(tone({ delta: -0.004, deltaFormat: { kind: 'percent', percentOf: 'fraction' } }).text).toBe('Down -0.4%');
  });
});

describe('failures', () => {
  it('an invalid Satin component leaves its batch unapplied, sends the error and reports it', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('note', 't'), { id: 'note', component: 'Text', text: 'Sibling' }, table({ rowKey: 7 })]));
    expect(screen.queryByText('Sibling')).toBeNull();
    expect(m.container.querySelector('.sg-table')).toBeNull();
    expect(m.errors()).toHaveLength(1);
    expect(m.sentErrors()).toHaveLength(1);
    expect(JSON.stringify(m.sentErrors()[0])).toContain("'Table' (t)");
    /* what was drawn before stays */
    m.feed(components('1.0', [root('note'), { id: 'note', component: 'Text', text: 'Before' }]));
    m.feed(components('1.0', [root('note', 't'), { id: 'note', component: 'Text', text: 'After' }, table({ columns: [] })]));
    expect(screen.getByText('Before')).toBeTruthy();
    expect(screen.queryByText('After')).toBeNull();
  });

  it('a v0.9.1 surface cannot draw a Satin Table through @catalogId', () => {
    const m = session();
    m.feed(create('0.9'), components('0.9', [{ id: 'root', component: 'Column', children: ['t'] }, table()]));
    expect(m.container.querySelector('[data-a2ui-surface="s"]')).not.toBeNull();
    expect(screen.queryByRole('grid')).toBeNull();
    expect(m.container.querySelector('.sg-table')).toBeNull();
  });

  it('creating a v0.9.1 surface with the v1 ID fails', () => {
    const m = session();
    m.feed({ version: 'v0.9', createSurface: { surfaceId: 'old', catalogId: SATIN_CATALOG_V1_ID } });
    expect(m.session().surfaces).toEqual([]);
    expect(m.errors()).toHaveLength(1);
    expect(JSON.stringify(m.errors()[0])).toMatch(/specification version/);
  });

  it('a v1.0 surface may take the Satin catalog as its default', () => {
    const m = session();
    m.feed({ version: '1.0', createSurface: { surfaceId: 's', catalogId: SATIN_CATALOG_V1_ID, components: [{ ...table(), id: 'root', '@catalogId': undefined }] } });
    expect(grid()).toBeTruthy();
  });
});

describe('the session and its processor', () => {
  /* what capabilities() says and what the processor holds, seen from a layout effect of the app's (after the session's)
     and of a child's (before it) */
  const holds = (s: A2uiSession) => [s.capabilities()['1.0']?.supportedCatalogIds.includes(SATIN_CATALOG_V1_ID), s.processor.catalogs.some((c) => c.id === SATIN_CATALOG_V1_ID)];
  it('a change of catalogs: capabilities() never says more than the processor holds, and a message fed at once is drawn', () => {
    const seen: [string, ...(boolean | undefined)[]][] = [];
    const reports: A2uiReport[] = [];
    let fed = false;
    function Child({ a2ui }: { a2ui: A2uiSession }) {
      useLayoutEffect(() => { seen.push(['child', ...holds(a2ui)]); });
      return null;
    }
    function App({ extra }: { extra: AdditionalCatalog[] }) {
      const a2ui = useA2ui({ additionalCatalogs: extra, onReport: (r) => reports.push(r), onOutbound: () => {} });
      useLayoutEffect(() => {
        seen.push(['app', ...holds(a2ui)]);
        /* the app hears that the renderer now takes the catalog, and feeds a message that uses it */
        if (!fed && a2ui.capabilities()['1.0'].supportedCatalogIds.includes(SATIN_CATALOG_V1_ID)) { fed = true; a2ui.process([create('1.0'), components('1.0', [root('t'), table()])]); }
      });
      return <><Child a2ui={a2ui} /><A2uiSurfaces a2ui={a2ui} /></>;
    }
    const r = render(<ThemeProvider theme={createTheme({ locale: 'en' })}><App extra={[]} /></ThemeProvider>);
    r.rerender(<ThemeProvider theme={createTheme({ locale: 'en' })}><App extra={[satinCatalogV1]} /></ThemeProvider>);
    expect(seen.every(([, advertised, held]) => advertised === held)).toBe(true);
    expect(seen.some(([who, advertised]) => who === 'app' && advertised)).toBe(true);
    expect(fed).toBe(true);
    expect(grid()).toBeTruthy();
    expect(reports).toEqual([]);
  });

  it('a session is its versions and its catalogs\' versions and IDs: the same ID for another version is another session', () => {
    const m = session({ additionalCatalogs: [{ ...satinCatalogV1, version: '0.9' }] });
    /* declared for v0.9.1, but made for v1.0: left out, and reported */
    expect(m.session().capabilities()['v0.9.1'].supportedCatalogIds).toEqual([V09_BASIC]);
    expect(m.diagnostics('refused-catalog')).toHaveLength(1);
    m.rerenderWith({ additionalCatalogs: [satinCatalogV1], onReport: () => {} });
    expect(m.session().capabilities()['1.0'].supportedCatalogIds).toEqual([V1_BASIC, SATIN_CATALOG_V1_ID]);
    expect(m.session().processor.catalogs.map((c) => c.id)).toContain(SATIN_CATALOG_V1_ID);
  });

  it('a catalog whose create() makes another ID than it declares, or throws, is left out and reported', () => {
    const other: AdditionalCatalog = { ...satinCatalogV1, id: 'https://example.com/other/catalog.json' };
    const broken: AdditionalCatalog = { ...satinCatalogV1, id: 'https://example.com/broken/catalog.json', create: () => { throw new Error('no'); } };
    const m = session({ additionalCatalogs: [other, broken, satinCatalogV1] });
    expect(m.session().capabilities()['1.0'].supportedCatalogIds).toEqual([V1_BASIC, SATIN_CATALOG_V1_ID]);
    expect(m.session().processor.catalogs.map((c) => c.id)).toEqual([V1_BASIC, V09_BASIC, SATIN_CATALOG_V1_ID]);
    const said = m.diagnostics('refused-catalog').map((d) => (d as { message: string }).message);
    expect(said).toHaveLength(2);
    expect(said[0]).toContain('https://example.com/other/catalog.json');
    expect(said[1]).toMatch(/threw \(no\)/);
  });
});

describe('a bound list', () => {
  it('in a template, bound by a relative path: a write inside a row is drawn', () => {
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { groups: [{ name: 'A', rows: [{ id: 'a', total: 1 }, { id: 'b', total: 2 }] }] } }), components('1.0', [
      { id: 'root', component: 'Column', children: { path: '/groups', componentId: 't' } },
      table({ rows: { '@path': 'rows' } }),
    ]));
    expect(bodyRows()).toEqual([['a', '€1.00'], ['b', '€2.00']]);
    m.feed(data('1.0', 5, 's', '/groups/0/rows/1/total'));
    expect(bodyRows()).toEqual([['a', '€1.00'], ['b', '€5.00']]);
    m.feed(data('1.0', { id: 'c', total: 3 }, 's', '/groups/0/rows/2'));
    expect(bodyRows()).toEqual([['a', '€1.00'], ['b', '€5.00'], ['c', '€3.00']]);
    expect(m.reports).toEqual([]);
  });

  it('a write between the render and the subscription is not lost', () => {
    /* only this package subscribes to the data model by path (web_core reads its signals): the write lands as the
       table subscribes, after it has read the list */
    const subscribe = DataModel.prototype.subscribe;
    let once = true;
    const spy = vi.spyOn(DataModel.prototype, 'subscribe').mockImplementation(function (this: DataModel, path, on) {
      if (once && path === '/rows') { once = false; this.set('/rows/1/total', 99); }
      return subscribe.call(this, path, on as never) as never;
    });
    try {
      const m = session();
      m.feed(create('1.0', 's', { dataModel: { rows: [{ id: 'a', total: 1 }, { id: 'b', total: 2 }] } }), components('1.0', [root('t'), table({ rows: { '@path': '/rows' } })]));
      expect(once).toBe(false);
      expect(bodyRows()).toEqual([['a', '€1.00'], ['b', '€99.00']]);
    } finally { spy.mockRestore(); }
  });
});

describe('a Stat\'s meaning, changed on the same Stat', () => {
  it('good, neutral, good: the colour follows; the arrow and the words follow the direction', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('st'), stat({ delta: 5, deltaMeaning: 'increase-is-good' })]));
    const box = m.container.querySelector('.sg-stat')!;
    const good = () => m.container.querySelector('.sg-stat__delta')!.getAttribute('data-good');
    expect(good()).toBe('good');
    m.feed(components('1.0', [stat({ delta: 5 })]));
    expect(good()).toBe('neutral');
    m.feed(components('1.0', [stat({ delta: 5, deltaMeaning: 'increase-is-good' })]));
    expect(good()).toBe('good');
    m.feed(components('1.0', [stat({ delta: 5, deltaMeaning: 'neutral' })]));
    expect(good()).toBe('neutral');
    m.feed(components('1.0', [stat({ delta: 5, deltaMeaning: 'decrease-is-good' })]));
    expect(good()).toBe('bad');
    expect(m.container.querySelector('.sg-stat')).toBe(box);
  });

  it('reads its direction words in the session\'s language', () => {
    const m = session({ locale: 'ko' }, 'en');
    m.feed(create('1.0'), components('1.0', [root('st'), stat({ delta: -2 })]));
    const word = m.container.querySelector('.sg-stat__delta .sg-visually-hidden [lang]')!;
    expect([word.getAttribute('lang'), word.textContent]).toEqual(['ko', '감소']);
  });
});

describe('descriptions', () => {
  it('a Table\'s description describes its grid', () => {
    session().feed(create('1.0'), components('1.0', [root('t'), table({ '@accessibility': { description: 'Paid orders only' } })]));
    expect(screen.getByRole('grid', { name: 'Orders', description: 'Paid orders only' })).toBeTruthy();
  });

  it('Facts with only a description are a group that it describes', () => {
    session().feed(create('1.0'), components('1.0', [root('f'), facts({ label: undefined, '@accessibility': { description: 'From the booking' } })]));
    expect(screen.getByRole('group', { description: 'From the booking' }).querySelector('.sg-kv')).not.toBeNull();
  });

  it('so is a Stat', () => {
    session().feed(create('1.0'), components('1.0', [root('st'), stat({ '@accessibility': { description: 'Before refunds' } })]));
    expect(screen.getByRole('group', { name: '', description: 'Before refunds' }).classList.contains('sg-stat')).toBe(true);
  });
});

describe('dates, times and currencies', () => {
  const day = (y: number, m: number, d: number) => { const t = new Date(0); t.setUTCFullYear(y, m - 1, d); return t.getTime(); };
  const kv = (m: ReturnType<typeof session>) => Array.from(m.container.querySelectorAll('.sg-kv__value')).map((e) => e.textContent);

  it('a day or an instant that does not exist is refused, not moved on', () => {
    for (const [value, kind] of [['2026-02-30', 'date'], ['2026-02-30T12:00:00Z', 'datetime'], ['2026-13-01', 'date'], ['2026-03-01T24:00:00Z', 'datetime'], ['2026-03-01T12:60:00Z', 'datetime'], ['2026-03-01T12:00:00+24:00', 'datetime'], ['2025-02-29', 'date']]) {
      const m = session();
      m.feed(create('1.0'), components('1.0', [root('f'), facts({ items: [{ label: 'When', value, format: { kind } }] })]));
      expect(m.container.querySelector('.sg-kv'), value).toBeNull();
      expect(m.diagnostics('invalid-data'), value).toHaveLength(1);
      m.unmount();
    }
    const leap = session();
    leap.feed(create('1.0'), components('1.0', [root('f'), facts({ items: [{ label: 'When', value: '2024-02-29', format: { kind: 'date' } }] })]));
    expect(kv(leap)).toEqual([new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(day(2024, 2, 29))]);
  });

  it('keeps a year below 100 as written', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('f'), facts({ items: [
      { label: 'Day', value: '0099-01-01', format: { kind: 'date' } },
      { label: 'At', value: '0099-01-01T00:00:00Z', format: { kind: 'datetime', timeZone: 'UTC' } },
    ] })]));
    expect(m.reports).toEqual([]);
    expect(kv(m)).toEqual([
      new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(day(99, 1, 1)),
      new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(day(99, 1, 1)),
    ]);
    expect(kv(m)[0]).not.toContain('1999');
  });

  it('sorts instants by their time, whatever their offsets', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('t'), table({
      columns: [{ key: 'id', label: 'Order' }, { key: 'at', label: 'At', format: { kind: 'datetime', timeZone: 'UTC' } }],
      rows: [{ id: 'a', at: '2026-03-01T12:00:00+09:00' }, { id: 'b', at: '2026-03-01T05:00:00Z' }, { id: 'c', at: '2026-03-01T04:00:00.5+00:00' }],
    })]));
    act(() => { fireEvent.click(within(grid()).getByRole('button', { name: /At/ })); });
    expect(bodyRows().map((r) => r[0])).toEqual(['a', 'c', 'b']);
  });

  it('a datetime is shown in its format\'s time zone, else the session\'s, else the device\'s', () => {
    const at = '2026-03-01T12:00:00Z', t = Date.parse(at);
    const shown = (zone?: string) => new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', ...(zone ? { timeZone: zone } : {}) }).format(t);
    const items = [{ label: 'Own', value: at, format: { kind: 'datetime', timeZone: 'Europe/Lisbon' } }, { label: 'Session', value: at, format: { kind: 'datetime' } }];
    const seoul = session({ timeZone: 'Asia/Seoul' });
    seoul.feed(create('1.0'), components('1.0', [root('f'), facts({ items })]));
    expect(kv(seoul)).toEqual([shown('Europe/Lisbon'), shown('Asia/Seoul')]);
    const device = session();
    device.feed(create('1.0'), components('1.0', [root('f'), facts({ items })]));
    expect(kv(device)).toEqual([shown('Europe/Lisbon'), shown()]);
  });

  it('a currency is three capital letters: refused on the wire otherwise, and when bound', () => {
    const lower = session();
    lower.feed(create('1.0'), components('1.0', [root('f'), facts({ items: [{ label: 'A', value: 1, format: { kind: 'currency', currency: 'eur' } }] })]));
    expect(lower.sentErrors()).toHaveLength(1);
    const bound = session();
    bound.feed(create('1.0', 's', { dataModel: { items: [{ label: 'A', value: 1, format: { kind: 'currency', currency: 'EURO' } }] } }), components('1.0', [root('f'), facts({ items: { '@path': '/items' } })]));
    expect(bound.diagnostics('invalid-data')).toHaveLength(1);
    expect(bound.container.querySelector('.sg-kv')).toBeNull();
    /* the pattern, not a list of codes: a code the engine does not know is written as the code */
    const unknown = session();
    unknown.feed(create('1.0'), components('1.0', [root('f'), facts({ items: [{ label: 'A', value: 1, format: { kind: 'currency', currency: 'ZZZ' } }] })]));
    expect(unknown.reports).toEqual([]);
    expect(kv(unknown)[0]).toBe(new Intl.NumberFormat('en', { style: 'currency', currency: 'ZZZ' }).format(1));
  });
});

describe('resolved data, checked as the wire is', () => {
  it('a missing cell is drawn empty (not a dash), sorts last, and is read from the row\'s own fields only', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('t'), table({
      columns: [{ key: 'id', label: 'Order' }, { key: 'constructor', label: 'Maker' }, { key: 'total', label: 'Total', format: EUR }],
      rows: [{ id: 'a', total: 2 }, { id: 'b', constructor: 'Acme', total: null }, { id: 'c', total: 1 }],
    })]));
    expect(m.reports).toEqual([]);
    expect(bodyRows()).toEqual([['a', '', '€2.00'], ['b', 'Acme', ''], ['c', '', '€1.00']]);
    expect(grid().querySelector('.sg-table__none')).toBeNull();
    act(() => { fireEvent.click(within(grid()).getByRole('button', { name: /Total/ })); });
    expect(bodyRows().map((r) => r[0])).toEqual(['c', 'a', 'b']);
    act(() => { fireEvent.click(within(grid()).getByRole('button', { name: /Total/ })); });
    expect(bodyRows().map((r) => r[0])).toEqual(['a', 'c', 'b']);
  });

  it('a bound fact without its value, or with a key the wire does not take, is of another shape', () => {
    for (const item of [{ label: 'Paid' }, { label: 'Paid', value: 1, note: 'x' }, { label: 'Paid', value: { n: 1 } }]) {
      const m = session();
      m.feed(create('1.0', 's', { dataModel: { items: [item] } }), components('1.0', [root('f'), facts({ items: { '@path': '/items' } })]));
      expect(m.container.querySelector('.sg-kv'), JSON.stringify(item)).toBeNull();
      expect(m.diagnostics('invalid-data'), JSON.stringify(item)).toHaveLength(1);
      m.unmount();
    }
  });

  it('a bound row with an object in a field it does not show, or a field named with @, is of another shape', () => {
    for (const row of [{ id: 'a', total: 1, extra: { n: 1 } }, { id: 'a', total: 1, '@path': '/x' }, { id: 'a', total: 1, tags: ['x'] }]) {
      const m = session();
      m.feed(create('1.0', 's', { dataModel: { rows: [row] } }), components('1.0', [root('t'), table({ rows: { '@path': '/rows' } })]));
      expect(grid().closest('.sg-table')!.getAttribute('aria-busy'), JSON.stringify(row)).toBe('true');
      expect(m.diagnostics('invalid-data'), JSON.stringify(row)).toHaveLength(1);
      m.unmount();
    }
  });

  it('reports a failure once by its field and kind, whatever the values', () => {
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { rows: [{ id: 'a', total: 1 }] } }), components('1.0', [root('t'), table({ rows: { '@path': '/rows' } })]));
    m.feed(data('1.0', 'one', 's', '/rows/0/total'));
    m.feed(data('1.0', 'two', 's', '/rows/0/total'));
    m.feed(data('1.0', 'three', 's', '/rows/0/total'));
    expect(m.diagnostics('invalid-data')).toHaveLength(1);
    expect(bodyRows()).toEqual([['a', '€1.00']]);
    /* another field, or another kind of failure, is said again */
    m.feed(data('1.0', [{ id: 'a', total: 1 }, { id: 'a', total: 2 }], 's', '/rows'));
    expect(m.diagnostics('invalid-data')).toHaveLength(2);
  });
});

describe('the session\'s lifecycle', () => {
  it('a refused catalog is reported once, after its processor is the session\'s: a message fed from the report is drawn', () => {
    const bad: AdditionalCatalog = { ...satinCatalogV1, id: 'https://example.com/other/catalog.json' };
    const box: { a2ui?: A2uiSession } = {};
    let refusals = 0, n = 0;
    function App({ extra }: { extra: AdditionalCatalog[] }) {
      const a2ui = useA2ui({
        additionalCatalogs: extra, onOutbound: () => {},
        onReport: (r) => {
          if (r.kind !== 'diagnostic' || r.code !== 'refused-catalog') return;
          refusals++; n++;
          /* the app answers at once with a surface of its own */
          box.a2ui!.process([create('1.0', `s${n}`), components('1.0', [{ id: 'root', component: 'Text', text: `Recovered ${n}` }], `s${n}`)]);
        },
      });
      box.a2ui = a2ui;
      return <A2uiSurfaces a2ui={a2ui} />;
    }
    const tree = (extra: AdditionalCatalog[]) => <StrictMode><ThemeProvider theme={createTheme({ locale: 'en' })}><App extra={extra} /></ThemeProvider></StrictMode>;
    /* on mount: told once, under StrictMode too, and not during the render */
    const r = render(tree([bad]));
    expect(refusals).toBe(1);
    expect(screen.getByText('Recovered 1')).toBeTruthy();
    /* on a swap: told after the new processor is in place, so the message reaches it and stays */
    r.rerender(tree([bad, satinCatalogV1]));
    expect(refusals).toBe(2);
    expect(screen.getByText('Recovered 2')).toBeTruthy();
    expect(screen.queryByText('Recovered 1')).toBeNull();
  });

  /* StrictMode sets every effect up, takes them down and sets them up again; a message first fed on the second
     setup, from a layout effect after the session's or a child's (which runs before it), is kept */
  it.each(['app', 'child'])('keeps a message fed from the second layout-effect setup under StrictMode, and sends its reply (%s)', async (who) => {
    const reports: A2uiReport[] = [], sent: OutboundEnvelope[] = [];
    let setups = 0;
    /* the second envelope is one the agent got wrong: the processor's error goes back to the agent at once */
    const feed = (a2ui: A2uiSession) => { if (++setups === 2) a2ui.process([create('1.0'), components('1.0', [{ id: 'root', component: 'Text', text: 'Second setup' }]), components('1.0', [{ id: 'bad', component: 'Text' }])]); };
    function Child({ a2ui }: { a2ui: A2uiSession }) { useLayoutEffect(() => { feed(a2ui); }, [a2ui]); return null; }
    function App() {
      const a2ui = useA2ui({ onReport: (r) => reports.push(r), onOutbound: (e) => sent.push(e) });
      useLayoutEffect(() => { if (who === 'app') feed(a2ui); }, [a2ui]);
      return <>{who === 'child' && <Child a2ui={a2ui} />}<A2uiSurfaces a2ui={a2ui} /></>;
    }
    render(<StrictMode><ThemeProvider><App /></ThemeProvider></StrictMode>);
    await act(async () => { await new Promise((res) => setTimeout(res, 20)); });   // past the tick a real unmount would wait
    expect(setups).toBe(2);
    expect(screen.getByText('Second setup')).toBeTruthy();
    expect(reports.filter((r) => r.kind !== 'error')).toEqual([]);
    expect(sent.filter((e) => 'error' in e)).toHaveLength(1);
  });

  it('after a real unmount, what is fed in the same tick is applied in order, sends nothing, is counted by envelope, refused ones too, and is discarded with the session; reset() is refused; the processor is let go even if the report throws', () => {
    const reports: A2uiReport[] = [], sent: OutboundEnvelope[] = [];
    const box: { a2ui?: A2uiSession } = {};
    function App() {
      const a2ui = useA2ui({ onOutbound: (e) => sent.push(e), onReport: (r) => { reports.push(r); if (r.kind === 'input' && /discarded/.test(r.message)) throw new Error('app'); } });
      box.a2ui = a2ui;
      return <A2uiSurfaces a2ui={a2ui} />;
    }
    vi.useFakeTimers();
    try {
      const r = render(<StrictMode><ThemeProvider><App /></ThemeProvider></StrictMode>);
      act(() => { box.a2ui!.process([create('1.0'), components('1.0', [{ id: 'root', component: 'Text', text: 'Before' }])]); });
      const a2ui = box.a2ui!, proc = a2ui.processor, dispose = vi.spyOn(proc, 'dispose');
      r.unmount();
      /* a batch of two, one envelope, an empty batch, one the agent got wrong (its error would go to the agent), and a
         batch of two the check refuses */
      a2ui.process([create('1.0', 'late'), components('1.0', [{ id: 'root', component: 'Text', text: 'One' }], 'late')]);
      a2ui.process(components('1.0', [{ id: 'root', component: 'Text', text: 'Two' }], 'late'));
      a2ui.process([]);
      a2ui.process([components('1.0', [{ id: 'bad', component: 'Text' }], 'late')]);
      a2ui.process([null, {}]);
      a2ui.reset();
      expect(a2ui.processor).toBe(proc);
      /* applied in order before the end tick, and nothing sent */
      expect(proc.model.surfacesMap.get('late')?.componentsModel.get('root')?.properties.text).toBe('Two');
      expect(sent).toEqual([]);
      const unmounted = () => reports.filter((x) => x.kind === 'input' && /unmounted/.test(x.message)).map((x) => (x as { message: string }).message);
      expect(reports.filter((x) => x.kind === 'input' && !/unmounted/.test(x.message))).toHaveLength(2);
      expect(unmounted()).toEqual(['reset() was called after the session\'s component unmounted; nothing was done.']);
      /* the report's callback throws on the end tick: the error is the app's, and the processor was let go first */
      expect(() => vi.advanceTimersByTime(20)).toThrow('app');
      expect(dispose).toHaveBeenCalledTimes(1);
      expect(a2ui.surfaces).toEqual([]);
      expect(unmounted().slice(1)).toEqual(['6 envelopes arrived after the session\'s component unmounted; they were discarded with the session.']);
      /* after the end, nothing is taken in */
      a2ui.process([create('1.0')]);
      expect(reports.filter((x) => x.kind === 'input' && /after the session ended/.test((x as { message: string }).message))).toHaveLength(1);
    } finally { vi.useRealTimers(); }
  });

  it('a reset() from a report about a bad JSONL line ends the feed: an earlier line does not land on the new processor', () => {
    const box: { a2ui?: A2uiSession } = {};
    function App() {
      const a2ui = useA2ui({ onReport: (r) => { if (r.kind === 'input' && /not JSON/.test(r.message)) box.a2ui!.reset(); } });
      box.a2ui = a2ui;
      return <A2uiSurfaces a2ui={a2ui} />;
    }
    render(<ThemeProvider><App /></ThemeProvider>);
    const first = box.a2ui!.processor;
    const line = (m: unknown) => JSON.stringify(m);
    act(() => { box.a2ui!.process([line(create('1.0', 'a')), '{ not json', line(create('1.0', 'b'))].join('\n')); });
    const now = box.a2ui!.processor;
    expect(now).not.toBe(first);
    /* line 1 went to the processor that was live when the feed began; line 3 was meant for it too, and is not applied */
    expect([...now.model.surfacesMap.keys()]).toEqual([]);
    expect(box.a2ui!.surfaces).toEqual([]);
  });

  it('an Activity that hides the session\'s component for a while keeps the session: its surface, and new messages', async () => {
    const reports: A2uiReport[] = [];
    const box: { a2ui?: A2uiSession } = {};
    function App() { const a2ui = useA2ui({ onReport: (r) => reports.push(r) }); box.a2ui = a2ui; return <A2uiSurfaces a2ui={a2ui} />; }
    const tree = (mode: 'visible' | 'hidden') => <ThemeProvider><Activity mode={mode}><App /></Activity></ThemeProvider>;
    const r = render(tree('visible'));
    act(() => { box.a2ui!.process([create('1.0'), components('1.0', [{ id: 'root', component: 'Text', text: 'Kept' }])]); });
    const handle = box.a2ui!, proc = handle.processor;
    r.rerender(tree('hidden'));
    await act(async () => { await new Promise((res) => setTimeout(res, 30)); });
    r.rerender(tree('visible'));
    await act(async () => { await new Promise((res) => setTimeout(res, 20)); });
    expect(box.a2ui).toBe(handle);
    expect(handle.processor).toBe(proc);
    expect(screen.getByText('Kept')).toBeTruthy();
    act(() => { handle.process([create('1.0', 's2'), components('1.0', [{ id: 'root', component: 'Text', text: 'New' }], 's2')]); });
    expect(screen.getByText('New')).toBeTruthy();
    expect(reports).toEqual([]);
  });

  it('a Suspense boundary that hides the session\'s component for a while keeps the session: its surface, and new messages', async () => {
    const reports: A2uiReport[] = [];
    const box: { a2ui?: A2uiSession } = {};
    let release = () => {};
    const promise = new Promise<void>((res) => { release = res; });
    function Wait({ on }: { on: boolean }) { if (on) use(promise); return null; }
    function App() { const a2ui = useA2ui({ onReport: (r) => reports.push(r) }); box.a2ui = a2ui; return <A2uiSurfaces a2ui={a2ui} />; }
    const tree = (wait: boolean) => <ThemeProvider><Suspense fallback={<p>Waiting</p>}><App /><Wait on={wait} /></Suspense></ThemeProvider>;
    const r = render(tree(false));
    act(() => { box.a2ui!.process([create('1.0'), components('1.0', [{ id: 'root', component: 'Text', text: 'Kept' }])]); });
    const handle = box.a2ui!;
    r.rerender(tree(true));
    expect(screen.getByText('Waiting')).toBeTruthy();
    await act(async () => { await new Promise((res) => setTimeout(res, 20)); });
    await act(async () => { release(); await promise; });
    /* revealed: what suspended no longer does */
    r.rerender(tree(false));
    await act(async () => { await new Promise((res) => setTimeout(res, 20)); });
    expect(screen.queryByText('Waiting')).toBeNull();
    expect(box.a2ui).toBe(handle);
    expect(screen.getByText('Kept')).toBeTruthy();
    act(() => { handle.process([create('1.0', 's2'), components('1.0', [{ id: 'root', component: 'Text', text: 'New' }], 's2')]); });
    expect(screen.getByText('New')).toBeTruthy();
    expect(reports).toEqual([]);
  });

  it('an empty session rendered on the server hydrates, then draws a Satin datetime fed on the client in its time zone', async () => {
    const box: { a2ui?: A2uiSession } = {};
    function App() { const a2ui = useA2ui({ additionalCatalogs: [satinCatalogV1], timeZone: 'Asia/Seoul' }); box.a2ui = a2ui; return <A2uiSurfaces a2ui={a2ui} />; }
    const tree = <ThemeProvider theme={createTheme({ locale: 'en' })}><App /></ThemeProvider>;
    const host = document.body.appendChild(document.createElement('div'));
    host.innerHTML = renderToString(tree);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(tree, { container: host, hydrate: true });
      await act(async () => { await new Promise((res) => setTimeout(res, 0)); });
      expect(errors).not.toHaveBeenCalled();
    } finally { errors.mockRestore(); }
    act(() => { box.a2ui!.process([create('1.0'), components('1.0', [root('f'), facts({ items: [{ label: 'At', value: '2026-03-01T12:00:00Z', format: { kind: 'datetime' } }] })])]); });
    expect(host.querySelector('.sg-kv__value')!.textContent).toBe(new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(Date.parse('2026-03-01T12:00:00Z')));
  });
});

describe('a bound list the data model fails', () => {
  const rows = [{ id: 'a', total: 1 }, { id: 'b', total: 2 }];
  it('a subscription that throws: the binder\'s resolved list is drawn, not the signal\'s, nor the loading state', () => {
    /* the table's signal holds another list than the binder's, so what is drawn says which was read */
    const getSignal = DataModel.prototype.getSignal;
    const other = signal<unknown>([{ id: 'z', total: 9 }]);
    const reads = vi.spyOn(DataModel.prototype, 'getSignal').mockImplementation(function (this: DataModel, path: string) {
      return (path === '/rows' && new Error().stack!.includes('components.tsx') ? other : getSignal.call(this, path)) as never;
    });
    const spy = vi.spyOn(DataModel.prototype, 'subscribe').mockImplementation(() => { throw new Error('no'); });
    try {
      const m = session();
      m.feed(create('1.0', 's', { dataModel: { rows } }), components('1.0', [root('t'), table({ rows: { '@path': '/rows' } })]));
      expect(grid().closest('.sg-table')!.getAttribute('aria-busy')).toBeNull();
      expect(bodyRows()).toEqual([['a', '€1.00'], ['b', '€2.00']]);
    } finally { spy.mockRestore(); reads.mockRestore(); }
  });

  it('with a signal that reads, the same table draws the signal\'s list (the check above tells them apart)', () => {
    const getSignal = DataModel.prototype.getSignal;
    const other = signal<unknown>([{ id: 'z', total: 9 }]);
    const reads = vi.spyOn(DataModel.prototype, 'getSignal').mockImplementation(function (this: DataModel, path: string) {
      return (path === '/rows' && new Error().stack!.includes('components.tsx') ? other : getSignal.call(this, path)) as never;
    });
    try {
      const m = session();
      m.feed(create('1.0', 's', { dataModel: { rows } }), components('1.0', [root('t'), table({ rows: { '@path': '/rows' } })]));
      expect(bodyRows()).toEqual([['z', '€9.00']]);
    } finally { reads.mockRestore(); }
  });

  it('a later read that throws: the same', () => {
    const getSignal = DataModel.prototype.getSignal;
    let calls = 0;
    const spy = vi.spyOn(DataModel.prototype, 'getSignal').mockImplementation(function (this: DataModel, path: string) {
      /* the table's first look at its path succeeds; its reads after that throw (web_core's own reads go on) */
      if (path === '/rows' && new Error().stack!.includes('components.tsx') && ++calls > 1) throw new Error('no');
      return getSignal.call(this, path) as never;
    });
    try {
      const m = session();
      m.feed(create('1.0', 's', { dataModel: { rows } }), components('1.0', [root('t'), table({ rows: { '@path': '/rows' } })]));
      expect(calls).toBeGreaterThan(1);
      expect(bodyRows()).toEqual([['a', '€1.00'], ['b', '€2.00']]);
    } finally { spy.mockRestore(); }
  });

  it('while genuinely missing, it still shows its loading state', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('t'), table({ rows: { '@path': '/rows' } })]));
    expect(grid().closest('.sg-table')!.getAttribute('aria-busy')).toBe('true');
  });
});

describe('bound rows, the whole list', () => {
  it('are checked by a scan that gives the wire\'s record schema\'s answer', () => {
    const inherited = Object.assign(Object.create({ '@bad': 1 }), { a: 1 }) as Record<string, unknown>;
    const hidden = Object.defineProperty({ a: 1 }, '@x', { value: 1, enumerable: false }) as Record<string, unknown>;
    const rows: Record<string, unknown>[] = [{ a: 1 }, { a: 'x' }, { a: null }, { '': 1 }, { '@a': 1 }, { a: Infinity }, { a: NaN }, { a: {} }, { a: [] }, { a: true }, { 'a@': 1 }, inherited, hidden, Object.create(null)];
    /* what Zod does not take for an object, though its own fields would pass */
    const fields = <T extends object>(o: T) => Object.assign(o, { id: 'a', total: 1 }) as unknown as Record<string, unknown>;
    rows.push(fields(new Date(0)), fields(new Map()), fields(new Set()), fields(['x']), fields(Promise.resolve()), { id: 'a', then: () => 0, catch: () => 0 } as Record<string, unknown>);
    for (const row of rows) expect(recordProblem(row) === undefined, JSON.stringify(Object.entries(row))).toBe(RecordSchema.safeParse(row).success);
  });
  const bound = (list: unknown[]) => {
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { rows: list } }), components('1.0', [root('t'), table({ rows: { '@path': '/rows' } })]));
    return m;
  };
  it('a field with an empty name, or a number that is not finite, is of another shape', () => {
    for (const row of [{ id: 'a', total: 1, '': 'x' }, { id: 'a', total: 1, extra: Infinity }]) {
      const m = bound([row]);
      expect(m.diagnostics('invalid-data'), JSON.stringify(Object.keys(row))).toHaveLength(1);
      expect(grid().closest('.sg-table')!.getAttribute('aria-busy')).toBe('true');
      m.unmount();
    }
  });
  it('a row key missing or used twice past the 5,000 drawn rows is of another shape', () => {
    const list = Array.from({ length: 5001 }, (_, i) => ({ id: i + 1, total: i }));
    const twice = bound([...list.slice(0, 5000), { id: 1, total: 0 }]);
    expect((twice.diagnostics('invalid-data')[0] as { message: string }).message).toMatch(/two rows have the "id" 1/);
    twice.unmount();
    const missing = bound([...list.slice(0, 5000), { total: 0 }]);
    expect((missing.diagnostics('invalid-data')[0] as { message: string }).message).toMatch(/row 5001 has no "id"/);
  });
});

describe('fractions of a second', () => {
  it('are kept to the millisecond, never rounded into the next second or day', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('t', 'f'), facts({ items: [{ label: 'At', value: '2026-12-11T23:59:59.9999999999999999999Z', format: { kind: 'datetime', timeZone: 'UTC' } }] }), table({
      columns: [{ key: 'id', label: 'Order' }, { key: 'at', label: 'At', format: { kind: 'datetime', timeZone: 'UTC' } }],
      rows: [{ id: 'late', at: '2026-12-11T23:59:59.9999Z' }, { id: 'next', at: '2026-12-12T00:00:00Z' }, { id: 'early', at: '2026-12-11T23:59:59.1Z' }],
    })]));
    expect(m.container.querySelector('.sg-kv__value')!.textContent).toBe(new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(Date.UTC(2026, 11, 11, 23, 59, 59, 999)));
    act(() => { fireEvent.click(within(grid()).getByRole('button', { name: /At/ })); });
    expect(bodyRows().map((r) => r[0])).toEqual(['early', 'late', 'next']);
  });
});
