/* A LineChart's area under values that are all below zero (#604, R-046): zero joined the scale only from below, so
   the scale ended below zero (−100 to −90) and the fill, which closes on the zero line, closed many plot heights above
   the plot; the SVG does not clip, so it lay over whatever stood above the chart. Zero now joins the scale from above
   as well, the fill never closes outside the plot (with `zero` off it closes on the plot's edge nearest zero), and it
   fades from the line to where it closes, from either side. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import type { ReactElement } from 'react';
import { LineChart, type LineChartProps } from '../src';

/* the plot measures 480 px (a ResizeObserver that reports it at once) */
let RO: unknown;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: 480 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
/* animation frames run when a test steps them, 16 ms apart, on a clock of the test's own */
const frames: FrameRequestCallback[] = [];
let clock = 0;
const step = () => act(() => { clock += 16; for (const cb of frames.splice(0)) cb(clock); });
const settle = () => { for (let i = 0; i < 400 && frames.length; i++) step(); expect(frames).toHaveLength(0); };
beforeEach(() => {
  RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO;
  frames.length = 0; clock = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
});
afterEach(() => { (globalThis as any).ResizeObserver = RO; cleanup(); vi.restoreAllMocks(); });

/* the plot of a chart 240 px high: from 10 px to 26 px over the bottom */
const TOP = 10, BOTTOM = 240 - 26;
const mount = async (ui: ReactElement) => { const r = render(ui); await act(async () => {}); await act(async () => {}); settle(); return r; };
const chart = (v: (number | null)[], more: Partial<LineChartProps> = {}) => (
  <LineChart aria-label="Balance" area curve="linear" x="d" series={[{ key: 'v', label: 'V' }]} data={v.map((n, i) => ({ d: `d${i}`, v: n }))} {...more} />
);
const fillOf = (c: HTMLElement) => c.querySelector('path[data-fade]')?.getAttribute('d') ?? '';
/* where each piece of the fill closes (the y of its two last corners, which are one), and every y the fill is drawn
   with */
const closes = (d: string) => [...d.matchAll(/L(-?[\d.e+-]+),(-?[\d.e+-]+)L(-?[\d.e+-]+),(-?[\d.e+-]+)Z/g)].map((m) => { expect(m[2]).toBe(m[4]); return +m[2]; });
const ys = (d: string) => [...d.matchAll(/[ML ](-?[\d.e+-]+),(-?[\d.e+-]+)/g)].map((m) => +m[2]);
const ticks = (c: HTMLElement) => [...c.querySelectorAll<SVGGElement>('g[data-grid]')].map((g) => +g.dataset.grid!);
const inPlot = (d: string, what: string) => { for (const y of ys(d)) { expect(y, what).toBeGreaterThanOrEqual(TOP - 1e-6); expect(y, what).toBeLessThanOrEqual(BOTTOM + 1e-6); } };

/* a series' gradient: where it runs (in the drawing's units), where between the two it is clear, and its two ends */
const fade = (c: HTMLElement, si = 0) => {
  const el = c.querySelector(`linearGradient[data-grad="${si}"]`)!, st = [...el.children];
  expect(el.getAttribute('gradientUnits')).toBe('userSpaceOnUse');
  expect(+st[1].getAttribute('stop-opacity')!).toBe(0);
  return { y1: +el.getAttribute('y1')!, y2: +el.getAttribute('y2')!, at: +st[1].getAttribute('offset')!, a: +st[0].getAttribute('stop-opacity')!, b: +st[2].getAttribute('stop-opacity')! };
};
const two = (a: (number | null)[], b: (number | null)[], more: Partial<LineChartProps> = {}) => (
  <LineChart aria-label="Balance" area curve="linear" x="d" series={[{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]} data={a.map((n, i) => ({ d: `d${i}`, a: n, b: b[i] }))} {...more} />
);

describe('LineChart: the area closes inside the plot', () => {
  it('values all below zero: zero is on the scale, at its end, and the fill closes there', async () => {
    const { container: c } = await mount(chart([-100, -90, -95, -92]));
    const d = fillOf(c);
    expect(Math.max(...ticks(c))).toBe(0);
    expect(closes(d)).toEqual([TOP]);
    inPlot(d, 'at rest');
  });

  it('with `zero` off the scale keeps to the values, and the fill closes on the plot\'s edge nearest zero (each piece of a line with a gap)', async () => {
    const { container: c } = await mount(chart([-100, -90, null, -95, -92], { zero: false }));
    const d = fillOf(c);
    expect(Math.max(...ticks(c))).toBeLessThan(0);
    expect(closes(d)).toEqual([TOP, TOP]);
    inPlot(d, 'at rest');
    const up = await mount(chart([40, 90, 60, 75], { zero: false }));
    expect(Math.min(...ticks(up.container))).toBeGreaterThan(0);
    expect(closes(fillOf(up.container))).toEqual([BOTTOM]);
  });

  it('values above zero: the fill closes on the zero line at the bottom, as it did', async () => {
    const { container: c } = await mount(chart([40, 90, 60, 75]));
    expect(Math.min(...ticks(c))).toBe(0);
    expect(closes(fillOf(c))).toEqual([BOTTOM]);
  });

  it('a line without an area takes no zero unless asked', async () => {
    const { container: c } = await mount(chart([-100, -90, -95, -92], { area: false }));
    expect(Math.max(...ticks(c))).toBeLessThan(0);
    const asked = await mount(chart([-100, -90, -95, -92], { area: false, zero: true }));
    expect(Math.max(...ticks(asked.container))).toBe(0);
  });
});

describe('LineChart: the area fades from the line to where it closes', () => {
  it('above zero: strongest at the highest point, clear at the zero line, as it was', async () => {
    const { container: c } = await mount(chart([40, 90, 60, 75]));
    const f = fade(c), top = Math.min(...ys(fillOf(c)));
    expect(f.y1).toBeCloseTo(top, 6); expect(f.y2).toBe(BOTTOM);
    expect([f.a, f.at, f.b]).toEqual([0.22, 1, 0]);
  });

  it('below zero: the same turned over, clear at the zero line and strongest at the lowest point', async () => {
    const { container: c } = await mount(chart([-100, -90, -95, -92]));
    const f = fade(c), low = Math.max(...ys(fillOf(c)));
    expect(f.y1).toBe(TOP); expect(f.y2).toBeCloseTo(low, 6);
    expect([f.a, f.at, f.b]).toEqual([0, 0, 0.22]);
  });

  it('across zero: clear at the zero line and fading to it from both sides at one slope', async () => {
    const { container: c } = await mount(chart([-20, 60, 20, -10]));
    const f = fade(c), all = ys(fillOf(c)), zero = closes(fillOf(c))[0];
    expect(f.y1).toBeCloseTo(Math.min(...all), 6); expect(f.y2).toBeCloseTo(Math.max(...all), 6);
    expect(f.y1 + f.at * (f.y2 - f.y1)).toBeCloseTo(zero, 6);
    expect(f.a).toBe(0.22);
    expect(f.b).toBeCloseTo(0.22 * (f.y2 - zero) / (zero - f.y1), 9);
  });

  it('each series by its own line: one above zero beside one below', async () => {
    const { container: c } = await mount(two([10, 30, 20], [-5, -25, -15]));
    expect([fade(c, 0).a, fade(c, 0).b]).toEqual([0.22, 0]);
    expect([fade(c, 1).a, fade(c, 1).b]).toEqual([0, 0.22]);
  });

  it('a line moving from below zero to above: in every frame the fill is in the plot, closes once, and fades to where it closes at one slope from both sides', async () => {
    const { container: c, rerender } = await mount(chart([-100, -90, -95, -92]));
    rerender(chart([40, 90, 60, 75]));
    await act(async () => {});
    let last = fade(c), n = 0, crossed = 0;
    expect([last.a, last.b]).toEqual([0, 0.22]);
    for (; n < 400 && frames.length; n++) {
      step();
      const d = fillOf(c), f = fade(c);
      expect(closes(d), `frame ${n}`).toHaveLength(1);
      inPlot(d, `frame ${n}`);
      const all = ys(d);
      /* (the path's numbers are rounded) */
      expect(Math.abs(f.y1 - Math.min(...all)), `frame ${n}`).toBeLessThan(0.01);
      expect(Math.abs(f.y2 - Math.max(...all)), `frame ${n}`).toBeLessThan(0.01);
      /* clear where it closes; the side that reaches further is at full strength, the other as strong as it is far:
         a part just come over the line is a faint sliver, and no frame turns the fill over */
      const base = closes(d)[0], up = base - f.y1, down = f.y2 - base;
      expect(Math.abs(f.y1 + f.at * (f.y2 - f.y1) - base), `frame ${n}`).toBeLessThan(0.01);
      expect(Math.max(f.a, f.b), `frame ${n}`).toBeCloseTo(0.22, 9);
      expect(Math.abs(f.a * down - f.b * up), `frame ${n}`).toBeLessThan(0.01);
      if (f.a > 0 && f.b > 0) crossed++;
      last = f;
    }
    expect(n).toBeGreaterThan(10);
    expect(crossed).toBeGreaterThan(1);
    expect([last.a, last.at, last.b]).toEqual([0.22, 1, 0]);
  });

  it('a value alone between gaps is a dot with no fill, and takes no part in the fade of the pieces that are filled', async () => {
    const { container: c } = await mount(chart([10, 20, null, 100]));
    const f = fade(c), all = ys(fillOf(c));
    expect(f.y1).toBeCloseTo(Math.min(...all), 6);
    expect([f.a, f.at, f.b]).toEqual([0.22, 1, 0]);
  });

  it('a flat line on zero, and a chart with no values: a fade with nothing in it, in numbers', async () => {
    const flat = await mount(chart([0, 0, 0]));
    const f = fade(flat.container);
    for (const v of Object.values(f)) expect(Number.isFinite(v)).toBe(true);
    expect([f.a, f.b]).toEqual([0, 0]);
    const none = await mount(chart([null, null, null]));
    expect(Math.min(...ticks(none.container))).toBe(0);   /* the scale of a chart with nothing to show, as it was */
    expect(Math.max(...ticks(none.container))).toBeGreaterThan(0);
  });

  /* (a slow test under load: 150,000 points through jsdom) */
  it('a long series is drawn (its points are not spread into one call)', { timeout: 30000 }, async () => {
    const long = Array.from({ length: 150000 }, (_, i) => (i % 7) - 3);
    const { container: c } = await mount(chart(long));
    expect(fillOf(c)).not.toBe('');
    const f = fade(c);
    expect(Math.max(f.a, f.b)).toBeCloseTo(0.22, 9);
  });

  it('a series shown again beside a scale that has yet to reach it: its fill is kept to the plot, and its fade is in numbers inside it, in every frame', async () => {
    const { container: c } = await mount(two([-2, -1, -2], [-10000, -9999, -9998]));
    const key = () => [...c.querySelectorAll<HTMLButtonElement>('.sg-chart__key')].find((b) => b.textContent === 'B')!;
    act(() => { fireEvent.click(key()); }); settle();
    act(() => { fireEvent.click(key()); });
    const clip = c.querySelector('clipPath rect')!;
    expect([+clip.getAttribute('y')!, +clip.getAttribute('y')! + +clip.getAttribute('height')!]).toEqual([TOP, BOTTOM]);
    /* to the plot's height only: wider than the drawing on both sides */
    expect(+clip.getAttribute('x')!).toBeLessThan(-10000); expect(+clip.getAttribute('x')! + +clip.getAttribute('width')!).toBeGreaterThan(10000);
    let n = 0, outside = 0;
    for (; n < 400 && frames.length; n++) {
      step();
      const fills = [...c.querySelectorAll('path[data-fade]')];
      expect(fills, `frame ${n}`).toHaveLength(2);
      fills.forEach((p, si) => {
        const d = p.getAttribute('d')!, cl = closes(d);
        expect(p.getAttribute('clip-path'), `frame ${n}`).toBe(`url(#${clip.parentElement!.id})`);
        expect(cl.length, `frame ${n}`).toBeGreaterThan(0);
        for (const y of cl) { expect(y, `frame ${n}`).toBeGreaterThanOrEqual(TOP - 1e-6); expect(y, `frame ${n}`).toBeLessThanOrEqual(BOTTOM + 1e-6); }
        if (Math.max(...ys(d)) > BOTTOM + 1) outside++;
        const f = fade(c, si);
        for (const v of Object.values(f)) expect(Number.isFinite(v), `frame ${n}`).toBe(true);
        expect(f.y1, `frame ${n}`).toBeGreaterThanOrEqual(TOP - 1e-6); expect(f.y2, `frame ${n}`).toBeLessThanOrEqual(BOTTOM + 1 + 1e-6);
      });
    }
    expect(n).toBeGreaterThan(5);
    expect(outside).toBeGreaterThan(0);   /* the case is the one meant: the line was outside the plot on its way */
  });
});
