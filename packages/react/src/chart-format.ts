/* Internal: the charts' default number format (tooltips, the data tables, a donut's centre; an axis's ticks take their
   digits from its step, in charts.tsx). Not exported from the package. */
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
