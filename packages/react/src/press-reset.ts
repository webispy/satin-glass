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

/* the last press of each pointer: the button it may click, whether a reset came in it, and when it was let go */
type Press = { on: Element | null; dropped: boolean; up?: number; deaf: () => void };
const presses = () => {
  const all = new Map<number, Press>();
  const forget = (id: number) => { all.get(id)?.deaf(); all.delete(id); };
  return {
    down(e: PointerEvent, settle: () => void) {
      const id = e.pointerId, el = e.target as Element;
      /* those let go whose click never came: a finger has a new id each time */
      all.forEach((p, i) => { if (i === id || p.up !== undefined) forget(i); });
      const press: Press = {
        /* only the primary button clicks, and only a button is clicked (a Slider is not) */
        on: e.button === 0 ? el.closest('button') : null, dropped: false,
        /* heard on the window from before core listens there, until the release. One that goes unheard (a menu or
           another window took it) leaves this until the next press of the pointer, which any other click of it needs */
        deaf: listen(el.ownerDocument.defaultView ?? window, PRESS, (ev) => {
          settle();
          if ((ev as PointerEvent).pointerId !== id) return;
          if (ev.type === 'pointerup') { press.up = performance.now(); press.deaf(); }
          else if (ev.type === 'pointercancel' || ev.type === 'pointerdown') forget(id);
        }),
      };
      all.set(id, press);
    },
    /** the presses under way, and those just released, are to click nothing */
    drop() { all.forEach((p) => { p.dropped = true; }); },
    /** whether a click is that of a dropped press: the one of its pointer. A key's or a script's says it is of none (-1).
        A browser that does not say (no pointerId) leaves it to the place and the time: a click on what was just let go
        is the press's, whatever its `detail` (iOS Safari's can be 0 for a finger). A key's click there within
        CLICK_WAIT looks the same, and is refused too */
    refuses(e: Event): boolean {
      const by = (e as Partial<PointerEvent>).pointerId, now = performance.now();
      for (const [id, p] of all) if (p.on && (by === undefined ? p.up !== undefined && now - p.up < CLICK_WAIT && p.on.contains(e.target as Node) : by === id)) { forget(id); if (p.dropped) return true; }
      return false;
    },
    clear() { for (const id of [...all.keys()]) forget(id); },
  };
};

/** `root` is what is pressed and takes the keys, `control` the element that belongs to the form (form-reset.ts).
    `onReset` ends the gesture, committing nothing, and puts the default back. Returns `settle`, for what is not heard
    here: a repeat, and a handler that has just called the app or moved the focus. True when a reset was acted on, and
    there is nothing to go on with */
export function usePressReset(root: RefObject<HTMLElement | null>, control: RefObject<Owner | null>, onReset: () => void): () => boolean {
  const [p] = useState(presses);
  const { settle } = useFormReset(control, () => { p.drop(); onReset(); });
  useIsoLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const deaf = listen(el, OWN, (e) => {
      settle();
      if (e.type === 'pointerdown') p.down(e as PointerEvent, settle);
      else if (e.type === 'click' && p.refuses(e)) e.preventDefault();
    });
    return () => { deaf(); p.clear(); };
  }, []);
  return settle;
}
