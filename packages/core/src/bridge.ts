/* "Droplet bridge" selection indicator (tab bars, segmented controls).
   The indicator never floats above the bar: when the selection moves, its leading edge springs ahead and its
   trailing edge follows, so it stretches across the gap like a drop of water and pulls itself together at the
   new item. While dragged it follows the finger inside the bar, stretched toward the direction of travel.
   Only the indicator (a plain fill, no backdrop filter) is touched per frame, inside a contained container.
   Gesture state goes on data attributes (not classes) so a framework re-render never strips it mid-gesture. */
import { Spring, loop, motionFor } from './motion';
import { glide } from './overflow';
import { nativeDragWins } from './gesture';

export type BridgeOptions = {
  items: () => HTMLElement[];
  /** Called when a drag ends over an item. Taps are left to the items' own click handlers. */
  onDragCommit?: (index: number) => void;
  /** Called while dragging with the item under the indicator (for highlighting). */
  onHover?: (index: number) => void;
  draggable?: boolean;
};

export type Bridge = {
  /** Puts the indicator on the item at `index`. During a drag it stays with the finger: the item is the one it goes back
      to, and what it is dragged across is measured again. With no items there is no indicator. */
  moveTo(index: number, animate?: boolean): void;
  refresh(): void;
  /** Ends a press, a drag or a mouse's pan of the strip in progress as if the system took the pointer: a dragged
      indicator goes back to its item, the strip stays where it is, and nothing is committed. The click the release may
      still bring is the caller's to refuse. */
  cancel(): void;
  destroy(): void;
};

export function createBridge(container: HTMLElement, indicator: HTMLElement, opts: BridgeOptions): Bridge {
  const left = new Spring(0, 'snappy', container), right = new Spring(0, 'snappy', container);
  /* squash & stretch from the motion personality, re-read whenever a move starts (personalities can change live) */
  let squash = motionFor(container).squash;
  let current = -1, stop: (() => void) | null = null, hover = -1, over: HTMLElement | undefined;
  let dragging = false, pressed = false, touch = false, pid: number | null = null, downX = 0, startX = 0, grab = 0, lastX = 0, atX = 0, aim = 0, vx = 0, lastT = 0;
  /* the pointer whose drag or pan was just let go: its click selects nothing (nor does one that does not say whose it is,
     as older browsers'); a key's says it is of none (-1) */
  let spent: number | null = null;
  const spend = (id: number | null) => { spent = id; setTimeout(() => { spent = null; }, 0); };

  const geom = (i: number) => {
    const el = opts.items()[i];
    return el ? { l: el.offsetLeft, r: el.offsetLeft + el.offsetWidth, w: el.offsetWidth } : null;
  };
  /* inner bounds of the track: an overshoot past the first/last item is stopped by the wall and squeezes the drop */
  let lo = 0, hi = Infinity;
  const bounds = () => {
    const items = opts.items();
    if (!items.length) return;
    /* the first and last items, whichever side they are on (right to left, the first is rightmost) */
    const a = items[0], z = items[items.length - 1];
    lo = Math.min(a.offsetLeft, z.offsetLeft); hi = Math.max(a.offsetLeft + a.offsetWidth, z.offsetLeft + z.offsetWidth);
  };
  /* the width of the selected item, measured when a move starts — never per frame: reading layout every frame
     would force a synchronous layout whenever something else changes the page mid-animation (a tab switch mounting
     a whole panel) */
  let baseW = 0;
  const render = () => {
    const l = Math.min(hi, Math.max(lo, left.value)), r = Math.max(lo, Math.min(hi, right.value));
    const w = Math.max(0, r - l);
    const base = baseW || w || 1;
    const stretch = Math.max(0, w / base - 1);
    /* the drop flattens as it stretches (volume-ish), and springs back round as it pulls together */
    const sy = 1 - squash * Math.min(1, stretch * 1.4);
    indicator.style.transform = `translate3d(${l.toFixed(2)}px,0,0)${sy < 0.999 ? ` scaleY(${sy.toFixed(3)})` : ''}`;
    indicator.style.width = `${w.toFixed(2)}px`;
    container.style.setProperty('--sg-stretch', stretch.toFixed(3));
  };
  const run = () => {
    if (stop) return;
    stop = loop((dt) => {
      left.step(dt); right.step(dt); render();
      if (!dragging && left.settled && right.settled) {
        left.jump(left.target); right.jump(right.target); render(); stop = null; return false;
      }
    });
  };
  /* leading edge snappy, trailing edge smooth → the drop stretches toward where it is going */
  const lead = (dir: number) => {
    squash = motionFor(container).squash;
    if (dir > 0) { right.set('snappy', container); left.set('smooth', container); }
    else if (dir < 0) { left.set('snappy', container); right.set('smooth', container); }
  };

  function moveTo(index: number, animate = true) {
    if (!opts.items().length) {
      current = index;   /* kept for when they are back (refresh) */
      if (dragging) { finish(false); return; }   /* (which comes back here) */
      stop?.(); stop = null;
      indicator.style.width = indicator.style.transform = '';
      return;
    }
    if (dragging) {
      current = index; bounds(); follow();
      return;
    }
    const g = geom(index);
    if (!g) return;
    bounds();
    const first = current < 0 || !indicator.style.width;
    current = index; baseW = g.w;
    if (first || !animate) { left.jump(g.l); right.jump(g.r); render(); return; }
    lead(Math.sign(g.l - left.target));
    left.target = g.l; right.target = g.r;
    run();
  }

  /* the item under x (distance to its span, 0 inside): right for items of unequal width too, where the nearest
     centre can belong to a neighbour */
  const indexAt = (x: number) => {
    let best = -1, d = Infinity;
    opts.items().forEach((el, i) => {
      const l = el.offsetLeft, r = l + el.offsetWidth, dd = x < l ? l - x : x > r ? x - r : 0;
      if (dd < d) { d = dd; best = i; }
    });
    return best;
  };
  /* how large the track is drawn, under a transform of its own or an ancestor's: a pointer moves in px of the screen,
     the items' places and scrollLeft are layout px (as in core/overflow.ts). Measured at each use: the surface it is on
     may still be opening */
  const scaleOf = (box: DOMRect) => (container.offsetWidth ? box.width / container.offsetWidth || 1 : 1);
  /* in the items' (content) coordinates: + scrollLeft, for a track that scrolls sideways (core/overflow.ts) */
  const localX = (clientX: number) => {
    const box = container.getBoundingClientRect();
    return (clientX - box.left) / scaleOf(box) - container.clientLeft + container.scrollLeft;
  };

  /* more items than fit: a press anywhere but on the selection (or anywhere, where the drop is not draggable) browses
     the strip instead of moving the drop. Touch and pen pan natively (touch-action, controls.css); a mouse pans by
     hand, 1:1, stopping where it is let go, and the click it ends with selects nothing. */
  let win: Window = window;   /* the track's own, which need not be this script's (a track in a frame); read at each press */
  /* s: where the strip would be with no ends and no rounding; v: layout px/s */
  let pan: { id: number; x0: number; s: number; on: boolean; lx: number; lt: number; v: number } | null = null;
  const panMove = (ev: PointerEvent) => {
    if (!pan || ev.pointerId !== pan.id) return;
    if (!pan.on) { if (Math.abs(ev.clientX - pan.x0) < 6) return; pan.on = true; container.toggleAttribute('data-sg-panning', true); }
    const by = (ev.clientX - pan.lx) / scaleOf(container.getBoundingClientRect());
    pan.s -= by; container.scrollLeft = pan.s;
    /* the pointer's speed (px/s, smoothed), for the fling on release */
    const dt = Math.max(1, ev.timeStamp - pan.lt);
    pan.v = 0.6 * pan.v + 0.4 * (by / dt) * 1000; pan.lx = ev.clientX; pan.lt = ev.timeStamp;
  };
  const panEnd = (ev: PointerEvent) => {
    if (!pan || ev.pointerId !== pan.id) return;
    if (pan.on) {
      spend(pan.id);
      /* let go while moving: the strip coasts on (logical: toward the end is the pointer moving back); after a pause, or
         cancelled (the hand did not let go), it stays */
      const rtl = getComputedStyle(container).direction === 'rtl' ? -1 : 1;
      if (ev.type === 'pointerup' && ev.timeStamp - pan.lt < 80) glide(container).fling(-pan.v * rtl);
    }
    pan = null; container.removeAttribute('data-sg-panning');
    listenPan(false);
  };
  /* the browser's own drag of an icon's image (nativeDragWins): refused, or the strip stays where it is */
  const panNative = (ev: DragEvent) => {
    if (pan && nativeDragWins(ev, container)) dropPan();
  };
  const dropPan = () => { if (pan) { pan = null; container.removeAttribute('data-sg-panning'); listenPan(false); } };
  const listenPan = (on: boolean) => {
    const m = on ? 'addEventListener' : 'removeEventListener';
    win[m]('pointermove', panMove as EventListener, true); win[m]('pointerup', panEnd as EventListener, true); win[m]('pointercancel', panEnd as EventListener, true);
    win[m]('dragstart', panNative as EventListener, true);
  };
  /* the release of a press is heard on the window, wherever the pointer is by then (as drag() does): the track does not
     capture the pointer until a drag starts, and a press let go outside it would be left held, so that the pointer
     coming back with no button down dragged the drop */
  const hold = (on: boolean) => {
    const m = on ? 'addEventListener' : 'removeEventListener';
    win[m]('pointerup', onUp as EventListener, true); win[m]('pointercancel', onCancel as EventListener, true);
    win[m]('dragstart', onNative as EventListener, true);
  };
  const onDown = (ev: PointerEvent) => {
    if (ev.button !== 0 || (pressed && ev.pointerId !== pid)) return;   /* a second finger leaves the first its press */
    const item = (ev.target as HTMLElement).closest('[data-sg-item]') as HTMLElement | null;
    if (!item || !container.contains(item)) return;
    if (!pan) win = container.ownerDocument.defaultView ?? window;
    const overflowing = container.scrollWidth > container.clientWidth + 1;
    /* with every item disabled (by a fieldset around it too, which tells nobody) there is nowhere to drag to */
    const draggable = opts.draggable && opts.items().some((el) => !el.matches(':disabled'));
    if (overflowing && (!draggable || item !== opts.items()[current])) {
      if (ev.pointerType === 'mouse') {
        glide(container).stop();   /* a press catches a coasting strip */
        pan = { id: ev.pointerId, x0: ev.clientX, s: container.scrollLeft, on: false, lx: ev.clientX, lt: ev.timeStamp, v: 0 };
        listenPan(true);
      }
      return;
    }
    if (!draggable) return;
    pressed = true; dragging = false; pid = ev.pointerId; touch = ev.pointerType === 'touch'; hold(true); bounds();
    downX = ev.clientX; startX = lastX = localX(ev.clientX); lastT = performance.now(); vx = 0;
    const g = geom(current);
    grab = g ? startX - (g.l + g.r) / 2 : 0;
    container.toggleAttribute('data-sg-pressing', true);
  };
  /* the drop goes where the finger is (in the window: the strip may have scrolled under it), as wide as the item it was
     taken up from is now (the first one's width, once that is gone), between the end items in either direction, and says
     which item it is over: another index, or another item there (told once: a listener may place the drop again). That is
     the one under its middle; stopped by an end, under the finger where that is nearer the end (a wide drop's middle stops
     short of a narrow last item) */
  let held: HTMLElement | undefined;
  const follow = () => {
    if (!opts.items().length) { finish(false); return; }   /* the items went under the pointer: nothing left to drag over */
    const all = opts.items(), w = (held && all.includes(held) ? held : all[0]).offsetWidth;
    const x = localX(atX), mid = x - grab, c = Math.min(hi - w / 2, Math.max(lo + w / 2, mid));
    aim = mid > c ? Math.max(c, x) : mid < c ? Math.min(c, x) : c;
    left.target = c - w / 2; right.target = c + w / 2;
    run();
    const i = indexAt(aim), el = all[i];
    if (i !== hover || el !== over) { hover = i; over = el; opts.onHover?.(i); }
  };
  const onMove = (ev: PointerEvent) => {
    if (!pressed || ev.pointerId !== pid) return;
    const x = localX(ev.clientX), now = performance.now();
    if (!dragging) {
      if (Math.abs(ev.clientX - downX) < 6) return;   /* on screen: the track may move or scroll under a pointer at rest */
      const g = geom(current);
      /* drag starts from wherever the finger is: grabbing the selection keeps the offset, elsewhere centres on it */
      if (!g || startX < g.l || startX > g.r) grab = 0;
      held = opts.items()[current];
      dragging = true; container.toggleAttribute('data-sg-dragging', true);
      try { container.setPointerCapture(pid!); } catch { /* not supported */ }
    }
    const dt = Math.max(1, now - lastT);
    vx = 0.7 * vx + 0.3 * ((x - lastX) / dt) * 1000; lastX = x; lastT = now; atX = ev.clientX;
    lead(Math.sign(vx));
    follow();
  };
  /* `click`: the release may be followed by a click, which is the drag's */
  const finish = (commit: boolean, click = true) => {
    if (commit && dragging) { bounds(); follow(); }   /* what is under the finger as it lets go */
    if (!pressed) return;
    pressed = false; hold(false);
    container.removeAttribute('data-sg-pressing'); container.removeAttribute('data-sg-dragging');
    try { if (pid !== null && container.hasPointerCapture(pid)) container.releasePointerCapture(pid); } catch { /* released */ }
    const id = pid; pid = null;
    if (!dragging) return;
    dragging = false;
    if (click) spend(id);
    const i = indexAt(aim);
    hover = -1; over = undefined; opts.onHover?.(-1);
    if (commit && i >= 0 && i !== current) opts.onDragCommit?.(i);
    else moveTo(current);
  };
  /* a finger that starts a drag of the drop (on the selection, where it is draggable): the first move decides. Sideways,
     the page and an overflowing strip must not scroll, and touch-action alone does not hold that in every browser
     (iOS Safari lets the strip's own scroll take a finger that starts on a pan-y child), so the move is cancelled
     here; up or down, it is left to scroll the page. */
  let tx0 = 0, ty0 = 0, tdecided: boolean | null = null;
  const onTouchStart = (ev: TouchEvent) => { const t = ev.touches[0]; if (!t) return; tx0 = t.clientX; ty0 = t.clientY; tdecided = null; };
  const onTouchMove = (ev: TouchEvent) => {
    if (!pressed || ev.touches.length !== 1) return;
    const t = ev.touches[0];
    if (tdecided === null) {
      const dx = Math.abs(t.clientX - tx0), dy = Math.abs(t.clientY - ty0);
      if (dx < 2 && dy < 2) return;
      tdecided = dx > dy;
    }
    if (tdecided && ev.cancelable) ev.preventDefault();
  };
  const onUp = (ev: PointerEvent) => { if (ev.pointerId !== pid) return; atX = ev.clientX; finish(container.isConnected); };
  const onScroll = () => { if (dragging) follow(); };
  const onCancel = (ev: PointerEvent) => { if (ev.pointerId === pid) finish(false); };
  const onNative = (ev: DragEvent) => { if (pressed && nativeDragWins(ev, container, touch && !dragging)) finish(false); };
  const onClick = (ev: MouseEvent) => { if (spent !== null && ((ev as Partial<PointerEvent>).pointerId ?? spent) === spent) { ev.stopPropagation(); ev.preventDefault(); } };

  container.addEventListener('pointerdown', onDown);
  container.addEventListener('touchstart', onTouchStart, { passive: true });
  container.addEventListener('touchmove', onTouchMove, { passive: false });
  container.addEventListener('pointermove', onMove);
  /* the capture taken from the container mid-drag (a release has ended the drag by then): the drop goes back. Only its own
     counts: on touch the item under the finger holds the pointer first, and
     handing it to the container fires lostpointercapture on that item — it bubbles here and would end the drag at once */
  const onLost = (ev: PointerEvent) => { if (ev.target === container) onCancel(ev); };
  container.addEventListener('lostpointercapture', onLost);
  container.addEventListener('click', onClick, true);
  container.addEventListener('scroll', onScroll, { passive: true });
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { if (current >= 0) moveTo(current, false); }) : null;
  ro?.observe(container);

  return {
    moveTo,
    refresh: () => { if (current >= 0) moveTo(current, false); },
    cancel() { dropPan(); finish(false, false); },
    destroy() {
      stop?.(); ro?.disconnect();
      /* a track that is set up again (or kept by the page) must not keep a press, drag, pan or hover from this one */
      try { if (pid !== null && container.hasPointerCapture(pid)) container.releasePointerCapture(pid); } catch { /* released */ }
      pressed = false; dragging = false; pid = null; pan = null; hold(false);
      container.removeAttribute('data-sg-pressing'); container.removeAttribute('data-sg-dragging'); container.removeAttribute('data-sg-panning');
      container.style.removeProperty('--sg-stretch');
      if (hover !== -1) { hover = -1; opts.onHover?.(-1); }
      listenPan(false);
      container.removeEventListener('pointerdown', onDown);
      container.removeEventListener('scroll', onScroll);
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('lostpointercapture', onLost);
      container.removeEventListener('click', onClick, true);
    },
  };
}
