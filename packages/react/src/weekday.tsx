/* Weekdays (0.3): pick any days of the week — an alarm's repeat, opening days, a recurring booking. A row of round
   toggles in the calendar's own day shape; a chosen day fills from the middle on the pop spring. describeWeekdays
   says a set the way people do ("매일", "주중", "월, 수, 금"). Days are numbers as in Date#getDay (0 = Sunday). */
import { forwardRef, useMemo, type HTMLAttributes } from 'react';
import { cx, useControllable } from './utils';
import { messagesFor, useLocaleOf } from './messages';

const names = (locale: string, style: 'narrow' | 'short' | 'long') => {
  const f = new Intl.DateTimeFormat(locale, { weekday: style });
  return Array.from({ length: 7 }, (_, d) => f.format(new Date(2023, 0, 1 + d)));   /* 2023-01-01 was a Sunday */
};
const order = (weekStartsOn: number) => Array.from({ length: 7 }, (_, i) => (i + weekStartsOn) % 7);

/** Describes a set of days as people say it: "Every day", "Weekdays", "Weekends" or "Mon, Wed, Fri", or
    `options.never` when there are none. The phrases are built in for English and Korean (other locales get English);
    the day names follow any locale. A plain function, so it reads no theme: pass `options.locale` (from useLocale()
    in a component); the default is 'en-US'.
    @param days the days, as in Date#getDay (0 = Sunday); in any order, repeats and numbers outside 0–6 ignored
    @param options how to write them
    @param options.locale the language of the words and day names (a BCP 47 tag)
    @param options.weekStartsOn the day the list of names starts from: 0 = Sunday, 1 = Monday
    @param options.never the text for no days (default "Never", in the locale's words)
    @returns the days in words */
export function describeWeekdays(days: number[], { locale = 'en-US', weekStartsOn = 0, never }: { locale?: string; weekStartsOn?: 0 | 1; never?: string } = {}): string {
  const t = messagesFor(locale).weekdays;
  const set = new Set(days.filter((d) => d >= 0 && d <= 6));
  const is = (...ds: number[]) => set.size === ds.length && ds.every((d) => set.has(d));
  if (set.size === 0) return never ?? t.never;
  if (set.size === 7) return t.every;
  if (is(1, 2, 3, 4, 5)) return t.weekdays;
  if (is(0, 6)) return t.weekends;
  const short = names(locale, 'short');
  return order(weekStartsOn).filter((d) => set.has(d)).map((d) => short[d]).join(', ');
}

export type WeekdayPickerProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'onChange' | 'defaultValue'> & {
  value?: number[]; defaultValue?: number[]; onChange?: (days: number[]) => void;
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
  const [v, setV] = useControllable<number[]>(value, defaultValue, onChange);
  const locale = useLocaleOf(localeProp);
  const narrow = useMemo(() => names(locale, 'narrow'), [locale]), long = useMemo(() => names(locale, 'long'), [locale]);
  /* the label as a word of its own, then the full name (WCAG 2.5.3 as the docs apply it: 화요일 alone holds 화 only
     as part of a word, and "Thursday" does not contain "T" as one) */
  const nameOf = (d: number) => (narrow[d] === long[d] ? long[d] : `${narrow[d]} (${long[d]})`);
  const set = new Set(v);
  return (
    /* the day names are in `locale`'s language; without one, an app's own lang stands */
    <div ref={ref} {...rest} role="group" lang={localeProp ?? rest.lang} className={cx('sg-weekdays', size === 'sm' && 'sg-weekdays--sm', className)}>
      {order(weekStartsOn).map((d) => (
        <button key={d} type="button" className="sg-weekday" aria-pressed={set.has(d)} aria-label={nameOf(d)} disabled={disabled}
          data-weekend={d === 0 || d === 6 || undefined}
          onClick={() => { const n = new Set(set); if (n.has(d)) n.delete(d); else n.add(d); setV([...n].sort((a, b) => a - b)); }}>
          <span aria-hidden="true">{narrow[d]}</span>
        </button>
      ))}
    </div>
  );
});
