/* A list that changes under a Wheel with as many rows as before, the value on the same row (#603 R-295): a spring on its
   way to a row goes on to that row's value, where it is now, and reports that one. jsdom does not scroll: the
   scroller's position is kept here (rows 36 px tall), and the spring runs on the fake clock. */
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { Wheel } from '../src';

afterEach(() => { cleanup(); vi.useRealTimers(); });
const H = 36;
const mount = (first: number[]) => {
  vi.useFakeTimers();
  const on = vi.fn();
  const ui = (l: number[], off: boolean | number = false) => <Wheel aria-label="w" options={l.map((v) => ({ value: v, label: `r${v}`, disabled: off === true || off === v }))} value={0} onChange={on} />;
  const view = render(ui(first));
  const el = document.querySelector<HTMLElement>('.sg-wheel__scroller')!;
  let top = 0;
  Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = Math.max(0, Math.min((first.length - 1) * H, v)); } });
  act(() => { vi.advanceTimersByTime(400); });   /* the clock starts at 0, where a click would pass for the end of a drag */
  return { on, el, row: () => top / H, list: (l: number[], off: boolean | number = false) => view.rerender(ui(l, off)) };
};
const run = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

it('a click on its way goes on to its own value, moved to another row', () => {
  const w = mount([0, 1, 2, 3, 4]);
  fireEvent.click(w.el.children[2]);
  run(40);
  expect(w.on).not.toHaveBeenCalled();
  w.list([0, 5, 1, 2, 3]);
  run(1500);
  expect(w.on.mock.calls).toEqual([[2]]);
  expect(w.row()).toBe(3);
});
it('the same rows in a new array leave it alone', () => {
  const w = mount([0, 1, 2, 3, 4]);
  fireEvent.click(w.el.children[2]);
  for (let i = 0; i < 10; i++) { run(16); w.list([0, 1, 2, 3, 4]); }
  run(1500);
  expect(w.on.mock.calls).toEqual([[2]]);
  expect(w.row()).toBe(2);
});
it('its row gone and none left to choose: back on the value’s row, nothing reported', () => {
  const w = mount([0, 1, 2, 3, 4]);
  fireEvent.click(w.el.children[2]);
  run(40);
  w.list([0, 1, 5, 3, 4], true);
  run(1500);
  expect(w.on).not.toHaveBeenCalled();
  expect(w.row()).toBe(0);
});
it('its row kept but disabled, and the value’s moved: back to the value, nothing reported', () => {
  const w = mount([0, 1, 2, 3]);
  fireEvent.click(w.el.children[1]);
  run(40);
  w.list([2, 1, 3, 0], 1);
  run(1500);
  expect(w.on).not.toHaveBeenCalled();
  expect(w.row()).toBe(3);
});
it('another row changed while the spring runs: the spinbutton goes on reading the row shown', () => {
  const w = mount([0, 1, 2, 3, 4]);
  fireEvent.click(w.el.children[2]);
  for (let i = 0; i < 100 && w.row() < 1.8; i++) run(16);
  act(() => { fireEvent.scroll(w.el); });
  const now = () => document.querySelector('[role="spinbutton"]')!.getAttribute('aria-valuetext') ?? document.querySelector('[role="spinbutton"]')!.getAttribute('aria-valuenow');
  const shown = now();
  w.list([0, 1, 2, 3, 9]);
  expect(now()).toBe(shown);
  w.list([0, 1, 9, 2, 3]);
  expect(now()).not.toBe('r0');
  expect(now()).not.toBe('0');
});
