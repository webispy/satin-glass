/* #733: the charts' items of the second whole-library review. What a browser has to lay out (right-to-left labels, a scaled
   box, a node scrolled away) is in tests/e2e/spec/charts-review.spec.mjs. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { BarChart, BarMeter, DonutChart, IntervalPlot, Meter, ScatterChart, SequenceChart, SpanChart, TransitionGraph, meterTone } from '../src';

let RO: unknown;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: 480 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
const frames: FrameRequestCallback[] = [];
let clock = 0;
const settle = () => { for (let i = 0; i < 400 && frames.length; i++) act(() => { clock += 16; for (const cb of frames.splice(0)) cb(clock); }); expect(frames).toHaveLength(0); };
beforeEach(() => {
  RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO;
  frames.length = 0; clock = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { (globalThis as any).ResizeObserver = RO; cleanup(); vi.restoreAllMocks(); });
const mount = async (ui: ReactElement) => { const r = render(ui); await act(async () => {}); await act(async () => {}); settle(); return r; };
const names = (c: HTMLElement) => [...c.querySelectorAll<SVGTextElement>('text[data-name]')];
const shownNames = (c: HTMLElement) => names(c).filter((n) => n.getAttribute('display') !== 'none');

it('ScatterChart: a group far off the scale, shown again with its points named: the move ends (R-341)', async () => {
  const data = [{ n: 'a', g: 'A', x: 0, y: 0 }, { n: 'b', g: 'A', x: 1, y: 1 }, ...['B1', 'B2', 'B3'].map((n) => ({ n, g: 'B', x: 0, y: 1e18 }))];
  const { container: c } = await mount(<ScatterChart aria-label="s" data={data} x="x" y="y" pointLabel="n" group="g" groups={[{ key: 'A', label: 'A' }, { key: 'B', label: 'B' }]} highlight={['B1', 'B2', 'B3']} />);
  const key = () => [...c.querySelectorAll<HTMLButtonElement>('.sg-chart__key')].find((b) => b.textContent === 'B')!;
  act(() => { fireEvent.click(key()); }); settle();
  expect(names(c)).toHaveLength(0);
  act(() => { fireEvent.click(key()); }); settle();
  expect(shownNames(c)).toHaveLength(3);
});

it('ScatterChart: hundreds of names at one point: those with a free line in the plot are drawn, none past it (R-379)', async () => {
  const data = Array.from({ length: 400 }, (_, i) => ({ n: `p${100 + i}`, x: 5, y: 5 }));
  const { container: c } = await mount(<ScatterChart aria-label="s" data={data} x="x" y="y" pointLabel="n" highlight={data.map((d) => d.n)} height={240} />);
  expect(names(c)).toHaveLength(400);
  const ys = shownNames(c).map((n) => +n.getAttribute('y')!);
  expect(ys.length).toBeGreaterThan(3); expect(ys.length).toBeLessThan(40);
  expect(Math.max(...ys)).toBeLessThanOrEqual(240);
});

it('ScatterChart: a narrow log range has ticks, each read apart; a wide one keeps its own (R-344)', async () => {
  const ticks = (c: HTMLElement) => [...c.querySelectorAll('g[data-grid^="x"]')].map((g) => g.textContent);
  const at = (a: number, b: number) => <ScatterChart aria-label="s" data={[{ n: 'a', x: a, y: 1 }, { n: 'b', x: b, y: 2 }]} x="x" y="y" pointLabel="n" xScale="log" locale="en-US" />;
  for (const [a, b] of [[11, 12], [11.01, 11.02], [3, 4.4], [1.1e6, 1.2e6]]) {
    const { container: c, unmount } = await mount(at(a, b)), t = ticks(c);
    expect(t.length, `${a}`).toBeGreaterThan(1); expect(new Set(t).size, t.join()).toBe(t.length);
    unmount();
  }
  /* one too wide for ticks has none, not a heap of them at its end */
  { const { container: c, unmount } = await mount(at(1, 1e50)); expect(ticks(c)).toEqual([]); unmount(); }
  expect(ticks((await mount(at(1, 100))).container)).toEqual(['1', '2', '5', '10', '20', '50', '100']);
});

it('ScatterChart: the keys say the group, as the tooltip does (R-431)', async () => {
  const { container: c } = await mount(<ScatterChart aria-label="s" data={[{ n: 'Same', g: 'e', x: 1, y: 1 }, { n: 'Same', g: 'w', x: 1, y: 1 }]} x="x" y="y" pointLabel="n" group="g" groups={[{ key: 'e', label: 'East' }, { key: 'w', label: 'West' }]} />);
  const plot = c.querySelector<HTMLElement>('.sg-chart__plot')!, said = () => c.querySelector('[aria-live]')!.textContent;
  fireEvent.keyDown(plot, { key: 'Home' }); const first = said();
  fireEvent.keyDown(plot, { key: 'ArrowRight' });
  expect([first, said()]).toEqual([expect.stringContaining('Same, East:'), expect.stringContaining('Same, West:')]);
});

it('ranges wider than the largest number: Meter, BarMeter, IntervalPlot and meterTone (R-421)', () => {
  const m = 1e308;
  const { container: c } = render(<><Meter label="m" min={-m} max={m} value={0} locale="en-US" /><BarMeter min={-m} max={m} value={0} /><IntervalPlot min={-m} max={m} value={0} /><BarMeter min={-m} max={m} value={m} /></>);
  expect(c.querySelector('[role="meter"]')!.getAttribute('aria-valuetext')).toBe('50%');
  expect([...c.querySelectorAll<HTMLElement>('.sg-barmeter__fill')].map((e) => e.style.width)).toEqual(['50%', '100%']);
  expect(c.querySelector<HTMLElement>('.sg-interval__dot')!.style.left).toBe('50%');
  expect(meterTone(1.7e308, 1.5e308, 1.79e308, 1.6e308, 1.65e308)).toBe('warning');
});

it('DonutChart: a total past the largest number still shares out, and has none to show (R-422)', () => {
  const { container: c } = render(<DonutChart aria-label="d" locale="en-US" data={[{ label: 'a', value: 1e308 }, { label: 'b', value: 1e308 }]} />);
  expect([...c.querySelectorAll('.sg-donut__pct')].map((e) => e.textContent)).toEqual(['50%', '50%']);
  expect([...c.querySelectorAll('.sg-donut__slice')].every((p) => p.getAttribute('d'))).toBe(true);
  expect(c.querySelector('.sg-donut__value')!.textContent).toBe('—');
});

it('BarChart: the value labels\' entrance counts the bars once, not once a label (R-435)', async () => {
  const query = vi.spyOn(Element.prototype, 'querySelectorAll');
  await mount(<BarChart aria-label="b" orientation="horizontal" valueLabels data={Array.from({ length: 60 }, (_, i) => ({ m: `m${i}`, v: i + 1 }))} x="m" series={[{ key: 'v', label: 'V' }]} />);
  expect(query.mock.calls.filter(([q]) => q === '.sg-chart__bar').length).toBeLessThan(75);   /* one a row as it rises, and a few */
});

const lane = [{ id: 'l', label: 'Lane' }];
it('SpanChart: times that are no dates are read as a dash, on the server too (R-343)', async () => {
  const ui = <SpanChart aria-label="s" time="clock" timeZone="UTC" locale="en-US" lanes={lane} items={[{ id: 'a', laneId: 'l', label: 'Far', startedAt: 9e15, endedAt: 9e15 + 1000 }]} />;
  expect(renderToString(ui)).toContain('—');
  const { container: c } = await mount(ui);
  expect(c.querySelector('tbody tr')!.textContent).toContain('—');
});

it('SpanChart: an empty id is an id like another, to Tab and to the arrow keys (R-362)', async () => {
  const items = [{ id: '', laneId: 'l', label: 'One', startedAt: 0, endedAt: 1000 }];
  const a = await mount(<SpanChart aria-label="s" lanes={lane} items={items} selectable />);
  expect(a.container.querySelector<HTMLButtonElement>('button[data-id]')!.tabIndex).toBe(0);
  a.unmount();
  const { container: c } = await mount(<SpanChart aria-label="s" lanes={lane} items={items} />);
  fireEvent.keyDown(c.querySelector('.sg-spanchart__plot')!, { key: 'ArrowRight' });
  expect(c.querySelector('[aria-live]')!.textContent).toContain('One');
});

it('SpanChart: the focus of a bar that goes moves to the nearest, an empty id among them (R-362)', async () => {
  const it2 = (id: string, startedAt: number) => ({ id, laneId: 'l', label: `L${id}`, startedAt, endedAt: startedAt + 1000 });
  const chart = (items: ReturnType<typeof it2>[]) => <SpanChart aria-label="s" lanes={lane} items={items} selectable domain={[0, 9000]} />;
  for (const [goes, stays] of [['x', ''], ['', 'x']]) {
    const { container: c, rerender, unmount } = await mount(chart([it2(goes, 0), it2(stays, 3000)]));
    const bar = (id: string) => [...c.querySelectorAll<HTMLButtonElement>('button[data-id]')].find((b) => b.dataset.id === id)!;
    act(() => bar(goes).focus());
    rerender(chart([it2(stays, 3000)])); await act(async () => {}); settle();
    expect((document.activeElement as HTMLElement).dataset.id, `"${goes}" goes`).toBe(stays);
    unmount();
  }
});

it('SpanChart: a skipped or unknown item just outside the domain is not in the drawing, one on its edge is (R-423)', async () => {
  const at = (startedAt: number) => ({ id: `t${startedAt}`, laneId: 'l', label: `t${startedAt}`, startedAt, status: 'skipped' as const });
  const { container: c } = await mount(<SpanChart aria-label="s" lanes={lane} selectable domain={[1000, 1001000]} items={[at(999), at(1000), at(1001000), at(1001001)]} />);
  expect([...c.querySelectorAll<HTMLElement>('button[data-id]')].map((b) => b.dataset.id)).toEqual(['t1000', 't1001000']);
});

it('SpanChart: with no lanes, the items are still in the table (R-430)', async () => {
  const { container: c } = await mount(<SpanChart aria-label="s" lanes={[]} items={[{ id: 'a', laneId: 'gone', label: 'Kept', startedAt: 0, endedAt: 1 }]} />);
  expect(c.querySelector('.sg-spanchart__empty')).not.toBeNull();
  expect(c.querySelector('table')!.textContent).toContain('Kept');
  expect((await mount(<SpanChart aria-label="s" lanes={[]} items={[]} />)).container.querySelector('table')).toBeNull();
});

it('TransitionGraph: a self edge nothing shows is said to be not drawn (R-420); dir="auto" is the browser\'s answer (R-434)', () => {
  const g = (edges: { from: string; to: string; value?: number; state?: 'unused' }[]) => { const { container: c, unmount } = render(<TransitionGraph aria-label="g" locale="en-US" nodes={[{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }]} edges={edges} />); const t = [...c.querySelectorAll('table')].map((x) => x.textContent).join(' '); unmount(); return t; };
  expect(g([{ from: 'A', to: 'A' }, { from: 'A', to: 'B' }])).toMatch(/not drawn/i);
  expect(g([{ from: 'A', to: 'A', value: 2 }])).not.toMatch(/not drawn/i);
  expect(g([{ from: 'A', to: 'A', state: 'unused' }])).not.toMatch(/not drawn/i);
  const real = window.getComputedStyle;
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, p) => { const s = real(el, p); return new Proxy(s, { get: (t, k) => (k === 'direction' ? 'rtl' : typeof (t as any)[k] === 'function' ? (t as any)[k].bind(t) : (t as any)[k]) }); });
  const x = (dir: string) => { const { container: c, unmount } = render(<div dir={dir}><TransitionGraph aria-label="g" nodes={[{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }]} edges={[]} /></div>); const v = [...c.querySelectorAll<HTMLElement>('.sg-transitiongraph__node')].map((n) => +n.style.getPropertyValue('--_x')); unmount(); return v[0] < v[1]; };
  expect([x('ltr'), x('auto')]).toEqual([true, false]);
});

it('SequenceChart: the message read stays read as messages come before it, for as long as its own row is in sight (R-360)', async () => {
  const msg = (id: string) => ({ id, from: 'a', to: 'b', label: id });
  const chart = (ids: string[]) => <SequenceChart aria-label="q" maxHeight={200} lifelines={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} messages={ids.map(msg)} />;
  /* a row 32 px high for each message, the box scrolled by `top` */
  let top = 0;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const rows = [...document.querySelectorAll('.sg-sequencechart__item')], i = rows.indexOf(this);
    return i >= 0 ? new DOMRect(10, 60 + i * 32 - top, 100, 30) : new DOMRect(0, 0, 400, 200);
  });
  const { container: c, rerender } = await mount(chart(['x', 'y']));
  const plot = c.querySelector<HTMLElement>('[role="img"]')!, active = () => c.querySelector('.is-active, [data-active]')?.textContent ?? null;
  fireEvent.keyDown(plot, { key: 'Home' });
  expect(active()).toContain('x');
  /* picked while out of sight (a smooth scroll on its way there): it stays */
  top = 900; fireEvent.keyDown(plot, { key: 'End' }); expect(active()).toContain('y');
  top = 0; act(() => { fireEvent.scroll(document.querySelector('.sg-sequencechart__scroller')!); }); fireEvent.keyDown(plot, { key: 'Home' });
  top = 320; rerender(chart([...Array.from({ length: 10 }, (_, i) => `n${i}`), 'x', 'y']));
  const scroller = [...c.querySelectorAll('*')].find((e) => /scroll/.test(e.className?.toString() ?? ''))!;
  act(() => { fireEvent.scroll(scroller); });
  expect(active()).toContain('x');
  top = 0; act(() => { fireEvent.scroll(scroller); });
  expect(active()).toBeNull();
});
