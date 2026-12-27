/* SpanChart (#416): spans of time on lanes. The server's markup, statuses and their marks, levels and caption lines,
   the running end and its caption, names and descriptions, the keys of the picture and of the buttons, choosing,
   kinds hidden and shown, the domain, empty charts and the words in Korean. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { useLayoutEffect } from 'react';
import { SpanChart, type SpanChartProps, type SpanItem } from '../src';

/* the plot measures `W` px (a ResizeObserver that reports it at once); 700 px over 7 s is 100 px a second */
let RO: unknown, W = 700;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: W } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
let warnSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => { RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO; W = 700; warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { (globalThis as any).ResizeObserver = RO; warnSpy.mockRestore(); cleanup(); });

const T0 = 1765440000000, s = (sec: number) => T0 + sec * 1000;
const lanes = [{ id: 'main', label: 'Main' }, { id: 'sub', label: 'Sub-agent' }];
const items: SpanItem[] = [
  { id: 'a', laneId: 'main', startedAt: s(0), endedAt: s(2), label: 'Model call', kind: 'model' },
  { id: 'b', laneId: 'main', startedAt: s(2.5), endedAt: s(4), label: 'web_search', kind: 'tool', status: 'failed' },
  { id: 'c', laneId: 'sub', startedAt: s(1), endedAt: s(3), label: 'Plan', kind: 'model', status: 'stopped' },
  { id: 'd', laneId: 'sub', startedAt: s(3.5), label: 'run_tests', kind: 'tool' },
];
const kinds = [{ key: 'model', label: 'Model call' }, { key: 'tool', label: 'Tool run' }];
const base: SpanChartProps = { 'aria-label': 'Run', lanes, items, kinds, now: s(7), domain: [s(0), s(7)] };
const mount = async (p: Partial<SpanChartProps> = {}, dir?: 'rtl') => {
  const r = render(<div data-sg-reduce-motion="true" dir={dir}><SpanChart {...base} {...p} /></div>);
  await act(async () => {});
  await act(async () => {});
  return r.container;
};
/* a mark's body path: its horizontal extent (every x of M, H, L and an arc's end) and its top */
const xsOf = (d: string) => [...[...d.matchAll(/[MHL]([-\d.]+)/g)].map((m) => +m[1]), ...[...d.matchAll(/A[-\d.]+,[-\d.]+ [-\d.]+ [01] [01] ([-\d.]+)/g)].map((m) => +m[1])];
const body = (c: HTMLElement, id: string) => c.querySelector(`g[data-sid="${id}"] [data-part="body"]`)!.getAttribute('d')!;
const extent = (c: HTMLElement, id: string) => { const xs = xsOf(body(c, id)); return [Math.min(...xs), Math.max(...xs)]; };
const topOf = (c: HTMLElement, id: string) => +body(c, id).match(/^M[-\d.]+,([-\d.]+)/)![1];
const btn = (c: HTMLElement, name: string) => [...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].find((b) => b.getAttribute('aria-label') === name)!;
const desc = (c: HTMLElement, b: HTMLElement) => c.querySelector(`#${b.getAttribute('aria-describedby')}`)!.textContent;
const hitOf = (b: HTMLElement) => { const [, l, t] = b.style.transform.match(/translate\(([-\d.]+)px, ([-\d.]+)px\)/)!; return { left: +l, top: +t, width: parseFloat(b.style.width) }; };

describe('SpanChart: the server and the first render', () => {
  it('writes the lanes, the table and the reserved height, not the drawing', () => {
    const html = renderToString(<SpanChart {...base} />);
    expect(html).not.toContain('<svg');
    expect(html).toContain('<table class="sg-spanchart__table">');
    expect(html).toContain('Sub-agent');
    /* one level a lane (4 + 24 + 4); where an item runs, its caption line (16) and 4 px down to the bar, the bar 5 px
       into its hit area */
    expect(html).toContain(`height:${32 + 32 + 16 + 4 - 5}px`);
  });
  it('the table: every item with its lane, start, end, duration and status (in lane order, then by start)', () => {
    const html = renderToString(<SpanChart {...base} />);
    const div = document.createElement('div'); div.innerHTML = html;
    const heads = [...div.querySelectorAll('thead th')].map((t) => t.textContent);
    expect(heads).toEqual(['Lane', 'Start', 'End', 'Duration', 'Status', 'Series']);
    const rows = [...div.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent));
    expect(rows.map((r) => r[0])).toEqual(['Model call', 'web_search', 'Plan', 'run_tests']);
    expect(rows[0]).toEqual(['Model call', 'Main', '0 seconds', '2 seconds', '2 seconds', 'Done', 'Model call']);
    expect(rows[1][5]).toBe('Failed');
    /* running: no end, the time so far from now (7 s − 3.5 s) */
    expect(rows[3]).toEqual(['run_tests', 'Sub-agent', '3.5 seconds', '—', '3.5 seconds so far', 'Running', 'Tool run']);
  });
  it("clock times wait for hydration unless a time zone is given (the server's zone is not the reader's)", () => {
    const cell = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; return d.querySelector('tbody tr td:nth-of-type(2)')!.textContent; };
    expect(cell(renderToString(<SpanChart {...base} time="clock" />))).toBe('');
    expect(cell(renderToString(<SpanChart {...base} time="clock" timeZone="UTC" locale="en-GB" />))).toBe('8:00:00');
  });
});

describe('SpanChart: statuses and their marks', () => {
  it('left out: running without an end, done with one; running with an end is read as done, with a warning', async () => {
    const c = await mount({ items: [
      { id: 'x', laneId: 'main', startedAt: s(0), label: 'open' },
      { id: 'y', laneId: 'main', startedAt: s(1), endedAt: s(2), label: 'closed' },
      { id: 'z', laneId: 'sub', startedAt: s(1), endedAt: s(2), label: 'both', status: 'running' },
    ], selectable: true });
    expect(c.querySelector('g[data-sid="x"]')!.getAttribute('data-status')).toBe('running');
    expect(c.querySelector('g[data-sid="y"]')!.getAttribute('data-status')).toBe('done');
    expect(c.querySelector('g[data-sid="z"]')!.getAttribute('data-status')).toBe('done');
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('item "z" is running and has an end'));
  });
  it('a finished item without an end is a diamond at its start, read as "duration unknown"; skipped is a hollow marker', async () => {
    const c = await mount({ selectable: true, items: [
      { id: 'u', laneId: 'main', startedAt: s(2), label: 'deploy', status: 'done' },
      { id: 'k', laneId: 'sub', startedAt: s(3), label: 'lint', status: 'skipped' },
    ] });
    expect(c.querySelector('g[data-sid="u"]')!.getAttribute('data-form')).toBe('unknown');
    expect(c.querySelector('g[data-sid="k"]')!.getAttribute('data-form')).toBe('skip');
    /* centred on its start: 200 px */
    expect(extent(c, 'u')).toEqual([193.5, 206.5]);
    expect(desc(c, btn(c, 'deploy, Main'))).toBe('Done, started at 2 seconds, duration unknown');
    expect(desc(c, btn(c, 'lint, Sub-agent'))).toBe('Not run, started at 3 seconds');
  });
  it('a bar spans its true times; a done end is rounded, a stopped one square; failed carries the glyph at its end', async () => {
    const c = await mount();
    expect(extent(c, 'a')).toEqual([0, 200]);
    expect(body(c, 'a')).toContain('A6,6');
    expect(body(c, 'c')).not.toContain('A');
    expect(c.querySelector('g[data-sid="b"] [data-part="glyph"]')!.getAttribute('transform')).toMatch(/^translate\(400 /);
    expect(c.querySelector('g[data-sid="a"] [data-part="glyph"]')).toBeNull();
  });
  it('a span under 8 px is an 8 px capsule centred on its time', async () => {
    const c = await mount({ items: [{ id: 'q', laneId: 'main', startedAt: s(1), endedAt: s(1.02), label: 'grep' }] });
    expect(extent(c, 'q')).toEqual([97, 105]);
  });
  it('items with bad times, or on no known lane, are listed in the table and not drawn', async () => {
    const c = await mount({ items: [
      { id: 'ok', laneId: 'main', startedAt: s(1), endedAt: s(2), label: 'ok' },
      { id: 'back', laneId: 'main', startedAt: s(3), endedAt: s(2), label: 'backwards' },
      { id: 'nan', laneId: 'main', startedAt: Number.NaN, label: 'nan' },
      { id: 'lost', laneId: 'nowhere', startedAt: s(1), endedAt: s(2), label: 'lost' },
    ] });
    expect([...c.querySelectorAll('g[data-sid]')].map((g) => g.getAttribute('data-sid'))).toEqual(['ok']);
    expect([...c.querySelectorAll('tbody th')].map((t) => t.textContent)).toEqual(['ok', 'backwards', 'nan', 'lost']);
  });
});

describe('SpanChart: the running end, its caption and the now line', () => {
  it('the bar ends square on the now line; "Running" ends 4 px before it, 4 px above the bar', async () => {
    const c = await mount({ now: s(5) });
    expect(extent(c, 'd')).toEqual([350, 500]);
    expect(body(c, 'd')).not.toContain('A');
    expect(c.querySelector('.sg-spanchart__plot line.sg-spanchart__now')!.getAttribute('x1')).toBe('500.5');
    const cap = c.querySelector('text[data-cap="d"]')!;
    expect(cap.textContent).toBe('Running');
    expect(cap.getAttribute('x')).toBe('496');
    expect(cap.getAttribute('text-anchor')).toBe('end');
    /* the caption line (16 px, centred on y) ends 4 px above the bar */
    expect(+cap.getAttribute('y')! + 8).toBe(topOf(c, 'd') - 4);
  });
  it('with no room before the now line, the caption goes 4 px past it', async () => {
    const c = await mount({ now: s(0.3), items: [{ id: 'r', laneId: 'main', startedAt: s(0), label: 'early' }] });
    const cap = c.querySelector('text[data-cap="r"]')!;
    expect(cap.getAttribute('text-anchor')).toBe('start');
    expect(cap.getAttribute('x')).toBe('35');
  });
  it('now past the domain: no now line, and the caption ends at the cut edge over the part that shows', async () => {
    const c = await mount({ now: s(9) });
    expect([...c.querySelectorAll('line.sg-spanchart__now')].every((l) => l.getAttribute('visibility') === 'hidden')).toBe(true);
    expect(c.querySelector('.sg-spanchart__now-text')!.getAttribute('visibility')).toBe('hidden');
    expect(extent(c, 'd')).toEqual([350, 700]);
    const cap = c.querySelector('text[data-cap="d"]')!;
    expect([cap.getAttribute('x'), cap.getAttribute('text-anchor')]).toEqual(['700', 'end']);
  });
  it('"Now" under the plot, kept 4 px inside it; none when nothing runs', async () => {
    const c = await mount({ now: s(7) });
    const now = c.querySelector('.sg-spanchart__now-text')!;
    expect(now.textContent).toBe('Now');
    /* "Now" is about 19.5 px wide (the estimate without a canvas): its centre at most 700 − 4 − 9.75 */
    expect(+now.getAttribute('x')!).toBeLessThanOrEqual(700 - 4 - 19.5 / 2 + 0.01);
    const none = await mount({ items: items.slice(0, 3) });
    expect(none.querySelector('.sg-spanchart__now-text')).toBeNull();
    expect(none.querySelector('.sg-spanchart__foot')).toBeNull();
  });
  it('a change of now alone redraws the running end at once', async () => {
    const r = render(<div data-sg-reduce-motion="false"><SpanChart {...base} now={s(5)} /></div>);
    await act(async () => {}); await act(async () => {});
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} now={s(6)} /></div>);
    await act(async () => {});
    expect(extent(r.container, 'd')).toEqual([350, 600]);
  });
});

describe('SpanChart: levels, hit areas and caption lines', () => {
  const crowd: SpanItem[] = [
    { id: 'l1', laneId: 'main', startedAt: s(0), endedAt: s(3), label: 'long' },
    { id: 'l2', laneId: 'main', startedAt: s(1), endedAt: s(2), label: 'inside' },
    { id: 'l3', laneId: 'main', startedAt: s(3.05), endedAt: s(3.08), label: 'tiny' },
    { id: 'l4', laneId: 'main', startedAt: s(3.1), endedAt: s(3.12), label: 'tiny 2' },
    { id: 'r1', laneId: 'sub', startedAt: s(0), endedAt: s(4), label: 'done' },
    { id: 'r2', laneId: 'sub', startedAt: s(2), label: 'run 1' },
    { id: 'r3', laneId: 'sub', startedAt: s(3), label: 'run 2' },
  ];
  const apart = (hits: { left: number; top: number; width: number }[]) => {
    /* every target reachable */
    for (const h of hits) expect(h.width).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
      const a = hits[i], b = hits[j];
      expect(a.left + a.width <= b.left + 0.01 || b.left + b.width <= a.left + 0.01 || a.top + 24 <= b.top || b.top + 24 <= a.top).toBe(true);
    }
  };
  it('items stack only when their times overlap; close ones share a level, their hit areas meeting between the marks (#531)', async () => {
    const c = await mount({ items: crowd, selectable: true });
    const hits = [...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].map(hitOf);
    apart(hits);
    /* l2 inside l1: the next level; l3 and l4 (5 px and 2 px, after l1's end) on l1's level, however close */
    expect(topOf(c, 'l2') - topOf(c, 'l1')).toBe(24);
    expect(topOf(c, 'l3')).toBe(topOf(c, 'l1'));
    expect(topOf(c, 'l4')).toBe(topOf(c, 'l1'));
    /* the capsules stop 1 px short of the moments halfway between neighbours: l1|l3 at 3.025 s (302.5 px), l3|l4 at
       3.09 s (309 px) */
    expect(extent(c, 'l3')).toEqual([303.5, 308]);
    expect(extent(c, 'l4')).toEqual([310, 315]);
    /* the hit areas meet in the gap between the marks as drawn, as evenly as it allows (neither can keep 24 px): l1
       (to 300) and l3 (from 303.5) at 300, the gap all l3's; l3 (to 308) and l4 (from 310) at 310; l4's, cut there,
       grows back to 24 px on its free side */
    const h = (n: string) => hitOf(btn(c, `${n}, Main`));
    expect([h('long').left, h('long').left + h('long').width]).toEqual([0, 300]);
    expect([h('tiny').left, h('tiny').left + h('tiny').width]).toEqual([300, 310]);
    expect([h('tiny 2').left, h('tiny 2').left + h('tiny 2').width]).toEqual([310, 334]);
    /* a lone mark's hit area is still 24 px at least */
    expect(h('inside').width).toBe(100);
  });
  it('right to left: the split hit areas are mirrored with the drawing', async () => {
    const c = await mount({ items: crowd, selectable: true }, 'rtl');
    const h = (n: string) => hitOf(btn(c, `${n}, Main`));
    expect([h('tiny').left, h('tiny').width]).toEqual([700 - 310, 10]);
    expect(h('tiny 2').left + h('tiny 2').width).toBe(700 - 310);
  });
  it('the issue\'s calls: one level, but for the call that ran while another did; the keys visit every bar (#531)', async () => {
    W = 600;
    const xs: SpanItem[] = Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, laneId: 'main', label: `call ${i + 1}`, startedAt: s(i * 10), endedAt: s(i * 10 + 1) }));
    xs.push({ id: 'd1', laneId: 'main', label: 'call 11', startedAt: s(50.5), endedAt: s(51.2) }, { id: 'd2', laneId: 'main', label: 'call 12', startedAt: s(51.4), endedAt: s(52) }, { id: 'd3', laneId: 'main', label: 'call 13', startedAt: s(52.2), endedAt: s(53) });
    const c = await mount({ lanes: [lanes[0]], items: xs, now: undefined, domain: undefined, kinds: undefined, onItemActivate: () => {} });
    const tops = new Set(xs.map((x) => topOf(c, x.id)));
    /* call 11 (50.5–51.2 s) overlaps call 6 (50–51 s): two levels, the second holding call 11 alone; calls 12 and 13
       sit beside call 6 */
    expect(tops.size).toBe(2);
    for (const x of xs) if (x.id !== 'd1') expect(topOf(c, x.id)).toBe(topOf(c, 'c0'));
    expect(topOf(c, 'd1') - topOf(c, 'c0')).toBe(24);
    const hits = [...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].map(hitOf);
    expect(hits).toHaveLength(13);
    apart(hits);
    /* no two marks on a level overlap */
    const row = ['c5', 'd2', 'd3', 'c6'].map((id) => extent(c, id));
    for (let i = 1; i < row.length; i++) expect(row[i][0]).toBeGreaterThanOrEqual(row[i - 1][1] + 2 - 1e-9);
    /* → from the first visits every bar of the lane, by start */
    act(() => btn(c, 'call 1, Main').focus());
    const seen = [document.activeElement!.getAttribute('aria-label')];
    for (let i = 0; i < 13; i++) { fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' }); seen.push(document.activeElement!.getAttribute('aria-label')); }
    expect(seen.slice(0, 13)).toEqual(['call 1', 'call 2', 'call 3', 'call 4', 'call 5', 'call 6', 'call 11', 'call 12', 'call 13', 'call 7', 'call 8', 'call 9', 'call 10'].map((n) => `${n}, Main`));
    expect(seen[13]).toBe('call 10, Main');
  });
  it('touching spans share a level; an instant touching another item, equal starts and a running item stack', async () => {
    const xs: SpanItem[] = [
      /* a then b: b starts as a ends */
      { id: 'a', laneId: 'main', startedAt: s(0), endedAt: s(1), label: 'a' },
      { id: 'b', laneId: 'main', startedAt: s(1), endedAt: s(2), label: 'b' },
      /* skipped at b's end: an instant touching b, a level up */
      { id: 'k', laneId: 'main', startedAt: s(2), label: 'k', status: 'skipped' },
      /* c and e start together: e a level up (k's level is free again after 2 s) */
      { id: 'c', laneId: 'main', startedAt: s(3), endedAt: s(4), label: 'c' },
      { id: 'e', laneId: 'main', startedAt: s(3), endedAt: s(3.5), label: 'e' },
      /* running from 4.5 s: whatever starts after it, while it runs, stacks */
      { id: 'r', laneId: 'sub', startedAt: s(4.5), label: 'r' },
      { id: 'f', laneId: 'sub', startedAt: s(5), endedAt: s(5.5), label: 'f' },
    ];
    const c = await mount({ items: xs, now: s(6), selectable: true });
    expect(topOf(c, 'b')).toBe(topOf(c, 'a'));
    expect(topOf(c, 'k')).not.toBe(topOf(c, 'b'));
    expect(topOf(c, 'c')).toBe(topOf(c, 'a'));
    expect(topOf(c, 'e') - topOf(c, 'c')).toBe(24);
    expect(topOf(c, 'f')).not.toBe(topOf(c, 'r'));
    apart([...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].map(hitOf));
  });
  it('a failed capsule keeps its glyph in its own hit area: the split is in the gap between the glyph and the next bar', async () => {
    const xs: SpanItem[] = [
      { id: 'f', laneId: 'main', startedAt: s(1.2), endedAt: s(1.22), label: 'f', status: 'failed' },
      { id: 'b', laneId: 'main', startedAt: s(1.35), endedAt: s(2), label: 'b' },
    ];
    const c = await mount({ items: xs, selectable: true });
    expect(topOf(c, 'b')).toBe(topOf(c, 'f'));
    /* f: an 8 px capsule (117–125), its glyph's disc to 133; b from 135: they meet halfway in the gap, at 134 (both
       keep 24 px), and f's grows back to 24 px on its free side */
    expect(extent(c, 'f')).toEqual([117, 125]);
    const f = hitOf(btn(c, 'f, Main')), b = hitOf(btn(c, 'b, Main'));
    expect([f.left, f.left + f.width]).toEqual([110, 134]);
    expect([b.left, b.left + b.width]).toEqual([134, 200]);
  });
  it('no target is lost: a glyph reaching past the next mark leaves it a target of its own (review, #531)', async () => {
    /* at 100 px/s: a failed span ending at 100 px, then a 1 px span and a long one right after it */
    const xs: SpanItem[] = [
      { id: 'f', laneId: 'main', startedAt: s(0), endedAt: s(1), label: 'f', status: 'failed' },
      { id: 'm', laneId: 'main', startedAt: s(1), endedAt: s(1.01), label: 'm' },
      { id: 'b', laneId: 'main', startedAt: s(1.01), endedAt: s(1.5), label: 'b' },
      { id: 'k1', laneId: 'sub', startedAt: s(2), label: 'k1', status: 'skipped' },
      { id: 'k2', laneId: 'sub', startedAt: s(2.03), label: 'k2', status: 'skipped' },
      { id: 'k3', laneId: 'sub', startedAt: s(2.06), label: 'k3', status: 'skipped' },
    ];
    const c = await mount({ items: xs, selectable: true });
    expect(new Set(['f', 'm', 'b'].map((id) => topOf(c, id))).size).toBe(1);
    const hs = [...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].map(hitOf);
    apart(hs);
    /* each target holds its own mark's middle */
    for (const id of ['f', 'm', 'b']) {
      const [x0, x1] = extent(c, id), mid = (x0 + x1) / 2, h = hitOf(btn(c, `${id}, Main`));
      expect(h.left < mid && mid < h.left + h.width, id).toBe(true);
    }
  });
  it('where both can keep 24 px within the gap between the marks, both do (round 3)', async () => {
    /* at 100 px/s: a capsule at 0.04 s (0–8 px, its area 0–24 at the plot's edge) and a bar from 0.23 s (23 px): the
       gap 8–23 cannot give 24 px to both; the first gets all of it it can (to 23), the second keeps its bar */
    const xs: SpanItem[] = [
      { id: 'a', laneId: 'main', startedAt: s(0.02), endedAt: s(0.06), label: 'a' },
      { id: 'b', laneId: 'main', startedAt: s(0.23), endedAt: s(1), label: 'b' },
      /* a capsule at 3 s (296–304) and a bar from 3.4 s: the gap 304–340 leaves both 24 px */
      { id: 'p', laneId: 'sub', startedAt: s(2.98), endedAt: s(3.02), label: 'p' },
      { id: 'q', laneId: 'sub', startedAt: s(3.2), endedAt: s(3.4), label: 'q' },
    ];
    const c = await mount({ items: xs, selectable: true });
    const h = (n: string) => hitOf(btn(c, n));
    expect([h('a, Main').left, h('a, Main').left + h('a, Main').width]).toEqual([0, 23]);
    expect(h('b, Main').left).toBe(23);
    expect(h('p, Sub-agent').width).toBeGreaterThanOrEqual(24);
    expect(h('q, Sub-agent').width).toBeGreaterThanOrEqual(24);
    apart([...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].map(hitOf));
  });
  it('the split counts the room a target grows into: both keep 24 px when a free side allows it (round 4)', async () => {
    /* at 100 px/s: a 2 px span at the plot's start (area 0–24) and an 8 px bar at 25–33 (area 17–41): split at 24,
       the bar's area grows right to 48 */
    const xs: SpanItem[] = [
      { id: 'a', laneId: 'main', startedAt: s(0), endedAt: s(0.02), label: 'a' },
      { id: 'b', laneId: 'main', startedAt: s(0.25), endedAt: s(0.33), label: 'b' },
    ];
    const c = await mount({ items: xs, selectable: true });
    const a = hitOf(btn(c, 'a, Main')), b = hitOf(btn(c, 'b, Main'));
    expect([a.left, a.left + a.width]).toEqual([0, 24]);
    expect([b.left, b.left + b.width]).toEqual([24, 48]);
  });
  it('marks closer than a pixel: every target at least 1 px, none overlapping (round 3)', async () => {
    const xs: SpanItem[] = [0, 1, 2, 3, 4].map((k) => ({ id: `k${k}`, laneId: 'main', startedAt: s(2 + k * 0.001), endedAt: s(2 + k * 0.001 + 0.0005), label: `k${k}` }));
    xs.push({ id: 'z', laneId: 'sub', startedAt: s(0), label: 'z', status: 'skipped' }, { id: 'y', laneId: 'sub', startedAt: s(0.001), label: 'y' });
    const c = await mount({ items: xs, selectable: true, now: s(0.002) });
    apart([...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].map(hitOf));
  });
  it.each([['900 marks over the 700 px plot', 900, 0, 7 / 900], ['300 marks in 30 px of it', 300, 1, 0.001], ['300 marks at its end', 300, 6.4, 0.002]])('a crowd, %s: each target holds its own mark, inside the plot (R-067)', async (_, n, from, step) => {
    const xs: SpanItem[] = Array.from({ length: n }, (_, k) => ({ id: `k${k}`, laneId: 'main', startedAt: s(from + k * step), endedAt: s(from + (k + 1) * step), label: `k${k}` }));
    const c = await mount({ items: xs, selectable: true });
    const w = 700, hits = new Map([...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].map((b) => [b.dataset.id, hitOf(b)]));
    /* every mark read in one pass (a query for each is slow with 900), and the faults gathered for one expectation */
    const marks = new Map([...c.querySelectorAll<SVGElement>('g[data-sid] [data-part="body"]')].map((e) => { const px = xsOf(e.getAttribute('d')!); return [e.closest<SVGElement>('g[data-sid]')!.dataset.sid, (Math.min(...px) + Math.max(...px)) / 2]; }));
    const faults: string[] = [];
    let end = 0;
    for (const x of xs) {
      const h = hits.get(x.id)!, mid = Math.min(w, Math.max(0, marks.get(x.id)!)), to = h.left + h.width;
      if (!(h.left >= end - 0.02)) faults.push(`${x.id} starts at ${h.left}, before the one before ends at ${end}`);
      if (!(mid >= h.left - 0.02 && mid <= to + 0.02)) faults.push(`${x.id} at ${mid}, its target ${h.left} to ${to}`);
      end = to;
    }
    expect([marks.size, hits.size, faults]).toEqual([n, n, []]);
    expect(end).toBeLessThanOrEqual(w + 0.02);
  });
  /* skipped marks at these px, on a plot of 700 px (100 px to the second) */
  const dots = async (xs: number[]) => {
    const c = await mount({ items: xs.map((x, k) => ({ id: `k${k}`, laneId: 'main', startedAt: s(x / 100), label: `k${k}`, status: 'skipped' })), selectable: true });
    const hits = new Map([...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].map((b) => [b.dataset.id, hitOf(b)]));
    return xs.map((_, k) => { const h = hits.get(`k${k}`)!; return [h.left, h.left + h.width]; });
  };
  it('a crowd that would be pushed just outside the plot is not pushed (R-067)', async () => {
    const hits = await dots(Array.from({ length: 701 }, (_, k) => k * 0.998));
    expect(Math.min(...hits.map(([a]) => a))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...hits.map(([, b]) => b))).toBeLessThanOrEqual(700.02);
  });
  it('a crowd leaves the 1 px of marks elsewhere on its level alone (R-067)', async () => {
    const hits = await dots([100, 100.1, 100.2, 100.3, 100.4, 699.9, 700]);
    expect(hits[2][1] - hits[2][0]).toBeLessThan(1);
    for (const [a, b] of hits.slice(5)) expect(b - a).toBeGreaterThanOrEqual(0.99);
  });
  it('no target is ever 0 px wide, marks that share a middle included (R-067)', async () => {
    for (const [a, b] of await dots([0, 0, 0, 0, 0, 0.1])) expect(b - a).toBeGreaterThan(0);
  });
  it('the arrows between lanes read a skipped item as an instant, whatever end it carries', async () => {
    const xs: SpanItem[] = [
      { id: 'x', laneId: 'main', startedAt: s(2), endedAt: s(2.5), label: 'x' },
      { id: 'k', laneId: 'sub', startedAt: s(1), endedAt: s(3), label: 'k', status: 'skipped' },
      { id: 'r', laneId: 'sub', startedAt: s(1.9), endedAt: s(2.4), label: 'r' },
    ];
    const c = await mount({ items: xs, selectable: true });
    act(() => btn(c, 'x, Main').focus());
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(document.activeElement!.getAttribute('aria-label')).toBe('r, Sub-agent');
  });
  it('the arrows between lanes read an end as outside its span, as the levels do', async () => {
    const xs: SpanItem[] = [
      { id: 'x', laneId: 'main', startedAt: s(1), endedAt: s(2), label: 'x' },
      { id: 'p', laneId: 'sub', startedAt: s(0), endedAt: s(1), label: 'p' },
      { id: 'q', laneId: 'sub', startedAt: s(1), endedAt: s(3), label: 'q' },
    ];
    const c = await mount({ items: xs, selectable: true });
    act(() => btn(c, 'x, Main').focus());
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect(document.activeElement!.getAttribute('aria-label')).toBe('q, Sub-agent');
  });
  it('a running capsule close after a done span stops short of the boundary between them', async () => {
    const xs: SpanItem[] = [
      { id: 'a', laneId: 'main', startedAt: s(0), endedAt: s(1), label: 'a' },
      { id: 'r', laneId: 'main', startedAt: s(1.02), label: 'r' },
    ];
    const c = await mount({ items: xs, now: s(1.05), selectable: true });
    /* one level; the boundary at 1.01 s (101 px): r's capsule from 102 px to now (105 px), not 8 px back over a */
    expect(topOf(c, 'r')).toBe(topOf(c, 'a'));
    expect(extent(c, 'r')).toEqual([102, 105]);
    apart([...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].map(hitOf));
  });
  it('two running at once in a lane: each on its own level with its own caption line, clear of every focus ring', async () => {
    const c = await mount({ items: crowd, selectable: true, now: s(5) });
    const caps = [...c.querySelectorAll('text[data-cap]')].map((t) => +t.getAttribute('y')!);
    expect(caps).toHaveLength(2);
    const lines = caps.map((y) => [y - 8, y + 8]);
    /* each bar's ring is drawn 2 px clear of it, 2 px wide: it reaches 4 px past the bar's top and bottom (the e2e
       suite reads the drawn ring) */
    const bs = [...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')];
    for (const b of bs) {
      const id = b.dataset.id!, top = topOf(c, id), ring = [top - 4, top + 14 + 4];
      for (const [a, z] of lines) expect(ring[0] < z - 0.01 && ring[1] > a + 0.01, `${id} ring ${ring} × line ${a}–${z}`).toBe(false);
      /* the hit area holds the ring: the bar 5 px in from its top and bottom */
      expect(hitOf(b).top).toBe(top - 5);
    }
    /* a caption line ends 4 px above its running bar */
    expect(caps.map((y) => y + 8).sort()).toEqual([topOf(c, 'r2') - 4, topOf(c, 'r3') - 4].sort());
  });
});

describe('SpanChart: a picture (not actionable)', () => {
  it('one tab stop, role img, named; the table outside it', async () => {
    const c = await mount();
    const plot = c.querySelector('.sg-spanchart__plot')!;
    expect(plot.getAttribute('role')).toBe('img');
    expect(plot.getAttribute('aria-label')).toBe('Run');
    expect(plot.getAttribute('tabindex')).toBe('0');
    expect(c.querySelectorAll('button.sg-spanchart__hit')).toHaveLength(0);
    expect(plot.querySelector('table')).toBeNull();
  });
  it('arrows walk by start across lanes and announce the item; Home/End; Escape clears', async () => {
    const c = await mount();
    const plot = c.querySelector<HTMLElement>('.sg-spanchart__plot')!, live = c.querySelector('[aria-live]')!;
    act(() => plot.focus());
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(live.textContent).toBe('Model call, Main: Model call, Done, started at 0 seconds, ended at 2 seconds, 2 seconds');
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(live.textContent).toMatch(/^Plan, Sub-agent: Model call, Stopped/);
    fireEvent.keyDown(plot, { key: 'End' });
    expect(live.textContent).toBe('run_tests, Sub-agent: Tool run, Running, started at 3.5 seconds, 3.5 seconds so far');
    expect(c.querySelector('.sg-spanchart__focus')).not.toBeNull();
    expect(fireEvent.keyDown(plot, { key: 'Escape' })).toBe(false);   /* taken (preventDefault) */
    expect(live.textContent).toBe('');
    /* nothing active: Escape is left to what is around (a dialog's layer, which skips a key already taken) */
    expect(fireEvent.keyDown(plot, { key: 'Escape' })).toBe(true);
  });
  it('selected without selectable marks the item and keeps the picture', async () => {
    const c = await mount({ selected: 'b' });
    expect(c.querySelector('g[data-sid="b"]')!.hasAttribute('data-chosen')).toBe(true);
    expect(c.querySelector('g[data-sid="b"] [data-part="ring"]')).not.toBeNull();
    expect(c.querySelector('.sg-spanchart__plot')!.getAttribute('role')).toBe('img');
  });
});

describe('SpanChart: buttons (selectable or onItemActivate)', () => {
  it('a group of buttons named by label then lane, one tab stop, the chosen one aria-current', async () => {
    const c = await mount({ selectable: true, defaultSelected: 'c' });
    const group = c.querySelector('.sg-spanchart__plot')!;
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBe('Run');
    const bs = [...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')];
    expect(bs.map((b) => b.getAttribute('aria-label'))).toEqual(['Model call, Main', 'web_search, Main', 'Plan, Sub-agent', 'run_tests, Sub-agent']);
    expect(bs.filter((b) => b.tabIndex === 0).map((b) => b.getAttribute('aria-label'))).toEqual(['Plan, Sub-agent']);
    expect(btn(c, 'Plan, Sub-agent').getAttribute('aria-current')).toBe('true');
    expect(bs.filter((b) => b.hasAttribute('aria-pressed'))).toHaveLength(0);
    expect(desc(c, btn(c, 'web_search, Main'))).toBe('Tool run, Failed, started at 2.5 seconds, ended at 4 seconds, 1.5 seconds');
  });
  it('onItemActivate on every press, onSelectedChange only when the choice changes', async () => {
    const act1 = vi.fn(), change = vi.fn();
    const c = await mount({ selectable: true, onItemActivate: act1, onSelectedChange: change });
    fireEvent.click(btn(c, 'Plan, Sub-agent'));
    fireEvent.click(btn(c, 'Plan, Sub-agent'));
    expect(act1).toHaveBeenCalledTimes(2);
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith('c', items[2]);
    expect(btn(c, 'Plan, Sub-agent').getAttribute('aria-current')).toBe('true');
  });
  it('onItemActivate alone makes buttons, and chooses nothing', async () => {
    const act1 = vi.fn();
    const c = await mount({ onItemActivate: act1 });
    fireEvent.click(btn(c, 'Model call, Main'));
    expect(act1).toHaveBeenCalledWith(items[0]);
    expect(c.querySelectorAll('[aria-current]')).toHaveLength(0);
  });
  it('←/→ within the lane, ↑/↓ to the overlapping item of the next lane, Home/End, Ctrl+Home/End', async () => {
    const c = await mount({ selectable: true });
    const focus = (n: string) => { act(() => btn(c, n).focus()); };
    const key = (k: string, o: object = {}) => { fireEvent.keyDown(document.activeElement!, { key: k, ...o }); return document.activeElement!.getAttribute('aria-label'); };
    focus('Model call, Main');
    expect(key('ArrowRight')).toBe('web_search, Main');
    expect(key('ArrowRight')).toBe('web_search, Main');
    expect(key('ArrowLeft')).toBe('Model call, Main');
    /* down from 0 s: Plan (1–3 s) does not overlap 0 s; the nearest start is Plan's */
    expect(key('ArrowDown')).toBe('Plan, Sub-agent');
    /* up from Plan (1 s): Model call (0–2 s) overlaps it */
    expect(key('ArrowUp')).toBe('Model call, Main');
    expect(key('End')).toBe('web_search, Main');
    expect(key('Home')).toBe('Model call, Main');
    expect(key('End', { ctrlKey: true })).toBe('run_tests, Sub-agent');
    expect(key('Home', { ctrlKey: true })).toBe('Model call, Main');
    /* the tab stop follows the focus */
    expect(btn(c, 'Model call, Main').tabIndex).toBe(0);
  });
  it('right to left: the drawing is mirrored and ←/→ follow it', async () => {
    const c = await mount({ selectable: true }, 'rtl');
    /* the marks' group is mirrored; a hit area is placed from the right */
    expect(c.querySelector('.sg-spanchart__svg > g[transform]')!.getAttribute('transform')).toBe('translate(700 0) scale(-1 1)');
    expect(hitOf(btn(c, 'Model call, Main')).left).toBe(500);
    act(() => btn(c, 'Model call, Main').focus());
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(document.activeElement!.getAttribute('aria-label')).toBe('web_search, Main');
  });
});

describe('SpanChart: kinds and the legend', () => {
  it('keys for the kinds present; hiding one takes its items out, one stays; the tab stop moves within the lane', async () => {
    const c = await mount({ selectable: true });
    const keys = [...c.querySelectorAll<HTMLButtonElement>('.sg-chart__key')];
    expect(keys.map((k) => k.textContent)).toEqual(['Model call', 'Tool run']);
    act(() => btn(c, 'web_search, Main').focus());
    act(() => { keys[1].click(); });
    await act(async () => {});
    expect(c.querySelector('g[data-sid="b"]')).toBeNull();
    expect(c.querySelector('g[data-sid="d"]')).toBeNull();
    /* the tab stop was web_search: now the nearest visible item in its lane */
    expect(btn(c, 'Model call, Main').tabIndex).toBe(0);
    act(() => { keys[0].click(); });
    expect(keys[0].getAttribute('aria-pressed')).toBe('true');
    /* the table keeps every item */
    expect(c.querySelectorAll('tbody tr')).toHaveLength(4);
  });
  it('one kind among the items: no legend; no kinds: every bar the first chart colour', async () => {
    const c = await mount({ kinds: undefined });
    expect(c.querySelector('.sg-chart__legend')).toBeNull();
    expect(new Set([...c.querySelectorAll<SVGGElement>('g[data-sid]')].map((g) => g.style.getPropertyValue('--_c')))).toEqual(new Set(['var(--sg-chart-1)']));
  });
});

describe('SpanChart: now and the domain', () => {
  it('left out, now is the latest time among the items and the axis reaches it', async () => {
    const c = await mount({ now: undefined, domain: undefined });
    /* latest: 4 s (b's end); the running item d (from 3.5 s) ends there, on the plot's end */
    expect(extent(c, 'd')).toEqual([612.5, 700]);
  });
  it('an explicit domain that is not finite and increasing is ignored, with a warning', async () => {
    const c = await mount({ domain: [s(5), s(1)] });
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('`domain`'));
    /* the default: 0 to max(4 s, now 7 s) */
    expect(extent(c, 'a')).toEqual([0, 200]);
  });
  it('items wholly outside the domain are not drawn nor reached by the keys, and stay in the table', async () => {
    const c = await mount({ domain: [s(2.2), s(7)] });
    expect(c.querySelector('g[data-sid="a"]')).toBeNull();
    const plot = c.querySelector<HTMLElement>('.sg-spanchart__plot')!;
    fireEvent.keyDown(plot, { key: 'Home' });
    expect(c.querySelector('[aria-live]')!.textContent).toMatch(/^Plan, Sub-agent/);
    expect(c.querySelectorAll('tbody tr')).toHaveLength(4);
  });
  it('elapsed ticks read from the domain start; clock ticks are times of day', async () => {
    const c = await mount();
    expect([...c.querySelectorAll('.sg-spanchart__axis text.sg-chart__tick:not([data-probe])')].map((t) => t.textContent)).toEqual(['0s', '1s', '2s', '3s', '4s', '5s', '6s', '7s']);
    const k = await mount({ time: 'clock', timeZone: 'UTC', locale: 'en-GB' });
    expect([...k.querySelectorAll('.sg-spanchart__axis text.sg-chart__tick:not([data-probe])')][1].textContent).toBe('8:00:01');
  });
});

describe('SpanChart: empty', () => {
  it('no lanes: the empty figure, "No data", no tab stop', async () => {
    const c = await mount({ lanes: [] });
    expect(c.querySelector('figure')!.getAttribute('aria-label')).toBe('Run: no data');
    expect(c.querySelector('.sg-spanchart__empty')!.textContent).toBe('No data');
    expect(c.querySelector('[tabindex]')).toBeNull();
  });
  it('lanes with nothing to draw: the names stay, "No spans", no tab stop', async () => {
    const c = await mount({ items: [] });
    expect([...c.querySelectorAll('.sg-spanchart__lane')].map((l) => l.textContent)).toEqual(['Main', 'Sub-agent']);
    expect(c.querySelector('.sg-spanchart__none')!.textContent).toBe('No spans');
    expect(c.querySelector('[tabindex]')).toBeNull();
  });
  it('a lane given twice: the later one is left out, with a warning', async () => {
    const c = await mount({ lanes: [...lanes, { id: 'main', label: 'Again' }] });
    expect(c.querySelectorAll('.sg-spanchart__lane')).toHaveLength(2);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('lane "main" is given twice'));
  });
});

describe('SpanChart: lanes and data that come and go', () => {
  const flush = async () => { await act(async () => {}); await act(async () => {}); };
  it('mounted with no lanes, it draws once lanes arrive; again after none, and again after lanes', async () => {
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} lanes={[]} /></div>);
    await flush();
    expect(r.container.querySelector('.sg-spanchart__empty')).not.toBeNull();
    for (const ls of [lanes, [], lanes]) {
      r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} lanes={ls} /></div>);
      await flush();
      expect(r.container.querySelectorAll('g[data-sid]')).toHaveLength(ls.length ? 4 : 0);
      expect(!!r.container.querySelector('.sg-spanchart__empty')).toBe(ls.length === 0);
    }
    /* and a new width still reaches the plot mounted last */
    W = 350;
    r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} lanes={[...lanes]} /></div>);
    await flush();
    expect(extent(r.container, 'a')[1]).toBeLessThanOrEqual(200);
  });
  it('a lane added while a move runs is drawn at once, with no error (motion on)', async () => {
    const r = render(<div data-sg-reduce-motion="false"><SpanChart {...base} /></div>);
    await flush();
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} domain={[s(1), s(6)]} /></div>);
    await act(async () => { await new Promise((ok) => setTimeout(ok, 40)); });
    const more = [...lanes, { id: 'x', label: 'Extra' }];
    const xs = [...items, { id: 'e', laneId: 'x', startedAt: s(2), endedAt: s(3), label: 'extra' }];
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} lanes={more} items={xs} domain={[s(1), s(6)]} /></div>);
    await flush();
    expect([...r.container.querySelectorAll('.sg-spanchart__lane')].map((l) => l.textContent)).toEqual(['Main', 'Sub-agent', 'Extra']);
    expect(r.container.querySelector('g[data-sid="e"]')).not.toBeNull();
    /* drawn at the new domain at once: 2 s is 140 px in a 5 s domain on 700 px */
    expect(extent(r.container, 'e')).toEqual([140, 280]);
  });
  it('a change of the domain moves the marks over frames, and ends at the target (motion on)', async () => {
    const r = render(<div data-sg-reduce-motion="false"><SpanChart {...base} selectable /></div>);
    await flush();
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} selectable domain={[s(0), s(3.5)]} /></div>);
    await act(async () => { await new Promise((ok) => setTimeout(ok, 50)); });
    const mid = extent(r.container, 'a')[1];
    expect(mid).toBeGreaterThan(200);
    expect(mid).toBeLessThan(400);
    /* the button moves with its bar */
    const t = btn(r.container, 'Model call, Main').style.transform, k = +(t.match(/scaleX\(([-\d.]+)\)/)?.[1] ?? 1);
    expect(hitOf(btn(r.container, 'Model call, Main')).width * k).toBeCloseTo(mid, 0);
    await act(async () => { await new Promise((ok) => setTimeout(ok, 1500)); });
    expect(extent(r.container, 'a')).toEqual([0, 400]);
  });
  it('an explicit domain that leaves every item out: "No spans", no tab stop, the table kept', async () => {
    const c = await mount({ domain: [s(20), s(30)] });
    expect(c.querySelector('.sg-spanchart__none')!.textContent).toBe('No spans');
    expect(c.querySelector('[tabindex]')).toBeNull();
    expect(c.querySelectorAll('tbody tr')).toHaveLength(4);
  });
  it("a running item's announcement: a tick of now leaves it, a part's new name drops it, and its old name does not bring it back", async () => {
    const run: SpanItem = { id: 'r', laneId: 'main', startedAt: s(0), label: 'Call', parts: [{ startedAt: s(0.5), endedAt: s(1), kind: 'k' }] };
    const el = (label: string, now: number) => <div data-sg-reduce-motion="true"><SpanChart {...base} items={[run]} kinds={[{ key: 'k', label }]} now={s(now)} /></div>;
    const r = render(el('Cached', 2)); await act(async () => {}); await act(async () => {});
    const live = () => r.container.querySelector('[aria-live]')!.textContent!;
    fireEvent.keyDown(r.container.querySelector('.sg-spanchart__plot')!, { key: 'Home' });
    const first = live();
    expect(first).toContain('2 seconds so far');
    expect(first).toContain('Cached');
    r.rerender(el('Cached', 3)); await act(async () => {});
    expect(live()).toBe(first);
    r.rerender(el('Fetched', 3)); await act(async () => {});
    expect(live()).toBe('');
    r.rerender(el('Cached', 3)); await act(async () => {});
    expect(live()).toBe('');
  });
  it("a bar that only touches the domain's edge, done or running, has no mark, caption or button; an instant there has", async () => {
    const at = (id: string, a: number, b?: number): SpanItem => ({ id, laneId: 'main', startedAt: s(a), endedAt: b === undefined ? undefined : s(b), label: id });
    const ids = (c: HTMLElement) => [...c.querySelectorAll('button[data-id]')].map((b) => b.getAttribute('data-id'));
    const c = await mount({ selectable: true, now: s(2), domain: [s(2), s(4)], items: [at('before', 0, 2), at('running', 1), at('in', 2.5, 3), at('after', 4, 5), at('instant', 4, 4)] });
    expect(ids(c)).toEqual(['in', 'instant']);
    expect(c.querySelectorAll('g[data-sid]')).toHaveLength(2);
    expect(c.querySelector('text[data-cap]')).toBeNull();
  });
  it('a marker whose time is outside the domain is not drawn, though its edge would reach in', async () => {
    const c = await mount({ domain: [s(1), s(7)], items: [{ id: 'k', laneId: 'main', startedAt: s(0.98), label: 'lint', status: 'skipped' }, ...items.slice(2)] });
    expect(c.querySelector('g[data-sid="k"]')).toBeNull();
  });
});

describe('SpanChart: kinds that come and go', () => {
  const three = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }];
  const it3 = (ks: string[]): SpanItem[] => ks.map((k, i) => ({ id: `${k}${i}`, laneId: 'main', startedAt: s(i), endedAt: s(i + 0.5), label: k, kind: k }));
  it("each kind keeps its colour when others are not among the items (legend and marks)", async () => {
    const c = await mount({ kinds: three, items: it3(['b', 'c']) });
    expect([...c.querySelectorAll<HTMLElement>('.sg-chart__key .sg-chart__swatch')].map((e) => e.style.background)).toEqual(['var(--sg-chart-2)', 'var(--sg-chart-3)']);
    expect([...c.querySelectorAll<SVGGElement>('g[data-sid]')].map((g) => g.style.getPropertyValue('--_c'))).toEqual(['var(--sg-chart-2)', 'var(--sg-chart-3)']);
  });
  it('a hidden kind that becomes the only one among the items is shown again', async () => {
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} kinds={three} items={it3(['a', 'b'])} /></div>);
    await act(async () => {}); await act(async () => {});
    act(() => { r.container.querySelectorAll<HTMLButtonElement>('.sg-chart__key')[1].click(); });
    expect(r.container.querySelector('g[data-sid="b1"]')).toBeNull();
    r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} kinds={three} items={it3(['b'])} /></div>);
    await act(async () => {});
    expect(r.container.querySelector('g[data-sid="b0"]')).not.toBeNull();
    expect(r.container.querySelector('.sg-chart__legend')).toBeNull();
  });
});

describe('SpanChart: focus and the tab stop', () => {
  it('the focused bar holds the tab stop while focus is inside; the chosen one again once it leaves', async () => {
    const c = await mount({ selectable: true, defaultSelected: 'd' });
    act(() => btn(c, 'Model call, Main').focus());
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement!.getAttribute('aria-label')).toBe('web_search, Main');
    const stops = () => [...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].filter((b) => b.tabIndex === 0).map((b) => b.getAttribute('aria-label'));
    expect(stops()).toEqual(['web_search, Main']);
    await act(async () => { (document.activeElement as HTMLElement).blur(); await Promise.resolve(); });
    expect(stops()).toEqual(['run_tests, Sub-agent']);
  });
  it('a focused bar taken away: the focus goes to its nearest neighbour in its lane, not to the chosen bar', async () => {
    const xs = [...items, { id: 'f', laneId: 'sub', startedAt: s(5.5), endedAt: s(6), label: 'late' }];
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} items={xs} selectable defaultSelected="a" /></div>);
    await act(async () => {}); await act(async () => {});
    act(() => btn(r.container, 'late, Sub-agent').focus());
    r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} items={xs.filter((x) => x.id !== 'f')} selectable defaultSelected="a" /></div>);
    await act(async () => {});
    expect(document.activeElement!.getAttribute('aria-label')).toBe('run_tests, Sub-agent');
  });
  it('right to left, the picture walks forward with ←', async () => {
    const c = await mount({}, 'rtl');
    const plot = c.querySelector<HTMLElement>('.sg-spanchart__plot')!, live = c.querySelector('[aria-live]')!;
    fireEvent.keyDown(plot, { key: 'ArrowLeft' });
    expect(live.textContent).toMatch(/^Model call, Main/);
    fireEvent.keyDown(plot, { key: 'ArrowLeft' });
    expect(live.textContent).toMatch(/^Plan, Sub-agent/);
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(live.textContent).toMatch(/^Model call, Main/);
  });
});

describe('SpanChart: the tooltip and warnings', () => {
  it('one way of writing times in the tooltip: start, end and duration in the short words', async () => {
    const c = await mount({ selectable: true });
    fireEvent.pointerOver(btn(c, 'web_search, Main'));
    const rows = [...c.querySelectorAll('.sg-spanchart__tip .sg-chart__tip-row')].map((r) => r.textContent);
    expect(rows).toContain('Start2.5 sec');
    expect(rows).toContain('End4 sec');
    expect(rows).toContain('Duration1.5 sec');
  });
  it('a finished item without an end: "Unknown" in the table and the tooltip, "duration unknown" in its description', async () => {
    const c = await mount({ selectable: true, items: [{ id: 'u', laneId: 'main', startedAt: s(2), label: 'deploy', status: 'done' }] });
    expect([...c.querySelectorAll('tbody td')].map((t) => t.textContent)[3]).toBe('Unknown');
    fireEvent.pointerOver(btn(c, 'deploy, Main'));
    expect([...c.querySelectorAll('.sg-spanchart__tip .sg-chart__tip-row')].map((r) => r.textContent)).toContain('DurationUnknown');
    expect(desc(c, btn(c, 'deploy, Main'))).toMatch(/duration unknown$/);
  });
  it('each chart says its own data problems, once', async () => {
    const bad = [{ id: 'z', laneId: 'main', startedAt: s(1), endedAt: s(2), label: 'z', status: 'running' as const }];
    await mount({ items: bad });
    await mount({ items: bad });
    expect(warnSpy.mock.calls.filter((c: unknown[]) => String(c[0]).includes('item "z" is running'))).toHaveLength(2);
  });
  it('a time zone the browser does not know: clock times wait for hydration on the server, as with none', () => {
    const html = renderToString(<SpanChart {...base} time="clock" timeZone="Mars/Olympus" />);
    const d = document.createElement('div'); d.innerHTML = html;
    expect(d.querySelector('tbody tr td:nth-of-type(2)')!.textContent).toBe('');
  });
  /* hydrating the server's markup: no mismatch, for elapsed times, clock times in a known zone and in an unknown one */
  for (const [label, extra] of [['elapsed times', {}], ['clock times in a known zone', { time: 'clock', timeZone: 'Asia/Seoul' }], ['clock times in an unknown zone', { time: 'clock', timeZone: 'Mars/Olympus' }]] as const) {
    it(`hydrates without a mismatch: ${label}`, async () => {
      const el = <SpanChart {...base} {...(extra as Partial<SpanChartProps>)} selectable />;
      const host = document.createElement('div');
      host.innerHTML = renderToString(el);
      document.body.append(host);
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      const recoverable: unknown[] = [];
      const { hydrateRoot } = await import('react-dom/client');
      let root: ReturnType<typeof hydrateRoot> | undefined;
      await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => recoverable.push(e) }); });
      await act(async () => {});
      expect(recoverable).toEqual([]);
      expect(err.mock.calls.filter((c) => /hydrat|did not match/i.test(String(c[0])))).toEqual([]);
      if ('timeZone' in extra) expect(host.querySelector('tbody tr td:nth-of-type(2)')!.textContent).not.toBe('');
      err.mockRestore();
      act(() => root!.unmount());
      host.remove();
    });
  }
});

describe('SpanChart: words', () => {
  it('in Korean: the table, the caption, "Now" and the descriptions', async () => {
    const c = await mount({ locale: 'ko-KR', selectable: true });
    expect([...c.querySelectorAll('thead th')].map((t) => t.textContent)).toEqual(['레인', '시작', '종료', '소요 시간', '상태', '계열']);
    expect(c.querySelector('text[data-cap="d"]')!.textContent).toBe('실행 중');
    expect(c.querySelector('.sg-spanchart__now-text')!.textContent).toBe('현재');
    expect(desc(c, btn(c, 'run_tests, Sub-agent'))).toBe('Tool run, 실행 중, 3.5초에 시작, 지금까지 3.5초');
  });
});

describe('SpanChart: after a move, and what a move hides', () => {
  const flush = async () => { await act(async () => {}); await act(async () => {}); };
  const wait = (ms: number) => act(async () => { await new Promise((ok) => setTimeout(ok, ms)); });
  /* each button's rectangle as drawn: its four sides from its width and its translation (no scale left over) */
  type Rect = { left: number; top: number; right: number; bottom: number; scaled: boolean; hidden: boolean };
  const rects = (c: HTMLElement): Record<string, Rect> => Object.fromEntries([...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].map((b) => {
    const h = hitOf(b);
    return [b.dataset.id, { left: h.left, top: h.top, right: h.left + h.width, bottom: h.top + 24, scaled: /scale/.test(b.style.transform), hidden: b.style.visibility === 'hidden' }];
  }));
  it('reduced motion turned on while a move runs: the next frame shows every button as drawn at once (props unchanged)', async () => {
    const r = render(<div data-sg-reduce-motion="false"><SpanChart {...base} selectable /></div>);
    await flush();
    await wait(600);
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} selectable domain={[s(0), s(3.5)]} /></div>);
    await wait(40);
    expect(Object.values(rects(r.container)).some((x) => x.scaled)).toBe(true);
    r.container.firstElementChild!.setAttribute('data-sg-reduce-motion', 'true');
    await wait(40);
    const got = rects(r.container);
    const ref = render(<div data-sg-reduce-motion="true"><SpanChart {...base} selectable domain={[s(0), s(3.5)]} /></div>);
    await flush();
    const want = rects(ref.container);
    for (const id of Object.keys(want)) expect([id, got[id]]).toEqual([id, { ...want[id], scaled: false, hidden: false }]);
  });
  for (const [label, to] of [['zooming in', [s(0), s(3.5)]], ['zooming out', [s(0), s(14)]]] as const) {
    it(`${label}: once settled, every button is the one drawn at once at the new domain, on all four sides, none overlapping (motion on)`, async () => {
      const r = render(<div data-sg-reduce-motion="false"><SpanChart {...base} selectable /></div>);
      await flush();
      await wait(600);
      r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} selectable domain={[...to]} /></div>);
      await wait(1500);
      const got = rects(r.container);
      const ref = render(<div data-sg-reduce-motion="true"><SpanChart {...base} selectable domain={[...to]} /></div>);
      await flush();
      const want = rects(ref.container);
      expect(Object.keys(got).sort()).toEqual(Object.keys(want).sort());
      for (const id of Object.keys(want)) expect(got[id]).toEqual({ ...want[id], scaled: false, hidden: false });
      const list = Object.values(got);
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        expect(a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5).toBe(false);
      }
    });
  }
  it("a mark a move takes out of the domain takes its caption and button with it, frame by frame (motion on)", async () => {
    /* the running run_tests (from 3.5 s) leaves as the domain narrows from 7 s to 2 s */
    const r = render(<div data-sg-reduce-motion="false"><SpanChart {...base} selectable /></div>);
    await flush();
    await wait(600);
    r.rerender(<div data-sg-reduce-motion="false"><SpanChart {...base} selectable domain={[s(0), s(2)]} /></div>);
    const seen = { hiddenMark: 0, shownMark: 0, bad: [] as string[] };
    for (let i = 0; i < 60; i++) {
      await wait(10);
      const g = r.container.querySelector('g[data-sid="d"]'), cap = r.container.querySelector('text[data-cap="d"]'), b = btn(r.container, 'run_tests, Sub-agent');
      if (!g) continue;
      const off = g.getAttribute('display') === 'none';
      if (off) seen.hiddenMark++; else seen.shownMark++;
      if (off && cap && cap.getAttribute('display') !== 'none') seen.bad.push(`caption shown at ${i}`);
      if (off && b && b.style.visibility !== 'hidden') seen.bad.push(`button shown at ${i}`);
      /* and no button shows over a mark that is not drawn */
      for (const h of r.container.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')) {
        const hg = r.container.querySelector(`g[data-sid="${h.dataset.id}"]`);
        if (h.style.visibility !== 'hidden' && (!hg || hg.getAttribute('display') === 'none')) seen.bad.push(`button ${h.dataset.id} over nothing at ${i}`);
      }
    }
    expect(seen.hiddenMark).toBeGreaterThan(0);
    expect(seen.shownMark).toBeGreaterThan(0);
    expect(seen.bad).toEqual([]);
  });
});

describe('SpanChart: focus, words and keys after changes', () => {
  it('a focused bar taken away after the lanes were reordered: the focus stays in its own lane', async () => {
    const xs = [...items, { id: 'f', laneId: 'sub', startedAt: s(5.5), endedAt: s(6), label: 'late' }];
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} items={xs} selectable /></div>);
    await act(async () => {}); await act(async () => {});
    act(() => btn(r.container, 'late, Sub-agent').focus());
    r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} lanes={[...lanes].reverse()} items={xs.filter((x) => x.id !== 'f')} selectable /></div>);
    await act(async () => {});
    expect(document.activeElement!.getAttribute('aria-label')).toBe('run_tests, Sub-agent');
  });
  it('lanes reordered under a focused bar that stays: the focus and the tab stop stay on it', async () => {
    const at = (ls: typeof lanes) => <div data-sg-reduce-motion="true"><SpanChart {...base} lanes={ls} selectable /></div>;
    const r = render(at(lanes));
    await act(async () => {}); await act(async () => {});
    act(() => btn(r.container, 'web_search, Main').focus());
    r.rerender(at([...lanes].reverse()));
    await act(async () => {});
    expect(document.activeElement!.getAttribute('aria-label')).toBe('web_search, Main');
    expect([...r.container.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit[tabindex="0"]')].map((b) => b.getAttribute('aria-label'))).toEqual(['web_search, Main']);
    expect(r.container.querySelector('.sg-spanchart__focus')).not.toBeNull();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(document.activeElement!.getAttribute('aria-label')).toBe('Model call, Main');
  });
  it('emptied and filled again under a focused bar: no ring comes back, and the focus is not taken', async () => {
    const at = (xs: SpanItem[]) => <div data-sg-reduce-motion="true"><SpanChart {...base} items={xs} selectable /></div>;
    const r = render(at(items));
    await act(async () => {}); await act(async () => {});
    act(() => btn(r.container, 'web_search, Main').focus());
    expect(r.container.querySelector('.sg-spanchart__focus')).not.toBeNull();
    r.rerender(at([]));
    await act(async () => {});
    r.rerender(at(items));
    await act(async () => {});
    expect(r.container.querySelector('.sg-spanchart__focus')).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
  it('a blur by another part in the same commit: the chart does not take the focus back, and forgets its ring', async () => {
    /* an earlier sibling's layout effect blurs the focused bar in the commit that also gives the chart a new now */
    function Blur({ go }: { go: boolean }) { useLayoutEffect(() => { if (go) (document.activeElement as HTMLElement | null)?.blur(); }, [go]); return null; }
    const at = (go: boolean, now: number) => <div data-sg-reduce-motion="true"><Blur go={go} /><SpanChart {...base} now={now} selectable /></div>;
    const r = render(at(false, s(7)));
    await act(async () => {}); await act(async () => {});
    act(() => btn(r.container, 'web_search, Main').focus());
    r.rerender(at(true, s(7.5)));
    await act(async () => {}); await act(async () => {});
    expect(document.activeElement).toBe(document.body);
    expect(r.container.querySelector('.sg-spanchart__focus')).toBeNull();
  });
  it('a reorder within one lane (A B C D to C D A B) under a focused B, in a shadow root: the focus stays on B', async () => {
    /* React gives the focus back itself after a commit only when it sees the focused element through the document; in a
       shadow root a moved B loses it, and keeps its parent and the bar before it (A) */
    const host = document.createElement('div'); document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' }), mount = document.createElement('div'); shadow.append(mount);
    const { createRoot } = await import('react-dom/client');
    const root = createRoot(mount);
    const ls = [{ id: 'main', label: 'Main' }];
    const xs = (order: string[]): SpanItem[] => order.map((id, k) => ({ id, laneId: 'main', startedAt: s(k * 1.5), endedAt: s(k * 1.5 + 1), label: id.toUpperCase() }));
    const at = (order: string[]) => <div data-sg-reduce-motion="true"><SpanChart {...base} lanes={ls} items={xs(order)} selectable /></div>;
    const named = (n: string) => [...shadow.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].find((b) => b.getAttribute('aria-label') === n)!;
    try {
      await act(async () => { root.render(at(['a', 'b', 'c', 'd'])); });
      await act(async () => {}); await act(async () => {});
      act(() => named('B, Main').focus());
      await act(async () => { root.render(at(['c', 'd', 'a', 'b'])); });
      await act(async () => {});
      expect([...shadow.querySelectorAll('button.sg-spanchart__hit')].map((b) => b.getAttribute('aria-label'))).toEqual(['C, Main', 'D, Main', 'A, Main', 'B, Main']);
      expect(shadow.activeElement?.getAttribute('aria-label')).toBe('B, Main');
      expect(named('B, Main').tabIndex).toBe(0);
      expect(shadow.querySelector('.sg-spanchart__focus')).not.toBeNull();
    } finally { await act(async () => root.unmount()); host.remove(); }
  });
  it('a lane appended in the commit in which another part blurs the focused bar: the focus is not taken back', async () => {
    function Blur({ go }: { go: boolean }) { useLayoutEffect(() => { if (go) (document.activeElement as HTMLElement | null)?.blur(); }, [go]); return null; }
    const more = [...lanes, { id: 'extra', label: 'Extra' }];
    const xs = [...items, { id: 'x', laneId: 'extra', startedAt: s(1), endedAt: s(2), label: 'extra step' }];
    const at = (go: boolean) => <div data-sg-reduce-motion="true"><Blur go={go} /><SpanChart {...base} lanes={go ? more : lanes} items={xs} selectable /></div>;
    const r = render(at(false));
    await act(async () => {}); await act(async () => {});
    act(() => btn(r.container, 'web_search, Main').focus());
    r.rerender(at(true));
    await act(async () => {}); await act(async () => {});
    expect(btn(r.container, 'extra step, Extra')).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
    expect(r.container.querySelector('.sg-spanchart__focus')).toBeNull();
  });
  it('the picture given the focus by another part as the bars turn into it: the old bar is let go, and not refocused later', async () => {
    function Take({ go }: { go: boolean }) { useLayoutEffect(() => { if (go) document.querySelector<HTMLElement>('.sg-spanchart__plot')?.focus(); }, [go]); return null; }
    /* before the chart, so that its layout effect runs first */
    const at = (selectable: boolean, go: boolean) => <div data-sg-reduce-motion="true"><Take go={go} /><SpanChart {...base} selectable={selectable} /></div>;
    const r = render(at(true, false));
    await act(async () => {}); await act(async () => {});
    act(() => btn(r.container, 'web_search, Main').focus());
    r.rerender(at(false, true));
    await act(async () => {}); await act(async () => {});
    const plot = r.container.querySelector<HTMLElement>('.sg-spanchart__plot')!;
    expect(document.activeElement).toBe(plot);
    act(() => plot.blur());
    expect(document.activeElement).toBe(document.body);
    r.rerender(at(true, false));
    await act(async () => {}); await act(async () => {});
    expect(document.activeElement).toBe(document.body);
    expect(r.container.querySelector('.sg-spanchart__focus')).toBeNull();
  });
  it('the focused bar replaced while a move runs: the focus waits for its neighbour’s button and lands on it (motion on)', async () => {
    const at = (xs: SpanItem[], domain: [number, number]) => <div data-sg-reduce-motion="false"><SpanChart {...base} items={xs} domain={domain} selectable /></div>;
    const r = render(at(items, [s(0), s(7)]));
    await act(async () => {}); await act(async () => {});
    await act(async () => { await new Promise((ok) => setTimeout(ok, 600)); });
    act(() => btn(r.container, 'web_search, Main').focus());
    r.rerender(at(items, [s(0), s(5)]));
    await act(async () => { await new Promise((ok) => setTimeout(ok, 40)); });
    /* the bar replaced by another starting next to it, as the move runs */
    const xs = items.map((x) => (x.id === 'b' ? { ...x, id: 'b2', startedAt: s(2.6), label: 'web_fetch' } : x));
    r.rerender(at(xs, [s(0), s(5)]));
    await act(async () => {}); await act(async () => {});
    expect(document.activeElement!.getAttribute('aria-label')).toBe('web_fetch, Main');
    await act(async () => { await new Promise((ok) => setTimeout(ok, 1200)); });
    expect(document.activeElement!.getAttribute('aria-label')).toBe('web_fetch, Main');
  });
  it('bars turned into a picture under keyboard focus: the picture takes the focus, with its ring and tooltip on that item', async () => {
    const at = (selectable: boolean) => <div data-sg-reduce-motion="true"><SpanChart {...base} selectable={selectable} /></div>;
    const r = render(at(true));
    await act(async () => {}); await act(async () => {});
    act(() => btn(r.container, 'web_search, Main').focus());
    r.rerender(at(false));
    await act(async () => {}); await act(async () => {});
    const plot = r.container.querySelector<HTMLElement>('.sg-spanchart__plot')!;
    expect(plot.getAttribute('role')).toBe('img');
    expect(document.activeElement).toBe(plot);
    expect(r.container.querySelector('.sg-spanchart__focus')).not.toBeNull();
    expect(r.container.querySelector('.sg-spanchart__tip .sg-chart__tip-title')!.textContent).toBe('web_search');
    /* the picture left: no ring, no tooltip */
    act(() => plot.blur());
    expect([r.container.querySelector('.sg-spanchart__focus'), r.container.querySelector('.sg-spanchart__tip')]).toEqual([null, null]);
  });
  it('bars turned into a picture after the focus left for another control: no focus taken, no ring, no tooltip', async () => {
    const at = (selectable: boolean) => <div data-sg-reduce-motion="true"><button>outside</button><SpanChart {...base} selectable={selectable} /></div>;
    const r = render(at(true));
    await act(async () => {}); await act(async () => {});
    act(() => btn(r.container, 'web_search, Main').focus());
    const outside = r.container.querySelector('button:not(.sg-spanchart__hit)') as HTMLButtonElement;
    act(() => outside.focus());
    r.rerender(at(false));
    await act(async () => {}); await act(async () => {});
    expect(document.activeElement).toBe(outside);
    expect([r.container.querySelector('.sg-spanchart__focus'), r.container.querySelector('.sg-spanchart__tip')]).toEqual([null, null]);
  });
  it('in a shadow root: lanes reordered keep the focus; a bar taken away as the focus moves outside does not take it back', async () => {
    const host = document.createElement('div'); document.body.append(host);
    const outside = document.createElement('button'); outside.textContent = 'outside'; document.body.append(outside);
    const shadow = host.attachShadow({ mode: 'open' }), mount = document.createElement('div'); shadow.append(mount);
    const { createRoot } = await import('react-dom/client');
    const root = createRoot(mount);
    const at = (ls: typeof lanes, xs: SpanItem[]) => <div data-sg-reduce-motion="true"><SpanChart {...base} lanes={ls} items={xs} selectable /></div>;
    const named = (n: string) => [...shadow.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].find((b) => b.getAttribute('aria-label') === n)!;
    try {
      await act(async () => { root.render(at(lanes, items)); });
      await act(async () => {}); await act(async () => {});
      act(() => named('web_search, Main').focus());
      expect(shadow.activeElement!.getAttribute('aria-label')).toBe('web_search, Main');
      await act(async () => { root.render(at([...lanes].reverse(), items)); });
      expect(shadow.activeElement?.getAttribute('aria-label')).toBe('web_search, Main');
      expect(named('web_search, Main').tabIndex).toBe(0);
      /* the focus moves to a control outside, and the focused bar goes in the same update */
      await act(async () => { outside.focus(); root.render(at(lanes, items.filter((x) => x.id !== 'b'))); });
      await act(async () => {});
      expect(document.activeElement).toBe(outside);
      expect(shadow.activeElement).toBeNull();
      expect(shadow.querySelector('.sg-spanchart__focus')).toBeNull();
    } finally { await act(async () => root.unmount()); host.remove(); outside.remove(); }
  });
  it('a focused bar taken away with all of its lane: the focus goes to the first bar, not to the chosen one', async () => {
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} selectable defaultSelected="b" /></div>);
    await act(async () => {}); await act(async () => {});
    act(() => btn(r.container, 'Plan, Sub-agent').focus());
    r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} items={items.filter((x) => x.laneId !== 'sub')} selectable defaultSelected="b" /></div>);
    await act(async () => {});
    expect(document.activeElement!.getAttribute('aria-label')).toBe('Model call, Main');
  });
  it('the picture says a running item once, when the key moves to it, not again on each tick of now', async () => {
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} /></div>);
    await act(async () => {}); await act(async () => {});
    const plot = r.container.querySelector<HTMLElement>('.sg-spanchart__plot')!, live = r.container.querySelector('[aria-live]')!;
    fireEvent.keyDown(plot, { key: 'End' });
    const said = live.textContent;
    expect(said).toMatch(/^run_tests, Sub-agent: .*3.5 seconds so far/);
    r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} now={s(8)} /></div>);
    await act(async () => {});
    expect(live.textContent).toBe(said);
  });
  it("a kind renamed: each bar's description says the new name", async () => {
    const c = await mount({ selectable: true });
    expect(desc(c, btn(c, 'Model call, Main'))).toMatch(/^Model call, /);
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} selectable /></div>);
    await act(async () => {}); await act(async () => {});
    r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} selectable kinds={[{ key: 'model', label: 'LLM call' }, kinds[1]]} /></div>);
    await act(async () => {});
    expect(desc(r.container, btn(r.container, 'Model call, Main'))).toMatch(/^LLM call, /);
  });
  it('a kind hidden, then the legend turned off: the kind is shown again (no key would bring it back)', async () => {
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} /></div>);
    await act(async () => {}); await act(async () => {});
    act(() => { r.container.querySelectorAll<HTMLButtonElement>('.sg-chart__key')[1].click(); });
    expect(r.container.querySelector('g[data-sid="b"]')).toBeNull();
    r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} legend={false} /></div>);
    await act(async () => {});
    expect(r.container.querySelector('g[data-sid="b"]')).not.toBeNull();
  });
});

describe('SpanChart: a live run at scale', () => {
  const flush = async () => { await act(async () => {}); await act(async () => {}); };
  /* a closed bar from 0 to 10 s, and one running from 15 s: the axis end read from the closed bar's end (700 px) */
  const live: SpanItem[] = [
    { id: 'c', laneId: 'main', startedAt: s(0), endedAt: s(10), label: 'closed', kind: 'model' },
    { id: 'o', laneId: 'sub', startedAt: s(15), label: 'open', kind: 'tool' },
  ];
  const axisEnd = (c: HTMLElement) => +(10 * 700 / extent(c, "c")[1]).toFixed(1);
  const draw = (r: ReturnType<typeof render>, now: number, more: Partial<SpanChartProps> = {}) => r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} domain={undefined} items={live} now={s(now)} {...more} /></div>);
  it('the default axis of a live run ends past now by whole steps, held until now passes the end; the running bar ends on now', async () => {
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} domain={undefined} items={live} now={s(19)} /></div>);
    await flush();
    /* under 20 s: the exact end */
    expect(axisEnd(r.container)).toBe(19);
    /* 39.9 s: a 2 s step (a tenth is 3.99 s), the end at 40 s; 40.1 s: 42 s */
    for (const [now, end] of [[25, 26], [25.9, 26], [26, 28], [39.9, 40], [40.1, 42], [49.9, 50], [50, 55], [99, 100], [100.5, 110]] as const) {
      draw(r, now);
      await flush();
      expect([now, axisEnd(r.container)]).toEqual([now, end]);
      expect(extent(r.container, 'o')[1]).toBe(Math.round((now / end) * 700));
    }
  });
  it('the steps come from now: an item ending later than now is reached exactly, with nothing past it', async () => {
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} domain={undefined} items={[{ ...live[0], endedAt: s(10) }, { id: 'late', laneId: 'main', startedAt: s(30), endedAt: s(100), label: 'late' }, live[1]]} now={s(22)} /></div>);
    await flush();
    expect(axisEnd(r.container)).toBe(100);
  });
  it('the axis is exact for a finished run and for an explicit domain', async () => {
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} domain={undefined} items={[live[0], { ...live[1], endedAt: s(39.9) }]} now={s(39.9)} /></div>);
    await flush();
    expect(axisEnd(r.container)).toBe(39.9);
    draw(r, 39.9, { domain: [s(0), s(39.9)] });
    await flush();
    expect(axisEnd(r.container)).toBe(39.9);
  });
  it('ticks of now: the running item’s button, description and row follow; the closed ones stay as they were', async () => {
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} domain={[s(0), s(60)]} items={live} now={s(20)} selectable /></div>);
    await flush();
    const closedBtn = btn(r.container, 'closed, Main'), closedStyle = closedBtn.getAttribute('style'), closedDesc = desc(r.container, closedBtn);
    const rowOf = (name: string) => [...r.container.querySelectorAll('tbody tr')].find((tr) => tr.querySelector('th')!.textContent === name)!.textContent;
    const closedRow = rowOf('closed');
    for (const now of [21, 22, 23]) {
      r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} domain={[s(0), s(60)]} items={live} now={s(now)} selectable /></div>);
      await flush();
      expect(desc(r.container, btn(r.container, 'open, Sub-agent'))).toContain(`${now - 15} seconds so far`);
      expect(rowOf('open')).toContain(`${now - 15} seconds so far`);
      /* the running button over its bar, 15 s to now on 60 s across 700 px */
      const ob = hitOf(btn(r.container, 'open, Sub-agent'));
      expect([ob.left, ob.left + ob.width]).toEqual([175, Math.round((now / 60) * 700)]);
      expect(btn(r.container, 'open, Sub-agent').style.transform).not.toMatch(/scale/);
      expect(btn(r.container, 'closed, Main')).toBe(closedBtn);
      expect(closedBtn.getAttribute('style')).toBe(closedStyle);
      expect(desc(r.container, closedBtn)).toBe(closedDesc);
      expect(rowOf('closed')).toBe(closedRow);
    }
  });
});

describe('SpanChart: moves with many marks', () => {
  const flush = async () => { await act(async () => {}); await act(async () => {}); };
  const wait = (ms: number) => act(async () => { await new Promise((ok) => setTimeout(ok, ms)); });
  /* n closed bars of 100 ms, one every 120 ms over lanes of 20 */
  const many = (n: number) => {
    const ls = Array.from({ length: Math.ceil(n / 20) }, (_, i) => ({ id: `l${i}`, label: `L${i}` }));
    const xs: SpanItem[] = Array.from({ length: n }, (_, i) => ({ id: `m${i}`, laneId: `l${Math.floor(i / 20)}`, startedAt: s((i % 20) * 0.12), endedAt: s((i % 20) * 0.12 + 0.1), label: `m${i}` }));
    return { lanes: ls, items: xs };
  };
  for (const [n, moves] of [[200, true], [201, false]] as const) {
    it(`a two-mark move, then marks appended to ${n} in all: ${moves ? 'it moves on' : 'it settles at once'} (motion on)`, async () => {
      const d = many(n), two = d.items.slice(0, 2);
      const mk = (xs: SpanItem[], to: number) => <div data-sg-reduce-motion="false"><SpanChart {...base} lanes={d.lanes} items={xs} now={s(2.4)} domain={[s(0), s(to)]} selectable /></div>;
      /* the axis widening from 1.2 s to 2.4 s, every appended mark inside it */
      const r = render(mk(two, 1.2));
      await flush();
      await wait(600);
      r.rerender(mk(two, 2.4));
      await wait(30);
      r.rerender(mk(d.items, 2.4));
      await wait(40);
      const scaled = [...r.container.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].filter((b) => /scale/.test(b.style.transform)).length;
      expect(r.container.querySelectorAll('button.sg-spanchart__hit').length).toBeGreaterThan(100);
      expect(scaled > 0).toBe(moves);
      if (!moves) expect(extent(r.container, 'm1')).toEqual([35, 64.17]);
    });
    it(`${n} marks (those before and after counted once): ${moves ? 'the domain moves over frames' : 'drawn at once'} (motion on)`, async () => {
      const d = many(n), mk = (to: number) => <div data-sg-reduce-motion="false"><SpanChart {...base} {...d} now={s(2.4)} domain={[s(0), s(to)]} /></div>;
      const r = render(mk(2.4));
      await flush();
      await wait(600);
      /* the frames are run by hand from here, 16 ms apart on a clock of the test's own (performance.now() reads it too, so
         the move's first step is 16 ms however long the render takes): a slow runner cannot run several between reads */
      const frames: FrameRequestCallback[] = [];
      let clock = performance.now();
      const now = vi.spyOn(performance, 'now').mockImplementation(() => clock);
      vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
      vi.stubGlobal('cancelAnimationFrame', () => {});
      const step = (k: number) => act(() => { for (let i = 0; i < k && frames.length; i++) { clock += 16; frames.splice(0).forEach((f) => f(clock)); } });
      try {
        r.rerender(mk(1.2));
        if (moves) {
          /* no frame yet: m1 where it was (x 35); one frame on, part of the way to the target (x 70), and the last bar of
             a lane, from 2.28 s, off the end at the target, is still drawn */
          expect(extent(r.container, 'm1')[0]).toBe(35);
          step(1);
          const mid = extent(r.container, 'm1')[0];
          expect(mid > 35 && mid < 70).toBe(true);
          expect(!!r.container.querySelector('g[data-sid="m19"]:not([display="none"])')).toBe(true);
          step(500);
          expect(frames.length).toBe(0);
        }
        /* drawn at once before any frame, or settled once the frames have run */
        expect(r.container.querySelector('g[data-sid="m19"]')).toBeNull();
        expect(extent(r.container, 'm1')).toEqual([70, 128.33]);
      } finally {
        vi.unstubAllGlobals();
        now.mockRestore();
      }
    });
  }
});

describe('SpanChart: what is kept between renders', () => {
  const flush = async () => { await act(async () => {}); await act(async () => {}); };
  it('a lane moved from index 1 to 4 at the same height: → still walks its own bars', async () => {
    /* A has five levels (128 px), as tall as four one-level lanes: B stays at 128 px from the top */
    const ls = ['A', 'B', 'C', 'D', 'E', 'F'].map((id) => ({ id, label: id }));
    const xs: SpanItem[] = [
      ...[0, 1, 2, 3, 4].map((k) => ({ id: `a${k}`, laneId: 'A', startedAt: s(0), endedAt: s(1), label: `a${k}` })),
      { id: 'b0', laneId: 'B', startedAt: s(1), endedAt: s(2), label: 'b0' }, { id: 'b1', laneId: 'B', startedAt: s(3), endedAt: s(4), label: 'b1' },
      ...['C', 'D', 'E', 'F'].map((l) => ({ id: `${l}0`, laneId: l, startedAt: s(5), endedAt: s(6), label: `${l}0` })),
    ];
    const at = (order: string[]) => <div data-sg-reduce-motion="true"><SpanChart {...base} lanes={order.map((id) => ls.find((l) => l.id === id)!)} items={xs} selectable /></div>;
    const r = render(at(['A', 'B', 'C', 'D', 'E', 'F']));
    await flush();
    const topB = topOf(r.container, 'b0');
    r.rerender(at(['C', 'D', 'E', 'F', 'B', 'A']));
    await flush();
    expect(topOf(r.container, 'b0')).toBe(topB);
    act(() => btn(r.container, 'b0, B').focus());
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement!.getAttribute('aria-label')).toBe('b1, B');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(document.activeElement!.getAttribute('aria-label')).toBe('F0, F');
  });
  it('a time format taken away: the ticks go back to the default labels', async () => {
    const tf = (t: number) => `custom${t - s(0)}`;
    const r = render(<div data-sg-reduce-motion="true"><SpanChart {...base} timeFormat={tf} /></div>);
    await flush();
    const ticks = () => [...r.container.querySelectorAll('.sg-spanchart__axis text.sg-chart__tick:not([visibility])')].map((t) => t.textContent);
    expect(ticks()[0]).toBe('custom0');
    r.rerender(<div data-sg-reduce-motion="true"><SpanChart {...base} /></div>);
    await flush();
    expect(ticks()[0]).toBe('0s');
  });
  it('lanes and items passed as new arrays on each tick: the words are kept; a renamed item or lane is said by its new name', async () => {
    const KEY = Symbol.for('@satin-glass/react SpanChart probe');
    let said = null as Map<string, unknown> | null;
    (globalThis as any)[KEY] = (c: { said: Map<string, unknown> }) => { said = c.said; };
    try {
      const at = (ls: typeof lanes, xs: SpanItem[], now: number) => <div data-sg-reduce-motion="true"><SpanChart {...base} lanes={ls} items={xs} now={now} selectable /></div>;
      const r = render(at(lanes, items, s(7)));
      await flush();
      const first = said;
      expect(first!.size).toBeGreaterThan(0);
      r.rerender(at(lanes.map((l) => ({ ...l })), items.map((it) => ({ ...it })), s(7.5)));
      await flush();
      expect(said).toBe(first);
      r.rerender(at(lanes.map((l) => ({ ...l })), items.map((it) => (it.id === 'a' ? { ...it, label: 'Model call 2' } : { ...it })), s(8)));
      await flush();
      expect(btn(r.container, 'Model call 2, Main')).toBeTruthy();
      r.rerender(at(lanes.map((l) => (l.id === 'main' ? { ...l, label: 'Lead' } : { ...l })), items, s(8.5)));
      await flush();
      expect(btn(r.container, 'web_search, Lead')).toBeTruthy();
    } finally { delete (globalThis as any)[KEY]; }
  });
  it('lanes removed one by one down to none: each cache keeps the lanes there are, and only the ids shown on them', async () => {
    /* the chart's caches after each commit, through its test probe (a function at a global key; nothing exported) */
    type Probe = Record<'pack' | 'pos' | 'drawn' | 'rows' | 'hits' | 'descs', Map<number, any>> & { said: Map<string, unknown>; move: { from: unknown; to: unknown; P: unknown } };
    const KEY = Symbol.for('@satin-glass/react SpanChart probe');
    let seen = null as Probe | null;
    (globalThis as any)[KEY] = (c: Probe) => { seen = c; };
    try {
      const all = ['l0', 'l1', 'l2', 'l3'].map((id) => ({ id, label: id.toUpperCase() }));
      const xs: SpanItem[] = all.flatMap((l, li) => [0, 1, 2].map((k): SpanItem => ({ id: `${l.id}-${k}`, laneId: l.id, startedAt: s(k * 2), endedAt: s(k * 2 + 1), label: `${l.id}-${k}`, kind: (li + k) % 2 ? 'tool' : 'model' })));
      const at = (n: number, p: Partial<SpanChartProps> = {}) => <div data-sg-reduce-motion="true"><SpanChart {...base} lanes={all.slice(0, n)} items={xs} selectable {...p} /></div>;
      const r = render(at(4));
      await flush();
      const c = () => seen!;
      const keys = (m: Map<number, unknown>) => [...m.keys()].sort((x, y) => x - y);
      const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
      /* the ids shown on each lane, and each lane's drawn, button and description ids */
      const shownOn = (li: number) => [...r.container.querySelectorAll<SVGGElement>('g[data-sid]')].map((g) => g.dataset.sid!).filter((id) => id.startsWith(`l${li}-`)).sort();
      const ids = (li: number) => ({
        drawn: [...c().drawn.get(li).drawn.keys()].sort(),
        hits: c().hits.get(li).v.map((h: { id: string }) => h.id).sort(),
        descs: c().descs.get(li).v.map((d: { id: string }) => d.id).sort(),
      });
      for (let n = 4; n >= 1; n--) {
        r.rerender(at(n));
        await flush();
        for (const k of ['pack', 'pos', 'drawn', 'hits', 'descs'] as const) expect(keys(c()[k]), `${k} at ${n} lanes`).toEqual(upTo(n));
        /* the table: a group a lane, and one for the items on lanes no longer given */
        expect(keys(c().rows)).toEqual(upTo(n < 4 ? n + 1 : n));
        for (let li = 0; li < n; li++) { const sh = shownOn(li); expect(sh).toHaveLength(3); expect(ids(li)).toEqual({ drawn: sh, hits: sh, descs: sh }); }
      }
      /* a kind hidden: each lane's drawing, buttons and descriptions hold only the items shown */
      r.rerender(at(2));
      await flush();
      act(() => { r.container.querySelector<HTMLButtonElement>('.sg-chart__key')!.click(); });
      await flush();
      for (let li = 0; li < 2; li++) { const sh = shownOn(li); expect(sh.length).toBeGreaterThan(0); expect(sh.length).toBeLessThan(3); expect(ids(li)).toEqual({ drawn: sh, hits: sh, descs: sh }); }
      /* no buttons (neither selectable nor an activate handler): no button or description lists; back on, rebuilt */
      r.rerender(at(2, { selectable: false }));
      await flush();
      expect([c().hits.size, c().descs.size]).toEqual([0, 0]);
      expect(r.container.querySelector('button.sg-spanchart__hit')).toBeNull();
      r.rerender(at(2));
      await flush();
      expect([keys(c().hits), keys(c().descs)]).toEqual([[0, 1], [0, 1]]);
      for (let li = 0; li < 2; li++) { const sh = shownOn(li); expect(ids(li)).toEqual({ drawn: sh, hits: sh, descs: sh }); }
      /* no lanes: the empty figure keeps nothing of the drawing, not even the move's last target; the table keeps the
         items, all on lanes no longer given (#733 R-430) */
      r.rerender(at(0));
      await flush();
      expect(r.container.querySelector('.sg-spanchart__empty')).not.toBeNull();
      for (const k of ['pack', 'pos', 'drawn', 'hits', 'descs'] as const) expect(c()[k].size, k).toBe(0);
      expect(keys(c().rows)).toEqual([0]);
      expect(r.container.querySelectorAll('.sg-spanchart__table tbody tr').length).toBeGreaterThan(0);
      expect([c().move.from, c().move.to, c().move.P]).toEqual([null, null, null]);
      /* and lanes given again: drawn afresh */
      r.rerender(at(2));
      await flush();
      expect([keys(c().drawn), keys(c().hits)]).toEqual([[0, 1], [0, 1]]);
    } finally { delete (globalThis as any)[KEY]; }
  });
});
