/* #733 R-410: a Spring stepped by a time that is no step. */
import { describe, expect, it } from 'vitest';
import { motions, reducedMotion, Spring, springAt } from '../src';

it('ignores a time that is not above 0, and ends at the target after a very long one', () => {
  for (const dt of [NaN, -1, 0]) { const s = new Spring(0); s.target = 100; s.step(dt); expect([s.value, s.velocity]).toEqual([0, 0]); }
  for (const dt of [Infinity, 1e9]) { const s = new Spring(0); s.target = 100; s.step(dt); expect([s.value, s.settled]).toEqual([100, true]); }
  const s = new Spring(0); s.target = 100; for (let i = 0; i < 300; i++) s.step(1 / 60);
  expect(s.settled).toBe(true); expect(s.value).toBeCloseTo(100, 1);
});

/* what the browser suites cannot tell from a late frame (#820 R-530): how long the reduced spring takes, on the curve
   and stepped at any frame rate. They check that a component runs on it (tests/e2e/spec/reduce-motion.spec.mjs) */
describe('the reduced spring', () => {
  /* the first ms from which it stays within 1 % of its end */
  const arrives = (at: (ms: number) => number) => { let ms = 0; for (let t = 0; t < 1500; t++) if (Math.abs(at(t) - 1) >= 0.01) ms = t + 1; return ms; };
  it('is there in 200 ms and never goes past, whatever it is asked for as', () => {
    for (const n of ['snappy', 'smooth', 'bouncy', 'gentle', 'pop'] as const) {
      const at = (ms: number) => springAt(reducedMotion[n], ms / 1000);
      expect(arrives(at)).toBeLessThan(200);
      expect(Math.max(...Array.from({ length: 1500 }, (_, t) => at(t)))).toBeLessThanOrEqual(1);
    }
    /* what the suites' limit of 230 ms has to tell it from */
    expect(arrives((ms) => springAt(motions.lively.snappy, ms / 1000))).toBeGreaterThan(280);
  });
  it.each([1000 / 120, 1000 / 60, 1000 / 30, 50])('stepped in frames of %d ms, it keeps to the curve and never turns back', (frame) => {
    const s = new Spring(0, reducedMotion.snappy); s.target = 1;
    let last = 0;
    for (let t = frame; t <= 1000; t += frame) {
      s.step(frame / 1000);
      expect(Math.abs(s.value - springAt(reducedMotion.snappy, t / 1000))).toBeLessThan(0.05);
      expect(s.value).toBeGreaterThanOrEqual(last - 1e-9); expect(s.value).toBeLessThanOrEqual(1 + 1e-9);
      last = s.value;
    }
  });
});
