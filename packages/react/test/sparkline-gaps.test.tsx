/* A sparkline with a value that is not a finite number (#604, R-043): NaN went into the path, where browsers stop
   drawing, and into the springs that move the line to new values, which then never settled: the frame loop ran for
   good, and later valid values of the same length could not repair it. Such a value is a gap now, as in a LineChart:
   the line breaks there, the scale and the move are made from the numbers only. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import type { ReactElement } from 'react';
import { Sparkline, Stat } from '../src';

/* the box measures 120 px (a ResizeObserver that reports it at once) */
let RO: unknown;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: 120 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
/* animation frames run when a test steps them, 16 ms apart, on a clock of the test's own */
const frames: FrameRequestCallback[] = [];
let clock = 0;
const step = () => act(() => { clock += 16; for (const cb of frames.splice(0)) cb(clock); });
/* frames until none is asked for; at most 600 (some 10 s: a move takes well under one) */
const settle = () => { let n = 0; while (frames.length && n < 600) { step(); n++; } return n; };
beforeEach(() => {
  RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO;
  frames.length = 0; clock = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
});
afterEach(() => { (globalThis as any).ResizeObserver = RO; cleanup(); vi.restoreAllMocks(); });

const mount = async (ui: ReactElement) => { const r = render(ui); await act(async () => {}); await act(async () => {}); settle(); return r; };
const line = (c: HTMLElement) => c.querySelector('.sg-sparkline__line')!.getAttribute('d')!;
const fill = (c: HTMLElement) => c.querySelector('[data-fade]')!.getAttribute('d')!;
const dot = (c: HTMLElement) => { const o = c.querySelector('svg circle'); return o ? [+o.getAttribute('cx')!, +o.getAttribute('cy')!] : null; };
/* every number an SVG of the sparkline is drawn with */
const drawn = (c: HTMLElement) => c.querySelector('svg')!.innerHTML;
const NaNs = /NaN|Infinity|undefined/;

describe('Sparkline: a value that is not a finite number is a gap', () => {
  it('draws the numbers either side of it and writes no NaN', async () => {
    const { container: c } = await mount(<Sparkline values={[1, 2, NaN, 4, 3]} />);
    expect(drawn(c)).not.toMatch(NaNs);
    /* two pieces: the line and the fill both break at the gap (a 120 px box, 3 px in from each side; 32 px high) */
    expect(line(c)).toBe('M3.00,29.00L31.50,20.33M88.50,3.00L117.00,11.67');
    expect(fill(c)).toBe('M3.00,29.00L31.50,20.33L31.5,32L3,32ZM88.50,3.00L117.00,11.67L117,32L88.5,32Z');
    expect(dot(c)![0]).toBe(117);
    expect(dot(c)![1]).toBeCloseTo(3 + 26 / 3, 9);
  });

  it('leaves a line of numbers as it was', async () => {
    const { container: c } = await mount(<Sparkline values={[0, 1]} />);
    expect(line(c)).toBe('M3.00,29.00L117.00,3.00');
    expect(fill(c)).toBe('M3.00,29.00L117.00,3.00L117,32L3,32Z');
    expect(dot(c)).toEqual([117, 3]);
  });

  it('takes its range from the numbers alone (Infinity, null and a string are gaps too)', async () => {
    const { container: c } = await mount(<Sparkline values={[0, Infinity, 1, null, '7', -Infinity, 0] as number[]} />);
    expect(drawn(c)).not.toMatch(NaNs);
    /* three numbers alone between gaps: a dot each (a zero-length piece with the line's round caps), but for the last,
       which has the dot the line ends in */
    expect(line(c)).toBe('M3.00,29.00h0M41.00,3.00h0M117.00,29.00');
    expect(dot(c)).toEqual([117, 29]);
  });

  it('ends in its dot at the last number when the newest value is a gap', async () => {
    const { container: c } = await mount(<Sparkline values={[0, 1, NaN]} />);
    expect(line(c)).toBe('M3.00,29.00L60.00,3.00');
    expect(dot(c)).toEqual([60, 3]);
  });

  it('draws nothing, and no dot, without a number', async () => {
    const { container: c } = await mount(<Sparkline values={[NaN, NaN]} />);
    expect(drawn(c)).not.toMatch(NaNs);
    expect(line(c)).toBe('');
    expect(fill(c)).toBe('');
    expect(dot(c)).toBeNull();
  });

  it('a move to values with a gap ends (the frame loop stops), and no frame writes NaN', async () => {
    const { container: c, rerender } = await mount(<Sparkline values={[1, 2, 3]} />);
    rerender(<Sparkline values={[3, NaN, 1]} />);
    expect(frames.length).toBe(1);   /* it moves */
    let n = 0;
    while (frames.length && n < 600) { step(); n++; expect(drawn(c)).not.toMatch(NaNs); }
    expect(frames).toHaveLength(0);
    expect(line(c)).toBe('M3.00,3.00h0M117.00,29.00');
  });

  it('valid values of the same length after a gap move into place and settle', async () => {
    /* the middle value is off the straight line between the others, so it has somewhere to move back to */
    const { container: c, rerender } = await mount(<Sparkline values={[1, 3, 3]} />);
    const atRest = drawn(c);
    rerender(<Sparkline values={[1, NaN, 3]} />);
    settle();
    rerender(<Sparkline values={[1, 3, 3]} />);
    expect(frames).toHaveLength(1);   /* it moves */
    step();
    const midway = drawn(c);
    expect(midway).not.toBe(atRest);
    expect(midway).not.toMatch(NaNs);
    settle();
    expect(frames).toHaveLength(0);
    expect(drawn(c)).toBe(atRest);
  });

  it('a hole in a sparse array is a gap, and fills in like one', async () => {
    // eslint-disable-next-line no-sparse-arrays
    const sparse = [0, , 4] as number[];
    const { container: c, rerender } = await mount(<Sparkline values={sparse} />);
    expect(drawn(c)).not.toMatch(NaNs);
    expect(line(c)).toBe('M3.00,29.00h0M117.00,3.00');
    rerender(<Sparkline values={[0, 4, 4]} />);
    expect(line(c)).toMatch(/^M3\.00,29\.00C[^C]* 60\.00,16\.00C/);
    settle();
    expect(frames).toHaveLength(0);
    expect(line(c)).toMatch(/^M3\.00,29\.00C[^C]* 60\.00,3\.00C/);
  });

  it('a gap that reads like the number that fills it (\'4\', then 4) is still a change: the value moves to its place', async () => {
    const { container: c, rerender } = await mount(<Sparkline values={[0, '4' as unknown as number, 4]} />);
    expect(line(c)).toBe('M3.00,29.00h0M117.00,3.00');
    rerender(<Sparkline values={[0, 4, 4]} />);
    expect(frames).toHaveLength(1);
    settle();
    expect(line(c)).toMatch(/^M3\.00,29\.00C[^C]* 60\.00,3\.00C/);
  });

  it('a gap that fills in rises from the straight line between its neighbours', async () => {
    const { container: c, rerender } = await mount(<Sparkline values={[0, NaN, 4]} />);
    rerender(<Sparkline values={[0, 4, 4]} />);
    /* as rendered, before the first frame: the new value where the gap stood, half-way up */
    expect(line(c)).toMatch(/^M3\.00,29\.00C[^C]* 60\.00,16\.00C/);
    settle();
    expect(line(c)).toMatch(/^M3\.00,29\.00C[^C]* 60\.00,3\.00C/);
  });

  it('a move whose numbers are not finite (a range past the largest number) is set at once, and the next one runs', async () => {
    const { container: c, rerender } = await mount(<Sparkline values={[1, 2, 3]} />);
    const atRest = drawn(c);
    /* the range of these overflows, so what the line moves to is not a number: no spring is sent there */
    rerender(<Sparkline values={[1e308, 0, -1e308]} />);
    expect(frames).toHaveLength(0);
    rerender(<Sparkline values={[-1e308, 0, 1e308]} />);
    expect(frames).toHaveLength(0);
    /* and none is left unable to settle: numbers again are drawn as from scratch */
    rerender(<Sparkline values={[1, 2, 3]} />);
    settle();
    expect(frames).toHaveLength(0);
    expect(drawn(c)).toBe(atRest);
    rerender(<Sparkline values={[3, 2, 1]} />);
    expect(frames).toHaveLength(1);
    settle();
    expect(frames).toHaveLength(0);
  });

  it('a Stat passes its trend through: one with a gap is drawn and settles', async () => {
    const { container: c, rerender } = await mount(<Stat label="Latency" value="120 ms" trend={[5, 6, 7, 6]} />);
    rerender(<Stat label="Latency" value="120 ms" trend={[5, NaN, 7, 6]} />);
    settle();
    expect(frames).toHaveLength(0);
    expect(drawn(c)).not.toMatch(NaNs);
    /* the first value alone, a dot, then the last two as a piece of their own */
    expect(line(c).match(/M/g)).toHaveLength(2);
    expect(line(c)).toMatch(/^M[-\d.]+,[-\d.]+h0M/);
  });
});

it('another height is drawn at once, the values where they are in it (#604 R-165)', async () => {
  const { container: c, rerender } = await mount(<Sparkline values={[1, 3, 2]} />);
  const ys = () => [...line(c).matchAll(/-?[\d.]+,(-?[\d.]+)/g)].map((m) => +m[1]);
  expect([Math.min(...ys()), Math.max(...ys())]).toEqual([3, 29]);
  rerender(<Sparkline values={[1, 3, 2]} height={64} />);
  expect([Math.min(...ys()), Math.max(...ys())]).toEqual([3, 61]);
  expect(dot(c)![1]).toBe(32);
  expect(frames.length).toBe(0);
});
