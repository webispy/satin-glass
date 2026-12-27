/* Rows of a DataTable in groups (#715): what is rendered, folded, chosen, copied, written and reported. jsdom lays nothing
   out; the motion, the window over many rows and the scroll are in tests/e2e/spec/table-groups.spec.mjs. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { DataTable, tableToCSV, type Column, type DataTableProps } from '../src';

type Row = { id: string; name: string; n: number; team?: string; under?: Row[] };
/* a group and a row share the key "b"; Dan is in none; one group's key is empty */
const rows: Row[] = [
  { id: 'a', name: 'Alice', n: 5, team: 'b' },
  { id: 'd', name: 'Dan', n: 4 },
  { id: 'b', name: 'Bob', n: 9, team: 'ops' },
  { id: 'c', name: 'Cleo', n: 7, team: 'b', under: [{ id: 'c1', name: 'Cal', n: 1 }] },
  { id: 'e', name: 'Eve', n: 2, team: '' },
  { id: 'f', name: 'Fay', n: 3 },
];
const cols: Column<Row>[] = [{ key: 'name', header: 'Name', sortable: true }, { key: 'n', header: 'Count', align: 'end', sortable: true }];
const team = (r: Row) => r.team, under = (r: Row) => r.under;
const T = (p: Partial<DataTableProps<Row>>) => <DataTable aria-label="People" rows={rows} columns={cols} rowKey={(r) => r.id} groupBy={team} {...p} />;
const lines = () => [...document.querySelectorAll<HTMLElement>('tbody tr:not([aria-hidden])')];
const names = () => lines().map((r) => (r.classList.contains('sg-table__band') ? `# ${r.querySelector('.sg-table__band-label')!.textContent}` : r.querySelector('th')?.textContent));
const heading = (name: string) => lines()[names().indexOf(`# ${name}`)];
const cell = (r: HTMLElement, i = 0) => r.querySelectorAll<HTMLElement>('th[data-r], td[data-r]')[i];
const press = (el: Element) => act(async () => { fireEvent.click(el); });
const key = (k: string, o = {}) => fireEvent.keyDown(document.activeElement!, { key: k, ...o });
const all = ['Dan', 'Fay', '# b', 'Alice', 'Cleo', '# ops', 'Bob', '# Unnamed group', 'Eve'];
afterEach(cleanup);

describe('DataTable: rows in groups (#715)', () => {
  it('without groupBy there is nothing of it', () => {
    const { container } = render(<T groupBy={undefined} collapsedGroups={['b']} />);
    expect(container.innerHTML).not.toMatch(/treegrid|band|aria-level|data-tree/);
  });

  it('rows in no group come first, then the groups by their first row; sorting keeps that and orders within', () => {
    const { rerender } = render(<T />);
    expect(names()).toEqual(all);
    rerender(<T sort={{ key: 'n', dir: 'desc' }} />);
    expect(names()).toEqual(['Dan', 'Fay', '# b', 'Cleo', 'Alice', '# ops', 'Bob', '# Unnamed group', 'Eve']);
    rerender(<T sort={{ key: 'n', dir: 'asc' }} />);
    expect(names()).toEqual(['Fay', 'Dan', '# b', 'Alice', 'Cleo', '# ops', 'Bob', '# Unnamed group', 'Eve']);
    rerender(<T sort={{ key: 'n', dir: 'asc' }} manualSort />);
    expect(names()).toEqual(all);
  });

  it('says its level, its place and its state, and counts the headings', () => {
    render(<T defaultCollapsedGroups={['ops']} />);
    const grid = screen.getByRole('treegrid'), at = (r: Element) => ['level', 'posinset', 'setsize', 'expanded'].map((a) => r.getAttribute(`aria-${a}`));
    expect(at(heading('b'))).toEqual(['1', '3', '5', 'true']);
    expect(at(heading('ops'))).toEqual(['1', '4', '5', 'false']);
    expect(at(lines()[3])).toEqual(['2', '1', '2', null]);
    expect(at(lines()[1])).toEqual(['1', '2', '5', null]);
    expect(lines().map((r) => +r.getAttribute('aria-rowindex')!)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
    expect(grid.getAttribute('aria-rowcount')).toBe('9');
  });

  it('a button folds a group, named by the heading; the one just folded comes last', async () => {
    const said = vi.fn();
    render(<T defaultCollapsedGroups={['gone']} onCollapsedGroupsChange={said} />);
    await press(screen.getByRole('button', { name: 'ops' }));
    expect(said).toHaveBeenLastCalledWith(['gone', 'ops']);
    await press(screen.getByRole('button', { name: 'b' }));
    expect(said).toHaveBeenLastCalledWith(['gone', 'ops', 'b']);
    expect(names()).toEqual(['Dan', 'Fay', '# b', '# ops', '# Unnamed group', 'Eve']);
    await press(screen.getByRole('button', { name: 'ops' }));
    expect(said).toHaveBeenLastCalledWith(['gone', 'b']);
    /* a press on the rest of the heading does nothing */
    await press(heading('b').querySelector('.sg-table__band-label')!);
    expect(said).toHaveBeenCalledTimes(3);
  });

  it('the label is given every row of the group in the order given, folded or not; labels.group names the button', () => {
    const label = vi.fn((k: string, r: readonly Row[]) => <i>{k}:{r.map((x) => x.name).join()}</i>);
    render(<T groupLabel={label} sort={{ key: 'n', dir: 'desc' }} collapsedGroups={['b']} labels={{ group: (k) => (k === 'ops' ? 'Operations' : undefined) }} />);
    expect(names()).toContain('# b:Alice,Cleo');
    expect(screen.getByRole('button', { name: 'Operations' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'b:Alice,Cleo' })).toBeTruthy();
  });

  it('counts the rows given, in words for assistive technology; none with rowCount, nor a total', () => {
    const { rerender } = render(<T collapsedGroups={['b']} childRows={under} />);
    const count = (n: string) => heading(n).querySelector('.sg-table__band-count');
    expect(count('b')!.querySelector('[aria-hidden]')!.textContent).toBe('2');
    expect(count('b')!.querySelector('.sg-visually-hidden')!.textContent).toBe('2 rows');
    expect(count('ops')!.querySelector('.sg-visually-hidden')!.textContent).toBe('1 row');
    rerender(<T rowCount={rows.length} />);
    expect(count('b')).toBeNull();
    expect(screen.getByRole('treegrid').getAttribute('aria-rowcount')).toBe('-1');
    rerender(<T locale="ko-KR" />);
    expect(count('b')!.querySelector('.sg-visually-hidden')!.textContent).toBe('2행');
    expect(names()).toContain('# 이름 없는 그룹');
  });

  it('chooses rows only: the header those shown, a range past the headings, never a heading', async () => {
    const said = vi.fn();
    const { rerender } = render(<T selectable collapsedGroups={['b']} selected={['a']} onSelectedChange={said} />);
    expect(heading('ops').querySelector('input')).toBeNull();
    expect(heading('ops').hasAttribute('aria-selected')).toBe(false);
    await press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(said).toHaveBeenLastCalledWith(['a', 'd', 'f', 'b', 'e']);
    act(() => cell(heading('ops')).focus());
    key('a', { ctrlKey: true });
    expect(said).toHaveBeenLastCalledWith(['a', 'd', 'f', 'b', 'e']);
    said.mockClear(); key(' ');
    expect(said).not.toHaveBeenCalled();
    rerender(<T selectable selected={[]} onSelectedChange={said} />);
    await press(screen.getByRole('checkbox', { name: 'Select row Fay' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select row Bob' }), { shiftKey: true });
    expect(said.mock.lastCall![0].toSorted()).toEqual(['a', 'b', 'c', 'f']);
    rerender(<T selectable rows={rows.filter((r) => r.team)} collapsedGroups={['b', 'ops', '']} />);
    expect((screen.getByRole('checkbox', { name: 'Select all rows' }) as HTMLInputElement).disabled).toBe(true);
    expect(document.querySelector('.sg-table__empty')).toBeNull();
  });

  it('is one cell to the arrow keys, which keep the column; Enter folds, F2 goes in and Escape comes out', () => {
    const said = vi.fn(), act1 = vi.fn();
    render(<T onCollapsedGroupsChange={said} onRowClick={act1} groupLabel={(k) => <>{k} <a href="#x">more</a></>} />);
    act(() => cell(lines()[1], 1).focus());
    key('ArrowDown');
    expect(document.activeElement).toBe(cell(heading('b more')));
    key('ArrowRight'); key('End');
    expect(document.activeElement).toBe(cell(heading('b more')));
    key('ArrowDown');
    expect(document.activeElement).toBe(cell(lines()[3], 1));
    key('ArrowUp'); key('F2');
    expect(document.activeElement!.className).toContain('sg-table__fold');
    key('Tab');
    expect(document.activeElement!.tagName).toBe('A');
    key('Escape');
    expect(document.activeElement).toBe(cell(heading('b more')));
    key('Enter');
    expect(said).toHaveBeenLastCalledWith(['b']);
    expect(act1).not.toHaveBeenCalled();
    key('ArrowDown');
    expect(document.activeElement).toBe(cell(heading('ops more')));
    expect(document.querySelectorAll('[role=treegrid] [tabindex="0"]')).toHaveLength(1);
  });

  it('a group folded with the focus in it hands it to its heading', async () => {
    const { rerender } = render(<T collapsedGroups={[]} childRows={under} openRows={['c']} />);
    act(() => cell(lines()[names().indexOf('Cal')], 1).focus());
    await act(async () => { rerender(<T collapsedGroups={['b']} childRows={under} openRows={['c']} />); });
    expect(document.activeElement).toBe(cell(heading('b')));
    key('ArrowDown'); key('ArrowDown');
    expect(document.activeElement).toBe(cell(lines()[names().indexOf('Bob')], 1));
  });

  it('a row filtered out of a group still open leaves the focus among the rows', async () => {
    const more = [...rows, { id: 'z', name: 'Zoe', n: 1, team: 'b' }];
    const { rerender } = render(<T rows={more} />);
    act(() => cell(lines()[names().indexOf('Cleo')], 1).focus());
    await act(async () => { rerender(<T rows={more.filter((r) => r.id !== 'c')} />); });
    expect(document.activeElement).toBe(cell(lines()[names().indexOf('Zoe')], 1));
  });

  it('gives the app rows alone: their index does not count headings, details and states ask for none', () => {
    const render1 = vi.fn((r: Row, { index }: { index: number }) => `${index} ${r.name}`), seen: unknown[] = [];
    const ask = (r: Row) => { seen.push(r); return undefined; };
    render(<T columns={[{ ...cols[0], render: render1 }, cols[1]]} rowState={ask} canExpand={(r) => { seen.push(r); return true; }} renderDetail={(r) => `about ${r.name}`} defaultExpanded={['b', 'ops']} />);
    expect(names().filter((x) => x && !x.startsWith('#'))).toEqual(['0 Dan', '1 Fay', '2 Alice', '3 Cleo', '4 Bob', '5 Eve']);
    expect(seen.every((r) => rows.includes(r as Row))).toBe(true);
    expect(document.querySelectorAll('.sg-table__detail')).toHaveLength(1);
  });

  it('copies the chosen rows shown, and nothing for a heading', () => {
    const copy = () => { const e = createEvent.copy(document.activeElement!); const setData = vi.fn(); Object.defineProperty(e, 'clipboardData', { value: { setData } }); fireEvent(document.activeElement!, e); return setData.mock.calls[0]?.[1]; };
    const { rerender } = render(<T copyable selectable selected={['a', 'b']} collapsedGroups={['b']} />);
    act(() => cell(heading('ops')).focus());
    expect(copy()).toBe('Bob\t9');
    rerender(<T copyable selectable selected={[]} />);
    expect(copy()).toBeUndefined();
  });

  it('CSV has every row in the table\'s order, without the headings', () => {
    const names1 = (o: object) => tableToCSV(rows, cols, { header: false, groupBy: team, ...o }).split('\r\n').map((l) => l.split(',')[0]);
    expect(names1({})).toEqual(['Dan', 'Fay', 'Alice', 'Cleo', 'Bob', 'Eve']);
    expect(names1({ sort: { key: 'n', dir: 'asc' }, childRows: under })).toEqual(['Fay', 'Dan', 'Alice', 'Cleo', 'Cal', 'Bob', 'Eve']);
  });

  it('hydrates as the server wrote it', async () => {
    const ui = <T selectable defaultCollapsedGroups={['b']} childRows={under} />, errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const box = document.createElement('div'); document.body.append(box); box.innerHTML = renderToString(ui);
    expect(box.querySelectorAll('.sg-table__band')).toHaveLength(3);
    errors.mockClear();   /* (React 18 warns of layout effects on a server, here with a document) */
    const recovered = vi.fn(); let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => { root = hydrateRoot(box, ui, { onRecoverableError: recovered }); });
    expect(recovered).not.toHaveBeenCalled(); expect(errors).not.toHaveBeenCalled();
    await act(async () => root.unmount()); box.remove(); errors.mockRestore();
  });
});
