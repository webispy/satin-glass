/* The Satin Table's datetime columns (#407) are measured by the browser in a hidden sizer beside the DataTable: a table
   under the same .sg-table rules holding each datetime column's header and each shape of its values written with
   each digit.
   jsdom lays nothing out, so here: what the sizer holds, in which elements and classes, and that the columns keep
   DATETIME_WIDTH where nothing is measured. The widths themselves are measured in browsers (tests/e2e/spec/a2ui-satin.spec.mjs). */
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { satinCatalogV1, SATIN_CATALOG_V1_ID } from '../src/satin';
import { components, create, mount } from './helpers';

const S = { '@catalogId': SATIN_CATALOG_V1_ID };
const widths = () => Array.from(screen.getByRole('grid').querySelectorAll('col')).map((c) => c.style.width);
const table = (extra: Record<string, unknown>) => ({ id: 'root', component: 'Table', ...S, caption: 'Orders', rowKey: 'id', sortable: true, ...extra });
const sizer = () => document.querySelector<HTMLElement>('[data-a2ui-sizer]');
/* each sizer column: its header cell's markup, and its body cells' tags and texts */
/* a value's shape written with each digit, as the sizer holds it */
const tenOf = (tag: string, value: string) => Array.from({ length: 10 }, (_, d) => `${tag} ${value.replace(/[0-9]/g, String(d))}`);
const read = (el: HTMLElement) => {
  const t = el.querySelector('table')!;
  return Array.from(t.tHead!.rows[0].cells).map((h, j) => ({
    head: h.innerHTML,
    body: Array.from(t.tBodies[0].rows).map((r) => r.cells[j]).filter((c) => c.textContent).map((c) => `${c.tagName} ${c.textContent}`),
  }));
};

describe('a datetime column', () => {
  it('in the first column is sized by row-header cells, each shape of its values with each digit', () => {
    const m = mount({ additionalCatalogs: [satinCatalogV1], timeZone: 'UTC', locale: 'en-US' });
    m.feed(create('1.0'), components('1.0', [table({
      columns: [{ key: 'at', label: 'At', format: { kind: 'datetime' } }, { key: 'id', label: 'Order' }],
      /* the first two have one shape; the third, an hour of two digits, another */
      rows: [{ id: 'a', at: '2026-12-10T03:05:00Z' }, { id: 'b', at: '2026-12-11T04:06:00Z' }, { id: 'c', at: '2026-12-10T11:05:00Z' }],
    })]));
    const grid = screen.getByRole('grid'), el = sizer()!;
    expect(grid.querySelector('tbody tr > :first-child')!.tagName).toBe('TH');
    const shown = Array.from(grid.querySelectorAll('tbody tr > th')).map((c) => c.textContent);
    expect(read(el)).toEqual([{
      head: '<button type="button" tabindex="-1" class="sg-table__sortbtn"><span class="sg-table__head"><span class="sg-table__titleline"><span class="sg-table__title">At</span><svg class="sg-table__sort" viewBox="0 0 12 12"></svg></span></span></button>',
      body: [...tenOf('TH', shown[0]!), ...tenOf('TH', shown[2]!)],
    }]);
    /* out of the flow, hidden, and read by no one */
    expect(el.className).toBe('sg-table');
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.style.position).toBe('absolute');
    expect(el.style.visibility).toBe('hidden');
    expect(el.style.overflow).toBe('hidden');
    expect(el.querySelector('table')!.style.tableLayout).toBe('auto');
    /* nothing is laid out in jsdom: the column keeps its width before measuring */
    expect(widths()).toEqual(['184px', '120px']);
    m.unmount();
  });

  it('in a table with no rows is sized by its header alone; in a later column, by data cells', () => {
    const header = 'When the order was placed';
    const m = mount({ additionalCatalogs: [satinCatalogV1], timeZone: 'UTC' });
    m.feed(create('1.0'), components('1.0', [table({ sortable: false, columns: [{ key: 'id', label: 'Order' }, { key: 'at', label: header, format: { kind: 'datetime' } }], rows: [] })]));
    expect(read(sizer()!)).toEqual([{ head: `<span class="sg-table__head"><span class="sg-table__title">${header}</span></span>`, body: [] }]);
    m.feed(components('1.0', [table({ sortable: false, columns: [{ key: 'id', label: 'Order' }, { key: 'at', label: header, format: { kind: 'datetime' } }], rows: [{ id: 'a', at: '2026-12-10T13:05:00Z' }] })]));
    expect(read(sizer()!)[0].body).toEqual(tenOf('TD', screen.getByRole('grid').querySelector('tbody td')!.textContent!));
    m.unmount();
  });

  it('is the only thing in the sizer: a table without one has none', () => {
    const m = mount({ additionalCatalogs: [satinCatalogV1] });
    m.feed(create('1.0'), components('1.0', [table({ columns: [{ key: 'id', label: 'Order' }, { key: 'n', label: 'Items', format: { kind: 'number' } }], rows: [{ id: 'a', n: 2 }] })]));
    expect(sizer()).toBeNull();
    expect(widths()).toEqual(['120px', '120px']);
    m.unmount();
  });
});
