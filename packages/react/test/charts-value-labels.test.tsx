/* BarChart valueLabels (#381): each bar's value past its end, grouped bars only, all or nothing; the scale leaves room
   for them, and a move draws them in its own frames as it draws the bars (#85). */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import type { ReactElement } from 'react';
import { BarChart, type BarChartProps } from '../src';

/* the plot measures `W` px (a ResizeObserver that reports it at once) */
let RO: unknown, W = 480;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: W } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
/* animation frames run when a test steps them */
const frames: FrameRequestCallback[] = [];
let t = 0;
const step = () => { t += 16; for (const cb of frames.splice(0)) cb(t); };
const settle = () => { for (let i = 0; i < 300 && frames.length; i++) step(); };
/* a move to its end, and the render it asks for there */
const finish = async () => { act(() => { settle(); }); await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
/* data.css's size for the labels (jsdom loads no stylesheet, and the labels' line and figures grow with their size) */
let sheet: HTMLStyleElement | null = null;
beforeEach(() => {
  sheet = document.head.appendChild(document.createElement('style'));
  sheet.textContent = '.sg-chart__value { font-size: 12px }';
  RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO; W = 480;
  frames.length = 0; t = performance.now();
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
});
afterEach(() => { sheet?.remove(); (globalThis as any).ResizeObserver = RO; cleanup(); vi.restoreAllMocks(); });

const data = [
  { m: 'Jan', a: 120, b: 80 },
  { m: 'Feb', a: 40, b: -25 },
  { m: 'Mar', a: -60, b: 0 },
  { m: 'Apr', a: null, b: 30 },
];
const series = [{ key: 'a', label: 'App' }, { key: 'b', label: 'Web' }];
const base: BarChartProps = { 'aria-label': 'Orders', data, x: 'm', series };
const mount = async (p: Partial<BarChartProps> = {}) => {
  const r = render(<BarChart {...base} {...p} />);
  await act(async () => {});
  await act(async () => {});
  return r;
};
const texts = (c: HTMLElement) => [...c.querySelectorAll<SVGTextElement>('text[data-val]')];
const label = (c: HTMLElement, i: number, k: string) => c.querySelector<SVGTextElement>(`text[data-val][data-i="${i}"][data-k="${k}"]:not([data-old])`);
const num = (el: Element | null, a: string) => +el!.getAttribute(a)!;
/* a bar's box from its path (the commands barPath and barPathH write: M, H, V, h, a, Z) */
const pathNums = (c: HTMLElement, i: number, k: string) => c.querySelector(`path[data-bar][data-i="${i}"][data-k="${k}"]`)!.getAttribute('d')!;
const bbox = (d: string) => {
  let x = 0, y = 0;
  const xs: number[] = [], ys: number[] = [];
  for (const [, cmd, args] of d.matchAll(/([MHVhaZ])([^MHVhaZ]*)/g)) {
    const n = args.split(/[\s,]+/).filter(Boolean).map(Number);
    if (cmd === 'M') { x = n[0]; y = n[1]; } else if (cmd === 'H') x = n[0]; else if (cmd === 'V') y = n[0]; else if (cmd === 'h') x += n[0]; else if (cmd === 'a') { x += n[5]; y += n[6]; }
    xs.push(x); ys.push(y);
  }
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};
const upright = bbox;
const across = (d: string) => { const b = bbox(d); return [b.left, b.right]; };
const yf = (v: number) => `${v} u`;
/* the probe the labels' font is read from (there whenever the option is on, drawing nothing) */
const noProbe = (html: string) => html.replace(/<svg data-sg-probe=""[^>]*><text data-probe=""[\s\S]*?<\/svg>/, '');

describe('BarChart valueLabels: left out', () => {
  it('draws no labels, and the same chart as valueLabels={false}', async () => {
    const a = (await mount()).container;
    const b = render(<BarChart {...base} valueLabels={false} />).container;
    await act(async () => {}); await act(async () => {});
    expect(texts(a)).toHaveLength(0);
    expect(a.querySelector('g[data-vals]')).toBeNull();
    expect(a.innerHTML).toBe(b.innerHTML);
  });
  it('horizontal: none either', async () => {
    const { container } = await mount({ orientation: 'horizontal' });
    expect(texts(container)).toHaveLength(0);
  });
  it('the server draws none (nothing is drawn before the width is known) and reserves the same height; only the font probe is added', () => {
    const on = renderToString(<BarChart {...base} valueLabels />), off = renderToString(<BarChart {...base} />);
    expect(on).not.toContain('data-val');
    expect(on).toContain('data-probe');
    expect(off).not.toContain('data-probe');
    expect(noProbe(on)).toBe(off);
    const hOn = renderToString(<BarChart {...base} orientation="horizontal" valueLabels />), hOff = renderToString(<BarChart {...base} orientation="horizontal" />);
    expect(noProbe(hOn)).toBe(hOff);
  });
});

describe('BarChart valueLabels: upright', () => {
  it('writes each finite value of a shown series with yFormat, past its bar\'s end; a gap has none, zero has one', async () => {
    /* (each label no wider than its bar and the gaps beside it, 26 px: 4 characters as estimated) */
    const { container: c } = await mount({ valueLabels: true, yFormat: (v) => `${v}%` });
    const got = texts(c).map((t) => `${t.dataset.i}|${t.dataset.k}|${t.textContent}`);
    expect(got.sort()).toEqual(['0|a|120%', '0|b|80%', '1|a|40%', '1|b|-25%', '2|a|-60%', '2|b|0%', '3|b|30%']);
    expect(label(c, 3, 'a')).toBeNull();
    for (const t of texts(c)) {
      expect(t.getAttribute('class')).toBe('sg-chart__value');
      expect(t.getAttribute('text-anchor')).toBe('middle');
      expect(t.getAttribute('opacity')).toBeNull();
      /* outside the groups the entrance scales */
      expect(t.closest('g[data-col]')).toBeNull();
    }
    /* above a positive bar, 6 px from its top; under a negative one, its figures' top 6 px below its bottom */
    const pos = upright(pathNums(c, 0, 'a')), neg = upright(pathNums(c, 2, 'a'));
    expect(num(label(c, 0, 'a'), 'y')).toBeCloseTo(pos.top - 6, 5);
    expect(num(label(c, 2, 'a'), 'y')).toBeCloseTo(neg.bottom + 6 + 9, 5);
    /* zero: on the positive side of the zero line */
    expect(num(label(c, 2, 'b'), 'y')).toBeCloseTo(num(c.querySelector('[data-axis]'), 'y1') - 6, 5);
  });
  it('the default format is the tooltip\'s (it rounds)', async () => {
    const { container: c } = await mount({ valueLabels: true, data: [{ m: 'A', a: 12345.678, b: 1 }] });
    expect(label(c, 0, 'a')!.textContent).toBe('12.3K');
  });
  it('the scale leaves a label\'s line past the bars\' reach: the tallest bar ends 20 px short of the plot\'s top', async () => {
    const one = [{ key: 'a', label: 'A' }];
    /* 100 is a tick: without labels the bar reaches the plot's top (10 px) */
    const d = [{ m: 'A', a: 100 }, { m: 'B', a: 50 }];
    const off = (await mount({ data: d, series: one })).container;
    expect(upright(pathNums(off, 0, 'a')).top).toBeCloseTo(10, 5);
    cleanup();
    const on = (await mount({ data: d, series: one, valueLabels: true })).container;
    expect(upright(pathNums(on, 0, 'a')).top).toBeGreaterThanOrEqual(10 + 14 + 6 - 0.5);
    expect(num(label(on, 0, 'a'), 'y') - 14).toBeGreaterThanOrEqual(10 - 0.5);
    /* the zero line and the gridlines are on the same scale: 0 at the bottom, 100 at the bar's top */
    expect(num(on.querySelector('[data-axis]'), 'y1')).toBeCloseTo(240 - 26, 5);
    expect(num(on.querySelector('g[data-grid="100"] line'), 'y1')).toBeCloseTo(upright(pathNums(on, 0, 'a')).top, 5);
  });
  it('stacked: none, and the scale is as without them', async () => {
    const off = (await mount({ stacked: true })).container.innerHTML;
    cleanup();
    const { container: c } = await mount({ stacked: true, valueLabels: true });
    expect(texts(c)).toHaveLength(0);
    expect(noProbe(c.innerHTML)).toBe(off);
  });
  it('a series hidden in the legend has none (once its labels have faded out)', async () => {
    const { container: c } = await mount({ valueLabels: true });
    fireEvent.click(c.querySelectorAll('.sg-chart__key')[1]);
    await finish();
    expect(texts(c).filter((t) => t.dataset.k === 'b')).toHaveLength(0);
    expect(texts(c).some((t) => t.dataset.k === 'a')).toBe(true);
  });
  it('non-finite values have none', async () => {
    const d = [{ m: 'A', a: NaN, b: 5 }, { m: 'B', a: Infinity, b: 6 }, { m: 'C', a: undefined, b: 7 }];
    const { container: c } = await mount({ valueLabels: true, data: d as any });
    expect(texts(c).map((t) => t.dataset.k)).toEqual(['b', 'b', 'b']);
  });
  it('all or nothing: when one cannot fit (bars too narrow for their numbers to sit side by side), there are none and the chart is as without them', async () => {
    const d = Array.from({ length: 24 }, (_, i) => ({ m: `c${i}`, a: 1000 + i * 37, b: 990 + i * 41 }));
    const off = (await mount({ data: d, yFormat: String })).container.innerHTML;
    cleanup();
    const { container: c } = await mount({ data: d, yFormat: String, valueLabels: true });
    expect(texts(c)).toHaveLength(0);
    expect(noProbe(c.innerHTML)).toBe(off);
  });
  it('all or nothing: one label too wide for its place takes the others with it', async () => {
    const d = [{ m: 'A', a: 30, b: 50 }, { m: 'B', a: 40, b: 20 }];
    const fits = (await mount({ data: d, valueLabels: true, yFormat: String })).container;
    expect(texts(fits)).toHaveLength(4);
    cleanup();
    const { container: c } = await mount({ data: d, valueLabels: true, yFormat: (v) => (v === 30 ? 'thirty, roughly' : String(v)) });
    expect(texts(c)).toHaveLength(0);
  });
  it('a wide label over empty neighbouring categories fits; two labels two categories apart that overlap do not', async () => {
    const one = [{ key: 'a', label: 'A' }];
    const at = (vs: (number | null)[]) => vs.map((a, i) => ({ m: `c${i}`, a }));
    /* five bands of about 88 px: 200 px labels (31 characters as estimated) reach past the bands either side (47 is no
       tick, so the axis's own labels stay short) */
    const long = (v: number) => (v === 47 ? 'x'.repeat(31) : String(v));
    const alone = (await mount({ data: at([null, null, 47, null, null]), series: one, valueLabels: true, yFormat: long })).container;
    expect(texts(alone)).toHaveLength(1);
    cleanup();
    /* in categories 1 and 3, as tall as each other: centres two bands (about 176 px) apart */
    const apart = (await mount({ data: at([null, 47, null, 47, null]), series: one, valueLabels: true, yFormat: long })).container;
    expect(texts(apart)).toHaveLength(0);
    cleanup();
    const one3 = (await mount({ data: at([null, 47, null, null, null]), series: one, valueLabels: true, yFormat: long })).container;
    expect(texts(one3)).toHaveLength(1);
  });
  it('a value at the largest number: no room in the scale\'s own units, so no labels (and nothing breaks)', async () => {
    const { container: c } = await mount({ valueLabels: true, series: [series[0]], data: [{ m: 'A', a: Number.MAX_VALUE }] });
    expect(texts(c)).toHaveLength(0);
    expect(c.querySelector('path[data-bar]')).not.toBeNull();
  });
  it('all or nothing: a height that leaves no room for a line', async () => {
    const { container: c } = await mount({ valueLabels: true, height: 50 });
    expect(texts(c)).toHaveLength(0);
  });
});

describe('BarChart valueLabels: horizontal', () => {
  const h = { orientation: 'horizontal' as const, valueLabels: true, yFormat: yf };
  it('past the bar\'s end: towards the inline end for a positive value, the inline start for a negative one', async () => {
    W = 400;
    const { container: c } = await mount(h);
    expect(texts(c).map((t) => t.textContent).sort()).toEqual(['-25 u', '-60 u', '0 u', '120 u', '30 u', '40 u', '80 u']);
    const p = label(c, 0, 'a')!, n = label(c, 2, 'a')!, z = label(c, 2, 'b')!;
    expect(p.getAttribute('text-anchor')).toBe('start');
    expect(num(p, 'x')).toBeCloseTo(across(pathNums(c, 0, 'a'))[1] + 6, 5);
    expect(n.getAttribute('text-anchor')).toBe('end');
    expect(num(n, 'x')).toBeCloseTo(across(pathNums(c, 2, 'a'))[0] - 6, 5);
    /* zero: on the positive side of the zero line */
    expect(z.getAttribute('text-anchor')).toBe('start');
    expect(num(z, 'x')).toBeCloseTo(num(c.querySelector('[data-axis]'), 'x1') + 6, 5);
    /* across the bar's middle (48 px rows for two series: the first bar 6 px + 1 px down, 16 px thick) */
    expect(num(p, 'y')).toBeCloseTo(6 + 1 + 8, 5);
    expect(p.getAttribute('dy')).toBe('0.35em');
    /* the scale leaves the widest label of each sign and its gap: nothing crosses the plot's edge (estimated widths) */
    const est = (t: string) => t.length * 6.5;
    for (const t of texts(c)) {
      const x = num(t, 'x'), w = est(t.textContent!);
      if (t.getAttribute('text-anchor') === 'start') expect(x + w).toBeLessThanOrEqual(400 + 0.5);
      else expect(x - w).toBeGreaterThanOrEqual(-0.5);
    }
  });
  it('right to left: mirrored, the anchor turned round with it (the text itself laid out left to right)', async () => {
    W = 400;
    const r = render(<div dir="rtl"><BarChart {...base} {...h} /></div>);
    await act(async () => {}); await act(async () => {}); await act(async () => {});
    const c = r.container, p = label(c, 0, 'a')!, n = label(c, 2, 'a')!;
    expect(p.getAttribute('text-anchor')).toBe('end');
    expect(n.getAttribute('text-anchor')).toBe('start');
    expect(p.getAttribute('direction')).toBe('ltr');
    expect(num(p, 'x')).toBeCloseTo(across(pathNums(c, 0, 'a'))[0] - 6, 5);
    expect(num(n, 'x')).toBeCloseTo(across(pathNums(c, 2, 'a'))[1] + 6, 5);
  });
  it('the value axis\'s labels are picked where they are painted, on the scale the labels leave, both ways round', async () => {
    W = 100;
    for (const dir of ['ltr', 'rtl']) {
      const r = render(<div dir={dir}><BarChart {...base} series={[series[0]]} data={[{ m: 'A', a: -3 }, { m: 'B', a: 1 }]} orientation="horizontal" valueLabels yFormat={(v) => `${v}u`} /></div>);
      await act(async () => {}); await act(async () => {}); await act(async () => {});
      expect(texts(r.container)).toHaveLength(2);
      /* each tick's label as painted (estimated widths, 4 px either side): those drawn do not overlap, and each left
         out would overlap one drawn */
      const span = (g: Element) => { const t = g.querySelector('text')!, w = (`${g.getAttribute('data-grid')}u`).length * 6.5, x = num(t, 'x'); return [x - w / 2 - 4, x + w / 2 + 4]; };
      const ticks = [...r.container.querySelectorAll('g[data-grid]')];
      const on = ticks.filter((g) => g.querySelector('text')!.textContent), off = ticks.filter((g) => !g.querySelector('text')!.textContent);
      const meets = (a: number[], b: number[]) => a[0] < b[1] && b[0] < a[1];
      on.forEach((g, i) => on.forEach((o, j) => { if (i !== j) expect(meets(span(g), span(o)), `${dir}: ${g.getAttribute('data-grid')} and ${o.getAttribute('data-grid')}`).toBe(false); }));
      for (const g of off) expect(on.some((o) => meets(span(g), span(o))), `${dir}: ${g.getAttribute('data-grid')} left out`).toBe(true);
      expect(on.length).toBeGreaterThanOrEqual(2);
      cleanup();
    }
  });
  it('stacked: none', async () => {
    const { container: c } = await mount({ ...h, stacked: true });
    expect(texts(c)).toHaveLength(0);
  });
  it('a series hidden in the legend, and gaps, have none', async () => {
    const { container: c } = await mount(h);
    expect(label(c, 3, 'a')).toBeNull();
    fireEvent.click(c.querySelectorAll('.sg-chart__key')[0]);
    await finish();
    expect(texts(c).filter((t) => t.dataset.k === 'a')).toHaveLength(0);
    expect(texts(c).length).toBeGreaterThan(0);
  });
  it('all or nothing: a given height too low for a label in each series\' place, and a plot too narrow for them', async () => {
    const low = (await mount({ ...h, height: 4 * 24 + 26 })).container;
    expect(texts(low)).toHaveLength(0);
    cleanup();
    W = 60;
    const narrow = (await mount(h)).container;
    expect(texts(narrow)).toHaveLength(0);
  });
});

describe('BarChart valueLabels: a move is drawn in its own frames (#85)', () => {
  const chart = (v: number[], p: Partial<BarChartProps> = {}): ReactElement => (
    <BarChart aria-label="b" x="m" series={series} valueLabels yFormat={String} data={v.map((n, i) => ({ m: `c${i}`, a: n, b: n / 2 + 1 }))} {...p} />
  );
  for (const orientation of ['vertical', 'horizontal'] as const) {
    it(`${orientation}: each frame moves the labels with their bars, without a render, and ends as drawn from scratch`, async () => {
      const at = (c: HTMLElement) => texts(c).map((e) => `${e.dataset.i}|${e.dataset.k}|${e.dataset.old ?? ''}|${e.getAttribute('x')}|${e.getAttribute('y')}|${e.getAttribute('opacity')}|${e.textContent}`).join(';');
      const ref = render(chart([40, 10, 30, 20], { orientation }));
      await act(async () => {}); act(() => { settle(); });
      const end = at(ref.container); ref.unmount();
      frames.length = 0;
      const { container, rerender } = render(chart([10, 40, 20, 30], { orientation }));
      await act(async () => {}); act(() => { settle(); });
      act(() => { rerender(chart([40, 10, 30, 20], { orientation })); });
      /* the text is the new value's at once (no counting) */
      expect(label(container, 0, 'a')!.textContent).toBe('40');
      const asked = vi.spyOn(console, 'error').mockImplementation(() => {});
      let prev = at(container), n = 0;
      while (frames.length && n < 300) {
        step(); n++;
        if (!frames.length) break;
        expect(asked, `frame ${n} asked React to render`).not.toHaveBeenCalled();
        const now = at(container);
        if (n <= 3) expect(now, `frame ${n}`).not.toBe(prev);
        prev = now;
      }
      expect(n).toBeGreaterThan(5);
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      asked.mockRestore();
      expect(at(container)).toBe(end);
    });
  }
  it('a value that changes sign: its old label fades out as the bar closes, the new one fades in on the other side', async () => {
    const { container: c, rerender } = render(chart([40, 10]));
    await act(async () => {}); act(() => { settle(); });
    act(() => { rerender(chart([-40, 10])); });
    const old = () => c.querySelector<SVGTextElement>('text[data-val][data-i="0"][data-k="a"][data-old]');
    const now = () => label(c, 0, 'a')!;
    expect(old()!.textContent).toBe('40');
    expect(now().textContent).toBe('-40');
    let sawOld = false, sawNew = false;
    for (let n = 0; n < 300 && frames.length; n++) {
      step();
      if (!frames.length || !old()) break;
      const oo = +(old()!.getAttribute('opacity') ?? 1), no = +(now().getAttribute('opacity') ?? 1), zero = num(c.querySelector('[data-axis]'), 'y1');
      /* the old one stays above the zero line, the new one below it; never both fully shown */
      expect(num(old(), 'y')).toBeLessThan(zero);
      expect(num(now(), 'y')).toBeGreaterThan(zero - 0.01);
      expect(oo + no).toBeLessThanOrEqual(1.001);
      if (oo > 0 && oo < 1) sawOld = true;
      if (no > 0 && no < 1) sawNew = true;
    }
    expect(sawOld && sawNew).toBe(true);
    await act(async () => { settle(); await new Promise((r) => setTimeout(r, 0)); });
    expect(old()).toBeNull();
    expect(now().getAttribute('opacity')).toBeNull();
  });
  /* the bar's sign as drawn (its box against the zero line), and the opacity of a label (none mounted: 0) */
  const sign = (c: HTMLElement) => { const d = c.querySelector('path[data-bar][data-i="0"][data-k="a"]')?.getAttribute('d'); if (!d) return 0; const b = upright(d), z = num(c.querySelector('[data-axis]'), 'y1'); return b.top < z - 0.01 ? 1 : b.bottom > z + 0.01 ? -1 : 0; };
  const op = (el: Element | null) => (el ? +(el.getAttribute('opacity') ?? 1) : 0);
  const oldOf = (c: HTMLElement) => c.querySelector<SVGTextElement>('text[data-val][data-i="0"][data-k="a"][data-old]');
  for (const [from, to] of [[100, -1], [1, -100], [4e307, -4e307]] as const) {
    it(`${from} → ${to}: no label shows on the side its bar is not on, in any frame`, async () => {
      const one = { series: [series[0]] };
      const { container: c, rerender } = render(chart([from, 5], one));
      await act(async () => {}); act(() => { settle(); });
      expect(op(label(c, 0, 'a'))).toBe(1);
      act(() => { rerender(chart([to, 5], one)); });
      let n = 0, sawNeg = false;
      while (frames.length && n++ < 300) {
        step();
        const s = sign(c);
        if (s > 0) expect(op(label(c, 0, 'a')), `frame ${n}: the negative label over a positive bar`).toBe(0);
        if (s < 0) { sawNeg = true; expect(op(oldOf(c)), `frame ${n}: the positive label beside a negative bar`).toBe(0); }
      }
      expect(sawNeg).toBe(true);
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(oldOf(c)).toBeNull();
      expect(op(label(c, 0, 'a'))).toBe(1);
    });
  }
  it('a move interrupted: the leaving label keeps the number it showed and carries on from its opacity', async () => {
    const { container: c, rerender } = render(chart([40, 5]));
    await act(async () => {}); act(() => { settle(); });
    act(() => { rerender(chart([-40, 5])); });
    /* a quarter of the way: the bar half closed, the old label half faded */
    while (frames.length && op(oldOf(c)) > 0.6) step();
    const before = op(oldOf(c));
    expect(before).toBeGreaterThan(0.2);
    act(() => { rerender(chart([-60, 5])); });
    expect(oldOf(c)!.textContent).toBe('40');
    expect(Math.abs(op(oldOf(c)) - before)).toBeLessThan(0.05);
    expect(label(c, 0, 'a')!.textContent).toBe('-60');
    step();
    expect(oldOf(c)!.textContent).toBe('40');
    expect(Math.abs(op(oldOf(c)) - before)).toBeLessThan(0.1);
    await act(async () => { settle(); await new Promise((r) => setTimeout(r, 0)); });
    expect(oldOf(c)).toBeNull();
    /* and one that was rising when it turned: the label it leaves reads the value it showed, not a sampled height */
    act(() => { rerender(chart([10, 5])); });
    await act(async () => { settle(); await new Promise((r) => setTimeout(r, 0)); });
    act(() => { rerender(chart([40, 5])); });
    step(); step(); step();
    act(() => { rerender(chart([-40, 5])); });
    for (let i = 0; i < 300 && frames.length; i++) { step(); const o = oldOf(c); if (o) expect(o.textContent).toBe('40'); }
  });
  for (const orientation of ['vertical', 'horizontal'] as const) {
    it(`${orientation}: turning the option on and off moves the scale and fades the labels, without a jump`, async () => {
      const d = (on: boolean) => <BarChart aria-label="b" x="m" series={[series[0]]} yFormat={String} orientation={orientation} valueLabels={on} data={[{ m: 'A', a: 100 }, { m: 'B', a: 50 }]} />;
      const { container: c, rerender } = render(d(false));
      await act(async () => {}); act(() => { settle(); });
      const bar = () => pathNums(c, 0, 'a'), atOff = bar();
      act(() => { rerender(d(true)); });
      step(); step();
      expect(texts(c)).toHaveLength(2);
      const mid = texts(c).map(op);
      expect(mid.every((o) => o > 0 && o < 1)).toBe(true);
      expect(bar()).not.toBe(atOff);
      await act(async () => { settle(); await new Promise((r) => setTimeout(r, 0)); });
      const atOn = bar();
      expect(atOn).not.toBe(atOff);
      act(() => { rerender(d(false)); });
      step(); step();
      expect(texts(c).map(op).every((o) => o > 0 && o < 1)).toBe(true);
      expect(bar()).not.toBe(atOn);
      expect(bar()).not.toBe(atOff);
      await act(async () => { settle(); await new Promise((r) => setTimeout(r, 0)); });
      expect(texts(c)).toHaveLength(0);
      expect(bar()).toBe(atOff);
    });
  }
  it('left out, a move does no label work: no value labels are looked for', async () => {
    const seen: string[] = [];
    const qsa = Element.prototype.querySelectorAll;
    vi.spyOn(Element.prototype, 'querySelectorAll').mockImplementation(function (this: Element, sel: string) { seen.push(sel); return qsa.call(this, sel); } as any);
    for (const orientation of ['vertical', 'horizontal'] as const) {
      const { rerender } = render(chart([40, 10], { orientation, valueLabels: false }));
      await act(async () => {}); act(() => { settle(); });
      act(() => { rerender(chart([10, -40], { orientation, valueLabels: false })); });
      await act(async () => { settle(); await new Promise((r) => setTimeout(r, 0)); });
      cleanup();
    }
    expect(seen.some((q) => /data-val|data-vi|data-probe/.test(q))).toBe(false);
  });
  it('switching to stacked fades the labels out with the move, then lets them go', async () => {
    const { container: c, rerender } = render(chart([40, 10]));
    await act(async () => {}); act(() => { settle(); });
    expect(texts(c)).toHaveLength(4);
    act(() => { rerender(chart([40, 10], { stacked: true })); });
    step(); step(); step();
    const o = texts(c).map((e) => +(e.getAttribute('opacity') ?? 1));
    expect(o.length).toBe(4);
    expect(o.every((v) => v > 0 && v < 1)).toBe(true);
    await act(async () => { settle(); await new Promise((r) => setTimeout(r, 0)); });
    expect(texts(c)).toHaveLength(0);
  });
});

describe('BarChart valueLabels: entrance and font', () => {
  it('labels that first fit just after the chart is drawn still come in on the bars\' schedule, on their own wrapper', async () => {
    const calls: { el: Element; frames: Keyframe[]; o: any }[] = [];
    const orig = Element.prototype.animate;
    (Element.prototype as any).animate = function (this: Element, f: Keyframe[], o: any) { calls.push({ el: this, frames: f, o }); return { finished: Promise.resolve(), cancel() {}, finish() {} }; };
    try {
      /* too low for them at first, then a height they fit in */
      const { container: c, rerender } = render(<BarChart {...base} valueLabels height={50} />);
      await act(async () => {}); await act(async () => {});
      expect(texts(c)).toHaveLength(0);
      act(() => { rerender(<BarChart {...base} valueLabels height={240} yFormat={(v) => `${v}%`} />); });
      await act(async () => { settle(); await new Promise((r) => setTimeout(r, 0)); });
      expect(texts(c).length).toBeGreaterThan(0);
      const fades = calls.filter((k) => (k.el as HTMLElement).dataset?.vi !== undefined);
      expect(fades.length).toBe(new Set(texts(c).map((t) => t.dataset.i)).size);
      for (const f of fades) { expect(f.frames[0].opacity).toBe(0); expect(f.o.delay).toBeGreaterThan(0); }
      /* the painter's own elements are never animated */
      expect(calls.some((k) => k.el.matches('text[data-val]'))).toBe(false);
    } finally { (Element.prototype as any).animate = orig; }
  });
  it('measures the labels in their own font, read from a probe, also when no category has a label', async () => {
    const calls: [string, string][] = [];
    class Ctx { font = ''; letterSpacing = '0px'; measureText(t: string) { calls.push([`${this.font}|${this.letterSpacing}`, t]); return { width: t.length * 6.5 } as TextMetrics; } }
    (globalThis as any).CanvasRenderingContext2D = Ctx; (document.defaultView as any).CanvasRenderingContext2D = Ctx;
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function () { return new Ctx() as any; } as any;
    const css = document.head.appendChild(document.createElement('style'));
    try {
      /* a fresh module: the canvas found missing by the tests above is remembered per document */
      vi.resetModules();
      const { BarChart } = await import('../src');
      css.textContent = '.sg-chart__value { font-family: ValueFace; letter-spacing: 2px }';
      const r = render(<BarChart {...base} valueLabels yFormat={(v) => `${v}%`} xFormat={() => ''} />);
      await act(async () => {}); await act(async () => {});
      expect(texts(r.container).length).toBeGreaterThan(0);
      expect(calls.some(([f, t]) => /ValueFace\|2px$/.test(f) && t === '000%')).toBe(true);
    } finally {
      css.remove();
      HTMLCanvasElement.prototype.getContext = orig;
      delete (globalThis as any).CanvasRenderingContext2D; delete (document.defaultView as any).CanvasRenderingContext2D;
    }
  });
});

describe('BarChart valueLabels: second review (#381)', () => {
  const one = [series[0]];
  const chart = (a: number | null, p: Partial<BarChartProps> = {}): ReactElement => (
    <BarChart aria-label="b" x="m" series={one} valueLabels yFormat={String} data={[{ m: 'A', a }, { m: 'B', a: 5 }]} {...p} />
  );
  const op = (el: Element | null) => (el ? +(el.getAttribute('opacity') ?? 1) : 0);
  const zeroY = (c: HTMLElement) => num(c.querySelector('[data-axis]'), 'y1');
  /* the labels of the first bar that show (opacity above 0): their text and side of the zero line */
  const showing = (c: HTMLElement) => texts(c).filter((t) => t.dataset.i === '0' && op(t) > 0).map((t) => ({ text: t.textContent, up: num(t, 'y') < zeroY(c), o: op(t) }));
  const start = async (a: number) => { const r = render(chart(a)); await act(async () => {}); act(() => { settle(); }); return r; };
  for (const [name, next] of [
    ['its value becomes a gap', chart(null)],
    ['a formatter whose text no longer fits', chart(-40, { yFormat: (v) => (v === -40 ? 'minus forty, give or take a few' : String(v)) })],
  ] as const) {
    it(`a fading label keeps its own text when ${name} mid-move`, async () => {
      const { container: c, rerender } = await start(40);
      act(() => { rerender(chart(-40)); });
      /* until the bar is near +20: the 40 above it half faded */
      while (frames.length && (showing(c).find((l) => l.up)?.o ?? 0) > 0.55) step();
      const before = showing(c).find((l) => l.up)!;
      expect(before.text).toBe('40');
      act(() => { rerender(next); });
      for (let n = 0; n < 300 && frames.length; n++) {
        for (const l of showing(c)) if (l.up) expect(l.text, `frame ${n}`).toBe('40');
        step();
      }
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(texts(c).filter((t) => t.dataset.i === '0')).toHaveLength(0);
    });
  }
  it('a label of 0 still fading when its move is turned carries on from where it was (0 → −100, then −200)', async () => {
    const { container: c, rerender } = await start(0);
    act(() => { rerender(chart(-100)); });
    step(); step(); step(); step();
    const z = () => texts(c).find((t) => t.dataset.i === '0' && t.textContent === '0') ?? null;
    const before = op(z());
    expect(before).toBeGreaterThan(0.1);
    expect(before).toBeLessThan(1);
    act(() => { rerender(chart(-200)); });
    expect(Math.abs(op(z()) - before)).toBeLessThan(0.05);
    let last = op(z());
    for (let n = 0; n < 300 && frames.length && z(); n++) { step(); const o = op(z()); expect(o).toBeLessThanOrEqual(last + 1e-6); last = o; }
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(z()).toBeNull();
    expect(label(c, 0, 'a')!.textContent).toBe('-200');
  });
  it('turned on its way to 0 (−40 → 0, then 20): the 0 fades on from where it was at the zero line and is gone when the bar crosses; the 20 waits for it', async () => {
    const { container: c, rerender } = await start(-40);
    act(() => { rerender(chart(0)); });
    const z = () => texts(c).find((t) => t.dataset.i === '0' && t.textContent === '0') ?? null;
    while (frames.length && op(z()) < 0.4) step();
    const before = op(z());
    act(() => { rerender(chart(20)); });
    expect(Math.abs(op(z()) - before)).toBeLessThan(0.05);
    const twenty = () => texts(c).find((t) => t.dataset.i === '0' && t.textContent === '20') ?? null;
    const box = () => upright(pathNums(c, 0, 'a'));
    let pos = 0;
    for (let n = 0; n < 300 && frames.length; n++) {
      const b = box(), Z = zeroY(c);
      if (b.bottom > Z + 0.01) expect(op(twenty()), `frame ${n}`).toBe(0);
      /* the 0, while it shows, stands at the zero line, never on the bar's end once the bar is above it */
      if (op(z()) > 0) expect(num(z(), 'y'), `frame ${n}`).toBeCloseTo(Z - 6, 3);
      if (b.top < Z - 0.5) { pos++; expect(op(z()), `frame ${n}`).toBe(0); }
      if (op(twenty()) > 0) expect(num(twenty(), 'y'), `frame ${n}`).toBeCloseTo(b.top - 6, 3);
      step();
    }
    expect(pos).toBeGreaterThan(3);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(op(twenty())).toBe(1);
    expect(z()).toBeNull();
  });
  it('horizontal, −40 → 0, then 20: the 0 stays at the zero line and is gone when the bar crosses', async () => {
    const h = (a: number) => chart(a, { orientation: 'horizontal' });
    const { container: c, rerender } = render(h(-40));
    await act(async () => {}); await act(async () => {}); act(() => { settle(); });
    act(() => { rerender(h(0)); });
    const z = () => texts(c).find((t) => t.dataset.i === '0' && t.textContent === '0') ?? null;
    while (frames.length && op(z()) < 0.4) step();
    act(() => { rerender(h(20)); });
    const zx = () => num(c.querySelector('[data-axis]'), 'x1');
    let pos = 0;
    for (let n = 0; n < 300 && frames.length; n++) {
      const [l, r] = across(pathNums(c, 0, 'a'));
      if (op(z()) > 0) expect(num(z(), 'x'), `frame ${n}`).toBeCloseTo(zx() + 6, 3);
      if (r > zx() + 0.5 && l >= zx() - 0.5) { pos++; expect(op(z()), `frame ${n}`).toBe(0); }
      step();
    }
    expect(pos).toBeGreaterThan(3);
  });
  it('turned on its way to 0 by another bar\'s change (−40 → 0, still 0): the 0 showing carries on, no second one', async () => {
    const two = (b: number) => <BarChart aria-label="b" x="m" series={one} valueLabels yFormat={String} data={[{ m: 'A', a: 0 }, { m: 'B', a: b }]} />;
    const { container: c, rerender } = await start(-40);
    act(() => { rerender(two(5)); });
    const zs = () => texts(c).filter((t) => t.dataset.i === '0' && t.textContent === '0');
    while (frames.length && op(zs()[0] ?? null) < 0.4) step();
    const before = op(zs()[0]);
    act(() => { rerender(two(30)); });
    let last = before;
    for (let n = 0; n < 300 && frames.length; n++) {
      expect(zs(), `frame ${n}`).toHaveLength(1);
      const o = op(zs()[0]);
      expect(o, `frame ${n}`).toBeGreaterThanOrEqual(last - 1e-6);
      last = o;
      step();
    }
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(zs()).toHaveLength(1);
    expect(op(zs()[0])).toBe(1);
  });
  it('a formatter that writes nothing for a value: the settled chart writes nothing, not the text before', async () => {
    const two = (f: (v: number) => string) => <BarChart aria-label="b" x="m" series={one} valueLabels yFormat={f} data={[{ m: 'A', a: 37 }, { m: 'B', a: 100 }]} />;
    const { container: c, rerender } = render(two(String));
    await act(async () => {}); await act(async () => {}); act(() => { settle(); });
    expect(label(c, 0, 'a')!.textContent).toBe('37');
    act(() => { rerender(two((v) => (v === 37 ? '' : String(v)))); });
    await act(async () => {});
    expect(frames).toHaveLength(0);
    expect(label(c, 0, 'a')!.textContent).toBe('');
    expect(label(c, 1, 'a')!.textContent).toBe('100');
  });
  it('many bars turned mid-move: every label is drawn by an element of its own', async () => {
    const many = (f: (i: number) => number) => <BarChart aria-label="b" x="m" series={series} valueLabels yFormat={String} data={Array.from({ length: 12 }, (_, i) => ({ m: `c${i}`, a: f(i), b: -f(i) }))} />;
    W = 1600;
    const { container: c, rerender } = render(many((i) => i + 1));
    await act(async () => {}); await act(async () => {}); act(() => { settle(); });
    act(() => { rerender(many((i) => -(i + 1))); });
    for (let n = 0; n < 8; n++) step();
    act(() => { rerender(many((i) => i + 2)); });
    for (let n = 0; n < 8; n++) step();
    const ns = texts(c).map((t) => t.dataset.n);
    expect(ns.length).toBeGreaterThan(24);
    expect(new Set(ns).size).toBe(ns.length);
  });
  for (const [w, vs] of [[60, [-20, 6]], [100, [-12, 1]]] as const) {
    it(`horizontal, ${w} px wide, ${vs.join(' and ')}: the ticks are chosen with their own room for the labels, and every one is labelled`, async () => {
      W = w;
      const r = render(<BarChart aria-label="h" x="m" series={one} orientation="horizontal" valueLabels yFormat={String} data={vs.map((a, i) => ({ m: `c${i}`, a }))} />);
      await act(async () => {}); await act(async () => {}); await act(async () => {});
      expect(texts(r.container)).toHaveLength(2);
      const ticks = [...r.container.querySelectorAll('g[data-grid]')];
      expect(ticks.length).toBeGreaterThanOrEqual(2);
      for (const g of ticks) expect(g.querySelector('text')!.textContent, `tick ${g.getAttribute('data-grid')}`).not.toBe('');
      const span = (g: Element) => { const t = g.querySelector('text')!, wd = t.textContent!.length * 6.5, x = num(t, 'x'); return [x - wd / 2, x + wd / 2]; };
      for (let i = 1; i < ticks.length; i++) expect(span(ticks[i])[0] - span(ticks[i - 1])[1]).toBeGreaterThanOrEqual(8 - 0.01);
    });
  }
  describe('reduced motion: changes drawn at once leave no label behind', () => {
    const rm = (el: ReactElement) => <div data-sg-reduce-motion="true">{el}</div>;
    const two = (p: Partial<BarChartProps>) => rm(<BarChart {...base} valueLabels yFormat={(v) => `${v}%`} {...p} />);
    for (const [name, p] of [['the option turned off', { valueLabels: false }], ['stacked', { stacked: true }], ['fit lost', { height: 50 }]] as const) {
      it(name, async () => {
        const { container: c, rerender } = render(two({}));
        await act(async () => {}); await act(async () => {});
        expect(texts(c).length).toBeGreaterThan(0);
        act(() => { rerender(two(p)); });
        await act(async () => {});
        expect(frames).toHaveLength(0);
        expect(texts(c)).toHaveLength(0);
        expect(c.querySelector('g[data-vals]')).toBeNull();
      });
    }
  });
  it('before the width is known, a move asks nothing of React (the probe is never taken for the drawing)', async () => {
    class Never { observe() {} unobserve() {} disconnect() {} }
    (globalThis as any).ResizeObserver = Never;
    const { container: c, rerender } = render(chart(40));
    await act(async () => {});
    expect(c.querySelector('svg[data-sg-probe]')).not.toBeNull();
    expect(c.querySelectorAll('svg:not([data-sg-probe])')).toHaveLength(0);
    act(() => { rerender(chart(-40)); });
    const asked = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (let n = 0; n < 300 && frames.length; n++) {
      step();
      if (frames.length) expect(asked, `frame ${n} asked React to render`).not.toHaveBeenCalled();
    }
    asked.mockRestore();
  });
  it('reduced motion: labels first shown during the chart\'s fade are in the group it runs on, with the bars', async () => {
    const calls: { el: Element; f: Keyframe[] }[] = [];
    const orig = Element.prototype.animate;
    (Element.prototype as any).animate = function (this: Element, f: Keyframe[]) { calls.push({ el: this, f }); return { finished: Promise.resolve(), cancel() {}, finish() {} }; };
    let clock = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    try {
      const rm = (h: number) => <div data-sg-reduce-motion="true"><BarChart {...base} valueLabels height={h} yFormat={(v) => `${v}%`} /></div>;
      const { container: c, rerender } = render(rm(50));
      await act(async () => {}); await act(async () => {});
      expect(texts(c)).toHaveLength(0);
      clock += 70;   /* half-way through the chart's 140 ms fade */
      act(() => { rerender(rm(240)); });
      await act(async () => {});
      expect(texts(c).length).toBeGreaterThan(0);
      /* one fade, on the group holding the bars and, once they mount, the labels; none of the labels' own */
      const fades = calls.filter((k) => k.f[0]?.opacity !== undefined);
      expect(fades).toHaveLength(1);
      expect(fades[0].el.contains(c.querySelector('g[data-col]'))).toBe(true);
      for (const t of texts(c)) expect(fades[0].el.contains(t)).toBe(true);
      expect(calls.filter((k) => (k.el as HTMLElement).dataset?.vi !== undefined)).toHaveLength(0);
      expect(c.querySelector('[data-axis]')!.closest('g')).toBeNull();
    } finally { (Element.prototype as any).animate = orig; }
  });
});

describe('BarChart valueLabels: fourth review (#381)', () => {
  const one = [series[0]];
  for (const orientation of ['vertical', 'horizontal'] as const) {
    it(`${orientation}: a label written as nothing takes no room and meets nothing (37 → '', 38 → a long text beside it)`, async () => {
      W = 240;
      const f = (v: number) => (v === 37 ? '' : v === 38 ? '38 units sold this month' : String(v));
      const d = orientation === 'vertical' ? [{ m: 'A', a: 10 }, { m: 'B', a: 38 }, { m: 'C', a: 37 }] : [{ m: 'A', a: 37 }, { m: 'B', a: 38 }];
      const r = render(<BarChart aria-label="b" x="m" series={one} orientation={orientation} valueLabels yFormat={f} data={d} />);
      await act(async () => {}); await act(async () => {}); await act(async () => {});
      const ts = texts(r.container).map((t) => t.textContent);
      expect(ts).toContain('');
      expect(ts).toContain('38 units sold this month');
      if (orientation === 'horizontal') {
        /* the scale leaves room past 37's bar for nothing: no more than for the 38 */
        const ends = texts(r.container).map((t) => num(t, 'x'));
        expect(Math.max(...ends)).toBeLessThan(240);
      }
    });
  }
  it('drawn larger (.sg-chart__value at 24 px): the line and figures\' height grow with it, for room, fit and placement', async () => {
    const css = document.head.appendChild(document.createElement('style'));
    try {
      css.textContent = '.sg-chart__value { font-size: 24px }';
      const r = render(<BarChart aria-label="b" x="m" series={one} valueLabels yFormat={String} data={[{ m: 'A', a: -40 }, { m: 'B', a: 30 }]} />);
      await act(async () => {}); await act(async () => {}); await act(async () => {});
      const neg = label(r.container, 0, 'a')!, b = upright(pathNums(r.container, 0, 'a'));
      /* under a bar hanging below zero: 6 px, then the figures' height, 9 px at 12 px, 18 at 24 */
      expect(num(neg, 'y')).toBeCloseTo(b.bottom + 6 + 18, 3);
      /* across a row, two series' places of 18 px take a 14 px line, not a 28 px one */
      const h = (p: Partial<BarChartProps> = {}) => <BarChart {...base} orientation="horizontal" valueLabels yFormat={String} data={[{ m: 'Jan', a: 12, b: 8 }]} {...p} />;
      const big = render(h());
      await act(async () => {}); await act(async () => {}); await act(async () => {});
      expect(texts(big.container)).toHaveLength(0);
      css.textContent = '';
      const small = render(h());
      await act(async () => {}); await act(async () => {}); await act(async () => {});
      expect(texts(small.container)).toHaveLength(2);
    } finally { css.remove(); }
  });
  it('drawn larger: the scale leaves room for the taller line above the highest bar', async () => {
    const css = document.head.appendChild(document.createElement('style'));
    try {
      const c = () => <BarChart aria-label="b" x="m" series={one} valueLabels yFormat={String} height={160} data={[{ m: 'A', a: 100 }, { m: 'B', a: 50 }]} />;
      const top = async () => { const r = render(c()); await act(async () => {}); await act(async () => {}); await act(async () => {}); const l = label(r.container, 0, 'a')!; const y = num(l, 'y'); r.unmount(); return y; };
      const y12 = await top();
      css.textContent = '.sg-chart__value { font-size: 24px }';
      const y24 = await top();
      /* the label's line top stays inside the plot: 14 px above the baseline at 12 px, 28 at 24 */
      expect(y24 - 28).toBeGreaterThanOrEqual(y12 - 14 - 0.5);
    } finally { css.remove(); }
  });
});
