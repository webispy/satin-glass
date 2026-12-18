/* A Wheel reports no row that cannot be chosen, and rests on none while another can be (#603, R-047). A mouse drag
   let go with speed heads for the row its fling would reach and, when that row is disabled, for the next one the same
   way; with none that way (a DatePicker's months past its `max`) it stayed on the disabled row and called onChange
   with it. (The calendar brought the month back within its bounds, so no date out of range was chosen; its wheel
   showed a month it could not be on.) The fling now turns back to the nearest row that can be chosen, as a key does;
   a row made unchoosable while a spring is on its way there is left for the nearest that can be; and with every row
   disabled the wheel goes where it is sent and reports nothing.

   jsdom does not scroll or lay out: the scroller's position is kept here as the browser would (rows 36 px tall),
   the pointer events carry their own times (the drag's speed is read from them), and the spring runs on the fake
   clock. The spinbutton's value follows the browser's scroll events, which jsdom does not send: it is for a browser
   to show. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act, cleanup, createEvent, fireEvent } from '@testing-library/react';
import { Wheel } from '../src';
import { WheelFlush, type WheelFlushSet } from '../src/wheel-shared';

afterEach(() => { vi.useRealTimers(); });
const H = 36;
/* twelve rows (months); `off` cannot be chosen */
const rows = (off: number[]) => Array.from({ length: 12 }, (_, i) => ({ value: i, label: `m${i + 1}`, disabled: off.includes(i) }));
const mount = (off: number[], value: number, flushes: WheelFlushSet | null = null) => {
  vi.useFakeTimers();
  const on = vi.fn();
  const ui = (now: number[]) => <WheelFlush.Provider value={flushes}><Wheel aria-label="month" options={rows(now)} defaultValue={value} onChange={on} /></WheelFlush.Provider>;
  const view = render(ui(off));
  const el = document.querySelector<HTMLElement>('.sg-wheel__scroller')!;
  /* `seen`: the rows the column has been at since the last `mark()` (the least and the greatest), for the way a spring went */
  let top = value * H, seen = [top, top];
  Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = Math.max(0, Math.min(11 * H, v)); seen = [Math.min(seen[0], top), Math.max(seen[1], top)]; } });
  Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => 12 * H });
  return { on, el, row: () => top / H, mark: () => { seen = [top, top]; }, seen: () => seen.map((px) => px / H), disable: (now: number[]) => view.rerender(ui(now)) };
};
const pointer = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', el: HTMLElement, clientY: number, at: number) => {
  const e = createEvent[type](el, { pointerId: 1, pointerType: 'mouse', button: 0, buttons: type === 'pointerUp' ? 0 : 1, clientX: 50, clientY });
  Object.defineProperty(e, 'timeStamp', { value: at });
  fireEvent(el, e);
};
/* a mouse drag of `by` px (up the screen when negative: the rows travel up, towards the later ones), let go while
   still moving unless `rest` ms pass first */
const fling = (el: HTMLElement, by: number, rest = 8) => {
  pointer('pointerDown', el, 300, 0);
  pointer('pointerMove', el, 300 + by / 2, 16);
  pointer('pointerMove', el, 300 + by, 32);
  pointer('pointerUp', el, 300 + by, 32 + rest);
};
const settled = () => act(() => { vi.advanceTimersByTime(1500); });
const drag = (el: HTMLElement, by: number, rest = 8) => { fling(el, by, rest); settled(); };
/* one move of `by` px in 32 ms, let go 8 ms later: 12 px is 150 px/s, which carries the column 30 px further */
const nudge = (el: HTMLElement, by: number) => {
  pointer('pointerDown', el, 300, 0);
  pointer('pointerMove', el, 300 + by, 32);
  pointer('pointerUp', el, 300 + by, 40);
  settled();
};

describe('Wheel: a mouse fling towards rows that cannot be chosen', () => {
  it('past the last row that can be chosen (months after a max): it lands on that row and reports it, never a disabled one', () => {
    const w = mount([8, 9, 10, 11], 6);
    fling(w.el, -100);
    /* let go at row 8.78, it turns back from there: straight to row 7, not on to the end first */
    const from = w.row();
    w.mark(); settled();
    expect(w.row()).toBe(7);
    expect(w.seen()[1]).toBe(from);
    expect(w.on.mock.calls).toEqual([[7]]);
  });
  it('towards disabled rows at the start (months before a min): the first row that can be chosen', () => {
    const w = mount([0, 1, 2], 5);
    fling(w.el, 100);
    const from = w.row();
    w.mark(); settled();
    expect(w.row()).toBe(3);
    expect(w.seen()[0]).toBe(from);
    expect(w.on.mock.calls).toEqual([[3]]);
  });
  it('flung from the last row that can be chosen: back on it, nothing reported', () => {
    const w = mount([8, 9, 10, 11], 7);
    drag(w.el, -100);
    expect(w.row()).toBe(7);
    expect(w.on).not.toHaveBeenCalled();
  });
  it('aimed at a disabled row with rows that can be chosen on both sides: on to the next one the way it was flung (as before)', () => {
    /* from row 9, 12 px up and 30 px of fling: (324 + 42) / 36 is row 10, disabled; the rows travel towards the later ones */
    const later = mount([10], 9);
    nudge(later.el, -12);
    expect(later.row()).toBe(11);
    expect(later.on.mock.calls).toEqual([[11]]);
    cleanup();
    /* from row 7, the other way: (252 − 42) / 36 is row 6, disabled; on to row 5, not back to 7 (the nearer by the
       search that looks both ways) */
    const earlier = mount([6], 7);
    nudge(earlier.el, 12);
    expect(earlier.row()).toBe(5);
    expect(earlier.on.mock.calls).toEqual([[5]]);
  });
  it('aimed at the first of the disabled rows at an end: back to the row before them', () => {
    const w = mount([10, 11], 9);
    nudge(w.el, -12);
    expect(w.row()).toBe(9);
    expect(w.on).not.toHaveBeenCalled();
  });
  it('dragged slowly onto disabled rows and let go at rest: the nearest row that can be chosen', () => {
    const w = mount([8, 9, 10, 11], 6);
    drag(w.el, -108, 200);
    expect(w.row()).toBe(7);
    expect(w.on.mock.calls).toEqual([[7]]);
  });
});

describe('Wheel: a row made unchoosable while the spring is on its way to it', () => {
  it('the list the same length and the value the same: the column goes on to the nearest row that can be chosen', () => {
    const w = mount([8, 9, 10, 11], 5);
    fling(w.el, -100);
    act(() => { vi.advanceTimersByTime(48); });
    expect(w.row()).not.toBe(7);   /* still on its way to row 7 */
    w.disable([7, 8, 9, 10, 11]);
    settled();
    expect(w.row()).toBe(6);
    expect(w.on.mock.calls).toEqual([[6]]);
  });
  it('a picker taking what the wheel shows meanwhile (Done) gets that row at once', () => {
    const flushes: WheelFlushSet = new Set();
    const w = mount([8, 9, 10, 11], 5, flushes);
    fling(w.el, -100);
    act(() => { vi.advanceTimersByTime(48); });
    w.disable([7, 8, 9, 10, 11]);
    act(() => { flushes.forEach((flush) => flush()); });
    expect(w.row()).toBe(6);
    expect(w.on.mock.calls).toEqual([[6]]);
    settled();
    expect(w.row()).toBe(6);
    expect(w.on.mock.calls).toEqual([[6]]);
  });
});

describe('Wheel: a hand\'s scroll settling towards a row that is disabled meanwhile', () => {
  it('the spring sent on to another row still gives way to the scroll when it goes on', () => {
    const w = mount([], 5);
    fireEvent.wheel(w.el, { deltaY: 80 });
    w.el.scrollTop = 7.3 * H; fireEvent.scroll(w.el);
    act(() => { vi.advanceTimersByTime(160); });   /* the scroll has paused: the column settles towards row 7 */
    w.disable([7]);
    for (let i = 0; i < 100 && w.row() !== 7; i++) act(() => { vi.advanceTimersByTime(16); });
    expect(w.row()).toBe(7);                       /* arrived, and sent on to row 8 */
    w.el.scrollTop = 4 * H; fireEvent.scroll(w.el);   /* the hand's scroll goes on, to row 4 */
    settled();
    expect(w.on.mock.calls).toEqual([[4]]);
  });
});

describe('Wheel: no row left to choose', () => {
  const all = Array.from({ length: 12 }, (_, i) => i);
  it('a fling goes where it was flung and reports nothing', () => {
    const w = mount(all, 6);
    drag(w.el, -100);
    expect(w.row()).toBe(11);
    expect(w.on).not.toHaveBeenCalled();
  });
  it('a scroll that settles on a disabled row stays there and reports nothing', () => {
    const w = mount(all, 6);
    fireEvent.wheel(w.el, { deltaY: 108 });
    w.el.scrollTop = 9 * H; fireEvent.scroll(w.el);
    settled();
    expect(w.row()).toBe(9);
    expect(w.on).not.toHaveBeenCalled();
  });
});
