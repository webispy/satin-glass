/* What tells a chart's series apart besides colour (#920): which line and which point each gets, and what of it a chart
   draws. Where the automatic lines show is the stylesheet's to say (tests/e2e/spec/chart-marks.spec.mjs) */
// components: LineChart, ScatterChart, BarChart
import { act, cleanup, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BarChart, LineChart, ScatterChart, type BarChartProps, type LinePattern, type PointShape } from '../src';
import { LINES, SHAPES, assign } from '../src/chart-marks';

let RO: unknown;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: 480 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
beforeEach(() => { RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO; });
afterEach(() => { (globalThis as any).ResizeObserver = RO; cleanup(); vi.restoreAllMocks(); });
const mount = async (ui: ReactElement) => { const r = render(ui); await act(async () => {}); await act(async () => {}); return r.container; };

const none = (n: number) => Array<undefined>(n).fill(undefined);
const values = (own: readonly (LinePattern | undefined)[], chart?: LinePattern) => assign(LINES, own, chart).map((m) => m.value);

describe('which one each series gets', () => {
  it('one of its own, in the order given', () => expect(assign(LINES, none(6), undefined)).toEqual(LINES.map((value) => ({ value, auto: true }))));
  it('the first for a single series, in every theme', () => expect(assign(SHAPES, none(1), undefined)).toEqual([{ value: 'circle', auto: false }]));
  it('its own before the chart\'s, and the chart\'s before an automatic one', () => {
    expect(values([undefined, 'dotted', undefined], 'solid')).toEqual(['solid', 'dotted', 'solid']);
    expect(assign(LINES, [undefined, 'dotted'], 'solid').some((m) => m.auto)).toBe(false);
  });
  it('the automatic ones keep clear of what was given while one is free', () => {
    expect(values([undefined, 'solid', undefined])).toEqual(['dashed', 'solid', 'dotted']);
    const five = values(['dashed', undefined, undefined, undefined, undefined, undefined]);
    expect(new Set(five).size).toBe(6);
  });
  it('from the seventh on, starts one further on, so a repeated colour has another line', () => {
    const v = values(none(36));
    for (let c = 0; c < 6; c++) expect(new Set([0, 1, 2, 3, 4, 5].map((k) => v[c + 6 * k])).size).toBe(6);
  });
  it('keeps a repeated colour, and the first six, apart when some are given', () => {
    const a = assign(SHAPES, [undefined, 'circle', ...none(5)], undefined).map((m) => m.value);
    expect(a[6]).not.toBe(a[0]); expect(new Set(a.slice(0, 6)).size).toBe(6);
    const b = values(['solid', ...none(5), 'dashed']);
    expect(new Set(b.slice(0, 6)).size).toBe(6);
  });
  it('takes a value it does not know as left out', () => expect(values(['wavy' as LinePattern, undefined], 'zigzag' as LinePattern)).toEqual(['solid', 'dashed']));
});

const data = [{ d: 'a', u: 1, v: 2, w: 3 }, { d: 'b', u: 2, v: 4, w: 1 }, { d: 'c', u: 3, v: null, w: 2 }, { d: 'e', u: 3, v: 5, w: 2 }];
const series = ['u', 'v', 'w'].map((key) => ({ key, label: key.toUpperCase() }));
const line = (c: HTMLElement) => [...c.querySelectorAll('.sg-chart__line')].map((e) => e.getAttribute('class')!.split(' ').slice(1).join(' '));
const keys = (c: HTMLElement) => [...c.querySelectorAll('.sg-chart__key')];

describe('LineChart', () => {
  it('marks automatic patterns as such, and the legend has both a square and the line', async () => {
    const c = await mount(<LineChart aria-label="l" data={data} x="d" series={series} />);
    expect(line(c)).toEqual(['', 'sg-chart__line--dashed sg-chart__line--auto', 'sg-chart__line--dotted sg-chart__line--auto']);
    for (const k of keys(c)) { expect(k.querySelector('.sg-chart__swatch--lined')).not.toBeNull(); expect(k.querySelector('.sg-chart__sample--always')).toBeNull(); expect(k.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true'); }
  });
  it('a pattern the app asked for is not automatic, and every key shows its line', async () => {
    const c = await mount(<LineChart aria-label="l" data={data} x="d" series={[series[0], { ...series[1], line: 'dashed' }]} />);
    expect(line(c)).toEqual(['', 'sg-chart__line--dashed']);
    for (const k of keys(c)) { expect(k.querySelector('.sg-chart__swatch')).toBeNull(); expect(k.querySelector('.sg-chart__sample--always')).not.toBeNull(); }
  });
  it('all alike, solid: no pattern anywhere, and squares in the legend', async () => {
    const c = await mount(<LineChart aria-label="l" line="solid" data={data} x="d" series={series} />);
    expect(line(c)).toEqual(['', '', '']);
    expect(c.querySelector('.sg-chart__sample')).toBeNull();
    expect(c.querySelector('.sg-chart__swatch--lined')).toBeNull();
  });
  it('a series keeps its line while another is hidden', async () => {
    const c = await mount(<LineChart aria-label="l" data={data} x="d" series={series} />);
    act(() => { (keys(c)[0] as HTMLButtonElement).click(); });
    expect(line(c)).toEqual(['sg-chart__line--dashed sg-chart__line--auto', 'sg-chart__line--dotted sg-chart__line--auto']);
  });
  it('draws a value alone between gaps as a dot beside its line', async () => {
    const c = await mount(<LineChart aria-label="l" data={data} x="d" series={series} />);
    expect([...c.querySelectorAll('.sg-chart__dots')].map((e) => e.getAttribute('d')!.match(/h0/g)!.length)).toEqual([1]);
  });
  it('is the same on the server', () => {
    const html = renderToString(<LineChart aria-label="l" data={data} x="d" series={series} />);
    expect(html).toContain('sg-chart__swatch--lined'); expect(html).toContain('sg-chart__line--dashed sg-chart__line--auto');
  });
});

describe('ScatterChart', () => {
  const pts = ['a', 'b', 'c', 'd', 'e', 'f', 'x'].map((g, i) => ({ n: g, x: i, y: i % 3, g }));
  const groups = ['a', 'b', 'c', 'd', 'e', 'f'].map((key) => ({ key, label: key.toUpperCase() }));
  const chart = (more: object = {}) => <ScatterChart aria-label="s" data={pts} x="x" y="y" pointLabel="n" group="g" groups={groups} {...more} />;
  const corners = (c: HTMLElement) => [...c.querySelectorAll('.sg-scatter__point')].map((e) => e.tagName === 'circle' ? 0 : e.getAttribute('d')!.split('L').length);
  it('a shape for each group, in every theme; a point of no group is a circle', async () => expect(corners(await mount(chart()))).toEqual([0, 4, 3, 4, 12, 3, 0]));
  it('all alike, and a group\'s own first', async () => {
    expect(corners(await mount(chart({ shape: 'circle' })))).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(corners(await mount(chart({ shape: 'triangle', groups: groups.map((g, i) => (i === 0 ? { ...g, shape: 'cross' as PointShape } : g)) })))).toEqual([12, 3, 3, 3, 3, 3, 3]);
  });
  it('the legend shows each group\'s point', async () => {
    const c = await mount(chart());
    expect(keys(c).map((k) => k.querySelector('.sg-chart__point')!.firstElementChild!.tagName)).toEqual(['circle', 'path', 'path', 'path', 'path', 'path']);
    expect(c.querySelector('.sg-chart__key .sg-chart__swatch')).toBeNull();
  });
});

describe('a value neither knows', () => {
  it('is said once in development, and left out', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const c = await mount(<LineChart aria-label="l" line={'wavy' as LinePattern} data={data} x="d" series={series} />);
    await mount(<ScatterChart aria-label="s" shape={'star' as PointShape} data={data} x="u" y="w" pointLabel="d" />);
    const said = warn.mock.calls.map((m) => String(m[0]));
    expect(said.filter((m) => m.includes('"wavy"'))).toHaveLength(1);
    expect(said.filter((m) => m.includes('"star"'))).toHaveLength(1);
    expect(line(c)[1]).toContain('dashed');
  });
  it('does not throw for one that is no text', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await mount(<LineChart aria-label="l" line={BigInt(1) as unknown as LinePattern} data={data} x="d" series={series} />);
    expect(warn.mock.calls.map((m) => String(m[0])).filter((m) => m.includes('of type bigint'))).toHaveLength(1);
  });
});

it('BarChart takes neither', () => {
  // @ts-expect-error bars have no line
  const a: BarChartProps = { 'aria-label': 'b', data: [], x: 'd', series: [], line: 'dashed' };
  // @ts-expect-error nor do its series
  const b: BarChartProps = { 'aria-label': 'b', data: [], x: 'd', series: [{ key: 'u', label: 'U', line: 'dashed' }] };
  expect([a, b, BarChart]).toHaveLength(3);
});
