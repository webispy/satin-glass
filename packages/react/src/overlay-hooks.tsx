/* Internal overlay plumbing shared by the overlay components (not part of the public API). */
import { useCallback, useContext, useEffect, useInsertionEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';
import { createContext } from './context';
import {
  animate, bloomIn, bloomOut, canFocus, easing, motionFor, prefersReducedMotion, timing, type SpringName, type SpringParams, dirOf,
  focusables, heldAbove, holdScrollLock, inLayerAbove, modalCover, openedIn, openedInside, pastClosed, place, pushLayer, tabFrom, type Placement, viewRect, wayBackIn, closeHidden, pressBefore, samePlace, pressedNow, withPress, overlayAround, retireHidden,
  isFocused, deepActive, containsDeep, eventWithin, composedParent, shadowRootsOf, holdsFocus, closestDeep, closestComposed, hearFocusIn,
} from '@satin-glass/core';
import { useIsoLayoutEffect, usePresence, useLatest } from './utils';
import { play } from './waapi';

/** why an overlay asks to close; 'backdrop': a press outside it (or Tab leaving a menu or popover); 'anchor': the
    element an anchored panel points at is no longer on screen (it was hidden — a responsive layout swapping one
    control for another — or removed, or an opt-in scrolling strip, such as the Composer's row of controls, scrolled
    it out of sight) */
export type CloseReason = 'escape' | 'backdrop' | 'action' | 'swipe' | 'select' | 'anchor';

/** What an open overlay does while it is hidden (Suspense or Activity hid the page that holds it) and when it is
    shown again: its layer is set aside in its place in the stack (so it locks, hides and takes nothing, and the order
    of nested overlays holds), and comes back with the focus. */
export type OverlayPause = { hide(): void; show(): void };

/** Holds an overlay's cleanup (scroll lock, focus trap, listeners). Runs it at most once per opening — on close,
    or on unmount if the overlay disappears while open (route change, a parent removing it mid-animation). While
    the overlay is hidden it is paused instead (`pause`, run by useOverlayLifecycle): Suspense takes a hidden tree's
    layout effects down (#79), Activity its passive ones too (#104), and neither unmounts it. `root`: the overlay's
    outermost element, which tells those apart from an unmount. */
export function useRelease(root?: RefObject<HTMLElement | null>) {
  const fn = useRef<() => void>(() => {});
  /* whether its layers are marked closed while hidden (see retire) */
  const retired = useRef(false);
  let calm = false;
  const paused = useRef<OverlayPause | null>(null);
  const api = useRef({
    set(f: () => void, pause?: OverlayPause) {
      /* a new opening: not closed (a mark left by one closed while hidden and let go since is not this one's) */
      retired.current = false;
      let done = false;
      fn.current = () => { if (done) return; done = true; paused.current = null; f(); };
      paused.current = pause ?? null;
    },
    /* quiet: the overlay was opened again meanwhile, and that opening gives the focus back its own way */
    run(quiet = false) { const q = calm; calm = quiet; try { fn.current(); } finally { calm = q; } fn.current = () => {}; },
    quiet() { return calm; },
    hide() { paused.current?.hide(); },
    show() { paused.current?.show(); },
    /* its effects taken down while its panel is still in the document: an Activity hiding it (which takes down passive
       effects too) or StrictMode's simulated remount, not an unmount, which removes the panel first. Kept paused, so
       shown again it resumes where it was rather than opening again (#104) */
    kept() { return !!seen.current?.isConnected; },
    /* closing: the panel takes no press and no focus while it leaves (#369), set once its focus trap has been let go
       (run, which gives the focus back where it can); opened again mid-exit: cleared before its contents or its first
       focus take the focus */
    leaving(on: boolean) { const p = root?.current ?? seen.current; if (on) p?.setAttribute('inert', ''); else p?.removeAttribute('inert'); },
    /* closed while hidden (on), or opened again while still hidden: its way back holds from now, though its layer is let
       go only when shown again (#435) */
    retire(on: boolean) { retired.current = on; const p = root?.current ?? seen.current; if (p) retireHidden(p, on); },
  }).current;
  /* the panel as last laid out: its ref is let go before the passive cleanups, under Activity too. Let go once the
     panel has left (closed) */
  const seen = useRef<HTMLElement | null>(null);
  useIsoLayoutEffect(() => { seen.current = root?.current ?? (seen.current?.isConnected ? seen.current : null); });
  useEffect(() => () => { if (!api.kept()) api.run(); }, []);
  /* kept while hidden, until the hidden tree is removed: React runs no layout or passive cleanup for that (it ran
     them as it hid the tree), but does run insertion effects' cleanups, which Activity leaves set up. Let go then as
     on an unmount, after the commit (the focus moves only if it was on nothing) */
  /* Not when set up again at once (a Fast Refresh runs the cleanup and the setup again, the panel kept) */
  const setups = useRef(0), wasRetired = useRef(false);
  useInsertionEffect(() => {
    const n = ++setups.current;
    /* set up again at once: not removed after all, and closed while hidden only if it was before */
    if (n > 1) api.retire(wasRetired.current);
    /* closed from now, not only once let go: a panel anchored in it and closing in the same update goes past it (#435) */
    return () => { wasRetired.current = retired.current; api.retire(true); queueMicrotask(() => { if (setups.current === n) api.run(); }); };
  }, []);
  return api;
}

/** the scrim goes with its panel, in the panel's own time and by its curve (an exit speeds up as it goes): clearing
    first, it left the panel a ghost over a page already lit (#610 R-251). From how dark it is drawn now (a drag, an
    entrance cut short), by an animation and not the stylesheet's transition, which a turn half-way makes shorter than
    the panel's exit. Resolves once it is clear */
export function scrimOut(s: HTMLElement | null, ms: number, curve: string): Promise<void> {
  if (!s) return Promise.resolve();
  const from = takeScrim(s), still = prefersReducedMotion(s);
  s.classList.remove('is-open');
  return play(s, [{ opacity: from }, { opacity: 0 }], { duration: still ? timing.leave : ms, easing: still ? 'linear' : curve, fill: 'both' }).finished.then(() => undefined, () => undefined);
}
/** the scrim comes with its panel: by the stylesheet's own fade, or, turned round as it was leaving, from where it is */
export function scrimIn(s: HTMLElement | null): void {
  if (!s) return;
  if (s.style.transition !== 'none') { s.classList.add('is-open'); return; }   /* it has not been leaving (scrimOut) */
  const from = takeScrim(s);
  s.classList.add('is-open');
  /* the stylesheet's transition back once it is there, unless it is leaving again */
  const back = () => { if (s.classList.contains('is-open')) s.style.transition = ''; };
  play(s, [{ opacity: from }, { opacity: 1 }], { duration: timing.fold, easing: easing.settle }).finished.then(back, back);
}
/** the scrim as dark as a drag leaves it, taken from an entrance still running */
export function scrimAt(s: HTMLElement | null, opacity: number): void {
  if (!s) return;
  for (const a of s.getAnimations?.() ?? []) if (typeof CSSTransition === 'undefined' || !(a instanceof CSSTransition)) a.cancel();
  s.style.opacity = String(opacity);
}
/* how dark the scrim is drawn, everything that was moving it let go */
function takeScrim(s: HTMLElement): number {
  const o = parseFloat(getComputedStyle(s).opacity);
  s.style.transition = 'none'; s.style.opacity = '';
  for (const a of s.getAnimations?.() ?? []) a.cancel();
  return Number.isFinite(o) ? o : 1;
}

/* ---- edge panels (Sheet on a phone, ActionSheet, Drawer) turned round mid-motion (#106). Each panel's own
   animations (its entrance, its exit, a drag's settle) are kept here, so taking over cancels only those: an app's
   animation on the panel (a className's colour change) keeps running and does not read as a panel in motion. */
const moving = new WeakMap<HTMLElement, Set<Animation>>();
/** Keeps `a` as one of the panel's own animations: until it is cancelled, or once finished unless it holds its end
    (an exit does, until the panel unmounts), so repeated drag releases do not pile up. */
export function track(p: HTMLElement, a: Animation): Animation {
  let set = moving.get(p);
  if (!set) moving.set(p, (set = new Set()));
  set.add(a);
  const fill = (a.effect as KeyframeEffect | null)?.getTiming?.().fill;
  a.finished?.then(() => { if (fill !== 'both' && fill !== 'forwards') set!.delete(a); }, () => set!.delete(a));
  return a;
}
/* opacity: null when the panel's own animations were not fading it (an app's opacity is the app's) */
type Drawn = { transform: string; opacity: number | null };
const sets = (a: Animation, what: string) => !!(a.effect as KeyframeEffect | null)?.getKeyframes?.().some((k) => what in k);
const fades = (a: Animation) => sets(a, 'opacity'), moves = (a: Animation) => sets(a, 'transform');
/* the panels whose inline transform is a drag's (`dragTo`): any other is the app's, and stays */
const dragged = new WeakSet<HTMLElement>();
/** Puts the panel where a drag has it; '' lets go of it. */
export function dragTo(p: HTMLElement, transform: string): void { if (transform) dragged.add(p); else dragged.delete(p); p.style.transform = transform; }
/* the panels last moved as an edge panel. Moved to the centre since (the window widened across 900 px), how far they
   had slid means nothing there: `centre` lets go of it */
const edged = new WeakSet<HTMLElement>();
/* Where the panel is drawn, when its own animations run (or hold an exit's end) or a drag's last transform is left
   inline; those are stopped and cleared, so what comes next starts from there. Null: it is at rest. Re-opened while
   the exit still ran, the exit's held end (fill: 'both') used to apply again once the entrance let go, leaving the
   open panel offscreen, or transparent after reduced motion's fade; and a swipe's inline transform held it part way. */
function takeOver(p: HTMLElement, centre = false): Drawn | null {
  const own = [...(moving.get(p) ?? [])].filter((a) => a.playState !== 'idle');   /* idle: cancelled (by a drag too) */
  const slid = dragged.has(p) && !!p.style.transform, moved = centre && (slid || edged.has(p));
  dragged.delete(p);
  if (centre) edged.delete(p); else edged.add(p);
  if (!own.length && !slid) return null;
  const cs = getComputedStyle(p), o = parseFloat(cs.opacity);
  /* a transform none of them was moving (reduced motion only fades) is the app's */
  const at = { transform: !moved && (slid || own.some(moves)) ? cs.transform || 'none' : 'none', opacity: own.some(fades) && Number.isFinite(o) ? o : null };
  own.forEach((a) => a.cancel());
  moving.delete(p);
  if (slid) p.style.transform = '';
  return at;
}
const done = (a: Animation) => a.finished.then(() => undefined, () => undefined);
/* reduced motion, at the edge and in the centre: a fade in place. Leaving, it fades where it was caught */
const fadeIn = (p: HTMLElement, from: number) => done(track(p, play(p, [{ opacity: from }, { opacity: 1 }], { duration: timing.appear, fill: 'backwards' })));
function fadeOut(p: HTMLElement, at: Drawn | null, scrim: HTMLElement | null): Promise<void> {
  scrimOut(scrim, timing.leave, 'linear');
  const there = at && at.transform !== 'none' ? { transform: at.transform } : {};
  return done(track(p, play(p, [{ opacity: at?.opacity ?? 1, ...there }, { opacity: 0, ...there }], { duration: timing.leave, fill: 'both' })));
}
/** An edge panel's entrance: from `offscreen`, or re-opened mid-exit from where it is, the transform on `spring` (a
    panel caught part faded comes back to full on the way). Reduced motion: a fade in, from its opacity. */
export function enterEdge(p: HTMLElement, offscreen: string, spring: SpringName | SpringParams): Promise<void> {
  const at = takeOver(p), from = at ? at.opacity ?? 1 : 0;
  if (prefersReducedMotion(p)) return fadeIn(p, from);
  if (at && from < 1) track(p, play(p, [{ opacity: from }, { opacity: 1 }], { duration: timing.appear, fill: 'backwards' }));
  return done(track(p, animate(p, [{ transform: at ? at.transform : offscreen }, { transform: 'none' }], spring)));
}
/** A swipe's release, handed to the exit it asked for: the speed the panel was drawn moving at when it was let go
    (px/s on screen). Internal. */
export type SwipeRelease = { velocity: { x: number; y: number } };
/** The exit's timing after a swipe: `D` px left to go to the offscreen place, along the way out (signed: at or past
    it, D ≤ 0), the panel let go moving outward at `v` px/s, the ease-in otherwise taking `ms`. It stays an ease-in
    (exits do not spring), whose opening speed is the hand's: T = min(ms, D / v), and the curve's opening slope
    m = v·T/D, so it leaves at v and only speeds up from there (0 ≤ m ≤ 1; m = 1 is a straight line at v, for a flick
    faster than the ease-in would go). Within 1 px of the place or past it, it finishes there (duration 0). Moving
    inward, or not at all: null, the ordinary exit. */
export function swipeExit(D: number, v: number, ms: number): { duration: number; easing: string } | null {
  if (!(D > 1)) return { duration: 0, easing: 'linear' };
  if (!(v > 0) || !Number.isFinite(v)) return null;
  const T = Math.min(ms / 1000, D / v), m = Math.min(1, (v * T) / D);
  return { duration: T * 1000, easing: `cubic-bezier(0.4, ${+(0.4 * m).toFixed(5)}, 1, 1)` };
}
/* a transform's translation in px (what getComputedStyle gives: none, matrix() or matrix3d()) */
const shiftOf = (t: string) => { try { const m = new DOMMatrixReadOnly(t === 'none' || !t ? undefined : t); return { x: m.m41, y: m.m42 }; } catch { return { x: 0, y: 0 }; } };
/** An edge panel's exit to `offscreen`: a short ease-in from where it is (a release mid-drag, an entrance cut short),
    holding its end until the panel unmounts; caught part faded, it stays so. After a swipe (`swipe`, the release of
    the drag that asked for this close), the ease-in opens at the speed the panel was let go at (swipeExit), measured
    along the way out (rest → offscreen) to the offscreen place itself (its gutter and safe-area inset too); let go
    there or beyond, it is done there. Reduced motion: a fade out where it is (a swipe's release point too). */
export function exitEdge(p: HTMLElement, offscreen: string, ms: number, swipe?: SwipeRelease, scrim: HTMLElement | null = null): Promise<void> {
  const at = takeOver(p);
  if (prefersReducedMotion(p)) return fadeOut(p, at, scrim);
  const o = at?.opacity ?? null, held = o !== null && o < 1 ? { opacity: o } : {};
  const from = at ? at.transform : 'none';
  let t: { duration: number; easing: string } | null = null;
  if (swipe) {
    /* where offscreen is, in px from rest: set for a moment and read back (once per swipe); the way out is that
       direction, and what is left is measured along it, signed */
    const own = p.style.transform;
    p.style.transform = offscreen;
    const a = shiftOf(from), b = shiftOf(getComputedStyle(p).transform);
    p.style.transform = own;
    const len = Math.hypot(b.x, b.y);
    if (len > 0) {
      const ux = b.x / len, uy = b.y / len;
      t = swipeExit((b.x - a.x) * ux + (b.y - a.y) * uy, swipe.velocity.x * ux + swipe.velocity.y * uy, ms);
    }
  }
  scrimOut(scrim, t?.duration ?? ms, t?.easing ?? easing.exit);
  return done(track(p, play(p, [{ transform: from, ...held }, { transform: offscreen, ...held }], { duration: t?.duration ?? ms, easing: t?.easing ?? easing.exit, fill: 'both' })));
}
/** A panel in the centre (a Dialog, and on a wide screen a Sheet and an ActionSheet, #922): it grows in place from
    `small`, as far as the motion personality goes, and leaves to 0.96, both as motions of the panel's own (#929),
    so that one turned round part way goes on from where it is. Moved there from the edge part way (the window widened), it
    drops the slide, which would run back. Reduced motion: the edge panels' fades. */
export function enterCentre(p: HTMLElement, small = 0.94): Promise<void> {
  const at = takeOver(p, true), from = at ? at.opacity ?? 1 : 0;
  if (prefersReducedMotion(p)) return fadeIn(p, from);
  const reach = 0.45 + 0.55 * (motionFor(p).squash / 0.14);
  if (from < 1) track(p, play(p, [{ opacity: from }, { opacity: 1 }], { duration: 120 * (1 - from), easing: 'linear', fill: 'backwards' }));
  return done(track(p, animate(p, [{ transform: at ? at.transform : `scale(${(1 - (1 - small) * reach).toFixed(3)})` }, { transform: 'none' }], 'bouncy')));
}
export function exitCentre(p: HTMLElement, scrim: HTMLElement | null): Promise<void> {
  const at = takeOver(p, true);
  if (prefersReducedMotion(p)) return fadeOut(p, at, scrim);
  scrimOut(scrim, timing.fold, easing.fold);
  return done(track(p, play(p, [{ transform: at?.transform ?? 'none', opacity: at?.opacity ?? 1 }, { transform: 'scale(0.96)', opacity: 0 }], { duration: timing.fold, easing: easing.fold, fill: 'both' })));
}
/** From 900 px a Sheet and an ActionSheet are in the centre */
export const wideScreen = () => (typeof matchMedia === 'function' ? matchMedia('(min-width: 900px)') : null);
/** The exit of a panel at the edge on a narrow screen and in the centre of a wide one. The window taken across 900 px on
    the way out, its place changes at once, and it leaves as it does from there (`leave`, called again): the slide, from
    the centre, would end with part of it still on the screen. Gone when the last of them ends. */
export async function exitAcross(p: HTMLElement, out: Promise<void>, leave: () => Promise<void>): Promise<void> {
  const screen = wideScreen(), crossed = () => { if (p.isConnected) out = leave(); };
  screen?.addEventListener?.('change', crossed);
  for (let was; was !== out;) { was = out; await was; }
  screen?.removeEventListener?.('change', crossed);
}
/** The release of the swipe that asked an edge panel to close, for that close's exit only. `arm` it as the drag lets
    go, before onClose('swipe'), with where the drag began (its pointerdown's target). It is captured when the close
    commits (`open` turns false while it is pending), even a little later (a transition), and the exit `take`s it,
    once. Until then, anything else that could close the panel drops it: a `decline` (any other close request: a key,
    the scrim, a close button), or new input on the page (a press, a key, or a click, a programmatic one too, except
    the browser's own click that ends the drag: trusted, on where it began or what holds that, as a mouse released
    over the captured handle clicks there). An opening or a new drag `clear`s it, and it lapses 300 ms after the release (its listeners
    go then too): a panel that stood still longer has no speed of its own left to carry on with.
    Known limit: `open` turning false says nothing of why. An app that declines the swipe and then closes the panel
    itself within those 300 ms, with no input in between (a timer, a response), gets the seed. Internal. */
export function useSwipeRelease(open: boolean) {
  type Pending = { s: SwipeRelease; at: number; off: () => void };
  const pending = useRef<Pending | null>(null);
  const committed = useRef<SwipeRelease | null>(null);
  const api = useRef({
    arm(velocity: { x: number; y: number }, began?: Element | null, handle?: Element | null) {
      api.clear();
      const drop = (e?: Event) => {
        /* the click the browser sends at the end of a mouse drag lands where it began, or (pointer capture moved the
           release) on the handle holding that: the release itself, not a new press. Only a trusted one: a programmatic
           click() declines, wherever it lands (on the drag's own target too), as does a click anywhere else */
        if (e?.type === 'click' && e.isTrusted && began && e.target instanceof Node && containsDeep(e.target, began) && (!handle || containsDeep(handle, e.target))) return;
        if (pending.current === entry) { entry.off(); pending.current = null; }
      };
      const kinds = ['pointerdown', 'keydown', 'click'] as const;
      const lapse = setTimeout(() => drop(), 300);
      const entry: Pending = { s: { velocity }, at: performance.now(), off: () => { clearTimeout(lapse); kinds.forEach((k) => removeEventListener(k, drop, true)); } };
      kinds.forEach((k) => addEventListener(k, drop, true));
      pending.current = entry;
    },
    decline() { const p = pending.current; if (p) { p.off(); pending.current = null; } },
    clear() { api.decline(); committed.current = null; },
    take(): SwipeRelease | undefined { const s = committed.current; committed.current = null; return s ?? undefined; },
  }).current;
  useIsoLayoutEffect(() => {
    if (open) { api.clear(); return; }
    const p = pending.current;
    api.decline();
    committed.current = p && performance.now() - p.at <= 300 ? p.s : null;
  }, [open]);
  useEffect(() => () => api.clear(), []);
  return api;
}

/** A swipe that asked an edge panel to close (Sheet, Drawer), and the app's answer: `ask` calls the app, then has the
    panel render; if `open` is still true in that render, the app kept the panel open (a confirmation first, say) and
    `back` takes it to rest from where it was let go. Closed after all later, it leaves from where it is by then. Hidden
    meanwhile (Suspense, Activity), there is nothing to take back: it is shown again at rest. Internal. */
export function useSwipeAnswer(open: boolean) {
  const back = useRef<(() => void) | null>(null), shown = useRef(false), [, render] = useState(0);
  useIsoLayoutEffect(() => { shown.current = true; return () => { shown.current = false; back.current = null; }; }, []);
  useIsoLayoutEffect(() => {
    const f = back.current;
    back.current = null;
    if (open) f?.();
  });
  return useRef((request: () => void, f: () => void) => {
    /* after the request has returned (or thrown): not a render it commits on its way, before it has set `open` */
    try { request(); } finally { back.current = shown.current ? f : null; render((k) => k + 1); }
  }).current;
}

/** A modal panel's scroll area (Drawer, Sheet, Dialog; #242). Its stylesheet keeps the scrollbar's room
    (scrollbar-gutter: stable), so content that grows while the panel is open never rewraps, and gives that room back
    from the end padding by the gutter's width, which only the browser knows: this reads it (0 for an overlay
    scrollbar) and writes it on the scroller as --_bar, and marks a bar drawn at the inline start (data-sg-bar-start),
    so the padding is taken from the side the bar is on.
    A callback ref: it reads as the scroller is attached, in the commit that mounts the panel (before the panel's own
    layout effects: its opening animation; before the first paint), then again a frame after the scroller's content
    box changes (the zoom, forced colours drawing the system's wider bar, the panel resized), and writes only what
    changed: its own padding write changes that box, and the read after it finds the same width. Not while it has no
    box (a hidden panel): the last width stays until it is shown again. A bar the browser keeps on one physical side
    (no engine does in horizontal writing; the check is a safety net) is found again on the next resize after a
    change of direction.
    Where the browser has no scrollbar-gutter (Safari before 18.2) a classic bar still comes and goes with the
    overflow: the read after it gives its width back from the padding, so the text is narrower for a frame (and stays
    narrower by what the 4 px floor keeps: 3 px in a Sheet with an 11 px bar).
    It also hands back reveal(el), which the panel calls each time its focus trap places the focus: each opening (a
    reopening during the exit included: the same scroller, perhaps scrolled away) and a reveal after being hidden,
    when the trap moved the focus (trap.first, trap.resume()'s element). The trap focuses without scrolling, and the
    rim ends the scroller above the panel's bottom padding, so that control can be cut. A reader's scroll is never
    undone: once the scroller is somewhere other than where its opening (or its last reveal) left it, only the next
    opening reveals again, and a reveal waiting for its microtask is dropped if the scroller moved meanwhile. By
    position, not scroll events, which come later and may be missed while the panel is hidden. */
export function usePanelScroll(): { ref: (n: HTMLElement | null) => void; reveal: (el: Element | null, opening?: boolean) => void } {
  const off = useRef<(() => void) | null>(null), node = useRef<HTMLElement | null>(null);
  const ref = useCallback((n: HTMLElement | null) => {
    off.current?.(); off.current = n ? watchPanelScroll(n) : null; node.current = n;
  }, []);
  const reveal = useCallback((el: Element | null, opening = false) => { if (node.current) revealFocus(node.current, el, opening); }, []);
  return { ref, reveal };
}

/** where the focus starts in a date panel */
export const DATE_STOP = '.sg-day[tabindex="0"], .sg-calendar__cell[tabindex="0"], .sg-wheel__scroller';
/** the focus as a date panel opens: on the day, the chosen month or year in a grid, or the first wheel, whatever its
    calendar opened on; the page stays where it is, and a panel lower than what it holds scrolls the focused control into sight (#610
    R-124) */
export function focusDate(panel: HTMLElement): void {
  const el = panel.querySelector<HTMLElement>(DATE_STOP);
  (el ?? panel).focus({ preventScroll: true });
  const sc = el?.closest<HTMLElement>('.sg-datetimepicker-panel__parts, .sg-datetimepicker-panel__tabs, [data-sg-content]');
  if (sc && sc.scrollHeight > sc.clientHeight + 1) revealFocus(sc, el!, true);
}

/** The control the focus trap just focused (without scrolling; null: none), brought whole into view by `n` alone, with room
    for its ring (4 px: its width and offset) when it shows one or has to be moved anyway. Once the commit that opened the panel is over (a microtask:
    the app's own layout effects have run), and only if that control still has the focus: an app that moved it
    elsewhere keeps its choice. Not a control inside a scroll area of its own between it and `n` (one with a scroll
    range: the app's); a clipping box with nothing to scroll (a card) is no reason to stop. Instant, whatever
    scroll-behavior an app gives the scroller, so it lands before the first paint. */
export function revealFocus(n: HTMLElement, el: Element | null, opening = false): void {
  /* where the opening (or the last reveal) left the scroller: kept per scroller, across a ref taken off and put back */
  let st = left.get(n);
  if (opening || !st) { st = { at: n.scrollTop }; left.set(n, st); }
  else if (Math.abs(n.scrollTop - st.at) >= 1) return;   /* scrolled since: the reader's place stays */
  const t = el as HTMLElement | null;
  if (!t || t === n || !containsDeep(n, t)) return;
  const at = n.scrollTop, mark = st;
  queueMicrotask(() => {
    /* a newer opening of the same scroller (StrictMode's replay, a quick reopen) owns its baseline: an older queued
       reveal leaves it alone */
    if (left.get(n) !== mark) return;
    if (!isFocused(t) || !n.isConnected || !containsDeep(n, t) || n.scrollTop !== at) return;
    for (let e = composedParent(t); e && e !== n; e = composedParent(e)) {
      const o = getComputedStyle(e).overflowY;
      if ((o === 'auto' || o === 'scroll' || o === 'hidden') && e.scrollHeight > e.clientHeight) return;
    }
    let shown = false;
    try { shown = t.matches(':focus-visible'); } catch { /* a browser without :focus-visible */ }
    /* layout pixels: the panel may be scaled as it opens */
    const s = n.getBoundingClientRect(), r = t.getBoundingClientRect(), k = s.height / n.offsetHeight || 1;
    const top = (r.top - s.top) / k - n.clientTop, bottom = (r.bottom - s.top) / k - n.clientTop;
    const by = (ring: number) => (bottom + ring > n.clientHeight && top - ring > 0 ? Math.min(bottom + ring - n.clientHeight, top - ring) : top - ring < 0 ? top - ring : 0);
    /* the scrolls that keep the control itself whole: from lo (its bottom at the edge) to hi (its top at the edge) */
    const lo = bottom - n.clientHeight, hi = top;
    /* the ring's room too when it shows, or when the control is cut and has to be moved anyway: a ring shown later
       (Tab back to it) then fits, since a browser leaves a control it sees whole where it is (Firefox does, whatever
       the scroll-padding). Never at the cost of the control itself: within lo..hi; one taller than the scroller is
       shown from its top */
    const d = lo > hi ? by(0) : !shown && lo <= 0 && hi >= 0 ? 0 : Math.min(Math.max(by(4), lo), hi);
    if (!d) return;
    if (typeof n.scrollTo === 'function') n.scrollTo({ top: n.scrollTop + d, behavior: 'instant' });
    else n.scrollTop += d;
    mark.at = n.scrollTop;
  });
}

const left = new WeakMap<HTMLElement, { at: number }>();
const visibleFocus = (e: Element) => { try { return e.matches(':focus-visible'); } catch { return true; } };
/* what a focus can mean to come back to: a control, an editing area, a widget or composite widget by its role; not a
   plain container (a page's <main tabindex=-1>, a section, a list, a group), which Safari focuses when a button inside
   it is clicked. The role is the first token of `role` ARIA knows (a fallback list: role="group toolbar" is a group) */
const CONTROL = 'button, a[href], input, select, textarea, summary, [contenteditable]:not([contenteditable="false"])';
const WIDGET_ROLES = new Set(['button', 'link', 'checkbox', 'radio', 'switch', 'tab', 'menuitem', 'menuitemcheckbox',
  'menuitemradio', 'option', 'textbox', 'searchbox', 'combobox', 'slider', 'spinbutton', 'scrollbar', 'gridcell',
  'columnheader', 'rowheader', 'row', 'treeitem', 'listbox', 'grid', 'treegrid', 'tree', 'menu', 'menubar', 'tablist',
  'radiogroup', 'toolbar']);
const OTHER_ROLES = new Set(['alert', 'alertdialog', 'application', 'article', 'banner', 'blockquote', 'caption', 'cell',
  'code', 'complementary', 'contentinfo', 'definition', 'deletion', 'dialog', 'directory', 'document', 'emphasis', 'feed',
  'figure', 'form', 'generic', 'group', 'heading', 'img', 'insertion', 'list', 'listitem', 'log', 'main', 'marquee', 'math',
  'meter', 'navigation', 'none', 'note', 'paragraph', 'presentation', 'progressbar', 'region', 'rowgroup', 'search',
  'separator', 'status', 'strong', 'subscript', 'superscript', 'table', 'tabpanel', 'term', 'time', 'timer', 'tooltip']);
const isWidget = (e: Element) => {
  if (e.matches(CONTROL)) return true;
  const role = (e.getAttribute('role') ?? '').trim().toLowerCase().split(/\s+/).find((r) => WIDGET_ROLES.has(r) || OTHER_ROLES.has(r));
  if (role) return WIDGET_ROLES.has(role) || (role === 'separator' && e.hasAttribute('tabindex'));   /* a splitter */
  /* a grid's cells and rows need no role of their own */
  return e.matches('td, th, tr') && !!e.closest('[role~="grid" i], [role~="treegrid" i]');
};

/** usePanelScroll's work on one scroller; returns what undoes it */
export function watchPanelScroll(n: HTMLElement): () => void {
  let bar = -1, atStart = false, raf = 0;
  const read = () => {
    raf = 0;
    if (!n.offsetWidth) return;
    const cs = getComputedStyle(n), bl = parseFloat(cs.borderLeftWidth) || 0;
    const w = Math.max(0, n.offsetWidth - n.clientWidth - bl - (parseFloat(cs.borderRightWidth) || 0));
    /* clientLeft counts a gutter drawn on the left, even one with nothing to scroll yet; the inline end is the left
       in right-to-left, where Chromium, Firefox and WebKit draw it: a bar elsewhere is at the inline start */
    const s = w > 0 && (n.clientLeft - bl > 0.5) !== (cs.direction === 'rtl');
    if (w !== bar) { bar = w; n.style.setProperty('--_bar', `${w}px`); }
    if (s !== atStart) { atStart = s; n.toggleAttribute('data-sg-bar-start', s); }
  };
  read();
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { if (!raf) raf = requestAnimationFrame(read); });
  ro?.observe(n);
  return () => {
    cancelAnimationFrame(raf); ro?.disconnect();
    n.style.removeProperty('--_bar'); n.removeAttribute('data-sg-bar-start');
  };
}

/** Shared lifecycle: mount → enter animation → (open) → exit animation → unmount. Hidden while open (Suspense,
    Activity), the overlay is paused through `release` and resumed when shown, if it is still open: it is the same
    opening, so enter does not run again (no second layer, no entrance nothing the hand did asked for). */
/* The way back of each panel that gives the focus back, as it was taken down or hidden (#307): the element in it
   that had the focus then (null if none did), where it would give the focus back, and the element it went back to
   otherwise (`was`: its element anchor, else what had the focus as it opened), followed when that has left too, as
   `to` then finds nowhere. A menu whose item both unmounts
   it and mounts an overlay with an `autoFocus` field gives its button the focus back only in its passive cleanup,
   after the field holds it, so the overlay saw the focus on <body> or on the item about to go. The panel's layout
   cleanup runs in that commit while its DOM is attached, so it leaves its way back here. The overlay reads it as its
   trap begins (its layout effect, after every removal of the commit), and only from a panel that has left the page:
   one hidden by Suspense or Activity is still in it. Let go by the panel's own release, or when it is shown again */
type WayBack = { el: Element | null; to: () => Element | null; was: Element | null; at: number };
const leaving = new Map<HTMLElement, WayBack>();
/* the steps of the Tab being pressed now, each a panel, where it went from and which way (see useAnchoredPanel's tab) */
const tabbing: { p: HTMLElement; from: HTMLElement; back: boolean }[] = [];
/* what has the focus, or the control pressed a moment ago when nothing has it (<body>) or a container holding that
   control has it: Safari leaves a clicked button unfocused (#439), as trapFocus's own opener reads it. `pressed`: the
   control is that press */
const focusedOrPressed = (): { el: Element | null; pressed: boolean } => {
  const a = deepActive(), p = pressedNow();
  if (p && (!a || a === document.body || (p !== a && containsDeep(a, p)))) return { el: p, pressed: true };
  return { el: a, pressed: false };
};
/* A record counts only in the commit that left it. A panel taken down while shown leaves it in that commit, and it
   cannot outlive it: React runs a commit's passive effects (the panel's release) before it renders the next. One
   hidden by Suspense or Activity leaves it as it is hidden, and keeps it (no release runs while hidden); taken down in a
   later commit, it runs no layout cleanup, and its release comes after the overlay's enter. Two marks tell that record
   from this commit's: the task it was left in (`at`, a count a microtask moves on; React commits synchronously), and
   display: none on what holds the panel, which React sets on a hidden tree's portals after the layout cleanup (from
   React 19.3, also below a hidden element; before that, only on a portal at the top of the hidden tree). Left
   undecided: two commits in one task (flushSync twice) on React before 19.3, the menu below an element inside the
   hidden tree; an overlay opened in the second then gives the focus back to that menu's button, still in the page */
let tick = 0, ticking = false;
const stamp = () => { if (!ticking) { ticking = true; queueMicrotask(() => { tick++; ticking = false; }); } return tick; };
const hiddenOnWay = (p: HTMLElement) => { for (let e: HTMLElement | null = p; e; e = e.parentElement) if (e.style.display === 'none') return true; return false; };
/* what had the focus, as an overlay saw it while opening, made into where the focus goes back once it closes: itself
   while it is still in the page; else the way back of the panel that held it, or, seen on <body>, of the panel that
   last held the focus as it left; followed on while that leads into another panel that has left (a menu opened
   from a popover's button, both gone) */
function wayBack(f: Element | null | undefined): Element | null | undefined {
  const seen = new Set<WayBack>();
  while (!f || f === document.body || !f.isConnected) {
    const at = f && f !== document.body ? f : null;
    let hit: WayBack | undefined;
    for (const [p, w] of leaving) {
      if (p.isConnected || seen.has(w) || w.at !== tick || hiddenOnWay(p)) continue;
      if (at ? w.el === at || containsDeep(p, at) : w.el) hit = w;
    }
    if (!hit) break;
    seen.add(hit);
    const to = hit.to();
    f = to ?? (hit.was && !hit.was.isConnected ? hit.was : f);
  }
  return f;
}

export function useOverlayLifecycle(open: boolean, enter: (from: Element | null | undefined) => Promise<void> | void, exit: () => Promise<void>, release?: { hide(): void; show(): void; run?(quiet?: boolean): void; kept?(): boolean; leaving?(on: boolean): void; retire?(on: boolean): void }) {
  const { mounted, closing, done } = usePresence(open);
  /* 'idle' → 'open' → 'exiting' → idle. Re-opened while exiting (e.g. a click on another anchor closes and
     re-opens in two events): the exit is abandoned and enter runs again, so the overlay never gets stuck. */
  const phase = useRef<'idle' | 'open' | 'exiting'>('idle');
  /* open, as committed (#521): read in effects, never in a cleanup */
  const wanted = useLatest(open);
  /* what had the focus before the overlay opened, for its focus trap to give it back to when a control in the overlay
     has taken it by then (an `autoFocus` field, focused in the commit that mounts it, before enter runs, #291). Read
     in each commit from the one that opens it until enter runs, in an insertion effect: before the layout work of that
     commit, so before such a field is focused, in whichever commit its contents mount (this one when open from the
     start; the next when opened later, see usePresence; once hydrated, or once an Activity hidden meanwhile shows it).
     Re-opened during its exit, only in the commit that re-opens it: its contents are still there, and one that mounts
     then may take the focus before the next. Let go once closed. undefined where it was not read */
  const from = useRef<Element | null | undefined>(undefined);
  const wasOpen = useRef(false);
  /* closed while its effects were taken down (an Activity hiding it): that opening is over, and is let go when shown
     again; opened again meanwhile, that is a new opening, from where the focus is now */
  const stale = useRef(false);
  /* `from` is a control pressed (Safari, #439) rather than one that had the focus */
  const fromPress = useRef(false);
  /* the press it opened after (#806) */
  const own = useRef(0);
  useInsertionEffect(() => {
    const opening = open && !wasOpen.current, shutting = !open && wasOpen.current;
    wasOpen.current = open;
    if (opening) own.current = pressBefore();
    /* inert while it leaves (#369), read from where it stands in each commit, hidden ones too (Activity runs insertion
       effects as it hides and shows). Opened: not inert from this commit on, before its contents' own layout work (an
       autoFocus field, a child's layout effect focusing) and enter's first focus, whether its exit is still under way
       or ended while it was hidden. Closed again while its exit is still under way (opened and closed while hidden,
       the exit kept): inert again, as that exit set it; its trap was let go as the exit began */
    if (opening) release?.leaving?.(false);
    else if (!open && phase.current === 'exiting') release?.leaving?.(true);
    if (!open && hidden.current && phase.current === 'open') { stale.current = true; phase.current = 'idle'; release?.retire?.(true); }
    /* (closed again while still hidden, after opening again meanwhile: closed once more) */
    else if (shutting && hidden.current && stale.current) release?.retire?.(true);
    else if (opening && stale.current) release?.retire?.(false);
    if (!open) { from.current = undefined; fromPress.current = false; pinned.current = false; }
    /* opened while its effects are down (hidden, or mounted hidden): where the focus was then, unless it is on a
       control when shown (where the reader is as it appears, #291); not <body>, in the commit showing it or the one
       after, which mounts its contents, until it enters */
    else if (pinned.current && !opening && phase.current === 'idle') {
      /* the latest commit's read: the one showing it, or the one after (a control focused in a hidden commit and
         let go since is not where the reader is) */
      const a = deepActive();
      shownFrom.current = a && a !== document.body ? a : null;
      return;
    }
    /* opened again while hidden, nothing focused (Safari leaves a clicked button unfocused): the control pressed a
       moment ago, read now, as its trap begins only when it is shown, perhaps once that press has gone stale (#439).
       Not on a first mount, visible or hidden, where a press may have been for something else */
    else if (!up.current && phase.current === 'idle') {
      /* the press only in the commit that opens it: one in a later commit was for something else */
      const r = hidden.current && opening ? focusedOrPressed() : { el: deepActive(), pressed: false };
      /* in a later commit of this opening (its exit ended meanwhile), nothing focused now, or the container around the
         control pressed to open it: what it read as it opened */
      const f0 = from.current;
      const keep = !opening && f0 instanceof Element && (!r.el || r.el === document.body || (fromPress.current && r.el !== f0 && containsDeep(r.el, f0)));
      if (!keep) { from.current = r.el; fromPress.current = r.pressed; }
      pinned.current = true; shownFrom.current = null; return;
    }
    /* (opened again during its exit, while hidden: the press too, as above) */
    else if (phase.current === 'idle' || (phase.current === 'exiting' && opening)) {
      const r = hidden.current && opening ? focusedOrPressed() : { el: deepActive(), pressed: false };
      from.current = r.el; fromPress.current = r.pressed;
    }
  });
  /* hidden: its layout effects taken down (Suspense, Activity). up: set up (false before they first run too) */
  const hidden = useRef(false), up = useRef(false), pinned = useRef(false), shownFrom = useRef<Element | null>(null);
  /* the scroll lock held for the exit animation, given back if the overlay is hidden before that ends */
  const held = useRef<() => void>(() => {});
  /* hidden (or unmounting): paused; shown again while still open: resumed. A layout effect, which Suspense and
     Activity both take down and set up again (Activity its passive ones too: see useRelease) */
  useIsoLayoutEffect(() => {
    if (stale.current) {
      stale.current = false;
      /* that opening let go; opened again meanwhile, without giving the focus back (to the first opening's opener):
         the new opening goes back to its own */
      closeHidden(() => release?.run?.(wanted.current), wanted.current);
    }
    up.current = true;
    if (hidden.current) { hidden.current = false; if (wanted.current && phase.current === 'open') release?.show(); }
    return () => { up.current = false; hidden.current = true; release?.hide(); held.current(); };
  }, []);
  /* unmounted: start over, so a remount that is open runs enter again. Not while the panel is still in the document
     (an Activity hiding it, which takes passive effects down too, or StrictMode's simulated remount): the opening is
     kept, paused, and shown again it resumes rather than entering again (#104) */
  useEffect(() => () => { if (!release?.kept?.()) phase.current = 'idle'; }, []);
  useIsoLayoutEffect(() => {
    /* resolved once for the opening. Only while it is open: closed while hidden, it is shown again still mounted, and
       not yet closing until its presence catches up */
    if (mounted && !closing && wanted.current && phase.current !== 'open') {
      phase.current = 'open';
      /* not when the focus is on nothing now: React may show it again without rendering it (the same element), and
         that read is then a hidden commit's */
      const now = deepActive();
      /* nor a container that holds the control pressed to open it: where Safari left the focus as that was pressed */
      const f0 = from.current, s0 = shownFrom.current;
      if (pinned.current && s0 && now && now !== document.body && !(fromPress.current && f0 && f0 !== s0 && containsDeep(s0, f0))) { from.current = s0; fromPress.current = false; }
      pinned.current = false; shownFrom.current = null;
      const read = from.current;
      from.current = wayBack(from.current);
      release?.leaving?.(false);
      /* opened from a press read while hidden: that press stands again while it enters, as its trap reads it (it may
         have gone stale while hidden, or another may have come since) */
      if (fromPress.current && from.current === read && read instanceof Element && read.isConnected && typeof (read as HTMLElement).focus === 'function') withPress(read as HTMLElement, () => enter(read));
      else enter(from.current);
    }
  }, [mounted, closing]);
  /* the exit under way: kept while an Activity hides it (its passive effects taken down with the panel still there),
     so shown again it is not played again, and one that ended meanwhile ends the closing */
  type Exit = { alive: boolean; ended: boolean; on: boolean; hold: () => void };
  const leavingNow = useRef<Exit | null>(null);
  useEffect(() => {
    if (!closing) {
      /* opened again: that exit is abandoned */
      const r = leavingNow.current;
      if (r) { r.alive = false; r.hold(); leavingNow.current = null; }
      return;
    }
    let r = leavingNow.current;
    /* opened again meanwhile (while hidden): its presence turns round in this commit; nothing ends */
    if (r?.ended) { leavingNow.current = null; if (!wanted.current) done(); return; }
    if (!r) {
      /* never entered (closed while hidden, before it was first shown, or that opening let go as it was shown again):
         it ends without an exit, which would answer no action of the reader's */
      if (phase.current === 'idle') { if (!wanted.current) done(); return; }
      phase.current = 'exiting';
      /* the page stays locked until the exit animation is over (no sideways jump when the scrollbar returns) */
      const hold = holdScrollLock();
      held.current = hold;
      const e: Exit = r = leavingNow.current = { alive: true, ended: false, on: true, hold };
      const going = exit();
      /* after exit's release: its trap has given the focus back where it could. Where it could not (the opener gone),
         the focus left in the panel goes to the page as it turns inert, as it would once the panel had gone */
      release?.leaving?.(true);
      going.then(() => {
        if (e.alive && phase.current === 'exiting') {
          phase.current = 'idle';
          if (e.on) { leavingNow.current = null; done(); } else e.ended = true;
        }
        requestAnimationFrame(() => hold());   /* once the panel has left the screen */
      });
    }
    const cur = r;
    cur.on = true;
    return () => {
      cur.on = false;
      if (release?.kept?.()) return;
      cur.alive = false; cur.hold();
      if (leavingNow.current === cur) leavingNow.current = null;
    };
  }, [closing]);
  /* whether an event on the scrim or outside the panel is no press to dismiss it: it falls in the same place as the press
     the panel opened after, soon after it (that press's own click, which a touch may send late; the second press of a
     double click or a double tap), so it was aimed at what was there before the panel (#806) */
  const stray = useCallback((e: MouseEvent) => samePlace(e, own.current), []);
  /* on mousedown: such a press leaves the focus in the panel too (on a field focused as it opened, a menu's item) */
  const keep = useCallback((e: MouseEvent) => { if (stray(e)) e.preventDefault(); }, []);
  return { mounted, closing, stray, keep };
}

/** what an anchored panel (Menu, Popover) opens next to: an element, which it follows, or a box in viewport
    coordinates (a point, for a menu opened where the pointer was). Null or undefined is none: a panel opened with none
    is placed against a zero-size point at the centre of the view, with its usual placement and offset (a
    'bottom-start' menu opens just below the centre); an open panel whose anchor becomes none keeps the one it had */
export type Anchor = HTMLElement | DOMRect | null | undefined;
/* an element anchor's box without its own scale, about the centre of the one on screen: a pressable anchor shrinks
   about its centre while pressed, and an iOS tap opens the panel while it still is, so its drawn box would place the
   panel a few pixels in and, once let go, every later measure would see the anchor move by as much */
const boxOf = (el: HTMLElement) => {
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  /* its own scale only (from `transform` and `scale`); what its ancestors do to it is part of where it is */
  const m = /^matrix\(([^,]+),\s*([^,]+),\s*([^,]+),\s*([^,]+)/.exec(cs.transform ?? '');
  const sc = (cs.scale ?? 'none') === 'none' ? [1, 1] : cs.scale.split(' ').map(Number);
  const sx = (m ? Math.hypot(+m[1], +m[2]) : 1) * sc[0], sy = (m ? Math.hypot(+m[3], +m[4]) : 1) * (sc[1] ?? sc[0]);
  if (!sx || !sy || (Math.abs(sx - 1) < 1e-3 && Math.abs(sy - 1) < 1e-3)) return r;
  const w = r.width / sx, h = r.height / sy;
  return new DOMRect(r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h);
};
/* no anchor: the middle of what the reader sees */
const midView = () => {
  const v = viewRect();
  return new DOMRect((v.left + v.right) / 2, (v.top + v.bottom) / 2, 0, 0);
};
const rectOf = (a: Anchor) => (a instanceof HTMLElement ? boxOf(a) : a ?? midView());
const sameView = (a: ReturnType<typeof viewRect>, b: ReturnType<typeof viewRect>) => Math.abs(a.left - b.left) < 0.5
  && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.right - b.right) < 0.5 && Math.abs(a.bottom - b.bottom) < 0.5;
/* a box `len` long starting at `v`, moved into [lo + pad, hi - pad]; longer than that, its start edge is kept inside
   (its high edge for a right-to-left start), as place() does */
const fitIn = (v: number, len: number, lo: number, hi: number, pad: number, fromHigh = false) => (fromHigh
  ? Math.max(Math.min(v, hi - pad - len), Math.min(lo + pad, hi - pad - len))
  : Math.min(Math.max(lo + pad, v), Math.max(lo + pad, hi - pad - len)));
const sameRect = (a: DOMRect, b: DOMRect) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/* Anchored panels shown again (#79) are placed again outermost first. React shows the innermost first, and a panel
   whose anchor lies inside another anchored panel must be measured after that one has moved. Each open panel's
   element maps to its anchor element, so a panel's depth is how many panels its anchor sits in, link by link. */
const anchorOf = new WeakMap<HTMLElement, HTMLElement | null>();
/* the open anchored panels, so a virtual list can keep the rows they point at mounted (MessageList) */
const openPanels = new Set<HTMLElement>();
/* where each open panel recorded the focus as it opened, and whether that focus was a keyboard's (:focus-visible,
   read while it held the focus: a panel that inherits the element inherits this with it) */
const recorded = new WeakMap<HTMLElement, { el: Element | null; keyed: boolean }>();
/** whether an open anchored panel (a menu, a popover, a select's list…) points at an element inside `root`: a row
    holding one stays mounted while it is open, or the panel would close as its anchor left the document */
export function anchorsPanelIn(root: Element): boolean {
  for (const p of openPanels) { const a = anchorOf.get(p); if (a && containsDeep(root, a)) return true; }
  return false;
}
const depthOf = (a: HTMLElement | null) => {
  let d = 0;
  for (let n = a; n && d < 32; d++) {   /* 32: a guard against a cycle, far past any real nesting */
    let q: Element | null = n;
    while (q && !anchorOf.has(q as HTMLElement)) q = composedParent(q);
    if (!q) break;
    n = anchorOf.get(q as HTMLElement) ?? null;
  }
  return d;
};
/* Runs each, outermost first; one that throws (an app's onClose) stops none of the others, and every error is
   reported, each on its own, once they have all run */
const inOrder = (list: { depth: number; run: () => void }[]) => {
  const errors: unknown[] = [];
  for (const r of list.sort((x, y) => x.depth - y.depth)) {
    try { r.run(); } catch (e) { errors.push(e); }
  }
  for (const e of errors) queueMicrotask(() => { throw e; });
};
const replacing: { depth: number; run: () => void }[] = [];
const replaceOnReveal = (a: HTMLElement | null, run: () => void) => {
  if (!replacing.length) queueMicrotask(() => inOrder(replacing.splice(0)));
  replacing.push({ depth: depthOf(a), run });
};
/* Placing the open panels when the view changes (a window resize, or a change of the visual viewport's size), and
   what they write in the frame after a scroll.
   - Each change of the view is a new generation (`gen`). A panel whose last placement is older is stale and is
     placed again, outermost first: a panel whose anchor sits in another one is measured after that one moved.
   - A panel that begins to follow while a change waits to be placed (an onClose that opened a menu, in the event or
     in the frame) is provisional: it measured its anchor before the panels around it moved, so it is stale too, and
     is placed with the placement it asked for, not the side its provisional measure chose.
   - `settle()` places the stale panels round after round until none are left (a bounded amount of work per
     settling). A settling asked for while one runs (a resize an onClose sent) only adds stale panels: the running
     one places them.
   - A window resize settles at once; a change of the visual viewport, in the next frame, together with the scroll
     writes waiting for it (`framed`), all outermost first. A closed panel's entries are dropped (a hidden tab draws
     no frame). */
type Follower = { anchor: HTMLElement | null; placed: number; full: boolean; due: boolean; place: () => void; redo: () => void };
const followers = new Map<object, Follower>();
let gen = 0, settled = 0, settling = false, frameId = 0;
type Framed = { depth: number; run: () => void; owner: object };
let framed: Framed[] = [];
const stale = (f: Follower) => f.placed < gen;
function settle(extra: Framed[] = []) {
  if (settling) return;
  /* no change waiting (the common case, a scroll's frame): only the scroll writes, with no scan of the panels */
  if (gen === settled) { inOrder(extra); return; }
  settling = true;
  let left = false;
  try {
    let budget = 256, first = true;   /* placements per settling */
    while (budget > 0) {
      /* a change during the round (a resize an onClose sent) ends it: what is left of it, and what the change made
         stale, are placed in a new round, outermost first again */
      const round = gen;
      const list: { depth: number; run: () => void }[] = [...followers].filter(([, f]) => stale(f)).map(([o, f]) => ({
        depth: depthOf(f.anchor),
        run: () => {
          if (gen !== round || budget <= 0 || followers.get(o) !== f || !stale(f)) return;
          budget--; f.placed = gen; f.place();
        },
      }));
      if (first) { list.push(...extra); first = false; }
      if (!list.length) break;
      inOrder(list);
    }
    left = [...followers.values()].some(stale);
  } finally {
    settling = false;
    /* out of budget with panels still stale: the change stays pending, and the next frame goes on */
    if (left) toFrame(); else settled = gen;
  }
}
const toFrame = () => {
  if (!frameId) frameId = requestAnimationFrame(() => { frameId = 0; settle(framed.splice(0)); });
};
const inFrame = (owner: object, a: HTMLElement | null, run: () => void) => {
  framed.push({ depth: depthOf(a), run, owner });
  toFrame();
};
const dropFrames = (owner: object) => {
  framed = framed.filter((r) => r.owner !== owner);
  if (!framed.length && frameId && settled === gen) { cancelAnimationFrame(frameId); frameId = 0; }
};
/* An anchor whose own size changed: its panel `self` (the one rooted at `root`) is placed again in full in the next
   frame, and so are the panels opened from inside it, link by link, which may move with it; outermost first. No
   other panel is: nothing about them changed (a full placement could flip one an inner scroll had carried) */
const placeTree = (root: HTMLElement, self: object) => {
  const tree = new Set<HTMLElement>([root]), within = (a: HTMLElement | null) => !!a && [...tree].some((t) => containsDeep(t, a));
  for (let grew = true; grew;) {
    grew = false;
    for (const q of openPanels) if (!tree.has(q) && within(anchorOf.get(q) ?? null)) { tree.add(q); grew = true; }
  }
  /* each run only while its panel is still open */
  for (const [o, f] of followers) if (!f.due && (o === self || within(f.anchor))) {
    f.due = true;   /* once a frame, however many ask */
    inFrame(o, f.anchor, () => { f.due = false; if (followers.get(o) === f) f.redo(); });
  }
};
/* A visual viewport event, classified once for every panel, before any of them can run an onClose: a change of its
   size on the screen past 1 px since the last one taken (small steps add up) is a change of the view; anything else
   (a pan, a pinch zoom) is followed as a scroll */
const vvState = { w: 0, h: 0, iw: 0, ih: 0, vh: 0, gutter: 0, event: null as Event | null, resized: false };
const gutterOf = () => innerWidth - (document.documentElement.clientWidth || innerWidth);
const classify = (e: Event) => {
  const v = window.visualViewport!;
  if (e !== vvState.event) {
    const w = v.width * v.scale, h = v.height * v.scale, g = gutterOf();
    vvState.event = e;
    /* a classic scrollbar coming or going (a menu that locks the page's scroll) is not a change of the room: not
       zoomed, the window and the view's height as they were, and the width changed by just the scrollbar's */
    const scrollbar = Math.abs(v.scale - 1) < 1e-3 && innerWidth === vvState.iw && innerHeight === vvState.ih
      && Math.abs(v.height - vvState.vh) <= 0.5 && Math.abs(w - vvState.w + (g - vvState.gutter)) <= 1;
    vvState.resized = !scrollbar && (Math.abs(w - vvState.w) > 1 || Math.abs(h - vvState.h) > 1);
    if (vvState.resized) { vvState.w = w; vvState.h = h; } else if (scrollbar) vvState.w = w;
    Object.assign(vvState, { iw: innerWidth, ih: innerHeight, vh: v.height, gutter: g });
  }
  return vvState;
};
/* the baseline, taken when the first panel opens */
const sampleView = () => {
  const v = window.visualViewport;
  if (!v || followers.size) return;
  Object.assign(vvState, {
    w: v.width * v.scale, h: v.height * v.scale, iw: innerWidth, ih: innerHeight, vh: v.height, gutter: gutterOf(),
  });
};
/* the view changed: every panel is stale; `full`, placed afresh even in the same view (a window resize) */
let counted: Event | null = null;
const viewChanged = (e: Event | null, full: boolean) => {
  if (e && e === counted) return;   /* one change, however many panels heard it */
  counted = e; gen++;
  if (full) for (const f of followers.values()) f.full = true;
};
const onWindowResize = (e: Event) => { viewChanged(e, true); settle(); };
/* registers an open panel's placing; it is provisional while a change waits to be placed */
const onFollow = (owner: object, anchor: HTMLElement | null, place: () => void, redo: () => void) => {
  sampleView();
  if (!followers.size) addEventListener('resize', onWindowResize);
  const f: Follower = { anchor, placed: gen > settled ? -1 : gen, full: false, due: false, place, redo };
  followers.set(owner, f);
  const off = () => { if (followers.delete(owner) && !followers.size) removeEventListener('resize', onWindowResize); };
  return { f, off };
};

/** Anchored floating panel shared by Menu, Popover, Select and DatePicker.
    focusFirst: move focus into the panel (and give it back on close); null keeps focus where it is (a combobox).
    matchWidth: the panel is at least as wide as the anchor (selects).
    lockScroll: the page does not scroll while it is open (a context menu over its scrim).
    tab: Tab leaves the panel as if from its anchor — 'close': any Tab (a menu); 'edge': Tab past its last stop or
    Shift+Tab before its first (a popover). It closes ('backdrop'), focus goes back to the anchor and moves on from
    there, inside the anchor's focus trap or panel when it is in one (the panel's portal is outside them both), else
    by the browser's own Tab; Shift+Tab from a popover's first stop lands on the anchor. With 'edge', Tab between its
    own stops is moved by the panel too (a date or time picker's, a popover's), so Safari's Tab does not skip its
    buttons out of it.
    Scrolling never closes a panel: it stays glued to its anchor and moves with it, like part of the page —
    out of the window and back again. */
/** A panel's onKeyDown for its layer's own Tab (useAnchored's `tab`), for a panel that is not a menu or a popover (a
    date or time picker's; Menu and Popover keep their own copy in overlays.tsx): Tab from inside goes to it. Not a Tab
    the content already took (a text area that indents), nor one from a list opened inside it. */
export function onPanelTab(e: ReactKeyboardEvent<HTMLElement>) {
  if (e.key !== 'Tab' || e.defaultPrevented || !containsDeep(e.currentTarget, e.target as Node)) return;
  if (tabFrom(deepActive() as HTMLElement, e.shiftKey)) e.preventDefault();
}

/** Where a panel anchored to a bare DOMRect (a context menu at a point) takes its writing direction from: the element
    that opened it. Internal; an element anchor is its own source. */
export const AnchorSource = /* @__PURE__ */ createContext<(() => Element | null) | null>(null);

export function useAnchored(open: boolean, anchor: Anchor, placement: Placement, onClose: (r: CloseReason) => void, focusFirst: ((p: HTMLElement) => void) | null, opts: { matchWidth?: boolean; lockScroll?: boolean; tab?: 'close' | 'edge' } = {}) {
  const panel = useRef<HTMLDivElement>(null);
  const source = useContext(AnchorSource), sourceRef = useLatest(source);
  const release = useRelease(panel);
  const close = useLatest(onClose), asked = useLatest(placement);
  const before = useRef<Element | null>(null);
  /* while open: what the panel is placed against, and how to place it against another */
  type Following = { at: Anchor; rect: DOMRect; to: (a: Anchor) => void; leave: (fresh?: boolean) => void; placement: Placement; turn: (w: Placement) => void };
  const anchored = useRef<Following | null>(null);
  /* set aside while Suspense hides it (#79): a press on what shows instead, the anchor hidden with the panel, or an
     anchor ref the hidden render read as null is not a reason to close; shown again, it is placed afresh against the
     anchor it had, and closes then if that did not come back */
  const hidden = useRef(false);
  const life = useOverlayLifecycle(open, (from) => {
    const p = panel.current!;
    hidden.current = false;   /* a new opening (one after a close while hidden) */
    p.removeAttribute('inert');   /* re-opened mid-exit */
    /* the focus on nothing as it opens (the commit that opened it may have been hidden): where it was then */
    const now = deepActive();
    /* or on a container around the control pressed to open it (Safari), when that press is `from`; or already inside
       this panel (a child focused itself as it was shown), when `from` is this opening's (#439). Read through open
       shadow roots: the control itself, not its host, is where the focus goes back */
    const usable = from instanceof Element && from.isConnected && !containsDeep(p, from) && typeof (from as HTMLElement).focus === 'function';
    const around = usable && !!now && now !== from && containsDeep(now, from) && pressedNow() === from;
    before.current = !focusFirst ? null : ((!now || now === document.body || containsDeep(p, now)) && usable) || around ? from as HTMLElement : now;
    /* read now: the panel takes the focus once it opens, and an anchor given later is followed after that */
    let keyed = before.current ? visibleFocus(before.current) : true;
    /* the focus in a panel opened inside this one (its effects first): not where this one gives it back, or a Tab
       from either would hand the focus to the other and on round; where that one would (#104) */
    /* the focus in this panel itself (re-opened during its exit): where it went back to before, not here, or a Tab
       from it would come back to it and on round */
    if (before.current && containsDeep(p, before.current)) { const r = recorded.get(p); before.current = r?.el ?? null; keyed = r?.keyed ?? true; }
    /* only one opened inside this one (its effects first): a menu opened later from a popover's button, inside it or
       beside it, goes back to that button */
    for (const q of openPanels) {
      if (q === p || !before.current || !containsDeep(q, before.current) || !openedInside(q, p)) continue;
      const r = recorded.get(q); before.current = r?.el ?? null; keyed = r?.keyed ?? true; break;
    }
    /* or a dialog opened inside this one, at once with it: where that one gives the focus back (#104) */
    if (before.current && !containsDeep(p, before.current)) {
      const w = wayBackIn(before.current, p);
      if (w !== undefined) before.current = w;
    }
    recorded.set(p, { el: before.current, keyed });
    /* the item that had the focus last: shown again with the focus gone nowhere, it goes back there (#104) */
    let lastIn: HTMLElement | null = null, hadFocus = false, moved = false;
    /* while hidden with the focus: whether the reader put it anywhere meanwhile (the browser letting it go to <body>
       as the panel hides is no focusin) */
    const onMoved = () => { moved = true; };
    const unwatch = () => document.removeEventListener('focusin', onMoved, true);
    /* through the shadow roots in the panel: a move inside one is no focusin on the panel */
    const unhear = hearFocusIn(p, (t) => { if (t instanceof HTMLElement && t !== p) lastIn = t; });
    /* the element anchor the panel follows (null for a DOMRect or no anchor), and the overlay it was in as the panel
       began to follow it: removed from the page along with closing that overlay, it has no way up to it (#435) */
    let el: HTMLElement | null = null, elIn: HTMLElement | null = null, unfollow = () => {};
    /* the strip (data-sg-closes-anchored) whose scrolling took the anchor out of sight, if that closed the panel */
    let outOf: HTMLElement | null = null;
    const shut = (why: 'anchor' | 'backdrop') => { if (!hidden.current) close.current(why); };
    /* Safari does not focus a button on click (the page, or a focusable container around it, has focus instead):
       fall back to the anchor so focus still goes home */
    /* whether the focus was on a plain container holding the anchor that the reader did not focus with the keyboard
       (Safari's stand-in for the clicked button; :focus-visible tells a keyboard focus), decided against the first
       element anchor while it is in the page: once that anchor has gone, that container is not where the focus goes
       back: the focus goes into a panel or modal around this one if there is one (home, below), and otherwise nowhere
       (the app or the browser decides). A control holding it (a button whose part is the anchor) and
       a container the reader focused from the keyboard still are */
    let stoodIn: boolean | null = null;
    /* never into this panel itself: a way back that leads here (a dialog opened from one of its items and closed
       again) is nowhere to go, and Tab would hand itself the focus over and over */
    const home = () => { const h = homeIn(); return h && containsDeep(p, h) ? null : h; };
    const homeIn = () => {
      const prev = before.current as HTMLElement | null;
      const b0 = (!prev || prev === document.body || (el && prev !== el && containsDeep(prev, el))) && el ? el : prev;
      /* where it was, past an overlay that has closed since (the anchor in a dialog the app closed while this panel
         was open: inert as the dialog leaves, or gone once it has), to where that overlay gives the focus back (#372);
         first, so the panel around it and a modal over it are judged by where the focus is really going */
      let b = b0 && pastClosed(b0);
      /* the anchor removed from the page, and where it was too (the anchor, or a control beside it), with nothing to
         trace them by, and the overlay the anchor was in closed since: where that overlay gives the focus back (#435) */
      if (b && b === b0 && !b0.isConnected && el && !el.isConnected && elIn && pastClosed(elIn) !== elIn) b = pastClosed(elIn);
      /* Safari's stand-in container, once the anchor has gone, is nowhere to go back to (and is never chosen below) */
      const rejected = b === prev && stoodIn && !el?.isConnected ? b : null;
      const live = b && b.isConnected && !rejected ? b : null;
      /* with a popover or another panel around it: into the nearest one, unless where it was is in that one or in a
         layer above it (a dialog opened meanwhile), and while that one is not under a modal (#104) */
      /* (not one that has closed: the dialog the anchor was in) */
      const around = openedIn(p), outer = around && pastClosed(around) === around ? around : null;
      const outerCover = outer ? modalCover(outer, p) : null;
      /* the first that can take the focus in `box`, or the box itself, but never the rejected container */
      const into = (box: HTMLElement) => focusables(box).find((x) => x !== rejected) ?? (box !== rejected ? box : null);
      if (outer && !(live && (containsDeep(outer, live) || inLayerAbove(outer, live))) && !outerCover) {
        const f = into(outer); if (f) return f;
      }
      /* opened at once with a dialog around it (its effects first), it recorded the page as where focus was: into
         that dialog instead (#104); so too with nothing left to go back to, under a modal */
      /* (a way back past a closed overlay that ends nowhere, or somewhere gone since: the modal over where it was, as
         before that overlay closed) */
      const cover = live ? modalCover(live, p) : outerCover ?? (rejected ? modalCover(rejected, p) : null) ?? (b0 && b !== b0 ? modalCover(b0, p) : null);
      if (cover) { const f = into(cover); if (f) return f; }
      return live;
    };
    /* an anchored panel never makes the page inert: a context menu's lifted item and scrim live in their own portal */
    const tabIn = (from: HTMLElement, back: boolean) => {
      if (opts.tab === 'edge') {
        const list = focusables(p), i = list.indexOf(from);
        if (back ? i > 0 : list.length > 0 && i !== list.length - 1) {
          if (i < 0) return false;   /* from what is not a stop of ours: the browser's Tab */
          /* inside: to the next stop, moved here, as a focus trap moves it. Safari's Tab skips buttons by default, and
             from the panel (its portal ends the page) it would carry focus out without closing it */
          for (let k = i + (back ? -1 : 1); k >= 0 && k < list.length; k += back ? -1 : 1) {
            list[k].focus();
            if (isFocused(list[k])) return true;
          }
        }
      }
      close.current('backdrop');
      /* Tab moves on from the anchor (the panel's place in the page), not from where focus was when it opened (a
         field the shortcut that opened it was pressed in); with no element anchor, from where focus goes back */
      /* only an anchor Tab can stop on: from a <span> or a <div> the step is not in the list, and it would start over at
         the first stop of the page or dialog */
      /* not to an anchor under a modal opened meanwhile (a dialog over the popover it is in) */
      let h = el && canFocus(el) && !modalCover(el, p) ? el : home();
      /* home() prefers the anchor inside what had focus (a span in the button that opened it): that button, then */
      /* but not where it was inside an overlay closed since: the way back found past it stands (#372) */
      const prevEl = before.current as HTMLElement | null;
      if (h && h === el && !canFocus(h) && !(prevEl && pastClosed(prevEl) !== prevEl)) h = prevEl;
      /* nowhere to go back to (a context menu opened by a right click): focus stays for the close to settle */
      if (!h || h === document.body) return true;
      h.focus({ preventScroll: true });
      /* the panel turns inert once the parent closes it (below), before the browser's own Tab from the anchor can
         come back into it; a parent that keeps it open (unsaved edits) keeps it usable */
      return (opts.tab === 'edge' && back) || tabFrom(h, back);
    };
    /* each step once per Tab: two panels whose ways back lead into each other (a dialog reopened from one and closed)
       would hand the Tab on and back forever. The same panel asked again from the same element the same way is that
       loop, and the focus stays; from another element (a panel that kept itself open, its next stop) it moves (#372) */
    const tab = opts.tab && ((from: HTMLElement, back: boolean) => {
      if (tabbing.some((t) => t.p === p && t.from === from && t.back === back)) return true;
      const step = { p, from, back };
      tabbing.push(step);
      try { return tabIn(from, back); } finally { tabbing.splice(tabbing.indexOf(step), 1); }
    });
    const pop = pushLayer(() => close.current('escape'), !!opts.lockScroll, p, { inert: false, back: home, tab: tab || undefined });
    const outside = (e: MouseEvent) => {
      /* by the event's path: a press inside a shadow root is heard here on its host */
      if (eventWithin(e, p)) return;
      if (el && eventWithin(e, el)) return; /* the anchor toggles itself */
      if (inLayerAbove(p, e.target as Node)) return;   /* a list or dialog opened from inside this panel */
      if (e.type === 'mousedown') life.keep(e); else if (!life.stray(e)) shut('backdrop');
    };
    /* Places the panel against `a` and, for an element, keeps it there.
       Glued to the anchor. Page scrolling needs nothing: the panel sits in document coordinates and the browser
       moves it with the page. An anchor the page's scrolling does not carry (in a fixed bar, or a bar stuck to the
       top of the view) puts the panel in the view's coordinates instead, for the same reason; were it carried, a page
       scrolled while it is open (a finger dragging inside the panel scrolls the page on iOS) took it off the anchor. An inner scroll area (a sidebar, a dialog body) moves the anchor within the page:
       the panel follows by exactly as much, in the frame of that scroll (read in the scroll event, written before the
       frame is drawn: no frame of lag, no flipping or clamping mid-scroll, so it never jumps). On resize it is placed again, on the side it opened on.
       A DOMRect anchor is a fixed point and has nothing to follow. */
    const follow = (to: Anchor) => {
      unfollow();
      const placement = asked.current;   /* as it is now: it may have changed since the panel opened */
      el = to instanceof HTMLElement ? to : null;
      elIn = el && el.isConnected ? overlayAround(el) : null;
      const shadowRoots = shadowRootsOf(el);
      if (el && stoodIn === null) {
        const prev = before.current as HTMLElement | null;
        stoodIn = !!prev && prev !== document.body && prev !== el && containsDeep(prev, el) && !isWidget(prev)
          && !keyed;
      }
      const r = rectOf(to);
      /* the panel is portalled to the body, out of the anchor's writing direction: it takes the anchor's (or, for a
         point, the opener's), so start and end are placed by it, its contents run in it, and a menu opened from an
         item inside it finds it there */
      const dirNow = () => dirOf(el ?? sourceRef.current?.() ?? p);
      let dir = dirNow();
      p.dir = dir;
      /* The panel's frame: the document, which the page's scrolling carries, or the view, for an anchor held still in
         it (in a fixed element, or a sticky one that sticks to the view rather than to an area around it). Decided
         again on resize (a breakpoint may make a bar sticky). Either way a page scroll that moves the anchor in the
         panel's frame is followed below, so a frame judged wrongly costs a frame of lag, not a panel left behind. */
      let pinned = false, held = false, still = false, probe: HTMLElement | null = null, clippers: Element[] = [], movers: Element[] = [];
      const frame = () => {
        let sticky = false, fixedAt: Element | null = null;
        for (let n: Element | null = el; n && n !== document.body && !fixedAt; n = composedParent(n)) {
          const cs = getComputedStyle(n);
          if (cs.position === 'fixed') fixedAt = n;
          else if (sticky && /auto|scroll|hidden/.test(cs.overflowX + cs.overflowY)) sticky = false;   /* it sticks in this area */
          else if (cs.position === 'sticky') sticky = true;
        }
        pinned = !!fixedAt || sticky; held = !!fixedAt; still = !!el && fixedAt === el;
        p.style.position = pinned ? 'fixed' : '';
        /* where the view's frame starts, measured: an ancestor with a transform holds fixed boxes instead of the
           view, and on iOS a zoomed-in visual viewport is offset from the layout one */
        if (pinned && !probe) { probe = document.createElement('span'); probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none'; p.parentElement?.appendChild(probe); }
        if (!pinned) { probe?.remove(); probe = null; }
        /* the scroll areas the anchor moves with: none above a fixed element, which they do not carry */
        clippers = []; movers = [];
        for (let n = el ? composedParent(el) : null; n && n !== document.body && n !== document.documentElement; n = composedParent(n)) {
          const cs = getComputedStyle(n);
          if (/auto|scroll/.test(cs.overflowX + cs.overflowY)) clippers.push(n);   /* areas that scroll (a card that clips its own corners is not one) */
          if (/auto|scroll|hidden/.test(cs.overflowX + cs.overflowY)) movers.push(n);   /* or that a script can scroll */
          if (cs.position === 'fixed') break;
        }
      };
      frame();
      const ox = () => (probe ? -probe.getBoundingClientRect().left : scrollX), oy = () => (probe ? -probe.getBoundingClientRect().top : scrollY);
      /* a menu or a list is no taller than what the reader sees (a phone's keyboard leaves less than the window): its
         stylesheet caps it with this; without visualViewport the property is not set and the cap is 100vh */
      let capH = Infinity, capDue = false;
      const fitHeight = (v: ReturnType<typeof viewRect>) => {
        if (!window.visualViewport) return;
        capH = v.bottom - v.top;
        p.style.setProperty('--_view-h', `${capH}px`);
      };
      /* A panel whose content scrolls (a menu, a list, the column chooser) is not placed over its anchor (#240): above
         or below it, it is capped to the room on its side (--_room-h, which its stylesheet reads with --_view-h) and
         scrolls. Its stylesheet says it can shrink, and how short it is still worth showing (--_min-room); a popover
         cannot. The cap is written when the panel is placed (opening, a change of the view or of the anchor's size, a
         reveal), from the anchor and the view, not from the panel's height; its own resizes keep the side it is on,
         so nothing flips back and forth. To place it, the cap is taken off first: the side is chosen from its height
         without it. Where its list was scrolled to, and the active row if it was in sight, are kept across. */
      let shrink: { minHeight: number } | undefined, roomH = 0;
      /* takes the room cap off, and reads again whether the panel can shrink */
      const unroom = () => {
        const m = parseFloat(getComputedStyle(p).getPropertyValue('--_min-room'));
        shrink = Number.isFinite(m) && m >= 0 ? { minHeight: m } : undefined;
        roomH = 0; p.style.removeProperty('--_room-h');
      };
      /* where a panel that shrinks has its list scrolled to, and whether its active row is in sight, read before a
         placement changes either cap; the returned function puts them back after it */
      const keep = () => {
        const can = shrink || parseFloat(getComputedStyle(p).getPropertyValue('--_min-room')) >= 0;
        const sc = can ? p.querySelector<HTMLElement>('[data-sg-content]') : null;
        if (!sc) return () => {};
        /* the active row (a list's), else the focused one (a menu's item, a checkbox) */
        const f = document.activeElement as HTMLElement | null;
        const act = sc.querySelector<HTMLElement>('[data-active]') ?? (f && f !== sc && containsDeep(sc, f) ? f : null);
        /* its place in the list in layout pixels (not boxes: the panel may still be scaled as it opens) */
        const at = () => {
          let y = 0, e: HTMLElement | null = act;
          for (; e && e !== sc && e !== p; e = e.offsetParent as HTMLElement | null) y += e.offsetTop;
          return e === p ? y - sc.offsetTop - sc.clientTop : y;
        };
        const st = sc.scrollTop, y0 = act ? at() : 0;
        const shown = !!act && y0 >= st - 1 && y0 + act.offsetHeight <= st + sc.clientHeight + 1;
        return () => {
          sc.scrollTop = st;
          if (!shown || !act!.isConnected) return;
          const y = at(), h = act!.offsetHeight;
          if (y + h > sc.scrollTop + sc.clientHeight) sc.scrollTop = y + h - sc.clientHeight; else if (y < sc.scrollTop) sc.scrollTop = y;
        };
      };
      const setRoom = (h: number | undefined) => {
        if (!shrink || h === undefined) return;
        roomH = h; p.style.setProperty('--_room-h', `${h}px`);
      };
      /* placed against `a` from its height without the cap, then capped; its size as it is then */
      const placeIn = (a: DOMRect, want: Placement) => {
        unroom();
        let sz = { w: p.offsetWidth, h: p.offsetHeight };
        const next = place({ width: sz.w, height: sz.h }, a, want, undefined, undefined, dir, shrink);
        if (shrink && next.maxHeight !== undefined) { setRoom(next.maxHeight); sz = { w: p.offsetWidth, h: p.offsetHeight }; }
        return { next, sz };
      };
      /* the view it was last placed in */
      const restore = keep();   /* placed again while open (a reveal, a new anchor) */
      let placedIn = viewRect();
      fitHeight(placedIn);
      if (opts.matchWidth) p.style.minWidth = `${r.width}px`;
      const first = placeIn(r, placement), at = first.next;
      restore();
      /* in the frame's coordinates (document ones: the panel is position: absolute in an anchored portal) */
      p.style.left = `${at.x + ox()}px`; p.style.top = `${at.y + oy()}px`; p.dataset.side = at.side;
      /* placed again (on another side, perhaps): it folds back towards the new anchor on closing */
      p.style.transformOrigin = `${at.originX}px ${at.originY}px`;
      const doc = (a: DOMRect) => ({ left: a.left + ox(), top: a.top + oy() });
      /* ...and clipped like the anchor. The scroll areas around the anchor (a phone screen, a dialog body) hide what
         scrolls out of them; the panel, part of the anchor, goes under their edges too instead of floating out of the
         frame. Only the sides where the panel opened inside the area are clipped (a list that opens past a sidebar's
         edge keeps showing there), and a panel clipped away entirely is hidden (no invisible clicks). */
      const visibleBox = () => clippers.reduce((b, n) => { const r = n.getBoundingClientRect(); return { top: Math.max(b.top, r.top), left: Math.max(b.left, r.left), bottom: Math.min(b.bottom, r.bottom), right: Math.min(b.right, r.right) }; }, { top: -Infinity, left: -Infinity, bottom: Infinity, right: Infinity });
      /* the panel's size, kept from when it was placed and from its own resizes: read in a scroll frame, after its
         place was written, it forced a layout every frame (#57) */
      let size = first.sz;
      /* the panel's own box (not its transformed one: it may be blooming), in viewport coordinates */
      const boxAt = (left: number, top: number) => ({ left, top, right: left + size.w, bottom: top + size.h, width: size.w, height: size.h });
      const box = () => boxAt(parseFloat(p.style.left) - ox(), parseFloat(p.style.top) - oy());
      const insideNow = () => { if (!clippers.length) return null; const b = visibleBox(), q = box(); return { top: q.top >= b.top - 1, bottom: q.bottom <= b.bottom + 1, left: q.left >= b.left - 1, right: q.right <= b.right + 1 }; };
      let inside = insideNow();
      /* clipped to the areas' visible box `b`, for the panel at `q` (both read before any write of this frame) */
      const clip = (b?: { top: number; left: number; bottom: number; right: number } | null, q?: ReturnType<typeof boxAt>) => {
        if (!inside) return;
        b ??= visibleBox(); q ??= box();
        const t = inside.top ? Math.max(0, b.top - q.top) : 0, bo = inside.bottom ? Math.max(0, q.bottom - b.bottom) : 0;
        const l = inside.left ? Math.max(0, b.left - q.left) : 0, ri = inside.right ? Math.max(0, q.right - b.right) : 0;
        const gone = t + bo >= q.height - 0.5 || l + ri >= q.width - 0.5;
        p.style.clipPath = t || bo || l || ri ? `inset(${t}px ${ri}px ${bo}px ${l}px)` : '';
        p.style.visibility = gone ? 'hidden' : '';
      };
      if (anchored.current) { p.style.clipPath = ''; p.style.visibility = ''; }   /* placed again: clipped afresh */
      const target = el;
      let side = at.side, base = doc(r), pos = { x: at.x + ox(), y: at.y + oy() };
      const alignOf = (w: Placement) => (w.includes('-') ? w.slice(w.indexOf('-')) : '');
      let align = alignOf(placement);
      /* the cap place() gives a panel that shrinks, on the side it is on, against `a` in the view `v` (its sideCap,
         with the offset 8 and the gutter 12); undefined beside the anchor or with no room */
      const capOn = (a: DOMRect, v: ReturnType<typeof viewRect>) => {
        const m = shrink?.minHeight;
        if (m === undefined || (side !== 'top' && side !== 'bottom')) return undefined;
        const room = side === 'top' ? a.top - v.top - 20 : v.bottom - a.bottom - 20;
        const h = Math.min(v.bottom - v.top - 24, room >= m ? room : Math.min(m, room + 12));
        return h >= 1 ? h : undefined;
      };
      /* a point where it is in the document, in the view's coordinates now */
      const point = () => new DOMRect(base.left - ox(), base.top - oy(), r.width, r.height);
      /* an anchor that is no longer laid out (display: none, or gone from the document) has no place to point at: the
         panel would be placed against a 0 × 0 box at the top left. It closes instead. */
      const lost = () => !!target && (!target.isConnected || target.getClientRects().length === 0);
      /* the opted-in strip around the anchor, and whether its scrolling has the anchor wholly out of its inside (in
         screen pixels: the inside scaled as the strip's box is, a sheet scaling in) */
      const up = target ? composedParent(target) : null, strip = up ? closestComposed(up, '[data-sg-closes-anchored]') as HTMLElement | null : null;
      const hiddenIn = (t: HTMLElement) => {
        const a = target!.getBoundingClientRect(), b = t.getBoundingClientRect(), k = t.offsetWidth ? b.width / t.offsetWidth || 1 : 1;
        const x0 = b.left + t.clientLeft * k, x1 = x0 + t.clientWidth * k;
        return a.right <= x0 || a.left >= x1;
      };
      /* still out of sight in its strip: the loss the strip asked about goes on (a size change does not end it) */
      const stillOut = () => !!strip && outOf === strip && hiddenIn(strip);
      /* asks once to close for one loss (a scroll, a resize and a frame may all find it gone); once the anchor is
         back in the layout, a later loss asks again */
      let gone = false;
      /* `fresh`: a new request (the anchor option pointed elsewhere), not another sight of the same loss */
      const leave = (fresh = false) => {
        if (fresh) gone = false;
        if (gone || hidden.current) return;
        gone = true; close.current('anchor');
      };
      const onScroll = (e: Event) => {
        const t = e.target;
        if (containsDeep(p, t as Node)) return;   /* the panel's own list */
        if (lost()) { pending = null; leave(); return; }
        if (!target) return;
        /* a scrolling strip that opts in (data-sg-closes-anchored: the Composer's row of controls, which scroll
           sideways between its pinned buttons) asks to close the panel once its scrolling has taken the anchor wholly
           out of view: the panel would point at nothing. Back in view, a later loss asks again (an app may keep the
           panel open). Elsewhere a panel follows its anchor out of a scroll area, clipped at the area's edges (a
           sidebar, a dialog's body, a table). In screen pixels: the strip's inside scaled as its box is (a sheet
           scaling in) */
        if (t instanceof HTMLElement && t === strip) {
          if (hiddenIn(t)) { pending = null; outOf = t; leave(); return; }
          if (outOf === t) { outOf = null; gone = false; }
        }
        /* an anchor inside another anchored panel (a menu opened from a popover) moves when that panel is placed, in
           its frame: it is measured there, after it */
        if (inPanel) { pending = 'measure'; schedule(); return; }
        /* read in the scroll event, written in the frame it belongs to (before it is drawn): written here, every read
           after it in this event, the panel's own or another scroll handler's (an app bar's large title), forced a
           layout, every frame (#57) */
        pending = measure();
        schedule();
      };
      /* where the anchor was last read, and how far what carries it was scrolled then: found elsewhere since with the
         same scrolling, the layout has moved it */
      const scrolled = () => [...(held ? [] : [scrollX, scrollY]), ...movers.flatMap((n) => [n.scrollLeft, n.scrollTop])].join();
      let known = { ...doc(r), scrolled: scrolled() };
      const note = (a: DOMRect) => { known = { ...doc(a), scrolled: scrolled() }; };
      const movedByLayout = (a: DOMRect) => {
        const n = doc(a);
        return (Math.abs(n.left - known.left) >= 0.5 || Math.abs(n.top - known.top) >= 0.5) && scrolled() === known.scrolled;
      };
      const measure = () => {
        const r = boxOf(target!), x0 = ox(), y0 = oy(), b = inside ? visibleBox() : null;
        /* a scroll elsewhere leaves a move of the layout to the report of it (an anchor in a panel goes with that) */
        if (inPanel || scrolled() !== known.scrolled) note(r);
        /* the page's scrolling usually moves neither (it carries both, or neither); a sticky bar not stuck yet moves */
        const x = pos.x + r.left + x0 - base.left, y = pos.y + r.top + y0 - base.top;
        return { left: `${x}px`, top: `${y}px`, b, q: boxAt(x - x0, y - y0) };
      };
      const inPanel = !!closestComposed(target, '.sg-portal--anchored');
      let pending: ReturnType<typeof measure> | 'measure' | null = null, queued = false;
      const owner = {};
      /* its entry among the open panels' placings (set below) */
      let me: { placed: number; full: boolean } | null = null;
      const schedule = () => { if (!queued) { queued = true; inFrame(owner, target, write); } };
      const write = () => {
        queued = false;
        if (capDue) {   /* only a cap that grows: the view may have shrunk again since the event */
          capDue = false;
          const v = viewRect();
          if (v.bottom - v.top > capH + 0.5) {
            /* one that shrinks but had no room on either side (an anchor filling the part shown: kept in view over
               it) is placed again in full, its list's place kept from before either cap grows */
            if (shrink && !roomH && (side === 'top' || side === 'bottom')) { if (target) replace(); else refit(); return; }
            fitHeight(v);
            /* and the room on its side, which grows with it (never smaller here; the side stays) */
            const c = roomH ? capOn(target ? boxOf(target) : point(), v) : undefined;
            if (c !== undefined && c > roomH + 0.5) setRoom(c);
            /* its new height settled now, on the side it is on, before a panel inside it measures its anchor; a
               scroll's place read before it is measured again from where that left it */
            resized(true);
            if (pending && target) pending = 'measure';
          }
        }
        if (!me || me.placed >= gen) flush();   /* else the placement for the view writes it, or places it afresh */
      };
      /* a placement asked for while the anchor was out of sight: out of the view, or past an edge of a scroll area */
      let owed: Placement | null = null;
      const unseen = () => {
        /* what is left of the view inside every area, within its borders and scrollbars (scaled as its box is). An
           anchor itself fixed is in those around what holds it: none for the view, else an ancestor with a transform */
        const by = still ? (target as HTMLElement).offsetParent : null;
        const b = (still ? clippers.filter((n) => by && containsDeep(n, by)) : clippers).reduce((v, n) => {
          const q = n.getBoundingClientRect(), w = (n as HTMLElement).offsetWidth, h = (n as HTMLElement).offsetHeight;
          const kx = w ? q.width / w || 1 : 1, ky = h ? q.height / h || 1 : 1, x = q.left + n.clientLeft * kx, y = q.top + n.clientTop * ky;
          return { left: Math.max(v.left, x), top: Math.max(v.top, y), right: Math.min(v.right, x + n.clientWidth * kx), bottom: Math.min(v.bottom, y + n.clientHeight * ky) };
        }, viewRect());
        return b.bottom <= b.top || b.right <= b.left || !seenIn(boxOf(target!), b);
      };
      const settle = () => {
        if (!owed || !target || lost() || unseen()) return false;
        anchored.current?.turn(owed);
        return true;
      };
      const flush = () => {
        if (settle()) { pending = null; return; }
        const n = pending === 'measure' ? (target && !lost() ? measure() : null) : pending; pending = null;
        if (!n) return;
        if (n.left !== p.style.left || n.top !== p.style.top) { p.style.left = n.left; p.style.top = n.top; }
        clip(n.b, n.q);
      };
      /* against its anchor's box `a`, out of the view `v`, on the side it is on */
      const putBeside = (a: DOMRect, v: ReturnType<typeof viewRect>) => {
        size = { w: p.offsetWidth, h: p.offsetHeight };
        const at = against(a, v);
        base = doc(a); pos = { x: at.x + ox(), y: at.y + oy() };
        p.style.left = `${pos.x}px`; p.style.top = `${pos.y}px`;
        p.style.transformOrigin = `${Math.min(Math.max(a.left + a.width / 2 - at.x, 0), size.w)}px ${Math.min(Math.max(a.top + a.height / 2 - at.y, 0), size.h)}px`;
        clip();
      };
      const replace = () => {
        pending = null;   /* placed afresh: a scroll's pending place is stale */
        if (lost()) { leave(); return; }
        if (!stillOut()) gone = false;   /* back in the layout: a later loss is a new one */
        if (!target || settle()) return;
        frame();
        /* the anchor's direction may have changed with the layout (a breakpoint) */
        dir = dirNow(); p.dir = dir;
        const restore = keep();
        placedIn = viewRect(); fitHeight(placedIn);
        const a = boxOf(target);
        aw = a.width; ah = a.height; note(a);
        if (opts.matchWidth) p.style.minWidth = `${a.width}px`;
        /* an anchor the change took out of the view (a narrower window reflowing the page under it): the panel goes
           with it, as a scroll takes it, on the side it is on and against it, at the height it has; nothing flips
           and nothing is pulled into the view away from the anchor. Across, it stays in the view as when placed.
           Placed in full by the next change that finds the anchor in view */
        if (!seenIn(a, placedIn)) {
          restore();
          putBeside(a, placedIn);
          return;
        }
        /* its size once capped: its own resize observer then finds nothing to move */
        const { next, sz } = placeIn(a, `${side}${align}` as Placement);
        size = sz; restore();
        side = next.side; base = doc(a); pos = { x: next.x + ox(), y: next.y + oy() };
        p.style.left = `${pos.x}px`; p.style.top = `${pos.y}px`; p.dataset.side = next.side;
        p.style.transformOrigin = `${next.originX}px ${next.originY}px`;
        clip();
      };
      /* the anchor can also leave the layout with no scroll or resize (a state change hides it, a re-render removes
         it): its size (or that of something around it, which it took space in) changes, and the panel closes then.
         Cheap: no observer of the page's mutations. An anchor still there whose own size changed (a field taking
         another line), or that the layout moved (something before it grew or went), is a change of where the panel
         goes: it is placed again in the frame, in full, as on a resize, and the panels opened from inside it after it
         (they may move with it). A scroll area of another size clips the panel afresh. */
      let aw = r.width, ah = r.height;
      const ro = target && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
          if (lost()) { leave(); return; }
          /* a size change (the anchor's or the strip's) that leaves the anchor out of its strip's sight is that loss
             too; one that brings it back ends it */
          if (strip && hiddenIn(strip)) { outOf = strip; leave(); return; }
          if (outOf === strip) outOf = null;
          gone = false;
          const b = boxOf(target);
          if (Math.abs(b.width - aw) < 0.5 && Math.abs(b.height - ah) < 0.5 && !movedByLayout(b) && !(owed && !unseen())) { clip(); return; }
          aw = b.width; ah = b.height;
          placeTree(p, owner);
        }) : null;
      /* whether any of the anchor's box `a` is in the view `v` */
      const seenIn = (a: DOMRect, v: ReturnType<typeof viewRect>) => a.bottom > v.top && a.right > v.left && a.top < v.bottom && a.left < v.right;
      /* where the panel, at its size, goes against the anchor's box `a` on the side it is on, aligned as asked (as
         place() puts it, without turning to the other side): across the anchor's side it is kept inside the view's
         padding, as place() keeps it; along it, it stays against the anchor wherever that is */
      const against = (a: DOMRect, v: ReturnType<typeof viewRect>) => {
        const { w, h } = size, a0 = (align.slice(1) || 'center') as 'start' | 'center' | 'end';
        if (side === 'top' || side === 'bottom') {
          const h0 = dir === 'rtl' && a0 !== 'center' ? (a0 === 'start' ? 'end' : 'start') : a0;
          const x = h0 === 'start' ? a.left : h0 === 'end' ? a.right - w : a.left + a.width / 2 - w / 2;
          return { x: fitIn(x, w, v.left, v.right, 12, dir === 'rtl'), y: side === 'bottom' ? a.bottom + 8 : a.top - 8 - h };
        }
        const y = a0 === 'start' ? a.top : a0 === 'end' ? a.bottom - h : a.top + a.height / 2 - h / 2;
        return { x: side === 'right' ? a.right + 8 : a.left - 8 - w, y: fitIn(y, h, v.top, v.bottom, 12) };
      };
      /* how much of a change of the panel's size moves its left and top edges: the edge that meets the anchor stays */
      const edge = () => {
        const a0 = (align.slice(1) || 'center') as 'start' | 'center' | 'end';
        const h0 = dir === 'rtl' && a0 !== 'center' ? (a0 === 'start' ? 'end' : 'start') : a0;
        const kx = side === 'left' ? 1 : side === 'right' ? 0 : h0 === 'end' ? 1 : h0 === 'center' ? 0.5 : 0;
        const ky = side === 'top' ? 1 : side === 'bottom' ? 0 : a0 === 'end' ? 1 : a0 === 'center' ? 0.5 : 0;
        return { kx, ky };
      };
      /* the panel's size, kept current without reading it in a scroll frame (a list filtered as one types).
         `keepSide`: its height cap grew back after a zoom (a point's panel stays on its side) */
      const resized = (keepSide = false) => {
        const w = p.offsetWidth, h = p.offsetHeight;
        if (w === size.w && h === size.h) return;
        /* the edge that meets the anchor stays where it is: a list that widens right to left keeps its right edge on
           the anchor's, one above its anchor keeps its bottom there (placing it afresh would also pull a panel that
           follows a scrolled-away anchor back into the view). While the anchor is in view the panel stays inside the
           view's padding, as when it was placed: a menu widening right to left near the left edge stops at it. Then
           clipped again for its new size: a scroll may have clipped it with the old one */
        const { kx, ky } = edge();
        const dx = (w - size.w) * kx, dy = (h - size.h) * ky;
        size = { w, h };
        if (target) shift(dx, dy); else again(dy, keepSide);
      };
      const own = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resized()) : null;
      /* placeTree's caller for the panels inside this one: none of them */
      const shifted = {};
      /* moves the panel back by (dx, dy), kept inside the view's padding while its anchor is in view (above or below
         it, aligned across to it again). The view and the rule for a panel larger than it (its start edge stays
         inside) are place()'s */
      const shift = (dx: number, dy: number) => {
        const { w, h } = size;
        const a = target!.getBoundingClientRect(), v = viewRect();
        const PAD = 12, x0 = parseFloat(p.style.left) - ox(), y0 = parseFloat(p.style.top) - oy();
        /* with its anchor out of the view the panel moves with it as it was, unclamped, like part of the page */
        if (seenIn(a, v)) {
          /* above or below its anchor, across it is placed against the anchor again, as place() does: one that the
             view's edge had pushed off its anchor's start goes back to it when it narrows (a range picker's two months
             becoming one as the window narrows). The anchor's place across is taken as the one the panel now follows,
             so a scroll after it does not add the anchor's move a second time */
          if (side === 'top' || side === 'bottom') {
            const b = boxOf(target!);
            dx = x0 - against(b, v).x;
            base = { left: doc(b).left, top: base.top };
            /* and the panel's as where it is drawn: a scroll may have moved both since they were last taken */
            pos = { x: parseFloat(p.style.left), y: pos.y };
          } else dx = x0 - fitIn(x0 - dx, w, v.left, v.right, PAD, dir === 'rtl');
          /* a panel capped to its side's room is not pulled over its anchor: the cap keeps it on its side */
          if (!(roomH && (side === 'top' || side === 'bottom'))) dy = y0 - fitIn(y0 - dy, h, v.top, v.bottom, PAD);
        }
        if (dx || dy) {
          pos = { x: pos.x - dx, y: pos.y - dy };
          p.style.left = `${parseFloat(p.style.left) - dx}px`; p.style.top = `${parseFloat(p.style.top) - dy}px`;
          const [gx, gy] = p.style.transformOrigin.split(' ').map(parseFloat);
          if (Number.isFinite(gx) && Number.isFinite(gy)) p.style.transformOrigin = `${gx + dx}px ${gy + dy}px`;
          /* the panels opened from inside it moved with their anchors: placed again after it, outermost first */
          placeTree(p, shifted);
        }
        clip();
      };
      /* A point (or no anchor: the view's centre when it opened) is placed against again, where it was in the
         document, for the panel's new size or the view's: a popover given a wider `width`, or a view narrowed, near the
         edge stops at it, and returns to where it opened when it narrows or the view widens again (kept from its last
         clamped place, it stayed pushed in). While the page has scrolled the point out of view, only across: the
         panel stays where the page took it, as one against an element does (placed in full, it was pulled back into
         the view). `dy` keeps the edge that meets the point there when its height changes then. Stateless: in view
         means in what the reader sees now. Known limit: a point a phone's keyboard covers after the panel opened is
         no longer in view, so the panel moves across only and can stay behind the keyboard (an element anchor is
         placed in full) */
      /* `natural` (a change of the view, the point in view): placed from its height without the cap, which is then
         written (refit took it off). Otherwise (its own resize) at the height it has, and the cap is left as it is: a
         panel capped to its side's room keeps that side and stays against the point at its height, not over it (a
         pan may have left less room there since; placing it in full would flip it or pull it into the view). */
      const again = (dy = 0, keepSide = false, natural = false) => {
        const x0 = ox(), y0 = oy(), a = point(), v = viewRect();
        const next = place({ width: size.w, height: size.h }, a, `${side}${align}` as Placement, undefined, undefined, dir, natural ? shrink : undefined);
        if (!natural && roomH && (side === 'top' || side === 'bottom')) {
          next.side = side; next.y = side === 'top' ? a.top - 8 - size.h : a.bottom + 8;
        } else if (keepSide && next.side !== side) {
          /* a height cap that grew back after a zoom keeps the side it is on: placed there, its start edge in view */
          if (side === 'top' || side === 'bottom') {
            next.y = fitIn(side === 'top' ? a.top - 8 - size.h : a.bottom + 8, size.h, v.top, v.bottom, 12);
          } else {
            const x = side === 'left' ? a.left - 8 - size.w : a.right + 8;
            next.x = fitIn(x, size.w, v.left, v.right, 12, dir === 'rtl');
          }
          next.side = side;
        }
        const seen = a.bottom >= v.top && a.right >= v.left && a.top <= v.bottom && a.left <= v.right;
        const y = seen ? next.y : parseFloat(p.style.top) - y0 - dy;
        if (seen) { side = next.side; p.dataset.side = next.side; }
        if (seen && natural && next.maxHeight !== undefined) { setRoom(next.maxHeight); size = { w: p.offsetWidth, h: p.offsetHeight }; }
        pos = { x: next.x + x0, y: y + y0 };
        p.style.left = `${pos.x}px`; p.style.top = `${pos.y}px`;
        const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
        p.style.transformOrigin = `${Math.min(Math.max(ax - next.x, 0), size.w)}px ${Math.min(Math.max(ay - y, 0), size.h)}px`;
      };
      own?.observe(p, { box: 'border-box' });
      /* an element anchor is placed again on resize (above); a point, against where it was in the document */
      const refit = () => {
        /* in view, it is placed in full, from its height without the room cap; out of view it moves across only and
           keeps the cap it has */
        const a = point(), v = viewRect();
        const seen = a.bottom >= v.top && a.right >= v.left && a.top <= v.bottom && a.left <= v.right;
        const restore = seen ? keep() : () => {};
        placedIn = v; fitHeight(placedIn);
        if (seen) unroom();
        /* a new height cap may change its height: a point out of view keeps the edge that meets it there */
        const h = p.offsetHeight, dy = (h - size.h) * edge().ky;
        size = { w: p.offsetWidth, h }; again(dy, false, seen);
        restore();
      };
      /* The visual viewport (a pinch zoom, a phone's keyboard) moves and resizes without the window's events. When
         its size on the screen (width and height times scale) changes, the room itself has changed (the keyboard came
         up or went down, the browser's toolbars): the panel is placed again in the next frame, as a window resize
         places it. A pinch zoom or a pan leaves that size as it is: the panel stays on its anchor, as during a scroll
         (an anchor that moves in the panel's frame is followed; nothing flips or is pulled into the view), and a
         point stays where it is in the document. */
      const vv = window.visualViewport;
      /* Placed again for a change of the view: in full, unless a window resize already placed it in this view (then
         a scroll's place is written). One that began to follow while the change waited (provisional) is placed as it
         asked to be, not on the side its first measure chose */
      let provisional = false;
      const placeForView = () => {
        const full = me!.full || provisional; me!.full = false;
        /* an anchor inside another panel may have moved with it: measured afresh */
        if (!full && !inPanel && sameView(viewRect(), placedIn)) { flush(); return; }
        if (provisional) { provisional = false; if (!owed) side = asked.current.split('-')[0] as typeof side; }
        if (target) replace(); else refit();
      };
      const onView = (e: Event) => {
        /* the change counted first: a panel an onClose opens below is placed after the panels around it move */
        const k = classify(e);
        if (k.resized) { viewChanged(e, false); toFrame(); }
        if (lost()) { pending = null; leave(); return; }
        /* zoomed back out: the height cap taken zoomed in grows back with what is shown, in the frame (a cap is not
           made smaller while zooming in: the reader chose to see less) */
        if (vv!.height > capH + 0.5) { capDue = true; schedule(); }
        /* followed as during a scroll, even when it is to be placed again: that frame may find it placed already */
        if (!target) return;
        pending = inPanel ? 'measure' : measure();
        schedule();
      };
      if (target) {
        ro?.observe(target, { box: 'border-box' });
        /* and what is around it, up to the page: what grows or goes before it there resizes one of these */
        for (let up = composedParent(target); up && up !== document.documentElement; up = composedParent(up)) if (up.localName !== 'slot') ro?.observe(up);
        if (strip) ro?.observe(strip);
        window.addEventListener('scroll', onScroll, { capture: true, passive: true });
        /* a scroll inside a shadow root does not leave it: heard on each root the anchor is in */
        for (const r of shadowRoots) r.addEventListener('scroll', onScroll, { capture: true, passive: true });
      }
      const follower = onFollow(owner, target, placeForView, () => { if (target) replace(); else refit(); });
      me = follower.f; provisional = me.placed < 0;
      if (provisional) toFrame();
      vv?.addEventListener('resize', onView); vv?.addEventListener('scroll', onView);
      unfollow = () => {
        pending = null; queued = false; follower.off(); dropFrames(owner);
        probe?.remove(); probe = null; ro?.disconnect(); own?.disconnect();
        window.removeEventListener('scroll', onScroll, true);
        for (const r of shadowRoots) r.removeEventListener('scroll', onScroll, true);
        vv?.removeEventListener('resize', onView); vv?.removeEventListener('scroll', onView);
      };
      /* a copy of the rect: the app may change its DOMRect */
      anchored.current = { at: to, rect: new DOMRect(r.x, r.y, r.width, r.height), to: follow, leave, placement,
        /* another placement: placed again in full from the side now asked for, and the panels inside it after it. With
           its anchor out of sight it waits, following it as it is, until the anchor is back */
        turn: (w) => {
          owed = null;
          if (target && lost()) { leave(); return; }
          if (target && unseen()) { owed = w; return; }
          side = w.split('-')[0] as typeof side; align = alignOf(w);
          if (target) replace();
          else {
            const a = point(), v = viewRect();
            if (seenIn(a, v)) refit(); else { unroom(); p.dataset.side = side; putBeside(a, v); }
          }
          /* which edges of the scroll areas around the anchor clip it, for where it is now */
          p.style.clipPath = ''; p.style.visibility = '';
          inside = insideNow(); clip();
          placeTree(p, shifted);
        } };
      anchorOf.set(p, el); openPanels.add(p);
      return at;
    };
    const at = follow(anchor);
    for (const k of ['pointerdown', 'mousedown'] as const) document.addEventListener(k, outside, true);
    release.set(() => {
      leaving.delete(p);
      pop();
      unfollow();
      anchored.current = null;
      anchorOf.delete(p); openPanels.delete(p);
      for (const k of ['pointerdown', 'mousedown'] as const) document.removeEventListener(k, outside, true);
      unhear(); unwatch();
      if (release.quiet()) return;
      const b = home();
      /* closed because a strip scrolled the anchor out of sight, with the focus in the panel, on the anchor (a select
         keeps it there) or nowhere: the strip may take the focus somewhere in view (the Composer's field) rather than
         to the anchor it hid; focus already moved elsewhere stays */
      const strip = outOf, act = document.activeElement;
      outOf = null;
      if (strip?.isConnected && act && (containsDeep(p, act) || act === document.body || (el && holdsFocus(el)))) {
        const ev = new Event('sg-anchor-out', { cancelable: true });
        strip.dispatchEvent(ev);
        if (ev.defaultPrevented) return;
      }
      if (focusFirst && b && (containsDeep(p, document.activeElement) || document.activeElement === document.body)) {
        b.focus({ preventScroll: true });
        /* refused (hidden, or in a part that went inert meanwhile): into the topmost modal still open, rather than to
           nothing as this panel goes (#372). Only while the focus went nowhere: taken, and moved on by the app's own
           focus handler, it stays where the app put it */
        const now = document.activeElement;
        if (!isFocused(b) && (!now || now === document.body || containsDeep(p, now))) {
          const m = modalCover(document.body, p), f = m && (focusables(m).find((x) => !containsDeep(p, x)) ?? m);
          f?.focus({ preventScroll: true });
        }
      }
    /* shown again (#79): back in the stack; then, in the queue that places the panels outermost first, placed against
       its anchor afresh (or closed, the anchor gone: checked there, after the rest of the commit's effects), and the
       focus back in the panel if it went nowhere meanwhile (after the placement, which may make it visible again) */
    }, {
      hide: () => {
        /* where the focus is as it hides, read before the layer is set aside (which may move portals) */
        { const d = deepActive(); if (d instanceof HTMLElement && d !== p && containsDeep(p, d)) lastIn = d; }
        hidden.current = true; pop.pause(true);
        hadFocus = !!lastIn && containsDeep(p, document.activeElement); moved = false;
        if (hadFocus) document.addEventListener('focusin', onMoved, true);
        /* taken down (or hidden): its way back, for an overlay that opened as it left (see wayBack) */
        if (focusFirst) leaving.set(p, { el: containsDeep(p, deepActive()) ? deepActive() : null, to: home, was: anchorOf.get(p) ?? recorded.get(p)?.el ?? null, at: stamp() });
      },
      show: () => {
        hidden.current = false;
        /* from here on, focus moves are the showing's own (the panels around this one, shown after it) */
        unwatch();
        leaving.delete(p);
        pop.pause(false);
        const cur = anchored.current;
        replaceOnReveal(cur?.at instanceof HTMLElement ? cur.at : null, () => {
          const c = anchored.current;
          if (!c || hidden.current) return;
          if (c.at instanceof HTMLElement && (!c.at.isConnected || c.at.getClientRects().length === 0)) {
            c.leave(); return;
          }
          c.to(c.at);
          /* not under a dialog opened above it meanwhile, whose opening hid this panel's portal */
          /* the focus gone nowhere; or in this panel as it was hidden, and not put anywhere by the reader since (the
             panels around this one, shown again with it, put it in themselves: they do not know of this one) */
          /* not under a layer above it that has the focus (another menu opened as this one was shown) */
          const a = document.activeElement;
          if (focusFirst && (!a || a === document.body || (hadFocus && !moved)) && !heldAbove(p) && !p.closest('[aria-hidden="true"]')) {
            const last = lastIn && containsDeep(p, lastIn) && !closestDeep(lastIn, '[inert]') && !lastIn.matches(':disabled') && !lastIn.matches('[aria-disabled="true"]') ? lastIn : null;
            /* taken, even if a focus handler then moved it on (where it went stays). Refused (hidden or gone): the first */
            let took = !!last && isFocused(last);   /* already there: focusing it again fires nothing */
            const mark = () => { took = true; };
            last?.addEventListener('focus', mark);
            last?.focus({ preventScroll: true });
            last?.removeEventListener('focus', mark);
            if (!took && !(last && isFocused(last))) focusFirst(p);
          }
        });
      },
    });
    /* not when an overlay opened inside it (its effects came first) has the focus, or a modal is shown above (#104) */
    if (!heldAbove(p)) focusFirst?.(p);
    /* unfold away from the anchor: the axis pointing away from it starts flatter */
    const vertical = at.side === 'top' || at.side === 'bottom';
    /* a panel as wide as its field blooms from near that width: from 0.6 it set out well inside the field and swung as
       far past its sides; its liveliness is in the unfolding (#610 R-253) */
    const field = anchorOf.get(p), wide = vertical && field instanceof HTMLElement && Math.abs(p.offsetWidth - field.getBoundingClientRect().width) <= 2;   /* as drawn, which its width was set from */
    const grown = bloomIn(p, { x: at.originX, y: at.originY }, vertical ? [wide ? 0.92 : 0.6, 0.3] : [0.3, 0.6], 'pop');
    /* a panel opened from inside it meanwhile was placed against an anchor still growing with it: placed again */
    return grown.then(() => { if (openPanels.has(p)) placeTree(p, {}); });
  }, () => {
    release.run();
    const vertical = (panel.current!.dataset.side ?? 'bottom').match(/top|bottom/);
    /* folded into its anchor in 150 ms (design-language 1 and 5), quicker than a panel folding where it is */
    return bloomOut(panel.current!, vertical ? [0.7, 0.45] : [0.45, 0.7], 150);
  }, release);
  /* leaving: no longer reachable by Tab or the pointer while it folds away. In the commit that closes it, so before
     the browser's Tab that follows a Tab handled above */
  useIsoLayoutEffect(() => { if (!open) panel.current?.setAttribute('inert', ''); }, [open]);
  /* the app points the open panel elsewhere. Away from the element it was placed against: that is no longer its
     anchor, as when the anchor leaves the layout, and it closes. From a point or none (a ref that was still null
     when it opened, a context menu's point moved): it is placed against the new anchor, and follows it if it is an
     element. A new point at the place it was placed against is the same anchor. None is not a new anchor: the panel
     keeps the anchor it has (an element closes it when it leaves the layout). `anchor={ref.current}` reads none
     whenever React has the ref detached, as while Suspense hides the page and in the render that shows it again
     (#79), and that render cannot be told from an app's own none. */
  useEffect(() => {
    const cur = anchored.current;
    if (!open || !cur || anchor === cur.at || hidden.current) return;   /* not one already closing, nor one set aside */
    if (anchor == null) return;
    if (cur.at instanceof HTMLElement) { cur.leave(true); return; }
    if (!(anchor instanceof HTMLElement) && sameRect(cur.rect, rectOf(anchor))) return;
    cur.to(anchor);
  }, [anchor]);
  /* the app asks for another placement while it is open (#607 R-204). Set aside, it takes it when shown again */
  useEffect(() => {
    const cur = anchored.current;
    if (!open || !cur || hidden.current || cur.placement === placement) return;
    cur.placement = placement; cur.turn(placement);
  }, [placement]);   // eslint-disable-line react-hooks/exhaustive-deps
  return { panel, ...life };
}

