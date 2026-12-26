/* SpanChart (#592): marks that come in, leave or change while a move runs. Every mark drawn before or after the move is
   mounted throughout, so its frames are painted with no render of React's; the plot stays until the last mark has faded. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { SpanChart, type SpanChartProps, type SpanItem } from '../src';

let RO: unknown;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: 700 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
const PROBE = Symbol.for('@satin-glass/react SpanChart probe');
let commits = 0, move: { P: unknown } | null = null;
let frames: FrameRequestCallback[] = [], clock = 0;
beforeEach(() => {
  RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO;
  commits = 0; (globalThis as any)[PROBE] = (c: { move: { P: unknown } }) => { move = c.move; commits++; };
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); delete (globalThis as any)[PROBE]; (globalThis as any).ResizeObserver = RO; });
/* the frames run by hand from here, 16 ms apart */
const byHand = () => {
  frames = []; clock = performance.now();
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => {});
};
const step = () => act(() => { clock += 16; frames.splice(0).forEach((f) => f(clock)); });
/* every frame left of the move, `see` after each; the commits React made while it still ran */
const run = (see: () => void = () => {}) => {
  let mid = 0;
  for (let i = 0; i < 500 && move!.P; i++) { const c = commits; step(); if (move!.P) { mid += commits - c; see(); } }
  expect(move!.P).toBeNull();
  return mid;
};

const s = (sec: number) => 1765440000000 + sec * 1000;
const lanes = [{ id: 'main', label: 'Main' }, { id: 'sub', label: 'Sub' }];
const kinds = [{ key: 'model', label: 'Model' }, { key: 'tool', label: 'Tool' }, { key: 'wait', label: 'Wait', color: 'pink' }];
const items: SpanItem[] = [
  { id: 'a', laneId: 'main', startedAt: s(0), endedAt: s(2), label: 'first', kind: 'model' },
  { id: 'f', laneId: 'main', startedAt: s(8), endedAt: s(9), label: 'failed', kind: 'tool', status: 'failed' },
  { id: 'p', laneId: 'sub', startedAt: s(10), endedAt: s(12), label: 'parted', kind: 'model', parts: [{ startedAt: s(10), endedAt: s(11), kind: 'wait' }] },
  { id: 'r', laneId: 'sub', startedAt: s(13), label: 'running', kind: 'tool' },
];
const ui = (p: Partial<SpanChartProps>, reduce = false) => <div data-sg-reduce-motion={String(reduce)}><SpanChart {...({ 'aria-label': 'Run', lanes, items, kinds, now: s(14), domain: [s(0), s(5)], selectable: true, ...p } as SpanChartProps)} /></div>;
const mount = async (p: Partial<SpanChartProps> = {}) => {
  const r = render(ui(p));
  await act(async () => {}); await act(async () => { await new Promise((ok) => setTimeout(ok, 600)); });
  byHand();
  return r;
};
const g = (c: HTMLElement, id: string) => c.querySelector<SVGGElement>(`g[data-sid="${id}"]`);
const shows = (c: HTMLElement, id: string) => { const m = g(c, id); return !!m && m.getAttribute('display') !== 'none'; };
const hit = (c: HTMLElement, id: string) => c.querySelector<HTMLButtonElement>(`button[data-id="${id}"]`);
/* what is on the page once settled, but for the ids of each chart's own; the attributes in one order (one painted, then
   written by React, may stand elsewhere in the list) */
const OWN = ['id', 'aria-describedby', 'clip-path', 'fill'];
const tree = (n: Element): unknown => [n.tagName, [...n.attributes].filter((a) => !OWN.includes(a.name)).map((a) => `${a.name}=${a.value}`).sort(), n.children.length ? [...n.children].map(tree) : n.textContent];
const drawing = (c: HTMLElement) => tree(c.querySelector('.sg-spanchart__plot')!);

describe('SpanChart: marks coming in during a move (#592)', () => {
  for (const [name, from, to] of [['a pan', [0, 5], [7, 15]], ['zooming out', [0, 5], [0, 15]], ['a pan back', [7, 15], [0, 5]]] as const) {
    it(`${name}: every frame painted, none handed to React; the end as drawn at once`, async () => {
      const r = await mount({ domain: [s(from[0]), s(from[1])] }), c = r.container;
      r.rerender(ui({ domain: [s(to[0]), s(to[1])] }));
      const nodes = [...c.querySelectorAll('g[data-sid]')], ids = nodes.map((n) => (n as SVGGElement).dataset.sid);
      expect(ids.sort()).toEqual(['a', 'f', 'p', 'r']);
      const bad: string[] = [];
      let came = 0;
      const mid = run(() => {
        if (nodes.some((n) => !n.isConnected)) bad.push('a node replaced');
        for (const id of ['a', 'f', 'p', 'r']) {
          const on = shows(c, id), b = hit(c, id), cap = c.querySelector(`text[data-cap="${id}"]`);
          if (id !== 'a' && on) came++;
          if (!b && to[1] === 15 && id !== 'a') bad.push(`no button ${id}`);
          if (!cap && id === 'r') bad.push('no caption');
          if (b && (b.style.visibility !== 'hidden') !== on) bad.push(`button ${id}`);
          if (cap && (cap.getAttribute('display') !== 'none') !== on) bad.push(`caption ${id}`);
        }
      });
      expect(bad).toEqual([]);
      expect(came).toBeGreaterThan(0);
      expect(mid).toBe(0);
      const ref = render(ui({ domain: [s(to[0]), s(to[1])] }, true));
      await act(async () => {}); await act(async () => {});
      expect(drawing(c)).toEqual(drawing(ref.container));
    });
  }
  it('a failed bar cut by the domain, then whole: its glyph appears within the move, painted', async () => {
    const r = await mount({ domain: [s(0), s(8.5)] }), c = r.container;
    expect(g(c, 'f')!.querySelector('[data-part="glyph"]')).toBeNull();
    r.rerender(ui({ domain: [s(0), s(12.5)] }));
    let off = 0, on = 0;
    const mid = run(() => { const y = g(c, 'f')!.querySelector('[data-part="glyph"]')!; if (y.getAttribute('display') === 'none') off++; else on++; });
    expect(off > 0 && on > 0).toBe(true);
    expect(mid).toBe(0);
  });
});

describe('SpanChart: a move to an empty domain, and back (#592)', () => {
  it('the marks fade out before "No spans" shows; the plot is no tab stop meanwhile', async () => {
    const r = await mount({ domain: [s(0), s(15)], selectable: false }), c = r.container;
    r.rerender(ui({ domain: [s(4), s(7)], selectable: false }));
    expect(c.querySelector('.sg-spanchart__none')).toBeNull();
    expect(c.querySelector('[tabindex="0"]')).toBeNull();
    const op: number[] = [];
    const mid = run(() => { if (shows(c, 'a')) op.push(+(g(c, 'a')!.getAttribute('opacity') ?? 1)); });
    expect(op.length).toBeGreaterThan(1);
    expect(op.every((v, i) => i === 0 || v <= op[i - 1])).toBe(true);
    expect(mid).toBe(0);
    expect(c.querySelector('.sg-spanchart__none')!.textContent).toBe('No spans');
    expect(g(c, 'a')).toBeNull();
  });
  it('from an empty domain: the marks come in on the move', async () => {
    const r = await mount({ domain: [s(4), s(7)] }), c = r.container;
    expect(c.querySelector('.sg-spanchart__none')).not.toBeNull();
    r.rerender(ui({ domain: [s(0), s(15)] }));
    expect(c.querySelector('.sg-spanchart__none')).toBeNull();
    expect(run()).toBe(0);
    expect(shows(c, 'a')).toBe(true);
  });
});

describe('SpanChart: items changed during a move (#592)', () => {
  it('a bar leaving takes its new parts at once, and the move carries on', async () => {
    const r = await mount({ domain: [s(0), s(15)] }), c = r.container;
    r.rerender(ui({ domain: [s(0), s(9)] }));
    step(); step();
    const P = move!.P;
    expect(g(c, 'p')!.querySelectorAll('[data-seg]')).toHaveLength(3);
    const next = items.map((x) => (x.id === 'p' ? { ...x, parts: [{ startedAt: s(10), endedAt: s(10.7), kind: 'wait' }, { startedAt: s(10.7), endedAt: s(11.4), kind: 'tool' }] } : x)) as SpanItem[];
    r.rerender(ui({ domain: [s(0), s(9)], items: next }));
    expect(move!.P).toBe(P);
    expect(g(c, 'p')!.querySelectorAll('[data-seg]')).toHaveLength(5);
    expect(run()).toBe(0);
    expect(g(c, 'p')).toBeNull();
  });
  it('a move turned mid-way: a bar that now leaves takes the state it came with', async () => {
    const r = await mount({ domain: [s(0), s(15)] }), c = r.container;
    r.rerender(ui({ domain: [s(0), s(13)] }));
    step(); step();
    const next = items.map((x) => (x.id === 'p' ? { ...x, status: 'failed' } : x)) as SpanItem[];
    r.rerender(ui({ domain: [s(0), s(9)], items: next }));
    expect(move!.P).not.toBeNull();
    expect(g(c, 'p')!.dataset.status).toBe('failed');
    expect(g(c, 'p')!.querySelector('[data-part="glyph"]')).not.toBeNull();
    expect(run()).toBe(0);
  });
  it('a commit during a move leaves each button at its bar: its width and scale agree', async () => {
    const r = await mount({ domain: [s(0), s(5)] }), c = r.container;
    r.rerender(ui({ domain: [s(0), s(15)] }));
    for (let i = 0; i < 6; i++) step();
    const wide = () => { const b = hit(c, 'a')!; return parseFloat(b.style.width) * +(b.style.transform.match(/scaleX\(([-\d.]+)\)/)?.[1] ?? 1); };
    const w = wide();
    act(() => hit(c, 'a')!.focus());
    expect(wide()).toBeCloseTo(w, 1);
  });
  it('a move cut short while a bar is split only mid-way: its fill is back', async () => {
    const long: SpanItem[] = [{ id: 'l', laneId: 'main', startedAt: s(0), endedAt: s(10), label: 'long', kind: 'model', parts: [{ startedAt: s(4.5), endedAt: s(5.5), kind: 'wait' }] }];
    const r = await mount({ items: long, domain: [s(0), s(4)] }), c = r.container;
    r.rerender(ui({ items: long, domain: [s(6), s(10)] }));
    for (let i = 0; i < 100 && !g(c, 'l')!.hasAttribute('data-split'); i++) step();
    expect(g(c, 'l')!.hasAttribute('data-split')).toBe(true);
    c.firstElementChild!.setAttribute('data-sg-reduce-motion', 'true');
    step();
    expect(move!.P).toBeNull();
    expect(g(c, 'l')!.hasAttribute('data-split')).toBe(false);
  });
  it('the focused bar leaves and the only other comes in later: the focus waits, then lands once its button shows', async () => {
    const two = [items[0], items[2]];
    const r = await mount({ items: two, domain: [s(0), s(5)] }), c = r.container;
    act(() => hit(c, 'a')!.focus());
    r.rerender(ui({ items: two, domain: [s(9), s(14)] }));
    expect(hit(c, 'p')!.style.visibility).toBe('hidden');
    expect(document.activeElement).toBe(document.body);
    let early = 0;
    for (let i = 0; i < 500 && move!.P; i++) { step(); if (document.activeElement === hit(c, 'p') && hit(c, 'p')!.style.visibility === 'hidden') early++; }
    expect(early).toBe(0);
    expect(document.activeElement).toBe(hit(c, 'p'));
  });
  it('the pan turned before that bar came in, to one without it: the focus lands on the bar that is there', async () => {
    const three = [items[0], items[1], items[2]];
    const r = await mount({ items: three, domain: [s(0), s(5)] }), c = r.container;
    act(() => hit(c, 'a')!.focus());
    r.rerender(ui({ items: three, domain: [s(7.5), s(9.5)] }));
    step();
    expect(document.activeElement).toBe(document.body);
    r.rerender(ui({ items: three, domain: [s(9.8), s(14)] }));
    run();
    expect(document.activeElement).toBe(hit(c, 'p'));
  });
  it('a running bar closed as the move turns: leaving, it is no longer "Running"; staying, it moves to its end', async () => {
    const as = (x: Partial<SpanItem>) => items.map((q) => (q.id === 'r' ? { ...q, ...x } : q)) as SpanItem[];
    for (const [to, stays] of [[[0, 13.2], true], [[0, 9], false]] as const) for (const x of [{ endedAt: s(13.1) }, { status: 'skipped' }] as Partial<SpanItem>[]) {
      const r = await mount({ domain: [s(0), s(15)] }), c = r.container;
      r.rerender(ui({ domain: [s(0), s(14.5)] }));
      step();
      expect(c.querySelector('text[data-cap="r"]')).not.toBeNull();
      r.rerender(ui({ domain: [s(to[0]), s(to[1])], items: as(x) }));
      expect(!!g(c, 'r')).toBe(true);
      expect(c.querySelector('text[data-cap="r"]')).toBeNull();
      if (stays && x.endedAt) {
        const w = () => parseFloat(hit(c, 'r')!.style.width);
        expect(w()).toBeGreaterThan(24);   /* still as long as it had run, not cut to its 0.1 s at once */
      }
      expect(run()).toBe(0);
      cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals();
    }
  });
  it('a move to an empty domain cut short as the now line crosses it: no "Now" is left', async () => {
    const xs: SpanItem[] = [items[0], { id: 'n', laneId: 'main', startedAt: s(6), label: 'open', kind: 'tool' }];
    const r = await mount({ items: xs, now: s(8), domain: [s(0), s(4)] }), c = r.container;
    r.rerender(ui({ items: xs, now: s(8), domain: [s(10), s(14)] }));
    const word = () => c.querySelector('.sg-spanchart__now-text')!;
    for (let i = 0; i < 100 && word().getAttribute('visibility') === 'hidden'; i++) step();
    expect(word().getAttribute('visibility')).toBeNull();
    c.firstElementChild!.setAttribute('data-sg-reduce-motion', 'true');
    step();
    expect(c.querySelector('.sg-spanchart__none')).not.toBeNull();
    expect(word().getAttribute('visibility')).toBe('hidden');
  });
  it('a move turned to a bar shown now but hidden as the new move starts: the focus waits until it shows again', async () => {
    const xs: SpanItem[] = [
      { id: 'a', laneId: 'main', startedAt: s(0), endedAt: s(10), label: 'A' }, { id: 'b', laneId: 'main', startedAt: s(20), endedAt: s(21), label: 'B' },
      { id: 'c', laneId: 'sub', startedAt: s(-5), endedAt: s(30), label: 'C' },
    ];
    const r = await mount({ items: xs, now: s(30), domain: [s(0), s(10)] }), c = r.container;
    act(() => hit(c, 'a')!.focus());
    r.rerender(ui({ items: xs, now: s(30), domain: [s(19), s(24)] }));
    step();
    expect(document.activeElement).toBe(document.body);
    r.rerender(ui({ items: xs.map((x) => (x.id === 'c' ? { ...x, endedAt: undefined, status: 'skipped' } : x)) as SpanItem[], now: s(30), domain: [s(-6), s(-4)] }));
    expect(hit(c, 'c')!.style.visibility).toBe('hidden');
    expect(document.activeElement).toBe(document.body);
    run();
    expect(document.activeElement).toBe(hit(c, 'c'));
  });
  it('a running bar that ran on during a move, then closed there: it never jumps back', async () => {
    const xs = (end?: number): SpanItem[] => [{ id: 'r', laneId: 'main', startedAt: s(10), label: 'run', ...(end ? { endedAt: s(end) } : {}) }];
    const r = await mount({ items: xs(), now: s(20), domain: [s(0), s(40)] }), c = r.container;
    r.rerender(ui({ items: xs(), now: s(20), domain: [s(0), s(42)] }));
    step();
    r.rerender(ui({ items: xs(), now: s(30), domain: [s(0), s(42)] }));
    step();
    const w = () => { const b = hit(c, 'r')!; return parseFloat(b.style.width) * +(b.style.transform.match(/scaleX\(([-\d.]+)\)/)?.[1] ?? 1); };
    const before = w();
    r.rerender(ui({ items: xs(30), now: s(30), domain: [s(0), s(42)] }));
    expect(Math.abs(w() - before)).toBeLessThan(2);
    const seen: number[] = [];
    run(() => seen.push(w()));
    expect(Math.min(...seen)).toBeGreaterThan(before * 0.9);
  });
});
