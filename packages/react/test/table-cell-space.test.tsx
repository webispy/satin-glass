/* #605: in a selectable table, Space on a control of the app's that is alone in its cell is the control's (the grid
   hands such a control the focus, so its keys pass the grid's handler); the row is chosen from the cell itself or from
   the row's own checkbox. table-cells.test.tsx has the cell of several controls. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { DataTable, type Column } from '../src';

afterEach(() => { cleanup(); });

type R = { id: string; name: string };
const rows: R[] = [{ id: '1', name: 'Alice' }, { id: '2', name: 'Bob' }];
const name: Column<R> = { key: 'name', header: 'Name' };

describe('DataTable: Space on a lone control of the app\'s in a selectable table', () => {
  const cases: [string, NonNullable<Column<R>['render']>][] = [
    ['a native checkbox', (r) => <input type="checkbox" data-own={r.id} aria-label={`Flag ${r.name}`} />],
    ['a checkbox in a label', (r) => <label><input type="checkbox" data-own={r.id} />Flag {r.name}</label>],
    ['an input-based switch', (r) => <input type="checkbox" role="switch" data-own={r.id} aria-label={`On ${r.name}`} />],
    ['a radio', (r) => <input type="radio" data-own={r.id} aria-label={`Pick ${r.name}`} />],
    ['a [role=button]', (r) => <span role="button" tabIndex={0} data-own={r.id}>Open {r.name}</span>],
    ['a [role=checkbox]', (r) => <span role="checkbox" aria-checked="false" tabIndex={0} data-own={r.id} aria-label={`Flag ${r.name}`} />],
    ['a [role=switch]', (r) => <span role="switch" aria-checked="false" tabIndex={0} data-own={r.id} aria-label={`On ${r.name}`} />],
    ['a link', (r) => <a href="#x" data-own={r.id}>Open {r.name}</a>],
    /* (an attribute of the app's with the grid's own name: the control is still no cell) */
    ['a native checkbox that carries data-r', (r) => <input type="checkbox" data-r="0" data-own={r.id} aria-label={`Flag ${r.name}`} />],
  ];
  for (const [what, cell] of cases) {
    it(`${what}: reached with the arrow keys, and Space and Shift+Space are left to it`, () => {
      const onSelectedChange = vi.fn();
      const { container } = render(<DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} selectable onSelectedChange={onSelectedChange}
        columns={[name, { key: 'own', header: 'Own', render: cell }]} />);
      const own = container.querySelector<HTMLElement>('[data-own="1"]')!;
      container.querySelector<HTMLElement>('[data-r="0"][data-c="1"]')!.focus();
      fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
      expect(document.activeElement).toBe(own);
      /* not cancelled: the browser's, or the control's own handler's, to act on */
      expect(fireEvent.keyDown(own, { key: ' ' })).toBe(true);
      expect(fireEvent.keyDown(own, { key: ' ', shiftKey: true })).toBe(true);
      expect(onSelectedChange).not.toHaveBeenCalled();
    });
  }
  it('Space on the cell that holds no control, and on the row\'s own checkbox, still chooses the row; Shift+Space a range', () => {
    const onSelectedChange = vi.fn();
    const three = [...rows, { id: '3', name: 'Carol' }];
    const { container } = render(<DataTable<R> aria-label="t" rows={three} rowKey={(r) => r.id} selectable onSelectedChange={onSelectedChange}
      columns={[name, { key: 'own', header: 'Own', render: (r) => <input type="checkbox" aria-label={`Flag ${r.name}`} /> }]} />);
    const cell = (r: number, c: number) => container.querySelector<HTMLElement>(`[data-r="${r}"][data-c="${c}"]`)!;
    cell(0, 1).focus();
    expect(fireEvent.keyDown(cell(0, 1), { key: ' ' })).toBe(false);
    expect(onSelectedChange).toHaveBeenLastCalledWith(['1']);
    const box = (r: number) => cell(r, 0).querySelector<HTMLElement>('input')!;
    box(1).focus();
    expect(fireEvent.keyDown(box(1), { key: ' ' })).toBe(false);
    expect(onSelectedChange).toHaveBeenLastCalledWith(['1', '2']);
    cleanup();
    /* a range, from the row chosen first */
    const u = render(<DataTable<R> aria-label="t" rows={three} rowKey={(r) => r.id} selectable onSelectedChange={onSelectedChange} columns={[name]} />);
    const ubox = (r: number) => u.container.querySelector<HTMLElement>(`[data-r="${r}"][data-c="0"] input`)!;
    ubox(0).focus();
    fireEvent.keyDown(ubox(0), { key: ' ' });
    expect(onSelectedChange).toHaveBeenLastCalledWith(['1']);
    ubox(2).focus();
    expect(fireEvent.keyDown(ubox(2), { key: ' ', shiftKey: true })).toBe(false);
    expect(onSelectedChange).toHaveBeenLastCalledWith(['1', '2', '3']);
  });
});
