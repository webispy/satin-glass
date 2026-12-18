/* Grouped upright bars in a dense chart (#604, R-045): the 2 px between a group's bars was taken from each bar
   whatever its width, so where a bar had 2 px or less (60 categories of two series in 300 px: 1.8 px each) every bar
   was drawn at no width and the plot was empty, though the data was valid. The gap is now a quarter of the bar's share
   at most, as between a group's rows in the horizontal layout: 2 px from a share of 8 px up, as it was. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import type { ReactElement } from 'react';
import { BarChart } from '../src';

/* the plot measures `W.px` (a ResizeObserver that reports it at once) */
const W = { px: 340 };
let RO: unknown;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: W.px } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
/* animation frames run when a test steps them, 16 ms apart, on a clock of the test's own */
const frames: FrameRequestCallback[] = [];
let clock = 0;
const step = () => act(() => { clock += 16; for (const cb of frames.splice(0)) cb(clock); });
const settle = () => { for (let i = 0; i < 400 && frames.length; i++) act(() => { clock += 16; for (const cb of frames.splice(0)) cb(clock); }); expect(frames).toHaveLength(0); };
beforeEach(() => {
  RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO;
  frames.length = 0; clock = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
});
afterEach(() => { (globalThis as any).ResizeObserver = RO; cleanup(); vi.restoreAllMocks(); });

const mount = async (ui: ReactElement) => { const r = render(ui); await act(async () => {}); await act(async () => {}); settle(); return r; };
const keys = ['a', 'b', 'c', 'e'];
const chart = (cats: number, n: number, more: object = {}) => (
  <BarChart aria-label="Load" x="d" series={keys.slice(0, n).map((k) => ({ key: k, label: k.toUpperCase() }))} {...more}
    data={Array.from({ length: cats }, (_, i) => ({ d: `c${i}`, a: 1 + (i % 5), b: 5 - (i % 5), c: 2 + (i % 3), e: 3 }))} />
);
/* a bar standing on the zero line, as its path is written: M x,bottom V … a r,r … h (w − 2r) … */
const NUM = '(-?[\\d.]+(?:e-?\\d+)?)';
const BAR = new RegExp(`^M${NUM},${NUM}V${NUM}a${NUM},${NUM} 0 0 1 ${NUM},${NUM}h${NUM}a`);
type Bar = { i: number; k: string; x: number; w: number; d: string };
const bars = (c: HTMLElement): Bar[] => [...c.querySelectorAll<SVGPathElement>('path[data-bar]')].map((p) => {
  const d = p.getAttribute('d') ?? '', m = BAR.exec(d);
  return { i: +p.dataset.i!, k: p.dataset.k!, d, x: m ? +m[1] : NaN, w: m ? +m[8] + 2 * +m[4] : 0 };
});
/* the plot's left edge and width, from a gridline */
const plot = (c: HTMLElement) => { const l = c.querySelector('g[data-grid] line')!; return { left: +l.getAttribute('x1')!, iw: +l.getAttribute('x2')! - +l.getAttribute('x1')! }; };
/* a group's bars as the chart lays them out: each one's share of the group's width (`slot`) and where the group starts */
const group = (iw: number, cats: number, n: number) => {
  const band = iw / cats, pad = Math.min(band * 0.28, 18), inner = Math.min(band - pad, n * 22 + (n - 1) * 2);
  return { band, inner, slot: inner / n };
};

describe('BarChart: grouped upright bars keep a width in a dense chart', () => {
  it('60 categories of two series in a 300 px plot: every bar is drawn, three quarters of its share, a quarter between', async () => {
    const { container: c } = await mount(chart(60, 2));
    const { left, iw } = plot(c), g = group(iw, 60, 2), all = bars(c);
    expect(iw).toBe(300);
    expect(g.slot).toBeCloseTo(1.8, 9);
    expect(all).toHaveLength(120);
    for (const b of all) expect(b.d, `category ${b.i}, series ${b.k}`).not.toBe('');
    for (const b of all) expect(b.w).toBeCloseTo(1.35, 9);
    for (let i = 0; i < 60; i++) {
      const [p, q] = all.filter((b) => b.i === i), x0 = left + i * g.band + (g.band - g.inner) / 2;
      /* each centred in its share of the group */
      expect(p.x).toBeCloseTo(x0 + 0.225, 9);
      expect(q.x).toBeCloseTo(x0 + g.slot + 0.225, 9);
      expect(q.x - (p.x + p.w)).toBeCloseTo(0.45, 9);
      expect(q.x + q.w).toBeLessThanOrEqual(x0 + g.inner + 1e-9);
    }
  });

  it('a share under 1 px: the bars are still drawn and still apart', async () => {
    const { container: c } = await mount(chart(150, 3));
    const { iw } = plot(c), g = group(iw, 150, 3), all = bars(c);
    expect(g.slot).toBeLessThan(1);
    expect(all).toHaveLength(450);
    for (const b of all) expect(b.w).toBeCloseTo(g.slot * 0.75, 9);
    const [p, q, r] = all.filter((b) => b.i === 7);
    expect(q.x - (p.x + p.w)).toBeCloseTo(g.slot / 4, 9);
    expect(r.x - (q.x + q.w)).toBeCloseTo(g.slot / 4, 9);
  });

  it('the gap is a quarter of the share up to 2 px, which a share of 8 px reaches', async () => {
    /* two series: shares of 3.6, 2.4 and 8.64 px (a band of 10, 20/3 and 24 px less its 28% padding) */
    for (const [n, px, gap] of [[30, 340, 0.9], [45, 340, 0.6], [25, 640, 2]] as const) {
      W.px = px;
      const { container: c, unmount } = await mount(chart(n, 2));
      W.px = 340;
      const { iw } = plot(c), g = group(iw, n, 2), [p, q] = bars(c).filter((b) => b.i === 3);
      expect(Math.min(2, g.slot / 4), `${n} categories in ${iw} px`).toBeCloseTo(gap, 9);
      expect(p.w, `${n} categories`).toBeCloseTo(g.slot - gap, 9);
      expect(q.x - (p.x + p.w), `${n} categories`).toBeCloseTo(gap, 9);
      unmount();
    }
  });

  it('a chart with room is drawn as it was: each bar its share less the 2 px between bars', async () => {
    W.px = 480;
    const { container: c } = await mount(chart(5, 3));
    W.px = 340;
    const { left, iw } = plot(c), g = group(iw, 5, 3), all = bars(c);
    expect(g.inner).toBe(70);
    expect(all).toHaveLength(15);
    all.forEach((b, n) => {
      const i = Math.floor(n / 3), si = n % 3, x0 = left + i * g.band + (g.band - g.inner) / 2;
      /* (the very sums the chart made) */
      expect(b.w).toBe(Math.max(0, (1 / 3) * g.inner - 2));
      expect(b.x).toBe(x0 + (si / 3) * g.inner + 2 / 2);
    });
  });

  it('hiding a series in a dense chart: no bar jumps at the press, and the bars that stay widen frame by frame', async () => {
    const { container: c } = await mount(chart(40, 3));
    const stay = () => bars(c).filter((b) => b.k !== 'b' && b.i === 5);
    const before = stay().map((b) => [b.x, b.w]);
    expect(before).toHaveLength(2);
    act(() => { fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.sg-chart__key')].find((b) => b.textContent === 'B')!); });
    /* the frame of the press: as they stood */
    stay().forEach((b, n) => { expect(b.x).toBeCloseTo(before[n][0], 6); expect(b.w).toBeCloseTo(before[n][1], 6); });
    let last = before.map((b) => b[1]), seen = 0;
    for (let f = 0; f < 400 && frames.length; f++) {
      step();
      const now = stay().map((b) => b.w);
      now.forEach((w, n) => { expect(w, `frame ${f}`).toBeGreaterThan(0); expect(w, `frame ${f}`).toBeGreaterThanOrEqual(last[n] - 1e-9); expect(w - last[n], `frame ${f}`).toBeLessThan(0.5); });
      if (now[0] > last[0] + 1e-9) seen++;
      last = now;
    }
    expect(seen).toBeGreaterThan(3);
    const all = bars(c);
    expect(all.filter((b) => b.k === 'b')).toHaveLength(0);
    expect(all).toHaveLength(80);
    const g = group(plot(c).iw, 40, 2);
    for (const b of all) expect(b.w).toBeCloseTo(g.slot - Math.min(2, g.slot / 4), 9);
  });

  it('hiding one of two series: the bar that stays does not jump at the press, and takes the group as the gap goes', async () => {
    const { container: c } = await mount(chart(60, 2));
    const stay = () => bars(c).filter((b) => b.k === 'a' && b.i === 5)[0];
    const before = stay();
    expect(before.w).toBeCloseTo(1.35, 9);
    act(() => { fireEvent.click([...c.querySelectorAll<HTMLButtonElement>('.sg-chart__key')].find((b) => b.textContent === 'B')!); });
    expect(stay().x).toBeCloseTo(before.x, 6); expect(stay().w).toBeCloseTo(before.w, 6);
    let last = before, n = 0;
    for (; n < 400 && frames.length; n++) {
      step();
      const now = stay();
      expect(now.w, `frame ${n}`).toBeGreaterThanOrEqual(last.w - 1e-9);
      expect(now.w - last.w, `frame ${n}`).toBeLessThan(0.4);
      expect(Math.abs(now.x - last.x), `frame ${n}`).toBeLessThan(0.4);
      last = now;
    }
    expect(n).toBeGreaterThan(5);
    /* alone in its group: the whole of it, no gap either side */
    const g = group(plot(c).iw, 60, 1);
    expect(last.w).toBeCloseTo(g.inner, 9);
  });

  it('stacked bars have no gap to give: as they were', async () => {
    const { container: c } = await mount(chart(60, 2, { stacked: true }));
    const { iw } = plot(c), band = iw / 60, all = bars(c).filter((b) => b.d !== '');
    expect(all).toHaveLength(120);
    for (const b of all) expect(b.w).toBeCloseTo(band - band * 0.28, 9);
  });
});
