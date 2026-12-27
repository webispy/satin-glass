/* the calendar's names follow the grid it draws, its keys the cell that has the focus, and a hover looks at the days in
   between only when there is something to ask of them */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { Calendar, DatePicker, DateRangePicker, DateTimePicker, RangeCalendar } from '../src';

Element.prototype.scrollIntoView ??= () => {};
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const dec = new Date(2026, 11, 1, 12);
const dayText = (iso: string) => document.querySelector(`[data-date="${iso}"] .sg-visually-hidden`)!.textContent;

describe('a locale whose calendar has other months (R-375)', () => {
  it.each([['en-US-u-ca-islamic', 'December 2026', 'Tuesday, December 1, 2026'], ['fa-IR', 'دسامبر ۲۰۲۶', 'سه‌شنبه ۱ دسامبر ۲۰۲۶']])('%s names the Gregorian month and days it draws', (locale, title, full) => {
    render(<Calendar locale={locale} defaultMonth={dec} />);
    expect(screen.getByRole('grid').getAttribute('aria-labelledby')).toBeTruthy();
    expect(document.getElementById(screen.getByRole('grid').getAttribute('aria-labelledby')!)!.textContent).toBe(title);
    expect(dayText('2026-12-01')!.startsWith(full)).toBe(true);   /* followed by ', today' on that day */
  });
  it('the month grid names the twelve months, each once', () => {
    render(<Calendar locale="en-US-u-ca-hebrew" defaultMonth={dec} openTo="month" />);
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);
  });
  const locale = 'en-US-u-ca-islamic';
  it.each([
    ['DatePicker', <DatePicker label="Trip" name="d" locale={locale} value={dec} />, /^TripDec 1, 2026$/, ['2026-12-01']],
    ['DateTimePicker', <DateTimePicker label="Trip" name="d" locale={locale} value="2026-12-01T09:00" />, /^TripDec 1, 2026, 9:00\sAM$/, ['2026-12-01T09:00']],
    ['DateRangePicker', <DateRangePicker label="Trip" name="d" locale={locale} value={{ start: dec, end: new Date(2026, 11, 3, 12) }} />, /^TripTue, Dec 1\s–\sThu, Dec 3/, ['2026-12-01/2026-12-03']],
  ])('%s writes the day it submits', (_, picker, shown, sent) => {
    const { container } = render(<form>{picker}</form>);
    expect(container.textContent).toMatch(shown);
    expect([...new FormData(container.querySelector('form')!).values()]).toEqual(sent);
  });
  it.each([['th-TH', 'ธันวาคม 2569'], ['ja-JP-u-ca-japanese', '2026年12月'], ['zh-TW-u-ca-roc', '2026年12月']])('%s: its own years only where one number names each', (locale, title) => {
    render(<Calendar locale={locale} defaultMonth={dec} />);
    expect(document.getElementById(screen.getByRole('grid').getAttribute('aria-labelledby')!)!.textContent).toBe(title);
  });
  it('a locale Intl does not take is written as English is, on the server too', () => {
    expect(renderToString(<><Calendar locale="x-company" defaultMonth={dec} /><DateTimePicker label="b" locale="x-company" value="2026-12-01T09:00" /></>)).toContain('Tuesday, December 1, 2026');
  });
});

describe('the month grid\'s keys start from the cell that has the focus (R-357)', () => {
  const june = () => render(<Calendar locale="en-US" min={new Date(2026, 5, 1)} defaultMonth={new Date(2026, 5, 1)} openTo="month" />);
  const cell = (name: string) => screen.getByRole('option', { name });
  it('Enter on a disabled month chooses nothing', () => {
    june();
    act(() => cell('January').focus());
    fireEvent.keyDown(cell('January'), { key: 'Enter' });
    expect(screen.getByRole('listbox')).toBeTruthy();
  });
  it('an arrow moves on from it, and it is the tab stop', () => {
    june();
    act(() => cell('September').focus());
    expect([cell('September').tabIndex, cell('June').tabIndex]).toEqual([0, -1]);
    fireEvent.keyDown(cell('September'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(cell('October'));
  });
});

describe('a hover over a distant day (R-377)', () => {
  const start = new Date(2026, 0, 1, 12), end = '2026-12-20', between = 352;
  const at = (isDateDisabled?: (d: Date) => boolean) => {
    render(<RangeCalendar locale="en-US" defaultMonth={start} isDateDisabled={isDateDisabled} />);
    fireEvent.click(document.querySelector('[data-date="2026-01-01"]')!);
    for (let i = 0; i < 11; i++) fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
  };
  const hover = () => fireEvent.mouseEnter(document.querySelector(`[data-date="${end}"]`)!);
  const previewed = () => document.querySelector(`td[data-preview] [data-date="${end}"]`);
  it('looks at no day in between when none can be disabled', () => {
    at();
    const made = vi.spyOn(Date.prototype, 'setFullYear');
    hover();
    expect(previewed()).toBeTruthy();
    expect(made.mock.calls.length).toBeLessThan(between);
  });
  it('asks about each once when some can', () => {
    const asked = vi.fn((_: Date) => false);
    at(asked); asked.mockClear();
    hover();
    expect(previewed()).toBeTruthy();
    const mid = asked.mock.calls.filter(([d]) => d.getMonth() === 5 && d.getDate() === 15);
    expect(mid).toHaveLength(1);
  });
  it('a disabled day in between still ends the preview', () => {
    at((d) => d.getMonth() === 5 && d.getDate() === 15);
    hover();
    expect(previewed()).toBeNull();
  });
});
