import { messagesFor, wordsScope, type Messages, type MessagesOverride } from './words';
import { useCallback, useEffect, useId, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, version, type ReactElement, type Ref, type RefCallback, type RefObject } from 'react';
import { createContext } from './context';
import { composedParent } from '@satin-glass/core';
import type { ThemeContrast, ThemeMode } from './foundation';

/** `data-*` attributes an item rendered from data, or a TabBar's Tab, passes to the element that stands for it: a
    test's hook (`data-case`, `data-testid`) or an app's own data. The names the library's stylesheets and code read
    (`data-sg-*`, and others such as `data-active`, `data-state` or `data-align`) are its own and left out, on any
    item; `data-autofocus`, which an app sets to choose a modal's first focus, is not one of them. An attribute the
    component sets on that element wins. A name is written in lower case, as the page keeps it (`data-Big` is
    `data-big`); one with a capital that is not an ASCII letter (`data-É`) is left out. `undefined` leaves one out,
    and `false` is written as "false" */
export type DataAttributes = { [key: `data-${string}`]: string | number | boolean | undefined };
/* The data attributes the library's stylesheets or its code read anywhere (by any selector: on an item, an ancestor
   or a part of one), without their data- prefix: none is an item's, on any item, so that no item takes on a look or a
   part the library gives by them (a table's alignment for a row inside it, a list's active option). An app's own
   names (data-case, data-testid) are not among them, nor data-autofocus, which an app sets to choose a modal's first
   focus (an item's too). item-data-attributes.test checks this list against the
   stylesheets and the code (a selector, a dataset property, an attribute read or set by name) */
const LIBRARY_DATA = new Set((
  'active align arriving at-top auto axis band bar bare c cancel cap change chosen chrome clock col ' +
  'collapsed compact constant cramped current date depth digits dir disabled done drag draw dropping enter fade fit ' +
  'footnotes form gap good grad grid has-leading held hidden highlighted hold hover i icon id indeterminate ' +
  'invalid jump k key keys kind label landing lane large large-shown layout leave leaving line lines ' +
  'loading look mono more-bottom more-top moving muted n name now on open orientation out outside pair part ' +
  'pass phase picked picking pop probe r readonly render resizing rings roll scale scroll secondary seg ' +
  'selectable sep sheen short-bar si sid side skip split state status step t tint title titled toast today tree ' +
  'tone transparent-top truncate unit val value variant vi wide wrap xl zoomed').split(' '));
/* An item's DataAttributes as they go on its element (#568), spread before the component's own attributes there, so
   that its own win, even one it leaves out (undefined). Only own enumerable keys named as an HTML data attribute (a
   name after the dash; its ASCII letters in lower case, as the page keeps them, so that "data-Big" is data-big and
   no spelling gets past a reserved name), none of the library's (data-sg-, LIBRARY_DATA), with a string, number or
   boolean, written as text (NaN too, which React would warn of): whatever a caller without types, or an object with
   more in it, passes otherwise is left out. A name is one React renders (data-_id, data-한글): after the dash, the
   characters of an XML name, as React's own check takes them (it drops and warns of any other, an emoji or "@") */
const DATA_NAME = /^data-[:a-z_\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02FF\u0370-\u037D\u037F-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\-.0-9\u00B7\u0300-\u036F\u203F-\u2040]+$/;
export function dataAttrs(d: DataAttributes | undefined): Record<string, string> | undefined {
  if (!d || typeof d !== 'object') return undefined;
  let out: Record<string, string> | undefined;
  for (const k of Object.keys(d)) {
    const name = k.replace(/[A-Z]+/g, (c) => c.toLowerCase());
    /* the name first: a key left out is not read (a getter there does not run). One with a capital past ASCII (É) is
       left out: the page would keep it, but React warns of it and calls it a mismatch on hydration */
    if (name !== name.toLowerCase() || !DATA_NAME.test(name) || name.startsWith('data-sg-') || LIBRARY_DATA.has(name.slice(5))) continue;
    const v = (d as Record<string, unknown>)[k];
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') (out ??= {})[name] = String(v);
  }
  return out;
}
/* for item-data-attributes.test only */
export const LIBRARY_DATA_NAMES: readonly string[] = [...LIBRARY_DATA];

/* the locale some provider above set, if any: only a set one becomes `lang` (else the page's own lang stands).
   ThemeProvider provides it and portals write it as `lang`; a part that sets another `lang` reads it to give its own
   words their language back */
export const LangCtx = /* @__PURE__ */ createContext<string | undefined>(undefined);
/** the direction the nearest ThemeProvider that gives one is written in (its `dir`), for what is portalled out of it */
export const DirCtx = /* @__PURE__ */ createContext<'ltr' | 'rtl' | undefined>(undefined);

/* the words in effect: the nearest ThemeProvider's `messages` over its outer providers' (while the language and
   script stay the same: `scope`, wordsScope), put over the built-in table of its language (`table`); `over` is the
   app's words alone. A component whose own locale is in another scope reads the built-in table of that one
   instead (messages.ts). Made inside a function whose call is marked pure: marking createContext alone would still
   leave its argument evaluated, and both tables in every bundle that imports this file (#819) */
export const MessagesCtx = /* @__PURE__ */ (() => createContext<{ scope: string; over: MessagesOverride | undefined; table: Messages }>({ scope: wordsScope('en-US'), over: undefined, table: messagesFor('en-US') }))();

/** Whether the focus is nowhere: on the page's body, or on nothing, as after what had it was removed. `el`'s own root
    alone cannot say: a focus outside its shadow root is nothing in it */
export const focusLost = (el: Element): boolean => { const a = el.ownerDocument.activeElement; return !a || a === el.ownerDocument.body; };

/** Whether `el` holds `n` as the page draws it: through shadow roots, and through the slots `n` is put in */
export const drawnInside = (el: Node, n: Element | null): boolean => { for (let x = n; x; x = composedParent(x)) if (x === el) return true; return false; };

export const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
/* whether an element has a box (it, or an ancestor, is not display: none). Where the browser has no checkVisibility, an
   ancestor drawn as display: none tells the same */
export const boxed = (el: HTMLElement) => {
  if (typeof el.checkVisibility === 'function') return el.checkVisibility();
  for (let e: HTMLElement | null = el; e; e = e.parentElement) if (getComputedStyle(e).display === 'none') return false;
  return true;
};

/** Semantic colours shared by tags, banners, meters, sparklines: one vocabulary across components. */
export type Tone = 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger';

/** True when a tone adds no colour of its own: left out (undefined), 'neutral', or 'default' (its name on MenuItem,
    ActionSheet, ListItem and Text before 0.9). The types dropped 'default' in 0.10; it still gives plain markup here,
    so a JavaScript app or a stored value that passes it is not given a data-tone or class that no rule styles. */
export const plainTone = (tone: string | undefined) => tone === undefined || tone === 'neutral' || tone === 'default';

/* a step of the spacing scale reads its token (so a theme that changes --sg-space-3 changes gap={3}); other numbers
   are 4 px units. Stack, Grid and Container share it */
const SPACE_STEPS = new Set([0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16]);
export const space = (v: number | string | undefined) => (v === undefined ? undefined : typeof v === 'number'
  ? (SPACE_STEPS.has(v) ? `var(--sg-space-${String(v).replace('.', '_')}, ${v * 4}px)` : `${v * 4}px`) : v);

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

/** A drag's release as a spring's initial velocity (signed progress per second, see core's springTiming): the speed
    the dragged thing was drawn moving at (px/s along the axis, after any resistance) over what is left to go, from
    `from` to `to` (px), signs kept: still heading away from `to` gives a negative one, and the spring carries on a
    little before it turns. Not capped. A non-finite one is 0; null when under 1 px is left (finish there, no motion). */
export function releaseSeed(v: number, from: number, to: number): number | null {
  const left = to - from;
  if (!(Math.abs(left) >= 1)) return null;
  const s = v / left;
  return Number.isFinite(s) ? s : 0;
}
/** A stack swipe's release, as each layer's spring seed (see releaseSeed): the top page drawn at `x` (px, in the
    stack's own direction) moving at `vx`, the page below drawn at −drawnW·shift + x·shift moving at shift·vx, the
    shade at opacity 1 − x/drawnW moving at −vx/drawnW, each over what it has left to go: a pop (`pop`) to the top
    page at nowW, the page below at 0 and the shade at 0, or a spring back to 0, −nowW·shift and 1. `drawnW` is the
    width the swipe drew with, `nowW` the stack's width at the release. The same width: one seed for all three (they
    stay in step exactly). A width changed between: each its own. A layer is null when it is done there: within 1 px
    of its place (the shade: within what 1 px of the top page's travel moves it), or, for the top page on a pop, at
    or past its end (the stack narrowed meanwhile); the others still go on their own seeds */
export function stackSeeds(vx: number, x: number, drawnW: number, nowW: number, shift: number, pop: boolean): { top: number | null; below: number | null; shade: number | null } {
  const topLeft = (pop ? nowW : 0) - x;
  const top = (pop ? topLeft > 1 : Math.abs(topLeft) >= 1) ? releaseSeed(vx, x, pop ? nowW : 0) : null;
  if (drawnW === nowW) return { top, below: top, shade: top };
  /* plain ratios here: the shade's distance is in opacity */
  const ratio = (v: number, left: number) => { const r = v / left; return left && Number.isFinite(r) ? r : 0; };
  const belowLeft = (pop ? 0 : -nowW * shift) - (-drawnW * shift + x * shift), shadeLeft = (pop ? 0 : 1) - (1 - x / drawnW);
  return {
    top,
    below: Math.abs(belowLeft) >= 1 ? ratio(shift * vx, belowLeft) : null,
    shade: Math.abs(shadeLeft * drawnW) >= 1 ? ratio(-vx / drawnW, shadeLeft) : null,
  };
}
/** How fast a drag drawn with resistance (d px of pointer travel drawn at sign(d)·2√|d|) moves on screen when the
    pointer moves at `v` px/s: the derivative, v/√|d|. It grows without bound toward d = 0, so it is taken at
    |d| = 0.25 at the least (where the drawing is 1 px out, twice the pointer's speed) */
export const resisted = (v: number, d: number): number => v / Math.sqrt(Math.max(0.25, Math.abs(d)));

/** A value that is controlled when `value` is given and uncontrolled otherwise, as the components' own `value`,
    `defaultValue` and `onChange` options are. Not for a value that is itself a function: React would call it as an
    initialiser or an updater.
    @param value the controlled value; undefined leaves the hook to keep the value itself
    @param defaultValue the starting value while uncontrolled
    @param onChange called with the new value whenever the setter is called, controlled or not. The one given takes
    effect when its render commits, before the commit sets up layout effects and attaches refs, so a render React
    throws away (a suspended transition) does not replace it. Call the setter from events and effects, not during
    render
    @returns the current value, and a function that sets it: it keeps the new value when uncontrolled, and calls
    `onChange` either way */
export function useControllable<T>(value: T | undefined, defaultValue: T, onChange?: (v: T) => void): [T, (v: T) => void] {
  const [current, set] = useResettable(value, defaultValue, onChange);
  return [current, set];
}
/* useControllable for a list, as a type only (`(useControllable as UseList)(…)`): the app's list is only read, and may
   be `as const`; the one given to `onChange` is the component's own, for the app to do as it likes with */
export type UseList = <T>(value: readonly T[] | undefined, defaultValue: readonly T[], onChange?: (v: T[]) => void) => [readonly T[], (v: T[]) => void];
/* the committed value of an app's callback, for handlers and effects to call: written in an insertion effect, as
   useControllable writes its onChange (#488), so a render React throws away (a suspended transition) never replaces
   the callback the shown component calls, and a handler or layout effect in the same commit already sees the new one;
   only a call earlier in the commit (a child's layout cleanup, a ref detachment, including an app's call to a
   component's setter from there) still sees the one before, which is still the committed one (#498) */
export function useLatest<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useInsertionEffect(() => { ref.current = value; });
  return ref;
}
/* useControllable with a third function, internal: it puts the latest `defaultValue` back while uncontrolled (a form's
   reset), calling no onChange; controlled, it does nothing, the value being the app's */
export function useResettable<T>(value: T | undefined, defaultValue: T, onChange?: (v: T) => void): [T, (v: T) => void, () => void] {
  const [inner, setInner] = useState(defaultValue);
  const controlled = value !== undefined;
  const current = controlled ? (value as T) : inner;
  /* the committed onChange and default: a render that never commits (a suspended transition) neither replaces the
     callback that the shown component calls (#488) nor reaches a reset. Written in an insertion effect, which runs
     in the commit before layout effects are set up and refs attached, so a setter called from those in the same
     commit (a child's layout effect moving the focus, a blur) already calls the new callback; one called earlier in
     the commit (a child's layout cleanup or ref detachment) still calls the one before. On the server none runs */
  const cb = useRef(onChange);
  const def = useRef(defaultValue);
  useInsertionEffect(() => { cb.current = onChange; def.current = defaultValue; });
  const set = useCallback((v: T) => {
    if (!controlled) setInner(v);
    cb.current?.(v);
  }, [controlled]);
  const reset = useCallback(() => { if (!controlled) setInner(def.current); }, [controlled]);
  return [current, set, reset];
}

/** true inside a Tooltip's trigger: an IconButton or TabBarAction there leaves out the `title` it would put on itself
    (its label), so the browser's own tooltip does not show beside the Tooltip. A title the app gives stays */
export const InTooltip = /* @__PURE__ */ createContext(false);

/** An app's event handler, then the component's own: the app's runs first and keeps the component from acting with
    `preventDefault()` (as MenuItem's onClick). For a handler the component sets on an element that also takes the
    app's props, so passing one (an `onKeyDown` to log keys) neither replaces the component's keyboard handling nor
    is dropped by it */
export function chain<E extends { defaultPrevented: boolean }>(app: ((e: E) => void) | undefined, own: (e: E) => void): (e: E) => void {
  return (e) => { app?.(e); if (!e.defaultPrevented) own(e); };
}

/* React 19 passes an element's ref as a prop; React 18 (a supported peer) keeps it on the element, and React 19 warns
   when that field is read, so the version decides which one to read */
const refInProps = Number(version.split('.')[0]) >= 19;
/** the ref an element was given, for a component that clones it with a ref of its own (Tooltip, HoverCard). A
    legacy string ref (React 18, class owners only) cannot be merged and is left out, as before */
export function refOf<T>(el: ReactElement): Ref<T> | undefined {
  const r: unknown = refInProps ? (el.props as { ref?: unknown }).ref : (el as unknown as { ref?: unknown }).ref;
  return typeof r === 'function' || (typeof r === 'object' && r !== null) ? (r as Ref<T>) : undefined;
}

/** One ref callback for several refs. React 19 lets a callback ref return a cleanup, called in place of the ref
    with null: the merged ref returns one that runs each ref's own cleanup, and for a ref without one calls it with
    null (an object ref is emptied). React 18 warns about a returned function, so there the merged ref returns
    nothing; React 18 calls it with null, which runs the same cleanups, so an app's ref written for React 19 is
    cleaned up under 18 too. */
export function mergeRefs<T>(...refs: (Ref<T> | undefined)[]): RefCallback<T> {
  let detach: (() => void) | null = null;
  return (node: T | null) => {
    if (node === null) {
      if (detach) detach();
      else for (const r of refs) { if (typeof r === 'function') r(null); else if (r) (r as { current: T | null }).current = null; }
      return;
    }
    const undo = refs.map((r): (() => void) | undefined => {
      if (typeof r === 'function') { const c: unknown = r(node); return typeof c === 'function' ? (c as () => void) : () => { r(null); }; }
      if (r) { (r as { current: T | null }).current = node; return () => { (r as { current: T | null }).current = null; }; }
      return undefined;
    });
    /* every cleanup runs even if one throws (the component's own refs are let go of), then the first error is thrown */
    const d = () => {
      if (detach === d) detach = null;
      let failed = false, error: unknown;
      for (const u of undo) { try { u?.(); } catch (e) { if (!failed) { failed = true; error = e; } } }
      if (failed) throw error;
    };
    detach = d;
    return refInProps ? d : undefined;
  };
}

/** `mergeRefs` kept across renders while the refs are the same: a callback ref an app passes is attached once, not
    detached and attached again on each render. The number of refs at a call must not change */
export function useMergedRefs<T>(...refs: (Ref<T> | undefined)[]): RefCallback<T> {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => mergeRefs(...refs), refs);
}

/* `rel` for a link that opens a new browsing context: split on HTML whitespace, each token once (case-insensitive,
   the first spelling kept), a conflicting opener dropped, noopener added (Link, ListItem) */
export const relFor = (rel: string | undefined) => {
  const seen = new Set<string>(), out: string[] = [];
  for (const t of (rel ?? '').split(/[\t\n\f\r ]+/)) {
    const k = t.toLowerCase();
    if (!t || k === 'opener' || seen.has(k)) continue;
    seen.add(k); out.push(t);
  }
  if (!seen.has('noopener')) out.push('noopener');
  return out.join(' ');
};

/** An id for wiring labels and descriptions (aria-labelledby, aria-controls, a gradient's url(#…)), the same on the
    server and in the browser that hydrates it: React's useId, from the component's place in the tree, not a count of
    renders. React writes it as ":R1:" (18), "«R1»" (19.0–19.1) or "_R_1_", after an app's identifierPrefix. Letters,
    digits and '-' are kept; '_' and every other character are written as "_<hex code>_", so it can stand in a CSS
    selector or a url(#…) without escaping, and two different ids (two roots with prefixes "a:b-" and "ab-") never
    become the same one. */
const idSafe = (s: string) => s.replace(/[^A-Za-z0-9-]/gu, (c) => `_${c.codePointAt(0)!.toString(16)}_`);
export function useStableId(prefix = 'sg'): string {
  return `${prefix}-${idSafe(useId())}`;
}

/* whether a ThemeProvider is above: without one a portal writes no settings, so the page's own (system) ones apply */
export const ProvidedCtx = /* @__PURE__ */ createContext(false);
/** The attributes that say which theme an element starts. Forced in both settings, its name. With either left to the
    system, "system" and what was asked in each: the server can write that, and the stylesheets answer it with their
    media queries (tokens' build-css.ts, foundation.css), so the first paint has the system's colours, and it stays the
    same once hydrated */
export const themeAttrs = (mode: ThemeMode, contrast: ThemeContrast) => mode === 'system' || contrast === 'system'
  ? { 'data-sg-theme': 'system', 'data-sg-mode': mode, 'data-sg-contrast': contrast }
  : { 'data-sg-theme': `${mode}${contrast === 'more' ? '-hc' : ''}` };

const noSubscribe = () => () => {};
/** false on the server and while the browser hydrates what the server wrote; true in every other render in the
    browser, the first one included. What the server cannot write (a portal into document.body) waits for it: React
    renders again right after the hydration commit, so a part that was open from the start appears then, while a
    browser rendering on its own (the usual case: an overlay opened later) has it at once, in the same commit. */
export function useClient(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

/** Keeps a component mounted until its exit animation has finished. Open from the start in server-rendered HTML,
    it mounts once hydrated (see useClient), so its portal exists in the commit its enter animation runs in. */
export function usePresence(open: boolean): { mounted: boolean; closing: boolean; done: () => void } {
  const client = useClient();
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  useIsoLayoutEffect(() => {
    if (open) { setMounted(true); setClosing(false); }
    else if (mounted) setClosing(true);
  }, [open]);
  const done = useCallback(() => { setMounted(false); setClosing(false); }, []);
  return { mounted: mounted && client, closing, done };
}

/** Average colour of an image (for tinted glass over media), read from a 16 × 16 canvas once the image has loaded.
    @param src the image's URL; a cross-origin image needs CORS for its pixels to be read
    @returns the colour as `rgb(…)`, or `undefined` when `src` is unset or empty, until an image has been read, and
    once an image does not load or its pixels cannot be read (a cross-origin image without CORS). While a replacement
    image loads, the colour before stays; a failure, or `src` taken away, clears it */
export function useImageTint(src: string | undefined): string | undefined {
  /* a colour belongs to the run of images it was read in: `run` goes up each time `src` is taken away, and a colour
     of an earlier run is never given. Counted while rendering, in state of its own that nothing else updates, so it
     holds wherever that render commits, also where effects do not run (hidden by an Activity) */
  const [seen, setSeen] = useState({ run: 0, none: !src });
  const run = !src && !seen.none ? seen.run + 1 : seen.run;
  if (!src !== seen.none) setSeen({ run, none: !src });
  /* the colour itself is kept outside React's state, and read as a store: what an image says is written when it says
     it, once, in the order things happened. In state it was an update in a queue, which React may hold back behind
     more urgent ones and work out again later against another image */
  const [store] = useState(() => {
    /* a new object for each thing an image says, "no colour" too: React 18 can be left holding a snapshot older than
       the one it rendered (a render begun again by a state update made while rendering), and would take a second
       `undefined` for no change */
    let tint: { c?: string; run: number } | undefined;
    const subs = new Set<() => void>();
    return {
      get: () => tint,
      set: (to: typeof tint) => { tint = to; subs.forEach((f) => f()); },
      subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
    };
  });
  const tint = useSyncExternalStore(store.subscribe, () => store.get(), () => undefined);
  /* the image the hook has now, as last committed: an image no longer it says nothing, from that commit on (its
     request is only ended by the effect below, some time later) */
  const now = useLatest({ src, run });
  useEffect(() => {
    if (!src) return;
    now.current = { src, run };   /* here too, should a commit behind a Suspense fallback have run this effect only */
    let alive = true;
    /* its colour, or none: it did not load, or could not be read */
    const say = (c?: string) => {
      if (!alive || now.current.src !== src || now.current.run !== run) return;
      /* no colour where the hook gives none already is nothing new: no render for it (an app that makes a new URL
         on each render would ask again after each failure) */
      const was = store.get();
      if (c === undefined && !(was?.run === run && was.c !== undefined)) return;
      store.set({ c, run });
    };
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 16;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(img, 0, 0, 16, 16);
        const d = g.getImageData(0, 0, 16, 16).data;
        let r = 0, gg = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
        const n = d.length / 4;
        say(`rgb(${Math.round(r / n)}, ${Math.round(gg / n)}, ${Math.round(b / n)})`);
      } catch { say(); /* the canvas could not be read (no 2D context, or tainted by a cross-origin image) */ }
    };
    img.onerror = () => say();   /* it does not load: missing, or cross-origin and served without CORS */
    img.src = src;
    return () => { alive = false; };
  }, [src, run, store, now]);
  return src && tint?.run === run ? tint.c : undefined;
}

/** The one item of a roving group that takes Tab: the chosen one, or the first enabled one when the chosen one is
    disabled (a disabled button cannot take focus, which would leave the whole group out of the tab order). */
export function tabStop(index: number, count: number, disabled: (i: number) => boolean): number {
  if (index >= 0 && index < count && !disabled(index)) return index;
  for (let i = 0; i < count; i++) if (!disabled(i)) return i;
  return -1;
}

/* Type-ahead (Select, Wheel, Menu): whether `text` starts with what was typed, both lower-cased. A Hangul consonant typed on
   its own (ㅈ: on a button there is nothing to compose a syllable in, so a Korean keyboard can send the bare
   consonant) also matches a syllable that begins with it, so ㅈ finds 자전거 and ㅂㅅ 부산, as a search by initials
   does. */
const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
export function startsWithTyped(text: string, typed: string): boolean {
  if (text.startsWith(typed)) return true;
  /* composed (a label written in decomposed jamo), and a leading jamo (ᄌ) read as the consonant it is (ㅈ) */
  text = text.normalize('NFC'); typed = typed.normalize('NFC');
  if (text.startsWith(typed)) return true;
  if (typed.length > text.length) return false;
  for (let i = 0; i < typed.length; i++) {
    const q = typed[i], t = text[i];
    if (q === t) continue;
    const j = q.charCodeAt(0), k = j >= 0x1100 && j <= 0x1112 ? j - 0x1100 : INITIALS.indexOf(q), c = t.charCodeAt(0) - 0xac00;
    if (k < 0 || c < 0 || c >= 11172 || Math.floor(c / 588) !== k) return false;
  }
  return true;
}

/* A list's name when its field has a visible label (#120; Select, Combobox): a reference to it, so a JSX label names
   it too. The list is portalled to document.body, which cannot reference a label inside a shadow root: a string label,
   else the built-in words, is also given as aria-label, which the browser reads only when the reference finds
   nothing. */
export const popupLabel = (label: unknown, labelId: string | undefined, fallback?: string) =>
  ({ 'aria-labelledby': labelId, 'aria-label': labelId ? (typeof label === 'string' ? label : fallback) : undefined });

/* A picker's names (#120): DatePicker, DateRangePicker, TimePicker. The field's button is an ordinary button: it
   reads its name, then what it shows (`valueId`: the value, "Check-in 20 Nov 2026", or the placeholder), so the value
   is heard when focus comes back to it and the visible text stays in the name (WCAG 2.5.3). A field with neither name
   showing its default placeholder reads the placeholder alone: the built-in words before it would say the same twice
   ("날짜 선택 날짜 선택"). The app's own name or the built-in words are read from a hidden span (`own`, at `nameId`), as
   a reference cannot point at an attribute.
   The panel is named in words, never by reference: the app's own aria-label (not blank), else the label's text (a JSX
   label's from useLabelText, in the browser, where alone the panel mounts), else the built-in
   words. A reference crashed Firefox's content process while DateRangePicker's panel was open (its status line is a
   live region), and could not reach a label inside a shadow root from document.body either. So a name in a language
   other than the picker's (`labelLang`, #425) cannot be a referenced span with its own `lang`: its language goes on
   the panel, and the panel's content is given its own language back. */
export function pickerName(fid: string, label: unknown, ariaLabel: string | undefined, fallback: string, shown: boolean, placeholder: unknown,
  labelLang: string | undefined, localeProp: string | undefined, inherited: string | undefined, fallbackLang?: string) {
  const mine = ariaLabel?.trim() ? ariaLabel : undefined;
  const labelId = label ? `${fid}-label` : undefined;
  const nameId = mine || !labelId ? `${fid}-name` : labelId, valueId = `${fid}-value`;
  const alone = !mine && !labelId && !shown && placeholder == null;   /* null too: the field then shows the default */
  const own = nameId === labelId || alone ? null : mine ?? fallback;
  return {
    labelId, nameId, valueId,
    /* the text of the hidden span, or null when the visible label names the field or the placeholder alone does */
    own,
    /* its language: `labelLang` for the app's own words (#425); for the built-in name, the language it is written
       in where that is not the field's (`fallbackLang`) */
    ownLang: own === null ? undefined : own === mine ? labelLang : fallbackLang,
    button: alone ? valueId : `${nameId} ${valueId}`,
    /* `drawn`: a JSX label's text, from useLabelText. The panel's name is read in the panel's language, so a name in
       `labelLang` puts that on the panel, and gives its content the language it would have had (#425): the picker's
       `locale`, else the one a provider set (the portal's), else the page's, read as the panel renders: an empty one
       (no language given) is kept, as `lang=""`, so the content is not read in the name's. A built-in name keeps the
       panel as it was */
    panel: (drawn: string | undefined) => {
      const authored = mine ?? (!labelId ? undefined : (typeof label === 'string' ? label.trim() : drawn) || undefined);
      const lang = authored !== undefined && labelLang ? labelLang : undefined;
      return {
        attrs: { 'aria-label': authored ?? fallback, lang: lang ?? localeProp },
        content: lang ? { lang: localeProp ?? inherited ?? (typeof document !== 'undefined' ? document.documentElement.lang : undefined) } : {},
      };
    },
  };
}

/* the text a label is read as: its text without aria-hidden or hidden parts, an element's aria-label or an image's alt
   in place of its content (the common cases of the accessible name, for a name that cannot be a reference) */
function spoken(n: Node): string {
  if (n.nodeType === Node.TEXT_NODE) return n.nodeValue ?? '';
  if (!(n instanceof Element) || n.getAttribute('aria-hidden') === 'true' || n.hasAttribute('hidden')) return '';
  const own = n.getAttribute('aria-label')?.trim();
  if (own) return ` ${own} `;
  if (n.tagName === 'IMG') return ` ${n.getAttribute('alt') ?? ''} `;
  if (n.tagName === 'BR') return ' ';
  return Array.from(n.childNodes, spoken).join('');
}

/* A JSX label's text, kept up to date as the label changes; undefined on the server, for a string label, or for a
   label with no text. Read from the field's mount, not when its panel opens: the panel takes focus as it mounts, and
   its name must be there by then */
export function useLabelText(el: RefObject<HTMLElement | null>, label: unknown): string | undefined {
  const [text, setText] = useState<string>();
  const jsx = !!label && typeof label !== 'string';
  useIsoLayoutEffect(() => {
    const e = el.current;
    if (!jsx || !e) { setText(undefined); return; }
    const read = () => setText(spoken(e).replace(/\s+/g, ' ').trim() || undefined);
    read();
    const watch = new MutationObserver(read);
    watch.observe(e, { subtree: true, childList: true, characterData: true, attributes: true });
    return () => watch.disconnect();
  }, [el, jsx]);
  return text;
}

/** Internal. Widgets with arrow, page, Home and End keys of their own: a list or viewer around one leaves them to it. */
export const WIDGETS = '[role="listbox"], [role="grid"], [role="treegrid"], [role="tree"], [role="slider"], [role="spinbutton"], [role="combobox"], [role="menu"], [role="menubar"], [role="tablist"], [role="radiogroup"]';

/** Internal. Whether warnings meant for the app's developer are said: false once a bundler has written 'production' for
    `process.env.NODE_ENV`. Tried, not asked with `typeof process`: a page has no `process` in a production bundle
    either, and one that loads the package with no bundler at all must not throw (it counts as development). */
export const DEV: boolean = /* @__PURE__ */ (() => { try { return process.env.NODE_ENV !== 'production'; } catch { return true; } })();

/* Problems with the data of a chart or tree, each said once per component in the browser's console, in development only
   and never from the server. The first MAX_SAID are said, then that the rest are not: `seen` (the component's own, in a
   ref) keeps no more, however many malformed records a long run brings */
const MAX_SAID = 20;
export function warnOnce(seen: { current: Set<string> | null }, component: string, problem: string): void {
  if (!DEV || typeof document === 'undefined') return;
  const s = (seen.current ??= new Set());
  if (s.size >= MAX_SAID || s.has(problem)) return;
  s.add(problem);
  console.warn(`@satin-glass/react ${component}: ${problem}`);
  if (s.size === MAX_SAID) console.warn(`@satin-glass/react ${component}: further problems of this kind are not reported`);
}
