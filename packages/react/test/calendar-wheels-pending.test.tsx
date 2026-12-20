/* The calendar's month and year wheels (monthPicker="wheel"): a month clicked and still on its way is kept when the
   year, moved meanwhile, takes the month shown into its bounds (#603 R-295); a month that year does not allow gives
   way, and so does one on its way when the app changes the value. The springs run on the fake clock. */
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Calendar } from '../src';

afterEach(() => { cleanup(); vi.useRealTimers(); });
const mount = () => {
  vi.useFakeTimers({ now: new Date(2026, 0, 15) });
  const ui = (value: Date) => <Calendar locale="en-US" monthPicker="wheel" openTo="month" value={value} max={new Date(2026, 2, 20)} />;
  const view = render(ui(new Date(2025, 10, 10)));
  act(() => { vi.advanceTimersByTime(400); });   /* past the time a click would pass for the end of a drag */
  const wheel = (name: string) => screen.getByRole('spinbutton', { name });
  return { month: () => wheel('Month').getAttribute('aria-valuetext'), year: () => wheel('Year').getAttribute('aria-valuetext'),
    click: (i: number) => fireEvent.click(wheel('Month').querySelectorAll('.sg-wheel__item')[i]), nextYear: () => fireEvent.keyDown(wheel('Year'), { key: 'ArrowUp' }),
    value: (d: Date) => view.rerender(ui(d)), run: (ms: number) => act(() => { vi.advanceTimersByTime(ms); }) };
};

it('a month on its way is kept when the year moves the month shown', () => {
  const c = mount();
  expect([c.month(), c.year()]).toEqual(['November', '2025']);
  c.click(1); c.run(40);
  c.nextYear();              /* November 2026 is past max: March */
  c.run(2000);
  expect([c.month(), c.year()]).toEqual(['February', '2026']);
});
it('a month the new year does not allow gives way to the one its bound chose', () => {
  const c = mount();
  c.click(5); c.run(40);
  c.nextYear();
  c.run(2000);
  expect([c.month(), c.year()]).toEqual(['March', '2026']);
});
it('the app changing the value takes the wheel from a month on its way', () => {
  const c = mount();
  c.click(1); c.run(40);
  c.value(new Date(2025, 6, 4));
  c.run(2000);
  expect([c.month(), c.year()]).toEqual(['July', '2025']);
});
it('the app changing the value in the same update as the year: the app\u2019s month stays', () => {
  const c = mount();
  c.click(1); c.run(40);
  act(() => { c.nextYear(); c.value(new Date(2026, 2, 20)); });   /* both months are March 2026 */
  c.run(2000);
  expect([c.month(), c.year()]).toEqual(['March', '2026']);
});
