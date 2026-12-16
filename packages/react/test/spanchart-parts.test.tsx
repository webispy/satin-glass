/* SpanChart parts (#527): an item's bar divided into parts of other kinds. Which parts are taken (and the warnings for
   the rest), the segments at their true boundaries with 2 px gaps, the 8 px rule that gives up a split rather than move
   a boundary, the legend (part kinds' keys, hiding them, the guard on the items' own kinds), the tooltip, the table and
   the description, the server's table, and motion: a parts-only change is content arriving, a move reserves the nodes
   any split needs, and a bar with parts counts more against the move's budget. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { SpanChart, type SpanChartProps, type SpanItem } from '../src';

/* the plot measures `W` px (a ResizeObserver that reports it at once); 700 px over 7 s is 100 px a second */
let RO: unknown, W = 700;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: W } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
let warnSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => { RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO; W = 700; warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { (globalThis as any).ResizeObserver = RO; warnSpy.mockRestore(); cleanup(); });

const T0 = 1765440000000, s = (sec: number) => T0 + sec * 1000;
const lanes = [{ id: 'main', label: 'Main' }, { id: 'sub', label: 'Sub-agent' }];
const kinds = [{ key: 'call', label: 'Model call' }, { key: 'wait', label: 'Waiting', color: 'pink' }, { key: 'tool', label: 'Tool run' }, { key: 'ext', label: 'External request' }];
/* a call from 0 to 4 s waiting for its first response for its first second */
const call: SpanItem = { id: 'a', laneId: 'main', startedAt: s(0), endedAt: s(4), label: 'Plan', kind: 'call', parts: [{ startedAt: s(0), endedAt: s(1), kind: 'wait' }] };
const tool: SpanItem = { id: 'b', laneId: 'sub', startedAt: s(1), endedAt: s(3), label: 'grep', kind: 'tool' };
const base: SpanChartProps = { 'aria-label': 'Run', lanes, items: [call, tool], kinds, now: s(7), domain: [s(0), s(7)] };
const mount = async (p: Partial<SpanChartProps> = {}, motion = false) => {
  const r = render(<div data-sg-reduce-motion={motion ? 'false' : 'true'}><SpanChart {...base} {...p} /></div>);
  await act(async () => {});
  await act(async () => {});
  return r;
};
const wait = (ms: number) => act(async () => { await new Promise((ok) => setTimeout(ok, ms)); });
/* a bar's segments as drawn: [x0, x1, colour] of each shown */
const segs = (c: HTMLElement, id: string) => [...c.querySelectorAll<SVGRectElement>(`g[data-sid="${id}"] rect[data-seg]`)].filter((r) => r.getAttribute('display') !== 'none')
  .map((r) => [+r.getAttribute('x')!, +(+r.getAttribute('x')! + +r.getAttribute('width')!).toFixed(2), r.style.getPropertyValue('--_c')] as const);
const g = (c: HTMLElement, id: string) => c.querySelector(`g[data-sid="${id}"]`)!;
/* the table's parts cell of a row (by its header), each line */
const partsCell = (c: Element, row: string) => {
  const heads = [...c.querySelectorAll('thead th')].map((t) => t.textContent);
  const col = heads.indexOf('Parts');
  if (col < 0) return null;
  const tr = [...c.querySelectorAll('tbody tr')].find((t) => t.querySelector('th')!.textContent === row)!;
  return [...tr.children[col + 1].querySelectorAll('div')].map((d) => d.textContent);
};
const warnings = () => warnSpy.mock.calls.map((a: unknown[]) => String(a[0]).replace('@satin-glass/react SpanChart: ', ''));

describe('SpanChart parts: which are taken', () => {
  it('in order of start (the order given for ties); touching parts are both taken', async () => {
    const it: SpanItem = { ...call, parts: [{ startedAt: s(2), endedAt: s(3), kind: 'ext' }, { startedAt: s(0), endedAt: s(1), kind: 'wait' }, { startedAt: s(1), endedAt: s(2), kind: 'ext' }] };
    const { container: c } = await mount({ items: [it, tool] });
    expect(partsCell(c, 'Plan')).toEqual(['Waiting: 1 second, started at 0 seconds', 'External request: 1 second, started at 1 second', 'External request: 1 second, started at 2 seconds']);
    expect(warnings()).toEqual([]);
  });
  it('left out with a warning naming the item and the part: bad times, reversed, no length, outside the item, an undeclared or the own kind, an overlap', async () => {
    const it: SpanItem = { ...call, parts: [
      { startedAt: NaN, kind: 'wait' },
      { startedAt: s(2), endedAt: s(1), kind: 'wait' },
      { startedAt: s(2), endedAt: s(2), kind: 'wait' },
      { startedAt: s(-1), endedAt: s(1), kind: 'wait' },
      { startedAt: s(3), endedAt: s(5), kind: 'wait' },
      { startedAt: s(4), kind: 'wait' },
      { startedAt: s(1), endedAt: s(2), kind: 'nope' },
      { startedAt: s(1), endedAt: s(2), kind: 'call' },
      { startedAt: s(0.5), endedAt: s(1.5), kind: 'ext' },
      { startedAt: s(0), endedAt: s(1), kind: 'wait' },
    ] };
    const { container: c } = await mount({ items: [it, tool] });
    expect(partsCell(c, 'Plan')).toEqual(['Waiting: 1 second, started at 0 seconds']);
    expect(warnings()).toEqual([
      'item "a": part 0 has a start or end that is not a time: it is left out',
      'item "a": part 1 ends before it starts: it is left out',
      'item "a": part 2 has no length: it is left out',
      'item "a": part 3 starts before its item\'s start: it is left out',
      'item "a": part 4 ends after its item\'s end: it is left out',
      'item "a": part 5 starts at or after its item\'s end: it is left out',
      'item "a": part 6 is of kind "nope", which is not among the kinds: it is left out',
      'item "a": part 7 is of its item\'s own kind: it is left out',
      'item "a": part 8 overlaps an earlier part: it is left out',
    ]);
  });
  it('a part without an end takes the rest of the item, so a later one overlaps it', async () => {
    const it: SpanItem = { ...call, parts: [{ startedAt: s(1), kind: 'wait' }, { startedAt: s(3), endedAt: s(3.5), kind: 'ext' }] };
    const { container: c } = await mount({ items: [it, tool] });
    expect(partsCell(c, 'Plan')).toEqual(['Waiting: 3 seconds, started at 1 second']);
    expect(warnings()).toEqual(['item "a": part 1 overlaps an earlier part: it is left out']);
  });
  it('no parts without kinds, on a skipped item, one whose end is not known or one of no length', async () => {
    const p = [{ startedAt: s(0), endedAt: s(1), kind: 'wait' }];
    const items: SpanItem[] = [
      { id: 'k', laneId: 'main', startedAt: s(0), label: 'skipped', kind: 'call', status: 'skipped', parts: p },
      { id: 'u', laneId: 'main', startedAt: s(2), label: 'no end', kind: 'call', status: 'done', parts: p },
      { id: 'z', laneId: 'sub', startedAt: s(0), endedAt: s(0), label: 'instant', kind: 'call', parts: p },
    ];
    const { container: c } = await mount({ items });
    expect(c.querySelector('thead')!.textContent).not.toContain('Parts');
    expect(c.querySelector('rect[data-seg]')).toBeNull();
    cleanup();
    const { container: d } = await mount({ kinds: undefined });
    expect(d.querySelector('thead')!.textContent).not.toContain('Parts');
    expect(d.querySelector('rect[data-seg]')).toBeNull();
    expect(warnings()).toEqual([]);
  });
  it('an unknown state with a known end keeps its parts, drawn at the body\'s faint fill', async () => {
    const { container: c } = await mount({ items: [{ ...call, status: 'unknown' }, tool] });
    expect(g(c, 'a').hasAttribute('data-split')).toBe(true);
    expect(segs(c, 'a')).toHaveLength(2);
  });
  it('on a running item: only what has run; an end ahead of now is "so far", a part not begun is left out, with no warning', async () => {
    const it: SpanItem = { id: 'r', laneId: 'main', startedAt: s(0), label: 'Answer', kind: 'call', parts: [{ startedAt: s(0), endedAt: s(3), kind: 'wait' }, { startedAt: s(4), kind: 'ext' }] };
    const { container: c } = await mount({ items: [it, tool], now: s(2) });
    expect(partsCell(c, 'Answer')).toEqual(['Waiting: 2 seconds so far, started at 0 seconds']);
    /* the wait covers the whole bar so far: it fills it, with no gap */
    expect(segs(c, 'r')).toEqual([[0, 200, 'pink']]);
    expect(warnings()).toEqual([]);
  });
});

describe('SpanChart parts: segments', () => {
  it('each part in its kind\'s colour, 2 px apart about each true boundary; the bar keeps its outline and its body draws no fill', async () => {
    const it: SpanItem = { ...call, parts: [{ startedAt: s(0), endedAt: s(1), kind: 'wait' }, { startedAt: s(2), endedAt: s(3), kind: 'ext' }] };
    const { container: c } = await mount({ items: [it, tool] });
    expect(segs(c, 'a')).toEqual([[0, 99, 'pink'], [101, 199, 'var(--sg-chart-1)'], [201, 299, 'var(--sg-chart-4)'], [301, 400, 'var(--sg-chart-1)']]);
    expect(g(c, 'a').hasAttribute('data-split')).toBe(true);
    expect(g(c, 'a').querySelector('clipPath [data-part="clip"]')!.getAttribute('d')).toBe(g(c, 'a').querySelector('[data-part="body"]')!.getAttribute('d'));
  });
  it('a bar with no parts has no clip and no segments', async () => {
    const { container: c } = await mount();
    expect(g(c, 'b').querySelector('clipPath, rect')).toBeNull();
    expect(g(c, 'b').hasAttribute('data-split')).toBe(false);
  });
  it('a part narrower than 8 px is the item\'s colour; a capsule is never split; a part covering the bar fills it with no gap', async () => {
    const items: SpanItem[] = [
      { ...call, parts: [{ startedAt: s(1), endedAt: s(1.05), kind: 'wait' }] },
      { id: 'c', laneId: 'sub', startedAt: s(0), endedAt: s(0.05), label: 'tiny', kind: 'call', parts: [{ startedAt: s(0), endedAt: s(0.02), kind: 'wait' }] },
      { id: 'f', laneId: 'sub', startedAt: s(1), endedAt: s(3), label: 'full', kind: 'call', parts: [{ startedAt: s(1), kind: 'wait' }] },
    ];
    const { container: c } = await mount({ items });
    expect(g(c, 'a').hasAttribute('data-split')).toBe(false);
    expect(g(c, 'c').hasAttribute('data-split')).toBe(false);
    expect(segs(c, 'f')).toEqual([[100, 300, 'pink']]);
  });
  it('a stretch of the item\'s own colour under 8 px at an end gives up the part beside it, never moving the boundary', async () => {
    /* 99.5 % waiting: 398 px of wait and 2 px of answer is not drawn as 392 + 8 */
    const it: SpanItem = { ...call, parts: [{ startedAt: s(0), endedAt: s(3.98), kind: 'wait' }] };
    const { container: c } = await mount({ items: [it, tool] });
    expect(g(c, 'a').hasAttribute('data-split')).toBe(false);
    expect(warnings()).toEqual([]);
  });
  it('between two parts, a stretch under 8 px gives up the narrower neighbour first; on a tie the later', async () => {
    const narrow: SpanItem = { ...call, parts: [{ startedAt: s(0), endedAt: s(1), kind: 'wait' }, { startedAt: s(1.05), endedAt: s(1.5), kind: 'ext' }] };
    const { container: c } = await mount({ items: [narrow, tool] });
    /* the ext part (45 px) is narrower than the wait (100 px): it goes, its stretch joining the item's colour */
    expect(segs(c, 'a')).toEqual([[0, 99, 'pink'], [101, 400, 'var(--sg-chart-1)']]);
    cleanup();
    const tie: SpanItem = { ...call, parts: [{ startedAt: s(0), endedAt: s(1), kind: 'wait' }, { startedAt: s(1.05), endedAt: s(2.05), kind: 'ext' }] };
    const { container: d } = await mount({ items: [tie, tool] });
    expect(segs(d, 'a')).toEqual([[0, 99, 'pink'], [101, 400, 'var(--sg-chart-1)']]);
  });
  it('ties and the 8 px threshold are read through the binary error of the scale', async () => {
    /* 210-290 ms is 8 px (7.999… as computed): split off */
    const eight: SpanItem = { ...call, parts: [{ startedAt: s(0.21), endedAt: s(0.29), kind: 'wait' }] };
    const { container: c } = await mount({ items: [eight, tool] });
    expect(segs(c, 'a').map((x) => x[2])).toEqual(['var(--sg-chart-1)', 'pink', 'var(--sg-chart-1)']);
    cleanup();
    /* equal parts (100 and 100.00…01 px as computed) about a 5 px stretch: the later one is given up */
    const tie: SpanItem = { ...call, parts: [{ startedAt: s(0), endedAt: s(1), kind: 'wait' }, { startedAt: s(1.05), endedAt: s(2.05), kind: 'ext' }] };
    const { container: d } = await mount({ items: [{ ...tie, parts: [{ startedAt: s(0), endedAt: s(1), kind: 'wait' }, { startedAt: s(1.011), endedAt: s(2.011), kind: 'ext' }] }, tool] });
    expect(segs(d, 'a')[0][2]).toBe('pink');
  });
  it("a running bar's end is decided on its true time, then drawn on the now line's pixel", async () => {
    /* now at 1.004 s (100.4 px, drawn at 100); the wait ends at 1.002 s: a 0.2 px stretch of the call is left, so the
       wait is not drawn as covering the bar */
    const run: SpanItem = { id: 'r', laneId: 'main', startedAt: s(0), label: 'Answer', kind: 'call', parts: [{ startedAt: s(0), endedAt: s(1.002), kind: 'wait' }] };
    const { container: c } = await mount({ items: [run, tool], now: s(1.004) });
    expect(g(c, 'r').hasAttribute('data-split')).toBe(false);
  });
  it('the split follows the scale: a part too narrow at 140 px wide is split off at 700 px', async () => {
    const it: SpanItem = { ...call, parts: [{ startedAt: s(0), endedAt: s(0.3), kind: 'wait' }] };
    W = 140;
    const { container: c } = await mount({ items: [it, tool] });
    expect(g(c, 'a').hasAttribute('data-split')).toBe(false);
    cleanup();
    W = 700;
    const { container: d } = await mount({ items: [it, tool] });
    expect(segs(d, 'a')).toEqual([[0, 29, 'pink'], [31, 400, 'var(--sg-chart-1)']]);
  });
  it('right to left: the segments are inside the mirrored group', async () => {
    const r = render(<div data-sg-reduce-motion="true" dir="rtl"><SpanChart {...base} /></div>);
    await act(async () => {}); await act(async () => {});
    expect(r.container.querySelector('g[transform*="scale(-1 1)"] g[data-sid="a"] rect[data-seg]')).not.toBeNull();
  });
});

describe('SpanChart parts: legend, tooltip, table and description', () => {
  const keys = (c: HTMLElement) => [...c.querySelectorAll<HTMLButtonElement>('.sg-chart__key')];
  const key = (c: HTMLElement, name: string) => keys(c).find((k) => k.textContent === name)!;
  it('a kind only parts have gets a key, in the order of kinds, even when too narrow to draw', async () => {
    const it: SpanItem = { ...call, parts: [{ startedAt: s(0), endedAt: s(0.01), kind: 'wait' }] };
    const { container: c } = await mount({ items: [it, tool] });
    expect(keys(c).map((k) => k.textContent)).toEqual(['Model call', 'Waiting', 'Tool run']);
    /* the kind column stays the items' own; the parts column follows it */
    expect([...c.querySelectorAll('thead th')].map((t) => t.textContent)).toEqual(['Lane', 'Start', 'End', 'Duration', 'Status', 'Series', 'Parts']);
  });
  it("hiding a part's kind draws those parts in the item's colour, no gap; the table keeps them; showing it again splits the bar", async () => {
    const { container: c } = await mount();
    fireEvent.click(key(c, 'Waiting'));
    await act(async () => {});
    expect(key(c, 'Waiting').getAttribute('aria-pressed')).toBe('false');
    expect(g(c, 'a').hasAttribute('data-split')).toBe(false);
    expect(partsCell(c, 'Plan')).toEqual(['Waiting: 1 second, started at 0 seconds']);
    fireEvent.click(key(c, 'Waiting'));
    await act(async () => {});
    expect(segs(c, 'a')).toHaveLength(2);
  });
  it("hiding an item's kind takes the whole bar out, its parts with it", async () => {
    const { container: c } = await mount();
    fireEvent.click(key(c, 'Model call'));
    await act(async () => {});
    expect(c.querySelector('g[data-sid="a"]')).toBeNull();
  });
  it("one kind of the items' own stays shown: a part's kind alone does not count, and the rule holds as the items change", async () => {
    const r = await mount({ items: [call] });
    const c = r.container;
    expect(keys(c).map((k) => k.textContent)).toEqual(['Model call', 'Waiting']);
    fireEvent.click(key(c, 'Model call'));
    await act(async () => {});
    expect(key(c, 'Model call').getAttribute('aria-pressed')).toBe('true');
    expect(c.querySelector('g[data-sid="a"]')).not.toBeNull();
    /* with the tool run, hiding the calls is allowed; then the tool run goes, and the calls come back */
    r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} items={[call, tool]} /></div>);
    await act(async () => {});
    fireEvent.click(key(c, 'Model call'));
    await act(async () => {});
    expect(c.querySelector('g[data-sid="a"]')).toBeNull();
    r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} items={[call]} /></div>);
    await act(async () => {});
    expect(c.querySelector('g[data-sid="a"]')).not.toBeNull();
    expect(key(c, 'Model call').getAttribute('aria-pressed')).toBe('true');
  });
  it('an item that draws no bar (on no known lane) does not count for the guard', async () => {
    const lost: SpanItem = { id: 'x', laneId: 'nowhere', startedAt: s(1), endedAt: s(2), label: 'lost', kind: 'tool' };
    const { container: c } = await mount({ items: [call, lost] });
    fireEvent.click(key(c, 'Model call'));
    await act(async () => {});
    expect(c.querySelector('g[data-sid="a"]')).not.toBeNull();
  });
  it("the tooltip: a row for each part that has run, in order, with its kind's swatch (none while that kind is hidden)", async () => {
    const { container: c } = await mount({ selectable: true });
    const b = c.querySelector<HTMLButtonElement>('button[data-id="a"]')!;
    fireEvent.pointerOver(b);
    await act(async () => {});
    const row = () => [...c.querySelectorAll('.sg-spanchart__tip .sg-chart__tip-row')].at(-1)!;
    expect(row().textContent).toBe('Waiting1 sec');
    expect(row().querySelector('.sg-chart__swatch')).not.toBeNull();
    fireEvent.click(key(c, 'Waiting'));
    await act(async () => {});
    fireEvent.pointerOver(c.querySelector<HTMLButtonElement>('button[data-id="a"]')!);
    await act(async () => {});
    expect(row().textContent).toBe('Waiting1 sec');
    expect(row().querySelector('.sg-chart__swatch')).toBeNull();
  });
  it("the bar's description lists its parts after its own words; its accessible name is unchanged", async () => {
    const { container: c } = await mount({ selectable: true });
    const b = c.querySelector<HTMLButtonElement>('button[data-id="a"]')!;
    expect(b.getAttribute('aria-label')).toBe('Plan, Main');
    expect(c.querySelector(`#${b.getAttribute('aria-describedby')}`)!.textContent).toBe('Model call, Done, started at 0 seconds, ended at 4 seconds, 4 seconds, Parts: Waiting: 1 second, started at 0 seconds');
  });
  it('the picture reads the parts with the item as the keys reach it', async () => {
    const { container: c } = await mount();
    const plot = c.querySelector<HTMLElement>('.sg-spanchart__plot')!;
    plot.focus();
    fireEvent.keyDown(plot, { key: 'Home' });
    await act(async () => {});
    expect(c.querySelector('[aria-live]')!.textContent).toContain('Parts: Waiting: 1 second, started at 0 seconds');
  });
  it('in Korean', async () => {
    const { container: c } = await mount({ locale: 'ko-KR' });
    expect([...c.querySelectorAll('thead th')].at(-1)!.textContent).toBe('세부 구간');
    const tr = [...c.querySelectorAll('tbody tr')].find((t) => t.querySelector('th')!.textContent === 'Plan')!;
    expect(tr.lastElementChild!.textContent).toBe('Waiting: 1초, 0초에 시작');
  });
  it('the server writes the parts column from the same parts, and no drawing', () => {
    const html = renderToString(<SpanChart {...base} />);
    expect(html).not.toContain('<svg');
    const div = document.createElement('div'); div.innerHTML = html;
    expect(partsCell(div, 'Plan')).toEqual(['Waiting: 1 second, started at 0 seconds']);
  });
});

describe('SpanChart parts: motion', () => {
  const PROBE = Symbol.for('@satin-glass/react SpanChart probe');
  let move: { P: unknown } | null = null, commits = 0;
  beforeEach(() => { commits = 0; (globalThis as any)[PROBE] = (c: { move: { P: unknown } }) => { move = c.move; commits++; }; });
  afterEach(() => { delete (globalThis as any)[PROBE]; move = null; });
  it('a part arriving while a zoom runs is drawn at once and the zoom carries on (the same spring)', async () => {
    const open: SpanItem = { id: 'r', laneId: 'main', startedAt: s(0), label: 'Answer', kind: 'call', parts: [{ startedAt: s(0), kind: 'wait' }] };
    const r = await mount({ items: [open, tool], now: s(3) }, true);
    await wait(600);
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} items={[open, tool]} now={s(3)} domain={[s(0), s(14)]} /></div>);
    await wait(40);
    const P = move!.P;
    expect(P).not.toBeNull();
    /* the first response arrives at 1 s */
    const answered: SpanItem = { ...open, parts: [{ startedAt: s(0), endedAt: s(1), kind: 'wait' }] };
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} items={[answered, tool]} now={s(3)} domain={[s(0), s(14)]} /></div>);
    await wait(20);
    expect(move!.P).toBe(P);
    /* mid-move the bar is split, on the nodes reserved for it (2 × 1 part + 1) */
    expect(g(r.container, 'r').querySelectorAll('rect[data-seg]')).toHaveLength(3);
    expect(segs(r.container, 'r')).toHaveLength(2);
    await wait(1500);
    expect(move!.P).toBeNull();
    /* settled: 3 s over 14 s on 700 px, the wait 50 px */
    expect(segs(r.container, 'r')).toEqual([[0, 49, 'pink'], [51, 150, 'var(--sg-chart-1)']]);
    expect(g(r.container, 'r').querySelectorAll('rect[data-seg]')).toHaveLength(2);
  });
  it('a split that appears mid-move is painted on the reserved nodes, never handed back to React', async () => {
    /* zooming in from 70 s (10 px a second: the 0.3 s wait is 3 px, not split) to 7 s (30 px: split) */
    const it: SpanItem = { ...call, parts: [{ startedAt: s(0), endedAt: s(0.3), kind: 'wait' }] };
    const r = await mount({ items: [it, tool], domain: [s(0), s(70)] }, true);
    await wait(600);
    expect(g(r.container, 'a').hasAttribute('data-split')).toBe(false);
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} items={[it, tool]} domain={[s(0), s(7)]} /></div>);
    await wait(30);
    const nodes = [...g(r.container, 'a').querySelectorAll('rect[data-seg]')];
    expect(nodes).toHaveLength(3);
    const counts = new Set<number>(), c0 = commits;
    let mid = 0;
    for (let i = 0; i < 40; i++) {
      await wait(16);
      if (!move!.P) break;
      mid = commits - c0;
      counts.add(segs(r.container, 'a').length);
      expect([...g(r.container, 'a').querySelectorAll('rect[data-seg]')].every((n, k) => n === nodes[k])).toBe(true);
    }
    /* unsplit (the body's fill), then split, with no commit of React's while the move ran */
    expect(counts.has(0) && counts.has(2)).toBe(true);
    expect(mid).toBe(0);
    await wait(1500);
    expect(segs(r.container, 'a')).toEqual([[0, 29, 'pink'], [31, 400, 'var(--sg-chart-1)']]);
  });
  it('a split bar leaving and another arriving at the same index each keep a clip of their own', async () => {
    const b2: SpanItem = { ...call, id: 'n', label: 'Next', startedAt: s(4.5), endedAt: s(6.5), parts: [{ startedAt: s(4.5), endedAt: s(5.5), kind: 'wait' }] };
    const r = await mount({}, true);
    await wait(600);
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} items={[b2, tool]} domain={[s(0), s(8)]} /></div>);
    await wait(40);
    const clips = [...r.container.querySelectorAll('clipPath')].map((c) => c.id);
    expect(r.container.querySelector('g[data-sid="a"]') && r.container.querySelector('g[data-sid="n"]')).toBeTruthy();
    expect(new Set(clips).size).toBe(clips.length);
    for (const g of r.container.querySelectorAll('g[data-sid] .sg-spanchart__segs > g')) expect(g.closest('g[data-sid]')!.querySelector(`clipPath[id="${g.getAttribute('clip-path')!.slice(5, -1)}"]`)).not.toBeNull();
  });
  it('a hidden kind leaving with the parts does not restart a move (the same spring)', async () => {
    const r = await mount({}, true);
    await wait(600);
    fireEvent.click([...r.container.querySelectorAll<HTMLButtonElement>('.sg-chart__key')].find((k) => k.textContent === 'Waiting')!);
    await wait(600);
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} domain={[s(0), s(14)]} /></div>);
    await wait(40);
    const P = move!.P;
    expect(P).not.toBeNull();
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} items={[{ ...call, parts: undefined }, tool]} domain={[s(0), s(14)]} /></div>);
    await wait(20);
    expect(move!.P).toBe(P);
  });
  it('a part kept only once another kind is hidden fades in with it, rather than appearing at the end', async () => {
    /* A (wait, 20 px), 4 px of the call, B (ext, 10 px): B is given up while A shows; hiding A brings B in */
    const it: SpanItem = { ...call, parts: [{ startedAt: s(0), endedAt: s(0.2), kind: 'wait' }, { startedAt: s(0.24), endedAt: s(0.34), kind: 'ext' }] };
    const r = await mount({ items: [it, tool] }, true);
    await wait(600);
    expect(segs(r.container, 'a').map((x) => x[2])).toEqual(['pink', 'var(--sg-chart-1)']);
    fireEvent.click([...r.container.querySelectorAll<HTMLButtonElement>('.sg-chart__key')].find((k) => k.textContent === 'Waiting')!);
    await wait(60);
    expect(segs(r.container, 'a').some((x) => /^color-mix\(in oklch, var\(--sg-chart-4\)/.test(x[2]))).toBe(true);
    await wait(1500);
    expect(segs(r.container, 'a').map((x) => x[2])).toEqual(['var(--sg-chart-1)', 'var(--sg-chart-4)', 'var(--sg-chart-1)']);
  });
  it("hiding a part's kind fades its parts into the item's colour on the move's progress, nothing moving", async () => {
    const r = await mount({}, true);
    await wait(600);
    const before = r.container.querySelector('g[data-sid="a"] [data-part="body"]')!.getAttribute('d');
    fireEvent.click([...r.container.querySelectorAll<HTMLButtonElement>('.sg-chart__key')].find((k) => k.textContent === 'Waiting')!);
    await wait(60);
    const mid = segs(r.container, 'a');
    expect(mid).toHaveLength(2);
    expect(mid[0][2]).toMatch(/^color-mix\(in oklch, pink [\d.]+%, var\(--sg-chart-1\)\)$/);
    expect(mid[0][1]).toBeGreaterThan(99);   /* the gap narrowing */
    expect(r.container.querySelector('g[data-sid="a"] [data-part="body"]')!.getAttribute('d')).toBe(before);
    await wait(1500);
    expect(g(r.container, 'a').hasAttribute('data-split')).toBe(false);
  });
  it('a bar with parts counts more against the 200 marks a move paints (one part: 2): 110 split bars are drawn at once, 110 plain ones move', async () => {
    const many = (parts: boolean): SpanItem[] => Array.from({ length: 110 }, (_, i) => ({ id: `m${i}`, laneId: i % 2 ? 'sub' : 'main', startedAt: s(i * 0.06), endedAt: s(i * 0.06 + 0.05), label: `m${i}`, kind: 'call', ...(parts ? { parts: [{ startedAt: s(i * 0.06), endedAt: s(i * 0.06 + 0.02), kind: 'wait' }] } : {}) }));
    for (const parts of [false, true]) {
      const r = await mount({ items: many(parts) }, true);
      await wait(600);
      r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} items={many(parts)} domain={[s(0), s(3)]} /></div>);
      await wait(30);
      expect([parts, move!.P === null]).toEqual([parts, parts]);
      cleanup();
    }
  });
});
