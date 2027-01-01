/* Internal: what tells a chart's series apart besides colour (#920): the line of each series in a LineChart and the point
   of each group in a ScatterChart, and the sample of either that the legend and the tooltip show. */
import type { CSSProperties } from 'react';
import { cx } from './utils';

/** how a line is drawn: 'solid', or a pattern of dashes and dots */
export type LinePattern = 'solid' | 'dashed' | 'dotted' | 'dash-dot' | 'short-dash' | 'dash-dot-dot';
/** what a point is drawn as; a 'cross' stands upright, as a plus sign does */
export type PointShape = 'circle' | 'square' | 'triangle' | 'diamond' | 'cross' | 'triangle-down';

/** the order they are given in, one per series colour */
export const LINES: readonly LinePattern[] = ['solid', 'dashed', 'dotted', 'dash-dot', 'short-dash', 'dash-dot-dot'];
export const SHAPES: readonly PointShape[] = ['circle', 'square', 'triangle', 'diamond', 'cross', 'triangle-down'];

/** One of `all` for each entry: its own, else the chart's, else an automatic one (`auto`), and the first for a single
    entry. The automatic ones follow the entries' order, whichever are hidden. Colours repeat after as many entries as
    there are values: an automatic one first keeps clear of those with its entry's colour, then of its own round of
    colours, then of whatever the app gave. A value that is not one of `all` counts as left out */
export function assign<T extends string>(all: readonly T[], own: readonly (T | undefined)[], chart: T | undefined): { value: T; auto: boolean }[] {
  const out = own.map((v) => [v, chart].find((o) => o !== undefined && all.includes(o))), given = [...out], n = all.length;
  return given.map((v, i) => {
    if (v !== undefined) return { value: v, auto: false };
    if (given.length === 1) return { value: all[0], auto: false };
    const round = Math.floor(i / n);
    const clash = (o: T) => {
      let c = given.includes(o) ? 1 : 0;
      out.forEach((w, k) => { if (w === o) c = Math.max(c, k % n === i % n ? 3 : Math.floor(k / n) === round ? 2 : 0); });
      return c;
    };
    /* each round starts one further on than the last */
    const order = all.map((_, k) => all[(i + round + k) % n]), clashes = order.map(clash);
    const value = order[clashes.indexOf(Math.min(...clashes))];
    out[i] = value;
    return { value, auto: true };
  });
}

/* each shape's corners around its point, for a circle of radius 5: about as much ink each, so none looks heavier */
const CORNERS: Record<Exclude<PointShape, 'circle'>, readonly (readonly [number, number])[]> = {
  square: [[-4.5, -4.5], [4.5, -4.5], [4.5, 4.5], [-4.5, 4.5]],
  triangle: [[0, -6.6], [6.2, 4.6], [-6.2, 4.6]],
  'triangle-down': [[0, 6.6], [6.2, -4.6], [-6.2, -4.6]],
  diamond: [[0, -6.1], [6.1, 0], [0, 6.1], [-6.1, 0]],
  cross: [[-2.4, -5.7], [2.4, -5.7], [2.4, -2.4], [5.7, -2.4], [5.7, 2.4], [2.4, 2.4], [2.4, 5.7], [-2.4, 5.7], [-2.4, 2.4], [-5.7, 2.4], [-5.7, -2.4], [-2.4, -2.4]],
};
/** a shape's outline about a point, as large as a circle of radius `r` */
export const shapePath = (shape: Exclude<PointShape, 'circle'>, x: number, y: number, r: number) =>
  `M${CORNERS[shape].map(([u, v]) => `${(x + (u * r) / 5).toFixed(2)},${(y + (v * r) / 5).toFixed(2)}`).join('L')}Z`;

/** a line as drawn: its pattern, whether that is an automatic one, and whether the chart's samples show in every theme */
export type LineMark = { value: LinePattern; auto: boolean; always: boolean };

/** the class that draws a line's pattern (charts.css); an automatic one shows where the stylesheet says */
export const lineClass = (m: { value: LinePattern; auto: boolean }) => m.value === 'solid' ? '' : cx(`sg-chart__line--${m.value}`, m.auto && 'sg-chart__line--auto');

/** What names a series by its looks in the legend and the tooltip: its point, its colour, or its line; for a line that is
    drawn in some themes only, both, of which the stylesheet shows one */
export function Swatch({ color, line, shape }: { color: string; line?: LineMark; shape?: PointShape }) {
  if (shape) return (
    <svg className="sg-chart__point" width="12" height="12" viewBox="-7 -7 14 14" aria-hidden="true" style={{ fill: color }}>
      {shape === 'circle' ? <circle r="5" /> : <path d={shapePath(shape, 0, 0, 5)} />}
    </svg>
  );
  return (
    <>
      {!line?.always && <span className={cx('sg-chart__swatch', line && 'sg-chart__swatch--lined')} style={{ background: color }} aria-hidden="true" />}
      {/* wide enough for the longest pattern to show whole */}
      {line && <svg className={cx('sg-chart__sample', line.always && 'sg-chart__sample--always')} width="36" height="10" aria-hidden="true" style={{ color } as CSSProperties}><path className={cx('sg-chart__sample-line', lineClass(line))} d="M2,5H34" /></svg>}
    </>
  );
}
