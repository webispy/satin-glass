import { forwardRef, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes } from 'react';
import { cx, mergeRefs } from './utils';
import { useSpringFollow } from './use-spring-follow';
import { useMessages } from './messages';

/* its role and value attributes are its own (no aria-valuenow while indeterminate); the name comes from `label`, else
   an app's aria-label, else the built-in word */
export type ProgressProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'aria-valuemin' | 'aria-valuemax' | 'aria-valuenow'> & {
  /** progress from 0 to `max`; a value below 0 counts as 0, and one above `max` as `max`. Leave unset while the
      amount is not known (an indeterminate bar); NaN is taken as unset */
  value?: number;
  /** the value at which progress is complete (default 100). When `max` is 0, negative or not finite (such as 0
      while a total is not known yet), the bar is indeterminate */
  max?: number;
  /** 'sm' is a thinner bar */
  size?: 'sm' | 'md';
  /** the accessible name: what is in progress (default "Progress") */
  label?: string;
};
export const Progress = /* @__PURE__ */ forwardRef<HTMLDivElement, ProgressProps>(function Progress({ value, max = 100, size = 'md', label, className, 'aria-label': ariaLabel, ...rest }, ref) {
  const words = useMessages();
  /* the amount is known with a value and a finite total above zero. 0 of 0 (a download whose size has not arrived)
     would be NaN, and a spring given NaN keeps it: no later amount moves it or brings it to rest */
  const total = Number.isFinite(max) && max > 0;
  const indeterminate = value === undefined || Number.isNaN(value) || !total;
  const p = indeterminate ? 0 : Math.min(1, Math.max(0, value / max));
  const el = useRef<HTMLDivElement>(null), bar = useRef<HTMLSpanElement>(null);
  /* a JS spring (smooth, of the personality) so frequent updates — a download ticking every 100 ms — keep their
     momentum instead of restarting a CSS transition from rest each time (which reads as stair-steps) */
  /* the bar's place for the page a server sends, kept as the first render had it: React writes it once, and the spring
     has it from then on */
  const [seed] = useState(() => (indeterminate ? undefined : { '--_p': p.toFixed(4) } as CSSProperties));
  useSpringFollow(el, p, !indeterminate, (v) => bar.current?.style.setProperty('--_p', Math.min(1, Math.max(0, v)).toFixed(4)));
  const refs = useMemo(() => mergeRefs(ref, el), [ref]);
  return (
    <div ref={refs} {...rest} role="progressbar" aria-label={label ?? ariaLabel ?? words.progress} aria-valuemin={0} aria-valuemax={total ? max : undefined} aria-valuenow={indeterminate ? undefined : Math.min(max, Math.max(0, value))}
      className={cx('sg-progress', size === 'sm' && 'sg-progress--sm', indeterminate && 'sg-progress--indeterminate', className)}>
      <span ref={bar} className="sg-progress__bar" style={seed} />
    </div>
  );
});
