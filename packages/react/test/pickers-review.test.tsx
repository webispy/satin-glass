/* The date and time pickers: a field disabled while its panel is open takes nothing more, a time that is not one is
   none, and the time moves only when it has to. */
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DatePicker, DateRangePicker, DateTimePicker, TimePicker } from '../src';

Element.prototype.scrollIntoView ??= () => {};
afterEach(() => { cleanup(); vi.useRealTimers(); });
const field = () => document.querySelector<HTMLButtonElement>('.sg-select')!;
const open = () => fireEvent.click(field());
const day = (iso: string) => document.querySelector<HTMLElement>(`[data-date="${iso}"]`)!;
const done = () => screen.getByRole('button', { name: 'Done', hidden: true });
const wheels = () => [...document.querySelectorAll<HTMLElement>('[role="spinbutton"]')];
const up = (i: number) => fireEvent.keyDown(wheels()[i], { key: 'ArrowUp' });
/* what the open panel has chosen: its days, its rows */
const chosen = () => [...[...document.querySelectorAll('.sg-day[aria-pressed="true"]')].map((d) => d.getAttribute('data-date')), ...wheels().map((w) => w.getAttribute('aria-valuetext'))];
const noon = (iso: string) => new Date(`${iso}T12:00`);

describe('disabled while its panel is open (R-322)', () => {
  type Case = [string, (disabled: boolean, on: (...a: unknown[]) => void) => ReactElement, () => void, () => void];
  it.each<Case>([
    ['DatePicker', (disabled, on) => <DatePicker label="f" locale="en-US" value={noon('2026-12-16')} onChange={on} disabled={disabled} />, () => {}, () => fireEvent.click(day('2026-12-18'))],
    ['DateRangePicker', (disabled, on) => <DateRangePicker label="f" locale="en-US" value={{ start: noon('2026-12-02'), end: noon('2026-12-04') }} onChange={on} disabled={disabled} />,
      () => fireEvent.click(day('2026-12-16')), () => fireEvent.click(day('2026-12-18'))],
    ['TimePicker', (disabled, on) => <TimePicker label="f" locale="en-GB" value="09:00" onChange={on} disabled={disabled} />, () => up(0), () => fireEvent.click(done())],
    ['DateTimePicker', (disabled, on) => <DateTimePicker label="f" locale="en-GB" value="2026-12-16T09:00" onChange={on} disabled={disabled} />, () => fireEvent.click(day('2026-12-18')), () => fireEvent.click(done())],
  ])('%s closes and takes nothing, and opens afresh', (_, ui, before, choose) => {
    const on = vi.fn(), { rerender } = render(ui(false, on));
    const shown = field().textContent;
    open();
    const first = chosen();
    expect(first.length).toBeGreaterThan(0);
    before();
    rerender(ui(true, on));
    expect(field().getAttribute('aria-expanded')).toBe('false');
    expect(field().textContent).toBe(shown);
    choose();                                      /* the panel is still leaving */
    fireEvent.pointerDown(document.body); fireEvent.click(document.body);
    expect(on).not.toHaveBeenCalled();
    rerender(ui(false, on));
    expect(field().getAttribute('aria-expanded')).toBe('false');
    open();
    expect(chosen()).toEqual(first);
    expect(field().textContent).toBe(shown);
  });
});

describe('a time that is not one (R-327)', () => {
  const sent = (value: string) => {
    const { container } = render(<form><TimePicker label="f" locale="en-GB" name="t" required value={value} /></form>);
    return { shown: field().textContent, sent: new FormData(container.querySelector('form')!).get('t'), valid: container.querySelector('form')!.checkValidity() };
  };
  it.each(['25:99', '12:34junk', '24:00', '12:60', '9', '', ' 09:00', '09:00:61'])('%j is none: the placeholder, nothing sent, and not enough for a required field', (value) => {
    expect(sent(value)).toEqual({ shown: 'Choose a time', sent: '', valid: false });
  });
  it.each([['09:05', '9:05', '09:05'], ['9:05', '9:05', '09:05'], ['23:59', '23:59', '23:59'], ['09:05:30', '9:05', '09:05'], ['09:05:30.250', '9:05', '09:05']])('%j shows %s and sends %s', (value, shown, time) => {
    expect(sent(value)).toEqual({ shown, sent: time, valid: true });
  });
  it('Done on the same time, written otherwise, is no change', () => {
    const on = vi.fn();
    render(<TimePicker label="f" locale="en-GB" value="9:05" onChange={on} />);
    open(); fireEvent.click(done());
    expect(on).not.toHaveBeenCalled();
  });
});

describe('an empty TimePicker opens on a row of its wheel (R-328)', () => {
  it.each([[7, '09:01', '09:07'], [7, '09:58', '10:00'], [25, '23:55', '00:00'], [15, '09:15', '09:15'], [7.9, '09:01', '09:07'], [45, '09:01', '09:30'], [0, '09:01', '09:01'], [NaN, '09:01', '09:01']])('a step of %s at %s: %s', (minuteStep, now, first) => {
    vi.useFakeTimers({ now: new Date(`2026-12-16T${now}`) });
    const on = vi.fn();
    render(<TimePicker label="f" locale="en-GB" minuteStep={minuteStep} onChange={on} />);
    open();
    const rows = [...wheels()[1].children].map((x) => x.textContent);
    expect(new Set(rows).size).toBe(rows.length);
    expect(rows).toContain(first.slice(3));
    fireEvent.click(done());
    expect(on.mock.calls).toEqual([[first]]);
  });
});

describe('another day keeps the time it allows (R-329)', () => {
  const take = (iso: string, min?: string) => {
    const on = vi.fn();
    render(<DateTimePicker label="f" locale="en-GB" value="2026-12-16T09:07" minuteStep={15} min={min} onChange={on} />);
    open(); fireEvent.click(day(iso)); fireEvent.click(done());
    return on.mock.calls;
  };
  it('off the step, with no bound on the day', () => { expect(take('2026-12-17')).toEqual([['2026-12-17T09:07']]); });
  it('inside the bound of the day', () => { expect(take('2026-12-15', '2026-12-15T09:00')).toEqual([['2026-12-15T09:07']]); });
  it('and moves to the nearest row past it', () => { expect(take('2026-12-15', '2026-12-15T10:20')).toEqual([['2026-12-15T10:20']]); });
});
