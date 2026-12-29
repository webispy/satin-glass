/* Motion met half-way (#610): a wheel's spring sent on by quick key presses keeps its speed (R-121), and a section whose
   accordion is turned to reduced motion while it moves gives back every style the motion painted (R-249). jsdom lays
   nothing out: a wheel's row falls back to 36 px and an accordion's content to 1 px, which is enough for both. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent, screen } from '@testing-library/react';
import { Accordion, ThemeProvider, Wheel, createTheme } from '../src';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
const clock = () => vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
const frame = () => act(() => { vi.advanceTimersByTime(16); });

describe('Wheel, quick key presses (#610 R-121)', () => {
  it('the column goes on at its speed: a press never slows it', () => {
    clock();
    render(<Wheel aria-label="n" options={Array.from({ length: 60 }, (_, i) => ({ value: i, label: String(i) }))} defaultValue={5} />);
    const wheel = screen.getByRole('spinbutton'), sc = wheel.classList.contains('sg-wheel__scroller') ? wheel : wheel.querySelector<HTMLElement>('.sg-wheel__scroller')!;
    const start = sc.scrollTop, moved: number[] = [];
    let last = start;
    const run = (n: number) => { for (let i = 0; i < n; i++) { frame(); moved.push(Math.abs(sc.scrollTop - last)); last = sc.scrollTop; } };
    for (let k = 0; k < 5; k++) {
      const before = moved.at(-1) ?? 0;
      fireEvent.keyDown(wheel, { key: 'ArrowUp' });
      /* the frame the new spring starts in, then one: at least as fast as the frame before the press, nearly */
      run(2);
      if (k > 0) expect(moved.at(-1)!, `press ${k + 1}`).toBeGreaterThan(before * 0.9);
      run(4);
    }
    run(120);
    expect(Math.abs(sc.scrollTop - start)).toBe(5 * 36);
    expect(wheel.getAttribute('aria-valuenow')).toBe('10');
  });
});

describe('Wheel, turned back at an end', () => {
  it('sets out at once: the swing past the end is not carried on', () => {
    clock();
    render(<Wheel aria-label="n" options={Array.from({ length: 6 }, (_, i) => ({ value: i, label: String(i) }))} defaultValue={5} />);
    const wheel = screen.getByRole('spinbutton'), sc = wheel.classList.contains('sg-wheel__scroller') ? wheel : wheel.querySelector<HTMLElement>('.sg-wheel__scroller')!;
    /* as a browser: no scroll before the first row */
    let top = sc.scrollTop;
    Object.defineProperty(sc, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = Math.max(0, v); } });
    Object.defineProperty(sc, 'scrollHeight', { configurable: true, get: () => 1000 });
    fireEvent.keyDown(wheel, { key: 'Home' });
    for (let i = 0; i < 100 && top > 0; i++) frame();
    expect(top).toBe(0);
    fireEvent.keyDown(wheel, { key: 'ArrowUp' });
    frame(); frame(); frame();
    expect(top).toBeGreaterThan(1);
  });
});

describe('Accordion turned to reduced motion mid-way (#610 R-249)', () => {
  it('leaves no style of the motion on the section', () => {
    clock();
    const items = [{ value: 'a', title: 'Shipping', content: 'Two days' }];
    const ui = (open: string[], reduce: boolean) => <ThemeProvider theme={createTheme({ reduceMotion: reduce })}><Accordion items={items} expanded={open} onExpandedChange={() => {}} /></ThemeProvider>;
    const { container, rerender } = render(ui([], false));
    const owned = () => ['region', 'content', 'chevron'].map((k) => container.querySelector<HTMLElement>(`.sg-accordion__${k}`)!.style.cssText).join('|');
    rerender(ui(['a'], false));
    frame(); frame();
    expect(owned()).toContain('scale(');
    /* the setting alone, the section open as it was: at once */
    rerender(ui(['a'], true));
    expect(owned()).toBe('||');
    frame(); frame();
    expect(owned()).toBe('||');
    rerender(ui([], true));
    expect(owned()).toBe('||');
    frame(); frame();
    expect(owned()).toBe('||');
  });
});
