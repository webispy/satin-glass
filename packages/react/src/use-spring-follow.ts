/* A value that follows a target which keeps changing (a progress amount), shared by Progress and AttachmentCard's
   upload bar. Internal: not exported from any entry point (exports.test.ts holds the public list).
   Design language §7, rule 1: a CSS transition starts again from rest each time its target changes (a download
   ticking every 100 ms reads as stair-steps; Progress measured its speed falling to 38 % at each tick), so the value
   runs on core's JS spring, which keeps its velocity when the target moves. */
import { useEffect, useRef, type RefObject } from 'react';
import { loop, Spring } from '@satin-glass/core';
import { useIsoLayoutEffect } from './utils';

/** Follows `target` along the smooth spring of the personality in effect at `el` (the reduced-motion spring where
    motion is reduced there: core's Spring resolves the name through motionFor), calling `draw(value)` each frame
    until it is at rest on the target. The first target is drawn at once (no motion on mounting); when `on` turns false
    (an amount not known, or a bar leaving where it is) the spring stops where it was last drawn and nothing more is
    drawn until it is on again. The spring keeps its velocity when the target changes mid-flight. `draw` is the one
    of the last committed render (published in a layout effect, so a render React throws away, or one still
    suspended, never draws). Returns a reader of the spring's current value (undefined before the first target). */
export function useSpringFollow(el: RefObject<HTMLElement | null>, target: number, on: boolean, draw: (v: number) => void): () => number | undefined {
  const eng = useRef<{ s: Spring; stop: (() => void) | null } | null>(null);
  const paint = useRef(draw);
  /* before the target's effect below, so a new target is drawn with the callback of its own render */
  useIsoLayoutEffect(() => { paint.current = draw; });
  useIsoLayoutEffect(() => {
    const d = el.current;
    if (!on) {
      const e = eng.current;
      if (e?.stop) { e.stop(); e.stop = null; e.s.jump(e.s.value); }
      return;
    }
    if (!d) return;
    if (!eng.current) { eng.current = { s: new Spring(target, 'smooth', d), stop: null }; paint.current(target); return; }
    const e = eng.current;
    e.s.set('smooth', d); e.s.target = target;
    if (!e.stop) e.stop = loop((dt) => { e.s.step(dt); paint.current(e.s.value); if (Math.abs(e.s.value - e.s.target) < 0.0005 && Math.abs(e.s.velocity) < 0.005) { e.s.jump(e.s.target); paint.current(e.s.target); e.stop = null; return false; } });
  }, [target, on]);
  /* stopped on unmounting, and marked stopped, so a remount (React's strict mode) starts the loop again */
  useEffect(() => () => { const e = eng.current; if (e?.stop) { e.stop(); e.stop = null; } }, []);
  return () => eng.current?.s.value;
}
