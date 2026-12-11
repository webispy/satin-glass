/* the step niceTicks chose for the ticks it returned: inferred from two ticks, a float gap can miss it (1e10 to
   1e10 + 0.00035 has gaps below 0.0001) */
export const STEP = new WeakMap<number[], number>();

/** Rounded axis ticks in steps of 1, 2, 2.5 or 5 × 10ⁿ. The charts use it for their value axes.
    @param min the smallest value to show
    @param max the largest value to show (the two may come in either order)
    @param count about how many steps to divide the domain into (below 1 counts as 1)
    @returns the ticks, from below `min` (or at it) to above `max` (or at it): two at least, or none when `count` is
    NaN; [0, 1] when an end is not finite */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!isFinite(min) || !isFinite(max)) return [0, 1];
  if (min > max) [min, max] = [max, min];
  const MAX = Number.MAX_VALUE, fit = (v: number) => Math.max(-MAX, Math.min(MAX, v));
  if (min === max) { const d = Math.abs(min) || 1; min = fit(min - d / 2); max = fit(max + d / 2); }
  /* in halves: the span of ±1e308 is itself past the largest number. No step finer than the values' float
     resolution: 1e16 + 0.5 is 1e16 (nanosecond timestamps), and stepping by it never reached the end. */
  const c = Math.max(1, count), res = Math.max(Math.abs(min), Math.abs(max)) * Number.EPSILON * 8;
  const half = Math.max((max / 2 - min / 2) / c, res, 1e-300);
  const steps = [1, 2, 2.5, 5];
  let e = Math.floor(Math.log10(half) + Math.log10(2)), j = steps.findIndex((f) => (f / 2) * 10 ** e >= half);
  if (j < 0) { j = 0; e++; }
  for (;;) {
    /* in units of 10^e, so no step overflows; at most 1000 ticks: past that the step widens, and the ticks still
       reach both ends */
    const u = 10 ** e, m = steps[j];
    /* each tick from its index, written as a decimal at the step's own precision (k·m × 10^e), so ticks neither
       gather error along the axis nor round away in a tiny domain; held within the finite numbers */
    const at = (k: number) => fit(+`${k * m}e${e}`);
    let k0 = Math.floor(min / u / m), k1 = Math.ceil(max / u / m);
    /* the division can round both ends onto one index (0.31 to 0.31000000000000005): the ticks must still enclose
       the domain, two at least, or the axis spans nothing */
    while (at(k0) > min) k0--;
    while (at(k1) < max) k1++;
    if (k1 === k0) k1++;
    if (k1 - k0 > 1000) { if (++j === steps.length) { j = 0; e++; } continue; }
    const out: number[] = [];
    for (let k = k0; k <= k1; k++) { const v = at(k); if (out[out.length - 1] !== v) out.push(v); }
    STEP.set(out, +`${m}e${e}`);
    return out;
  }
}
