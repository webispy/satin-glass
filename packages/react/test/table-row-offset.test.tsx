/* #808 (R-472): the rows of a page fetched from a server keep their place among all the rows. `rowOffset` says how many
   come before them; without it every page read as the first one ("row 2 of 101" for row 21). */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { DataTable, type Column, type DataTableProps } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

type R = { id: string; name: string; steps?: R[] };
const page = (from: number, n: number): R[] => Array.from({ length: n }, (_, i) => ({ id: `r${from + i}`, name: `Row ${from + i}` }));
const cols: Column<R>[] = [{ key: 'name', header: 'Name', sortable: true }, { key: 'id', header: 'Id' }];
const T = (p: Partial<DataTableProps<R>>) => <DataTable<R> aria-label="t" rows={page(21, 2)} rowKey={(r) => r.id} columns={cols} manualSort rowCount={100} rowOffset={20} {...p} />;
const read = (root: ParentNode) => {
  const grid = root.querySelector('[role="grid"], [role="treegrid"]')!;
  return { total: grid.getAttribute('aria-rowcount'), at: [...grid.querySelectorAll('[aria-rowindex]')].map((r) => +r.getAttribute('aria-rowindex')!) };
};
const of = (p: Partial<DataTableProps<R>> = {}) => { const { container } = render(<T {...p} />); const got = read(container); cleanup(); return got; };

describe('DataTable rowOffset', () => {
  it('rows 21 and 22 of 100, after the header row', () => {
    expect(of()).toEqual({ total: '101', at: [1, 22, 23] });
  });
  it('left out or 0: the positions within the page', () => {
    expect(of({ rowOffset: undefined })).toEqual({ total: '101', at: [1, 2, 3] });
    expect(of({ rowOffset: 0 })).toEqual({ total: '101', at: [1, 2, 3] });
  });
  it('without manualSort, as for rows sliced by the app', () => {
    expect(of({ manualSort: undefined })).toEqual({ total: '101', at: [1, 22, 23] });
  });
  it('the last page ends at the total', () => {
    expect(of({ rowOffset: 98 })).toEqual({ total: '101', at: [1, 100, 101] });
  });
  it('two header rows and the pinned rows stay first', () => {
    const grouped = cols.map((c) => ({ ...c, group: 'G' }));
    expect(of({ columns: grouped })).toEqual({ total: '102', at: [1, 2, 23, 24] });
    expect(of({ pinnedRows: page(900, 2) })).toEqual({ total: '103', at: [1, 2, 3, 24, 25] });
    expect(of({ columns: grouped, pinnedRows: page(900, 1) })).toEqual({ total: '103', at: [1, 2, 3, 24, 25] });
  });
  it('an open detail takes the place after its row, and counts in the total', () => {
    const renderDetail = () => 'more';
    expect(of({ renderDetail })).toEqual({ total: '101', at: [1, 22, 23] });
    expect(of({ renderDetail, defaultExpanded: ['r21'] })).toEqual({ total: '102', at: [1, 22, 23, 24] });
    expect(of({ renderDetail, defaultExpanded: ['r21', 'r22'], rowOffset: 98 })).toEqual({ total: '103', at: [1, 100, 101, 102, 103] });
  });
  it('a virtualised page: the place of each row drawn, not of the window', () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    const { container } = render(<T rows={page(301, 200)} rowCount={1000} rowOffset={300} maxHeight={300} />);
    expect(read(container).at.slice(0, 3)).toEqual([1, 302, 303]);
    act(() => { container.querySelector<HTMLElement>('[data-r="0"][data-c="0"]')!.focus(); });
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'End', ctrlKey: true }); });
    const { total, at } = read(container);
    expect(total).toBe('1001');
    expect(at.length).toBeLessThan(100);
    expect(at.at(-1)).toBe(501);
    expect(document.activeElement!.closest('tr')!.textContent).toBe('Row 500r500');
  });
  it('the arrow keys go through the page as before', () => {
    const { container } = render(<T />);
    act(() => { container.querySelector<HTMLElement>('[data-r="0"][data-c="0"]')!.focus(); });
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' }); });
    expect(document.activeElement!.textContent).toBe('Row 22');
  });
  it('ignored without rowCount, and with groupBy or childRows', () => {
    const steps = [{ id: 's', name: 'Step' }], rows = page(21, 2).map((r) => ({ ...r, steps }));
    for (const p of [{ rowCount: undefined }, { groupBy: (r: R) => r.id }, { rows, childRows: (r: R) => r.steps, defaultOpenRows: ['r21'] }] as Partial<DataTableProps<R>>[])
      expect(of(p)).toEqual(of({ ...p, rowOffset: undefined }));
    expect(of({ rowCount: undefined })).toEqual({ total: '3', at: [1, 2, 3] });
  });
  it.each([-1, 20.5, NaN, Infinity, 99, 100, '20' as never])('%s, not a whole number whose rows fit the total, counts as 0', (rowOffset) => {
    expect(of({ rowOffset })).toEqual({ total: '101', at: [1, 2, 3] });
  });
  it('fewer rows on the server than are shown while others load: no row is past the total', () => {
    expect(of({ rows: page(81, 20), rowOffset: 80, rowCount: 5, loading: true })).toEqual({ total: '21', at: Array.from({ length: 21 }, (_, i) => i + 1) });
    expect(of({ rowCount: 1, rowOffset: undefined, renderDetail: () => 'more', defaultExpanded: ['r22'] })).toEqual({ total: '4', at: [1, 2, 3, 4] });
    /* none shown yet: the server's total stands */
    expect(of({ rows: [], rowOffset: 80, rowCount: 5, loading: true })).toEqual({ total: '6', at: [1] });
  });
  it('the server writes the same places, and hydration keeps them', async () => {
    const host = document.body.appendChild(document.createElement('div')), errors: unknown[] = [];
    host.innerHTML = renderToString(<T />);
    expect(read(host)).toEqual({ total: '101', at: [1, 22, 23] });
    /* from here: React 18's server render says useLayoutEffect does nothing there */
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = await act(async () => hydrateRoot(host, <T />, { onRecoverableError: (e) => errors.push(e) }));
    expect(read(host)).toEqual({ total: '101', at: [1, 22, 23] });
    expect(errors).toEqual([]);
    /* an attribute that differs is only said, and left as the server wrote it */
    expect(said).not.toHaveBeenCalled();
    act(() => root.unmount()); host.remove();
  });
});
