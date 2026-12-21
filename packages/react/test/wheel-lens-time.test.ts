/* The wheel lens follows the page's time, not its frame rate: on frames of 60 to 130 ms (a slow machine, the CI
   image) a key's squeeze reaches its depth and the pop has its size, as at 60 Hz. Before, a frame counted for at
   most 1/30 s while the hand let go on the clock, so the lens let go half squeezed and the pop shrank. */
import { expect, it } from 'vitest';
import { advanceLens, newLensState } from '../src/wheel-lens';

/* one key, rows travelling up: held from 0, let go at 150 ms (the row arrived), traced every `frame` ms to 900 ms;
   playful (depth 12 px of a 36 px lens, pop 0.34 s at 0.46) */
const trace = (frame: number) => {
  const st = newLensState();
  Object.assign(st, { depth: 12, pw: (2 * Math.PI) / 0.34, pz: 0.46, dir: 1, held: true, since: 0, until: 150, t: 0 });
  const out: [number, number][] = [];
  for (let i = 1; i * frame <= 900 + 1e-9; i++) { advanceLens(st, i * frame); out.push([i * frame, st.bot.x]); }
  return out;
};
/* the reference: one spring step a frame (180 Hz), read between its frames by straight lines */
const STEP = 1000 / 180, fine = trace(STEP);
const at = (t: number) => {
  const i = Math.max(1, Math.min(fine.length - 1, Math.floor(t / STEP))), [t0, a] = fine[i - 1], [t1, b] = fine[i];
  return a + ((b - a) * (t - t0)) / (t1 - t0);
};

it.each([1000 / 60, 60, 100, 130])('frames of %d ms trace the same squeeze and pop as 180 Hz', (frame) => {
  let worst = 0;
  for (const [t, x] of trace(frame)) worst = Math.max(worst, Math.abs(x - at(t)));
  expect(worst).toBeLessThan(0.2);
});
it('the squeeze reaches its depth before the let-go, and the pop goes past home', () => {
  expect(at(150)).toBeGreaterThan(10);
  expect(Math.min(...fine.map(([, x]) => x))).toBeLessThan(-2);
  expect(Math.abs(at(900))).toBeLessThan(0.1);
});
it('a frame after a hidden tab does not replay a gesture long over', () => {
  const st = newLensState();
  Object.assign(st, { depth: 12, pw: 18, pz: 0.46, dir: 1, held: true, until: 150, t: 0 });
  advanceLens(st, 100); advanceLens(st, 5000);
  expect([st.bot.x, st.bot.v, st.held, st.dir]).toEqual([0, 0, false, 0]);
});
it('a stall is stepped through on the clock: squeezed, let go at its time, popping', () => {
  const st = newLensState(), ref = newLensState(), set = { depth: 12, pw: 18, pz: 0.46, dir: 1, held: true, until: 110, t: 0 };
  Object.assign(st, set); Object.assign(ref, set);
  advanceLens(st, 270);   /* the first frame after a 270 ms stall */
  for (let t = 5; t <= 270; t += 5) advanceLens(ref, t);
  expect(st.held).toBe(false);
  expect(st.until).toBe(110);
  expect(Math.abs(st.bot.x - ref.bot.x)).toBeLessThan(0.2);
});
it('a frame that ends on the let-go lets go there, once', () => {
  const st = newLensState();
  Object.assign(st, { depth: 12, pw: 18, pz: 0.46, dir: 1, held: true, until: 100, t: 0 });
  advanceLens(st, 100);
  expect(st.held).toBe(false);
  const v = st.bot.v; advanceLens(st, 100); expect(st.bot.v).toBe(v);
});
