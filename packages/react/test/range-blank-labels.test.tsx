/* RangeCalendar with blank labels (R-061): a blank start or end label threw once the first day was chosen (its
   first letter was read as undefined). A blank label says nothing, so the built-in one stands in. */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { RangeCalendar, ThemeProvider, createTheme } from '../src';

afterEach(cleanup);

const d = (y: number, m: number, dd: number) => new Date(y, m, dd, 12);
const status = (c: HTMLElement) => c.querySelector('.sg-calendar__status')?.textContent;

describe('RangeCalendar: blank labels', () => {
  it('in English, a blank start or end label takes the built-in one', () => {
    const { container } = render(<RangeCalendar aria-label="Stay" defaultMonth={d(2026, 10, 1)} locale="en-US" labels={{ start: '', end: '  ' }} />);
    fireEvent.click(container.querySelector<HTMLButtonElement>('.sg-day[data-date="2026-11-10"]')!);
    expect(status(container)).toMatch(/^Start date: .*Nov.* · Choose the end date$/);
  });
  it('a label that is not blank is written as given', () => {
    const { container } = render(
      <ThemeProvider theme={createTheme({ locale: 'en-US', messages: { date: { partial: (s: string, d: string) => `[${s}] ${d}` } } })}>
        <RangeCalendar aria-label="Stay" defaultMonth={d(2026, 10, 1)} labels={{ start: ' Check-in ' }} />
      </ThemeProvider>,
    );
    fireEvent.click(container.querySelector<HTMLButtonElement>('.sg-day[data-date="2026-11-10"]')!);
    expect(status(container)).toMatch(/^\[ Check-in \] /);
  });
  it('in Korean too, and a blank word from the theme is left out as before', () => {
    const { container } = render(
      <ThemeProvider theme={createTheme({ locale: 'ko-KR', messages: { date: { rangeStart: '' } } })}>
        <RangeCalendar aria-label="숙박" defaultMonth={d(2026, 10, 1)} labels={{ start: '' }} />
      </ThemeProvider>,
    );
    fireEvent.click(container.querySelector<HTMLButtonElement>('.sg-day[data-date="2026-11-10"]')!);
    expect(status(container)).toMatch(/^시작일 .*11.*종료일을 선택하세요$/);
  });
});
