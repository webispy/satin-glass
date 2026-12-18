/* Hiding a series when the chart's series change (#604, R-042): the hidden keys were kept as pressed, whatever the
   chart was given next. A series hidden and then left alone stayed hidden with no legend to show it again (a blank
   plot); keys of series that had gone still counted against "at least one stays", so the new ones could not be
   hidden. Only the series the chart has now count; with fewer than two, with every one of them hidden, or without a
   legend, all show. The reader's choices are kept: one applies again when what suspended it is over. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import type { ReactElement } from 'react';
import { LineChart, BarChart, ScatterChart } from '../src';

/* the plot measures 480 px (a ResizeObserver that reports it at once) */
let RO: unknown;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: 480 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
/* animation frames run when a test steps them, 16 ms apart, on a clock of the test's own */
const frames: FrameRequestCallback[] = [];
let clock = 0;
const settle = () => { for (let i = 0; i < 400 && frames.length; i++) act(() => { clock += 16; for (const cb of frames.splice(0)) cb(clock); }); expect(frames).toHaveLength(0); };
beforeEach(() => {
  RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO;
  frames.length = 0; clock = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
});
afterEach(() => { (globalThis as any).ResizeObserver = RO; cleanup(); vi.restoreAllMocks(); });

const data = [
  { d: 'Mon', a: 4, b: 2, c: 7, e: 1 }, { d: 'Tue', a: 5, b: 3, c: 6, e: 2 }, { d: 'Wed', a: 3, b: 6, c: 8, e: 4 },
];
const S = (...keys: string[]) => keys.map((k) => ({ key: k, label: k.toUpperCase() }));
const mount = async (ui: ReactElement) => { const r = render(ui); await act(async () => {}); await act(async () => {}); settle(); return r; };
const keys = (c: HTMLElement) => [...c.querySelectorAll<HTMLButtonElement>('.sg-chart__key')];
const key = (c: HTMLElement, label: string) => keys(c).find((b) => b.textContent === label)!;
const press = (c: HTMLElement, label: string) => { act(() => { fireEvent.click(key(c, label)); }); settle(); };
/* the legend as it reads: each key and whether its series shows */
const legend = (c: HTMLElement) => Object.fromEntries(keys(c).map((b) => [b.textContent, b.getAttribute('aria-pressed') === 'true']));
/* the series a line chart draws */
const lines = (c: HTMLElement) => [...c.querySelectorAll<SVGGElement>('g[data-k]')].map((g) => g.dataset.k);
/* the bars a bar chart draws, at rest: the series of each */
const bars = (c: HTMLElement) => [...c.querySelectorAll<SVGPathElement>('path[data-bar]')].map((b) => b.dataset.k);

describe('LineChart: hidden series when the series change', () => {
  const chart = (k: string, more: object = {}) => <LineChart aria-label="Load" data={data} x="d" series={S(...k)} {...more} />;

  it('shows a hidden series that is left alone (no legend could show it again), and hides it again when the other is back', async () => {
    const { container: c, rerender } = await mount(chart('ab'));
    press(c, 'B');
    expect(lines(c)).toEqual(['a']);
    rerender(chart('b'));
    expect(keys(c)).toHaveLength(0);
    expect(lines(c)).toEqual(['b']);
    /* the choice was the reader's: it applies again, with its key there to undo it */
    rerender(chart('ab'));
    expect(legend(c)).toEqual({ A: true, B: false });
    expect(lines(c)).toEqual(['a']);
    press(c, 'B');
    expect(lines(c)).toEqual(['a', 'b']);
  });

  it('counts only the series it has: new series can be hidden after one of the old ones was', async () => {
    const { container: c, rerender } = await mount(chart('ab'));
    press(c, 'A');
    rerender(chart('ce'));
    expect(legend(c)).toEqual({ C: true, E: true });
    press(c, 'C');
    expect(legend(c)).toEqual({ C: false, E: true });
    expect(lines(c)).toEqual(['e']);
    /* at least one stays */
    press(c, 'E');
    expect(legend(c)).toEqual({ C: false, E: true });
  });

  it('shows all when every series it is left with was hidden, and each can then be hidden', async () => {
    const { container: c, rerender } = await mount(chart('abc'));
    press(c, 'A');
    press(c, 'B');
    expect(lines(c)).toEqual(['c']);
    rerender(chart('ab'));
    expect(legend(c)).toEqual({ A: true, B: true });
    expect(lines(c)).toEqual(['a', 'b']);
    /* with the third back, as the reader left them */
    rerender(chart('abc'));
    expect(legend(c)).toEqual({ A: false, B: false, C: true });
    /* a press while all show starts from what shows: A alone is hidden, and the last one stays */
    rerender(chart('ab'));
    press(c, 'A');
    expect(legend(c)).toEqual({ A: false, B: true });
    expect(lines(c)).toEqual(['b']);
    press(c, 'B');
    expect(legend(c)).toEqual({ A: false, B: true });
    rerender(chart('abc'));
    expect(legend(c)).toEqual({ A: false, B: true, C: true });
  });

  it('keeps a series hidden while it is away, with two or more left', async () => {
    const { container: c, rerender } = await mount(chart('abc'));
    press(c, 'C');
    rerender(chart('ab'));
    expect(legend(c)).toEqual({ A: true, B: true });
    /* one of the two left can be hidden: the one away does not count */
    press(c, 'A');
    expect(legend(c)).toEqual({ A: false, B: true });
    /* back with A still hidden: both choices stand */
    rerender(chart('abc'));
    expect(legend(c)).toEqual({ A: false, B: true, C: false });
    expect(lines(c)).toEqual(['b']);
    rerender(chart('ab'));
    press(c, 'A');
    rerender(chart('abc'));
    expect(legend(c)).toEqual({ A: true, B: true, C: false });
  });

  it('without a legend nothing is hidden (no key could show it again); the choice is back with the legend', async () => {
    const { container: c, rerender } = await mount(chart('ab'));
    press(c, 'B');
    expect(lines(c)).toEqual(['a']);
    rerender(chart('ab', { legend: false }));
    expect(keys(c)).toHaveLength(0);
    expect(lines(c)).toEqual(['a', 'b']);
    rerender(chart('ab'));
    expect(legend(c)).toEqual({ A: true, B: false });
    expect(lines(c)).toEqual(['a']);
  });

  it('a key may hold any character: two lists that join alike are still two', async () => {
    /* a and "b\0c" hidden with e showing; then the two of them alone, so both show; then [a, b, c], which joins as
       that list does with a NUL between: a is hidden again, as its choice says, not shown as in the list before */
    const withE = [{ key: 'a', label: 'A' }, { key: 'b\u0000c', label: 'BC' }, { key: 'e', label: 'E' }];
    const pair = withE.slice(0, 2), three = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }];
    const of = (series: typeof withE) => <LineChart aria-label="Load" data={data.map((d) => ({ ...d, 'b\u0000c': d.b }))} x="d" series={series} />;
    const { container: c, rerender } = await mount(of(withE));
    press(c, 'A'); press(c, 'BC');
    expect(legend(c)).toEqual({ A: false, BC: false, E: true });
    rerender(of(pair)); settle();
    expect(legend(c)).toEqual({ A: true, BC: true });
    rerender(of(three)); settle();
    expect(legend(c)).toEqual({ A: false, B: true, C: true });
  });

  it('a press that cannot hide (the last series showing) changes nothing, a choice kept for later included', async () => {
    const two = [{ key: 'a', label: 'A1' }, { key: 'a', label: 'A2' }];
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});   /* (React's warning for the shared key) */
    const { container: c, rerender } = await mount(chart('ab'));
    press(c, 'A');
    expect(legend(c)).toEqual({ A: false, B: true });
    /* both entries are a: hiding it would hide everything, so both show, and a press on either does nothing */
    rerender(<LineChart aria-label="Load" data={data} x="d" series={two} />); settle();
    expect(legend(c)).toEqual({ A1: true, A2: true });
    press(c, 'A1');
    expect(legend(c)).toEqual({ A1: true, A2: true });
    rerender(chart('ab')); settle();
    expect(legend(c)).toEqual({ A: false, B: true });
    spy.mockRestore();
  });

  it('a press that cannot hide leaves no choice behind either', async () => {
    const two = [{ key: 'a', label: 'A1' }, { key: 'a', label: 'A2' }];
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});   /* (React's warning for the shared key) */
    const { container: c, rerender } = await mount(<LineChart aria-label="Load" data={data} x="d" series={two} />);
    press(c, 'A1');
    expect(legend(c)).toEqual({ A1: true, A2: true });
    rerender(chart('ab')); settle();
    expect(legend(c)).toEqual({ A: true, B: true });
    spy.mockRestore();
  });

  it('series that share a key: the last one showing stays', async () => {
    const dup = [{ key: 'a', label: 'A1' }, { key: 'a', label: 'A2' }, { key: 'b', label: 'B' }];
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});   /* (React's warning for the shared key) */
    const { container: c } = await mount(<LineChart aria-label="Load" data={data} x="d" series={dup} />);
    press(c, 'B');
    expect(legend(c)).toEqual({ A1: true, A2: true, B: false });
    press(c, 'A1');
    expect(legend(c)).toEqual({ A1: true, A2: true, B: false });
    spy.mockRestore();
  });

  it('new series while a key\'s move is still running: it ends drawn as the new series from scratch', async () => {
    const { container: c, rerender } = await mount(chart('ab'));
    act(() => { fireEvent.click(key(c, 'B')); });
    expect(frames.length).toBeGreaterThan(0);
    rerender(chart('ce'));
    settle();
    expect(legend(c)).toEqual({ C: true, E: true });
    const end = c.querySelector('svg g[data-k]')!.parentElement!.innerHTML;
    /* and B's key, which has gone, does not count against hiding one of the new ones */
    press(c, 'C');
    expect(legend(c)).toEqual({ C: false, E: true });
    cleanup();
    const { container: fresh } = await mount(chart('ce'));
    expect(end).toBe(fresh.querySelector('svg g[data-k]')!.parentElement!.innerHTML);
  });

  it('the legend taken away while a key\'s move is still running: it ends with every series drawn', async () => {
    const { container: c, rerender } = await mount(chart('ab'));
    act(() => { fireEvent.click(key(c, 'B')); });
    expect(frames.length).toBeGreaterThan(0);
    rerender(chart('ab', { legend: false }));
    settle();
    expect(lines(c)).toEqual(['a', 'b']);
    const end = c.querySelector('svg g[data-k]')!.parentElement!.innerHTML;
    cleanup();
    const { container: fresh } = await mount(chart('ab', { legend: false }));
    expect(end).toBe(fresh.querySelector('svg g[data-k]')!.parentElement!.innerHTML);
  });

  it('hides and shows as before while the series stay', async () => {
    const { container: c } = await mount(chart('abc'));
    press(c, 'A');
    press(c, 'B');
    expect(legend(c)).toEqual({ A: false, B: false, C: true });
    press(c, 'C');   /* the last one stays */
    expect(legend(c)).toEqual({ A: false, B: false, C: true });
    press(c, 'A');
    expect(legend(c)).toEqual({ A: true, B: false, C: true });
    expect(lines(c)).toEqual(['a', 'c']);
  });
});

describe('BarChart and ScatterChart: the same rule (they share the hook)', () => {
  it('BarChart draws the bars of a hidden series that is left alone', async () => {
    const chart = (k: string) => <BarChart aria-label="Load" data={data} x="d" series={S(...k)} />;
    const { container: c, rerender } = await mount(chart('ab'));
    press(c, 'B');
    expect(bars(c)).toEqual(['a', 'a', 'a']);
    rerender(chart('b'));
    settle();
    expect(keys(c)).toHaveLength(0);
    expect(bars(c)).toEqual(['b', 'b', 'b']);
  });

  it('BarChart, horizontal: the same', async () => {
    const chart = (k: string) => <BarChart orientation="horizontal" aria-label="Load" data={data} x="d" series={S(...k)} />;
    const { container: c, rerender } = await mount(chart('ab'));
    press(c, 'B');
    expect(bars(c)).toEqual(['a', 'a', 'a']);
    rerender(chart('b'));
    settle();
    expect(keys(c)).toHaveLength(0);
    expect(bars(c)).toEqual(['b', 'b', 'b']);
  });

  const pts = [{ n: 'p', x: 1, y: 2, g: 'a' }, { n: 'q', x: 2, y: 3, g: 'b' }, { n: 'r', x: 3, y: 1, g: 'b' }, { n: 's', x: 4, y: 4, g: 'c' }];
  const scatter = (k: string, rows = pts, more: object = {}) => <ScatterChart aria-label="Cost" data={rows} x="x" y="y" pointLabel="n" group="g" groups={S(...k)} {...more} />;
  const points = (c: HTMLElement) => c.querySelectorAll('circle.sg-scatter__point').length;

  it('ScatterChart draws the points of a hidden group that is left alone', async () => {
    const only = (k: string) => pts.filter((p) => k.includes(p.g));
    const { container: c, rerender } = await mount(scatter('ab', only('ab')));
    press(c, 'B');
    expect(points(c)).toBe(1);
    rerender(scatter('b', only('b')));
    settle();
    expect(keys(c)).toHaveLength(0);
    expect(points(c)).toBe(2);
  });

  it('ScatterChart: a hidden group taken out of `groups` alone has no key left, so its points show, as from scratch', async () => {
    const { container: c, rerender } = await mount(scatter('abc'));
    press(c, 'B');
    expect(points(c)).toBe(2);
    rerender(scatter('ac'));
    settle();
    expect(legend(c)).toEqual({ A: true, C: true });
    expect(points(c)).toBe(4);
    const drawn = (el: HTMLElement) => [...el.querySelectorAll('circle.sg-scatter__point')].map((p) => p.outerHTML);
    const fresh = await mount(scatter('ac'));
    expect(drawn(c)).toEqual(drawn(fresh.container));
    fresh.unmount();
    /* and hidden again with its key back */
    rerender(scatter('abc'));
    settle();
    expect(legend(c)).toEqual({ A: true, B: false, C: true });
    expect(points(c)).toBe(2);
  });

  it('ScatterChart: new data that leaves only a hidden group\'s points keeps the choice, with its key there to undo it', async () => {
    const { container: c, rerender } = await mount(scatter('ab', pts.slice(0, 3)));
    press(c, 'B');
    rerender(scatter('ab', pts.slice(1, 3)));
    settle();
    expect(legend(c)).toEqual({ A: true, B: false });
    expect(points(c)).toBe(0);
    press(c, 'B');
    expect(points(c)).toBe(2);
  });

  it('ScatterChart: without its legend, or without `group`, nothing is hidden', async () => {
    const { container: c, rerender } = await mount(scatter('abc'));
    press(c, 'B');
    expect(points(c)).toBe(2);
    rerender(scatter('abc', pts, { legend: false }));
    settle();
    expect(keys(c)).toHaveLength(0);
    expect(points(c)).toBe(4);
    rerender(scatter('abc'));
    settle();
    expect(points(c)).toBe(2);
    rerender(scatter('abc', pts, { group: undefined }));
    settle();
    expect(keys(c)).toHaveLength(0);
    expect(points(c)).toBe(4);
  });
});
