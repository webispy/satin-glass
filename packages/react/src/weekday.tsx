/* Weekdays (0.3): pick any days of the week — an alarm's repeat, opening days, a recurring booking. A row of round
   toggles in the calendar's own day shape; a chosen day fills from the middle on the pop spring. describeWeekdays
   says a set the way people do ("매일", "주중", "월, 수, 금"). Days are numbers as in Date#getDay (0 = Sunday). */
import { forwardRef, useMemo, type HTMLAttributes } from 'react';
import { cx, useControllable, type UseList } from './utils';
import { useLocaleOf } from './messages';
import { weekdayNames, weekdayOrder } from './weekday-words';
export { describeWeekdays } from './weekday-words';


export type WeekdayPickerProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'onChange' | 'defaultValue'> & {
  value?: readonly number[]; defaultValue?: readonly number[]; onChange?: (days: number[]) => void;
  /** BCP 47 locale for the day names (default: the ThemeProvider's `locale`, else 'en-US') */
  locale?: string;
  /** 0 = Sunday (default), 1 = Monday */
  weekStartsOn?: 0 | 1;
  /** 'sm' is smaller days, for a list row */
  size?: 'sm' | 'md';
  disabled?: boolean;
  'aria-label': string;
};

/** Toggles for the seven days; the value is the chosen days, sorted from Sunday. Each button shows the day's narrow
    label for the locale ("T"). Its accessible name starts with that label and adds the full name in parentheses when
    they differ ("T (Thursday)"), so the name contains the label as a separate word and days with the same label have
    different names. */
export const WeekdayPicker = /* @__PURE__ */ forwardRef<HTMLDivElement, WeekdayPickerProps>(function WeekdayPicker({ value, defaultValue = [], onChange, locale: localeProp, weekStartsOn = 0, size = 'md', disabled, className, ...rest }, ref) {
  const [v, setV] = (useControllable as UseList)<number>(value, defaultValue, onChange);
  const locale = useLocaleOf(localeProp);
  const narrow = useMemo(() => weekdayNames(locale, 'narrow'), [locale]), long = useMemo(() => weekdayNames(locale, 'long'), [locale]);
  /* the label as a word of its own, then the full name (WCAG 2.5.3 as the docs apply it: 화요일 alone holds 화 only
     as part of a word, and "Thursday" does not contain "T" as one) */
  const nameOf = (d: number) => (narrow[d] === long[d] ? long[d] : `${narrow[d]} (${long[d]})`);
  const set = new Set(v);
  return (
    /* the day names are in `locale`'s language; without one, an app's own lang stands */
    <div ref={ref} {...rest} role="group" lang={localeProp ?? rest.lang} className={cx('sg-weekdays', size === 'sm' && 'sg-weekdays--sm', className)}>
      {weekdayOrder(weekStartsOn).map((d) => (
        <button key={d} type="button" className="sg-weekday" aria-pressed={set.has(d)} aria-label={nameOf(d)} disabled={disabled}
          data-weekend={d === 0 || d === 6 || undefined}
          onClick={() => { const n = new Set(set); if (n.has(d)) n.delete(d); else n.add(d); setV([...n].sort((a, b) => a - b)); }}>
          <span aria-hidden="true">{narrow[d]}</span>
        </button>
      ))}
    </div>
  );
});
