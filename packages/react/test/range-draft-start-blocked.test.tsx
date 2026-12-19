/* R-054: a RangeCalendar's first day that the app disables after it was picked (availability loaded later) does not
   start the range: picking an end day starts again from that day instead */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { RangeCalendar } from '../src';

afterEach(cleanup);
const d = (y: number, m: number, dd: number) => new Date(y, m, dd, 12);
const day = (c: HTMLElement, iso: string) => c.querySelector<HTMLButtonElement>(`.sg-day[data-date="${iso}"]`)!;

describe('RangeCalendar: a first day disabled after it was picked', () => {
  it.each([
    ['isDateDisabled', (on: boolean) => ({ isDateDisabled: on ? (x: Date) => x.getDate() === 10 && x.getMonth() === 10 : undefined })],
    ['min', (on: boolean) => ({ min: on ? d(2026, 10, 11) : undefined })],
  ])('by %s: picking an end day does not complete a range from it', (_, limit) => {
    const change = vi.fn();
    const props = { 'aria-label': 'Stay', defaultMonth: d(2026, 10, 1), locale: 'en-US', onChange: change };
    const { container, rerender } = render(<RangeCalendar {...props} {...limit(false)} />);
    fireEvent.click(day(container, '2026-11-10'));
    rerender(<RangeCalendar {...props} {...limit(true)} />);
    fireEvent.click(day(container, '2026-11-14'));
    expect(change).not.toHaveBeenCalled();
    /* the end day is now the first day of a new range */
    expect(container.querySelector('.sg-calendar__status')!.textContent).toMatch(/^Start date: .*14.* · Choose the end date$/);
  });
});
