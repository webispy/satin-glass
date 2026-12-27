/* Meter (0.5): a value within a known range — storage used, a quota, a score. Not progress (a task moving to its
   end: Progress) and not a mark beside a number in a table cell (BarMeter).
   The track is a groove (the path the value runs along); the fill is flat, from the inline start. The value comes
   from data, not from a hand, so a change is drawn at once in every motion setting.
   With low / high / optimum the tone follows the bands the way HTML's <meter> rates them: in the optimum band it is
   good (success), one band off suboptimal (warning), two bands off bad (danger). Meaning goes in words too: `status`
   is shown under the bar and read with it. */
import { forwardRef, useMemo, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { cx, useStableId, type Tone } from './utils';
import { useLocaleOf, useMessages, useWordLang } from './messages';
import { numberFormat } from './number-format';
import { meterTone } from './meter-tone';
import { rangeShare } from './range';
import { shownSlot } from './badge-slot';
export { meterTone };

/* the meter role and its value attributes are on the inner track; the root takes the app's attributes */
export type MeterProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** the measured amount; drawn clamped to the range, and "Unavailable" when it is not a finite number */
  value: number;
  /** the bottom of the range (default 0) */
  min?: number;
  /** the top of the range (default 100) */
  max?: number;
  /** the visible label, also the meter's name */
  label: ReactNode;
  /** the visible value, also what a screen reader says (default: the share of the range as a percentage,
      written the locale's way) */
  format?: (value: number) => string;
  /** what a screen reader says instead of the visible value, e.g. "37 GB of 50 GB" */
  valueText?: string;
  /** bands as in <meter>: below low is low, above high is high; optimum says which band is best */
  low?: number;
  /** above this the value is in the high band (see `low`) */
  high?: number;
  /** a value in the best band: it decides whether low or high values are good (see `low`) */
  optimum?: number;
  /** the fill's tone; overrides the one the bands give (default accent) */
  tone?: Tone;
  /** a line under the bar that says what the value means ("Almost full"); read with the meter */
  status?: ReactNode;
  /** the value at the end of the label row; false hides it from sight only (it is still read out) */
  showValue?: boolean;
  /** 'sm' is a thinner bar and smaller text */
  size?: 'sm' | 'md';
  labels?: { unavailable?: string };
  /** the locale of the built-in words and of the percentage (default: the theme's, else 'en-US') */
  locale?: string;
  className?: string; style?: CSSProperties;
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));


export const Meter = /* @__PURE__ */ forwardRef<HTMLDivElement, MeterProps>(function Meter({ value, min = 0, max = 100, label, format, valueText, low, high, optimum, tone, status, showValue = true, size = 'md', labels, locale: localeProp, className, ...rest }, ref) {
  const id = useStableId('sg-meter');
  const locale = useLocaleOf(localeProp), words = useMessages(locale), lang = useWordLang(localeProp);
  const pct = useMemo(() => numberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }), [locale]);
  const ok = Number.isFinite(value) && Number.isFinite(min) && Number.isFinite(max) && max > min;
  const v = ok ? clamp(value, min, max) : 0;
  const p = ok ? rangeShare(v, min, max) : 0;
  const shown = ok ? (format ? format(v) : pct.format(p)) : labels?.unavailable ?? words.unavailable;
  const hasStatus = shownSlot(status);
  const t = tone ?? (ok ? meterTone(v, min, max, low, high, optimum) : null) ?? 'accent';
  return (
    <div ref={ref} {...rest} className={cx('sg-meter', size === 'sm' && 'sg-meter--sm', className)} data-tone={t}>
      <div className="sg-meter__head">
        <span id={`${id}-label`} className="sg-meter__label">{label}</span>
        {(showValue || !ok) && <span className="sg-meter__value" aria-hidden={ok || undefined} lang={ok ? undefined : lang(labels?.unavailable, words, 'unavailable')}>{shown}</span>}
      </div>
      {ok
        ? (
          <div className="sg-meter__track" role="meter" aria-labelledby={`${id}-label`} aria-valuemin={min} aria-valuemax={max} aria-valuenow={v}
            aria-valuetext={valueText ?? shown} aria-describedby={hasStatus ? `${id}-status` : undefined}>
            <span className="sg-meter__fill" style={{ width: `${(p * 100).toFixed(2)}%` }} />
          </div>
        )
        : <div className="sg-meter__track" aria-hidden="true" />}
      {hasStatus && <span id={`${id}-status`} className="sg-meter__status">{status}</span>}
    </div>
  );
});
