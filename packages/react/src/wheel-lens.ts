/* The wheel lens's springs (wheel.tsx, the lens), kept apart from the DOM so a test can step them frame by frame.
   Time is the page's clock (performance.now() and the frame's timestamp, ms), the one the hold's deadline is set on.
   The springs follow it whatever the frame rate: a long frame is stepped in short steps, and split where the hand
   lets go, so the squeeze reaches its depth and the pop has its size at 10 frames a second as at 60. */
export type Edge = { v: number; x: number };
export type LensState = {
  top: Edge; bot: Edge; dir: number; until: number; since: number; held: boolean; lastKnock: number; raf: number; t: number;
  h: number; depth: number; pw: number; pz: number; css: string; released: boolean;
};
export const newLensState = (): LensState => ({ top: { v: 0, x: 0 }, bot: { v: 0, x: 0 }, dir: 0, until: 0, since: 0, held: false, lastKnock: -1e9, raf: 0, t: 0, h: 36, depth: 0, pw: 20, pz: 0.6, css: '', released: false });
export const SQUEEZE_W = (2 * Math.PI) / 0.13, SQUEEZE_Z = 0.78;   /* pulling in: quick and firm */
const RATE = 180;                 /* steps a second: three a frame at 60 Hz, as before; a 100 ms frame takes 18 */
const STALE = 1000;               /* ms: after this long with no frame (a hidden tab coming back) a gesture that is over
                                     goes home at once, with no late pop; a shorter stall is stepped through in full */
const spring = (e: Edge, target: number, w: number, z: number, dt: number) => { e.v += (-w * w * (e.x - target) - 2 * z * w * e.v) * dt; e.x += e.v * dt; };
const run = (st: LensState, held: boolean, s: number) => {
  /* rows travelling up (dir > 0) pull the bottom edge in; down, the top */
  const inB = held && st.dir > 0, inT = held && st.dir < 0, n = Math.max(1, Math.ceil(s * RATE - 0.01)), dt = s / n;
  for (let i = 0; i < n; i++) {
    spring(st.bot, inB ? st.depth : 0, inB ? SQUEEZE_W : st.pw, inB ? SQUEEZE_Z : st.pz, dt);
    spring(st.top, inT ? st.depth : 0, inT ? SQUEEZE_W : st.pw, inT ? SQUEEZE_Z : st.pz, dt);
  }
};
/** Step the lens's edges from the last time they were stepped to `now`: held until `st.until`, then let go (the
    squeezed edge springs out, once) and on. A turn or a knock calls it first, so its push lands at its own time. */
export const advanceLens = (st: LensState, now: number) => {
  const gap = now - st.t;
  if (gap <= 0) return;
  if (gap > STALE && now >= st.until) {
    st.t = now; st.top.x = st.top.v = st.bot.x = st.bot.v = 0; st.held = false; st.dir = 0; return;
  }
  let from = st.t;
  st.t = now;
  for (;;) {
    const held = from < st.until;
    if (st.held && !held) (st.dir > 0 ? st.bot : st.top).v -= st.depth * st.pw * 1.35;   /* let go: the squeezed edge springs out */
    st.held = held;
    if (from >= now) return;
    const to = held ? Math.min(now, st.until) : now;
    run(st, held, (to - from) / 1000);
    from = to;
  }
};
