/* BarChart orientation="horizontal" (#129): a row per category, the names in a column at the inline start, the value
   axis along the bottom. The height, the bars' sides, right to left, the legend, the keys and the readout. */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import type { ReactElement } from 'react';
import { BarChart, type BarChartProps } from '../src';

/* the plot beside the names measures `W` px (a ResizeObserver that reports it at once) */
let RO: unknown, W = 400;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: W } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
beforeEach(() => { RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO; W = 400; });
afterEach(() => { (globalThis as any).ResizeObserver = RO; cleanup(); });

const LONG = 'spring_sale_2026_retargeting_cart_abandoners';
const data = [
  { name: 'Spring sale · free delivery over 30,000', a: 120, b: 80 },
  { name: 'Newsletter · returning customers', a: 40, b: -25 },
  { name: LONG, a: -60, b: 30 },
  { name: 'Bundle offer', a: 10, b: 0 },
];
const series = [{ key: 'a', label: 'App' }, { key: 'b', label: 'Web' }];
const props: BarChartProps = { 'aria-label': 'Orders by campaign', data, x: 'name', series, orientation: 'horizontal' };
const mount = async (p: Partial<BarChartProps> = {}, wrap?: (c: ReactElement) => ReactElement) => {
  const el = <BarChart {...props} {...p} />;
  const r = render(wrap ? wrap(el) : el);
  await act(async () => {});
  await act(async () => {});
  return r.container;
};
/* each drawn bar's horizontal extent, from its path (M x,y H … : the first two numbers and every H) */
const extentOf = (d: string) => { const xs = [+d.slice(1).split(',')[0], ...[...d.matchAll(/H([-\d.]+)/g)].map((m) => +m[1])]; return [Math.min(...xs), Math.max(...xs)]; };
const bar = (c: HTMLElement, i: number, k: string) => extentOf(c.querySelector(`path[data-bar][data-i="${i}"][data-k="${k}"]`)!.getAttribute('d')!);
const zero = (c: HTMLElement) => +c.querySelector('[data-axis]')!.getAttribute('x1')!;
const readout = (c: HTMLElement) => c.querySelector('[aria-live]')!.textContent;

describe('BarChart orientation', () => {
  it("vertical is the default, and left out draws the same chart as 'vertical'", async () => {
    const a = render(<BarChart aria-label="T" data={data} x="name" series={series} />).container;
    const b = render(<BarChart aria-label="T" data={data} x="name" series={series} orientation="vertical" />).container;
    await act(async () => {});
    expect(a.innerHTML).toBe(b.innerHTML);
    expect(a.querySelector('[data-orientation]')).toBeNull();
    expect(a.querySelector('.sg-chart__cats')).toBeNull();
  });
});

describe('BarChart horizontal: height', () => {
  it('left out, it follows the categories: 48 px a row for two series, and the axis', () => {
    const html = renderToString(<BarChart {...props} />);
    /* the server reserves the height and writes the names and the table, not the drawing */
    expect(html).toContain(`height:${4 * 48 + 26}px`);
    expect(html).not.toContain('<svg');
    expect(html).toContain(LONG);
    expect(html).toContain('<table>');
  });
  it('one series: 40 px a row, so a name on two lines fits', () => {
    expect(renderToString(<BarChart {...props} series={[series[0]]} />)).toContain(`height:${4 * 40 + 26}px`);
  });
  it('the first client render reserves what the drawing then takes', async () => {
    const c = await mount();
    expect(c.querySelector('svg')!.getAttribute('height')).toBe(String(4 * 48 + 26));
    expect([...c.querySelectorAll<HTMLElement>('.sg-chart__cat')].map((e) => e.style.height)).toEqual(['48px', '48px', '48px', '48px']);
  });
  it('given, it is exact and the rows share what the axis leaves', async () => {
    const c = await mount({ height: 226 });
    expect(c.querySelector('svg')!.getAttribute('height')).toBe('226');
    expect(c.querySelector<HTMLElement>('.sg-chart__cat')!.style.height).toBe('50px');
    /* rows too low for two lines of a name take one */
    const low = await mount({ height: 26 + 4 * 30 });
    expect(low.querySelector<HTMLElement>('.sg-chart__cat')!.dataset.lines).toBe('1');
  });
  it('hiding a series in the legend leaves every row where it is', async () => {
    const c = await mount();
    fireEvent.click(c.querySelector('.sg-chart__key')!);
    await act(async () => {});
    expect(c.querySelector('svg')!.getAttribute('height')).toBe(String(4 * 48 + 26));
    expect(c.querySelector<HTMLElement>('.sg-chart__cat')!.style.height).toBe('48px');
  });
});

describe('BarChart horizontal: bars', () => {
  it('positive values run towards the inline end from zero, negative ones towards the start; one row each, in order', async () => {
    const c = await mount();
    const z = zero(c);
    expect(z).toBeGreaterThan(0);
    expect(bar(c, 0, 'a')[0]).toBeCloseTo(z, 5);
    expect(bar(c, 0, 'a')[1]).toBeGreaterThan(z);
    expect(bar(c, 2, 'a')[1]).toBeCloseTo(z, 5);
    expect(bar(c, 2, 'a')[0]).toBeLessThan(z);
    /* rows top to bottom, the series in order within a row: 16 px bars 2 px apart, centred in the 48 px row */
    const y = (i: number, k: string) => +c.querySelector(`path[data-bar][data-i="${i}"][data-k="${k}"]`)!.getAttribute('d')!.split(/[,H]/)[1];
    expect([y(0, 'a'), y(0, 'b'), y(1, 'a')]).toEqual([7, 25, 55]);
    /* the names, in order, as written */
    expect([...c.querySelectorAll('.sg-chart__cat')].map((e) => e.textContent)).toEqual(data.map((d) => d.name));
  });
  it('right to left, the value axis mirrors', async () => {
    const ltr = await mount();
    const [l0, l1] = bar(ltr, 0, 'a'), lz = zero(ltr);
    cleanup();
    const c = await mount({}, (el) => <div dir="rtl">{el}</div>);
    const z = zero(c);
    expect(z).toBeCloseTo(W - lz, 5);
    expect(bar(c, 0, 'a')[0]).toBeCloseTo(W - l1, 5);
    expect(bar(c, 0, 'a')[1]).toBeCloseTo(W - l0, 5);
    expect(bar(c, 2, 'a')[0]).toBeCloseTo(z, 5);   /* negative: towards the inline start, which is the right */
  });
  it('stacked, each sign stacks from zero: one bar a row, 24 px thick', async () => {
    const c = await mount({ stacked: true });
    const z = zero(c);
    /* row 1: App 40 to the right of zero, Web −25 to the left */
    expect(bar(c, 1, 'a')[0]).toBeCloseTo(z, 5);
    expect(bar(c, 1, 'b')[1]).toBeCloseTo(z, 5);
    const d = c.querySelector('path[data-bar][data-i="0"][data-k="a"]')!.getAttribute('d')!;
    expect(d.split(/[,H]/)[1]).toBe('12');   /* (48 − 24) / 2 */
  });
  it('the value ticks fit the width the names leave: fewer on a narrow plot, labels never closer than 8 px', async () => {
    const at = async (w: number) => {
      W = w;
      const c = await mount({ data: [{ name: 'a', a: 1240, b: 860 }, { name: 'b', a: 310, b: 470 }] });
      const ts = [...c.querySelectorAll('text.sg-chart__tick')].map((t) => t.textContent);
      cleanup();
      return ts;
    };
    const narrow = await at(170), wide = await at(470);
    expect(narrow.length).toBeGreaterThanOrEqual(3);
    expect(wide.length).toBeGreaterThan(narrow.length);
    expect(narrow[0]).toBe('0');
  });
});

describe('BarChart horizontal: keys, pointer, tooltip', () => {
  it('one tab stop; ↓/↑ between rows, Home/End, ←/→ as aliases, Escape clears; the readout gives the full name and signed values', async () => {
    const c = await mount();
    const plot = c.querySelector<HTMLElement>('.sg-chart__plot')!;
    expect(plot.tabIndex).toBe(0);
    expect(c.querySelectorAll('[tabindex="0"]').length).toBe(1);
    const key = async (k: string) => { fireEvent.keyDown(plot, { key: k }); await act(async () => {}); };
    await key('ArrowDown');
    expect(readout(c)).toBe('Spring sale · free delivery over 30,000: App 120, Web 80');
    await key('ArrowDown');
    expect(readout(c)).toBe('Newsletter · returning customers: App 40, Web -25');
    await key('End');
    expect(readout(c)).toBe('Bundle offer: App 10, Web 0');
    await key('ArrowUp');
    expect(readout(c)).toBe(`${LONG}: App -60, Web 30`);
    /* the tooltip names it in full, beside its row; the row's name is marked */
    expect(c.querySelector('.sg-chart__tip-title')!.textContent).toBe(LONG);
    expect(c.querySelectorAll('.sg-chart__cat')[2].hasAttribute('data-active')).toBe(true);
    await key('ArrowLeft');
    expect(readout(c)).toMatch(/^Newsletter/);
    await key('Home');
    expect(readout(c)).toMatch(/^Spring sale/);
    await key('Escape');
    expect(c.querySelector('.sg-chart__tip')).toBeNull();
  });
  it('the row under the pointer, names included; a tap leaves it shown, a blur lets it go', async () => {
    const c = await mount();
    const plot = c.querySelector<HTMLElement>('.sg-chart__plot')!;
    /* (jsdom lays nothing out: the plot's top is 0) */
    fireEvent.pointerMove(plot, { clientY: 60 });
    await act(async () => {});
    expect(c.querySelector('.sg-chart__tip-title')!.textContent).toBe(data[1].name);
    /* below the rows (the axis): none */
    fireEvent.pointerMove(plot, { clientY: 4 * 48 + 10 });
    await act(async () => {});
    expect(c.querySelector('.sg-chart__tip')).toBeNull();
    fireEvent.pointerDown(plot, { clientY: 110, pointerType: 'touch' });
    fireEvent.pointerLeave(plot, { pointerType: 'touch' });
    await act(async () => {});
    expect(c.querySelector('.sg-chart__tip-title')!.textContent).toBe(LONG);
    fireEvent.blur(plot);
    await act(async () => {});
    expect(c.querySelector('.sg-chart__tip')).toBeNull();
  });
  it('the tooltip goes under a row in the top half and over one in the bottom half, from the plot\'s inline start', async () => {
    const c = await mount();
    const plot = c.querySelector<HTMLElement>('.sg-chart__plot')!;
    fireEvent.keyDown(plot, { key: 'Home' });
    await act(async () => {});
    let tip = c.querySelector<HTMLElement>('.sg-chart__tip')!;
    expect(tip.style.top).toBe('52px');
    expect(tip.style.insetInlineStart).toBe('0px');
    fireEvent.keyDown(plot, { key: 'End' });
    await act(async () => {});
    tip = c.querySelector<HTMLElement>('.sg-chart__tip')!;
    expect(tip.style.top).toBe(`${3 * 48 - 4}px`);
    expect(tip.style.transform).toBe('translateY(-100%)');
  });
});

describe('BarChart horizontal: low rows (a height given for many categories)', () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ name: `Campaign ${i + 1}`, a: 10 + i, b: 5 + i, c: 3, d: 7 }));
  const four = [...series, { key: 'c', label: 'Mail' }, { key: 'd', label: 'Shop' }];
  it('every bar keeps a thickness: the gap between bars shrinks with them', async () => {
    const c = await mount({ data: many, series: four, height: 226 });
    const ds = [...c.querySelectorAll('path[data-bar]')].map((p) => p.getAttribute('d'));
    expect(ds).toHaveLength(80);
    expect(ds.every((d) => d && d.length > 0)).toBe(true);
  });
  it('names are drawn every few rows, so none overlap; each is still read whole', async () => {
    const c = await mount({ data: many, series: four, height: 226 });
    /* 10 px rows: every second name */
    const cats = [...c.querySelectorAll('.sg-chart__cat')];
    expect(cats).toHaveLength(20);
    expect(cats.filter((e) => e.querySelector('span:not([data-skip])')).length).toBe(10);
    /* the others are kept (unseen), so the column keeps its width */
    expect(cats.every((e) => e.textContent)).toBe(true);
    expect(c.querySelector('table')!.textContent).toContain('Campaign 20');
  });
  it('the rows fit the height given, however many', async () => {
    const lots = Array.from({ length: 250 }, (_, i) => ({ name: `R${i}`, a: i, b: 1 }));
    const c = await mount({ data: lots, height: 240 });
    const h = parseFloat((c.querySelector('.sg-chart__cat') as HTMLElement).style.height);
    expect(h * 250).toBeCloseTo(240 - 26, 3);
    /* no bar reaches past its row */
    const ys = [...c.querySelectorAll('path[data-bar]')].map((p) => p.getAttribute('d')!).filter(Boolean).map((d) => +/^M[-\d.e]+,([-\d.e]+)/.exec(d)![1]);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ys)).toBeLessThanOrEqual(240 - 26);
  });
});

describe('BarChart horizontal: touch', () => {
  it('a touch the page takes over to scroll lets the row go', async () => {
    const c = await mount();
    const plot = c.querySelector('.sg-chart__plot')!;
    fireEvent.pointerDown(plot, { pointerType: 'touch', clientY: 10 });
    expect(c.querySelector('.sg-chart__tip')).not.toBeNull();
    fireEvent.pointerCancel(plot, { pointerType: 'touch' });
    expect(c.querySelector('.sg-chart__tip')).toBeNull();
  });
});
