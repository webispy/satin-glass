/* #605: a selectable table with no rows disables its select-all checkbox, which cannot take the focus: the grid's one
   tab stop is then the header cell around it, so Tab still reaches the grid and the arrow keys its sort buttons. */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { DataTable, type Column } from '../src';

afterEach(() => { cleanup(); });

type R = { id: string; name: string };
const rows: R[] = [{ id: '1', name: 'Alice' }, { id: '2', name: 'Bob' }];
const name: Column<R> = { key: 'name', header: 'Name', sortable: true }, idCol: Column<R> = { key: 'id', header: 'Id' };
const stops = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('[tabindex="0"]')];
const headCell = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-r="-1"][data-c="0"]')!;
const selectAll = (c: HTMLElement) => c.querySelector<HTMLInputElement>('thead input[type="checkbox"]')!;

describe('DataTable: the tab stop of a selectable table with no rows', () => {
  for (const loading of [false, true]) for (const grouped of [false, true]) {
    it(`${loading ? 'loading' : 'empty'}${grouped ? ', grouped headers' : ''}: the header cell holds the stop and takes the focus, and → goes on to the sort button`, () => {
      const cols = grouped ? [{ ...name, group: 'Who' }, { ...idCol, group: 'Who' }] : [name, idCol];
      const { container } = render(<DataTable<R> aria-label="t" rows={[]} rowKey={(r) => r.id} selectable loading={loading} columns={cols} />);
      expect(selectAll(container).disabled).toBe(true);
      expect(stops(container)).toEqual([headCell(container)]);
      headCell(container).focus();
      expect(document.activeElement).toBe(headCell(container));
      fireEvent.keyDown(headCell(container), { key: 'ArrowRight' });
      const sort = container.querySelector<HTMLElement>('.sg-table__sortbtn')!;
      expect(document.activeElement).toBe(sort);
      expect(stops(container)).toEqual([sort]);
    });
  }
  it('only summary rows: the select-all checkbox is disabled then too, and the header cell holds the stop', () => {
    const { container } = render(<DataTable<R> aria-label="t" rows={[]} pinnedRows={[{ id: 'p', name: 'Best' }]} rowKey={(r) => r.id} selectable columns={[name, idCol]} />);
    expect(selectAll(container).disabled).toBe(true);
    expect(stops(container)).toEqual([headCell(container)]);
  });
  it('rows arriving, and leaving again: the stop goes to the checkbox once it can be used, and back to the cell', () => {
    const el = (r: R[]) => <DataTable<R> aria-label="t" rows={r} rowKey={(x) => x.id} selectable columns={[name, idCol]} />;
    const { container, rerender } = render(el([]));
    rerender(el(rows));
    expect(stops(container)).toEqual([selectAll(container)]);
    rerender(el([]));
    expect(stops(container)).toEqual([headCell(container)]);
  });
});
