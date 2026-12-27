/* #733: the table's items of the second whole-library review: keys, the sort ended by a hidden column, values that are no
   numbers, and what the column chooser says. The heights are in tests/e2e/spec/table-details.spec.mjs. */
import { StrictMode, useEffect, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { ColumnChooser, DataTable, tableToCSV, type Column } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
type R = { id: string; n?: number; kids?: R[] };
const ids: Column<R>[] = [{ key: 'id', header: 'Id' }, { key: 'n', header: 'N', sortable: true }];
const cell = (r: number, c: number) => document.querySelector<HTMLElement>(`[data-r="${r}"][data-c="${c}"]`)!;
const key = (k: string, more = {}) => fireEvent.keyDown(document.activeElement!, { key: k, ...more });

describe('the row\'s own button', () => {
  const rows: R[] = [{ id: 'a', kids: [{ id: 'a1' }] }, { id: 'b' }];
  it('Space chooses the row, as on a row with nothing under it; Enter opens it (R-363)', () => {
    const chosen = vi.fn(), opened = vi.fn();
    render(<DataTable<R> aria-label="t" rows={rows} columns={ids} rowKey={(r) => r.id} childRows={(r) => r.kids} selectable onSelectedChange={chosen} onOpenRowsChange={opened} />);
    const button = document.querySelector<HTMLElement>('.sg-table__kids')!;
    act(() => button.focus());
    expect(key(' ')).toBe(false);   /* the browser does not press the button too */
    expect(chosen).toHaveBeenLastCalledWith(['a']);
    expect(opened).not.toHaveBeenCalled();
  });
  it('and so it does beside a control of the app\'s, gone into with F2', () => {
    const chosen = vi.fn(), opened = vi.fn();
    render(<DataTable<R> aria-label="t" rows={rows} columns={[{ key: 'id', header: 'Id', render: (r) => <>{r.id}<a href="#x">x</a></> }, ids[1]]} rowKey={(r) => r.id} childRows={(r) => r.kids} selectable onSelectedChange={chosen} onOpenRowsChange={opened} />);
    act(() => cell(0, 1).focus()); key('F2');
    expect(document.activeElement).toBe(document.querySelector('.sg-table__kids'));
    expect(key(' ')).toBe(false);
    expect(chosen).toHaveBeenLastCalledWith(['a']); expect(opened).not.toHaveBeenCalled();
  });
  it('Space opens it where rows are not chosen', () => {
    render(<DataTable<R> aria-label="t" rows={rows} columns={ids} rowKey={(r) => r.id} childRows={(r) => r.kids} />);
    act(() => document.querySelector<HTMLElement>('.sg-table__kids')!.focus());
    expect(key(' ')).toBe(true);
  });
  it('Escape comes back to the cell when the control beside the button has gone meanwhile (R-366)', () => {
    const outside = vi.fn();
    const T = ({ link }: { link: boolean }) => (
      <div onKeyDown={(e) => { if (!e.defaultPrevented) outside(e.key); }}>
        <DataTable<R> aria-label="t" rows={rows} columns={[{ key: 'id', header: 'Id', render: (r) => <>{r.id}{link && <a href="#x">x</a>}</> }, ids[1]]} rowKey={(r) => r.id} childRows={(r) => r.kids} />
      </div>);
    const { rerender } = render(<T link />);
    act(() => cell(0, 0).focus()); key('F2');
    expect(document.activeElement).toBe(document.querySelector('.sg-table__kids'));
    rerender(<T link={false} />);
    outside.mockClear(); key('Escape');
    expect(document.activeElement).toBe(cell(0, 0));
    expect(outside).not.toHaveBeenCalled();
    /* out of the cell, Escape is the page's again */
    key('Escape'); expect(outside).toHaveBeenCalledWith('Escape');
  });
});

it('Page Down leaves out the room the summary rows take, as it is when the key is pressed (R-364)', () => {
  const size = (q: string, h: number) => (el: Element) => (el.matches(q) ? h : null);
  let box = 300;
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return size('.sg-table', box)(this) ?? 0; });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return size('thead', 36)(this) ?? size('.sg-table__pinned', 132)(this) ?? 44; });
  render(<DataTable<R> aria-label="t" rows={Array.from({ length: 40 }, (_, i) => ({ id: `r${i}` }))} pinnedRows={[{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }]} columns={ids} rowKey={(r) => r.id} maxHeight={300} />);
  act(() => cell(3, 0).focus());
  key('PageDown'); expect(document.activeElement).toBe(cell(5, 0));   /* 132 px of rows in sight: 3, less one kept */
  act(() => cell(-1, 0).focus()); key('PageDown'); expect(document.activeElement).toBe(cell(4, 0));   /* from the header: past the summary rows */
  key('ArrowDown');
  box = 520; key('PageDown'); expect(document.activeElement).toBe(cell(12, 0));
});

it('a control a cell brings by its own state leaves the grid one stop, and its watch ends (R-365)', async () => {
  let come = () => {};
  const Late = ({ first }: { first: boolean }) => { const [on, set] = useState(false); useEffect(() => { if (first) come = () => set(true); }, []); return on ? <button>late</button> : <>text</>; };
  render(<DataTable<R> aria-label="t" rows={[{ id: 'a' }, { id: 'b' }]} columns={[ids[0], { key: 'n', header: 'N', render: (r) => <Late first={r.id === 'b'} /> }]} rowKey={(r) => r.id} />);
  await act(async () => come());
  expect(screen.getByText('late').tabIndex).toBe(-1);
  expect(document.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  /* with the control itself the stop, nothing goes on answering its own change */
  const set = vi.spyOn(HTMLElement.prototype, 'tabIndex', 'set');
  await act(async () => screen.getByText('late').focus());
  expect(screen.getByText('late').tabIndex).toBe(0);
  const n = set.mock.calls.length;
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  expect(set.mock.calls.length).toBe(n);
});

it('a control that comes and goes in the cell that is the stop: one stop each time (R-365)', async () => {
  let set = (_: boolean) => {};
  const Turn = () => { const [on, s] = useState(false); set = s; return on ? <button>x</button> : <>text</>; };
  render(<DataTable<R> aria-label="t" rows={[{ id: 'a' }]} columns={[{ key: 'id', header: 'Id', render: () => <Turn /> }, ids[1]]} rowKey={(r) => r.id} />);
  const stops = () => [...document.querySelectorAll<HTMLElement>('button, [data-r]')].filter((x) => x.tabIndex === 0);
  act(() => { cell(0, 0).focus(); cell(0, 0).blur(); });
  expect(stops()).toEqual([cell(0, 0)]);
  await act(async () => set(true)); expect(stops()).toEqual([screen.getByText('x')]);
  await act(async () => set(false)); expect(stops()).toEqual([cell(0, 0)]);
});

it('a control hidden in place gives the stop back to its cell, and one that goes with the focus in it, the focus (R-365, R-366)', async () => {
  let hide = (_: boolean) => {}, drop = () => {};
  const One = () => { const [h, s] = useState(false); hide = s; return <button hidden={h}>one</button>; };
  const Two = () => { const [on, s] = useState(true); drop = () => s(false); return <>{on && <button>two</button>}<button>three</button></>; };
  render(<DataTable<R> aria-label="t" rows={[{ id: 'a' }]} columns={[{ key: 'id', header: 'Id', render: () => <One /> }, { key: 'n', header: 'N', render: () => <Two /> }]} rowKey={(r) => r.id} />);
  act(() => { screen.getByText('one').focus(); screen.getByText('one').blur(); });
  await act(async () => hide(true));
  expect(cell(0, 0).tabIndex).toBe(0);
  act(() => cell(0, 1).focus()); key('F2');
  expect(document.activeElement).toBe(screen.getByText('two'));
  await act(async () => drop());
  expect(document.activeElement).toBe(cell(0, 1));   /* not 'three', the one left */
});

it('what is in a cell stays as only some rows come to be drawn, or all (R-302)', () => {
  const cols = (auto: boolean): Column<R>[] => [{ key: 'id', header: 'Id', render: (r) => <Draft id={r.id} /> }, ...(auto ? [{ key: 'n', header: 'N', width: 'auto' as const }] : [])];
  const Draft = ({ id }: { id: string }) => { const [v, set] = useState(''); return <input aria-label={id} value={v} onChange={(e) => set(e.target.value)} />; };
  const T = ({ auto }: { auto: boolean }) => <DataTable<R> aria-label="t" rows={Array.from({ length: 90 }, (_, i) => ({ id: `r${i}` }))} columns={cols(auto)} rowKey={(r) => r.id} maxHeight={300} />;
  const { rerender } = render(<T auto={false} />);
  fireEvent.change(screen.getByLabelText('r0'), { target: { value: 'draft' } });
  rerender(<T auto />); expect((screen.getByLabelText('r0') as HTMLInputElement).value).toBe('draft');
});

it('a hidden column ends its sort once, in StrictMode too, and again for another (R-424)', () => {
  const said = vi.fn(), cols: Column<R>[] = [{ key: 'id', header: 'Id', sortable: true }, ids[1]];
  const T = ({ by }: { by: string }) => <StrictMode><DataTable<R> aria-label="t" rows={[{ id: 'a' }]} columns={[...cols, { key: 'z', header: 'Z' }]} rowKey={(r) => r.id} hiddenColumns={['id', 'n']} sort={{ key: by, dir: 'asc' }} onSortChange={said} /></StrictMode>;
  const { rerender } = render(<T by="n" />);
  expect(said.mock.calls).toEqual([[null]]);
  rerender(<T by="id" />);
  expect(said).toHaveBeenCalledTimes(2);
});

it('a number that is not finite is empty: shown, sorted and written so (R-425)', () => {
  const rows: R[] = [{ id: 'inf', n: Infinity }, { id: 'one', n: 1 }, { id: 'nan', n: NaN }, { id: 'neg', n: -Infinity }];
  render(<DataTable<R> aria-label="t" rows={rows} columns={ids} rowKey={(r) => r.id} defaultSort={{ key: 'n', dir: 'desc' }} />);
  expect([0, 1, 2, 3].map((r) => cell(r, 0).textContent)).toEqual(['one', 'inf', 'nan', 'neg']);
  expect(cell(1, 1).textContent).toBe('–None');
  expect(tableToCSV(rows, ids, { header: false })).toBe('inf,\r\none,1\r\nnan,\r\nneg,');
});

describe('ColumnChooser says what the table shows', () => {
  const cols: Column<R>[] = [{ key: 'name', header: 'Name', sticky: true }, { key: 'cost', header: 'Cost', group: 'G' }, { key: 'fix', header: 'Fix', group: 'G', hideable: false }, { key: 'l1', header: 'L1', group: 'Locked', hideable: false }, { key: 'l2', header: 'L2', group: 'Locked', hideable: false }];
  const Host = ({ first, said }: { first: string[]; said?: (k: string[]) => void }) => { const [h, set] = useState(first); return <ColumnChooser<R> columns={cols} hidden={h} onHiddenChange={(k) => { set(k); said?.(k); }} />; };
  const box = (name: string) => within(screen.getByRole('dialog')).getByRole('checkbox', { name }) as HTMLInputElement;
  it('a locked column hidden by the app is not shown, is counted so, and can be put back (R-346)', () => {
    const said = vi.fn();
    render(<Host first={['name']} said={said} />);
    const button = screen.getByRole('button');
    expect(button.textContent).toBe('Columns 4/5');
    fireEvent.click(button);
    expect([box('Name').checked, box('Name').disabled]).toEqual([false, false]);
    /* hiding another keeps it hidden */
    fireEvent.click(box('Cost')); expect(said).toHaveBeenLastCalledWith(['name', 'cost']);
    fireEvent.click(box('Name')); expect(said).toHaveBeenLastCalledWith(['cost']);
    expect([box('Name').checked, box('Name').disabled]).toEqual([true, true]);
  });
  it('a group\'s box counts all its columns, and changes those it may (R-432)', () => {
    render(<Host first={[]} />);
    fireEvent.click(screen.getByRole('button'));
    expect([box('Locked').checked, box('Locked').disabled]).toEqual([true, true]);
    expect([box('G').checked, box('G').disabled]).toEqual([true, false]);
    fireEvent.click(box('G'));   /* the locked one stays */
    expect([box('G').checked, box('G').indeterminate, box('Cost').checked, box('Fix').checked]).toEqual([false, true, false, true]);
    fireEvent.click(box('G'));
    expect([box('G').checked, box('Cost').checked]).toEqual([true, true]);
  });
});
