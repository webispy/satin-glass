/* Internal to the wheels and the pickers built on them (TimePicker, DateTimePicker): not exported from the package. */
import { createContext } from './context';
import { dateFormat } from './date-format';
import type { Messages } from './messages';

/* A picker that commits what its wheels show (Done, Enter, leaving) first asks each wheel inside it to finish where it
   is going: a wheel reports a click's or a turn's row only once it lands, so a quick Done would otherwise take the row
   from before. Each Wheel adds its own flush while it is mounted. */
export type WheelFlushSet = Set<() => void>;
export const WheelFlush = /* @__PURE__ */ createContext<WheelFlushSet | null>(null);

/* Columns whose values depend on one another (an hour on the day's bound moves the minute, a year at its bound the
   month), so that a column with a click still on its way can tell a change made by the one beside it, which leaves the
   click standing, from a new value of the app's, which does not. Both are drawn with the values they came with:
   `turns` counts the rows the picker has taken from its columns; `from` changes when the values come from elsewhere
   (the app's value, another opening). */
export type WheelBeside = { turns: number; from: unknown };
export const WheelBesideCtx = /* @__PURE__ */ createContext<WheelBeside | null>(null);

export const pad = (n: number) => String(n).padStart(2, '0');
/* a real time from 00:00 to 23:59 (an hour of one digit taken, seconds dropped); anything else is none */
export const parseTime = (t?: string | null) => {
  const m = /^(\d|[01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d+)?)?$/.exec(t ?? '');
  return m ? { h: +m[1], m: +m[2] } : null;
};
/* the minutes between a wheel's rows: a whole number from 1 to 30 */
export const minuteStepOf = (n: number) => Math.max(1, Math.min(30, Math.floor(n) || 1));
/* now, in minutes since midnight, up to the next row of its hour (a step that does not divide the hour starts again at :00
   of the next) */
export const nextRow = (step: number, now = new Date()) => {
  const m = Math.ceil(now.getMinutes() / step) * step;
  return (m >= 60 ? (now.getHours() + 1) * 60 : now.getHours() * 60 + m) % (24 * 60);
};
/** what the locale writes for a time, and whether it uses a 12-hour clock with the period first (오전 7:30) or last (7:30 AM) */
export function timeLocale(locale: string, hour12: boolean | undefined, words: Messages) {
  const probe = dateFormat(locale, { hour: 'numeric', minute: '2-digit', ...(hour12 === undefined ? {} : { hour12 }) });
  const cycle = probe.resolvedOptions().hourCycle;
  const h12 = hour12 ?? (cycle === 'h11' || cycle === 'h12');
  const parts = (d: Date) => dateFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: h12 }).formatToParts(d);
  const am = parts(new Date(2000, 0, 1, 9)), pm = parts(new Date(2000, 0, 1, 21));
  const period = (p: Intl.DateTimeFormatPart[]) => p.find((x) => x.type === 'dayPeriod')?.value ?? '';
  const periodFirst = am.findIndex((x) => x.type === 'dayPeriod') < am.findIndex((x) => x.type === 'hour');
  return {
    h12, periodFirst, periods: [period(am) || 'AM', period(pm) || 'PM'],
    format: (h: number, m: number) => dateFormat(locale, { hour: 'numeric', minute: '2-digit', hour12: h12 }).format(new Date(2000, 0, 1, h, m)),
    labels: { ...words.time, cancel: words.cancel },
  };
}

