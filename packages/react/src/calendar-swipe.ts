/* A calendar's month turned by a sideways swipe (#930): the months go with the finger and settle a month on. */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { eventWithin, motionFor, prefersReducedMotion, springAt } from '@satin-glass/core';
import { useIsoLayoutEffect, useLatest } from './utils';
import { animationsOf, play } from './waapi';

export const SWIPE_GAP = 24;
/* EDGE: px at the screen's sides left to the browser's own back gesture. SLOP: px before a press is a swipe. FAR: the part
   of a month's width that turns it, or FAST (px/s) over FLICK px. LIMIT: px of give where there is no month.
   FRAME: ms between the keyframes of a settle */
const EDGE = 28, SLOP = 8, FAR = 0.22, FAST = 500, FLICK = 16, LIMIT = 16, FRAME = 1000 / 120;

/* On a touch screen the months either side are drawn, unseen, on one strip, the `track`, while the calendar is at rest; a
   swipe shows the strip and moves it alone: one layer, one transform. The calendar itself turns only when the strip has
   stopped and no finger has come back for a moment, however many months were swiped: to draw a month as the next swipe
   begins held the strip for 50 ms on a phone. `to`: how many months on the strip is, for the header. `given`: what the
   months are drawn from (the value, min and max, how many): when it changes, the strip is taken away at once, as what
   is under a finger must be what is seen there. */
/* months drawn past the strip's own, each way: the next, and the one after for a swipe made before it is drawn on */
export const AHEAD = 2;
/* ms at rest before the calendar turns */
const IDLE = 250;
export function useMonthSwipe(box: RefObject<HTMLElement | null>, on: boolean, month: number | null, given: string, can: (n: number) => boolean, go: (n: number) => void) {
  const [to, setTo] = useState(0);
  const live = useLatest({ can, go });
  const track = useRef<HTMLDivElement>(null), strip = useRef<(mid?: number) => void>(() => {});
  /* x: how far the strip is drawn from rest. n: the month it is at, or on its way to, from the calendar's own */
  const s = useRef({ x: 0, n: 0, going: null as Animation | null, mid: 0, landing: false, own: false, timer: 0, name: 0, stop: () => {} }).current;
  const seen = (v: boolean) => {
    const el = box.current; if (!el) return;
    /* an arrow's slide, or a band coming in, still running would show the days the strip stands for */
    if (v && !shown()) for (const e of el.parentElement!.querySelectorAll('.sg-calendar__body, .sg-calendar__bands, .sg-calendar__mtitle')) for (const a of animationsOf(e)) a.finish();
    el.toggleAttribute('data-swiping', v);
  };
  const shown = () => !!box.current?.hasAttribute('data-swiping');
  const way = () => (box.current && getComputedStyle(box.current).direction === 'rtl' ? -1 : 1);
  const step = () => (box.current?.querySelector<HTMLElement>('.sg-calendar__grid')?.offsetWidth ?? 0) + SWIPE_GAP;
  const shift = (x: number) => `translate3d(${x.toFixed(2)}px, 0, 0)`;
  const put = (x: number) => { s.x = x; if (!track.current) return; track.current.style.transform = shift(x); };
  const drop = () => { const a = s.going; s.going = null; a?.cancel(); };
  /* the days shown again, the strip back under them, and the finger, if one is down, let go */
  const clear = () => { s.stop(); clearTimeout(s.timer); clearTimeout(s.name); s.n = 0; s.landing = false; seen(false); drop(); put(0); setTo(0); if (s.mid) { s.mid = 0; strip.current(0); } };
  /* the calendar turns to the strip's month, or as near it as min and max now let it, and is in the page when this
     returns: what comes next (a tap, a key, an arrow) is the new month's */
  const land = () => {
    clearTimeout(s.timer); clearTimeout(s.name);
    while (s.n && !live.current.can(s.n)) s.n -= Math.sign(s.n);
    if (s.n) { s.landing = s.own = true; flushSync(() => { live.current.go(s.n); setTo(0); s.mid = 0; strip.current(0); }); }
    if (s.landing || !s.n) clear();   /* (the effect below has done it, unless the month stayed) */
  };
  /* stopped where it is */
  const halt = () => {
    clearTimeout(s.timer);
    if (!s.going) return;
    const x = track.current && typeof DOMMatrixReadOnly === 'function' ? new DOMMatrixReadOnly(getComputedStyle(track.current).transform).m41 : s.x;
    put(x); drop();
  };
  /* to its place without passing it, from the hand's speed: text that goes past and comes back is hard on the eyes.
     Keyframes of one transform, so the compositor moves it however busy the page is */
  const settle = (v: number) => {
    const el = track.current, from = s.x, target = -s.n * way() * step(), far = target - from;
    const end = () => { clearTimeout(s.timer); s.timer = window.setTimeout(land, s.n ? IDLE : 0); };
    /* the header names the month a moment later, when the strip is the compositor's, and the strip is drawn on by one */
    clearTimeout(s.name); const n = s.n; s.name = window.setTimeout(() => { setTo(n); if (s.mid !== n) { s.mid = n; strip.current(n); } }, 60);
    if (!el || Math.abs(far) < 0.5) { put(target); end(); return; }
    const spring = { response: motionFor(box.current).gentle.response, damping: 1 };
    const v0 = Math.max(0, Math.min((0.9 * 2 * Math.PI) / spring.response, v / far));
    const path = [from];
    for (let i = 1; i < 240; i++) { const x = from + far * springAt(spring, (i * FRAME) / 1000, v0); if (Math.abs(target - x) < 0.3) break; path.push(x); }
    path.push(target);
    const timing = { duration: (path.length - 1) * FRAME, easing: 'linear', fill: 'both' } as const, now = document.timeline?.currentTime ?? null;
    /* started as of this frame, not when the browser gets to it: waiting for that, the strip stood still for a frame */
    const start = (a: Animation) => { if (now !== null) try { a.startTime = now; } catch { /* as the browser starts it */ } return a; };
    const a = s.going = start(play(el, path.map((x) => ({ transform: shift(x) })), timing));
    a.finished.then(() => { if (s.going === a) { put(target); drop(); end(); } }, () => { /* stopped by a hand */ });
  };
  /* the month turned: to the strip's, or to another meanwhile (an arrow, a value), which ends the swipe */
  useIsoLayoutEffect(() => { if (s.landing || !s.own) clear(); s.own = false; }, [month]);
  useIsoLayoutEffect(() => { clear(); }, [given]);
  const placed = () => { if (!s.going) put(s.x); };
  useEffect(() => {
    const el = box.current;
    if (!on || !el) return;
    let id = -1, x0 = 0, held = false, sx = 0, sy = 0, lx = 0, lt = 0, vx = 0, from = 0, won = false, side = false, follow = false, off = 0, swallow = 0, ours = false;
    const turnOf = (dx: number): 1 | -1 => (dx * way() < 0 ? 1 : -1), home = () => -s.n * way() * step();
    const listen = (yes: boolean) => { const f = yes ? addEventListener : removeEventListener; f('pointermove', move, true); f('pointerup', up, true); f('pointercancel', cancel, true); f('pointerdown', second, true); };
    /* a press or a click elsewhere (an arrow, by a screen reader too): the calendar is at the strip's month first */
    const first = (e: Event) => { if (shown() && !s.landing && (e as KeyboardEvent).key === 'Tab') { land(); return; } if (e.type !== 'keydown' && shown() && !s.landing && !eventWithin(e, el)) land(); };
    /* a key on the days it cannot act on, as they are not the ones shown: it only brings the calendar there */
    const key = (e: KeyboardEvent) => { if (swallow !== Infinity) swallow = 0; if (shown() && !['Escape', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); land(); } };
    const down = (e: PointerEvent) => {
      const mouse = e.pointerType === 'mouse';   /* it swipes nothing, but can press a day on the strip */
      if (!e.isPrimary || (mouse && (!shown() || e.button !== 0))) return;
      if (id !== -1) { const w = won; end(); if (w) settle(0); }   /* the last one's end never came (the browser took the gesture) */
      const vv = window.visualViewport, l = vv?.offsetLeft ?? 0, w = vv?.width ?? innerWidth;
      side = mouse || e.clientX < l + EDGE || e.clientX > l + w - EDGE;
      if (side && !shown()) return;   /* (a tap there on the months shown is still theirs) */
      if (shown() && prefersReducedMotion(el)) { land(); dead(e.pointerId); }   /* asked for since the last swipe: nothing waits on a strip */
      id = e.pointerId; x0 = sx = lx = e.clientX; sy = e.clientY; lt = e.timeStamp; vx = 0; won = follow = false;
      /* a hand on months still on their way stops them; nearly there, they arrive and the press is a day's */
      held = false; off = 0;
      if (s.going) { halt(); off = s.x - home(); held = Math.abs(off) > SLOP; if (!held) put(home()); } else clearTimeout(s.timer);
      if (!prefersReducedMotion(el)) strip.current();
      listen(true);
    };
    function move(e: PointerEvent) {
      if (e.pointerId !== id) return;
      if (e.timeStamp - lt > 80) vx = 0;
      vx = 0.6 * vx + 0.4 * ((e.clientX - lx) / Math.max(1, e.timeStamp - lt)) * 1000; lx = e.clientX; lt = e.timeStamp;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!won) {
        if (Math.hypot(dx, dy) < SLOP) return;
        if (side || Math.abs(dx) <= 1.25 * Math.abs(dy)) { end(); if (shown()) { dead(e.pointerId); settle(0); } return; }   /* (a click that still comes of it is not for the days underneath) */
        won = true; try { el!.setPointerCapture(id); } catch { /* gone */ }
        follow = !prefersReducedMotion(el);
        if (follow) { strip.current(); from = s.x; sx = e.clientX; seen(true); }
      }
      if (!follow) { if (shown()) land(); return; }
      if (prefersReducedMotion(el)) { clear(); return; }   /* asked for under the finger */
      /* from the place of the month it is at: one month either way, or a little give where there is none */
      const at = home(), x = from + (e.clientX - sx) - at, free = x === 0 || drawn(s.n + turnOf(x));
      put(at + (free ? Math.max(-step(), Math.min(step(), x)) : Math.sign(x) * LIMIT * (1 - Math.exp(-Math.abs(x) / 60))));
    }
    const drawn = (n: number) => Math.abs(n - s.mid) <= AHEAD && live.current.can(n);
    const end = () => { if (id !== -1 && el.hasPointerCapture?.(id)) el.releasePointerCapture(id); id = -1; won = false; listen(false); };
    /* the strip taken away under a finger: the click that may come of that press is for no day, as the one underneath is
       not the one pressed. By the time after the release, not by the click's `detail`, which iOS Safari can leave at 0
       as for a screen reader's (press-reset.ts) */
    const after = (e: PointerEvent) => { if (e.pointerId !== gone) return; swallow = performance.now() + 400; lifted(false); };
    const lifted = (yes: boolean) => { const f = yes ? addEventListener : removeEventListener; f('pointerup', after, true); f('pointercancel', after, true); };
    let gone = -1;
    const dead = (press: number) => { gone = press; swallow = Infinity; lifted(true); };
    s.stop = () => { if (id !== -1 && shown()) dead(id); end(); };
    const finish = (e: PointerEvent, cancelled: boolean) => {
      if (e.pointerId !== id) return;
      const was = won; end();
      if (!was) {
        if (!shown()) return;
        if (held || cancelled) { if (!cancelled) swallow = performance.now() + 400; settle(0); return; }
        /* a tap on the strip at rest, or `off` px short of it: the day seen there, once the calendar is at that month */
        swallow = performance.now() + 400; land();
        const d = (el.getRootNode() as Document | ShadowRoot).elementFromPoint?.(e.clientX - off, e.clientY)?.closest<HTMLElement>('.sg-day');
        if (d && el.contains(d)) { ours = true; d.click(); ours = false; }
        return;
      }
      if (!cancelled) swallow = performance.now() + 400;
      if (follow && prefersReducedMotion(el)) { clear(); return; }
      if (e.timeStamp - lt > 80) vx = 0;
      /* the way the finger went, not where the months are: a swipe made while the last one settles turns one more, and one
         caught and let go goes on to where it was going */
      const dx = e.clientX - x0, w = step() - SWIPE_GAP, dir = turnOf(dx);
      const same = Math.sign(vx) === Math.sign(dx), flick = Math.abs(vx) > FAST && Math.abs(dx) > FLICK && same;
      const far = Math.abs(dx) > w * FAR && (same || Math.abs(vx) < FAST), able = follow ? drawn(s.n + dir) : live.current.can(dir);
      if (!cancelled && (flick || far) && able) { if (follow) { s.n += dir; settle(vx); } else live.current.go(dir); }
      else if (follow) settle(cancelled || !able ? 0 : vx);   /* at the end of the months it is let go, not thrown */
    };
    function up(e: PointerEvent) { finish(e, false); }
    function cancel(e: PointerEvent) { finish(e, true); }
    function second(e: PointerEvent) { swallow = 0; if (id !== -1 && e.pointerId !== id) { end(); if (shown()) settle(0); } }
    const click = (e: MouseEvent) => {
      if (ours) return;
      if (performance.now() < swallow) { swallow = 0; e.stopPropagation(); e.preventDefault(); }
      else if (shown()) clear();   /* a day pressed without a finger (a screen reader): of the month it was named in */
    };
    /* the browser is told the finger is the calendar's, where touch-action alone does not hold */
    const keep = (e: TouchEvent) => { if (won && e.touches.length === 1 && e.cancelable) e.preventDefault(); };
    const fresh = () => { swallow = 0; lifted(false); };
    /* another width: the strip is a month's width of pixels off */
    let wide = el.offsetWidth;
    const sized = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { const w = el.offsetWidth; if (w !== wide && shown()) land(); wide = w; }) : null;
    sized?.observe(el);
    addEventListener('pointerdown', first, true); addEventListener('click', first, true); addEventListener('keydown', first, true);
    el.addEventListener('keydown', key, true); el.addEventListener('touchmove', keep, { passive: false });
    el.addEventListener('pointerdown', fresh, true); el.addEventListener('pointerdown', down); el.addEventListener('click', click, true);
    return () => {
      end(); lifted(false); sized?.disconnect(); removeEventListener('pointerdown', first, true); removeEventListener('click', first, true); removeEventListener('keydown', first, true); el.removeEventListener('keydown', key, true); el.removeEventListener('touchmove', keep);
      el.removeEventListener('pointerdown', fresh, true); el.removeEventListener('pointerdown', down); el.removeEventListener('click', click, true); clear(); s.stop = () => {};
    };
  }, [on]);   // eslint-disable-line react-hooks/exhaustive-deps
  return { to, track, strip, placed, turning: () => s.own };
}
