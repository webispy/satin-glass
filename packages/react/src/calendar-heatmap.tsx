/* CalendarHeatmap (#591): one value per day over months, as a calendar: a row per weekday, a column per week, each day
   a square coloured by its class on Heatmap's scale (heat-scale), read as one plot like Heatmap's (heat-cells).
   - Days are calendar days with no time or zone: whole day numbers, written and named in UTC, so neither the device's
     zone, a DST change nor "today" (never read) changes what is drawn, on the server or in the browser.
   - A day is 12 to 16 px, as the whole range fits the width; where it does not fit even at 12, days are 16 px and the
     plot scrolls sideways under the sticky weekday names, opening at the latest week. Both are CSS alone (a size in
     container units; a reversed flex row, whose scroll starts at its end), so the server's markup is final.
   - No value is written in a day (there is no room): the tooltip, the live region and the table have them. A day with no
     value is a dot on the groove, not a sixth colour; days outside the range are left empty.
   - The active day has its ring outside, between two bands of the card, so its fill stays whole beside the others.
   No motion, as Heatmap. */
import { forwardRef, useMemo, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { inDev, useDataWarnings, useDevWarning } from './dev-warning';
import { cx, useIsoLayoutEffect, useStableId } from './utils';
import { useLocaleOf, useMessages } from './messages';
import { srTable, tickTextW } from './chart-kit';
import { boundsFormat, defaultFmt } from './chart-format';
import { bandsFor, classOf, finite } from './heat-scale';
import { HeatLegend } from './heat-legend';
import { cellAt, useHeatCells, type Cell } from './heat-cells';

/** one day of a CalendarHeatmap (its `data`) */
export type CalendarHeatmapDatum = {
  /** the calendar day, 'yyyy-mm-dd' (no time or time zone). An invalid date is left out, with a console
      warning in development; if the same day appears more than once, the last entry counts */
  date: string;
  /** its value; one that is not a finite number (null, NaN) leaves the day with no value */
  value: number | null;
};

export type CalendarHeatmapProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the days, in any order; a day of the range that is not among them has no value: it shows a dot, and reads "No
      value" */
  data: readonly CalendarHeatmapDatum[];
  /** the first day shown, 'yyyy-mm-dd' (default: the earliest in `data`). Values outside `start` to `end` are left out
      of the plot and the colour scale. At most the latest 3,660 days (ten years) are shown */
  start?: string;
  /** the last day shown, inclusive, 'yyyy-mm-dd' (default: the latest in `data`). When it is before `start`, both
      are ignored */
  end?: string;
  /** the first row's weekday: 0 = Sunday (default), 1 = Monday */
  weekStartsOn?: 0 | 1;
  /** 'sequential' (default): from low to high in one hue; 'diverging': below and above `center` in two hues, with
      a neutral middle */
  scale?: 'sequential' | 'diverging';
  /** with `scale="diverging"`, the value drawn neutral (default 0) */
  center?: number;
  /** the values the scale's two ends stand for, [low, high], kept exactly as given (default: five classes of a round
      width covering the values shown). Values outside it take the end classes and are written as they are. For a
      diverging scale it must hold `center` strictly inside. Ignored unless finite and increasing */
  domain?: readonly [number, number];
  /** writes the values and the legend's bounds (default: the locale's numbers, compact from 10,000) */
  format?: (v: number) => string;
  /** writes a day, given as 'yyyy-mm-dd', in the tooltip, the announcement and the table (default: the full date with its
      weekday, in the locale). It should include the full date and year: the tooltip and the announcement show no other */
  dateFormat?: (date: string) => string;
  /** shows the scale under the plot (default true) */
  legend?: boolean;
  /** BCP 47 locale for the weekday and month names, the default formats and the words the chart writes (default: the
      ThemeProvider's `locale`, else 'en-US') */
  locale?: string;
  'aria-label': string;
  /** a note under the chart (source, units), its figcaption */
  caption?: ReactNode;
  className?: string; style?: CSSProperties;
};

/* ---- days: whole numbers since 1970-01-01 */
const DAY = 864e5, MAX_DAYS = 3660;
const dateOf = (n: number) => new Date(n * DAY);
const isoOf = (n: number) => dateOf(n).toISOString().slice(0, 10);
/** a day's number, or null for what is no real date of the years 0001 to 9999 ('2026-02-30', '2026-2-3', a time) */
function dayOf(s: unknown): number | null {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s) || s.startsWith('0000')) return null;
  const n = Date.parse(`${s}T00:00:00Z`) / DAY;
  return Number.isInteger(n) && isoOf(n) === s ? n : null;
}
/** writes days by their numbers, on the Gregorian calendar whatever the locale's own */
const dates = (locale: string) => (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat(locale, { ...o, calendar: 'gregory', timeZone: 'UTC' }); return (n: number) => f.format(dateOf(n)); };
/** the same day of the month `by` months on, or that month's last day */
function monthsOn(n: number, by: number): number {
  const d = dateOf(n), dom = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + by + 1, 0);
  d.setUTCDate(Math.min(dom, d.getUTCDate()));
  return Math.round(d.getTime() / DAY);
}
/* a week's width at the smallest day, and how far the ring and the fade at the edge reach */
const PITCH = 14, FADE = 16;

export const CalendarHeatmap = /* @__PURE__ */ forwardRef<HTMLElement, CalendarHeatmapProps>(function CalendarHeatmap({
  data, start, end, weekStartsOn = 0, scale = 'sequential', center: centerProp, domain: domainProp, format, dateFormat,
  legend = true, locale: localeProp, 'aria-label': label, caption, className, style, ...rest
}, fref) {
  useDevWarning('CalendarHeatmap', 'no name', ({ namelessChart }) => namelessChart(label));
  const locale = useLocaleOf(localeProp);
  const words = useMessages(locale), W = words.calendarHeatmap, H = words.heatmap;
  const hintId = useStableId('sg-calheat');
  const center = finite(centerProp) ? centerProp : 0;
  const d0 = domainProp?.[0], d1 = domainProp?.[1];
  const domain: [number, number] | null = finite(d0) && finite(d1) && d0 < d1 ? [d0, d1] : null;
  const from = weekStartsOn === 1 ? 1 : 0;

  /* the days and their classes: on the data and the range, not on a format (often a new function on every render) */
  const model = useMemo(() => {
    const issues: string[] = [];
    const values = new Map<number, number | null>();
    let lo = Infinity, hi = -Infinity;
    for (const d of data) {
      const n = dayOf(d.date);
      if (n === null) { inDev(() => issues.push(`"${String(d.date)}" is not a 'yyyy-mm-dd' date: left out`)); continue; }
      if (values.has(n)) inDev(() => issues.push(`more than one value for ${d.date}: the last one is shown`));
      values.set(n, finite(d.value) ? d.value : null);
      lo = Math.min(lo, n); hi = Math.max(hi, n);
    }
    const bound = (s: string | undefined, name: string) => {
      const n = s === undefined ? null : dayOf(s);
      if (s !== undefined && n === null) inDev(() => issues.push(`${name} "${String(s)}" is not a 'yyyy-mm-dd' date: ignored`));
      return n;
    };
    const a = bound(start, 'start'), b = bound(end, 'end'), any = hi >= lo;
    let first = a ?? (any ? lo : b), last = b ?? (any ? hi : a);
    if (first !== null && last !== null && first > last) {
      const a = first, b = last; inDev(() => issues.push(`the range ${isoOf(a)} to ${isoOf(b)} ends before it starts: start and end are ignored`));
      first = any ? lo : null; last = any ? hi : null;
    }
    if (first === null || last === null) return { issues, range: null };
    if (last - first >= MAX_DAYS) { inDev(() => issues.push(`more than ${MAX_DAYS} days: the latest ${MAX_DAYS} are shown`)); first = last - MAX_DAYS + 1; }
    /* the first column's first day (day 0, 1 January 1970, was a Thursday) */
    const grid0 = first - ((((first + 4) % 7) + 7 - from) % 7), weeks = Math.floor((last - grid0) / 7) + 1;
    const own: (number | null)[] = [];
    for (let n = first; n <= last; n++) own.push(values.get(n) ?? null);
    const shown = own.filter(finite), bands = bandsFor(shown, scale, center, domain);
    return { issues, range: { first, last, grid0, weeks, bands, values: own, steps: own.map((v) => (v === null || !bands ? null : classOf(v, bands))), gaps: own.length > shown.length, any: shown.length > 0 } };
  }, [data, start, end, from, scale, center, d0, d1]);   // eslint-disable-line react-hooks/exhaustive-deps
  const { issues, range: g } = model;

  /* the months' and weekdays' names, on the locale */
  const names = useMemo(() => {
    if (!g) return null;
    const { first, last, grid0, weeks } = g;
    const intl = dates(locale), month = intl({ month: 'short' }), year = intl({ year: 'numeric' });
    const both = intl({ month: 'short', year: 'numeric' }), brief = intl({ month: 'short', year: '2-digit' });
    /* over the week that holds each month's first day (and the range's first week). Each keeps to the weeks before the
       next name, by an estimate that is the same on the server; the last may run past the last week */
    const starts: number[] = [first];
    for (let n = monthsOn(first - dateOf(first).getUTCDate() + 1, 1); n <= last; n = monthsOn(n, 1)) starts.push(n);
    const months: { c: number; span: number; end: boolean; text: string }[] = [];
    let dated = false, pad = 0;
    starts.forEach((n, i) => {
      const c = Math.floor((n - grid0) / 7), next = i + 1 < starts.length ? Math.floor((starts[i + 1] - grid0) / 7) : Infinity;
      const need = (s: string) => tickTextW(s) + 4, room = (next - c) * PITCH;
      const jan = dateOf(n).getUTCMonth() === 0;
      /* the year with the first name that has room for it, in two digits if need be, and with each January (or alone) */
      const text = [...(!dated || jan ? [both(n), ...(jan ? [year(n)] : []), brief(n)] : []), month(n)].find((s) => need(s) <= room);
      if (text === undefined) return;
      if (text !== month(n)) dated = true;
      const left = weeks - c, end = next === Infinity;
      if (end) pad = Math.max(0, Math.ceil(need(text) - left * PITCH));
      months.push({ c, span: Math.min(next - c, left), end, text });
    });
    const short = intl({ weekday: 'short' }), full = intl({ weekday: 'long' }), week = [0, 1, 2, 3, 4, 5, 6];
    const days = week.map((r) => ({ short: short(grid0 + r), long: full(grid0 + r) }));
    /* a fifth more than the estimate, which "Wed" is wider than */
    return { months, pad, days, width: Math.ceil(Math.max(...days.filter((_, r) => r % 2).map((d) => tickTextW(d.short))) * 1.2) };
  }, [g, locale]);

  /* what a day reads */
  const fmt = useMemo(() => format ?? defaultFmt(locale), [format, locale]);
  const dateText = useMemo(() => (dateFormat ? (n: number) => dateFormat(isoOf(n)) : dates(locale)({ weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })), [dateFormat, locale]);
  const valueText = (n: number) => { const v = g!.values[n - g!.first]; return v === null ? H.noValue : fmt(v); };

  /* the problems with the data */
  useDataWarnings('CalendarHeatmap', () => issues, [issues]);

  /* ---- the active day: pointer, keys or a tap. As a cell it is its day's number (c; r is always 0), so it stays the
     same day when the range or the week's first day changes, and is let go when it leaves the range */
  const has = (c: Cell) => !!g && c.c >= g.first && c.c <= g.last;
  const { active, keyed, say, plot, frame, tip, plotEvents, tipLeave } = useHeatCells({
    has, model: names, clear: FADE + 4,
    move: (k, a, { mod, shift }) => {
      if (!g) return undefined;
      const cell = (n: number): Cell => ({ r: 0, c: Math.min(g.last, Math.max(g.first, n)) });
      /* the first key starts where the plot opens, at the latest day */
      const n = a ? a.c : g.last, r = (n - g.grid0) % 7;
      const week = (to: number) => (to >= g.first && to <= g.last ? to : n);
      switch (k) {
        case 'ArrowDown': return cell(a ? n + 1 : n);
        case 'ArrowUp': return cell(a ? n - 1 : n);
        case 'ArrowRight': return cell(a ? week(n + 7) : n);
        case 'ArrowLeft': return cell(a ? week(n - 7) : n);
        case 'Home': return cell(mod ? g.first : n - r);
        case 'End': return cell(mod ? g.last : n - r + 6);
        case 'PageDown': return cell(a ? monthsOn(n, shift ? 12 : 1) : n);
        case 'PageUp': return cell(a ? monthsOn(n, shift ? -12 : -1) : n);
        default: return undefined;
      }
    },
    words: (c) => W.cell(dateText(c.c), valueText(c.c)),
    /* the whole plot is one surface: a point in the 2 px between days belongs to the nearest one before it */
    at: (e) => {
      const hit = cellAt(e), t = e.target as Element | null;
      if (hit || !t?.closest?.('.sg-heatmap__grid') || t.closest('.sg-heatmap__row, .sg-heatmap__corner, .sg-heatmap__month')) return hit;
      const one = plot.current?.querySelector<HTMLElement>('.sg-heatmap__cell');
      if (!g || !one) return null;
      /* from the first day's box: the pitch as drawn, also in a container that is scaled */
      const b = one.getBoundingClientRect(), cs = getComputedStyle(one), size = parseFloat(cs.height), p = (size + 2) / size;
      const r = g.first - g.grid0 + Math.floor((e.clientY - b.top) / (b.height * p)), c = Math.floor((cs.direction === 'rtl' ? b.right - e.clientX : e.clientX - b.left) / (b.width * p));
      const day = { r: 0, c: g.grid0 + c * 7 + r };
      return r >= 0 && r < 7 && has(day) ? day : null;
    },
  });

  /* earlier weeks out of view: the days fade out beside the weekday names (data-sg-more) */
  const more = () => {
    const el = plot.current;
    if (el) el.toggleAttribute('data-sg-more', el.scrollWidth - el.clientWidth - Math.abs(el.scrollLeft) > 1);
  };
  useIsoLayoutEffect(() => {
    more();
    if (!plot.current || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(more);
    ro.observe(plot.current);
    return () => ro.disconnect();
  }, [names]);

  const table = useMemo(() => {
    if (!g || !names) return null;
    const plain = dates(locale)({ year: 'numeric', month: 'long', day: 'numeric' });
    return srTable(label, names.days.map((d) => d.long), Array.from({ length: g.weeks }, (_, c) => ({
      head: W.weekOf(plain(g.grid0 + c * 7)),
      cells: names.days.map((_, r) => { const n = g.grid0 + c * 7 + r; return has({ r: 0, c: n }) ? W.cell(dateText(n), valueText(n)) : ''; }),
    })));
  }, [label, g, names, fmt, dateText, words, locale]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* the drawn days, kept while only the active one changes: ten years are 3,660 of them */
  const cells = useMemo(() => {
    if (!g) return null;
    const cols: ReactNode[] = [];
    for (let n = g.first; n <= g.last; n++) {
      const x = n - g.grid0, r = x % 7, c = Math.floor(x / 7), s = g.steps[n - g.first];
      cols.push(<div key={n} className="sg-heatmap__cell" data-r={0} data-c={n} data-step={s === null ? undefined : s + 1} data-gap={s === null ? '' : undefined} style={{ gridArea: `${r + 2} / ${c + 2}` }} />);
    }
    return cols;
  }, [g]);
  useIsoLayoutEffect(() => {
    if (!active) return;
    const el = plot.current?.querySelector(`.sg-heatmap__cell[data-c="${active.c}"]`);
    el?.setAttribute('data-active', '');
    return () => el?.removeAttribute('data-active');
  }, [active?.c, cells]);   // eslint-disable-line react-hooks/exhaustive-deps

  const named = !g?.any ? words.chartEmpty(label) : label;
  const step = active && g ? g.steps[active.c - g.first] : null;
  return (
    <figure ref={fref} {...rest} className={cx('sg-chart sg-heatmap sg-heatmap--calendar', className)} style={style} aria-label={named} data-scale={scale}>
      <div ref={frame} className="sg-heatmap__frame">
        <div ref={plot} className="sg-heatmap__plot" role="img" aria-label={named} aria-describedby={g ? hintId : undefined} tabIndex={g ? 0 : undefined}
          data-active={active ? '' : undefined} data-keys={keyed ? '' : undefined} {...plotEvents} onScroll={() => { more(); plotEvents.onScroll(); }}>
          {g && names ? (
            <div className="sg-heatmap__grid" aria-hidden="true" style={{ '--_sg-cal-weeks': g.weeks, '--_sg-cal-names': `${names.width}px`, '--_sg-cal-pad': `${names.pad}px` } as CSSProperties}>
              <div className="sg-heatmap__corner" />
              {names.months.map((m) => <div key={m.c} className="sg-heatmap__month" data-sg-end={m.end ? '' : undefined} style={{ gridColumn: `${m.c + 2} / span ${m.span}` }}>{m.text}</div>)}
              {names.days.map((d, i) => <div key={i} className="sg-heatmap__row" data-on={active && (active.c - g.grid0) % 7 === i ? '' : undefined} style={{ gridRow: i + 2 }}><span>{i % 2 ? d.short : ''}</span></div>)}
              {cells}
            </div>
          ) : <div className="sg-heatmap__none">{H.noData}</div>}
        </div>
        {active && g && (
          <div ref={tip} className="sg-chart__tip sg-heatmap__tip" aria-hidden="true" onPointerLeave={tipLeave}>
            <div className="sg-chart__tip-title">{dateText(active.c)}</div>
            <div className="sg-chart__tip-row"><span className="sg-chart__swatch sg-heatmap__swatch" data-step={step === null ? undefined : step + 1} data-gap={step === null ? '' : undefined} /><b>{valueText(active.c)}</b></div>
          </div>
        )}
      </div>
      {legend && g && (
        <div className="sg-heatmap__legends">
          {g.bands && <HeatLegend bands={g.bands} center={scale === 'diverging' ? center : null} format={'constant' in g.bands ? format ?? defaultFmt(locale) : format ?? boundsFormat(g.bands.b, locale, true)} />}
          {g.gaps && <div className="sg-heatmap__key"><span className="sg-heatmap__swatch" data-gap="" aria-hidden="true" />{H.noValue}</div>}
        </div>
      )}
      {caption && <figcaption className="sg-chart__caption">{caption}</figcaption>}
      <span id={hintId} className="sg-visually-hidden">{W.hint}</span>
      <div className="sg-visually-hidden" aria-live="polite">{say}</div>
      {table}
    </figure>
  );
});
