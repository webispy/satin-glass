import {
  springs, motions, defaultMotion, reducedMotion, springAt, springDuration, springEasing,
  type SpringParams, type SpringName, type MotionName, type Motion, type SpringStart,
} from '@satin-glass/tokens';
import { play } from './waapi';

export { springs, motions, defaultMotion, reducedMotion, springAt, springDuration, springEasing };
export type { SpringParams, SpringName, MotionName, Motion, SpringStart };

/** The motion personality in effect for an element: the nearest [data-sg-motion], else the default. */
export function motionOf(el?: Element | null): MotionName {
  const m = el?.closest?.('[data-sg-motion]')?.getAttribute('data-sg-motion');
  return m && m in motions ? (m as MotionName) : defaultMotion;
}
/** The motion in effect for `el`: its personality, or the reduced motion when motion is reduced there. */
export const motionFor = (el?: Element | null): Motion => (prefersReducedMotion(el) ? reducedMotion : motions[motionOf(el)]);

const params = (s: SpringName | SpringParams, el?: Element | null): SpringParams => (typeof s === 'string' ? motionFor(el)[s] : s);

/** Whether motion should be reduced for `el`: the nearest [data-sg-reduce-motion] decides ("true" / "false",
    set by ThemeProvider or reduceMotionScope), otherwise the system setting (prefers-reduced-motion). */
export function prefersReducedMotion(el?: Element | null): boolean {
  /* the nearest setting decides; without one, the system (never the first setting found elsewhere on the page) */
  const scope = el?.closest?.('[data-sg-reduce-motion]');
  const forced = scope?.getAttribute('data-sg-reduce-motion');
  if (forced === 'true') return true;
  if (forced === 'false') return false;
  return systemReduced();
}
let mq: MediaQueryList | null = null;
const systemReduced = () => {
  if (typeof matchMedia !== 'function') return false;
  mq ??= matchMedia('(prefers-reduced-motion: reduce)');
  return mq.matches;
};

/** A damped spring integrated in fixed 4 ms steps (stable at any frame rate). For finger-driven motion. */
export class Spring {
  value: number;
  velocity = 0;
  target: number;
  private k: number;
  private c: number;
  constructor(value: number, spring: SpringName | SpringParams = 'smooth', el?: Element | null) {
    this.value = this.target = value;
    const p = params(spring, el);
    const w = (2 * Math.PI) / p.response;
    this.k = w * w;
    this.c = 2 * p.damping * w;
  }
  /** change the spring; a name resolves against the personality of `el` (if given) */
  set(spring: SpringName | SpringParams, el?: Element | null) {
    const p = params(spring, el), w = (2 * Math.PI) / p.response;
    this.k = w * w; this.c = 2 * p.damping * w;
  }
  /** moves on by `dt` seconds. Nothing for a time that is not above 0; a very long one (10 s, past any spring here) ends
      at the target */
  step(dt: number) {
    if (!(dt > 0)) return;
    if (dt >= 10) { this.jump(this.target); return; }
    const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = -this.k * (this.value - this.target) - this.c * this.velocity;
      this.velocity += a * h;
      this.value += this.velocity * h;
    }
  }
  get settled() { return Math.abs(this.value - this.target) < 0.05 && Math.abs(this.velocity) < 0.5; }
  jump(v: number) { this.value = this.target = v; this.velocity = 0; }
}

/** Runs `frame(dt)` every animation frame until it returns false. Returns a cancel function. */
export function loop(frame: (dt: number) => boolean | void): () => void {
  let raf = 0, last = performance.now(), alive = true;
  const tick = (now: number) => {
    if (!alive) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    if (frame(dt) === false) { alive = false; return; }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => { alive = false; cancelAnimationFrame(raf); };
}

export type SpringTiming = { duration: number; easing: string };
const cache = new Map<string, SpringTiming>();
/** Web Animations timing that traces a spring (compositor-driven when only transform/opacity animate).
    `{ initialVelocity }`: the spring starts already moving, in signed progress per second (see springAt): a drag's
    release speed over the distance left, so the motion carries on at the hand's speed. Pass the result to `animate`
    as its options. A seeded timing is computed for that one release and not cached; at rest (0, a non-finite value,
    or a third argument that is not an object) the cached timing comes back. */
export function springTiming(s: SpringName | SpringParams, el?: Element | null, options: SpringStart = {}): SpringTiming {
  /* only an options object counts (as in tokens): a stray number or array is at rest */
  const o = options !== null && typeof options === 'object' && !Array.isArray(options) ? Number(options.initialVelocity ?? 0) : 0;
  const p = params(s, el), v0 = Number.isFinite(o) ? o : 0;
  /* springEasing finds the duration springDuration just worked out (tokens keep the last one), so it is searched once */
  if (v0) return { duration: springDuration(p, { initialVelocity: v0 }), easing: springEasing(p, { initialVelocity: v0 }) };
  const key = `${p.response}/${p.damping}`;
  let t = cache.get(key);
  if (!t) { t = { duration: springDuration(p), easing: springEasing(p) }; cache.set(key, t); }
  return t;   /* reduced motion arrives here as the short, non-bouncing reducedMotion springs (see motionFor) */
}

/** element.animate with a spring. Returns the browser's Animation: its `finished` resolves at the end, and rejects when
    the animation is cancelled. Where the page has no Web Animations (such as jsdom in unit tests), it returns an
    Animation that has already finished: `finished` resolves at once, and cancelling it does nothing. */
/* fill 'backwards' by default: the first frame holds through a delay, and once finished the animation lets go, so the
   element's own style (where nearly every motion ends) shows again. A finished fill kept its own compositing layer
   (Safari drew afterimages from it) and masked any later inline style or class change on the same property. Pass
   fill 'both' or 'forwards' only to hold an end state that is not the element's own until something removes it. */
export function animate(el: Element, keyframes: Keyframe[], spring: SpringName | SpringParams, extra: KeyframeAnimationOptions = {}): Animation {
  return play(el, keyframes, { fill: 'backwards', ...springTiming(spring, el), ...extra });
}
