/* #717: in a long log that lines are added to, the kept lines are not compared one by one at every batch, but once a
   moment later; a line rewritten in the same change as lines were added is still found, by then or as search opens */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { act, StrictMode, Activity } from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { LogView } from '../src';

beforeEach(() => { vi.useFakeTimers(); });
const measured = Range.prototype.getBoundingClientRect;   // jsdom has none
afterEach(() => { cleanup(); vi.useRealTimers(); Range.prototype.getBoundingClientRect = measured; });
const pass = (ms: number) => { act(() => { vi.advanceTimersByTime(ms); }); act(() => { vi.advanceTimersByTime(50); }); };   // then an idle frame
const N = 20_000, WIDE = 'x'.repeat(400);
const long = Array.from({ length: N }, (_, i) => `line ${i}`);
const more = (n: number, of = 'more') => Array.from({ length: n }, (_, i) => `${of} ${i}`);
const withLine = (lines: string[], at: number, text: string) => { const next = lines.slice(); next[at] = text; return next; };
/* the lines, counting how many are read */
const counted = (lines: string[]) => {
  const reads = { n: 0 };
  return { reads, lines: new Proxy(lines, { get: (t, k, r) => { if (typeof k === 'string' && /^\d+$/.test(k)) reads.n++; return Reflect.get(t, k, r); } }) };
};
/* the width the lines are given, from the widest of them */
const extent = () => Number(document.querySelector('.sg-logview__scroll')!.innerHTML.match(/min-width: calc\((\d+)px/)?.[1] ?? 'NaN');
const status = () => document.querySelector('.sg-logview > [role="status"]')!.textContent;

describe('a LogView of 20,000 lines that lines are added to', () => {
  it('reads few lines at each batch, dropped lines or not, and all of them once a moment later', () => {
    const { rerender } = render(<LogView lines={long} />);
    pass(0);
    let lines = long, first = 1, most = 0, last = counted(lines);
    for (let k = 0; k < 6; k++) {
      const drop = k % 2 ? 50 : 0;
      lines = [...lines.slice(drop), ...more(50, `more ${k}`)]; first += drop;
      last = counted(lines);
      rerender(<LogView lines={last.lines} firstLine={first} />);
      most = Math.max(most, last.reads.n);
    }
    expect(most).toBeLessThan(3000);
    pass(200);
    expect(last.reads.n).toBeGreaterThan(N - 1000);
    const settled = last.reads.n;
    pass(1000);
    expect(last.reads.n).toBe(settled);
  });
  it('finds a line rewritten as lines are added, by the walk', () => {
    const { rerender } = render(<StrictMode><LogView lines={long} /></StrictMode>);
    pass(0);
    const before = extent(), next = withLine([...long, 'one more'], 9000, WIDE);
    rerender(<StrictMode><LogView lines={next} /></StrictMode>);
    rerender(<StrictMode><LogView lines={[...next, 'and one']} /></StrictMode>);
    expect(before).toBeGreaterThan(0);
    expect(extent()).toBe(before);
    pass(200);
    expect(extent()).toBeGreaterThan(before * 5);
  });
  it.each([['added since the last walk, out of view', 500, N + 100], ['mounted', 0, N - 20]])('finds at once a rewritten line that was %s', (_, added, at) => {
    const { rerender } = render(<LogView lines={long} />);
    pass(0);
    const next = [...long, ...more(added)], before = extent();
    if (added) rerender(<LogView lines={next} />);
    rerender(<LogView lines={withLine([...next, 'one more'], at, WIDE)} />);
    expect(extent()).toBeGreaterThan(before * 5);
  });
  it('compares at once the lines mounted a batch ago, too', () => {
    const { rerender } = render(<LogView lines={long} />);
    pass(0);
    /* the end moves on by 500 lines: the ones drawn before are out of view */
    const next = [...long, ...more(500)], before = extent();
    rerender(<LogView lines={next} />);
    rerender(<LogView lines={withLine([...next, 'one more'], N - 20, WIDE)} />);
    expect(extent()).toBeGreaterThan(before * 5);
  });
  it('reads few lines at each batch after the view went far', () => {
    const { rerender } = render(<LogView lines={long} />);
    pass(0);
    const one = [...long, 'one more'], far = [...one, ...more(15_000)], last = counted([...far, 'and one']);
    rerender(<LogView lines={one} />);
    rerender(<LogView lines={far} />);
    rerender(<LogView lines={last.lines} />);
    expect(last.reads.n).toBeLessThan(3000);
  });
  it('compares at once while the search is open', () => {
    const { rerender } = render(<LogView lines={long} defaultFollow={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Search log' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'an error' } });
    pass(150);
    expect(status()).toBe('No matches');
    rerender(<LogView lines={withLine([...long, 'one more'], 9000, 'an error')} defaultFollow={false} />);
    expect(status()).toBe('1 of 1, line 9,001');
  });
  it('compares as the search opens, before the walk is due', () => {
    const { rerender } = render(<LogView lines={long} />);
    pass(0);
    const before = extent();
    rerender(<LogView lines={withLine([...long, 'one more'], 9000, WIDE)} />);
    expect(extent()).toBe(before);
    fireEvent.click(screen.getByRole('button', { name: 'Search log' }));
    expect(extent()).toBeGreaterThan(before * 5);
  });
  it.each([['out of view', 9000], ['mounted', N - 20]])('a line %s, rewritten as lines are added and put back before the walk, leaves no width', (_, at) => {
    /* widths as drawn, 10 px a character */
    Range.prototype.getBoundingClientRect = function (this: Range) { return { width: (this.startContainer.textContent ?? '').length * 10 } as DOMRect; };
    const { rerender } = render(<LogView lines={long} />);
    pass(0);
    const before = extent();
    rerender(<LogView lines={withLine([...long, 'one more'], at, WIDE)} />);
    rerender(<LogView lines={[...long, 'one more', 'and one']} />);
    pass(400);
    expect(extent()).toBe(before);
  });
  it.skipIf(!Activity)('hidden before the walk is due and shown after it: found as it is shown', () => {
    const at = (mode: 'visible' | 'hidden', lines: string[]) => <Activity mode={mode}><LogView lines={lines} /></Activity>;
    const { rerender } = render(at('visible', long));
    pass(0);
    const before = extent(), next = withLine([...long, 'one more'], 9000, WIDE);
    rerender(at('visible', next));
    rerender(at('hidden', next));
    pass(1000);
    expect(extent()).toBe(before);
    rerender(at('visible', next));
    expect(extent()).toBeGreaterThan(before * 5);
  });
});
