import type { Tone } from './utils';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** The tone HTML's <meter> would give: optimum band → success, the next band → warning, the far band → danger. Meter
    uses it when it has no `tone` of its own.
    @param value the value, clamped between `min` and `max`
    @param min the lower end of the range
    @param max the upper end of the range
    @param low where the low band ends (default `min`)
    @param high where the high band starts (default `max`)
    @param optimum the best value, which says which band is good (default the middle of the range)
    @returns 'success', 'warning' or 'danger'; null when none of `low`, `high` or `optimum` is given */
export function meterTone(value: number, min: number, max: number, low?: number, high?: number, optimum?: number): Tone | null {
  if (low === undefined && high === undefined && optimum === undefined) return null;
  const lo = clamp(low ?? min, min, max), hi = clamp(high ?? max, lo, max), opt = clamp(optimum ?? (Number.isFinite(min + max) ? (min + max) / 2 : min / 2 + max / 2), min, max);
  const band = (v: number) => (v < lo ? 0 : v > hi ? 2 : 1);
  const o = band(opt), b = band(clamp(value, min, max));
  if (b === o) return 'success';
  /* an optimum in the middle band: either side is only suboptimal */
  return o === 1 || Math.abs(b - o) === 1 ? 'warning' : 'danger';
}
