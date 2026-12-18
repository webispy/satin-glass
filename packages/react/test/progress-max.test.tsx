/* Progress with a total that is not known yet (#603, R-050): a download's `max` is often 0 until its size arrives,
   and its `value` 0 or NaN (loaded / total). 0 / 0 is NaN: the bar was drawn at 'NaN' and the spring it follows
   started from NaN, so that when a real amount came, every step of the spring was NaN again: the bar never showed
   it, and the spring never came to rest (its frame loop ran until the bar was removed or made indeterminate).
   Separately, the progress bar read a value outside its own range (120 of 100).

   Frames are stepped by hand (requestAnimationFrame and the clock held; a cancelled frame leaves the queue). */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { Progress } from '../src';

afterEach(() => { vi.restoreAllMocks(); });
const clock = () => {
  let now = 1000, id = 0;
  const queue = new Map<number, FrameRequestCallback>();
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { queue.set(++id, cb); return id; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((n) => { queue.delete(n); });
  return {
    step: (ms = 16) => { now += ms; const run = [...queue.values()]; queue.clear(); act(() => { for (const cb of run) cb(now); }); },
    waiting: () => queue.size,
  };
};
const bar = () => screen.getByRole('progressbar');
const indeterminate = () => bar().classList.contains('sg-progress--indeterminate');
const drawn = () => bar().querySelector<HTMLElement>('.sg-progress__bar')!.style.getPropertyValue('--_p');

describe('Progress: a total not known yet', () => {
  it.each([
    ['0 of 0', 0, 0],
    ['a total below zero', 5, -1],
    ['a total that is not a number', 5, Number.NaN],
    ['a total without end', 5, Number.POSITIVE_INFINITY],
  ])('%s is indeterminate: no value and no total read, nothing drawn as NaN', (_, value, max) => {
    render(<Progress value={value} max={max} />);
    expect(indeterminate()).toBe(true);
    expect(bar().hasAttribute('aria-valuenow')).toBe(false);
    expect(bar().hasAttribute('aria-valuemax')).toBe(false);
    expect(bar().getAttribute('aria-valuemin')).toBe('0');
    expect(drawn()).not.toContain('NaN');
  });
  it('a value that is not a number is taken as no value: indeterminate, the total still read', () => {
    render(<Progress value={Number.NaN} />);
    expect(indeterminate()).toBe(true);
    expect(bar().hasAttribute('aria-valuenow')).toBe(false);
    expect(bar().getAttribute('aria-valuemax')).toBe('100');
    expect(drawn()).not.toContain('NaN');
  });
  it('a total that arrives later: the amount is drawn at once, the next one follows, and the spring comes to rest', () => {
    const { step, waiting } = clock();
    const { rerender } = render(<Progress value={0} max={0} />);
    rerender(<Progress value={50} max={200} />);
    expect(indeterminate()).toBe(false);
    expect(bar().getAttribute('aria-valuenow')).toBe('50');
    expect(bar().getAttribute('aria-valuemax')).toBe('200');
    expect(drawn()).toBe('0.2500');
    rerender(<Progress value={100} max={200} />);
    expect(waiting()).toBe(1);
    for (let i = 0; i < 400 && waiting(); i++) { step(); expect(drawn()).not.toContain('NaN'); }
    expect(waiting()).toBe(0);
    expect(drawn()).toBe('0.5000');
  });
  it('the total lost while the bar is moving: its spring stops, and goes on to the amount once the total is back', () => {
    const { step, waiting } = clock();
    const { rerender } = render(<Progress value={50} max={200} />);
    expect(drawn()).toBe('0.2500');
    rerender(<Progress value={150} max={200} />);
    step();
    expect(waiting()).toBe(1);
    const mid = parseFloat(drawn());
    expect(mid).toBeGreaterThan(0.25);
    expect(mid).toBeLessThan(0.75);
    rerender(<Progress value={150} max={0} />);
    expect(indeterminate()).toBe(true);
    expect(waiting()).toBe(0);
    rerender(<Progress value={150} max={200} />);
    expect(indeterminate()).toBe(false);
    for (let i = 0; i < 400 && waiting(); i++) step();
    expect(waiting()).toBe(0);
    expect(drawn()).toBe('0.7500');
  });
});

describe('Progress: the value read stays within 0 and the total', () => {
  it('a value past the total reads as the total, one below zero as 0', () => {
    const { rerender } = render(<Progress value={120} />);
    expect(bar().getAttribute('aria-valuenow')).toBe('100');
    expect(drawn()).toBe('1.0000');
    rerender(<Progress value={-5} max={40} />);
    expect(bar().getAttribute('aria-valuenow')).toBe('0');
    rerender(<Progress value={12} max={40} />);
    expect(bar().getAttribute('aria-valuenow')).toBe('12');
    expect(bar().getAttribute('aria-valuemax')).toBe('40');
  });
  it('a value without end is at that end (as before): full and read as the total, or empty and read as 0', () => {
    const { rerender } = render(<Progress value={Number.POSITIVE_INFINITY} max={40} />);
    expect(indeterminate()).toBe(false);
    expect(bar().getAttribute('aria-valuenow')).toBe('40');
    expect(drawn()).toBe('1.0000');
    rerender(<Progress value={Number.NEGATIVE_INFINITY} max={40} />);
    expect(bar().getAttribute('aria-valuenow')).toBe('0');
  });
  it('no value: indeterminate, the total still read', () => {
    render(<Progress max={40} />);
    expect(indeterminate()).toBe(true);
    expect(bar().hasAttribute('aria-valuenow')).toBe(false);
    expect(bar().getAttribute('aria-valuemax')).toBe('40');
  });
});
