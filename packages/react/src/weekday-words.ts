import { mergeMessages, messagesFor, type MessagesOverride } from './words';

export const weekdayNames = (locale: string, style: 'narrow' | 'short' | 'long') => {
  const f = new Intl.DateTimeFormat(locale, { weekday: style });
  return Array.from({ length: 7 }, (_, d) => f.format(new Date(2023, 0, 1 + d)));   /* 2023-01-01 was a Sunday */
};
export const weekdayOrder = (weekStartsOn: number) => Array.from({ length: 7 }, (_, i) => (i + weekStartsOn) % 7);

/** Describes a set of days as people say it: "Every day", "Weekdays", "Weekends" or "Mon, Wed, Fri", or
    `options.never` when there are none. The phrases are built in for English and Korean (other locales get English;
    `options.messages` replaces them); the day names follow any locale. A plain function, so it reads no theme: pass
    `options.locale` (from useLocale() in a component), and the theme's `messages` for a language without built-in
    words; the default locale is 'en-US'.
    @param days the days, as in Date#getDay (0 = Sunday); in any order, repeats and numbers outside 0–6 ignored
    @param options how to write them
    @param options.locale the language of the words and day names (a BCP 47 tag)
    @param options.weekStartsOn the day the list of names starts from: 0 = Sunday, 1 = Monday
    @param options.never the text for no days (default "Never", in the locale's words)
    @param options.messages words over the built-in ones, in the shape of a theme's `messages` (only `weekdays` is read;
      useTheme().messages gives the theme's in effect)
    @returns the days in words */
export function describeWeekdays(days: readonly number[], { locale = 'en-US', weekStartsOn = 0, never, messages }: { locale?: string; weekStartsOn?: 0 | 1; never?: string; messages?: Pick<MessagesOverride, 'weekdays'> } = {}): string {
  const t = mergeMessages(messagesFor(locale), messages?.weekdays ? { weekdays: messages.weekdays } : undefined).weekdays;
  const set = new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6));
  const is = (...ds: number[]) => set.size === ds.length && ds.every((d) => set.has(d));
  if (set.size === 0) return never ?? t.never;
  if (set.size === 7) return t.every;
  if (is(1, 2, 3, 4, 5)) return t.weekdays;
  if (is(0, 6)) return t.weekends;
  const short = weekdayNames(locale, 'short');
  return weekdayOrder(weekStartsOn).filter((d) => set.has(d)).map((d) => short[d]).join(', ');
}
