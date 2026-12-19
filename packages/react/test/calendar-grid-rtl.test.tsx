/* R-093: in a right-to-left page the month and year grids mirror (their cells run right to left), and so do the
   left and right arrow keys: → moves to the cell on the right, which is the one before */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { Calendar } from '../src';

Element.prototype.scrollIntoView ??= () => {};   /* jsdom has none; the grid scrolls the focused cell into view */
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
/* jsdom does not inherit `direction` from dir="rtl": the computed style says it for what sits inside one */
const rtlInside = () => {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, p?: string | null) => {
    const cs = real(el, p);
    if (el.closest?.('[dir="rtl"]')) Object.defineProperty(cs, 'direction', { configurable: true, value: 'rtl' });
    return cs;
  });
};
const focused = () => (document.activeElement as HTMLElement | null)?.textContent;

describe.each([['ltr', 'ArrowRight', 'ArrowLeft'], ['rtl', 'ArrowLeft', 'ArrowRight']])('the month grid in %s', (dir, ahead, back) => {
  it(`moves to the next month with ${ahead}, the one before with ${back}`, () => {
    if (dir === 'rtl') rtlInside();
    render(<div dir={dir}><Calendar aria-label="c" locale="en-US" openTo="month" defaultMonth={new Date(2026, 4, 1)} /></div>);
    const list = screen.getAllByRole('listbox')[0];
    const start = list.querySelector<HTMLElement>('[tabindex="0"]')!;
    start.focus();
    expect(focused()).toBe('May');
    fireEvent.keyDown(list, { key: ahead });
    expect(focused()).toBe('June');
    fireEvent.keyDown(list, { key: back });
    fireEvent.keyDown(list, { key: back });
    expect(focused()).toBe('April');
  });
});
