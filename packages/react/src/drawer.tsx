/* Drawer (0.5): a panel that comes in from a side edge over the page — filters, details, a form beside a list.
   Always modal: a named dialog over a scrim, focus kept inside (it starts on the element marked data-autofocus,
   else the body's first control, else the close button), the page under it inert (the layer stack), focus back to
   the opener when it closes. For side content that stays, use Sidebar.
   It answers the hand like Sheet does sideways: it enters from its edge at the smooth spring's pace with the gentle
   one's damping (the gentle spring, a sheet's, dragged a wide panel in too slowly; it does not swing past its edge); dragged toward that
   edge it follows the finger 1:1 (resisting the other way), and on release either leaves from where it is (past a
   third of its width, or flicked) or settles back on the smooth spring. Reduced motion: it fades in place and does
   not follow the drag. `side` is logical: 'end' is the right edge in a left-to-right page, the left in RTL.
   side="top" / "bottom" dock it to that edge (a console, a log, a tool panel): it spans the width, is `height` tall
   (default half the screen), its body scrolls, and its header is what you drag toward the edge to put it away.
   Content that rises from the bottom to be read or filled in (sized to itself, with a grabber) is a Sheet; a list of
   actions is an ActionSheet.
   `resizable` (top / bottom): a grip on the free edge sets the height - dragged, it follows 1:1 and stops at minHeight
   / maxHeight (default: the header plus a few lines / the screen); pressed without dragging, it steps the height
   through the smallest, the default (defaultHeight, else half the screen) and the largest, round again (WCAG 2.5.7); it
   is a focusable separator (Up / Down by 16 px, Home / End). The header still drags the drawer away. The height is kept
   across openings (uncontrolled), or controlled with height + onHeightChange. */
import { forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { animate, drag, fade, firstStop, inLayerAbove, prefersReducedMotion, pushLayer, springTiming, trapFocus, timing, easing, motionFor } from '@satin-glass/core';
import { cx, mergeRefs, releaseSeed, resisted, useIsoLayoutEffect, useStableId, useLatest } from './utils';
import { Portal, useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { IconButton } from './button';
import { CloseIcon } from './icons';
import { enterEdge, exitEdge, scrimAt, scrimIn, track, useOverlayLifecycle, usePanelScroll, useRelease, useSwipeAnswer, useSwipeRelease, type CloseReason } from './overlay-hooks';
import { useMessages, useWordLang } from './messages';
import { shownSlot } from './badge-slot';
import { animationsOf } from './waapi';
import { useDevWarning } from './dev-warning';

type DrawerBase = Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'role' | 'children' | 'aria-label'> & {
  open: boolean;
  onClose: (reason: CloseReason) => void;
  /** header buttons before the title */
  leading?: ReactNode;
  /** header buttons after the title, before the close button */
  trailing?: ReactNode;
  children?: ReactNode;
  /** a click on the scrim or a swipe towards the edge closes it (default true); Escape and the close button always do.
      A touch swipes a side drawer from anywhere on it; a mouse or a pen drags it by its header, so that pressing in
      the body selects text; a top or bottom drawer is dragged by its header either way */
  dismissible?: boolean;
  labels?: { close?: string; resize?: string };
};
type Length = number | string;
type Fixed = {
  /** top / bottom only: a grip on the free edge lets the user set the height between `minHeight` and `maxHeight`, by
      dragging it, with Up / Down (16 px) and Home / End, or by pressing it without dragging, which steps through the
      smallest, the default (`defaultHeight`, else half the screen) and the largest */
  resizable?: false; minHeight?: never; maxHeight?: never; defaultHeight?: never; onHeightChange?: never;
};
/** top / bottom only: the user sets the height with a grip on the free edge (onHeightChange gets px) */
type Resizable = {
  /** top / bottom only: a grip on the free edge lets the user set the height between `minHeight` and `maxHeight`, by
      dragging it, with Up / Down (16 px) and Home / End, or by pressing it without dragging, which steps through the
      smallest, the default (`defaultHeight`, else half the screen) and the largest */
  resizable: true;
  /** the minimum height the grip allows (default: the header plus a few lines) */
  minHeight?: Length;
  /** the maximum height the grip allows (default: the screen) */
  maxHeight?: Length;
} & (
  | {
      /** the height of a top / bottom drawer: px or any CSS length (default half the screen); with `resizable`, set it
          to control the height (use with `onHeightChange`) */
      height: Length; defaultHeight?: never;
      /** called with the new height in px when the user resizes it; required when `resizable` is true and `height` is
          set (the height is then controlled) */
      onHeightChange: (height: number) => void }
  | {
      height?: never;
      /** the starting height when uncontrolled; what the user sets is kept while the drawer stays mounted */
      defaultHeight?: Length;
      /** called with the new height in px when the user resizes it; required when `resizable` is true and `height` is
          set (the height is then controlled) */
      onHeightChange?: (height: number) => void }
);
/** Which edge a Drawer opens from, and how far it reaches from that edge (a number is px, a string any CSS length;
    never more than the screen allows) */
export type DrawerPlacement =
  /** 'end' (default) or 'start', following the writing direction; width default 360 px */
  | (Fixed & {
      /** the edge it comes in from: 'end' (default) or 'start' follow the writing direction; 'top' and 'bottom' span the
      full width */
      side?: 'start' | 'end';
      /** the width of a start / end drawer: px or any CSS length (default 360). On a screen where it would leave less
          than 44 px of page beside it, it takes the full width less its 12 px margins */
      width?: Length; height?: never })
  /** from the top or bottom edge, the full width; height default half the screen */
  | ({
      /** the edge it comes in from: 'end' (default) or 'start' follow the writing direction; 'top' and 'bottom' span the
      full width */
      side: 'top' | 'bottom'; width?: never } & ((Fixed & {
      /** the height of a top / bottom drawer: px or any CSS length (default half the screen); with `resizable`, set it
          to control the height (use with `onHeightChange`) */
      height?: Length }) | Resizable));
/** a drawer needs a name: a visible title, or an aria-label */
export type DrawerProps = DrawerBase & DrawerPlacement & ({
  /** the heading in the header; it names the drawer (without one, `aria-label` is required) */
  title: ReactNode; 'aria-label'?: never;
} | { title?: never; 'aria-label': string });

/* a drag that starts on a form control, a slider or inside something that scrolls sideways belongs to that */
const ownsDrag = (t: EventTarget | null, panel: HTMLElement) => {
  for (let e = t as HTMLElement | null; e && e !== panel; e = e.parentElement) {
    if (e.matches('input, textarea, select, [role="slider"], [contenteditable="true"], [data-sg-nodrag]')) return true;
    const ox = getComputedStyle(e).overflowX;
    if ((ox === 'auto' || ox === 'scroll') && e.scrollWidth > e.clientWidth + 1) return true;
  }
  return false;
};

/** A modal panel that opens from an edge of the screen. When it opens, focus moves to the element marked
    `data-autofocus`, otherwise to the first control in its body, and failing that to its close button (never to the
    header's other buttons, such as Reset). Tab stays inside it, and the buttons of the toasts
    shown over it. When it closes,
    focus goes back to the control that had it before, if that can still take it. */
export const Drawer = /* @__PURE__ */ forwardRef<HTMLDivElement, DrawerProps>(function Drawer(props, ref) {
  const { open, onClose, side = 'end', title, leading, trailing, children, width = 360, dismissible = true, labels, className, style, 'aria-label': ariaLabel, 'aria-labelledby': labelledBy } = props;
  /* the panel takes the app's other attributes: everything but the drawer's own options */
  const { open: _o, onClose: _c, side: _s, title: _t, leading: _l, trailing: _tr, children: _ch, width: _w, height: _h, dismissible: _d, labels: _lb, className: _cn, style: _st, 'aria-label': _al, 'aria-labelledby': _alb,
    resizable: _r, minHeight: _mn, maxHeight: _mx, defaultHeight: _dh, onHeightChange: _oh, ...rest } = props as DrawerBase & Resizable & { side?: string; width?: Length; height?: Length; title?: ReactNode; 'aria-label'?: string };
  const m = useMessages(), lang = useWordLang(), dir = rest.dir === 'rtl' || rest.dir === 'ltr' ? rest.dir : undefined;
  const { resizable, minHeight, maxHeight, defaultHeight, onHeightChange } = props as DrawerBase & Resizable;
  /* the height: controlled, or what the user last set (kept while the drawer stays mounted), or the given one */
  const [ownH, setOwnH] = useState<number | null>(null);
  const height: Length = props.height ?? ownH ?? defaultHeight ?? '50dvh';
  const grip = useRef<HTMLDivElement>(null);
  const top = side === 'top' || side === 'bottom';   /* docked to a horizontal edge: it moves along y */
  const panel = useRef<HTMLDivElement>(null), scrim = useRef<HTMLDivElement>(null);
  const id = useStableId('sg-drawer');
  const lightRef = useGlassLight();
  const panelRef = useMemo(() => mergeRefs(ref, panel, lightRef), [ref, lightRef]);
  const scroller = usePanelScroll();
  const release = useRelease(panel);
  const swiped = useRef(false);
  const fling = useSwipeRelease(open), ask = useSwipeAnswer(open);
  const close = useLatest(onClose);
  const canSwipe = useLatest(dismissible);
  /* (as the wrapper that places it is written: the panel's own dir="auto" is its words') +1 when the drawer sits on the right (or bottom) edge and leaves that way, -1 on the left (or top) */
  const sign = (p: HTMLElement) => (top ? (side === 'bottom' ? 1 : -1) : (side === 'end') !== (getComputedStyle(p.parentElement ?? p).direction === 'rtl') ? 1 : -1);
  const offscreen = (p: HTMLElement) => (side === 'top' ? 'translateY(calc(-100% - 16px - env(safe-area-inset-top, 0px)))'
    : side === 'bottom' ? 'translateY(calc(100% + 16px + env(safe-area-inset-bottom, 0px)))'
    : `translateX(calc(${sign(p) * 100}% + ${sign(p) * 16}px))`);
  const shift = (v: number) => (top ? `translateY(${v}px)` : `translateX(${v}px)`);

  /* the grip: the panel's height between its bounds (px); the free edge is the top of a bottom drawer */
  const px = (v: Length | undefined, p: HTMLElement, fallback: number) => {
    if (v === undefined) return fallback;
    if (typeof v === 'number') return v;
    /* measured inside the panel (its custom properties apply) in a box as tall as the wrapper's content box (what a
       percentage of the panel's own height is of) */
    const wrap = p.parentElement!, cs = getComputedStyle(wrap);
    const room = wrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const box = document.createElement('div'), probe = document.createElement('div'), fill = document.createElement('div');
    box.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;top:0;left:0;width:1px;height:${room}px`;
    probe.style.cssText = `height:${v};overflow:hidden`; fill.style.height = '1px';
    /* a length the browser does not take falls back: one it rejects outright (no height set), or one that comes to
       nothing at layout (a missing var(): the probe is as tall as what is in it); a valid 0 is 0 */
    if (!probe.style.height) return fallback;
    probe.appendChild(fill); box.appendChild(probe); p.appendChild(box);
    const h = probe.offsetHeight; fill.style.height = '2px'; const auto = probe.offsetHeight !== h; box.remove();
    return auto ? fallback : h;
  };
  const bounds = (p: HTMLElement) => {
    const wrap = p.parentElement!, cs = getComputedStyle(wrap);
    const room = wrap.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const head = p.querySelector<HTMLElement>('.sg-drawer__header')?.offsetHeight ?? 56;
    /* never below the header and the grip, so the grip (and the close button) stays in reach */
    const floor = head + (grip.current?.offsetHeight ?? 0);
    const lo = Math.min(room, Math.max(floor, px(minHeight, p, floor + 48)));
    return { lo, hi: Math.max(lo, Math.min(room, px(maxHeight, p, room))) };
  };
  /* the grip's value as drawn and its range, which always holds it (a bound lowered under it while open: it says so until
     it is moved) */
  const gripOf = (p: HTMLElement) => { const now = Math.round(p.offsetHeight), b = bounds(p); return { now, lo: Math.min(b.lo, now), hi: Math.max(b.hi, now) }; };
  const commit = (h: number) => { if (props.height === undefined) setOwnH(h); onHeightChange?.(h); };
  /* the drag is set up as the drawer opens: it reads the bounds and the callbacks of the latest commit (#498) */
  const live = useLatest({ bounds, gripOf, commit, height: props.height, limits: `${minHeight}|${maxHeight}`, css: typeof minHeight === 'string' || typeof maxHeight === 'string' });
  /* a controlled height the user changed, told to the app: back to the app's own, which its next render changes when it
     takes the new one (a refused one left no render to write the old one back) */
  const settleH = (p: HTMLElement) => { const v = live.current.height; if (v !== undefined) p.style.setProperty('--_h', typeof v === 'number' ? `${v}px` : v); };
  const growSign = side === 'bottom' ? -1 : 1;   /* a bottom drawer grows as its top edge goes up */
  const onGripKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const p = panel.current; if (!p) return;
    const { lo, hi } = bounds(p), now = p.offsetHeight;
    const k = e.key;
    /* Up / Down move the edge that way: up grows a bottom drawer and shrinks a top one */
    const next = k === 'ArrowUp' ? now - 16 * growSign : k === 'ArrowDown' ? now + 16 * growSign : k === 'Home' ? lo : k === 'End' ? hi : null;
    if (next === null) return;
    e.preventDefault();
    const h = Math.round(Math.min(hi, Math.max(lo, next)));
    p.style.setProperty('--_h', `${h}px`); commit(h); settleH(p);
  };
  const [gripNow, setGripNow] = useState<{ now: number; lo: number; hi: number } | null>(null);
  /* a press on the grip that does not drag (a tap, a click, a head pointer) steps the height to the next of the
     smallest, the drawer's default (defaultHeight, else half the screen) and the largest, round again from the largest:
     resizing without dragging (WCAG 2.5.7). Through commit only: a controlled drawer shows what the app sets. A press
     counts while it stays within 4 px and no drag took it; one cancelled, or cut short as the drawer hides or closes,
     does not, nor does one that wandered and came back. A click with no press before it (assistive input) steps. */
  /* one press at a time, decided at its own release: a second pointer on the grip makes it no press. The click a
     pointer sends after it (detail 1 and up) is swallowed; a click with detail 0, or with no pointer press just
     before it, is assistive input and steps. */
  const press = useRef<{ ok: boolean; off: () => void; pid: number } | null>(null);
  const settled = useRef(-Infinity);   /* when the last press was released (stepped or not): its click is not a new one */
  const endPress = (released = false) => { const q = press.current; if (q) { q.off(); press.current = null; if (released) settled.current = performance.now(); } };
  const voidPress = () => { if (press.current) press.current.ok = false; };
  /* a press the drawer's close cuts off (#493): its own listeners go with the close, but its release is still awaited
     and settles it, so the click a pointer sends after it, on the same panel opened again, is not taken for a new
     press that steps the height */
  const awaiting = useRef<(() => void) | null>(null);   /* stops waiting for that release (also when the drawer goes) */
  const dropPress = () => {
    const q = press.current;
    voidPress(); endPress();
    if (!q) return;
    awaiting.current?.();
    const stop = () => { removeEventListener('pointerup', done, true); removeEventListener('pointercancel', done, true); awaiting.current = null; };
    const done = (m: PointerEvent) => { if (m.pointerId === q.pid) { settled.current = performance.now(); stop(); } };
    addEventListener('pointerup', done, true); addEventListener('pointercancel', done, true);
    awaiting.current = stop;
  };
  useEffect(() => () => awaiting.current?.(), []);
  const step = () => {
    const p = panel.current;
    if (!p || !open) return;   /* nothing to step on a drawer on its way out */
    const { lo, hi } = bounds(p), now = Math.round(p.offsetHeight);
    const at = (v: number) => Math.round(Math.min(hi, Math.max(lo, v)));
    const stops = [...new Set([at(lo), at(px(defaultHeight ?? '50dvh', p, (lo + hi) / 2)), at(hi)])].sort((a, b) => a - b);
    const next = stops.find((v) => v > now) ?? stops[0];
    if (next !== now) commit(next);
  };
  const stepRef = useLatest(step);
  const onGripDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (press.current) { voidPress(); return; }
    const pid = e.pointerId, sx = e.clientX, sy = e.clientY;
    const far = (m: PointerEvent) => Math.hypot(m.clientX - sx, m.clientY - sy) > 4;
    const move = (m: PointerEvent) => { if (m.pointerId === pid && far(m)) voidPress(); };
    const up = (m: PointerEvent) => {
      if (m.pointerId !== pid) return;
      const q = press.current, go = !!q && q.ok && !far(m);
      endPress(true);
      if (go) stepRef.current();
    };
    const cancel = (m: PointerEvent) => { if (m.pointerId === pid) { voidPress(); endPress(); } };
    addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', cancel, true);
    press.current = { ok: true, pid, off: () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', cancel, true); } };
  };
  /* the grip gone (unmounted, or no longer resizable) mid-press: the press goes with it */
  useIsoLayoutEffect(() => () => { press.current?.off(); press.current = null; }, [side, resizable]);
  const onGripClick = (e: { detail: number }) => {
    if (e.detail === 0 || (!press.current && performance.now() - settled.current >= 1000)) step();
  };

  /* the drags: the one that dismisses, and the grip's. Bound as the drawer opens, and again when its side or its grip
     changes while it is open (#602 R-159): the axis, and the grip itself, are another's then */
  const bind = (p: HTMLElement) => {
    let quiet = false, s = sign(p), x = 0, raw = 0, began: Element | null = null;
    /* a side drawer is swiped anywhere sideways by touch; by a mouse or a pen only by its header, as a top or bottom
       one is by anything (its body scrolls up and down): there a press and a move select text (#602 R-035) */
    const extent = () => (top ? p.offsetHeight : p.offsetWidth);
    const back = (v: number) => {
      p.style.transform = '';
      if (scrim.current) scrim.current.style.opacity = '';
      const seed = releaseSeed(prefersReducedMotion(p) ? 0 : v, x, 0);
      if (seed !== null && !quiet) track(p, animate(p, [{ transform: shift(x) }, { transform: 'none' }], 'smooth', springTiming('smooth', p, { initialVelocity: seed })));
      x = 0; raw = 0;
    };
    const off = drag(p, {
      axis: top ? 'y' : 'x', threshold: 6,
      start: (i) => {
        const byHeader = top || i.event.pointerType !== 'touch';
        const go = canSwipe.current && !prefersReducedMotion(p) && !ownsDrag(i.event.target, p)
          && (!byHeader || !!(i.event.target as HTMLElement).closest?.('.sg-drawer__header') && !(i.event.target as HTMLElement).closest('button, a, input'));
        if (go) { began = i.event.target as Element | null; s = sign(p); }   /* the writing direction may have changed since */
        return go;
      },
      move: ({ dx, dy }) => {
        const d = top ? dy : dx;
        raw = d;
        x = s * d > 0 ? d : -s * Math.sqrt(Math.abs(d)) * 2;   /* toward the edge 1:1; the other way resists */
        fling.clear();
        animationsOf(p).forEach((a) => a.cancel());
        p.style.transform = shift(x);
        scrimAt(scrim.current, Math.max(0, 1 - (s * x) / (extent() * 1.2)));
      },
      /* a cancelled gesture (the system took the pointer) springs back: only a release dismisses. What follows a
         release goes on at the speed the panel was drawn moving at (after the resistance): the exit opens at it, the
         spring back starts with it; a cancelled one starts from rest (reduced motion has no drag) */
      end: ({ vx, vy }, cancelled) => {
        const pv = top ? vy : vx, v = s * raw > 0 ? pv : resisted(pv, raw);
        if (!cancelled && canSwipe.current && (s * x > extent() * 0.3 || s * pv > 900)) { swiped.current = true; fling.arm(top ? { x: 0, y: v } : { x: v, y: 0 }, began, p); ask(() => close.current('swipe'), () => { swiped.current = false; back(v); }); return; }
        back(cancelled ? 0 : v);
      },
    });
    /* the grip: the free edge follows the pointer 1:1, between the bounds; it stops there, nothing springs */
    let h0 = 0, v0 = '', wrote = '', lim = { lo: 0, hi: 0 }, limOf = '', sizing = false, e0 = 0;
    /* read again where the app changes them, the header its height or the window its size, mid-drag; a CSS length every
       time (what a var() or a vw comes to may change with none of these) */
    const limits = () => { const k = `${live.current.limits}|${p.querySelector<HTMLElement>('.sg-drawer__header')?.offsetHeight}|${innerWidth}|${innerHeight}`; if (k !== limOf || live.current.css) { limOf = k; lim = live.current.bounds(p); } return lim; };
    const edge = () => { const r = p.getBoundingClientRect(); return side === 'bottom' ? r.top : r.bottom; };
    /* from 4 px on it is a drag (short of that a press steps the height, above): from there the edge follows 1:1 from where
       the press began; the entrance runs on until then */
    const offGrip = resizable && grip.current ? drag(grip.current, {
      axis: 'y', threshold: 4,
      start: () => { h0 = p.offsetHeight; v0 = p.style.getPropertyValue('--_h'); wrote = ''; limOf = ''; limits(); sizing = false; e0 = edge(); },
      move: ({ dy }) => {
        if (!sizing) {
          sizing = true; voidPress();
          /* the edge goes back under the pointer, where it was pressed: taken mid-entrance, the entrance's offset goes
             (and it may have moved on while the pointer held still); the height may have changed meanwhile too */
          animationsOf(p).forEach((a) => a.cancel()); h0 = p.offsetHeight - growSign * (edge() - e0);
          p.dataset.resizing = '';
        }
        /* the app set a new height meanwhile (a controlled one): that is the height a cancel goes back to */
        const now = p.style.getPropertyValue('--_h'); if (now !== (wrote || v0)) v0 = now;
        limits();
        const h = Math.min(lim.hi, Math.max(lim.lo, h0 + growSign * dy)); wrote = `${h.toFixed(1)}px`; p.style.setProperty('--_h', wrote);
        setGripNow({ now: Math.round(h), lo: lim.lo, hi: lim.hi });
      },
      /* cancelled (hidden mid-resize, #79, or the system took the pointer): back to the height it started at, and the
         app is not told of a height nobody let go at */
      end: (_, cancelled) => {
        delete p.dataset.resizing;
        if (cancelled) {
          if (p.style.getPropertyValue('--_h') === wrote) p.style.setProperty('--_h', v0);
          if (wrote) setGripNow(live.current.gripOf(p));
          return;
        }
        limits();
        const h = Math.round(Math.min(lim.hi, Math.max(lim.lo, p.offsetHeight))); p.style.setProperty('--_h', `${h}px`); live.current.commit(h); settleH(p); setGripNow(live.current.gripOf(p));
      },
    }) : Object.assign(() => {}, { cancel() {} });
    return {
      cancel: () => { off.cancel(); offGrip.cancel(); },
      off: () => { off(); offGrip.cancel(); offGrip(); },
      rest: () => { x = 0; raw = 0; },
      /* a drag under way let go with no spring back: the panel is on another side, where the old offset means nothing */
      drop: () => { quiet = true; off.cancel(); offGrip.cancel(); },
    };
  };
  const gestures = useRef<ReturnType<typeof bind> | null>(null);
  const boundOn = useRef(side);
  useIsoLayoutEffect(() => {
    const p = panel.current, g = gestures.current, same = boundOn.current === side;
    boundOn.current = side;
    if (!p || !g) return;
    if (same) g.cancel(); else g.drop();   /* a drag under way is cancelled, as by the system */
    g.off();
    gestures.current = bind(p);
  }, [side, resizable]);   // eslint-disable-line react-hooks/exhaustive-deps

  const { mounted, stray, keep } = useOverlayLifecycle(open, (from) => {
    const p = panel.current!;
    swiped.current = false;
    fling.clear();
    scrimIn(scrim.current);
    const pop = pushLayer(() => { fling.decline(); close.current('escape'); }, true, p);
    /* first focus: what the app marks (data-autofocus), else the body's first control, else the close button. Not the
       header's own buttons (Reset, before the content it acts on) nor the resize grip */
    const body = p.querySelector<HTMLElement>('.sg-drawer__body');
    /* a mark on a disabled or inert element is passed over, for a later one (one with tabIndex -1, a heading say, is
       taken); one that still does not take the focus (hidden) gives way to the next of these */
    const ways = [
      ...[...p.querySelectorAll<HTMLElement>('[data-autofocus]')].filter((m) => !m.matches(':disabled') && !m.closest('[inert]')),
      body && firstStop(body), p.querySelector<HTMLElement>('[data-sg-close]'),
    ].filter((e): e is HTMLElement => !!e);
    const trap = trapFocus(p, ways[0] ?? null, from);
    /* until one takes it; not when an overlay opened inside this one holds it (a Dialog open with it from the start,
       its effects first, in its own portal, #104) */
    const held = () => p.contains(document.activeElement) || inLayerAbove(p, document.activeElement);
    for (const w of ways.slice(1)) { if (held()) break; w.focus({ preventScroll: true }); }
    scroller.reveal(p.contains(document.activeElement) ? document.activeElement as HTMLElement : trap.first, true);
    gestures.current = bind(p);
    if (resizable) setGripNow({ now: p.offsetHeight, ...bounds(p) });
    /* hidden mid-drag or mid-resize (#79): the gesture is cancelled (its release would land elsewhere) and the drawer
       shown again at rest */
    /* closed mid-resize: the resize is cancelled before the grip's listeners go (its end takes the height back to where
       it started and the mark of a resize away: a drawer reopened during its exit is the same panel, and the toasts
       hold still while one is marked, #469) */
    release.set(() => { dropPress(); pop(); trap(); gestures.current?.off(); gestures.current = null; }, { hide: () => { dropPress(); gestures.current?.cancel(); fling.clear(); pop.pause(true); }, show: () => { gestures.current?.rest(); swiped.current = false; p.style.transform = ''; delete p.dataset.resizing; if (scrim.current) scrim.current.style.opacity = ''; pop.pause(false); scroller.reveal(trap.resume()); } });
    /* the smooth spring's pace with the gentle one's damping: quick, and it does not swing past its edge (a panel
       docked to an edge that overshoots opens a gap there); re-opened mid-exit, from where it is (#106) */
    const m = motionFor(p);
    return enterEdge(p, offscreen(p), { response: m.smooth.response, damping: m.gentle.damping });
  }, () => {
    release.run();
    const p = panel.current!;
    /* an exit: a short ease-in from wherever it is (a release mid-drag, at the speed it was let go at; or closed
       mid-entrance), like the sheet */
    return exitEdge(p, offscreen(p), timing.sheetOut, fling.take(), scrim.current);
  }, release);
  useDevWarning('Drawer', 'no name', ({ namelessPanel }) => namelessPanel(open && mounted, title, labelledBy, ariaLabel));
  /* the grip's value follows the height as drawn: after a press, or a controlled height the app sets; when the app
     declines, the height and the value stay */
  useIsoLayoutEffect(() => {
    const p = panel.current;
    if (!(mounted && top && resizable && p)) return;
    const read = () => setGripNow((was) => {
      const n = gripOf(p);
      return was && was.now === n.now && was.lo === n.lo && was.hi === n.hi ? was : n;
    });
    read();
    /* and whenever the drawn height or the room changes without the option: a new screen size for 50dvh, a height
       capped by it, bounds that follow the screen */
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(p); ro.observe(p.parentElement!);   /* the wrapper: a new screen size moves the bounds */
    const head = p.querySelector('.sg-drawer__header'); if (head) ro.observe(head);   /* and the floor, its height */
    return () => ro.disconnect();
  }, [mounted, side, resizable, String(height), String(minHeight), String(maxHeight)]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!mounted) return null;
  const w = typeof width === 'number' ? `${width}px` : width, h = typeof height === 'number' ? `${height}px` : height;
  const gripEl = top && resizable ? (
    <div ref={grip} className="sg-drawer__grip" role="separator" aria-orientation="horizontal" tabIndex={0} aria-label={labels?.resize ?? m.resize} lang={lang(labels?.resize, m, 'resize')}
      aria-controls={`${id}-b`} aria-valuenow={gripNow?.now} aria-valuemin={gripNow ? Math.round(gripNow.lo) : undefined} aria-valuemax={gripNow ? Math.round(gripNow.hi) : undefined}
      onKeyDown={(e) => { onGripKey(e); const p = panel.current; if (p) setGripNow(gripOf(p)); }}
      onPointerDown={onGripDown} onClick={onGripClick} />
  ) : null;
  return (
    <Portal>
      <div ref={scrim} className="sg-scrim" onMouseDown={(e) => keep(e.nativeEvent)} onClick={(e) => { if (!dismissible || stray(e.nativeEvent)) return; fling.decline(); onClose('backdrop'); }} />
      {/* the side it is on follows the drawer's own direction, as its motion does */}
      <div className="sg-drawer-wrap" data-side={side} dir={dir}>
        <div ref={panelRef} {...rest} role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby={shownSlot(title) ? `${id}-t` : labelledBy} aria-label={shownSlot(title) ? undefined : ariaLabel}
          className={cx('sg-drawer', glassClass('strong', false, 'overlay'), className)} style={{ ...style, ...(top ? { '--_h': h } : { '--_w': w }) } as unknown as CSSProperties}>
          {side === 'bottom' && gripEl}
          <div className="sg-drawer__header">
            {leading}
            {shownSlot(title) ? <h2 id={`${id}-t`} className="sg-drawer__title">{title}</h2> : <span className="sg-drawer__title" />}
            {trailing}
            <IconButton icon={<CloseIcon />} label={labels?.close ?? m.close} lang={lang(labels?.close, m, 'close')} onClick={() => { fling.decline(); onClose('action'); }} data-sg-close />
          </div>
          <div ref={scroller.ref} id={`${id}-b`} className="sg-drawer__body">{children}</div>
          {side === 'top' && gripEl}
        </div>
      </div>
    </Portal>
  );
});
