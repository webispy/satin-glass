/* The Satin catalog's values, checked and written. A binding can resolve to missing data now, to the wrong type later
   and to valid data after that, so what the processor checked on the wire is checked again once resolved, before
   anything reaches a Satin control. Values are written in the session's locale. */
import type { Format } from './schema';

/** a resolved value: there (and of the shape the component takes), not there yet, or of another shape. `shape` names
    the failure by the field and the kind of failure, never by the value, so that it is reported once however many
    different values fail the same way */
export type Checked<T> = { state: 'ok'; value: T } | { state: 'missing' } | { state: 'wrong'; shape: string; why: string };
export const ok = <T,>(value: T): Checked<T> => ({ state: 'ok', value });
export const MISSING: Checked<never> = { state: 'missing' };
export const wrong = (shape: string, why: string): Checked<never> => ({ state: 'wrong', shape, why });

/** a value as written, or why it does not fit its format (`shape`: the kind of failure); null and undefined are a
    missing value (written as none) */
export type Written = { ok: true; text: string | undefined; sort: string | number | undefined } | { ok: false; shape: string; why: string };

/** where a value is written: the session's language, and the time zone an instant is shown in when its format names
    none (the session's; undefined for the device's) */
export type Place = { locale: string; timeZone?: string };

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|([+-])(\d{2}):(\d{2}))$/i;
/* a day of the proleptic Gregorian calendar, years 0000 to 9999 included */
const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (y: number, m: number) => (m === 2 ? (leap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);
const isDay = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m);
/** the time of a day at UTC midnight plus `ms`; unlike Date.UTC, keeps a year below 100 as written */
function utc(y: number, m: number, d: number, ms = 0): number {
  const t = new Date(0);
  t.setUTCFullYear(y, m - 1, d);
  return t.getTime() + ms;
}
/** a calendar day "YYYY-MM-DD", as its UTC midnight; NaN for a day that does not exist (2026-02-30 is not moved on) */
export function parseDay(v: unknown): number {
  const m = typeof v === 'string' ? DAY.exec(v) : null;
  return m && isDay(+m[1], +m[2], +m[3]) ? utc(+m[1], +m[2], +m[3]) : NaN;
}
/** an instant in ISO 8601 with its offset or Z, as its time to the millisecond; NaN unless every part is in range
    (no 24:00, no leap second, no 2026-02-30) */
export function parseInstant(v: unknown): number {
  const m = typeof v === 'string' ? INSTANT.exec(v) : null;
  if (!m) return NaN;
  const [y, mo, d, h, mi, s = 0] = [+m[1], +m[2], +m[3], +m[4], +m[5], m[6] === undefined ? 0 : +m[6]];
  const oh = m[10] === undefined ? 0 : +m[10], om = m[11] === undefined ? 0 : +m[11];
  if (!isDay(y, mo, d) || h > 23 || mi > 59 || s > 59 || oh > 23 || om > 59) return NaN;
  /* milliseconds: the first three digits of the fraction, padded on the right; the rest is dropped, never rounded up
     into the next second (or day) */
  const ms = +`${m[7] ?? ''}000`.slice(0, 3);
  const offset = (m[9] === '-' ? -1 : 1) * (oh * 60 + om) * 60000;
  return utc(y, mo, d, ((h * 60 + mi) * 60 + s) * 1000 + ms) - offset;
}
/* formatters are costly to make and a table writes thousands of values: kept per locale and options */
const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();
function fmt<T extends Intl.NumberFormat | Intl.DateTimeFormat>(key: string, make: () => T): T {
  let f = cache.get(key) as T | undefined;
  if (!f) { if (cache.size > 200) cache.clear(); f = make(); cache.set(key, f); }
  return f;
}
const numberFormat = (locale: string, o: Intl.NumberFormatOptions) => fmt(`n|${locale}|${JSON.stringify(o)}`, () => new Intl.NumberFormat(locale, o));
const dateFormat = (locale: string, o: Intl.DateTimeFormatOptions) => fmt(`d|${locale}|${JSON.stringify(o)}`, () => new Intl.DateTimeFormat(locale, o));

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** the options a number format takes: percentages to one decimal place; a change keeps its sign */
function numberOptions(f: Format, signed: boolean): Intl.NumberFormatOptions {
  const sign: Intl.NumberFormatOptions = signed ? { signDisplay: 'exceptZero' } : {};
  if (f.kind === 'currency') return { style: 'currency', currency: f.currency, ...sign };
  if (f.kind === 'percent') return { style: 'percent', maximumFractionDigits: 1, ...sign };
  return sign;
}

/**
 * Writes a value by its format in the locale. Without a format, a number is written as a number and a string as it
 * is. `number`, `currency` and `percent` take a finite number; `date` a calendar day ("2026-12-11", no time zone);
 * `datetime` an instant in ISO 8601 with its offset, shown in the format's `timeZone`, else the session's, else the
 * device's; `text` a string, or a number written as it is. `sort` is the raw value a table sorts by (an instant's time,
 * for `datetime`).
 */
export function write(v: unknown, f: Format | undefined, { locale, timeZone }: Place, signed = false): Written {
  if (v === null || v === undefined) return { ok: true, text: undefined, sort: undefined };
  const kind = f?.kind ?? (typeof v === 'number' ? 'number' : 'text');
  try {
    switch (kind) {
      case 'number': case 'currency': case 'percent': {
        if (!isNumber(v)) return { ok: false, shape: kind, why: `a ${kind} value must be a finite number, not ${describe(v)}` };
        const n = f?.kind === 'percent' && f.percentOf === 'whole' ? v / 100 : v;
        return { ok: true, text: numberFormat(locale, numberOptions(f ?? { kind: 'number' }, signed)).format(n), sort: v };
      }
      case 'date': {
        /* a day that does not exist (2026-02-30) is refused, not moved on; YYYY-MM-DD sorts as text */
        const t = parseDay(v);
        if (!Number.isFinite(t)) return { ok: false, shape: kind, why: `a date must be a calendar day written YYYY-MM-DD, not ${describe(v)}` };
        return { ok: true, text: dateFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(t), sort: v as string };
      }
      case 'datetime': {
        /* sorted by the instant, whatever its offset */
        const t = parseInstant(v);
        if (!Number.isFinite(t)) return { ok: false, shape: kind, why: `a datetime must be an instant in ISO 8601 with its offset or Z, not ${describe(v)}` };
        const zone = (f?.kind === 'datetime' ? f.timeZone : undefined) ?? timeZone;
        return { ok: true, text: dateFormat(locale, { dateStyle: 'medium', timeStyle: 'short', ...(zone ? { timeZone: zone } : {}) }).format(t), sort: t };
      }
      default: {
        if (typeof v === 'string') return { ok: true, text: v, sort: v };
        if (isNumber(v)) return { ok: true, text: String(v), sort: v };
        return { ok: false, shape: kind, why: `a text value must be a string or a number, not ${describe(v)}` };
      }
    }
  } catch (e) {
    /* Intl refuses an unknown time zone or currency */
    return { ok: false, shape: `${kind}:refused`, why: `the format could not be used (${e instanceof Error ? e.message : String(e)})` };
  }
}

/** a short description of a value that does not fit, for a diagnostic (never the value itself, which may be long) */
export function describe(v: unknown): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'a list';
  if (typeof v === 'string') return v.length > 40 ? 'a long string' : JSON.stringify(v);
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'a number that is not finite';
  return `a${typeof v === 'object' ? 'n object' : ` ${typeof v}`}`;
}

/** displayed text: a string; missing while not there */
export function text(v: unknown, what: string): Checked<string> {
  if (v === undefined || v === null) return MISSING;
  return typeof v === 'string' ? ok(v) : wrong(what, `${what} must be a string, not ${describe(v)}`);
}

/** a field of a record, its own (a missing "constructor" or "toString" is missing, not the prototype's) */
export const own = (r: Record<string, unknown>, key: string): unknown => (Object.prototype.hasOwnProperty.call(r, key) ? r[key] : undefined);

/** a plain record: not a list, not null */
export const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
