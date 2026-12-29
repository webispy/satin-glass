/* MediaViewer (0.2): full-screen photos. Opens out of its thumbnail and closes back into it; swipe sideways
   between items, pinch / double-tap / ctrl+wheel / +− to zoom, drag to pan, swipe down to dismiss.
   Every finger-driven value runs on springs that keep their velocity (core Spring), on transform and opacity
   only. Reduced motion: opening, closing and paging by button or key fade; finger-driven motion still follows
   the finger and settles without overshoot. */
import { forwardRef, useContext, useEffect, useMemo, useRef, useState, type HTMLAttributeReferrerPolicy, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { Spring, animate, loop, prefersReducedMotion, pushLayer, trapFocus, timing, easing, isFocused, deepActive, containsDeep, closestDeep, eventOrigin, eventWithin, nativeDragWins } from '@satin-glass/core';
import { chain, cx, mergeRefs, useControllable, useIsoLayoutEffect, useLatest, ProvidedCtx, themeAttrs, WIDGETS } from './utils';
import { Portal, useTheme } from './foundation';
import { IconButton } from './controls';
import { INERT } from './inert';
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon } from './icons';
import { useOverlayLifecycle, useRelease, type CloseReason } from './overlay-hooks';
import { useMessages } from './messages';
import { play, animationsOf } from './waapi';

/** one photo (or rendered item) of a MediaViewer (its `items`) */
export type MediaItem = {
  /** image URL (or use `render` for anything else: an SVG, a canvas, a video) */
  src?: string;
  /** the text alternative: what the item shows, read by screen readers */
  alt: string;
  /** a line shown under the item */
  caption?: ReactNode;
  /** the language of `alt` and `caption` when it is not the viewer's: words a user or an agent wrote. Set as `lang` on
      the photo (or on the text read for a rendered item) and on the caption; the viewer's own words keep the viewer's
      language. Content drawn by `render` sets its own. A BCP 47 tag, such as 'ko' */
  lang?: string;
  /** natural size; read from the image when it loads if not given (render: defaults to 4:3) */
  width?: number;
  /** natural height, with `width` */
  height?: number;
  /** the referrer policy for the request for `src`, as on an `<img>`: 'no-referrer' sends no Referer header
      (default: the page's policy) */
  referrerPolicy?: HTMLAttributeReferrerPolicy;
  /** draws the item in place of an image from `src` */
  render?: () => ReactNode;
};

export type MediaViewerProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role'> & {
  open: boolean;
  onClose: (reason: CloseReason) => void;
  /** the photos (or rendered items), in the order they are paged through */
  items: readonly MediaItem[];
  /** the item shown, from 0 (controlled; use with `onIndexChange`) */
  index?: number;
  /** the item shown first when uncontrolled, from 0 */
  defaultIndex?: number;
  /** called with the new index when the user pages (a swipe, the arrows, the arrow keys) */
  onIndexChange?: (index: number) => void;
  /** the thumbnail item `index` opens out of and closes back into */
  getOrigin?: (index: number) => HTMLElement | null | undefined;
  /** extra buttons in the top bar */
  actions?: ReactNode;
  /** the dialog's name (default "Media viewer") */
  'aria-label'?: string;
  labels?: { close?: string; previous?: string; next?: string };
  className?: string;
};

const GAP = 24, MAX_ZOOM = 4, DOUBLE_TAP_ZOOM = 2.5;
/* no tap to pair with: none is ever within 300 ms of it (a time of 0 was, for a page's first 300 ms) */
const NO_TAP = { t: -Infinity, x: 0, y: 0 };
type Z = { s: number; x: number; y: number };

/* the viewer's own animations carry this id: taking over from an exit cancels those, and an app's animation on the
   viewer (its className) keeps running (#105) */
const OWN = 'sg-media';
const fadeOwn = (x: HTMLElement, a: number, b: number, ms: number) =>
  play(x, [{ opacity: a }, { opacity: b }], { duration: ms, fill: b === 0 ? 'both' : 'backwards', id: OWN }).finished.then(() => undefined, () => undefined);
export const MediaViewer = /* @__PURE__ */ forwardRef<HTMLDivElement, MediaViewerProps>(function MediaViewer({ open, onClose, items, index, defaultIndex = 0, onIndexChange, getOrigin, actions, 'aria-label': labelProp, labels = {}, className, onKeyDown, onFocus, ...rest }, ref) {
  const words = useMessages(), label = labelProp ?? words.mediaViewer;
  const n = items.length;
  const [cur, setCur] = useControllable(index, defaultIndex, onIndexChange);
  /* a whole index in range: a fraction is its item's, and no number the first */
  const at = Math.min(Math.max(0, Math.trunc(cur) || 0), Math.max(0, n - 1));
  const root = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null), backdrop = useRef<HTMLDivElement>(null);
  const rootRef = useMemo(() => mergeRefs(ref, root), [ref]);
  const [box, setBox] = useState({ w: typeof window !== 'undefined' ? innerWidth : 1024, h: typeof window !== 'undefined' ? innerHeight : 768 });
  /* natural sizes read from loaded images, by source: by index they stayed with the position when `items` changed.
     A Map (an object answered "constructor"), kept in a ref and pruned to the sources in `items`: a load adds one
     entry and asks for a render (`setSized`), instead of copying every size the viewer had ever loaded */
  const sizes = useRef(new Map<string, [number, number]>());
  const [, setSized] = useState(0);
  const [chrome, setChrome] = useState(true);
  const [zoomed, setZoomed] = useState(false);
  const release = useRelease(root);
  const close = useLatest(onClose);
  const atRef = useLatest(at);
  /* a swipe down has asked the app to close, and its answer is not in yet (see the gestures) */
  const swiped = useRef(false);
  /* the photo's layer a swipe down has pulled from its place: the one to put back, whatever item is shown by then */
  const pulled = useRef<HTMLElement | null>(null);
  /* closing: a gesture still under way (begun before the close) is let go where it is, with no release: it moves,
     pages and closes nothing more, in this opening or the next (#369). The photo's way back starts from where it is */
  const abandon = useRef<() => void>(() => {});
  const hiddenThumb = useRef<HTMLElement | null>(null);
  /* each opening's number: an exit that ends after the viewer was opened again (#105) leaves the new opening's
     thumbnail and focus alone */
  const opening = useRef(0);
  /* a gesture under way is let go of when the viewer is hidden (#105): set by the gestures' effect */
  const dropGesture = useRef<() => void>(() => {});
  /* photos are looked at in the dark: the viewer is always the dark theme, in the contrast its theme asks for (with no
     theme, the standard one) */
  const { contrast } = useTheme();
  const dark = themeAttrs('dark', useContext(ProvidedCtx) ? contrast : 'standard');

  /* the item's own size first: another slide of the same source may have a different one */
  const natural = (i: number): [number, number] => {
    const it = items[i];
    if (it?.width && it.height) return [it.width, it.height];
    return (it?.src !== undefined ? sizes.current.get(it.src) : undefined) ?? [4, 3];
  };
  useIsoLayoutEffect(() => {
    const m = sizes.current;
    if (!m.size) return;
    const keep = new Set(items.map((it) => it.src));
    m.forEach((_, k) => { if (!keep.has(k)) m.delete(k); });
  }, [items]);
  const fit = (i: number) => { const [w, h] = natural(i); const k = Math.min(box.w / w, box.h / h); return { fw: w * k, fh: h * k }; };
  const pitch = box.w + GAP;

  /* the live layers of the current slide */
  const layer = (i = atRef.current) => root.current?.querySelector<HTMLElement>(`[data-sg-slide="${i}"] .sg-media__dismiss`) ?? null;
  const frame = (i = atRef.current) => root.current?.querySelector<HTMLElement>(`[data-sg-slide="${i}"] .sg-media__frame`) ?? null;

  /* ---------------------------------------------------------------- springs (velocity carries across retargets) */
  const z = useRef<Z>({ s: 1, x: 0, y: 0 });
  const zs = useRef<{ s: Spring; x: Spring; y: Spring } | null>(null);
  const zTo = useRef<Z | null>(null);   /* where a zoom under way is going */
  const tx = useRef<Spring | null>(null);
  const stopZ = useRef<() => void>(() => {}), stopT = useRef<() => void>(() => {});
  const paintZ = () => { const f = frame(); if (f) f.style.transform = z.current.s === 1 && !z.current.x && !z.current.y ? '' : `translate(${z.current.x}px, ${z.current.y}px) scale(${z.current.s})`; };
  const paintT = (x: number) => { if (track.current) track.current.style.transform = `translateX(${x}px)`; };
  const bounds = (s: number) => { const { fw, fh } = fit(atRef.current); return { mx: Math.max(0, (fw * s - box.w) / 2), my: Math.max(0, (fh * s - box.h) / 2) }; };
  const clampZ = (t: Z): Z => { const s = Math.min(MAX_ZOOM, Math.max(1, t.s)); const { mx, my } = bounds(s); return { s, x: Math.min(mx, Math.max(-mx, t.x)), y: Math.min(my, Math.max(-my, t.y)) }; };
  const springZ = (target: Z, kind: 'snappy' | 'smooth' = 'snappy') => {
    stopZ.current();
    const el = root.current;
    if (!zs.current) zs.current = { s: new Spring(z.current.s, kind, el), x: new Spring(z.current.x, kind, el), y: new Spring(z.current.y, kind, el) };
    const sp = zs.current;
    (['s', 'x', 'y'] as const).forEach((k) => { sp[k].set(kind, el); sp[k].value = z.current[k]; sp[k].target = target[k]; });
    setZoomed(target.s > 1.01);
    zTo.current = target;
    const off = loop((dt) => {
      sp.s.step(dt); sp.x.step(dt); sp.y.step(dt);
      z.current = { s: sp.s.value, x: sp.x.value, y: sp.y.value };
      if (sp.s.settled && sp.x.settled && sp.y.settled) { z.current = { ...target }; zTo.current = null; paintZ(); return false; }
      paintZ();
    });
    stopZ.current = () => { zTo.current = null; off(); };
  };
  const resetZ = () => { stopZ.current(); zs.current = null; z.current = { s: 1, x: 0, y: 0 }; root.current?.querySelectorAll<HTMLElement>('.sg-media__frame').forEach((f) => { f.style.transform = ''; }); setZoomed(false); };
  const trackTo = (i: number, velocity = 0) => {
    stopT.current();
    const el = root.current;
    const target = -i * pitch;
    if (!tx.current) tx.current = new Spring(target, 'smooth', el);
    const sp = tx.current;
    sp.set('smooth', el); sp.target = target; sp.velocity += velocity;
    stopT.current = loop((dt) => { sp.step(dt); paintT(sp.value); if (sp.settled) { sp.jump(target); paintT(target); return false; } });
  };
  /* zoom about a point (stage coordinates, origin at the centre) */
  const zoomAt = (cx: number, cy: number, s: number, kind: 'snappy' | 'smooth' = 'snappy') => {
    const k = s / z.current.s;
    springZ(clampZ({ s, x: cx - (cx - z.current.x) * k, y: cy - (cy - z.current.y) * k }), kind);
  };

  /* ---------------------------------------------------------------- paging */
  /* the track follows the committed index, never the one asked for: a controlled parent may keep its `index`
     (the photo then stayed on the next slide while the caption, counter and names said the old one). `go` asks;
     the effect below moves the track once the index is known, with the motion of what asked (a swipe's velocity),
     and an index changed from outside pages the same way. */
  const asked = useRef<{ how: 'key' | 'swipe'; velocity: number } | null>(null);
  const [, ask] = useState(0);
  const go = (i: number, how: 'key' | 'swipe' = 'key', velocity = 0) => {
    if (i < 0 || i >= n || i === atRef.current) { trackTo(atRef.current, velocity); return; }
    asked.current = { how, velocity };
    setCur(i);
    ask((k) => k + 1);   /* a render even when the parent declines, so the track settles back */
  };
  const page = (i: number, how: 'key' | 'swipe', velocity: number, far = false) => {
    resetZ();
    /* only the item and its two neighbours are mounted, so a move of more than one item (Home, End, an index set
       from outside) would slide through empty stage: it fades in place instead, as reduced motion does */
    if (far || (how === 'key' && prefersReducedMotion(root.current))) {
      /* a large movement: fade the new item in place */
      stopT.current(); tx.current?.jump(-i * pitch); paintT(-i * pitch);
      /* unless the index moved on again before the frame: that item is a neighbour now, sliding away */
      const g = opening.current;   /* not on an opening that began since (closed and opened again before the frame) */
      requestAnimationFrame(() => { const l = atRef.current === i && opening.current === g ? layer(i) : null; if (l) fadeOwn(l, 0, 1, timing.appear); });
    } else trackTo(i, velocity);
  };
  /* the thumbnail of the open item stays hidden: the photo has "left" it */
  const hideThumb = (i: number) => {
    if (hiddenThumb.current) hiddenThumb.current.style.visibility = '';
    /* no item, no thumbnail: an app's `i => thumbs.get(items[i].src)` would throw */
    const t = i < items.length ? getOrigin?.(i) ?? null : null;
    if (t) t.style.visibility = 'hidden';
    hiddenThumb.current = t;
  };
  const hideThumbNow = useLatest(hideThumb);   /* the committed getOrigin (#498) */
  /* after every commit: another item can come to this index, and an item's thumbnail be another element */
  const followThumb = () => { if ((at < n ? getOrigin?.(at) ?? null : null) !== hiddenThumb.current) hideThumb(at); };
  useEffect(() => { if (open) followThumb(); });

  /* ---------------------------------------------------------------- size */
  useIsoLayoutEffect(() => { stopT.current(); tx.current?.jump(-atRef.current * pitch); paintT(-atRef.current * pitch); }, [box.w, box.h]);
  /* a new stage, or the photo's own size read as it loads, has other bounds: a zoomed photo goes inside them, and a zoom
     under way to where they allow */
  const [nw, nh] = n ? natural(at) : [0, 0];
  useIsoLayoutEffect(() => {
    if (!open) return;   /* closing: the exit starts from what is drawn */
    if (zTo.current) springZ(clampZ(zTo.current));
    else if (z.current.s > 1) { z.current = clampZ(z.current); paintZ(); }
  }, [box.w, box.h, nw, nh]);

  /* ---------------------------------------------------------------- open / close */
  /* the photo as its thumbnail shows it: scaled to cover the thumbnail and cropped to it, corners and all (a crop of a
     different shape, or a whole photo shrunk inside it, snapped to the thumbnail at the last frame). Clips are in the
     layer's own coordinates: it fills the stage with the photo centred. */
  const origin = (i: number, b = box) => {
    const t = getOrigin?.(i);
    if (!t) return null;
    const r = t.getBoundingClientRect();
    if (r.width < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return null;
    const { fw, fh } = fit(i);
    const k = Math.max(r.width / fw, r.height / fh), vw = r.width / k, vh = r.height / k;
    const rad = (parseFloat(getComputedStyle(t).borderTopLeftRadius) || 0) / k;
    return {
      transform: `translate(${(r.left + r.width / 2 - b.w / 2).toFixed(2)}px, ${(r.top + r.height / 2 - b.h / 2).toFixed(2)}px) scale(${k.toFixed(5)})`,
      clip: `inset(${((b.h - vh) / 2).toFixed(2)}px ${((b.w - vw) / 2).toFixed(2)}px round ${rad.toFixed(2)}px)`,
      /* the open end: the whole stage (a zoomed photo spills past its frame; nothing lies past the stage) */
      full: 'inset(0px 0px round 0px)',
    };
  };
  const { mounted } = useOverlayLifecycle(open, (opener) => {
    const el = root.current!;
    opening.current++;
    swiped.current = false; pulled.current = null; setChrome(true);
    /* lock first, then measure: the lock takes the page's scrollbar away and the stage widens */
    const pop = pushLayer(() => close.current('escape'), true, el);
    /* the release is registered at once: anything below that throws (an app's getOrigin) still gives back the
       page's scroll and focus */
    let trap: (() => void) & { resume?: () => void } = () => {};
    /* hidden while open (#79): the thumbnail it opened from shows again in the page meanwhile, and is hidden again
       (the photo is back over it) when the viewer is shown */
    release.set(() => { pop(); trap(); stopZ.current(); stopT.current(); }, {
      hide: () => { dropGesture.current(); pop.pause(true); if (hiddenThumb.current) hiddenThumb.current.style.visibility = ''; },
      show: () => { pop.pause(false); trap.resume?.(); hideThumbNow.current(atRef.current); },   /* the latest getOrigin */
    });
    const st = stage.current!; const b = { w: st.clientWidth, h: st.clientHeight };
    if (b.w !== box.w || b.h !== box.h) setBox(b);
    /* at 1, the frames too: an entrance again for an opening that never closed (Activity shows it again, #104) left a
       photo drawn zoomed that the keys took to be at 1 (#105) */
    resetZ();
    tx.current = new Spring(-atRef.current * (b.w + GAP), 'smooth', el); paintT(-atRef.current * (b.w + GAP));
    trap = trapFocus(el, el.querySelector<HTMLElement>('[data-sg-close]'), opener);
    hideThumb(atRef.current);
    const l = layer();
    backdrop.current!.style.opacity = '';
    /* opened again while the exit still runs (#105): the exit's animations hold their end (the photo folded into its
       thumbnail, the backdrop and the bars faded out), which would apply again once the entrance let go. Each part
       is taken from where it is drawn and the exit's animations are stopped, so the viewer turns round */
    /* the viewer's own animations only (OWN): not an app's on its className, nor the bars' CSS transitions */
    const own = (x: Element) => animationsOf(x).filter((a) => a.id === OWN);
    const held = (x: Element | null | undefined) => {
      const running = x ? own(x) : [];
      if (!x || !running.length) return null;
      const cs = getComputedStyle(x), o = parseFloat(cs.opacity);
      const at = { transform: cs.transform || 'none', clip: cs.clipPath || 'none', opacity: Number.isFinite(o) ? o : 1 };
      running.forEach((a) => a.cancel());
      return at;
    };
    const was = { el: held(el), layer: held(l), backdrop: held(backdrop.current) };
    /* the photo closed was another (opened again on its neighbour): its slide keeps its folded end too. A swipe's
       transform, left inline for the exit to start from, would show again once the entrance let go */
    el.querySelectorAll<HTMLElement>('.sg-media__dismiss').forEach((x) => { if (x !== l) own(x).forEach((a) => a.cancel()); x.style.transform = ''; });
    /* a zoomed photo was easing back to 1 as it closed: from there to 1, not at once */
    el.querySelectorAll<HTMLElement>('.sg-media__frame').forEach((f) => { const w = held(f); if (w && w.transform !== 'none') play(f, [{ transform: w.transform }, { transform: 'none' }], { duration: 220, easing: easing.move, fill: 'backwards', id: OWN }); });
    const chromeEls = [...el.querySelectorAll<HTMLElement>('.sg-media__bar, .sg-media__caption, .sg-media__nav')].map((x) => [x, held(x)] as const);
    /* no item to open out of (`items` empty): the viewer fades in with its bar */
    if (prefersReducedMotion(el) || !l) return fadeOwn(el, was.el?.opacity ?? 0, 1, timing.appear);
    if (was.el && was.el.opacity < 1) fadeOwn(el, was.el.opacity, 1, timing.appear);   /* a reduced-motion exit, cut short */
    const from = origin(atRef.current, b);
    fadeOwn(backdrop.current!, was.backdrop?.opacity ?? 0, 1, 220);
    chromeEls.forEach(([x, w]) => fadeOwn(x, w?.opacity ?? 0, 1, 200));
    if (was.layer) {
      /* to the whole stage: an inset in flight ends as an inset, whether or not the thumbnail can still be found */
      const full = 'inset(0px 0px round 0px)', clip = was.layer.clip === 'none' ? full : was.layer.clip;
      return animate(l, [{ transform: was.layer.transform, clipPath: clip, opacity: was.layer.opacity }, { transform: 'none', clipPath: full, opacity: 1 }], 'smooth', { id: OWN }).finished.then(() => undefined, () => undefined);
    }
    if (from) return animate(l, [{ transform: from.transform, clipPath: from.clip }, { transform: 'none', clipPath: from.full }], 'smooth', { id: OWN }).finished.then(() => undefined, () => undefined);
    return animate(l, [{ transform: 'scale(0.92)', opacity: 0 }, { transform: 'none', opacity: 1 }], 'smooth', { id: OWN }).finished.then(() => undefined, () => undefined);
  }, () => {
    const before = deepActive();
    release.run();
    abandon.current();
    /* where the focus trap gave focus back (the opener: the first thumbnail pressed, not the one you are on now);
       none when it was elsewhere already (moved there while the viewer was hidden, #79) */
    const after = deepActive(), returned = after !== before ? after : null;   /* the controls themselves, inside a shadow root too */
    const el = root.current!, gen = opening.current;
    followThumb();   /* the item changed as it closed */
    /* the photo folds back into the thumbnail of the item you were on: focus lands there too (once visible). Opened
       again before this ends (#105), the new opening has that thumbnail hidden and the focus: they are left to it */
    const restore = () => {
      if (opening.current !== gen) return;
      const t = hiddenThumb.current;
      if (t) t.style.visibility = '';
      hiddenThumb.current = null;
      const a = deepActive();
      /* the thumbnail takes the focus back only from the viewer, from <body> or from where the trap's release put it
         (the opener coming back). Not from an element outside the viewer focused while it was hidden (#79), nor from
         a modal outside it that the release handed the focus to, and never when a modal now hides the thumbnail.
         Where the focus is decides, not whether the viewer is still mounted: if the app removes the viewer during
         its return, the focus falls to <body> (taken back here) or stays where the app put it (#115) */
      const m = a && !containsDeep(el, a) ? closestDeep(a, '[aria-modal="true"]') : null;
      const handedOn = !!m && !(t && containsDeep(m, t));   /* a modal the thumbnail lies in (a Sheet it was opened from) is home */
      if (t && t.isConnected && !handedOn && !closestDeep(t, '[aria-hidden="true"], [inert]') && (!a || a === document.body || containsDeep(el, a) || a === returned)) t.focus({ preventScroll: true });
    };
    if (prefersReducedMotion(el)) return fadeOwn(el, 1, 0, timing.leave).then(restore);
    const l = layer(), f = frame();
    el.querySelectorAll<HTMLElement>('.sg-media__bar, .sg-media__caption, .sg-media__nav').forEach((x) => fadeOwn(x, +getComputedStyle(x).opacity, 0, 120));
    const bd = backdrop.current!;
    fadeOwn(bd, +getComputedStyle(bd).opacity, 0, 220);
    if (!l) return fadeOwn(el, 1, 0, 160).then(restore);
    const now = getComputedStyle(l).transform;
    const start = now && now !== 'none' ? now : 'none';
    if (f && f.style.transform) play(f, [{ transform: f.style.transform }, { transform: 'none' }], { duration: 220, easing: easing.move, fill: 'both', id: OWN });
    const st = stage.current, to = origin(atRef.current, st ? { w: st.clientWidth, h: st.clientHeight } : box);
    if (to) return play(l, [{ transform: start, clipPath: to.full }, { transform: to.transform, clipPath: to.clip }], { duration: timing.mediaReturn, easing: easing.move, fill: 'both', id: OWN }).finished.then(restore, restore);
    return play(l, [{ transform: start, opacity: 1 }, { transform: `${start === 'none' ? '' : start} scale(0.94)`, opacity: 0 }], { duration: 180, easing: 'ease-in', fill: 'both', id: OWN }).finished.then(restore, restore);
  }, release);
  useEffect(() => () => { if (hiddenThumb.current) hiddenThumb.current.style.visibility = ''; }, []);
  /* the track goes to the committed index: on the paging spring (or the reduced-motion fade) when it changed — by
     the viewer's own paging or from outside (the parent's `index`, `items` shrinking under it) — and back to it
     when a page change was declined (from where a swipe let go) */
  const placedAt = useRef(at);
  /* which item that is: its source, or for one the app draws (`render`) its name. An index alone does not say: the
     item there may be taken away and the next be in its place */
  const shown = items[at] ? items[at].src ?? items[at].alt : undefined;
  const placedItem = useRef(shown);
  /* a page swipe under way keeps the track: set by the gestures' effect */
  const regrip = useRef<() => void>(() => {});
  useIsoLayoutEffect(() => {
    const a = asked.current, moved = placedAt.current !== at, other = moved || placedItem.current !== shown;
    asked.current = null; placedAt.current = at; placedItem.current = shown;
    if (!mounted || !tx.current) return;
    /* A gesture belongs to the item it began on. Another item shown under it (the app's `index`, the items shrinking,
       a key) lets it go where it is, with no release, as hiding the viewer does: what it had moved goes back to rest,
       the zoom it had reached does not pass to the photo that comes, and nothing it would have done on release (a
       page, a close) is done to an item it never touched. So too for another item in the same place (the one shown
       was taken away and the next has its index): it is shown at 1 */
    if (other) dropGesture.current();
    if (other && !moved) resetZ();
    /* closing (with the index changed in the same update, or since): the item is in its place at once, for the
       photo's way back to its thumbnail to start from the stage, not from beside it */
    if (moved && !open) { stopT.current(); tx.current.jump(-at * pitch); paintT(-at * pitch); }
    /* far from where the track is now, not from the last index: two quick steps leave it short of the first */
    else if (moved) page(at, a?.how ?? 'key', a?.velocity ?? 0, Math.abs(tx.current.value / pitch + at) > 1);
    else if (a) trackTo(at, a.velocity);
    /* whatever else this render changed under a page swipe (the count, the stage's width, which the effect above
       answers by putting the track at rest), the track is back under the finger before it is drawn, a held finger
       included: no spring begun here runs on under it */
    regrip.current();
  });
  /* a page button disabled under the focus (its end reached, or the items changed) or taken away (one item left)
     drops the focus to the page, and the arrow keys with it; Chromium does so before this runs, so it is decided
     from the button that had focus, not from where focus is now. It moves to the other page button, else the viewer.
     So does a control an item drew (its `render`) once that item is paged away, its slide inert now or taken away
     with it: that focus moves to the viewer itself, which is where a press on the photo leaves it. Not as the
     viewer closes: the focus goes back to the page from where it is */
  const focused = useRef<HTMLElement | null>(null);
  /* noted as the focus arrives, on the way down to it: a control whose own focus handler stops the event (an item's
     `render`) is noted all the same */
  useEffect(() => {
    const el = root.current;
    if (!mounted || !el) return;
    const on = (e: FocusEvent) => { focused.current = e.target as HTMLElement; };
    /* (the focus the opening gave, or an app's handler moved on from there, came before this) */
    const a = deepActive();
    if (a && a !== el && el.contains(a)) focused.current = a as HTMLElement;
    el.addEventListener('focusin', on, true);
    return () => el.removeEventListener('focusin', on, true);
  }, [mounted]);
  useIsoLayoutEffect(() => {
    const el = root.current, a = document.activeElement;
    /* (closing: the exit gives the focus back from where it is) */
    if (!el || !open) return;
    /* the focus itself, where the browser has left it for now in a slide just turned inert: a control whose focus
       event the item kept to itself was never noted. Else the control last noted */
    const f = a instanceof HTMLElement && el.contains(a) && a.closest('.sg-media__slide[inert]') ? a : focused.current;
    if (!f) return;
    const paged = !!f.closest(f.isConnected ? '.sg-media__slide[inert]' : '.sg-media__slide');
    if (!(paged || (f.isConnected ? (f as HTMLButtonElement).disabled : true)) || !(isFocused(f) || !a || a === document.body)) return;
    const to = (paged ? null : el.querySelector<HTMLElement>('.sg-media__nav:not(:disabled)')) ?? el;
    focused.current = to; to.focus({ preventScroll: true });
  });
  /* the stage's own size, not the window's: the scroll lock takes the page's scrollbar away (and closing gives it
     back) without a resize event, and a box 15 px off put the photo that far from its thumbnail */
  useEffect(() => {
    const st = stage.current;
    if (!open || !st) return;
    const on = () => setBox((b) => (b.w === st.clientWidth && b.h === st.clientHeight ? b : { w: st.clientWidth, h: st.clientHeight }));
    on();
    if (typeof ResizeObserver === 'undefined') { addEventListener('resize', on); return () => removeEventListener('resize', on); }
    const ro = new ResizeObserver(on); ro.observe(st);
    return () => ro.disconnect();
  }, [open, mounted]);

  /* ---------------------------------------------------------------- gestures */
  /* a swipe down that does not close: the photo, the backdrop and the bars go back to rest from where they were let
     go. The backdrop from the opacity it was dragged to, none included */
  const undismiss = () => {
    const l = pulled.current, b = backdrop.current;
    pulled.current = null;
    if (l) { const tr = l.style.transform; l.style.transform = ''; if (tr) animate(l, [{ transform: tr }, { transform: 'none' }], 'smooth', { id: OWN }); }
    if (b) { const o = b.style.opacity; b.style.opacity = ''; if (o !== '' && +o < 1) fadeOwn(b, +o, 1, 160); }
    setChrome(true);
  };
  /* set up once while the viewer is mounted, so a gesture outlives the renders under it: the stage resized, a
     neighbour's image loaded (its size read), the items changed. What it reads of a render (the stage's size, the
     count, and what is worked out from them) it reads as last committed, through `live`; all else it calls reads
     refs only */
  const live = useLatest({ box, n, pitch, bounds, clampZ, trackTo, go, zoomAt });
  useEffect(() => {
    const st = stage.current;
    if (!mounted || !st) return;
    const pts = new Map<number, { x: number; y: number }>();
    type Mode = 'none' | 'pending' | 'pan' | 'page' | 'dismiss' | 'pinch';
    let mode: Mode = 'none', sx = 0, sy = 0, lx = 0, ly = 0, lt = 0, vx = 0, vy = 0, t0 = 0, touch = false;
    let base: Z = z.current, offT = 0, dn = 0, pdx = 0, d0 = 1, c0 = { x: 0, y: 0 }, dy = 0, lastTap = NO_TAP, tapTimer = 0, freed = false, still = false;
    const rel = (x: number, y: number) => { const r = st.getBoundingClientRect(); return { x: x - r.left - r.width / 2, y: y - r.top - r.height / 2 }; };
    const pinchInfo = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), c: rel((a.x + b.x) / 2, (a.y + b.y) / 2) }; };
    const rubber = (v: number, lim: number) => (Math.abs(v) <= lim ? v : Math.sign(v) * (lim + Math.sqrt(Math.abs(v) - lim) * 4));
    const setDismiss = (y: number, x = 0) => {
      const l = layer(); if (!l) return;
      /* the item changed under the swipe: the photo pulled so far is let go, and this one follows the finger */
      if (pulled.current && pulled.current !== l) pulled.current.style.transform = '';
      pulled.current = y || x ? l : null;
      /* finished entrance / settle animations hold their end state (fill): let go of them, the finger rules now.
         Once per gesture: getAnimations() flushes styles, and per move it cost a style recalculation a frame */
      if (!freed) { freed = true; animationsOf(l).forEach((a) => a.cancel()); if (backdrop.current) animationsOf(backdrop.current).forEach((a) => a.cancel()); }
      const h = live.current.box.h;
      const k = 1 - Math.min(0.3, Math.abs(y) / (h * 1.6));
      l.style.transform = y || x ? `translate(${x}px, ${y}px) scale(${k})` : '';
      if (backdrop.current) backdrop.current.style.opacity = String(Math.max(0, 1 - Math.abs(y) / (h * 0.55)));
    };
    /* the track under a page swipe, `dx` from where it began. From the item's place as it is now: the stage's width
       and the count may change under the finger, and a spring sent to the new place gives way to it.
       `offT` is how far from its item's place the track was caught (a swipe begun while it still settled), in items:
       at another width it is as far between the same two */
    const drag = (dx: number) => {
      const { n, pitch } = live.current, i = atRef.current;
      /* caught on its way from a neighbour that is no longer there (the count changed under the finger): the offset
         counts only as far as the items go, or it would hold an empty stage under the finger. Only then: a track
         caught past an end (let go there a moment before) is caught where it is */
      if (n !== dn) { dn = n; offT = i - Math.min(n - 1, Math.max(0, i - offT)); }
      const edge = (i === 0 && dx > 0) || (i === n - 1 && dx < 0);
      const x = (offT - i) * pitch + (edge ? dx * 0.35 : dx);
      pdx = dx;
      stopT.current();
      if (tx.current) { tx.current.value = x; tx.current.velocity = 0; }
      paintT(x);
    };
    regrip.current = () => { if (mode === 'page') drag(pdx); };
    const startOne = (p: { x: number; y: number }, e: PointerEvent) => {
      sx = lx = p.x; sy = ly = p.y; lt = e.timeStamp; vx = vy = 0; t0 = e.timeStamp; freed = false; still = true;
      stopZ.current(); base = { ...z.current };
      mode = z.current.s > 1.01 ? 'pan' : 'pending';
    };
    /* a tap at `c`: whether it is the second of two in one place. It is kept as the first if not; the second ends
       the pair, and the turn of the bars the first had asked for */
    const second = (e: PointerEvent, c: { x: number; y: number }) => {
      if (e.timeStamp - lastTap.t < 300 && Math.hypot(c.x - lastTap.x, c.y - lastTap.y) < 30) { clearTimeout(tapTimer); lastTap = NO_TAP; return true; }
      lastTap = { t: e.timeStamp, ...c };
      return false;
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button, a, input')) return;
      try { st.setPointerCapture(e.pointerId); } catch { /* */ }
      touch = e.pointerType === 'touch';
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        if (mode === 'page') live.current.trackTo(atRef.current);
        /* (the bars a swipe down had put aside come back: the photo is not leaving) */
        if (mode === 'dismiss') { dy = 0; setDismiss(0); setChrome(true); }
        /* two fingers are no tap, and part the taps either side */
        clearTimeout(tapTimer); lastTap = NO_TAP;
        mode = 'pinch'; stopZ.current(); base = { ...z.current };
        const pi = pinchInfo(); d0 = Math.max(1, pi.d); c0 = pi.c;
      } else if (pts.size === 1) startOne({ x: e.clientX, y: e.clientY }, e);
    };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const dt = Math.max(1, e.timeStamp - lt);
      vx = 0.6 * vx + 0.4 * ((e.clientX - lx) / dt) * 1000; vy = 0.6 * vy + 0.4 * ((e.clientY - ly) / dt) * 1000;
      lx = e.clientX; ly = e.clientY; lt = e.timeStamp;
      const dx = e.clientX - sx, ddy = e.clientY - sy;
      if (mode === 'pinch' && pts.size >= 2) {
        const { d, c } = pinchInfo();
        const s = Math.max(0.6, Math.min(MAX_ZOOM * 1.25, base.s * (d / d0)));
        const qx = (c0.x - base.x) / base.s, qy = (c0.y - base.y) / base.s;   /* image point under the fingers */
        z.current = { s, x: c.x - qx * s, y: c.y - qy * s }; paintZ();
        return;
      }
      if (mode === 'pending') {
        if (Math.hypot(dx, ddy) < 8) return;
        mode = Math.abs(dx) > Math.abs(ddy) && live.current.n > 1 ? 'page' : 'dismiss';
        /* a drag is no tap, and ends what the tap before it had asked for: its turn of the bars would otherwise come
           due under the drag, or after a swipe down the app declined, and hide the bars just put back */
        clearTimeout(tapTimer); lastTap = NO_TAP;
        /* a page swipe catches the track where it is. A swipe down leaves it alone: one still settling on its item
           goes on doing so under the pull (stopped there, it stayed between two items when the close was declined) */
        if (mode === 'page') { stopT.current(); dn = live.current.n; offT = tx.current ? tx.current.value / live.current.pitch + atRef.current : 0; }
        /* the bars step aside only for a dismiss (the photo leaves): paging keeps them, as the buttons do — hiding
           them per flick made them bob on every quick swipe */
        else setChrome(false);
      }
      if (mode === 'pan') {
        if (Math.hypot(dx, ddy) >= 8) still = false;
        const { mx, my } = live.current.bounds(base.s);
        z.current = { s: base.s, x: rubber(base.x + dx, mx), y: rubber(base.y + ddy, my) }; paintZ();
      } else if (mode === 'page') drag(dx);
      else if (mode === 'dismiss') { dy = ddy; setDismiss(ddy, dx * 0.4); }
    };
    const up = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      const cancelled = e.type === 'pointercancel';
      if (mode === 'pinch') {
        if (pts.size === 1) { const [p] = [...pts.values()]; startOne(p, e); mode = 'pan'; base = { ...z.current }; still = false; return; }
        if (pts.size === 0) { mode = 'none'; springZ(live.current.clampZ(z.current)); }
        return;
      }
      if (pts.size) return;
      const m = mode; mode = 'none';
      /* a release after a pause carries no fling */
      if (e.timeStamp - lt > 80) { vx = 0; vy = 0; }
      if (m === 'pan') {
        /* zoomed, every press pans. One let go where it began (its release too, should no move have told of the
           way there) is a tap all the same, and the second of two zooms back out, as two taps zoomed in (a touch
           has no dblclick to do it). One tap alone leaves the bars as they are. The finger a pinch leaves on the
           photo is no tap, and a press that is none (a drag, a hold, one cancelled) parts the taps either side */
        const tap = still && !cancelled && e.timeStamp - t0 < 350 && Math.hypot(e.clientX - sx, e.clientY - sy) < 8;
        if (tap && second(e, rel(e.clientX, e.clientY))) { springZ({ s: 1, x: 0, y: 0 }); return; }
        if (!tap) lastTap = NO_TAP;
        springZ(live.current.clampZ({ s: z.current.s, x: z.current.x + vx * 0.08, y: z.current.y + vy * 0.08 }), 'smooth');
        return;
      }
      if (m === 'page') {
        const dx = e.clientX - sx;
        const i = atRef.current, { box, n, go } = live.current;
        const next = cancelled ? i : dx < -box.w * 0.22 || vx < -500 ? i + 1 : dx > box.w * 0.22 || vx > 500 ? i - 1 : i;
        go(Math.min(n - 1, Math.max(0, next)), 'swipe', vx);
        return;
      }
      if (m === 'dismiss') {
        const far = !cancelled && (Math.abs(dy) > 110 || Math.abs(vy) > 700);
        dy = 0;
        /* far or fast enough: the app is asked to close, and the photo stays where it was let go, for its way back
           to its thumbnail to start from. A render is asked for too, in which the app's answer is read (below): one
           after `onClose` has returned (or thrown), not one it commits on its way (a flushSync, a root that does not
           batch) before it has set `open` */
        if (far) { try { close.current('swipe'); } finally { swiped.current = true; ask((k) => k + 1); } } else undismiss();
        return;
      }
      if (m === 'pending' && !cancelled && e.timeStamp - t0 < 350) {
        /* a tap: a double tap zooms at that point; a single tap (touch) shows / hides the bars */
        const c = rel(e.clientX, e.clientY);
        if (second(e, c)) {
          if (z.current.s > 1.01) springZ({ s: 1, x: 0, y: 0 }); else live.current.zoomAt(c.x, c.y, DOUBLE_TAP_ZOOM);
          return;
        }
        if (e.pointerType !== 'mouse') { clearTimeout(tapTimer); tapTimer = window.setTimeout(() => setChrome((v) => !v), 300); }
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const c = rel(e.clientX, e.clientY);
      if (e.ctrlKey) {   /* trackpad pinch, or ctrl + wheel */
        stopZ.current();
        const s = Math.max(1, Math.min(MAX_ZOOM, z.current.s * Math.exp(-e.deltaY * 0.01)));
        const k = s / z.current.s;
        z.current = live.current.clampZ({ s, x: c.x - (c.x - z.current.x) * k, y: c.y - (c.y - z.current.y) * k }); paintZ();
        setZoomed(s > 1.01);
      } else if (z.current.s > 1.01) { stopZ.current(); z.current = live.current.clampZ({ ...z.current, x: z.current.x - e.deltaX, y: z.current.y - e.deltaY }); paintZ(); }
    };
    /* hidden mid-gesture, or another item shown under it: let go of it without its release (that would land on
       whatever shows meanwhile) and put the photo, the backdrop and the track back at rest; a pinch or a pan keeps
       the zoom it reached, within bounds (on the same item: a new one is shown at 1) */
    dropGesture.current = () => {
      /* (with no finger down too: a tap before is no pair with one after, and its turn of the bars is not owed) */
      clearTimeout(tapTimer); lastTap = NO_TAP;
      if (!pts.size && mode === 'none') return;
      const m = mode;
      pts.clear(); mode = 'none';
      if (m === 'dismiss' || dy) { dy = 0; setDismiss(0); if (backdrop.current) backdrop.current.style.opacity = ''; setChrome(true); }
      else if (m === 'page') live.current.trackTo(atRef.current);
      else if (m === 'pan' || m === 'pinch') springZ(live.current.clampZ(z.current));
    };
    abandon.current = () => { pts.clear(); mode = 'none'; dy = 0; clearTimeout(tapTimer); lastTap = NO_TAP; };
    /* the browser's own drag, from an image or text an item drew: refused, or the photo goes back to rest */
    const native = (e: DragEvent) => { if (pts.size && nativeDragWins(e, st, touch && (mode === 'pending' || (mode === 'pan' && still)))) dropGesture.current(); };
    st.addEventListener('pointerdown', down);
    addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true); addEventListener('dragstart', native, true);
    st.addEventListener('wheel', wheel, { passive: false });
    return () => {
      dropGesture.current = () => {};
      abandon.current = () => {};
      regrip.current = () => {};
      clearTimeout(tapTimer);
      st.removeEventListener('pointerdown', down);
      removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); removeEventListener('dragstart', native, true);
      st.removeEventListener('wheel', wheel);
    };
  }, [mounted]);
  /* a swipe down asked to close and the app kept the viewer open (a controlled `open` left as it was: a confirmation
     first, say): the photo goes back to rest, as after a swipe too short to close. Closed after all later, it leaves
     from where it is by then */
  useIsoLayoutEffect(() => {
    if (!swiped.current) return;
    swiped.current = false;
    if (open) undismiss();
  });

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    /* a popover's or a menu's opened from the viewer (React sends it here) is no key of the viewer's */
    if (!eventWithin(e.nativeEvent, e.currentTarget)) return;
    /* the browser's and the system's shortcuts: the page's zoom, back */
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const on = eventOrigin(e.nativeEvent) as HTMLElement;
    /* the keys of a field, of editable text and of a widget or a player with keys of its own are theirs, in a shadow root too */
    if (e.defaultPrevented || on.isContentEditable || closestDeep(on, `input, textarea, select, audio[controls], video[controls], ${WIDGETS}`)) return;
    const zoom = z.current.s > 1.01;
    const k = e.key;
    if ((k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') && zoom) {
      e.preventDefault();
      const d = 80, dx = k === 'ArrowLeft' ? d : k === 'ArrowRight' ? -d : 0, dy = k === 'ArrowUp' ? d : k === 'ArrowDown' ? -d : 0;
      springZ(clampZ({ ...z.current, x: z.current.x + dx, y: z.current.y + dy }));
    } else if (k === 'ArrowLeft') { e.preventDefault(); go(atRef.current - 1); }
    else if (k === 'ArrowRight') { e.preventDefault(); go(atRef.current + 1); }
    else if (k === 'Home') { e.preventDefault(); go(0); }
    else if (k === 'End') { e.preventDefault(); go(n - 1); }
    else if (k === '+' || k === '=') { e.preventDefault(); zoomAt(0, 0, Math.min(MAX_ZOOM, z.current.s * 1.6)); }
    else if (k === '-' || k === '_') { e.preventDefault(); zoomAt(0, 0, Math.max(1, z.current.s / 1.6)); }
    else if (k === '0') { e.preventDefault(); springZ({ s: 1, x: 0, y: 0 }); }
    else return;
    setChrome(true);
  };

  if (!mounted) return null;
  const item = items[at];
  const slides = [at - 1, at, at + 1].filter((i) => i >= 0 && i < n);
  return (
    <Portal>
      {/* tabIndex -1: a click on the photo keeps focus in the viewer, so the keys keep working */}
      <div ref={rootRef} {...rest} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className={cx('sg-media', className)} {...dark}
        data-chrome={chrome ? 'shown' : 'hidden'} data-zoomed={zoomed || undefined} onKeyDown={chain(onKeyDown, onKey)}
        onFocus={(e) => { setChrome(true); onFocus?.(e); }}>
        <div ref={backdrop} className="sg-media__backdrop" />
        <div ref={stage} className="sg-media__stage" onDoubleClick={(e) => {
          if (e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType !== 'mouse') return;
          const r = stage.current!.getBoundingClientRect();
          const c = { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
          if (z.current.s > 1.01) springZ({ s: 1, x: 0, y: 0 }); else zoomAt(c.x, c.y, DOUBLE_TAP_ZOOM);
        }}>
          <div ref={track} className="sg-media__track">
            {/* the items beside the one shown are off the stage, mounted for the swipe to bring in: hidden from
                assistive technology and inert, so nothing drawn in them (a video's controls, a button) is a stop for
                Tab or takes a press */}
            {slides.map((i) => {
              const it = items[i], { fw, fh } = fit(i);
              return (
                <div key={i} data-sg-slide={i} className="sg-media__slide" style={{ transform: `translateX(${i * pitch}px)` }} aria-hidden={i !== at || undefined} inert={i !== at ? INERT : undefined}>
                  <div className="sg-media__dismiss">
                    <div className="sg-media__frame" style={{ width: fw, height: fh }}>
                      {it.render ? it.render() : (
                        <img src={it.src} alt={it.alt} lang={it.lang} referrerPolicy={it.referrerPolicy} draggable={false}
                          onLoad={(e) => { const im = e.currentTarget, k = it.src; /* kept for an item that says its size too: it may stop saying it, and no load follows */ if (im.naturalWidth && k !== undefined && !sizes.current.has(k)) { sizes.current.set(k, [im.naturalWidth, im.naturalHeight]); setSized((v) => v + 1); } }} />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="sg-media__bar">
          <IconButton data-sg-close variant="glass" icon={<CloseIcon />} label={labels.close ?? words.close} onClick={() => close.current('action')} />
          {n > 1 && <span className="sg-media__count" aria-live="polite" aria-atomic="true">{at + 1} / {n}</span>}
          <div className="sg-media__actions">{actions}</div>
        </div>
        {n > 1 && (
          <>
            <IconButton className="sg-media__nav sg-media__nav--prev" variant="glass" icon={<ChevronLeftIcon />} label={labels.previous ?? words.previous} disabled={at === 0} onClick={() => go(at - 1)} />
            <IconButton className="sg-media__nav sg-media__nav--next" variant="glass" icon={<ChevronRightIcon />} label={labels.next ?? words.next} disabled={at === n - 1} onClick={() => go(at + 1)} />
          </>
        )}
        {item?.caption && <div className="sg-media__caption" lang={item.lang}>{item.caption}</div>}
        {item?.render && <span className="sg-visually-hidden" lang={item.lang}>{item.alt}</span>}
      </div>
    </Portal>
  );
});
