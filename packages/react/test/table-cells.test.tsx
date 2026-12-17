/* #600: what a cell with no `render` shows (dates, true and false), and a cell holding several controls reached from
   the keyboard. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { DataTable, Radio, RadioGroup, SegmentedControl, Slider, tableToCSV, type Column } from '../src';
import { shownValue } from '../src/table-text';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('DataTable: a field shown with no render', () => {
  type R = { id: string; when?: Date; on?: boolean };
  const cols: Column<R>[] = [{ key: 'id', header: 'Id' }, { key: 'when', header: 'When', sortable: true }, { key: 'on', header: 'On' }];
  const cells = (c: HTMLElement, i: number) => [...c.querySelectorAll('tbody:last-of-type tr')].map((tr) => tr.children[i].textContent);

  it('a date: written as the locale writes it, the time too unless it is midnight, and nothing thrown', () => {
    const day = new Date(2024, 0, 5), at = new Date(2024, 0, 8, 14, 30);
    const rows: R[] = [{ id: 'a', when: day }, { id: 'b', when: at }, { id: 'c', when: new Date(NaN) }];
    const { container } = render(<DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={cols} locale="ko-KR" />);
    expect(cells(container, 1)).toEqual([
      new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium' }).format(day),
      new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(at),
      '–없음',
    ]);
  });
  it('dates still sort by time, and CSV still writes ISO 8601', () => {
    const rows: R[] = [{ id: 'a', when: new Date(2024, 0, 8) }, { id: 'b', when: new Date(2024, 0, 5) }];
    const { container } = render(<DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={cols} defaultSort={{ key: 'when', dir: 'asc' }} />);
    expect(cells(container, 0)).toEqual(['b', 'a']);
    expect(tableToCSV(rows, cols.slice(1, 2), { header: false })).toBe(`${rows[0].when!.toISOString()}\r\n${rows[1].when!.toISOString()}`);
  });
  it('true and false: shown as copying and CSV write them; a missing one is empty', () => {
    const rows: R[] = [{ id: 'a', on: true }, { id: 'b', on: false }, { id: 'c' }];
    const { container } = render(<DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={cols} locale="en-US" />);
    expect(cells(container, 2)).toEqual(['true', 'false', '–None']);
    expect(tableToCSV(rows, cols.slice(2), { header: false })).toBe('true\r\nfalse\r\n""');
  });
  it('on the server, a date is left out until the page is hydrated (the zones may differ); then it is written', async () => {
    const day = new Date(2024, 0, 5);
    const el = <DataTable<R> aria-label="t" rows={[{ id: 'a', when: day }]} rowKey={(r) => r.id} columns={cols} locale="en-US" />;
    const html = renderToString(el);
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    expect(cells(host, 1)).toEqual(['']);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    expect(cells(host, 1)).toEqual([new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(day)]);
    await act(async () => { root!.unmount(); });
    host.remove();
  });
  it('a column with render or meter does not read the field', () => {
    const row = { id: 'a', get a(): number { throw new Error('read'); }, get b(): number { throw new Error('read'); } };
    expect(() => render(<DataTable<typeof row> aria-label="t" rows={[row]} rowKey={(r) => r.id}
      columns={[{ key: 'id', header: 'Id' }, { key: 'a', header: 'A', render: () => 'kept' }, { key: 'b', header: 'B', meter: { value: () => 1, format: () => '1' } }]} />)).not.toThrow();
  });
  it('the formatters are kept per locale and time zone: a zone met later is not written in an earlier one', () => {
    const at = new Date(Date.UTC(2026, 11, 16, 20, 0, 30));   /* 12:00:30 in Los Angeles, 05:00:30 on the 17th in Seoul */
    const la = shownValue(at, 'en-US', 'America/Los_Angeles'), seoul = shownValue(at, 'en-US', 'Asia/Seoul');
    expect(la).toBe(new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles' }).format(at));
    expect(seoul).toBe(new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(at));
    expect(String(la)).toContain('Dec 16');
    expect(String(seoul)).toContain('Dec 17');
  });
  it('a summary row: a date and false are shown there too', () => {
    const pin: R = { id: 'p', when: new Date(2024, 0, 5), on: false };
    const { container } = render(<DataTable<R> aria-label="t" rows={[]} pinnedRows={[pin]} rowKey={(r) => r.id} columns={cols} locale="en-US" />);
    const tds = [...container.querySelectorAll('.sg-table__pinned tr')[0].children].map((x) => x.textContent);
    expect(tds).toEqual(['p', new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(pin.when!), 'false']);
  });
});

describe('DataTable: a cell with several controls, or a field (APG grid: F2 / Enter, Tab, Escape)', () => {
  type R = { id: string; name: string };
  const rows: R[] = [{ id: '1', name: 'Alice' }, { id: '2', name: 'Bob' }];
  const actions: Column<R> = { key: 'act', header: 'Actions', render: (r) => <><button type="button">Edit {r.name}</button><button type="button">Delete {r.name}</button></> };
  const cols: Column<R>[] = [{ key: 'name', header: 'Name' }, actions, { key: 'id', header: 'Id' }];
  const setup = (extra: Partial<Parameters<typeof DataTable<R>>[0]> = {}) => {
    const utils = render(<DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={cols} {...extra} />);
    const cell = (r: number, c: number) => utils.container.querySelector<HTMLElement>(`[data-r="${r}"][data-c="${c}"]`)!;
    const btn = (name: string) => [...utils.container.querySelectorAll('button')].find((b) => b.textContent === name)!;
    /* the key as the browser sends it: to the focused element; Tab moves the focus only where nothing cancelled it */
    const key = (k: string, o: object = {}) => fireEvent.keyDown(document.activeElement!, { key: k, ...o });
    const stops = () => [...utils.container.querySelectorAll<HTMLElement>('[tabindex="0"]')].filter((x) => x.closest('[role="grid"]') === utils.container.querySelector('[role="grid"]'));
    return { ...utils, cell, btn, key, stops };
  };

  it('the arrow keys pass over such a cell: it keeps the focus, and the grid stays one tab stop', () => {
    const { cell, key, stops } = setup();
    cell(0, 0).focus();
    key('ArrowRight');
    expect(document.activeElement).toBe(cell(0, 1));
    expect(stops()).toEqual([cell(0, 1)]);
    key('ArrowRight');
    expect(document.activeElement).toBe(cell(0, 2));
    key('ArrowLeft'); key('ArrowDown');
    expect(document.activeElement).toBe(cell(1, 1));
  });
  it('a cell with a single control still hands it the focus', () => {
    const one: Column<R> = { key: 'act', header: 'Actions', render: (r) => <button type="button">Edit {r.name}</button> };
    const { cell, btn, key, stops } = setup({ columns: [cols[0], one] });
    cell(0, 0).focus();
    key('ArrowRight');
    expect(document.activeElement).toBe(btn('Edit Alice'));
    expect(stops()).toEqual([btn('Edit Alice')]);
  });
  it('a group in a cell loses its own box\'s stop with its items\' (Firefox makes a scroller with no stop inside one), and the box is no control of the cell', () => {
    const group: Column<R> = { key: 'act', header: 'View', render: (r) => <div role="radiogroup" aria-label={`View ${r.name}`} style={{ overflow: 'auto' }}><button type="button" role="radio" aria-checked="true">A {r.name}</button><button type="button" role="radio" aria-checked="false">B {r.name}</button></div> };
    const { cell, btn, key, stops, container } = setup({ columns: [cols[0], group] });
    const boxes = [...container.querySelectorAll<HTMLElement>('[role=radiogroup]')];
    expect(boxes.map((x) => x.getAttribute('tabindex'))).toEqual(['-1', '-1']);
    cell(0, 1).focus();
    expect(stops()).toEqual([cell(0, 1)]);
    key('F2');
    expect(document.activeElement).toBe(btn('A Alice'));
    /* one stop: Tab stays on the group's chosen item, not on its box */
    key('Tab');
    expect(document.activeElement).toBe(btn('A Alice'));
  });
  it('a group\'s box given a stop of its own later (a listbox that takes the focus itself) becomes a control of its cell', () => {
    const Box = ({ ready }: { ready: boolean }) => <div role="listbox" aria-label="Pick" tabIndex={ready ? 0 : undefined} aria-activedescendant={ready ? 'o1' : undefined}><div role="option" id="o1" aria-selected="true">One</div></div>;
    const col = (ready: boolean): Column<R> => ({ key: 'act', header: 'Pick', render: () => <Box ready={ready} /> });
    const { cell, key, rerender, container } = setup({ columns: [cols[0], col(false)] });
    const box = () => container.querySelector<HTMLElement>('[data-r="0"] [role=listbox]')!;
    expect(box().getAttribute('tabindex')).toBe('-1');
    rerender(<DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={[cols[0], col(true)]} />);
    cell(0, 1).focus();
    /* out of the tab order like any control in a cell, and gone into with F2 */
    expect(box().getAttribute('tabindex')).toBe('-1');
    key('F2');
    expect(document.activeElement).toBe(box());
    key('Escape');
    expect(document.activeElement).toBe(cell(0, 1));
  });
  it('Safari\'s Option+Tab goes round the cell as Tab does', () => {
    const { cell, btn, key } = setup();
    cell(0, 1).focus();
    key('F2');
    expect(key('Tab', { altKey: true })).toBe(false);
    expect(document.activeElement).toBe(btn('Delete Alice'));
    expect(key('Tab', { altKey: true, shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(btn('Edit Alice'));
  });
  it('Tab from something in the cell that is not one of its controls is left to the browser (Firefox stops on a scroller)', () => {
    const scroller: Column<R> = { key: 'act', header: 'Actions', render: (r) => <div data-scroller={r.id} style={{ overflow: 'auto' }}><button type="button">Edit {r.name}</button><button type="button">Delete {r.name}</button></div> };
    const { cell, container } = setup({ columns: [cols[0], scroller] });
    cell(0, 1).focus();
    /* the key as Firefox sends it once the scroller itself has the focus: no control of the cell */
    const box = container.querySelector<HTMLElement>('[data-scroller="1"]')!;
    expect(fireEvent.keyDown(box, { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(box, { key: 'Tab', shiftKey: true })).toBe(true);
  });
  it('F2 goes in at the first control; Tab and Shift+Tab go round the cell; the arrow keys are the controls\'; Escape and F2 come out', () => {
    const { cell, btn, key, stops } = setup();
    cell(0, 1).focus();
    key('F2');
    expect(document.activeElement).toBe(btn('Edit Alice'));
    expect(key('Tab')).toBe(false);
    expect(document.activeElement).toBe(btn('Delete Alice'));
    key('Tab');
    expect(document.activeElement).toBe(btn('Edit Alice'));
    key('Tab', { shiftKey: true });
    expect(document.activeElement).toBe(btn('Delete Alice'));
    key('ArrowDown'); key('ArrowRight');
    expect(document.activeElement).toBe(btn('Delete Alice'));
    expect(stops()).toEqual([cell(0, 1)]);
    key('Escape');
    expect(document.activeElement).toBe(cell(0, 1));
    key('F2'); key('F2');
    expect(document.activeElement).toBe(cell(0, 1));
    key('ArrowDown');
    expect(document.activeElement).toBe(cell(1, 1));
  });
  it('Enter goes in too when rows have no onRowClick; with onRowClick, Enter on the cell is the row\'s and F2 goes in', () => {
    const { cell, btn, key } = setup();
    cell(0, 1).focus();
    key('Enter');
    expect(document.activeElement).toBe(btn('Edit Alice'));
    cleanup();
    const onRowClick = vi.fn();
    const t = setup({ onRowClick });
    t.cell(0, 1).focus();
    t.key('Enter');
    expect(onRowClick).toHaveBeenCalledWith(rows[0]);
    expect(document.activeElement).toBe(t.cell(0, 1));
    t.key('F2');
    expect(document.activeElement).toBe(t.btn('Edit Alice'));
    t.key('Enter');   /* the button's own (the browser presses it) */
    expect(onRowClick).toHaveBeenCalledTimes(1);
  });
  it('a control focused by a press is inside its cell: Tab goes round the cell, and focus elsewhere leaves it', () => {
    const { cell, btn, key } = setup();
    btn('Delete Alice').focus();
    key('Tab');
    expect(document.activeElement).toBe(btn('Edit Alice'));
    cell(1, 0).focus();
    key('ArrowRight');
    expect(document.activeElement).toBe(cell(1, 1));
  });
  it('two fields between plain cells: → passes over them; F2 goes in, Tab goes round them, Escape comes out, → goes on', () => {
    const fields: Column<R> = { key: 'f', header: 'Fields', render: (r) => <><input aria-label={`First ${r.name}`} /><input aria-label={`Last ${r.name}`} /></> };
    const { cell, key, container } = setup({ columns: [cols[0], fields, { key: 'id', header: 'Status' }] });
    const input = (n: string) => container.querySelector<HTMLInputElement>(`input[aria-label="${n}"]`)!;
    cell(0, 0).focus();
    key('ArrowRight');
    expect(document.activeElement).toBe(cell(0, 1));
    key('ArrowRight');
    expect(document.activeElement).toBe(cell(0, 2));
    key('ArrowLeft'); key('F2');
    expect(document.activeElement).toBe(input('First Alice'));
    key('ArrowRight');
    expect(document.activeElement).toBe(input('First Alice'));
    key('Tab');
    expect(document.activeElement).toBe(input('Last Alice'));
    key('Tab');
    expect(document.activeElement).toBe(input('First Alice'));
    key('Escape');
    expect(document.activeElement).toBe(cell(0, 1));
    key('ArrowRight');
    expect(document.activeElement).toBe(cell(0, 2));
  });
  it('a single field keeps the focus on its cell too', () => {
    const field: Column<R> = { key: 'f', header: 'Note', render: (r) => <input aria-label={`Note ${r.name}`} /> };
    const { cell, key } = setup({ columns: [cols[0], field, cols[2]] });
    cell(0, 0).focus();
    key('ArrowRight'); key('ArrowRight');
    expect(document.activeElement).toBe(cell(0, 2));
  });
  it('a SegmentedControl in a cell keeps its own keys inside; Tab stops on it once, at its chosen option', () => {
    const onChange = vi.fn();
    const seg: Column<R> = { key: 's', header: 'View', render: () => <><SegmentedControl aria-label="View" defaultValue="b" onChange={onChange} options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }]} /><button type="button">Reset</button></> };
    const { cell, btn, key, container } = setup({ columns: [cols[0], seg, cols[2]], rows: [rows[0]] });
    const radio = (n: string) => [...container.querySelectorAll<HTMLElement>('[role="radio"]')].find((x) => x.textContent === n)!;
    cell(0, 0).focus();
    key('ArrowRight');
    expect(document.activeElement).toBe(cell(0, 1));
    key('F2');
    expect(document.activeElement).toBe(radio('B'));
    key('ArrowRight');
    expect(onChange).toHaveBeenLastCalledWith('c');
    expect(document.activeElement).toBe(radio('C'));
    key('ArrowDown');
    expect(onChange).toHaveBeenLastCalledWith('a');
    expect(document.activeElement).toBe(radio('A'));
    key('Tab');
    expect(document.activeElement).toBe(btn('Reset'));
    key('Tab');
    expect(document.activeElement).toBe(radio('A'));
    key('Escape');
    expect(document.activeElement).toBe(cell(0, 1));
    /* the radio chosen inside put itself back in the tab order; coming out takes it out again: one stop */
    const own = () => [...container.querySelectorAll<HTMLElement>('[tabindex="0"]')];
    expect(own()).toEqual([cell(0, 1)]);
    key('F2'); key('ArrowRight');
    act(() => { (document.activeElement as HTMLElement).blur(); });
    expect(own()).toEqual([cell(0, 1)]);
  });
  it('focus going from inside a cell into a grid in another cell leaves no control of this grid in the tab order', () => {
    const seg: Column<R> = { key: 's', header: 'View', render: () => <SegmentedControl aria-label="View" defaultValue="a" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} /> };
    const nested: Column<R> = { key: 'n', header: 'Inner', render: (r) => <DataTable<R> aria-label={`inner ${r.name}`} rows={rows} rowKey={(x) => x.id} columns={[cols[0]]} /> };
    const { cell, key, container } = setup({ columns: [seg, nested], rows: [rows[0]] });
    const outer = container.querySelector('[role="grid"]')!;
    cell(0, 0).focus();
    key('F2'); key('ArrowRight');
    act(() => { container.querySelector<HTMLElement>('[aria-label="inner Alice"] [data-r="0"][data-c="0"]')!.focus(); });
    const outerStops = [...outer.querySelectorAll<HTMLElement>('[tabindex="0"]')].filter((x) => x.closest('[role="grid"]') === outer);
    expect(outerStops).toEqual([cell(0, 0)]);
  });
  it('a lone control that keeps the arrow keys (a slider, an editor) keeps the focus on its cell, and is gone into', () => {
    const onChange = vi.fn();
    const slider: Column<R> = { key: 's', header: 'Level', render: () => <Slider aria-label="Level" defaultValue={5} min={0} max={10} onChange={onChange} /> };
    const { cell, key, container } = setup({ columns: [cols[0], slider, cols[2]], rows: [rows[0]] });
    cell(0, 0).focus();
    key('ArrowRight');
    expect(document.activeElement).toBe(cell(0, 1));
    key('F2');
    const s = container.querySelector<HTMLElement>('[role="slider"]')!;
    expect(document.activeElement).toBe(s);
    key('ArrowRight');
    expect(onChange).toHaveBeenLastCalledWith(6);
    expect(document.activeElement).toBe(s);
    key('Escape'); key('ArrowRight');
    expect(document.activeElement).toBe(cell(0, 2));
    cleanup();
    const editor: Column<R> = { key: 'e', header: 'Note', render: () => <div contentEditable suppressContentEditableWarning aria-label="Note">x</div> };
    const t = setup({ columns: [cols[0], editor, cols[2]], rows: [rows[0]] });
    t.cell(0, 0).focus();
    t.key('ArrowRight');
    expect(document.activeElement).toBe(t.cell(0, 1));
    expect(t.stops()).toEqual([t.cell(0, 1)]);
  });
  it('native radios of one name (RadioGroup) are one stop, gone into at the checked one; a lone input button still takes the focus', () => {
    const radios: Column<R> = { key: 'r', header: 'Size', render: () => <><RadioGroup aria-label="Size" defaultValue="l"><Radio value="s" label="S" /><Radio value="l" label="L" /></RadioGroup><button type="button">Clear</button></> };
    const t = setup({ columns: [cols[0], radios], rows: [rows[0]] });
    const l = t.container.querySelector<HTMLInputElement>('input[value="l"]')!;
    t.cell(0, 1).focus();
    t.key('F2');
    expect(document.activeElement).toBe(l);
    t.key('Tab');
    expect(document.activeElement).toBe(t.btn('Clear'));
    t.key('Tab');
    expect(document.activeElement).toBe(l);
    cleanup();
    /* in a plain container, too */
    const plain: Column<R> = { key: 'r', header: 'Size', render: (r) => <span><input type="radio" name={`p${r.id}`} aria-label="S" /><input type="radio" name={`p${r.id}`} aria-label="L" defaultChecked /></span> };
    const p = setup({ columns: [cols[0], plain], rows: [rows[0]] });
    p.cell(0, 1).focus();
    p.key('F2');
    expect(document.activeElement).toBe(p.container.querySelector('input[aria-label="L"]'));
    p.key('Tab');
    expect(document.activeElement).toBe(p.container.querySelector('input[aria-label="L"]'));
    cleanup();
    /* a listbox focused itself (its options by aria-activedescendant) is one stop, at the listbox */
    const lb: Column<R> = { key: 'l', header: 'Pick', render: () => <><div role="listbox" tabIndex={0} aria-label="Pick" aria-activedescendant="o1"><div role="option" id="o1" tabIndex={-1} aria-selected="false">One</div></div><button type="button">Go</button></> };
    const q = setup({ columns: [cols[0], lb], rows: [rows[0]] });
    q.cell(0, 1).focus();
    q.key('F2');
    expect(document.activeElement).toBe(q.container.querySelector('[role="listbox"]'));
    q.key('Tab');
    expect(document.activeElement).toBe(q.btn('Go'));
    q.key('Tab');
    expect(document.activeElement).toBe(q.container.querySelector('[role="listbox"]'));
    cleanup();
    const ib: Column<R> = { key: 'b', header: 'Go', render: () => <input type="button" value="Go" /> };
    const u = setup({ columns: [cols[0], ib, cols[2]], rows: [rows[0]] });
    u.cell(0, 0).focus();
    u.key('ArrowRight');
    expect(document.activeElement).toBe(u.container.querySelector('input[type="button"]'));
    u.key('ArrowRight');
    expect(document.activeElement).toBe(u.cell(0, 2));
  });
  it('a key a single control handles itself does not move the grid', () => {
    const own: Column<R> = { key: 'o', header: 'Own', render: () => <button type="button" onKeyDown={(e) => { if (e.key === 'ArrowRight') e.preventDefault(); }}>Own</button> };
    const { cell, btn, key } = setup({ columns: [cols[0], own, cols[2]], rows: [rows[0]] });
    cell(0, 0).focus();
    key('ArrowRight');
    expect(document.activeElement).toBe(btn('Own'));
    key('ArrowRight');
    expect(document.activeElement).toBe(btn('Own'));
  });
  it('a press on a field in a row does not call onRowClick', () => {
    const onRowClick = vi.fn();
    const fields: Column<R> = { key: 'f', header: 'Fields', render: () => <><select aria-label="Pick"><option>a</option></select><textarea aria-label="Text" /></> };
    const { container } = setup({ columns: [cols[0], fields], rows: [rows[0]], onRowClick });
    fireEvent.click(container.querySelector('select')!);
    fireEvent.click(container.querySelector('textarea')!);
    expect(onRowClick).not.toHaveBeenCalled();
  });
  it('a control the cell hides, or a disabled one, is not one of its controls', () => {
    const withHidden: Column<R> = { key: 'act', header: 'Actions', render: (r) => <><button type="button" hidden>Undo {r.name}</button><span ref={(e) => e?.setAttribute('inert', '')}><a href="#x">Old {r.name}</a></span><button type="button">Edit {r.name}</button><button type="button">Delete {r.name}</button></> };
    const t = setup({ columns: [cols[0], withHidden] });
    t.cell(0, 1).focus();
    t.key('F2');
    expect(document.activeElement).toBe(t.btn('Edit Alice'));
    t.key('Tab'); t.key('Tab');
    expect(document.activeElement).toBe(t.btn('Edit Alice'));
    cleanup();
    /* a disabled one left out: a single control, which takes the focus */
    const withDisabled: Column<R> = { key: 'act', header: 'Actions', render: (r) => <><button type="button" disabled>Undo {r.name}</button><button type="button">Edit {r.name}</button></> };
    const d = setup({ columns: [cols[0], withDisabled] });
    d.cell(0, 0).focus();
    d.key('ArrowRight');
    expect(document.activeElement).toBe(d.btn('Edit Alice'));
    cleanup();
    /* an empty table's select-all checkbox is disabled: Tab still reaches the grid, at its header cell */
    const { container } = render(<DataTable<R> aria-label="t" rows={[]} rowKey={(r) => r.id} columns={cols} selectable />);
    expect([...container.querySelectorAll('[tabindex="0"]')]).toEqual([container.querySelector('[data-r="-1"][data-c="0"]')]);
  });
  it('a grid inside a cell keeps its own controls and keys', () => {
    const inner = (r: R) => <DataTable<R> aria-label={`inner ${r.name}`} rows={rows} rowKey={(x) => x.id} columns={[cols[0]]} />;
    const nested: Column<R> = { key: 'act', header: 'Actions', render: (r) => <><button type="button">Edit {r.name}</button>{inner(r)}</> };
    const { cell, btn, key, container, stops } = setup({ columns: [cols[0], nested] });
    cell(0, 0).focus();
    key('ArrowRight');
    expect(document.activeElement).toBe(btn('Edit Alice'));
    /* a key in the inner grid moves the inner grid only; it keeps its own one stop, whatever the outer grid does */
    const innerGrid = container.querySelector<HTMLElement>('[aria-label="inner Alice"]')!;
    const innerStops = () => [...innerGrid.querySelectorAll<HTMLElement>('[tabindex="0"]')].filter((x) => x.closest('[role="grid"]') === innerGrid);
    expect(innerStops()).toHaveLength(1);
    innerGrid.querySelector<HTMLElement>('[data-r="0"][data-c="0"]')!.focus();
    key('ArrowDown');
    expect(document.activeElement).toBe(innerGrid.querySelector('[data-r="1"][data-c="0"]'));
    expect(innerStops()).toEqual([document.activeElement]);
    expect(stops()).toEqual([btn('Edit Alice')]);
    /* and a grid of the app's is not one of the cell's controls */
    cleanup();
    const appGrid: Column<R> = { key: 'act', header: 'Actions', render: (r) => <><button type="button">Edit {r.name}</button><div role="grid" tabIndex={0} aria-label={`g ${r.name}`}><span role="row"><span role="gridcell" tabIndex={-1}>x</span></span></div></> };
    const g = setup({ columns: [cols[0], appGrid] });
    g.cell(0, 0).focus();
    g.key('ArrowRight');
    expect(document.activeElement).toBe(g.btn('Edit Alice'));
    /* a key in it (cells without the table's own marks) is its own, and focus in it does not move this grid's stop */
    g.container.querySelector<HTMLElement>('[role="gridcell"]')!.focus();
    g.key('ArrowDown'); g.key('Escape');
    expect(document.activeElement).toBe(g.container.querySelector('[role="gridcell"]'));
    expect(g.stops()).toEqual([g.btn('Edit Alice')]);
  });
  it('a table in a hidden panel still hands its stop to a cell\'s single control', () => {
    const one: Column<R> = { key: 'act', header: 'Actions', render: (r) => <button type="button">Edit {r.name}</button> };
    const T = ({ n }: { n: number }) => <div data-testid="panel"><DataTable<R> aria-label={`t${n}`} rows={rows} rowKey={(r) => r.id} columns={[one, cols[0]]} /></div>;
    const { container, rerender } = render(<T n={0} />);
    act(() => { container.querySelector<HTMLElement>('[data-r="0"][data-c="0"] button')!.focus(); });
    container.querySelector('[data-testid="panel"]')!.setAttribute('hidden', '');
    rerender(<T n={1} />);
    expect([...container.querySelectorAll<HTMLElement>('[tabindex="0"]')].map((x) => x.textContent)).toEqual(['Edit Alice']);
  });
  it('virtualised: a key to a row not drawn yet lands on that cell once it is', () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => { frames.push(f); return frames.length; });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.tagName === 'THEAD' ? 44 : 0; });
    const many: R[] = Array.from({ length: 200 }, (_, i) => ({ id: String(i), name: `n${i}` }));
    const { container } = render(<DataTable<R> aria-label="t" rows={many} rowKey={(r) => r.id} columns={[cols[0], actions]} maxHeight={300} />);
    act(() => { container.querySelector<HTMLElement>('[data-r="0"][data-c="0"]')!.focus(); });
    expect(container.querySelector('[data-r="199"]')).toBeNull();
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'End', ctrlKey: true }); });
    const end = container.querySelector<HTMLElement>('[data-r="199"][data-c="1"]')!;
    expect(document.activeElement).toBe(end);
    expect([...container.querySelectorAll<HTMLElement>('[tabindex="0"]')]).toEqual([end]);
    act(() => { fireEvent.keyDown(end, { key: 'F2' }); });
    expect(document.activeElement!.textContent).toBe('Edit n199');
  });
  it('Space on a control of the app\'s is the control\'s; on the cell or the row\'s checkbox it chooses the row', () => {
    const onSelectedChange = vi.fn();
    const withBox: Column<R> = { key: 'act', header: 'Actions', render: (r) => <><input type="checkbox" aria-label={`Flag ${r.name}`} /><button type="button">Edit {r.name}</button></> };
    const { cell, key, container } = setup({ columns: [cols[0], withBox], selectable: true, onSelectedChange });
    container.querySelector<HTMLElement>('input[aria-label="Flag Alice"]')!.focus();
    expect(key(' ')).toBe(true);   /* not cancelled: the browser ticks the box */
    expect(onSelectedChange).not.toHaveBeenCalled();
    cell(0, 1).focus();
    key(' ');
    expect(onSelectedChange).toHaveBeenLastCalledWith(['1']);
    container.querySelector<HTMLElement>('[data-r="1"][data-c="0"] input')!.focus();
    key(' ');
    expect(onSelectedChange).toHaveBeenLastCalledWith(['1', '2']);
  });
});
