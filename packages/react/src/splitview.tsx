/* SplitView (0.10): a main pane and a side pane. Where its own width allows (`breakpoint`, 900 px by default) the two
   sit side by side, or one above the other, the side pane a named region; below it the main pane fills and the side
   pane opens in a Sheet from the bottom (or a Drawer from its side) when the app asks, from a trigger of its own. The
   switch follows the SplitView's width, not the window's, and moves nothing: no slide, the layout reflows. A pane can
   hold another SplitView, split again as deep as the app likes. */
import { createContext, forwardRef, useContext, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { animate, drag, holdsFocus, isFocused, motionFor, prefersReducedMotion } from '@satin-glass/core';
import { boxed, cx, DirCtx, mergeRefs, useIsoLayoutEffect, useStableId, useLatest } from './utils';
import { Sheet } from './overlays';
import { Drawer } from './drawer';
import { IconButton } from './controls';
import { CloseIcon } from './icons';
import { useMessages } from './messages';
import { INERT } from './inert';

/** what useSplitView returns: which layout is in force, the side pane's sheet or drawer, and whether the side pane is
    collapsed */
export type SplitViewApi = {
  /** true below the breakpoint: the panes are not split, and the side pane opens as a sheet or drawer */
  narrow: boolean;
  /** whether the side pane's sheet or drawer is open (never while wide) */
  open: boolean;
  /** asks to open or close the side pane's sheet or drawer (through `onOpenChange` when controlled); does nothing
      while wide */
  setOpen: (open: boolean) => void;
  /** whether the side pane is collapsed while wide; kept while narrow too, where it changes nothing, and in force again
      on widening */
  collapsed: boolean;
  /** asks to collapse or restore the side pane (through `onCollapsedChange` when controlled); does nothing while
      narrow */
  setCollapsed: (collapsed: boolean) => void;
  /** the side pane's id while wide, for a toggle's `aria-controls` (with `aria-expanded` on the toggle) */
  sideId: string;
};
const SplitCtx = /* @__PURE__ */ createContext<SplitViewApi | null>(null);

/** Gives the controls inside a SplitView (in either pane) the nearest SplitView's layout, its side pane's sheet or
    drawer, and its collapsed state: a toggle calls `setOpen(true)` while `narrow`, and `setCollapsed(!collapsed)`
    while wide, with `aria-expanded` and `aria-controls={sideId}` then. A control inside a nested SplitView gets the
    inner one: read the outer one above the inner SplitView and pass it down. Throws when called outside a SplitView.
    @returns whether the layout is narrow, the sheet's or drawer's open state and setter, the collapsed state and
    setter, and the side pane's id */
export function useSplitView(): SplitViewApi {
  const s = useContext(SplitCtx);
  if (!s) throw new Error('useSplitView: not inside a SplitView');
  return s;
}

type Length = number | string;
type SplitViewOwn = {
  /** the main pane. Each pane fills the SplitView's height (beside) or width (above or below) and lays its content
      out in a column; the part that scrolls is the app's own scroll area (a MessageList, a LogView, or an element with
      `flex: 1` and `overflow: auto`): a pane never scrolls as a whole */
  children?: ReactNode;
  /** the side pane's content, laid out as the main pane's */
  side: ReactNode;
  /** names the side pane: its region while wide, its sheet's or drawer's title while narrow, and its resize handle.
      Required, in the app's language */
  sideLabel: string;
  /** the SplitView's own width, in px, from which the panes are split (default 900); below it the side pane opens as a
      sheet or drawer. Compared for every placement; 0 keeps the panes split at any width */
  breakpoint?: number;
  /** the side pane's size while split, across the split (and its drawer's while narrow): its width beside the main
      pane, its height above or below it. px or any CSS length (default 360 px beside, 240 px above or below), never more than half the SplitView. With
      `resizable` it is also kept between `minSideSize` and what leaves the main pane `minMainSize`; once the user
      resizes the pane, their size holds while the SplitView stays mounted (a new `sideSize` does not replace it), and
      may pass half the SplitView; moved between beside and above or below (`sidePlacement`), the pane goes back to
      `sideSize`, since a width is no height */
  sideSize?: Length;
  /** where the side pane sits while split: beside the main pane at its 'end' (default) or 'start', following the
      writing direction, or above ('top') or below ('bottom') it */
  sidePlacement?: 'start' | 'end' | 'top' | 'bottom';
  /** how the side pane opens while narrow: 'sheet' (default), from the bottom, or 'drawer', from the edge named by
      `sidePlacement`, `sideSize` across */
  narrowPresentation?: 'sheet' | 'drawer';
  /** called with `narrow` once the SplitView has measured itself, and again each time it crosses the breakpoint */
  onNarrowChange?: (narrow: boolean) => void;
  /** 'attached' (default): the panes share one surface, a hairline between them; 'panels': two rounded panels (a
      card's corner, surface and shadow) with a 12 px gap between them */
  variant?: 'attached' | 'panels';
  /** while split, a handle between the panes lets the user set the side pane's size: by dragging it, or with the
      arrow keys across the split (16 px a press) and Home / End, or by pressing it without dragging, which steps through
      the smallest, `sideSize` and the largest; between `minSideSize` and what leaves the main pane `minMainSize`. The
      size is kept while the SplitView stays mounted and the pane stays on the same axis (see `sideSize`) */
  resizable?: boolean;
  /** the smallest the handle makes the side pane, in px (default 240 beside, 120 above or below) */
  minSideSize?: number;
  /** the smallest the handle leaves the main pane, in px (default 320 beside, 160 above or below) */
  minMainSize?: number;
  /** called with the side pane's new size in px (its width beside, its height above or below) as the user resizes it */
  onSideSizeChange?: (size: number) => void;
};
type SplitViewOpen =
  | {
      /** whether the side pane's sheet or drawer is open while narrow; set it to control it (with `onOpenChange`). It is not
          shown while wide, and shows again when the SplitView narrows while it is still true */
      open: boolean;
      /** called when the sheet or drawer asks to close (scrim, swipe, Escape, its close button) or a control asks to open it
          (`setOpen` from useSplitView), and once with false when the SplitView grows past the breakpoint while open */
      onOpenChange: (open: boolean) => void;
      defaultOpen?: never;
    }
  | {
      open?: never;
      /** called when the sheet or drawer asks to close (scrim, swipe, Escape, its close button) or a control asks to open it
          (`setOpen` from useSplitView), and once with false when the SplitView grows past the breakpoint while open */
      onOpenChange?: (open: boolean) => void;
      /** whether the sheet or drawer starts open when the SplitView first measures itself narrow (default false) */
      defaultOpen?: boolean;
    };
type SplitViewCollapse =
  | {
      /** whether the side pane is collapsed while wide (the main pane takes the whole SplitView, the side pane is hidden
          but kept, its content's state with it); set it to control it (with `onCollapsedChange`). It changes nothing
          while narrow, and holds across the breakpoint both ways. What the side pane shows elsewhere (a dialog, a portal) is the
          app's to close; a menu anchored in it closes as its anchor goes */
      collapsed: boolean;
      /** called when a control asks to collapse or restore the side pane (`setCollapsed` from useSplitView) */
      onCollapsedChange: (collapsed: boolean) => void;
      defaultCollapsed?: never;
    }
  | {
      collapsed?: never;
      /** called when a control asks to collapse or restore the side pane (`setCollapsed` from useSplitView) */
      onCollapsedChange?: (collapsed: boolean) => void;
      /** whether the side pane starts collapsed while wide (default false) */
      defaultCollapsed?: boolean;
    };
export type SplitViewProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & SplitViewOwn & SplitViewOpen & SplitViewCollapse;

/* an element's size in layout px, fractional, as a ResizeObserver reports it: from its computed size, so a scaled
   ancestor (a transform) does not change it; its content box, or its border box (the size a pane is drawn at) */
const measure = (el: HTMLElement, axis: 'inline' | 'block', box: 'content' | 'border') => {
  const cs = getComputedStyle(el), w = axis === 'inline';
  const edges = ['padding', 'border'].reduce((t, k) => t + (w
    ? (parseFloat(cs.getPropertyValue(`${k}-left${k === 'border' ? '-width' : ''}`)) || 0) + (parseFloat(cs.getPropertyValue(`${k}-right${k === 'border' ? '-width' : ''}`)) || 0)
    : (parseFloat(cs.getPropertyValue(`${k}-top${k === 'border' ? '-width' : ''}`)) || 0) + (parseFloat(cs.getPropertyValue(`${k}-bottom${k === 'border' ? '-width' : ''}`)) || 0)), 0);
  const used = parseFloat(w ? cs.width : cs.height);
  /* no computed size (no layout, as in a test DOM): its box on screen */
  if (Number.isNaN(used)) { const r = el.getBoundingClientRect(); return (w ? r.width : r.height) - (box === 'content' ? edges : 0); }
  const border = cs.boxSizing === 'border-box' ? used : used + edges;
  return box === 'border' ? border : border - edges;
};
/* no box (inside a collapsed side pane, or any hidden ancestor): its width is no crossing; it is measured once it has one */
const contentInline = (el: HTMLElement) => measure(el, 'inline', 'content');
const contentBlock = (el: HTMLElement) => measure(el, 'block', 'content');
/* the gap between the panels; attached panes have none (the handle lies on the hairline) */
const GAP = 12;
/* the app's sideSize in px, as the SplitView resolves it for the pane (a percentage of its content box, calc(),
   em): measured on a hidden flex item of its own, taken out again before anything paints */
const lengthPx = (rootEl: HTMLElement, v: Length, stacked: boolean) => {
  if (typeof v === 'number') return v;
  const probe = rootEl.ownerDocument.createElement('div');
  probe.style.cssText = `flex:none;visibility:hidden;margin:0;padding:0;border:0;box-sizing:border-box;min-width:0;min-height:0;${stacked ? 'height' : 'width'}:${v}`;
  rootEl.appendChild(probe);
  const px = parseFloat(getComputedStyle(probe)[stacked ? 'height' : 'width']);
  probe.remove();
  return Number.isNaN(px) ? 0 : px;
};

/** A main pane and a side pane: split (beside, above or below) from `breakpoint`, the SplitView's own width, and below
    it the main pane alone, the side pane opening in a Sheet (or Drawer) titled `sideLabel` when the app opens it, from
    a trigger it shows while narrow (`useSplitView`). The server, and the first render on the client, lay the panes
    out split; the SplitView measures itself before the browser paints after hydration (a narrow device can show the
    split layout until then). The side pane is drawn again when it moves between the two, and after its sheet closes:
    keep state it must not lose (a log, a draft) above the SplitView. When the SplitView grows past the breakpoint with
    the sheet open, the sheet closes and the focus that was in it goes to the side pane (the main pane when collapsed);
    when it shrinks with the focus in the side pane or on the handle, the focus goes to the main pane. While wide, the
    app can collapse the side pane and restore it at the size it had (`collapsed`, `setCollapsed` from useSplitView), from a
    toggle of its own; collapsing with the focus in the side pane or on the handle moves it to the main pane. */
export const SplitView = /* @__PURE__ */ forwardRef<HTMLDivElement, SplitViewProps>(function SplitView({
  children, side, sideLabel, breakpoint = 900, sideSize: sizeProp, sidePlacement = 'end', narrowPresentation = 'sheet', onNarrowChange,
  variant = 'attached', resizable = false, minSideSize: minSideProp, minMainSize: minMainProp, onSideSizeChange,
  open: openProp, onOpenChange, defaultOpen = false, collapsed: collapsedProp, onCollapsedChange, defaultCollapsed = false, className, style, ...rest
}, ref) {
  const root = useRef<HTMLDivElement>(null), main = useRef<HTMLDivElement>(null), aside = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null), handle = useRef<HTMLDivElement>(null);
  const rootRef = useMemo(() => mergeRefs(ref, root), [ref]);
  const m = useMessages();
  const stacked = sidePlacement === 'top' || sidePlacement === 'bottom';
  const sideSize = sizeProp ?? (stacked ? 240 : 360), minSideSize = minSideProp ?? (stacked ? 120 : 240), minMainSize = minMainProp ?? (stacked ? 160 : 320);
  const gap = variant === 'panels' ? GAP : 0;

  const [narrow, setNarrow] = useState(false);
  const [measured, setMeasured] = useState(false);
  /* whether the SplitView's own direction differs from the page's, for a drawer portalled to the page: read again
     each time the side pane opens, as the direction may change after mount */
  const [flipped, setFlipped] = useState(false), portalDir = useContext(DirCtx);   /* (a portal takes the provider's) */
  const readFlip = () => { const el = root.current; if (el) setFlipped(getComputedStyle(el).direction !== (portalDir ?? getComputedStyle(el.ownerDocument.body).direction)); };
  /* whether the focus is in what the side pane, or its sheet, rendered: React's focus events reach the pane through
     portals (a menu opened from it), where the DOM's containment does not */
  const owns = useRef<'side' | 'sheet' | null>(null);
  const own = (who: 'side' | 'sheet') => ({ onFocus: () => { owns.current = who; }, onBlur: () => { if (owns.current === who) owns.current = null; } });
  /* any focus clears it first (the document hears it before React does), so a mark left by a focused element that
     went away without a blur does not outlive it */
  useIsoLayoutEffect(() => {
    const doc = root.current?.ownerDocument;
    if (!doc) return;
    const clear = () => { owns.current = null; };
    doc.addEventListener('focusin', clear, true);
    return () => doc.removeEventListener('focusin', clear, true);
  }, []);
  /* the sheet's state: the app's when controlled; asking (open, close) goes through onOpenChange either way */
  const [inner, setInner] = useState(false);
  const open = openProp ?? inner;
  const changed = useLatest(onOpenChange);
  const ask = (o: boolean) => { if (openProp === undefined) setInner(o); changed.current?.(o); };
  /* collapsed while wide: the app's when controlled; asking goes through onCollapsedChange either way */
  const [innerCollapsed, setInnerCollapsed] = useState(defaultCollapsed);
  const collapsed = collapsedProp ?? innerCollapsed;
  const collapseChanged = useLatest(onCollapsedChange);
  const askCollapse = (c: boolean) => { if (collapsedProp === undefined) setInnerCollapsed(c); collapseChanged.current?.(c); };
  /* where the focus goes after a crossing, decided before it, while the pane that had it is still there */
  const refocus = useRef<'side' | 'main' | null>(null);
  /* what the app or the user set, and the layout, as committed (#521): the public setters judge by what is shown */
  const state = useLatest({ open, collapsed, narrow });
  /* the layout as last measured: written only here and in apply, never by a render, so a commit in between (another
     option changing while a resize is still on its way to the screen) does not put back the layout before it */
  const seen = useRef({ narrow: false, measured: false });
  const breakAt = useLatest(breakpoint);
  const reported = useLatest(onNarrowChange), told = useRef<boolean | null>(null);

  /* one path for every crossing, measured or from a new breakpoint */
  const apply = (width: number) => {
    const now = width < breakAt.current, s = state.current, was = seen.current;
    if (was.measured && now === was.narrow) return;
    if (was.measured) {
      /* each part asked in its own tree (the sheet is in <body>, the panes may be in a shadow root) */
      if (!now && s.open && (holdsFocus(panel.current) || owns.current === 'sheet')) refocus.current = s.collapsed ? 'main' : 'side';
      else if (now && (holdsFocus(aside.current) || isFocused(handle.current) || owns.current === 'side')) refocus.current = 'main';
      /* growing past the breakpoint closes the sheet, once: a modal never appears on its own from a resize */
      if (!now && s.open) ask(false);
    } else if (now && defaultOpen && openProp === undefined) setInner(true);
    if (now) readFlip();
    seen.current = { narrow: now, measured: true };
    setNarrow(now);
    setMeasured(true);
  };
  const applyRef = useLatest(apply);
  useIsoLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    if (boxed(el)) applyRef.current(contentInline(el));
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => {
      /* resized mid-motion: the pane's travel is stale; it goes to where it was going, at once */
      const r = run.current, along = /top|bottom/.test(el.dataset.side ?? '') ? e.contentRect.height : e.contentRect.width;
      if (r.anim && Math.abs(along - r.room) > 0.5) { const a = aside.current; if (a && state.current.collapsed) a.hidden = true; r.end?.(false); }
      if (boxed(el)) applyRef.current(e.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  /* a new breakpoint applies at once, by the same path */
  useIsoLayoutEffect(() => { if (root.current && seen.current.measured && boxed(root.current)) apply(contentInline(root.current)); }, [breakpoint]);   // eslint-disable-line react-hooks/exhaustive-deps
  useIsoLayoutEffect(() => {
    if (!measured) return;
    /* once for each layout: this effect also runs when a hidden SplitView (Suspense, Activity) is shown again */
    if (told.current !== narrow) { told.current = narrow; reported.current?.(narrow); }
    const to = refocus.current;
    refocus.current = null;
    if (to === 'side') aside.current?.focus({ preventScroll: true });
    else if (to === 'main') main.current?.focus({ preventScroll: true });
  }, [narrow, measured]);

  useIsoLayoutEffect(() => { if (narrow && open) readFlip(); }, [narrow, open, narrowPresentation, portalDir, rest.dir]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* collapsed while wide: the side pane is going or gone */
  const hide = !narrow && collapsed;
  /* collapsing and restoring answer the press: the side pane slides out across the edge it shares with the main
     pane (its margin there goes negative by its size and the gap or handle beside it), the main pane taking the room
     as it goes, and back in on restore, at the smooth spring's pace without overshoot (a docked pane that swings past
     its place opens a gap, and a split nested in the main pane would cross its breakpoint on the way). The side pane
     keeps its size meanwhile, so nothing in it is laid out again; the SplitView clips the edge it leaves by (its
     data-moving names that edge, for the stylesheet) and it takes no focus until it is in. The pane is hidden once
     it is out; turned back midway, it goes on from where it is drawn. No motion under reduced motion; a crossing, a
     new placement or look, or the SplitView resizing settles it at once (a motion still running then is dropped,
     its end ignored). */
  const [gone, setGone] = useState(collapsed);
  const was = useRef({ hide, narrow });
  /* the render that widens: a collapsed pane mounts hidden (nothing in it measures itself shown first) */
  const widening = was.current.narrow && !narrow;
  const run = useRef<{ n: number; anim: Animation | null; rest: number; end: ((inFrame: boolean) => void) | null; held: Element[]; room: number }>({ n: 0, anim: null, rest: 0, end: null, held: [], room: 0 });
  const drop = () => {
    const r = run.current; r.n++;
    r.anim?.cancel(); r.anim = null; r.end = null;
    const el = root.current;
    if (el) delete el.dataset.moving;
    /* only the inert it set itself while coming in, and only if it stays in (turned back to go, React's own holds) */
    if (!state.current.collapsed) r.held.forEach((x) => x.removeAttribute('inert'));
    r.held = [];
  };
  useIsoLayoutEffect(() => {
    const prev = was.current; was.current = { hide, narrow };
    if (hide === prev.hide && narrow === prev.narrow) return;
    const el = root.current, a = aside.current;
    /* collapsing takes the focus away from the side pane or the handle: it goes to the main pane (owns catches a
       focus the browser has already let go of, the handle having been removed in this commit) */
    if (hide && !prev.hide && (owns.current === 'side' || holdsFocus(a))) { owns.current = null; main.current?.focus({ preventScroll: true }); }
    const moving = !!run.current.anim;
    const prop = stacked ? (sidePlacement === 'top' ? 'marginBlockStart' : 'marginBlockEnd') : (sidePlacement === 'start' ? 'marginInlineStart' : 'marginInlineEnd');
    /* how far out it is drawn now (midway, if it was moving), and its own margin at rest (the app's, if it set one) */
    const fromGone = gone, now = a ? parseFloat(getComputedStyle(a)[prop]) || 0 : 0;
    const rest = moving ? run.current.rest : now;
    drop();
    if (narrow !== prev.narrow || !a || !el || prefersReducedMotion(el)) { setGone(collapsed); return; }
    const n = run.current.n;
    if (!hide) a.hidden = false;
    const by = ([...el.children] as HTMLElement[]).find((c) => c.classList.contains('sg-splitview__gap') || c.classList.contains('sg-splitview__handle'));
    const out = sizeOf(a) + (by ? (stacked ? by.offsetHeight : by.offsetWidth) : 0);
    /* gone: its margin takes back its size and the gap beside it, and its own resting margin with them */
    const fromM = fromGone ? -out : now, toM = hide ? -out : rest;
    run.current.room = stacked ? contentBlock(el) : contentInline(el);
    const rtl = getComputedStyle(el).direction === 'rtl';
    el.dataset.moving = stacked ? sidePlacement : (sidePlacement === 'end') !== rtl ? 'right' : 'left';
    /* coming in: nothing in it takes the focus until it is in (it is still clipped) */
    if (!hide) { const held = [a, handle.current].filter((x): x is HTMLElement => !!x && !x.hasAttribute('inert')); held.forEach((x) => x.setAttribute('inert', '')); run.current.held = held; }
    const m = motionFor(el);
    const anim = animate(a, [{ [prop]: `${fromM}px` }, { [prop]: `${toM}px` }], { response: m.smooth.response, damping: 1 }, { fill: 'forwards' });
    run.current.anim = anim; run.current.rest = rest;
    if (!hide) setGone(false);
    const end = (inFrame: boolean) => {
      if (run.current.n !== n) return;   /* a later change took over */
      drop();
      /* in the same frame the motion lets go: the pane hidden, and the handle or the gap beside it gone with it (left
         for React's own time, 12 px of it stood for a frame more, and the main pane stepped back and out again). Not
         from the resize observer: a layout changed in its callback can make it report a loop */
      if (hide && inFrame) flushSync(() => setGone(true)); else setGone(hide);
    };
    run.current.end = end;
    anim.finished.then(() => end(true), () => {});
  }, [hide, narrow]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* a new placement, look or size mid-motion: it goes to where it was going, at once */
  const shape = useRef(`${sidePlacement} ${variant} ${resizable} ${sideSize}`);
  useIsoLayoutEffect(() => {
    const now = `${sidePlacement} ${variant} ${resizable} ${sideSize}`;
    if (now === shape.current) return;
    shape.current = now;
    if (run.current.anim) { const a = aside.current; if (a && collapsed) a.hidden = true; drop(); setGone(collapsed); }
  }, [sidePlacement, variant, resizable, sideSize]);   // eslint-disable-line react-hooks/exhaustive-deps
  const sideId = useStableId('sg-splitview-side');
  const api = useMemo<SplitViewApi>(() => ({
    narrow, open: narrow && open, setOpen: (o) => { if (state.current.narrow) ask(o); },
    collapsed, setCollapsed: (c) => { if (!state.current.narrow && c !== state.current.collapsed) askCollapse(c); }, sideId,
  }), [narrow, open, collapsed, sideId]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* ---- the side pane's size: the user's (kept while mounted), within one range for the layout, the keys and ARIA */
  const [userSize, setUserSize] = useState<number | null>(null);
  /* a size dragged across the split is a width beside the main pane and a height above or below it: moved from one to
     the other (`sidePlacement`), the pane goes back to its own size rather than read one as the other. Set as it
     renders, so no frame shows the old size on the new axis */
  const [axis, setAxis] = useState(stacked);
  if (axis !== stacked) { setAxis(stacked); setUserSize(null); }
  const [aria, setAria] = useState<{ now: number; lo: number; hi: number } | null>(null);
  const sizeOf = (el: HTMLElement) => measure(el, stacked ? 'block' : 'inline', 'border');
  const range = () => {
    const el = root.current!, room = (stacked ? contentBlock(el) : contentInline(el)) - gap;
    const hi = Math.max(0, Math.floor(room - minMainSize));
    return { lo: Math.min(minSideSize, hi), hi };
  };
  const setSize = (px: number) => {
    const { lo, hi } = range(), v = Math.min(hi, Math.max(lo, Math.round(px)));
    setUserSize(v);
    onSideSizeChange?.(v);
  };
  const setSizeRef = useLatest(setSize);
  /* +1 when moving the handle right (or down) enlarges the side pane: a pane on the left, or on top */
  const grows = () => {
    if (stacked) return sidePlacement === 'top' ? 1 : -1;
    const rtl = root.current ? getComputedStyle(root.current).direction === 'rtl' : false;
    return (sidePlacement === 'end') !== rtl ? -1 : 1;
  };
  const hasHandle = resizable && !narrow && !collapsed;
  /* the handle's value and range, from the pane as drawn, whenever either changes size (a new placement draws a new
     pane) */
  useIsoLayoutEffect(() => {
    const a = aside.current, el = root.current;
    if (!hasHandle || !a || !el) { setAria(null); return; }
    const read = () => {
      const { lo, hi } = range(), now = Math.min(hi, Math.max(lo, Math.round(sizeOf(a))));
      setAria((was) => was && was.now === now && was.lo === Math.round(lo) && was.hi === Math.round(hi) ? was : { now, lo: Math.round(lo), hi: Math.round(hi) });
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(a); ro.observe(el);
    return () => ro.disconnect();
  }, [hasHandle, sidePlacement, gap, minSideSize, minMainSize, userSize, sideSize]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* dragging: the shared gesture (one pointer, across the split, ended however it ends); taken down with the handle,
     the root's resizing mark goes with it */
  useIsoLayoutEffect(() => {
    const h = handle.current;
    if (!hasHandle || !h) return;
    let from = 0, sign = 1, scale = 1;
    const mark = (on: boolean) => { if (on) root.current?.setAttribute('data-resizing', ''); else root.current?.removeAttribute('data-resizing'); };
    /* 1:1 from where the drag began: past a limit the pane stops, and moves again once the pointer is back at it */
    const off = drag(h, {
      axis: stacked ? 'y' : 'x', threshold: 2,
      start: () => {
        const a = aside.current;
        if (!a) return false;
        from = sizeOf(a); sign = grows();
        /* the pointer moves in screen px; under a scaled ancestor the pane's px are larger or smaller than those */
        const r = a.getBoundingClientRect(), drawn = stacked ? r.height : r.width;
        scale = from > 0 && drawn > 0 ? from / drawn : 1;
      },
      move: ({ dx, dy }) => { dragged.current = true; mark(true); setSizeRef.current(from + (stacked ? dy : dx) * sign * scale); },
      end: () => mark(false),
    });
    return () => { off(); mark(false); };
  }, [hasHandle, stacked, sidePlacement]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* a press that does not drag (a tap, a click, a head pointer) steps the side pane to the next of its smallest, the
     app's size and its largest, round again from the largest: resizing without dragging (WCAG 2.5.7) */
  const dragged = useRef(false), pressAt = useRef<[number, number] | null>(null);
  const onHandleClick = (e: MouseEvent<HTMLDivElement>) => {
    /* not after a drag, nor after a press that wandered (along the seam, say): only a press that stayed put */
    const at = pressAt.current; pressAt.current = null;
    if (dragged.current) { dragged.current = false; return; }
    if (at && e.detail > 0 && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 4) return;
    if (!aside.current || !root.current) return;
    const { lo, hi } = range(), now = Math.round(sizeOf(aside.current));
    const own = Math.min(hi, Math.max(lo, Math.round(lengthPx(root.current, sideSize, stacked))));
    const steps = [...new Set([lo, own, hi])].sort((a, b) => a - b);
    setSize(steps.find((v) => v > now) ?? steps[0]);
  };
  const onHandleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    /* with Alt, Ctrl or Meta the keys are the browser's (Alt+Left is Back on Windows and Linux), as StatusBar leaves them */
    if (!aside.current || e.altKey || e.ctrlKey || e.metaKey) return;
    /* the arrows across the split move the handle that way; Home and End give the side pane its smallest and largest */
    const now = sizeOf(aside.current), { lo, hi } = range(), sign = grows(), k = e.key;
    const [back, on] = stacked ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    const next = k === on ? now + 16 * sign : k === back ? now - 16 * sign : k === 'Home' ? lo : k === 'End' ? hi : null;
    if (next === null) return;
    e.preventDefault();
    setSize(next);
  };

  const close = () => ask(false);
  const size = userSize !== null ? `${userSize}px` : typeof sideSize === 'number' ? `${sideSize}px` : sideSize;
  const pane = !narrow && (
    <aside key="side" ref={aside} id={sideId} className="sg-splitview__side" aria-label={sideLabel} tabIndex={-1} hidden={(collapsed && (gone || widening)) || undefined} inert={collapsed && !gone ? INERT : undefined} {...own('side')}>{side}</aside>
  );
  /* while it goes, the handle goes with it, inert */
  const between = !narrow && (!collapsed || (!gone && !widening)) && (resizable
    ? <div key="between" ref={handle} className="sg-splitview__handle" role="separator" inert={collapsed ? INERT : undefined} aria-orientation={stacked ? 'horizontal' : 'vertical'} tabIndex={0}
        aria-label={m.resizePane(sideLabel)} aria-controls={sideId} aria-valuenow={aria?.now} aria-valuemin={aria?.lo} aria-valuemax={aria?.hi}
        data-sg-nodrag="" {...own('side')} onKeyDown={onHandleKey} onClick={onHandleClick} onPointerDown={(e) => { dragged.current = false; pressAt.current = [e.clientX, e.clientY]; }} />
    : variant === 'panels' ? <div key="between" className="sg-splitview__gap" aria-hidden="true" /> : null);
  const first = sidePlacement === 'start' || sidePlacement === 'top';
  /* a drawer opens on its side of the page: flipped when the SplitView's direction is not the page's */
  const drawerSide = stacked ? sidePlacement : flipped ? (sidePlacement === 'start' ? 'end' : 'start') : sidePlacement;
  return (
    <SplitCtx.Provider value={api}>
      <div ref={rootRef} {...rest} className={cx('sg-splitview', className)} data-narrow={narrow || undefined} data-side={sidePlacement} data-variant={variant} data-collapsed={hide || undefined}
        /* both set on every SplitView, so one inside a pane never inherits its parent's */
        /* resizable: between minSideSize and what leaves the main pane minMainSize, as the handle's range; half the
           SplitView caps the app's size, never below minSideSize, and not the user's */
        style={{ ...style, '--_side-s': resizable ? `max(${size}, ${minSideSize}px)` : size,
          '--_side-max': !resizable ? '50%' : userSize !== null ? `calc(100% - ${minMainSize + gap}px)` : `min(max(50%, ${minSideSize}px), calc(100% - ${minMainSize + gap}px))` } as CSSProperties}>
        {/* keyed: a pane that changes sides is moved, with what is in it */}
        {first && pane}
        {first && between}
        <div key="main" ref={main} className="sg-splitview__main" tabIndex={-1}>{children}</div>
        {!first && between}
        {!first && pane}
      </div>
      {narrow && (narrowPresentation === 'drawer'
        ? (stacked
          ? <Drawer ref={panel} {...own('sheet')} open={open} onClose={close} title={sideLabel} side={drawerSide as 'top' | 'bottom'} height={sideSize}>{side}</Drawer>
          : <Drawer ref={panel} {...own('sheet')} open={open} onClose={close} title={sideLabel} side={drawerSide as 'start' | 'end'} width={sideSize}>{side}</Drawer>)
        : <Sheet ref={panel} {...own('sheet')} open={open} onClose={close} title={sideLabel} height="full" adaptive={false}
            trailing={<IconButton className="sg-sheet__close" icon={<CloseIcon />} label={m.close} onClick={close} />}>{side}</Sheet>)}
    </SplitCtx.Provider>
  );
});
