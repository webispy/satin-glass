import { forwardRef, type CSSProperties, type ElementType, type ComponentPropsWithoutRef, type ComponentPropsWithRef } from 'react';
import { cx, space } from './utils';

type PolyProps<E extends ElementType, P> = P & Omit<ComponentPropsWithoutRef<E>, keyof P | 'as'>;

/** A value per width: `base` from 0, then `sm` from 480 px, `md` from 720 px and `lg` from 960 px (inclusive). The
    width is the content width of the nearest Container, or the window's when there is none. A key left out keeps the
    value of the one before it; `base` left out is 1. */
export type GridBreakpoints<T> = {
  /** from 0 px (left out: 1) */
  base?: T;
  /** from 480 px (left out: the base value) */
  sm?: T;
  /** from 720 px (left out: the sm value) */
  md?: T;
  /** from 960 px (left out: the md value) */
  lg?: T;
};
const KEYS = ['base', 'sm', 'md', 'lg'] as const;
/* counts and spans are whole numbers up to MOST; a span of FULL, more than any count, is clamped to the columns, so it
   is the whole row and can sit in a map beside numbers */
const MOST = 1000, FULL = 9999;

const count = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= MOST ? v : undefined);
/* a CSS string the browser reads, if it is not blank */
const css = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined);
/* a spacing option: a step ≥ 0 whose length is finite, or a CSS string; anything else is left out */
const gapOf = (v: unknown) => (typeof v === 'number' ? (Number.isFinite(v * 4) && v >= 0 ? space(v) : undefined) : css(v));
const length = (v: unknown, ok: (n: number) => boolean) =>
  (typeof v === 'number' ? (Number.isFinite(v) && ok(v) ? `${v}px` : undefined) : css(v));

/** writes a value or a map of values into `--name`, `--name-sm`, …, leaving out the keys that are not valid */
function inputs<T>(name: string, value: T | GridBreakpoints<T> | undefined, read: (v: T) => number | undefined, into: Record<string, unknown>) {
  if (value === undefined || value === null) return;
  if (typeof value !== 'object') { const n = read(value as T); if (n !== undefined) into[name] = n; return; }
  for (const k of KEYS) {
    const n = (value as GridBreakpoints<T>)[k] === undefined ? undefined : read((value as GridBreakpoints<T>)[k] as T);
    if (n !== undefined) into[k === 'base' ? name : `${name}-${k}`] = n;
  }
}

/* ================================================================================================ Container */
const MAX = { sm: '640px', md: '960px', lg: '1200px', full: 'none' } as const;

export type ContainerProps<E extends ElementType = 'div'> = PolyProps<E, {
  /** the element or component to render, whose attributes or options it then takes (default 'div'); it is laid out
      as a block */
  as?: E;
  /** the widest the Container gets, padding included: 'sm' 640 px, 'md' 960 px, 'lg' 1200 px (default), 'full' no
      limit, a number of px or any CSS length. It sits in the middle of the space it is given */
  maxWidth?: 'sm' | 'md' | 'lg' | 'full' | number | (string & {});
  /** the padding at its start and end, in 4 px units (a step of the spacing scale reads its token) or any CSS length.
      Left out, 16 px below a 600 px window and 24 px from 600 px; given, the same at every width */
  padding?: number | string;
  /** keeps each side's padding at least as wide as the screen's safe area on that side (a notch or rounded corner,
      once the page sets `viewport-fit=cover`). Off by default: set it on the one Container at the screen's edge */
  safeArea?: boolean;
  /** makes it the box that a Grid's `columns` map and a GridItem's `span` map measure (default true). False leaves
      only the width and padding, and the Grids inside measure the next Container out, or the window. Set it on a
      Container that holds fixed-position content in browsers before Chrome 129, Firefox 133 and Safari 18.4, which
      treat a measured box as the containing block of fixed-position descendants */
  queryContainer?: boolean;
}>;

/** Centres a page's content at a readable width with padding at its sides, and is the box the Grids inside it
    measure, so their column counts follow the Container's width rather than the window's */
export const Container = /* @__PURE__ */ forwardRef(function Container<E extends ElementType = 'div'>(
  { as, maxWidth, padding, safeArea, queryContainer = true, className, style, ...rest }: ContainerProps<E>, ref: React.Ref<HTMLElement>,
) {
  const Comp = (as ?? 'div') as ElementType;
  const own: Record<string, unknown> = {};
  const max = typeof maxWidth === 'string' && Object.prototype.hasOwnProperty.call(MAX, maxWidth) ? MAX[maxWidth as keyof typeof MAX] : length(maxWidth, (n) => n > 0);
  if (max !== undefined) own['--sg-container-max'] = max;
  const pad = gapOf(padding);
  if (pad !== undefined) own['--sg-container-pad'] = pad;
  return <Comp ref={ref} className={cx('sg-container', safeArea && 'sg-container--safe', !queryContainer && 'sg-container--plain', className)}
    style={{ ...own, ...style } as CSSProperties} {...rest} />;
}) as <E extends ElementType = 'div'>(p: ContainerProps<E> & { ref?: ComponentPropsWithRef<E>['ref'] }) => React.ReactElement | null;

/* ================================================================================================ Grid */
type GridTracks =
  | {
    /** as many equal columns as fit at no less than this width (px, or any CSS length; default 240); in a Grid
        narrower than that, one column as wide as the Grid. Cannot be combined with `columns` */
    minColumnWidth?: number | string;
    columns?: never;
  }
  | {
    /** exactly this many equal columns (1 to 1000), or a number per width measured on the nearest Container (or the
        window): `{ base: 1, sm: 2, lg: 4 }`. Replaces the automatic fitting of `minColumnWidth` */
    columns: number | GridBreakpoints<number>;
    minColumnWidth?: never;
  };

export type GridProps<E extends ElementType = 'div'> = PolyProps<E, GridTracks & {
  /** the element or component to render, whose attributes or options it then takes (default 'div'); a list is
      `as="ul" role="list"` with `li` children (`GridItem as="li"` for one that spans) */
  as?: E;
  /** the space between columns and rows, in 4 px units (a step of the spacing scale reads its token) or any CSS
      length (default 4: 16 px) */
  gap?: number | string;
  /** the space between rows when it differs from `gap` */
  rowGap?: number | string;
  /** where items sit in their row (CSS `align-items`); by default they stretch to the row's height */
  align?: CSSProperties['alignItems'];
}>;

/** Lays its children out in equal columns: as many as fit (`minColumnWidth`) or a set number per width (`columns`).
    Children are placed in their order, row by row */
export const Grid = /* @__PURE__ */ forwardRef(function Grid<E extends ElementType = 'div'>(
  { as, columns, minColumnWidth, gap, rowGap, align, className, style, ...rest }: GridProps<E>, ref: React.Ref<HTMLElement>,
) {
  const Comp = (as ?? 'div') as ElementType;
  const own: Record<string, unknown> = {};
  const explicit = columns !== undefined && columns !== null;
  if (explicit) inputs('--sg-grid-columns', columns, count, own);
  else { const min = length(minColumnWidth, (n) => n > 0); if (min !== undefined) own['--sg-grid-min'] = min; }
  const g = gapOf(gap), rg = gapOf(rowGap);
  if (g !== undefined) own['--sg-grid-gap'] = g;
  if (rg !== undefined) own['--sg-grid-row-gap'] = rg;
  if (align !== undefined) own.alignItems = align;
  return <Comp ref={ref} className={cx('sg-grid', explicit && 'sg-grid--columns', className)} style={{ ...own, ...style } as CSSProperties} {...rest} />;
}) as <E extends ElementType = 'div'>(p: GridProps<E> & { ref?: ComponentPropsWithRef<E>['ref'] }) => React.ReactElement | null;

export type GridItemProps<E extends ElementType = 'div'> = PolyProps<E, {
  /** the element or component to render, whose attributes or options it then takes (default 'div'); `as={Card}`
      makes the card itself the item, so it stretches to the row's height. Not a Grid: a Grid that spans goes inside
      a GridItem, `<GridItem span={2}><Grid columns={3} /></GridItem>` (rendered as one, its span is 1) */
  as?: E;
  /** how many columns it takes (default 1): a number, 'full' for the whole row, or a value per width. Never more than
      the Grid has at that width. In a Grid without `columns`, only `span="full"` widens it: numbers and maps take
      one column */
  span?: number | 'full' | GridBreakpoints<number | 'full'>;
}>;

/** A child of a Grid that takes more than one column. Any other child is placed in one column */
export const GridItem = /* @__PURE__ */ forwardRef(function GridItem<E extends ElementType = 'div'>(
  { as, span, className, style, ...rest }: GridItemProps<E>, ref: React.Ref<HTMLElement>,
) {
  const Comp = (as ?? 'div') as ElementType;
  const own: Record<string, unknown> = {};
  if (span !== 'full') inputs<number | 'full'>('--sg-grid-span', span, (v) => (v === 'full' ? FULL : count(v)), own);
  return <Comp ref={ref} className={cx('sg-grid-item', span === 'full' && 'sg-grid-item--full', className)} style={{ ...own, ...style } as CSSProperties} {...rest} />;
}) as <E extends ElementType = 'div'>(p: GridItemProps<E> & { ref?: ComponentPropsWithRef<E>['ref'] }) => React.ReactElement | null;
