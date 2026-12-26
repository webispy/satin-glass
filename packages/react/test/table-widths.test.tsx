/* Resizable columns (#32): what the map of widths means to the layout (React's part: the <col>s, the cells, the table's
   own width), what the panel and a drag report, and what is named. jsdom lays nothing out: a header cell's box is given
   from its <col>, so a table shares no room unless a case says so. The browser's part is in
   tests/e2e/spec/table-widths.spec.mjs. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { Suspense, useState } from 'react';
import { DataTable, ThemeProvider, createTheme, type Column, type DataTableProps } from '../src';

type Row = { id: string; a: string; b: number; c: number };
const rows: Row[] = [{ id: '1', a: 'One', b: 1, c: 10 }, { id: '2', a: 'Two', b: 2, c: 20 }];
const cols: Column<Row>[] = [
  { key: 'a', header: 'Name', width: 200, resizable: true, sortable: true },
  { key: 'b', header: 'Count', resizable: true, align: 'end' },
  { key: 'c', header: 'Cost', width: 90 },
];
const T = (p: Partial<DataTableProps<Row>>) => <DataTable aria-label="Runs" rows={rows} columns={cols} rowKey={(r) => r.id} {...p} />;
const colW = (root: ParentNode = document) => [...root.querySelectorAll('col')].map((c) => (c as HTMLElement).style.width);
/* how much wider than its column each header is drawn: a share of the room left over */
let share = 0;
const saved = HTMLElement.prototype.getBoundingClientRect;
beforeAll(() => {
  HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
    const i = this.dataset?.c, col = i && this.matches('th') ? this.closest('table')?.querySelectorAll('col')[+i] as HTMLElement : null;
    return { left: 0, top: 0, right: 0, bottom: 0, x: 0, y: 0, height: 0, width: col ? (parseFloat(col.style.width.replace('calc(', '')) || 0) + share : 0, toJSON() {} } as DOMRect;
  };
});
afterAll(() => { HTMLElement.prototype.getBoundingClientRect = saved; });
afterEach(() => { cleanup(); share = 0; });
const grip = (name: string) => screen.getByRole('button', { name: `Resize ${name}` });
const openPanel = async (name: string) => { await act(async () => { fireEvent.click(grip(name)); }); return within(screen.getByRole('dialog', { name: `${name} width` })); };
const pointer = (el: Element, type: string, x: number, more = {}) => act(async () => { fireEvent(el, new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true, clientX: x, clientY: 0, ...more })); });

describe('DataTable: widths set over the columns\' own (#32)', () => {
  it('a table with neither resizable columns nor widths is as it was', () => {
    const { container } = render(<T columns={cols.map(({ resizable, ...c }) => c)} />);
    expect(container.innerHTML).not.toMatch(/resiz|_tbl-rest|_tbl-last|sg-table__last|zIndex|z-index|aria-labelledby/);
    expect(colW()).toEqual(['200px', '120px', '90px']);
  });

  it('a width wins over the column\'s own, \'auto\' and grow too; the others keep theirs', () => {
    const { container } = render(<T columns={[{ ...cols[0], width: 'auto' }, { ...cols[1], grow: 1 }, cols[2]]} columnWidths={{ a: 150 }} />);
    expect(colW()).toEqual(['150px', '120px', 'calc(90px + var(--_tbl-rest))']);
    expect(container.querySelector('.sg-table--auto')).toBeNull();
    expect((container.querySelector('table') as HTMLElement).style.width).toBe('calc(360px + var(--_tbl-rest))');
  });

  it('what is no width is as if left out, and a key of no shown column sets nothing', () => {
    for (const w of [NaN, 0, -20, Infinity, '80' as unknown as number]) { render(<T columnWidths={{ a: w, gone: 300 }} />); expect(colW()).toEqual(['200px', '120px', '90px']); cleanup(); }
    render(<T columnWidths={Object.create({ a: 150 })} />);
    expect(colW()).toEqual(['200px', '120px', '90px']);
  });

  it('is in the first HTML', () => {
    const el = document.createElement('div');
    el.innerHTML = renderToString(<T defaultColumnWidths={{ b: 77 }} />);
    expect(colW(el)[1]).toBe('77px');
    /* and hydrates as it is */
    document.body.append(el);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = render(<T defaultColumnWidths={{ b: 77 }} />, { container: el, hydrate: true });
    expect(error.mock.calls).toEqual([]);
    expect(colW(el)[1]).toBe('77px');
    unmount(); error.mockRestore(); el.remove();
  });

  it('a hidden column\'s width is kept and comes back with it', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<T defaultColumnWidths={{ c: 140 }} hiddenColumns={['c']} onColumnWidthsChange={onChange} />);
    const p = await openPanel('Name');
    fireEvent.click(p.getByRole('button', { name: 'Wider' }));
    expect(onChange).toHaveBeenLastCalledWith({ c: 140, a: 216 });
    rerender(<T defaultColumnWidths={{ c: 140 }} hiddenColumns={[]} onColumnWidthsChange={onChange} />);
    expect(colW()).toEqual(['216px', '120px', 'calc(140px + var(--_tbl-rest))']);
  });
});

describe('DataTable: a reader changes a width', () => {
  it('the panel: steps of 16, a typed width, the minimum, and an empty map to reset', async () => {
    const onChange = vi.fn();
    render(<T onColumnWidthsChange={onChange} />);
    const p = await openPanel('Count'), field = p.getByRole('spinbutton', { name: 'Count width' });
    expect(p.getByRole('button', { name: 'Reset all widths' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(p.getByRole('button', { name: 'Wider' }));
    expect(onChange.mock.calls).toEqual([[{ b: 136 }]]);
    const type = (v: string) => { act(() => field.focus()); fireEvent.input(field, { target: { value: v } }); fireEvent.keyDown(field, { key: 'Enter' }); };
    type('250'); expect(onChange).toHaveBeenLastCalledWith({ b: 250 });
    type('10'); expect(onChange).toHaveBeenLastCalledWith({ b: 64 });
    expect(p.getByRole('button', { name: 'Narrower' }).getAttribute('aria-disabled')).toBe('true');
    const n = onChange.mock.calls.length;
    fireEvent.click(p.getByRole('button', { name: 'Narrower' })); expect(onChange).toHaveBeenCalledTimes(n);
    fireEvent.click(p.getByRole('button', { name: 'Reset all widths' })); expect(onChange).toHaveBeenLastCalledWith({});
    expect(colW()).toEqual(['200px', '120px', '90px']);
  });

  it('minWidth: its own, never below 60, and 64 for what is no number', async () => {
    for (const [min, want] of [[100, 100], [10, 60], [NaN, 64], [undefined, 64]] as const) {
      const onChange = vi.fn();
      render(<T columns={[{ ...cols[0], minWidth: min }, cols[1], cols[2]]} onColumnWidthsChange={onChange} />);
      await openPanel('Name');
      const field = screen.getByRole('spinbutton');
      act(() => field.focus()); fireEvent.input(field, { target: { value: '1' } }); fireEvent.keyDown(field, { key: 'Enter' });
      expect(onChange).toHaveBeenLastCalledWith({ a: want });
      cleanup();
    }
  });

  it('the first resize also sets the columns that had a share of the room, as drawn', async () => {
    share = 30;
    const onChange = vi.fn();
    render(<T onColumnWidthsChange={onChange} />);
    const p = await openPanel('Name');
    fireEvent.click(p.getByRole('button', { name: 'Wider' }));
    expect(onChange).toHaveBeenLastCalledWith({ a: 246, b: 150, c: 120 });
  });

  it('a drag reports once, as it ends; an app that does not take it sees the column go back', async () => {
    const onChange = vi.fn();
    const { container } = render(<T columnWidths={{}} onColumnWidthsChange={onChange} />);
    const g = grip('Name'), box = container.querySelector('.sg-table') as HTMLElement;
    await pointer(g, 'pointerdown', 100); await pointer(g, 'pointermove', 110); await pointer(g, 'pointermove', 140);
    expect(onChange).not.toHaveBeenCalled();
    expect(box.style.getPropertyValue('--_tbl-dx')).toBe('40px');
    expect(container.querySelector('.sg-table__guide')).not.toBeNull();
    await pointer(g, 'pointerup', 140);
    expect(onChange.mock.calls).toEqual([[{ a: 240 }]]);
    expect(colW()).toEqual(['200px', '120px', '90px']);
    expect(box.style.getPropertyValue('--_tbl-dx')).toBe('');
    expect(container.querySelector('.sg-table__guide')).toBeNull();
    /* the click that follows a drag opens nothing; the next press does */
    await act(async () => { fireEvent.click(g, { detail: 1 }); }); expect(screen.queryByRole('dialog')).toBeNull();
    await act(async () => { fireEvent.click(g, { detail: 1 }); }); expect(screen.queryByRole('dialog')).not.toBeNull();
  });

  it('Escape, a cancelled pointer, and columns or widths changed meanwhile report nothing', async () => {
    const onChange = vi.fn();
    const { container, rerender } = render(<T columnWidths={{ a: 210 }} onColumnWidthsChange={onChange} />);
    const begin = async () => { const g = grip('Name'); await pointer(g, 'pointerdown', 100); await pointer(g, 'pointermove', 150); return g; };
    const still = () => { expect(onChange).not.toHaveBeenCalled(); expect(container.querySelector('.sg-table__guide')).toBeNull(); expect((container.querySelector('.sg-table') as HTMLElement).style.getPropertyValue('--_tbl-dx')).toBe(''); };
    let g = await begin(); await act(async () => { fireEvent.keyDown(window, { key: 'Escape' }); }); still(); await pointer(g, 'pointerup', 150); still();
    g = await begin(); await pointer(g, 'pointercancel', 150); still();
    g = await begin(); rerender(<T columnWidths={{ a: 210 }} hiddenColumns={['b']} onColumnWidthsChange={onChange} />); still(); await pointer(g, 'pointermove', 160); await pointer(g, 'pointerup', 160); still();
    g = await begin(); rerender(<T columnWidths={{ a: 300 }} hiddenColumns={['b']} onColumnWidthsChange={onChange} />); still(); await pointer(g, 'pointerup', 150); still();
    expect(colW()[0]).toBe('300px');
    g = await begin(); rerender(<T columnWidths={{ a: 300 }} hiddenColumns={['a']} onColumnWidthsChange={onChange} />); still();
  });

  it('let go further than the last move: where it was let go; and one drag at a time', async () => {
    const onChange = vi.fn();
    render(<T onColumnWidthsChange={onChange} />);
    const a = grip('Name'), b = grip('Count');
    await pointer(a, 'pointerdown', 100); await pointer(a, 'pointermove', 120);
    await pointer(b, 'pointerdown', 300, { pointerId: 2 }); await pointer(b, 'pointermove', 380, { pointerId: 2 }); await pointer(b, 'pointerup', 380, { pointerId: 2 });
    expect(onChange).not.toHaveBeenCalled();
    await pointer(a, 'pointerup', 125);
    expect(onChange.mock.calls).toEqual([[{ a: 225 }]]);
  });

  it('a drag the table has ended says nothing more, whatever other drag has begun; and a minimum with a fraction holds', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<T onColumnWidthsChange={onChange} />);
    const a = grip('Name'), b = grip('Count');
    await pointer(a, 'pointerdown', 100); await pointer(a, 'pointermove', 150);
    rerender(<T columns={[cols[0], { ...cols[1], minWidth: 64.4 }, cols[2]]} onColumnWidthsChange={onChange} />);
    await pointer(b, 'pointerdown', 300, { pointerId: 2 }); await pointer(b, 'pointermove', 310, { pointerId: 2 });
    await pointer(a, 'pointermove', 190); await pointer(a, 'pointerup', 190);
    expect(onChange).not.toHaveBeenCalled();
    await pointer(b, 'pointerup', 100, { pointerId: 2 });
    expect(onChange.mock.calls).toEqual([[{ b: 65 }]]);
  });

  it('a column narrower than its minimum to begin with stays so until the pointer is past the minimum', async () => {
    const onChange = vi.fn();
    render(<T columns={[cols[0], { ...cols[1], width: 50 }, cols[2]]} onColumnWidthsChange={onChange} />);
    const g = grip('Count');
    for (const to of [105, 80]) { await pointer(g, 'pointerdown', 100); await pointer(g, 'pointermove', to); await pointer(g, 'pointerup', to); }
    expect(onChange).not.toHaveBeenCalled();
    await pointer(g, 'pointerdown', 100); await pointer(g, 'pointermove', 116); await pointer(g, 'pointerup', 116);
    expect(onChange.mock.calls).toEqual([[{ b: 66 }]]);
  });

  it('hidden by Suspense, or taken away, in the middle of a drag: the release reports nothing', async () => {
    const onChange = vi.fn(), error = vi.spyOn(console, 'error').mockImplementation(() => {});
    let wait: Promise<void> | null = null;
    const Gate = () => { if (wait) throw wait; return null; };
    const App = () => <Suspense fallback={<p>Loading</p>}><Gate /><T onColumnWidthsChange={onChange} /></Suspense>;
    const { rerender, unmount } = render(<App />);
    let g = grip('Name');
    await pointer(g, 'pointerdown', 100); await pointer(g, 'pointermove', 150);
    let open = () => {};
    wait = new Promise((r) => { open = () => { wait = null; r(); }; });
    await act(async () => { rerender(<App />); });
    expect(screen.getByText('Loading')).toBeTruthy();
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 150 })); });
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => { open(); });
    expect(colW()).toEqual(['200px', '120px', '90px']);
    g = grip('Name'); await pointer(g, 'pointerdown', 100); await pointer(g, 'pointermove', 150);
    unmount();
    await act(async () => { window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 150 })); });
    expect(onChange).not.toHaveBeenCalled();
    expect(error.mock.calls.filter(([m]) => /flushSync|unmounted/.test(String(m)))).toEqual([]);
    error.mockRestore();
  });

  it('a second frozen column goes with the first as it is resized', async () => {
    const { container } = render(<T columns={cols.map((c, i) => ({ ...c, sticky: i < 2 }))} />);
    const at = () => (container.querySelector('tbody td[data-c="1"]') as HTMLElement).style.insetInlineStart;
    expect(at()).toBe('200px');
    const g = grip('Name'); await pointer(g, 'pointerdown', 100); await pointer(g, 'pointermove', 130);
    expect(at()).toBe('calc(200px + var(--_tbl-dx, 0px))');
    await pointer(g, 'pointerup', 130);
    expect(at()).toBe('230px');
  });

  it('small shares of the room are kept too, and a column may have any key', async () => {
    share = 0.4;
    const onChange = vi.fn(), key = '__proto__';
    render(<T columns={[{ ...cols[0], key, render: (r) => r.a }, cols[1], cols[2]]} onColumnWidthsChange={onChange} />);
    const p = await openPanel('Name');
    fireEvent.click(p.getByRole('button', { name: 'Wider' }));
    const got = onChange.mock.lastCall![0];
    expect(Object.getOwnPropertyDescriptor(got, key)?.value).toBe(216);
    expect([got.b, got.c]).toEqual([121, 90]);
  });

  it('a press in the panel is no click on a row of a table around it', async () => {
    const onRow = vi.fn();
    render(<DataTable aria-label="Outer" rows={[{ id: 'o' }]} rowKey={(r) => r.id} onRowClick={onRow} columns={[{ key: 'in', header: 'In', render: () => <T /> }]} />);
    await openPanel('Name');
    fireEvent.click(screen.getByRole('dialog'));
    expect(onRow).not.toHaveBeenCalled();
  });

  it('the panel goes with its column', async () => {
    const { rerender } = render(<T />);
    await openPanel('Count');
    rerender(<T hiddenColumns={['b']} />);
    await act(async () => {});
    rerender(<T />);
    await act(async () => {});
    expect(screen.queryByRole('dialog', { name: 'Count width' })).toBeNull();
  });

  it('a table kept by the app works as one that keeps its own', async () => {
    const App = () => { const [w, set] = useState<Record<string, number>>({}); return <T columnWidths={w} onColumnWidthsChange={set} />; };
    render(<App />);
    const p = await openPanel('Name');
    fireEvent.click(p.getByRole('button', { name: 'Wider' })); fireEvent.click(p.getByRole('button', { name: 'Wider' }));
    expect(colW()[0]).toBe('232px');
  });
});

describe('DataTable: what a resizable header is called', () => {
  it('its words alone, with how to reach the controls when it holds more than one', () => {
    render(<T />);
    const name = screen.getByRole('columnheader', { name: 'Name' }), count = screen.getByRole('columnheader', { name: 'Count' });
    expect(document.getElementById(name.getAttribute('aria-describedby')!)?.textContent).toBe('Press F2 to reach the controls');
    expect(count.hasAttribute('aria-describedby')).toBe(false);
    expect(screen.queryByRole('button', { name: 'Resize Cost' })).toBeNull();
  });

  it('in Korean, by headerText where the header is not text, and in the app\'s own words', () => {
    render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><T columns={[{ ...cols[0], header: <i>N</i>, headerText: '이름' }, cols[1], cols[2]]} /></ThemeProvider>);
    expect(screen.getByRole('button', { name: '이름 열 너비 조절' })).toBeTruthy();
    cleanup();
    render(<ThemeProvider theme={createTheme({ messages: { table: { resizeColumn: (l) => `Breite: ${l}` } } })}><T /></ThemeProvider>);
    expect(screen.getByRole('button', { name: 'Breite: Name' })).toBeTruthy();
  });
});
