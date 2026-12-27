/* Skeleton (0.2): the shape of content that is on its way. A soft band of light passes over every placeholder
   at once (one sweep, in step across the screen); with reduced motion they breathe slowly instead.
   Placeholders are hidden from assistive technology: mark the loading region aria-busy. */
import { forwardRef, useMemo, useRef, type AnimationEvent, type CSSProperties, type HTMLAttributes } from 'react';
import { cx, mergeRefs, useIsoLayoutEffect } from './utils';

/* the clock's period: a whole number of both cycles, the sweep's (1600 ms) and reduced motion's breath (2000 ms,
   foundation.css), so placeholders mounted at different times share the phase of either */
const CYCLE_MS = 8000;

type Box = {
  /** the width in px, or any CSS length (default: the container's) */
  width?: number | string;
  /** the height in px, or any CSS length (default: a line of text's, or 120 px for a rectangle); with several
      `lines`, each line's */
  height?: number | string;
  /** the corner radius in px, or any CSS length (default: the theme's); with several `lines`, each line's */
  radius?: number | string;
};
/* aria-hidden is its own: a placeholder says nothing (mark the loading region aria-busy) */
export type SkeletonProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'aria-hidden'> & (
  | ({
      /** the shape: lines of text (default), a rectangle, or a circle */
      variant?: 'text';
      /** how many lines (the last one is shorter): a whole number from 1 to 1000; a fraction is cut off, and what is not
          a finite number is one line */
      lines?: number } & Box)
  | ({ variant: 'rect' } & Box)
  | { variant: 'circle';
      /** the diameter in px (default 40) */
      size?: number }
);

const len = (v: number | string | undefined) => (typeof v === 'number' ? `${v}px` : v);

const linesOf = (n = 1) => (Number.isFinite(n) ? Math.min(1000, Math.max(1, Math.trunc(n))) : 1);

export const Skeleton = /* @__PURE__ */ forwardRef<HTMLSpanElement, SkeletonProps>(function Skeleton(props, appRef) {
  const { variant = 'text', className, style } = props;
  const lines = props.variant === 'circle' || props.variant === 'rect' ? 1 : linesOf(props.lines);
  const { width, height, radius } = props.variant === 'circle' ? ({} as Box) : props;
  const size = props.variant === 'circle' ? props.size ?? 40 : 40;
  /* the rest is the app's, for the span */
  const { variant: _v, lines: _l, width: _w, height: _h, radius: _r, size: _s, className: _c, style: _st, onAnimationStart: appStart, 'aria-hidden': _a, ...rest } = props as SkeletonProps & Box & { lines?: number; size?: number; 'aria-hidden'?: unknown };
  const ref = useRef<HTMLSpanElement>(null);
  const refs = useMemo(() => mergeRefs(appRef, ref), [appRef]);
  /* every skeleton on the page shares one clock, so the light sweeps them together (or they breathe together): the
     delay is set when it mounts, and again on the shape whose animation starts (reduced motion turned on or off starts
     the other one in every placeholder at once, each with the delay of its own mount; a line added later starts its
     own, and the lines already running keep theirs) */
  const sync = (el: HTMLElement | null) => el?.style.setProperty('--_sync', `${-(performance.now() % CYCLE_MS)}ms`);
  useIsoLayoutEffect(() => { sync(ref.current); }, []);
  /* the clock is set whatever the app's handler does */
  const onAnimationStart = (e: AnimationEvent<HTMLSpanElement>) => { sync(e.target as HTMLElement); appStart?.(e); };
  if (variant === 'text' && lines > 1) {
    const h = len(height), r = len(radius);
    const line = (last: boolean): CSSProperties | undefined => (last || h !== undefined || r !== undefined
      ? { ...(last ? { width: '62%' } : {}), ...(h !== undefined ? { height: h } : {}), ...(r !== undefined ? { borderRadius: r } : {}) }
      : undefined);
    return (
      <span ref={refs} {...rest} onAnimationStart={onAnimationStart} className={cx('sg-skeleton-lines', className)} style={{ width: len(width), ...style }} aria-hidden="true">
        {/* every line takes the height and the corners given, as one line does; the last is shorter */}
        {Array.from({ length: lines }, (_, i) => <span key={i} className="sg-skeleton sg-skeleton--text" style={line(i === lines - 1)} />)}
      </span>
    );
  }
  const dims: CSSProperties = variant === 'circle'
    ? { width: size, height: size }
    : { width: len(width), height: len(height), borderRadius: len(radius) };
  return <span ref={refs} {...rest} onAnimationStart={onAnimationStart} className={cx('sg-skeleton', `sg-skeleton--${variant}`, className)} style={{ ...dims, ...style }} aria-hidden="true" />;
});
