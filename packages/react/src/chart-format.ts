/* Internal: the charts' default number format (tooltips, the data tables, a donut's centre; an axis's ticks take their
   digits from its step, tickFormat). Not exported from the package. */
import { STEP } from './ticks';

type Formatter = { format: (v: number) => string };
const formatters = new Map<string, Formatter>();
/** one Intl formatter per locale and options, shared (they are costly to build). Kept small: locale tags can come from
    requests, and a server lives long (as `cached` in words.ts). A minus is the minus sign (−), whatever the locale's
    data holds: many write a hyphen, which is shorter than a + and sits lower (#609 R-241) */
export const nf = (locale: string, opts: Intl.NumberFormatOptions): Formatter => {
  const k = `${locale}|${JSON.stringify(opts)}`;
  let f = formatters.get(k);
  if (!f) { const n = new Intl.NumberFormat(locale, opts); f = { format: (v) => n.format(v).replace(/-/g, '−') }; if (formatters.size >= 256) formatters.clear(); formatters.set(k, f); }
  return f;
};
export type Fmt = (v: number) => string;
const fmts = new Map<string, Fmt>();
/** a value: compact from 10,000 (scientific from 10¹⁵, which compact spells out in full), at most one decimal from 1,
    two significant digits below 1 (0.25, not 0.3; 0.04, not 0), scientific below 0.0001 (3.2E−12, not 0); -0 reads 0 */
export const defaultFmt = (locale: string): Fmt => {
  let fn = fmts.get(locale);
  if (!fn) {
    const f = nf(locale, { maximumFractionDigits: 1 }), c = nf(locale, { notation: 'compact', maximumFractionDigits: 1 });
    const small = nf(locale, { maximumSignificantDigits: 2 }), tiny = nf(locale, { notation: 'scientific', maximumSignificantDigits: 2 });
    const huge = nf(locale, { notation: 'scientific', maximumSignificantDigits: 3 });
    fn = (v) => { if (v === 0) return f.format(0); const a = Math.abs(v); return a >= 1e15 ? huge.format(v) : a >= 10000 ? c.format(v) : a >= 1 ? f.format(v) : a >= 1e-4 ? small.format(v) : tiny.format(v); };
    if (fmts.size >= 256) fmts.clear();
    fmts.set(locale, fn);
  }
  return fn;
};
/** the significant digits a number needs, to 12 (2.48 needs 3, 0.003 needs 1) */
const digits = (v: number) => {
  if (v === 0 || !Number.isFinite(v)) return 1;
  return Math.max(1, Math.abs(v).toPrecision(12).replace(/e.*$/, '').replace('.', '').replace(/^0+/, '').replace(/0+$/, '').length);
};
/** the bounds of a scale's classes, written so that no two neighbours read the same (8.6, "차트의 숫자"): the value
    format when it tells them apart, else more significant digits until it does (compact from 10,000, as values).
    With `exact`, a bound between 0.0001 and 10,000 is also written in full, to 6 significant digits (a domain of
    −12.4 to 12.4 reads −7.44 and −2.48, not −7.4 and −2.5), so a value is never written on the far side of the
    bound it is classed by */
export function boundsFormat(bounds: number[], locale: string, exact = false): Fmt {
  const apart = (fmt: Fmt) => bounds.every((b, i) => i === 0 || bounds[i - 1] === b || fmt(bounds[i - 1]) !== fmt(b));
  const plain = (b: number) => { const a = Math.abs(b); return a >= 1e-4 && a < 10000; };
  const need = exact ? Math.min(6, bounds.reduce((m, b) => (plain(b) ? Math.max(m, digits(b)) : m), 1)) : 1;
  const base = defaultFmt(locale);
  const full = exact ? nf(locale, { maximumSignificantDigits: need }) : null;
  if (apart(base) && (!full || bounds.every((b) => !plain(b) || base(b) === full.format(b)))) return base;
  const top = bounds.reduce((m, b) => Math.max(m, Math.abs(b)), 0);
  for (let sd = Math.max(3, need); sd <= 21; sd++) {
    const f = nf(locale, { maximumSignificantDigits: sd, ...(top >= 10000 && top < 1e15 ? { notation: 'compact' as const } : top >= 1e15 ? { notation: 'scientific' as const } : {}) });
    const fmt: Fmt = (v) => (v === 0 ? f.format(0) : f.format(v));
    if (apart(fmt)) return fmt;
  }
  return base;
}

/** An axis's tick labels, written with the digits its step needs and no more: a step of 0.25 reads 0.25 and 0.75 (one
    decimal read 0.3 and 0.8), one of 2 × 10⁻¹² reads 2E−12 (the value format read 0), 1,250,000 reads 1.25M. As values
    are, a tick from 10,000 is compact and one below is written out (an axis reads 5,000 then 10K, so its labels keep
    their width when its range grows past 10,000 and the plot does not jump sideways); the whole axis is scientific for
    a step below 0.0001 or a tick from 10¹⁵ (compact notation spells those out in hundreds of digits). */
export function tickFormat(ticks: number[], locale: string): Fmt {
  if (ticks.length < 2) return defaultFmt(locale);
  const gap = STEP.get(ticks) ?? Math.abs(ticks[1] - ticks[0]);
  const top = ticks.reduce((m, t) => Math.max(m, Math.abs(t)), 0);
  if (!(gap > 0) || !Number.isFinite(gap) || !(top > 0)) return defaultFmt(locale);
  /* the step niceTicks chose; else the nominal one read back from a gap that carries float error (0.0001 from
     0.00009999999999999996). Steps are m × 10^e with m one of 1, 2, 2.5, 5, and 2.5 needs one digit more */
  const step = +gap.toPrecision(3);
  const e = Math.floor(Math.log10(step) + 1e-9), m = +(step / 10 ** e).toPrecision(3);
  const extra = Number.isInteger(m) ? 0 : 1;
  const zero = nf(locale, {}).format(0);
  /* significant digits from a tick's magnitude down to the step's last digit; more if two ticks would still read the
     same (a tick held at the largest number sits off the step) */
  const digits = (v: number, more: number) => Math.min(21, Math.max(1, Math.floor(Math.log10(Math.abs(v)) + 1e-9) - e + 1 + extra + more));
  const plain = nf(locale, { maximumFractionDigits: Math.min(20, Math.max(0, extra - e)) });
  const sci = step < 1e-4 || top >= 1e15;
  for (let more = 0; ; more++) {
    const fn: Fmt = (v) => {
      if (v === 0) return zero;
      if (sci) return nf(locale, { notation: 'scientific', maximumSignificantDigits: digits(v, more) }).format(v);
      return Math.abs(v) >= 10000 ? nf(locale, { notation: 'compact', maximumSignificantDigits: digits(v, more) }).format(v) : plain.format(v);
    };
    const labels = ticks.map(fn);
    if (more >= 21 || new Set(labels).size === labels.length) {
      /* made once: each tick's label is looked up, not formatted again on every frame of a move */
      const known = new Map(ticks.map((t, i) => [t, labels[i]]));
      return (v) => known.get(v) ?? fn(v);
    }
  }
}

/** A number as a range's ends and width are read (SpanChart's value axis, #35): in full, where `defaultFmt` would round
    two ends to one text (10,001 and 10,002 both read 10K). 17 significant digits tell any two numbers apart (0.1 still
    reads 0.1); scientific under 0.0001 and from 10¹⁵, as the charts' other numbers. */
export const fullFmt = (locale: string): Fmt => (v) => {
  if (v === 0) return nf(locale, {}).format(0);   /* −0 too */
  const a = Math.abs(v), o = { maximumSignificantDigits: 17 };
  return nf(locale, a < 1e-4 || a >= 1e15 ? { ...o, notation: 'scientific' as const } : o).format(v);
};
/* a number as it is written: whole units of its last decimal, and that decimal's power of ten (0.25: 25, −2) */
const written = (v: number): [bigint, number] => {
  const [m, e] = String(v).split('e'), [whole, frac = ''] = m.split('.');
  return [BigInt(whole + frac), +(e ?? 0) - frac.length];
};
/** b − a as the two are written, without what binary numbers and their subtraction leave (100.01 − 100 is 0.01, not
    0.010000000000005) */
export const difference = (a: number, b: number): number => {
  const [x, i] = written(a), [y, j] = written(b), k = Math.min(i, j);
  return +`${y * 10n ** BigInt(j - k) - x * 10n ** BigInt(i - k)}e${k}`;
};
