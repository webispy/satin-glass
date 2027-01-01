/* #928: a field disabled while its panel is open, by its own `disabled` or by a fieldset around it (which tells no one):
   the panel closes, and nothing pressed as it leaves changes the value */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { Combobox, DatePicker, DateRangePicker, DateTimePicker, Select, TimePicker } from '../src';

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
