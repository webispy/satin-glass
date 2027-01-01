/* Internal: what the charts share (charts.tsx and spanchart.tsx): the palette, the width a chart lays out to, the
   figure around a chart (legend, caption, live region, the table for screen readers), hiding a series, measuring a
   label and setting attributes while a move is painted. Not exported from the package. */
import { startTransition, useEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode, type Ref, type RefObject } from 'react';
import { cx, useIsoLayoutEffect } from './utils';
import { useMessages } from './messages';
import type { ChartSeries } from './charts';
import { Swatch, type LineMark, type PointShape } from './chart-marks';

export const COLOR = (i: number) => `var(--sg-chart-${(i % 6) + 1})`;

/** The width a chart lays out to. Read from a ResizeObserver — after the browser's own layout, never by forcing
    one (reading clientWidth while a whole dashboard mounts made every chart pay for a synchronous page layout).
    Until it is known (one frame) the chart holds its height with an empty box; the drawing then renders as a
    transition, in slices. The server writes that same empty box, so the browser's first render matches it and
    hydrates; without a ResizeObserver the fallback width is used, from the effect. */
export function useWidth<T extends HTMLElement>(fallback = 480) {
  const ref = useRef<T>(null);
  const [w, setW] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof ResizeObserver === 'undefined') { setW(fallback); return; }
    const ro = new ResizeObserver(([e]) => { const v = Math.round(e.contentRect.width) || fallback; startTransition(() => setW(v)); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** where a pointer is on an element, inside its border and in the element's own px: an ancestor may draw it larger or smaller (a CSS
    transform), and what a chart lays out is in its own */
export function localPoint(e: { clientX: number; clientY: number }, el: HTMLElement): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  const own = (at: number, drawn: number, size: number) => { const k = drawn / size; return Number.isFinite(k) && k > 0 && Math.abs(drawn - size) > 1 ? at / k : at; };   /* (a size is read in whole px) */
  return { x: own(e.clientX - r.left, r.width, el.offsetWidth) - el.clientLeft, y: own(e.clientY - r.top, r.height, el.offsetHeight) - el.clientTop };
}

/** sets attributes on an element (null removes one); nothing when the element is not there */
export function setAttrs(el: Element | null | undefined, a: Record<string, string | number | null>) {
  if (!el) return;
  for (const k in a) { const v = a[k]; if (v === null) el.removeAttribute(k); else el.setAttribute(k, String(v)); }
}

/** a tick label's width: measured in the tick's own font, in its own document, when both are given and that document
    can measure text (a canvas: no layout is read; digits as 0, the ticks' figures being tabular); otherwise near
    enough (6.5 px a character; wide characters about an em) */
const tickCtxs = new WeakMap<Document, CanvasRenderingContext2D | null>();
export const tickTextW = (t: string, font?: TickFont, doc?: Document) => {
  if (font && doc) {
    let c = tickCtxs.get(doc);
    /* (a page without canvas text, as jsdom: the estimate) */
    if (c === undefined) { c = doc.defaultView && 'CanvasRenderingContext2D' in doc.defaultView ? doc.createElement('canvas').getContext('2d') : null; tickCtxs.set(doc, c); }
    if (c) {
      c.font = font.font;
      /* 'normal' is ignored by the canvas, which would keep the last chart's spacing */
      if ('letterSpacing' in c) c.letterSpacing = font.spacing === 'normal' ? '0px' : font.spacing;
      return c.measureText(t.replace(/\d/g, '0')).width;
    }
  }
  return [...t].reduce((a, c) => a + (c.charCodeAt(0) > 0x1100 ? 11.5 : 6.5), 0);
};
export type TickFont = { font: string; spacing: string };

export type ChartChromeProps = {
  label: string; series: readonly ChartSeries[]; hidden: Set<string>; toggle: (k: string) => void; legend: boolean;
  /** the data table for screen readers (srTable), memoised by the chart on its data */
  table: ReactNode; announce: string; children: ReactNode; className?: string; style?: CSSProperties; caption?: ReactNode;
  /** the chart's resolved locale, for the words it writes */
  locale: string;
  /** what each series looks like besides its colour, in order: its line or its point */
  marks?: readonly { line?: LineMark; shape?: PointShape }[];
  /** the app's ref and attributes, for the figure */
  fref?: Ref<HTMLElement>; attrs?: HTMLAttributes<HTMLElement>;
};
/** The full data as a table for screen readers. Each chart memoises it on its data, not on the animated values:
    a morph renders every frame, and rebuilding a row per datum each time made long series stutter. */
export function srTable(label: string, head: string[], rows: { head: string; cells: string[] }[]): ReactNode {
  /* the wrapper holds the 1px box: a table grows to its content whatever width it is given, and a wide one (a scatter's four columns) made narrow pages scroll sideways */
  return (
    <div className="sg-visually-hidden"><table>
      <caption>{label}</caption>
      {/* the corner, over the rows' own headers, is an empty data cell: a header with no name names nothing */}
      <thead><tr><td />{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}><th scope="row">{r.head}</th>{r.cells.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}
export function ChartChrome({ label, series, hidden, toggle, legend, table, announce, children, className, style, caption, locale, marks, fref, attrs }: ChartChromeProps) {
  const words = useMessages(locale);
  return (
    <figure ref={fref} {...attrs} className={cx('sg-chart', className)} style={style} aria-label={label}>
      {legend && series.length > 1 && (
        <div className="sg-chart__legend" role="group" aria-label={words.chartSeries(label)}>
          {series.map((s, i) => (
            <button key={s.key} type="button" className="sg-chart__key" aria-pressed={!hidden.has(s.key)} onClick={() => toggle(s.key)}>
              <Swatch color={s.color ?? COLOR(i)} {...marks?.[i]} />{s.label}
            </button>
          ))}
        </div>
      )}
      {children}
      {caption && <figcaption className="sg-chart__caption">{caption}</figcaption>}
      <div className="sg-visually-hidden" aria-live="polite">{announce}</div>
      {table}
    </figure>
  );
}

/** the hidden keys that count for the series a chart has now: only their keys, and none while no legend key could
    show a series again (`legend` off, or fewer than two series) or when every series would be hidden. The same set
    when nothing in it is ruled out, and one empty set when all of it is */
const NONE: Set<string> = /* @__PURE__ */ new Set();
function hiddenAmong(h: Set<string>, series: readonly ChartSeries[], legend: boolean): Set<string> {
  if (h.size === 0) return h;
  const n = new Set<string>();
  if (legend && series.length > 1) for (const s of series) if (h.has(s.key)) n.add(s.key);
  if (n.size > 0 && series.every((s) => n.has(s.key))) n.clear();
  /* (none hidden is one set whatever ruled the choices out, so what a chart keeps by the set is kept) */
  return n.size === h.size ? h : n.size ? n : NONE;
}
/** The series a chart's legend has hidden, and the legend keys' toggle. What is kept is the reader's choices; what
    hides a series is those of them that count for the series the chart has now, with the legend it has (`legend`: whether
    it shows one, given two or more series), as SpanChart reads its kinds: a key whose series has gone hides nothing
    and does not count towards "at least one stays", and a series left alone, left with only hidden ones, or left
    without a legend shows. A change of series or legend forgets nothing: a choice applies again when the series, the
    others or the legend come back. A press that takes effect starts again from what is hidden then (a choice that
    did not count is dropped, as SpanChart drops one), keeping the choices for series that are away. */
export function useHidden(series: readonly ChartSeries[], legend = true) {
  const [stored, setHidden] = useState<Set<string>>(() => new Set());
  /* (as JSON: a key may hold any character, a separator too) */
  const seriesKey = JSON.stringify(series.map((s) => s.key));
  const hidden = useMemo(() => hiddenAmong(stored, series, legend), [stored, seriesKey, legend]);   // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (k: string) => setHidden((h) => {
    if (!series.some((s) => s.key === k)) return h;
    const now = hiddenAmong(h, series, legend);
    /* at least one series stays: a press that would hide the last one changes nothing, the choices kept included */
    if (!now.has(k) && !series.some((s) => s.key !== k && !now.has(s.key))) return h;
    /* from what is hidden now, keeping the choices for series that are away */
    const n = new Set(now);
    if (now !== h) for (const x of h) if (!series.some((s) => s.key === x)) n.add(x);
    if (n.has(k)) n.delete(k); else n.add(k);
    return n;
  });
  return [hidden, toggle] as const;
}

/** Listens for the Escape that puts a chart's hover details away with the focus anywhere (WCAG 1.4.13), and returns
    the way to stop. Nothing of the key is taken: it is neither prevented nor stopped. It is read on the plot's window,
    after everything on the document has had it, so which of the two put its listener there first does not matter: an
    Escape that something took (a layer closing, a field putting its text back: `defaultPrevented`) is not the
    chart's, and the next one is. Nor is one that ends an IME composition, or one on the plot itself (also inside a
    shadow root: the event's path), which the plot's own key handler takes. */
export function onHoverEscape(plot: Element | null | undefined, away: () => void): (() => void) | undefined {
  const win = plot?.ownerDocument.defaultView;
  if (!plot || !win) return;
  const on = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229 || e.defaultPrevented || e.composedPath().includes(plot)) return;
    away();
  };
  win.addEventListener('keydown', on);
  return () => win.removeEventListener('keydown', on);
}

const STEPS = /* @__PURE__ */ new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);
/** Escape and the details a chart shows for the point under the pointer (WCAG 1.4.13, as Heatmap's): while they show
    (`active`, a point's index or another key such as an item's id, opened by a pointer that hovers: `hover`), Escape
    puts them away (`clear`) wherever the
    focus is in the plot's document (onHoverEscape; a key pressed in another document, a frame's or its parent's, is
    not heard), and they stay away from that point until the pointer moves to another, presses or leaves, so the next
    pixel of movement does not bring them back. On the plot itself (`el`: an element in it) the plot's own key handler
    takes the key, and tells this with `keyed`. The plot is the element `el` is in that has the class `sg-chart__plot`, or
    else `el` itself (a chart whose plot is its own, as SpanChart's). The listener is there only while such details
    show, and not while the chart is hidden (Suspense, Activity). `has(i)`: whether the chart still has point `i`; a
    point put away that the chart no longer has is forgotten, so the one that takes its index shows. `hold`: the
    chart's useTipHold, told of each.
    Returns what the chart's pointer and key handlers ask: `shows(i)`, whether the pointer may show point `i` (not the
    one Escape put away, until it has been off it); `left()`, the pointer has left or pressed; `keyed(e, active)`, a
    key on the plot, with the point whose details show (null for none, and for a row a touch tapped). */
export function useHoverEscape<K = number>(el: RefObject<Element | null>, active: K | null, hover: boolean, clear: () => void, has: (i: K) => boolean, hold?: { away: DOMRect | null; past: boolean; put: () => void; reset: () => void }) {
  const away = useRef<K | null>(null);
  const open = hover && active !== null;
  useIsoLayoutEffect(() => {
    if (!open) return;
    return onHoverEscape(el.current?.closest('.sg-chart__plot') ?? el.current, () => { away.current = hold?.past ? null : active; hold?.put(); clear(); });
  }, [open, active]);   // eslint-disable-line react-hooks/exhaustive-deps
  useIsoLayoutEffect(() => { if (away.current !== null && !has(away.current)) { away.current = null; hold?.reset(); } });
  /* (one object for the chart's life: its handlers may keep it) */
  return useRef({
    shows: (i: K | null) => { if (away.current === null) return true; if (i === away.current) return false; away.current = null; return true; },
    left: () => { away.current = null; if (hold) hold.away = null; },
    /* Escape on the details keeps them away from the point under the pointer, as with the focus elsewhere (whichever
       opened them: a key pressed since, Shift even, makes them the keys'), and a key that steps to a point lets that
       go; any other key (Escape again as it repeats, with nothing showing) changes nothing */
    keyed: (e: { key: string }, at: K | null) => { if (e.key === 'Escape') { if (at !== null) { away.current = at; hold?.put(); } } else if (STEPS.has(e.key)) { away.current = null; hold?.reset(); } },
  }).current;
}

type At = { clientX: number; clientY: number; pointerType: string };
type Spot = { x: number; y: number };
/** The pointer's way to a chart's tooltip (WCAG 1.4.13): a hovering pointer's details (`hover`) stay while it crosses
    from the place it read a point at to the tooltip, and while it is over the tooltip, which lets clicks through to
    the plot. The way is the shape between that place and the tooltip, taken only across the sweep that reads the
    chart, so a sweep that drifts is not caught (`across`: the axis on which the tooltip stands clear of the pointer;
    null for a chart read in no one direction). Neither time nor speed counts. Details put away while the pointer was
    there (Escape) stay away until it has left where they were: the point under them is not the one it was reading.
    `holds(e)`: whether what shows stays as it is; when it does not, the place read is this one. `leave(e, clear)`: the
    pointer has left the plot; `clear` runs now or, over a tooltip that reaches past the plot, once it is off that.
    `put()` and `reset()` are useHoverEscape's: Escape has put the details away, or the point put away is let go. What
    a key, a focus or a touch opens (`hover` ends) is not the pointer's to hold or to close. */
export function useTipHold(box: RefObject<HTMLElement | null>, across: 'x' | 'y' | null, hover: boolean) {
  const way = useRef({
    hover, from: null as Spot | null, on: false, away: null as DOMRect | null, past: false, stop: () => {},
    /* (none while it has no size: not laid out) */
    tip: () => { const r = box.current?.querySelector('.sg-chart__tip')?.getBoundingClientRect(); return r?.width ? r : undefined; },
    holds(e: At) {
      way.stop();
      const x = e.clientX, y = e.clientY, a = way.from;
      if (e.pointerType === 'touch') { way.reset(); return false; }
      if (way.away) { if (within(way.away, x, y)) return true; way.away = null; }
      const tip = way.hover ? way.tip() : undefined;
      const dx = a ? Math.abs(x - a.x) : 0, dy = a ? Math.abs(y - a.y) : 0, crossing = !across || (across === 'y' ? dy > dx / 2 : dx > dy / 2);
      way.on = !!tip && ((way.on && within(tip, x, y)) || (!!a && crossing && (within(tip, x, y) || inWay(a, tip, x, y))));
      if (!way.on) way.from = { x, y };
      return way.on;
    },
    reset() { way.stop(); way.from = null; way.on = false; way.away = null; },
    /* (off the plot already, over what reached past it, the pointer has no point under it to keep quiet) */
    put() { const r = way.on && !way.past ? way.tip() : undefined; way.reset(); way.away = r ?? null; },
    leave(e: At, clear: () => void) {
      const doc = box.current?.ownerDocument;
      const gone = () => { way.reset(); clear(); };
      if (!doc || way.away || !way.holds(e)) { gone(); return; }
      /* over what reaches past the plot: followed on the page (as the event arrives: nothing under it can keep it)
         until it is off that, back on the plot, whose own handler takes it from there, or out of the window */
      const move = (ev: PointerEvent) => {
        const plot = box.current?.closest('.sg-chart__plot') ?? box.current;
        if (plot && ev.composedPath().includes(plot)) way.stop(); else if (way.holds(ev)) watch(); else gone();
      };
      const out = (ev: PointerEvent) => { if (!ev.relatedTarget) gone(); };
      const watch = () => {
        doc.addEventListener('pointermove', move, true); doc.addEventListener('pointerout', out, true);
        way.past = true;
        way.stop = () => { way.past = false; doc.removeEventListener('pointermove', move, true); doc.removeEventListener('pointerout', out, true); way.stop = () => {}; };
      };
      watch();
    },
  }).current;
  useIsoLayoutEffect(() => { way.hover = hover; if (!hover && !way.away) way.reset(); }, [hover]);   // eslint-disable-line react-hooks/exhaustive-deps
  useIsoLayoutEffect(() => () => way.stop(), []);   // eslint-disable-line react-hooks/exhaustive-deps
  return way;
}
const within = (r: DOMRect, x: number, y: number) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
/* in one of the triangles (not a flat one) from a place to a box's sides: with the box, the shape the two span */
function inWay(a: Spot, r: DOMRect, x: number, y: number) {
  const c: Spot[] = [{ x: r.left, y: r.top }, { x: r.right, y: r.top }, { x: r.right, y: r.bottom }, { x: r.left, y: r.bottom }];
  const side = (p: Spot, q: Spot) => (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x);
  return c.some((p, i) => { const q = c[(i + 1) % 4], s = [side(a, p), side(p, q), side(q, a)]; return s.some((v) => v !== 0) && (s.every((v) => v >= 0) || s.every((v) => v <= 0)); });
}
