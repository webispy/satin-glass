/* #733 R-410: a Spring stepped by a time that is no step. */
import { expect, it } from 'vitest';
import { Spring } from '../src';

it('ignores a time that is not above 0, and ends at the target after a very long one', () => {
  for (const dt of [NaN, -1, 0]) { const s = new Spring(0); s.target = 100; s.step(dt); expect([s.value, s.velocity]).toEqual([0, 0]); }
  for (const dt of [Infinity, 1e9]) { const s = new Spring(0); s.target = 100; s.step(dt); expect([s.value, s.settled]).toEqual([100, true]); }
  const s = new Spring(0); s.target = 100; for (let i = 0; i < 300; i++) s.step(1 / 60);
  expect(s.settled).toBe(true); expect(s.value).toBeCloseTo(100, 1);
});
