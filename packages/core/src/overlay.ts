/* Overlay helpers: anchored placement, the "bloom" open/close motion, focus management and a layer stack. */
import { animate, motionFor, prefersReducedMotion, type SpringName } from './motion';
import { play, animationsOf } from './waapi';
/* springs named here resolve against the panel's motion personality (nearest [data-sg-motion]) */

/* ---------------------------------------------------------------- placement */
export type Side = 'top' | 'bottom' | 'left' | 'right';
export type Align = 'start' | 'center' | 'end';
export type Placement = Side | `${Side}-${Align}`;
/** `maxHeight`: with `shrink`, above or below the anchor, the height the panel is capped to (the room on its side) */
export type Placed = { x: number; y: number; side: Side; originX: number; originY: number; maxHeight?: number };

/** The writing direction an element is laid out in: placements' start and end follow it. */
export const dirOf = (el: Element | null | undefined): 'ltr' | 'rtl' => (el && getComputedStyle(el).direction === 'rtl' ? 'rtl' : 'ltr');

/** The part of the page the reader can see, as `{ left, top, right, bottom }` in the coordinates
    `getBoundingClientRect` gives: the layout viewport less a classic scrollbar, cut down to the visual viewport where
    that is smaller (a pinch zoom, a phone's keyboard). Without `visualViewport`, the layout viewport. Client side
    only: it reads the window. */
export function viewRect(): { left: number; top: number; right: number; bottom: number } {
  /* the usable width: without a classic scrollbar, which innerWidth includes (a panel kept 12 px from innerWidth went
     under the scrollbar), as a panel's CSS cap (100% of the view-wide portal) leaves it out */
  const w = document.documentElement.clientWidth || innerWidth, h = innerHeight;
  const layout = { left: 0, top: 0, right: w, bottom: h }, v = window.visualViewport;
  if (!v) return layout;
  /* where the visual viewport is in client coordinates: its place in the document less the page's scroll. Chromium
     measures client boxes from the layout viewport (this gives v.offsetLeft and v.offsetTop), WebKit normally from the
     visual viewport (this gives 0): the same expression works in both. It is the origin the panels' document
     coordinates already take (a client box plus scrollX and scrollY) */
  const x = v.pageLeft - scrollX, y = v.pageTop - scrollY;
  const left = Math.max(0, x), top = Math.max(0, y);
  const right = Math.min(w, x + v.width), bottom = Math.min(h, y + v.height);
  /* no usable box (not laid out, or a stub missing a value): the layout viewport */
  return right - left >= 1 && bottom - top >= 1 ? { left, top, right, bottom } : layout;
}

/* the height cap place() gives a panel that shrinks, for `room` (the room on its side less the offset and `pad`) in a
   view `viewH` high; undefined when it cannot shrink or there is no room at all. The anchored hook (react) keeps a
   copy, for the side a panel is on */
function sideCap(room: number, pad: number, viewH: number, minHeight: number | undefined): number | undefined {
  if (minHeight === undefined || !(minHeight >= 0)) return undefined;
  const h = Math.min(viewH - 2 * pad, room >= minHeight ? room : Math.min(minHeight, room + pad));
  return h >= 1 ? h : undefined;
}

/* a box `len` long starting at `v`, moved into [lo + pad, hi - pad]; longer than that, its start edge is kept inside:
   its low edge at lo + pad, or with `fromHigh` (a right-to-left start) its high edge at hi - pad */
const fitIn = (v: number, len: number, lo: number, hi: number, pad: number, fromHigh = false) => (fromHigh
  ? Math.max(Math.min(v, hi - pad - len), Math.min(lo + pad, hi - pad - len))
  : Math.min(Math.max(lo + pad, v), Math.max(lo + pad, hi - pad - len)));

/** `start` and `end` are logical: above or below the anchor, they are its left and right edges left to right, and its
    right and left edges right to left (`dir`). Beside it (`left`, `right`), they are its top and bottom either way.
    The room is the part of the page the reader sees (`viewRect()`: a phone's keyboard and a pinch zoom leave less),
    less `pad` on each side. A panel larger than that keeps its start in view: its top, and its left edge left to
    right or its right edge right to left.
    `shrink`: the panel scrolls its content and can be made shorter (a menu, a list); `minHeight` (CSS px) is the
    least height worth showing. Above or below the anchor, the panel is then not moved over the anchor: the side is
    chosen from its height as without `shrink` (the side asked for if it fits, else the opposite one if that has more
    room), and `maxHeight` (CSS px) is the space on that side less `offset` and `pad`, and no more than the view's
    height less `pad` on each side. Where that is less than `minHeight`, `pad` is used as well, up to `minHeight`
    but never past the edge of the view, so everything in the panel can still be scrolled into view. The panel is
    placed against the anchor at its capped height. Beside the anchor, or when neither side has 1 px left past
    `offset` (an anchor that fills the view or is taller), there is no `maxHeight` and the result is as without
    `shrink`. */
export function place(size: { width: number; height: number }, anchor: DOMRect, placement: Placement = 'bottom-start', offset = 8, pad = 12, dir: 'ltr' | 'rtl' = 'ltr', shrink?: { minHeight: number }): Placed {
  const view = viewRect();
  let [side, align] = placement.split('-') as [Side, Align | undefined];
  align = align ?? 'center';
  if (dir === 'rtl' && (side === 'top' || side === 'bottom') && align !== 'center') align = align === 'start' ? 'end' : 'start';
  const room: Record<Side, number> = {
    top: anchor.top - view.top - pad, bottom: view.bottom - anchor.bottom - pad,
    left: anchor.left - view.left - pad, right: view.right - anchor.right - pad,
  };
  const need = side === 'top' || side === 'bottom' ? size.height + offset : size.width + offset;
  const opposite: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
  if (room[side] < need && room[opposite[side]] > room[side]) side = opposite[side];
  let x: number, y: number, h = size.height, maxHeight: number | undefined, fits = true;
  if (side === 'top' || side === 'bottom') {
    const r = room[side] - offset, cap = sideCap(r, pad, view.bottom - view.top, shrink?.minHeight);
    if (cap !== undefined) { maxHeight = cap; h = Math.min(h, cap); fits = h <= r; }
    y = side === 'bottom' ? anchor.bottom + offset : anchor.top - offset - h;
    x = align === 'start' ? anchor.left : align === 'end' ? anchor.right - size.width : anchor.left + anchor.width / 2 - size.width / 2;
  } else {
    x = side === 'right' ? anchor.right + offset : anchor.left - offset - size.width;
    y = align === 'start' ? anchor.top : align === 'end' ? anchor.bottom - size.height : anchor.top + anchor.height / 2 - size.height / 2;
  }
  x = fitIn(x, size.width, view.left, view.right, pad, dir === 'rtl');
  /* a list given the padding on its side too (less room than `minHeight`) stays against its anchor, not over it */
  if (fits) y = fitIn(y, h, view.top, view.bottom, pad);
  /* transform origin: the point of the panel closest to the anchor's centre, so it grows out of the anchor */
  const ax = anchor.left + anchor.width / 2, ay = anchor.top + anchor.height / 2;
  const originX = Math.min(Math.max(ax - x, 0), size.width), originY = Math.min(Math.max(ay - y, 0), h);
  return maxHeight === undefined ? { x, y, side, originX, originY } : { x, y, side, originX, originY, maxHeight };
}

/* ---------------------------------------------------------------- bloom (compositor-only: transform + opacity) */
/** Fixed timings, for what does not ride a spring: exits (they leave on a short ease-in and never bounce) and the
    reduced-motion fades that stand in for movement. Named here so every component shares them (design-language 3.). */
export const timing = {
  /** a reduced-motion stand-in appears in place */ appear: 140,
  /** and leaves */ leave: 110,
  /** a panel folds away where it is: a dialog, a sheet that bloomed, the composer's band (an anchored menu or
      popover folds into its anchor faster, in 150: design-language 1 and 5) */ fold: 160,
  /** a sheet slides down off the screen */ sheetOut: 260,
  /** an action sheet, shorter, slides down */ actionSheetOut: 220,
  /** a toast lifts away */ toastOut: 200,
  /** the media viewer returns to its thumbnail */ mediaReturn: 260,
  /** a navigation page, reduced motion: appears / leaves (a whole screen, a little slower than a panel) */ pageIn: 180, pageOut: 160,
  /** a lifted preview settles back into the page */ liftReturn: 180,
  /** a picker closes this long after a choice, so the choice is seen landing */ closeAfterChoice: 260,
  /** the range band fades in after the month's slide */ bandIn: 200, bandInDelay: 120,
} as const;
/** the curves those exits use */
export const easing = {
  /** leaving: starts slow, accelerates away */ exit: 'cubic-bezier(0.4, 0, 1, 1)',
  /** folding into an anchor: sharper */ fold: 'cubic-bezier(0.5, 0, 0.75, 0.25)',
  /** a shape returning to a place on the page */ move: 'cubic-bezier(0.3, 0, 0.2, 1)',
  /** settling back without a spring */ settle: 'ease-out',
} as const;

/** The panel grows out of its anchor (per-axis start scale: it unfolds away from the anchor) with an overshoot;
    its content settles a beat later. Cancels a running exit, so re-opening mid-close just turns around. */
export function bloomIn(panel: HTMLElement, origin: { x: number; y: number }, from: number | [number, number] = 0.55, spring: SpringName = 'bouncy'): Promise<void> {
  animationsOf(panel).forEach((a) => a.cancel());
  panel.style.transformOrigin = `${origin.x}px ${origin.y}px`;
  if (prefersReducedMotion(panel)) return fade(panel, 0, 1, timing.appear);   /* no growing: a short fade */
  /* how far it unfolds follows the personality (its squash; lively as given): calm opens from closer to full size,
     playful from further away — with the pop spring's own overshoot, the three read clearly apart */
  const k = motionFor(panel).squash / 0.14, reach = 0.45 + 0.55 * k;
  const grow = (f: number) => Math.max(0.15, 1 - (1 - f) * reach);
  const [sx, sy] = (typeof from === 'number' ? [from, from] : from).map(grow);
  const a = animate(panel, [{ transform: `scale(${sx.toFixed(3)}, ${sy.toFixed(3)})` }, { transform: 'scale(1)' }], spring);
  const o = play(panel, [{ opacity: 0 }, { opacity: 1 }], { duration: spring === 'pop' ? 70 : 120, easing: 'linear', fill: 'backwards' });
  const content = panel.querySelector<HTMLElement>('[data-sg-content]');
  if (content) animate(content, [{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], 'snappy', { delay: spring === 'pop' ? 25 : 40 });
  return Promise.all([a.finished, o.finished]).then(() => undefined, () => undefined);
}

/** Folds back toward the anchor (to its origin): a quick ease-in, gone in `duration` (`timing.fold` unless given). */
export function bloomOut(panel: HTMLElement, to: number | [number, number] = 0.9, duration: number = timing.fold): Promise<void> {
  if (prefersReducedMotion(panel)) { animationsOf(panel).forEach((a) => a.cancel()); return fade(panel, 1, 0, timing.leave); }
  animationsOf(panel).forEach((a) => a.cancel());
  const [sx, sy] = typeof to === 'number' ? [to, to] : to;
  const a = play(panel, [{ transform: 'scale(1)', opacity: 1 }, { transform: `scale(${sx}, ${sy})`, opacity: 0 }], { duration, easing: easing.fold, fill: 'both' });
  return a.finished.then(() => undefined, () => undefined);
}

export function fade(el: HTMLElement, a: number, b: number, ms: number) {
  /* fading out holds the end (the element is about to go); fading in lets go, as animate() does */
  return play(el, [{ opacity: a }, { opacity: b }], { duration: ms, fill: b === 0 ? 'both' : 'backwards' }).finished.then(() => undefined, () => undefined);
}

/* ---------------------------------------------------------------- focus */
/* Shadow roots. Inside an open shadow root, document.activeElement is the shadow host, and an event heard on the
   document names the host as its target (retargeted). Each question is asked of the tree it is about:
   - whether an element has the focus, or which item of a list does: that element's own root (activeIn, isFocused);
   - where the focus goes back to (an opener), and where Tab steps from: the focused control itself, down through
     open shadow roots (deepActive), not the host, which cannot take it;
   - whether a node is in a layer, a trap or a panel: through the hosts it is inside (containsDeep), so a control
     inside a custom element in a dialog is the dialog's.
   Overlays open in <body>; only open shadow roots in the same document are followed. */
type FocusRoot = Document | ShadowRoot;
const isShadow = (n: Node | null | undefined): n is ShadowRoot => !!n && n.nodeType === 11 && !!(n as ShadowRoot).host && typeof (n as ShadowRoot).host === 'object';
const rootOf = (n: Node): FocusRoot | null => { const r = n.getRootNode(); return r.nodeType === 9 || isShadow(r) ? r as FocusRoot : null; };
/** The focused element as seen from `node`'s own tree: its shadow root's, or its document's (inside a shadow root,
    document.activeElement is the host). Null for a node in neither (not in a document yet); without a node, the
    document's. */
export const activeIn = (node?: Node | null): Element | null => {
  if (node) return rootOf(node)?.activeElement ?? null;
  return typeof document === 'undefined' ? null : document.activeElement;
};
/** Whether `el` has the focus, asked of its own root. */
export const isFocused = (el: Element | null | undefined): boolean => !!el && activeIn(el) === el;
/** Whether the focus is on `el` or inside it (in its own tree, or in a shadow tree hosted there), asked of `el`'s own
    root. */
export const holdsFocus = (el: Element | null | undefined): boolean => { const a = el ? activeIn(el) : null; return !!a && el!.contains(a); };
/** The focused element itself: from the document's, down through open shadow roots. */
export function deepActive(doc: Document | undefined = typeof document === 'undefined' ? undefined : document): Element | null {
  let a = doc?.activeElement ?? null;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
}
const isNode = (t: unknown): t is Node => !!t && typeof (t as Node).nodeType === 'number';
/** Internal to the React package. The element an event happened on, before an open shadow root retargeted it to its
    host; while the event is being dispatched (after, the path is empty and only the retargeted target is left). */
export const eventOrigin = (e: Event): EventTarget | null => (e.composedPath?.()[0] ?? e.target);
/** Internal to the React package. Whether an event passed through `node` (at its target or on the way), across open
    shadow roots; while it is being dispatched (after, by its retargeted target). */
export const eventWithin = (e: Event, node: Node | null | undefined): boolean => {
  if (!node) return false;
  const path = e.composedPath?.();
  if (path && path.length) return path.includes(node);
  return isNode(e.target) && node.contains(e.target);
};
/** Internal to the React package. The first element on an event's path that matches `selector` (a control around
    the press, across shadow roots), while it is being dispatched; after, from its retargeted target. */
export const pathMatch = <T extends Element = Element>(e: Event, selector: string): T | null => {
  const path = e.composedPath?.();
  if (path && path.length) { for (const t of path) if (isNode(t) && t.nodeType === 1 && (t as Element).matches(selector)) return t as T; return null; }
  return isNode(e.target) && e.target.nodeType === 1 ? (e.target as Element).closest<T>(selector as never) as T | null : null;
};
/** Internal to the React package. Whether `n` is `root`, inside it, or inside a shadow tree hosted inside it. */
export const containsDeep = (root: Node, n: Node | null | undefined): boolean => {
  for (let x: Node | null | undefined = n; x;) {
    if (root.contains(x)) return true;
    const r = x.getRootNode();
    x = isShadow(r) ? r.host : null;
  }
  return false;
};
const within = containsDeep;
/** Internal to the React package. The nearest element matching `selector` from `el` up, through the hosts of the
    shadow roots it is in. */
export const closestDeep = (el: Element | null | undefined, selector: string): Element | null => {
  for (let x: Element | null | undefined = el; x;) {
    const hit = x.closest(selector);
    if (hit) return hit;
    const r = x.getRootNode();
    x = isShadow(r) ? r.host : null;
  }
  return null;
};
/** Internal to the React package. The element `el` is laid out in: the slot it is assigned to, else its parent, else,
    at the top of a shadow tree, its host. */
export const composedParent = (el: Element): Element | null => {
  if (el.assignedSlot) return el.assignedSlot;
  if (el.parentElement) return el.parentElement;
  const r = el.parentNode;
  return isShadow(r) ? r.host : null;
};
/** Internal to the React package. The nearest element matching `selector` from `el` up, as it is laid out: through
    the slots it is assigned to and the hosts of the shadow roots it is in (see composedParent). */
export const closestComposed = (el: Element | null | undefined, selector: string): Element | null => {
  for (let x: Element | null | undefined = el; x; x = composedParent(x)) if (x.matches(selector)) return x;
  return null;
};
/** Internal to the React package. The shadow roots `el` is laid out in, innermost first, through slots too (none in
    the light DOM). */
export const shadowRootsOf = (el: Element | null | undefined): ShadowRoot[] => {
  const out: ShadowRoot[] = [];
  for (let x: Element | null | undefined = el; x; x = composedParent(x)) {
    const r = x.getRootNode();
    if (isShadow(r) && !out.includes(r)) out.push(r);
  }
  return out;
};
/** Internal to the React package. Calls `on` with each element that takes the focus inside `root`, through open
    shadow roots: a move between two controls inside one shadow root never reaches `root` (both ends are the host
    there), so the shadow roots the focus has entered are listened to as well. Returns the way to stop. */
export const hearFocusIn = (root: Node, on: (el: Element) => void): (() => void) => {
  const heard = new Set<Node>(), seen = new WeakSet<Event>();
  /* the shadow roots on the focus's way in, and only those: one left behind (a widget swapped out, or moved out of
     `root`) is let go of */
  const into = (t: Element) => {
    const now = shadowRootsOf(t).filter((r) => r !== root && containsDeep(root, r.host));
    for (const r of heard) if (!now.includes(r as ShadowRoot)) { r.removeEventListener('focusin', fn); heard.delete(r); }
    for (const r of now) if (!heard.has(r)) { heard.add(r); r.addEventListener('focusin', fn); }
  };
  const fn = (e: Event) => {
    const t = eventOrigin(e);
    if (!isNode(t) || t.nodeType !== 1) return;
    into(t as Element);
    if (!containsDeep(root, t)) return;
    /* heard twice (on a shadow root, then on `root`) for a move into it: once is enough */
    if (seen.has(e)) return;
    seen.add(e);
    on(t as Element);
  };
  root.addEventListener('focusin', fn);
  /* the focus already in a shadow root in `root`: its next move stays in there */
  const d = deepActive();
  if (d && d !== root && containsDeep(root, d)) into(d);
  return () => { root.removeEventListener('focusin', fn); heard.forEach((r) => r.removeEventListener('focusin', fn)); heard.clear(); };
};
/* the focused control in `root`'s tree or in a shadow tree hosted there; else `root`'s own view of the focus */
const focusedIn = (root: Node): Element | null => { const d = deepActive(); return d && containsDeep(root, d) ? d : activeIn(root); };
/* stops that browsers give Tab but not all of them a tabIndex of 0 (editable text, a player with its controls) */
const PLAIN_STOP = '[contenteditable]:not([contenteditable="false" i]), details > summary:first-of-type, iframe, audio[controls], video[controls]';
const FOCUSABLE = `button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), ${PLAIN_STOP}`;
/* in the order Tab follows: by its tabIndex, or, with no tabindex given, one of the stops above, but not editable text
   inside editable text (the outermost is the one that takes the focus) */
const inOrder = (el: HTMLElement) => el.tabIndex >= 0 || (!el.hasAttribute('tabindex') && el.matches(PLAIN_STOP) && (!el.hasAttribute('contenteditable') || el.isContentEditable));
const inEditable = (el: HTMLElement) => el.hasAttribute('contenteditable') && el.isContentEditable && !el.hasAttribute('tabindex') && !!el.parentElement?.isContentEditable;
/* laid out: a fixed element has no offsetParent either */
const laidOut = (el: HTMLElement) => el.offsetParent !== null || getComputedStyle(el).position === 'fixed';
/* what Tab can reach: laid out, not visibility: hidden (a clipped-away panel), not inside [inert] (a closed accordion
   region), not taken out of the order with a negative tabindex (a native button too: the inactive tabs of a Tabs),
   not disabled (a control in a disabled <fieldset> too, which the [disabled] test in FOCUSABLE misses), and, as
   browsers do, one stop per radio group (the focused or checked radio, else the first). The focused element
   stays in the list wherever it is, so the step from it is found. */
const shown = (el: HTMLElement) => (el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : getComputedStyle(el).visibility !== 'hidden');
const isRadio = (el: Element): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'radio' && !!el.name;
/* the candidates in the order Tab visits them: the document's order, with a shadow host's tree (its slots filled
   with what is assigned to them) in the host's place. The native query when nothing in `root` hosts a shadow tree */
const hostsIn = (root: Element): boolean => {
  if (root.shadowRoot) return true;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if ((n as Element).shadowRoot) return true;
  return false;
};
const candidates = (root: Element, focused: Element | null): HTMLElement[] => {
  if (!hostsIn(root)) return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE));
  const out: HTMLElement[] = [];
  const visit = (el: Element) => {
    /* a host that hands the focus on (delegatesFocus) is no stop of its own: its controls are */
    if (el.matches(FOCUSABLE) && !el.shadowRoot?.delegatesFocus) out.push(el as HTMLElement);
    /* a host taken out of the order (a negative tabindex) takes its tree out with it; the focus put in there by a
       script stays listed, so Tab steps on from it */
    if (el.shadowRoot && el !== root && (el as HTMLElement).tabIndex < 0 && el.hasAttribute('tabindex')) {
      if (focused && focused !== el && containsDeep(el, focused)) out.push(focused as HTMLElement);
      return;
    }
    if (el.shadowRoot) walk(el.shadowRoot);
    else if (el.localName === 'slot') { const got = (el as HTMLSlotElement).assignedElements({ flatten: true }); if (got.length) got.forEach(visit); else walk(el); }
    else walk(el);
  };
  const walk = (n: ParentNode) => { for (let c = n.firstElementChild; c; c = c.nextElementSibling) visit(c); };
  walk(root.shadowRoot ?? root);
  return out;
};
export const focusables = (root: HTMLElement) => {
  const a = focusedIn(root);
  const all = candidates(root, a).filter((el) => !closestDeep(el, '[inert]') && !el.matches(':disabled') && (el === a || (inOrder(el) && !inEditable(el) && laidOut(el) && shown(el))));
  /* each group's stop (a group is a name within a form, or, outside a form, within a tree: two shadow roots' groups of
     one name are two groups), found in one pass */
  const stops = new Map<Node, Map<string, HTMLInputElement>>();
  const groupOf = (el: HTMLInputElement): Node => el.form ?? el.getRootNode();
  for (const el of all) {
    if (!isRadio(el)) continue;
    const k = groupOf(el), g = stops.get(k) ?? new Map<string, HTMLInputElement>(), cur = g.get(el.name);
    stops.set(k, g);
    if (!cur || (cur !== a && (el === a || (el.checked && !cur.checked)))) g.set(el.name, el);
  }
  return all.filter((el) => !isRadio(el) || stops.get(groupOf(el))?.get(el.name) === el);
};
/** Internal to the React package. The first stop in `root` to put the focus on as an overlay opens, not an embedded page
    or a player: keys pressed in an iframe, Escape among them, never reach the overlay, and a player takes the arrow
    keys and Space. Tab goes to them. */
export const firstStop = (root: HTMLElement): HTMLElement | undefined => focusables(root).find(notEmbedded);
const notEmbedded = (el: HTMLElement) => !el.matches('iframe, audio, video');
/* Tab and Shift+Tab inside `root`, wrapping: from `from` to the next stop that takes focus (one that refuses it, a
   control disabled a moment ago, is passed over instead of holding focus where it was) */
/** Whether Tab can stop on `el` now: connected, reachable by Tab, laid out and shown, not inert or disabled. */
export const canFocus = (el: HTMLElement) => el.isConnected && el.matches(FOCUSABLE) && !el.closest('[inert]') && !el.matches(':disabled') && inOrder(el) && !inEditable(el) && laidOut(el) && shown(el);

/** Internal to the React package. Whether an item that takes the focus from a script (a menu's, not a Tab stop) can take
    it now: shown and not inert. (Not by its offsetParent, which jsdom has for no element: an app's own tests open menus
    there) */
export const canLand = (el: HTMLElement) => el.isConnected && !el.closest('[inert], [hidden]') && !el.matches(':disabled') && getComputedStyle(el).display !== 'none' && shown(el);

function step(root: HTMLElement, from: Element | null, back: boolean, beside: HTMLElement[] = []) {
  const own = focusables(root), more = beside.flatMap(focusables);
  /* with stops beside it only, the panel itself is one, so that Tab comes back to it */
  const list = more.length ? [...(own.length ? own : [root]), ...more] : own, n = list.length;
  if (!n) return;
  const i = list.indexOf(from as HTMLElement), start = i < 0 ? (back ? n : -1) : i;
  for (let k = 1; k <= n; k++) {
    const c = list[(((start + (back ? -k : k)) % n) + n) % n];
    c.focus();
    if (isFocused(c)) return;
  }
}

/* ---------------------------------------------------------------- one state for the page
   The focus and layer stacks, the scroll lock and what a modal hid are the page's, not a copy's: two copies of this
   package loaded at once (an app that depends on @satin-glass/core itself, at a version its bundler does not merge
   with the one @satin-glass/react uses) would otherwise each keep their own, and an overlay of one would not see
   those of the other (Escape closing both, the focus going back under a modal, the scroll unlocked under it). So the
   state lives on the global object, under a registered symbol, and the first copy's is used by all. A copy that keeps
   it in another shape (SHAPE) keeps its own, and says so once. */
const SHAPE = 1;
/** a press as it began (`t`, its event's own time, which also names it), and the one it repeats, if it does (`after`,
    that one's `t`) */
type Press = { t: number; x: number; y: number; type: string; button: number; after?: number };
type PressEvent = Pick<PointerEvent, 'isTrusted' | 'timeStamp' | 'clientX' | 'clientY' | 'button'>;
type Shared = {
  shape: number;
  /** the control last pressed, for the focus to go back to (see `opener`), and whether that is being listened for */
  pressed: { el: HTMLElement; at: number } | null; listening: boolean;
  /** whether the listener that reads the press across shadow roots is there (a later field: a copy of an earlier
      version neither sets nor reads it) */
  pressPath?: boolean;
  /** the last press, null once a key came after it (a later field, unset until it is listened for) */
  press?: Press | null;
  gone: WeakMap<HTMLElement, Layer>; following: Set<Layer>; traps: HTMLElement[]; entries: TrapEntry[]; stack: Layer[];
  /** what is shown beside every modal, and Tab goes to after the modal's own stops (a later field; see `tabBeside`) */
  beside?: Set<HTMLElement>;
  nextRank: number; seq?: number; ranks: WeakMap<LayerOrder, number>; hostOrder: WeakMap<HTMLElement, LayerOrder>; orderedHosts: Set<HTMLElement>; closed: WeakSet<LayerOrder>;
  locked: boolean; savedPad: string; savedOverflow: string; holds: number; madeHidden: Set<HTMLElement>;
  /* (since 0.12: missing where an older copy of this module made the state) */
  under?: WeakMap<LayerOrder, Under>; shown?: Set<Under>; hosts?: WeakSet<Element>;
  /** the scrollbar's width published as --sg-scroll-lock-gap for the lock now held, 0 or unset for none (a later
      field, kept by an accessor on `locked`: see the scroll lock) */
  gap?: number;
  /** the root's own inline overflow (x and its priority, y and its), kept while a lock hides it (a later field, kept by the same accessor) */
  rootOverflow?: [string, string, string, string];
  /** the body's own inline overflow (x and its priority, y and its), kept while a lock hides it (a later field: `savedOverflow`
      is the shorthand, which reads '' where one axis alone is set; kept by the same accessor, so either copy's unlock
      gives it back) */
  bodyOverflow?: [string, string, string, string];
  /** the page's width before the lock, where the copy taking it is to read it again to find the gap (see there) */
  gapFrom?: number;
  closingHidden: boolean; closingQuietly: boolean;
  /** the Escape handler on the document while a layer is open (one, whichever copy put it there) */
  keydown: ((e: KeyboardEvent) => void) | null;
};
const KEY = Symbol.for('satin-glass.core.overlay');
const fresh = (): Shared => ({
  shape: SHAPE, pressed: null, listening: false,
  gone: new WeakMap(), following: new Set(), traps: [], entries: [], stack: [],
  nextRank: 0, ranks: new WeakMap(), hostOrder: new WeakMap(), orderedHosts: new Set(), closed: new WeakSet(),
  locked: false, savedPad: '', savedOverflow: '', holds: 0, madeHidden: new Set(),
  closingHidden: false, closingQuietly: false, keydown: null,
});
const S: Shared = (() => {
  const g = globalThis as unknown as Record<symbol, Shared | undefined>;
  const had = g[KEY];
  if (!had) return (g[KEY] = fresh());
  if (had.shape === SHAPE) return had;
  console.warn('@satin-glass/core: another copy of this package, of a different version, is loaded; overlays of the two do not see each other. Install one version.');
  return fresh();
})();

/** Moves focus into `root` and keeps Tab inside it. Returns a release function that restores focus. */
/* Safari does not focus a button that is clicked, so a layer opened by a click found the page itself focused (or the
   nearest focusable container around the button, such as a tab panel) and gave focus back there on close. The control
   last pressed stands in for it (a moment ago, and still in the page).
   The control is the first on the press's path, across shadow roots (the host would be the first outside them).
   A copy of an earlier version may have put its own listener here (`listening`), which reads a press inside a
   shadow root as its host: this one, added after it, runs after it and has the last word. */
if (typeof document !== 'undefined' && !S.pressPath) {
  S.listening = true; S.pressPath = true;
  document.addEventListener('pointerdown', (e) => {
    const el = pathMatch<HTMLElement>(e, 'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    S.pressed = el ? { el, at: performance.now() } : null;
  }, true);
}
/* The last press, and whether it repeats the one before, for a panel to tell a press aimed at what was there before it
   opened (see samePlace). By the events' own time: a slow opening holds the second press's event back. Only a person's
   presses: a script's (a test's, all at 0,0 and at once) are aimed at nothing. A key between two presses makes the
   second no repeat; a modifier does not, as it repeats while held */
const near = (e: PressEvent, p: Press, ms: number) => e.button === p.button && e.timeStamp >= p.t && e.timeStamp - p.t <= ms && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= 16;
/** Internal, for the tests: the record of the press `e` begins, `p` being the one before. */
export const nextPress = (e: PressEvent & { pointerType: string }, p: Press | null | undefined): Press =>
  ({ t: e.timeStamp, x: e.clientX, y: e.clientY, type: e.pointerType, button: e.button, after: p && p.type === e.pointerType && near(e, p, 500) ? p.t : undefined });
if (typeof document !== 'undefined' && S.press === undefined) {
  S.press = null;
  document.addEventListener('pointerdown', (e) => { if (e.isTrusted) S.press = nextPress(e, S.press); }, true);
  document.addEventListener('keydown', (e) => { if (!/^(Shift|Control|Alt|AltGraph|Meta)$/.test(e.key)) S.press = null; }, true);
}
/* `from`, as opener() would take it while the focus is held in a layer above `root` (where activeElement says nothing
   of this opening): outside `root` and below it, with the control pressed a moment ago when `from` is nothing or holds
   it (Safari). null when neither is there */
const openerBelow = (root: HTMLElement, from?: Element | null): HTMLElement | null => {
  const i = layerIndexOf(root);
  /* in this document and focusable (an SVG link too), outside `root` and below it */
  const ok = (e: Element | null | undefined): e is HTMLElement => !!e && e !== document.body && e.ownerDocument === document
    && e.isConnected && !within(root, e) && layerIndexOf(e) <= i && typeof (e as HTMLElement).focus === 'function';
  /* named, but inside this root or a layer above it: not this opening's own (the focus held there), so none */
  if (from && from !== document.body && from.isConnected && !ok(from)) return null;
  const p = S.pressed;
  const recent = p && ok(p.el) && performance.now() - p.at < 3000 ? p.el : null;
  const f = ok(from) ? from : null;
  if (f && !(recent && recent !== f && containsDeep(f, recent))) return f;
  return recent;
};
const opener = (root: HTMLElement, from?: Element | null): HTMLElement | null => {
  /* the focused control itself (inside a shadow root, not its host), unless the focus is inside the overlay: a
     custom element in it holding the focus counts as the overlay's */
  const top = document.activeElement as HTMLElement | null;
  let a = top && containsDeep(root, top) ? top : deepActive() as HTMLElement | null;
  /* a control inside the overlay has the focus (an `autoFocus` field took it as the overlay mounted, before its trap
     is set up), or nothing has: what the caller says had it before the overlay opened, if that is still there and
     outside it (#291) */
  if (from !== undefined && (!a || a === document.body || containsDeep(root, a))) {
    const f = from as HTMLElement | null;
    a = f && f !== document.body && f.ownerDocument === document && f.isConnected && !within(root, f) && typeof f.focus === 'function' ? f : null;
  }
  /* never a control inside the overlay */
  const p = S.pressed;
  const recent = p && p.el.isConnected && !within(root, p.el) && performance.now() - p.at < 3000 ? p.el : null;
  if (a && a !== document.body && !(recent && recent !== a && containsDeep(a, recent))) return a;
  return recent ?? a;
};

/* Where focus goes back to: `el`, or, once it has left the document or cannot take focus (a menu item that opened a
   dialog as the menu closed: gone, or still folding away and inert), where the layer that held it would have given
   focus back (the menu's button), and so on down. `give` moves focus there, and on down the chain when `el` refuses
   it. */
/* Overlays closed while their exit runs, by their element: the layer as it was when removed (not when set aside by a
   pause), for its way back (#308). */
const gone = S.gone;
/* A way back that a layer gave (another overlay's `back`, such as a popover's anchor) may lead into an overlay that
   has closed since: still connected while its exit runs, about to go. On, then, to where that overlay gives the focus
   back, and so on (a Dialog opened from a Popover opened from a Sheet, all three closed at once: past the Sheet's
   button to the page's). Not into the trap's own root, and not past an overlay opened again (a layer for its element
   is on the stack and shown: one set aside, by Activity, is not open). */
/* the closed layers being followed now, across nested walks (a layer's back() is a trap's home(), which walks on):
   coming back to one, there is nowhere to go (a way back that leads into an overlay already being left) */
const following = S.following;
function onward(h: HTMLElement | null, root?: HTMLElement): HTMLElement | null {
  const mine: Layer[] = [];
  try {
    while (h && !(root && containsDeep(root, h))) {
      let l: Layer | undefined;
      for (let e: Element | null = h; e && !l; e = e.parentElement ?? (isShadow(e.parentNode) ? e.parentNode.host : null)) {
        const g = gone.get(e as HTMLElement);
        if (g && (!stack.includes(g) || (g.paused && g.retired)) && !stack.some((x) => x.el === e && !x.paused)) l = g;
      }
      if (!l) break;
      if (following.has(l)) return null;
      following.add(l); mine.push(l);
      h = l.back?.() ?? null;
    }
    return h;
  } finally { for (const l of mine) following.delete(l); }
}
/** Where the focus goes back instead of `el` when `el` is inside an overlay whose layer has been taken down (closed with
    pushLayer's removal, not set aside, and not opened again): the way back that layer gave (its `back`), and on past
    every closed overlay that one is in. `el` may still be in the document (the overlay's exit running) or not (the
    overlay gone). `el` itself when it is in no such overlay; null when a way back ends nowhere or comes round to an
    overlay already being followed. It does not check that the result can take the focus. For a way back that does not
    come from a focus trap, such as an anchored panel's anchor (#372). */
export const pastClosed = (el: HTMLElement | null): HTMLElement | null => onward(el);
function homeOf(el: HTMLElement | null, root?: HTMLElement): { home: () => HTMLElement | null; give: Give } {
  /* read when needed: a trap set up under that layer later may take over where it gives the focus back (#104) */
  const upL = el ? layerOf(el) : undefined;
  /* once only: that layer's way back may lead here again (`el` in this trap's own layer, re-opened during its exit) */
  let busy = false;
  const up = upL && ((): HTMLElement | null => {
    if (busy) return null;
    busy = true;
    try { return upL.back?.() ?? null; } finally { busy = false; }
  });
  /* `el` inside another overlay that has closed since (its layer gone, and no layer for that overlay's element on
     the stack, as there is once it is opened again): `el` is still in the document while the overlay's exit runs,
     but about to go with the overlay (#290). Only an overlay whose element holds `el` (not one that merely shares its
     portal), and never for an `el` inside the trap's own root (a panel that stays, the focus back on its own field) */
  const closed = () => !!upL && !!(!!upL.el && containsDeep(upL.el, el)) && !(root && containsDeep(root, el))
    && !stack.some((l) => (l === upL || l.el === upL.el) && !l.paused);
  const home = () => (el && el.isConnected && !el.closest('[inert]') && !el.matches(':disabled') && !closed() ? el : onward(up?.() ?? null, root));
  /* down the chain of openers until one takes focus: the opener may be gone, and the one below it connected but
     hidden (a menu item inside a closed panel). The walk stops at a candidate `blocked` rules out (under a modal).
     Returns whether a candidate took the focus */
  const give = (blocked?: (h: HTMLElement) => boolean) => {
    const seen = new Set<HTMLElement>();
    for (let h = home(); h && !seen.has(h); h = onward(h === el ? up?.() ?? null : layerOf(h)?.back?.() ?? null, root)) {
      if (blocked?.(h)) return false;
      seen.add(h);
      if (h === document.body) continue;   /* opened with nothing focused: no home to go back to */
      h.focus({ preventScroll: true });
      if (isFocused(h)) return true;
    }
    return false;
  };
  return { home, give };
}

const traps = S.traps;
/* where a trap gives the focus back. `blocked`: a place the focus must not go (under a modal), where it stops instead;
   returns whether something took the focus */
type Give = (blocked?: (h: HTMLElement) => boolean) => boolean;
/* one record per trap set up and not yet released (two traps on one root keep a record each): its root; where it
   starts (its initial element, else its first control, else itself); its way back in (that start, else the next stop
   that takes the focus, else its root); and where it gives the focus back, changeable: a trap set up under one that
   already has the focus (an overlay opened inside it that registered first, #104) takes over where that one would
   give it back, and that one gives it to this trap instead, so closing the inner one leaves the focus in the outer
   one, not on the page under it */
type TrapEntry = { root: HTMLElement; first: () => HTMLElement; enter: (skip?: HTMLElement) => HTMLElement | null; give: { get: () => Give; set: (g: Give) => void }; before: () => WeakSet<Layer> };
const entries = S.entries;
/* the newest record of a trap on `root` */
const entryOf = (root: HTMLElement) => { for (let k = entries.length - 1; k >= 0; k--) if (entries[k].root === root) return entries[k]; return undefined; };
/* the layer a trap lies in: its own (the same element), else the nearest one holding it. Not one inside it (an inline
   panel opened from it), and not one beside it in a shared portal. Looked up when needed, so the order a trap and its
   layer were set up in does not matter. */
const layerOfTrap = (root: HTMLElement): Layer | undefined => {
  for (let i = stack.length - 1; i >= 0; i--) if (stack[i].el === root) return stack[i];
  /* the nearest: the innermost element, whichever was pushed last */
  let best: Layer | undefined;
  for (const l of stack) if ((!!l.el && containsDeep(l.el, root)) && (!best || containsDeep(best.el!, l.el))) best = l;
  return best;
};
/* the top layer that hides the page under it (shown, inert, in a portal: what syncHidden hides behind) and was
   shown since a trap began, opened or shown again (not in `before`, the layers shown then: the trap's own, and those
   its openers lie in, which the focus may go back down through); null when there is none. A layer holding `root`
   (the trap closing) does not count, nor does a modal that only locks the scroll (a context menu), which hides
   nothing */
function coverSince(before: WeakSet<Layer>, root: HTMLElement): Layer | null {
  for (let i = stack.length - 1; i >= 0; i--) {
    const l = stack[i];
    if (!l.paused && l.inert && !before.has(l) && hostOf(l.el) && !containsDeep(l.el!, root)) return l;
  }
  return null;
}
/* the top layer that hides the page under it (as coverSince), whenever it was shown, other than those `root` holds
   (the closing trap's own, and inline ones inside it, which go with it). A layer holding `root` counts: closing an
   inline trap inside a dialog leaves the focus in that dialog */
function topCover(root: HTMLElement): Layer | null {
  for (let i = stack.length - 1; i >= 0; i--) {
    const l = stack[i];
    if (!l.paused && l.inert && hostOf(l.el) && !containsDeep(root, l.el!)) return l;
  }
  return null;
}
/* the trap that keeps the focus while a layer hides the page: the newest setup in the top layer that hides it, or in a
   shown layer above that one (its record: two setups on one root are told apart); null when nothing hides the page */
function pageTrap(): TrapEntry | null {
  const m = hidingIndex();
  if (m < 0) return null;
  let best: TrapEntry | null = null, at = -1;
  /* each by the top shown layer whose element holds it (not one beside it in a shared portal); not one in no layer,
     nor one whose own layer is set aside (an inline panel hidden for now) unless its element has a shown registration
     too */
  for (const en of entries) {
    const own = layerOfTrap(en.root);
    if (!own || (own.paused && !stack.some((l) => !l.paused && l.el === own.el))) continue;
    let i = stack.length - 1;
    while (i >= 0 && !(!stack[i].paused && stack[i].el && containsDeep(stack[i].el!, en.root))) i--;
    if (i >= m && i >= at) { best = en; at = i; }
  }
  return best;
}
/* Tab pressed in `root`, once what is in it has had the key. What it holds has it first (an editor that indents, a list
   that mounts its next rows, a hover card's own step in), and one it prevents is left to it. React hears keys where it
   renders into, for a portal <body> (or the shadow root `root` is in), above this listener: so `fn` is called there,
   by a listener put on as the key passes, the last one there (which hears the key also when React's handler stops
   it). Returns the function that ends it */
function hearTab(root: HTMLElement, fn: (e: KeyboardEvent) => void): () => void {
  let unwait = () => {};   /* takes that listener back: the key it waited for never came that far */
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    unwait();
    const r = root.getRootNode(), at: Node = isShadow(r) ? r : root.ownerDocument.body;
    if (root.contains(at)) { fn(e); return; }
    const late = (x: Event) => { unwait(); if (x === e) fn(e); };
    at.addEventListener('keydown', late);
    unwait = () => at.removeEventListener('keydown', late);
  };
  root.addEventListener('keydown', onKey);
  return () => { root.removeEventListener('keydown', onKey); unwait(); };
}
/* what `tabBeside` has registered, in the document's order; for the trap on `root`, only while that one holds the page */
const besideOf = (root: HTMLElement) => (S.beside?.size && pageTrap()?.root === root ? besides() : []);
const besides = () => [...(S.beside ?? [])].filter((e) => e.isConnected).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
/** Internal to the React package. `el`, shown above every modal and outside them all (the toasts), takes part in the
    order of Tab: while a modal holds the page, its stops come after the modal's last one, and Tab goes on from them to
    the modal's first, Shift+Tab the other way (#605). With no modal, Tab in it is the browser's. Returns the
    function that ends it. */
export function tabBeside(el: HTMLElement): () => void {
  (S.beside ??= new Set()).add(el);
  const off = hearTab(el, (e) => {
    if (e.defaultPrevented) return;
    const a = deepActive(), t = pageTrap();
    if (!t || !a || !containsDeep(el, a)) return;
    e.preventDefault();
    step(t.root, a, e.shiftKey, besides());
  });
  return () => { off(); S.beside?.delete(el); };
}
/* puts the focus into layer `l`: through the top trap in it (that trap's first stop and fallbacks), else on the
   layer's first control, also one reached by the arrow keys (a menu's items), else on the layer's element. Nothing
   inside `skip` (a closing inline panel, about to go) */
function enter(l: Layer, skip?: HTMLElement) {
  for (let k = entries.length - 1; k >= 0; k--) if (layerOfTrap(entries[k].root) === l && entries[k].enter(skip)) return;
  focusInto(l.el!, undefined, skip);
}
/** A focus trap's release, which gives focus back to where it was when the trap began; `resume()` puts focus back in
    the trap after its root was hidden (Suspense, Activity) and shown again, on the control that had it last (else the
    first), and returns the element it focused (null
    when it left the focus where it was). `first`: the element it focused as it began. Both are focused without
    scrolling: a panel that scrolls brings them into view itself (#242), and only while they still hold the focus (an
    app's focus handler may have moved it on). */
export type FocusTrap = (() => void) & { resume(): HTMLElement | null; readonly first: HTMLElement };
/** The shown modal layer's element that `el` lies under (on the page, or in a layer below it), other than the layer of
    `except`; null when none does. Where an anchored panel opened at once with a dialog around it gives the focus back:
    not to the page under that dialog (#104). */
export function modalCover(el: HTMLElement, except?: HTMLElement): HTMLElement | null {
  const skip = except ? layerIndexOf(except) : -1;
  for (let i = stack.length - 1; i >= 0; i--) {
    const l = stack[i];
    if (i === skip || l.paused || !l.modal || !l.el) continue;
    return layerIndexOf(el) < i ? l.el : null;
  }
  return null;
}
/* the opening of the overlay holding `el`: its layer's (an order it was pushed with comes first; the layer whose element
   holds it, not one beside it in a shared portal; paused too, as hiding an overlay does not change where it was
   opened), else its portal's (no layer yet, or already removed) */
function orderOf(el: HTMLElement): LayerOrder | undefined {
  for (let i = stack.length - 1; i >= 0; i--) if ((!!stack[i].el && containsDeep(stack[i].el!, el))) return stack[i].order;
  const h = hostOf(el);
  return h ? hostOrder.get(h) : undefined;
}
/** Whether the overlay holding `el` was opened inside the one holding `outer` (its opening descends from that one's),
    known from their portals before either has pushed a layer: an inner one whose effects came first. */
export function openedInside(el: HTMLElement, outer: HTMLElement): boolean {
  const o = orderOf(outer);
  return !!o && descends(orderOf(el), o);
}
/** The element of the shown layer that the overlay holding `el` was opened inside: the nearest of its opening's
    ancestors that has a shown layer; null when there is none. Where an anchored panel opened at once with a popover
    around it gives the focus back: into that popover, not to the page (#104). */
export function openedIn(el: HTMLElement): HTMLElement | null {
  return shownAround(orderOf(el));
}
/* the element of the nearest shown layer among the ancestors of the opening `o` */
function shownAround(o: LayerOrder | undefined): HTMLElement | null {
  for (let p = o?.parent ?? null; p; p = p.parent) {
    for (let j = stack.length - 1; j >= 0; j--) if (stack[j].order === p && !stack[j].paused && stack[j].el) return stack[j].el;
  }
  return null;
}
/** Internal to the React package. Where the focus goes back from the overlay holding `el`, opened inside the one
    holding `outer` in its own portal, by its own way, before any trap around it took that over (null: nowhere).
    Undefined when `el` is in no such overlay. A popover opened at once with a dialog inside it
    (the dialog's effects first, so the focus is already in the dialog) takes this for where it was opened from: the
    dialog's opener, not the dialog's button (#104). */
export function wayBackIn(el: Element, outer: HTMLElement): HTMLElement | null | undefined {
  const inside = (l: Layer) => !!l.el && l.el !== outer && !containsDeep(outer, l.el) && openedInside(l.el, outer);
  const holder = [...stack].reverse().find((l) => inside(l) && containsDeep(l.el!, el));
  if (!holder) return undefined;
  /* the way back it had of its own, before the traps around it (opened at once with it) took it over: theirs lead
     into each other, and the first of them out to where they were all opened from */
  return (holder.first ?? holder.back)?.() ?? null;
}
/* into a layer's element: `start` (where its trap starts), else its first control that takes the focus, also one out
   of the Tab order (a menu's items, reached by the arrow keys), else the element itself */
const ROVING = '[tabindex="-1"]:not(:disabled):not([aria-disabled="true"])';
const focusInto = (el: HTMLElement, start?: HTMLElement, skip?: HTMLElement): HTMLElement | null => {
  for (const c of [start, ...focusables(el), ...el.querySelectorAll<HTMLElement>(ROVING), el]) {
    if (!c || (!!skip && containsDeep(skip, c))) continue;
    if (c === el && !el.hasAttribute('tabindex')) el.tabIndex = -1;
    const was = document.activeElement;
    c.focus({ preventScroll: true });
    if (isFocused(c)) return c;
    const a = document.activeElement as HTMLElement | null;
    if (a !== was && a && a !== document.body) return a;   /* moved on by a focus handler */
  }
  return null;
};
/** Whether the layer holding `el` is under one that has the focus or that is a shown modal (an overlay opened inside
    it whose effects came first, or a modal opened above it meanwhile): then it takes no focus as it opens or is shown
    again. 'focus' when a layer above has the focus, 'modal' when only a modal is above it, false otherwise. */
export function heldAbove(el: HTMLElement): 'focus' | 'modal' | false {
  const i = layerIndexOf(el);
  if (i < 0) return false;
  const a = document.activeElement;
  if (a && a !== document.body && layerIndexOf(a) > i) return 'focus';
  return stack.slice(i + 1).some((l) => !l.paused && l.modal) ? 'modal' : false;
}
/** Moves focus into `root` and keeps Tab inside it (and, while it holds the page, in what `tabBeside` adds). While it
    is the newest trap in the top layer that hides the page (pushLayer's modal), focus that leaves by other ways comes back: a script focusing a control in what that layer
    hid, or the focused control taken out of `root`. Returns a release function that gives the focus back to the
    element that had it when the trap began, even one inside `root`.
    `from` is the element that had the focus before the overlay opened, read before its contents mounted. When it is
    passed and, as the trap begins, nothing has the focus or an element inside `root` has it (an `autoFocus` field
    focused as it mounted), the focus goes back to `from` instead: if it can take the focus, is in this document and
    is outside `root` and not `<body>`. Otherwise (`from` null, gone, inside `root`), it goes nowhere and stays where
    it is, unless a control was pressed (below).
    Either way, a control outside `root`, still in the document and pressed a moment ago is where the focus goes back
    when there is no other target, or when that target contains the control: Safari does not focus a button it clicks,
    leaving the focus on `<body>` or on a focusable container around it. */
export function trapFocus(root: HTMLElement, initial?: HTMLElement | null, from?: Element | null): FocusTrap {
  /* the focus already in a layer above this one (an overlay opened inside it, whose effects came first: both open at
     once, or an Activity showing them again, #104) stays there; this one gives focus back where that one would */
  const now = document.activeElement as HTMLElement | null, above = heldAbove(root);
  const under = above !== false;
  /* the focus held above, and the caller names where it was before this opening: a control outside this root and
     outside the layers above it (an outer Dialog closed and opened again from another button while hidden, its inner
     one open throughout, #358). That is this opening's way back, not the one the trap above would give (which may
     lead through this overlay's earlier opening). A caller that names none keeps that one's */
  const ownFrom = above === 'focus' && from !== undefined ? openerBelow(root, from) : null;
  const { home, give } = homeOf(ownFrom ?? opener(root, from), root);
  /* the layers shown as this trap begins: on release, a modal shown since (opened or shown again) above where the
     focus would go back keeps the focus */
  let before = new WeakSet(stack.filter((l) => !l.paused));
  /* a layer opened above this one from inside it falls back here when its opener is gone */
  const own = layerOf(root);
  if (own && !own.back && own.el && (own.el === root || containsDeep(root, own.el))) own.back = home;
  traps.push(root);
  /* where it was opened, read now: a root removed with its portal (unmounted) has none to read when released */
  const order = orderOf(root);
  const firstOf = () => (initial && containsDeep(root, initial) ? initial : null) ?? root.querySelector<HTMLElement>('[data-autofocus]') ?? firstStop(root) ?? root;
  const first = firstOf();
  /* where the focus was put: another control where that one refused it (not where the app's own handler sent it on) */
  let landed: HTMLElement = first, tried = first;
  if (first === root && !root.hasAttribute('tabindex')) root.tabIndex = -1;
  /* focus `to`, or when it no longer takes it (disabled while hidden), the first control that does, else the panel;
     never one `blocked` rules out (under a modal). `scroll`: into view as Tab would (not as the overlay opens, whose
     panel reveals its first stop itself) */
  const land = (to: HTMLElement, blocked?: (h: HTMLElement) => boolean, self = true, scroll = false): HTMLElement | null => {
    /* `to` first: the fallbacks are listed only when it refuses */
    for (const c of (function* () { yield to; yield* focusables(root).filter(notEmbedded); yield root; })()) {
      if (blocked?.(c) || (!self && c === root)) continue;
      if (c === root && !root.hasAttribute('tabindex')) root.tabIndex = -1;
      const was = deepActive();
      let got = false;
      const on = () => { got = true; };
      tried = c;
      c.addEventListener('focus', on, true); c.focus({ preventScroll: !scroll }); c.removeEventListener('focus', on, true);
      if (isFocused(c)) return c;
      const a = deepActive() as HTMLElement | null;
      /* a focus handler moved it on (to a field of its own choosing, even the one that had it, or into a menu it
         opened): that is where it went */
      if ((got || a !== was) && a && a !== document.body) return a;
    }
    return null;
  };
  let released = false;
  let giveNow: Give = give;
  /* registered before anything is focused: a focus handler may set up a trap that looks for this one */
  const entry = { root, first: firstOf, enter: (skip?: HTMLElement) => land(firstOf(), skip && ((c) => containsDeep(skip, c)), false) ?? focusInto(root, undefined, skip), give: { get: () => giveNow, set: (g: Give) => { giveNow = g; } }, before: () => before };
  entries.push(entry);
  /* its first stop. One it chose itself (a mark, its first control) that refuses the focus (disabled for now) gives
     way to the next that takes it; an `initial` the caller passed is tried alone, as that caller goes on through its
     own ways in (a Drawer's body before its header) */
  if (!under) { if (first === initial) first.focus({ preventScroll: true }); else if (land(first)) landed = tried; }
  else if (above === 'modal' && now && now !== document.body && !containsDeep(root, now) && layerIndexOf(now) < layerIndexOf(root)) {
    /* re-opened during its exit above a modal opened meanwhile, with an overlay still open inside it: the focus, left
       in that modal (now under this one, and hidden), goes to the top shown modal layer, the one Escape now closes:
       where its trap starts (an action sheet's Cancel), or its first control (a menu that only holds the scroll) */
    const i0 = layerIndexOf(root);
    for (let i = stack.length - 1; i > i0; i--) {
      const l = stack[i];
      if (l.paused || !l.modal || !l.el) continue;
      enter(l);
      break;
    }
  }
  const tabOn = (e: KeyboardEvent) => {
    if (e.defaultPrevented || released) return;
    const a = deepActive(), out = !!a && a !== document.body && !containsDeep(root, a);
    /* set aside: a trap around this one, or the browser, moves the focus on */
    if (!out && layerOfTrap(root)?.paused) return;
    /* in a trap inside this one, which takes the key itself if it passed there */
    const inner = a && !out ? traps.find((t) => t !== root && containsDeep(root, t) && containsDeep(t, a) && !layerOfTrap(t)?.paused) : undefined;
    if (inner && eventWithin(e, inner)) return;
    /* move focus ourselves: WebKit's default Tab skips buttons, which would let focus escape the trap */
    e.preventDefault();
    /* put outside by a handler, or in a trap it set up inside (an overlay it opened): the focus stays there */
    if (out || inner) return;
    step(root, focusedIn(root), e.shiftKey, besideOf(root));
  };
  const unhearTab = hearTab(root, tabOn);
  /* the last element in the root that had the focus: shown again (resume), the focus goes back there (#104) */
  const had = focusedIn(root);
  /* a control that takes the focus: an HTML element, or an SVG one (a focusable chart mark) */
  const control = (t: unknown): t is HTMLElement => t instanceof HTMLElement || (typeof SVGElement !== 'undefined' && t instanceof SVGElement);
  let lastIn: HTMLElement | null = control(had) && had !== root && containsDeep(root, had) ? had : null;
  const lostFocus = () => { const a = document.activeElement; return !a || a === document.body; };
  /* given back once the next frame's callbacks have run, after the latest loss: a control that gives it back itself on
     the next frame (a calendar whose second month went with its focused day) does so first. Three times at most while
     each one given it is lost again by then (a control rendered anew as it takes the focus): then left */
  const afterFrame = (f: () => void) => { if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(f, 0)); else setTimeout(f, 16); };
  /* `loss` counts the losses (a control taking the focus ends the one pending); `pending`, the one waiting */
  let loss = 0, pending = 0, streak = 0;
  const watch = typeof MutationObserver === 'undefined' ? null : new MutationObserver((records) => {
    if (pending || !lostFocus() || !lastIn) return;
    /* gone from the trap, or taken out and put back (moved): either way the browser let the focus go */
    const out = !containsDeep(root, lastIn) || records.some((r) => Array.from(r.removedNodes).some((n) => n === lastIn || containsDeep(n, lastIn)));
    if (out) giveBack();
  });
  function giveBack() {
    const mine = pending = ++loss;
    afterFrame(() => {
      if (mine !== loss) return;
      pending = 0;
      if (!lostFocus() || streak >= 3) return;
      streak++;
      mend();
      afterFrame(() => { if (loss === mine) streak = 0; });
    });
  }
  /* the trees watched for the focused control's removal: the root, and the shadow roots in it that hold the control
     that had the focus last (a mutation observer does not see into a shadow tree). Those shadow roots are listened
     to as the focus is captured too: a move inside one never reaches the document */
  let watched: ShadowRoot[] = [];
  /* a control in the trap took the focus: the last one; a loss waiting to be given back is over; and, taken other than
     by the trap giving it back, the count of recoveries in a row starts over */
  const took = (t: HTMLElement) => { lastIn = t; if (!mending) streak = 0; if (pending) { pending = 0; loss++; } rewatch(); };
  const rewatch = () => {
    const now = lastIn ? shadowRootsOf(lastIn).filter((r) => containsDeep(root, r.host)) : [];
    if (now.length === watched.length && now.every((r, k) => r === watched[k])) return;
    for (const r of watched) for (const k of ['focus', 'focusin']) r.removeEventListener(k, onDocFocus as EventListener, true);
    watch?.disconnect();
    watched = now;
    for (const r of now) for (const k of ['focus', 'focusin']) r.addEventListener(k, onDocFocus as EventListener, true);
    for (const t of [root, ...now]) watch?.observe(t, { childList: true, subtree: true });
  };
  /* only while it still has the focus: a focusin handler on the way up may have moved it on (heard first, below) */
  const unhear = hearFocusIn(root, (t) => { if (control(t) && t !== root && deepActive() === t) took(t); });
  /* back into the trap: on the control that had the focus last, if it is still there and can take it, else on the
     first stop (and with nothing to focus left, the panel itself). `scroll`: into view, as Tab would */
  const backIn = (scroll = false) => {
    const back = lastIn && containsDeep(root, lastIn) && !closestDeep(lastIn, '[inert]') && !lastIn.matches(':disabled') ? lastIn : null;
    return land(back ?? firstOf(), undefined, true, scroll);
  };
  /* Tab is kept in above, but the focus can leave by other ways while this is the trap that holds the page (see
     pageTrap): a script focusing a control in what the modal hid (the page, or a layer under it), or the focused
     control taken out (a step replaced, a row removed with its button, or moved), when the browser drops the focus
     to <body> and the next Tab goes to the page. Either way it comes back: to the control, put back, else into the
     trap. Layers above it (a menu, a popover), the toaster and live regions are not hidden, and the focus goes there
     freely. Focus in what is hidden is judged once the task that moved it is done (a microtask): an overlay opening
     above may take the focus before its layer is pushed and its portal shown (an `autoFocus` field as it mounts, its
     trap set up before its layer), and is shown by then */
  let mending = false;
  const mend = () => {
    if (released || mending || pageTrap() !== entry || !root.isConnected) return;
    mending = true;
    try { backIn(true); } finally { mending = false; }
  };
  const inHidden = (t: EventTarget | null) => { const h = isNode(t) && t.nodeType === 1 ? hostOf(t as HTMLElement) : null; return !!h && madeHidden.has(h); };
  /* once per task, and not again for the focus the mending itself moves (a focus handler in the trap that sends it
     back to the page is left as it is, not chased); and a few times at most before the next task, so a script that
     keeps sending it back (a microtask at a time) cannot hold the page up */
  let judging = false, rounds = 0;
  const judge = () => {
    if (judging) return;
    judging = true;
    queueMicrotask(() => {
      try {
        if (!inHidden(document.activeElement) || rounds >= 3) return;
        if (!rounds++) setTimeout(() => { rounds = 0; }, 0);
        mend();
      } finally { judging = false; }
    });
  };
  /* heard as it is captured on the document (and in the shadow roots watched): a control in the trap that stops the
     event on its way up is still the one that had the focus last. Only while it still has it: a listener before this
     one may have moved it on */
  const onDocFocus = (e: FocusEvent) => {
    const o = eventOrigin(e);
    if (control(o) && o !== root && containsDeep(root, o)) { if (deepActive() === o) took(o); return; }
    if (inHidden(e.target)) judge();
  };
  /* `focus` too, which comes first: a control taken out by its own focus handler is known before it goes */
  document.addEventListener('focus', onDocFocus, true);
  document.addEventListener('focusin', onDocFocus, true);
  /* Tab while the focus is on <body> (lost, and not yet given back): into the trap, not to the page */
  const onDocKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || e.defaultPrevented || !lostFocus() || released || pageTrap() !== entry) return;
    e.preventDefault();
    step(root, lastIn && containsDeep(root, lastIn) ? lastIn : null, e.shiftKey, besideOf(root));
    /* no stop left to Tab to: the panel itself */
    if (lostFocus()) backIn(true);
  };
  document.addEventListener('keydown', onDocKey);
  watch?.observe(root, { childList: true, subtree: true });
  rewatch();
  /* and the focus as this trap begins: a focus handler on its first stop may have sent it to the page already, or
     taken that stop out */
  judge();
  if (lostFocus()) giveBack();
  if (above === 'focus') {
    /* the nearest trap above this one, among those opened inside it: it gives the focus here from now on (while this
       one is still set up), and this one gives it where that one would have */
    const mineL = layerOfTrap(root), i0 = mineL ? stack.indexOf(mineL) : -1;
    let inner: HTMLElement | undefined, at = Infinity;
    for (const t of traps) {
      const l = layerOfTrap(t), i = l ? stack.indexOf(l) : -1;
      if (t !== root && i > i0 && i < at && mineL?.order && descends(l!.order, mineL.order)) { inner = t; at = i; }
    }
    const innerE = inner && entryOf(inner), rec = innerE?.give;
    if (innerE && rec) {
      /* (not with a way back of its own, above) */
      if (!ownFrom) giveNow = rec.get();
      /* what was shown when that one began, either way: a modal shown since then still covers the way back */
      before = innerE.before();
      /* this one gone: where this one gives it now (to a trap set up under it since, or on down). This setup, not
         another on the same root; and not into it while a modal hides it */
      const here = () => !released && !layerOfTrap(root)?.paused;
      rec.set((blocked) => {
        if (!here()) return giveNow(blocked);
        return !!(land(firstOf(), blocked, false) ?? (blocked?.(root) ? null : focusInto(root)));
      });
      /* and a layer opened from inside that one, whose opener has gone, falls back here too (two Sheets in a Dialog,
         the lower one closed first) */
      const innerL = layerOfTrap(inner!), back = innerL?.back;
      /* once this one is gone, the old way on down; once only, as that way may come back here through this layer */
      let busy = false;
      /* its own way back, before any trap around it takes it over (see wayBackIn) */
      if (innerL) innerL.first ??= back;
      if (innerL) innerL.back = () => {
        if (here()) return firstOf();
        if (busy) return null;
        busy = true;
        /* with a way back of its own (above), that one, which the inner one's leads past */
        try { return (ownFrom ? home() : back?.()) ?? null; } finally { busy = false; }
      };
    }
  }
  const release = () => {
    /* once: a second call must not take a newer trap on the same root out, nor move the focus again */
    if (released) return;
    released = true;
    unhearTab();
    unhear();
    document.removeEventListener('focus', onDocFocus, true);
    document.removeEventListener('focusin', onDocFocus, true);
    document.removeEventListener('keydown', onDocKey);
    for (const r of watched) for (const k of ['focus', 'focusin']) r.removeEventListener(k, onDocFocus as EventListener, true);
    watch?.disconnect();
    const t = traps.lastIndexOf(root);
    if (t >= 0) traps.splice(t, 1);
    entries.splice(entries.indexOf(entry), 1);
    /* an opening let go as a new one of the same overlay begins (closeHidden): that one gives the focus its way */
    if (S.closingQuietly) return;
    const a = document.activeElement;
    if (!(!a || containsDeep(root, a) || a === document.body)) return;
    /* opened inside another overlay that is still shown (a popover open with a dialog inside it from the start, the
       dialog's effects first, so it took the page's control as its opener): its way back leads out of that overlay,
       so the focus goes into it instead, as an anchored panel's does (#104). Only for one without a trap of its own
       (a trap around it has already taken this one's way back over), and not when that one is under a modal */
    const outer = shownAround(order), h = outer && !traps.includes(outer) ? home() : null;
    if (outer && !traps.includes(outer) && !(h && (containsDeep(outer, h) || layerIndexOf(h) >= layerIndexOf(outer))) && !modalCover(outer, root) && focusInto(outer)) return;
    /* a modal shown since this trap began and hiding the page keeps the focus (#115). Either this trap was closed
       while hidden (Suspense, Activity) and the modal was shown meanwhile outside the hidden tree, or the modal was
       opened from inside this trap (an inline panel) and is still open. Focus already in or above that modal stays;
       else the chain of openers is walked down only as far as that modal, and with nothing there, the focus goes
       into the modal as its own trap would put it */
    /* last: nothing took the focus, or what did is under a modal (one a focus handler on the way showed): into the
       top modal that hides the page, if there is one, rather than left on <body> or under it. Never into this
       closing root */
    const settle = (cover?: Layer | null) => {
      for (let n = 0; n < 3; n++) {
        /* the top cover, or the one shown since when it is higher (an inline modal inside this root, still open) */
        let t = topCover(root);
        if (cover && stack.includes(cover) && (!t || stack.indexOf(cover) > stack.indexOf(t))) t = cover;
        const now = document.activeElement;
        if (!t) return;
        /* already in it; but not in this closing root inside it, unless the cover itself is in there */
        if (now && containsDeep(t.el!, now) && (!containsDeep(root, now) || containsDeep(root, t.el!))) return;
        if (now && now !== document.body && !containsDeep(root, now) && layerIndexOf(now) >= stack.indexOf(t)) return;
        /* entered again if a focus handler there shows another modal */
        enter(t, containsDeep(root, t.el!) ? undefined : root);
      }
    };
    const since = coverSince(before, root), top = topCover(root);
    /* a modal shown before this trap began but above the one shown since (a way back taken over from an overlay
       opened inside this one, #104) covers it too */
    const cover = since && top && stack.indexOf(top) > stack.indexOf(since) ? top : since;
    if (!cover) {
      /* not under a modal shown before it either (one the way back, taken over from an overlay opened inside this
         one, #104, leads under) */
      giveNow(top ? (h) => layerIndexOf(h) < stack.indexOf(top) : undefined);
      settle();
      return;
    }
    const at = () => stack.indexOf(cover);
    /* focus in or above the cover stays. While the focus is inside this closing root, that holds only when the
       cover's own element contains it (an inline panel), not when the two merely share a portal */
    if (a && a !== document.body && (containsDeep(root, a) ? containsDeep(cover.el!, a) : layerIndexOf(a) >= at())) return;
    giveNow((h) => layerIndexOf(h) < at());
    settle(cover);
  };
  return Object.assign(release, {
    first: landed,
    /* a modal trap holds the focus: shown again, it takes it back from wherever it went meanwhile, unless it is in a
       layer opened above this one (a menu from this dialog, shown again first) */
    resume() {
      const a = document.activeElement, mine = layerOf(root)?.el;
      if (a && a !== document.body && (containsDeep(root, a) || (mine && inLayerAbove(mine, a)))) return null;
      /* a modal opened above it meanwhile (outside what was hidden) keeps the focus: this one is under it */
      const mineL = layerOfTrap(root), i = mineL ? stack.indexOf(mineL) : -1;
      if (i >= 0 && stack.slice(i + 1).some((l) => !l.paused && l.modal)) return null;
      /* the control that had the focus last (backIn); what it holds may have changed while hidden: a control gone or
         disabled gives way to the first */
      return backIn();
    },
  });
}

/** Moves focus on from `from` as Tab (or Shift+Tab, `back`) would, inside the focus trap that holds `from` — for a
    panel portalled outside that trap (a menu or popover opened in a dialog) whose Tab leaves it for its anchor's
    next stop. Outside any trap, the layer that holds `from` decides, when it was given `tab` (a popover passes Tab
    past its edge on to its anchor, and so on down to a trap). Returns false when nothing took it: the browser's
    own Tab moves on from `from`. */
export function tabFrom(from: HTMLElement, back = false): boolean {
  for (let i = traps.length - 1; i >= 0; i--) if (containsDeep(traps[i], from) && !layerOfTrap(traps[i])?.paused) { step(traps[i], from, back, besideOf(traps[i])); return true; }
  return layerOf(from)?.tab?.(from, back) ?? false;
}

/* ---------------------------------------------------------------- layer stack (Esc order, scroll lock, inert page) */
/* back: where the layer gives focus back to on closing, while that is still in the document; tab: its own Tab from
   an element inside it (see tabFrom); paused: its overlay is hidden for now (Suspense, Activity), so it keeps its place
   in the stack but locks nothing, hides nothing and takes no Escape until it is shown again */
type Layer = { onEscape: () => void; modal: boolean; el: HTMLElement | null; inert: boolean; back?: () => HTMLElement | null; first?: () => HTMLElement | null; tab?: (from: HTMLElement, back: boolean) => boolean; paused?: boolean; rank: number; own?: boolean; order?: LayerOrder;
  /* registered after every layer with a smaller one (see pushLayer's removal) */
  seq: number;
  /* set aside, and its overlay closed while hidden: it is let go once shown again (closeHidden), and is closed until then */
  retired?: boolean;
  /* of a layer that hides the page, until it has an order (S.under then) */
  under?: Under };
/* what is under an opening that hides the page. `had`: the children of <body> there as it began to. `late`, while it is
   set aside: those that had come since and stay over it, so that what comes meanwhile is told apart (see syncHidden) */
type Under = { had: WeakSet<Element>; late?: WeakSet<Element> };
const stack = S.stack;

/* ---- the order of layers (#104). A layer's place is its opening's rank: openings are ranked in the order they are
   first registered, an opening's ancestors (the overlays it was opened inside) before it. So an overlay opened inside
   another is always above it, even when it registers first (React connects a child's effects before its parent's:
   both open at once, or an Activity showing them again), and two unrelated overlays stay in the order they were
   opened. An opening keeps its rank while it is set aside (paused, and taken down so: Activity hides an overlay by
   pausing its layer, then removing it, and shows it again by pushing one) and comes back to its place. One whose
   layers were all removed while shown was closed: when it pushes a layer again (re-opened during its exit, a tooltip
   shown again as it fades, a long-lived portal's next layer) it is a new opening, above what was opened meanwhile. */
/** An overlay opening's place among the layers (opaque): made with the opening it was opened inside, ranked when it,
    or an opening inside it, first registers a layer. Pass it as `pushLayer`'s `opts.order`, or give it to the
    overlay's portal with `setLayerOrder` so that every layer whose element is in that portal takes it. */
export type LayerOrder = { readonly parent: LayerOrder | null };
export const createLayerOrder = (parent: LayerOrder | null = null): LayerOrder => ({ parent });
const ranks = S.ranks;
const rankOf = (o: LayerOrder): number => {
  let r = ranks.get(o);
  /* not ranked yet, or ranked before its parent was renewed (re-opened during its exit while this one had no layer):
     after its parent */
  const p = o.parent ? rankOf(o.parent) : -1;
  if (r === undefined || r < p) { r = S.nextRank++; ranks.set(o, r); }
  return r;
};
const hostOrder = S.hostOrder;
/* the portals given an order, for placing those that hold none of their opening's shown layers (see placeHosts) */
const orderedHosts = S.orderedHosts;
/* openings whose layers were all removed while shown: renewed when they push one again */
const closed = S.closed;
/** Gives a portal (a child of <body>) its opening's order: a layer whose element is inside it takes that place unless
    `pushLayer` is given its own, a layer pushed from inside it before this was called too. null forgets it. */
export function setLayerOrder(host: HTMLElement, order: LayerOrder | null) {
  if (!order) {
    const was = hostOrder.get(host);
    hostOrder.delete(host); orderedHosts.delete(host);
    /* the layers it holds no longer belong to that opening: they keep their place, as layers without an order (and what
       they have under them, which that opening lets go with the last of them) */
    let left = false;
    for (const l of stack) if (!l.own && l.el && hostOf(l.el) === host) { left ||= l.inert && !l.paused; l.order = undefined; }
    if (was && left && !stack.some((l) => l.inert && l.order === was)) S.under?.delete(was);
    return;
  }
  hostOrder.set(host, order); orderedHosts.add(host);
  /* layers pushed from inside it already (their effects ran before the portal's own) take its place now: a new one
     when that opening was closed, as when they had been pushed with it */
  let moved = false;
  for (const l of stack) if (!l.own && l.el && hostOf(l.el) === host) { l.order = order; l.rank = rankOf(order); moved = true; }
  if (moved && closed.has(order)) { closed.delete(order); renew(order); }
  if (moved) stack.sort((x, y) => x.rank - y.rank);
  placeHosts(host);
  if (moved) syncHidden();
}
const descends = (o: LayerOrder | undefined, of: LayerOrder) => { for (let p = o?.parent ?? null; p; p = p.parent) if (p === of) return true; return false; };
function renew(order: LayerOrder) {
  const inner = stack.filter((l) => l.order && descends(l.order, order)).sort((x, y) => x.rank - y.rank);
  ranks.delete(order);
  const r = rankOf(order);
  for (const l of stack) if (l.order === order) l.rank = r;
  const seen = new Set<LayerOrder>();
  for (const l of inner) { const o = l.order!; if (!seen.has(o)) { seen.add(o); ranks.delete(o); } l.rank = rankOf(o); }
  stack.sort((x, y) => x.rank - y.rank);
}
/* paint order follows the stack: overlays share one z-index, so the later portal in <body> paints on top. Only
   portals that carry an order (the library's own) are moved, and only among themselves. `entering` is the portal whose
   layer has just come in or been shown again (its entrance and its focus under way) */
function placeHosts(entering?: HTMLElement | null) {
  /* each ordered host at the place of its topmost shown layer (a paused one holds no place) */
  const top = new Map<HTMLElement, number>();
  stack.forEach((l, i) => { const h = !l.paused && l.el && hostOf(l.el); if (h && hostOrder.has(h)) top.set(h, i); });
  /* a portal given an opening's order that holds none of its shown layers (a context menu's scrim and lifted item,
     beside the menu's own portal) goes just under the lowest portal that holds them */
  const lowest = new Map<LayerOrder, number>();
  for (const [h, i] of top) { const o = hostOrder.get(h)!; if (!(lowest.get(o)! <= i)) lowest.set(o, i); }
  for (const h of orderedHosts) {
    if (!h.isConnected) { orderedHosts.delete(h); continue; }
    const i = top.has(h) ? undefined : lowest.get(hostOrder.get(h)!);
    if (i !== undefined) top.set(h, i - 0.5);
  }
  const list = [...top.keys()].sort((x, y) => top.get(x)! - top.get(y)!);
  if (list.length < 2) return;
  /* the fewest moves, and not of what a move would cost: the most valued chain already in order stays where it is and
     the rest go in around it. Without moveBefore a move takes a portal out of the document: an <iframe> in it loads
     again and a <video> stops (kept above all), and its CSS transitions end (the entering portal's are under way) */
  const keepsState = canMoveBefore();
  const worth = list.map((h) => 1 + (h === entering ? 10 : 0) + (!keepsState && h.querySelector('iframe, video, audio, object, embed') ? 100 : 0));
  const best: number[] = [], prev: number[] = [];
  list.forEach((h, j) => {
    best[j] = worth[j]; prev[j] = -1;
    for (let i = 0; i < j; i++) if (best[i] + worth[j] > best[j] && list[i].compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING) { best[j] = best[i] + worth[j]; prev[j] = i; }
  });
  const stay = new Set<HTMLElement>();
  for (let j = best.indexOf(Math.max(...best)); j >= 0; j = prev[j]) stay.add(list[j]);
  let after: HTMLElement | null = null;
  const first = list.find((h) => stay.has(h))!;
  for (const h of list) {
    if (!stay.has(h) && !(after && after.nextSibling === h)) move(h, after ? after.nextSibling : first);
    after = h;
  }
}
const canMoveBefore = () => typeof (Element.prototype as { moveBefore?: unknown }).moveBefore === 'function';
/* moveBefore (where there is one) keeps an <iframe>'s document, media playing, animations and transitions running */
function move(h: HTMLElement, before: Node | null) {
  const a = deepActive() as HTMLElement | null, had = a && containsDeep(h, a) ? a : null;
  const parent = h.parentNode as (ParentNode & Node & { moveBefore?: (n: Node, c: Node | null) => void }) | null;
  if (!parent) return;
  try { if (canMoveBefore()) { parent.moveBefore!(h, before); return; } } catch { /* not movable so: insert */ }
  parent.insertBefore(h, before);
  if (had && !isFocused(had)) had.focus({ preventScroll: true });
}

/* the index of the layer that holds `node`: the top one whose element holds it, else (a scrim beside the panel in its
   portal) the top one whose portal holds it. By the element first, so two panels mounted in one container (a core
   user's own #overlays) are told apart. */
function layerIndexOf(node: Node): number {
  /* a paused layer (its overlay hidden for now) holds nothing: a node in a portal it shares belongs to a shown one */
  for (let i = stack.length - 1; i >= 0; i--) if (!stack[i].paused && (!!stack[i].el && containsDeep(stack[i].el!, node))) return i;
  for (let i = stack.length - 1; i >= 0; i--) { const e = stack[i].el, h = e && hostOf(e); if (!stack[i].paused && h && containsDeep(h, node)) return i; }
  return -1;
}
const layerOf = (node: Node): Layer | undefined => stack[layerIndexOf(node)];

/* The page stops scrolling under a modal layer. Where its scrollbar takes room (a mouse on Windows, macOS set to always
   show it), hiding the overflow gives that room back to the page, and everything would move sideways by it. What is
   laid out in the page is held by adding the scrollbar's width to the body's padding. What is fixed to the window is
   not in the body's padding: it is told the width as --sg-scroll-lock-gap on the root (the library's to write, an
   app's to read; 0 unless a lock has hidden a scrollbar that took room), for an app's fixed bar to add to its right
   inset, as the toasts do (#600: the docs' fixed header grew from 1425 to 1440 px whenever a dialog opened).
   - Not scrollbar-gutter on the root, which would hold everything by itself: the scrim is an ordinary fixed box and
     does not reach into the root's gutter, so the dimming would end a scrollbar's width short of the window's edge.
   - The width is the room this lock gives back, found as the lock is taken. A page that keeps a scrollbar gutter
     of its own gives none back. On an ordinary page (the root's overflow visible on both axes, no containment on
     the root or the body, stated or implied, and a body with a box) the body's overflow is the viewport's and the scrollbar goes: its width, from the one
     layout read there always was. On any other page that is not known beforehand (a root that scrolls by itself
     keeps its scrollbar, unless what overflowed was the body's own), so there the page's width is read again once
     the overflow is hidden, and the gap is what it grew by: one more layout, on such pages only. Where nothing is
     given back the page is not padded either (the padding moved its content by the scrollbar's width).
   - Read once: a page that starts or stops overflowing, or is zoomed, while locked keeps the width it had, and the
     body keeps the padding it had (its own, in its own px, read as the lock is taken: a padding that changes at a
     breakpoint while locked, or a body under CSS zoom, is not allowed for).
   - The scrollbar is taken to be at the right, as the padding always has: that is where the engines put the
     page's own, also on a right-to-left page. A browser set to put it at the left (Firefox's layout.scrollbar.side,
     a right-to-left system) is not allowed for; nothing here can read which side it is on.
   - Two copies of this package share the lock (above), and one of an earlier version neither writes the gap nor takes
     it back. So the gap follows the shared state's `locked` itself, whichever copy changes it, from when a copy with
     this code is loaded: written as it turns true (every copy sets it before it hides the overflow, so the scrollbar
     is still there to measure), taken back as it turns false. A lock an earlier copy took before that has no gap;
     one it takes on a page that is not ordinary (above) has none either, since it reads nothing again. */
/* Where the root's overflow is its own (not visible on both axes: html { overflow-x: hidden } is enough), the window
   scrolls by the root and the body's overflow is no longer the window's: hiding the body's alone left the page
   scrolling under the modal (#602 R-157). There the root's is hidden, and given back, with the shared state's `locked`,
   so that either copy's unlock does; and the body's only where the body scrolls by itself, as hiding it on one of
   the window's height would cut the page off there and lose its place. */
/* an element's inline overflow, axis by axis, and the body's given back so (one axis set alone reads as '' in the
   shorthand, which would clear it) */
const axes = (e: HTMLElement): [string, string, string, string] => [e.style.overflowX, e.style.getPropertyPriority('overflow-x'), e.style.overflowY, e.style.getPropertyPriority('overflow-y')];
const giveBody = (b: HTMLElement) => {
  if (!S.bodyOverflow) return;
  const [x, xp, y, yp] = S.bodyOverflow; S.bodyOverflow = undefined;
  if (b.style.overflow === 'hidden') { b.style.setProperty('overflow-x', x, xp); b.style.setProperty('overflow-y', y, yp); }
};
const LOCK_GAP = '--sg-scroll-lock-gap';
const publishGap = (px: number) => {
  const root = document.documentElement;
  if (S.gap) root.style.removeProperty(LOCK_GAP);
  S.gap = px > 0 ? px : 0;
  if (S.gap) root.style.setProperty(LOCK_GAP, `${S.gap}px`);
};
if (!Object.getOwnPropertyDescriptor(S, 'locked')?.set) {
  let locked = S.locked;
  Object.defineProperty(S, 'locked', {
    configurable: true, enumerable: true, get: () => locked,
    set(v: boolean) {
      if (v === locked) return;
      locked = v;
      S.gapFrom = undefined;
      const root = document.documentElement, b = document.body;
      /* the body's own, read before a copy hides it, and given back before that copy puts its shorthand back, which then
         finds it as it was; unless something else has been written there meanwhile */
      if (v) S.bodyOverflow = axes(b); else giveBody(b);
      if (!v) {
        if (S.rootOverflow) { const [x, xp, y, yp] = S.rootOverflow; root.style.setProperty('overflow-x', x, xp); root.style.setProperty('overflow-y', y, yp); S.rootOverflow = undefined; }
        return publishGap(0);
      }
      const w = root.clientWidth, sw = innerWidth - w;
      const cs = getComputedStyle(root), bs = getComputedStyle(b);
      const open = (cs.overflowX || 'visible') === 'visible' && (cs.overflowY || 'visible') === 'visible';
      /* (`cs` is live: what is read of it below is not the overflow) */
      if (!open) {
        const st = root.style;
        S.rootOverflow = axes(root);
        for (const k of ['overflow-x', 'overflow-y']) st.setProperty(k, 'hidden', 'important');
      }
      if (!(sw > 0)) return publishGap(0);
      /* containment, stated or implied (a size container, content-visibility), keeps the body's overflow its own */
      const free = (x: CSSStyleDeclaration) => (!x.contain || x.contain === 'none') && (!x.containerType || x.containerType === 'normal' || x.containerType === 'scroll-state') && (!x.contentVisibility || x.contentVisibility === 'visible');
      const plain = open && free(cs) && free(bs) && bs.display !== 'contents';
      /* a gutter kept: its room stays, though the root's width reads as if it had gone (Chromium) */
      if ((cs.getPropertyValue('scrollbar-gutter') || 'auto') !== 'auto') return publishGap(0);
      if (plain) return publishGap(sw);
      /* not known beforehand: the copy that takes the lock reads the width again (syncLock), if it has this code */
      publishGap(0); S.gapFrom = w;
    },
  });
}
function syncLock() {
  const need = stack.some((l) => l.modal && !l.paused) || S.holds > 0;
  if (need === S.locked) return;
  const b = document.body;
  /* read before anything is written: the padding the body has, from a stylesheet or its own style */
  const bs = getComputedStyle(b), pad = need ? parseFloat(bs.paddingRight) || 0 : 0;
  const scrolls = need && [bs.overflowX, bs.overflowY].some((o) => o === 'auto' || o === 'scroll');
  S.locked = need;   /* (and the gap with it: above) */
  if (need) {
    S.savedPad = b.style.paddingRight; S.savedOverflow = b.style.overflow;
    S.bodyOverflow = axes(b);   /* (again, for a page whose first copy has no such accessor) */
    if (!S.rootOverflow || scrolls) b.style.overflow = 'hidden';
    if (S.gapFrom !== undefined) { publishGap(document.documentElement.clientWidth - S.gapFrom); S.gapFrom = undefined; }
    if (S.gap) b.style.paddingRight = `${pad + S.gap}px`;
  } else {
    /* (with `locked`, above, it has been given back already) */
    giveBody(b);
    if (b.style.overflow !== S.savedOverflow) b.style.overflow = S.savedOverflow;
    b.style.paddingRight = S.savedPad;
  }
}

/* A modal layer hides everything under it from assistive technology (aria-modal alone is not honoured everywhere):
   aria-hidden on every child of <body> except the portal of the top modal layer, the portals of layers opened above it
   (a menu or a dialog opened from a drawer), and live regions and the toaster at the top of <body> (toasts must still
   be announced; a live region inside the app, a table's sort announcement, does not keep the whole app exposed).
   The scrim already takes the pointer and the focus trap the keyboard; aria-hidden, unlike inert, costs no style
   recalculation of the page, so the overlay's first frame stays light. Only what this hid is given back. */
const madeHidden = S.madeHidden;
const hostOf = (el: HTMLElement | null) => { let e = el; while (e && e.parentElement && e.parentElement !== document.body) e = e.parentElement; return e && e.parentElement === document.body ? e : null; };
/* the index of the top layer that hides the page under it: shown, inert, in a portal (-1: none) */
function hidingIndex(): number {
  for (let i = stack.length - 1; i >= 0; i--) if (stack[i].inert && !stack[i].paused && hostOf(stack[i].el)) return i;
  return -1;
}
const children = () => Array.from(document.body.children);
/* the record of a layer's opening: kept by its order, so that a new layer of the same opening (Activity takes its layers
   down and pushes them anew) goes on with it */
function underOf(l: Layer): Under {
  const by = (S.under ??= new WeakMap()), known = (l.order && by.get(l.order)) ?? l.under ?? { had: new WeakSet(children()) };
  l.under = known;
  if (l.order) by.set(l.order, known);
  return known;
}
/* brings the records up to date with the openings that hide the page now: begun, set aside, shown again */
function syncUnder() {
  const now = new Set(stack.filter((l) => l.inert && !l.paused && hostOf(l.el)).map(underOf)), was = S.shown;
  for (const u of was ?? []) if (!now.has(u)) u.late = new WeakSet(children().filter((c) => !u.had.has(c)));
  for (const u of now) if (u.late) { for (const c of children()) if (!u.late.has(c)) u.had.add(c); u.late = undefined; }
  S.shown = now;
}
/* a portal of this library's (or of an app's own on this module), whether or not a layer in it is on the stack now */
const ours = (c: HTMLElement) => !!S.hosts?.has(c) || hostOrder.has(c) || c.classList.contains('sg-portal');
function syncHidden() {
  syncUnder();
  const m = hidingIndex(), under = m >= 0 ? stack[m].under : undefined;
  const keep = new Set<Element>();
  if (m >= 0) for (let i = m; i < stack.length; i++) { const h = hostOf(stack[i].el); if (h && !stack[i].paused) keep.add(h); }
  const want = new Set<HTMLElement>();
  if (m >= 0) for (const c of Array.from(document.body.children) as HTMLElement[]) {
    if (keep.has(c) || c.matches('script, style, link, template, [aria-live], [role="status"], [role="alert"], [role="log"], .sg-portal--toasts') || c.querySelector(':scope > .sg-toaster')) continue;
    /* what joined <body> since the modal opened is not hidden: it is most often something opened over it, another
       library's picker or a payment frame, which would be taken away from the keyboard and the screen reader (#733 R-350),
       also when a menu opens or closes above that modal (#768). A modal opened after it has it underneath, and hides it
       until it closes. The price: a part of the page that joins late stays exposed as long */
    if (under && !under.had.has(c) && !ours(c)) continue;
    if (c.getAttribute('aria-hidden') !== 'true' || madeHidden.has(c)) want.add(c);
  }
  for (const c of madeHidden) if (!want.has(c)) { c.removeAttribute('aria-hidden'); madeHidden.delete(c); }
  for (const c of want) if (!madeHidden.has(c)) { c.setAttribute('aria-hidden', 'true'); madeHidden.add(c); }
}
const onKeydown = (e: KeyboardEvent) => {
  /* an Escape that ends an IME composition (Korean, Japanese) belongs to the text field, not the layer */
  if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229) return;
  /* taken already by what has the focus (a combobox putting its text back, a field's own Escape): not the layer's too,
     which would close the dialog around it on the same key */
  if (e.defaultPrevented) return;
  /* the top layer that is shown: a hidden one (paused) passes Escape to the one under it */
  let top: Layer | undefined;
  for (let i = stack.length - 1; i >= 0 && !top; i--) if (!stack[i].paused) top = stack[i];
  if (!top) return;
  e.preventDefault();
  top.onEscape();
};

export type LayerRemoval = (() => void) & { pause(on: boolean): void };
/** Puts an overlay on the layer stack: Escape goes to the top one, a modal one locks the page's scroll and (unless
    `opts.inert` is false: an anchored menu that only holds the scroll) hides the rest of the page from assistive
    technology. `el` is the
    overlay's element (any element inside its portal). `opts.back` says where the overlay gives focus back to on
    closing (a focus trap records its own); a layer opened from inside this one goes there when its opener is gone.
    `opts.tab` handles Tab from an element inside a layer that is not a focus trap (see `tabFrom`): true when it
    moved focus, false to leave it to the browser. `opts.order` places it among the layers by its opening (see
    `LayerOrder`; by default the order of its portal, else the order it is pushed in). Returns the removal. Calling it
    says the overlay is closing: while no layer for `el` is on the stack, a control inside `el` (still in the page
    while the overlay's exit runs) is no longer where a focus trap gives the focus back, unless the control is inside
    that trap's own root. The removal's `pause(true)` sets the layer aside while its overlay is hidden
    (Suspense, Activity: it keeps its place, so layers above and below it stay in order, but locks, hides and takes
    nothing) and `pause(false)` brings it back. */
export function pushLayer(onEscape: () => void, modal: boolean, el: HTMLElement | null = null, opts: { inert?: boolean; back?: () => HTMLElement | null; tab?: (from: HTMLElement, back: boolean) => boolean; order?: LayerOrder } = {}): LayerRemoval {
  const host = el && hostOf(el), order = opts.order ?? (host ? hostOrder.get(host) : undefined);
  /* its opening was closed (every layer removed), as when re-opened during its exit: a new opening, a new place, and
     the overlays still open inside it come along above it */
  if (order && closed.has(order)) { closed.delete(order); renew(order); }
  if (host) (S.hosts ??= new WeakSet()).add(host);
  /* opened again: what it recorded as it closed before is not this opening's way back */
  if (el) gone.delete(el);
  const layer: Layer = { onEscape, modal, el, inert: opts.inert ?? modal, back: opts.back, tab: opts.tab, rank: order ? rankOf(order) : S.nextRank++, own: !!opts.order, order, seq: (S.seq = (S.seq ?? 0) + 1) };
  if (!S.keydown) { S.keydown = onKeydown; document.addEventListener('keydown', onKeydown); }
  /* in its rank's place: above every layer ranked before it, below any ranked after (an overlay opened inside it
     that registered first) */
  let at = stack.length;
  while (at > 0 && stack[at - 1].rank > layer.rank) at--;
  stack.splice(at, 0, layer); placeHosts(host); syncLock(); syncHidden();
  const remove = () => {
    const i = stack.indexOf(layer), h = hostOf(layer.el);
    if (i < 0) return;
    if (h) (S.hosts ??= new WeakSet()).add(h);   /* (one put in <body> after its layer was pushed) */
    stack.splice(i, 1);
    /* closed: unless set aside, or another registration still shown holds its element (that one decides when it
       goes; one set aside does not, and will leave no record of its own). Set aside, it is closed too when it is
       taken down in a close (closeHidden) or its element has left the document: an overlay unmounted outright, whose
       layout cleanup sets its layer aside first, as for an Activity hiding it (#435); but not over the record of a
       registration of its element made after it, whichever is taken down first (one with no sequence, from another
       copy of this module, counts as later: such a layer is not written over, as before #435) */
    const had = layer.el ? gone.get(layer.el) : undefined;
    const shut = !layer.paused || ((S.closingHidden || !layer.el?.isConnected) && !(had && (had.seq ?? Infinity) > layer.seq));
    if (layer.el && shut && !stack.some((l) => l.el === layer.el && !l.paused)) gone.set(layer.el, layer);
    /* closed, unless taken down while set aside (to be shown again in its place), outside a close (closeHidden) */
    const o = layer.order;
    if (o && (!layer.paused || S.closingHidden) && !stack.some((l) => l.order === o)) closed.add(o);
    /* the next to hide the page from this order is a new opening, with everything there under it */
    if (o && layer.inert && (!layer.paused || S.closingHidden) && !stack.some((l) => l.inert && l.order === o)) S.under?.delete(o);
    if (!stack.length && S.keydown) { document.removeEventListener('keydown', S.keydown); S.keydown = null; }
    placeHosts(); syncLock(); syncHidden();
  };
  return Object.assign(remove, {
    pause(on: boolean) { if (!!layer.paused === on || !stack.includes(layer)) return; layer.paused = on; placeHosts(on ? null : hostOf(layer.el)); syncLock(); syncHidden(); },
  });
}
/** Whether `target` is inside a layer opened above the layer whose element is `el` — a list opened from a popover
    is its own portal, yet a press in it is not a press outside the popover. */
export function inLayerAbove(el: HTMLElement, target: Node | null): boolean {
  const i = stack.findIndex((l) => l.el === el);
  return i >= 0 && !!target && layerIndexOf(target) > i;
}
export const topLayerCount = () => stack.length;
/** Internal to the React package. The control pressed a moment ago (as `trapFocus` reads it: Safari leaves the focus
    on `<body>`, or on a focusable container around it, when a button is clicked), if still in the page; null
    otherwise. For an overlay opened while hidden, whose trap begins only when it is shown, perhaps seconds later
    (#439). */
export function pressedNow(): HTMLElement | null {
  const p = S.pressed;
  return p && p.el.isConnected && performance.now() - p.at < 3000 ? p.el : null;
}
/** Internal to the React package. The press a panel opening now opens after, whatever opens it: the last one, or 0 after
    a key (#806). One long past counts for nothing: `samePlace` goes by the time since. */
export const pressBefore = (): number => S.press?.t ?? 0;
/** Internal to the React package. Whether `e` falls in the same place as the press `own` (from `pressBefore`), soon after
    it: a late event of that press, or one of the press that repeats it. Never for a script's event. */
export const samePlace = (e: PressEvent, own: number, p = S.press): boolean => e.isTrusted && !!own && !!p && (p.t === own || p.after === own) && near(e, p, 1000);
/** Internal to the React package. Runs `f` with `el` as the control pressed just now, then puts back the record it
    replaced: the press that opened an overlay while hidden, read then by `pressedNow`, stands again for that overlay's
    trap as it is shown, and for nothing after it (#439). */
export function withPress<T>(el: HTMLElement, f: () => T): T {
  const was = S.pressed;
  S.pressed = { el, at: performance.now() };
  try { return f(); } finally { S.pressed = was; }
}
/** Internal to the React package. The element of the layer holding `node` (the overlay it is in), or null when it is in
    none. Read while `node` is in the page: an anchored panel keeps it for an anchor the app may remove along with
    closing that overlay, which then has no way up to it (#435). */
export function overlayAround(node: Node): HTMLElement | null {
  /* the top shown layer whose element holds it: not one that only shares its portal */
  for (let i = stack.length - 1; i >= 0; i--) { const l = stack[i]; if (!l.paused && (!!l.el && containsDeep(l.el, node))) return l.el; }
  return null;
}
/** Internal to the React package. The overlay `panel` was closed while hidden (`on`), or opened again while still
    hidden (`!on`). Its layers stay set aside until it is shown again (see closeHidden), but its way back holds from
    now: an anchored panel outside the hidden part, anchored inside it and closing first, goes past it (#435). */
export function retireHidden(panel: HTMLElement, on: boolean) {
  for (const l of stack) {
    /* its own registrations (the panel, or a part inside it), never an overlay around it, which stays open */
    if (!l.paused || !l.el || !(l.el === panel || containsDeep(panel, l.el))) continue;
    if (on) {
      const had = gone.get(l.el);
      l.retired = true;
      if (!(had && had !== l && (had.seq ?? Infinity) > l.seq)) gone.set(l.el, l);
    } else l.retired = false;   /* (its record, if left, leads nowhere while it is on the stack and not retired) */
  }
}
/** Internal to the React package. Runs `f`, in which a layer removed while set aside (hidden) is closed: its opening
    is over, and opened again it ranks above what was opened meanwhile, not in its old place. For an overlay closed
    while an Activity hid it (#104). `quiet`: a focus trap released in `f` leaves the focus where it is (the overlay
    was opened again meanwhile, and that opening gives it back its own way). */
export function closeHidden(f: () => void, quiet = false) {
  const was = [S.closingHidden, S.closingQuietly];
  S.closingHidden = true; S.closingQuietly = quiet;
  try { f(); } finally { [S.closingHidden, S.closingQuietly] = was; }
}

/** Keeps the page's scroll lock (if there is one) until the returned release is called — for an overlay's exit
    animation. Unlocking brings the scrollbar back, which narrows the window: a centred panel still fading out
    would jump sideways by half the scrollbar's width. Release is idempotent. */
export function holdScrollLock(): () => void {
  if (!S.locked) return () => {};
  S.holds++;
  let done = false;
  return () => { if (done) return; done = true; S.holds--; syncLock(); };
}
