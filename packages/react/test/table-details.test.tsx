/* Rows of a DataTable that open (#31): what is rendered and reported. jsdom lays nothing out; the motion, the window over
   thousands of rows and the width are in tests/e2e/spec/table-details.spec.mjs. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { useState } from 'react';
import { DataTable, ThemeProvider, createTheme, tableToCSV, type Column, type DataTableProps } from '../src';

type Row = { id: string; name: string; n: number };
const rows: Row[] = [{ id: 'a', name: 'Alice', n: 3 }, { id: 'b', name: 'Bob', n: 1 }, { id: 'c', name: 'Cleo', n: 2 }];
const cols: Column<Row>[] = [{ key: 'name', header: 'Name', sortable: true }, { key: 'n', header: 'Count', align: 'end', sortable: true }];
const detail = vi.fn((r: Row) => <p>More on {r.name} <a href="#x">Open {r.id}</a></p>);
const T = (p: Partial<DataTableProps<Row>>) => <DataTable aria-label="People" rows={rows} columns={cols} rowKey={(r) => r.id} renderDetail={detail} {...p} />;
const button = (name: string) => screen.getByRole('button', { name: `Details for ${name}` });
const press = (el: Element) => act(async () => { fireEvent.click(el); });
/* the rows as they stand: a row's name, or "+" and its detail's */
const order = () => [...document.querySelectorAll('tbody tr')].map((r) => (r.classList.contains('sg-table__detail') ? `+${/More on (\w+)/.exec(r.textContent!)?.[1]}` : r.querySelector('th')!.textContent));
afterEach(() => { cleanup(); detail.mockClear(); });

describe('DataTable: rows that open (#31)', () => {
  it('without renderDetail there is nothing of it, whatever else is given', () => {
    const { container } = render(<T renderDetail={undefined} expanded={['a']} canExpand={() => true} />);
    expect(container.innerHTML).not.toMatch(/detail|toggle|_tbl-own|_tbl-view|data-open|Details/);
    expect(screen.getAllByRole('columnheader')).toHaveLength(2);
  });

  it('opens and closes by its button: the content under the row, called for open rows only', async () => {
    const onChange = vi.fn();
    render(<T onExpandedChange={onChange} />);
    expect(detail).not.toHaveBeenCalled();
    expect(button('Alice').getAttribute('aria-expanded')).toBe('false');
    expect(button('Alice').hasAttribute('aria-controls')).toBe(false);
    await press(button('Bob'));
    expect(order()).toEqual(['Alice', 'Bob', '+Bob', 'Cleo']);
    expect(detail.mock.calls.every(([r]) => r.id === 'b')).toBe(true);
    expect(button('Bob').getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(button('Bob').getAttribute('aria-controls')!)?.textContent).toContain('More on Bob');
    await press(button('Alice'));
    expect(onChange.mock.calls).toEqual([[['b']], [['b', 'a']]]);
    await press(button('Bob'));
    expect(onChange).toHaveBeenLastCalledWith(['a']);
    /* it folds away, out of the grid's count and of reach at once, and is then gone */
    await waitFor(() => expect(order()).toEqual(['Alice', '+Alice', 'Bob', 'Cleo']));
  });

  it('a row that can no longer open closes at once, and is not asked for what it shows', async () => {
    const strict = vi.fn((r: Row & { more?: string }) => <p>More on {r.name} {r.more!.toUpperCase()}</p>);
    const P = ({ more }: { more?: string }) => <DataTable aria-label="People" rows={rows.map((r) => ({ ...r, more }))} columns={cols} rowKey={(r) => r.id} defaultExpanded={['a']} renderDetail={strict} canExpand={(r) => r.more !== undefined} />;
    const { rerender } = render(<P more="x" />);
    expect(order()).toEqual(['Alice', '+Alice', 'Bob', 'Cleo']);
    rerender(<P />);
    expect(order()).toEqual(['Alice', 'Bob', 'Cleo']);
    rerender(<P more="y" />);
    expect(order()).toEqual(['Alice', '+Alice', 'Bob', 'Cleo']);
  });

  it('a control that comes into an open row later is no tab stop of its own', async () => {
    let show = () => {};
    const Late = () => { const [on, set] = useState(false); show = () => set(true); return on ? <button type="button">Later</button> : <span>Loading</span>; };
    render(<T defaultExpanded={['a']} renderDetail={() => <Late />} />);
    await act(async () => { show(); });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Later' }).tabIndex).toBe(-1));
    /* nor one that puts itself back in the tab order */
    await act(async () => { screen.getByRole('button', { name: 'Later' }).tabIndex = 0; });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Later' }).tabIndex).toBe(-1));
    expect(document.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  });

  it('closed with the focus in it, then opened again: the button is the one stop, and keeps the focus', async () => {
    const App = () => { const [open, setOpen] = useState<string[]>(['a']); return <><button type="button" onClick={() => setOpen((o) => (o.length ? [] : ['a']))}>App</button><T expanded={open} /></>; };
    render(<App />);
    act(() => screen.getByRole('link', { name: 'Open a' }).focus());
    await press(screen.getByRole('button', { name: 'App' }));
    expect(document.activeElement).toBe(button('Alice'));
    await press(screen.getByRole('button', { name: 'App' }));
    expect(document.activeElement).toBe(button('Alice'));
    expect(button('Alice').tabIndex).toBe(0);
    expect(document.querySelectorAll('[role=grid] [tabindex="0"]')).toHaveLength(1);
  });

  it('several closed at once with the focus in a table in one of them: that row\'s button has it', async () => {
    const Inner = () => <DataTable aria-label="Inner" rows={rows} columns={cols} rowKey={(r) => r.id} />;
    const P = ({ open }: { open: string[] }) => <T expanded={open} renderDetail={() => <Inner />} />;
    const { rerender } = render(<P open={['a', 'b']} />);
    const inner = screen.getAllByRole('grid', { name: 'Inner' })[1];
    act(() => within(inner).getAllByRole('rowheader')[2].focus());
    await act(async () => { rerender(<P open={[]} />); });
    expect(document.activeElement).toBe(button('Bob'));
    /* and with the rows in another order in the same update */
    const Q = ({ open, up }: { open: string[]; up?: boolean }) => <T rows={up ? [...rows].reverse() : rows} expanded={open} />;
    cleanup(); const q = render(<Q open={['a', 'b', 'c']} />);
    act(() => screen.getByRole('link', { name: 'Open c' }).focus());
    await act(async () => { q.rerender(<Q open={[]} up />); });
    expect(document.activeElement).toBe(button('Cleo'));
  });

  it('a table in a detail closes several of its own: its own row\'s button has the focus', async () => {
    const Inner = ({ open }: { open: string[] }) => <DataTable aria-label="Inner" rows={rows.map((r) => ({ ...r, id: `in-${r.id}` }))} columns={cols} rowKey={(r) => r.id} expanded={open} renderDetail={detail} labels={{ detail: (r) => `Inner ${r.name}` }} />;
    const P = ({ open }: { open: string[] }) => <T expanded={['b']} renderDetail={() => <Inner open={open} />} />;
    const { rerender } = render(<P open={['in-a', 'in-b', 'in-c']} />);
    act(() => screen.getByRole('link', { name: 'Open in-c' }).focus());
    await act(async () => { rerender(<P open={[]} />); });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Inner Cleo' }));
  });

  it('a press on a <summary> in a cell is not onRowClick\'s', () => {
    const onRow = vi.fn();
    render(<T onRowClick={onRow} columns={[{ ...cols[0], render: (r) => <details><summary>{r.name} more</summary></details> }, cols[1]]} />);
    fireEvent.click(screen.getByText('Bob more'));
    expect(onRow).not.toHaveBeenCalled();
  });

  it('a <summary> in the content is one of its controls', async () => {
    render(<T defaultExpanded={['a']} renderDetail={() => <details><summary>More</summary>Text</details>} />);
    const s = screen.getByText('More'), cell = document.querySelector('.sg-table__detail-cell') as HTMLElement;
    expect(s.tabIndex).toBe(-1);
    act(() => cell.focus()); fireEvent.keyDown(cell, { key: 'F2' });
    expect(document.activeElement).toBe(s);
  });

  it('a column may be called "open", beside a group', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<T columns={[{ key: 'open', header: 'Open', render: (r) => r.name }, { ...cols[1], group: 'G' }]} />);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it('a press on the row opens nothing, and is onRowClick\'s; one on the button is not', async () => {
    const onRow = vi.fn(), onChange = vi.fn();
    render(<T onRowClick={onRow} onExpandedChange={onChange} />);
    await press(screen.getByRole('rowheader', { name: 'Alice' }));
    expect(onRow).toHaveBeenCalledTimes(1); expect(onChange).not.toHaveBeenCalled();
    await press(button('Alice'));
    expect(onRow).toHaveBeenCalledTimes(1); expect(onChange).toHaveBeenCalledTimes(1);
    await press(screen.getByText(/More on Alice/));
    expect(onRow).toHaveBeenCalledTimes(1);
  });

  it('controlled: an app that keeps one open, one that declines, and keys of no row kept', async () => {
    const One = () => { const [open, setOpen] = useState<string[]>(['a']); return <T expanded={open} onExpandedChange={(k) => setOpen(k.slice(-1))} />; };
    render(<One />);
    await press(button('Cleo'));
    await waitFor(() => expect(order()).toEqual(['Alice', 'Bob', 'Cleo', '+Cleo']));
    cleanup();
    const onChange = vi.fn();
    render(<T expanded={['gone', 'b']} onExpandedChange={onChange} />);
    await press(button('Alice'));
    expect(onChange).toHaveBeenLastCalledWith(['gone', 'b', 'a']);
    expect(order()).toEqual(['Alice', 'Bob', '+Bob', 'Cleo']);
  });

  it('canExpand: no button, an open key waits until the row can', () => {
    const { rerender } = render(<T defaultExpanded={['b']} canExpand={(r) => r.id !== 'b'} />);
    expect(screen.queryByRole('button', { name: 'Details for Bob' })).toBeNull();
    expect(order()).toEqual(['Alice', 'Bob', 'Cleo']);
    rerender(<T defaultExpanded={['b']} canExpand={() => true} />);
    expect(order()).toEqual(['Alice', 'Bob', '+Bob', 'Cleo']);
  });

  it('goes with its row as the table is sorted, and waits for one that is filtered away', () => {
    const { rerender } = render(<T defaultExpanded={['a']} sort={{ key: 'n', dir: 'asc' }} />);
    expect(order()).toEqual(['Bob', 'Cleo', 'Alice', '+Alice']);
    rerender(<T defaultExpanded={['a']} sort={null} rows={rows.slice(1)} />);
    expect(order()).toEqual(['Bob', 'Cleo']);
    rerender(<T defaultExpanded={['a']} sort={null} />);
    expect(order()).toEqual(['Alice', '+Alice', 'Bob', 'Cleo']);
  });

  it('counted in the grid, after the header and the summary rows, which never open', () => {
    render(<T defaultExpanded={['a', 'c']} pinnedRows={[{ id: 'sum', name: 'Total', n: 6 }]} columns={[cols[0], { ...cols[1], group: 'Numbers' }]} rowCount={40} selectable />);
    const grid = screen.getByRole('grid');
    expect(grid.getAttribute('aria-rowcount')).toBe(String(40 + 1 + 2 + 2));
    expect(grid.getAttribute('aria-colcount')).toBe('4');
    expect([...grid.querySelectorAll('tbody tr')].map((r) => r.getAttribute('aria-rowindex'))).toEqual(['3', '4', '5', '6', '7', '8']);
    expect(within(grid.querySelector('.sg-table__pinned') as HTMLElement).queryByRole('button')).toBeNull();
    expect((grid.querySelector('.sg-table__detail-cell') as HTMLTableCellElement).colSpan).toBe(4);
    expect(grid.querySelectorAll('col')).toHaveLength(4);
    expect(screen.getByRole('columnheader', { name: 'Details' }).getAttribute('data-c')).toBe('1');
  });

  it('names: the app\'s, the built-in ones in Korean, and with every column hidden', () => {
    render(<T labels={{ detail: (r) => (r.id === 'a' ? 'Why Alice' : ' ') }} />);
    expect(screen.getByRole('button', { name: 'Why Alice' })).toBeTruthy();
    expect(button('Bob')).toBeTruthy();
    cleanup();
    render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><T /></ThemeProvider>);
    expect(screen.getByRole('button', { name: 'Alice 상세 정보' })).toBeTruthy();
    cleanup();
    render(<T hiddenColumns={['name', 'n']} />);
    expect(screen.getAllByRole('button', { name: 'Details' })).toHaveLength(3);
  });

  it('in the first HTML, open, and hydrated as it is', () => {
    const el = document.createElement('div'), ui = <T defaultExpanded={['b']} selectable />;
    el.innerHTML = renderToString(ui);
    expect(el.textContent).toContain('More on Bob');
    document.body.append(el);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = render(ui, { container: el, hydrate: true });
    expect(error.mock.calls).toEqual([]);
    expect(order()).toEqual(['Alice', 'Bob', '+Bob', 'Cleo']);
    unmount(); error.mockRestore(); el.remove();
  });

  it('the keyboard: the detail is one cell, entered by F2 or Enter though it has one link, and Space chooses no row there', async () => {
    const onRow = vi.fn(), onSelect = vi.fn();
    render(<T defaultExpanded={['a']} selectable onRowClick={onRow} onSelectedChange={onSelect} />);
    const cell = document.querySelector('.sg-table__detail-cell') as HTMLElement, key = (k: string) => act(async () => { fireEvent.keyDown(document.activeElement!, { key: k }); });
    act(() => screen.getByRole('rowheader', { name: 'Alice' }).focus());
    await key('ArrowRight'); await key('ArrowDown'); expect(document.activeElement).toBe(cell);
    await key(' '); expect(onSelect).not.toHaveBeenCalled();
    await key('Enter'); expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Open a' })); expect(onRow).not.toHaveBeenCalled();
    await key('Escape'); expect(document.activeElement).toBe(cell);
    await key('ArrowDown'); expect((document.activeElement as HTMLElement).dataset).toMatchObject({ r: '1', c: '3' });
    await key('ArrowUp'); expect(document.activeElement).toBe(cell);
    await key('ArrowUp'); expect((document.activeElement as HTMLElement).dataset).toMatchObject({ r: '0', c: '3' });
    expect(document.querySelectorAll('[role=grid] [tabindex="0"]')).toHaveLength(1);
  });

  it('closed by the app with the focus inside: its button has it; the row gone: the grid keeps it', async () => {
    const { rerender } = render(<T expanded={['b']} />);
    act(() => screen.getByRole('link', { name: 'Open b' }).focus());
    await act(async () => { rerender(<T expanded={[]} />); });
    expect(document.activeElement).toBe(button('Bob'));
    /* more than one at once: no motion, gone at once */
    rerender(<T expanded={['a', 'b', 'c']} />);
    act(() => screen.getByRole('link', { name: 'Open b' }).focus());
    await act(async () => { rerender(<T expanded={[]} />); });
    expect(order()).toEqual(['Alice', 'Bob', 'Cleo']);
    expect(document.activeElement).toBe(button('Bob'));
  });

  it('CSV has nothing of it, and select all chooses rows', async () => {
    expect(tableToCSV(rows, cols).split('\r\n')).toHaveLength(4);
    const onSelect = vi.fn();
    render(<T defaultExpanded={['a']} selectable onSelectedChange={onSelect} />);
    await press(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(onSelect).toHaveBeenLastCalledWith(['a', 'b', 'c']);
  });

  it('a resize sets no width for the buttons\' column', async () => {
    const onWidths = vi.fn();
    render(<T selectable columns={cols.map((c) => ({ ...c, resizable: true }))} onColumnWidthsChange={onWidths} />);
    await press(screen.getByRole('button', { name: 'Resize Count' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Wider' }));
    expect(Object.keys(onWidths.mock.lastCall![0])).toEqual(['n']);
    expect([...document.querySelectorAll('col')].slice(0, 2).map((c) => (c as HTMLElement).style.width)).toEqual(['44px', '44px']);
  });
});
