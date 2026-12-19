/* R-055: a range the controlled parent does not take is not left shown as chosen: the calendar goes back to the value */
import { useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { RangeCalendar, type DateRange } from '../src';

afterEach(cleanup);
const d = (y: number, m: number, dd: number) => new Date(y, m, dd, 12);
const day = (c: HTMLElement, iso: string) => c.querySelector<HTMLButtonElement>(`.sg-day[data-date="${iso}"]`)!;
const status = (c: HTMLElement) => c.querySelector('.sg-calendar__status')!;
const chosen = (c: HTMLElement) => Array.from(c.querySelectorAll('[role="gridcell"][aria-selected="true"]')).length;

describe('RangeCalendar, controlled, with a parent that refuses the range', () => {
  it('from no value: shows no range once the parent has answered', () => {
    const refuse = vi.fn();
    const { container } = render(<RangeCalendar aria-label="Stay" value={null} onChange={refuse} defaultMonth={d(2026, 10, 1)} locale="en-US" />);
    fireEvent.click(day(container, '2026-11-10'));
    fireEvent.click(day(container, '2026-11-12'));
    expect(refuse).toHaveBeenCalledTimes(1);
    expect(status(container).hasAttribute('data-done')).toBe(false);
    expect(chosen(container)).toBe(0);
    expect(status(container).textContent).toBe('Choose the start date');
  });
  it('from a value: shows that value again', () => {
    const value: DateRange = { start: d(2026, 10, 2), end: d(2026, 10, 4) };
    const { container } = render(<RangeCalendar aria-label="Stay" value={value} onChange={() => {}} defaultMonth={d(2026, 10, 1)} locale="en-US" />);
    const before = status(container).textContent;
    fireEvent.click(day(container, '2026-11-10'));
    fireEvent.click(day(container, '2026-11-12'));
    expect(status(container).textContent).toBe(before);
    expect(day(container, '2026-11-10').closest('[role="gridcell"]')!.getAttribute('aria-selected')).not.toBe('true');
  });
  it('never says the range as chosen, not even for a moment', async () => {
    const { container } = render(<RangeCalendar aria-label="Stay" value={null} onChange={() => {}} defaultMonth={d(2026, 10, 1)} locale="en-US" />);
    fireEvent.click(day(container, '2026-11-10'));
    const said: (string | null)[] = [];
    const mo = new MutationObserver(() => {}); mo.observe(status(container), { attributes: true, attributeOldValue: true, characterData: true, characterDataOldValue: true, childList: true, subtree: true });
    fireEvent.click(day(container, '2026-11-12'));
    for (const r of mo.takeRecords()) said.push(r.type === 'attributes' ? r.attributeName : r.oldValue, ...Array.from(r.addedNodes, (n) => n.textContent));
    mo.disconnect();
    expect(said.filter((s) => s === 'data-done' || /12/.test(s ?? ''))).toEqual([]);
  });
  it('from a value in another month: stays on the month on show, with its day still there', () => {
    const value: DateRange = { start: d(2026, 10, 2), end: d(2026, 10, 4) };
    const { container } = render(<RangeCalendar aria-label="Stay" value={value} onChange={() => {}} locale="en-US" />);
    fireEvent.click(container.querySelector('button[aria-label="Next month"]')!);
    fireEvent.click(day(container, '2026-12-10'));
    const end = day(container, '2026-12-12');
    end.focus(); fireEvent.click(end);
    expect(day(container, '2026-12-12')).toBe(end);
    expect(document.activeElement).toBe(end);
  });
  it('taken later, when the parent answers in its own time: stays on the month on show too', () => {
    const ui = (value: DateRange | null) => <RangeCalendar aria-label="Stay" value={value} onChange={() => {}} defaultMonth={d(2026, 10, 1)} locale="en-US" />;
    const { container, rerender } = render(ui(null));
    fireEvent.click(day(container, '2026-11-20'));
    fireEvent.click(container.querySelector('button[aria-label="Next month"]')!);
    const end = day(container, '2026-12-12');
    end.focus(); fireEvent.click(end);
    rerender(ui(null));
    rerender(ui({ start: d(2026, 10, 20), end: d(2026, 11, 12) }));
    expect(document.activeElement).toBe(end);
    expect(status(container).hasAttribute('data-done')).toBe(true);
  });
  it('another range from the same start, given later, is followed to its month', () => {
    const ui = (value: DateRange | null) => <RangeCalendar aria-label="Stay" value={value} onChange={() => {}} defaultMonth={d(2026, 10, 1)} locale="en-US" />;
    const { container, rerender } = render(ui(null));
    fireEvent.click(day(container, '2026-11-20'));
    fireEvent.click(container.querySelector('button[aria-label="Next month"]')!);
    fireEvent.click(day(container, '2026-12-12'));
    rerender(ui({ start: d(2026, 10, 20), end: d(2026, 10, 25) }));
    expect(day(container, '2026-11-25')).not.toBeNull();
  });
  it('a value given later is still followed to its month', () => {
    const at = (m: number): DateRange => ({ start: d(2026, m, 2), end: d(2026, m, 4) });
    const ui = (value: DateRange) => <RangeCalendar aria-label="Stay" value={value} onChange={() => {}} locale="en-US" />;
    const { container, rerender } = render(ui(at(10)));
    fireEvent.click(day(container, '2026-11-10')); fireEvent.click(day(container, '2026-11-12'));
    rerender(ui(at(2)));
    expect(day(container, '2026-03-02')).not.toBeNull();
  });
  it('a parent that takes the range shows it', () => {
    function App() {
      const [v, setV] = useState<DateRange | null>(null);
      return <RangeCalendar aria-label="Stay" value={v} onChange={setV} defaultMonth={d(2026, 10, 1)} locale="en-US" />;
    }
    const { container } = render(<App />);
    fireEvent.click(day(container, '2026-11-10'));
    fireEvent.click(day(container, '2026-11-12'));
    expect(status(container).hasAttribute('data-done')).toBe(true);
  });
});
