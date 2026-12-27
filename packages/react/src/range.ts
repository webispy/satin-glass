/* Internal: Meter's, BarMeter's and IntervalPlot's place on their range. Not exported from the package. */
/** how far along a range a value is, 0 to 1. In halves where the range is wider than the largest number (−1e308 to 1e308) */
export const rangeShare = (v: number, min: number, max: number): number => {
  const k = Number.isFinite(max - min) ? 1 : 0.5;
  return Math.max(0, Math.min(1, (v * k - min * k) / (max * k - min * k || 1)));
};
