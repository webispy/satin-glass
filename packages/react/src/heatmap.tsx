/* Heatmap (#34): a grid of values by two categories, items down and measures across, each cell coloured by its class
   on a sequential or diverging scale, with its value written inside where it fits. Drawn in HTML (a CSS grid), so the server renders
   the whole matrix and nothing waits for a width; below 24 px a column the matrix scrolls sideways under sticky row
   names. Five classes, each a fill with its tested ink (--sg-chart-seq-N / --sg-chart-div-N, and their -ink): text in
   a cell keeps 4.5:1 (7:1 in high contrast). The plot is one tab stop that the arrow keys read cell by cell (the
   tooltip shows and the live region speaks each), and the full data is the table for screen readers, as in the
   other charts. No motion: a cell's fill and ink change class together, and an in-between frame would put text on a
   fill it was not tested on (design language 5). */
import { Fragment, forwardRef, useEffect, useMemo, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { useDevWarning } from './dev-warning';
import { cx, useStableId } from './utils';
import { useLocaleOf, useMessages } from './messages';
import { srTable, tickTextW, type TickFont } from './chart-kit';
import { boundsFormat, defaultFmt, type Fmt } from './chart-format';
import { bandsFor, classOf, finite } from './heat-scale';
import { HeatLegend, heatSwatch } from './heat-legend';
import { useHeatCells } from './heat-cells';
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
  data: readonly ChartDatum[];
  /** key of the row name in each datum */
  y: string;
  /** the columns, in order: each one's `key` in the data, its `label` and its own `format` */
  columns: readonly HeatmapColumn[];
  /** 'sequential' (default): from low to high in one hue; 'diverging': below and above `center` in two hues, with
      a neutral middle */
  scale?: 'sequential' | 'diverging';
  /** with `scale="diverging"`, the value drawn neutral (default 0) */
  center?: number;
  /** the values the scale's two ends stand for, [low, high], kept exactly as given (default: five classes of a round
      width covering the data, so 10 to 88 reads 0, 20 … 100; for a diverging scale, round steps the same on both sides
      of `center`, out past the farther value). Values outside it take the end classes and are written as they are. For a diverging scale it must hold `center` strictly inside. Ignored unless finite and
      increasing */
  domain?: readonly [number, number];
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

export const Heatmap = /* @__PURE__ */ forwardRef<HTMLElement, HeatmapProps>(function Heatmap({
  data, y, columns: columnsProp, scale = 'sequential', center: centerProp, domain: domainProp, scaleBy = 'all',
  valueLabels = 'auto', format, yFormat, cellHeight, labelWidth, legend = true, locale: localeProp,
  'aria-label': label, caption, className, style, ...rest
}, fref) {
  useDevWarning('Heatmap', 'no name', ({ namelessChart }) => namelessChart(label));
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
  const { active, keyed, say, plot, frame, tip, plotEvents, tipLeave } = useHeatCells({
    has: (c) => c.r < nr && c.c < nc, model,
    move: (k, a, { mod }) => {
      if (!nr || !nc) return undefined;
      if (k === 'ArrowRight') return a ? { r: a.r, c: Math.min(nc - 1, a.c + 1) } : { r: 0, c: 0 };
      if (k === 'ArrowDown') return a ? { r: Math.min(nr - 1, a.r + 1), c: a.c } : { r: 0, c: 0 };
      if (k === 'ArrowLeft') return a ? { r: a.r, c: Math.max(0, a.c - 1) } : { r: nr - 1, c: nc - 1 };
      if (k === 'ArrowUp') return a ? { r: Math.max(0, a.r - 1), c: a.c } : { r: nr - 1, c: nc - 1 };
      if (k === 'Home') return mod ? { r: 0, c: 0 } : { r: a?.r ?? 0, c: 0 };
      if (k === 'End') return mod ? { r: nr - 1, c: nc - 1 } : { r: a?.r ?? nr - 1, c: nc - 1 };
      return undefined;
    },
    words: (n) => W.cell(rows[n.r], columns[n.c].label, texts[n.r][n.c] ?? W.noValue),
  });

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
  const table = useMemo(() => srTable(label, columns.map((c, j) => (ranges[j] ? `${c.label} (${ranges[j]})` : c.label)),
    rows.map((h, i) => ({ head: h, cells: columns.map((_, j) => texts[i][j] ?? W.noValue) }))), [label, model, W]);   // eslint-disable-line react-hooks/exhaustive-deps
  const named = model.empty ? words.chartEmpty(label) : label;
  const step = (k: number | null) => (k === null ? undefined : String(k + 1));

  /* ---- legend */
  let legendEl: ReactNode = null;
  if (legend && !model.empty) {
    if (scaleBy === 'column') {
      legendEl = (
        <div className="sg-heatmap__legend">
          <div className="sg-heatmap__swatches" aria-hidden="true">{[0, 1, 2, 3, 4].map(heatSwatch)}</div>
          <div className="sg-heatmap__bounds"><span>{W.low}</span><span>{W.high}</span></div>
          <div className="sg-heatmap__note">{W.perColumn}</div>
        </div>
      );
    } else if (shared) legendEl = <HeatLegend bands={shared} center={scale === 'diverging' ? center : null} format={'constant' in shared ? format ?? defaultFmt(locale) : format ?? boundsFormat(shared.b, locale, true)} />;
  }

  const a = active;
  return (
    <figure ref={fref} {...rest} className={cx('sg-chart sg-heatmap', className)} style={style} aria-label={named} data-scale={scale}>
      <div ref={frame} className="sg-heatmap__frame">
        <div ref={plot} className="sg-heatmap__plot" role="img" aria-label={named} aria-describedby={nr && nc ? hintId : undefined}
          tabIndex={nr && nc ? 0 : undefined} data-active={a ? '' : undefined} data-keys={keyed ? '' : undefined}
          style={{ '--_sg-heat-label': labelCol, '--_sg-heat-cols': Math.max(1, nc), '--_sg-heat-h': `${height}px` } as CSSProperties}
          {...plotEvents}>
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
          <div ref={tip} className="sg-chart__tip sg-heatmap__tip" aria-hidden="true" onPointerLeave={tipLeave}>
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
      <div className="sg-visually-hidden" aria-live="polite">{say}</div>
      {table}
    </figure>
  );
});
