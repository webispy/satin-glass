/* Stat (0.3): one number that matters, how it moved, and its recent shape. The change is said in words as well
   as colour and arrow (colour alone is not enough); whether "up" is good is up to the metric (invert). */
import { forwardRef, useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { animate, prefersReducedMotion } from '@satin-glass/core';
import { cx, useIsoLayoutEffect } from './utils';
import { Skeleton } from './skeleton';
import { Sparkline } from './charts';
import { useMessages, useWordLang } from './messages';
import { shownSlot } from './badge-slot';

/* aria-busy is its own while `loading` */
export type StatProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** what the number is, above it */
  label: ReactNode;
  /** the number itself, formatted as it should be shown */
  value: ReactNode;
  /** change against the comparison period, e.g. "+12.4%"; the direction follows its sign, and a zero ("+0%") is no change, unless `direction` is set */
  delta?: ReactNode;
  /** which way the change went (arrow, colour and the words read out); set it when `delta` is not a signed string
      or number */
  direction?: 'up' | 'down' | 'flat';
  /** a rise is bad for this metric (costs, errors, churn); `deltaMeaning`, when set, comes first */
  invert?: boolean;
  /** what a change means, which sets its colour: a rise is good, a fall is good, or neither (the change keeps the
      label's colour). The arrow and the words read out still follow the direction, and no change is always neutral.
      Default: from `invert` (a rise is good, or bad with `invert`) */
  deltaMeaning?: 'increase-is-good' | 'decrease-is-good' | 'neutral';
  /** a note after the change, e.g. "vs last week" */
  hint?: ReactNode;
  /** recent values for the sparkline */
  trend?: readonly number[];
  /** a small icon before the label (decorative) */
  icon?: ReactNode;
  /** skeletons in place of the value, the change and the sparkline, each as tall as what it stands for, and
      aria-busy; the label stays */
  loading?: boolean;
  /** spoken words for the direction (default: Up / Down / No change, in Korean for a Korean locale); an element (a
      span with its own `lang`, say) for words in another language than the text around them */
  labels?: { up?: ReactNode; down?: ReactNode; flat?: ReactNode };
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
  className?: string; style?: CSSProperties;
};

const Arrow = ({ d }: { d: 'up' | 'down' | 'flat' }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className="sg-stat__arrow">{d === 'flat' ? <path d="M3 8h10" /> : d === 'up' ? <path d="M8 13V3.5M4 7.5l4-4 4 4" /> : <path d="M8 3v9.5M4 8.5l4 4 4-4" />}</svg>
);

export const Stat = /* @__PURE__ */ forwardRef<HTMLDivElement, StatProps>(function Stat({ label, value, delta, direction, invert, deltaMeaning, hint, trend, icon, loading, labels = {}, locale, className, 'aria-busy': appBusy, ...rest }, ref) {
  const val = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const words = useMessages(locale).stat, lang = useWordLang(locale);
  const text = typeof delta === 'string' || typeof delta === 'number' ? String(delta) : '';
  /* the sign says which way, unless every digit is a zero ("+0%", "-0.0%" from a formatter that always signs): no
     change, whatever its sign. Every digit, not the first number: "+0:30" and "+0 001" are a rise */
  const zero = /[0٠۰]/.test(text) && !/[^0٠۰\P{Nd}]/u.test(text);
  const dir = direction ?? (zero ? 'flat' : /^\s*[-−–]/.test(text) ? 'down' : /^\s*\+/.test(text) || (parseFloat(text) > 0) ? 'up' : 'flat');
  /* the meaning, when given, over invert; no change, or a change that means neither, is neutral */
  const falls = deltaMeaning ? deltaMeaning === 'decrease-is-good' : !!invert;
  const good = dir === 'flat' || deltaMeaning === 'neutral' ? 'neutral' : (dir === 'up') !== falls ? 'good' : 'bad';
  /* a new value settles in from below (content change: instant under reduced motion) */
  useIsoLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    const v = val.current;
    if (v && !prefersReducedMotion(v)) animate(v, [{ opacity: 0.2, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], 'snappy');
  }, [typeof value === 'string' || typeof value === 'number' ? value : null]);
  const hasHint = shownSlot(hint);
  const foot = (
    <>
      {delta !== undefined && (
        <span className="sg-stat__delta" data-good={good}>
          <Arrow d={dir} /><span className="sg-visually-hidden" lang={lang(labels[dir], words, dir)}>{(dir === 'up' ? labels.up ?? words.up : dir === 'down' ? labels.down ?? words.down : labels.flat ?? words.flat)} </span>{delta}
        </span>
      )}
      {hasHint && <span className="sg-stat__hint">{hint}</span>}
    </>
  );
  return (
    <div ref={ref} {...rest} className={cx('sg-stat', className)} aria-busy={loading || appBusy}>
      <div className="sg-stat__head">{icon && <span className="sg-stat__icon" aria-hidden="true">{icon}</span>}<span className="sg-stat__label">{label}</span></div>
      {loading ? (
        /* each skeleton takes the height of the part it stands for (the value's line, the sparkline's), so the card
           keeps its height while it loads and nothing below it moves; the foot is laid out as it will be, unseen
           (a hint can wrap to a second line), with its skeleton over it. The value's and the sparkline's are blocks, with
           a skeleton's own corners (xs); the foot's is a line of text, with a text line's */
        <>
          <Skeleton variant="rect" width="55%" height={30} style={{ margin: '6px 0 4px' }} />
          {(delta !== undefined || hasHint) && <div className="sg-stat__foot sg-stat__foot--loading" aria-hidden="true"><Skeleton width="40%" height={12} className="sg-stat__foot-skeleton" style={{ margin: 0 }} />{foot}</div>}
          {trend && trend.length > 1 && <Skeleton variant="rect" height={32} style={{ margin: '8px 0 -6px' }} />}
        </>
      ) : (
        <>
          <div ref={val} className="sg-stat__value">{value}</div>
          {(delta !== undefined || hasHint) && <div className="sg-stat__foot">{foot}</div>}
          {trend && trend.length > 1 && <Sparkline className="sg-stat__spark" values={trend} tone={good === 'bad' ? 'danger' : good === 'good' ? 'success' : 'accent'} />}
        </>
      )}
    </div>
  );
});
