/* Pointer helpers: drag with velocity (sliders, switches, sheets) and long press (context menus). */

export type DragInfo = { x: number; y: number; dx: number; dy: number; vx: number; vy: number; event: PointerEvent };
export type DragHandlers = {
  /** return false to ignore this pointer */
  start?: (info: DragInfo) => boolean | void;
  move?: (info: DragInfo) => void;
  end?: (info: DragInfo, cancelled: boolean) => void;
  /** px the pointer must travel before `move` fires (0 = immediately) */
  threshold?: number;
  axis?: 'x' | 'y' | 'both';
};

/** For a `dragstart` heard while `el` holds a pointer, on the window and on the way down (an app's card may keep the
    event to itself, or be in a shadow root). The browser's own drag and drop takes the pointer from the page, with
    neither a release nor (in WebKit) a cancel, and the gesture hung where it was. A press on selected text starts one (a
    sheet's title, selected on the way), and so does a link or an image. It is refused, and the gesture goes on (false);
    from an element the app made draggable, or while the finger only rests (`resting`: a long press lifts a link), it
    goes ahead, and the caller ends its gesture as cancelled (true). A drag that begins elsewhere on the page, by
    another pointer, is left alone (false), and so is one refused already. */
export function nativeDragWins(e: DragEvent, el: Element, resting = false): boolean {
  const path = e.composedPath();
  if (e.defaultPrevented) return false;
  if (!path.includes(el) && !(path[0] as Node | undefined)?.contains?.(el)) return false;
  if (resting || path.some((n) => (n as Element).getAttribute?.('draggable')?.toLowerCase() === 'true')) return true;
  e.preventDefault();
  return false;
}

/** The drag's removal, whose `cancel()` ends a gesture in progress as cancelled (`end` is told so), as if the system
    took the pointer: for an element hidden mid-drag (Suspense), whose release would land somewhere else. */
export type DragRemoval = (() => void) & { cancel(): void };
export function drag(el: HTMLElement, h: DragHandlers): DragRemoval {
  let id: number | null = null, sx = 0, sy = 0, lx = 0, ly = 0, lt = 0, vx = 0, vy = 0, active = false;
  let last: PointerEvent | null = null;   /* the gesture's latest event, for a cancel from outside */
  const thr = h.threshold ?? 0;
  const info = (e: PointerEvent): DragInfo => ({ x: e.clientX, y: e.clientY, dx: e.clientX - sx, dy: e.clientY - sy, vx, vy, event: e });
  const capture = () => { try { if (id !== null) el.setPointerCapture(id); } catch { /* not supported */ } };
  /* window-level listeners for the life of one gesture: moves and the release are seen wherever the pointer is,
     captured or not, so a gesture can never be left half-finished */
  const listen = (on: boolean) => {
    const m = on ? addEventListener : removeEventListener;
    m('pointermove', move, true);
    m('pointerup', up, true);
    m('pointercancel', cancel, true);
    m('dragstart', native, true);
  };
  const down = (e: PointerEvent) => {
    if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
    sx = lx = e.clientX; sy = ly = e.clientY; lt = e.timeStamp; vx = vy = 0; active = thr === 0; last = e;
    if (h.start?.(info(e)) === false) return;
    id = e.pointerId;
    listen(true);
    /* with a threshold, capture only once the drag is real: capturing on pointerdown would retarget the click
       away from buttons inside the handle (a sheet header's Cancel/Done, a toast's action, page dots) */
    if (active) capture();
  };
  function move(e: PointerEvent) {
    if (e.pointerId !== id) return;
    const dt = Math.max(1, e.timeStamp - lt);
    vx = 0.6 * vx + 0.4 * ((e.clientX - lx) / dt) * 1000;
    vy = 0.6 * vy + 0.4 * ((e.clientY - ly) / dt) * 1000;
    lx = e.clientX; ly = e.clientY; lt = e.timeStamp; last = e;
    if (!active) {
      const dx = Math.abs(e.clientX - sx), dy = Math.abs(e.clientY - sy);
      const d = h.axis === 'x' ? dx : h.axis === 'y' ? dy : Math.hypot(dx, dy);
      if (d < thr) return;
      /* a vertical scroll is not a horizontal drag (and vice versa) */
      if ((h.axis === 'x' && dy > dx) || (h.axis === 'y' && dx > dy)) { finish(e, true); return; }
      active = true;
      capture();
    }
    h.move?.(info(e));
  }
  function finish(e: PointerEvent, cancelled: boolean) {
    if (e.pointerId !== id) return;
    const pid = id, wasActive = active;
    id = null; active = false;
    listen(false);
    try { if (el.hasPointerCapture(pid)) el.releasePointerCapture(pid); } catch { /* released */ }
    /* a release after a pause carries no fling */
    if (e.timeStamp - lt > 80) { vx = 0; vy = 0; }
    if (wasActive) h.end?.(info(e), cancelled);
  }
  function up(e: PointerEvent) { finish(e, false); }
  function cancel(e: PointerEvent) { finish(e, true); }
  /* the browser can drop the capture (window lost focus, element removed…): end the gesture there. Only our own
     capture counts: on touch the browser first captures the pointer to the element under the finger (a sheet's
     grabber inside its drag handle); moving that capture to the handle fires lostpointercapture on the grabber,
     which bubbles up here — taking it for the end of the gesture stopped every touch drag the moment it began */
  const lost = (e: PointerEvent) => { if (e.target === el && e.pointerId === id && active) finish(e, true); };
  const native = (e: DragEvent) => { if (last && nativeDragWins(e, el, last.pointerType === 'touch' && !active)) finish(last, true); };
  el.addEventListener('pointerdown', down);
  el.addEventListener('lostpointercapture', lost);
  /* taken down mid-gesture: the listeners go and the pointer is let go; the gesture is not ended (no `end`): the caller
     decides what a drag cut short leaves behind */
  const remove = () => {
    listen(false);
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('lostpointercapture', lost);
    if (id !== null) { const pid = id; id = null; active = false; try { if (el.hasPointerCapture(pid)) el.releasePointerCapture(pid); } catch { /* released */ } }
  };
  return Object.assign(remove, { cancel() { if (id !== null && last) finish(last, true); } });
}

/* how long after the release of a long press its click may still come (a touch's comes in a later task) */
const CLICK_WAIT = 400;
const ENDS = ['pointerup', 'pointercancel', 'pointerdown', 'keydown'] as const;
/** Fires `fire` after the pointer rests `ms` without moving more than `slop` px. Suppresses the click its release ends
    with, and no other: not a key's or a script's (nor assistive technology's that comes as one), nor the next one
    after a press that was cancelled or let go elsewhere.
    A second finger, on the element or anywhere else in its window, ends the hold: a pinch or a two-finger tap is not a
    long press. */
export function longPress(el: HTMLElement, fire: (e: PointerEvent) => void, ms = 420, slop = 8): () => void {
  let t = 0, sx = 0, sy = 0, fired = false, id = -1, win: Window | null = null;
  /* from the time it fired, the end of the press is heard on the window, wherever the pointer is by then: its click comes
     within CLICK_WAIT of the release (released) or not at all, never after a cancel, and not once there is a new press or
     a key (a press also ends a hold whose release never came: the browser's own drag took it, or another frame) */
  let late = 0, released = false, from: Window | null = null;
  const settled = () => {
    fired = released = false; clearTimeout(late);
    for (const k of ENDS) from?.removeEventListener(k, ended, true);
    from = null;
  };
  function ended(e: PointerEvent | KeyboardEvent) {
    const own = 'pointerId' in e && e.pointerId === id;
    if (e.type === 'keydown' ? released : e.type === 'pointerdown' ? released || own : own && e.type === 'pointercancel') settled();
    else if (own && e.type === 'pointerup') { released = true; clearTimeout(late); late = window.setTimeout(settled, CLICK_WAIT); }
  }
  const second = (e: PointerEvent) => { if (e.pointerType === 'touch' && e.pointerId !== id) clear(); };
  const clear = () => {
    clearTimeout(t); el.classList.remove('is-holding');
    win?.removeEventListener('pointerdown', second, true); win = null;
  };
  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    /* one hold at a time: a timer left running here could not be cleared any more, and fired with nothing held */
    clear();
    if (e.pointerType === 'touch' && !e.isPrimary) return;
    settled(); sx = e.clientX; sy = e.clientY; id = e.pointerId;
    win = el.ownerDocument.defaultView;
    win?.addEventListener('pointerdown', second, true);
    el.classList.add('is-holding');
    t = window.setTimeout(() => {
      fired = true; from = win;
      for (const k of ENDS) from?.addEventListener(k, ended, true);
      clear(); fire(e);
    }, ms);
  };
  const move = (e: PointerEvent) => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > slop) clear(); };
  /* detail 0 while the press is still down: a key's or a script's. After the release it is taken too: iOS Safari ends a
     touch on a switch with one */
  const click = (e: MouseEvent) => { if (fired && (released || e.detail > 0)) { e.preventDefault(); e.stopPropagation(); settled(); } };
  const ctx = (e: MouseEvent) => { if (fired) e.preventDefault(); };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', clear);
  el.addEventListener('pointercancel', clear);
  el.addEventListener('pointerleave', clear);
  el.addEventListener('click', click, true);
  el.addEventListener('contextmenu', ctx);
  return () => {
    clear(); settled();
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', clear);
    el.removeEventListener('pointercancel', clear);
    el.removeEventListener('pointerleave', clear);
    el.removeEventListener('click', click, true);
    el.removeEventListener('contextmenu', ctx);
  };
}
