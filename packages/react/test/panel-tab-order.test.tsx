/* Tab through an anchored panel that is not modal (#805 R-477): the panel has its field's place in the tab order. Tab
   goes through its stops once and out to what follows the field, Shift+Tab before the first onto the field, and the
   panel is closed whenever the focus is outside it. jsdom moves nothing for Tab itself: where the panel leaves the step
   to the browser, the focus is on the field and the key is not taken. */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { useRef, useState, type ReactElement } from 'react';
import { DatePicker, DateRangePicker, DateTimePicker, Popover, TimePicker } from '../src';

/* jsdom lays nothing out, and Tab's stops are what is laid out */
beforeEach(() => { vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) { return this.isConnected ? this.parentElement : null; }); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const day = (n: number) => new Date(2026, 0, n);
const Pop = () => {
  const [open, setOpen] = useState(false), at = useRef<HTMLButtonElement>(null);
  return <><button ref={at} className="sg-select" aria-expanded={open} onClick={() => setOpen((o) => !o)}>field</button>
    <Popover open={open} onClose={() => setOpen(false)} anchor={at.current} aria-label="t"><button>one</button><button>two</button></Popover></>;
};
const field = () => document.querySelector<HTMLButtonElement>('button.sg-select')!;
const panel = () => document.querySelector<HTMLElement>('[role="dialog"]:not([inert])');
const name = () => {
  const a = document.activeElement as HTMLElement;
  if (a === field()) return 'field';
  if (!panel()?.contains(a)) return `outside: ${a.tagName}`;
  return a.classList.contains('sg-day') ? 'day' : a.getAttribute('aria-label') ?? a.textContent!;
};
/* Tab until it leaves; what each step stops on, and whether the browser is to step on from there */
const walk = async (shiftKey: boolean) => {
  const seen = [name()];
  for (let i = 0; i < 20 && panel(); i++) {
    let on = true;
    await act(async () => { on = fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey }); });
    seen.push(name() + (on ? ', and on' : ''));
    /* open: the focus is in it; closed: on its field */
    expect(!!panel()).toBe(!!panel()?.contains(document.activeElement));
    if (!panel()) expect(field().getAttribute('aria-expanded')).toBe('false');
  }
  return seen;
};
const head = ['Next month', 'Previous month', '2026, Choose a year', 'January, Choose a month'];

const cases: [string, ReactElement, string[], string[]][] = [
  ['DatePicker, empty', <DatePicker defaultMonth={day(1)} />, ['day'], ['day', ...head]],
  ['DatePicker with a value and Clear', <DatePicker clearable defaultValue={day(5)} />, ['day', 'Clear'], ['day', ...head]],
  ['DateRangePicker, empty', <DateRangePicker defaultMonth={day(1)} />, ['day'], ['day', ...head]],
  ['DateRangePicker with Clear', <DateRangePicker clearable defaultValue={{ start: day(5), end: day(8) }} />, ['day', 'Clear'], ['day', ...head]],
  ['DateTimePicker', <DateTimePicker defaultValue="2026-01-05T14:30" />, ['day', 'Hour', 'Minute', 'AM/PM', 'Cancel', 'Done'], ['day', ...head]],
  ['TimePicker', <TimePicker defaultValue="14:30" />, ['Hour', 'Minute', 'AM/PM', 'Cancel', 'Done'], ['Hour']],
  ['Popover with two controls', <Pop />, ['one', 'two'], ['one']],
];
describe.each(cases)('%s', (_, ui, forward, back) => {
  const open = async () => { render(ui); field().focus(); fireEvent.click(field()); await act(async () => {}); expect(panel()).not.toBeNull(); };
  it('Tab goes through what follows once, then closes it and on from the field', async () => {
    await open(); expect(await walk(false)).toEqual([...forward, 'field, and on']);
  });
  it('Shift+Tab goes back through it, then closes it onto the field', async () => {
    await open(); expect(await walk(true)).toEqual([...back, 'field']);
  });
});
