/* Charts (0.3): own SVG charts for dashboards — line / area, bar (grouped, stacked), donut, sparkline, scatter (0.6) — and the
   small marks that live inside table cells (BarMeter, IntervalPlot).
   Every chart: series colours from the theme (--sg-chart-1…6, ≥ 3:1 on the card), a legend that hides and shows
   series, a crosshair tooltip that follows the pointer or the arrow keys (the plot is focusable and announces the
   point; Escape puts the tooltip away, the pointer's wherever the focus is: useHoverEscape; the pointer can cross
   to the tooltip and rest on it: useTipHold), and the full data as a
   hidden table for screen readers. Motion is the library's: entrances draw in on
   the named springs (bars rise at the pace of 'smooth' and gather on 'bouncy', the donut turns in on 'smooth', lines draw on a non-overshooting
   'gentle'), so they follow the motion personality; new data moves there on a spring per value that keeps its
   velocity when the data changes again mid-way. With reduced motion a chart fades in (140 ms) and data changes
   land at once. */
import { forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type Ref, type RefObject } from 'react';
import { Spring, animate, fade, loop, motionFor, prefersReducedMotion, springTiming, timing, eventWithin } from '@satin-glass/core';
import { useDevWarning } from './dev-warning';
import { cx, mergeRefs, useIsoLayoutEffect, useStableId, type Tone } from './utils';
import { useLocaleOf, useMessages } from './messages';
import { niceTicks } from './ticks';
import { COLOR, ChartChrome, localPoint, setAttrs, srTable, tickTextW, useHidden, useHoverEscape, useTipHold, useWidth, type TickFont } from './chart-kit';
import { defaultFmt, nf, tickFormat } from './chart-format';
import { LINES, SHAPES, Swatch, assign, lineClass, shapePath, type LineMark, type LinePattern, type PointShape } from './chart-marks';
export type { LinePattern, PointShape };
import { rangeShare } from './range';
export { niceTicks };

/* ------------------------------------------------------------------------------------------------ shared */
/** one line, group of bars or set of points in a chart (its `series`), or one group of a ScatterChart (its `groups`) */
export type ChartSeries = {
  /** in `series`, the field of each datum that holds this series' values; in a ScatterChart's `groups`, the value of
      the `group` field that puts a point in this group (`group="region"`: a point { region: 'west' } is in the
      group whose key is 'west') */
  key: string;
  /** its name in the legend, the tooltip and screen-reader announcements */
  label: string;
  /** any CSS colour (default: the chart palette, in the series' order) */
  color?: string;
};
/** a series of a LineChart: a ChartSeries and how its line is drawn */
export type LineSeries = ChartSeries & {
  /** how its line is drawn, in every theme (default: the chart's `line`) */
  line?: LinePattern;
};
/** a group of a ScatterChart: a ChartSeries and what its points are drawn as */
export type ScatterGroup = ChartSeries & {
  /** what its points are drawn as, in every theme (default: the chart's `shape`) */
  shape?: PointShape;
};
/** one row of a chart's `data`: a record of fields by name, holding each series' value (a number; null or undefined
    for a gap) and the category or x value it is drawn at */
export type ChartDatum = Record<string, string | number | null | undefined>;
type Fmt = (v: number) => string;

/* a bar's entrance: its length grows at the smooth spring's pace and never past its value, which is what it is read by;
   the spring's liveliness goes to its width, as surface tension: drawn thin while it travels, it gathers to its own
   width as it arrives, with the personality's swing (none in calm) (#610 R-122) */
const riseSpring = (el: Element) => ({ response: motionFor(el).smooth.response, damping: 1 });
/* more bars than this only grow: an animation each is too many, and bars that thin show no swing. Nor in calm */
const SWING_MAX = 120;
const swings = (box: ParentNode | null | undefined, el: Element) => motionFor(el).squash > 0 && (box?.querySelectorAll('.sg-chart__bar').length ?? 0) <= SWING_MAX;
const riseTime = (el: Element, swing: boolean) => Math.max(springTiming(riseSpring(el)).duration, swing ? springTiming(motionFor(el).bouncy).duration : 0);
function riseIn(col: SVGGElement, axis: 'x' | 'y', delay: number, swing: boolean) {
  animate(col, [{ transform: axis === 'y' ? 'scaleY(0)' : 'scaleX(0)' }, { transform: axis === 'y' ? 'scaleY(1)' : 'scaleX(1)' }], riseSpring(col), { delay, fill: 'backwards' });
  const thin = 1 - Math.min(0.7, motionFor(col).squash * 3.2);
  if (!swing) return;
  /* each bar about its own middle (its box's, by the stylesheet), so none leaves its place, even if resized meanwhile */
  col.querySelectorAll<SVGElement>('.sg-chart__bar').forEach((b) => animate(b, [{ transform: axis === 'y' ? `scaleX(${thin})` : `scaleY(${thin})` }, { transform: 'none' }], 'bouncy', { delay, fill: 'backwards' }));
}
/* defaults shared by every chart, so a memo keyed on them holds while the option is unset */
const asIs = (v: string) => v;
const NO_GROUPS: ScatterGroup[] = [];
/* An axis's tick labels, and the ticks it is leaving with the labels they were drawn with. The outgoing ticks are the
   ones on screen when the axis changed (rebuilt from the old endpoints, they could be ticks never shown: a 0.2 step
   rebuilt as 0.25). Labels are made once per set of ticks, not on every frame of the move. */
function useAxisLabels(ticks: number[], locale: string, own: Fmt | undefined, move = '') {
  const key = `${ticks.join(',')}|${locale}`;
  const fmt = useMemo(() => own ?? tickFormat(ticks, locale), [key, own]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* the ticks before these, kept as "previous props in state": set during render (React renders again at once), so a
     render that is dropped leaves nothing behind */
  type Kept = { key: string; ticks: number[]; fmt: Fmt; prev: { ticks: number[]; fmt: Fmt } | null; move: string };
  const [kept, setKept] = useState<Kept>({ key, ticks, fmt, prev: null, move });
  let h = kept;
  if (kept.key !== key) { h = { key, ticks, fmt, prev: { ticks: kept.ticks, fmt: kept.fmt }, move }; setKept(h); }
  /* a later move that leaves the ticks as they are: the change of ticks belongs to no move now (the same target can
     come back, and must not bring back ticks that went long ago) */
  else if (kept.move !== move && kept.move !== '') { h = { ...kept, fmt, move: '' }; setKept(h); }
  else if (kept.fmt !== fmt) { h = { ...kept, fmt }; setKept(h); }
  const prev = h.prev;
  /* while the axis moves (p < 1): the ticks it is leaving, each with its own label */
  const outgoing = (p: number) => (p < 1 && prev ? prev.ticks : ticks);
  const label = (t: number) => (ticks.includes(t) || !prev ? fmt : prev.fmt)(t);
  /* `move` names the chart's target: whether the ticks changed with the move to it (the same ends can come with a new
     step: −5 to 5 by 2.5, then by 5) */
  return { fmt, outgoing, label, changedWith: (m: string) => m !== '' && h.move === m && h.prev !== null };
}

/** the least and greatest of many numbers (NaN ignored): spreading a long series into Math.min / Math.max
    overflows the call stack */
function extent(vals: readonly number[]): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return [lo, hi];
}


/** Move numbers from the previous render to these on a spring each ('smooth' of the motion personality), keeping
    their velocity if the target changes again mid-way. At once the first time and with reduced motion. `now` is what
    a render draws; `painter` draws every frame of a move in place of a render, as useMorph's does (#85). */
function useTween(target: number[], el: React.RefObject<Element | null>, key: string, painter?: React.RefObject<((now: number[]) => boolean | void) | null>): { now: number[]; sample: () => number[]; moving: boolean } {
  const [, paint] = useState(0);
  const springs = useRef<Spring[] | null>(null), stop = useRef<(() => void) | null>(null);
  useIsoLayoutEffect(() => {
    const b = target, cur = springs.current;
    /* (a target that is not a finite number, or a spring one has left without one, is set at once too: such a spring
       never settles, and its loop would run for good) */
    if (!cur || cur.length !== b.length || prefersReducedMotion(el.current) || !b.every(Number.isFinite) || !cur.every((sp) => Number.isFinite(sp.value) && Number.isFinite(sp.velocity))) {
      stop.current?.(); stop.current = null;
      springs.current = b.map((v) => new Spring(v, 'smooth', el.current));
      paint((n) => n + 1);
      return;
    }
    if (cur.every((sp, i) => sp.target === b[i])) {
      /* set up again with the same target (shown after Activity or Suspense hid it): a move its hiding stopped half-way
         settles there rather than staying frozen (#82) */
      if (!stop.current && cur.some((sp) => sp.value !== sp.target)) { cur.forEach((sp) => sp.jump(sp.target)); paint((n) => n + 1); }
      return;
    }
    cur.forEach((sp, i) => { sp.set('smooth', el.current); sp.target = b[i]; });
    if (stop.current) return;   /* already running: it simply heads for the new targets */
    stop.current = loop((dt) => {
      let moving = false;
      for (const sp of cur) { sp.step(dt); if (sp.settled) sp.jump(sp.target); else moving = true; }
      const v = cur.map((sp) => sp.value), draw = painter?.current;
      /* settled: the end drawn in this frame, then rendered (a painter that finds what it needs missing hands the
         frame back to React) */
      if (!moving) { stop.current = null; draw?.(v); paint((n) => n + 1); return false; }
      if (!draw || draw(v) === false) paint((n) => n + 1);
      return true;
    });
  }, [key]);
  /* taken down (unmounted, or hidden by Activity or Suspense): the loop stops and is marked stopped, so a later change
     starts a new one. A layout effect: Suspense hiding a shown tree disconnects layout effects but keeps passive ones */
  useIsoLayoutEffect(() => () => { stop.current?.(); stop.current = null; }, []);
  /* the springs as they are (the target until they exist, or while its length changes and they are set up again) */
  const sample = () => { const cur = springs.current; return cur && cur.length === target.length ? cur.map((sp) => sp.value) : target; };
  return { now: sample(), sample, moving: stop.current !== null };
}

/** One transition for a whole chart's change: the scale, the gridlines and ticks, and the marks all move together
    from what is shown to the new state, on one progress that runs 0 → 1 at the personality's smooth pace without
    overshooting (a scale that swung past would misread the data mid-way). Values are in data units, so a resize
    redraws at once instead of tweening pixels. A change mid-way starts from what is shown. At once the first time,
    when the shape changes, and with reduced motion. `from` is the state the transition started from. */
/* rebase: where a new move starts from, given the move that was running (its from, to and progress) and what it drew
   (the plain interpolation); for a chart whose move is not one in units (a scale switch, drawn on the screen) */
type Rebase = (shownNow: number[], from: number[], to: number[], p: number) => number[];
/* tag: what else makes a new target (a scatter chart's scales: the same numbers on a linear and a log axis are not the
   same drawing) */
/* painter: draws a sample of the move straight into the chart's SVG. Given one, the loop calls it on every frame instead
   of rendering through React, and renders only when the move settles (#85): a render per frame waited for React's
   scheduler, which put it after the frame often enough for Firefox to hold a frame and then draw two steps at once,
   and rendering synchronously instead restarted every pending transition on each frame. The chart applies the same
   painter after each of its own commits (useFrame), so React's props never outlive a frame it drew */
type Painter = (now: number[], from: number[], p: number) => boolean | void;
/* shape: what the numbers of the target stand for (a bar chart's categories × series). A new shape draws the new target
   at once, as a new length does: two shapes of one length must not move into each other's places */
function useMorph(target: number[], el: React.RefObject<Element | null>, rebase?: Rebase, tag = '', painter?: React.RefObject<Painter | null>, shape = ''): { now: number[]; from: number[]; p: number; sample: () => [number[], number[], number] } {
  const key = `${tag}|${shape}|${target.join(',')}`;
  const st = useRef<{ from: number[]; to: number[]; key: string; shape: string; P: Spring | null; stop: (() => void) | null }>({ from: target, to: target, key, shape, P: null, stop: null });
  const [, paint] = useState(0);
  /* a difference past the largest number (−1e308 to 1e308) is taken in two parts, so the move stays finite */
  const lerp = (a: number[], b: number[], t: number) => b.map((v, i) => { const u = a[i] ?? v, d = v - u; return Number.isFinite(d) ? u + d * t : u * (1 - t) + v * t; });
  const p = st.current.P ? Math.min(1, Math.max(0, st.current.P.value)) : 1;
  useIsoLayoutEffect(() => {
    const m = st.current, mp = m.P ? Math.min(1, Math.max(0, m.P.value)) : 1, shownNow = lerp(m.from, m.to, mp);
    if (m.key === key) {
      m.shape = shape;
      /* set up again with the same target (shown after Activity or Suspense hid it): a change its hiding stopped
         half-way settles there rather than staying frozen (#82) */
      if (m.P && !m.stop) { m.P = null; m.from = m.to; paint((n) => n + 1); }
      return;
    }
    if (m.to.length !== target.length || m.shape !== shape || prefersReducedMotion(el.current) || !el.current) {
      m.stop?.(); m.stop = null; m.P = null; m.from = m.to = target; m.key = key; m.shape = shape; paint((n) => n + 1);
      return;
    }
    m.from = m.P && rebase ? rebase(shownNow, m.from, m.to, mp) : shownNow; m.to = target; m.key = key;
    m.P = new Spring(0, { response: motionFor(el.current).smooth.response, damping: 1 });
    m.P.target = 1;
    paint((n) => n + 1);
    m.stop ??= loop((dt) => {
      const P = m.P; if (!P) { m.stop = null; return false; }
      P.step(dt);
      /* settled in progress units (the spring's own test is for pixels) */
      if (Math.abs(1 - P.value) < 0.001 && Math.abs(P.velocity) < 0.01) {
        /* the end drawn in this frame, then React prunes what only the move needed (fading ticks, emptied bars) */
        m.P = null; m.from = m.to; m.stop = null; painter?.current?.(m.to, m.to, 1); paint((n) => n + 1); return false;
      }
      /* a painter that finds what it needs missing hands the frame back to React */
      const q = Math.min(1, Math.max(0, P.value)), draw = painter?.current;
      if (!draw || draw(lerp(m.from, m.to, q), m.from, q) === false) paint((n) => n + 1);
    });
  }, [key]);
  /* taken down (unmounted, or hidden by Activity or Suspense): the loop stops and is marked stopped, so a later change
     starts a new one. A layout effect: Suspense hiding a shown tree disconnects layout effects but keeps passive ones */
  useIsoLayoutEffect(() => () => { const m = st.current; m.stop?.(); m.stop = null; }, []);
  const m = st.current;
  /* the move as it is now, read when it is drawn (after a commit, a render's own values can be frames old) */
  const sample = (): [number[], number[], number] => {
    const q = m.P ? Math.min(1, Math.max(0, m.P.value)) : 1;
    return [m.P ? lerp(m.from, m.to, q) : m.to, m.from, m.P ? q : 1];
  };
  return { now: m.P ? lerp(m.from, m.to, p) : m.to, from: m.from, p: m.P ? p : 1, sample };
}

/* ---- painting a move (#85): what the charts' painters share */
/** the gridlines and their labels (`g[data-grid]`: a line, then its text), as tickLayer places them; false when one
    is not mounted */
function paintGrid(svg: SVGSVGElement, grid: { t: number; o: number; y: number }[], left: number, iw: number): boolean {
  for (const { t, o, y } of grid) {
    const gl = svg.querySelector(`g[data-grid="${t}"]`);
    if (!gl) return false;
    setAttrs(gl, { opacity: o < 1 ? o.toFixed(3) : null });
    setAttrs(gl.firstElementChild, { x1: left, x2: left + iw, y1: y, y2: y });
    setAttrs(gl.lastElementChild, { x: left - 8, y });
  }
  return true;
}
/** the category labels (`text[data-xl]`, its index): where each one is, and whether it shows; false when one that
    shows is not mounted */
function paintLabels(svg: SVGSVGElement, count: number, xOf: (i: number) => number, shows: (i: number) => boolean): boolean {
  const els = svg.querySelectorAll<SVGTextElement>('text[data-xl]');
  let n = 0;
  for (const el of els) {
    const i = +(el.dataset.xl ?? 0), on = shows(i);
    setAttrs(el, { x: xOf(i), display: on ? null : 'none' });
    if (on) n++;
  }
  let want = 0;
  for (let i = 0; i < count; i++) if (shows(i)) want++;
  return n === want;
}
/** the tooltip, beside the point it reads */
function paintTip(box: HTMLElement | null, x: number, w: number, y?: number, h?: number) {
  const tip = box?.querySelector<HTMLElement>(':scope > .sg-chart__tip');
  if (tip) { tip.style.left = `${x}px`; if (y !== undefined) tip.style.top = `${y}px`; tip.style.transform = tipShift(x, w, y, h, tip.style.getPropertyValue('--_ty') || undefined); }
}
/** the font a chart's category labels (or the labels `sel` finds) are drawn in, read from one with text once it is
    there and again whenever its size changes (a style or class change, a web font arriving: no read on every commit),
    and a count of the web fonts loaded since, to measure them again with; undefined until a label is drawn */
function useTickFont(box: RefObject<HTMLElement | null>, ready: boolean, data: unknown, sel = 'text[data-xl]'): [TickFont | undefined, number] {
  const [font, setFont] = useState<TickFont>();
  const [loads, setLoads] = useState(0);
  useIsoLayoutEffect(() => {
    /* a label with text (an empty one keeps its size whatever the font) */
    const t = [...(box.current?.querySelectorAll(sel) ?? [])].find((e) => e.textContent);
    if (!ready || !t) return;
    const read = () => {
      const cs = getComputedStyle(t), f = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, sp = cs.letterSpacing;
      setFont((o) => (o?.font === f && o.spacing === sp ? o : { font: f, spacing: sp }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(t);
    return () => ro.disconnect();
    /* the data again: the label it watched may have gone with a category */
  }, [ready, data]);
  useEffect(() => {
    const fonts = box.current?.ownerDocument.fonts;
    if (!fonts?.addEventListener) return;
    const on = () => setLoads((n) => n + 1);
    fonts.addEventListener('loadingdone', on);
    return () => fonts.removeEventListener('loadingdone', on);
  }, []);
  return [font, loads];
}
/** how many categories share a category label at a plot width: as many labels as fit, one per `per` px */
const strideAt = (iw: number, per: number, count: number) => Math.max(1, Math.ceil(count / Math.max(1, Math.floor(iw / per))));
/** whether a category's label is mounted while the plot's width moves through `iws` (its ends and now: the gutter moves
    one way): every stride that a width between them gives, found from how many labels fit, a handful at most however
    many categories there are (every whole number between the two strides was thousands for a long axis) */
function labelSteps(iws: number[], per: number, count: number): (i: number, shows: (i: number, step: number) => boolean) => boolean {
  const lo = Math.max(1, Math.floor(Math.min(...iws) / per)), hi = Math.max(1, Math.floor(Math.max(...iws) / per));
  const steps = new Set<number>();
  for (let n = lo; n <= hi; n++) steps.add(Math.max(1, Math.ceil(count / n)));
  return (i, shows) => { for (const k of steps) if (shows(i, k)) return true; return false; };
}
/** draws a chart's move after each of its commits and hands its painter to the move's frame loop. The painter is this
    render's (never one from a render React dropped), and what React just wrote is drawn over with the move as it is
    now. At rest, with nothing drawn by a frame since, React's own drawing stands (drawing it again cost a second pass
    on every hover) */
function usePainter<A extends unknown[]>(painter: React.RefObject<((...a: A) => boolean | void) | null>, draw: (...a: A) => boolean | void, sample: () => A, moving: boolean) {
  const framed = useRef(false);
  useIsoLayoutEffect(() => {
    painter.current = (...a: A) => { framed.current = true; return draw(...a); };
    if (moving || framed.current) { draw(...sample()); framed.current = moving; }
    return () => { painter.current = null; };
  });
}

/** Gridlines and their labels while the scale moves: the new ticks fade in, the old ones fade out, all placed on the
    scale as it is now. */
function tickLayer(next: number[], prev: number[], p: number): { t: number; o: number }[] {
  const all = new Map<number, number>();
  for (const t of next) all.set(t, prev.includes(t) ? 1 : p);
  if (p < 1) for (const t of prev) if (!all.has(t)) all.set(t, 1 - p);
  return [...all].map(([t, o]) => ({ t, o }));
}

/* ---- the ticks of a scale that runs up the plot (LineChart, upright bars), which never show outside it (#600: the
   scale carried the ticks it was leaving out of the plot and over the legend, still half shown) */
/* how far past the plot's edge a tick may still show while its scale moves, in px. A label at rest on the edge stands
   half its 14 px line past it, in the room the chart keeps for it (M.top); its figures reach some 4 px to either side
   of its gridline, so 3 px further out they are still within that room */
const TICK_PAD = 3;
/** where a value stands along a scale from `lo` to `hi`, as a fraction of its length (in halves: the span of −1e308 to
    1e308 is past the largest number; halving is exact, so nothing else moves) */
const along = (v: number, lo: number, hi: number) => (v / 2 - lo / 2) / (hi / 2 - lo / 2 || 1);
/** a value's y in a plot `ih` px high under `top`, on a scale from `lo` (the plot's bottom) to `hi`. The one mapping for
    what is drawn and for whether a tick is inside the plot: two ways round the same sum part at 1e16 by more than
    TICK_PAD */
const plotY = (v: number, lo: number, hi: number, top: number, ih: number) => top + ih - along(v, lo, hi) * ih;
/** a place held within a million px (a tick of a huge new scale, placed on a tiny old one, would land at Infinity) */
const held = (y: number) => Math.max(-1e6, Math.min(1e6, y));
/** a tick as drawn: its opacity and the label it was drawn with */
type TickMark = { t: number; o: number; label: string };
/** the ticks a chart drew last (`drawn`: by a commit that stands, or by the painter since); of those the ones that
    showed when the move now running began (`start`; null at rest), and how far past the plot's edge a tick may show
    in that move, as a fraction of the plot's height then (`pad`); the move itself (`from`) */
type TickCarry = { from: number[] | null; start: Map<number, TickMark> | null; pad: number; drawn: TickMark[] };
/** Keeps what a chart's ticks showed when its present move began, so a move that starts while another is running (a
    legend key pressed twice) fades each tick on from the opacity it has, with the label it has, rather than from
    full or from nothing. Called after useMorph: a new move is one with a new `from` (useMorph makes one per move, and
    at its end); with no move running there is nothing to carry. A tick showed if the opacity written for it (three
    decimals) is not 0. `pad` is kept with it (TICK_PAD over the plot's height), so a plot resized while the move
    runs keeps each fade's timing.
    What was drawn last is recorded by the chart, and only what reached the page: the painter's ticks once it has
    painted them, and a commit's own only when no move began or ended in it (the commit in which one begins was
    rendered before it began, and React renders again before the page is painted). So two changes before the first
    frame both start from what was on screen */
function useTickCarry(sample: () => [number[], number[], number], pad: number) {
  const carry = useRef<TickCarry>({ from: null, start: null, pad, drawn: [] });
  useIsoLayoutEffect(() => {
    const c = carry.current, [, from, p] = sample();
    if (from === c.from) return;
    c.from = from; c.pad = pad;
    c.start = p < 1 ? new Map(c.drawn.filter((k) => +k.o.toFixed(3) > 0).map((k) => [k.t, k])) : null;
  });
  return carry;
}
/** The ticks of a scale that moves from the ends `from` to the ends `to` (in a straight line, as useMorph moves every
    number), `p` of the way: the scale's own (`next`, with their labels as written for this set, `texts`) and the ones
    that showed when the move began (`carry.start`), each with the label it has, fading on from the opacity it had
    then, to shown or to gone, and placed by the chart's own mapping for a tick (`Y`). Where the scale carries a tick is
    known from the move's ends, so the fade is fitted to its way: a tick carried out of the plot (from `top`, `ih` px
    high) has faded out when it reaches the edge, not cut there part shown; one that comes in from outside starts to
    fade in at the edge; a tick that stays inside fades over the whole move. "The edge" is TICK_PAD past the plot as
    it was when the move began, and a tick whose place as drawn now is further out than TICK_PAD is not shown,
    whatever its fade: that test is on the very number drawn. At rest, the scale's ticks, shown. Arithmetic on the
    move's own numbers: nothing is read from the page, and no label is written anew */
function fadingTicks(next: number[], texts: string[], carry: TickCarry, p: number, from: [number, number], to: [number, number], Y: (t: number) => number, top: number, ih: number): (TickMark & { y: number })[] {
  const start = carry.start;
  if (!start || p >= 1) return next.map((t, i) => ({ t, o: 1, label: texts[i], y: Y(t) }));
  /* scaled down by a power of two (exact): neither a span of the whole number line nor its padded edge overflows */
  const K = 1 / 64, pad = carry.pad, slack = 1e-9 * Math.abs(from[1] * K - from[0] * K);
  /* how far a tick is past the padded edge at the high end (`up`) or the low end of a scale, in the scale's units: above
     0 it is outside. Along the move each is a straight line in the progress, so where it crosses 0 is where the tick
     crosses that edge (and it crosses one only once: its place on the scale goes one way) */
  const past = (t: number, [lo, hi]: [number, number], up: boolean) => (up ? t * K - lo * K - (1 + pad) * (hi * K - lo * K) : lo * K - t * K - pad * (hi * K - lo * K));
  return [...new Set([...next, ...start.keys()])].map((t) => {
    const was = start.get(t), o0 = was?.o ?? 0, mine = next.indexOf(t);
    const up0 = past(t, from, true), dn0 = past(t, from, false), up1 = past(t, to, true), dn1 = past(t, to, false);
    const in0 = up0 <= slack && dn0 <= slack, in1 = !(up1 > 0) && !(dn1 > 0);
    /* the progress at which it is on the edge it crosses, on its way out or on its way in */
    const q = (in0 ? up1 > 0 : up0 > 0) ? up0 / (up0 - up1) : dn0 / (dn0 - dn1);
    const o = mine >= 0 ? o0 + (1 - o0) * (in0 ? p : p > q ? (p - q) / (1 - q) : 0) : !in0 ? 0 : in1 ? o0 * (1 - p) : q > p ? o0 * (1 - p / q) : 0;
    const y = Y(t), inside = y >= top - TICK_PAD && y <= top + ih + TICK_PAD;
    /* (0 too for what is not a number) */
    return { t, o: inside && o > 0 ? Math.min(1, o) : 0, label: mine >= 0 ? texts[mine] : was?.label ?? '', y };
  });
}

/** a value to plot: a finite number (anything else is a gap) */
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** A series' values with each gap set on the straight line between the values around it (the nearest one at an
    end; `none` when the series has no value at all). */
function bridged(vals: readonly unknown[], none: number): number[] {
  /* one pass: each gap is filled when the value after it is reached (a search per gap was quadratic on sparse series) */
  const out: number[] = new Array(vals.length);
  let prev = -1;
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i];
    if (!isNum(v)) continue;
    const a = prev < 0 ? v : (vals[prev] as number);
    for (let j = prev + 1; j < i; j++) out[j] = prev < 0 ? v : a + ((v - a) * (j - prev)) / (i - prev);
    out[i] = v; prev = i;
  }
  if (prev < 0) return vals.map(() => none);
  for (let j = prev + 1; j < vals.length; j++) out[j] = vals[prev] as number;
  return out;
}

/** Monotone cubic path through points (no overshoot between data points: a smooth line never invents a peak). */
function pathOf(pts: [number, number][], smooth: boolean): string {
  if (!pts.length) return '';
  if (!smooth || pts.length < 3) return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join('');
  const n = pts.length, dx: number[] = [], m: number[] = [], t: number[] = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1); }
  t[0] = m[0]; t[n - 1] = m[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (3 * (dx[i - 1] + dx[i])) / ((2 * dx[i] + dx[i - 1]) / m[i - 1] + (dx[i] + 2 * dx[i - 1]) / m[i]);
  let d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], h = dx[i] / 3;
    d += `C${(x0 + h).toFixed(2)},${(y0 + h * t[i]).toFixed(2)} ${(x1 - h).toFixed(2)},${(y1 - h * t[i + 1]).toFixed(2)} ${x1.toFixed(2)},${y1.toFixed(2)}`;
  }
  return d;
}

/* draw a line in once it is mounted (stroke offset on a normalised path length) */
function useDrawIn(ref: React.RefObject<SVGGElement | null>, deps: unknown[] = []) {
  useIsoLayoutEffect(() => {
    const g = ref.current;
    if (!g) return;
    if (prefersReducedMotion(g)) { fade(g as unknown as HTMLElement, 0, 1, timing.appear); return; }
    /* the pace of the personality's 'gentle', never overshooting (a stroke drawn past its end would leave a gap) */
    const draw = { response: motionFor(g).gentle.response, damping: 1 };
    const ends: (() => void)[] = [];
    g.querySelectorAll<SVGPathElement>('[data-draw]').forEach((p, i) => {
      const timing = { delay: i * 60, fill: 'backwards' } as const;
      /* a Sparkline's path has a length of 1 always */
      if (!p.classList.contains('sg-chart__line')) { animate(p, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], draw, timing); return; }
      /* a pattern is made of the dash itself, so such a line is uncovered from its start instead (with room around it for
         its width), and the dots beside it with it */
      const dash = getComputedStyle(p).strokeDasharray;
      if (dash && dash !== 'none') {
        animate(p.parentElement!, [{ clipPath: 'inset(-9px 100% -9px -9px)' }, { clipPath: 'inset(-9px -9px -9px -9px)' }], draw, timing);
        return;
      }
      /* on a length of 1, which would stretch a pattern: only for as long as the line draws in */
      const a = animate(p, [{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], draw, timing);
      if (a.playState === 'finished') return;
      p.setAttribute('pathLength', '1');
      /* and no longer when the page is printed meanwhile: print gives the line its pattern */
      const view = p.ownerDocument.defaultView;
      let over = false;
      const done = () => { if (over) return; over = true; p.removeAttribute('pathLength'); view?.removeEventListener('beforeprint', end); };
      const end = () => { done(); a.cancel(); };
      view?.addEventListener('beforeprint', end);
      a.finished.then(done, done);
      ends.push(end);
    });
    g.querySelectorAll<SVGElement>('[data-fade]').forEach((p) => { animate(p, [{ opacity: 0 }, { opacity: 1 }], 'gentle', { delay: 200, fill: 'backwards' }); });
    /* hidden by an Activity and shown again, it starts afresh: the first must not take the length from the second */
    return () => { for (const end of ends) end(); };
  }, deps);
}

type Active = number | null;

/** keyboard on a plot: ←/→ Home/End move the active index; Escape clears it (none: left to what is around) */
function plotKeys(e: KeyboardEvent, count: number, active: Active, set: (a: Active) => void) {
  const k = e.key;
  if (count <= 0) active = null;
  let n: number | null | undefined;
  if (k === 'ArrowRight' || k === 'ArrowDown') n = active === null ? 0 : Math.min(count - 1, active + 1);
  else if (k === 'ArrowLeft' || k === 'ArrowUp') n = active === null ? count - 1 : Math.max(0, active - 1);
  else if (k === 'Home') n = 0;
  else if (k === 'End') n = count - 1;
  else if (k === 'Escape' && active !== null) n = null;
  if (n === undefined) return;
  e.preventDefault();
  set(n !== null && n >= 0 && n < count ? n : null);   /* nothing to step to without data */
}

type TipRow = { color: string; label: string; value: string; line?: LineMark; shape?: PointShape };
/* beside the point, on the side with more room, and never past the plot's sides: a card would cut it off (#610 R-255).
   `y` in a height `h`: a chart so narrow that the words wrap keeps it within the plot's top and bottom too */
const tipShift = (x: number, w: number, y = 0, h = 0, ty?: string) => `translate(clamp(${-x}px, ${x > w * 0.6 ? '-100% - 12px' : '12px'}, ${w - x}px - 100%), ${ty ? (h > 0 ? `clamp(${-y}px, ${ty}, ${h - y}px - 100%)` : ty) : h > 0 && w < 320 ? `clamp(${-y}px, -50%, ${h - y}px - 100%)` : '-50%'})`;
/* `place`: where it goes instead of beside a point (horizontal bars put it under or over the row) */
function Tip({ x, y, w, h, title, rows, place, ty }: { x: number; y: number; w: number; h?: number; ty?: string; title: string; rows: TipRow[]; place?: CSSProperties }) {
  return (
    <div className={cx('sg-chart__tip', !place && 'sg-chart__tip--beside')} aria-hidden="true" style={place ?? { left: x, top: y, transform: tipShift(x, w, y, h, ty), '--_ty': ty } as CSSProperties}>
      <div className="sg-chart__tip-title">{title}</div>
      {rows.map((r) => <div key={r.label} className="sg-chart__tip-row">{r.color && <Swatch color={r.color} line={r.line} shape={r.shape} />}{r.label}<b>{r.value}</b></div>)}
    </div>
  );
}

/** which end of the plot the tooltip of a chart read sideways stands at: away from the pointer, so a sweep does not
    run into it, and the same end until the pointer comes level with it there; neither for a touch and the keys, whose
    tooltip stands in the middle */
function useTipEnd(box: RefObject<HTMLElement | null>, top: number, ih: number) {
  const [end, setEnd] = useState<'top' | 'bottom' | null>(null);
  const pick = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') { setEnd(null); return; }
    const y = localPoint(e, e.currentTarget as HTMLElement).y, h = box.current?.querySelector<HTMLElement>('.sg-chart__tip')?.offsetHeight;
    setEnd((was) => {
      if (h === undefined || !was) return y > top + ih / 2 ? 'top' : 'bottom';
      const free = { top: y - (top + h), bottom: top + ih - h - y };
      return free[was] >= 12 ? was : free.top > free.bottom ? 'top' : 'bottom';
    });
  };
  return { pick, at: (kbd: boolean) => (kbd || !end ? { y: top + ih / 2 } : end === 'top' ? { y: top, ty: '0px' } : { y: top + ih, ty: '-100%' }) };
}

const M = { top: 10, right: 12, bottom: 26 };
/** the active index while it still points into the data (data can shrink under a point being shown) */
const within = (active: Active, count: number): Active => (active !== null && active >= 0 && active < count ? active : null);
const yAxisWidth = (labels: string[]) => Math.max(28, Math.max(...labels.map((l) => l.length)) * 7 + 10);

/* ------------------------------------------------------------------------------------------------ LineChart */
export type LineChartProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** one object per x position, in order: its label under `x` and each series' value under the series' key; a
      value that is not a number (null, missing) is a gap: the line breaks there, and a bar chart draws no bar */
  data: readonly ChartDatum[];
  /** key of the x label in each datum */
  x: string;
  /** what to draw: each series' `key` in the data, its `label` (legend, tooltip, table), its `color` (default: the
      theme's chart colours, in order) and its `line` */
  series: readonly LineSeries[];
  /** how every line is drawn, in every theme: 'solid', 'dashed', 'dotted', 'dash-dot', 'short-dash' or
      'dash-dot-dot'; a series' own `line` comes first. Left out, lines are solid; when there are several,
      each of the first six has a pattern of its own in high contrast, forced colours and print. Lines given the same
      pattern differ by colour alone: they can look alike in print, in forced colours and to a reader who does not see the colours */
  line?: LinePattern;
  /** fill under the lines */
  area?: boolean;
  /** 'smooth' (monotone: it never overshoots a point) or 'linear' (straight segments) */
  curve?: 'smooth' | 'linear';
  /** have zero on the y axis, at its start under values above zero and at its end over values below (default: for
      areas, whose fill closes on the zero line). Where zero is not on the axis, an area's fill closes on the plot's
      edge nearest zero */
  zero?: boolean;
  /** the plot's height in px; the width follows the container */
  height?: number;
  /** writes the values on the axis, in the tooltip and in the table (default: the locale's numbers, compact from 10,000) */
  yFormat?: Fmt;
  /** writes the x labels (axis, tooltip, table; default: the label as it is in the data) */
  xFormat?: (v: string) => string;
  /** keys above the plot that hide and show series (with two or more) */
  legend?: boolean;
  /** BCP 47 locale for the default number formats and the words the chart writes (default: the ThemeProvider's
      `locale`, else 'en-US') */
  locale?: string;
  'aria-label': string;
  /** a note under the chart (source, units), its figcaption */
  caption?: ReactNode;
  className?: string; style?: CSSProperties;
};

/* an area's fill at the line (it fades to nothing where the area closes) */
const FILL = 0.22;
/* wider than any drawing (the fills' clip is to the plot's height alone) */
const CLIP = 1e6;
type Fade = { y1: number; y2: number; at: number; a: number; b: number };
/* writes a frame's fade into the gradient React mounted; false when it is not there */
function paintFade(el: Element | null, g: Fade): boolean {
  const stops = el?.children;
  if (!el || !stops || stops.length < 3) return false;
  setAttrs(el, { y1: g.y1, y2: g.y2 });
  setAttrs(stops[0], { 'stop-opacity': g.a }); setAttrs(stops[1], { offset: g.at }); setAttrs(stops[2], { 'stop-opacity': g.b });
  return true;
}
export const LineChart = /* @__PURE__ */ forwardRef<HTMLElement, LineChartProps>(function LineChart({ data, x, series, line, area, curve = 'smooth', zero, height = 240, yFormat, xFormat: xFormatProp, legend = true, locale: localeProp, 'aria-label': label, caption, className, style, ...rest }, fref) {
  useDevWarning('LineChart', 'no name', ({ namelessChart }) => namelessChart(label));
  const locale = useLocaleOf(localeProp);
  const fmt = yFormat ?? defaultFmt(locale), xFormat = xFormatProp ?? asIs;
  const [box, measured] = useWidth<HTMLDivElement>();
  const width = measured ?? 0;
  const g = useRef<SVGGElement>(null);
  const [hidden, toggle] = useHidden(series, legend);
  const [activeState, setActive] = useState<Active>(null);
  const active = within(activeState, data.length);
  /* a point the data no longer has is let go, so it does not come back when the data grows again */
  if (activeState !== null && active === null) setActive(null);
  const [kbd, setKbd] = useState(false);
  /* Escape puts the pointer's details away wherever the focus is (WCAG 1.4.13) */
  const hold = useTipHold(box, 'y', !kbd), end = useTipEnd(box, M.top, height - M.top - M.bottom);
  const tips = useHoverEscape(box, active, !kbd, () => setActive(null), (i) => i < data.length, hold);
  const gid = useStableId('sg-lc');
  const assigned = assign(LINES, series.map((s) => s.line), line), patterned = assigned.filter((m) => m.value !== 'solid');
  /* samples of the lines stand in the legend and the tooltip wherever a line is not solid: everywhere for one the app
     asked for, else where the stylesheet draws the automatic ones */
  const samples = patterned.length > 0, always = patterned.some((m) => !m.auto);
  const lines = assigned.map((m): LineMark => ({ ...m, always }));
  useDevWarning('LineChart', 'unknown line', ({ unknown }) => unknown('line', LINES, [line, ...series.map((s) => s.line)]));
  const shown = series.filter((s) => !hidden.has(s.key));
  const vals = shown.flatMap((s) => data.map((d) => d[s.key]).filter(isNum));
  /* zero on the scale, whichever side of it the values are: an area stands on the zero line or hangs from it (zero
     joined the scale only from below, and the fill of values all below zero closed far above the plot) */
  const [vlo, vhi] = extent(vals), toZero = zero ?? area, lo = Math.min(vlo, toZero ? 0 : Infinity), hi = vals.length ? Math.max(vhi, toZero ? 0 : -Infinity) : vhi;
  const ticks = niceTicks(lo, hi, Math.max(2, Math.round(height / 56)));
  const tickFmt = useAxisLabels(ticks, locale, yFormat).fmt, ticksKey = ticks.join(',');
  /* the ticks' labels, written when React renders (so a formatter that reads what the app keeps beside it is asked
     again whenever the app renders) and not on a move's frames: what the painter keeps as drawn is what React wrote */
  const tickTexts = ticks.map(tickFmt);
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  /* the gutter for the labels moves with the scale (useMorph): set at once, the plot jumped sideways when the labels'
     width changed (0.25 → 90) */
  const leftTo = yAxisWidth(tickTexts), ih = height - M.top - M.bottom;
  /* the scale and every point (per series × point, in data units) move as one (useMorph). A gap stands on the
     straight line between its neighbours: unseen while it is a gap, and where a value that fills it rises from */
  const painter = useRef<Painter | null>(null);
  /* the ticks are part of the move, as the bars' are: a new step between the same ends (a change of height makes one)
     fades in, also while a move is running, when its ticks would else change under it */
  const morph = useMorph([y0, y1, ...series.flatMap((s) => bridged(data.map((d) => d[s.key]), y0)), leftTo], box, undefined, ticksKey, painter);
  const carry = useTickCarry(morph.sample, TICK_PAD / Math.max(1, ih));
  const stepOf = (iw: number) => strideAt(iw, 72, data.length);
  /* a label's width, near enough (11.5 px figures; wide characters about an em) */
  const labelW = (i: number) => tickTextW(xFormat(String(data[i][x])));
  /* every step-th label, and the last one when it does not crowd the one before: drawn back from the plot's end, it
     takes its whole width from the room before it, so it shows when the gap left is at least half the gap between the
     others (a stride of three days left it 8 px from the one before), whether or not it falls on the stride. With two
     labels only, the gap between them is the whole width. Without a width (which labels to mount while the width
     moves) it is mounted, and shows once the width decides */
  const every = (i: number, k: number, iw?: number) => {
    const n = data.length;
    if (i !== n - 1 || i === 0) return i % k === 0;
    if (iw === undefined) return true;
    const dx = iw / (n - 1), prev = Math.floor((i - 1) / k) * k, wp = labelW(prev);
    /* and never closer than 8 px, however wide the label before it */
    return (i - prev) * dx - labelW(i) - (prev === 0 ? wp : wp / 2) >= Math.max(8, (Math.min(k, i) * dx - wp) / 2);
  };
  /* everything that moves, for one sample of the move: React renders it, and the painter writes it on every frame of a
     move (#85) */
  const geom = (now: number[], from: number[], p: number) => {
    const left = now[now.length - 1];
    const iw = Math.max(10, width - left - M.right);
    const X = (i: number) => left + (data.length <= 1 ? iw / 2 : (i / (data.length - 1)) * iw);
    const [sy0, sy1] = now, [py0, py1] = from;
    const Y = (v: number) => plotY(v, sy0, sy1, M.top, ih);
    const ys = now.slice(2, -1).map(Y);
    /* the ticks that showed when the move began fade out, each with the label it was drawn with, and none shows
       outside the plot (fadingTicks); a tick far outside it is held (the lines and the area are drawn where they are) */
    const grid = fadingTicks(ticks, tickTexts, carry.current, p, [py0, py1], [y0, y1], (t) => held(Y(t)), M.top, ih);
    /* the area closes on the zero line, or with no zero on the scale (`zero` off, or a scale on its way) on the
       plot's edge nearest to it, never outside the plot */
    const base = Y(Math.min(Math.max(sy0, 0), sy1));
    /* nothing is drawn until the width is known (the server, the first render) */
    const lines = series.map((s, si) => {
      if (hidden.has(s.key) || measured === null) return null;
      /* a gap breaks the line and the area: one piece per run of values (the data as it is now, so a gap opens or
         closes at once and the points then move) */
      const runs: [number, number][][] = [];
      data.forEach((d, i) => {
        if (!isNum(d[s.key])) return;
        const pt: [number, number] = [X(i), ys[si * data.length + i] ?? Y(y0)];
        if (i > 0 && isNum(data[i - 1][s.key])) runs[runs.length - 1].push(pt); else runs.push([pt]);
      });
      /* a value alone between gaps is a dot: a zero-length piece drawn with the line's round caps */
      const line = runs.map((r) => pathOf(r, curve === 'smooth') + (r.length === 1 ? 'h0' : '')).join('');
      const fill = runs.filter((r) => r.length > 1).map((r) => `${pathOf(r, curve === 'smooth')}L${r[r.length - 1][0]},${base}L${r[0][0]},${base}Z`).join('');
      /* the fill is strongest at the line and fades to nothing at the line it closes on, from above and from below
         (in the drawing's own units, as it is in this frame: a line that crosses zero fades to it from both sides, at
         one slope, and one that moves across it has no frame where the fill turns over) */
      let top = base, bot = base;
      /* over the pieces that are filled (a value alone between gaps is a dot, with no fill), as far as the plot goes:
         a line that is outside it for now (shown again beside a scale that has yet to reach it) is clipped there */
      if (area) for (const r of runs) if (r.length > 1) for (const q of r) { const y = Math.min(M.top + ih, Math.max(M.top, q[1])); if (y < top) top = y; else if (y > bot) bot = y; }
      const up = base - top, down = bot - base, most = Math.max(up, down, 1e-6);
      const grad: Fade = bot - top > 1e-6 ? { y1: top, y2: bot, at: up / (bot - top), a: FILL * (up / most), b: FILL * (down / most) } : { y1: base, y2: base + 1, at: 0, a: 0, b: 0 };
      /* the same dots again, for a pattern of dashes, which may leave one out (shown there alone, charts.css) */
      const dots = runs.filter((r) => r.length === 1).map((r) => `${pathOf(r, false)}h0`).join('');
      return { key: s.key, si, line, dots, fill, grad };
    });
    /* the crosshair's dots sit on the lines as drawn (on the target values, they left the line while it moved) */
    const dot = (si: number, i: number) => ys[si * data.length + i] ?? Y(y0);
    return { left, iw, X, grid, step: stepOf(iw), lines, dot };
  };
  const G = geom(morph.now, morph.from, morph.p), moving = morph.p < 1;
  const { left, iw, X } = G;
  /* while it moves, every label the moving gutter can make room for is mounted, and the painter shows the ones it does */
  const labelled = labelSteps(moving ? [Math.max(10, width - morph.from[morph.from.length - 1] - M.right), Math.max(10, width - leftTo - M.right), iw] : [iw], 72, data.length);
  useDrawIn(g, [measured !== null]);
  /* the layout as last drawn: what a pointer is over (React's at rest, the painter's while it moves) */
  const geo = useRef(G);
  useIsoLayoutEffect(() => { geo.current = G; if (measured !== null && morph.sample()[1] === morph.from) carry.current.drawn = G.grid; });
  /* draws a sample into what React mounted; false when it needs something that is not there (React renders instead) */
  const draw = (now: number[], from: number[], p: number): boolean => {
    const svg = box.current?.querySelector('svg');
    if (!svg) return true;
    const D = geom(now, from, p);
    geo.current = D;
    if (!paintGrid(svg, D.grid, D.left, D.iw)) return false;
    carry.current.drawn = D.grid;
    if (!paintLabels(svg, data.length, D.X, (i) => every(i, D.step, D.iw))) return false;
    /* by the key as data, not in a selector (a key can hold what a selector cannot) */
    const groups = new Map([...svg.querySelectorAll<SVGGElement>('g[data-k]')].map((el) => [el.dataset.k, el]));
    for (const l of D.lines) {
      if (!l) continue;
      const sg = groups.get(l.key);
      if (!sg) return false;
      setAttrs(sg.querySelector('[data-draw]'), { d: l.line });
      setAttrs(sg.querySelector('.sg-chart__dots'), { d: l.dots });
      const f = sg.querySelector('[data-fade]');
      if (f) setAttrs(f, { d: l.fill }); else if (area && l.fill) return false;
      if (f && !paintFade(svg.querySelector(`[data-grad="${l.si}"]`), l.grad)) return false;
    }
    if (active !== null) {
      setAttrs(svg.querySelector('.sg-chart__cross line'), { x1: D.X(active), x2: D.X(active) });
      for (const c of svg.querySelectorAll<SVGCircleElement>('.sg-chart__cross circle')) setAttrs(c, { cx: D.X(active), cy: D.dot(+(c.dataset.si ?? 0), active) });
      paintTip(box.current, D.X(active), width);
    }
    return true;
  };
  usePainter(painter, draw, morph.sample, moving);
  const onMove = (e: React.PointerEvent) => {
    const px = localPoint(e, e.currentTarget as HTMLElement).x, at = geo.current;
    const i = data.length ? Math.max(0, Math.min(data.length - 1, Math.round(((px - at.left) / at.iw) * (data.length - 1)))) : null;
    if (hold.holds(e)) return;
    end.pick(e);
    if (!tips.shows(i)) return;
    setKbd(false);
    setActive(i);
  };
  const cell = (v: ChartDatum[string]) => (isNum(v) ? fmt(v) : '—');
  const rowsFor = (i: number): TipRow[] => shown.map((s) => { const si = series.indexOf(s); return { color: s.color ?? COLOR(si), label: s.label, value: cell(data[i][s.key]), line: samples ? lines[si] : undefined }; });
  const announce = kbd && active !== null ? `${xFormat(String(data[active][x]))}: ${rowsFor(active).map((r) => `${r.label} ${r.value}`).join(', ')}` : '';
  /* keyed on the formatters too: the defaults are kept at module level, but an app's inline one is new on every render */
  const table = useMemo(() => srTable(label, series.map((s) => s.label), data.map((d) => ({ head: xFormat(String(d[x])), cells: series.map((s) => cell(d[s.key])) }))), [label, series, data, x, xFormat, fmt]);
  return (
    <ChartChrome label={label} locale={locale} series={series} hidden={hidden} toggle={toggle} legend={legend} announce={announce} caption={caption} className={className} style={style} fref={fref} attrs={rest}
      table={table} marks={samples ? lines.map((m) => ({ line: m })) : undefined}>
      <div ref={box} className="sg-chart__plot" tabIndex={0} role="img" aria-label={label}
        onPointerMove={onMove} onPointerDown={(e) => { tips.left(); onMove(e); }} onPointerLeave={(e) => hold.leave(e, () => { tips.left(); setActive(null); })} onBlur={() => setActive(null)}
        onKeyDown={(e) => { tips.keyed(e, active); setKbd(true); plotKeys(e, data.length, active, setActive); }}>
        {measured === null ? <div style={{ height }} /> : <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          <defs>
            {/* the fills are kept to the plot's height: a series shown again is drawn where its values are before the
                scale has reached them, and its fill ran over what stood above or below the chart. To its height only:
                in a box narrower than the plot's least width the drawing runs past the box, as it did */}
            {area && <clipPath id={`${gid}-plot`}><rect x={-CLIP} y={M.top} width={2 * CLIP} height={ih} /></clipPath>}
            {area && G.lines.map((l) => l && (
            <linearGradient key={l.key} id={`${gid}-${l.si}`} data-grad={l.si} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={l.grad.y1} y2={l.grad.y2}>
              <stop offset="0" stopColor={series[l.si].color ?? COLOR(l.si)} stopOpacity={l.grad.a} /><stop offset={l.grad.at} stopColor={series[l.si].color ?? COLOR(l.si)} stopOpacity="0" /><stop offset="1" stopColor={series[l.si].color ?? COLOR(l.si)} stopOpacity={l.grad.b} />
            </linearGradient>
            ))}
          </defs>
          {G.grid.map(({ t, o, y, label: text }) => <g key={t} data-grid={t} opacity={o < 1 ? o.toFixed(3) : undefined}><line className="sg-chart__grid" x1={left} x2={left + iw} y1={y} y2={y} /><text className="sg-chart__tick" x={left - 8} y={y} dy="0.35em" textAnchor="end">{text}</text></g>)}
          {data.map((d, i) => labelled(i, every) ? (
            <text key={i} data-xl={i} className="sg-chart__tick" x={X(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === data.length - 1 ? 'end' : 'middle'} display={every(i, G.step, G.iw) ? undefined : 'none'}>{xFormat(String(d[x]))}</text>
          ) : null)}
          <g ref={g} data-sg-fadein>
            {G.lines.map((l) => l && (
              <g key={l.key} data-k={l.key} style={{ color: series[l.si].color ?? COLOR(l.si) }}>
                {area && l.fill && <path data-fade d={l.fill} fill={`url(#${gid}-${l.si})`} clipPath={`url(#${gid}-plot)`} />}
                {/* by how it is drawn: a line that changes that while it draws in is drawn whole at once */}
                <g key={lineClass(lines[l.si])} className="sg-chart__stroke">
                  <path data-draw className={cx('sg-chart__line', lineClass(lines[l.si]))} d={l.line} />
                  {l.dots && <path className="sg-chart__dots" d={l.dots} />}
                </g>
              </g>
            ))}
          </g>
          {active !== null && (
            <g className="sg-chart__cross">
              <line x1={X(active)} x2={X(active)} y1={M.top} y2={M.top + ih} />
              {shown.map((s) => { const si = series.indexOf(s); return isNum(data[active][s.key]) ? <circle key={s.key} data-si={si} cx={X(active)} cy={G.dot(si, active)} r={4} style={{ fill: s.color ?? COLOR(si) }} /> : null; })}
            </g>
          )}
        </svg>}
        {active !== null && <Tip x={X(active)} {...end.at(kbd)} w={width} title={xFormat(String(data[active][x]))} rows={rowsFor(active)} />}
      </div>
    </ChartChrome>
  );
});

/* ------------------------------------------------------------------------------------------------ ScatterChart */
/* (0.6) Two measures of the same things — quality against cost, speed against size: one point per item, placed on
   two numeric axes (linear, or log when the values span orders of magnitude, as prices do). Points can belong to
   groups (a colour each and a legend that hides and shows them); `highlight` picks some out by name — drawn larger
   and labelled, the rest recede — for "the ones I am comparing". The pointer finds the nearest point; arrow keys
   walk the points from left to right; the data table lists every point. Points pop in on 'pop'; new data and a new
   scale move together on one spring (as the other charts). */
export type ScatterChartProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** one object per point: its two values under `x` and `y` and its name under `pointLabel`; a point without both
      numbers (or not above 0 on a log axis) is left out */
  data: readonly ChartDatum[];
  /** key of the value on the horizontal axis */
  x: string;
  /** key of the value on the vertical axis */
  y: string;
  /** key of each point's name (tooltip, labels, the data table) */
  pointLabel: string;
  /** key whose value puts a point in a group; `groups` names them (key = that value), colours and orders them */
  group?: string;
  /** the groups, in legend order: `key` is a value of the `group` field, with its `label`, `color` and `shape`
      (default: none: every point takes the first chart colour, and the tooltip names its group by the value) */
  groups?: readonly ScatterGroup[];
  /** what every point is drawn as: 'circle', 'square', 'triangle', 'diamond', 'cross' or 'triangle-down'; a group's own
      `shape` comes first. Left out, each of the first six groups has a shape of its own, and points without a group
      are circles. Groups given the same shape differ by colour alone: they can look alike in print, in forced colours and to
      a reader who does not see the colours */
  shape?: PointShape;
  /** names of points to pick out */
  highlight?: readonly string[];
  /** 'log' for values that span orders of magnitude, such as prices (only values above 0 are plotted) */
  xScale?: 'linear' | 'log';
  /** 'log' for values that span orders of magnitude, such as prices (only values above 0 are plotted) */
  yScale?: 'linear' | 'log';
  /** the horizontal axis's title (also a data table column) */
  xLabel?: string;
  /** the vertical axis's title (also a data table column) */
  yLabel?: string;
  /** writes the x values (axis, tooltip, table; default: the locale's numbers, compact from 10,000) */
  xFormat?: Fmt;
  /** writes the y values (axis, tooltip, table; default: the locale's numbers, compact from 10,000) */
  yFormat?: Fmt;
  /** the plot's height in px; the width follows the container */
  height?: number;
  /** keys above the plot that hide and show groups (with two or more) */
  legend?: boolean;
  /** BCP 47 locale for the default number formats and the words the chart writes (default: the ThemeProvider's
      `locale`, else 'en-US') */
  locale?: string;
  'aria-label': string;
  /** a note under the chart (source, units), its figcaption */
  caption?: ReactNode;
  className?: string; style?: CSSProperties;
};

/* a picked point is larger; a shape with corners less so, as it reaches further to the sides, where its name stands */
const radiusOf = (picked: boolean, shape: PointShape) => (!picked ? 5 : shape === 'circle' ? 6.5 : 6);
/* `even`: a log axis whose ticks are evenly spaced numbers, not 1 · 2 · 5 per decade */
type Axis = { lo: number; hi: number; ticks: number[]; even?: boolean };
const lg = Math.log10;
/* 1 · 2 · 5 per decade; only the powers of ten when that is too many */
function logTicks(lo: number, hi: number): number[] {
  const out: number[] = [];
  /* only a real, positive range of a sane span (a range in another scale's units can reach Infinity and never end the loop) */
  if (!(lo > 0) || !isFinite(hi) || hi < lo || lg(hi) - lg(lo) > 40) return out;
  for (let d = Math.floor(lg(lo)); d <= Math.ceil(lg(hi)); d++) for (const m of [1, 2, 5]) { const v = +(m * 10 ** d).toPrecision(6); if (v >= lo && v <= hi) out.push(v); }
  return out.length > 7 ? out.filter((v) => Math.abs(lg(v) - Math.round(lg(v))) < 1e-9) : out;
}
/* an axis in its own units (log10 for a log scale) with its ticks in data units */
function axisOf(vals: number[], log: boolean, count: number): Axis {
  if (log) {
    const pos = vals.filter((v) => v > 0);
    if (!pos.length) return { lo: 0, hi: 1, ticks: [1, 10] };
    let [a, b] = extent(pos);
    if (a === b) { a /= 2; b *= 2; }
    const pad = (lg(b) - lg(a)) * 0.06;
    const lo = lg(a) - pad, hi = lg(b) + pad, from = 10 ** lo, to = 10 ** hi, ticks = logTicks(from, to);
    if (ticks.length > 1 || hi - lo > 1) return { lo, hi, ticks };
    /* a range so narrow that it holds fewer than two of those (11 to 12): round numbers inside it instead */
    for (const n of [count, 2 * count, 4 * count]) { const even = niceTicks(from, to, n).filter((t) => t >= from && t <= to); if (even.length > 1) return { lo, hi, ticks: even, even: true }; }
    return { lo, hi, ticks };
  }
  const [a, b] = extent(vals);
  const t = niceTicks(vals.length ? a : 0, vals.length ? b : 1, count);
  return { lo: t[0], hi: t[t.length - 1], ticks: t };
}

/* a scatter chart's ticks as a move draws them on the screen, at one point of it: each tick drawn, with its place (a
   fraction of the plot), its opacity and its label. Values, not functions, so a chain of them costs nothing */
type Carry = Map<number, { f: number; o: number; label: string }>;
type Shown = { target: string; xl: boolean; yl: boolean; fromX: boolean; fromY: boolean; ticksX: number[]; ticksY: number[]; labelX: (t: number) => string; labelY: (t: number) => string; carryX: Carry | null; carryY: Carry | null };
/* where a carried tick is drawn at progress p of a move from `from` to `to` (bounds at k): across a switch, on the screen
   (as the points are), from its place f0 to its place on the new axis; else in units (as the points are, so a point and
   its gridline stay together), from the value at f0 on the old bounds to its own value, on the moving scale. A tick
   with no place on the new axis (0 on a log one) stays where it is drawn, leaving */
function carriedPlace(f0: number, v1: number, switched: boolean, from: number[], to: number[], k: number, p: number): number {
  if (switched) { const b = (v1 - to[k]) / (to[k + 1] - to[k] || 1); return isFinite(b) ? f0 + (b - f0) * p : f0; }
  if (!isFinite(v1)) return f0;
  const lo = from[k] + (to[k] - from[k]) * p, hi = from[k + 1] + (to[k + 1] - from[k + 1]) * p;
  const t0 = from[k] + f0 * (from[k + 1] - from[k]);
  return (t0 + (v1 - t0) * p - lo) / (hi - lo || 1);
}
/* the running move's ticks on one axis at progress p, when it draws them on the screen (a switch, or ticks carried from
   an earlier such move); null for a move in units, whose ticks fade as usual. A tick not drawn (no place there, 0 on a
   log axis; well outside the plot, where it is clipped; or faded out) is left out: one the next move shows fades in.
   Near the edge it is kept (the plot shows a pixel past it; what shows is the renderer's to decide) */
function drawnTicks(s: Shown, axis: 0 | 1, from: number[], to: number[], p: number): Carry | null {
  const k = axis * 2, log0 = axis ? s.fromY : s.fromX, log1 = axis ? s.yl : s.xl, ticks = axis ? s.ticksY : s.ticksX;
  const c = axis ? s.carryY : s.carryX, label = axis ? s.labelY : s.labelX;
  const u = (v: number, log: boolean) => (log ? lg(v) : v);
  const end = (t: number) => (u(t, log1) - to[k]) / (to[k + 1] - to[k] || 1);
  if (!c && log0 === log1) return null;
  const out: Carry = new Map();
  const keep = (t: number, f: number, o: number, l: string) => { if (o > 0.001 && isFinite(f) && f >= -0.05 && f <= 1.05) out.set(t, { f, o, label: l }); };
  if (c) {
    for (const t of new Set([...ticks, ...c.keys()])) {
      const e = c.get(t), mine = ticks.includes(t), o0 = e ? e.o : 0;
      /* one not carried is drawn as the move draws a new tick: at its place, or on the moving scale */
      const lo = from[k] + (to[k] - from[k]) * p, hi = from[k + 1] + (to[k + 1] - from[k + 1]) * p;
      const f = e ? carriedPlace(e.f, u(t, log1), log0 !== log1, from, to, k, p) : log0 !== log1 ? end(t) : (u(t, log1) - lo) / (hi - lo || 1);
      keep(t, f, mine ? o0 + (1 - o0) * p : o0 * (1 - p), mine || !e ? label(t) : e.label);
    }
  } else {
    for (const t of ticks) { const a = (u(t, log0) - from[k]) / (from[k + 1] - from[k] || 1), b = end(t); keep(t, isFinite(a) ? a + (b - a) * p : b, p, label(t)); }
  }
  return out;
}

export const ScatterChart = /* @__PURE__ */ forwardRef<HTMLElement, ScatterChartProps>(function ScatterChart({ data, x, y, pointLabel, group, groups: groupsProp, shape, highlight, xScale = 'linear', yScale = 'linear', xLabel = x, yLabel = y, xFormat, yFormat, height = 280, legend = true, locale: localeProp, 'aria-label': label, caption, className, style, ...rest }, fref) {
  useDevWarning('ScatterChart', 'no name', ({ namelessChart }) => namelessChart(label));
  const locale = useLocaleOf(localeProp), words = useMessages(locale);
  const fx = xFormat ?? defaultFmt(locale), fy = yFormat ?? defaultFmt(locale), groups = groupsProp ?? NO_GROUPS;
  const [box, measured] = useWidth<HTMLDivElement>();
  const width = measured ?? 0;
  const g = useRef<SVGGElement>(null);
  const [hidden, toggle] = useHidden(groups, legend && !!group);
  const [activeState, setActive] = useState<Active>(null);
  const [kbd, setKbd] = useState(false);
  const xl = xScale === 'log', yl = yScale === 'log';
  const num = (d: ChartDatum, k: string, log: boolean) => { const v = d[k]; return typeof v === 'number' && isFinite(v) && (!log || v > 0) ? v : null; };
  const gi = (d: ChartDatum) => (group ? groups.findIndex((s) => s.key === String(d[group])) : -1);
  const shapes = assign(SHAPES, groups.map((s) => s.shape), shape).map((m) => m.value), lone = shape !== undefined && SHAPES.includes(shape) ? shape : 'circle';
  useDevWarning('ScatterChart', 'unknown shape', ({ unknown }) => unknown('shape', SHAPES, [shape, ...groups.map((s) => s.shape)]));
  const shapeOf = (d: ChartDatum) => shapes[gi(d)] ?? lone;
  const colorOf = (d: ChartDatum) => { const i = gi(d); return i >= 0 ? groups[i].color ?? COLOR(i) : COLOR(0); };
  const onShow = (d: ChartDatum) => !group || !hidden.has(String(d[group]));
  const plotted = data.map((d, i) => i).filter((i) => num(data[i], x, xl) !== null && num(data[i], y, yl) !== null);
  const visible = plotted.filter((i) => onShow(data[i]));
  /* a point that is no longer drawn (new data, a hidden group) is not shown or stepped from */
  const active = activeState !== null && visible.includes(activeState) ? activeState : null;
  /* a point the data no longer has is let go, so it does not come back when the data grows again */
  if (activeState !== null && active === null) setActive(null);
  /* Escape puts the pointer's details away wherever the focus is (WCAG 1.4.13) */
  const hold = useTipHold(box, null, !kbd), [over, setOver] = useState<boolean | null>(null);
  const tips = useHoverEscape(box, active, !kbd, () => setActive(null), (i) => visible.includes(i), hold);
  const count = Math.max(2, Math.round(height / 56));
  const ax = axisOf(visible.map((i) => num(data[i], x, xl)!), xl, Math.max(2, Math.round(width / 110)));
  const ay = axisOf(visible.map((i) => num(data[i], y, yl)!), yl, count);
  /* tick labels at the step's precision on a linear axis; a log axis's ticks are whole powers, read as values */
  const xAxis = useAxisLabels(ax.ticks, locale, xFormat ?? (xl && !ax.even ? fx : undefined)), yAxis = useAxisLabels(ay.ticks, locale, yFormat ?? (yl && !ay.even ? fy : undefined));
  const tfy = yAxis.fmt;
  const u = (v: number, log: boolean) => (log ? lg(v) : v);
  const top = M.top + (yLabel ? 16 : 0), bottom = M.bottom + (xLabel ? 18 : 0);
  const leftTo = yAxisWidth(ay.ticks.map(tfy)), ih = height - top - bottom;
  /* the two scales and every point (in axis units) move as one */
  const mt = [ax.lo, ax.hi, ay.lo, ay.hi, ...data.flatMap((d) => [u(num(d, x, xl) ?? (xl ? 1 : 0), xl), u(num(d, y, yl) ?? (yl ? 1 : 0), yl)]), leftTo];
  /* the whole move's target with its scales: any new target (new bounds, a switch with the same bounds, new values within the
     same bounds) is a new entry, so a settled switch is not taken for one still running */
  const target = `${xl},${yl},${mt.join(',')}`;
  /* the scales as last committed, the ones the move to them started from, their ticks, and the ticks as they were drawn
     when the move began (see below) */
  const shown = useRef<Shown>({ target, xl, yl, fromX: xl, fromY: yl, ticksX: ax.ticks, ticksY: ay.ticks, labelX: String, labelY: String, carryX: null, carryY: null });
  /* the ticks' drawing carried into a move that starts while another is drawn on the screen, until it is committed */
  const carried = useRef<{ x: Carry | null; y: Carry | null }>({ x: null, y: null });
  /* new data while a switch is moving the points (#102): a switched axis's move is drawn on the screen, not in units,
     so the next move starts from where each point is drawn, put in the units of the scale it was moving to (the one
     committed, which the new move continues from). Its ticks, drawn on the screen too, carry on from where they are
     drawn and as faded as they are. Run when the new move starts, before the committed scales are updated, so
     shown.current is still the move that was running */
  const rebase: Rebase = (now, from, to, p) => {
    const s = shown.current, out = now.slice();
    const onScreen = (axis: 0 | 1) => {
      const k = axis * 2, lo0 = from[k], hi0 = from[k + 1], lo1 = to[k], hi1 = to[k + 1];
      out[k] = lo1; out[k + 1] = hi1;
      for (let j = 4 + axis; j < to.length - 1; j += 2) {
        const b = (to[j] - lo1) / (hi1 - lo1 || 1), a = (from[j] - lo0) / (hi0 - lo0 || 1);
        out[j] = lo1 + (isFinite(a) ? a + (b - a) * p : b) * (hi1 - lo1);
      }
    };
    if (s.fromX !== s.xl) onScreen(0);
    if (s.fromY !== s.yl) onScreen(1);
    carried.current = { x: drawnTicks(s, 0, from, to, p), y: drawnTicks(s, 1, from, to, p) };
    return out;
  };
  /* above the layout effect that commits `shown` (below): useMorph's own layout effect runs first and calls rebase,
     which reads the move still running from `shown` and leaves `carried` for that effect to take */
  const painter = useRef<Painter | null>(null);
  const morph = useMorph(mt, box, rebase, `${xl},${yl}`, painter);
  /* the scale the move started from: after a switch between linear and log the old range is in the other scale's units, so its
     ticks are not drawn again (they would be read in the new units); the new ticks fade in as the axis moves */
  /* the scales as last committed, and the ones the move to them started from: written in a layout effect, so a render
     React starts and then discards (a transition that suspends, an interrupted one) leaves them as shown (#83). A new
     target, not committed yet, moves from the scales on screen */
  const fromX = shown.current.target === target ? shown.current.fromX : shown.current.xl;
  const fromY = shown.current.target === target ? shown.current.fromY : shown.current.yl;
  useIsoLayoutEffect(() => {
    const s = shown.current, c = carried.current;
    carried.current = { x: null, y: null };
    if (s.target !== target) shown.current = { target, xl, yl, fromX: s.xl, fromY: s.yl, ticksX: ax.ticks, ticksY: ay.ticks, labelX: xLabelOf, labelY: yLabelOf, carryX: c.x, carryY: c.y };
    /* the same target, laid out again (a resize can change the ticks with the same bounds): the ticks and their labels
       as drawn now */
    else Object.assign(s, { ticksX: ax.ticks, ticksY: ay.ticks, labelX: xLabelOf, labelY: yLabelOf });
  });
  /* ticks carried from a move drawn on the screen: each from where it is drawn to its place on the new scale, and from
     as faded as it is to shown (a tick of the new scale) or gone */
  const cX = shown.current.target === target ? shown.current.carryX : null, cY = shown.current.target === target ? shown.current.carryY : null;
  /* a carried tick leaving keeps the label it was drawn with */
  const carriedLabel = (c: Carry | null, next: number[], own: (t: number) => string) => (t: number) => (c && !next.includes(t) ? c.get(t)?.label ?? own(t) : own(t));
  const xSwitched = fromX !== xl, ySwitched = fromY !== yl;
  const xLabelOf = xAxis.label, yLabelOf = yAxis.label;
  const xTickLabel = carriedLabel(cX, ax.ticks, xLabelOf), yTickLabel = carriedLabel(cY, ay.ticks, yLabelOf);
  const picked = new Set(highlight ?? []);
  const name = (i: number) => String(data[i][pointLabel] ?? '');
  /* the label's width at 12 px, near enough: wide (CJK) characters about 12 px, others about 7 */
  const tw = (t: string) => [...t].reduce((a, c) => a + (c.charCodeAt(0) > 0x1100 ? 12 : 7), 4);
  /* everything that moves, for one sample of the move: React renders it, and the painter writes it on every frame of a
     move (#85) */
  const geom = (now: number[], from: number[], p: number) => {
    /* the gutter moves with the scales */
    const left = now[now.length - 1], iw = Math.max(10, width - left - M.right);
    const [sx0, sx1, sy0, sy1] = now, [px0, px1, py0, py1] = from;
    const X = (uv: number) => left + ((uv - sx0) / (sx1 - sx0 || 1)) * iw;
    const Y = (uv: number) => top + ih - ((uv - sy0) / (sy1 - sy0 || 1)) * ih;
    /* a tick not carried (not drawn then) is drawn as the move draws a new one, fading in: at its place across a switch,
       else on the moving scale */
    const carriedAt = (c: Carry, t: number, axis: 0 | 1, log: boolean, switched: boolean) => {
      const k = axis * 2, e = c.get(t);
      if (e) return carriedPlace(e.f, u(t, log), switched, from, mt, k, p);
      const lo = now[k], hi = now[k + 1];
      return switched ? (u(t, log) - mt[k]) / (mt[k + 1] - mt[k] || 1) : (u(t, log) - lo) / (hi - lo || 1);
    };
    const carriedLayer = (c: Carry, next: number[]) => [...new Set([...next, ...c.keys()])]
      .map((t) => { const o0 = c.get(t)?.o ?? 0; return { t, o: next.includes(t) ? o0 + (1 - o0) * p : o0 * (1 - p) }; });
    /* across a switch the two ranges are in different units (log10 4–5 against 0–100,000), and a move in units would be all one or
       the other; so a switched axis moves on the screen instead: each point and tick from its place on the old axis to its place on
       the new one, on the move's progress */
    const along = (v: number, was: boolean, lo0: number, hi0: number, is: boolean, lo1: number, hi1: number) => {
      const b = (u(v, is) - lo1) / (hi1 - lo1 || 1), a = (u(v, was) - lo0) / (hi0 - lo0 || 1);
      return isFinite(a) ? a + (b - a) * p : b;
    };
    const xAt = (v: number) => left + along(v, fromX, px0, px1, xl, ax.lo, ax.hi) * iw;
    const yAt = (v: number) => top + ih - along(v, fromY, py0, py1, yl, ay.lo, ay.hi) * ih;
    /* a point across a switch starts from where it was drawn: its value at the move's start (from, in the old axis's
       units), not its new value read on the old axis, a place it never had (new data with the switch, or while hidden) */
    const fromAlong = (f: number, v: number, lo0: number, hi0: number, is: boolean, lo1: number, hi1: number) => {
      const b = (u(v, is) - lo1) / (hi1 - lo1 || 1), a = (f - lo0) / (hi0 - lo0 || 1);
      return isFinite(a) ? a + (b - a) * p : b;
    };
    const tx = (t: number) => (cX ? left + carriedAt(cX, t, 0, xl, xSwitched) * iw : xSwitched ? xAt(t) : X(u(t, xl)));
    const ty = (t: number) => (cY ? top + ih - carriedAt(cY, t, 1, yl, ySwitched) * ih : ySwitched ? yAt(t) : Y(u(t, yl)));
    const pos = (i: number): [number, number] => [
      xSwitched ? left + fromAlong(from[4 + i * 2], num(data[i], x, xl)!, px0, px1, xl, ax.lo, ax.hi) * iw : X(now[4 + i * 2]),
      ySwitched ? top + ih - fromAlong(from[5 + i * 2], num(data[i], y, yl)!, py0, py1, yl, ay.lo, ay.hi) * ih : Y(now[5 + i * 2]),
    ];
    /* while a switch moves them, ticks outside the plot are not drawn, nor carried ones faded out */
    const inX = (t: number) => { const v = tx(t); return isFinite(v) && v >= left - 1 && v <= left + iw + 1; };
    const inY = (t: number) => { const v = ty(t); return isFinite(v) && v >= top - 1 && v <= top + ih + 1; };
    const prevX = xSwitched ? [] : px0 === ax.lo && px1 === ax.hi ? ax.ticks : xAxis.outgoing(p);
    const prevY = ySwitched ? [] : py0 === ay.lo && py1 === ay.hi ? ay.ticks : yAxis.outgoing(p);
    const gridY = (cY ? carriedLayer(cY, ay.ticks) : tickLayer(ay.ticks, prevY, p)).map(({ t, o }) => ({ t, o, at: ty(t), on: (!cY || o > 0.001) && inY(t) }));
    const gridX = (cX ? carriedLayer(cX, ax.ticks) : tickLayer(ax.ticks, prevX, p)).map(({ t, o }) => ({ t, o, at: tx(t), on: (!cX || o > 0.001) && inX(t) }));
    /* names of the picked points: beside the point (left of it near the right edge). A name that would cover a name
       already placed or another picked point goes to the point's other side, else above or below it, centred, within
       the plot; on a narrow plot a name moved down a line would sit beside the next point and read as its name. Only
       when none of those is free does it move down a line until it covers no name and no picked point. With no free line
       left in the plot it is not drawn (`off`): the tooltip and the table have it. So has a point outside the plot, where
       a move can put it for a while */
    const labels: { i: number; x: number; y: number; anchor: 'start' | 'end' | 'middle'; x0: number; x1: number; off?: boolean }[] = [], placed: typeof labels = [];
    const named = measured === null ? [] : plotted.filter((i) => onShow(data[i]) && picked.has(name(i))).map((i) => [i, ...pos(i)] as const);
    for (const [i, cx, cy] of named) {
      const w = tw(name(i)), end = cx > left + iw * 0.75;
      const at = (anchor: 'start' | 'end' | 'middle', x: number, y: number) =>
        ({ i, x, y, anchor, x0: anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2, x1: anchor === 'start' ? x + w : anchor === 'end' ? x : x + w / 2 });
      const side = (e: boolean, y = cy) => (e ? at('end', cx - 10, y) : at('start', cx + 10, y));
      type Label = ReturnType<typeof at>;
      const onName = (l: Label) => placed.some((o) => o.x0 < l.x1 && l.x0 < o.x1 && Math.abs(o.y - l.y) < 15);
      /* a picked point (6.5 px) with a 1.5 px gap: the name's half height (7) and the point's reach (8) */
      const onPoint = (l: Label) => named.some(([j, px, py]) => j !== i && px + 8 > l.x0 && px - 8 < l.x1 && Math.abs(py - l.y) < 15);
      /* beside the point, a name only has to fit across (one at the plot's top or bottom stands half past it, as
         before); above or below it, it has to fit both ways */
      const across = (l: Label) => l.x0 >= left && l.x1 <= left + iw;
      const inPlot = (l: Label) => across(l) && l.y - 7 >= top && l.y + 7 <= top + ih;
      const first = side(end);
      if (!(cx >= left - 1 && cx <= left + iw + 1 && cy >= top - 1 && cy <= top + ih + 1)) { labels.push({ ...first, off: true }); continue; }
      let l = [first, side(!end), at('middle', cx, cy - 16), at('middle', cx, cy + 16)]
        .find((c, k) => (k < 2 ? across(c) : inPlot(c)) && !onName(c) && !onPoint(c));
      /* on the side that fits across, if either does */
      const e = across(first) || !across(side(!end)) ? end : !end;
      for (let y = cy; !l && y <= top + ih; y += 15) { const c = side(e, y); if (!onName(c) && !onPoint(c)) l = c; }
      if (l) placed.push(l);
      labels.push(l ?? { ...first, off: true });
    }
    return { left, iw, pos, gridX, gridY, labels };
  };
  const G = geom(morph.now, morph.from, morph.p), moving = morph.p < 1;
  const { left, iw, pos } = G;
  /* the layout as last drawn: what a pointer is over (React's at rest, the painter's while it moves) */
  const geo = useRef(G);
  useIsoLayoutEffect(() => { geo.current = G; });
  /* draws a sample into what React mounted; false when it needs something that is not there (React renders instead) */
  const draw = (now: number[], from: number[], p: number): boolean => {
    const svg = box.current?.querySelector('svg');
    if (!svg) return true;
    const D = geom(now, from, p);
    geo.current = D;
    for (const [axis, grid] of [['y', D.gridY], ['x', D.gridX]] as const) for (const { t, o, at, on } of grid) {
      const gl = svg.querySelector(`g[data-grid="${axis}${t}"]`);
      if (!gl) { if (on) return false; continue; }
      setAttrs(gl, { opacity: o < 1 ? o.toFixed(3) : null, display: on ? null : 'none' });
      if (axis === 'y') { setAttrs(gl.firstElementChild, { x1: D.left, x2: D.left + D.iw, y1: at, y2: at }); setAttrs(gl.lastElementChild, { x: D.left - 8, y: at }); }
      else { setAttrs(gl.firstElementChild, { x1: at, x2: at }); setAttrs(gl.lastElementChild, { x: at }); }
    }
    setAttrs(svg.querySelector('[data-title=y]'), { x: D.left });
    setAttrs(svg.querySelector('[data-title=x]'), { x: D.left + D.iw });
    for (const c of svg.querySelectorAll<SVGElement>('[data-pop]')) {
      const i = +(c.dataset.i ?? 0), [cx, cy] = D.pos(i), s = shapeOf(data[i]);
      setAttrs(c, s === 'circle' ? { cx, cy } : { d: shapePath(s, cx, cy, radiusOf(picked.has(name(i)), s)) });
    }
    const names = svg.querySelectorAll<SVGTextElement>('text[data-name]');
    if (names.length !== D.labels.length) return false;
    D.labels.forEach((l, k) => setAttrs(names[k], { x: l.x, y: l.y, 'text-anchor': l.anchor, display: l.off ? 'none' : null }));
    if (active !== null) { const [tx, ty] = D.pos(active); paintTip(box.current, tx, width, ty, height); }
    return true;
  };
  usePainter(painter, draw, morph.sample, moving);
  /* entrance: the points pop in from left to right */
  useIsoLayoutEffect(() => {
    const el = g.current;
    if (!el) return;
    if (prefersReducedMotion(el)) { fade(el as unknown as HTMLElement, 0, 1, timing.appear); return; }
    const pts = Array.from(el.querySelectorAll<SVGElement>('[data-pop]'));
    const order = pts.map((p, k) => [k, geo.current.pos(+(p.dataset.i ?? 0))[0]] as const).sort((a, b) => a[1] - b[1]).map(([k]) => k);
    order.forEach((k, n) => { animate(pts[k], [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], 'pop', { delay: Math.min(n * 12, 300), fill: 'backwards' }); });
  }, [measured !== null]);
  /* keys walk the points left to right, as they are drawn (they cross while they move) */
  const byX = () => { const at = geo.current; return [...visible].sort((a, b) => at.pos(a)[0] - at.pos(b)[0]); };
  const onMove = (e: ReactPointerEvent) => {
    const { x: mx, y: my } = localPoint(e, e.currentTarget as HTMLElement), at = geo.current;
    let best: number | null = null, bd = 28 * 28;
    for (const i of visible) { const [px, py] = at.pos(i), d = (px - mx) ** 2 + (py - my) ** 2; if (d < bd) { bd = d; best = i; } }
    if (hold.holds(e) || !tips.shows(best)) return;
    /* over the point, or under it: the side the pointer is not on, where there is room */
    if (e.pointerType === 'touch') setOver(null);
    else if (best !== null && (best !== active || over === null || kbd)) { const py = at.pos(best)[1], h = box.current?.querySelector<HTMLElement>('.sg-chart__tip')?.offsetHeight ?? 92; setOver(my >= py ? py - 12 - h >= 0 : height - py - 12 - h < 0); }
    setKbd(false);
    setActive(best);
  };
  const rowsFor = (i: number): TipRow[] => [
    ...(group && data[i][group] != null ? [{ color: colorOf(data[i]), shape: shapeOf(data[i]), label: groups[gi(data[i])]?.label ?? String(data[i][group]), value: '' }] : []),
    { color: '', label: xLabel, value: fx(num(data[i], x, xl)!) },
    { color: '', label: yLabel, value: fy(num(data[i], y, yl)!) },
  ];
  const announce = kbd && active !== null ? `${name(active)}${group && data[active][group] != null ? `, ${groups[gi(data[active])]?.label ?? String(data[active][group])}` : ''}: ${xLabel} ${fx(num(data[active], x, xl)!)}, ${yLabel} ${fy(num(data[active], y, yl)!)}` : '';
  const cell = (d: ChartDatum, k: string, f: Fmt) => (typeof d[k] === 'number' ? f(d[k] as number) : '—');
  const table = useMemo(() => srTable(label, [xLabel, yLabel, ...(group ? [words.chartSeriesColumn] : [])],
    data.map((d) => ({ head: String(d[pointLabel] ?? ''), cells: [cell(d, x, fx), cell(d, y, fy), ...(group ? [groups[gi(d)]?.label ?? String(d[group] ?? '')] : [])] }))),
  [label, data, x, y, pointLabel, group, groups, xLabel, yLabel, fx, fy, words]);
  /* while it moves, every tick the move can draw is mounted and the painter shows the ones it does */
  const mounted = (q: { on: boolean }) => q.on || moving;
  return (
    <ChartChrome label={label} locale={locale} series={groups} hidden={hidden} toggle={toggle} legend={legend && !!group} announce={announce} caption={caption} className={className} style={style} fref={fref} attrs={rest}
      table={table} marks={shapes.map((s) => ({ shape: s }))}>
      <div ref={box} className="sg-chart__plot sg-scatter" tabIndex={0} role="img" aria-label={label}
        onPointerMove={onMove} onPointerDown={(e) => { tips.left(); onMove(e); }} onPointerLeave={(e) => hold.leave(e, () => { tips.left(); setActive(null); })} onBlur={() => setActive(null)}
        onKeyDown={(e) => { tips.keyed(e, active); setKbd(true); const order = byX(), at = active === null ? null : order.indexOf(active); plotKeys(e, order.length, at !== null && at >= 0 ? at : null, (n) => setActive(n === null ? null : order[n] ?? null)); }}>
        {measured === null ? <div style={{ height }} /> : <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {G.gridY.filter(mounted).map(({ t, o, at, on }) => <g key={`y${t}`} data-grid={`y${t}`} opacity={o < 1 ? o.toFixed(3) : undefined} display={on ? undefined : 'none'}><line className="sg-chart__grid" x1={left} x2={left + iw} y1={at} y2={at} /><text className="sg-chart__tick" x={left - 8} y={at} dy="0.35em" textAnchor="end">{yTickLabel(t)}</text></g>)}
          {G.gridX.filter(mounted).map(({ t, o, at, on }) => <g key={`x${t}`} data-grid={`x${t}`} opacity={o < 1 ? o.toFixed(3) : undefined} display={on ? undefined : 'none'}><line className="sg-chart__grid" x1={at} x2={at} y1={top} y2={top + ih} /><text className="sg-chart__tick" x={at} y={top + ih + 16} textAnchor="middle">{xTickLabel(t)}</text></g>)}
          {yLabel && <text data-title="y" className="sg-chart__axis-title" x={left} y={M.top + 2} dy="0.35em" textAnchor="start">{yLabel}</text>}
          {xLabel && <text data-title="x" className="sg-chart__axis-title" x={left + iw} y={height - 4} textAnchor="end">{xLabel}</text>}
          <g ref={g} data-sg-fadein data-picking={picked.size > 0 || undefined}>
            {/* the picked points last, over the rest: a hollow one (high contrast) would cover a picked one's centre */}
            {(picked.size ? [...plotted].sort((a, b) => +picked.has(name(a)) - +picked.has(name(b))) : plotted).map((i) => {
              if (!onShow(data[i])) return null;
              const [cx, cy] = pos(i), on = picked.has(name(i)), s = shapeOf(data[i]);
              const own = { 'data-pop': true, 'data-i': i, className: 'sg-scatter__point', 'data-picked': on || undefined, 'data-active': active === i || undefined, style: { '--_c': colorOf(data[i]) } as CSSProperties };
              return s === 'circle' ? <circle key={i} {...own} cx={cx} cy={cy} r={radiusOf(on, s)} /> : <path key={i} {...own} d={shapePath(s, cx, cy, radiusOf(on, s))} />;
            })}
            {G.labels.map((l) => <text key={`l${l.i}`} data-name className="sg-scatter__label" x={l.x} y={l.y} dy="0.35em" textAnchor={l.anchor} display={l.off ? 'none' : undefined}>{name(l.i)}</text>)}
          </g>
        </svg>}
        {active !== null && measured !== null && <Tip x={pos(active)[0]} y={pos(active)[1]} w={width} h={height} ty={kbd || over === null ? undefined : over ? 'calc(-100% - 12px)' : '12px'} title={name(active)} rows={rowsFor(active)} />}
      </div>
    </ChartChrome>
  );
});

/* ------------------------------------------------------------------------------------------------ BarChart */
export type BarChartProps = Omit<LineChartProps, 'area' | 'curve' | 'zero' | 'data' | 'height' | 'series' | 'line'> & {
  /** what to draw: each series' `key` in the data, its `label` (legend, tooltip, table) and `color` (default: the
      theme's chart colours, in order) */
  series: readonly ChartSeries[];
  /** one object per category, in order: its label under `x` and each series' value under the series' key; a value
      that is not a finite number (null, missing, NaN) draws no bar. Bars stand on a zero line: a negative value draws
      a bar below it (stacked, negative values stack down from zero and positive ones up), and the axis then reaches
      below 0. The tooltip, the keyboard readout and the screen-reader table give each value with its sign */
  data: readonly ChartDatum[];
  /** one bar per category with the series stacked in it, instead of side by side */
  stacked?: boolean;
  /** which way the bars run: 'vertical' (default), upright bars over the categories; or 'horizontal', a row per
      category, top to bottom, for long category names. Horizontal, the names sit in a column at the inline start as
      wide as the longest, at most min(40%, 14rem), each wrapping to two lines and then cut short (the tooltip, the
      keyboard readout and the screen-reader table give it whole); positive values run towards the inline end and
      negative ones towards the inline start (mirrored in right-to-left text), the value axis is along the bottom, and
      ↑/↓ move between categories */
  orientation?: 'vertical' | 'horizontal';
  /** the plot's height in px; the width follows the container. Vertical, it defaults to 240. Horizontal and left
      out, it follows the categories: a row per category sized for the series declared (48 px for two), so hiding one
      leaves the rows in place; when given, it is exact and the rows share it */
  height?: number;
  /** writes each bar's value just past its end: above an upright bar, below one that hangs under zero; on a horizontal
      bar, towards the inline end for zero or a positive value and towards the inline start for a negative one. The
      scale leaves room for them. None while `stacked`. A value that is not a finite number, or a series hidden in the
      legend, has none. All or nothing: when any label would not fit (it would run into another label or a bar, cross
      the plot's edge, or be taller than its bar's place across the row), there are none, and the chart is drawn as
      with `valueLabels` false. Formatted with `yFormat`, as in the tooltip; the default format rounds and abbreviates
      (12.3K), so give `yFormat` for exact numbers. Default false */
  valueLabels?: boolean;
};

/* a bar on the zero line: square where it meets the line, its far corners rounded by r (as far as its size allows):
   the top ones for a bar standing on the line, the bottom ones for a bar hanging below it (`down`). The radius is
   never more than the height, so a bar shrinking to nothing loses its roundness with it and a value crossing zero
   hands the rounded end from one side to the other without a jump (#156) */
function barPath(x: number, y: number, w: number, h: number, r: number, down = false): string {
  if (w <= 0 || h <= 0) return '';
  r = Math.max(0, Math.min(r, w / 2, h));
  if (down) return `M${x},${y}V${y + h - r}a${r},${r} 0 0 0 ${r},${r}h${w - 2 * r}a${r},${r} 0 0 0 ${r},${-r}V${y}Z`;
  return `M${x},${y + h}V${y + r}a${r},${r} 0 0 1 ${r},${-r}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}V${y + h}Z`;
}

/* a bar along a row from the zero line: square where it meets the line, its far end's corners rounded by r (as far as
   its size allows): the right ones, or the left ones (`left`) for a bar running leftwards, as barPath does upright */
function barPathH(x: number, y: number, w: number, h: number, r: number, left = false): string {
  if (w <= 0 || h <= 0) return '';
  r = Math.max(0, Math.min(r, h / 2, w));
  if (left) return `M${x + w},${y}H${x + r}a${r},${r} 0 0 0 ${-r},${r}V${y + h - r}a${r},${r} 0 0 0 ${r},${r}H${x + w}Z`;
  return `M${x},${y}H${x + w - r}a${r},${r} 0 0 1 ${r},${r}V${y + h - r}a${r},${r} 0 0 1 ${-r},${r}H${x}Z`;
}

/* What both orientations of a bar chart move (useMorph), per category × series in the order of `series`: */
/** the reach of the shown bars (the scale spans zero and every one of them: each category's highest and lowest value,
    or stacked, its sum of positive values and its sum of negative ones, #156), and what moves, per category × series:
    each bar's signed value, its share of the stack (the value when stacked, 0 side by side) and where it sits across
    its category, as fractions (stacked, every series spans the whole bar; grouped, the shown series share it and a
    hidden one closes to nothing where it was) */
function barModel(data: readonly ChartDatum[], series: readonly ChartSeries[], hidden: Set<string>, stacked: boolean | undefined) {
  const shown = series.filter((s) => !hidden.has(s.key));
  /* NaN and ±Infinity are gaps, as in LineChart (one NaN made the peak NaN and the axis 0–1) */
  const num = (d: ChartDatum, k: string) => { const v = d[k]; return isNum(v) ? v : 0; };
  const reach = data.map((d) => {
    let up = 0, dn = 0;
    for (const s of shown) {
      const v = num(d, s.key);
      if (!stacked) { up = Math.max(up, v); dn = Math.min(dn, v); } else if (v > 0) up += v; else dn += v;
    }
    return [dn, up];
  });
  /* nothing but zeros and gaps: 0 to 1 */
  const lo = Math.min(0, extent(reach.map((r) => r[0]))[0]), hi = Math.max(0, extent(reach.map((r) => r[1]))[1]);
  const vals: number[] = [], shares: number[] = [];
  data.forEach((d) => { series.forEach((s) => { const v = hidden.has(s.key) ? 0 : num(d, s.key); vals.push(v); shares.push(stacked ? v : 0); }); });
  const slots: number[] = [], of = Math.max(1, shown.length);
  let before = 0;   /* the shown series ahead of this one */
  for (const s of series) {
    const off = hidden.has(s.key);
    if (stacked) slots.push(0, 1); else slots.push(before / of, off ? 0 : 1 / of);
    if (!off) before++;
  }
  return { shown, lo, hi, vals, shares, slots };
}
/** a category's pieces at one sample of a move, in data units: where each starts (`base`) and ends. Stacked, each value
    goes on the end of the stack of its own sign (positive away from zero one way, negative the other). What a piece
    adds to its stack is its share as it moves, never more than its value, and nothing while the two differ in sign: a
    value crossing zero has closed to nothing as it leaves one stack and joins the other (#156) */
function stackPieces(now: number[], i: number, series: readonly ChartSeries[], V: number) {
  let up = 0, dn = 0;
  return series.map((s, si) => {
    const k = i * series.length + si, v = now[2 + k], c = now[2 + V + k], down = v < 0;
    const base = down ? dn : up, end = base + v;
    const add = (c > 0 && v > 0) || (c < 0 && v < 0) ? Math.sign(v) * Math.min(Math.abs(c), Math.abs(v)) : 0;   /* signs, not c × v (1e-200² is 0) */
    if (down) dn += add; else up += add;
    return { key: s.key, si, base, end, down };
  });
}
/* ---- value labels (#381): a bar's value written past its end, grouped bars only. 6 px from the bar; a 12 px label's
   line is 14 px (the room left for it upright, and at most its bar's place across a row); upright, a label under a
   bar hanging below zero has its baseline 9 px (its figures' height) under the top of its line. Both grow with the
   font size the labels are drawn in (valueMetrics) */
const VAL = { gap: 6, line: 14, cap: 9 };
type ValueFont = TickFont & { size: number };
/** the labels' gap, line and figures' height in the font they are drawn in: VAL at 12 px, the line and the figures
    scaled with the size */
const valueMetrics = (f: ValueFont | undefined) => { const k = (f?.size ?? 12) / 12; return { gap: VAL.gap, line: VAL.line * k, cap: VAL.cap * k }; };
/** The least room to leave at the two ends of a scale `size` px long, so that `na` px are free past the bars' reach at
    one end and `nb` at the other. `a` and `b` are the fractions of the scale its ticks already leave past that reach (at
    each end), which count towards it; the rest is taken from the scale. [px at a's end, px at b's end] */
function reserve(a: number, b: number, size: number, na: number, nb: number): [number, number] {
  let pa = 0, pb = 0;
  /* each end's room needs the other's (both come out of one length): solved in turns, which settles in a few for any
     bars that span something (a + b < 1) */
  for (let k = 0; k < 64; k++) {
    const qa = na > 0 && a < 1 ? Math.max(0, (na - a * (size - pb)) / (1 - a)) : 0;
    const qb = nb > 0 && b < 1 ? Math.max(0, (nb - b * (size - qa)) / (1 - b)) : 0;
    const done = Math.abs(qa - pa) < 0.01 && Math.abs(qb - pb) < 0.01;
    pa = qa; pb = qb;
    if (done) break;
  }
  return [pa, pb];
}
/** the fractions of a scale from `t0` to `t1` (its ticks' ends) past the bars' reach `lo` to `hi`: [past hi, past lo]
    (in halves: −1e308 to 1e308 is past the largest number) */
const beyond = (t0: number, t1: number, lo: number, hi: number): [number, number] => {
  const span = t1 / 2 - t0 / 2 || 1;
  return [(t1 / 2 - hi / 2) / span, (lo / 2 - t0 / 2) / span];
};
/** a scale's ends widened past its ticks' ends by `plo` px at the low end and `phi` at the high one, the ticks then
    spanning `size` px; null past the largest number (the room is kept in the scale's own units, so a scale that reaches
    the largest number has none to give: no labels there) */
function widen(t0: number, t1: number, size: number, plo: number, phi: number): [number, number] | null {
  const k = (t1 / 2 - t0 / 2) / size, d0 = t0 - 2 * k * plo, d1 = t1 + 2 * k * phi;
  return Number.isFinite(d0) && Number.isFinite(d1) && size > 0 ? [d0, d1] : null;
}

/* What the value labels show during a move is kept apart from the bars' moving numbers: a label's text is a value the
   app gave (the one its bar is going to, or the one it was showing), never a sampled height, and its opacity carries
   on from where it was painted when a move is interrupted. Each move starts from a plan: per bar, the label of the
   value it is going to (`old` false, when it has one), and every label still showing that it leaves (`old`), each
   fading out with its own text. */
type ValueEntry = {
  /** which element draws it (kept by a label that carries on) */
  n: number;
  i: number; si: number; key: string; old: boolean;
  /** its side of the zero line (zero is on the positive side); its text, and whether that is a 0 */
  pos: boolean; text: string; zero: boolean;
  /** its opacity at the start of the move and at its end; the bar's value at both (data units) */
  o0: number; o1: number; v0: number; v1: number;
  /** the bar crosses zero away from this label's side (one leaving) or towards it (the one it is going to) */
  cross: boolean;
};
type ValuePlan = { from: number[] | null; p: number; n: number; entries: ValueEntry[] };
/** A label's opacity with its bar at `v`, `p` of the way through the move. One whose bar crosses zero follows the
    bar on its own side: the leaving one closes with the bar and is gone when it reaches zero, the new one grows with
    the bar on the other side, and neither shows while the bar is on the other side of zero, however unevenly the two
    values sit around it. A leaving label of 0 stands where the bar's end on its side is, the zero line while the bar is
    below it; when the bar crosses zero either way, it closes as the bar comes to the line and is gone when the bar
    reaches it, so it never rides the bar's end beside the label it is going to. Any other fades with the move (a
    series hidden, stacking, a change of fit, the option, a label still fading when a move was interrupted) */
function valueOpacity(e: ValueEntry, v: number, p: number): number {
  const c = (x: number) => (x > 0 ? (x < 1 ? x : 1) : 0);
  if (e.old) {
    if (!e.cross || e.v0 === 0) return c(e.o0 * (1 - p));
    const near = e.zero ? v !== 0 && (v < 0) === (e.v0 < 0) : (v >= 0) === e.pos;
    return near ? c((e.o0 * Math.abs(v)) / Math.abs(e.v0)) : 0;
  }
  if (!e.cross) return c(e.o0 + (e.o1 - e.o0) * p);
  return e.zero ? c(e.o1 * p) : (v >= 0) === e.pos ? c((e.o1 * Math.abs(v)) / Math.abs(e.v1)) : 0;
}
/** The plan for a move from `from` to `to` (barModel's values at `2 + k`), given the plan before it, painted last at
    `prevP`. `texts`: each bar's label as written, null without one at the end. Settled (no move: the end of one, or a
    change drawn at once), only the labels there are, fully shown. Otherwise each label's opacity now is where the move
    starts it: the bar's new label takes over the one showing on its side when the bar is already there (its text
    becomes the new value at once, no counting), and a 0 takes over a 0 still showing wherever the bar is; every other
    label still showing leaves with its own text. Each element (`n`) is drawn by one entry: one set of those taken,
    for the whole plan */
function planValues(P: ValuePlan, from: number[], to: number[], texts: (string | null)[] | null, data: readonly ChartDatum[], series: readonly ChartSeries[], settled: boolean): ValueEntry[] {
  const S = series.length, was = new Map<string, ValueEntry[]>();
  for (const e of P.entries) { const id = `${e.i}|${e.key}`; const l = was.get(id); if (l) l.push(e); else was.set(id, [e]); }
  const out: ValueEntry[] = [], used = new Set<number>();
  const add = (e: ValueEntry) => { out.push(e); used.add(e.n); };
  data.forEach((d, i) => series.forEach((s, si) => {
    const k = i * S + si, text = texts?.[k] ?? null, before = was.get(`${i}|${s.key}`) ?? [];
    if (text === null && (settled || !before.length)) return;
    const vb = from[2 + k], v1 = to[2 + k], pos = v1 >= 0, there = (vb >= 0) === pos;
    const shows = settled ? [] : before.map((e) => ({ e, o: valueOpacity(e, vb, P.p) })).filter((x) => x.o > 0.001);
    const zero = d[s.key] === 0;
    let take: { e: ValueEntry; o: number } | null = null;
    if (text !== null) for (const x of shows) if (x.e.pos === pos && (there || (zero && x.e.zero)) && x.o > (take?.o ?? 0)) take = x;
    if (text !== null) {
      const prev = before.find((e) => !e.old);
      add({ n: take?.e.n ?? prev?.n ?? P.n++, i, si, key: s.key, old: false, pos, text, zero, o0: settled ? 1 : take?.o ?? 0, o1: 1, v0: vb, v1, cross: !there && !take });
    }
    for (const x of shows) {
      if (x === take) continue;
      const cross = x.e.zero ? vb !== 0 && v1 !== 0 && (vb < 0) !== (v1 < 0) : (vb >= 0) === x.e.pos && (v1 >= 0) !== x.e.pos;
      add({ ...x.e, n: used.has(x.e.n) ? P.n++ : x.e.n, old: true, o0: x.o, o1: 0, v0: vb, v1, cross });
    }
  }));
  return out;
}
const planIds = (es: ValueEntry[]) => es.map((e) => `${e.n}${e.old ? 'o' : ''}`).join(',');
/** Keeps a bar chart's value plan: after each commit, a move that has started, ended or been drawn at once makes a new
    plan from the one painted last; the texts of the labels follow the data. React renders again when the labels to
    mount changed. Nothing is done for a chart without labels at either end */
function useValuePlan(on: boolean, sample: () => [number[], number[], number], target: number[], texts: (string | null)[] | null, data: readonly ChartDatum[], series: readonly ChartSeries[]) {
  const plan = useRef<ValuePlan>({ from: null, p: 1, n: 0, entries: [] });
  const [, bump] = useState(0);
  const rendered = planIds(plan.current.entries);
  useIsoLayoutEffect(() => {
    const P = plan.current;
    if (!on && !P.entries.length) { P.from = null; return; }
    const [, from, p] = sample();
    if (from !== P.from) { P.entries = planValues(P, from, target, texts, data, series, p >= 1); P.from = from; }
    const S = series.length;
    for (const e of P.entries) { const t = e.old ? null : texts?.[e.i * S + e.si]; if (t != null) e.text = t; }
    P.p = p;
    if (planIds(P.entries) !== rendered) bump((n) => n + 1);
  });
  return plan;
}
/** each bar's label as written (`fmt`, the tooltip's), once per data and formatter: for the fit and for drawing; null
    where a bar has none (not a finite number, or its series hidden); none at all with the option off */
function useValueTexts(on: boolean, data: readonly ChartDatum[], series: readonly ChartSeries[], hidden: Set<string>, fmt: Fmt): (string | null)[] | null {
  return useMemo(() => {
    if (!on) return null;
    const out: (string | null)[] = [];
    for (const d of data) for (const s of series) { const v = d[s.key]; out.push(!hidden.has(s.key) && isNum(v) ? fmt(v) : null); }
    return out;
  }, [on, data, series, hidden, fmt]);
}
type ValueLabel = { e: ValueEntry; text: string; x: number; y: number; o: number };
/** paints the value labels (`text[data-val]`, by data-n); false when one that shows is not mounted */
function paintValues(svg: SVGSVGElement, labels: ValueLabel[]): boolean {
  const els = new Map<string, Element>();
  for (const el of svg.querySelectorAll<SVGTextElement>('text[data-val]')) els.set(el.dataset.n ?? '', el);
  for (const { e, x, y, o } of labels) {
    const el = els.get(String(e.n));
    if (el) setAttrs(el, { x, y, opacity: o < 1 ? o.toFixed(3) : null }); else if (o > 0.001) return false;
  }
  return true;
}
/** The value labels' font, read from a probe that is there whenever the option is on (before the width is known too,
    so the first layout is measured in it): its own, whatever the app's styles make of `.sg-chart__value`; read again
    when its size changes or web fonts arrive (a style read, no layout, as useTickFont). Nothing when the option is
    off */
function useValueFont(box: RefObject<HTMLElement | null>, on: boolean): [ValueFont | undefined, number] {
  const [font, setFont] = useState<ValueFont>();
  const [loads, setLoads] = useState(0);
  useIsoLayoutEffect(() => {
    const t = on ? box.current?.querySelector<SVGTextElement>('text[data-probe]') : null;
    if (!t) return;
    const read = () => {
      const cs = getComputedStyle(t), f = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, sp = cs.letterSpacing;
      const size = parseFloat(cs.fontSize);
      setFont((o) => (o?.font === f && o.spacing === sp ? o : { font: f, spacing: sp, size: size > 0 ? size : 12 }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(t);
    return () => ro.disconnect();
  }, [on]);
  useEffect(() => {
    const fonts = on ? box.current?.ownerDocument.fonts : undefined;
    if (!fonts?.addEventListener) return;
    const f = () => setLoads((n) => n + 1);
    fonts.addEventListener('loadingdone', f);
    return () => fonts.removeEventListener('loadingdone', f);
  }, [on]);
  return [font, loads];
}
/** the probe useValueFont reads: unseen, taking no room, and marked (data-sg-probe) so nothing takes it for the chart's
    drawing (which the charts reach by a ref) */
const valueProbe = <svg data-sg-probe="" aria-hidden="true" width={0} height={0} style={{ position: 'absolute', overflow: 'hidden' }}><text data-probe="" className="sg-chart__value" visibility="hidden">0</text></svg>;
/** The value labels' entrance: each category's labels (`g[data-vi]`, a wrapper the painter never touches, so its fade
    and a move's opacities multiply rather than fight) fade in once its bars have grown, with the bars' stagger and
    spring's time from the moment the chart first drew (`start`), also when they first mount later (a fit decided
    again once the font is known); never scaled with the bars. With reduced motion nothing of their own: they sit in
    the group the chart's fade runs on, with the bars, so one mounted during it shows as the bars do. Labels first shown
    after that come in with the move that shows them */
function useValuesIn(box: RefObject<HTMLElement | null>, on: boolean, start: RefObject<number | null>) {
  const seen = useRef(new WeakSet<Element>());
  useIsoLayoutEffect(() => {
    const t0 = start.current;
    if (!on || t0 === null) return;
    let swing: boolean | null = null;   /* asked once: it counts every bar */
    for (const g of box.current?.querySelectorAll<SVGGElement>('g[data-vi]') ?? []) {
      if (seen.current.has(g)) continue;
      seen.current.add(g);
      const now = performance.now();
      if (prefersReducedMotion(g)) continue;
      const at = t0 + Math.min(+(g.dataset.vi ?? 0) * 28, 300) + riseTime(g, swing ??= swings(box.current, g));
      if (at > now) animate(g, [{ opacity: 0 }, { opacity: 1 }], 'gentle', { delay: at - now, fill: 'backwards' });
    }
  });
}

/** the value labels as React draws them (the painter moves them, and sets their opacity, while a move runs), outside
    the groups the entrance scales, a group per category; on horizontal bars anchored away from the bar's end (`rtl`:
    the side the chart last read, as its bars are; the text itself is laid out left to right, so a page that turns its
    direction round does not turn a label back over its bar before the chart follows), centred otherwise */
function ValueTexts({ labels, horizontal, rtl = false }: { labels: ValueLabel[]; horizontal?: boolean; rtl?: boolean }) {
  const by = new Map<number, ValueLabel[]>();
  for (const l of labels) { const g = by.get(l.e.i); if (g) g.push(l); else by.set(l.e.i, [l]); }
  return (
    <g data-vals="">
      {[...by].map(([i, ls]) => (
        <g key={i} data-vi={i}>
          {ls.map(({ e, text, x, y, o }) => (
            <text key={e.n} data-val="" data-n={e.n} data-i={i} data-k={e.key} data-old={e.old ? '' : undefined} className="sg-chart__value" x={x} y={y}
              dy={horizontal ? '0.35em' : undefined} direction="ltr" textAnchor={horizontal ? (e.pos !== rtl ? 'start' : 'end') : 'middle'} opacity={o < 1 ? o.toFixed(3) : undefined}>
              {text}
            </text>
          ))}
        </g>
      ))}
    </g>
  );
}

/** the data table for screen readers, the same in both orientations: memoised on the data and the formatters (the
    defaults are kept at module level, but an app's inline one is new on every render) */
function useBarTable(label: string, series: readonly ChartSeries[], data: readonly ChartDatum[], x: string, xFormat: (v: string) => string, fmt: Fmt) {
  const cell = (v: ChartDatum[string]) => (isNum(v) ? fmt(v) : '—');
  return useMemo(() => srTable(label, series.map((s) => s.label), data.map((d) => ({ head: xFormat(String(d[x])), cells: series.map((s) => cell(d[s.key])) }))), [label, series, data, x, xFormat, fmt]);   // eslint-disable-line react-hooks/exhaustive-deps
}

export const BarChart = /* @__PURE__ */ forwardRef<HTMLElement, BarChartProps>(function BarChart({ orientation = 'vertical', legend = true, ...rest }, fref) {
  useDevWarning('BarChart', 'no name', ({ namelessChart }) => namelessChart(rest['aria-label']));
  /* two layouts of one chart; switching between them starts the chart again (its entrance plays, the legend's choices
     reset), as a new chart. The height's default is each layout's own */
  return orientation === 'horizontal' ? <BarRows {...rest} legend={legend} fref={fref} /> : <BarColumns {...rest} legend={legend} fref={fref} />;
});

function BarColumns({ data, x, series, stacked, height = 240, yFormat, xFormat: xFormatProp, legend = true, locale: localeProp, 'aria-label': label, caption, className, style, valueLabels, fref, ...rest }: BarChartProps & { fref?: Ref<HTMLElement> }) {
  const locale = useLocaleOf(localeProp);
  const fmt = yFormat ?? defaultFmt(locale), xFormat = xFormatProp ?? asIs;
  const [box, measured] = useWidth<HTMLDivElement>();
  const width = measured ?? 0;
  const g = useRef<SVGGElement>(null);
  /* the drawing (not the value labels' font probe beside it) */
  const drawing = useRef<SVGSVGElement>(null);
  const [hidden, toggle] = useHidden(series, legend);
  const [activeState, setActive] = useState<Active>(null);
  const active = within(activeState, data.length);
  /* a point the data no longer has is let go, so it does not come back when the data grows again */
  if (activeState !== null && active === null) setActive(null);
  const [kbd, setKbd] = useState(false);
  /* Escape puts the pointer's details away wherever the focus is (WCAG 1.4.13) */
  const hold = useTipHold(box, 'y', !kbd), end = useTipEnd(box, M.top, height - M.top - M.bottom);
  const tips = useHoverEscape(box, active, !kbd, () => setActive(null), (i) => i < data.length, hold);
  /* the scale spans zero and every shown bar (barModel) */
  const { shown, lo, hi, vals, shares, slots } = barModel(data, series, hidden, stacked);
  const V = vals.length, nAt = 2 + 2 * V, slot0 = 3 + 2 * V, ih = height - M.top - M.bottom;
  /* how many categories share one label: one when they all fit at the widest's width and a 12 px gap (long names
     ran into each other); else enough to give each label 64 px, or that width and gap when it is more, so a long axis
     (the days of a month) stays calm */
  const [tickFont, fontLoads] = useTickFont(box, measured !== null && data.length > 0, data);
  /* measured once per data, formatter and font (not on every hover); nothing is drawn before the width is known */
  const need = useMemo(() => (measured === null ? 64 : data.reduce((a, d) => Math.max(a, tickTextW(xFormat(String(d[x])), tickFont, box.current?.ownerDocument) + 12), 0)),
    [data, x, xFormat, tickFont, fontLoads, measured === null]);
  const lastW = useMemo(() => (measured === null || !data.length ? 0 : tickTextW(xFormat(String(data[data.length - 1][x])), tickFont, box.current?.ownerDocument)),
    [data, x, xFormat, tickFont, fontLoads, measured === null]);
  const per = Math.max(64, need);
  const stepOf = (iw: number) => (iw / Math.max(1, data.length) >= need ? 1 : strideAt(iw, per, data.length));
  /* the bars for one sample of a move; the gutter moves with the scale */
  const layout = (now: number[]) => {
    const left = now[now.length - 1], iw = Math.max(10, width - left - M.right);
    const band = iw / Math.max(1, data.length), pad = Math.min(band * 0.28, 18);
    const [sBot, sTop] = now;
    /* in halves: the span of −1e308 to 1e308 is past the largest number (halving is exact, so nothing else moves) */
    /* held within a million px: a tick of a huge new scale, placed on a tiny old one, would land at Infinity */
    const Y = (v: number) => held(plotY(v, sBot, sTop, M.top, ih));
    const nS = now[nAt], n = Math.max(1, shown.length);
    /* narrower bars than the band allows: a stack at most 40 px, a group's bars 22 px each */
    const wS = Math.min(band - pad, 40), wG = Math.min(band - pad, n * 22 + (n - 1) * 2);
    const inner = wG + (wS - wG) * nS;
    /* nothing is drawn until the width is known (the server, the first render) */
    const cols = (measured === null ? [] : data).map((_, i) => {
      const x0 = left + i * band + (band - inner) / 2;
      /* stacked, positive values stack up and negative ones down (stackPieces) */
      const segs = stackPieces(now, i, series, V).map(({ key, si, base, end, down }) => {
        const y = Y(Math.max(base, end)), h = Math.max(0, Y(Math.min(base, end)) - y);
        const st = now[slot0 + si * 2], sw = now[slot0 + si * 2 + 1];
        /* the 2 px between a group's bars, and a quarter of the bar's share at most, as between a group's rows: taken
           whole, it left the bars of a dense chart (a share of 2 px or less) no width at all. From the share the bar
           has in this frame, so it follows a series that comes or goes; and none round a bar that has the group to
           itself: it goes as the bar's share grows past a half of the group (the last but one series leaving, where
           it went at the press and the bar jumped) */
        const gapX = Math.min(2, (sw * inner) / 4) * (1 - nS) * Math.min(1, 2 * (1 - sw));
        const w = Math.max(0, sw * inner - gapX);
        return { key, si, base, end, down, y, h, x: x0 + st * inner + gapX / 2, w, live: !hidden.has(key) || h > 0.5 || w > 0.5 };
      });
      /* each stack's far end: the top of the one standing on the zero line, the bottom of the one hanging below it (from
         every piece with a height, so the roundness passes to the next piece as smoothly as the outer one shrinks) */
      const shows = segs.filter((q) => q.live && q.h > 0);
      const topY = Math.min(...shows.filter((q) => !q.down).map((q) => q.y), Y(0));
      const botY = Math.max(...shows.filter((q) => q.down).map((q) => q.y + q.h), Y(0));
      return segs.map(({ key, si, base, end, down, y, h, x: bx, w, live }) => {
        const R = Math.min(6, w / 2.5);
        /* far corners: a grouped bar rounds its own far end; in a stack only the stack's far end is round (a piece next
           to a shrinking outer piece rounds in as it reaches the end, so a hidden series hands the roundness over
           without a jump) */
        const r = R * (1 - nS) + Math.max(0, R - (down ? botY - (y + h) : y - topY)) * nS;
        /* a seam (2 px of the plot showing through) on the zero-line side of every piece that sits on another, so the
           parts read apart without leaning on their colours alone, as the donut's slices; never wider than what is
           under it, so it opens and closes as the pieces under it grow and shrink */
        const gap = Math.min(2 * nS, h, Math.abs(Y(0) - Y(base)));
        return { key, si, live, base, end, x: bx, y, w, h, d: down ? barPath(bx, y + gap, w, h - gap, r, true) : barPath(bx, y, w, h - gap, r) };
      });
    });
    /* a value label: centred on its bar, 6 px past the bar's end on its side of the zero line (its baseline over a bar,
       its figures' top under one) */
    const at = (q: { base: number; end: number; x: number; w: number }, pos: boolean) => ({ x: q.x + q.w / 2, y: pos ? Y(Math.max(q.base, q.end)) - vm.gap : Y(Math.min(q.base, q.end)) + vm.gap + vm.cap });
    return { left, iw, band, Y, cols, at };
  };
  /* one step over the whole span, so 0 is always a tick and the zero line has its label */
  const ticksOf = (h: number) => niceTicks(lo, hi || (lo < 0 ? 0 : 1), Math.max(2, Math.round(h / 56)));
  /* value labels (#381): the scale leaves a label's line and its gap past the bars' reach at each end a label is on (the
     ticks' own room counts), and the ticks are as many as the height that leaves has room for. Decided on the layout the
     chart is going to, all or nothing: if a label would run into another or into a bar, or out of the plot, there are
     none and the chart is drawn as without them. Measured in the labels' own font once per data, size and font, its
     line and figures' height growing with its size. A label written as nothing ('') is drawn so, but takes no room
     and meets nothing */
  const [valFont, valLoads] = useValueFont(box, !!valueLabels);
  const vm = valueMetrics(valFont);
  const texts = useValueTexts(!!valueLabels, data, series, hidden, fmt);
  const fit = useMemo(() => {
    if (!texts || stacked || measured === null || texts.every((t) => !t)) return null;
    let up = false, dn = false;
    texts.forEach((m, k) => { if (m) { if (vals[k] >= 0) up = true; else dn = true; } });
    const need = vm.line + vm.gap, room = (t: number[]) => { const [a, b] = beyond(t[0], t[t.length - 1], lo, hi); return reserve(a, b, ih, up ? need : 0, dn ? need : 0); };
    const t1 = ticksOf(height - room(ticksOf(height)).reduce((a, b) => a + b, 0));
    const [pt, pb] = room(t1), dom = widen(t1[0], t1[t1.length - 1], ih - pt - pb, pb, pt);
    if (!dom) return null;
    const left = yAxisWidth(t1.map(yFormat ?? tickFormat(t1, locale)));
    const D = layout([...dom, ...vals, ...shares, 0, ...slots, left]), doc = box.current?.ownerDocument;
    /* every label's box and every bar's, swept across the plot by their left edges: a label meets no other label and
       no bar but its own, wherever they are */
    type Box = { x0: number; x1: number; y0: number; y1: number; id: string; label: boolean };
    const boxes: Box[] = [];
    for (let i = 0; i < D.cols.length; i++) for (const q of D.cols[i]) {
      const id = `${i}|${q.key}`, k = i * series.length + q.si;
      if (q.w > 0 && q.h > 0) boxes.push({ x0: q.x, x1: q.x + q.w, y0: q.y, y1: q.y + q.h, id, label: false });
      const text = texts[k];
      if (!text) continue;
      const pos = vals[k] >= 0, l = D.at(q, pos), w = tickTextW(text, valFont, doc), y0 = pos ? l.y - vm.line : l.y - vm.cap;
      /* inside the plot */
      if (l.x - w / 2 < D.left - 0.5 || l.x + w / 2 > D.left + D.iw + 0.5 || y0 < M.top - 0.5 || y0 + vm.line > M.top + ih + 0.5) return null;
      boxes.push({ x0: l.x - w / 2, x1: l.x + w / 2, y0, y1: y0 + vm.line, id, label: true });
    }
    boxes.sort((a, b) => a.x0 - b.x0);
    let open: Box[] = [];
    for (const b of boxes) {
      open = open.filter((a) => a.x1 > b.x0 + 0.01);
      for (const a of open) if ((a.label || b.label) && !(a.id === b.id && a.label !== b.label) && a.y0 < b.y1 - 0.01 && b.y0 < a.y1 - 0.01 && b.x0 < a.x1 - 0.01) return null;
      open.push(b);
    }
    return { ticks: t1, dom };
  }, [texts, stacked, measured, height, valFont, valLoads, locale, yFormat]);   // eslint-disable-line react-hooks/exhaustive-deps
  const ticks = fit?.ticks ?? ticksOf(height);
  const bot = ticks[0], top = ticks[ticks.length - 1];
  /* the scale's ends (past the ticks', when they leave room for value labels) and, per category × series, each bar's
     signed value and its share of the stack (the value when stacked, 0 side by side) move as one (useMorph). The stacks
     are built from these at each frame, not moved from the old stack to the new: a value crossing zero closes up in its
     stack and grows out of the other one, rather than sliding through the pieces between (#156). With values of one
     sign it moves as before, also when the layout and the values change together (each share moves in a straight
     line, as each bar's ends did). Where each series' bar sits across its category is in fractions (no pixels, so a
     resize still redraws at once); with "stackedness" they move with the heights, so switching layouts is one motion. */
  /* the ticks are part of the move (a new step between the same ends, as a change of height can make, fades in), each
     fading on from what it showed when the move began (useTickCarry); the gutter for the labels moves with the rest */
  const head = [...(fit?.dom ?? [bot, top]), ...vals, ...shares, stacked ? 1 : 0, ...slots];
  const tickFmt = useAxisLabels(ticks, locale, yFormat).fmt;
  /* the ticks' labels, written when React renders (so a formatter that reads what the app keeps beside it is asked
     again whenever the app renders) and not on a move's frames: what the painter keeps as drawn is what React wrote */
  const tickTexts = ticks.map(tickFmt);
  const leftTo = yAxisWidth(tickTexts);
  const painter = useRef<Painter | null>(null);
  const target = [...head, leftTo];
  /* which bars are labelled is part of the move's target (not of its numbers, so a chart without labels moves as it
     did): labels shown or let go fade with a move, also one in which nothing else changes. With value labels, the first
     layout once the width is known is drawn at once (whether they fit comes with it), not moved into */
  const shownTexts = fit ? texts : null;
  const morph = useMorph(target, box, undefined, shownTexts ? `${ticks.join(',')}|${shownTexts.map((t) => (t === null ? 0 : 1)).join('')}` : ticks.join(','), painter, JSON.stringify(valueLabels && measured === null ? [data.length, series.map((s) => s.key), 0] : [data.length, series.map((s) => s.key)]));
  const carry = useTickCarry(morph.sample, TICK_PAD / Math.max(1, ih));
  const plan = useValuePlan(!!valueLabels, morph.sample, target, shownTexts, data, series);
  /* everything that moves, for one sample of the move: React renders it, and the painter writes it on every frame of a
     move (#85). The value labels as the plan has them, each placed on its bar as it is now */
  const geom = (now: number[], from: number[], p: number) => {
    const D = layout(now), Y = D.Y;
    /* the ticks that showed when the move began fade out (when the scale's ends move, or when its step changed with
       them in place), each with the label it was drawn with, and none shows outside the plot (fadingTicks) */
    const grid = fadingTicks(ticks, tickTexts, carry.current, p, [from[0], from[1]], [head[0], head[1]], Y, M.top, ih);
    const labels: ValueLabel[] = [];
    for (const e of plan.current.entries) {
      const q = D.cols[e.i]?.find((s) => s.key === e.key);
      const k = e.i * series.length + (q?.si ?? 0);
      if (q) labels.push({ e, text: (e.old ? null : texts?.[k]) ?? e.text, ...D.at(q, e.pos), o: valueOpacity(e, now[2 + k], p) });
    }
    return { ...D, base: Y(0), grid, step: stepOf(D.iw), labels };
  };
  const G = geom(morph.now, morph.from, morph.p), moving = morph.p < 1;
  const { left, iw, band } = G;
  /* while it moves, every label the moving gutter can make room for is mounted, and the painter shows the ones it does */
  const labelled = labelSteps(moving ? [Math.max(10, width - morph.from[morph.from.length - 1] - M.right), Math.max(10, width - leftTo - M.right), iw] : [iw], per, data.length);
  const all = Math.max(iw, moving ? width - Math.min(leftTo, morph.from[morph.from.length - 1]) - M.right : 0) / Math.max(1, data.length) >= need;
  /* every step-th label from the first, and always the last (the latest month, say), in place of one it would crowd.
     Without a band (which labels to mount while the width moves) all that may show */
  const every = (i: number, k: number, band?: number) => i === data.length - 1 || (i % k === 0 && (band === undefined || (data.length - 1 - i) * band - inset(band) >= need));
  /* a last label wider than its band and the margin moves in, to end at the chart's edge */
  const inset = (band: number) => Math.max(0, (lastW - band) / 2 - M.right);
  const labelX = (i: number, left: number, band: number) => left + i * band + band / 2 - (i === data.length - 1 ? inset(band) : 0);
  /* the layout as last drawn: what a pointer is over (React's at rest, the painter's while it moves) */
  const geo = useRef(G);
  useIsoLayoutEffect(() => { geo.current = G; if (measured !== null && morph.sample()[1] === morph.from) carry.current.drawn = G.grid; });
  const tipAt = (l: number, b: number) => l + (active ?? 0) * b + b / 2;
  /* draws a sample into what React mounted; false when it needs something that is not there (React renders instead) */
  const draw = (now: number[], from: number[], p: number): boolean => {
    const svg = drawing.current;
    if (!svg) return true;
    const D = geom(now, from, p);
    geo.current = D;
    plan.current.p = p;
    if (!paintGrid(svg, D.grid, D.left, D.iw)) return false;
    carry.current.drawn = D.grid;
    if (!paintLabels(svg, data.length, (i) => labelX(i, D.left, D.band), (i) => every(i, D.step, D.band))) return false;
    const bars = new Map<string, Element>();
    for (const el of svg.querySelectorAll<SVGPathElement>('path[data-bar]')) bars.set(`${el.dataset.i}|${el.dataset.k}`, el);
    for (let i = 0; i < D.cols.length; i++) for (const q of D.cols[i]) {
      const el = bars.get(`${i}|${q.key}`);
      if (el) setAttrs(el, { d: q.d }); else if (q.live) return false;
    }
    if (D.labels.length && !paintValues(svg, D.labels)) return false;
    setAttrs(svg.querySelector('[data-band]'), { x: D.left + (active ?? 0) * D.band, width: D.band });
    /* the zero line moves with the scale once values go below zero (#156), and an entrance still growing grows from it */
    setAttrs(svg.querySelector('[data-axis]'), { x1: D.left, x2: D.left + D.iw, y1: D.base, y2: D.base });
    g.current?.style.setProperty('--sg-chart-zero', `${D.base}px`);
    paintTip(box.current, tipAt(D.left, D.band), width);
    return true;
  };
  usePainter(painter, draw, morph.sample, moving);
  /* entrance: each category grows out of the zero line as one bar (its pieces stay stacked; a part above the line
     rises, a part below it drops), one after another; the value labels after them (useValuesIn) */
  const drawn = useRef<number | null>(null), faded = useRef<SVGGElement>(null);
  useIsoLayoutEffect(() => {
    const el = g.current;
    if (!el || measured === null) return;
    drawn.current = performance.now();
    if (prefersReducedMotion(el)) { fade((faded.current ?? el) as unknown as HTMLElement, 0, 1, timing.appear); return; }
    const swing = swings(el, el);
    el.querySelectorAll<SVGGElement>('g[data-col]').forEach((r) => {
      const i = +(r.dataset.i ?? 0);
      riseIn(r, 'y', Math.min(i * 28, 300), swing);
    });
  }, [measured !== null]);
  useValuesIn(box, !!valueLabels, drawn);
  const onMove = (e: React.PointerEvent) => {
    const at = geo.current;
    const i = data.length ? Math.max(0, Math.min(data.length - 1, Math.floor((localPoint(e, e.currentTarget as HTMLElement).x - at.left) / at.band))) : null;
    if (hold.holds(e)) return;
    end.pick(e);
    if (!tips.shows(i)) return;
    setKbd(false);
    setActive(i);
  };
  const cell = (v: ChartDatum[string]) => (isNum(v) ? fmt(v) : '—');
  /* stacked, the tooltip reads the bar from its top down, in the order the pieces are drawn: the stack above the zero
     line from its last series to its first, then the one below it from its first (the legend keeps the series' order) */
  const below = (i: number) => (s: ChartSeries) => { const v = data[i][s.key]; return isNum(v) && v < 0; };
  const rowsFor = (i: number) => (stacked ? [...shown.filter((s) => !below(i)(s)).reverse(), ...shown.filter(below(i))] : shown)
    .map((s) => ({ color: s.color ?? COLOR(series.indexOf(s)), label: s.label, value: cell(data[i][s.key]) }));
  const announce = kbd && active !== null ? `${xFormat(String(data[active][x]))}: ${rowsFor(active).map((r) => `${r.label} ${r.value}`).join(', ')}` : '';
  const table = useBarTable(label, series, data, x, xFormat, fmt);
  return (
    <ChartChrome label={label} locale={locale} series={series} hidden={hidden} toggle={toggle} legend={legend} announce={announce} caption={caption} className={className} style={style} fref={fref} attrs={rest}
      table={table}>
      <div ref={box} className="sg-chart__plot" tabIndex={0} role="img" aria-label={label}
        onPointerMove={onMove} onPointerDown={(e) => { tips.left(); onMove(e); }} onPointerLeave={(e) => hold.leave(e, () => { tips.left(); setActive(null); })} onBlur={() => setActive(null)}
        onKeyDown={(e) => { tips.keyed(e, active); setKbd(true); plotKeys(e, data.length, active, setActive); }}>
        {measured === null ? <div style={{ height }} /> : <svg ref={drawing} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {active !== null && <rect data-band className="sg-chart__band" x={left + active * band} y={M.top} width={band} height={ih} rx={6} />}
          {G.grid.map(({ t, o, y, label: text }) => <g key={t} data-grid={t} opacity={o < 1 ? o.toFixed(3) : undefined}><line className="sg-chart__grid" x1={left} x2={left + iw} y1={y} y2={y} /><text className="sg-chart__tick" x={left - 8} y={y} dy="0.35em" textAnchor="end">{text}</text></g>)}
          {data.map((d, i) => (all || labelled(i, every) ? <text key={i} data-xl={i} className="sg-chart__tick" x={labelX(i, left, band)} y={height - 6} textAnchor="middle" display={every(i, G.step, band) ? undefined : 'none'}>{xFormat(String(d[x]))}</text> : null))}
          {/* the bars and their value labels: one group for the fade that brings them in under reduced motion */}
          <g ref={faded} data-sg-fadein>
            <g ref={g} style={{ '--sg-chart-zero': `${G.base}px` } as CSSProperties}>
              {G.cols.map((segs, i) => (
                <g key={i} data-col data-i={i} className="sg-chart__col">
                  {/* a piece that has closed to nothing is let go once the move ends (while it moves, it stays for the painter) */}
                  {segs.filter((q) => q.live || moving).map(({ key, si, d }) => <path key={key} data-bar data-i={i} data-k={key} className="sg-chart__bar" d={d} style={{ fill: series[si].color ?? COLOR(si) }} />)}
                </g>
              ))}
            </g>
            {G.labels.length > 0 && <ValueTexts labels={G.labels} />}
          </g>
          <line data-axis className="sg-chart__axis" x1={left} x2={left + iw} y1={G.base} y2={G.base} />
        </svg>}
        {valueLabels && valueProbe}
        {active !== null && <Tip x={tipAt(left, band)} {...end.at(kbd)} w={width} title={xFormat(String(data[active][x]))} rows={rowsFor(active)} />}
      </div>
    </ChartChrome>
  );
}

/* ---- horizontal bars (#129): a row per category, for category names too long to stand under upright bars. The names
   are HTML in a column at the inline start (they wrap, which SVG text cannot), as wide as the longest up to
   min(40%, 14rem) (data.css); the plot beside it is measured, and its width is all the value axis has. */
/* A row's size, as the study chose it (#129): 16 px a bar and 2 px between two, so a group of n series spans n × 18 px
   (1 px of each bar's 2 px share on either side), with 6 px more above and below: 48 px for two series. At least
   40 px, so a name wrapped to its two lines (18 px each) has room. From the series declared, not the ones shown:
   hiding one in the legend leaves every row where it is (the group closes up within it). A stack is 24 px thick, or
   what the row has inside its edges. Then the value axis: 26 px for its labels, as under upright bars */
const ROW = { bar: 16, gap: 2, edge: 6, min: 40, stack: 24, axis: 26 };
const rowBand = (n: number) => Math.max(ROW.min, 2 * ROW.edge + Math.max(1, n) * (ROW.bar + ROW.gap));
/** the value axis's ticks across a plot `iw` px wide: as many as their labels leave room for (about one per 64 px at
    most), each centred on its gridline, the end ones held inside the plot, never closer than 8 px (as LineChart's
    dates). Label widths as tickTextW gives them: in the ticks' own font once one is drawn, estimated before */
/* `insOf`: the px a set of ticks leaves past its ends at the scale's low and high end (value labels' room, which depends
   on the ticks): each set tried spans what is between, and its labels are judged held inside the whole plot, where
   they are painted */
function rowTicks(lo: number, hi: number, iw: number, locale: string, own: Fmt | undefined, textW: (t: string) => number, insOf: (t: number[]) => [number, number] = () => [0, 0]): number[] {
  for (let c = Math.max(2, Math.round((iw - insOf(niceTicks(lo, hi, Math.max(2, Math.round(iw / 64)))).reduce((a, b) => a + b, 0)) / 64)); ; c--) {
    const t = niceTicks(lo, hi, c);
    if (c <= 1) return t;
    const ins = insOf(t), span = iw - ins[0] - ins[1];
    const f = own ?? tickFormat(t, locale), a = t[0], b = t[t.length - 1];
    let end = -Infinity, fits = true;
    for (const v of t) {
      /* in halves, as geom: −1e308 to 1e308 is past the largest number */
      const w = textW(f(v)), at = Math.max(0, Math.min(iw - w, ins[0] + ((v / 2 - a / 2) / (b / 2 - a / 2 || 1)) * span - w / 2));
      if (at < end + 8) { fits = false; break; }
      end = at + w;
    }
    if (fits) return t;
  }
}
/** which of the ticks' labels to draw: all of them when they fit (rowTicks), or at its coarsest step, when they still
    do not, as many as fit taken zero first, then the ends (the gridlines all stay) */
function rowTickLabels(t: number[], iw: number, f: (v: number) => string, textW: (t: string) => number, ins: [number, number] = [0, 0]): Set<number> | null {
  const a = t[0], b = t[t.length - 1], room = iw - ins[0] - ins[1];
  const span = (v: number) => { const w = textW(f(v)), at = Math.max(0, Math.min(iw - w, ins[0] + ((v / 2 - a / 2) / (b / 2 - a / 2 || 1)) * room - w / 2)); return [at - 4, at + w + 4]; };
  const all = t.map(span);
  if (all.every((x, i) => i === 0 || x[0] >= all[i - 1][1])) return null;
  const keep: number[][] = [], shown = new Set<number>();
  for (const v of [...t.filter((v) => v === 0), a, b, ...t]) {
    if (shown.has(v)) continue;
    const x = span(v);
    if (keep.every((k) => x[1] <= k[0] || x[0] >= k[1])) { keep.push(x); shown.add(v); }
  }
  return shown;
}

function BarRows({ data, x, series, stacked, height: heightProp, yFormat, xFormat: xFormatProp, legend = true, locale: localeProp, 'aria-label': label, caption, className, style, valueLabels, fref, ...rest }: BarChartProps & { fref?: Ref<HTMLElement> }) {
  const locale = useLocaleOf(localeProp);
  const fmt = yFormat ?? defaultFmt(locale), xFormat = xFormatProp ?? asIs;
  /* the plot beside the names */
  const [box, measured] = useWidth<HTMLDivElement>();
  const width = measured ?? 0, iw = Math.max(10, width);
  const g = useRef<SVGGElement>(null);
  /* the drawing (not the value labels' font probe beside it) */
  const drawing = useRef<SVGSVGElement>(null);
  const [hidden, toggle] = useHidden(series, legend);
  const [activeState, setActive] = useState<Active>(null);
  const n = data.length, active = within(activeState, n);
  /* a row the data no longer has is let go, so it does not come back when the data grows again */
  if (activeState !== null && active === null) setActive(null);
  const [kbd, setKbd] = useState(false);
  /* Escape puts the pointer's details away wherever the focus is (WCAG 1.4.13): a hovering pointer's, not the row a
     touch tapped, which stays until a tap elsewhere (as Heatmap's) */
  const [tapped, setTapped] = useState(false);
  const hold = useTipHold(box, 'x', !kbd && !tapped), [side, setSide] = useState<{ at: number; end: boolean } | null>(null);
  const tips = useHoverEscape(box, active, !kbd && !tapped, () => setActive(null), (i) => i < n, hold);
  /* right to left, the value axis mirrors (the names' column moves to the right by itself: the grid follows the
     text's direction). Read once the width is known and after each commit, before it is painted (a style read, no
     layout), so a page that turns its direction round is followed at its next render */
  const [rtl, setRtl] = useState(false);
  useIsoLayoutEffect(() => {
    const el = box.current;
    if (!el || measured === null) return;
    /* (a page that computes no direction, as jsdom: the nearest dir attribute) */
    const r = (getComputedStyle(el).direction || el.closest('[dir]')?.getAttribute('dir')) === 'rtl';
    if (r !== rtl) setRtl(r);
  });
  const { shown, lo, hi, vals, shares, slots } = barModel(data, series, hidden, stacked);
  /* a row per category (rowBand); with a height given, the rows share what the axis leaves. Known without the width, so
     the server and the first render reserve the height the chart is drawn at */
  const band = heightProp === undefined ? rowBand(series.length) : Math.max(0, heightProp - ROW.axis) / Math.max(1, n);
  /* rows lower than a line of a name: every `stride`-th name is drawn, so none overlap (all are in the tooltip, the
     readout and the table); the others are kept, unseen and no taller than nothing, so the column is as wide as ever */
  const stride = Math.max(1, Math.ceil(18 / band));
  const rowsH = Math.max(1, n) * band, height = heightProp ?? rowsH + ROW.axis;
  /* one step over the whole span, so 0 is always a tick and the zero line has its gridline; as many as the plot's width
     has room for, their labels measured in their own font (read from one drawn) */
  const [tickFont, fontLoads] = useTickFont(box, measured !== null, data, 'text.sg-chart__tick');
  /* each label measured once per font, not on every hover or frame */
  const widths = useMemo(() => new Map<string, number>(), [tickFont, fontLoads]);
  const textW = (t: string) => { let w = widths.get(t); if (w === undefined) { w = tickTextW(t, tickFont, box.current?.ownerDocument); widths.set(t, w); } return w; };
  const plainTicks = useMemo(() => rowTicks(lo, hi || (lo < 0 ? 0 : 1), iw, locale, yFormat, textW), [lo, hi, iw, locale, yFormat, tickFont, fontLoads]);   // eslint-disable-line react-hooks/exhaustive-deps
  const V = vals.length, nAt = 2 + 2 * V, slot0 = 3 + 2 * V;
  /* what a row has for its bars: inside its edges, or about three quarters of a row narrower than that (a given height
     shared by many rows) */
  const room = band - Math.min(2 * ROW.edge, band * 0.28), wS = Math.min(ROW.stack, room);
  /* value labels (#381): the scale leaves the widest label of each sign and its gap past the bars' reach at that end (the
     ticks' own room counts), and the ticks are as many as the width that leaves has room for. Decided on the layout the
     chart is going to, all or nothing: if a label is taller than its series' place across the row, or would cross the
     plot's edge, there are none and the chart is drawn as without them (in its own place across the row, a label meets
     no other label or bar). Measured in the labels' own font once per data, width and font, its line (for the place
     across the row) growing with its size. A label written as nothing ('') is drawn so, but takes no room */
  const [valFont, valLoads] = useValueFont(box, !!valueLabels);
  const vm = valueMetrics(valFont);
  const texts = useValueTexts(!!valueLabels, data, series, hidden, fmt);
  const fit = useMemo(() => {
    if (!texts || stacked || measured === null || texts.every((t) => !t)) return null;
    const doc = box.current?.ownerDocument;
    const ws = texts.map((t) => (t ? tickTextW(t, valFont, doc) : 0));
    let up = 0, dn = 0;
    texts.forEach((m, k) => { if (m) { if (vals[k] >= 0) up = Math.max(up, ws[k] + vm.gap); else dn = Math.max(dn, ws[k] + vm.gap); } });
    /* each set of ticks the search tries leaves its own room, and is judged where its labels will be painted */
    const ends = (t: number[]): [number, number] => { const [a, b] = beyond(t[0], t[t.length - 1], lo, hi), [pa, pb] = reserve(a, b, iw, up, dn); return [pb, pa]; };
    const t = rowTicks(lo, hi || (lo < 0 ? 0 : 1), iw, locale, yFormat, textW, ends);
    const [pb, pa] = ends(t), dom = widen(t[0], t[t.length - 1], iw - pa - pb, pb, pa);
    /* a group's bars as they stand once grouped (barModel's slots): each series' place across the row */
    const ns = Math.max(1, shown.length);
    if (!dom || Math.min(room, ns * (ROW.bar + ROW.gap)) / ns < vm.line) return null;
    const L = (v: number) => ((v / 2 - dom[0] / 2) / (dom[1] / 2 - dom[0] / 2)) * iw;
    const ok = texts.every((m, k) => !m || (vals[k] >= 0 ? L(vals[k]) + vm.gap + ws[k] <= iw + 0.5 : L(vals[k]) - vm.gap - ws[k] >= -0.5));
    return ok ? { ticks: t, dom, ins: [pb, pa] as [number, number] } : null;
  }, [texts, stacked, measured, iw, band, valFont, valLoads, tickFont, fontLoads, locale, yFormat]);   // eslint-disable-line react-hooks/exhaustive-deps
  const ticks = fit?.ticks ?? plainTicks;
  const t0 = ticks[0], t1 = ticks[ticks.length - 1];
  /* (the ticks' labels where they are painted: on the scale the value labels leave, inside the whole plot, mirrored
     right to left alike) */
  const ins = fit?.ins;
  const labelled = useMemo(() => rowTickLabels(ticks, iw, yFormat ?? tickFormat(ticks, locale), textW, ins), [ticks, iw, locale, yFormat, ins?.[0], ins?.[1]]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* the moving parts are the upright bars' (barModel), and the span of the group across its row, so a series hidden
     in the legend closes up within the row as the others move */
  const head = [...(fit?.dom ?? [t0, t1]), ...vals, ...shares, stacked ? 1 : 0, ...slots], move = `${ticks.join(',')}|${head.join(',')}`;
  const axis = useAxisLabels(ticks, locale, yFormat, move), tickLabel = axis.label;
  const painter = useRef<Painter | null>(null);
  /* the ticks follow the width and their font: the first layout once both are known is drawn at once (a new shape), not
     moved into from the one before; a later resize moves the scale as the scatter chart's does. Which bars are
     labelled is part of the move's target, as upright */
  const target = [...head, shown.length * (ROW.bar + ROW.gap)];
  const shownTexts = fit ? texts : null;
  const morph = useMorph(target, box, undefined, shownTexts ? `${ticks.join(',')}|${shownTexts.map((t) => (t === null ? 0 : 1)).join('')}` : ticks.join(','), painter, JSON.stringify([n, series.map((s) => s.key), measured === null, !tickFont]));
  const plan = useValuePlan(!!valueLabels, morph.sample, target, shownTexts, data, series);
  /* everything that moves, for one sample of the move: React renders it, and the painter writes it on every frame of a
     move (#85) */
  const geom = (now: number[], from: number[], p: number) => {
    const [s0, s1] = now;
    /* px from the axis's low end (in halves, as upright: −1e308 to 1e308 is past the largest number; held within a
       million px), then on the screen: mirrored right to left */
    const L = (v: number) => Math.max(-1e6, Math.min(1e6, ((v / 2 - s0 / 2) / (s1 / 2 - s0 / 2 || 1)) * iw));
    const X = (v: number) => (rtl ? iw - L(v) : L(v));
    /* the ticks this move is leaving fade out: when the scale's ends move, or when its step changed with them in place.
       Each label is centred on its gridline, the end ones held inside the plot */
    const grid = tickLayer(ticks, from[0] === head[0] && from[1] === head[1] && !axis.changedWith(move) ? ticks : axis.outgoing(p), p).map(({ t, o }) => {
      const at = X(t), w = textW(tickLabel(t));
      /* one the scale has passed (shrinking towards the others) is not drawn outside the plot */
      return { t, o: at < -0.5 || at > iw + 0.5 ? 0 : o, x: at, tx: Math.max(w / 2, Math.min(iw - w / 2, at)) };
    });
    const nS = now[nAt], span = now[now.length - 1];
    const inner = Math.min(room, span + (wS - span) * nS);
    const z = L(0);
    /* nothing is drawn until the width is known (the server, the first render) */
    const rows = (measured === null ? [] : data).map((_, i) => {
      const y0 = i * band + (band - inner) / 2;
      /* positive values towards the inline end and negative ones towards the start, each sign stacked from zero */
      const segs = stackPieces(now, i, series, V).map(({ key, si, base, end, down }) => {
        const a = L(Math.min(base, end)), w = Math.max(0, L(Math.max(base, end)) - a);
        const st = now[slot0 + si * 2], sw = now[slot0 + si * 2 + 1];
        /* the 2 px between bars, at most a quarter of a bar's share, so bars in low rows keep a thickness */
        const gapY = Math.min(ROW.gap, (sw * inner) / 4) * (1 - nS), h = Math.max(0, sw * inner - gapY);
        return { key, si, base, end, down, a, w, y: y0 + st * inner + gapY / 2, h, live: !hidden.has(key) || w > 0.5 || h > 0.5 };
      });
      /* each stack's far end, as upright (the roundness passes to the next piece as the outer one shrinks) */
      const shows = segs.filter((q) => q.live && q.w > 0);
      const far = Math.max(...shows.filter((q) => !q.down).map((q) => q.a + q.w), z);
      const near = Math.min(...shows.filter((q) => q.down).map((q) => q.a), z);
      return segs.map(({ key, si, base, end, down, a, w, y, h, live }) => {
        /* a quarter of the bar's thickness: 4 px on a 16 px bar, 6 px on a stack */
        const R = Math.min(6, h / 4);
        const r = R * (1 - nS) + Math.max(0, R - (down ? a - near : far - (a + w))) * nS;
        /* the 2 px seam on the zero-line side of a piece that sits on another, as upright */
        const gap = Math.min(2 * nS, w, Math.abs(z - L(base)));
        const sx = down ? a : a + gap, sw = w - gap;
        return { key, si, live, base, end, y, h, d: barPathH(rtl ? iw - sx - sw : sx, y, sw, h, r, down !== rtl) };
      });
    });
    /* the value labels as the plan has them: across their bar's middle, 6 px past its end on their side of the zero
       line (mirrored right to left, the anchor with it) */
    const labels: ValueLabel[] = [];
    for (const e of plan.current.entries) {
      const q = rows[e.i]?.find((s) => s.key === e.key);
      if (!q) continue;
      const at = e.pos ? L(Math.max(q.base, q.end)) + vm.gap : L(Math.min(q.base, q.end)) - vm.gap;
      const k = e.i * series.length + q.si;
      labels.push({ e, text: (e.old ? null : texts?.[k]) ?? e.text, x: rtl ? iw - at : at, y: q.y + q.h / 2, o: valueOpacity(e, now[2 + k], p) });
    }
    return { grid, zero: X(0), rows, labels };
  };
  const G = geom(morph.now, morph.from, morph.p), moving = morph.p < 1;
  /* draws a sample into what React mounted; false when it needs something that is not there (React renders instead) */
  const draw = (now: number[], from: number[], p: number): boolean => {
    const svg = drawing.current;
    if (!svg) return true;
    const D = geom(now, from, p);
    plan.current.p = p;
    for (const { t, o, x: at, tx } of D.grid) {
      const gl = svg.querySelector(`g[data-grid="${t}"]`);
      if (!gl) return false;
      setAttrs(gl, { opacity: o < 1 ? o.toFixed(3) : null });
      setAttrs(gl.firstElementChild, { x1: at, x2: at });
      setAttrs(gl.lastElementChild, { x: tx });
    }
    const bars = new Map<string, Element>();
    for (const el of svg.querySelectorAll<SVGPathElement>('path[data-bar]')) bars.set(`${el.dataset.i}|${el.dataset.k}`, el);
    for (let i = 0; i < D.rows.length; i++) for (const q of D.rows[i]) {
      const el = bars.get(`${i}|${q.key}`);
      if (el) setAttrs(el, { d: q.d }); else if (q.live) return false;
    }
    if (D.labels.length && !paintValues(svg, D.labels)) return false;
    setAttrs(svg.querySelector('[data-axis]'), { x1: D.zero, x2: D.zero });
    g.current?.style.setProperty('--sg-chart-zero', `${D.zero}px`);
    return true;
  };
  usePainter(painter, draw, morph.sample, moving);
  /* entrance: each category's bars grow sideways out of the zero line as one (a stack's pieces stay together), one row
     after another, as upright bars rise; the value labels after them (useValuesIn) */
  const drawn = useRef<number | null>(null), faded = useRef<SVGGElement>(null);
  useIsoLayoutEffect(() => {
    const el = g.current;
    if (!el || measured === null) return;
    drawn.current = performance.now();
    if (prefersReducedMotion(el)) { fade((faded.current ?? el) as unknown as HTMLElement, 0, 1, timing.appear); return; }
    const swing = swings(el, el);
    el.querySelectorAll<SVGGElement>('g[data-col]').forEach((r) => {
      const i = +(r.dataset.i ?? 0);
      riseIn(r, 'x', Math.min(i * 28, 300), swing);
    });
  }, [measured !== null]);
  useValuesIn(box, !!valueLabels, drawn);
  /* the row under the pointer, names included; none below the rows (the axis) */
  const rowAt = (e: React.PointerEvent) => {
    if (!(band > 0)) return null;
    const i = Math.floor(localPoint(e, e.currentTarget as HTMLElement).y / band);
    return i >= 0 && i < n ? i : null;
  };
  const point = (e: React.PointerEvent) => {
    if (hold.holds(e)) return;
    const i = rowAt(e);
    if (!tips.shows(i)) return;
    /* beside the pointer, which reads the rows up and down, on the side with more room (px in the bars' area, which
       holds the tooltip) */
    if (i !== active || kbd || (side === null) !== (e.pointerType === 'touch')) {
      const el = box.current ?? (e.currentTarget as HTMLElement), px = localPoint(e, el).x, end = px < el.offsetWidth / 2;
      setSide(e.pointerType === 'touch' ? null : { at: px + (end ? 28 : -28), end });
    }
    setKbd(false); setTapped(e.pointerType === 'touch'); setActive(i);
  };
  const cell = (v: ChartDatum[string]) => (isNum(v) ? fmt(v) : '—');
  /* the series in their order, as they stand in the row */
  const rowsFor = (i: number) => shown.map((s) => ({ color: s.color ?? COLOR(series.indexOf(s)), label: s.label, value: cell(data[i][s.key]) }));
  const name = (i: number) => xFormat(String(data[i][x]));
  const announce = kbd && active !== null ? `${name(active)}: ${rowsFor(active).map((r) => `${r.label} ${r.value}`).join(', ')}` : '';
  const table = useBarTable(label, series, data, x, xFormat, fmt);
  /* the tooltip under the row, or over it in the plot's lower half, from the plot's inline start for keys and a
     touch, beside a hovering pointer otherwise (useTipHold); it wraps within the plot's width (data.css), so it stays inside the chart at any width */
  const tipPlace = (i: number, over: boolean): CSSProperties => {
    const top = over ? i * band - 4 : (i + 1) * band + 4, ty = over ? '-100%' : '0px';
    if (side === null || kbd) return { insetInlineStart: 0, top, transform: `translateY(${ty})` };
    return { left: 0, top, transform: `translate(${side.end ? `max(0px, min(${side.at}px, ${width}px - 100%))` : `max(0px, ${Math.min(side.at, width)}px - 100%)`}, ${ty})` };
  };
  /* the side it goes: under the row in the plot's upper half, over it in the lower, unless the window has no room
     there and the other side has more (measured once per row shown, not per frame). A row picked by key is brought
     into view first, as a focused item would be */
  const [over, setOver] = useState<{ i: number; over: boolean } | null>(null);
  /* each time a row is shown again its side is measured again (the page may have scrolled) */
  if (active === null && over !== null) setOver(null);
  const overNow = active === null ? false : over?.i === active ? over.over : active >= n / 2;
  useIsoLayoutEffect(() => {
    const el = box.current?.parentElement;
    if (active === null || !el) return;
    if (kbd) el.querySelector('.sg-chart__rowband')?.scrollIntoView?.({ block: 'nearest' });
    const tip = el.querySelector<HTMLElement>('.sg-chart__tip'), row = el.querySelector('.sg-chart__rowband');
    if (!tip || !row || over?.i === active) return;
    const t = tip.getBoundingClientRect(), rr = row.getBoundingClientRect(), vh = el.ownerDocument.documentElement.clientHeight;
    const below = vh - rr.bottom, above = rr.top, need = t.height + 4;
    const flip = overNow ? above < need && below > above : below < need && above > below;
    setOver({ i: active, over: flip ? !overNow : overNow });
  }, [active, kbd]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <ChartChrome label={label} locale={locale} series={series} hidden={hidden} toggle={toggle} legend={legend} announce={announce} caption={caption} className={className} style={style} fref={fref} attrs={rest}
      table={table}>
      {/* a touch that lifts leaves the row it tapped shown; tapping elsewhere (a blur) lets it go, and so does a touch
          the page takes over to scroll (pointercancel) */}
      <div className="sg-chart__plot" data-orientation="horizontal" tabIndex={0} role="img" aria-label={label}
        onPointerMove={point} onPointerDown={(e) => { tips.left(); point(e); }} onPointerLeave={(e) => hold.leave(e, () => { tips.left(); if (e.pointerType !== 'touch') setActive(null); })} onPointerCancel={() => setActive(null)} onBlur={() => setActive(null)}
        onKeyDown={(e) => { tips.keyed(e, tapped ? null : active); setKbd(true); plotKeys(e, n, active, setActive); }}>
        {/* the active row, its name included, behind both columns */}
        {active !== null && <div data-band className="sg-chart__rowband" aria-hidden="true" style={{ top: active * band, height: band }} />}
        <div className="sg-chart__cats" aria-hidden="true">
          {data.map((_, i) => <div key={i} className="sg-chart__cat" data-active={active === i || undefined} data-lines={band < ROW.min ? 1 : undefined} style={{ height: band }}><span data-skip={i % stride === 0 ? undefined : ''}>{name(i)}</span></div>)}
        </div>
        <div ref={box} className="sg-chart__area">
          {measured === null ? <div style={{ height }} /> : <svg ref={drawing} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            {G.grid.map(({ t, o, x: at, tx }) => <g key={t} data-grid={t} opacity={o < 1 ? o.toFixed(3) : undefined}><line className="sg-chart__grid" x1={at} x2={at} y1={0} y2={rowsH} /><text className="sg-chart__tick" x={tx} y={height - 6} textAnchor="middle">{labelled && !labelled.has(t) ? '' : tickLabel(t)}</text></g>)}
            {/* the bars and their value labels: one group for the fade that brings them in under reduced motion */}
            <g ref={faded} data-sg-fadein>
              <g ref={g} style={{ '--sg-chart-zero': `${G.zero}px` } as CSSProperties}>
                {G.rows.map((segs, i) => (
                  <g key={i} data-col data-i={i} className="sg-chart__col">
                    {/* a piece that has closed to nothing is let go once the move ends (while it moves, it stays for the painter) */}
                    {segs.filter((q) => q.live || moving).map(({ key, si, d }) => <path key={key} data-bar data-i={i} data-k={key} className="sg-chart__bar" d={d} style={{ fill: series[si].color ?? COLOR(si) }} />)}
                  </g>
                ))}
              </g>
              {G.labels.length > 0 && <ValueTexts labels={G.labels} horizontal rtl={rtl} />}
            </g>
            <line data-axis className="sg-chart__axis" x1={G.zero} x2={G.zero} y1={0} y2={rowsH} />
          </svg>}
          {valueLabels && valueProbe}
          {active !== null && <Tip x={0} y={0} w={width} title={name(active)} rows={rowsFor(active)} place={tipPlace(active, overNow)} />}
        </div>
      </div>
    </ChartChrome>
  );
}

/* ------------------------------------------------------------------------------------------------ DonutChart */
/** one slice of a DonutChart (its `data`) */
export type DonutSlice = {
  /** its name in the legend and screen-reader announcements */
  label: string;
  /** its amount; its share is this value divided by the total (a negative value counts as 0) */
  value: number;
  /** any CSS colour (default: the chart palette, in the slices' order) */
  color?: string;
};
export type DonutChartProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the slices, clockwise from the top; each one's share is its value over the total (negative values count as 0) */
  data: readonly DonutSlice[];
  /** the ring's diameter in px */
  size?: number;
  /** the ring's width in px */
  thickness?: number;
  /** a line under the number in the middle (e.g. "Total"); an active slice's name takes its place */
  centerLabel?: ReactNode;
  /** the number in the middle (default: the total); an active slice's share takes its place. A number or text wider
      than the ring's hole is set smaller, down to 12 px (shorten a longer one with `format`); an element keeps its
      own size */
  centerValue?: ReactNode;
  /** writes the values in the legend, the middle and what is read out (default: the locale's numbers, compact from
      10,000) */
  format?: Fmt;
  /** BCP 47 locale for the default number formats and the percentages (default: the ThemeProvider's
      `locale`, else 'en-US') */
  locale?: string;
  'aria-label': string;
  className?: string; style?: CSSProperties;
};

export const DonutChart = /* @__PURE__ */ forwardRef<HTMLElement, DonutChartProps>(function DonutChart({ data, size = 180, thickness = 22, centerLabel, centerValue, format, locale: localeProp, 'aria-label': label, className, style, ...rest }, ref) {
  useDevWarning('DonutChart', 'no name', ({ namelessChart }) => namelessChart(label));
  const locale = useLocaleOf(localeProp), words = useMessages(locale);
  const fmt = format ?? defaultFmt(locale);
  /* a share counts only a finite value above 0 (a NaN poisoned every share); the total shown is the real one (an
     empty or all-zero donut said "1"), and only the division is guarded */
  const part = (d: DonutSlice) => (isNum(d.value) ? Math.max(0, d.value) : 0);
  const sum = data.reduce((a, d) => a + part(d), 0);
  /* a total past the largest number: the shares come from each value over the largest, and the centre has none to show */
  const over = !Number.isFinite(sum), unit = over ? data.reduce((a, d) => Math.max(a, part(d)), 0) : 1;
  const total = (over ? data.reduce((a, d) => a + part(d) / unit, 0) : sum) || 1, share = (d: DonutSlice) => part(d) / unit / total;
  const pct = nf(locale, { style: 'percent', maximumFractionDigits: 1 });
  const svg = useRef<SVGSVGElement>(null);
  const [activeState, setActive] = useState<Active>(null);
  /* nothing to share out: no slice is drawn, so none can be pointed at or stepped to */
  const active = sum === 0 ? null : within(activeState, data.length);
  /* a point the data no longer has is let go, so it does not come back when the data grows again */
  if (activeState !== null && active === null) setActive(null);
  const [kbd, setKbd] = useState(false);
  /* a mouse shows a slice while it is over it; a touch has no hover — a tap selects a slice and it stays until the
     same slice, or anything outside the chart, is tapped (otherwise the lift-off "leave" undid every tap at once) */
  const touch = useRef(false);
  const fig = useRef<HTMLElement>(null);
  const figRef = useMemo(() => mergeRefs(ref, fig), [ref]);
  const hover = (i: number | null) => (e: ReactPointerEvent) => { touch.current = e.pointerType === 'touch'; if (!touch.current) { setKbd(false); setActive(i); } };
  const tap = (i: number) => () => { if (touch.current) { setKbd(false); setActive((a) => (a === i ? null : i)); } };
  useEffect(() => {
    if (active === null || !touch.current) return;
    const away = (e: PointerEvent) => { if (!eventWithin(e, fig.current)) setActive(null); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [active]);
  /* tween the cumulative angles */
  const ends: number[] = [];
  data.reduce((a, d) => { const e = a + share(d) * Math.PI * 2; ends.push(e); return e; }, 0);
  const painter = useRef<((now: number[]) => boolean | void) | null>(null);
  const tween = useTween(ends, svg, ends.map((v) => v.toFixed(4)).join(','), painter), ang = tween.now;
  useIsoLayoutEffect(() => {
    const el = svg.current?.querySelector<SVGGElement>('g[data-rings]');
    if (!el) return;
    if (prefersReducedMotion(el)) { fade(el as unknown as HTMLElement, 0, 1, timing.appear); return; }
    animate(el, [{ transform: 'rotate(-60deg) scale(0.86)', opacity: 0 }, { transform: 'none', opacity: 1 }], 'smooth', { fill: 'backwards' });
  }, []);
  const r = size / 2 - 6, ri = r - thickness, c = size / 2, gap = data.length > 1 ? 0.012 : 0;
  /* the centre's text stays inside the hole: the figure's ink reaches 17 px above the middle, the label's 19 px below,
     so each has the hole's width at that height, less 4 px of air a side. The label is cut there; a figure is never
     cut, it is set smaller (12 px at the least). A node the app gives as the value is the app's to size */
  const across = (y: number) => 2 * Math.sqrt(Math.max(0, ri * ri - y * y)) - 8, room = across(17), labelRoom = across(19);
  const atRest = centerValue ?? (over ? '—' : fmt(sum)), custom = active === null && typeof atRest === 'object';
  const restKey = `${room}|${typeof atRest === 'object' ? '' : atRest}`;
  const figure = useRef<HTMLDivElement>(null), restFit = useRef({ of: '', px: Infinity });
  const fit = () => {
    const el = figure.current;
    if (!el) return;
    el.style.fontSize = '';   /* measured at the stylesheet's size, so fitting twice gives the same answer */
    const wide = el.offsetWidth, base = parseFloat(getComputedStyle(el).fontSize);
    if (custom || !wide || !base) return;
    let px = wide > room ? Math.max(12, Math.floor(base * room / wide * 10) / 10) : base;
    /* a slice's share is no larger than the total it takes the place of, unless the total or the ring has changed since */
    if (active === null) restFit.current = { of: restKey, px };
    else if (restFit.current.of === restKey) px = Math.min(px, restFit.current.px);
    if (px < base) el.style.fontSize = `${px}px`;
  };
  const refit = useRef(fit);
  useIsoLayoutEffect(() => { refit.current = fit; fit(); });
  useEffect(() => {   /* a web font that arrives, or a chart shown after being hidden */
    if (!figure.current || typeof ResizeObserver === 'undefined') return;
    let frame = 0;   /* in the next frame: resizing what is observed while it is reported is a "ResizeObserver loop" error */
    const ro = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => refit.current()); });
    ro.observe(figure.current);
    return () => { ro.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  const arc = (a0: number, a1: number) => {
    if (!(a1 > a0)) return '';
    /* a slice too thin for the gap gives up half of itself to it, so that a small share still shows */
    const g = Math.min(gap, (a1 - a0) / 4), s = a0 + g, e = a1 - g;
    const p = (rad: number, a: number) => `${(c + Math.sin(a) * rad).toFixed(2)},${(c - Math.cos(a) * rad).toFixed(2)}`;
    const large = e - s > Math.PI ? 1 : 0;
    if (e - s >= Math.PI * 2 - 0.001) return `M${p(r, 0)}A${r},${r} 0 1 1 ${p(r, Math.PI)}A${r},${r} 0 1 1 ${p(r, 0)}M${p(ri, 0)}A${ri},${ri} 0 1 0 ${p(ri, Math.PI)}A${ri},${ri} 0 1 0 ${p(ri, 0)}Z`;
    return `M${p(r, s)}A${r},${r} 0 ${large} 1 ${p(r, e)}L${p(ri, e)}A${ri},${ri} 0 ${large} 0 ${p(ri, s)}Z`;
  };
  /* which slice is under the pointer, from where it is on the ring — not from the slice paths, which move when one
     lifts: a pointer resting on a slice's inner edge would otherwise be left behind by the lift, drop it, catch it
     again and set it bouncing forever. The band takes the lift and the gaps between slices in. */
  const at = (e: { clientX: number; clientY: number; currentTarget: HTMLElement }) => {
    const p = localPoint(e, e.currentTarget), x = p.x - c, y = p.y - c, dist = Math.hypot(x, y);
    if (dist < ri - 2 || dist > r + 6) return null;
    const a = (Math.atan2(x, -y) + Math.PI * 2) % (Math.PI * 2);
    const i = drawn.current.findIndex((end) => a < end);
    return i < 0 ? null : i;
  };
  /* the active slice lifts outward along its middle */
  const lift = (a0: number, a1: number) => { const m = (a0 + a1) / 2; return `translate(${(Math.sin(m) * 4).toFixed(2)}px, ${(-Math.cos(m) * 4).toFixed(2)}px)`; };
  /* the angles as last drawn: what a pointer is over (React's at rest, the painter's while it moves) */
  const drawn = useRef(ang);
  useIsoLayoutEffect(() => { drawn.current = ang; });
  /* draws the angles into the slices React mounted (one per datum, in order); false when they are not all there */
  const draw = (now: number[]): boolean => {
    const els = svg.current?.querySelectorAll<SVGPathElement>('path.sg-donut__slice');
    if (!els) return true;
    if (els.length !== now.length) return false;
    drawn.current = now;
    els.forEach((el, i) => {
      const a0 = i ? now[i - 1] : 0;
      setAttrs(el, { d: arc(a0, now[i]) });
      if (i === active) el.style.setProperty('--_lift', lift(a0, now[i]));
    });
    return true;
  };
  usePainter(painter, draw, () => [tween.sample()] as [number[]], tween.moving);
  const value = (d: DonutSlice) => (isNum(d.value) ? fmt(d.value) : '—');
  const say = (i: number) => `${data[i].label}: ${value(data[i])} (${pct.format(share(data[i]))})`;
  return (
    <figure ref={figRef} {...rest} className={cx('sg-chart', 'sg-donut', className)} style={style} aria-label={label}>
      <div className="sg-donut__ring" tabIndex={0} role="img" aria-label={sum === 0 ? words.chartEmpty(label) : label} style={{ width: size, height: size }}
        onKeyDown={(e) => { setKbd(true); plotKeys(e, data.length, active, setActive); }} onBlur={() => setActive(null)}
        onPointerMove={(e) => { touch.current = e.pointerType === 'touch'; if (!touch.current) { setKbd(false); setActive(at(e)); } }}
        onPointerLeave={hover(null)} onPointerDown={(e) => { touch.current = e.pointerType === 'touch'; }}
        onClick={(e) => { const i = at(e); if (touch.current && i !== null) tap(i)(); }}>
        <svg ref={svg} width={size} height={size} aria-hidden="true">
          {/* nothing to share out (no data, or every value 0): the ring's empty track, a groove as an empty rail is */}
          {sum === 0 && <circle className="sg-donut__track" cx={c} cy={c} r={r - thickness / 2} fill="none" strokeWidth={thickness} />}
          <g data-rings style={{ transformOrigin: 'center' }}>
            {data.map((d, i) => (
              /* the active slice lifts outward along its middle — a transform, so it moves on a spring instead of jumping */
              /* keyed by place, as the painter moves them: two slices may share a label */
              <path key={i} className={cx('sg-donut__slice', active !== null && active !== i && 'is-aside')} d={arc(i ? ang[i - 1] : 0, ang[i])} data-active={active === i || undefined}
                style={{ fill: d.color ?? COLOR(i), ...(active === i ? { '--_lift': lift(i ? ang[i - 1] : 0, ang[i]) } as CSSProperties : {}) }} />
            ))}
          </g>
        </svg>
        <div className="sg-donut__center" aria-hidden="true">
          <div ref={figure} className={cx('sg-donut__value', custom && 'sg-donut__value--custom')}>{active !== null ? pct.format(share(data[active])) : atRest}</div>
          <div className="sg-donut__label" style={labelRoom < 110 ? { maxWidth: Math.max(24, Math.floor(labelRoom)) } : undefined}>{active !== null ? data[active].label : centerLabel}</div>
        </div>
      </div>
      <ul className="sg-donut__legend">
        {data.map((d, i) => (
          <li key={i} data-active={active === i || undefined} onPointerEnter={hover(i)} onPointerLeave={hover(null)} onPointerDown={(e) => { touch.current = e.pointerType === 'touch'; }} onClick={tap(i)}>
            <span className="sg-chart__swatch" style={{ background: d.color ?? COLOR(i) }} aria-hidden="true" />
            <span className="sg-donut__name">{d.label}</span><span className="sg-donut__num">{value(d)}</span><span className="sg-donut__pct">{pct.format(share(d))}</span>
          </li>
        ))}
      </ul>
      <div className="sg-visually-hidden" aria-live="polite">{kbd && active !== null ? say(active) : ''}</div>
    </figure>
  );
});

/* ------------------------------------------------------------------------------------------------ Sparkline */
export type SparklineProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role'> & {
  /** the points, oldest first; the line spans their range top to bottom and ends in a dot */
  values: readonly number[];
  /** the line's colour */
  tone?: Tone;
  /** a soft fill under the line */
  area?: boolean;
  /** in px; the width follows the container */
  height?: number;
  /** decorative by default (the number next to it carries the meaning); give a label to expose it */
  'aria-label'?: string;
  className?: string; style?: CSSProperties;
};

export const Sparkline = /* @__PURE__ */ forwardRef<HTMLDivElement, SparklineProps>(function Sparkline({ values, tone = 'accent', area = true, height = 32, 'aria-label': label, className, style, ...rest }, ref) {
  const [box, measured] = useWidth<HTMLDivElement>(120);
  const boxRef = useMemo(() => mergeRefs(ref, box), [ref]);
  const width = measured ?? 0;
  const g = useRef<SVGGElement>(null);
  const gid = useStableId('sg-sp');
  /* a value that is not a finite number is a gap, as in a LineChart: the line and the fill break there, and the range
     is the numbers' alone (NaN in a path stops the browser drawing it, and a spring sent to NaN never settles) */
  const last = values.length - 1;
  /* looked for by index, and the values read from a dense copy when there is one: a hole in a sparse array is a gap
     too, and an array's own methods pass over holes */
  let gaps = false;
  for (let i = 0; i <= last && !gaps; i++) gaps = !isNum(values[i]);
  const vals: readonly unknown[] = gaps ? Array.from(values) : values;
  const nums = gaps ? vals.filter(isNum) : values;
  const [lo, hi] = nums.length || !gaps ? extent(nums) : [0, 0], pad = 3;
  /* what moves is how far down its range a value is, in hundredths: another height is then drawn at once (#604 R-165) */
  const down = (v: number) => 100 * (1 - (v - lo) / (hi - lo || 1)), Y = (d: number) => pad + (height - pad * 2) * d / 100;
  /* the pieces of the line, each from its first index to its last: the runs of numbers between the gaps (without a
     gap, the whole line) */
  const runs: [number, number][] = [];
  if (!gaps) runs.push([0, last]);
  else vals.forEach((v, i) => { if (!isNum(v)) return; if (i > 0 && isNum(vals[i - 1])) runs[runs.length - 1][1] = i; else runs.push([i, i]); });
  const painter = useRef<((now: number[]) => boolean | void) | null>(null);
  /* a gap stands on the straight line between its neighbours (unseen while it is a gap, and where a value that fills
     it rises from), so every number that moves is finite */
  /* (the move's key tells a gap from a number that reads the same: '1', a gap, and 1) */
  const tween = useTween((gaps ? bridged(vals, lo) : values).map(down), box, gaps ? vals.map((v) => (isNum(v) ? v : '-')).join(',') : values.join(','), painter);
  const X = (i: number) => pad + (i / Math.max(1, last)) * (width - pad * 2);
  const geom = (ds: number[]) => {
    const pts = ds.map((d, i) => [X(i), Y(d)] as [number, number]);
    const pieces = runs.map(([a, b]) => pathOf(gaps ? pts.slice(a, b + 1) : pts, true));
    /* a number alone between gaps is a dot: a zero-length piece drawn with the line's round caps (the last value has
       the dot the line ends in) */
    const line = runs.map((r, k) => pieces[k] + (r[0] === r[1] && r[1] < last ? 'h0' : '')).join('');
    const fill = runs.map((r, k) => `${pieces[k]}L${X(r[1])},${height}L${X(r[0])},${height}Z`).join('');
    /* the dot: where the line ends, at its last number */
    return { line, fill, end: runs.length ? pts[runs[runs.length - 1][1]] as [number, number] | undefined : undefined };
  };
  const { line, fill, end } = geom(tween.now);
  /* draws a sample of the move into what React mounted (#85) */
  const draw = (now: number[]) => {
    const svg = box.current?.querySelector('svg');
    if (!svg) return true;
    const D = geom(now);
    setAttrs(svg.querySelector('[data-draw]'), { d: D.line });
    setAttrs(svg.querySelector('[data-fade]'), { d: D.fill });
    if (D.end) setAttrs(svg.querySelector('circle'), { cx: D.end[0], cy: D.end[1] });
    return true;
  };
  usePainter(painter, draw, () => [tween.sample()] as [number[]], tween.moving);
  useDrawIn(g, [measured !== null]);
  const color = tone === 'neutral' ? 'var(--sg-label-tertiary)' : tone === 'accent' ? 'var(--sg-accent-on-rail, var(--sg-accent-mark, var(--sg-accent)))' : tone === 'info' ? 'var(--sg-info-text)' : `var(--sg-${tone})`;
  return (
    <div ref={boxRef} {...rest} className={cx('sg-sparkline', className)} style={{ height, color, ...style }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {measured !== null && <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity="0.2" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
        <g ref={g} data-sg-fadein>
          {area && <path data-fade d={fill} fill={`url(#${gid})`} />}
          <path data-draw className="sg-sparkline__line" d={line} pathLength={1} />
        </g>
        {end && <circle cx={end[0]} cy={end[1]} r={2.5} fill="currentColor" />}
      </svg>}
    </div>
  );
});

/* ------------------------------------------------------------------------------------------------ in-cell marks */
export type BarMeterProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'aria-hidden'> & {
  /** the amount the bar shows, between `min` and `max` (clamped) */
  value: number;
  /** the value of a full bar */
  max?: number;
  /** the value of an empty bar */
  min?: number;
  /** the bar's colour */
  tone?: Tone;
  /** the full bar's width in px */
  width?: number;
  className?: string; style?: CSSProperties;
};
/** A short bar for a table cell, next to the number it shows (decorative: the number is the content). */
export const BarMeter = /* @__PURE__ */ forwardRef<HTMLSpanElement, BarMeterProps>(function BarMeter({ value, max = 100, min = 0, tone = 'neutral', width = 40, className, style, ...rest }, ref) {
  const p = rangeShare(value, min, max);
  return (
    <span ref={ref} {...rest} className={cx('sg-barmeter', className)} data-tone={tone} style={{ width, ...style }} aria-hidden="true">
      <span className="sg-barmeter__fill" style={{ width: `${(p * 100).toFixed(2)}%` }} />
    </span>
  );
});

export type IntervalPlotProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'role'> & {
  /** the estimate, drawn as a point */
  value: number;
  /** the interval's lower end (e.g. of a 95% confidence interval) */
  low?: number;
  /** the interval's upper end; the interval is drawn only with both `low` and `high` */
  high?: number;
  /** the axis's lower end */
  min?: number;
  /** the axis's upper end; values beyond the range are drawn at its ends */
  max?: number;
  /** a reference mark (e.g. chance level, a baseline) */
  reference?: number;
  /** the track's width in px */
  width?: number;
  /** the point's and interval's colour */
  tone?: 'accent' | 'neutral';
  'aria-label'?: string;
  className?: string; style?: CSSProperties;
};
/** A point and its interval on a thin track, with an optional reference tick — for estimates in table rows. */
export const IntervalPlot = /* @__PURE__ */ forwardRef<HTMLSpanElement, IntervalPlotProps>(function IntervalPlot({ value, low, high, min = 0, max = 100, reference, width = 160, tone = 'neutral', 'aria-label': label, className, style, ...rest }, ref) {
  const P = (v: number) => `${(rangeShare(v, min, max) * 100).toFixed(2)}%`;
  return (
    <span ref={ref} {...rest} className={cx('sg-interval', className)} data-tone={tone} style={{ width, ...style }} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <span className="sg-interval__track" />
      {reference !== undefined && <span className="sg-interval__ref" style={{ left: P(reference) }} />}
      {low !== undefined && high !== undefined && <span className="sg-interval__range" style={{ left: P(low), width: `calc(${P(high)} - ${P(low)})` }} />}
      <span className="sg-interval__dot" style={{ left: P(value) }} />
    </span>
  );
});
