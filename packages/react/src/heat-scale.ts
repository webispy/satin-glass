/* The heatmaps' scale (Heatmap, CalendarHeatmap): five classes on a sequential or diverging range, their bounds and a
   value's class. */

/** a scale's six class bounds, low to high; or one value, when every value is the same (the middle class) */
export type Bands = { b: number[] } | { constant: number };
export const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** the least of 1, 2, 2.5 and 5 × 10ⁿ at or above x (x > 0); 0 when x is not a positive finite number */
function niceAtLeast(x: number): number {
  if (!(x > 0) || !Number.isFinite(x)) return 0;
  const e = Math.floor(Math.log10(x));
  for (const m of [1, 2, 2.5, 5, 10]) { const v = m * 10 ** e; if (v >= x * (1 - 1e-12)) return v; }
  return 10 ** (e + 1);
}
/** a bound without float noise (0.30000000000000004 reads 0.3), to 12 significant digits; left as it is where that would
    move it by a part of its class that counts (classes 1 wide at 1,000,000,000,000) */
const clean = (v: number, width: number) => { const c = v === 0 || !Number.isFinite(v) ? v : +v.toPrecision(12); return Math.abs(c - v) <= width * 1e-3 ? c : v; };
/** the point t of the way from a to b: by their difference, which is exact for numbers near each other, unless it
    overflows; within float error of 0, 0 */
const between = (a: number, b: number, t: number) => {
  const d = b - a, w = Math.abs(b / 5 - a / 5), v = Number.isFinite(d) ? a + d * t : a * (1 - t) + b * t;
  return Math.abs(v) < w * 1e-12 ? 0 : clean(v, w);
};
const MAX = Number.MAX_VALUE, held = (v: number) => Math.min(MAX, Math.max(-MAX, v));
/** six bounds evenly from lo to hi, the ends exactly as given */
const evenly = (lo: number, hi: number) => [0, 1, 2, 3, 4, 5].map((k) => (k === 0 ? lo : k === 5 ? hi : between(lo, hi, k / 5)));

/** each arm of a diverging scale is classed on its own side, so the centre is always in the neutral class; the ends stay
    as given */
const armsOf = (lo: number, mid: number, hi: number) => [lo, between(mid, lo, 0.6), between(mid, lo, 0.2), between(mid, hi, 0.2), between(mid, hi, 0.6), hi];

export function bandsFor(vals: number[], scale: 'sequential' | 'diverging', center: number, domain: [number, number] | null): Bands | null {
  if (!vals.length) return null;
  if (scale === 'diverging') {
    let lo: number, hi: number;
    if (domain && domain[0] < center && center < domain[1]) [lo, hi] = domain;
    else {
      let far = 0;
      for (const v of vals) far = Math.max(far, Math.abs(v - center));
      if (!(far > 0)) return { constant: center };
      if (!Number.isFinite(far)) return { b: armsOf(-MAX, center, MAX) };
      /* bounds at ±1, ±3 and ±5 round steps from the centre (as far as 8 reads ±2, ±6, ±10); a step too small to
         write falls back to the farther value itself */
      const s = niceAtLeast(far / 5);
      [lo, hi] = s > 0 && center - 5 * s < center && center + 5 * s > center && Number.isFinite(center - 5 * s) && Number.isFinite(center + 5 * s) ? [clean(center - 5 * s, s), clean(center + 5 * s, s)] : [held(center - far), held(center + far)];
    }
    return { b: armsOf(lo, center, hi) };
  }
  if (domain) return { b: evenly(domain[0], domain[1]) };
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (lo === hi) return { constant: lo };
  /* from the data: five classes of a round width, from a multiple of it (10 to 88 reads 0, 20 … 100, not 10, 25.6 …);
     a quotient within float error of a whole number counts as whole (0.3 / 0.1 is 2.9999999999999996) */
  for (let s = niceAtLeast((hi - lo) / 5), tries = 0; s > 0 && tries < 8; s = niceAtLeast(s * 1.0001), tries++) {
    const q = lo / s, n = Math.abs(q - Math.round(q)) < 1e-9 ? Math.round(q) : Math.floor(q);
    const from = n * s;
    if (!Number.isFinite(from + 5 * s) || from + s === from) break;
    if (from + 5 * s >= hi - s * 1e-9) return { b: [0, 1, 2, 3, 4, 5].map((k) => clean(from + k * s, s)) };
  }
  /* a range no round width can write (too small or too large for a float): even classes from the data's ends */
  return { b: evenly(lo, hi) };
}
/** a value's class, 0 to 4: each class holds its lower bound, the last one its upper bound too; values past the ends
    take the end classes. A value within float error below a bound (of the narrower class beside it) counts as on it */
export function classOf(v: number, bands: Bands): number {
  if ('constant' in bands) return 2;
  const b = bands.b;
  for (let k = 4; k > 0; k--) if (v >= b[k] - Math.min(b[k] - b[k - 1], b[k + 1] - b[k]) * 1e-9) return k;
  return 0;
}
