/* SpanChart on a value axis (#35): ranges of numbers. The server's table, places and levels, points, the default and
   given domains, ticks and their fallback, numbers as written, parts, choosing (the app's own item handed back), bad
   and very large numbers, the words in Korean, and the change from one axis to the other. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { difference } from '../src/chart-format';
import { SpanChart, type SpanChartProps, type SpanValueChartProps, type SpanValueItem } from '../src';

let RO: unknown, W = 600;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: W } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
let warnSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => { RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO; W = 600; warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { (globalThis as any).ResizeObserver = RO; warnSpy.mockRestore(); cleanup(); });

const lanes = [{ id: 'one', label: 'Turn 1' }, { id: 'two', label: 'Turn 2' }];
const items: SpanValueItem[] = [
  { id: 'a', laneId: 'one', start: 0, end: 1200, label: 'System prompt' },
  { id: 'b', laneId: 'two', start: 1200, end: 6000, label: 'Tool result' },
];
const base: SpanValueChartProps = { axis: 'value', 'aria-label': 'Context window', lanes, items };
const settle = async () => { await act(async () => {}); await act(async () => {}); };
const el = (p: Partial<SpanValueChartProps>) => <div data-sg-reduce-motion="true"><SpanChart {...base} {...p} /></div>;
const mount = async (p: Partial<SpanValueChartProps> = {}) => { const r = render(el(p)); await settle(); return r.container; };
const body = (c: HTMLElement, id: string) => c.querySelector(`g[data-sid="${id}"] [data-part="body"]`)!.getAttribute('d')!;
const extent = (c: HTMLElement, id: string) => { const d = body(c, id), xs = [...[...d.matchAll(/[MH]([-\d.]+)/g)].map((m) => +m[1]), ...[...d.matchAll(/A[-\d.]+,[-\d.]+ [-\d.]+ [01] [01] ([-\d.]+)/g)].map((m) => +m[1])]; return [Math.min(...xs), Math.max(...xs)]; };
const topOf = (c: HTMLElement, id: string) => +body(c, id).match(/^M[-\d.]+,([-\d.]+)/)![1];
const ticks = (c: HTMLElement) => [...c.querySelectorAll('.sg-spanchart__axis g[data-t] text')].map((t) => t.textContent);
const rows = (c: ParentNode) => [...c.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent));
const heads = (c: ParentNode) => [...c.querySelectorAll('thead th')].map((t) => t.textContent);
const btn = (c: HTMLElement, id: string) => c.querySelector<HTMLButtonElement>(`button[data-id="${id}"]`)!;
const desc = (c: HTMLElement, id: string) => c.querySelector(`#${btn(c, id).getAttribute('aria-describedby')}`)!.textContent;

describe('SpanChart, a value axis: read and drawn', () => {
  it('the server writes the table: start, end and width in full, no status', () => {
    const div = document.createElement('div'); div.innerHTML = renderToString(<SpanChart {...base} />);
    expect(heads(div)).toEqual(['Lane', 'Start', 'End', 'Width']);
    expect(rows(div)).toEqual([['System prompt', 'Turn 1', '0', '1,200', '1,200'], ['Tool result', 'Turn 2', '1,200', '6,000', '4,800']]);
  });
  it('bars at their values over the least start to the greatest end, with nothing running', async () => {
    const c = await mount();
    expect(extent(c, 'a')).toEqual([0, 120]);
    expect(extent(c, 'b')).toEqual([120, 600]);
    expect(c.querySelector('.sg-spanchart__now, text[data-cap]')).toBeNull();
    expect(warnSpy).not.toHaveBeenCalled();
  });
  it('the axis is not drawn from zero when the items are not at it, and takes negative values', async () => {
    const c = await mount({ items: [{ id: 'a', laneId: 'one', start: -50, end: 0, label: 'a' }, { id: 'b', laneId: 'two', start: 25, end: 100, label: 'b' }] });
    expect(extent(c, 'a')).toEqual([0, 200]);
    expect(extent(c, 'b')).toEqual([300, 600]);
    expect(ticks(c)).toEqual(['−40', '−20', '0', '20', '40', '60', '80', '100']);
  });
  it('overlapping ranges stack, touching ones share a level, a point touching a range stacks', async () => {
    const c = await mount({ items: [
      { id: 'a', laneId: 'one', start: 0, end: 10, label: 'a' }, { id: 'b', laneId: 'one', start: 10, end: 20, label: 'b' },
      { id: 'c', laneId: 'one', start: 5, end: 12, label: 'c' }, { id: 'p', laneId: 'two', start: 20, end: 20, label: 'p' }, { id: 'q', laneId: 'two', start: 10, end: 20, label: 'q' },
    ] });
    expect(topOf(c, 'b')).toBe(topOf(c, 'a'));
    expect(topOf(c, 'c')).toBeGreaterThan(topOf(c, 'a'));
    expect(topOf(c, 'p')).not.toBe(topOf(c, 'q'));
  });
  it('one value only: one unit wide; so large a number that a unit is lost in it still has a scale', async () => {
    const c = await mount({ items: [{ id: 'a', laneId: 'one', start: 5, end: 5, label: 'a' }] });
    expect(extent(c, 'a')[0]).toBeLessThanOrEqual(0);
    const big = await mount({ items: [{ id: 'z', laneId: 'one', start: 1e16, end: 1e16, label: 'z' }] });
    expect(body(big, 'z')).not.toContain('NaN');
  });
  it('a given domain cuts what crosses it and leaves out what is outside, but not from the table', async () => {
    const c = await mount({ domain: [600, 1200], items: [...items, { id: 'far', laneId: 'one', start: 9000, end: 9500, label: 'far' }] });
    expect(extent(c, 'a')).toEqual([0, 600]);
    expect(c.querySelector('g[data-sid="far"]')).toBeNull();
    /* one that only touches the edge has no mark and no button; a point there has both */
    expect(c.querySelector('g[data-sid="b"]')).toBeNull();
    const e = await mount({ domain: [600, 1200], selectable: true, items: [...items, { id: 'p', laneId: 'one', start: 1200, end: 1200, label: 'p' }] });
    expect([...e.querySelectorAll('button[data-id]')].map((x) => x.getAttribute('data-id'))).toEqual(['a', 'p']);
    expect(rows(c)).toHaveLength(3);
  });
});

describe("SpanChart, a value axis: the domain's edge", () => {
  it('a range that starts just inside, its place rounded onto the edge, keeps its mark and button', async () => {
    const c = await mount({ domain: [-1, 1], selectable: true, items: [{ id: 'a', laneId: 'one', start: -1, end: 0, label: 'a' }, { id: 'b', laneId: 'two', start: 0.9999999999999999, end: 1.01, label: 'b' }] });
    expect([...c.querySelectorAll('button[data-id]')].map((x) => x.getAttribute('data-id'))).toEqual(['a', 'b']);
  });
  it('a range with less than a pixel inside, at either edge, shows 1 px there', async () => {
    const c = await mount({ domain: [-1, 1], selectable: true, items: [{ id: 'a', laneId: 'one', start: -2, end: -0.9999999999999999, label: 'a' }, { id: 'b', laneId: 'two', start: 0.9999999999999999, end: 2, label: 'b' }] });
    expect(extent(c, 'a')).toEqual([0, 1]);
    expect(extent(c, 'b')).toEqual([599, 600]);
    expect(c.querySelectorAll('button[data-id]')).toHaveLength(2);
  });
});

describe('SpanChart, a value axis: numbers', () => {
  it('ticks at round values inside the domain, compact from 10,000', async () => {
    const c = await mount({ items: [{ id: 'a', laneId: 'one', start: 1300, end: 21000, label: 'a' }] });
    expect(ticks(c)).toEqual(['2,500', '5,000', '7,500', '10K', '12.5K', '15K', '17.5K', '20K']);
  });
  it('no round value inside: the start alone, in full; none when it does not fit', async () => {
    W = 60;
    const one = [{ id: 'a', laneId: 'one', start: 10001.3, end: 10001.4, label: 'a' }];
    expect(ticks(await mount({ items: one, valueFormat: (v) => (Number.isInteger(v * 10) ? 'same' : 'other') }))).toEqual(['same']);
    expect(ticks(await mount({ items: one, valueFormat: () => 'far too long a label for so narrow a plot' }))).toHaveLength(0);
  });
  it('two close ends never read alike, and a width carries no trace of the subtraction (100 to 100.01 is 0.01)', async () => {
    const c = await mount({ items: [{ id: 'a', laneId: 'one', start: 10001, end: 10002, label: 'a' }, { id: 'b', laneId: 'two', start: 0.1, end: 0.3, label: 'b' }, { id: 'c', laneId: 'two', start: 0.00001, end: 0.00002, label: 'c' }] });
    expect(rows(c)[0].slice(2)).toEqual(['10,001', '10,002', '1']);
    expect(rows(c)[1].slice(2)).toEqual(['1E−5', '2E−5', '1E−5']);
    expect(rows(c)[2].slice(2)).toEqual(['0.1', '0.3', '0.2']);
  });
  it('large neighbours and small differences', async () => {
    const c = await mount({ items: [{ id: 'a', laneId: 'one', start: 1e15, end: 1e15 + 1, label: 'a' }, { id: 'b', laneId: 'two', start: 100, end: 100.01, label: 'b' }, { id: 'c', laneId: 'two', start: 1e-7, end: 3e-7, label: 'c' }] });
    expect(rows(c)[0].slice(2)).toEqual(['1E15', '1.000000000000001E15', '1']);
    expect(rows(c)[2].slice(2)).toEqual(['100', '100.01', '0.01']);
    expect(rows(c)[1].slice(2)).toEqual(['1E−7', '3E−7', '2E−7']);
  });
  it('valueFormat writes the ticks, ends, lengths and parts', async () => {
    const f = (v: number) => `$${v}`;
    const c = await mount({ valueFormat: f, selectable: true, kinds: [{ key: 'k', label: 'Cached' }], items: [{ id: 'a', laneId: 'one', start: 0, end: 100, label: 'a', parts: [{ start: 0, end: 40, kind: 'k' }] }] });
    expect(ticks(c)).toEqual(['$0', '$20', '$40', '$60', '$80', '$100']);
    expect(desc(c, 'a')).toBe('from $0 to $100, width $100, Parts: Cached: from $0 to $40, width $40');
    expect(rows(c)[0].slice(2)).toEqual(['$0', '$100', '$100', 'Cached: from $0 to $40, width $40']);
    expect(c.querySelectorAll('g[data-sid="a"] [data-seg]')).toHaveLength(2);
  });
  it('bad numbers are listed, not drawn, with a warning; the largest two do not overflow', async () => {
    const c = await mount({ items: [
      { id: 'n', laneId: 'one', start: NaN, end: 3, label: 'n' }, { id: 'r', laneId: 'one', start: 9, end: 2, label: 'r' },
      { id: 'm', laneId: 'one', start: 1, label: 'm' } as unknown as SpanValueItem, { id: 'h', laneId: 'one', start: 0, end: 1e301, label: 'h' },
      { id: 'ok', laneId: 'two', start: -1e300, end: 1e300, label: 'ok' },
    ] });
    expect([...c.querySelectorAll('g[data-sid]')].map((g) => g.getAttribute('data-sid'))).toEqual(['ok']);
    expect(extent(c, 'ok')).toEqual([0, 600]);
    expect(rows(c)).toHaveLength(5);
    expect(warnSpy).toHaveBeenCalledTimes(4);
  });
});

describe('difference', () => {
  it('subtracts the numbers as they are written', () => {
    expect([[0.1, 0.3], [100, 100.01], [100000000000000.02, 100000000000000.03], [-0.3, 0.1], [1e-7, 3e-7], [0.5, 0.5], [-1e300, 1e300], [3, 10], [0.1, 0.12345678901234568], [1e17, 100000000000000020], [100000000000000.1, 100000000000000.12], [-0.05, -0.01], [-0, 1e-300]].map(([a, b]) => difference(a, b)))
      .toEqual([0.2, 0.01, 0.01, 0.4, 2e-7, 0, 2e300, 7, 0.02345678901234568, 20, 0.02, 0.04, 1e-300]);
  });
});

describe('SpanChart, a value axis: choosing, words and changing axis', () => {
  it("hands back the app's own item", async () => {
    const chosen = vi.fn(), activated = vi.fn();
    const c = await mount({ selectable: true, onSelectedChange: chosen, onItemActivate: activated });
    expect(btn(c, 'b').getAttribute('aria-label')).toBe('Tool result, Turn 2');
    expect(desc(c, 'b')).toBe('from 1,200 to 6,000, width 4,800');
    fireEvent.click(btn(c, 'b'));
    expect(chosen).toHaveBeenCalledWith('b', items[1]);
    expect(chosen.mock.calls[0][1]).toBe(items[1]);
    expect(activated.mock.calls[0][0]).toBe(items[1]);
  });
  it('the tooltip: start, end and width, no status', async () => {
    const c = await mount();
    fireEvent.keyDown(c.querySelector('.sg-spanchart__plot')!, { key: 'End' });
    expect([...c.querySelectorAll('.sg-chart__tip-row')].map((r) => r.textContent)).toEqual(['LaneTurn 2', 'Start1,200', 'End6,000', 'Width4,800']);
  });
  it('in Korean', async () => {
    const c = await mount({ locale: 'ko-KR', selectable: true });
    expect(heads(c)).toEqual(['레인', '시작', '끝', '폭']);
    expect(desc(c, 'b')).toBe('1,200부터 6,000까지, 폭 4,800');
  });
  it('from a value axis to a time axis and back, drawn at once with each its own words (motion on)', async () => {
    const time: SpanChartProps = { 'aria-label': 'Run', lanes, items: [{ id: 'a', laneId: 'one', startedAt: 0, endedAt: 1000, label: 'Call' }, { id: 'b', laneId: 'two', startedAt: 1000, endedAt: 2000, label: 'Tool' }] };
    const r = render(<SpanChart {...base} />); await settle();
    r.rerender(<SpanChart {...time} />); await settle();
    expect(extent(r.container, 'a')).toEqual([0, 300]);
    expect(heads(r.container)).toEqual(['Lane', 'Start', 'End', 'Duration', 'Status']);
    expect(ticks(r.container)[0]).toBe('0s');
    r.rerender(<SpanChart {...base} />); await settle();
    expect(extent(r.container, 'a')).toEqual([0, 120]);
    expect(heads(r.container)).toEqual(['Lane', 'Start', 'End', 'Width']);
  });
  it('an announcement in old words goes when the way of writing changes, not when the chart is only drawn again', async () => {
    const r = render(el({})); await settle();
    const live = () => r.container.querySelector('[aria-live]')!.textContent;
    fireEvent.keyDown(r.container.querySelector('.sg-spanchart__plot')!, { key: 'End' });
    expect(live()).toContain('from 1,200 to 6,000');
    r.rerender(el({ caption: 'x' })); await settle();
    expect(live()).toContain('from 1,200 to 6,000');
    r.rerender(el({ valueFormat: (v) => (v === 0 ? '0' : `${v}`) })); await settle();
    expect(live()).toBe('');
  });
  it("an item's announcement does not come back with the item", async () => {
    const r = render(el({})); await settle();
    const plot = () => r.container.querySelector('.sg-spanchart__plot')!, live = () => r.container.querySelector('[aria-live]')!.textContent;
    fireEvent.keyDown(plot(), { key: 'Home' });
    expect(live()).toContain('System prompt');
    r.rerender(el({ items: [items[1]] })); await settle();
    expect(live()).toBe('');
    r.rerender(el({ selectable: true })); await settle();
    act(() => btn(r.container, 'a').focus());
    r.rerender(el({})); await settle();
    expect(live()).toBe('');
  });
  it('hydrates without a mismatch', async () => {
    const div = document.createElement('div'); document.body.append(div);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});   /* React 18 warns of layout effects here, where the server has a window */
    div.innerHTML = renderToString(el({ selectable: true, locale: 'ko-KR' }));
    quiet.mockRestore();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => { root = hydrateRoot(div, el({ selectable: true, locale: 'ko-KR' })); });
    await settle();
    expect(div.querySelectorAll('button[data-id]')).toHaveLength(2);
    expect(err.mock.calls.filter((c) => /hydrat|did not match/i.test(String(c[0])))).toEqual([]);
    await act(async () => root.unmount()); div.remove(); err.mockRestore();
  });
  it('types: each axis takes its own items; the time form keeps its name', () => {
    interface Run extends SpanChartProps { extra?: string }
    const t: Run['time'] = 'clock';
    expect(t).toBe('clock');
    // @ts-expect-error a value axis has no now
    void (<SpanChart {...base} now={3} />);
    // @ts-expect-error a time axis takes no numeric ranges
    void (<SpanChart aria-label="x" lanes={lanes} items={items} />);
  });
});
