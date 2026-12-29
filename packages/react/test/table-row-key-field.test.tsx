/* #808 (R-516): `rowKey` also takes the name of a field. A function cannot be passed from a server component, and it was
   the only one a table needed. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { DataTable, type Column, type DataTableProps } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

type R = { id: string; no: number; name: string; note?: string; at: Date; steps?: R[] };
const row = (id: string, no: number, name: string, steps?: R[]): R => ({ id, no, name, at: new Date(0), steps });
const rows = [row('a', 1, 'Carol'), row('b', 2, 'Alice'), row('c', 3, 'Bob')];
const cols: Column<R>[] = [{ key: 'name', header: 'Name', sortable: true }, { key: 'no', header: 'No' }];
const T = (p: Partial<DataTableProps<R>>) => <DataTable<R> aria-label="t" rows={rows} rowKey="id" columns={cols} {...p} />;
const names = (root: ParentNode) => [...root.querySelectorAll('tbody th[scope="row"]')].map((x) => x.textContent);
const boxes = (root: ParentNode) => [...root.querySelectorAll<HTMLInputElement>('tbody input[type="checkbox"]')];

describe('DataTable rowKey as a field name', () => {
  it('the field\'s text is the key, a number\'s as well', () => {
    const onSelectedChange = vi.fn();
    const { container, rerender } = render(<T selectable onSelectedChange={onSelectedChange} />);
    fireEvent.click(boxes(container)[1]);
    expect(onSelectedChange).toHaveBeenLastCalledWith(['b']);
    rerender(<T selectable selected={[]} onSelectedChange={onSelectedChange} rowKey="no" />);
    fireEvent.click(boxes(container)[2]);
    expect(onSelectedChange).toHaveBeenLastCalledWith(['3']);
    rerender(<T selectable selected={['2']} rowKey="no" />);
    expect(boxes(container).map((b) => b.checked)).toEqual([false, true, false]);
  });
  it('the choice and the focus follow the row through a sort', () => {
    const { container, rerender } = render(<T selectable defaultSelected={['1']} rowKey="no" sort={null} />);
    const cell = () => [...container.querySelectorAll<HTMLElement>('tbody th[scope="row"]')].find((x) => x.textContent === 'Carol')!;
    act(() => { cell().focus(); });
    rerender(<T selectable defaultSelected={['1']} rowKey="no" sort={{ key: 'name', dir: 'asc' }} />);
    expect(names(container)).toEqual(['Alice', 'Bob', 'Carol']);
    expect(boxes(container).map((b) => b.checked)).toEqual([false, false, true]);
    expect(cell().tabIndex).toBe(0);
    expect(document.activeElement).toBe(cell());
  });
  it('pinned rows, rows under rows, details and groups', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const tree = [row('a', 1, 'Run', [row('a1', 11, 'Step')]), row('b', 2, 'Other')];
    const { container, unmount } = render(<T rowKey="no" rows={tree} pinnedRows={[row('p', 90, 'Mean'), row('q', 91, 'Best')]} childRows={(r) => r.steps} defaultOpenRows={['1']}
      renderDetail={(r) => `About ${r.name}`} defaultExpanded={['11']} />);
    expect(names(container)).toEqual(['Mean', 'Best', 'Run', 'Step', 'Other']);
    expect(container.querySelector('.sg-table__detail')!.textContent).toBe('About Step');
    unmount();
    const { container: grouped } = render(<T selectable defaultSelected={['c']} groupBy={(r) => (r.no > 1 ? 'Late' : undefined)} />);
    expect(boxes(grouped).map((b) => b.checked)).toEqual([false, false, true]);
    expect(errors).not.toHaveBeenCalled();
  });
  it('renders on the server as with the function', () => {
    expect(renderToString(<T />)).toBe(renderToString(<T rowKey={(r) => r.id} />));
    expect(renderToString(<T rowKey="no" selectable defaultSelected={['2']} />)).toBe(renderToString(<T rowKey={(r) => String(r.no)} selectable defaultSelected={['2']} />));
  });
  it('a field the data lacks after all is keyed and drawn as with a function that reads it; an inherited name is no field', () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = [{ name: 'One' }, { name: 'Two' }] as R[];
    const run = (rowKey: DataTableProps<R>['rowKey']) => {
      const onSelectedChange = vi.fn();
      said.mockClear();
      const { container } = render(<T rows={bad} rowKey={rowKey} selectable onSelectedChange={onSelectedChange} />);
      const drawn = names(container), warned = said.mock.calls.length;
      fireEvent.click(boxes(container)[0]);
      cleanup();
      return { drawn, warned, chosen: onSelectedChange.mock.calls };
    };
    const byFunction = run((r) => String(r.id));
    expect(byFunction).toMatchObject({ drawn: ['One', 'Two'], chosen: [[['undefined']]] });
    expect(run('id')).toEqual(byFunction);
    expect(run('toString' as never)).toEqual(byFunction);
  });
  it('a getter of the rows\' class is a field too', () => {
    class Row { constructor(private n: number, public name: string) {} get id() { return `r${this.n}`; } }
    const onSelectedChange = vi.fn();
    const { container } = render(<DataTable<Row> aria-label="t" rows={[new Row(1, 'One'), new Row(2, 'Two')]} columns={[{ key: 'name', header: 'Name' }]} rowKey="id" selectable onSelectedChange={onSelectedChange} />);
    fireEvent.click(container.querySelectorAll<HTMLInputElement>('tbody input[type="checkbox"]')[1]);
    expect(onSelectedChange.mock.calls).toEqual([[['r2']]]);
  });
});

/* checked by `tsc` (pnpm typecheck), never run: an @ts-expect-error line must stay an error */
interface Open { [key: string]: unknown; id: string; at: Date }
export function RowKeyTypes<G extends { id: string }>(p: DataTableProps<G> & {
  union: ({ id: string; a: string } | { id: number; a?: string })[]; open: Open[]; pattern: { [k: `x-${string}`]: number; id: string }[]; loose: { id?: any; name: string }[]; dictionary: Record<string, string | number>[]; numbered: Record<number, string>[]; json: any[];
}) {
  const own = { 'aria-label': 't', rows, columns: cols };
  const columns: [] = [];
  return (
    <>
      <DataTable {...own} rowKey="id" />
      <DataTable {...own} rowKey="no" />
      <DataTable {...own} rowKey={(r) => r.id} />
      {/* the rows' type comes from `rows` still */}
      <DataTable aria-label="t" rows={[{ id: 1, name: 'x' }]} columns={[{ key: 'name', header: 'Name', render: (r) => { const n: number = r.id; return n; } }]} rowKey="id" onRowClick={(r) => { const s: string = r.name; void s; }} />
      {/* @ts-expect-error a Date is no key */}
      <DataTable {...own} rowKey="at" />
      {/* @ts-expect-error a row may lack the field */}
      <DataTable {...own} rowKey="note" />
      {/* @ts-expect-error no such field */}
      <DataTable {...own} rowKey="key" />
      {/* @ts-expect-error a function's key is text */}
      <DataTable {...own} rowKey={(r) => r.no} />
      {/* @ts-expect-error still required */}
      <DataTable {...own} />
      <DataTable aria-label="t" rows={p.union} columns={columns} rowKey="id" />
      {/* @ts-expect-error a field some of the rows may lack */}
      <DataTable aria-label="t" rows={p.union} columns={columns} rowKey="a" />
      {/* an index signature is no field; those declared beside it are */}
      <DataTable aria-label="t" rows={p.open} columns={columns} rowKey="id" />
      {/* @ts-expect-error a Date is no key, declared beside an index signature or not */}
      <DataTable aria-label="t" rows={p.open} columns={columns} rowKey="at" />
      <DataTable aria-label="t" rows={p.pattern} columns={columns} rowKey="id" />
      {/* @ts-expect-error a pattern of names declares none */}
      <DataTable aria-label="t" rows={p.pattern} columns={columns} rowKey="x-missing" />
      {/* @ts-expect-error optional, whatever its type */}
      <DataTable aria-label="t" rows={p.loose} columns={columns} rowKey="id" />
      {/* @ts-expect-error not declared */}
      <DataTable aria-label="t" rows={p.open} columns={columns} rowKey="missing" />
      {/* @ts-expect-error a dictionary declares no field */}
      <DataTable aria-label="t" rows={p.dictionary} columns={columns} rowKey="missing" />
      {/* @ts-expect-error nor an inherited one */}
      <DataTable aria-label="t" rows={p.dictionary} columns={columns} rowKey="toString" />
      {/* @ts-expect-error nor one with numbers for names */}
      <DataTable aria-label="t" rows={p.numbered} columns={columns} rowKey="0" />
      <DataTable aria-label="t" rows={p.dictionary} columns={columns} rowKey={(r) => String(r.id)} />
      {/* rows of no known type take any name, as they take any function */}
      <DataTable aria-label="t" rows={p.json} columns={columns} rowKey="id" />
      {/* a component around the table passes it on */}
      <DataTable aria-label="t" rows={p.rows} columns={p.columns} rowKey={p.rowKey} />
    </>
  );
}
