/* Wheel: its rows fade less in high contrast (#600), as the nearest theme says, or the system's setting with no theme; a
   wheel that is still takes a change of either at once (#608 R-098). */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { ThemeProvider, Wheel, createTheme } from '../src';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const options = ['a', 'b', 'c', 'd', 'e'].map((v) => ({ value: v, label: v }));
const wheel = <Wheel aria-label="W" options={options} value="a" onChange={() => {}} />;
/* the row two from the band: 1 − 2 × 0.3 by default, 1 − 2 × 0.16 in high contrast */
const faded = (c: HTMLElement) => Number((c.querySelectorAll('.sg-wheel__item')[2].firstElementChild as HTMLElement).style.opacity);
const theme = (contrast: 'standard' | 'more') => createTheme({ mode: 'light', contrast });

describe('Wheel in high contrast', () => {
  it('fades by the nearest theme, in either nesting', () => {
    const { container, rerender } = render(<ThemeProvider theme={theme('more')}><ThemeProvider theme={theme('standard')}>{wheel}</ThemeProvider></ThemeProvider>);
    expect(faded(container)).toBeCloseTo(0.4, 2);
    rerender(<ThemeProvider theme={theme('standard')}><ThemeProvider theme={theme('more')}>{wheel}</ThemeProvider></ThemeProvider>);
    expect(faded(container)).toBeCloseTo(0.68, 2);
  });
  it('a still wheel takes a change of the theme at once', () => {
    const { container, rerender } = render(<ThemeProvider theme={theme('standard')}>{wheel}</ThemeProvider>);
    expect(faded(container)).toBeCloseTo(0.4, 2);
    rerender(<ThemeProvider theme={theme('more')}>{wheel}</ThemeProvider>);
    expect(faded(container)).toBeCloseTo(0.68, 2);
  });
  it('with no theme, follows the system\'s setting, and a change of it', () => {
    const on = new Set<() => void>(); let more = false;
    vi.stubGlobal('matchMedia', (q: string) => ({ get matches() { return more && q.includes('prefers-contrast'); }, media: q, addEventListener: (_: string, f: () => void) => { if (q.includes('prefers-contrast')) on.add(f); }, removeEventListener: (_: string, f: () => void) => { on.delete(f); } }));
    const { container, unmount } = render(wheel);
    expect(faded(container)).toBeCloseTo(0.4, 2);
    more = true; act(() => { for (const f of on) f(); });
    expect(faded(container)).toBeCloseTo(0.68, 2);
    unmount();
    expect(on.size).toBe(0);
  });
});
