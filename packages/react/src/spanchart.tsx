/* SpanChart (#416): spans of time on lanes. Each lane is a row (a conversation, each sub-agent it started), each item a
   bar from its start to its end on a shared time axis, so what ran at the same time can be seen and picked.
   - Marks (the study chosen in #416): a bar spans its true times, its start square, its end rounded when done, square
     when stopped, with the failure glyph (#252) when failed, a dotted outline when its state is not known. A running
     bar ends solid and square on the now line, "Running" above it in the caption text (no animation of its own: it
     follows the bar). A span under 8 px is an 8 px capsule centred on its time; one that never ran (skipped) a
     hollow marker at its start, one whose end is not known a diamond there. The chosen bar has the accent outline and a
     lifted fill; keyboard focus is a ring 2 px clear of the mark, concentric with it, while the 24 × 24 px hit area
     stays unseen.
   - Levels (#531): a level means "ran at the same time", so items stack within their lane only when their times
     overlap, each in the first level whose last item ended by its start (spans that touch, one ending as the next
     starts, share a level; an instant, a span of no length, a skipped item or one whose end is not known, touching
     another item counts as at the same time, as its marker would be drawn over the other's end; a running item holds
     its level open). Items however close that did not overlap stay on one level: never a staircase that reads as work
     done at once. A level holding a running bar has a caption line above it, which no focus ring reaches.
   - Neighbours on a level: the moment halfway between one's end and the next one's start is the boundary between them.
     An 8 px capsule stops 1 px short of it (1 px wide at least), so close marks stay apart. Where two hit areas would
     overlap they meet in the gap between the two marks as drawn, never on either mark: halfway, or moved as little as
     keeps both 24 px wide, or as even as the gap allows (marks drawn over each other: halfway, never past either
     one's middle). One left narrower than 24 px grows back towards 24 px on a side it does not
     share, and none is narrower than 1 px (the targets of marks closer than that are pushed apart, up to 1 px off
     their marks' middles), except in a crowd where that is not enough: there each stays about its mark's middle,
     however narrow. Such a target can stay narrower
     than 24 px: the bars' places are the times they show (the design language, §4), and the keys reach every bar.
     Hit areas are shared out the same way among marks passing each other in a move, in any lane.
   - Parts (#527): an item's bar may be divided into parts of other kinds (a model call's wait for its first response),
     each segment filled in its kind's colour, 2 px apart, inside the bar's own outline; the outline, the running end,
     the failure glyph and the choice stay the whole bar's. A boundary is never moved: a part too narrow to read is
     drawn in the item's colour instead (segsOf). The tooltip, the table and the bar's description list the parts.
   - Not actionable: the plot is one tab stop (role img) with the sibling charts' keys. Actionable (`selectable` or
     `onItemActivate`): a group of native buttons with one roving tab stop, arrows within and across lanes.
   - Motion: the first draw grows each bar from its start, lane by lane, then fades in "Running" and the now line; a
     change to the items (other than appending), to the domain or to the hidden kinds moves the axis and every mark on
     one progress, painted from a frame callback (#85), unless the move would paint more than 200 marks' worth each frame
     (a bar with parts counting more; drawn at once then).
     Every mark drawn before or after the move is mounted throughout, hidden while outside the domain (#592), and a move
     to an empty domain keeps the plot until its marks have faded. Hiding or showing a kind that only parts have changes their
     fills on that progress, nothing moving. A change of `now`, items appended or a change of parts alone is drawn at
     once: content arriving, not an answer to the hand.
   - A value axis (#35, `axis="value"`): ranges of numbers in place of times. Its items are read once into the same
     inner items as finished spans (asSpans), so the marks, levels, hit areas, parts, keys and motion are one code; the
     ticks (pickValueTicks), the words and the missing status are its own. A change of axis is drawn at once.
   - A live run's default axis ends past now by steps of a tenth of the run (1, 2 or 5 × 10ⁿ s, from 2 s), so a tick
     of now redraws only the running bars and the lanes they are on until now reaches the end. */
import { forwardRef, memo, startTransition, useCallback, useEffect, useInsertionEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent as ReactFocusEvent, type HTMLAttributes, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { Spring, animate, fade, loop, motionFor, prefersReducedMotion, springTiming, timing, activeIn, deepActive, holdsFocus } from '@satin-glass/core';
import { inDev, useDataWarnings, useDevWarning } from './dev-warning';
import { cx, useClient, useControllable, useIsoLayoutEffect, useStableId } from './utils';
import { useLocaleOf, useMessages } from './messages';
import { COLOR, ChartChrome, localPoint, setAttrs, tickTextW, useHoverEscape, useTipHold, type TickFont } from './chart-kit';
import { formatSpan } from './elapsed';
import { difference, fullFmt, tickFormat } from './chart-format';
import { niceTicks } from './ticks';
import type { ChartSeries } from './charts';
import type { ToolCallStatus } from './toolcall';

/** one row of a SpanChart (its `lanes`): a conversation, a sub-agent, a worker */
export type SpanLane = {
  /** unique among the lanes: what an item's `laneId` names (a later lane with the same id is left out) */
  id: string;
  /** its name at the start of its row, in the tooltip and table, and after each item's label in its accessible name */
  label: string;
};

/** one span of a SpanChart (its `items`): a model call, a tool run, a step */
export type SpanItem = {
  /** unique among the items: keeps focus, selection and its place across changes */
  id: string;
  /** the `id` of the lane it is drawn on; an item whose `laneId` matches no lane is left out of the plot and kept in the
      table */
  laneId: string;
  /** when it started, in Unix epoch milliseconds on the items' clock (as in ToolCall and TaskList) */
  startedAt: number;
  /** when it ended, on the same clock; left out while it runs, or when its end is not known */
  endedAt?: number;
  /** its name: first in its accessible name, the tooltip's title and its row in the table */
  label: string;
  /** the `key` of one of the chart's `kinds`: its colour, and its kind's name in the tooltip and the table */
  kind?: string;
  /** its state: 'running', 'done', 'failed', 'skipped' (never ran), 'stopped' or 'unknown' (default: 'running' without
      `endedAt`, 'done' with it). A running item with an end is read as done; a finished one without an end is drawn
      at its start, its duration unknown */
  status?: ToolCallStatus;
  /** stretches of its time spent on something of another kind (a model call's wait for its first response, a request
      it sent out), each filled in its kind's colour, the rest of the bar keeping the item's; in any order, read by
      start. A part must lie within its item and not overlap another (one left without an end takes the rest of the
      item); a part that does not, has no length, or names a kind that is not among `kinds` or is the item's own is
      left out, with a console warning in development; of parts starting together, the one given first is taken.
      Only a bar has parts (a running one, or a finished one with a length; not a skipped item, nor a finished one
      whose end is not known), and without `kinds` they are left out. Their kinds get keys in the legend. A part too
      narrow to read at the current scale is drawn in the item's colour, so fills may merge or split as the chart is
      zoomed or resized; the tooltip, the table and the bar's description list every part that has begun. Parts
      never change the axis, the levels, the hit areas or the keyboard's order */
  parts?: readonly SpanPart[];
};
/** a part of a SpanChart item's bar (its `parts`) */
export type SpanPart = {
  /** when it started, on the items' clock (epoch ms), at or after its item's start */
  startedAt: number;
  /** when it ended, after its start and no later than its item's end; left out, it runs to the item's end, or to
      `now` while the item runs. On a running item, an end still ahead of `now` shows only the part up to now, read as
      "so far" until now reaches it */
  endedAt?: number;
  /** the `key` of one of the chart's `kinds`, other than its item's own: its colour, and its name in the legend, the
      tooltip and the table */
  kind: string;
};

/** one range of a SpanChart on a value axis (its `items` with `axis="value"`): a price band, the tokens a message
    takes. Its width is `end` minus `start`: for whole things counted inclusively (lines 10 to 12 are three), give the
    number after the last as `end` (13) */
export type SpanValueItem = {
  /** unique among the items: keeps focus, selection and its place across changes */
  id: string;
  /** the `id` of the lane it is drawn on; an item whose `laneId` matches no lane is left out of the plot and kept in the
      table */
  laneId: string;
  /** where it starts, in the app's own unit (negative values too). An item with a start or end that is not a number, is
      past ±1e300, or that ends before it starts is listed in the table, not drawn */
  start: number;
  /** where it ends, at or after its start; if equal to `start`, it is a single point */
  end: number;
  /** its name: first in its accessible name, the tooltip's title and its row in the table */
  label: string;
  /** the `key` of one of the chart's `kinds`: its colour, and its kind's name in the tooltip and the table */
  kind?: string;
  /** stretches of the range that are of another kind, each filled in its kind's colour, the rest of the bar keeping the
      item's; the rules are those of SpanItem's `parts`. A single point has none */
  parts?: readonly SpanValuePart[];
};
/** a part of a SpanValueItem's bar (its `parts`) */
export type SpanValuePart = {
  /** where it starts, at or after its item's start */
  start: number;
  /** where it ends: greater than its start, and at most its item's end */
  end: number;
  /** the `key` of one of the chart's `kinds`, other than its item's own: its colour, and its name in the legend, the
      tooltip and the table */
  kind: string;
};

/* what both axes take */
type SpanChartShared = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the rows, in order, each named by its `label` */
  lanes: readonly SpanLane[];
  /** the stretch the axis shows, [from, to]: epoch ms on a time axis, the items' unit on a value axis. Default: from the
      lowest start to the highest end, or to `now` on a time axis when that is later; when these are the same, one second
      or one unit wide. During a live run a time axis extends in steps; the Now line shows the current time. Items
      crossing the domain are cut at its edges; items wholly outside it are neither drawn nor reached by the keyboard, but still
      appear in the table. Ignored unless finite and increasing (and, on a value axis, within ±1e300) */
  domain?: readonly [number, number];
  /** what the items' and their parts' `kind`s are: each `key` with its `label` (legend, tooltip, table) and `color`
      (default: the chart palette in this order). Without kinds every bar takes the first chart colour and parts are
      left out */
  kinds?: readonly ChartSeries[];
  /** keys above the plot that hide and show kinds (with two or more kinds among the items and their parts). Hiding an
      item's kind takes its whole bar out; hiding a part's kind draws those parts in their item's colour (the tooltip
      and the table keep them). One of the items' own kinds always stays shown */
  legend?: boolean;
  /** the bars become buttons, and a click, Enter or Space on one chooses it */
  selectable?: boolean;
  /** the chosen item's id (controlled); null for none. Given without `selectable`, it marks the item while the plot
      stays non-interactive (a single image, not buttons) */
  selected?: string | null;
  /** the item chosen at first, uncontrolled (default: none) */
  defaultSelected?: string | null;
  /** the lane names' column: a length in px, or any CSS width (default: the longest name, up to 30% of the chart; a
      longer one ends in an ellipsis and is read in full in the tooltip, the table and each item's accessible name) */
  laneWidth?: number | string;
  /** past this height the lanes scroll under a sticky axis (px, or any CSS length; default: no limit) */
  maxHeight?: number | string;
  /** BCP 47 locale for the times, the numbers and the words the chart writes (default: the ThemeProvider's `locale`, else
      'en-US') */
  locale?: string;
  'aria-label': string;
  /** a note under the chart (source, what it shows), its figcaption */
  caption?: ReactNode;
  className?: string; style?: CSSProperties;
};
/** a SpanChart's options on a time axis (the default); on a value axis they are SpanValueChartProps */
export type SpanChartProps = SpanChartShared & {
  /** what the axis measures: 'time' (default), `items` being SpanItems with `startedAt` and `endedAt`; 'value', `items`
      being SpanValueItems with a numeric `start` and `end` */
  axis?: 'time';
  /** the bars, each on the lane its `laneId` names: SpanItems on a time axis, SpanValueItems with `axis="value"` */
  items: readonly SpanItem[];
  /** the current time on the items' clock (epoch ms): a running item's bar ends here and the axis reaches it. A live app
      passes it from its own timer, already on the items' clock (`Date.now() + clockOffset`); the chart keeps no clock.
      Default: the latest start or end among the items, so the server and the browser draw the same */
  now?: number;
  /** 'elapsed' (default): times read from the domain's start ("0s", "1.5s"); 'clock': times of day */
  time?: 'elapsed' | 'clock';
  /** with `time="clock"`, the IANA time zone to write times in (default: the device's; the server's table then leaves
      them out until the page is hydrated, so the two match; a zone the browser does not know is read as left out) */
  timeZone?: string;
  /** writes the ticks and every start and end (given the epoch ms), in place of the elapsed or clock times; durations
      keep the agent components' words ("380 ms", "1.2 sec") */
  timeFormat?: (t: number) => string;
  /** called when the choice changes (a click, Enter or Space on another bar), never on a focus move; `item` is the one
      given in `items` */
  onSelectedChange?: (id: string, item: SpanItem) => void;
  /** called on every click, Enter or Space on a bar, the chosen one included (to open an item's details again), with the
      item given in `items`. When given, the bars become buttons even without `selectable` */
  onItemActivate?: (item: SpanItem) => void;
};
/** a SpanChart's options on a value axis (`axis="value"`): ranges of numbers, with no status, no `now` and no times */
export type SpanValueChartProps = SpanChartShared & {
  /** what the axis measures: 'time' (default), `items` being SpanItems with `startedAt` and `endedAt`; 'value', `items`
      being SpanValueItems with a numeric `start` and `end` */
  axis: 'value';
  /** the bars, each on the lane its `laneId` names: SpanItems on a time axis, SpanValueItems with `axis="value"` */
  items: readonly SpanValueItem[];
  /** writes every number: the ticks, and each start, end and width. It must write the same on the server and in
      the browser.
      Default: the locale's numbers, the ticks compact from 10,000 and the rest in full */
  valueFormat?: (v: number) => string;
  /** called when the choice changes (a click, Enter or Space on another bar), never on a focus move; `item` is the one
      given in `items` */
  onSelectedChange?: (id: string, item: SpanValueItem) => void;
  /** called on every click, Enter or Space on a bar, the chosen one included (to open an item's details again), with the
      item given in `items`. When given, the bars become buttons even without `selectable` */
  onItemActivate?: (item: SpanValueItem) => void;
};
/* both, as the component reads them */
type AnySpanProps = SpanChartShared & Pick<SpanChartProps, 'now' | 'time' | 'timeZone' | 'timeFormat'> & Pick<SpanValueChartProps, 'valueFormat'> & {
  axis?: 'time' | 'value';
  items: readonly SpanItem[] | readonly SpanValueItem[];
  onSelectedChange?: (id: string, item: never) => void;
  onItemActivate?: (item: never) => void;
};

/* ---- measurements (the study chosen in #416) */
const LEVEL = 24;      /* a level: the hit area's least height and width */
const BAR = 14;        /* a bar's thickness, 5 px in from its level's edges */
const BAR_IN = (LEVEL - BAR) / 2;
const MIN = 8;         /* narrower than this, a span is an 8 px capsule */
const CAP = 16;        /* the caption line over a level holding a running bar (the caption text role, 12 on 16) */
const GAP = 4;         /* the caption's line ends 4 px above the bar, its text 4 px before (or past) the now line */
const RING_K = 3;      /* the focus ring's centre line, from the mark: --sg-focus-offset and half --sg-focus-width (it
                          reaches 4 px past the mark, within the 5 px between a bar and its hit area's edge) */
const GLYPH = 16;      /* the failure glyph's disc, centred on the end */
const R_END = 6;       /* --sg-radius-xs: a done bar's rounded end, at most 40 % of its length */
const PAD = 4;         /* above and below a lane's levels */
const AXIS_H = 22;     /* the ticks over the plot */
const FOOT_H = 20;     /* "Now" under it */
const INSET = 4;       /* "Now" is kept this far inside the plot's edges */
const SEP = 2;         /* between neighbouring capsules on a level, about the moment halfway between them */
const THIN = 1;        /* the least width of a capsule pressed between neighbours (closer than that, marks a pixel
                          apart cannot be drawn apart) */
/* a hit area's top on the bars' 0.01 px grid, a half rounded up whatever its binary error, so tops a level apart stay a
   level apart */
const onGrid = (y: number) => Math.round(y * 100 + 1e-6) / 100;

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/* the largest number a value axis takes: any two of them have a finite difference */
const VALUE_MAX = 1e300;
const usable = (v: unknown): v is number => finite(v) && Math.abs(v) <= VALUE_MAX;
/** a value axis's items as the chart's inner ones: finished spans (a missing end is a bad one, never a running item) */
const asSpans = (items: readonly SpanValueItem[]): readonly SpanItem[] => items.map((v) => ({
  id: v.id, laneId: v.laneId, label: v.label, kind: v.kind, status: 'done', startedAt: usable(v.start) ? v.start : NaN, endedAt: usable(v.end) ? v.end : NaN,
  parts: v.parts?.map((p) => (p && typeof p === 'object' ? { startedAt: p.start, endedAt: usable(p.end) ? p.end : NaN, kind: p.kind } : p)),
}));
/** a live run's headroom step: the largest of 1, 2 or 5 × 10ⁿ seconds within a tenth of the time it has run; in use from
    2 s (a run of 20 s), so a short one keeps its exact end */
function headroomStep(elapsed: number): number {
  const x = elapsed / 10 / 1000;
  if (!(x > 0)) return 0;
  const p = 10 ** Math.floor(Math.log10(x) + 1e-9);
  for (const m of [5, 2, 1]) if (m * p <= x * (1 + 1e-9)) return m * p * 1000;
  return p * 1000;
}
const HEADROOM_MIN = 2000;
/* the most marks a move paints frame by frame, counting those drawn before and after once each: at CPU ×4, 200 keep
   95 % of a zoom's or a hiding's frames within 16.7 ms, 300 do not (#416); more are drawn at once */
const MOVE_MAX = 200;
/* what a mark costs a move's frame, in thirds of a plain bar (whole numbers, so the sum is the same in any order): a bar
   with parts paints its clip and the segment nodes reserved for it (2 × parts + 1) as well, each reserved segment node
   counted as a third of a bar. At CPU ×4, 100 bars of one part (2 bars each) and 75 of two (2.67 each) keep frames over 18 ms under 5 % of a zoom's
   (p95 16.8 ms, one frame at 60 Hz); 120 and 90 do not (#527) */
const reserveOf = (n: number) => (n > 0 ? 2 * n + 1 : 0);
const markCost3 = (p: Pos) => 3 + reserveOf(p.pn ?? p.e.parts?.length ?? 0);
/** a move's cost, in thirds: every mark drawn before and after it, each once, at the larger of its two reservations
    (one arriving mid-move included, in `a`) */
function cost3(a: Map<string, Pos>, b: Map<string, Pos>): number {
  let c = 0;
  for (const [id, p] of b) { const f = a.get(id); c += f ? Math.max(markCost3(f), markCost3(p)) : markCost3(p); }
  for (const [id, p] of a) if (!b.has(id)) c += markCost3(p);
  return c;
}

/* ---- words for times */
const nfs = new Map<string, Intl.NumberFormat>();
function unitNf(locale: string, unit: string, display: 'narrow' | 'long', digits: number) {
  const k = `${locale}|${unit}|${display}|${digits}`;
  let f = nfs.get(k);
  if (!f) { f = new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: display, maximumFractionDigits: digits }); if (nfs.size >= 256) nfs.clear(); nfs.set(k, f); }
  return f;
}
/** a time from the origin: seconds to `digits` decimals under a minute ("1.85 seconds", "0s"), then hours, minutes and
    seconds ("1m 30s"); before the origin with a minus sign */
function offsetText(ms: number, locale: string, display: 'narrow' | 'long', digits: number): string {
  const q = 10 ** (3 - digits);
  let v = Math.round(Math.abs(ms) / q) * q;
  const sign = ms < 0 && v > 0 ? '−' : '';
  if (v < 60000) return sign + unitNf(locale, 'second', display, digits).format(v / 1000);
  const h = Math.floor(v / 3600000); v -= h * 3600000;
  const m = Math.floor(v / 60000); v -= m * 60000;
  const parts: string[] = [];
  if (h) parts.push(unitNf(locale, 'hour', display, 0).format(h));
  if (m) parts.push(unitNf(locale, 'minute', display, 0).format(m));
  if (v) parts.push(unitNf(locale, 'second', display, digits).format(v / 1000));
  return sign + parts.join(' ');
}
/* the decimals a start or end is read with: hundredths under ten seconds, tenths under a minute, then whole seconds */
const readDigits = (ms: number) => (Math.abs(ms) < 10000 ? 2 : Math.abs(ms) < 60000 ? 1 : 0);
const dtfs = new Map<string, Intl.DateTimeFormat | null>();
/** a time of day in the locale, with seconds (and `frac` digits of them) or without; null for a zone Intl does not know */
function clockFmt(locale: string, zone: string | undefined, sec: boolean, frac: number): Intl.DateTimeFormat | null {
  const k = `${locale}|${zone ?? ''}|${sec}|${frac}`;
  if (dtfs.has(k)) return dtfs.get(k)!;
  let f: Intl.DateTimeFormat | null;
  try {
    f = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', ...(sec ? { second: '2-digit' } : {}), ...(frac ? { fractionalSecondDigits: frac as 1 | 2 | 3 } : {}), ...(zone ? { timeZone: zone } : {}) });
  } catch { f = null; }
  if (dtfs.size >= 256) dtfs.clear();   /* locales and zones can come from requests (as nf's, chart-format.ts) */
  dtfs.set(k, f);
  return f;
}

/** `t` as f writes it; an em dash for a number that is no date (past the year 275760), on which f would throw */
const clockOf = (f: Intl.DateTimeFormat | null, t: number) => (!f ? '' : Math.abs(t) <= 8.64e15 ? f.format(t) : '—');

/* ---- the items, read once per change of them (not of `now`) */
type Form = 'span' | 'open' | 'unknown' | 'skip';
type Entry = {
  item: SpanItem; i: number;
  /** its lane's index; -1 on no known lane */
  lane: number;
  status: ToolCallStatus;
  /** its end when it has a usable one */
  end: number | undefined;
  /** how it is drawn: a span with its end, an open (running) one, a diamond at its start (end unknown), a hollow
      marker there (never ran); null when it is not drawn */
  form: Form | null;
  color: string; kind: ChartSeries | undefined;
  /** its accepted parts (readParts), in order of start; undefined when it has none */
  parts: Part[] | undefined;
  /** what its parts are (times, kinds, names and colours): what their drawing and words are kept by; '' with none */
  pk: string;
  /** what it is (sigOf): what its drawing is cached by, and its words with its label and its kind's name */
  sig: string;
};
/** the lanes, each id once (a later lane with an id already given is left out), and the problems with them */
function readLanes(lanesIn: readonly SpanLane[]) {
  const seen = new Set<string>(), lanes: SpanLane[] = [], problems: string[] = [];
  for (const l of lanesIn) {
    if (seen.has(l.id)) { inDev(() => problems.push(`lane "${l.id}" is given twice: the later one is left out`)); continue; }
    seen.add(l.id); lanes.push(l);
  }
  return { lanes, problems };
}
function readItems(lanes: readonly SpanLane[], items: readonly SpanItem[], kinds: readonly ChartSeries[], valued: boolean) {
  const problems: string[] = [];
  const laneIx = new Map(lanes.map((l, i) => [l.id, i]));
  const kindIx = new Map(kinds.map((k, i) => [k.key, i]));
  const seen = new Set<string>(), byId = new Map<string, Entry>();
  const entries = items.map((item, i): Entry => {
    const s = item.startedAt, e0 = item.endedAt;
    const ok = finite(s) && (e0 === undefined || (finite(e0) && e0 >= s));
    const lane = laneIx.get(item.laneId) ?? -1;
    let status: ToolCallStatus = item.status ?? (e0 === undefined ? 'running' : 'done');
    if (status === 'running' && e0 !== undefined) { inDev(() => problems.push(`item "${item.id}" is running and has an end: it is read as done`)); status = 'done'; }
    const dup = seen.has(item.id);
    seen.add(item.id);
    if (!ok || lane < 0 || dup) inDev(() => {
      if (!ok) problems.push(`item "${item.id}" has a start or end that is not ${valued ? 'a number within ±1e300' : 'a time'}, or ends before it starts: it is listed in the table, not drawn`);
      else if (lane < 0) problems.push(`item "${item.id}" is on lane "${item.laneId}", which is not among the lanes: it is listed in the table, not drawn`);
      if (dup) problems.push(`item id "${item.id}" is given twice: the later one is listed in the table, not drawn`);
    });
    const form: Form | null = !ok || lane < 0 || dup ? null : status === 'skipped' ? 'skip' : status === 'running' ? 'open' : e0 === undefined ? 'unknown' : 'span';
    const ki = item.kind === undefined ? undefined : kindIx.get(item.kind);
    const color = ki === undefined ? COLOR(0) : kinds[ki].color ?? COLOR(ki);
    /* a bar has parts: a running one, or one with a length */
    const parts = form === 'open' || (form === 'span' && e0! > s) ? readParts(item, form === 'span' ? e0 : undefined, kinds, kindIx, problems, valued) : undefined;
    const pk = parts ? JSON.stringify(parts.map((p) => [p.startedAt, p.endedAt ?? null, p.kind.key, p.kind.label, p.color])) : '';
    const en: Entry = { item, i, lane, status, end: ok ? e0 : undefined, form, color, kind: ki === undefined ? undefined : kinds[ki], parts, pk, sig: sigOf(item) };
    if (!dup) byId.set(item.id, en);
    return en;
  });
  return { entries, byId, problems };
}
/* what an item is, to tell a change from items appended: a list whose old part is the same is an append. Its parts are
   not in it: a part arriving (a first response) is content arriving, drawn at once (the drawing and the words are kept
   by `pk`) */
const sigOf = (it: SpanItem) => `${it.id}\u0000${it.laneId}\u0000${it.startedAt}\u0000${it.endedAt}\u0000${it.status}\u0000${it.kind}`;

/* ---- parts (#527): stretches of an item's time of another kind, drawn as segments of its bar */
type Part = { startedAt: number; endedAt: number | undefined; kind: ChartSeries; color: string; i: number };
/** an item's parts as the chart takes them, read once per change of the items (never of `now`, the scale or the hidden
    kinds, so a part is never let in by hiding another): each with a time, a length and a kind of `kinds` other than
    the item's own, within the item (`end`: its end; undefined while it runs); in order of start (the order given for
    equal starts), half-open, so parts may touch; a part overlapping one taken is left out whole, and one without an
    end takes the rest of the item, so it must come last. Undefined when none is taken */
function readParts(item: SpanItem, end: number | undefined, kinds: readonly ChartSeries[], kindIx: Map<string, number>, problems: string[], valued: boolean): Part[] | undefined {
  const list = item.parts;
  if (!list || list.length === 0) return undefined;
  if (kinds.length === 0) return undefined;
  const s0 = item.startedAt, ok: Part[] = [];
  list.forEach((p, i) => {
    if (!p || typeof p !== 'object') return inDev(() => problems.push(`item "${item.id}": part ${i} is not a part: it is left out`));
    const a = p.startedAt, b = p.endedAt;
    if (!finite(a) || (b !== undefined && !finite(b))) return inDev(() => problems.push(`item "${item.id}": part ${i} has a start or end that is not ${valued ? 'a number within ±1e300' : 'a time'}: it is left out`));
    if (b !== undefined && b < a) return inDev(() => problems.push(`item "${item.id}": part ${i} ends before it starts: it is left out`));
    if (b === a) return inDev(() => problems.push(`item "${item.id}": part ${i} has no length: it is left out`));
    if (a < s0) return inDev(() => problems.push(`item "${item.id}": part ${i} starts before its item's start: it is left out`));
    if (end !== undefined && b !== undefined && b > end) return inDev(() => problems.push(`item "${item.id}": part ${i} ends after its item's end: it is left out`));
    if (end !== undefined && a >= end) return inDev(() => problems.push(`item "${item.id}": part ${i} starts at or after its item's end: it is left out`));
    const ki = kindIx.get(p.kind);
    if (ki === undefined) return inDev(() => problems.push(`item "${item.id}": part ${i} is of kind "${p.kind}", which is not among the kinds: it is left out`));
    if (p.kind === item.kind) return inDev(() => problems.push(`item "${item.id}": part ${i} is of its item's own kind: it is left out`));
    ok.push({ startedAt: a, endedAt: b, kind: kinds[ki], color: kinds[ki].color ?? COLOR(ki), i });
  });
  ok.sort((x, y) => x.startedAt - y.startedAt || x.i - y.i);
  const out: Part[] = [];
  let reach = -Infinity;
  for (const p of ok) {
    if (p.startedAt < reach) { inDev(() => problems.push(`item "${item.id}": part ${p.i} overlaps an earlier part: it is left out`)); continue; }
    out.push(p);
    reach = p.endedAt ?? Infinity;
  }
  return out.length ? out : undefined;
}
/** an item's parts as far as they have run at `now`: each from its start to its end, or the item's; a running item's
    never past now, a part not yet begun left out. `soFar`: a running item's part that has not reached its end */
function partsNow(e: Entry, now: number): { p: Part; t0: number; t1: number; soFar: boolean }[] {
  if (!e.parts) return [];
  const open = e.form === 'open', out: { p: Part; t0: number; t1: number; soFar: boolean }[] = [];
  for (const p of e.parts) {
    const t1 = open ? Math.min(p.endedAt ?? now, now) : p.endedAt ?? e.end!;
    if (t1 > p.startedAt) out.push({ p, t0: p.startedAt, t1, soFar: open && (p.endedAt === undefined || p.endedAt > now) });
  }
  return out;
}

/* a bar's segments, in px from its start edge (mirrored right to left when drawn). Each boundary stays at its true time:
   a capsule (a span under 8 px) is never split; a part narrower than 8 px at the scale (SEG_MIN) is drawn in the
   item's colour; where a stretch of the item's own colour is narrower than 8 px, the split beside it is
   given up (between two parts, the narrower one's; on a tie, the later one's) until every stretch left is 8 px or
   wider. Nothing is widened or given to a neighbour. These are decided on the true times (a running end is drawn on
   the now line's whole pixel only after), with a tolerance for the binary error of the scale. A part covering the
   whole bar fills it; segments that meet are 2 px apart (SEG_GAP, the stacked bar chart's gap), centred on the
   boundary. `vis`: how far each kind is shown (1 shown, 0 hidden: its parts are the item's colour, with no gap),
   between the two while a move hides or shows one: the split is worked out with those kinds shown and hidden, and
   each part kept in either is drawn mixed between its colour and the item's, its gaps narrowed, as the move goes */
const SEG_MIN = MIN, SEG_GAP = 2, EPS = 1e-6;
type Seg = { x0: number; x1: number; color: string };
type Span = { x0: number; x1: number; p: Part };
/** which of the parts (in px, in order, none overlapping) keep a split of their own: none narrower than SEG_MIN, and no
    stretch of the item's colour between or beside them narrower than SEG_MIN */
function keptParts(list: Span[], X0: number, X1: number): Set<Span> {
  type Run = { x0: number; x1: number; q: Span | null };
  let runs: Run[] = [];
  const own = (x0: number, x1: number) => { const l = runs[runs.length - 1]; if (l && !l.q) l.x1 = x1; else runs.push({ x0, x1, q: null }); };
  let cur = X0;
  for (const q of list) {
    if (q.x0 - cur > EPS) own(cur, q.x0);
    if (q.x1 - q.x0 < SEG_MIN - EPS) own(q.x0, q.x1); else runs.push({ ...q, q });
    cur = q.x1;
  }
  if (X1 - cur > EPS) own(cur, X1);
  for (;;) {
    const j = runs.length > 1 ? runs.findIndex((r) => !r.q && r.x1 - r.x0 < SEG_MIN - EPS) : -1;
    if (j < 0) break;
    const L = runs[j - 1], R = runs[j + 1];
    const v = !L ? R : !R ? L : L.x1 - L.x0 < R.x1 - R.x0 - EPS ? L : R;
    v.q = null;
    const merged: Run[] = [];
    for (const r of runs) { const l = merged[merged.length - 1]; if (l && !l.q && !r.q) l.x1 = r.x1; else merged.push(r); }
    runs = merged;
  }
  return new Set(runs.flatMap((r) => (r.q ? [r.q] : [])));
}
function segsOf(e: Entry, s: Shape, t0: number, t1: number, now: number, U: (t: number) => number, W: number, vis: (key: string) => number): Seg[] | null {
  if (!e.parts || (e.form !== 'span' && e.form !== 'open') || s.r0 > 0) return null;
  /* the bar as its times give it (a running end unrounded), and as drawn */
  const X0 = s.x0, X1 = Math.min(W, U(t1)), D1 = s.x1;
  const all: (Span & { k: number })[] = [];
  for (const q of partsNow(e, now)) {
    const k = vis(q.p.kind.key);
    if (k <= 0) continue;
    const a = q.t0 <= t0 ? X0 : Math.min(X1, Math.max(X0, U(q.t0))), b = q.t1 >= t1 ? X1 : Math.min(X1, Math.max(X0, U(q.t1)));
    if (b - a > EPS) all.push({ x0: a, x1: b, p: q.p, k });
  }
  if (!all.length) return null;
  /* the split with the kinds being hidden or shown in a move counted as shown, and as hidden */
  const shown = keptParts(all, X0, X1), fading = all.some((q) => q.k < 1);
  const hidden = fading ? keptParts(all.filter((q) => q.k >= 1), X0, X1) : shown;
  const ks = all.filter((q) => q.k < 1).map((q) => q.k), v = ks.length ? ks.reduce((x, y) => x + y, 0) / ks.length : 1;
  /* how far each part shows: one being hidden or shown by its kind; one kept only with them shown, or only without */
  const runs = all.flatMap((q) => {
    const S = shown.has(q), H = hidden.has(q);
    const w = q.k < 1 ? (S ? q.k : 0) : S && H ? 1 : S ? v : H ? 1 - v : 0;
    return w > 0 ? [{ x0: q.x0, x1: q.x1, color: w >= 1 ? q.p.color : `color-mix(in oklch, ${q.p.color} ${+(w * 100).toFixed(1)}%, ${e.color})`, w }] : [];
  });
  if (!runs.length) return null;
  if (runs.length === 1 && runs[0].x0 - X0 <= EPS && X1 - runs[0].x1 <= EPS) return [{ x0: X0, x1: D1, color: runs[0].color }];
  /* the item's own colour between, and each boundary's gap: 2 px, narrowed as a part beside it fades */
  const out: (Seg & { w: number })[] = [];
  let cur = X0;
  for (const r of runs) { if (r.x0 - cur > EPS) out.push({ x0: cur, x1: r.x0, color: e.color, w: 0 }); out.push(r); cur = r.x1; }
  if (X1 - cur > EPS) out.push({ x0: cur, x1: X1, color: e.color, w: 0 });
  const gap = (l: { w: number }, r: { w: number }) => SEG_GAP * (1 - (1 - l.w) * (1 - r.w));
  out[out.length - 1].x1 = D1;
  return out.map((r, j) => ({ x0: j > 0 ? r.x0 + gap(out[j - 1], r) / 2 : r.x0, x1: j < out.length - 1 ? r.x1 - gap(r, out[j + 1]) / 2 : r.x1, color: r.color }));
}

/* ---- the geometry of a mark, along the time axis from its start edge (mirrored right to left when drawn) */
type Shape = { x0: number; x1: number; r0: number; r1: number; glyph: number | null; e0: number; e1: number; cut: boolean };
/** a mark's extent at the scale U on a plot W px wide, null when none of it shows. t1 is its end as drawn (a running
    one's: now). `lo` and `hi`: the boundaries with its neighbours on its level, as times (the moments halfway between),
    which a capsule stops short of */
function shapeOf(e: Entry, t0: number, t1: number, U: (t: number) => number, W: number, d0: number, d1: number, lo?: number, hi?: number): Shape | null {
  const a = U(t0);
  const L = lo === undefined ? -Infinity : U(lo) + SEP / 2, R = hi === undefined ? Infinity : U(hi) - SEP / 2;
  if (e.form === 'skip' || e.form === 'unknown') {
    /* shown when its time is in the domain (not when only its marker's edge reaches in) */
    const h = e.form === 'skip' ? 6 : 7;
    if (t0 < d0 || t0 > d1 || a < -0.01 || a > W + 0.01) return null;
    return { x0: a, x1: a, r0: 0, r1: 0, glyph: null, e0: a - h, e1: a + h, cut: false };
  }
  let b = U(t1);
  if (b < 0 || a > W) return null;
  /* one that only touches the domain's edge has no width in it: no mark, nor a target with nothing under it (an instant
     there is in it); read from the values, as a start just inside can round onto the edge's pixel */
  if ((e.form === 'span' || e.form === 'open') && t1 > t0 && (t1 <= d0 || t0 >= d1)) return null;
  if (e.form === 'open') {
    /* the running end on the now line's pixel (the line is drawn on the next one) */
    const cut = b > W;
    b = cut ? W : Math.round(b);
    if (b - a < MIN) { const x0 = Math.min(b - THIN, Math.max(b - MIN, L)); return { x0, x1: b, r0: MIN / 2, r1: 0, glyph: null, e0: x0, e1: b, cut }; }
    return { x0: Math.max(0, a), x1: b, r0: 0, r1: 0, glyph: null, e0: Math.max(0, a), e1: b, cut };
  }
  const failed = e.status === 'failed', round = e.status === 'done' || e.status === 'unknown';
  if (b - a < MIN) {
    const c = (a + b) / 2;
    if (c < -MIN / 2 || c > W + MIN / 2) return null;
    /* 8 px about its time, short of the boundaries with its neighbours; pressed narrower than 1 px, 1 px about the
       middle of the room it has */
    let x0 = Math.max(c - MIN / 2, L), x1 = Math.min(c + MIN / 2, R);
    if (x1 - x0 < THIN) { const m = (x0 + x1) / 2; x0 = m - THIN / 2; x1 = m + THIN / 2; }
    /* a failed one's glyph, centred on its end, reaches past a narrowed capsule's start */
    return { x0, x1, r0: MIN / 2, r1: round ? MIN / 2 : 0, glyph: failed ? x1 : null, e0: failed ? Math.min(x0, x1 - GLYPH / 2) : x0, e1: failed ? x1 + GLYPH / 2 : x1, cut: false };
  }
  /* (one with less than a pixel of it inside the domain still shows 1 px, over its target) */
  const cut = b > W, x0 = Math.min(W - THIN, Math.max(0, a)), x1 = Math.max(x0 + THIN, Math.min(W, b));
  const glyph = failed && !cut ? x1 : null;
  return { x0, x1, r0: 0, r1: round && !cut ? Math.min(R_END, 0.4 * (x1 - x0)) : 0, glyph, e0: x0, e1: glyph === null ? x1 : x1 + GLYPH / 2, cut };
}
/** the hit area along the axis: the mark's extent, 24 px at least (centred on the mark), kept inside the plot */
function hitOf(s: Shape, W: number): [number, number] {
  let a = s.e0, b = s.e1;
  if (b - a < LEVEL) { const c = (a + b) / 2; a = c - LEVEL / 2; b = c + LEVEL / 2; }
  if (a < 0) { b -= a; a = 0; }
  if (b > W) { a = Math.max(0, a - (b - W)); b = W; }
  return [a, b];
}
/** a bar with its own radius at the start corners and at the end corners */
function barPath(x0: number, x1: number, y: number, h: number, r0: number, r1: number) {
  const w = Math.max(0, x1 - x0), f = (n: number) => +n.toFixed(2);
  r0 = Math.max(0, Math.min(r0, w / 2, h / 2)); r1 = Math.max(0, Math.min(r1, w / 2, h / 2));
  return `M${f(x0 + r0)},${f(y)}H${f(x1 - r1)}` + (r1 ? `A${f(r1)},${f(r1)} 0 0 1 ${f(x1)},${f(y + r1)}` : '') + `V${f(y + h - r1)}` + (r1 ? `A${f(r1)},${f(r1)} 0 0 1 ${f(x1 - r1)},${f(y + h)}` : '')
    + `H${f(x0 + r0)}` + (r0 ? `A${f(r0)},${f(r0)} 0 0 1 ${f(x0)},${f(y + h - r0)}` : '') + `V${f(y + r0)}` + (r0 ? `A${f(r0)},${f(r0)} 0 0 1 ${f(x0 + r0)},${f(y)}` : '') + 'Z';
}
/** a mark's body (and, chosen, its outline 1.5 px clear of it, concentric) */
function bodyPath(e: Entry, s: Shape, y: number): string {
  const cy = y + BAR / 2, c = s.x0;
  if (e.form === 'skip') return `M${c - 5},${cy}a5,5 0 1,0 10,0a5,5 0 1,0 -10,0Z`;
  if (e.form === 'unknown') return `M${c},${cy - 6.5}L${c + 6.5},${cy}L${c},${cy + 6.5}L${c - 6.5},${cy}Z`;
  /* the dotted outline drawn inside the bar's edge */
  if (e.status === 'unknown') return barPath(s.x0 + 0.75, s.x1 - 0.75, y + 0.75, BAR - 1.5, s.r0, s.r1);
  return barPath(s.x0, s.x1, y, BAR, s.r0, s.r1);
}
function ringPath(e: Entry, s: Shape, y: number, k: number): string {
  const cy = y + BAR / 2;
  if (e.form === 'skip' || e.form === 'unknown') { const r = (e.form === 'skip' ? 6 : 6.5) + k; return `M${s.x0 - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`; }
  /* a failed bar's ring goes round its glyph's disc too */
  const x1 = s.glyph !== null ? s.glyph + GLYPH / 2 : s.x1, r1 = s.glyph !== null ? GLYPH / 2 + k : s.r1 ? s.r1 + k : 0;
  /* a capsule narrower than the glyph: round the disc on both sides */
  const x0 = s.glyph !== null ? Math.min(s.x0, s.glyph - GLYPH / 2) : s.x0, r0 = s.glyph !== null && x0 < s.x0 ? GLYPH / 2 + k : s.r0 ? s.r0 + k : 0;
  return barPath(x0 - k, x1 + k, y - k, BAR + 2 * k, r0, r1);
}
const chosenPath = (e: Entry, s: Shape, y: number) => ringPath(e, s, y, 2.5);
/** the keyboard ring: 2 px wide, 2 px clear of the mark, concentric with it */
const focusPath = (e: Entry, s: Shape, y: number) => ringPath(e, s, y, RING_K);

/* ---- the layout a target is drawn at, and what a move draws between two of them */
/* `gone`: leaving in a move (no button: it takes no share of the hit areas) */
/* `pn`: in a move, the most parts the mark has had in it (its old entry's or its new one's), what its segment nodes are
   reserved for */
type Pos = { e: Entry; t0: number; t1: number; top: number; bar: number; op: number; gone?: boolean; pn?: number };
const partsN = (p: Pos) => Math.max(p.pn ?? 0, p.e.parts?.length ?? 0);
type LanePos = { top: number; h: number; bar: number };
type Tick = { t: number; label: string; o: number };
/* `vis`: how far each kind among the parts is shown (1, or left out: shown; 0: hidden), between the two in a move */
type Snap = { d0: number; d1: number; h: number; marks: Map<string, Pos>; lanes: LanePos[]; ticks: Tick[]; vis: Map<string, number>; byLane?: Pos[][] };
const mixN = (a: number, b: number, p: number) => a + (b - a) * p;
/** what a move shows at progress p from a to b: marks in both move, new ones fade in where they go, gone ones fade out
    where they were; the ticks a leaves fade out as b's fade in; the height is the larger, until the move ends */
function mix(a: Snap, b: Snap, p: number): Snap {
  if (p >= 1) return b;
  const marks = new Map<string, Pos>();
  for (const [id, q] of b.marks) {
    const f = a.marks.get(id) ?? { ...q, op: 0 };
    marks.set(id, { e: q.e, t0: mixN(f.t0, q.t0, p), t1: mixN(f.t1, q.t1, p), top: mixN(f.top, q.top, p), bar: mixN(f.bar, q.bar, p), op: mixN(f.op, q.op, p), pn: Math.max(partsN(f), partsN(q)) });
  }
  for (const [id, f] of a.marks) if (!b.marks.has(id)) marks.set(id, { ...f, op: f.op * (1 - p), gone: true });
  const lanes = b.lanes.map((l, i) => { const f = a.lanes[i] ?? l; return { top: mixN(f.top, l.top, p), h: mixN(f.h, l.h, p), bar: mixN(f.bar, l.bar, p) }; });
  const had = new Map(a.ticks.map((t) => [t.t, t]));
  const ticks: Tick[] = b.ticks.map((t) => ({ ...t, o: had.has(t.t) ? 1 : p }));
  for (const t of a.ticks) if (!b.ticks.some((n) => n.t === t.t)) ticks.push({ ...t, o: t.o * (1 - p) });
  const vis = new Map<string, number>();
  for (const k of new Set([...a.vis.keys(), ...b.vis.keys()])) vis.set(k, mixN(a.vis.get(k) ?? 1, b.vis.get(k) ?? 1, p));
  return { d0: mixN(a.d0, b.d0, p), d1: mixN(a.d1, b.d1, p), h: Math.max(a.h, b.h), marks, lanes, ticks, vis };
}

/* tick steps in ms: 1 · 2 · 5 up to seconds, then the clock's own (15 s, 30 s, minutes, hours, days) */
const STEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1e3, 2e3, 5e3, 1e4, 15e3, 3e4, 6e4, 12e4, 3e5, 6e5, 9e5, 18e5, 36e5, 72e5, 108e5, 216e5, 432e5, 864e5];
const fracDigits = (step: number) => (step >= 1000 ? 0 : step >= 100 ? 1 : step >= 10 ? 2 : 3);
/** the ticks across a plot W px wide: the finest step whose labels, each centred on its time and held inside the plot,
    stay 8 px apart (and 72 px at least between ticks, as in the study). Elapsed ticks count from the domain's start; clock ticks fall
    on whole steps of the clock */
function pickTicks(d0: number, d1: number, W: number, clock: boolean, label: (t: number, step: number) => string, textW: (s: string) => number): Tick[] {
  const span = d1 - d0;
  if (!(span > 0) || !(W > 0)) return [];
  let last: Tick[] = [];
  for (let i = 0; i < 64; i++) {
    const step = i < STEPS.length ? STEPS[i] : STEPS[STEPS.length - 1] * 2 ** (i - STEPS.length + 1);
    if ((step * W) / span < 72) continue;
    const first = clock ? Math.ceil(d0 / step) * step : d0;
    const ts: number[] = [];
    for (let k = 0; ts.length < 400; k++) { const t = first + k * step; if (t > d1 + 1e-6) break; ts.push(t); }
    const ticks = ts.map((t) => ({ t, label: label(t, step), o: 1 }));
    last = ticks;
    let end = -Infinity, fits = true;
    for (const tk of ticks) {
      const w = textW(tk.label), at = Math.max(0, Math.min(W - w, ((tk.t - d0) / span) * W - w / 2));
      if (at < end + 8) { fits = false; break; }
      end = at + w;
    }
    if (fits || step > span) return ticks;
  }
  return last;
}

/** a value axis's ticks: round numbers inside the domain (steps of 1, 2, 2.5 or 5 × 10ⁿ), the finest whose labels keep
    pickTicks' distances and all read differently; where no round one is inside or fits, the domain's start alone (none if
    even that is wider than the plot) */
function pickValueTicks(d0: number, d1: number, W: number, locale: string, own: ((v: number) => string) | undefined, textW: (s: string) => number): Tick[] {
  const span = d1 - d0;
  if (!(span > 0) || !(W > 0)) return [];
  for (let n = Math.max(1, Math.floor(W / 72)); n >= 1; n--) {
    const all = niceTicks(d0, d1, n), label = own ?? tickFormat(all, locale);
    const ticks = all.filter((t) => t >= d0 && t <= d1).map((t) => ({ t, label: label(t), o: 1 }));
    if (ticks.length === 0 || new Set(ticks.map((t) => t.label)).size < ticks.length) continue;
    if (ticks.length > 1 && ((ticks[1].t - ticks[0].t) / span) * W < 72) continue;
    let end = -Infinity;
    if (ticks.every((tk) => {
      const w = textW(tk.label), at = Math.max(0, Math.min(W - w, ((tk.t - d0) / span) * W - w / 2));
      if (w > W || at < end + 8) return false;
      end = at + w;
      return true;
    })) return ticks;
  }
  const label = (own ?? fullFmt(locale))(d0);
  return textW(label) <= W ? [{ t: d0, label, o: 1 }] : [];
}

type Fonts = { tick?: TickFont; cap?: TickFont; now?: TickFont };
/** the fonts the ticks, the running caption and "Now" are drawn in, read from the chart's own probes once they are
    drawn and again when their size changes or a web font arrives (each label is then measured on a canvas, no layout) */
function useFonts(root: RefObject<HTMLElement | null>, ready: boolean): Fonts {
  const [fonts, setFonts] = useState<Fonts>({});
  const [loads, setLoads] = useState(0);
  useIsoLayoutEffect(() => {
    const el = root.current;
    if (!ready || !el) return;
    const probes = { tick: el.querySelector('[data-probe="tick"]'), cap: el.querySelector('[data-probe="cap"]'), now: el.querySelector('[data-probe="now"]') };
    const read = () => setFonts((o) => {
      const n: Fonts = {};
      for (const k of ['tick', 'cap', 'now'] as const) {
        const p = probes[k];
        if (!p) continue;
        const cs = getComputedStyle(p);
        n[k] = { font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, spacing: cs.letterSpacing };
      }
      const same = (['tick', 'cap', 'now'] as const).every((k) => o[k]?.font === n[k]?.font && o[k]?.spacing === n[k]?.spacing);
      return same ? o : n;
    });
    read();
    if (typeof ResizeObserver === 'undefined' || !probes.tick) return;
    const ro = new ResizeObserver(read);
    ro.observe(probes.tick);
    return () => ro.disconnect();
  }, [ready, loads]);
  useEffect(() => {
    const f = root.current?.ownerDocument.fonts;
    if (!f?.addEventListener) return;
    const on = () => setLoads((n) => n + 1);
    f.addEventListener('loadingdone', on);
    return () => f.removeEventListener('loadingdone', on);
  }, []);
  return fonts;
}

/* ---- one drawing of the chart: what React renders and what a move's frame paints */
/* `segs`: its segments (null: one fill, its body's); `n`: the segment nodes React draws for it, its segments' count when
   settled, and while a move runs room for any split its parts can make (2 × parts + 1), so the painter never needs
   React mid-move; `gn`: in a move, a failed bar's glyph has its nodes though the bar is cut (hidden then) */
type FMark = { id: string; e: Entry; op: number; s: Shape; y: number; d: string; segs: Seg[] | null; n: number; hit: [number, number, number]; cap: { x: number; anchor: 'start' | 'end'; y: number } | null; off?: boolean; gn?: boolean };
/* `marks`: those that show. `all` (a move's frames): with them, in their places, the marks of the move outside the domain
   in this frame (`off`), which React draws hidden so that the painter has nodes for them once they come in */
type Frame = { marks: FMark[]; all?: FMark[]; byId: Map<string, FMark>; ticks: { t: number; label: string; o: number; x: number; tx: number }[]; lanes: LanePos[]; nowX: number | null; nowTx: number; h: number; byLane?: FMark[][] };
/* `parts`: a closed item's parts, each "kind: duration, started at …" (the table's lines), and `partsDesc` them in its
   description (a running item's are written afresh, from now) */
type Said = { name: string; start: string; startTip: string; end: string; endTip: string; dur: string; durTip: string; durCell: string; base: string[]; parts: string[]; partsDesc: string };
type Packed = { list: Entry[]; key: string; placed: { e: Entry; level: number; t1: number }[]; tops: number[]; bars: number[]; h: number };
/* the nodes a move paints, collected once after each commit that a move paints over */
type MarkNodes = { g: SVGGElement; body: Element | null; ring: Element | null; sheen: Element | null; glyph: Element | null; clip: Element | null; segs: SVGElement[]; sheens: SVGElement[] };
type Nodes = { marks: Map<string, MarkNodes>; caps: Map<string, Element>; hits: Map<string, { el: HTMLElement; w0: number }>; grid: Map<string, Element[]>; labels: HTMLElement[]; seps: Map<number, Element>; now: Element[]; nowText: Element | null; focus: Element | null; tip: HTMLElement | null };

const EMPTY = new Set<string>();

/** the plot's width, observed on whichever plot is mounted (it comes and goes with the lanes): read from a
    ResizeObserver after the browser's own layout, as the sibling charts' (chart-kit's useWidth) */
function useNodeWidth(fallback = 480) {
  const node = useRef<HTMLDivElement | null>(null);
  const ro = useRef<ResizeObserver | null>(null);
  const [w, setW] = useState<number | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (el === node.current) return;
    ro.current?.disconnect(); ro.current = null; node.current = el;
    if (!el) { setW(null); return; }
    if (typeof ResizeObserver === 'undefined') { setW(fallback); return; }
    const o = new ResizeObserver(([e]) => { const v = Math.round(e.contentRect.width) || fallback; startTransition(() => setW(v)); });
    o.observe(el); ro.current = o;
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return [ref, w, node] as const;
}

/* the parts React renders and keeps while they do not change (a tick of `now` redraws only what it touches) */
const Mark = /* @__PURE__ */ memo(function Mark({ fm, chosen, gid }: { fm: FMark; chosen: boolean; gid: string }) {
  const e = fm.e, flat = e.form === 'span' || e.form === 'open', sheen = chosen && flat && e.status !== 'unknown';
  /* split, its segments draw the fill (each its own colour) inside the bar's outline, a clip, and the body keeps only the
     outline its state draws (data-split); the chosen sheen is drawn over each segment, never over a gap. Not split, the
     body draws as any bar's. The nodes: as many as its segments, and in a move room for any split (unused ones hidden).
     A bar with no parts has neither clip nor nodes. Its clip's id is its own (a bar leaving in a move and one arriving
     may share an index) */
  const clip = useStableId('sg-span-clip');
  const whole = [{ x0: fm.s.x0, x1: fm.s.x1, color: e.color }];
  const rects = (sh: boolean) => Array.from({ length: fm.n }, (_, k) => {
    const sg = (fm.segs ?? (sh ? whole : []))[k];
    return <rect key={k} {...(sh ? { 'data-sheen': k, className: 'sg-spanchart__sheen', fill: `url(#${gid}-sheen)` } : { 'data-seg': k, className: 'sg-spanchart__seg', style: { '--_c': sg?.color ?? e.color } as CSSProperties })}
      x={sg ? +sg.x0.toFixed(2) : 0} y={fm.y} width={sg ? +Math.max(0, sg.x1 - sg.x0).toFixed(2) : 0} height={BAR} display={sg ? undefined : 'none'} />;
  });
  return (
    <g data-sid={fm.id} data-lane={e.lane} className="sg-spanchart__mark" data-form={e.form ?? undefined} data-status={e.status} data-chosen={chosen || undefined} data-split={fm.segs ? '' : undefined} display={fm.off ? 'none' : undefined} opacity={fm.op < 1 ? fm.op.toFixed(3) : undefined} style={{ '--_c': e.color } as CSSProperties}>
      {chosen && <path data-part="ring" className="sg-spanchart__chosen" d={chosenPath(e, fm.s, fm.y)} />}
      {fm.n > 0 && <>
        <clipPath id={clip}><path data-part="clip" d={fm.d} /></clipPath>
        <g className="sg-spanchart__segs"><g clipPath={`url(#${clip})`}>{rects(false)}{sheen && rects(true)}</g></g>
      </>}
      <path data-part="body" className="sg-spanchart__body" d={fm.d} />
      {sheen && fm.n === 0 && <path data-part="sheen" className="sg-spanchart__sheen" d={fm.d} fill={`url(#${gid}-sheen)`} />}
      {(fm.s.glyph !== null || fm.gn) && (
        <g data-part="glyph" className="sg-spanchart__fail" display={fm.s.glyph === null ? 'none' : undefined} transform={`translate(${fm.s.glyph ?? 0} ${fm.y + BAR / 2})`}>
          <circle className="sg-spanchart__fail-disc" r={GLYPH / 2} />
          <path className="sg-spanchart__fail-mark" d="M0,-4V0.6" />
          <circle className="sg-spanchart__fail-dot" cy={3.6} r={1.15} />
        </g>
      )}
    </g>
  );
});
/* a bar's button: its hit area, placed by a transform (a move moves it without layout); events are the plot's */
const Hit = /* @__PURE__ */ memo(function Hit({ id, left, top, width, tab, name, desc, off, current }: { id: string; left: number; top: number; width: number; off?: boolean; tab: boolean; name: string; desc: string; current: boolean }) {
  return <button type="button" className="sg-spanchart__hit" data-id={id} style={{ width, transform: `translate(${left}px, ${top}px)`, visibility: off ? 'hidden' : undefined }} tabIndex={tab ? 0 : -1} aria-label={name} aria-describedby={desc} aria-current={current ? 'true' : undefined} />;
});
const Desc = /* @__PURE__ */ memo(function Desc({ id, text }: { id: string; text: string }) { return <span id={id}>{text}</span>; });
/* a cell's words: one line, or several (an item's parts, each on a line of its own) */
type Cell = string | string[];
const Row = /* @__PURE__ */ memo(function Row({ head, cells }: { head: string; cells: Cell[] }) {
  return <tr><th scope="row">{head}</th>{cells.map((c, j) => <td key={j}>{typeof c === 'string' ? c : c.map((l, i) => <div key={i}>{l}</div>)}</td>)}</tr>;
});
/* a lane's worth of each: a tick of now re-renders only the lanes it changes (the rest keep their lists) */
type HitProps = { id: string; left: number; top: number; width: number; name: string; desc: string; off?: boolean };
type RowProps = { key: number; head: string; cells: Cell[] };
const LaneMarks = /* @__PURE__ */ memo(function LaneMarks({ fms, chosen, gid }: { fms: FMark[]; chosen: string | null; gid: string }) {
  return <>{fms.map((fm) => <Mark key={fm.id} fm={fm} chosen={chosen === fm.id} gid={gid} />)}</>;
});
const LaneHits = /* @__PURE__ */ memo(function LaneHits({ list, tab, current }: { list: HitProps[]; tab: string | null; current: string | null }) {
  return <>{list.map((h) => <Hit key={h.id} {...h} tab={h.id === tab} current={h.id === current} />)}</>;
});
const LaneDescs = /* @__PURE__ */ memo(function LaneDescs({ list }: { list: { id: string; dom: string; text: string }[] }) {
  return <>{list.map((d) => <Desc key={d.id} id={d.dom} text={d.text} />)}</>;
});
const LaneRows = /* @__PURE__ */ memo(function LaneRows({ rows }: { rows: RowProps[] }) {
  return <>{rows.map((r) => <Row key={r.key} head={r.head} cells={r.cells} />)}</>;
});
/* a test's view of what a chart keeps between renders, after each commit: a test sets a function at this key on
   globalThis (nothing exported; an app has no use for it) */
const PROBE = Symbol.for('@satin-glass/react SpanChart probe');
type SpanProbe = Record<'pack' | 'pos' | 'drawn' | 'rows' | 'hits' | 'descs', Map<number, unknown>> & { said: Map<string, unknown>; move: { from: unknown; to: unknown; P: unknown } };
/** drops what is kept for lanes past the first `n` (lanes removed): a list kept holds the items and words it was built
    from */
function trimTo(store: Map<number, unknown>, n: number) { for (const k of store.keys()) if (k >= n) store.delete(k); }
/** a lane's list, built again only when what it is built from changes (`deps`, compared one by one): a lane a tick of
    now leaves alone keeps its list, and its memoised part is not drawn again */
function perLane<T>(store: Map<number, { deps: unknown[]; v: T }>, lane: number, deps: unknown[], build: () => T): T {
  const c = store.get(lane);
  if (c && c.deps.length === deps.length && c.deps.every((d, i) => d === deps[i])) return c.v;
  const v = build();
  store.set(lane, { deps, v });
  return v;
}

export const SpanChart = /* @__PURE__ */ forwardRef<HTMLElement, SpanChartProps | SpanValueChartProps>(function SpanChart({
  axis = 'time', lanes: lanesIn, items: itemsIn, now: nowProp, domain: domainProp, time = 'elapsed', timeZone, timeFormat, valueFormat, kinds: kindsIn, legend = true,
  selectable = false, selected: selectedProp, defaultSelected, onSelectedChange, onItemActivate, laneWidth, maxHeight,
  locale: localeProp, 'aria-label': label, caption, className, style, ...rest
}: AnySpanProps, fref) {
  useDevWarning('SpanChart', 'no name', ({ namelessChart }) => namelessChart(label));
  const valued = axis === 'value';
  const items = useMemo(() => (valued ? asSpans(itemsIn as readonly SpanValueItem[]) : itemsIn as readonly SpanItem[]), [itemsIn, valued]);
  const locale = useLocaleOf(localeProp), words = useMessages(locale);
  const client = useClient();
  const kinds = kindsIn ?? NO_KINDS;
  const actionable = selectable || !!onItemActivate;
  const [boxRef, measured, box] = useNodeWidth();
  const frameRef = useRef<HTMLDivElement>(null);
  const W = measured ?? 0;
  const gid = useStableId('sg-span');
  const [chosen, setChosen] = useControllable<string | null>(selectedProp, defaultSelected ?? null);

  /* ---- the items, read once per change (not per tick of now); each kind's colour fixed before any is left out */
  const kindsRes = useMemo(() => kinds.map((k, i) => (k.color ? k : { ...k, color: COLOR(i) })), [kinds]);
  /* the lanes are kept while their ids and names are the same, whatever array they come in: an app that passes new
     lanes (or items) with each tick of a live run keeps its words and drawing */
  const lanesKeyIn = lanesIn.map((l) => `${l.id}\u0001${l.label}`).join('\u0000');
  const { lanes, problems: laneProblems } = useMemo(() => readLanes(lanesIn), [lanesKeyIn]);   // eslint-disable-line react-hooks/exhaustive-deps
  const { entries, byId, problems: itemProblems } = useMemo(() => readItems(lanes, items, kindsRes, valued), [lanes, items, kindsRes]);   // eslint-disable-line react-hooks/exhaustive-deps
  const sigs = useMemo(() => entries.map((e) => e.sig), [entries]);
  /* the kinds among the items and their accepted parts (drawn or not at the scale): the legend's keys, in the order of
     `kinds`; `own`: the kinds of items themselves */
  const present = useMemo(() => kindsRes.filter((k) => entries.some((e) => e.kind === k || !!e.parts?.some((p) => p.kind === k))), [kindsRes, entries]);
  /* (the guard counts the kinds of items that draw a mark, wherever the domain is: one only in the table shows none) */
  const own = useMemo(() => new Set(kindsRes.filter((k) => entries.some((e) => e.kind === k && e.form !== null)).map((k) => k.key)), [kindsRes, entries]);
  const kindCol = useMemo(() => entries.some((e) => !!e.kind), [entries]);
  /* hidden kinds: only those among the items and their accepted parts count, never every kind of the items themselves (a part's kind alone
     shows no bar), checked again when the items change, nor any once the legend is gone (there would be no key to show
     it again) */
  const [hiddenRaw, setHidden] = useState<Set<string>>(EMPTY);
  const presentKey = present.map((k) => `${k.key}${own.has(k.key) ? '\u0001' : ''}`).join('\u0000');
  const hidden = useMemo(() => {
    if (present.length < 2 || !legend) return EMPTY;
    const h = new Set(present.filter((k) => hiddenRaw.has(k.key)).map((k) => k.key));
    if (own.size > 0 && [...own].every((k) => h.has(k))) for (const k of own) h.delete(k);
    return h.size === 0 || h.size >= present.length ? EMPTY : h;
  }, [hiddenRaw, presentKey, legend]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* a kind the guard shows again is shown in the stored state too (a later change of the items does not hide it again) */
  useIsoLayoutEffect(() => {
    if (!legend || present.length < 2) return;
    const back = [...own].filter((k) => hiddenRaw.has(k) && !hidden.has(k));
    if (back.length) setHidden((h) => { const n = new Set(h); for (const k of back) n.delete(k); return n; });
  }, [hidden]);   // eslint-disable-line react-hooks/exhaustive-deps
  const hiddenKey = JSON.stringify([...hidden].sort());
  const toggle = (k: string) => setHidden(() => {
    const n = new Set(hidden);
    if (n.has(k)) n.delete(k);
    else if (own.has(k) ? [...own].some((x) => x !== k && !n.has(x)) : present.length - n.size > 1) n.add(k);
    return n;
  });

  /* ---- now and the domain: the origin stays put when kinds are hidden (it is read over every item) */
  const drawable = useMemo(() => entries.filter((e) => e.form !== null), [entries]);
  const latest = useMemo(() => { let m = -Infinity; for (const e of drawable) m = Math.max(m, e.item.startedAt, e.end ?? -Infinity); return m; }, [drawable]);
  const earliest = useMemo(() => { let m = Infinity; for (const e of drawable) m = Math.min(m, e.item.startedAt); return m; }, [drawable]);
  const now = !valued && finite(nowProp) ? nowProp : finite(latest) ? latest : 0;
  const anyOpen = useMemo(() => drawable.some((e) => e.form === 'open'), [drawable]);
  const explicit = Array.isArray(domainProp) && (valued ? usable : finite)(domainProp[0]) && (valued ? usable : finite)(domainProp[1]) && domainProp[1] > domainProp[0];
  let d0: number, d1: number;
  if (explicit) [d0, d1] = domainProp!;
  else {
    d0 = finite(earliest) ? earliest : now;
    const last = finite(latest) ? latest : d0;
    d1 = Math.max(last, now);
    /* a live run's axis ends past now by whole steps, held until now passes the end: the scale (and with it every closed
       bar) stays put between steps, rather than moving on every tick. The step and the end come from now (an item
       ending later is reached exactly) */
    if (anyOpen) { const step = headroomStep(now - d0); if (step >= HEADROOM_MIN) d1 = Math.max(last, d0 + (Math.floor((now - d0) / step) + 1) * step); }
    /* one instant: a second; one value: one unit, or where a unit is lost in so large a number, a few of its steps */
    if (!(d1 > d0)) d1 = d0 + (valued ? Math.max(1, Math.abs(d0) * 2 ** -48) : 1000);
  }
  const origin = d0;
  const running = anyOpen && drawable.some((e) => e.form === 'open' && !(e.kind && hidden.has(e.kind.key)));

  /* ---- words: times, names and descriptions, formatted once per item (by what it is) and per way of writing times */
  const zone = !valued && time === 'clock' ? timeZone : undefined;
  const zoneOk = !zone || clockFmt(locale, zone, true, 0) !== null;
  const useZone = zoneOk ? zone : undefined;
  /* the problems with the data */
  useDataWarnings('SpanChart', () => {
    const all = [...laneProblems, ...itemProblems];
    if (domainProp !== undefined && !explicit) all.push(`\`domain\` must be two finite ${valued ? 'numbers within ±1e300, the first smaller' : 'times, the first earlier'}: it is ignored`);
    if (!zoneOk) all.push(`timeZone "${zone}" is not a time zone this browser knows: times are written in the device's`);
    return all;
  }, [laneProblems, itemProblems, domainProp !== undefined && !explicit, zoneOk, zone, valued]);
  /* clock times on the server only in a zone that both sides read the same */
  const clockReady = valued || time !== 'clock' || !!useZone || client;
  const clockText = (t: number) => (clockReady ? clockOf(clockFmt(locale, useZone, true, 0), t) : '');
  const num = useMemo(() => valueFormat ?? fullFmt(locale), [valueFormat, locale]);
  const timeText = (t: number) => (valued ? num(t) : timeFormat ? timeFormat(t) : time === 'clock' ? clockText(t) : offsetText(t - origin, locale, 'long', readDigits(t - origin)));
  /* the tooltip's times in the short words its durations use ("6.5 sec"), as ToolCall's */
  const short = (ms: number) => (ms < 0 && Math.round(-ms) > 0 ? '−' : '') + formatSpan(Math.abs(ms), locale, 'short');
  const tipText = (t: number) => (valued ? num(t) : timeFormat ? timeFormat(t) : time === 'clock' ? clockText(t) : short(t - origin));
  /* how long an item or a part is: a duration, or on a value axis a width */
  const sizeText = (a: number, b: number, display: 'long' | 'short') => (valued ? num(difference(a, b)) : formatSpan(b - a, locale, display));
  const statusWord = (s: ToolCallStatus) => words.agent.status[s];
  const S = words.spanChart;
  const saidCache = useRef<{ deps: unknown[]; map: Map<string, Said> }>({ deps: [], map: new Map() });
  const saidDeps = [locale, valued, valued ? num : null, time, useZone, clockReady, valued ? 0 : origin, timeFormat, words, lanes];
  /* started afresh when the ways of writing change, or once it holds well more than the items (old readings of them) */
  if (saidDeps.some((d, i) => d !== saidCache.current.deps[i]) || saidCache.current.map.size > 2 * entries.length + 64) saidCache.current = { deps: saidDeps, map: new Map() };
  const saidOf = (e: Entry): Said => {
    const c = saidCache.current.map, k = `${e.sig}\u0001${e.item.label}\u0001${e.kind?.label ?? ''}\u0001${e.pk}`;
    let w = c.get(k);
    if (w) return w;
    const it = e.item, laneName = e.lane >= 0 ? lanes[e.lane].label : it.laneId;
    const okStart = finite(it.startedAt);
    const start = okStart ? timeText(it.startedAt) : '—', startTip = okStart ? tipText(it.startedAt) : '—';
    const end = e.end !== undefined ? timeText(e.end) : '—', endTip = e.end !== undefined ? tipText(e.end) : '';
    const ms = e.end !== undefined && okStart ? e.end - it.startedAt : null;
    const unknown = e.form === 'unknown';
    const dur = ms !== null ? sizeText(it.startedAt, e.end!, 'long') : unknown ? S.durationUnknown : '—';
    const durTip = ms !== null ? sizeText(it.startedAt, e.end!, 'short') : unknown ? S.unknown : '';
    const durCell = ms !== null ? dur : unknown ? S.unknown : '—';
    const base = valued ? [e.kind?.label, ms !== null ? S.range(start, end, dur) : ''].filter((x): x is string => !!x) : [e.kind?.label, statusWord(e.status), okStart ? S.startedAt(start) : '', e.end !== undefined ? S.endedAt(end) : ''].filter((x): x is string => !!x);
    const parts = e.form === 'open' ? [] : partLines(e);
    w = { name: `${it.label}, ${laneName}`, start, startTip, end, endTip, dur, durTip, durCell, base, parts, partsDesc: partsSaid(parts) };
    c.set(k, w);
    return w;
  };
  /* a running item's time so far, from now */
  const soFar = (e: Entry, display: 'long' | 'short', at = now) => formatSpan(Math.max(0, at - e.item.startedAt), locale, display);
  /* its parts as far as they have run, in order, each "kind: duration, started at …" (so far, while it runs); and all
     of them as said after its description */
  const partLines = (e: Entry, at = now) => partsNow(e, at).map((q) => {
    if (valued) return S.part(q.p.kind.label, S.range(num(q.t0), num(q.t1), sizeText(q.t0, q.t1, 'long')));
    const d = formatSpan(q.t1 - q.t0, locale, 'long'), at = timeText(q.t0);
    /* (the start left out while clock times wait for hydration) */
    return [S.part(q.p.kind.label, q.soFar ? S.soFar(d) : d), at ? S.startedAt(at) : ''].filter(Boolean).join(', ');
  });
  const partsSaid = (lines: string[]) => (lines.length ? `${S.parts}: ${lines.join('; ')}` : '');
  const describe = (e: Entry, at = now) => {
    const w = saidOf(e);
    if (e.form === 'open') return [...w.base, S.soFar(soFar(e, 'long', at)), partsSaid(partLines(e, at))].filter(Boolean).join(', ');
    return [...w.base, e.form === 'skip' || valued ? '' : w.dur, w.partsDesc].filter(Boolean).join(', ');
  };

  /* ---- the table for screen readers: every item, in lane order, then by start (the server writes it too); a closed
     item's row is kept as it was, a running one's says its time so far */
  const tableOrder = useMemo(() => [...entries].sort((a, b) => (a.lane < 0 ? 1e9 : a.lane) - (b.lane < 0 ? 1e9 : b.lane) || (a.item.startedAt - b.item.startedAt || 0) || a.i - b.i), [entries]);
  /* the rows by lane (items on no known lane last), each lane's kept while it does not change */
  const tableGroups = useMemo(() => { const g: Entry[][] = []; let cur = NaN; for (const e of tableOrder) { if (e.lane !== cur) { g.push([]); cur = e.lane; } g[g.length - 1].push(e); } return g; }, [tableOrder]);
  const rowLists = useRef(new Map<number, { deps: unknown[]; v: RowProps[] }>());
  const hitLists = useRef(new Map<number, { deps: unknown[]; v: HitProps[] }>());
  const descLists = useRef(new Map<number, { deps: unknown[]; v: { id: string; dom: string; text: string }[] }>());
  /* the kind column, for the items' own kinds (kindCol, above); the parts column once any item has parts, each part on a
     line */
  const partsCol = useMemo(() => entries.some((e) => !!e.parts), [entries]);
  const rowCache = useRef(new WeakMap<Said, { kindCol: boolean; partsCol: boolean; cells: Cell[] }>());
  const cellsOf = (e: Entry): Cell[] => {
    const w = saidOf(e), lane = e.lane >= 0 ? lanes[e.lane].label : e.item.laneId;
    const tail = kindCol ? [e.kind?.label ?? ''] : [];
    if (e.form === 'open') return [lane, w.start, w.end, S.soFar(soFar(e, 'long')), statusWord(e.status), ...tail, ...(partsCol ? [partLines(e)] : [])];
    const c = rowCache.current.get(w);
    if (c && c.kindCol === kindCol && c.partsCol === partsCol) return c.cells;
    const cells = [lane, w.start, w.end, w.durCell, ...(valued ? [] : [statusWord(e.status)]), ...tail, ...(partsCol ? [w.parts] : [])];
    rowCache.current.set(w, { kindCol, partsCol, cells });
    return cells;
  };

  /* ---- direction, read after each commit once the width is known (as the horizontal BarChart) */
  const [rtl, setRtl] = useState(false);
  useIsoLayoutEffect(() => {
    const el = box.current;
    if (!el || measured === null) return;
    const r = (getComputedStyle(el).direction || el.closest('[dir]')?.getAttribute('dir')) === 'rtl';
    if (r !== rtl) setRtl(r);
  });
  const fonts = useFonts(frameRef, measured !== null);
  const doc = box.current?.ownerDocument;
  const textW = (s: string, f: 'tick' | 'cap' | 'now') => tickTextW(s, fonts[f], fonts[f] ? doc : undefined);
  const capWord = words.agent.status.running, capW = textW(capWord, 'cap');

  /* ---- each lane's items in order (hidden kinds left out), and all of them by start: what the keys walk */
  const laneLists = useMemo(() => {
    const out: Entry[][] = lanes.map(() => []);
    for (const e of drawable) if (!(e.kind && hidden.has(e.kind.key))) out[e.lane].push(e);
    for (const l of out) l.sort((a, b) => a.item.startedAt - b.item.startedAt || a.i - b.i);
    return out;
  }, [drawable, lanes, hidden]);
  const orderAll = useMemo(() => laneLists.flat().sort((a, b) => a.item.startedAt - b.item.startedAt || a.lane - b.lane || a.i - b.i).map((e) => e.item.id), [laneLists]);

  /* ---- the target: levels packed by time, lanes stacked, ticks picked. A lane whose items are all closed keeps its
     packing while the scale holds; a tick of now repacks only the lanes with a running item */
  const packCache = useRef(new Map<number, Packed>());
  const posCache = useRef(new Map<number, { pk: Packed; top: number; pos: Pos[] }>());
  const tickCache = useRef<{ key: string; ticks: Tick[] } | null>(null);
  const target = useMemo((): Snap | null => {
    if (measured === null) return null;
    const span = d1 - d0, U = (t: number) => ((t - d0) / span) * W, scaleKey = `${d0}|${d1}|${W}`;
    const marks = new Map<string, Pos>();
    const lanePos: LanePos[] = [], byLane: Pos[][] = [];
    let top = 0;
    laneLists.forEach((list, li) => {
      const open = list.some((e) => e.form === 'open'), key = open ? `${scaleKey}|${now}` : scaleKey;
      let pk = packCache.current.get(li);
      if (!pk || pk.list !== list || pk.key !== key) {
        /* each level's last end (a running item's never comes) and whether its last item is an instant */
        const ends: number[] = [], instant: boolean[] = [], runs: boolean[] = [], placed: Packed['placed'] = [];
        for (const e of list) {
          const t0 = e.item.startedAt, open = e.form === 'open';
          const t1 = open ? Math.max(t0, now) : e.end ?? t0;
          if (!shapeOf(e, t0, t1, U, W, d0, d1)) continue;
          const end = open ? Infinity : e.form === 'span' ? t1 : t0, inst = end === t0;
          let level = ends.findIndex((x, l) => x < t0 || (x === t0 && !inst && !instant[l]));
          if (level < 0) { level = ends.length; ends.push(end); instant.push(inst); runs.push(false); } else { ends[level] = end; instant[level] = inst; }
          if (open) runs[level] = true;
          placed.push({ e, level, t1 });
        }
        /* each level's hit-area top and bar; a level holding a running bar has its caption line above, ending 4 px over
           the bar: the bar's focus ring (4 px out) stops there, and the level above's rings stay in their own hit areas */
        const tops: number[] = [], bars: number[] = [];
        let y = PAD;
        for (let l = 0; l < Math.max(1, ends.length); l++) {
          if (runs[l]) { bars.push(y + CAP + GAP); tops.push(y + CAP + GAP - BAR_IN); y = tops[l] + LEVEL; } else { tops.push(y); bars.push(y + BAR_IN); y += LEVEL; }
        }
        pk = { list, key, placed, tops, bars, h: y + PAD };
        packCache.current.set(li, pk);
      }
      /* a lane packed as before at the same height keeps its positions (and so its drawing, below) */
      let pc = posCache.current.get(li);
      if (!pc || pc.pk !== pk || pc.top !== top) {
        const p0 = pk, y0 = top;
        pc = { pk, top, pos: pk.placed.map((pl) => ({ e: pl.e, t0: pl.e.item.startedAt, t1: pl.t1, top: y0 + p0.tops[pl.level], bar: y0 + p0.bars[pl.level], op: 1 })) };
        posCache.current.set(li, pc);
      }
      for (const q of pc.pos) marks.set(q.e.item.id, q);
      byLane.push(pc.pos);
      lanePos.push({ top, h: pk.h, bar: top + pk.bars[0] });
      top += pk.h;
    });
    for (const k of packCache.current.keys()) if (k >= laneLists.length) { packCache.current.delete(k); posCache.current.delete(k); }
    const tickKey = `${scaleKey}|${axis}|${time}|${useZone}|${locale}|${origin}|${fonts.tick?.font}`;
    const ownFormat = valued ? valueFormat : timeFormat;
    /* default labels are kept while the scale holds; an app's formatter is asked again each time */
    let ticks = !ownFormat && tickCache.current?.key === tickKey && tickCache.current.ticks;
    if (!ticks) {
      const tickLabel = (t: number, step: number) => (timeFormat ? timeFormat(t) : time === 'clock' ? clockOf(clockFmt(locale, useZone, step < 60000, fracDigits(step)), t) : offsetText(t - origin, locale, 'narrow', fracDigits(step)));
      ticks = valued ? pickValueTicks(d0, d1, W, locale, valueFormat, (s) => textW(s, 'tick')) : pickTicks(d0, d1, W, time === 'clock', tickLabel, (s) => textW(s, 'tick'));
      tickCache.current = ownFormat ? null : { key: tickKey, ticks };
    }
    return { d0, d1, h: top, marks, lanes: lanePos, ticks, vis: new Map([...hidden].map((k) => [k, 0])), byLane };
  }, [measured, laneLists, d0, d1, now, valued, valueFormat, timeFormat, time, useZone, locale, origin, fonts]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- a snapshot drawn: marks with their shapes, hit areas and captions; ticks; the now line. Marks that did not
     change keep their drawing (`cache`, for the target; a move's frames are drawn afresh) */
  type Drawn = Map<string, { k: string; fm: FMark; out: FMark }>;
  const laneFm = useRef(new Map<number, { pos: Pos[]; scale: string; fms: FMark[]; drawn: Drawn }>());
  const frameOf = (s: Snap, cache: boolean): Frame => {
    const span = s.d1 - s.d0 || 1, U = (t: number) => ((t - s.d0) / span) * W, scale = `${s.d0}|${s.d1}|${W}`;
    const marks: FMark[] = [], byIdF = new Map<string, FMark>();
    const vis = (k: string) => s.vis.get(k) ?? 1;
    /* a mark's drawing, kept (in its lane's `prev`, into `next`) while what it is drawn from holds; its hit area before
       it is split with a neighbour's (drawSet) */
    const markOf = (id: string, p: Pos, lo: number | undefined, hi: number | undefined, prev?: Drawn, next?: Drawn): FMark | null => {
      const open = p.e.form === 'open', t1 = open ? Math.max(p.t0, now) : p.t1;
      const k = `${p.e.sig}|${p.e.i}|${p.e.lane}|${p.e.color}|${p.t0}|${t1}|${p.top}|${p.bar}|${p.op}|${scale}|${open ? capW : ''}|${lo}|${hi}|${p.e.parts ? `${p.e.pk}|${hiddenKey}` : ''}`;
      const c = prev?.get(id);
      if (c && c.k === k) { next?.set(id, c); return c.fm; }
      const sh = shapeOf(p.e, p.t0, t1, U, W, s.d0, s.d1, lo, hi);
      if (!sh) return null;
      const [hx0, hx1] = hitOf(sh, W);
      let cap: FMark['cap'] = null;
      if (open) {
        /* "Running" ends 4 px before the now line; with no room before it (the plot's start), 4 px past it; cut by
           the domain's end, it ends there, over the part that shows */
        const y = p.bar - GAP - CAP / 2;
        if (sh.cut) cap = { x: Math.max(capW, W), anchor: 'end', y };
        else if (sh.x1 - GAP - capW >= 0) cap = { x: sh.x1 - GAP, anchor: 'end', y };
        else cap = { x: Math.min(sh.x1 + 1 + GAP, Math.max(0, W - capW)), anchor: 'start', y };
      }
      const segs = segsOf(p.e, sh, p.t0, t1, now, U, W, vis);
      const fm: FMark = { id, e: p.e, op: p.op, s: sh, y: p.bar, d: bodyPath(p.e, sh, p.bar), segs, n: cache ? segs?.length ?? 0 : reserveOf(partsN(p)), hit: [hx0, hx1 - hx0, onGrid(p.top)], cap, ...(!cache && p.e.form === 'span' && p.e.status === 'failed' ? { gn: true } : null) };
      next?.set(id, { k, fm, out: fm });
      return fm;
    };
    /* marks drawn with their neighbours on a level (the same lane and top, in order of start): the boundary between two
       is the moment halfway between the first's end and the next one's start, which their capsules stop short of; where
       their hit areas would overlap, they meet halfway between the two marks as drawn (the glyph and markers included).
       In the order given; null where a mark does not show */
    const drawSet = (list: [string, Pos][], prev?: Drawn, next?: Drawn): (FMark | null)[] => {
      const rows = new Map<string, number[]>();
      /* (a mark leaving in a move bounds no one's capsule) */
      list.forEach(([, p], i) => { if (p.gone) return; const rk = `${p.e.lane}|${p.top}`, r = rows.get(rk); if (r) r.push(i); else rows.set(rk, [i]); });
      const lo: (number | undefined)[] = [], hi: (number | undefined)[] = [];
      const endOf = (p: Pos) => (p.e.form === 'open' ? Math.max(p.t0, now) : p.e.form === 'span' ? p.t1 : p.t0);
      for (const r of rows.values()) {
        r.sort((a, b) => list[a][1].t0 - list[b][1].t0 || list[a][1].e.i - list[b][1].e.i);
        for (let j = 1; j < r.length; j++) { const tb = (endOf(list[r[j - 1]][1]) + list[r[j]][1].t0) / 2; hi[r[j - 1]] = tb; lo[r[j]] = tb; }
      }
      const base = list.map(([id, p], i) => markOf(id, p, lo[i], hi[i], prev, next));
      /* the hit areas shared out in rows: marks whose 24 px bands overlap, in any lane (one level when settled; marks
         passing each other in a move), each row by the middles of its marks (by time, on a level) */
      const H = base.map((fm) => (fm ? [fm.hit[0], fm.hit[0] + fm.hit[1]] : null));
      const ix = base.flatMap((fm, i) => (fm && !list[i][1].gone ? [i] : []));
      ix.sort((a, b) => base[a]!.hit[2] - base[b]!.hit[2]);
      for (let j0 = 0; j0 < ix.length;) {
        let j1 = j0 + 1;
        /* any overlap of the bands, however slight (the last frames of a move: targets never overlap); the tops are on
           the bars' 0.01 px grid (onGrid), so two levels a level apart are not one row by a rounding error */
        while (j1 < ix.length && base[ix[j1]]!.hit[2] - base[ix[j1 - 1]]!.hit[2] < LEVEL - 0.005) j1++;
        const row = ix.slice(j0, j1);
        j0 = j1;
        if (row.length < 2) continue;
        /* a mark's middle, kept inside its own hit area (a capsule at the plot's edge reaches past it) */
        const mid = (i: number) => { const sh = base[i]!.s; return Math.min(H[i]![1], Math.max(H[i]![0], (sh.x0 + sh.x1) / 2)); };
        const c = new Map(row.map((i) => [i, mid(i)]));
        row.sort((a, b) => c.get(a)! - c.get(b)! || list[a][1].t0 - list[b][1].t0);
        const cut = row.map(() => [false, false]);
        for (let j = 1; j < row.length; j++) {
          const a = row[j - 1], b = row[j], A = H[a]!, B = H[b]!;
          if (A[1] <= B[0]) continue;
          /* in the gap between the two marks as drawn (neither covers the other's mark): halfway, moved as little as
             keeps both 24 px wide, or where neither can be, as even as the gap allows. Marks drawn over each other
             (a glyph or marker reaching past the next mark): halfway between them. Always strictly between the two
             middles, so neither loses its target */
          const clamp = (x: number, l: number, h: number) => Math.min(h, Math.max(l, x));
          const ca = c.get(a)!, cb = c.get(b)!, g = Math.min(0.5, (cb - ca) / 4), lo = ca + g, hi = cb - g;
          const ea = base[a]!.s.e1, eb = base[b]!.s.e0, want = (ea + eb) / 2;
          let m: number;
          if (!(lo <= hi)) m = (ca + cb) / 2;
          else if (ea <= eb && Math.max(lo, ea) <= Math.min(hi, eb)) {
            /* how far each could reach once it grows back on its free side: up to the next target's edge, or the plot's */
            const aL = cut[j - 1][0] ? A[0] : Math.min(A[0], j > 1 ? H[row[j - 2]]![1] : 0), bR = Math.max(B[1], j + 1 < row.length ? H[row[j + 1]]![0] : W);
            const l1 = Math.max(lo, ea), h1 = Math.min(hi, eb), l2 = Math.max(l1, aL + LEVEL), h2 = Math.min(h1, bR - LEVEL);
            m = l2 <= h2 ? clamp(want, l2, h2) : clamp((aL + bR) / 2, l1, h1);
          } else m = clamp(want, lo, hi);
          A[1] = m; B[0] = m; cut[j - 1][1] = true; cut[j][0] = true;
        }
        /* a target left under 24 px grows towards 24 px on a side it does not share, up to its neighbour's edge */
        for (let j = 0; j < row.length; j++) {
          const h = H[row[j]]!;
          if (h[1] - h[0] >= LEVEL) continue;
          if (!cut[j][0]) h[0] = Math.min(h[0], Math.max(j > 0 ? H[row[j - 1]]![1] : 0, h[1] - LEVEL));
          if (!cut[j][1]) h[1] = Math.max(h[1], Math.min(j < row.length - 1 ? H[row[j + 1]]![0] : W, h[0] + LEVEL));
        }
        /* 1 px at least each, marks closer than that pushed apart (forwards, then back inside the plot) */
        const kept = row.map((i) => [...H[i]!]);
        for (let j = 0; j < row.length; j++) {
          const h = H[row[j]]!;
          if (j > 0) h[0] = Math.max(h[0], H[row[j - 1]]![1]);
          if (h[1] < h[0] + THIN) h[1] = h[0] + THIN;
        }
        let limit = W;
        for (let j = row.length - 1; j >= 0; j--) {
          const h = H[row[j]]!;
          if (h[1] > limit) h[1] = limit;
          if (h[0] > h[1] - THIN) h[0] = h[1] - THIN;
          limit = h[0];
        }
        /* a crowd: pushed apart, some would end up over a pixel off their marks (a press on a mark would reach another
           item) or outside the plot. Those pushed together, each against the next, go back to where they were, about
           their own marks' middles and narrower than 1 px */
        const moved = (j: number) => { const h = H[row[j]]!; return h[0] !== kept[j][0] || h[1] !== kept[j][1]; };
        const astray = (j: number) => { const h = H[row[j]]!, m = c.get(row[j])!; return m < h[0] - THIN || m > h[1] + THIN || h[0] < 0 || h[1] > W; };
        for (let j = 0; j < row.length;) {
          if (!moved(j)) { j++; continue; }
          let end = j + 1, far = astray(j);
          for (; end < row.length && moved(end) && H[row[end]]![0] - H[row[end - 1]]![1] < 1e-6; end++) far ||= astray(end);
          if (far) for (let k = j; k < end; k++) H[row[k]] = kept[k];
          j = end;
        }
      }
      return base.map((fm, i) => {
        if (!fm) return null;
        const h = H[i]!, x = h[0], w = h[1] - h[0];
        if (x === fm.hit[0] && w === fm.hit[1]) return fm;
        /* split: the drawing kept, the hit area its own (kept as long as both hold) */
        const id = list[i][0], c = next?.get(id);
        if (c && c.fm === fm && c.out !== fm && c.out.hit[0] === x && c.out.hit[1] === w) return c.out;
        const out: FMark = { ...fm, hit: [x, w, fm.hit[2]] };
        if (c && c.fm === fm) c.out = out;
        return out;
      });
    };
    /* a mark of a move outside the domain in this frame: no shape, its nodes kept for when it comes in */
    const offMark = (id: string, p: Pos): FMark => ({
      id, e: p.e, op: p.op, s: { x0: 0, x1: 0, r0: 0, r1: 0, glyph: null, e0: 0, e1: 0, cut: false }, y: p.bar, d: 'M0,0', segs: null, n: reserveOf(partsN(p)),
      hit: [0, LEVEL, onGrid(p.top)], cap: p.e.form === 'open' ? { x: 0, anchor: 'end', y: p.bar - GAP - CAP / 2 } : null, off: true, gn: p.e.form === 'span' && p.e.status === 'failed',
    });
    let all: FMark[] | undefined;
    let byLane: FMark[][] | undefined;
    if (cache && s.byLane) {
      /* the target, lane by lane: a lane with the same positions at the same scale and nothing running keeps its
         drawing, list and all (a tick of now redraws only the lanes it changes) */
      byLane = s.byLane.map((pos, li) => {
        const lc = laneFm.current.get(li);
        if (lc && lc.pos === pos && lc.scale === scale && !pos.some((q) => q.e.form === 'open')) return lc.fms;
        const drawn: Drawn = new Map();
        const fms = drawSet(pos.map((q) => [q.e.item.id, q]), lc?.drawn, drawn).filter((fm): fm is FMark => fm !== null);
        laneFm.current.set(li, { pos, scale, fms, drawn });
        return fms;
      });
      for (const k of laneFm.current.keys()) if (k >= s.byLane.length) laneFm.current.delete(k);
      for (const fms of byLane) for (const fm of fms) { marks.push(fm); byIdF.set(fm.id, fm); }
    } else {
      const list = [...s.marks];
      all = drawSet(list).map((fm, i) => { if (!fm) return offMark(...list[i]); marks.push(fm); byIdF.set(fm.id, fm); return fm; });
    }
    const ticks = s.ticks.map((t) => { const x = U(t.t), w = textW(t.label, 'tick'); return { ...t, x, tx: Math.max(w / 2, Math.min(W - w / 2, x)) }; });
    const un = U(now), showNow = running && un >= -0.5 && un <= W + 0.5;
    const nowX = showNow ? Math.round(Math.min(W, Math.max(0, un))) + 0.5 : null;
    const nw = textW(S.now, 'now');
    const mx = nowX === null ? 0 : rtl ? W - nowX : nowX;
    return { marks, all, byId: byIdF, ticks, lanes: s.lanes, nowX, nowTx: Math.max(INSET + nw / 2, Math.min(W - INSET - nw / 2, mx)), h: s.h, byLane };
  };
  const T = useMemo(() => (target ? frameOf(target, true) : null), [target, now, rtl, capW, running]);   // eslint-disable-line react-hooks/exhaustive-deps
  const groupBy = (f: Frame) => { const out: FMark[][] = lanes.map(() => []); for (const fm of f.all ?? f.marks) (out[fm.e.lane] ??= []).push(fm); return out; };

  /* ---- the move: one progress for the axis and every mark; at once for now, appends, a resize and reduced motion */
  /* `hidden` and `keys`: the hidden kinds and the legend's keys; only a kind that is a key before and after and changed
   whether it shows is a change to answer with a move (a kind leaving with the items, or arriving, is content) */
  type Meta = { valued: boolean; sigs: string[]; hidden: Set<string>; keys: Set<string>; domain: string; W: number; rtl: boolean; lanes: string; fonts: Fonts };
  const shownChanged = (a: Meta, b: Meta) => [...new Set([...a.hidden, ...b.hidden])].some((k) => a.keys.has(k) && b.keys.has(k) && a.hidden.has(k) !== b.hidden.has(k));
  const st = useRef<{ from: Snap | null; to: Snap | null; P: Spring | null; stop: (() => void) | null; meta: Meta | null; settle: boolean; fresh: boolean }>({ from: null, to: null, P: null, stop: null, meta: null, settle: false, fresh: false });
  const [, rerender] = useState(0);
  const painter = useRef<((s: Snap, final?: boolean) => boolean) | null>(null);
  const m = st.current;
  const laneKey = lanes.map((l) => l.id).join('\u0000');
  /* what this render draws: the move as it is, or the target. A change the move cannot carry (new lanes, a new width,
     direction or fonts) is drawn at once, here and in the effect below */
  const carries = !!m.meta && m.meta.valued === valued && m.meta.lanes === laneKey && m.meta.W === W && m.meta.rtl === rtl && m.meta.fonts === fonts;
  const moving = !!m.P && !!m.from && !!m.to && carries;
  const F = moving ? frameOf(mix(m.from!, m.to!, Math.min(1, Math.max(0, m.P!.value))), false) : T;
  /* the frame last drawn or painted: what the pointer is matched against */
  const lastFrame = useRef<Frame | null>(null);
  /* as committed (#521), unless the painter has painted since this render began: what it painted is then what is on
     the page (React leaves a painted attribute it does not change) */
  const paints = useRef(0), paintsAtRender = paints.current;
  useInsertionEffect(() => { if (paints.current === paintsAtRender) lastFrame.current = F; });
  useIsoLayoutEffect(() => {
    /* no plot (no lanes, or its width not known yet): no move, and nothing kept to move from */
    if (!target) { m.stop?.(); m.stop = null; m.P = null; m.from = m.to = null; m.meta = null; return; }
    const el = box.current;
    const meta: Meta = { valued, sigs, hidden, keys: new Set(present.map((k) => k.key)), domain: explicit ? `${d0},${d1}` : '', W, rtl, lanes: laneKey, fonts };
    const prev = m.meta;
    m.meta = meta;
    const stop = () => { m.stop?.(); m.stop = null; m.P = null; };
    /* drawn at once at the target; a move under way ends there, through the painter's final paint */
    const settleNow = () => { const was = !!m.P; stop(); m.from = m.to = target; if (was) { m.settle = true; rerender((n) => n + 1); } };
    if (!m.to || !prev || !el || prefersReducedMotion(el) || prev.valued !== valued || prev.W !== W || prev.rtl !== rtl || prev.lanes !== meta.lanes || prev.fonts !== fonts) {
      const was = !!m.P;
      stop(); m.from = m.to = target;
      if (was) { m.settle = true; rerender((n) => n + 1); }
      return;
    }
    /* a move's source: its marks take their items as they are now (new parts, words or colours, a running one that has
       ended), those leaving too, which the target does not hold; where they are in the move stays, but for a running one
       that ended: it was drawn to now, and moves from there; leaving, it has no end to move to, and stops at its own */
    const renew = (marks: Map<string, Pos>) => {
      const out = new Map(marks);
      for (const [id, p] of marks) {
        const e = byId.get(id);
        if (!e || e === p.e || e.lane !== p.e.lane || e.form === null) continue;
        out.set(id, { ...p, e, t1: p.e.form !== 'open' || e.form !== 'span' ? p.t1 : target.marks.has(id) ? Math.max(p.t0, now) : e.end!, pn: Math.max(partsN(p), e.parts?.length ?? 0) });
      }
      return out;
    };
    const appended = sigs.length >= prev.sigs.length && prev.sigs.every((s, i) => s === sigs[i]);
    if (!shownChanged(prev, meta) && prev.domain === meta.domain && appended) {
      /* content arriving: drawn at once. A move under way carries on to the new target; what it did not have appears
         where it goes, and a mark the new content moves to another level (or a lane that grows) gets there at once,
         so a running bar never slides into another's place */
      if (m.P && m.from && m.to) {
        const from = renew(m.from.marks), old = m.to.marks;
        for (const [id, p] of target.marks) {
          const f = from.get(id), o = old.get(id);
          if (!f) from.set(id, p);
          else if (!o || o.top !== p.top || o.bar !== p.bar) from.set(id, { ...f, top: p.top, bar: p.bar });
        }
        /* past the cap with what arrived (every mark before and after, each once): settled at once */
        if (cost3(from, target.marks) > 3 * MOVE_MAX) { settleNow(); return; }
        const lanesFrom = m.from.lanes.map((l, i) => (m.to!.lanes[i] && target.lanes[i] && (m.to!.lanes[i].h !== target.lanes[i].h || m.to!.lanes[i].top !== target.lanes[i].top) ? target.lanes[i] : l));
        m.from = { ...m.from, marks: from, lanes: lanesFrom }; m.to = target;
        rerender((n) => n + 1);
      } else m.from = m.to = target;
      return;
    }
    const p0 = m.P ? Math.min(1, Math.max(0, m.P.value)) : 1;
    const at = m.P && m.from ? mix(m.from, m.to, p0) : m.to, from = { ...at, marks: renew(at.marks) };
    /* too many marks to paint each frame (those drawn before and after, each once): drawn at once, as for reduced motion */
    if (cost3(from.marks, target.marks) > 3 * MOVE_MAX) { settleNow(); return; }
    m.from = from;
    m.to = target;
    /* the personality's smooth pace, never past the end (a scale swinging past would misread the times mid-way) */
    m.P = new Spring(0, { response: motionFor(el).smooth.response, damping: 1 });
    m.P.target = 1;
    m.fresh = true;
    rerender((n) => n + 1);
    m.stop ??= loop((dt) => {
      const P = m.P;
      if (!P || !m.from || !m.to) { m.stop = null; return false; }
      /* reduced motion turned on while it runs: the move ends at its target at once */
      if (prefersReducedMotion(box.current ?? el)) { m.P = null; m.from = m.to; m.stop = null; m.settle = true; rerender((n) => n + 1); return false; }
      P.step(dt);
      if (Math.abs(1 - P.value) < 0.001 && Math.abs(P.velocity) < 0.01) { m.P = null; m.from = m.to; m.stop = null; m.settle = true; rerender((n) => n + 1); return false; }
      const s = mix(m.from, m.to, Math.min(1, Math.max(0, P.value)));
      if (!painter.current?.(s)) rerender((n) => n + 1);
      return true;
    });
  }, [target]);
  useIsoLayoutEffect(() => () => { st.current.stop?.(); st.current.stop = null; st.current.P = null; }, []);

  /* mirrored right to left: the marks by a transform of their group; text and hit areas placed on the mirrored side */
  const X = (x: number) => (rtl ? W - x : x);
  const flip = (a: 'start' | 'end') => (rtl ? (a === 'start' ? 'end' : 'start') : a);
  /* (never quite 0 wide, where a crowd's marks share a middle: a move scales the button from this width; the 0.02 px
     it may reach over a neighbour is about the least a browser lays out) */
  const hitBox = (fm: FMark) => ({ left: rtl ? W - fm.hit[0] - fm.hit[1] : fm.hit[0], top: fm.hit[2], width: Math.max(fm.hit[1], 0.02) });
  const isShown = (id: string | null | undefined): id is string => id !== null && id !== undefined && !!T?.byId.has(id);

  /* ---- what is active (pointer, keys or focus), which bar has keyboard focus (its ring), and the tab stop */
  const [active, setActive] = useState<string | null>(null);
  const [kbd, setKbd] = useState(false);
  /* the picture holds the focus: its keyboard ring is drawn only then */
  const [plotFocus, setPlotFocus] = useState(false);
  const [focused, setFocused] = useState<string | null>(null);
  const [ringId, setRingId] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const [said, setSaid] = useState({ text: '', at: 0 });
  if (active !== null && T && !T.byId.has(active)) setActive(null);
  /* Escape puts the pointer's details away wherever the focus is (WCAG 1.4.13, as the other charts): a hovering
     pointer's, not those of an item a touch tapped, which stay until a tap elsewhere */
  const [tapped, setTapped] = useState(false);
  const hold = useTipHold(box, null, !kbd && !tapped);
  const tips = useHoverEscape(box, active, !kbd && !tapped, () => setActive(null), (id) => !!T?.byId.has(id), hold);
  /* where the last focused bar was (lane and start), to find its nearest neighbour once it is gone */
  const focusInfo = useRef<{ id: string; laneId: string; start: number } | null>(null);
  const shownIn = (lane: number) => (laneLists[lane] ?? []).filter((e) => isShown(e.item.id));
  const nearestTo = (info: { laneId: string; start: number } | null) => {
    if (!info) return undefined;
    const lane = lanes.findIndex((l) => l.id === info.laneId);
    if (lane < 0) return undefined;
    let best: string | undefined, bd = Infinity;
    for (const e of shownIn(lane)) { const d = Math.abs(e.item.startedAt - info.start); if (d < bd) { bd = d; best = e.item.id; } }
    return best;
  };
  const firstShown = () => orderAll.find((id) => isShown(id));
  /* focus inside: the focused bar holds the stop; else the chosen one, the last focused, its nearest neighbour, the first */
  const tabStop = isShown(focused) ? focused : isShown(chosen) ? chosen : isShown(last) ? last : nearestTo(focusInfo.current) ?? firstShown();
  const hitEl = (id: string) => { for (const b of box.current?.querySelectorAll<HTMLButtonElement>('button[data-id]') ?? []) if (b.dataset.id === id) return b; return null; };
  /* its button drawn and showing (in a move, one outside the domain is there but hidden, and takes no focus) */
  const canFocus = (id: string) => { const b = hitEl(id); return !!b && b.style.visibility !== 'hidden'; };
  const focusItem = (id: string) => { const el = hitEl(id); if (!el) return; el.focus(); el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); };
  /* the focus a commit takes away. Given back only when three things hold: the chart owned the focus going into the
     commit (a bar was focused, and no blur has handed it on); this commit removed that bar's button or an element
     holding it, as the DOM records it (a move is a removal and an insertion; a mutation observer on the plot, read in
     the commit, is the record); and the focus is now on the page (nothing, the body, or the host of the shadow root the
     chart is in). It goes back to the same bar if it still shows, else to the nearest bar in its lane, else to the
     first; in a move whose frame does not show that bar's button yet, it waits until one does (unless the focus goes
     elsewhere first). The bars turned into a picture, the focus goes to the picture. Otherwise the focused
     bar and its ring are forgotten (and the picture's keyboard item with them), so no stale ring or tooltip is left */
  const focusedId = useRef<string | null>(null);
  /* the button that was focused (after a replacement, the bar's new button is another element) */
  const focusedAt = useRef<Element | null>(null);
  const pending = useRef<string | null>(null);
  /* the plot's removals, watched while a bar is focused or a recovery waits */
  const watch = useRef<{ mo: MutationObserver; on: Element } | null>(null);
  const takeRemoved = () => { const w = watch.current; if (!w) return [] as Node[]; const out: Node[] = []; for (const r of w.mo.takeRecords()) out.push(...r.removedNodes); return out; };
  const watchPlot = () => {
    const el = box.current;
    if (!el || typeof MutationObserver === 'undefined') return;
    if (watch.current?.on === el) return;
    watch.current?.mo.disconnect();
    const mo = new MutationObserver(() => {});
    mo.observe(el, { childList: true, subtree: true });
    watch.current = { mo, on: el };
  };
  const unwatch = () => { watch.current?.mo.disconnect(); watch.current = null; };
  const forgetBar = () => { focusedId.current = null; focusedAt.current = null; pending.current = null; };
  useIsoLayoutEffect(() => () => unwatch(), []);
  useIsoLayoutEffect(() => {
    /* what this commit removed (records of an earlier commit were read, and dropped, by that commit's run) */
    const removed = takeRemoved();
    const el = box.current, f = focusedId.current;
    if (f === null && pending.current === null) { unwatch(); return; }
    const d = el?.ownerDocument ?? document, host = el && (el.getRootNode() as ShadowRoot).host;
    const page = (x: Element | null) => !x || x === d.body || x === d.documentElement || (!!host && x === host);
    const onPage = () => page(el ? activeIn(el) : null) && page(deepActive(d));
    const forget = () => {
      forgetBar(); unwatch();
      setFocused(null); setRingId(null);
      if (!actionable) { setKbd(false); setActive(null); }
    };
    /* a move started or turned in this commit (the effect above), which drew what was before it: the move's own first
       frame is drawn at once after, and a button may be hidden in it, so the focus waits for that one */
    const starting = m.fresh;
    m.fresh = false;
    if (pending.current !== null) {
      /* the move turned to a target without that bar: the nearest one there instead */
      if (T && !T.byId.has(pending.current)) pending.current = nearestTo(focusInfo.current) ?? firstShown() ?? pending.current;
      const id = pending.current;
      if (!starting && canFocus(id) && onPage()) { pending.current = null; focusItem(id); return; }
      if ((moving || starting) && onPage()) { watchPlot(); return; }
      /* the focus went elsewhere, or the move ended without that button: dropped, its ring with it */
      pending.current = null;
      if (f === null) { forget(); return; }
    }
    /* the focus still in the plot: on a bar, kept watching; on the plot itself (the picture), the bar is let go */
    if (el && holdsFocus(el)) {
      if (activeIn(el) === el) { forgetBar(); unwatch(); setFocused(null); setRingId(null); } else watchPlot();
      return;
    }
    const btn = focusedAt.current;
    const took = !!btn && (!btn.isConnected || removed.some((n) => n === btn || n.contains(btn)));
    if (took && onPage()) {
      if (!actionable) {
        /* the bars became a picture: the focus goes to it, its keyboard item kept */
        forgetBar(); unwatch(); setFocused(null); setRingId(null);
        if (el && el.tabIndex >= 0) { el.focus(); return; }
        setKbd(false); setActive(null);
        return;
      }
      const to = T?.byId.has(f!) ? f! : nearestTo(focusInfo.current) ?? firstShown();
      if (to !== undefined && !starting && canFocus(to)) { focusItem(to); return; }
      if (to !== undefined && (moving || starting)) { focusedId.current = null; focusedAt.current = null; pending.current = to; watchPlot(); setFocused(null); return; }
    }
    forget();
  });
  const choose = (e: Entry) => {
    /* the item as the app gave it (on a value axis, not the inner one) */
    const given = itemsIn[e.i] as never;
    onItemActivate?.(given);
    if (selectable && chosen !== e.item.id) { setChosen(e.item.id); onSelectedChange?.(e.item.id, given); }
  };
  const onBarKey = (ev: KeyboardEvent<HTMLElement>, id: string) => {
    /* the item as it is now (a drawing kept from before may hold an older reading of it) */
    const ce = T?.byId.has(id) ? byId.get(id) : undefined;
    if (!ce) return;
    const cur = { e: ce };
    const list = shownIn(cur.e.lane).map((e) => e.item.id), k = list.indexOf(id), ctrl = ev.ctrlKey || ev.metaKey;
    const fwd = rtl ? 'ArrowLeft' : 'ArrowRight', back = rtl ? 'ArrowRight' : 'ArrowLeft';
    let next: string | undefined;
    if (ev.key === fwd) next = list[k + 1];
    else if (ev.key === back) next = list[k - 1];
    else if (ev.key === 'Home') next = ctrl ? firstShown() : list[0];
    else if (ev.key === 'End') next = ctrl ? [...orderAll].reverse().find((x) => isShown(x)) : list[list.length - 1];
    else if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      /* the next lane with a bar, then the one there overlapping this one's start, else the nearest start (the earlier
         on a tie) */
      const dir = ev.key === 'ArrowUp' ? -1 : 1, s = cur.e.item.startedAt;
      let L = cur.e.lane + dir;
      while (L >= 0 && L < laneLists.length && shownIn(L).length === 0) L += dir;
      if (L >= 0 && L < laneLists.length) {
        const cands = shownIn(L);
        const endOf = (e: Entry) => (e.form === 'open' ? Math.max(e.item.startedAt, now) : e.form === 'span' ? e.end! : e.item.startedAt);
        /* overlapping it as the levels count (an end is not part of its span; an instant only at its own time) */
        let best = cands.find((e) => e.item.startedAt <= s && (s < endOf(e) || (endOf(e) === e.item.startedAt && s === e.item.startedAt)));
        if (!best) for (const e of cands) { const d = Math.abs(e.item.startedAt - s), bd = best ? Math.abs(best.item.startedAt - s) : Infinity; if (d < bd || (d === bd && best && e.item.startedAt < best.item.startedAt)) best = e; }
        next = best?.item.id;
      }
    } else return;
    ev.preventDefault();
    if (next !== undefined && next !== id) focusItem(next);
  };
  /* an item as a key announces it, a running one as it stood at `at` */
  const sayItem = (e: Entry, at: number) => `${saidOf(e).name}: ${describe(e, at)}`;
  /* the plot as a picture: → (↓) to the next item by start across lanes, ← (↑) back (mirrored right to left), Home/End,
     Escape clears (with none, it is left to what is around, a dialog); the active item announced */
  const onPlotKey = (ev: KeyboardEvent<HTMLDivElement>) => {
    const order = orderAll.filter((id) => isShown(id)), n = order.length, k = active === null ? -1 : order.indexOf(active), key = ev.key;
    const fwd = rtl ? 'ArrowLeft' : 'ArrowRight', back = rtl ? 'ArrowRight' : 'ArrowLeft';
    let nx: number | null | undefined;
    if (key === fwd || key === 'ArrowDown') nx = k < 0 ? 0 : Math.min(n - 1, k + 1);
    else if (key === back || key === 'ArrowUp') nx = k < 0 ? n - 1 : Math.max(0, k - 1);
    else if (key === 'Home') nx = 0;
    else if (key === 'End') nx = n - 1;
    else if (key === 'Escape' && active !== null) nx = null;
    if (nx === undefined) return;
    ev.preventDefault();
    setKbd(true);
    const id = nx !== null && nx >= 0 && nx < n ? order[nx] : null, e = id !== null ? byId.get(id) : undefined;
    setActive(id);
    /* said once, as the key moves there (a running item's time so far does not rewrite it every tick) */
    setSaid({ text: e ? sayItem(e, now) : '', at: now });
  };
  /* the mark under the pointer, by its hit area in the frame last drawn or painted */
  const markAt = (ev: ReactPointerEvent<HTMLDivElement>) => {
    const f = lastFrame.current;
    if (!f) return null;
    const { x, y } = localPoint(ev, ev.currentTarget);
    for (const fm of f.marks) { const b = hitBox(fm); if (fm.op > 0.5 && x >= b.left && x <= b.left + b.width && y >= b.top && y <= b.top + LEVEL) return fm.id; }
    return null;
  };
  /* the buttons' events, taken by the plot */
  const hitOfEvent = (ev: { target: EventTarget | null }) => {
    const b = (ev.target as Element | null)?.closest?.('button[data-id]') as HTMLButtonElement | null;
    return b && box.current?.contains(b) ? b : null;
  };
  const buttonEvents = actionable ? {
    onClick: (ev: ReactMouseEvent<HTMLDivElement>) => { const b = hitOfEvent(ev), e = b && byId.get(b.dataset.id!); if (e) choose(e); },
    onKeyDown: (ev: KeyboardEvent<HTMLDivElement>) => {
      const b = hitOfEvent(ev);
      if (!b) return;
      /* a key on a focused bar while a hovering pointer's details show: Escape puts them away (taken: not also a dialog
         around it), the focus and its ring staying; the window's listener leaves keys on the plot to this */
      if (ev.nativeEvent.isComposing || ev.keyCode === 229) return;   /* a key that ends an IME composition, as the window's */
      const hovered = !kbd && !tapped && active !== null;
      tips.keyed(ev, hovered ? active : null);
      if (hovered && ev.key === 'Escape') { ev.preventDefault(); setActive(null); return; }
      /* a key that moved the focus to another bar makes the item the keys' (a touch's tap is over); one at an end did not */
      const was = activeIn(b);   /* in the bar's own root (a shadow root's, not its host) */
      onBarKey(ev, b.dataset.id!);
      if (activeIn(b) !== was) setTapped(false);
    },
    onFocus: (ev: ReactFocusEvent<HTMLDivElement>) => {
      const b = hitOfEvent(ev);
      if (!b) return;
      const id = b.dataset.id!, e = byId.get(id);
      focusedId.current = id; focusedAt.current = b; pending.current = null; watchPlot(); setFocused(id); setLast(id);
      if (e && e.lane >= 0) focusInfo.current = { id, laneId: lanes[e.lane].id, start: e.item.startedAt };
      const visible = (() => { try { return b.matches(':focus-visible'); } catch { return true; } })();
      setRingId(visible ? id : null);
      if (visible) { setKbd(true); setActive(id); }
    },
    onBlur: (ev: ReactFocusEvent<HTMLDivElement>) => {
      const b = hitOfEvent(ev);
      if (!b) return;
      const id = b.dataset.id!, to = ev.relatedTarget as Node | null;
      setActive((a) => (a === id ? null : a));
      if (to && box.current?.contains(to)) return;
      setRingId(null);
      /* handed to another control: the chart no longer owns the focus (with none named, as when a commit takes the
         button away, the check waits for the microtask below) */
      if (to) { forgetBar(); setFocused(null); return; }
      /* focus left the chart (not a bar taken away, which the recovery above handles) */
      queueMicrotask(() => {
        if (!b.isConnected) return;
        if (!holdsFocus(box.current)) { focusedId.current = null; setFocused(null); }
      });
    },
    onPointerMove: (ev: ReactPointerEvent<HTMLDivElement>) => {
      if (ev.pointerType === 'touch') return;
      const was = hold.on || !!hold.away;
      if (hold.holds(ev) || !was) return;
      const b = hitOfEvent(ev), id = b ? b.dataset.id! : null;
      if (tips.shows(id)) { setKbd(false); setActive(id); }
    },
    onPointerLeave: (ev: ReactPointerEvent<HTMLDivElement>) => { if (hold.on || hold.away) hold.leave(ev, () => { tips.left(); setActive(null); }); },
    onPointerOver: (ev: ReactPointerEvent<HTMLDivElement>) => { const b = hitOfEvent(ev); if (b && !hold.holds(ev) && tips.shows(b.dataset.id!)) { setKbd(false); setTapped(ev.pointerType === 'touch'); setActive(b.dataset.id!); } },
    onPointerOut: (ev: ReactPointerEvent<HTMLDivElement>) => {
      const b = hitOfEvent(ev);
      if (!b || ev.pointerType === 'touch' || (ev.relatedTarget instanceof Node && b.contains(ev.relatedTarget))) return;
      /* on the way to the tooltip it stays; off the tooltip, straight from a button it covers, it goes */
      const was = hold.on;
      if (hold.holds(ev)) return;
      const id = b.dataset.id!; tips.left();
      setActive((a) => (was || a === id ? (ringId === a ? a : null) : a));
    },
    onPointerDown: (ev: ReactPointerEvent<HTMLDivElement>) => { tips.left(); const b = hitOfEvent(ev); if (b && ev.pointerType === 'touch') { setKbd(false); setTapped(true); setActive(b.dataset.id!); } },
  } : {};
  /* the ring: the focused bar's while focus is visible on it, or the picture's active item picked by key */
  const ring = actionable ? (isShown(ringId) ? ringId : null) : kbd && plotFocus && isShown(active) ? active : null;
  /* an item picked by key is brought into view (the plot may scroll under its axis) */
  useIsoLayoutEffect(() => { if (ring !== null && !actionable) box.current?.querySelector('.sg-spanchart__focus')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [ring]);

  /* ---- painting a frame of a move (#85): what React drew, set to the move as it is now; the nodes are collected once
     per commit, the buttons moved and sized by transforms */
  const nodes = useRef<Nodes | null>(null);
  useIsoLayoutEffect(() => {
    nodes.current = null;
    /* a move over: its last painted values give way to the target as React drew it (see the painter's `final`) */
    if (m.settle) { if (m.P) m.settle = false; else if (F === T && target) { m.settle = false; painter.current?.(target, true); } }
    /* a commit during a move (a focus, a tick of now): painted over at once, so no attribute React left alone (a button's
       scale) stands beside one it wrote (its width) */
    else if (moving && m.P && m.from && m.to) painter.current?.(mix(m.from, m.to, Math.min(1, Math.max(0, m.P.value))));
  });
  const collect = (root: HTMLElement): Nodes => {
    const marks = new Map<string, MarkNodes>(), caps = new Map<string, Element>(), hits: Nodes['hits'] = new Map(), grid = new Map<string, Element[]>(), seps = new Map<number, Element>();
    for (const g of root.querySelectorAll<SVGGElement>('g[data-sid]')) marks.set(g.dataset.sid!, { g, body: g.querySelector('[data-part="body"]'), ring: g.querySelector('[data-part="ring"]'), sheen: g.querySelector('[data-part="sheen"]'), glyph: g.querySelector('[data-part="glyph"]'), clip: g.querySelector('[data-part="clip"]'), segs: [...g.querySelectorAll<SVGElement>('[data-seg]')], sheens: [...g.querySelectorAll<SVGElement>('[data-sheen]')] });
    for (const el of root.querySelectorAll<SVGTextElement>('text[data-cap]')) caps.set(el.dataset.cap!, el);
    for (const b of root.querySelectorAll<HTMLButtonElement>('button[data-id]')) hits.set(b.dataset.id!, { el: b, w0: parseFloat(b.style.width) || 1 });
    for (const el of root.querySelectorAll<SVGElement>('[data-t]')) { const k = el.getAttribute('data-t')!; grid.set(k, [...(grid.get(k) ?? []), el]); }
    for (const el of root.querySelectorAll('line[data-sep]')) seps.set(+el.getAttribute('data-sep')!, el);
    return { marks, caps, hits, grid, labels: [...root.querySelectorAll<HTMLElement>('.sg-spanchart__lane')], seps, now: [...root.querySelectorAll('[data-now]')], nowText: root.querySelector('.sg-spanchart__now-text'), focus: root.querySelector('.sg-spanchart__focus'), tip: root.querySelector<HTMLElement>('.sg-spanchart__tip') };
  };
  /* `final`: the move is over (ended or cut short) and React has drawn its target. Painted once more at the target, every
     painted attribute is left as React drew it, the buttons with their widths and no scale, so React's next changes
     start from what is on the page */
  const paint = (s: Snap, final = false): boolean => {
    const root = frameRef.current;
    if (!root) return true;
    const n = (nodes.current ??= collect(root));
    const f = frameOf(s, false);
    painted.current = f;
    const seen = new Set<string>();
    for (const fm of f.marks) {
      const mk = n.marks.get(fm.id);
      if (!mk) return false;
      seen.add(fm.id);
      setAttrs(mk.g, { opacity: fm.op < 1 ? fm.op.toFixed(3) : null, display: null });
      setAttrs(mk.body, { d: fm.d });
      if (mk.ring) setAttrs(mk.ring, { d: chosenPath(fm.e, fm.s, fm.y) });
      if (mk.sheen) setAttrs(mk.sheen, { d: fm.d });
      /* the segments as this frame splits them, on the nodes React drew (room for any split while a move runs; when
         not split, the segment nodes are hidden, the body draws the fill and the chosen sheen covers the whole bar), each
         with its geometry, colour and whether it shows */
      if (mk.segs.length) {
        const runs = fm.segs ?? [], whole = [{ x0: fm.s.x0, x1: fm.s.x1 }];
        if (runs.length > mk.segs.length) return false;
        setAttrs(mk.g, { 'data-split': fm.segs ? '' : null });
        setAttrs(mk.clip, { d: fm.d });
        const at = (sg: { x0: number; x1: number } | undefined): Record<string, string | number | null> => (sg ? { x: +sg.x0.toFixed(2), y: fm.y, width: +Math.max(0, sg.x1 - sg.x0).toFixed(2), display: null } : { display: 'none' });
        mk.segs.forEach((el, k) => {
          const sg = runs[k];
          setAttrs(el, at(sg));
          if (sg && el.style.getPropertyValue('--_c') !== sg.color) el.style.setProperty('--_c', sg.color);
          setAttrs(mk.sheens[k], at((fm.segs ?? whole)[k]));
        });
      } else if (fm.segs) return false;
      /* its reserved nodes gone with the move, cut short while it was split */
      else if (final) setAttrs(mk.g, { 'data-split': null });
      if (fm.s.glyph !== null && !mk.glyph) return false;
      if (mk.glyph) setAttrs(mk.glyph, fm.s.glyph !== null ? { transform: `translate(${fm.s.glyph} ${fm.y + BAR / 2})`, display: null } : { display: 'none' });
      const cap = n.caps.get(fm.id);
      if (!!cap !== !!fm.cap) return false;
      if (cap && fm.cap) setAttrs(cap, { x: X(fm.cap.x), y: fm.cap.y, 'text-anchor': flip(fm.cap.anchor), opacity: fm.op < 1 ? fm.op.toFixed(3) : null, display: null });
      const hit = n.hits.get(fm.id);
      /* moved and sized by a transform from the width React drew it at: no layout while a move runs */
      if (hit) {
        const b = hitBox(fm);
        if (final) { hit.el.style.width = `${b.width}px`; hit.el.style.transform = `translate(${b.left}px, ${b.top}px)`; }
        else hit.el.style.transform = `translate(${b.left}px, ${b.top}px) scaleX(${(b.width / hit.w0).toFixed(6)})`;
        hit.el.style.visibility = '';
        /* the focus waits for this button (see the recovery above): a commit gives it */
        if (!final && pending.current === fm.id) rerender((n) => n + 1);
      }
    }
    /* marks that do not show in this frame (outside the domain as it moves): their captions and buttons with them */
    for (const [id, mk] of n.marks) {
      if (seen.has(id)) continue;
      setAttrs(mk.g, { display: 'none' });
      const cap = n.caps.get(id), hit = n.hits.get(id);
      if (cap) setAttrs(cap, { display: 'none' });
      if (hit) hit.el.style.visibility = 'hidden';
    }
    if (n.focus && ring !== null) { const fm = f.byId.get(ring); setAttrs(n.focus, fm ? { d: focusPath(fm.e, fm.s, fm.y), display: null } : { display: 'none' }); }
    for (const t of f.ticks) {
      const g = n.grid.get(String(t.t));
      /* (an empty target draws no axis; the rest is still set) */
      if (!g) { if (final) continue; return false; }
      for (const el of g) {
        setAttrs(el, { opacity: t.o < 1 ? t.o.toFixed(3) : null });
        const line = el.querySelector('line'), text = el.querySelector('text');
        if (line) setAttrs(line, { x1: Math.round(X(t.x)) + 0.5, x2: Math.round(X(t.x)) + 0.5 });
        if (text) setAttrs(text, { x: X(t.tx) });
      }
    }
    /* the now line, its stubs over and under the plot and "Now", with the bars they end */
    for (const el of n.now) setAttrs(el, f.nowX === null ? { visibility: 'hidden' } : { x1: X(f.nowX), x2: X(f.nowX), visibility: null });
    if (n.nowText) setAttrs(n.nowText, { x: f.nowTx, visibility: f.nowX === null ? 'hidden' : null });
    f.lanes.forEach((l, i) => {
      const lab = n.labels[i];
      if (lab) lab.style.transform = `translateY(${laneLabelTop(l)}px)`;
      const sep = n.seps.get(i);
      if (sep) setAttrs(sep, { y1: Math.round(l.top) + 0.5, y2: Math.round(l.top) + 0.5 });
    });
    if (active !== null && n.tip) {
      const fm = f.byId.get(active);
      if (fm) Object.assign(n.tip.style, tipPlace(fm, f.h));
    }
    return true;
  };
  /* the painter as committed (#521): a render thrown away does not change what a running move paints. The frame it
     painted is the one hit-tested only once all of it is on the page (one it could not paint whole asks React to draw
     it instead) */
  const painted = useRef<Frame | null>(null);
  useInsertionEffect(() => {
    painter.current = (s, final) => {
      painted.current = null;
      const ok = paint(s, final);
      if (ok && painted.current) { lastFrame.current = painted.current; paints.current++; }
      return ok;
    };
  });

  /* ---- the entrance: each bar grows from its start, lane by lane; the captions and the now line fade in after */
  useIsoLayoutEffect(() => {
    const el = box.current;
    if (!el || measured === null) return;
    const svg = el.querySelector('svg');
    if (!svg) return;
    if (prefersReducedMotion(el)) { fade(frameRef.current ?? el, 0, 1, timing.appear); return; }
    const grow = { response: motionFor(el).smooth.response, damping: 1 }, growMs = springTiming(grow, el).duration;
    /* the captions and the now line fade in once the last bar has grown */
    let grown = 0;
    svg.querySelectorAll<SVGGElement>('g[data-sid]').forEach((g) => {
      const delay = Math.min(+(g.dataset.lane ?? 0) * 40, 300);
      grown = Math.max(grown, delay + growMs);
      animate(g, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], grow, { delay, fill: 'backwards' });
    });
    frameRef.current?.querySelectorAll<SVGElement>('.sg-spanchart__caption:not([data-probe]), .sg-spanchart__now, .sg-spanchart__now-text').forEach((n) => {
      animate(n, [{ opacity: 0 }, { opacity: 1 }], 'gentle', { delay: grown, fill: 'backwards' });
    });
  }, [measured !== null]);

  const laneLabelTop = (l: LanePos | undefined) => (l ? l.bar + BAR / 2 - 9 : 0);
  /* the tooltip under the hit area, or over it (and over a running bar's caption) in the plot's lower half; from the hit
     area's start, or back from its end in the last 40 % of the plot; kept inside the plot by its width, read once it is
     drawn */
  const tipW = useRef(0);
  const tipPlace = (fm: FMark, h: number): Partial<CSSStyleDeclaration> => {
    const b = hitBox(fm), under = fm.hit[2] + LEVEL / 2 < h / 2, toEnd = b.left + b.width / 2 > W * 0.6, w = Math.min(tipW.current, W);
    const left = Math.max(0, Math.min(W - w, toEnd ? b.left + b.width - w : b.left));
    /* over a running bar, above its caption too ("Running" stays readable) */
    const above = fm.cap ? Math.min(b.top, fm.cap.y - CAP / 2) : b.top;
    return { left: `${left}px`, top: `${under ? b.top + LEVEL + 6 : above - 6}px`, transform: under ? 'none' : 'translateY(-100%)' };
  };

  /* ---- words for the active item */
  const activeEntry = active !== null ? byId.get(active) : undefined;
  /* what a key moved to, as it was said (a running item's time so far does not rewrite it): dropped once the item has gone or it, the
     axis, the language or the way of writing has changed since, so no old words stay */
  if (said.text && (!activeEntry || said.text !== sayItem(activeEntry, said.at))) setSaid({ text: '', at: 0 });
  const announce = !actionable && kbd && activeEntry ? said.text : '';

  /* the height held before the width is known (the server, the first render): one level a lane, and a caption line for
     a lane with a running item */
  const rough = useRoughLanes(lanes, drawable);
  const activeF = active !== null ? F?.byId.get(active) : undefined;
  const showTip = !!activeF && !!activeEntry && (!moving || activeF.op > 0.5);
  useIsoLayoutEffect(() => {
    const tip = frameRef.current?.querySelector<HTMLElement>('.sg-spanchart__tip');
    if (!tip || !activeF) return;
    const w = tip.offsetWidth + 0.5;   /* (whole px: the drawn width can be up to half a px more) */
    if (w !== tipW.current) { tipW.current = w; Object.assign(tip.style, tipPlace(activeF, F?.h ?? 0)); }
  });

  /* nothing to draw: no item on a lane, or none in the domain */
  const nothing = drawable.length === 0 || (T !== null && T.marks.length === 0);
  /* shown as empty only once no move runs: the marks leaving for an empty target fade out first */
  const empty = nothing && !moving;
  /* the marks by lane: the target's lists kept while a lane does not change; a move's drawn afresh */
  const laneMarks = F ? (F === T && T.byLane ? T.byLane : groupBy(F)) : [];
  /* the buttons' and descriptions' lists kept only while there are buttons, and only for the lanes there are; with no
     lanes, nothing is kept (the empty figure holds no items, words or drawing) */
  const buttons = !!(F && T && actionable && !nothing);
  if (!buttons) { hitLists.current.clear(); descLists.current.clear(); }
  else { trimTo(hitLists.current, laneMarks.length); trimTo(descLists.current, (T!.byLane ?? laneMarks).length); }
  if (lanes.length === 0) { packCache.current.clear(); posCache.current.clear(); laneFm.current.clear(); }
  useIsoLayoutEffect(() => { (globalThis as { [PROBE]?: (c: SpanProbe) => void })[PROBE]?.({ pack: packCache.current, pos: posCache.current, drawn: laneFm.current, rows: rowLists.current, hits: hitLists.current, descs: descLists.current, said: saidCache.current.map, move: st.current }); });

  trimTo(rowLists.current, tableGroups.length);
  const table = (
    <div className="sg-visually-hidden"><table className="sg-spanchart__table">
      <caption>{label}</caption>
      {/* the corner, over the rows' own headers, is an empty data cell: a header with no name names nothing */}
      <thead><tr><td />{[S.lane, ...(valued ? [S.valueStart, S.valueEnd, S.width] : [S.start, S.end, S.duration, S.status]), ...(kindCol ? [words.chartSeriesColumn] : []), ...(partsCol ? [S.parts] : [])].map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
      <tbody>{tableGroups.map((g, i) => <LaneRows key={i} rows={perLane(rowLists.current, i, [g, saidCache.current.map, kindCol, partsCol, g.some((e) => e.form === 'open') ? now : 0, valued], () => g.map((e) => ({ key: e.i, head: e.item.label, cells: cellsOf(e) })))} />)}</tbody>
    </table></div>
  );

  /* ---- no lanes: the chart's empty figure, and what items there are in its table */
  if (lanes.length === 0) {
    return (
      <ChartChrome label={words.chartEmpty(label)} locale={locale} series={[]} hidden={hidden} toggle={toggle} legend={false} announce="" caption={caption} className={cx('sg-spanchart', className)} style={style} fref={fref} attrs={rest} table={entries.length ? table : null}>
        <div className="sg-spanchart__empty">{S.noData}</div>
      </ChartChrome>
    );
  }

  const lanesPos = F?.lanes ?? rough.lanes;
  const H = F?.h ?? rough.h;
  const scroll = maxHeight !== undefined;
  const frameStyle = {
    ...(laneWidth !== undefined ? { gridTemplateColumns: `${typeof laneWidth === 'number' ? `${laneWidth}px` : laneWidth} minmax(0, 1fr)` } : {}),
    ...(scroll ? { maxHeight: typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight } : {}),
  } as CSSProperties;
  const descId = (e: Entry) => `${gid}-d${e.i}`;
  /* a lane's buttons: a mark leaving in a move has none; the words come from the items as they are now */
  const hitsOf = (fms: FMark[]) => {
    const list: HitProps[] = [];
    for (const fm of fms) { const e = T!.byId.has(fm.id) ? byId.get(fm.id) : undefined; if (!e) continue; const b = hitBox(fm); list.push({ id: fm.id, left: b.left, top: b.top, width: b.width, name: saidOf(e).name, desc: descId(e), off: fm.off }); }
    return list;
  };
  const chosenLane = chosen !== null ? byId.get(chosen)?.lane ?? -1 : -1;
  const tabLane = tabStop !== undefined ? byId.get(tabStop)?.lane ?? -1 : -1;
  const ringF = ring !== null ? F?.byId.get(ring) ?? F?.all?.find((fm) => fm.id === ring) : undefined;

  const marksSvg = F && (
    <svg className="sg-spanchart__svg" width={W} height={H} aria-hidden="true">
      <defs>
        <linearGradient id={`${gid}-sheen`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.38" /><stop offset="0.55" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      {F.ticks.map((t) => <g key={t.t} data-t={t.t} opacity={t.o < 1 ? t.o.toFixed(3) : undefined}><line className="sg-chart__grid" x1={Math.round(X(t.x)) + 0.5} x2={Math.round(X(t.x)) + 0.5} y1={0} y2={H} /></g>)}
      {lanesPos.map((l, i) => i > 0 && <line key={i} data-sep={i} className="sg-chart__grid" x1={0} x2={W} y1={Math.round(l.top) + 0.5} y2={Math.round(l.top) + 0.5} />)}
      {running && <line data-now="plot" className="sg-spanchart__now" x1={X(F.nowX ?? 0)} x2={X(F.nowX ?? 0)} y1={0} y2={H} visibility={F.nowX === null ? 'hidden' : undefined} />}
      <g transform={rtl ? `translate(${W} 0) scale(-1 1)` : undefined}>
        {laneMarks.map((fms, i) => <LaneMarks key={lanes[i]?.id ?? i} fms={fms} chosen={chosenLane === i ? chosen : null} gid={gid} />)}
        {ringF && <path data-part="focus" className="sg-spanchart__focus" display={ringF.off ? 'none' : undefined} d={focusPath(ringF.e, ringF.s, ringF.y)} />}
      </g>
      {(F.all ?? F.marks).map((fm) => fm.cap && <text key={fm.id} data-cap={fm.id} display={fm.off ? 'none' : undefined} className="sg-spanchart__caption" x={X(fm.cap.x)} y={fm.cap.y} textAnchor={flip(fm.cap.anchor)} dominantBaseline="central" opacity={fm.op < 1 ? fm.op.toFixed(3) : undefined}>{capWord}</text>)}
    </svg>
  );

  return (
    <ChartChrome label={label} locale={locale} series={present} hidden={hidden} toggle={toggle} legend={legend} announce={announce} caption={caption} className={cx('sg-spanchart', className)} style={style} fref={fref} attrs={rest}
      table={table}>
      <div ref={frameRef} className="sg-spanchart__frame" data-scroll={scroll || undefined} data-actionable={actionable || undefined} style={frameStyle}>
        <div className="sg-spanchart__corner" aria-hidden="true" />
        <div className="sg-spanchart__axis" aria-hidden="true">
          {F && !empty && (
            <svg width={W} height={AXIS_H}>
              <text data-probe="tick" className="sg-chart__tick" visibility="hidden">0</text>
              <text data-probe="cap" className="sg-spanchart__caption" visibility="hidden">{capWord}</text>
              {F.ticks.map((t) => <g key={t.t} data-t={t.t} opacity={t.o < 1 ? t.o.toFixed(3) : undefined}><line className="sg-chart__grid" x1={Math.round(X(t.x)) + 0.5} x2={Math.round(X(t.x)) + 0.5} y1={AXIS_H - 4} y2={AXIS_H} /><text className="sg-chart__tick" x={X(t.tx)} y={12} textAnchor="middle">{t.label}</text></g>)}
              {running && <line data-now="axis" className="sg-spanchart__now" x1={X(F.nowX ?? 0)} x2={X(F.nowX ?? 0)} y1={AXIS_H - 4} y2={AXIS_H} visibility={F.nowX === null ? 'hidden' : undefined} />}
            </svg>
          )}
        </div>
        <div className="sg-spanchart__lanes" aria-hidden="true" style={{ height: H }}>
          <div className="sg-spanchart__sizer">{lanes.map((l) => <div key={l.id}>{l.label}</div>)}</div>
          {lanes.map((l, i) => <div key={l.id} data-lane={i} className="sg-spanchart__lane" title={l.label} style={{ transform: `translateY(${laneLabelTop(lanesPos[i] ?? rough.lanes[i])}px)` }}>{l.label}</div>)}
        </div>
        <div ref={boxRef} className="sg-spanchart__plot" style={{ height: H }}
          {...(nothing ? {} : actionable ? { role: 'group', 'aria-label': label, ...buttonEvents } : {
            role: 'img', 'aria-label': label, tabIndex: 0,
            onKeyDown: (ev: KeyboardEvent<HTMLDivElement>) => { tips.keyed(ev, tapped ? null : active); onPlotKey(ev); if (ev.defaultPrevented) setTapped(false); }, onFocus: () => { forgetBar(); setFocused(null); setRingId(null); setPlotFocus(true); }, onBlur: () => { setPlotFocus(false); setActive(null); },
            onPointerMove: (ev: ReactPointerEvent<HTMLDivElement>) => { if (hold.holds(ev)) return; const id = markAt(ev); if (!tips.shows(id)) return; setKbd(false); setTapped(ev.pointerType === 'touch'); setActive(id); },
            onPointerDown: (ev: ReactPointerEvent<HTMLDivElement>) => { tips.left(); setKbd(false); setTapped(ev.pointerType === 'touch'); setActive(markAt(ev)); },
            onPointerLeave: (ev: ReactPointerEvent<HTMLDivElement>) => hold.leave(ev, () => { tips.left(); if (ev.pointerType !== 'touch') setActive(null); }),
            onPointerCancel: () => setActive(null),
          })}>
          {empty ? <div className="sg-spanchart__none">{S.noSpans}</div> : marksSvg}
          {buttons && laneMarks.map((fms, i) => (
            <LaneHits key={lanes[i]?.id ?? i} list={F === T ? perLane(hitLists.current, i, [fms, byId, saidCache.current.map, rtl], () => hitsOf(fms)) : hitsOf(fms)} tab={tabLane === i ? tabStop ?? null : null} current={chosenLane === i ? chosen : null} />
          ))}
          {buttons && <div hidden>{(T!.byLane ?? groupBy(T!)).map((fms, i) => <LaneDescs key={lanes[i]?.id ?? i} list={perLane(descLists.current, i, [fms, byId, saidCache.current.map], () => fms.map((fm) => { const e = byId.get(fm.id)!; return { id: fm.id, dom: descId(e), text: describe(e) }; }))} />)}</div>}
          {showTip && activeF && activeEntry && (
            <div className="sg-chart__tip sg-spanchart__tip" aria-hidden="true" style={tipPlace(activeF, H) as CSSProperties}>
              <div className="sg-chart__tip-title">{activeEntry.item.label}</div>
              <div className="sg-chart__tip-row">{S.lane}<b>{activeEntry.lane >= 0 ? lanes[activeEntry.lane].label : ''}</b></div>
              {activeEntry.kind && <div className="sg-chart__tip-row"><span className="sg-chart__swatch" style={{ background: activeEntry.color }} />{activeEntry.kind.label}</div>}
              {!valued && <div className="sg-chart__tip-row">{S.status}<b>{statusWord(activeEntry.status)}</b></div>}
              <div className="sg-chart__tip-row">{valued ? S.valueStart : S.start}<b><bdi>{saidOf(activeEntry).startTip}</bdi></b></div>
              {activeEntry.end !== undefined && <div className="sg-chart__tip-row">{valued ? S.valueEnd : S.end}<b><bdi>{saidOf(activeEntry).endTip}</bdi></b></div>}
              {activeEntry.form !== 'skip' && <div className="sg-chart__tip-row">{valued ? S.width : S.duration}<b><bdi>{activeEntry.form === 'open' ? S.soFar(soFar(activeEntry, 'short')) : saidOf(activeEntry).durTip}</bdi></b></div>}
              {/* its parts as far as they have run, in order: each kind's swatch (none while that kind is hidden) and name, and its time */}
              {partsNow(activeEntry, now).map((q) => { const d = sizeText(q.t0, q.t1, 'short'); return <div key={q.p.i} className="sg-chart__tip-row">{!hidden.has(q.p.kind.key) && <span className="sg-chart__swatch" style={{ background: q.p.color }} />}{q.p.kind.label}<b><bdi>{q.soFar ? S.soFar(d) : d}</bdi></b></div>; })}
            </div>
          )}
        </div>
        {running && <>
          <div className="sg-spanchart__corner sg-spanchart__corner--foot" aria-hidden="true" />
          <div className="sg-spanchart__foot" aria-hidden="true" style={{ height: FOOT_H }}>
            {F && (
              <svg width={W} height={FOOT_H}>
                <line data-now="foot" className="sg-spanchart__now" x1={X(F.nowX ?? 0)} x2={X(F.nowX ?? 0)} y1={0} y2={4} visibility={F.nowX === null ? 'hidden' : undefined} />
                <text data-probe="now" className="sg-spanchart__now-text" x={F.nowTx} y={16} textAnchor="middle" visibility={F.nowX === null ? 'hidden' : undefined}>{S.now}</text>
              </svg>
            )}
          </div>
        </>}
      </div>
    </ChartChrome>
  );
});

const NO_KINDS: ChartSeries[] = [];

/** the lanes as the server and the first render hold them: one level each, with a caption line where an item runs */
function useRoughLanes(lanes: SpanLane[], drawable: Entry[]) {
  return useMemo(() => {
    const runs = new Set(drawable.filter((e) => e.form === 'open').map((e) => e.lane));
    let top = 0;
    const out: LanePos[] = lanes.map((_, i) => {
      const r = runs.has(i), bar = top + PAD + (r ? CAP + GAP : BAR_IN), h = PAD + (r ? CAP + GAP - BAR_IN : 0) + LEVEL + PAD;
      const l = { top, h, bar };
      top += h;
      return l;
    });
    return { lanes: out, h: top };
  }, [lanes, drawable]);
}
