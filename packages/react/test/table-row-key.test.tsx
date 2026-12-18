/* #605: the grid's one tab stop belongs to a row by its rowKey, not by where the row was: it follows the row when the
   rows are sorted, filtered or given in another order, and goes to the row that took its place only when the row is
   gone. jsdom shows which element is the stop (tabindex 0) and where a script puts the focus; that Tab then lands
   there is for a browser. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { DataTable, type Column, type DataTableProps } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

type R = { id: string; name: string };
const A: R = { id: 'a', name: 'Alice' }, B: R = { id: 'b', name: 'Bob' }, C: R = { id: 'c', name: 'Carol' }, D: R = { id: 'd', name: 'Dan' };
const cols: Column<R>[] = [{ key: 'name', header: 'Name', sortable: true }, { key: 'id', header: 'Id' }];

const setup = (first: R[], extra: Partial<DataTableProps<R>> = {}) => {
  const el = (rows: R[], more: Partial<DataTableProps<R>> = {}) => <><button type="button">Outside</button><DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={cols} {...extra} {...more} /></>;
  const utils = render(el(first));
  const grid = utils.container.querySelector<HTMLElement>('[role="grid"]')!;
  /* the cell of a row by the row's name (its first data cell holds it), in a column of the columns given */
  const cellOf = (name: string, col = 0) => {
    const th = [...grid.querySelectorAll<HTMLElement>('tbody th[scope="row"]')].find((x) => x.textContent === name)!;
    return [...th.parentElement!.querySelectorAll<HTMLElement>('[data-c]')].find((x) => x.dataset.c === String(col + (grid.querySelector('.sg-table__check') ? 1 : 0)))!;
  };
  /* this grid's own stops, not those of a grid inside one of its cells */
  const stops = () => [...grid.querySelectorAll<HTMLElement>('[tabindex="0"]')].filter((x) => x.closest('[role="grid"]') === grid);
  const order = () => [...grid.querySelectorAll('tbody:last-of-type th[scope="row"]')].map((x) => x.textContent);
  const set = (rows: R[], more: Partial<DataTableProps<R>> = {}) => utils.rerender(el(rows, more));
  const outside = () => act(() => { utils.container.querySelector<HTMLElement>('button')!.focus(); });
  const key = (k: string, o: object = {}) => fireEvent.keyDown(document.activeElement!, { key: k, ...o });
  return { ...utils, grid, cellOf, stops, order, set, outside, key };
};

describe('DataTable: the tab stop follows its row by rowKey', () => {
  it('rows given in another order: the stop stays on the row, and so does the focus where its element is not moved', () => {
    const t = setup([A, B, C]);
    act(() => { t.cellOf('Bob').focus(); });
    t.set([B, A, C]);
    expect(t.order()).toEqual(['Bob', 'Alice', 'Carol']);
    expect(document.activeElement).toBe(t.cellOf('Bob'));
    expect(t.stops()).toEqual([t.cellOf('Bob')]);
    /* and the arrow keys go on from where the row now is */
    t.key('ArrowDown');
    expect(document.activeElement).toBe(t.cellOf('Alice'));
    expect(t.stops()).toEqual([t.cellOf('Alice')]);
  });
  it('focus elsewhere while the rows are sorted from outside (a controlled sort): the row keeps the stop', () => {
    const t = setup([A, B, C], { sort: null });
    act(() => { t.cellOf('Bob', 1).focus(); });
    t.outside();
    t.set([A, B, C], { sort: { key: 'name', dir: 'desc' } });
    expect(t.order()).toEqual(['Carol', 'Bob', 'Alice']);
    expect(t.stops()).toEqual([t.cellOf('Bob', 1)]);
    t.set([C, A, B], { sort: null });
    expect(t.stops()).toEqual([t.cellOf('Bob', 1)]);
    t.set([A, C, D, B], { sort: { key: 'name', dir: 'asc' } });
    expect(t.order()).toEqual(['Alice', 'Bob', 'Carol', 'Dan']);
    expect(t.stops()).toEqual([t.cellOf('Bob', 1)]);
  });
  it('earlier rows filtered away, and back: the stop stays on the row', () => {
    const t = setup([A, B, C, D]);
    act(() => { t.cellOf('Carol').focus(); });
    t.set([C, D]);
    expect(document.activeElement).toBe(t.cellOf('Carol'));
    expect(t.stops()).toEqual([t.cellOf('Carol')]);
    t.set([A, B, C, D]);
    expect(document.activeElement).toBe(t.cellOf('Carol'));
    expect(t.stops()).toEqual([t.cellOf('Carol')]);
  });
  it('the header\'s sort button: the row the stop was on last is not followed, the header keeps the stop', () => {
    const t = setup([B, A, C]);
    act(() => { t.cellOf('Bob').focus(); });
    const sort = t.grid.querySelector<HTMLElement>('.sg-table__sortbtn')!;
    act(() => { sort.focus(); });
    act(() => { fireEvent.click(sort); });
    expect(t.order()).toEqual(['Alice', 'Bob', 'Carol']);
    expect(document.activeElement).toBe(sort);
    expect(t.stops()).toEqual([sort]);
  });
  it('the row gone while the focus is elsewhere: the row in its place holds the stop, and the row takes it back when it returns', () => {
    const t = setup([A, B, C]);
    act(() => { t.cellOf('Bob').focus(); });
    t.outside();
    t.set([A, C]);
    expect(t.stops()).toEqual([t.cellOf('Carol')]);
    t.set([C, A]);
    expect(t.stops()).toEqual([t.cellOf('Alice')]);
    t.set([C, B, A]);
    expect(t.stops()).toEqual([t.cellOf('Bob')]);
    /* gone after it moved: the row that took its place where it was last, not where it was first focused */
    t.set([B, C, A]);
    t.set([C, A]);
    expect(t.stops()).toEqual([t.cellOf('Carol')]);
    /* no rows at all for a while (a reload): the header holds the stop, and the row has it again afterwards */
    t.set([]);
    expect(t.stops()).toEqual([t.grid.querySelector('[data-r="-1"][data-c="0"] .sg-table__sortbtn')]);
    t.set([A, B, C]);
    expect(t.stops()).toEqual([t.cellOf('Bob')]);
  });
  it('the row gone while it holds the focus: the focus goes to the row in its place, which the stop then follows', () => {
    const t = setup([A, B, C]);
    act(() => { t.cellOf('Bob').focus(); });
    t.set([A, C]);
    expect(document.activeElement).toBe(t.cellOf('Carol'));
    expect(t.stops()).toEqual([t.cellOf('Carol')]);
    /* Bob is back, but the focus was Carol's since: it stays hers */
    t.set([B, C, A]);
    expect(document.activeElement).toBe(t.cellOf('Carol'));
    expect(t.stops()).toEqual([t.cellOf('Carol')]);
  });
  it('a row focused where the stop was only standing in becomes the stop\'s row', () => {
    const t = setup([A, B, C]);
    act(() => { t.cellOf('Bob').focus(); });
    t.outside();
    t.set([A, C]);
    /* the focus put on the stop, as Tab would: on Carol, in Bob's place; Bob returning does not take the stop from
       under the focus */
    act(() => { t.stops()[0].focus(); });
    expect(document.activeElement).toBe(t.cellOf('Carol'));
    t.set([A, B, C]);
    expect(document.activeElement).toBe(t.cellOf('Carol'));
    expect(t.stops()).toEqual([t.cellOf('Carol')]);
  });
  it('inside a cell of several controls when its row is moved: the cell keeps the stop, and Escape and the arrow keys go on from where the row is', () => {
    const two: Column<R> = { key: 'act', header: 'Actions', render: (r) => <><button type="button">Edit {r.name}</button><button type="button">Delete {r.name}</button></> };
    const t = setup([A, B, C], { columns: [cols[0], two] });
    const btn = (n: string) => [...t.grid.querySelectorAll('button')].find((b) => b.textContent === n)!;
    act(() => { t.cellOf('Bob', 1).focus(); });
    t.key('F2');
    expect(document.activeElement).toBe(btn('Edit Bob'));
    /* this order makes React move Bob's own row, which takes the focus off its button; React puts it back itself
       once the rows are in place (react-dom restores the focused element after a commit), before the grid looks */
    t.set([A, C, B]);
    expect(t.order()).toEqual(['Alice', 'Carol', 'Bob']);
    expect(t.stops()).toEqual([t.cellOf('Bob', 1)]);
    expect(document.activeElement).toBe(btn('Edit Bob'));
    t.key('Escape');
    expect(document.activeElement).toBe(t.cellOf('Bob', 1));
    t.key('ArrowUp');
    expect(document.activeElement).toBe(t.cellOf('Carol', 1));
    expect(t.stops()).toEqual([t.cellOf('Carol', 1)]);
  });
  it('summary rows added above, and the checkbox column: the stop stays on the row and in its column', () => {
    const P: R = { id: 'p', name: 'Best' };
    const t = setup([A, B, C], { selectable: true });
    act(() => { t.cellOf('Bob', 1).focus(); });
    t.outside();
    t.set([A, B, C], { pinnedRows: [P] });
    expect(t.stops()).toEqual([t.cellOf('Bob', 1)]);
    t.set([C, B, A], { pinnedRows: [P, { id: 'q', name: 'Worst' }] });
    expect(t.stops()).toEqual([t.cellOf('Bob', 1)]);
    /* a summary row is not a row of `rows`: the stop on one stays there by its place, even when a row has its key */
    act(() => { t.cellOf('Best').focus(); });
    t.outside();
    t.set([{ id: 'p', name: 'Pat' }, C, B, A], { pinnedRows: [P, { id: 'q', name: 'Worst' }] });
    expect(t.stops()).toEqual([t.cellOf('Best')]);
  });
  it('a control of the app\'s that carries data-r is not taken for a cell: focusing it leaves the stop with its cell', () => {
    const tagged: Column<R> = { key: 'act', header: 'Action', render: (r) => <><button type="button" data-r="edit">Edit {r.name}</button><button type="button">More</button></> };
    const t = setup([A, B, C], { columns: [cols[0], tagged] });
    const edit = [...t.grid.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Edit Bob')!;
    act(() => { edit.focus(); });
    expect(document.activeElement).toBe(edit);
    t.outside();
    expect(t.stops()).toEqual([t.cellOf('Bob', 1)]);
    t.set([B, A, C]);
    expect(t.stops()).toEqual([t.cellOf('Bob', 1)]);
  });

  it('a plain table of the app\'s in a cell, its own cell carrying data-r: a control focused there leaves the stop with the grid\'s cell', () => {
    const nested: Column<R> = { key: 'sub', header: 'Sub', render: (r) => <table><tbody><tr><td data-r="edit" data-c="x"><button type="button">Edit {r.name}</button><button type="button">More</button></td></tr></tbody></table> };
    const t = setup([A, B, C], { columns: [cols[0], nested] });
    const edit = [...t.grid.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Edit Bob')!;
    act(() => { edit.focus(); });
    expect(document.activeElement).toBe(edit);
    t.outside();
    expect(t.stops()).toEqual([t.cellOf('Bob', 1)]);
  });

  it('a control that carries another cell\'s data-r and data-c is not taken for that cell', () => {
    /* Alice's second cell holds a button marked as row 1, column 0: Bob's first cell, further on in the document */
    const odd: Column<R> = { key: 'odd', header: 'Odd', render: (r) => (r.id === 'a' ? <span><button type="button" data-r="1" data-c="0">Odd</button><button type="button">More</button></span> : r.id) };
    const t = setup([A, B, C], { columns: [cols[0], odd] });
    act(() => { t.cellOf('Alice').focus(); });
    act(() => { t.key('ArrowDown'); });
    expect(document.activeElement).toBe(t.cellOf('Bob'));
    expect(t.stops()).toEqual([t.cellOf('Bob')]);
  });

  it('an arrow key at the grid\'s edge, the focus staying where it is: a control that made itself a stop meanwhile is taken out again', () => {
    const one: Column<R> = { key: 'one', header: 'One', render: (r) => <button type="button">One {r.name}</button> };
    const t = setup([A, B, C], { columns: [cols[0], one] });
    act(() => { t.cellOf('Bob').focus(); });
    const other = [...t.grid.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'One Alice')!;
    other.tabIndex = 0;   /* as a control does that keeps a stop of its own, with no render of the table */
    act(() => { t.key('ArrowLeft'); });
    expect(document.activeElement).toBe(t.cellOf('Bob'));
    expect(t.stops()).toEqual([t.cellOf('Bob')]);
  });

  it('an arrow key at the grid\'s edge that a handler above the table answers by making a control a stop: the cell keeps the one stop', () => {
    const one: Column<R> = { key: 'one', header: 'One', render: (r) => <button type="button">One {r.name}</button> };
    const t = setup([A, B, C], { columns: [cols[0], one], onKeyDown: (e) => { if (e.key === 'ArrowLeft') [...e.currentTarget.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'One Alice')!.tabIndex = 0; } });
    act(() => { t.cellOf('Bob').focus(); });
    act(() => { t.key('ArrowLeft'); });
    expect(document.activeElement).toBe(t.cellOf('Bob'));
    expect(t.stops()).toEqual([t.cellOf('Bob')]);
  });

  it('an arrow key at the grid\'s edge to a control that sends the focus back to its cell, a handler above making another control a stop: one stop', () => {
    const back: Column<R> = { key: 'back', header: 'Back', render: (r) => <button type="button" onFocus={(e) => (e.currentTarget.closest('td') as HTMLElement).focus()}>Back {r.name}</button> };
    const t = setup([A, B, C], { columns: [cols[0], back], onKeyDown: (e) => { if (e.key === 'ArrowRight') [...e.currentTarget.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Back Alice')!.tabIndex = 0; } });
    act(() => { t.cellOf('Bob', 1).focus(); });
    act(() => { t.key('ArrowRight'); });
    expect(document.activeElement).toBe(t.cellOf('Bob', 1));
    expect(t.stops()).toEqual([[...t.grid.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Back Bob')!]);
  });

  it('a focus event sent to a control that does not take the focus (as a test\'s fireEvent does) still gives its cell the stop', () => {
    const one: Column<R> = { key: 'one', header: 'One', render: (r) => <button type="button">One {r.name}</button> };
    const t = setup([A, B, C], { columns: [cols[0], one] });
    const b = (n: string) => [...t.grid.querySelectorAll<HTMLElement>('button')].find((x) => x.textContent === `One ${n}`)!;
    /* both events in the same instant of the clock: an order taken from their timeStamps would not tell them apart */
    const now = vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    try {
      act(() => { b('Alice').focus(); });
      fireEvent.focusIn(b('Bob'));
    } finally { now.mockRestore(); }
    expect(document.activeElement).toBe(b('Alice'));
    expect(t.stops()).toEqual([b('Bob')]);
  });

  /* how the grid hears of the focus is as it was before #605: these hold what an app's own focus handlers could rely
     on then. (A handler that sends the focus on from a cell that does not hold the stop leaves the stop behind, then
     as now: noted in #605) */
  describe('focus handlers of the app that send the focus on, or change the rows', () => {
    const btn = (t: ReturnType<typeof setup>, name: string) => [...t.grid.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === `Go ${name}`)!;
    const go = (on: (r: R, e: React.FocusEvent<HTMLButtonElement>) => void): Column<R> => ({ key: 'go', header: 'Go', render: (r) => <button type="button" onFocus={(e) => on(r, e)}>Go {r.name}</button> });
    const to = (e: React.FocusEvent<HTMLButtonElement>, name: string) => [...e.currentTarget.closest('[role="grid"]')!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === `Go ${name}`)!.focus();

    it('a handler above the table that sends the focus on from the control that holds the stop: the stop is with the focus', () => {
      const t = setup([A, B, C], { columns: [cols[0], go(() => {})], onFocusCapture: (e) => { if (on && (e.target as HTMLElement).textContent === 'Go Bob') btn(t, 'Carol').focus(); } });
      let on = false;
      act(() => { btn(t, 'Bob').focus(); });
      t.outside();
      on = true;
      act(() => { btn(t, 'Bob').focus(); });
      expect(document.activeElement).toBe(btn(t, 'Carol'));
      expect(t.stops()).toEqual([btn(t, 'Carol')]);
    });

    it('a handler above the table that sends the focus on from the cell standing in for a row that is gone: the stop is with the focus', () => {
      let on = false;
      const t = setup([A, B, C], { columns: [cols[0], go(() => {})], onFocusCapture: (e) => { if (on && (e.target as HTMLElement).textContent === 'Go Carol') btn(t, 'Alice').focus(); } });
      act(() => { btn(t, 'Bob').focus(); });
      t.outside();
      t.set([A, C]);
      expect(t.stops()).toEqual([btn(t, 'Carol')]);   /* standing in, where Bob was */
      on = true;
      act(() => { btn(t, 'Carol').focus(); });
      expect(document.activeElement).toBe(btn(t, 'Alice'));
      expect(t.stops()).toEqual([btn(t, 'Alice')]);
    });

    it('a handler above the table that sends the focus on to a control which sends it out of the table: the stop is the last cell\'s that had it', () => {
      let on = false;
      const t = setup([A, B, C], {
        columns: [cols[0], go((r, e) => { if (on && r.id === 'c') (e.currentTarget.ownerDocument.querySelector('button') as HTMLElement).focus(); })],
        onFocusCapture: (e) => { if (on && (e.target as HTMLElement).textContent === 'Go Bob') btn(t, 'Carol').focus(); },
      });
      act(() => { btn(t, 'Bob').focus(); });
      t.outside();
      on = true;
      act(() => { btn(t, 'Bob').focus(); });
      expect(t.grid.contains(document.activeElement)).toBe(false);
      expect(t.stops()).toEqual([btn(t, 'Carol')]);
    });

    it('a handler above the table that sends the focus on into a grid inside another cell: the stop is the cell\'s the focus was sent on from', () => {
      let on = false;
      const inner: Column<R> = { key: 'in', header: 'Inner', render: (r) => <div role="grid" aria-label={`g ${r.name}`}><span role="row"><span role="gridcell" tabIndex={-1}>x {r.name}</span></span></div> };
      const t = setup([A, B, C], {
        columns: [cols[0], go(() => {}), inner],
        onFocusCapture: (e) => { if (on && (e.target as HTMLElement).textContent === 'Go Bob') [...t.grid.querySelectorAll<HTMLElement>('[role="gridcell"]')].find((x) => x.textContent === 'x Carol')!.focus(); },
      });
      act(() => { btn(t, 'Alice').focus(); });
      t.outside();
      on = true;
      act(() => { btn(t, 'Bob').focus(); });
      expect(document.activeElement?.textContent).toBe('x Carol');
      expect(t.stops()).toEqual([btn(t, 'Bob')]);
    });

    it('rows given in another order from a handler above the table, on the way down: the stop is the row\'s that has the focus', () => {
      function App() {
        const [rows, setRows] = useState([A, B, C]);
        return <DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={[cols[0], go(() => {})]}
          onFocusCapture={(e) => { if ((e.target as HTMLElement).textContent === 'Go Bob' && rows[0] !== B) flushSync(() => setRows([B, A, C])); }} />;
      }
      const { container } = render(<App />);
      const b = () => [...container.querySelectorAll<HTMLElement>('button')].find((x) => x.textContent === 'Go Bob')!;
      act(() => { b().focus(); });
      expect([...container.querySelectorAll('tbody th[scope="row"]')].map((x) => x.textContent)).toEqual(['Bob', 'Alice', 'Carol']);
      expect(document.activeElement).toBe(b());
      expect([...container.querySelectorAll('[tabindex="0"]')]).toEqual([b()]);
    });

    it('a control that makes itself a tab stop as it takes the focus: the cell keeps the one stop', () => {
      const two: Column<R> = { key: 'two', header: 'Two', render: (r) => <span><button type="button" onFocus={(e) => { e.currentTarget.tabIndex = 0; }}>One {r.name}</button><button type="button">Two {r.name}</button></span> };
      const t = setup([A, B, C], { columns: [cols[0], two] });
      const one = [...t.grid.querySelectorAll<HTMLElement>('button')].find((x) => x.textContent === 'One Bob')!;
      const twoB = [...t.grid.querySelectorAll<HTMLElement>('button')].find((x) => x.textContent === 'Two Bob')!;
      act(() => { twoB.focus(); });
      act(() => { one.focus(); });
      expect(t.stops()).toEqual([t.cellOf('Bob', 1)]);
    });

    it('a control that stops its focus and blur events, left and then removed: the grid does not take the focus back', () => {
      const quiet: Column<R> = { key: 'q', header: 'Q', render: (r) => <button type="button" onFocus={(e) => { if (r.id === 'b') e.stopPropagation(); }} onBlur={(e) => { if (r.id === 'b') e.stopPropagation(); }}>Go {r.name}</button> };
      const t = setup([A, B, C], { columns: [cols[0], quiet] });
      act(() => { btn(t, 'Alice').focus(); });
      act(() => { btn(t, 'Bob').focus(); });
      t.outside();
      act(() => { (document.activeElement as HTMLElement).blur(); });
      t.set([A, C]);
      expect(document.activeElement).toBe(document.body);
    });

    it('rows given in another order from the handler, at once: the stop stays with the row that has the focus', () => {
      function App() {
        const [rows, setRows] = useState([A, B, C]);
        return <DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id}
          columns={[cols[0], go((r) => { if (r.id === 'b' && rows[0] !== B) flushSync(() => setRows([B, A, C])); })]} />;
      }
      const { container } = render(<App />);
      const b = () => [...container.querySelectorAll<HTMLElement>('button')].find((x) => x.textContent === 'Go Bob')!;
      act(() => { b().focus(); });
      expect([...container.querySelectorAll('tbody th[scope="row"]')].map((x) => x.textContent)).toEqual(['Bob', 'Alice', 'Carol']);
      expect(document.activeElement).toBe(b());
      expect([...container.querySelectorAll('[tabindex="0"]')]).toEqual([b()]);
    });

    it('rows given in another order from the handler, the row coming to the place where the stop was: the stop is the row\'s that has the focus', () => {
      function App() {
        const [rows, setRows] = useState([A, B, C]);
        return <><button type="button">Outside</button><DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id}
          columns={[cols[0], go((r) => { if (r.id === 'b' && rows[0] !== B) flushSync(() => setRows([B, A, C])); })]} /></>;
      }
      const { container } = render(<App />);
      const at = (name: string) => [...container.querySelectorAll<HTMLElement>('button')].find((x) => x.textContent === `Go ${name}`)!;
      const stops = () => [...container.querySelectorAll('[role="grid"] [tabindex="0"]')];
      act(() => { at('Alice').focus(); });
      expect(stops()).toEqual([at('Alice')]);
      act(() => { at('Bob').focus(); });
      expect([...container.querySelectorAll('tbody th[scope="row"]')].map((x) => x.textContent)).toEqual(['Bob', 'Alice', 'Carol']);
      expect(document.activeElement).toBe(at('Bob'));
      expect(stops()).toEqual([at('Bob')]);
      /* and where Tab comes back to, once the focus has left */
      act(() => { container.querySelector<HTMLElement>('button')!.focus(); });
      expect(stops()).toEqual([at('Bob')]);
    });

    it.each(['Alice', 'Carol'])('rows given in another order from the handler, which then sends the focus on to %s: the stop is there once the focus has left the table', (name) => {
      function App() {
        const [rows, setRows] = useState([A, B, C]);
        return <><button type="button">Outside</button><DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id}
          columns={[cols[0], go((r, e) => { if (r.id === 'b' && rows[0] !== B) { flushSync(() => setRows([B, A, C])); to(e, name); } })]} /></>;
      }
      const { container } = render(<App />);
      const at = (n: string) => [...container.querySelectorAll<HTMLElement>('button')].find((x) => x.textContent === `Go ${n}`)!;
      act(() => { at('Alice').focus(); });
      act(() => { at('Bob').focus(); });
      expect(document.activeElement).toBe(at(name));
      act(() => { container.querySelector<HTMLElement>('button')!.focus(); });
      expect([...container.querySelectorAll('[role="grid"] [tabindex="0"]')]).toEqual([at(name)]);
    });
  });

  it('a cell\'s single control holds the stop: it follows the row too', () => {
    const act1: Column<R> = { key: 'act', header: 'Actions', render: (r) => <button type="button">Edit {r.name}</button> };
    const t = setup([A, B, C], { columns: [cols[0], act1] });
    const btn = (n: string) => [...t.grid.querySelectorAll('button')].find((b) => b.textContent === n)!;
    act(() => { btn('Edit Bob').focus(); });
    t.set([B, A, C]);
    expect(document.activeElement).toBe(btn('Edit Bob'));
    expect(t.stops()).toEqual([btn('Edit Bob')]);
  });
  describe('virtualised', () => {
    /* a 300 px box under a 44 px header, rows of 44 px: rows 0 to 4 are wholly in sight, more are drawn (overscan) */
    const many: R[] = Array.from({ length: 200 }, (_, i) => ({ id: String(i), name: `n${i}` }));
    const last = [...many.slice(0, 2), ...many.slice(3), many[2]];   /* n2 to the end, far outside the window */
    const sizes = () => {
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.tagName === 'THEAD' ? 44 : 0; });
    };
    it('focus elsewhere: a row moved within the window keeps the stop; sorted out of it, the last row in sight stands in until it is back', () => {
      sizes();
      const t = setup(many, { maxHeight: 300 });
      act(() => { t.cellOf('n2').focus(); });
      t.outside();
      const swapped = [many[1], many[2], many[0], ...many.slice(3)];
      t.set(swapped);
      expect(t.stops()).toEqual([t.cellOf('n2')]);
      t.set(last);
      expect(t.grid.querySelector('[data-r="199"]')).toBeNull();
      expect(t.stops()).toEqual([t.cellOf('n5')]);
      t.set(swapped);
      expect(t.stops()).toEqual([t.cellOf('n2')]);
    });
    it('the focused row sorted out of the window: the focus goes to the last row in sight, and the stop is that row\'s from then on', () => {
      sizes();
      const t = setup(many, { maxHeight: 300 });
      act(() => { t.cellOf('n2').focus(); });
      t.set(last);
      expect(document.activeElement).toBe(t.cellOf('n5'));
      expect(t.stops()).toEqual([t.cellOf('n5')]);
      t.set(many);
      expect(document.activeElement).toBe(t.cellOf('n5'));
      expect(t.stops()).toEqual([t.cellOf('n5')]);
    });
    it('while another row stands in for the stop, focus going into a grid inside a cell, and out of the table, leaves the stop where it is', () => {
      sizes();
      const inner: Column<R> = { key: 'in', header: 'Inner', render: (r) => <div role="grid" aria-label={`g ${r.name}`}><span role="row"><span role="gridcell" tabIndex={-1}>x</span></span></div> };
      const t = setup(many, { maxHeight: 300, columns: [cols[0], inner] });
      act(() => { t.cellOf('n2').focus(); });
      t.outside();
      t.set(last);
      expect(t.stops()).toEqual([t.cellOf('n5')]);
      act(() => { t.grid.querySelector<HTMLElement>('[aria-label="g n0"] [role="gridcell"]')!.focus(); });
      expect(t.stops()).toEqual([t.cellOf('n5')]);
      t.outside();
      expect(t.stops()).toEqual([t.cellOf('n5')]);
    });
    it('rows given in another order, or filtered, in the same update as Ctrl+End: the stop is where the focus is, on the row that is last', () => {
      sizes();
      /* an ancestor that gives other rows on the same key press, and others again on a press of its button */
      const App = ({ to, then }: { to: R[]; then?: R[] }) => {
        const [rows, setRows] = useState(many);
        return <div onKeyDown={(e) => { if (e.key === 'End') setRows(to); }}><button type="button" onClick={() => setRows(then ?? to)}>Then</button><DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={cols} maxHeight={300} /></div>;
      };
      const go = (to: R[], then?: R[]) => {
        const { container } = render(<App to={to} then={then} />);
        act(() => { container.querySelector<HTMLElement>('[data-r="0"][data-c="1"]')!.focus(); });
        act(() => { fireEvent.keyDown(document.activeElement!, { key: 'End', ctrlKey: true }); });
        const end = container.querySelector<HTMLElement>(`[data-r="${to.length - 1}"][data-c="1"]`)!;
        expect(document.activeElement).toBe(end);
        expect([...container.querySelectorAll('[tabindex="0"]')]).toEqual([end]);
        return { container, end };
      };
      /* the last two rows change places: the row now last */
      expect(go([...many.slice(0, 198), many[199], many[198]]).end.parentElement!.textContent).toBe('n198198');
      cleanup();
      /* the focused row itself becomes the last: it keeps the focus (no focus event), and has the stop, as its own:
         with the focus elsewhere and another row given last, the stop is still that row's */
      const kept = go([...many.slice(1), many[0]], [...many.slice(1, 199), many[0], many[199]]);
      expect(kept.end.parentElement!.textContent).toBe('n00');
      const then = kept.container.querySelector<HTMLElement>('button')!;
      act(() => { then.focus(); });
      act(() => { fireEvent.click(then); });
      expect([...kept.container.querySelectorAll<HTMLElement>('[tabindex="0"]')].map((x) => x.parentElement!.textContent)).toEqual(['n00']);
      cleanup();
      /* three rows left, the focused one last: the place asked for is gone, and the stop, the place's until its row
         is drawn, is on the last row there is, which has the focus */
      expect(go([many[1], many[199], many[0]]).end.parentElement!.textContent).toBe('n00');
    });
    it('Ctrl+End to a row not drawn yet, and the app sends the focus on from there: the stop goes with the focus', () => {
      sizes();
      const { container } = render(<DataTable<R> aria-label="t" rows={many} rowKey={(r) => r.id} columns={cols} maxHeight={300}
        onFocus={(e) => { if ((e.target as HTMLElement).dataset.r === '199') container.querySelector<HTMLElement>('[data-r="198"][data-c="1"]')!.focus(); }} />);
      act(() => { container.querySelector<HTMLElement>('[data-r="0"][data-c="1"]')!.focus(); });
      act(() => { fireEvent.keyDown(document.activeElement!, { key: 'End', ctrlKey: true }); });
      const to = container.querySelector<HTMLElement>('[data-r="198"][data-c="1"]')!;
      expect(document.activeElement).toBe(to);
      expect([...container.querySelectorAll('[tabindex="0"]')]).toEqual([to]);
    });
  });
});
