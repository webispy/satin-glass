import { duration } from '@satin-glass/tokens';
import { prefersReducedMotion } from './motion';
import { shadowRootsOf } from './overlay';

/* Light-following glass: every registered glass surface carries a soft highlight that sits where a mouse or pen is.
   A finger lights nothing: it covers the spot it presses, and a wide glow switching on under it and fading out as it
   lifts reads as a flash; the press-in answers a tap (design-language.md §1). One passive pointermove listener, rAF-batched, rects cached until scroll/resize.
   The highlight is moved with a transform on a composited pseudo-element, so moving it never repaints the glass.

   Per frame the work is kept to what changes: --sg-hx/-hy/-hk are registered (@property, not inherited, so a write
   restyles the glass and its sheen, not its whole subtree); all rects are read before anything is written (no forced
   layout per surface); a surface out of the light's reach is written when its sheen goes out and while it fades,
   then left alone; nested glass (whose sheen the CSS hides) and surfaces under reduced motion are skipped. Which
   surfaces have a light is decided again only when glass is added, removed or moved, the tree inside a surface, a
   glass class, the app bar's state or the reduced-motion setting changes, or after a scroll or resize. [data-sg-lit] marks a sheen that shows or is fading, so only those
   keep a compositing layer (foundation.css). With no surface left, nothing listens. */

type Entry = {
  el: HTMLElement;
  /** the shadow roots it is in, watched for it (see watchRoots) */
  roots: ShadowRoot[];
  rect: DOMRect | null;
  /** the `epoch` in which `off` was decided */
  epoch: number;
  /** no light here: nested glass (its sheen is hidden) or reduced motion */
  off: boolean;
  /** nested glass that holds no slider bubble: its values are never written */
  hidden: boolean;
  /** the values last written ('' until then) */
  k: string; x: string; y: string;
  /** this frame's values */
  nk: string; nx: string; ny: string;
  /** the position as of the last pointer event (what every frame once wrote on every surface), for a key press */
  mx: string; my: string;
  /** held down from the keyboard while its sheen is out of the light's reach (it shows on press, foundation.css) */
  held: boolean;
  /** whether the sheen showed in the last frame; when it went out, and how long it fades (the theme's
      --sg-duration-slow, read in the frame the fade starts) */
  shown: boolean;
  zeroAt: number;
  fade: number;
  lit: boolean;
};
const entries = new Set<Entry>();
const byEl = new WeakMap<HTMLElement, Entry>();
let raf = 0, px = -1e4, py = -1e4, pending = false, dirty = true, bound = false, epoch = 0, moved = false;
let wake: ReturnType<typeof setTimeout> | null = null;
let mo: MutationObserver | null = null, mq: MediaQueryList | null = null;

const REACH = 220; /* px outside the surface where the light still glows on its rim */
const ZERO = (0).toFixed(3);
const BUBBLE = '.sg-slider__bubble';
const GLASS = `.sg-glass, ${BUBBLE}`;

/* mirrors foundation.css: `.sg-glass:not(:where(.sg-appbar[data-transparent-top][data-at-top]) > *)
   .sg-glass:not(.sg-slider__bubble)::after { display: none }` */
function nested(el: HTMLElement): boolean {
  if (!el.classList.contains('sg-glass') || el.classList.contains('sg-slider__bubble')) return false;
  for (let a = el.parentElement?.closest('.sg-glass'); a; a = a.parentElement?.closest('.sg-glass')) {
    if (!a.parentElement?.matches('.sg-appbar[data-transparent-top][data-at-top]')) return true;
  }
  return false;
}
/* the sheen fades over the theme's --sg-duration-slow (foundation.css), which a theme may change */
function fadeOf(el: HTMLElement): number {
  const v = getComputedStyle(el).getPropertyValue('--sg-duration-slow').trim();
  const m = /^(\d*\.?\d+)(ms|s)$/.exec(v);
  return m ? parseFloat(m[1]) * (m[2] === 's' ? 1000 : 1) : duration.slow;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function frame() {
  pending = false;
  const t = now();
  /* a frame after a pointer event: the position every frame used to write on every surface */
  const pointer = moved; moved = false;
  /* read everything first … */
  for (const e of entries) {
    if (e.epoch !== epoch || dirty) {
      /* the page changed (not a scroll): the roots it is in may have too */
      if (e.epoch !== epoch) rewatch(e);
      e.epoch = epoch;
      /* nested glass hides its own sheen, but a slider's value bubble inside it takes the values it is given
         (controls.css); reduced motion (forced by the theme, or the system): no light chasing the pointer */
      e.hidden = nested(e.el) && !e.el.querySelector(BUBBLE);
      e.off = e.hidden || prefersReducedMotion(e.el);
      if (e.off) e.rect = null;
    }
    if (!e.off && (dirty || !e.rect)) e.rect = e.el.getBoundingClientRect();
    let k = 0, x = 0, y = 0;
    const r = e.rect;
    if (!e.off && r) {
      x = px - r.left; y = py - r.top;
      const dx = Math.max(r.left - px, 0, px - r.right), dy = Math.max(r.top - py, 0, py - r.bottom);
      const d = Math.hypot(dx, dy);
      k = d >= REACH ? 0 : 1 - d / REACH;
    }
    e.nk = (k * k).toFixed(3); e.nx = `${x.toFixed(1)}px`; e.ny = `${y.toFixed(1)}px`;
    if (pointer && !e.off) { e.mx = e.nx; e.my = e.ny; }
    const shown = !e.off && (e.nk !== ZERO || e.held);
    /* the sheen goes out: it fades over the length the theme gives now */
    if (e.shown && !shown) { e.zeroAt = t; e.fade = fadeOf(e.el); }
    e.shown = shown;
  }
  dirty = false;
  /* … then write, and only what changed */
  let next = Infinity;
  for (const e of entries) {
    const ks = e.nk;
    const fading = !e.shown && t - e.zeroAt < e.fade;
    /* the sheen follows the pointer while it shows and while it fades out, as before (measured again, so a card
       that moves under a still pointer leaves the glow with the pointer); held from the keyboard out of the light's
       reach, it sits where the last pointer event put it, and with no pointer event yet, far off as the pointer is */
    if (!e.off && (e.shown || fading)) {
      const far = e.held && ks === ZERO && e.mx !== '';
      const x = far ? e.mx : e.nx, y = far ? e.my : e.ny;
      if (x !== e.x) { e.el.style.setProperty('--sg-hx', x); e.x = x; }
      if (y !== e.y) { e.el.style.setProperty('--sg-hy', y); e.y = y; }
    }
    /* written once even when it starts dark, so a registered glass never takes its outer glass's value
       (controls.css passes the values down to a slider's bubble); hidden nested glass is never written */
    if (ks !== e.k && !(e.hidden && e.k === '')) { e.el.style.setProperty('--sg-hk', ks); e.k = ks; }
    if (e.shown || fading) {
      if (!e.lit) { e.el.setAttribute('data-sg-lit', ''); e.lit = true; }
      if (fading) next = Math.min(next, e.zeroAt + e.fade);
    } else if (e.lit) { e.el.removeAttribute('data-sg-lit'); e.lit = false; }
  }
  /* one more frame once the last fade is over, to let its layer go */
  if (wake) { clearTimeout(wake); wake = null; }
  if (next < Infinity) wake = setTimeout(() => { wake = null; schedule(); }, Math.ceil(next - t) + 1);
}
const schedule = () => { if (bound && !pending) { pending = true; raf = requestAnimationFrame(frame); } };
/* a finger is no light: its touches move nothing, and its leaving (after every lift) does not put out a mouse's light
   on a device that has both. No frame, no write and no sheen layer for a tap (lit by a tap, the glass under it made
   and dropped its layer, which iOS Safari showed as a flash) */
const onMove = (ev: PointerEvent) => {
  if (ev.pointerType === 'touch') return;
  if (ev.type === 'pointermove') onPressMove(ev);
  px = ev.clientX; py = ev.clientY; moved = true;
  schedule();
};
const onLeave = (ev: Event) => {
  if ((ev as PointerEvent).pointerType === 'touch') return;
  px = py = -1e4; moved = true; schedule();
};
/* A press gathers the light (foundation.css: pressable glass at full strength while :active or .is-pressed, only
   with [data-sg-press-light]): set on the registered pressable glass a mouse or pen presses, or a key presses (below),
   in the same event, and taken off when the last press holding it ends. A touch sets nothing, so a tapped glass only
   presses in. Each press is held by its pointer (its id) or by the keyboard ('key'), so one press ending leaves
   another's light; a pointer whose release was missed (let go outside the window) lets go at its next move, a
   context menu or a lost capture, and the keyboard's when the focus leaves */
const pressLit = new Map<HTMLElement, Set<number | 'key'>>();
/* the elements the event passed through, slots and shadow hosts included */
const pathOf = (ev: Event): Element[] => {
  const path = ev.composedPath?.();
  if (path?.length) return path.filter((n): n is Element => n instanceof Element);
  const out: Element[] = [];
  for (let n: Element | null = ev.target instanceof Element ? ev.target : null; n; n = n.parentElement) out.push(n);
  return out;
};
const lightPress = (n: Element, by: number | 'key') => {
  const el = n as HTMLElement, e = byEl.get(el);
  /* glass the stylesheet keeps flat (nested) shows no sheen to gather */
  if (!e || e.hidden || !el.classList.contains('sg-pressable')) return false;
  const owners = pressLit.get(el);
  if (owners) { owners.add(by); return true; }
  pressLit.set(el, new Set([by])); el.setAttribute('data-sg-press-light', '');
  return true;
};
const unlightPress = (by?: number | 'key') => {
  for (const [el, owners] of pressLit) {
    if (by !== undefined) { owners.delete(by); if (owners.size) continue; }
    el.removeAttribute('data-sg-press-light'); pressLit.delete(el);
  }
};
const lights = (ev: PointerEvent) => ev.pointerType === 'mouse' || ev.pointerType === 'pen';
const onPress = (ev: PointerEvent) => {
  if (!lights(ev) || ev.button !== 0) return;
  for (const n of pathOf(ev)) lightPress(n, ev.pointerId);
};
const onPressEnd = (ev: PointerEvent) => { if (lights(ev)) unlightPress(ev.pointerId); };
/* a move with the main button up: its release went elsewhere (outside the window) */
const onPressMove = (ev: PointerEvent) => { if (pressLit.size && lights(ev) && !(ev.buttons & 1)) unlightPress(ev.pointerId); };
/* the focus left the control a key holds down (its keyup may land elsewhere), or a context menu took the press */
const onFocusOut = () => { unlightPress('key'); unhold(); };
const unlightPressAll = () => { unlightPress(); unhold(); };
/* A key press (Space) shows the sheen of a pressable glass at full strength (foundation.css), where its values put
   it. Every frame used to write every surface's position, so it showed where the pointer is (often far off, or
   nowhere when the pointer had left the window); a surface the light has not reached since then is given that
   position for as long as the key is held. Before any pointer event it is given the far position the pointer starts
   at, so a keyboard-only press shows no glow (the registered initial would put it on the top edge). */
const PRESS = new Set([' ', 'Enter']);
const onKeyDown = (ev: KeyboardEvent) => {
  if (!PRESS.has(ev.key)) return;
  for (const n of pathOf(ev)) {
    const e = byEl.get(n as HTMLElement);
    if (e && n.classList.contains('sg-pressable')) {
      lightPress(n, 'key');
      if (!e.held) { e.held = true; schedule(); }
    }
  }
};
const unhold = () => { for (const e of entries) if (e.held) { e.held = false; schedule(); } };
/* the window lost focus: no press goes on */
const release = () => { unlightPress(); unhold(); };
const onKeyUp = (ev: KeyboardEvent) => { if (PRESS.has(ev.key)) { unlightPress('key'); unhold(); } };
/* a scroll or resize moves the surfaces under a pointer that may be still: one that shows the sheen is measured
   again in a frame (it fades out, or follows), the others only when the pointer next moves */
const invalidate = () => { dirty = true; for (const e of entries) if (e.lit) { schedule(); return; } };
/* which surfaces have a light may have changed: decide again, now, for a pointer that is not moving too */
const reconsider = () => { epoch++; schedule(); };
const RELEVANT = /\bsg-(glass|slider__bubble|appbar)\b/;
const holdsGlass = (n: Node) => n.nodeType === 1 && ((n as Element).matches(GLASS) || (n as Element).querySelector(GLASS) !== null);
const inSurface = (n: Node) => {
  for (let a: Node | null = n; a; a = a.parentNode) if (byEl.has(a as HTMLElement)) return true;
  return false;
};
const some = (list: NodeList, f: (n: Node) => boolean) => { for (let i = 0; i < list.length; i++) if (f(list[i])) return true; return false; };
const onMutate = (records: MutationRecord[]) => {
  for (const r of records) {
    /* glass (or a slider's bubble) added, removed or moved, or the tree inside a surface changed; a glass class
       turned on or off; the app bar's state; the theme's reduced motion. Nodes coming and going elsewhere (a log,
       a virtual table, a chart) do not change which surfaces have a light. */
    if (r.type === 'childList'
      ? some(r.addedNodes, holdsGlass) || some(r.removedNodes, holdsGlass) || inSurface(r.target)
      : r.attributeName !== 'class'
        || RELEVANT.test(`${(r.target as Element).getAttribute('class') ?? ''} ${r.oldValue ?? ''}`)) { reconsider(); return; }
  }
};

const WATCH: MutationObserverInit = {
  subtree: true, childList: true, attributes: true, attributeOldValue: true,
  attributeFilter: ['class', 'data-sg-reduce-motion', 'data-at-top', 'data-transparent-top'],
};
/* the shadow roots glass is in, each with how many surfaces in it: the page's observer and scroll listener do not
   see inside them. Let go of with the last surface in it */
const roots = new Map<ShadowRoot, number>();
const watchRoots = (el: Element, mine = shadowRootsOf(el)): ShadowRoot[] => {
  for (const sr of mine) {
    const n = roots.get(sr) ?? 0;
    roots.set(sr, n + 1);
    if (n) continue;
    mo?.observe(sr, WATCH);
    sr.addEventListener('scroll', invalidate, { passive: true, capture: true });
    /* focus moving inside a shadow root does not reach the window */
    sr.addEventListener('focusout', onFocusOut, { passive: true, capture: true });
  }
  return mine;
};
const unwatchRoots = (mine: ShadowRoot[]) => {
  let dropped = false;
  for (const sr of mine) {
    const n = (roots.get(sr) ?? 1) - 1;
    if (n > 0) { roots.set(sr, n); continue; }
    roots.delete(sr); dropped = true;
    sr.removeEventListener('scroll', invalidate, { capture: true });
    sr.removeEventListener('focusout', onFocusOut, { capture: true });
  }
  /* an observer cannot stop watching one node: watched again from the start, without the roots let go of */
  if (dropped && mo) {
    onMutate(mo.takeRecords());
    mo.disconnect();
    mo.observe(document.documentElement, WATCH);
    for (const sr of roots.keys()) mo.observe(sr, WATCH);
  }
};
/* the surface moved into other shadow roots (re-slotted, or into a widget built detached) since: watched there */
function rewatch(e: Entry) {
  const now = shadowRootsOf(e.el);
  if (now.length === e.roots.length && now.every((r, i) => r === e.roots[i])) return;
  const was = e.roots;
  e.roots = watchRoots(e.el, now);
  unwatchRoots(was);
}
function bind() {
  if (bound || typeof window === 'undefined') return;
  bound = true;
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerdown', onMove, { passive: true });
  window.addEventListener('pointerdown', onPress, { passive: true, capture: true });
  window.addEventListener('pointerup', onPressEnd, { passive: true, capture: true });
  window.addEventListener('pointercancel', onPressEnd, { passive: true, capture: true });
  window.addEventListener('lostpointercapture', onPressEnd, { passive: true, capture: true });
  window.addEventListener('contextmenu', unlightPressAll, { passive: true, capture: true });
  window.addEventListener('focusout', onFocusOut, { passive: true, capture: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  window.addEventListener('scroll', invalidate, { passive: true, capture: true });
  window.addEventListener('resize', invalidate, { passive: true });
  window.addEventListener('keydown', onKeyDown, { passive: true, capture: true });
  window.addEventListener('keyup', onKeyUp, { passive: true, capture: true });
  window.addEventListener('blur', release);
  if (typeof MutationObserver !== 'undefined') {
    mo = new MutationObserver(onMutate);
    mo.observe(document.documentElement, WATCH);
  }
  if (typeof matchMedia === 'function') {
    mq = matchMedia('(prefers-reduced-motion: reduce)');
    mq.addEventListener?.('change', reconsider);
  }
}
function unbind() {
  if (!bound) return;
  bound = false;
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerdown', onMove);
  window.removeEventListener('pointerdown', onPress, { capture: true });
  window.removeEventListener('pointerup', onPressEnd, { capture: true });
  window.removeEventListener('pointercancel', onPressEnd, { capture: true });
  window.removeEventListener('lostpointercapture', onPressEnd, { capture: true });
  window.removeEventListener('contextmenu', unlightPressAll, { capture: true });
  window.removeEventListener('focusout', onFocusOut, { capture: true });
  document.documentElement.removeEventListener('pointerleave', onLeave);
  window.removeEventListener('scroll', invalidate, { capture: true });
  window.removeEventListener('resize', invalidate);
  window.removeEventListener('keydown', onKeyDown, { capture: true });
  window.removeEventListener('keyup', onKeyUp, { capture: true });
  window.removeEventListener('blur', release);
  mo?.disconnect(); mo = null;
  for (const r of roots.keys()) { r.removeEventListener('scroll', invalidate, { capture: true }); r.removeEventListener('focusout', onFocusOut, { capture: true }); }
  roots.clear();
  mq?.removeEventListener?.('change', reconsider); mq = null;
  if (wake) { clearTimeout(wake); wake = null; }
  if (pending) { cancelAnimationFrame(raf); pending = false; }
  unlightPress();
  px = py = -1e4; moved = false; dirty = true; epoch++;
}

/** Registers a glass element for the pointer light. Returns an unregister function. */
export function attachLight(el: HTMLElement): () => void {
  if (byEl.has(el)) return () => {};
  bind();
  const e: Entry = {
    el, roots: [], rect: null, epoch: -1, off: false, hidden: false, k: '', x: '', y: '', nk: ZERO, nx: '', ny: '', mx: '', my: '',
    held: false, shown: false, zeroAt: -Infinity, fade: duration.slow, lit: false,
  };
  entries.add(e); byEl.set(el, e);
  /* detached too: a widget built before its host is in the page is already in its shadow root */
  e.roots = watchRoots(el);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(invalidate) : null;
  ro?.observe(el);
  return () => {
    if (!entries.delete(e)) return;
    byEl.delete(el); ro?.disconnect();
    /* leave the element as it was before, so a later attach starts from the CSS initial values it assumes */
    el.style.removeProperty('--sg-hx'); el.style.removeProperty('--sg-hy'); el.style.removeProperty('--sg-hk');
    el.removeAttribute('data-sg-lit');
    if (pressLit.delete(el)) el.removeAttribute('data-sg-press-light');
    unwatchRoots(e.roots);
    if (!entries.size) unbind();
  };
}

/** Call after layout changes that do not resize or scroll (e.g. an element moved by a transform, or into another
    theme). */
export const invalidateLight = () => { invalidate(); reconsider(); };
