/* #928: a field disabled while its panel is open, by its own `disabled` or by a fieldset around it (which tells no one):
   the panel closes, and nothing pressed as it leaves changes the value */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { ColumnChooser, Combobox, Composer, ComposerSuggestions, DataTable, DatePicker, DateRangePicker, DateTimePicker, NumberField, Select, TimePicker } from '../src';

const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
type Spies = { change: () => void; clear: () => void; text: (t: string, why: string) => void };
type Field = (s: Spies, disabled?: boolean) => ReactElement;
const fields: Record<string, Field> = {
  DatePicker: (s, d) => <DatePicker label="F" clearable defaultValue={new Date(2026, 5, 10)} onChange={s.change} onClear={s.clear} disabled={d} />,
  DateRangePicker: (s, d) => <DateRangePicker label="F" clearable defaultValue={{ start: new Date(2026, 5, 10), end: new Date(2026, 5, 12) }} onChange={s.change} onClear={s.clear} disabled={d} />,
  TimePicker: (s, d) => <TimePicker label="F" clearable defaultValue="10:00" onChange={s.change} onClear={s.clear} disabled={d} />,
  DateTimePicker: (s, d) => <DateTimePicker label="F" clearable defaultValue="2026-06-10T10:00" onChange={s.change} onClear={s.clear} disabled={d} />,
  Select: (s, d) => <Select label="F" defaultValue="a" onChange={s.change} options={options} disabled={d} />,
  Combobox: (s, d) => <Combobox label="F" defaultValue="a" onChange={s.change} onInputChange={s.text} options={options} disabled={d} />,
};
const panel = () => document.querySelector('.sg-portal [role=dialog], .sg-portal [role=listbox]');
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

function setup(field: Field, how: 'fieldset' | 'option' | 'legend') {
  const s = { change: vi.fn(), clear: vi.fn(), text: vi.fn() };
  let set!: (d: boolean) => void;
  function App() {
    const [off, setOff] = useState(false);
    set = setOff;
    if (how === 'option') return field(s, off);
    return <fieldset disabled={off}>{how === 'legend' ? <legend>{field(s)}</legend> : <div>{field(s)}</div>}</fieldset>;
  }
  const { container } = render(<App />);
  const control = container.querySelector<HTMLElement>('input[role=combobox]') ?? container.querySelector<HTMLElement>('button')!;
  return { ...s, control, open: () => act(async () => { control.focus(); fireEvent.click(control); }), disable: (d = true) => act(async () => { set(d); }) };
}

/* the panel's motions held, so that it stays in the page while it leaves, until they are let go */
const held: (() => void)[] = [];
beforeEach(() => {
  vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise<void>((r) => { held.push(r); }), playState: 'running', cancel() {}, finish() {}, pause() {}, onfinish: null }) as unknown as Animation);
});
afterEach(() => { vi.restoreAllMocks(); });
const letGo = () => act(async () => { held.splice(0).forEach((r) => r()); await new Promise((r) => setTimeout(r, 0)); held.splice(0).forEach((r) => r()); });

/* what can take a value in each open panel, and what it then tells the app */
const day = () => [...document.querySelectorAll<HTMLElement>('.sg-portal .sg-day')].filter((x) => /\b15\b/.test(x.getAttribute('aria-label') ?? x.textContent ?? ''));
const button = (text: string) => () => [...document.querySelectorAll<HTMLElement>('.sg-portal button')].filter((x) => x.textContent?.trim() === text);
const option = () => [...document.querySelectorAll<HTMLElement>('.sg-portal [role=option]')].filter((x) => x.textContent?.trim() === 'B');
const turn = () => act(async () => { fireEvent.keyDown(document.querySelector<HTMLElement>('.sg-portal [role=spinbutton], .sg-portal .sg-wheel__scroller')!, { key: 'ArrowDown' }); await new Promise((r) => setTimeout(r, 30)); });
const presses: [string, string, () => HTMLElement[], 'change' | 'clear', (() => Promise<void>)?][] = [
  ['DatePicker', 'a day', day, 'change'], ['DatePicker', 'Clear', button('Clear'), 'clear'],
  ['DateRangePicker', 'Clear', button('Clear'), 'clear'],
  ['TimePicker', 'Done, the wheel turned', button('Done'), 'change', turn], ['TimePicker', 'Clear', button('Clear'), 'clear'],
  ['DateTimePicker', 'Done, another day chosen', button('Done'), 'change', () => act(async () => { fireEvent.click(day()[0]); })], ['DateTimePicker', 'Clear', button('Clear'), 'clear'],
  ['Select', 'an option', option, 'change'], ['Combobox', 'an option', option, 'change'],
];
describe.each(presses)('%s: %s', (name, _what, find, said, before) => {
  it.each(['fieldset', 'option', 'neither'] as const)('disabled by the %s', async (how) => {
    const f = setup(fields[name], how === 'neither' ? 'option' : how);
    await f.open();
    await before?.();
    f.change.mockClear(); f.clear.mockClear();
    const target = find()[0];
    expect(target).toBeTruthy();
    if (how !== 'neither') await f.disable();
    /* still in the page, on its way out */
    expect(target.isConnected).toBe(true);
    await act(async () => { fireEvent.click(target); });
    /* the same press takes the value where the field is not disabled */
    expect(f[said]).toHaveBeenCalledTimes(how === 'neither' ? 1 : 0);
    await letGo();
  });
});

describe.each(Object.entries(fields))('%s disabled while its panel is open', (name, field) => {
  it.each(['fieldset', 'option'] as const)('by the %s: it closes, and opens again once enabled', async (how) => {
    const f = setup(field, how);
    await f.open();
    expect(panel()).not.toBeNull();
    await f.disable();
    await letGo(); await wait(400); await letGo();
    expect(panel()).toBeNull();
    expect(f.change).not.toHaveBeenCalled();
    expect(f.clear).not.toHaveBeenCalled();
    await f.disable(false);
    expect(panel()).toBeNull();
    await f.open();
    expect(panel(), name).not.toBeNull();
  });
  it('in the legend of the fieldset it is not disabled, and stays open', async () => {
    const f = setup(field, 'legend');
    await f.open();
    await f.disable();
    await wait(50);
    expect(panel()).not.toBeNull();
  });
});

describe('Combobox disabled while it is typed in', () => {
  it.each(['fieldset', 'option'] as const)('by the %s: the text goes back to the value, which is not cleared', async (how) => {
    const f = setup(fields.Combobox, how);
    await f.open();
    await act(async () => { fireEvent.change(f.control, { target: { value: '' } }); });
    await f.disable();
    await act(async () => { fireEvent.blur(f.control); });
    expect((f.control as HTMLInputElement).value).toBe('A');
    expect(f.change).not.toHaveBeenCalled();
  });
  it('says nothing when it was not being used', async () => {
    const f = setup(fields.Combobox, 'option');
    await f.disable();
    expect(f.text).not.toHaveBeenCalled();
  });
});

/* #931: the rest of what opens a panel or keeps an edit */
describe('a fieldset or an option disables what is in use', () => {
  const cols = [{ key: 'a', header: 'A', width: 200, resizable: true }, { key: 'b', header: 'B', width: 100 }];
  function host(el: (off: boolean) => ReactElement, how: 'fieldset' | 'option' | 'legend') {
    let set!: (d: boolean) => void;
    function App() { const [off, setOff] = useState(false); set = setOff; return how === 'option' ? el(off) : <fieldset disabled={off}>{how === 'legend' ? <legend>{el(false)}</legend> : el(false)}</fieldset>; }
    const r = render(<App />);
    return { ...r, disable: (d = true) => act(async () => { set(d); }) };
  }
  const click = (e: Element) => act(async () => { fireEvent.click(e); });
  /* disabled and used in one turn: before the watcher hears of it, so that only the check where the value is taken stops it */
  const atOnce = (root: HTMLElement, act1: () => void) => act(async () => { root.querySelector('fieldset')!.disabled = true; act1(); });
  const shut = async (what: string) => { await letGo(); await wait(400); await letGo(); expect(document.querySelector(what)).toBeNull(); };

  describe.each(['fieldset', 'option'] as const)('ColumnChooser, by the %s', (how) => {
    it.each(['a column', 'Show all'])('%s, pressed as the panel leaves, changes nothing', async (what) => {
      const change = vi.fn(), f = host((off) => <ColumnChooser columns={cols} hidden={['b']} onHiddenChange={change} disabled={off} />, how);
      await click(f.container.querySelector('button')!);
      const target = what === 'Show all' ? document.querySelector('.sg-colchooser__foot button')! : document.querySelectorAll('.sg-colchooser input')[1];
      await f.disable(); expect(target.isConnected).toBe(true); await click(target); expect(change).not.toHaveBeenCalled();
      await shut('.sg-colchooser'); await f.disable(false); expect(document.querySelector('.sg-colchooser')).toBeNull();
      await click(f.container.querySelector('button')!); await click(document.querySelectorAll('.sg-colchooser input')[1]); expect(change).toHaveBeenCalledWith([]);
    });
  });
  it.each(['a step', 'Reset', 'a width typed'])('DataTable: %s in the width panel, as its fieldset is disabled', async (what) => {
    const change = vi.fn(), f = host(() => <DataTable aria-label="T" rows={[{ id: 1, a: 1, b: 2 }]} rowKey="id" columns={cols} defaultColumnWidths={{ a: 220 }} onColumnWidthsChange={change} />, 'fieldset');
    await click(f.container.querySelector('.sg-table__resize')!);
    const panel = document.querySelector('.sg-table__widths')!, [less, , last] = panel.querySelectorAll('button'), field = panel.querySelector('input')!;
    if (what === 'a width typed') await act(async () => { field.focus(); fireEvent.input(field, { target: { value: '300' } }); });
    change.mockClear();
    await atOnce(f.container, () => { const el = what === 'a step' ? less : what === 'Reset' ? last : field; expect(el.isConnected).toBe(true); if (el === field) fireEvent.blur(el); else fireEvent.click(el); });
    expect(change).not.toHaveBeenCalled(); await shut('.sg-table__widths');
    f.container.querySelector('fieldset')!.disabled = false; await click(f.container.querySelector('.sg-table__resize')!); await click(document.querySelector('.sg-table__widths button')!); expect(change).toHaveBeenCalledTimes(1);
  });
  it.each(['fieldset', 'option'] as const)('Composer: a suggestion pressed as the %s disables the field', async (how) => {
    const f = host((off) => <Composer disabled={off} onSend={() => {}} suggestions={<ComposerSuggestions triggers={[{ char: '@', label: 'People', items: [{ id: 'd', label: 'Dana' }] }]} />} />, how);
    const el = f.container.querySelector('textarea')!;
    const type = async () => act(async () => { el.focus(); el.setSelectionRange(0, el.value.length); fireEvent(el, new InputEvent('beforeinput', { bubbles: true, inputType: 'insertText' })); el.setRangeText('@', 0, el.value.length, 'end'); fireEvent(el, new InputEvent('input', { bubbles: true, inputType: 'insertText' })); });
    await type(); const row = document.querySelector('[role=option]')!; expect(row).not.toBeNull();
    await f.disable(); await click(row); expect(el.value).toBe('@'); await shut('.sg-composer__suggestions');
    await f.disable(false); await type(); await click(document.querySelector('[role=option]')!); expect(el.value).toBe('@Dana ');
  });
  it.each(['a press', 'Enter', 'Backspace by a token'])('Composer: %s in the turn its fieldset is disabled', async (what) => {
    const f = host(() => <Composer onSend={() => {}} suggestions={<ComposerSuggestions triggers={[{ char: '@', label: 'People', items: [{ id: 'd', label: 'Dana' }] }]} />} />, 'fieldset'), el = f.container.querySelector('textarea')!;
    const type = (t: string) => act(async () => { el.focus(); fireEvent(el, new InputEvent('beforeinput', { bubbles: true, inputType: 'insertText' })); el.setRangeText(t, el.value.length, el.value.length, 'end'); fireEvent(el, new InputEvent('input', { bubbles: true, inputType: 'insertText' })); });
    await type('@'); await type('D');
    const row = () => document.querySelector('[role=option]')!;
    if (what === 'Backspace by a token') { await click(row()); act(() => { el.setSelectionRange(5, 5); }); }
    const was = el.value; expect(was).toBe(what === 'Backspace by a token' ? '@Dana ' : '@D');
    await atOnce(f.container, () => { if (what === 'a press') fireEvent.click(row()); else fireEvent.keyDown(el, { key: what === 'Enter' ? 'Enter' : 'Backspace' }); });
    expect(el.value).toBe(was);
  });
  it('Composer: a send asked for while composing does not go once its fieldset is disabled', async () => {
    const send = vi.fn(), f = host(() => <Composer defaultValue="a" onSend={send} />, 'fieldset'), el = f.container.querySelector('textarea')!;
    const ask = () => { fireEvent.compositionStart(el); fireEvent.click(f.container.querySelector('.sg-composer__send, button[type=submit], button:last-of-type')!); fireEvent.compositionEnd(el); };
    await act(async () => { ask(); f.container.querySelector('fieldset')!.disabled = true; }); await wait(20);
    expect([send.mock.calls.length, el.value]).toEqual([0, 'a']);
    f.container.querySelector('fieldset')!.disabled = false; await act(async () => { ask(); }); await wait(20); expect(send).toHaveBeenCalledTimes(1);
  });
  it.each(['let go at once', 'enabled again, then let go', 'pressed while disabled', 'not disabled'])('DataTable: a column drag, its fieldset disabled: %s', async (what) => {
    const change = vi.fn(), f = host(() => <DataTable aria-label="T" rows={[{ id: 1, a: 1, b: 2 }]} rowKey="id" columns={cols} onColumnWidthsChange={change} />, 'fieldset');
    const g = f.container.querySelector('.sg-table__resize')!, set = f.container.querySelector('fieldset')!;
    const at = (type: string, x: number) => fireEvent(type === 'pointerdown' ? g : document.body, new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true, clientX: x, clientY: 0 }));
    if (what === 'pressed while disabled') set.disabled = true;
    /* (enabled again before the watcher hears of it: only the look at the press refuses it) */
    await act(async () => { at('pointerdown', 100); if (what === 'pressed while disabled') set.disabled = false; });
    await act(async () => { at('pointermove', 500); });
    expect(!!document.querySelector('.sg-table__guide')).toBe(what !== 'pressed while disabled');
    await act(async () => { if (what === 'let go at once') { set.disabled = true; at('pointerup', 500); } else if (what.startsWith('enabled')) set.disabled = true; });
    if (what.startsWith('enabled')) { expect(document.querySelector('.sg-table__guide')).toBeNull(); set.disabled = false; }
    await act(async () => { at('pointerup', 500); });
    expect(change).toHaveBeenCalledTimes(what === 'not disabled' ? 1 : 0);
  });
  it.each(['fieldset', 'option', 'legend'] as const)('NumberField: a number half typed, then the %s disabled and the field left', async (how) => {
    const change = vi.fn(), f = host((off) => <NumberField label="N" defaultValue={1} min={0} onChange={change} disabled={off} />, how), el = f.container.querySelector<HTMLInputElement>('input[role=spinbutton]')!;
    await act(async () => { el.focus(); fireEvent.input(el, { target: { value: '25' } }); }); await f.disable();
    await act(async () => { fireEvent.keyDown(el, { key: 'ArrowUp' }); fireEvent.keyDown(el, { key: 'Home' }); }); expect(change).toHaveBeenCalledTimes(how === 'legend' ? 2 : 0); change.mockClear();
    if (how === 'legend') await act(async () => { fireEvent.input(el, { target: { value: '25' } }); });
    await act(async () => { fireEvent.blur(el); });
    expect(change).toHaveBeenCalledTimes(how === 'legend' ? 1 : 0); expect(el.value).toBe(how === 'legend' ? '25' : '1');
  });
  const pointer = (type: string, x: number, on: Element = document.body) => act(async () => { fireEvent(on, new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true, clientX: x, clientY: 0 })); });
  const resizable = (change: () => void, more = {}) => <DataTable aria-label="T" rows={[{ id: 1, a: 1, b: 2 }]} rowKey="id" columns={cols} onColumnWidthsChange={change} {...more} />;
  it.each(['disabled and enabled again before it moves', 'moved while disabled, then enabled'])('DataTable: a grip pressed, its fieldset %s, is no drag', async (what) => {
    const change = vi.fn(), f = host(() => resizable(change), 'fieldset'), set = f.container.querySelector('fieldset')!;
    await pointer('pointerdown', 100, f.container.querySelector('.sg-table__resize')!);
    await act(async () => { set.disabled = true; if (what.startsWith('moved')) fireEvent(document.body, new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 0 })); });
    await act(async () => { set.disabled = false; });
    await pointer('pointermove', 500); expect(document.querySelector('.sg-table__guide')).toBeNull();
    await pointer('pointerup', 500); expect(change).not.toHaveBeenCalled();
  });
  it.each(['disables its fieldset', 'takes the grip away'])('DataTable: a drag whose own start %s ends there', async (what) => {
    const change = vi.fn(), add = vi.spyOn(window, 'addEventListener'), drop = vi.spyOn(window, 'removeEventListener');
    const keys = (s: typeof add | typeof drop) => s.mock.calls.filter(([t]) => t === 'keydown').length;
    let armed = false, set!: HTMLFieldSetElement, unmount!: () => void;
    const columns = [{ ...cols[0], render: () => <i ref={() => { if (!armed) return; armed = false; if (what === 'disables its fieldset') set.disabled = true; else unmount(); }} /> }, cols[1]];
    function App() { const [there, setThere] = useState(true); unmount = () => { flushSync(() => setThere(false)); }; return there ? resizable(change, { columns }) : null; }
    const f = host(() => <App />, 'fieldset'); set = f.container.querySelector('fieldset')!;
    await pointer('pointerdown', 100, f.container.querySelector('.sg-table__resize')!);
    add.mockClear(); drop.mockClear(); armed = true;
    /* enabled again before the watcher hears of it: only the look after the start ends the drag */
    await act(async () => { fireEvent(document.body, new PointerEvent('pointermove', { bubbles: true, pointerId: 1, pointerType: 'mouse', clientX: 500, clientY: 0 })); set.disabled = false; });
    expect(armed).toBe(false); if (what === 'disables its fieldset') expect(keys(add)).toBe(0);
    expect(document.querySelector('.sg-table__guide')).toBeNull();
    await pointer('pointerup', 500);
    expect(change).not.toHaveBeenCalled(); expect(keys(add)).toBeLessThanOrEqual(keys(drop));
  });
  it.each([false, true])('DataTable: a step as the header is replaced, its fieldset disabled: %s', async (off) => {
    const change = vi.fn(); let regroup!: () => void;
    function App() { const [g, setG] = useState(false); regroup = () => flushSync(() => setG(true)); return resizable(change, { columns: g ? cols.map((c) => ({ ...c, group: 'G' })) : cols, defaultColumnWidths: { a: 220 } }); }
    const f = host(() => <App />, 'fieldset'), was = f.container.querySelector('.sg-table__resize')!;
    await click(was); const less = document.querySelector('.sg-table__widths button')!; change.mockClear();
    await act(async () => { regroup(); f.container.querySelector('fieldset')!.disabled = off; expect([was.isConnected, less.isConnected]).toEqual([false, true]); fireEvent.click(less); });
    expect(change).toHaveBeenCalledTimes(off ? 0 : 1);
  });
  it.each([false, true])('Composer: files dropped and pasted, its fieldset disabled: %s', async (off) => {
    const files = vi.fn(), f = host(() => <Composer onSend={() => {}} onFiles={files} />, 'fieldset'), card = f.container.querySelector('.sg-composer')!, field = f.container.querySelector('textarea')!;
    const file = new File(['x'], 'a.txt'), dataTransfer = { files: [file], types: ['Files'], items: [] };
    fireEvent.dragEnter(card, { dataTransfer }); fireEvent.dragOver(card, { dataTransfer }); expect(document.querySelector('[data-dropping]')).not.toBeNull();
    if (off) await f.disable();
    fireEvent.dragOver(card, { dataTransfer }); expect(!!document.querySelector('[data-dropping]')).toBe(!off);
    fireEvent.drop(card, { dataTransfer }); fireEvent.paste(field, { clipboardData: { ...dataTransfer, getData: () => '' } });
    expect(files).toHaveBeenCalledTimes(off ? 0 : 2);
  });
  it('Composer: a file drag its fieldset was disabled under, ended elsewhere, leaves no outline behind the next', async () => {
    const f = host(() => <Composer onSend={() => {}} onFiles={() => {}} />, 'fieldset'), card = f.container.querySelector('.sg-composer')!, dataTransfer = { files: [], types: ['Files'], items: [] };
    const outline = () => !!document.querySelector('[data-dropping]');
    fireEvent.dragEnter(card, { dataTransfer }); expect(outline()).toBe(true);
    await f.disable(); fireEvent.dragOver(card, { dataTransfer }); fireEvent.dragEnter(card, { dataTransfer }); expect(outline()).toBe(false);
    fireEvent.dragEnd(document); await f.disable(false);
    fireEvent.dragEnter(card, { dataTransfer }); expect(outline()).toBe(true); fireEvent.dragLeave(card, { dataTransfer }); expect(outline()).toBe(false);
  });
});
