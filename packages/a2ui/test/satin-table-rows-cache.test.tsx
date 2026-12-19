/* R-191: a bound Table checks and writes again only the rows that changed; a row it has checked is kept */
import { screen } from '@testing-library/react';
import { satinCatalogV1, SATIN_CATALOG_V1_ID } from '../src/satin';
import { components, create, data, mount } from './helpers';

const S = { '@catalogId': SATIN_CATALOG_V1_ID };
describe('a Table bound to its rows', () => {
  afterEach(() => vi.restoreAllMocks());
  it('writes again only the row that arrives or changes, not every row', () => {
    const m = mount({ additionalCatalogs: [satinCatalogV1], locale: 'en-US' });
    const rows = Array.from({ length: 20 }, (_, i) => ({ id: `r${i}`, price: 100 + i }));
    m.feed(create('1.0'), data('1.0', { rows }), components('1.0', [{ id: 'root', component: 'Table', ...S, caption: 'Prices', rowKey: 'id',
      columns: [{ key: 'id', label: 'Item' }, { key: 'price', label: 'Price', format: { kind: 'number' } }], rows: { '@path': '/rows' } }]));
    expect(screen.getAllByRole('row')).toHaveLength(21);
    /* each price written: how many times a number is formatted */
    let formatted = 0;
    const real = Object.getOwnPropertyDescriptor(Intl.NumberFormat.prototype, 'format')!.get!;
    vi.spyOn(Intl.NumberFormat.prototype as unknown as { format: unknown }, 'format', 'get').mockImplementation(function (this: Intl.NumberFormat) {
      const f = real.call(this) as (n: number) => string;
      return (n: number) => { formatted++; return f(n); };
    });
    m.feed(data('1.0', { id: 'new', price: 7 }, 's', '/rows/20'));
    expect(screen.getAllByRole('row')).toHaveLength(22);
    m.feed(data('1.0', 25, 's', '/rows/1/price'));
    expect(screen.getByText('25')).toBeTruthy();
    /* the new row, and the changed one (a renderer may write either more than once, but not the other 19) */
    expect(formatted).toBeLessThan(10);
    /* the whole list sent again, with one more row: its other rows are the same by their key and values */
    formatted = 0;
    const list = [...rows.map((r) => (r.id === 'r1' ? { ...r, price: 25 } : { ...r })), { id: 'new', price: 7 }, { id: 'last', price: 8 }];
    m.feed(data('1.0', { rows: list }));
    expect(screen.getAllByRole('row')).toHaveLength(23);
    expect(formatted).toBeLessThan(10);
    /* an app that passes new words: nothing a cell is written with */
    formatted = 0;
    m.rerenderWith({ additionalCatalogs: [satinCatalogV1], locale: 'en-US', words: { close: 'Dismiss' } });
    expect(formatted).toBe(0);
    /* the rows taken out and brought back with other values are written anew */
    m.feed(data('1.0', { rows: [{ id: 'r1', price: 31 }] }));
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByText('31')).toBeTruthy();
    m.unmount();
  });
});
