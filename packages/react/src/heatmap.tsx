/* Heatmap (#34): a grid of values by two categories, items down and measures across, each cell coloured by its class
   on a sequential or diverging scale, with its value written inside where it fits. Drawn in HTML (a CSS grid), so the server renders
   the whole matrix and nothing waits for a width; below 24 px a column the matrix scrolls sideways under sticky row
   names. Five classes, each a fill with its tested ink (--sg-chart-seq-N / --sg-chart-div-N, and their -ink): text in
   a cell keeps 4.5:1 (7:1 in high contrast). The plot is one tab stop that the arrow keys read cell by cell (the
   tooltip shows and the live region speaks each), and the full data is the table for screen readers, as in the
   other charts. No motion: a cell's fill and ink change class together, and an in-between frame would put text on a
   fill it was not tested on (design language 5). */
import { Fragment, forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { cx, useIsoLayoutEffect, useStableId } from './utils';
import { useLocaleOf, useMessages } from './messages';
import { srTable, tickTextW, type TickFont } from './chart-kit';
import { boundsFormat, defaultFmt, type Fmt } from './chart-format';
import type { ChartDatum } from './charts';

/** one column of a Heatmap (its `columns`): a measure */
export type HeatmapColumn = {
  /** the field of each datum that holds this column's values; unique among the columns (a later column with the same
      key is left out) */
  key: string;
  /** its header, and its name in the tooltip, the announcement and the table */
  label: string;
  /** writes this column's values (cells, tooltip, announcement, table), in place of the chart's `format` */
  format?: (v: number) => string;
};

export type HeatmapProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** one object per row, in order: its name under `y` and each column's value under the column's key. A value that is
      not a finite number (null, missing, NaN) is a gap: the cell shows a dash, and reads "No value" */
  data: ChartDatum[];
  /** key of the row name in each datum */
  y: string;
  /** the columns, in order: each one's `key` in the data, its `label` and its own `format` */
  columns: HeatmapColumn[];
  /** 'sequential' (default): from low to high in one hue; 'diverging': below and above `center` in two hues, with
      a neutral middle */
  scale?: 'sequential' | 'diverging';
  /** with `scale="diverging"`, the value drawn neutral (default 0) */
  center?: number;
  /** the values the scale's two ends stand for, [low, high], kept exactly as given (default: five classes of a round
      width covering the data, so 10 to 88 reads 0, 20 … 100; for a diverging scale, round steps the same on both sides
      of `center`, out past the farther value). Values outside it take the end classes and are written as they are. For a diverging scale it must hold `center` strictly inside. Ignored unless finite and
      increasing */
  domain?: [number, number];
  /** 'all' (default): one scale for every cell; 'column': one for each column, for measures in different units (the
      legend then reads low to high within each column, and each column's range is in the tooltip and the table) */
  scaleBy?: 'all' | 'column';
  /** write each value in its cell: 'auto' (default) where every value in a column fits its cell; true always
      (cut short with an ellipsis); false never. Gaps keep their dash */
  valueLabels?: boolean | 'auto';
  /** writes the values and the legend's bounds (default: the locale's numbers, compact from 10,000); a column's own
      `format` wins for its values */
  format?: (v: number) => string;
  /** writes the row names (default: the name as it is in the data) */
  yFormat?: (v: string) => string;
  /** a row's height in px (default 32, at least 24) */
  cellHeight?: number;
  /** the row names' column: a length in px, or any CSS width (default: the longest name, up to 30% of the plot's visible width; a
      longer one ends in an ellipsis and is read in full in the tooltip, the announcement and the table) */
  labelWidth?: number | string;
  /** shows the scale under the plot (default true) */
  legend?: boolean;
  /** BCP 47 locale for the default number format and the words the chart writes (default: the ThemeProvider's
      `locale`, else 'en-US') */
  locale?: string;
  'aria-label': string;
  /** a note under the chart (source, units), its figcaption */
  caption?: ReactNode;
  className?: string; style?: CSSProperties;
};

/* ---- the scale */
/** a scale's six class bounds, low to high; or one value, when every value is the same (the middle class) */
type Bands = { b: number[] } | { constant: number };
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** the least of 1, 2, 2.5 and 5 × 10ⁿ at or above x (x > 0); 0 when x is not a positive finite number */
function niceAtLeast(x: number): number {
  if (!(x > 0) || !Number.isFinite(x)) return 0;
  const e = Math.floor(Math.log10(x));
  for (const m of [1, 2, 2.5, 5, 10]) { const v = m * 10 ** e; if (v >= x * (1 - 1e-12)) return v; }
  return 10 ** (e + 1);
}
/** a bound without float noise (0.30000000000000004 reads 0.3), to 12 significant digits whatever its size */
const clean = (v: number) => (v === 0 || !Number.isFinite(v) ? v : +v.toPrecision(12));
/** six bounds evenly from lo to hi, the ends exactly as given (lo·(1 − t) + hi·t does not overflow) */
const evenly = (lo: number, hi: number) => [0, 1, 2, 3, 4, 5].map((k) => (k === 0 ? lo : k === 5 ? hi : clean(lo * (1 - k / 5) + hi * (k / 5))));

function bandsFor(vals: number[], scale: 'sequential' | 'diverging', center: number, domain: [number, number] | null): Bands | null {
  if (!vals.length) return null;
  if (scale === 'diverging') {
    let lo: number, hi: number;
    if (domain && domain[0] < center && center < domain[1]) [lo, hi] = domain;
    else {
      let far = 0;
      for (const v of vals) far = Math.max(far, Math.abs(v - center));
      if (!(far > 0) || !Number.isFinite(far)) return { constant: center };
      /* bounds at ±1, ±3 and ±5 round steps from the centre (as far as 8 reads ±2, ±6, ±10); a step too small to
         write falls back to the farther value itself */
      const s = niceAtLeast(far / 5);
      [lo, hi] = s > 0 && center - 5 * s < center && center + 5 * s > center ? [clean(center - 5 * s), clean(center + 5 * s)] : [center - far, center + far];
    }
    /* each arm is classed on its own side, so the centre is always in the neutral class; the ends stay as given */
    const below = center - lo, above = hi - center;
    return { b: [lo, clean(center - below * 0.6), clean(center - below * 0.2), clean(center + above * 0.2), clean(center + above * 0.6), hi] };
  }
  if (domain) return { b: evenly(domain[0], domain[1]) };
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (lo === hi) return { constant: lo };
  /* from the data: five classes of a round width, from a multiple of it (10 to 88 reads 0, 20 … 100, not 10, 25.6 …);
     a quotient within float error of a whole number counts as whole (0.3 / 0.1 is 2.9999999999999996) */
  for (let s = niceAtLeast((hi - lo) / 5), tries = 0; s > 0 && tries < 8; s = niceAtLeast(s * 1.0001), tries++) {
    const q = lo / s, n = Math.abs(q - Math.round(q)) < 1e-9 ? Math.round(q) : Math.floor(q);
    const from = n * s;
    if (!Number.isFinite(from + 5 * s) || from + s === from) break;
    if (from + 5 * s >= hi - s * 1e-9) return { b: [0, 1, 2, 3, 4, 5].map((k) => clean(from + k * s)) };
  }
  /* a range no round width can write (too small or too large for a float): even classes from the data's ends */
  return { b: evenly(lo, hi) };
}
/** a value's class, 0 to 4: each class holds its lower bound, the last one its upper bound too; values past the ends
    take the end classes. A value within float error below a bound counts as on it */
function classOf(v: number, bands: Bands): number {
  if ('constant' in bands) return 2;
  const b = bands.b;
  for (let k = 4; k > 0; k--) if (v >= b[k] - Math.abs(b[k] - b[k - 1]) * 1e-9) return k;
  return 0;
}

/* ---- the plot */
type Cell = { r: number; c: number };
const cellAt = (t: EventTarget | null): Cell | null => {
  const el = (t as Element | null)?.closest?.('[data-c]');
  if (!el) return null;
  const r = Number(el.getAttribute('data-r')), c = Number(el.getAttribute('data-c'));
  return Number.isInteger(r) && Number.isInteger(c) ? { r, c } : null;
};

export const Heatmap = /* @__PURE__ */ forwardRef<HTMLElement, HeatmapProps>(function Heatmap({
  data, y, columns: columnsProp, scale = 'sequential', center: centerProp, domain: domainProp, scaleBy = 'all',
  valueLabels = 'auto', format, yFormat, cellHeight, labelWidth, legend = true, locale: localeProp,
  'aria-label': label, caption, className, style, ...rest
}, fref) {
  const locale = useLocaleOf(localeProp);
  const words = useMessages(locale), W = words.heatmap;
  const hintId = useStableId('sg-heat');
  const center = finite(centerProp) ? centerProp : 0;
  const d0 = domainProp?.[0], d1 = domainProp?.[1];
  const domain: [number, number] | null = finite(d0) && finite(d1) && d0 < d1 ? [d0, d1] : null;
  const height = finite(cellHeight) ? Math.max(24, cellHeight) : 32;
  const labelCol = typeof labelWidth === 'number' && Number.isFinite(labelWidth) && labelWidth >= 0 ? `${labelWidth}px`
    : typeof labelWidth === 'string' && labelWidth.trim() ? labelWidth.trim() : 'fit-content(30cqi)';

  /* the matrix, its scales and every text it writes: on the data and the options, not on the pointer */
  const model = useMemo(() => {
    const seen = new Set<string>();
    const columns = columnsProp.filter((c) => (seen.has(c.key) ? false : (seen.add(c.key), true)));
    const rows = data.map((d) => { const n = d[y]; const s = n === null || n === undefined ? '' : String(n); return yFormat ? yFormat(s) : s; });
    const values = data.map((d) => columns.map((c) => { const v = d[c.key]; return finite(v) ? v : null; }));
    const valueFmt = defaultFmt(locale);
    const fmtOf = (j: number): Fmt => columns[j].format ?? format ?? valueFmt;
    const all = values.flat().filter(finite);
    const shared = scaleBy === 'all' ? bandsFor(all, scale, center, domain) : null;
    const perColumn = scaleBy === 'column' ? columns.map((_, j) => bandsFor(values.map((r) => r[j]).filter(finite), scale, center, domain)) : null;
    const bandsOf = (j: number) => (perColumn ? perColumn[j] : shared);
    const steps = values.map((r) => r.map((v, j) => { const b = bandsOf(j); return v === null || !b ? null : classOf(v, b); }));
    const texts = values.map((r) => r.map((v, j) => (v === null ? null : fmtOf(j)(v))));
    /* a column's range, written in its own format (scaleBy="column": tooltip and table) */
    const ranges = columns.map((_, j) => {
      const b = perColumn?.[j];
      if (!b) return null;
      if ('constant' in b) return fmtOf(j)(b.constant);
      const f = columns[j].format ?? format ?? boundsFormat(b.b, locale, true);
      return W.range(f(b.b[0]), f(b.b[5]));
    });
    return { columns, rows, values, steps, texts, ranges, shared, empty: all.length === 0 };
  }, [data, y, columnsProp, scale, center, d0, d1, scaleBy, format, yFormat, locale, W]);   // eslint-disable-line react-hooks/exhaustive-deps
  const { columns, rows, steps, texts, ranges, shared } = model;
  const nr = rows.length, nc = columns.length;

  /* ---- the active cell: pointer, keys or a tap */
  const [activeState, setActive] = useState<Cell | null>(null);
  const active = activeState && activeState.r < nr && activeState.c < nc ? activeState : null;
  if (activeState && !active) setActive(null);   /* a cell the data no longer has is let go */
  const [kbd, setKbd] = useState(false);
  /* each handled key, so a key that lands on the same cell (at an edge) still brings it back into view, and the
     announcement it makes (only keys speak; a data change does not) */
  const [nav, setNav] = useState<{ n: number; say: string }>({ n: 0, say: '' });
  const plot = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), tip = useRef<HTMLDivElement>(null);
  /* the pointer that started the gesture under way (a stationary tap sends no pointermove), and a cell whose hover
     details Escape put away: they stay away until the pointer moves to another cell or leaves */
  const pointerType = useRef('');
  const dismissed = useRef<Cell | null>(null);
  /* the pointer type of the gesture now under way, from its pointerdown until its click or pointercancel: WebKit
     sends a tap's click as a "mouse" PointerEvent after a "touch" pointerdown */
  const downType = useRef('');
  /* a key the plot handled since it took the focus: the plot's ring shows as :focus-visible would in Chromium and
     WebKit, which Firefox keeps off after a click however the keys are then used */
  const [keyed, setKeyed] = useState(false);

  const rtl = () => { const el = plot.current; return !!el && (getComputedStyle(el).direction || el.closest('[dir]')?.getAttribute('dir')) === 'rtl'; };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!nr || !nc) return;
    let k = e.key;
    if (rtl()) k = k === 'ArrowLeft' ? 'ArrowRight' : k === 'ArrowRight' ? 'ArrowLeft' : k;
    const mod = e.ctrlKey || e.metaKey;
    let n: Cell | null | undefined;
    const a = active;
    if (k === 'ArrowRight') n = a ? { r: a.r, c: Math.min(nc - 1, a.c + 1) } : { r: 0, c: 0 };
    else if (k === 'ArrowDown') n = a ? { r: Math.min(nr - 1, a.r + 1), c: a.c } : { r: 0, c: 0 };
    else if (k === 'ArrowLeft') n = a ? { r: a.r, c: Math.max(0, a.c - 1) } : { r: nr - 1, c: nc - 1 };
    else if (k === 'ArrowUp') n = a ? { r: Math.max(0, a.r - 1), c: a.c } : { r: nr - 1, c: nc - 1 };
    else if (k === 'Home') n = mod ? { r: 0, c: 0 } : { r: a?.r ?? 0, c: 0 };
    else if (k === 'End') n = mod ? { r: nr - 1, c: nc - 1 } : { r: a?.r ?? nr - 1, c: nc - 1 };
    else if (k === 'Escape' && a) n = null;
    if (n === undefined) return;
    e.preventDefault();
    setKeyed(true);
    /* Escape on hover details keeps them away from the cell under the pointer, as it does with the focus elsewhere */
    dismissed.current = n === null && !kbd ? a : null;
    setKbd(true);
    setActive(n);
    /* the same words twice in a row (a key at an edge, two cells that read alike) end in a no-break space the second
       time, so the live region still speaks */
    const say = n ? W.cell(rows[n.r], columns[n.c].label, texts[n.r][n.c] ?? W.noValue) : '';
    setNav((o) => ({ n: o.n + 1, say: say && say === o.say ? `${say}\u00a0` : say }));
  };
  const same = (x: Cell | null, z: Cell | null) => !!x && !!z && x.r === z.r && x.c === z.c;
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => { pointerType.current = downType.current = e.pointerType; };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    pointerType.current = e.pointerType;
    const c = cellAt(e.target);
    if (dismissed.current) { if (same(c, dismissed.current)) return; dismissed.current = null; }
    setKbd(false);
    setActive((a) => (same(c, a) ? a : c));
  };
  /* the hover details stay while the pointer crosses to them and rests on them (WCAG 1.4.13), and go when it leaves both */
  const isNode = (to: EventTarget | null): to is Node => !!to && typeof (to as Node).nodeType === 'number';
  const intoTip = (to: EventTarget | null) => isNode(to) && !!tip.current?.contains(to);
  const intoPlot = (to: EventTarget | null) => isNode(to) && !!plot.current?.contains(to);
  const onPointerLeave = (e: ReactPointerEvent<HTMLElement>, into: (t: EventTarget | null) => boolean) => {
    if (e.pointerType === 'touch' || kbd || into(e.relatedTarget)) return;
    dismissed.current = null;
    setActive(null);
  };
  /* a tap shows a cell's details (a second tap on it hides them); it never stops the matrix from panning. The
     gesture's pointerdown says what made the click; the click's own type only where none came */
  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const type = downType.current || (e.nativeEvent as PointerEvent).pointerType;
    downType.current = '';
    if (type !== 'touch') return;
    const c = cellAt(e.target);
    setKbd(false);
    setActive((a) => (same(c, a) ? null : c));
  };
  /* Escape puts hover details away wherever the focus is (WCAG 1.4.13); on the plot its own key handler does it */
  const hoverOpen = !!active && !kbd && pointerType.current !== 'touch';
  useEffect(() => {
    if (!hoverOpen) return;
    const doc = plot.current?.ownerDocument;
    const on = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || plot.current?.contains(e.target as Node)) return;
      dismissed.current = active;
      setActive(null);
    };
    doc?.addEventListener('keydown', on);
    return () => doc?.removeEventListener('keydown', on);
  }, [hoverOpen, active?.r, active?.c]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* the active cell in view (clear of the sticky row names), and the tooltip beside it, inside the chart. When the
     cell is scrolled out of the plot's view by hand, the tooltip hides and the plot's own focus ring comes back
     (data-out), so focus never goes unseen */
  const place = (reveal: boolean) => {
    const el = plot.current, box = frame.current, t = tip.current;
    if (!active) el?.removeAttribute('data-out');
    if (!el || !box || !active) return;
    const cell = el.querySelector<HTMLElement>(`[data-r="${active.r}"][data-c="${active.c}"]`);
    if (!cell) return;
    const corner = el.querySelector<HTMLElement>('.sg-heatmap__corner');
    const isRtl = rtl(), lw = corner ? corner.getBoundingClientRect().width : 0;
    const view = () => { const pr = el.getBoundingClientRect(); return { left: pr.left + (isRtl ? 0 : lw), right: pr.right - (isRtl ? lw : 0) }; };
    if (reveal) {
      const v = view(), cr = cell.getBoundingClientRect();
      if (cr.right > v.right) el.scrollLeft += cr.right - v.right;
      else if (cr.left < v.left) el.scrollLeft -= v.left - cr.left;
      cell.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    const v = view(), cr = cell.getBoundingClientRect();
    const out = cr.right - 1 <= v.left || cr.left + 1 >= v.right;
    el.toggleAttribute('data-out', out);
    if (!t) return;
    t.hidden = out;
    if (out) return;
    t.style.left = '0px';   /* its own width, not one squeezed by an earlier place near the far edge */
    const fr = box.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
    const x = Math.min(Math.max(cr.left + cr.width / 2 - fr.left - w / 2, 0), Math.max(0, fr.width - w));
    /* above the cell where the chart and the window leave room, else below it */
    const below = cr.top - fr.top < h + 8 || cr.top < h + 8;
    t.style.left = `${x}px`;
    t.style.top = `${below ? cr.bottom - fr.top : cr.top - fr.top}px`;
    t.style.transform = below ? 'translateY(6px)' : 'translateY(calc(-100% - 6px))';
    t.setAttribute('data-side', below ? 'below' : 'above');
  };
  useIsoLayoutEffect(() => { place(kbd); }, [active?.r, active?.c, kbd, nav.n, model]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* the plot or the tooltip resized (a narrower chart, longer words): the cell may have moved */
  useEffect(() => {
    const el = plot.current, t = tip.current;
    if (!active || !el || typeof ResizeObserver === 'undefined') return;
    /* only a size that changed since it was observed counts (the first report may only say the size each already
       had, or may already carry a resize made before it came); only the plot's own resize brings a key's cell back
       into view (the tooltip's size changes as it is placed, and must not undo a scroll by hand) */
    const sizes = new Map<Element, string>();
    const size = (e: Element) => { const r = e.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; };
    sizes.set(el, size(el));
    if (t) sizes.set(t, size(t));
    const ro = new ResizeObserver((es) => {
      const moved = es.filter((e) => { const now = size(e.target); if (sizes.get(e.target) === now) return false; sizes.set(e.target, now); return true; });
      if (moved.length) place(kbd && moved.some((e) => e.target === el));
    });
    ro.observe(el);
    if (t) ro.observe(t);
    return () => ro.disconnect();
  }, [active?.r, active?.c, kbd]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- which columns have room for their values (valueLabels="auto"): their tracks' widths from a ResizeObserver,
     the text measured in the cells' own font; again when a web font arrives */
  const [fit, setFit] = useState<boolean[] | null>(null);
  const [fonts, setFonts] = useState(0);
  useEffect(() => {
    const fs = plot.current?.ownerDocument.fonts;
    if (!fs?.addEventListener) return;
    const on = () => setFonts((n) => n + 1);
    fs.addEventListener('loadingdone', on);
    return () => fs.removeEventListener('loadingdone', on);
  }, []);
  useEffect(() => {
    const el = plot.current;
    if (valueLabels !== 'auto' || !el || !nc) return;
    const heads = [...el.querySelectorAll<HTMLElement>('.sg-heatmap__col')];
    const sample = el.querySelector<HTMLElement>('.sg-heatmap__value');
    const measure = (widths: number[]) => {
      let font: TickFont | undefined;
      if (sample) { const cs = getComputedStyle(sample); font = { font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, spacing: cs.letterSpacing }; }
      const next = columns.map((_, j) => texts.every((r) => r[j] === null || tickTextW(r[j]!, font, el.ownerDocument) <= (widths[j] ?? 0) - 8));
      setFit((o) => (o && o.length === next.length && o.every((v, i) => v === next[i]) ? o : next));
    };
    if (typeof ResizeObserver === 'undefined') return;   /* nothing to measure with: the values stay unwritten */
    const widths: number[] = heads.map(() => 0);
    const ro = new ResizeObserver((es) => {
      for (const e of es) { const j = heads.indexOf(e.target as HTMLElement); if (j >= 0) widths[j] = e.borderBoxSize?.[0]?.inlineSize ?? e.contentRect.width; }
      measure(widths);
    });
    heads.forEach((h) => ro.observe(h));
    return () => ro.disconnect();
  }, [valueLabels, texts, columns, nc, fonts]);   // eslint-disable-line react-hooks/exhaustive-deps
  const shows = (j: number) => valueLabels === true || (valueLabels === 'auto' && !!fit?.[j]);

  /* ---- words */
  const valueText = (r: number, c: number) => texts[r][c] ?? W.noValue;
  const announce = kbd && active ? nav.say : '';
  const table = useMemo(() => srTable(label, columns.map((c, j) => (ranges[j] ? `${c.label} (${ranges[j]})` : c.label)),
    rows.map((h, i) => ({ head: h, cells: columns.map((_, j) => texts[i][j] ?? W.noValue) }))), [label, model, W]);   // eslint-disable-line react-hooks/exhaustive-deps
  const named = model.empty ? words.chartEmpty(label) : label;
  const step = (k: number | null) => (k === null ? undefined : String(k + 1));

  /* ---- legend */
  let legendEl: ReactNode = null;
  if (legend && !model.empty) {
    const sw = (k: number) => <span key={k} className="sg-heatmap__swatch" data-step={k + 1} />;
    if (scaleBy === 'column') {
      legendEl = (
        <div className="sg-heatmap__legend">
          <div className="sg-heatmap__swatches" aria-hidden="true">{[0, 1, 2, 3, 4].map(sw)}</div>
          <div className="sg-heatmap__bounds"><span>{W.low}</span><span>{W.high}</span></div>
          <div className="sg-heatmap__note">{W.perColumn}</div>
        </div>
      );
    } else if (shared && 'constant' in shared) {
      legendEl = (
        <div className="sg-heatmap__legend" data-constant="">
          <div className="sg-heatmap__swatches" aria-hidden="true">{sw(2)}</div>
          <div className="sg-heatmap__bounds"><span>{(format ?? defaultFmt(locale))(shared.constant)}</span></div>
        </div>
      );
    } else if (shared) {
      const f = format ?? boundsFormat(shared.b, locale, true);
      legendEl = (
        <div className="sg-heatmap__legend">
          {scale === 'diverging' && <div className="sg-heatmap__center"><span>{f(center)}</span></div>}
          <div className="sg-heatmap__swatches" aria-hidden="true">{[0, 1, 2, 3, 4].map(sw)}</div>
          <div className="sg-heatmap__bounds">{shared.b.map((v, i) => <span key={i}>{f(v)}</span>)}</div>
        </div>
      );
    }
  }

  const a = active;
  return (
    <figure ref={fref} {...rest} className={cx('sg-chart sg-heatmap', className)} style={style} aria-label={named} data-scale={scale}>
      <div ref={frame} className="sg-heatmap__frame">
        <div ref={plot} className="sg-heatmap__plot" role="img" aria-label={named} aria-describedby={nr && nc ? hintId : undefined}
          tabIndex={nr && nc ? 0 : undefined} data-active={a ? '' : undefined} data-keys={keyed ? '' : undefined}
          style={{ '--_sg-heat-label': labelCol, '--_sg-heat-cols': Math.max(1, nc), '--_sg-heat-h': `${height}px` } as CSSProperties}
          onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerCancel={() => { downType.current = ''; }} onPointerMove={onPointerMove} onPointerLeave={(e) => onPointerLeave(e, intoTip)} onClick={onClick}
          onBlur={() => { setActive(null); setKeyed(false); }} onScroll={() => place(false)}>
          {nr && nc ? (
            <div className="sg-heatmap__grid" aria-hidden="true">
              <div className="sg-heatmap__corner" />
              {columns.map((c, j) => <div key={c.key} className="sg-heatmap__col" data-on={a?.c === j ? '' : undefined}><span>{c.label}</span></div>)}
              {rows.map((name, i) => (
                <Fragment key={i}>
                  <div className="sg-heatmap__row" data-on={a?.r === i ? '' : undefined}><span>{name}</span></div>
                  {columns.map((c, j) => {
                    const t = texts[i][j], on = a?.r === i && a.c === j;
                    return (
                      <div key={c.key} className="sg-heatmap__cell" data-r={i} data-c={j} data-step={step(steps[i][j])}
                        data-gap={t === null ? '' : undefined} data-bare={t !== null && !shows(j) ? '' : undefined} data-active={on ? '' : undefined}>
                        {t === null ? <span className="sg-heatmap__dash">—</span> : <span className="sg-heatmap__value">{t}</span>}
                      </div>
                    );
                  })}
                </Fragment>
              ))}
            </div>
          ) : <div className="sg-heatmap__none">{W.noData}</div>}
        </div>
        {a && (
          <div ref={tip} className="sg-chart__tip sg-heatmap__tip" aria-hidden="true" onPointerLeave={(e) => onPointerLeave(e, intoPlot)}>
            <div className="sg-chart__tip-title">{rows[a.r]}</div>
            <div className="sg-chart__tip-row">
              <span className="sg-chart__swatch sg-heatmap__swatch" data-step={step(steps[a.r][a.c])} data-gap={texts[a.r][a.c] === null ? '' : undefined} />
              {columns[a.c].label}<b>{valueText(a.r, a.c)}</b>
            </div>
            {ranges[a.c] && <div className="sg-chart__tip-row sg-heatmap__tip-range">{ranges[a.c]}</div>}
          </div>
        )}
      </div>
      {legendEl}
      {caption && <figcaption className="sg-chart__caption">{caption}</figcaption>}
      <span id={hintId} className="sg-visually-hidden">{W.hint}</span>
      <div className="sg-visually-hidden" aria-live="polite">{announce}</div>
      {table}
    </figure>
  );
});
