/* Rows under rows of a DataTable (#715): what is rendered, chosen, copied, written and reported. jsdom lays nothing out;
   the motion, the indent, the window over many rows and the scroll are in tests/e2e/spec/table-children.spec.mjs. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { renderToString } from 'react-dom/server';
import { DataTable, tableToCSV, type Column, type DataTableProps } from '../src';

type Row = { id: string; name: string; n: number; under?: Row[] };
const rows: Row[] = [
  { id: 'a', name: 'Alice', n: 1, under: [
    { id: 'a1', name: 'Ann', n: 3 },
    { id: 'a2', name: 'Abe', n: 9, under: [{ id: 'a2x', name: 'Ada', n: 40 }] },
    { id: 'a3', name: 'Amy', n: 5 },
  ] },
  { id: 'b', name: 'Bob', n: 2, under: [] },
  { id: 'c', name: 'Cleo', n: 0, under: [{ id: 'c1', name: 'Cal', n: 7 }] },
];
const cols: Column<Row>[] = [{ key: 'name', header: 'Name', sortable: true }, { key: 'n', header: 'Count', align: 'end', sortable: true }];
const under = (r: Row) => r.under;
const T = (p: Partial<DataTableProps<Row>>) => <DataTable aria-label="People" rows={rows} columns={cols} rowKey={(r) => r.id} childRows={under} {...p} />;
const button = (name: string) => screen.getByRole('button', { name: `Rows under ${name}` });
const press = (el: Element) => act(async () => { fireEvent.click(el); });
const lines = () => [...document.querySelectorAll('tbody tr:not([aria-hidden])')];
const names = () => lines().map((r) => (r.classList.contains('sg-table__detail') ? '+' : r.querySelector('.sg-table__branch-text')?.textContent));
const line = (name: string) => lines()[names().indexOf(name)];
const cell = (name: string, i = 0) => line(name).querySelectorAll<HTMLElement>('th, td:not(.sg-table__check):not(.sg-table__toggle)')[i];
afterEach(cleanup);

describe('DataTable: rows under rows (#715)', () => {
  it('without childRows there is nothing of it: a grid, as before', () => {
    const { container } = render(<T childRows={undefined} openRows={['a']} />);
    expect(container.innerHTML).not.toMatch(/treegrid|branch|kids|aria-level|data-tree|Rows under/);
    expect(screen.getByRole('grid')).toBeTruthy();
  });

  it('opens and closes by its button; the level, the place among siblings and the state are on the row', async () => {
    const onOpen = vi.fn();
    render(<T onOpenRowsChange={onOpen} />);
    expect(names()).toEqual(['Alice', 'Bob', 'Cleo']);
    expect(screen.queryByRole('button', { name: 'Rows under Bob' })).toBeNull();   /* an empty array: none */
    expect(line('Bob').hasAttribute('aria-expanded')).toBe(false);
    await press(button('Alice'));
    await press(button('Abe'));
    expect(names()).toEqual(['Alice', 'Ann', 'Abe', 'Ada', 'Amy', 'Bob', 'Cleo']);
    expect(lines().map((r) => ['level', 'posinset', 'setsize', 'expanded', 'rowindex'].map((a) => r.getAttribute(`aria-${a}`) ?? '-').join(' '))).toEqual([
      '1 1 3 true 2', '2 1 3 - 3', '2 2 3 true 4', '3 1 1 - 5', '2 3 3 - 6', '1 2 3 - 7', '1 3 3 false 8']);
    expect(screen.getByRole('treegrid').getAttribute('aria-rowcount')).toBe('8');
    await press(button('Alice'));
    expect(names()).toEqual(['Alice', 'Bob', 'Cleo']);
    expect(onOpen.mock.calls).toEqual([[['a']], [['a', 'a2']], [['a2']]]);
    await waitFor(() => expect(document.querySelector('.sg-table__gone')).toBeNull());
    /* what was open inside it still is */
    await press(button('Alice'));
    expect(names()).toContain('Ada');
  });

  it('controlled: only what is given is open, and keys that open nothing are kept', async () => {
    const onOpen = vi.fn();
    render(<T openRows={['zz', 'b', 'c']} onOpenRowsChange={onOpen} />);
    expect(names()).toEqual(['Alice', 'Bob', 'Cleo', 'Cal']);
    await press(button('Alice'));
    expect(onOpen).toHaveBeenCalledWith(['zz', 'b', 'c', 'a']);
    expect(names()).toHaveLength(4);
  });

  it('sorts siblings among themselves, at every level; manualSort leaves them', async () => {
    const { rerender } = render(<T defaultOpenRows={['a', 'a2']} sort={{ key: 'n', dir: 'desc' }} />);
    expect(names()).toEqual(['Bob', 'Alice', 'Abe', 'Ada', 'Amy', 'Ann', 'Cleo']);
    rerender(<T sort={{ key: 'n', dir: 'desc' }} manualSort />);
    expect(names()).toEqual(['Alice', 'Ann', 'Abe', 'Ada', 'Amy', 'Bob', 'Cleo']);
  });

  it('a row is chosen alone; the header and Ctrl+A choose the rows shown, and keep the rest', async () => {
    const onSel = vi.fn();
    render(<T selectable defaultOpenRows={['a']} defaultSelected={['c1']} onSelectedChange={onSel} />);
    const box = (name: string) => screen.getByRole('checkbox', { name: `Select row ${name}` });
    await press(box('Alice'));
    expect(onSel).toHaveBeenLastCalledWith(['c1', 'a']);
    expect(line('Ann').getAttribute('aria-selected')).toBe('false');
    await press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(onSel).toHaveBeenLastCalledWith(['c1', 'a', 'a1', 'a2', 'a3', 'b', 'c']);
    await press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(onSel).toHaveBeenLastCalledWith(['c1']);
    act(() => button('Alice').focus());
    fireEvent.keyDown(button('Alice'), { key: 'a', ctrlKey: true });
    expect(onSel.mock.lastCall![0]).toHaveLength(7);
    /* closed, they stay chosen */
    await press(button('Alice'));
    expect(onSel).toHaveBeenCalledTimes(4);
  });

  it('Ctrl+A works from the button of a cell with a link too', () => {
    const onSel = vi.fn();
    render(<T selectable onSelectedChange={onSel} columns={[{ key: 'name', header: 'Name', render: (r) => <a href="#x">{r.name}</a> }]} />);
    act(() => button('Alice').focus());
    fireEvent.keyDown(button('Alice'), { key: 'a', ctrlKey: true });
    expect(onSel).toHaveBeenCalledWith(['a', 'b', 'c']);
  });

  it('copies the chosen rows shown; CSV writes every row, each after the one above it', () => {
    render(<T copyable selectable defaultOpenRows={['a']} defaultSelected={['a2x', 'a3', 'a']} />);
    act(() => cell('Ann').focus());
    const e = createEvent.copy(cell('Ann')), setData = vi.fn();
    Object.defineProperty(e, 'clipboardData', { value: { setData } });
    fireEvent(cell('Ann'), e);
    expect(setData).toHaveBeenCalledWith('text/plain', 'Alice\t1\r\nAmy\t5');
    expect(tableToCSV(rows, cols, { childRows: under, header: false, sort: { key: 'n', dir: 'desc' } }).split('\r\n')).toEqual(['Bob,2', 'Alice,1', 'Abe,9', 'Ada,40', 'Amy,5', 'Ann,3', 'Cleo,0', 'Cal,7']);
    expect(tableToCSV(rows, cols, { header: false }).split('\r\n')).toHaveLength(3);
  });

  it('a chain of 20,000 rows is written, scaled and drawn', () => {
    let top: Row | undefined;
    for (let i = 19_999; i >= 0; i--) top = { id: `k${i}`, name: `K${i}`, n: i || 10_000, under: top && [top] };
    expect(tableToCSV([top!], cols, { childRows: under, header: false }).split('\r\n')).toHaveLength(20_000);
    render(<T rows={[top!]} columns={[cols[0], { key: 'n', header: 'Count', meter: {} }]} />);
    expect(document.querySelector<HTMLElement>('.sg-table__meter-fill')!.style.width).toBe('50%');   /* of 19,999, the last one's, not open */
  });

  it('Enter on the first cell opens and closes, over onRowClick; elsewhere it is the row\'s; arrows only move', async () => {
    const onRow = vi.fn();
    render(<T onRowClick={onRow} columns={[{ key: 'name', header: 'Name', render: (r) => <a href="#x">{r.name}</a> }, cols[1]]} />);
    act(() => cell('Alice').focus());
    expect(document.activeElement).toBe(cell('Alice'));   /* a button and a link: the cell keeps the focus */
    await act(async () => { fireEvent.keyDown(cell('Alice'), { key: 'Enter' }); });
    expect(names()).toContain('Ann');
    expect(onRow).not.toHaveBeenCalled();
    fireEvent.keyDown(cell('Alice'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(cell('Alice', 1));
    fireEvent.keyDown(cell('Alice', 1), { key: 'Enter' });
    expect(onRow).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(cell('Alice', 1), { key: 'ArrowLeft' });
    expect(names()).toContain('Ann');
    fireEvent.keyDown(cell('Alice'), { key: 'F2' });
    expect(document.activeElement).toBe(button('Alice'));
  });

  it('closed with the focus in a row under it: the nearest row still shown has it', async () => {
    const { rerender } = render(<T openRows={['a', 'a2']} />);
    act(() => cell('Ada', 1).focus());
    await act(async () => { rerender(<T openRows={['a']} />); });
    expect(document.activeElement).toBe(button('Abe'));
    act(() => cell('Amy', 1).focus());
    await act(async () => { rerender(<T openRows={[]} />); });
    expect(document.activeElement).toBe(button('Alice'));
    expect(document.querySelectorAll('tr:not([inert]) [tabindex="0"]')).toHaveLength(1);
  });

  it('a row with details too: they come first, then the rows under it', async () => {
    render(<T renderDetail={(r) => <p>More on {r.name}</p>} expanded={['a', 'a1']} openRows={['a']} />);
    expect(names()).toEqual(['Alice', '+', 'Ann', '+', 'Abe', 'Amy', 'Bob', 'Cleo']);
    expect(screen.getByRole('button', { name: 'Details for Ann' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('rows folding away are out of the grid, and drawn with the index they had', async () => {
    const seen: number[] = [];
    render(<T defaultOpenRows={['a']} selectable defaultSelected={['a1']} columns={[{ key: 'name', header: 'Name', render: (r, { index }) => { seen.push(index); return r.name; } }]} />);
    HTMLElement.prototype.getBoundingClientRect = function () { const y = 44 * ((this as HTMLTableRowElement).rowIndex ?? 0); return { top: y, bottom: y + 44, left: 0, right: 100, width: 100, height: 44, x: 0, y: 0, toJSON: () => '' }; };
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(44), top = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return 44 * ((this as HTMLTableRowElement).rowIndex ?? 0); });
    try {
      act(() => { fireEvent.click(button('Alice')); });
      const gone = [...document.querySelectorAll('.sg-table__gone')];
      expect(gone.length).toBe(3);
      expect(gone.every((r) => r.getAttribute('aria-hidden') === 'true' && r.hasAttribute('inert') && !r.querySelector('[data-r], [id]'))).toBe(true);
      expect(gone[0].getAttribute('aria-selected')).toBe('true');
      expect(Math.min(...seen)).toBe(0);
    } finally { height.mockRestore(); top.mockRestore(); delete (HTMLElement.prototype as Partial<HTMLElement>).getBoundingClientRect; }
  });

  it('what is in a cell keeps its state while its row folds away; several closed at once, or with a detail, just go', async () => {
    const mounts = vi.fn();
    const Note = ({ id }: { id: string }) => { useEffect(() => { mounts(id); }, [id]); return <input aria-label={`Note ${id}`} />; };
    HTMLElement.prototype.getBoundingClientRect = function () { const y = 44 * ((this as HTMLTableRowElement).rowIndex ?? 0); return { top: y, bottom: y + 44, left: 0, right: 100, width: 100, height: 44, x: 0, y: 0, toJSON: () => '' }; };
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(44), top = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return 44 * ((this as HTMLTableRowElement).rowIndex ?? 0); });
    const gone = () => document.querySelectorAll('.sg-table__gone').length;
    const P = (p: Partial<DataTableProps<Row>>) => <T columns={[cols[0], { key: 'n', header: 'Note', render: (r) => <Note id={r.id} /> }]} {...p} />;
    try {
      const { rerender } = render(<P openRows={['a']} />);
      const field = screen.getByLabelText<HTMLInputElement>('Note a1');
      field.value = 'kept';
      mounts.mockClear();
      act(() => rerender(<P openRows={[]} />));
      expect(gone()).toBe(3);
      expect(document.contains(field) && field.value).toBe('kept');
      expect(mounts).not.toHaveBeenCalled();
      for (const [from, to] of [
        [{ openRows: ['a', 'a2'] }, { openRows: [] }],
        [{ openRows: ['a'], expanded: ['a1'] }, { openRows: [], expanded: [] }],
      ] as Partial<DataTableProps<Row>>[][]) {
        cleanup();
        const q = render(<P renderDetail={() => 'More'} {...from} />);
        act(() => q.rerender(<P renderDetail={() => 'More'} {...to} />));
        expect([names().length, gone()]).toEqual([3, 0]);
      }
      /* a detail asked for that the row cannot show is no reason */
      cleanup();
      const q = render(<P renderDetail={() => 'More'} canExpand={() => false} expanded={['a1']} openRows={['a']} />);
      act(() => q.rerender(<P renderDetail={() => 'More'} canExpand={() => false} expanded={['a1']} openRows={[]} />));
      expect(gone()).toBe(3);
    } finally { height.mockRestore(); top.mockRestore(); delete (HTMLElement.prototype as Partial<HTMLElement>).getBoundingClientRect; }
  });

  it('closed with the focus in a popover of a row under it: both go at once, and the row above has the focus', async () => {
    HTMLElement.prototype.getBoundingClientRect = function () { const y = 44 * ((this as HTMLTableRowElement).rowIndex ?? 0); return { top: y, bottom: y + 44, left: 0, right: 100, width: 100, height: 44, x: 0, y: 0, toJSON: () => '' }; };
    const P = ({ open }: { open: string[] }) => <T openRows={open} columns={[cols[0], { key: 'n', header: 'Note', render: (r) => <><button type="button">Note {r.id}</button>{r.id === 'a1' && createPortal(<input aria-label="Popped" />, document.querySelector('.sg-table') ?? document.body)}</> }]} />;
    try {
      const { rerender } = render(<P open={[]} />);
      rerender(<P open={['a']} />);
      act(() => screen.getByRole('button', { name: 'Note a1' }).focus());
      act(() => screen.getByLabelText('Popped').focus());
      await act(async () => { rerender(<P open={[]} />); });
      expect(screen.queryByLabelText('Popped')).toBeNull();
      expect(document.activeElement).toBe(button('Alice'));
    } finally { delete (HTMLElement.prototype as Partial<HTMLElement>).getBoundingClientRect; }
  });

  it('as many of the rows folding away are drawn as the window could show', () => {
    const many: Row[] = [{ id: 'm', name: 'Mo', n: 0, under: Array.from({ length: 100 }, (_, i) => ({ id: `m${i}`, name: `M${i}`, n: i })) }], was = window.innerHeight;
    HTMLElement.prototype.getBoundingClientRect = function () { const y = 44 * ((this as HTMLTableRowElement).rowIndex ?? 0); return { top: y, bottom: y + 44, left: 0, right: 100, width: 100, height: 44, x: 0, y: 0, toJSON: () => '' }; };
    window.innerHeight = 2640;
    try {
      render(<T rows={many} defaultOpenRows={['m']} />);
      act(() => { fireEvent.click(button('Mo')); });
      expect(document.querySelectorAll('.sg-table__gone')).toHaveLength(61);
    } finally { window.innerHeight = was; delete (HTMLElement.prototype as Partial<HTMLElement>).getBoundingClientRect; }
  });

  it('names: the app\'s own, and Korean', () => {
    render(<T labels={{ childRows: (r) => (r.id === 'a' ? 'Steps of Alice' : ' ') }} />);
    expect(screen.getByRole('button', { name: 'Steps of Alice' })).toBeTruthy();
    expect(button('Cleo')).toBeTruthy();
    cleanup();
    render(<T locale="ko-KR" />);
    expect(screen.getByRole('button', { name: 'Alice 하위 행' })).toBeTruthy();
  });

  it('a page of a server\'s rows says its total is not known; rendered on the server with rows open', () => {
    render(<T rowCount={500} />);
    expect(screen.getByRole('treegrid').getAttribute('aria-rowcount')).toBe('-1');
    const html = renderToString(<T defaultOpenRows={['a']} />);
    expect(html).toContain('Ann');
    expect(html).toContain('aria-level="2"');
  });
});
