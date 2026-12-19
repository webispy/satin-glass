/* R-176: a DateTimePicker offers no day its value format cannot write (years 0000–9999), so it never writes a value its
   own parser refuses; the calendar can still be turned past them, with those days disabled */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DateTimePicker } from '../src';

const open = async () => { fireEvent.click(screen.getByRole('button', { name: /When/ })); return screen.findByRole('dialog'); };
const dayAt = (end: string) => document.querySelector<HTMLButtonElement>(`.sg-day[data-date$="${end}"]`)!;

describe('a DateTimePicker', () => {
  it('offers no day of the year 10000', async () => {
    const change = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" defaultValue="9999-12-31T09:00" onChange={change} />);
    await open();
    expect(dayAt('9999-12-31').getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    /* January of the year 10000 (an expanded year, "+010000") */
    const past = dayAt('010000-01-15');
    expect(past.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(past);
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(change).not.toHaveBeenCalled();
  });
  it('offers no day before the year 0', async () => {
    render(<DateTimePicker aria-label="When" locale="en-US" defaultValue="0000-01-15T09:00" />);
    await open();
    expect(dayAt('0000-01-15').getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(dayAt('-12-15').getAttribute('aria-disabled')).toBe('true');
  });
  it('keeps an app\'s own max', async () => {
    render(<DateTimePicker aria-label="When" locale="en-US" defaultValue="2026-12-10T09:00" max="2026-12-20T18:00" />);
    await open();
    expect((screen.getByRole('button', { name: 'Next month' }) as HTMLButtonElement).disabled).toBe(true);
  });
});
