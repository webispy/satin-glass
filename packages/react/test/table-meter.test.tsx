/* #563: a DataTable column's `meter`: a bar for each row's amount, the number and a short secondary text, with its
   scale, sorting, copying and CSV text, and what it does to wrapping and virtualisation. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent, within, act } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { DataTable, tableToCSV, type Column } from '../src';

afterEach(cleanup);
type R = { id: string; t: number | null; label?: string };
const rows: R[] = [
  { id: 'a', t: 10 },
  { id: 'b', t: null },
  { id: 'c', t: 40 },
  { id: 'd', t: Number.NaN },
  { id: 'e', t: 20 },
];
const pinned: R[] = [{ id: 'p', t: 1000 }];
const fills = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('tbody:not(.sg-table__pinned) .sg-table__meter-bar')].map((b) => b.querySelector<HTMLElement>('.sg-table__meter-fill')?.style.width ?? null).map((w) => (w === null ? null : parseFloat(w)));
const order = (c: HTMLElement) => [...c.querySelectorAll('tbody:not(.sg-table__pinned) tr')].map((tr) => tr.querySelector('th')!.textContent);

describe('DataTable meter', () => {
  it('with nothing set: the bar scaled to the largest finite amount in every row passed in, not the pinned rows', () => {
    const cols: Column<R>[] = [{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', meter: {} }];
    const { container } = render(<DataTable aria-label="T" rows={rows} pinnedRows={pinned} rowKey={(r) => r.id} columns={cols} />);
    /* 40 is the largest (the pinned 1000 does not count); missing and NaN: no bar at all */
    expect(fills(container)).toEqual([25, null, 100, null, 50]);
    /* the column and its header sit at the end */
    expect(container.querySelector('thead th[data-c="1"]')!.getAttribute('data-align')).toBe('end');
    expect(container.querySelector('tbody td[data-c="1"]')!.getAttribute('data-align')).toBe('end');
    /* the field as the number; a missing one is the table's "–" read as "None" */
    const nums = [...container.querySelectorAll('tbody:not(.sg-table__pinned) .sg-table__meter-num')].map((n) => n.textContent);
    expect(nums).toEqual(['10', '–None', '40', '–None', '20']);
  });
  it('the scale is every row\'s, not the virtual window\'s', () => {
    const many: R[] = Array.from({ length: 300 }, (_, i) => ({ id: String(i), t: i + 1 }));
    const { container } = render(<DataTable aria-label="T" rows={many} rowKey={(r) => r.id} maxHeight={300} columns={[{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', meter: {} }]} />);
    expect(container.querySelector('.sg-table')!.classList.contains('sg-table--virtual')).toBe(true);
    /* row 0 (amount 1) of a maximum of 300, though row 300 is not drawn */
    expect(container.querySelectorAll('tbody tr').length).toBeLessThan(100);
    expect(fills(container)[0]).toBe(0.33);
  });
  it('min, max, clamping; max not above min: empty bars; a non-finite max as if left out; value over the field', () => {
    const at = (meter: Column<R>['meter']) => {
      const { container, unmount } = render(<DataTable aria-label="T" rows={rows} rowKey={(r) => r.id} columns={[{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', meter }]} />);
      const out = fills(container); unmount(); return out;
    };
    expect(at({ min: 20, max: 30 })).toEqual([0, null, 100, null, 0]);
    expect(at({ min: 50, max: 50 })).toEqual([0, null, 0, null, 0]);
    expect(at({ max: Number.POSITIVE_INFINITY })).toEqual([25, null, 100, null, 50]);
    expect(at({ value: (r) => (r.t === null ? 5 : null) })).toEqual([null, 100, null, null, null]);
  });
  it('finite extremes: clamped at the ends first, and no NaN when max − min overflows', () => {
    const r3: R[] = [{ id: 'lo', t: -1e308 }, { id: 'mid', t: 0 }, { id: 'hi', t: 1e308 }, { id: 'over', t: Number.MAX_VALUE }];
    const { container } = render(<DataTable aria-label="T" rows={r3} rowKey={(r) => r.id} columns={[{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', meter: { min: -1e308, max: 1e308 } }]} />);
    expect(fills(container)).toEqual([0, 50, 100, 100]);
  });
  it('text in a <bdi> of its own direction (first strong character, else left to right); render output is not wrapped and not clipped', () => {
    const cols: Column<R>[] = [{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', meter: { format: (r) => (r.t === null ? 'قيد التشغيل' : `${r.t} s`), secondary: (r) => (r.t === 10 ? '×2.6' : r.t === 40 ? '−13' : null) } }];
    const { container } = render(<DataTable aria-label="T" rows={rows.slice(0, 3)} rowKey={(r) => r.id} columns={cols} />);
    const bdis = [...container.querySelectorAll('tbody td[data-c="1"] bdi')].map((b) => [b.textContent, b.getAttribute('dir'), b.className]);
    expect(bdis).toEqual([
      ['10 s', 'auto', 'sg-table__meter-val'], ['×2.6', 'ltr', 'sg-table__meter-val'],
      ['قيد التشغيل', 'auto', 'sg-table__meter-val'],
      ['40 s', 'auto', 'sg-table__meter-val'], ['−13', 'ltr', 'sg-table__meter-val'],
    ]);
    /* the separating space stays outside the <bdi>, so it is read between the two */
    expect(container.querySelector('tbody td[data-c="1"]')!.textContent).toBe('10 s ×2.6');
    const { container: c2 } = render(<DataTable aria-label="T" rows={rows.slice(0, 1)} rowKey={(r) => r.id} columns={[{ key: 't', header: 'T', render: (r) => <a href={`#${r.id}`}>{r.t}</a>, meter: {} }]} />);
    const num = c2.querySelector('tbody .sg-table__meter-num')!;
    expect(num.hasAttribute('data-render')).toBe(true);
    expect(num.querySelector('bdi')).toBeNull();
    expect(num.querySelector('a')!.getAttribute('href')).toBe('#a');
  });
  it('the default field and format/secondary results: shown as copying and CSV write them (Infinity none, false, a Date in ISO 8601)', () => {
    type F = { id: string; v: unknown };
    const at = new Date(Date.UTC(2026, 0, 2));
    const fr: F[] = [{ id: 'inf', v: Infinity }, { id: 'no', v: false }, { id: 'date', v: at }];
    const cols: Column<F>[] = [{ key: 'id', header: 'Id' }, { key: 'v', header: 'V', meter: { value: () => 1, secondary: (r) => (r.id === 'no' ? Number.NEGATIVE_INFINITY : null) } }];
    const { container } = render(<DataTable aria-label="T" rows={fr} rowKey={(r) => r.id} columns={cols} />);
    const shown = [...container.querySelectorAll('tbody td[data-c="1"]')].map((c) => c.textContent);
    expect(shown).toEqual(['–None', 'false', at.toISOString()]);
    expect(tableToCSV(fr, cols, { header: false }).split('\r\n')).toEqual(['inf,', 'no,false', `date,${at.toISOString()}`]);
    const fmt: Column<F>[] = [{ key: 'v', header: 'V', meter: { format: () => Number.NaN, secondary: () => Infinity } }];
    const { container: c2 } = render(<DataTable aria-label="T" rows={fr.slice(0, 1)} rowKey={(r) => r.id} columns={fmt} />);
    expect(c2.querySelector('tbody [data-c="0"]')!.textContent).toBe('–None');
    expect(tableToCSV(fr.slice(0, 1), fmt, { header: false })).toBe('""');
  });
  it('tone: one for the column or one per row (default neutral); the bar is hidden, with no role and no focus stop', () => {
    const { container } = render(<DataTable aria-label="T" rows={rows.slice(0, 3)} rowKey={(r) => r.id} columns={[{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', meter: { tone: (r) => (r.id === 'c' ? 'danger' : 'accent') } }, { key: 'u', header: 'U', meter: { value: (r) => r.t } }]} />);
    const tones = [...container.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('.sg-table__meter-track')].map((b) => b.getAttribute('data-tone')));
    expect(tones).toEqual([['accent', 'neutral'], [], ['danger', 'neutral']]);
    for (const slot of container.querySelectorAll('.sg-table__meter-bar')) {
      expect(slot.getAttribute('aria-hidden')).toBe('true');
      expect(slot.querySelector('[role], [tabindex]')).toBeNull();
    }
  });
  it('pinned rows: the number and the secondary text, the bar\'s slot kept and empty; blank when missing', () => {
    const cols: Column<R>[] = [{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', meter: { secondary: (r, { pinned }) => (pinned ? 'sum' : `+${r.t}`) } }];
    const { container } = render(<DataTable aria-label="T" rows={rows.slice(0, 1)} pinnedRows={[...pinned, { id: 'q', t: null }]} rowKey={(r) => r.id} columns={cols} />);
    const [p, q] = container.querySelectorAll<HTMLElement>('.sg-table__pinned td');
    expect(p.querySelector('.sg-table__meter-bar')!.childElementCount).toBe(0);
    expect(p.textContent).toBe('1000 sum');
    expect(q.querySelector('.sg-table__meter-num')!.textContent).toBe('');
  });
  it('reading order: the number, a space, the secondary text; the secondary slot is kept in every row when given', () => {
    const cols: Column<R>[] = [{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', meter: { format: (r) => (r.t === null ? 'Running' : `${r.t} s`), secondary: (r) => (r.t === 10 ? null : 'x2') } }];
    const { container } = render(<DataTable aria-label="T" rows={rows.slice(0, 3)} rowKey={(r) => r.id} columns={cols} />);
    const cells = [...container.querySelectorAll<HTMLElement>('tbody td[data-c="1"]')];
    expect(cells.map((c) => c.textContent)).toEqual(['10 s', 'Running x2', '40 s x2']);
    expect(cells.every((c) => c.querySelector('.sg-table__meter-sec'))).toBe(true);
    /* the parts in the DOM in reading order: bar (hidden), number, secondary */
    expect([...cells[2].querySelector('.sg-table__meter')!.children].map((x) => x.className)).toEqual(['sg-table__meter-bar', 'sg-table__meter-num', 'sg-table__meter-sec']);
  });
  it('render shows the number (display only); format gives the text otherwise', () => {
    const cols: Column<R>[] = [{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', render: (r) => <b>{r.t}!</b>, meter: { format: () => 'unused' } }];
    const { container } = render(<DataTable aria-label="T" rows={rows.slice(0, 1)} rowKey={(r) => r.id} columns={cols} />);
    expect(container.querySelector('tbody .sg-table__meter-num b')!.textContent).toBe('10!');
    expect(container.querySelector('tbody .sg-table__meter-track')).not.toBeNull();
  });
  it('sorts by the amount, missing (null, NaN) last in both directions; Column.value wins', () => {
    const cols: Column<R>[] = [{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', sortable: true, meter: { value: (r) => (r.t === null ? null : -(r.t ?? 0)) } }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={rows} rowKey={(r) => r.id} columns={cols} defaultSort={{ key: 't', dir: 'asc' }} />);
    /* amounts −10, −40, −20 (and two missing) */
    expect(order(container)).toEqual(['c', 'e', 'a', 'b', 'd']);
    fireEvent.click(within(container.querySelector('thead th[data-c="1"]')!).getByRole('button'));
    expect(order(container)).toEqual(['a', 'e', 'c', 'b', 'd']);
    rerender(<DataTable aria-label="T" rows={rows} rowKey={(r) => r.id} columns={[cols[0], { ...cols[1], value: (r) => r.id === 'b' ? 0 : r.id }]} sort={{ key: 't', dir: 'asc' }} />);
    expect(order(container)).toEqual(['b', 'a', 'c', 'd', 'e']);
    /* tableToCSV sorts the same */
    expect(tableToCSV(rows, cols, { sort: { key: 't', dir: 'desc' }, header: false }).split('\r\n').map((l) => l.split(',')[0])).toEqual(['a', 'e', 'c', 'b', 'd']);
  });
  it('copy and CSV: format and secondary joined by one space; a number alone stays a number; textValue wins; render gives an empty field; formulas guarded', () => {
    const ctxs: unknown[] = [];
    const base: Column<R> = { key: 't', header: 'Time', meter: { format: (r, ctx) => { ctxs.push(ctx); return r.t === null ? 'Running' : r.t; }, secondary: (r) => (r.t === 40 ? '+30 s' : r.t === 10 ? '' : r.t === null ? null : '=x') } };
    const csv = (c: Column<R>) => tableToCSV(rows.slice(0, 3), [c], { header: false, locale: 'ko-KR', pinnedRows: [pinned[0]] }).split('\r\n');
    expect(csv(base)).toEqual(['1000 =x', '10', 'Running', '40 +30 s']);
    expect(ctxs).toContainEqual({ pinned: true, locale: 'ko-KR' });
    expect(ctxs).toContainEqual({ pinned: false, locale: 'ko-KR' });
    /* a secondary alone (number missing) is guarded as text; a lone number from the field stays a number */
    expect(tableToCSV([{ id: 'z', t: 5 }], [{ ...base, meter: { format: () => null, secondary: () => '-5' } }], { header: false })).toBe("'-5");
    expect(tableToCSV([{ id: 'z', t: -5 }], [{ key: 't', header: 'T', meter: {} }], { header: false })).toBe('-5');
    expect(tableToCSV([{ id: 'z', t: Number.NaN }], [{ key: 't', header: 'T', meter: { secondary: () => 'n/a' } }], { header: false })).toBe('n/a');
    expect(csv({ ...base, textValue: (r) => `T${r.t}` })).toEqual(['T1000', 'T10', 'Tnull', 'T40']);
    expect(csv({ ...base, render: (r) => String(r.t) })).toEqual(['""', '""', '""', '""']);
    /* copying the focused row: the same text, tab-separated */
    const { container } = render(<DataTable aria-label="T" rows={rows} rowKey={(r) => r.id} copyable columns={[{ key: 'id', header: 'Id' }, base]} />);
    const cell = container.querySelector<HTMLElement>('[data-r="2"][data-c="1"]')!; cell.focus();
    const data: Record<string, string> = {};
    fireEvent.copy(cell, { clipboardData: { setData: (k: string, v: string) => { data[k] = v; } } });
    expect(data['text/plain']).toBe('c\t40 +30 s');
  });
  it('wrap has no effect on a meter column and does not turn virtualisation off; a meter does not either', () => {
    const many: R[] = Array.from({ length: 200 }, (_, i) => ({ id: String(i), t: i }));
    const { container } = render(<DataTable aria-label="T" rows={many} rowKey={(r) => r.id} maxHeight={300} columns={[{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', wrap: true, meter: {} }]} />);
    expect(container.querySelector('.sg-table')!.classList.contains('sg-table--virtual')).toBe(true);
    expect(container.querySelector('[data-wrap]')).toBeNull();
  });
  it('width: the bar\'s px on the cell (left out, or not a positive finite number: the stylesheet\'s 40); under 12 px it is never hidden for being short', () => {
    const at = (width: number | undefined) => {
      const { container, unmount } = render(<DataTable aria-label="T" rows={rows.slice(0, 1)} rowKey={(r) => r.id} columns={[{ key: 't', header: 'T', meter: { width } }]} />);
      const m = container.querySelector<HTMLElement>('tbody .sg-table__meter')!;
      const out = [m.style.getPropertyValue('--_mt-b'), m.hasAttribute('data-short-bar'), m.hasAttribute('data-secondary')];
      unmount(); return out;
    };
    expect(at(56)).toEqual(['56px', false, false]);
    expect(at(8)).toEqual(['8px', true, false]);
    expect(at(-1)).toEqual(['', false, false]);
    expect(at(undefined)).toEqual(['', false, false]);
  });
  it('server markup: the same structure and widths as the client\'s first render, with nothing measured', () => {
    const cols: Column<R>[] = [{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', meter: { secondary: () => 'x' } }];
    const el = <DataTable aria-label="T" rows={rows} pinnedRows={pinned} rowKey={(r) => r.id} columns={cols} />;
    const html = renderToString(el);
    expect(html).toContain('class="sg-table__meter" data-secondary=""');
    expect(html).toContain('style="width:100.00%"');
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const errors: unknown[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a); });
    let root: ReturnType<typeof hydrateRoot> | undefined;
    act(() => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    spy.mockRestore();
    act(() => root!.unmount()); host.remove();
  });
  it('the header keeps the secondary text\'s room only at the end, with the meter\'s own bar width', () => {
    const head = (over: Partial<Column<R>>) => {
      const { container, unmount } = render(<DataTable aria-label="T" rows={rows} rowKey={(r) => r.id} columns={[{ key: 'id', header: 'Id' }, { key: 't', header: 'Time', meter: {}, ...over }]} />);
      const h = container.querySelector<HTMLElement>('thead th[data-c="1"] > .sg-table__meter-head'), out = h && [h.textContent, h.style.getPropertyValue('--_mt-b')];
      unmount(); return out;
    };
    const secondary = () => 'x';
    expect(head({ meter: { secondary } })).toEqual(['Time', '']);
    expect(head({ meter: { secondary, width: 64 } })).toEqual(['Time', '64px']);
    expect(head({ meter: { secondary, width: Number.NaN } })).toEqual(['Time', '']);
    expect(head({ meter: {} })).toBeNull();
    expect(head({ meter: { secondary }, align: 'start' })).toBeNull();
    expect(head({ meter: { secondary }, align: 'center' })).toBeNull();
  });
});
