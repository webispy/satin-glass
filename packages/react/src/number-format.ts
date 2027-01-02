/* NumberField's numbers (#8): the shown text, the text to edit, parsing it back, and steps on a grid. Pure, so the
   grammar is tested per locale without a DOM. */

/** The `Intl.NumberFormat` options NumberField takes: the ones whose output it can also read back. `style` picks what
    the number is (default 'decimal'); a percent's value is the fraction (0.15 shows as 15%); a currency needs its ISO
    4217 code, an Intl unit its sanctioned name ('kilogram'). */
export type NumberFormatOptions = {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  useGrouping?: boolean;
  signDisplay?: 'auto' | 'exceptZero' | 'negative' | 'always';
} & (
  | { style?: 'decimal' | 'percent' }
  | { style: 'currency'; currency: string; currencyDisplay?: 'symbol' | 'narrowSymbol' | 'code' }
  | { style: 'unit'; unit: string; unitDisplay?: 'short' | 'narrow' }
);

const cache = new Map<string, Intl.NumberFormat>();
const nf = (locale: string, o: Intl.NumberFormatOptions) => {
  const k = `${locale}|${JSON.stringify(o)}`;
  let f = cache.get(k);
  if (!f) { f = numberFormat(locale, o); cache.set(k, f); }
  return f;
};

/* only the options this file reads back; anything else a caller passes in an untyped object is dropped */
const KEEP = ['style', 'currency', 'currencyDisplay', 'unit', 'unitDisplay', 'minimumFractionDigits', 'maximumFractionDigits', 'useGrouping', 'signDisplay'] as const;
const clean = (o: NumberFormatOptions = {}): Intl.NumberFormatOptions => {
  const out: Record<string, unknown> = {};
  for (const k of KEEP) if ((o as Record<string, unknown>)[k] !== undefined) out[k] = (o as Record<string, unknown>)[k];
  if ((out.style === 'currency' && !out.currency) || (out.style === 'unit' && !out.unit)) delete out.style;
  return out as Intl.NumberFormatOptions;
};

/** a number as plain ASCII decimal text, never in exponent form: 1e-7 → "0.0000001" */
export function plain(n: number): string {
  const s = String(n);
  const m = s.match(/^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/);
  if (!m) return s;
  const [, sign, d, frac = '', ex] = m, e = Number(ex), digits = d + frac;
  if (e < 0) return `${sign}0.${'0'.repeat(-e - 1)}${digits}`;
  return `${sign}${digits.padEnd(e + 1, '0').slice(0, e + 1)}${digits.length > e + 1 ? '.' + digits.slice(e + 1) : ''}`;
}
/** the decimals of a number as written ("0.15" → 2) */
export const decimals = (n: number) => { const s = plain(n), i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; };

/* a string without its trailing zeros, in one pass (a /0+$/ backtracks from each zero of a long run) */
const trimZeros = (s: string) => { let e = s.length; while (e > 0 && s.charCodeAt(e - 1) === 48) e--; return s.slice(0, e); };

/* a decimal string shifted by powers of ten, exactly (percent: ×100 to show, ÷100 to store) */
export function shift(s: string, by: number): string {
  const neg = s.startsWith('-'), [i, f = ''] = (neg ? s.slice(1) : s).split('.');
  let all = i + f, point = i.length + by;
  if (point < 0) { all = '0'.repeat(-point) + all; point = 0; }
  if (point > all.length) all = all.padEnd(point, '0');
  const int = all.slice(0, point).replace(/^0+(?=\d)/, '') || '0', frac = trimZeros(all.slice(point));
  return `${neg ? '-' : ''}${int}${frac ? '.' + frac : ''}`;
}

const BIDI = /[‎‏؜‪-‮⁦-⁩]/g;
const SPACE = /[     ]/;
const MINUS = /[-−‒–﹣－]/;

export type NumberSyntax = {
  /** the shown text, not editing */
  display: (v: number) => string;
  /** the text to edit: no grouping, the locale's decimal sign and digits, the value's own precision */
  edit: (v: number) => string;
  /** the text read back: a number, null when empty, undefined when it is not a number */
  parse: (text: string) => number | null | undefined;
  /** the text read back as `parse` does, with whether the whole number typed is the one that is held: past 15 digits it
      may not be, and it is then shown with other digits. Too long a number is infinite here. Digits after the decimal sign
      past a number's precision are rounded, as JavaScript does */
  read: (text: string) => { n: number | null | undefined; exact: boolean };
  /** the shown text with every digit of the number, where `display` would round it */
  full: (v: number) => string;
  /** the number `display` writes: rounded to the format's fraction digits, or as it is where the format sets none */
  round: (v: number) => number;
  /** the text read as the server writes numbers, whatever the locale: a point for the decimals, no groups, "%" for a
      percent; the field's own digits and units around it are taken too */
  readServed: (text: string) => { n: number | null | undefined; exact: boolean };
  /** whether a point separates groups here (1.234 is a thousand and more) */
  pointGroups: boolean;
  /** the value in the field's own units, as the hidden form value ("0.15" for 15%) */
  scale: 1 | 100;
};

/** How a locale writes and reads numbers in a NumberField. `unit` is the field's literal suffix ("명"), accepted when
    typed after the number. */
export function numberSyntax(locale: string, options?: NumberFormatOptions, unit?: string): NumberSyntax {
  const o = clean(options);
  const scale = o.style === 'percent' ? 100 : 1;
  const own = o.minimumFractionDigits !== undefined || o.maximumFractionDigits !== undefined;
  /* the parts of the locale's numbers: digits, signs, grouping and the affixes around them */
  const base = nf(locale, { ...o, useGrouping: true, minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const parts = base.formatToParts(-1234567.5);
  const pos = base.formatToParts(1234567.5);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const decimal = get('decimal') || '.', group = get('group');
  /* by code point: some numbering systems' digits lie outside the BMP (mathbold 𝟓 is two UTF-16 units) */
  const digits = Array.from(nf(locale, { useGrouping: false, maximumFractionDigits: 0 }).format(9876543210)).reverse();
  /* group sizes, read from the integer parts: [primary (rightmost), secondary] */
  const ints = parts.filter((p) => p.type === 'integer').map((p) => Array.from(p.value).length);   /* code points */
  const primary = ints.at(-1) ?? 3, secondary = ints.length > 2 ? ints[ints.length - 2] : primary;
  /* affix tokens, each on the side the locale writes it (before or after the number), and which side the minus is on */
  const before = new Set<string>(), after = new Set<string>();
  let minusAfter = false;
  for (const ps of [parts, pos]) {
    const first = ps.findIndex((p) => p.type === 'integer'), last = ps.length - 1 - [...ps].reverse().findIndex((p) => p.type === 'integer' || p.type === 'fraction');
    ps.forEach((p, i) => {
      if (p.type === 'minusSign' && i > last) minusAfter = true;
      if (!['currency', 'percentSign', 'unit'].includes(p.type)) return;
      const t = p.value.replace(BIDI, '').trim();
      if (t) (i < first ? before : after).add(t);
    });
  }
  const suffix = unit?.trim() ?? '';
  const groupIsSpace = SPACE.test(group);

  const toAscii = (ch: string) => {
    const i = digits.indexOf(ch);   /* ch is one code point (for…of) */
    if (i >= 0) return String(i);
    const c = ch.charCodeAt(0);
    if (c >= 0xff10 && c <= 0xff19) return String(c - 0xff10);   /* full-width */
    if (c >= 0x30 && c <= 0x39) return ch;
    return null;
  };
  const toLocal = (s: string) => s.replace(/\d/g, (d) => digits[+d] ?? d).replace('.', decimal);

  const display = (v: number) => {
    /* without the caller's fraction digits, a decimal or percent shows the value's own precision (0.0001 is not 0) */
    const fd = own || o.style === 'currency' ? {} : { maximumFractionDigits: Math.min(20, Math.max(o.style === 'percent' ? 0 : 3, decimals(v) - (scale === 100 ? 2 : 0))) };
    return nf(locale, { ...o, ...fd }).format(v);
  };
  /* rounded by Intl itself, in plain digits, so that it can never differ from what `display` writes; a percent in its own
     digits (0.1239 is 12.4% with one) */
  const round = (v: number) => {
    if (!own && o.style !== 'currency') return v;
    const digitsOf = nf(locale, o).resolvedOptions();   /* read here: options Intl refuses are no matter to an empty field */
    const t = nf('en-US', { style: scale === 100 ? 'percent' : 'decimal', useGrouping: false, minimumFractionDigits: digitsOf.minimumFractionDigits, maximumFractionDigits: digitsOf.maximumFractionDigits }).format(v).replace('%', '');
    return Number(scale === 100 ? shift(t, -2) : t) + 0;   /* -0 is 0 */
  };
  const edit = (v: number) => toLocal(scale === 100 ? shift(plain(v), 2) : plain(v));

  /* the text as plain decimal digits, in the units shown; null when empty, undefined when it is not a number */
  const ascii = (raw: string, served = false): string | null | undefined => {
    let s = raw.replace(BIDI, '').trim();
    if (!s) return null;
    /* the affixes each once and on their own side; one sign, on the side the locale puts the minus (before or after
       a leading affix: -$5 and $-5) */
    let neg = false, signSeen = false;
    const used = new Set<string>();
    /* the field's own unit: once, after the number */
    if (suffix && s.endsWith(suffix)) { s = s.slice(0, -suffix.length).trim(); used.add(suffix); }
    /* the server's percent sign, in place of the locale's */
    if (served && scale === 100 && s.endsWith('%') && !used.has('%')) { s = s.slice(0, -1); for (const a of [...before, ...after]) used.add(a); }
    const strip = (atStart: boolean) => {
      for (let again = true; again;) {
        again = false;
        s = s.trim();
        const edge = atStart ? s[0] : s.at(-1);
        /* a leading minus always (the edit text and a typed "-5" have one); a trailing one where the locale writes it */
        const signHere = atStart || minusAfter;
        if (edge && signHere && MINUS.test(edge) && !signSeen) { neg = true; signSeen = true; s = atStart ? s.slice(1) : s.slice(0, -1); again = true; continue; }
        if (edge === '+' && atStart && !signSeen) { signSeen = true; s = atStart ? s.slice(1) : s.slice(0, -1); again = true; continue; }
        for (const a of atStart ? before : after) {
          if (a && !used.has(a) && (atStart ? s.startsWith(a) : s.endsWith(a))) { used.add(a); s = atStart ? s.slice(a.length) : s.slice(0, -a.length); again = true; break; }
        }
      }
    };
    strip(true); strip(false);
    if (!s) return undefined;
    /* the body: digits, group signs and one decimal sign, nothing else */
    let int = '', frac: string | undefined, groups: number[] = [], run = 0;
    for (const ch of s) {
      const d = toAscii(ch);
      if (d !== null) { if (frac === undefined) { int += d; run++; } else frac += d; continue; }
      const isGroup = !served && (ch === group || (groupIsSpace && SPACE.test(ch)));
      /* the locale's decimal sign; '.' too where it is not the group sign (typing 1234.5 in fr-FR) */
      const isDecimal = served ? ch === '.' : ch === decimal || (ch === '.' && group !== '.' && decimal !== '.');
      if (isGroup && frac === undefined && run > 0) { groups.push(run); run = 0; continue; }
      if (isDecimal && frac === undefined) { frac = ''; continue; }
      return undefined;
    }
    if (!int && !frac) return undefined;
    if (groups.length) {
      /* grouped where the locale groups: the first group 1..secondary, the middle ones secondary, the last primary */
      groups.push(run);
      const last = groups.at(-1)!, mid = groups.slice(1, -1), first = groups[0];
      if (last !== primary || mid.some((g) => g !== secondary) || first < 1 || first > (groups.length > 2 ? secondary : primary === secondary ? primary : secondary)) return undefined;
    }
    return `${neg ? '-' : ''}${int || '0'}${frac ? '.' + frac : ''}`;
  };
  const read = (raw: string, served = false) => {
    const t = ascii(raw, served);
    if (typeof t !== 'string') return { n: t, exact: true };
    const n = Number(scale === 100 ? shift(t, -2) : t) + 0;   /* -0 is 0 */
    /* the digits before the decimal sign, in the units shown (a percent's are two more than its value's) */
    const whole = (s: string) => s.replace('-', '').split('.')[0].replace(/^0+(?=\d)/, ''), typed = whole(t);
    return { n, exact: typed.length <= 15 || (Number.isFinite(n) && typed === whole(scale === 100 ? shift(plain(n), 2) : plain(n))) };
  };
  const parse = (raw: string) => { const { n } = read(raw); return typeof n === 'number' && !Number.isFinite(n) ? undefined : n; };
  const full = (v: number) => {
    const d = Math.max(0, decimals(v) - (scale === 100 ? 2 : 0));
    if (d <= 20) return round(v) === v ? display(v) : nf(locale, { ...o, maximumFractionDigits: d }).format(v);
    /* more digits than Intl writes: its signs and units (of a number it does not round to 0), round the digits
       written here */
    let done = false;
    return nf(locale, o).formatToParts(Math.sign(v) * 2).map((p) => {
      if (!['integer', 'group', 'decimal', 'fraction'].includes(p.type)) return p.value;
      if (done) return '';
      done = true;
      return edit(Math.abs(v));
    }).join('');
  };
  return { display, edit, parse, read: (t) => read(t), full, round, scale, readServed: (t) => read(t, true), pointGroups: group === '.' };
}

/** A text typed over `served`, the plain number the server wrote, before the locale's writing was there. It is read both
    ways, as the locale writes and as the server did. Where only one is a number, that is it; where both are and they
    differ, as 1.234 in German, nobody can tell, and it is none. With no point in `served`, a point is the reader's own:
    the locale's, where that has a meaning for it */
export function readOver(served: string, text: string, syntax: NumberSyntax): ReturnType<NumberSyntax['read']> {
  const local = syntax.read(text);
  if (local.n === null || (syntax.pointGroups && text.includes('.') && !served.includes('.'))) return local;
  const other = syntax.readServed(text);
  if (typeof other.n !== 'number') return local;
  if (local.n === undefined) return other;
  return local.n === other.n ? local : { n: undefined, exact: false };
}

/* a decimal string as an integer of `d` decimals, exactly */
const big = (x: number, d: number) => {
  const [i, f = ''] = plain(Math.abs(x)).split('.');
  const n = BigInt(i + f.padEnd(d, '0').slice(0, d));
  return x < 0 ? -n : n;
};
const unbig = (n: bigint, d: number) => {
  const neg = n < 0n, s = (neg ? -n : n).toString().padStart(d + 1, '0');
  return Number(`${neg ? '-' : ''}${s.slice(0, s.length - d)}.${s.slice(s.length - d) || '0'}`);
};

/** One step from `v` along the grid origin + k·step: off-grid values go to the next grid point that way; `times`
    grid points in all. Exact in decimal at any size (0.1 + 0.2 is 0.3; 10000000000000012 + 2 is …14); the result is
    the nearest number to that decimal. */
export function stepFrom(v: number, dir: 1 | -1, step: number, origin: number, times = 1): number {
  const d = Math.max(decimals(v), decimals(step), decimals(origin));
  const V = big(v, d), S = big(step, d), O = big(origin, d);
  if (S <= 0n) return v;
  const off = V - O, q = off / S, exact = off % S === 0n;
  const floor = off < 0n && !exact ? q - 1n : q;
  const at = exact ? q + BigInt(dir) : dir > 0 ? floor + 1n : floor;
  return unbig(O + (at + BigInt(dir * (times - 1))) * S, d);
}

/* a formatter for the locale, or for en-US when Intl does not take it (a private-use tag such as 'x-company', from an
   option or the theme): a number must not take a conversation down (MessageList does the same) */
export const numberFormat = (locale: string, o?: Intl.NumberFormatOptions): Intl.NumberFormat => {
  try { return new Intl.NumberFormat(locale, o); } catch { return new Intl.NumberFormat('en-US', o); }
};

/* ---- sizes of files (AttachmentCard, the Composer's limit) ---- */
const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;
/* decimal units (1 kB = 1000 bytes), three significant digits (or `digits`, to tell two sizes apart), promoted when the rounding reaches 1000 (999,500 bytes
   is "1 MB", not "1,000 kB"); whole bytes below 1000; nothing for a size that is not a whole number of bytes */
export const formatBytes = (bytes: number | undefined, locale: string, digits = 3): string | undefined => {
  if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes < 0) return undefined;
  bytes += 0;   /* -0 is 0 ("0 bytes", not "-0 bytes") */
  /* bytes in full ("999 bytes", "999바이트"): the short form is "byte" in English */
  if (bytes < 1000) return numberFormat(locale, { style: 'unit', unit: 'byte', unitDisplay: 'long' }).format(bytes);
  let i = 0, v = bytes;
  while (v >= 1000 && i < UNITS.length - 1) { v /= 1000; i++; }
  if (i < UNITS.length - 1 && Number(v.toPrecision(digits)) >= 1000) { v /= 1000; i++; }
  return numberFormat(locale, { style: 'unit', unit: UNITS[i], unitDisplay: 'short', maximumSignificantDigits: digits }).format(v);
};

/* a number as a form sends it: plain digits, empty when it is not a finite one */
export const entry = (v: number) => (Number.isFinite(v) ? plain(v) : '');

/* a step that is not a positive finite number (0, negative, NaN, Infinity) is ignored, as a range input ignores it:
   one step is 1. A step of 0 would make every value NaN (Slider) or a press do nothing (Stepper) */
export const validStep = (step: number | undefined) => (step !== undefined && Number.isFinite(step) && step > 0 ? step : 1);
