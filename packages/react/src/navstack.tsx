/* NavigationStack (0.3): drill-in navigation inside a region — a settings list whose rows open their own pages, as
   deep as needed. push() slides the next page in from the trailing edge over the current one (which drifts a third
   of the way back under a shade); the back button, or a swipe from the leading edge on touch, takes it off again.
   Pages below stay mounted, so each keeps its scroll position and state. With reduced motion pages cross-fade.
   Each page is a NavigationPage: the library's AppBar on top (its title, a back button named after the page below,
   trailing actions) and the page's content scrolling under it. Focus moves to the new page's title on push and back
   to the row that opened it on pop. */
import { forwardRef, useCallback, useContext, useEffect, useMemo, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { createContext } from './context';
import { animate, drag, fade, prefersReducedMotion, springTiming, timing, deepActive, containsDeep, motionFor } from '@satin-glass/core';
import { cx, mergeRefs, stackSeeds, useIsoLayoutEffect, useLatest } from './utils';
import { AppBar, type AppBarProps } from './layout';
import { emptySlot } from './badge-slot';
import { Button } from './controls';
import { ChevronLeftIcon } from './icons';
import { INERT } from './inert';
import { useMessages, useWordLang } from './messages';
import { animationsOf } from './waapi';

/** what useNavigation returns: the stack's actions and how deep it is */
export type NavigationApi = {
  /** push a page onto the stack (an element, usually a NavigationPage or a component that renders one) */
  push: (page: ReactNode) => void;
  /** go back one page */
  pop: () => void;
  /** go back to the first page */
  popToRoot: () => void;
  /** how many pages are above the first (0 on the first page) */
  depth: number;
};
const NavCtx = /* @__PURE__ */ createContext<NavigationApi | null>(null);
type PageInfo = { index: number; entry: number; back: ReactNode | null; scroller: HTMLElement | null; setTitle: (entry: number, owner: Owner, t: ReactNode) => void; dropTitle: (entry: number, owner: Owner) => void; backLabel: string; backLang: string | undefined; pop: () => void };
/* the element a NavigationPage drew: what gives its title */
type Owner = { el: HTMLElement | null };
const drawnIn = (top: Element | null, o: Owner) => !!top && !!o.el && containsDeep(top, o.el);
/* whether a press is within 28 px of a stack's leading edge */
const atEdge = (el: Element, x: number) => { const r = el.getBoundingClientRect(); return (getComputedStyle(el).direction === 'rtl' ? r.right - x : x - r.left) <= 28; };
const PageCtx = /* @__PURE__ */ createContext<PageInfo | null>(null);

/** Gives the controls inside a page the NavigationStack it is in, to push and pop pages. Throws when called outside a
    NavigationStack.
    @returns the nearest NavigationStack's actions (push, pop, popToRoot) and its depth */
export function useNavigation(): NavigationApi {
  const n = useContext(NavCtx);
  if (!n) throw new Error('useNavigation: not inside a NavigationStack');
  return n;
}

type Entry = { key: number; node: ReactNode; from: Element | null };
type Move = { dir: 'push' | 'pop' | 'drag'; top: number; to?: number } | null;

export type NavigationStackProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** the first page */
  children: ReactNode;
  /** the back button's accessible prefix (default "Back", or 뒤로 in Korean): "Back: Settings" */
  labels?: { back?: string };
  /** called after the depth changes */
  onDepthChange?: (depth: number) => void;
};

/* a whole screen on the smooth spring's pace, its swing halved (damped halfway to the gentle one's): the swing grows with
   the distance, and over a screen's width the smooth spring's overshoot pulled the page's edge and its cards visibly off
   the side (#610 R-123) */
const glide = (el: Element | null) => { const m = motionFor(el); return { response: m.smooth.response, damping: (m.smooth.damping + m.gentle.damping) / 2 }; };
const SHIFT = 0.3;   /* how far the page below drifts back */

export const NavigationStack = /* @__PURE__ */ forwardRef<HTMLDivElement, NavigationStackProps>(function NavigationStack({ children, labels, onDepthChange, className, ...attrs }, ref) {
  /* the stack's direction mark is its own, set on each read below */
  const { 'data-sg-rtl': _rtl, ...rest } = attrs as typeof attrs & { 'data-sg-rtl'?: unknown };
  const words = useMessages(), backLang = useWordLang()(labels?.back, words, 'back');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [move, setMove] = useState<Move>(null);
  /* each entry's title (the first page's key is 0), and the NavigationPage that gave it: gone with that page */
  const [titles, setTitles] = useState<ReadonlyMap<number, { owner: Owner; title: ReactNode }>>(() => new Map());
  const box = useRef<HTMLDivElement>(null);
  const refs = useMemo(() => mergeRefs(ref, box), [ref]);
  /* right to left the stack mirrors: pages come in from the left and the swipe starts at the right edge. Each read also
     marks the stack (data-sg-rtl) for the CSS, so the edge shadow follows the same direction as the motion */
  const side = () => {
    const el = box.current, rtl = !!el && getComputedStyle(el).direction === 'rtl';
    el?.toggleAttribute('data-sg-rtl', rtl);
    return rtl ? -1 : 1;
  };
  const tx = (v: number) => `translateX(${(v * side()).toFixed(2)}px)`;
  const pages = useRef<(HTMLDivElement | null)[]>([]);
  const keySeq = useRef(0);
  const busy = useRef(false);
  /* how many moves there have been: a finger resting on the edge from before one swipes nothing */
  const moves = useRef(0);
  /* the entries and the move as committed (#521), and as asked since and not yet committed: a commit in between (a
     parent's, from a callback) does not put back what came before the ask, and a page's cleanup in the commit that
     removes it (a push from it) counts from the ask. Read through `stack` */
  const st = useLatest({ entries, move });
  const asked = useRef<{ entries: Entry[]; move: Move } | null>(null);
  const stack = () => asked.current ?? st.current;
  const askMove = (m: Move) => { asked.current = { entries: stack().entries, move: m }; setMove(m); };
  useIsoLayoutEffect(() => {
    const a = asked.current;
    if (a && a.move === move && a.entries.length === entries.length && a.entries.at(-1)?.key === entries.at(-1)?.key) asked.current = null;
  }, [entries, move]);
  const depth = entries.length;
  const depthCb = useLatest(onDepthChange);

  const layer = (i: number) => pages.current[i] ?? null;
  const shade = (i: number) => layer(i)?.querySelector<HTMLElement>(':scope > .sg-nav__shade') ?? null;
  const focusTitle = (i: number) => layer(i)?.querySelector<HTMLElement>('[data-sg-nav-title]')?.focus({ preventScroll: true });
  const width = () => box.current?.clientWidth || 360;
  /* the pages hold where a move ends until done() clears them in the same task: let go at the finish and the page
     below flashed back over the screen for a frame */
  const HOLD = { fill: 'both' } as const;
  const clear = (...els: (HTMLElement | null)[]) => { for (const el of els) if (el) animationsOf(el).forEach((a) => a.cancel()); };
  /* the three layers' timings from their seeds (stackSeeds): equal seeds share one timing; null, a layer already at
     its place, goes there at once and holds */
  const layerTimings = (el: HTMLElement | null, seeds: { top: number | null; below: number | null; shade: number | null }) => {
    const made = new Map<number | null, KeyframeAnimationOptions>();
    const of = (v: number | null) => {
      let o = made.get(v);
      if (!o) made.set(v, (o = v === null ? { duration: 0, easing: 'linear', ...HOLD } : { ...springTiming(glide(el), el, { initialVelocity: v }), ...HOLD }));
      return o;
    };
    return [of(seeds.top), of(seeds.below), of(seeds.shade)] as const;
  };

  /* a slide that ends while the stack is taken down tells nobody of the new depth: removed (a sheet holding it
     dismissed mid-push), it never will; hidden (Suspense, Activity), it tells once shown again. Taken down, the layers'
     animations are cancelled, which ends the move at once, so a stack shown again is not left busy */
  const alive = useRef(true);
  const untold = useRef<number | null>(null);
  const tell = (n: number) => { if (alive.current) depthCb.current?.(n); else untold.current = n; };
  useIsoLayoutEffect(() => {
    alive.current = true;
    const n = untold.current;
    if (n !== null) { untold.current = null; depthCb.current?.(n); }
    const root = box.current;   /* read now: its ref may be let go before this cleanup runs */
    return () => {
      alive.current = false;
      /* this stack's own layers: a stack inside one of its pages takes down its own */
      for (const el of root?.querySelectorAll<HTMLElement>(':scope > .sg-nav__page, :scope > .sg-nav__page > .sg-nav__shade') ?? []) for (const a of el.getAnimations?.() ?? []) a.cancel();
    };
  }, []);

  const push = useCallback((node: ReactNode) => {
    if (busy.current) return;
    busy.current = true; moves.current++;
    const from = deepActive();   /* the control itself, inside a shadow root too: where the focus goes back */
    const cur = stack().entries, entry = { key: ++keySeq.current, node, from }, move = { dir: 'push' as const, top: cur.length + 1 };
    asked.current = { entries: [...cur, entry], move };
    setEntries((e) => [...e, entry]);
    setMove(move);
  }, []);

  /* pop: slide the top page off (from where a swipe left it, if any) over page `to`, then drop everything above it.
     `vx`: the speed the swipe left the page moving at (px/s, toward the trailing edge in the stack's own direction);
     `drawnW`: the width the swipe drew the pages with (measured when it began; the stack may have been resized since) */
  const popFrom = useCallback((dx = 0, vx = 0, toIndex?: number, drawnW?: number) => {
    side();   /* the shadow's side, read again (reduced motion pops without reading it) */
    const top = stack().entries.length;
    if (top === 0) return;
    const to = Math.max(0, Math.min(top - 1, toIndex ?? top - 1));
    busy.current = true; moves.current++;
    askMove({ dir: 'pop', top, to });
    const a = layer(top), b = layer(to), sh = shade(to), W = width();
    const done = () => {
      const e = stack().entries[to];   /* the entry pushed from page `to` remembers the row that pushed it */
      /* the leaving page keeps its end state until React removes it: cancelling its animation here put it back over
         the screen for a frame (a flash of the page just left) */
      clear(b, sh);
      /* asked before the entries go: the commit that drops the page reads it, and that commit may come before this
         function returns (forced from onDepthChange) */
      refocus.current = { el: e?.from ?? null, page: to };
      asked.current = { entries: stack().entries.slice(0, to), move: null };
      setEntries((x) => x.slice(0, to));
      setMove(null);
      busy.current = false;
      tell(to);
    };
    if (!a || !b) { done(); return; }
    if (prefersReducedMotion(a)) {
      /* faded out where the swipe left it, its shade with it (#610 R-120) */
      clear(b, sh);
      if (dx > 0) { a.style.transform = tx(dx); if (sh) fade(sh, 1 - dx / (drawnW || W), 0, timing.pageOut); }
      fade(a, 1, 0, timing.pageOut).then(done);
      return;
    }
    /* a swipe carries on at its own speed: the spring starts with the finger's velocity over the distance left; the
       three layers move as one (the page below and the shade are drawn from the top page's place), so they share one
       timing. They start where the swipe drew them (with its width) and end where the stack is now; let go within
       1 px of the end, or past it (the stack narrowed meanwhile): done there */
    const D = drawnW || W, seeds = stackSeeds(vx, dx, D, W, SHIFT, true);
    if (seeds.top === null && seeds.below === null && seeds.shade === null) { clear(b, sh); done(); return; }
    /* each layer its timing: one and the same unless the width changed between the swipe and the release; a layer
       already where it ends (null) is put there at once and held, while the others go on */
    const [t, tb, ts] = layerTimings(a, seeds);
    const p = Promise.all([
      animate(a, [{ transform: tx(dx) }, { transform: tx(W) }], glide(a), t).finished,
      animate(b, [{ transform: tx(-D * SHIFT + dx * SHIFT) }, { transform: 'translateX(0px)' }], glide(a), tb).finished,
      sh ? animate(sh, [{ opacity: 1 - dx / D }, { opacity: 0 }], glide(a), ts).finished : Promise.resolve(),
    ]);
    p.then(done, done);
  }, []);
  const pop = useCallback(() => { if (!busy.current) popFrom(); }, [popFrom]);
  /* the top page slides off straight over the first one; the pages between go with it */
  const popToRoot = useCallback(() => { if (!busy.current) popFrom(0, 0, 0); }, [popFrom]);

  /* after a pop has been drawn (the page below is no longer inert): focus back to the row that opened the page */
  const refocus = useRef<{ el: Element | null; page: number } | null>(null);
  useIsoLayoutEffect(() => {
    /* kept until the commit that has put its page on top: this effect also runs when a hidden stack is shown again,
       which may be before the pop has been committed */
    const r = refocus.current; if (!r || r.page !== entries.length) return;
    refocus.current = null;
    /* back to the row that opened the page, if it can take the focus; else to the page's title: when there is no row
       (Safari does not focus a clicked button), and when the focus is where it was after the try (the row has been
       disabled or hidden meanwhile), which with the page that held it gone is <body>. A row that sends the focus on
       itself (a focus handler) has taken it */
    const at = layer(r.page), el = r.el;
    const row = el instanceof HTMLElement && !!at && containsDeep(at, el);
    const before = row ? deepActive(el.ownerDocument) : null;
    if (row) el.focus({ preventScroll: true });
    if (!row || (before !== el && deepActive(el.ownerDocument) === before)) focusTitle(r.page);
  }, [entries.length]);

  /* push: run the slide once the new page is in the DOM */
  /* the shadow's side is read once mounted, and again with every push (reduced motion fades without reading it) */
  useIsoLayoutEffect(() => { side(); }, []);
  useIsoLayoutEffect(() => {
    if (move?.dir !== 'push') return;
    side();
    const top = move.top, a = layer(top), b = layer(top - 1), sh = shade(top - 1), W = width();
    const done = () => {
      clear(a, b, sh);
      askMove(null);
      busy.current = false;
      tell(top);
    };
    focusTitle(top);
    if (!a || !b) { done(); return; }
    if (prefersReducedMotion(a)) { fade(a, 0, 1, timing.pageIn).then(done); return; }
    Promise.all([
      animate(a, [{ transform: tx(W) }, { transform: 'translateX(0px)' }], glide(a), HOLD).finished,
      animate(b, [{ transform: 'translateX(0px)' }, { transform: tx(-W * SHIFT) }], glide(a), HOLD).finished,
      sh ? animate(sh, [{ opacity: 0 }, { opacity: 1 }], glide(a), HOLD).finished : Promise.resolve(),
    ]).then(done, done);
  }, [move]);

  /* swipe back from the leading edge (touch and pen; a mouse has the back button) */
  useIsoLayoutEffect(() => {
    const el = box.current; if (!el) return;
    let W = 0, x0 = 0, gone = false, still = false, from = 0, phase: 'pressed' | 'drawn' | 'off' = 'off';
    const off = drag(el, {
      axis: 'x', threshold: 8,
      start: (i) => {
        if (i.event.pointerType === 'mouse' || stack().entries.length === 0 || busy.current || !atEdge(el, i.x)) return false;
        side();
        /* a finger on a slider, or on a control that is dragged itself, moves that (as in Drawer) */
        const all = i.event.composedPath(), path = all.slice(0, all.indexOf(el));   /* into a shadow root too */
        /* a stack inside this one, at its own edge too and with a page to go back from: the swipe is that one's */
        if (path.some((e) => e instanceof Element && e.matches('.sg-nav:has(> [data-depth="1"])') && atEdge(e, i.x))) return false;
        if (path.some((e) => e instanceof Element && e.matches('[role="slider"]:not([aria-disabled="true"]), [data-sg-nodrag]'))) return false;
        W = el.getBoundingClientRect().width; x0 = 0; still = prefersReducedMotion(el); from = moves.current; phase = 'pressed';
        return undefined;
      },
      move: (i) => {
        const top = stack().entries.length;
        /* the page it was pressed on has moved, or another has come, before the finger did: there is nothing to swipe */
        if (phase === 'pressed') {
          phase = busy.current || moves.current !== from ? 'off' : 'drawn';
          if (phase === 'drawn') { busy.current = true; askMove({ dir: 'drag', top }); }
        }
        if (phase === 'off') return;
        x0 = Math.max(0, Math.min(W, i.dx * side()));
        const a = layer(top), b = layer(top - 1), sh = shade(top - 1);
        if (a) a.style.transform = tx(x0);
        /* reduced motion: only the page under the finger moves */
        if (b) b.style.transform = still ? '' : tx(-W * SHIFT + x0 * SHIFT);
        if (sh) sh.style.opacity = String(1 - x0 / W);
      },
      end: (i, cancelled) => {
        if (phase !== 'drawn' || stack().move?.dir !== 'drag') return;
        phase = 'off';
        const top = stack().entries.length, a = layer(top), b = layer(top - 1), sh = shade(top - 1);
        for (const e of [a, b, sh]) if (e) { e.style.transform = ''; e.style.opacity = ''; }
        /* the speed the page was drawn moving at: the finger's, unless the page was held at an end (the drag is
           clamped there); a cancelled gesture, or reduced motion, goes on from rest */
        const v = cancelled || (a && prefersReducedMotion(a)) || x0 <= 0 || x0 >= W ? 0 : i.vx * side();
        if (!cancelled && (x0 > W * 0.4 || (i.vx * side() > 500 && x0 > 16))) { popFrom(x0, v, undefined, W); return; }
        /* not far enough: back into place, at the speed it was let go at, from where the swipe drew the pages (with the
           width it measured) to where they rest in the stack as it is now (under 1 px from there: done) */
        const back = () => { clear(a, b, sh); askMove(null); busy.current = false; };
        const now = width(), seeds = stackSeeds(v, x0, W, now, SHIFT, false);
        if (gone || (seeds.top === null && seeds.below === null && seeds.shade === null)) { back(); return; }
        const [t, tb, ts] = layerTimings(a, seeds);
        Promise.all([
          a ? animate(a, [{ transform: tx(x0) }, { transform: 'translateX(0px)' }], glide(a), t).finished : null,
          b && !still ? animate(b, [{ transform: tx(-W * SHIFT + x0 * SHIFT) }, { transform: tx(-now * SHIFT) }], glide(a), tb).finished : null,
          sh ? animate(sh, [{ opacity: 1 - x0 / W }, { opacity: 1 }], glide(a), ts).finished : null,
        ]).then(back, back);
      },
    });
    /* this effect taken down mid-swipe (the stack hidden by Suspense or Activity, or removed): the swipe is cancelled,
       its drag styles cleared and the stack free at once, with no slide back for nobody to see. Removing the drag
       alone ends nothing: the stack stayed busy, and no push, pop or swipe worked once it was shown again */
    return () => { gone = true; off.cancel(); off(); };
  }, [popFrom]);

  const api = useMemo<NavigationApi>(() => ({ push, pop, popToRoot, depth }), [push, pop, popToRoot, depth]);
  const setTitle = useCallback((entry: number, owner: Owner, title: ReactNode) => setTitles((x) => { const was = x.get(entry); return was?.owner === owner && was.title === title ? x : new Map(x).set(entry, { owner, title }); }), []);
  const dropTitle = useCallback((entry: number, owner: Owner) => setTitles((x) => { if (x.get(entry)?.owner !== owner) return x; const n = new Map(x); n.delete(entry); return n; }), []);
  /* a title whose page is gone: one removed while an Activity hid it ran no cleanup then */
  useIsoLayoutEffect(() => { for (const [k, { owner }] of titles) if (!drawnIn(box.current, owner)) dropTitle(k, owner); });
  const layers = [{ key: 0, node: children }, ...entries];
  /* each page's own scroll box, handed to its AppBar (its glass and large title follow that page's scrolling) */
  const [els, setEls] = useState<(HTMLDivElement | null)[]>([]);
  useIsoLayoutEffect(() => { const now = pages.current.slice(0, layers.length); if (now.some((e, i) => e !== els[i]) || now.length !== els.length) setEls(now); });
  const top = layers.length - 1;
  /* which layers are on screen: the top one, and the one below while a page moves */
  const showing = (i: number) => i === top || (move?.dir === 'pop' ? i === move.to : move !== null && i === top - 1);

  return (
    <NavCtx.Provider value={api}>
      <div ref={refs} {...rest} className={cx('sg-nav', className)} data-moving={move ? move.dir : undefined}>
        {layers.map((l, i) => (
          <div key={l.key} ref={(el) => { pages.current[i] = el; }} className="sg-nav__page" data-depth={i}
            data-hidden={!showing(i) || undefined} inert={i !== top ? INERT : undefined} aria-hidden={i !== top || undefined}>
            <div className="sg-nav__scroll">
              <PageCtx.Provider value={{ index: i, entry: l.key, back: i > 0 ? titles.get(layers[i - 1].key)?.title ?? null : null, scroller: (els[i]?.firstElementChild as HTMLElement) ?? null, setTitle, dropTitle, backLabel: labels?.back ?? words.back, backLang, pop }}>
                {l.node}
              </PageCtx.Provider>
            </div>
            <div className="sg-nav__shade" aria-hidden="true" />
          </div>
        ))}
      </div>
    </NavCtx.Provider>
  );
});

export type NavigationPageProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'title'> & {
  /** the page's title in the bar; the next page's back button shows it, and focus goes to it when the page opens */
  title: ReactNode;
  /** actions at the trailing end of the bar */
  trailing?: ReactNode;
  /** a large title under the bar that hands over to the small one as the page scrolls */
  largeTitle?: boolean;
  /** the title's heading level (default 1); 2 or deeper when the stack sits in a page under an app's own h1 */
  level?: AppBarProps['level'];
  children?: ReactNode;
};

/** One page of a NavigationStack: a bar with the title and a back button (from the second page on), then content. */
export const NavigationPage = /* @__PURE__ */ forwardRef<HTMLDivElement, NavigationPageProps>(function NavigationPage({ title, trailing, largeTitle, level, children, className, ...rest }, ref) {
  const info = useContext(PageCtx);
  if (!info) throw new Error('NavigationPage: not inside a NavigationStack');
  const hasTitle = !emptySlot(title) && title !== '';
  const owner = useRef<Owner>({ el: null }).current, { entry, setTitle, dropTitle } = info, named = hasTitle ? title : null;
  const page = useRef<HTMLDivElement>(null), refs = useMemo(() => mergeRefs(ref, page), [ref]);
  useIsoLayoutEffect(() => { owner.el = page.current; setTitle(entry, owner, named); }, [named, entry, setTitle, owner]);
  /* when it goes, not while a Suspense fallback hides it (which takes the layout effect above down) */
  useEffect(() => {
    const top = owner.el?.closest('.sg-nav') ?? null;
    return () => { if (!drawnIn(top, owner)) dropTitle(entry, owner); };   /* (an Activity that hides it runs this too, its page still there) */
  }, [entry, dropTitle, owner]);
  const back = info.index > 0 ? (
    <Button variant="plain" size="sm" className="sg-nav__back" startIcon={<ChevronLeftIcon />} onClick={info.pop}>
      {info.back !== null ? <><span className="sg-visually-hidden" lang={info.backLang}>{`${info.backLabel}: `}</span>{info.back}</>
        : info.backLang ? <span lang={info.backLang}>{info.backLabel}</span> : info.backLabel}
    </Button>
  ) : null;
  return (
    /* with no title (nothing, a boolean or ''; 0 is one) the bar has no heading, and the page itself is where the focus
       goes when it opens */
    <div ref={refs} {...rest} className={cx('sg-navpage', className)} {...(hasTitle ? null : { tabIndex: -1, 'data-sg-nav-title': '' })}>
      <AppBar title={hasTitle ? <span tabIndex={-1} data-sg-nav-title=""><span>{title}</span></span> : null} leading={back} trailing={trailing} scrollTarget={info.scroller} transparentAtTop largeTitle={largeTitle} level={level} />
      <div className="sg-navpage__body">{children}</div>
    </div>
  );
});
