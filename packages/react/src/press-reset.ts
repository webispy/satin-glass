/* A form's reset for a control that is pressed, dragged or held (Switch, Slider, Stepper, SegmentedControl): what
   form-reset.ts does, and the gesture's side of it. Internal: not exported.

   The reset is acted on in the task after it, but the pointer or a key may come first (a browser holds timers back
   while a finger is down), and the app may reset the form from what the control tells it. So there is one rule: act on
   a pending reset (`settle`), then read the state, then change it; and after a callback of the app's, or the focus it
   hears of, settle once more before changing anything. Each event of the control's own, and each of the pointer that
   pressed it wherever that is, settles here, before the control's handlers and core's. A press begun after the reset
   is thus a new one, from the default.

   A reset ends the press it comes in, whose release, next step or click would undo it. The click is a matter of the
   press, not of what the control does while it is down: a Stepper's hold ends as the pointer leaves the button, and an
   option pressed on a strip that scrolls is no drag, yet each may still click. That click is refused (its default is
   prevented: the control leaves it be, and the app still hears it), and no other. */
import { useState, type RefObject } from 'react';
import { useFormReset, type Owner } from './form-reset';
import { useIsoLayoutEffect } from './utils';

/* how long after its release a press's click may still come (a touch's comes in a later task), as core's longPress */
const CLICK_WAIT = 400;
const OWN = ['pointerdown', 'keydown', 'click'];
const PRESS = ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'pointerdown'];
const listen = (at: EventTarget, types: string[], hear: (e: Event) => void) => {
  for (const k of types) at.addEventListener(k, hear, true);
  return () => { for (const k of types) at.removeEventListener(k, hear, true); };
};

/* a click on the words beside a Switch, which the browser follows with one on the switch (`to`) once the first (`of`) has
   been all the way up. A handler on that way may reset the form: the second is then of what the reset ended, as the
   first would have been, and is refused. A click the app makes from such a handler is its own, and acts: it comes while
   the first is still on its way, or after one the app cancelled, which is followed by none. (One made from the reset's
   own event comes before the reset, which may yet be cancelled: it acts, and the reset undoes it.) */
type Passed = { of: Event; to: Element | null; dropped: boolean; own: boolean; timer: ReturnType<typeof setTimeout> };
/* what a <label> passes no click on from, being clicked for itself (HTML's interactive content, as the three engines
   have it: not what only has a tabindex or a role) */
const OWN_CLICK = 'a[href], button, input, select, textarea, label, details, iframe, embed, audio[controls], video[controls], img[usemap]';
const passesOn = (root: HTMLElement, at: Element) => { const own = at.closest(OWN_CLICK); return root.localName === 'label' && (own === root || !root.contains(own)); };
/* the last press of each pointer: the button it may click, whether a reset came in it, and when it was let go */
type Press = { on: Element | null; dropped: boolean; up?: number; deaf: () => void };
const presses = () => {
  const all = new Map<number, Press>();
  /* the clicks on the words not yet passed on: more than one where a handler of the first clicks the words again */
  const passing = new Set<Passed>();
  const over = (c: Passed) => { clearTimeout(c.timer); passing.delete(c); };
  const forget = (id: number) => { all.get(id)?.deaf(); all.delete(id); };
  return {
    down(e: PointerEvent, root: HTMLElement, settle: () => void) {
      const id = e.pointerId, el = e.target as Element, on = el.closest('button, label');
      /* those let go whose click has not come in its time: a finger has a new id each time. Until then another finger's
         press leaves them be */
      const now = performance.now();
      all.forEach((p, i) => { if (i === id || (p.up !== undefined && now - p.up >= CLICK_WAIT)) forget(i); });
      /* nor may a release that went unheard leave its press for good: of too many (as in limit-press.ts) one goes, the
         first pressed of those let go, which has only a click to wait for, before the first of those still held, whose
         gesture may go on */
      if (all.size > 9) forget(([...all].find(([, p]) => p.up !== undefined) ?? [...all][0])[0]);
      const press: Press = {
        /* only the primary button clicks, and only a button is clicked (a Slider is not), or the words beside a Switch,
           whose <label> clicks it */
        on: e.button === 0 && root.contains(on) ? on : null, dropped: false,
        /* heard on the window from before core listens there, until the release. One that goes unheard (a menu or
           another window took it) leaves this until the next press of the pointer, which any other click of it needs, or
           until there are too many. Another pointer's events are no reason to act on a reset early */
        deaf: listen(el.ownerDocument.defaultView ?? window, PRESS, (ev) => {
          if ((ev as PointerEvent).pointerId !== id) return;
          settle();
          if (ev.type === 'pointerup') { press.up = performance.now(); press.deaf(); }
          else if (ev.type === 'pointercancel' || ev.type === 'pointerdown') forget(id);
        }),
      };
      all.set(id, press);
    },
    /** the presses under way, and those just released, are to click nothing */
    drop() { all.forEach((p) => { p.dropped = true; }); passing.forEach((c) => { c.dropped = true; }); },
    /** whether a click is that of a dropped press: the one of its pointer. A key's or a script's says it is of none (-1).
        A browser that does not say (no pointerId) leaves it to the place and the time: a click on what was just let go
        is the press's, whatever its `detail` (iOS Safari's can be 0 for a finger). Of two let go there it is taken for
        the one let go last, which a click follows most closely: where both were let go before the first's click came,
        that is a guess, and each click still ends one press. A key's click there within CLICK_WAIT looks the same, and
        is refused too */
    refuses(e: Event): boolean { return !!this.takes(e)?.dropped; },
    /** the press a click ends, which it is then no longer */
    takes(e: Event): Press | undefined {
      const by = (e as Partial<PointerEvent>).pointerId, now = performance.now();
      let of: [number, Press] | undefined;
      for (const [id, p] of all) {
        if (!p.on) continue;
        if (by !== undefined) { if (by === id) of = [id, p]; }
        else if (p.up !== undefined && now - p.up < CLICK_WAIT && p.on.contains(e.target as Node) && !(of && of[1].up! > p.up)) of = [id, p];
      }
      if (of) forget(of[0]);
      return of?.[1];
    },
    /** `refuses`, for a click in `root`, whether it is on the words or the one that follows that */
    ends(e: Event, root: HTMLElement): boolean {
      let first: Passed | undefined;
      passing.forEach((c) => {
        /* still on its way (its eventPhase does not say: Firefox passes the click on before it puts that back to 0) */
        if (c.of.currentTarget) return;
        if (c.of.defaultPrevented) over(c); else if (c.to === e.target) first = c;
      });
      /* the one passed on is of the press the click on the words ended, and of no other. Where that click ended none
         (it does not say whose it is, and the press was on the button, let go over the words), this one ends it */
      if (first) { over(first); return first.dropped || (!first.own && this.refuses(e)); }
      const own = this.takes(e);
      if (own?.dropped) return true;
      if (passesOn(root, e.target as Element)) {
        /* the second comes before any task: what has not come by then never will (the switch is disabled) */
        const c: Passed = { of: e, to: (root as HTMLLabelElement).control, dropped: false, own: !!own, timer: setTimeout(() => { passing.delete(c); }) };
        passing.add(c);
      }
      return false;
    },
    /** a new press or key: what has not been passed on by now is not going to be */
    anew() { passing.forEach(over); },
    clear() { for (const id of [...all.keys()]) forget(id); passing.forEach(over); },
  };
};

/** `root` is what is pressed and takes the keys, `control` the element that belongs to the form (form-reset.ts).
    `onReset` ends the gesture, committing nothing, and puts the default back. Returns `settle`, for what is not heard
    here: a repeat, and a handler that has just called the app or moved the focus. True when a reset was acted on, and
    there is nothing to go on with. `made` changes when React makes `root` anew (Switch, as its label comes or goes) */
export function usePressReset(root: RefObject<HTMLElement | null>, control: RefObject<Owner | null>, onReset: () => void, made?: unknown): () => boolean {
  const [p] = useState(presses);
  const { settle } = useFormReset(control, () => { p.drop(); onReset(); });
  useIsoLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const deaf = listen(el, OWN, (e) => {
      settle();
      if (e.type !== 'click') p.anew();
      if (e.type === 'pointerdown') p.down(e as PointerEvent, el, settle);
      else if (e.type === 'click' && p.ends(e, el)) e.preventDefault();
    });
    return () => { deaf(); p.clear(); };
  }, [made]);
  return settle;
}
