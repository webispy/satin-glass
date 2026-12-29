/* Internal: rows that come and go in a list (Timeline, TaskList). Not exported from the package.
   A row added opens on the smooth spring, its height and the gap under it (its padding-bottom) growing together, and
   its mark pops in once the row has room for it; a row removed stays where it was, folding away, until its height is
   gone, then it is taken out. A row given back while it folds opens again from the height it has; other renders while
   a row moves leave its motion alone. A row folding away is inert (the focus, if it was in it, goes to the next row's
   first control, else the previous row's). Reduced motion: an added row fades in, a removed one goes at once.
   The rows are the list's children, a fragment's children counted one by one, told apart by their keys; each is given
   `itemKey` (written to data-key) and, while it folds away, `phase: 'leave'` (written to data-phase). What was shown
   is kept from committed renders only: a render React throws away (a transition interrupted) changes nothing. */
import { Children, cloneElement, Fragment, isValidElement, useRef, useState, type ReactElement, type ReactNode, type RefObject } from 'react';
import { animate, loop, motionFor, prefersReducedMotion, Spring } from '@satin-glass/core';
import { useIsoLayoutEffect } from './utils';
import { activeIn } from './elapsed';
import { play, animationsOf } from './waapi';

/** the props the list gives its rows */
export type RowPhase = {
  /** (internal: set by the list to the row's key; do not set it) */
  itemKey?: string;
  /** (internal: set by the list on a row folding away; do not set it) */
  phase?: 'leave';
};

/* a pop that ends where the element rests: hold the start while it waits, then leave nothing behind (a finished
   animation kept in place keeps a compositing layer) */
const POP_ONLY: KeyframeAnimationOptions = { fill: 'backwards' };

/* the rows: elements in order, a fragment's children in its place, each keyed by its path (Children.toArray's keys) */
function flatten(children: ReactNode, path = ''): ReactElement<RowPhase>[] {
  return (Children.toArray(children).filter(isValidElement) as ReactElement<RowPhase & { children?: ReactNode }>[]).flatMap((el) =>
    el.type === Fragment ? flatten(el.props.children, `${path}${String(el.key)}/`) : [path ? cloneElement(el, { key: `${path}${String(el.key)}` }) : el]);
}

/* what was last committed: the rows shown in order (those folding away among them), and each one's element */
type Shown = { order: string[]; els: Map<string, ReactElement<RowPhase>>; leaving: Set<string> };
/* a row's motion under way: which way, the stop that keeps its sizes (to turn it round) or lets them go, and, for a
   row opening, a new height to open to (its content changed height while it opened) */
type Run = { leave: boolean; halt: () => void; end: () => void; li: HTMLElement; seen: Set<Element>; to?: (size: Size) => void };
/* a row's height at rest, and the gap under it (its padding-bottom) */
type Size = { full: number; pad: number };

/* A moving row's height and gap are written as variables, under data-sg-moving, which the stylesheet applies over the
   row's own (`.sg-tasklist__item[data-sg-moving]`, `.sg-timeline__item[data-sg-moving]`, with overflow hidden and the
   content at the start): the app's inline style on the row (TaskItem and TimelineItem take `style`) is never
   overwritten, so it stands whatever the app changes, while the row moves and at rest (#387) */
const MOVING = 'sgMoving';
const size = (li: HTMLElement, h: number, pad: number) => { li.style.setProperty('--_row-h', `${h.toFixed(2)}px`); li.style.setProperty('--_row-pad', `${pad.toFixed(2)}px`); };
const release = (li: HTMLElement) => { delete li.dataset[MOVING]; li.style.removeProperty('--_row-h'); li.style.removeProperty('--_row-pad'); };

/* The heights the rows would have at rest, read together (one layout for them all): each row is let go for the read,
   exactly as it will rest (its own styles, nothing of the motion's), and held again before anything paints. Read as
   the row is laid out (its computed height, to the fraction of a pixel; border-box, so borders count), not as it is drawn:
   a scaled ancestor, or the mark's pop, does not change it, and the line drawn past a row's end to the next (a
   ::before) is not counted */
const laid = (li: HTMLElement, cs = getComputedStyle(li)) => parseFloat(cs.height) || 0;
function rest(rows: HTMLElement[]): Size[] {
  for (const li of rows) delete li.dataset[MOVING];
  const sizes = rows.map((li) => { const cs = getComputedStyle(li); return { full: laid(li, cs), pad: parseFloat(cs.paddingBottom) || 0 }; });
  for (const li of rows) li.dataset[MOVING] = '';
  return sizes;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The rows to render (the children, with the ones removed still folding away in their places) and the motion of the
    ones that came and went. `item` is the rows' class (direct children of `list`), `mark` the selector of the mark in
    a row that pops in. */
export function useRows(children: ReactNode, list: RefObject<HTMLElement | null>, item: string, mark: string): ReactElement[] {
  const kids = flatten(children);
  const keys = kids.map((k) => String(k.key)), here = new Set(keys);
  const shown = useRef<Shown | null>(null);
  const [, redraw] = useState(0);
  const prev = shown.current;
  const els = new Map(kids.map((k) => [String(k.key), k]));
  /* the rows that went (in the last committed order, still folding) keep their places: each after the row that came
     before it then, rows that went with it included, so two removed together keep their order */
  let order = keys;
  const leaving = new Set<string>();
  if (prev && prev.order.some((k) => !here.has(k))) {
    /* what went right after each row still here (null: before them all), in one pass, for a list of any length */
    const after = new Map<string | null, string[]>();
    let last: string | null = null;
    for (const k of prev.order) {
      if (here.has(k)) { last = k; continue; }
      leaving.add(k);
      els.set(k, prev.els.get(k)!);
      const run = after.get(last);
      if (run) run.push(k); else after.set(last, [k]);
    }
    order = [...(after.get(null) ?? []), ...keys.flatMap((k) => [k, ...(after.get(k) ?? [])])];
  }
  /* new rows, and rows given back while they folded */
  const entering = new Set(prev ? keys.filter((k) => !prev.els.has(k) || prev.leaving.has(k)) : []);
  const rendered = order.map((k) => cloneElement(els.get(k)!, { key: k, itemKey: k, phase: leaving.has(k) ? 'leave' : undefined }));

  const motion = useRef(new Map<string, Run>());
  /* one observer for the content of every opening row, and one for the children it has (#387): when either fires, all
     the opening rows are read at once */
  const watch = useRef<{ size: ResizeObserver; kids: MutationObserver } | null>(null), follow = useRef(() => {});
  /* the frame the opening rows were last read in as one came to rest (the document timeline's time, the same for every
     callback of a frame) */
  const read = useRef<{ at: number | null | undefined }>({ at: undefined }).current;
  useIsoLayoutEffect(() => {
    const before = shown.current;
    shown.current = { order, els, leaving };
    const ol = list.current;
    if (!ol || !before) return;
    const reduced = prefersReducedMotion(ol), sq = motionFor(ol).squash;
    const gone = (k: string) => { motion.current.delete(k); const s = shown.current!; s.order = s.order.filter((x) => x !== k); s.els.delete(k); s.leaving.delete(k); redraw((n) => n + 1); };
    const lis = Array.from(ol.querySelectorAll<HTMLElement>(`:scope > .${item}`));
    /* An opening row follows its content (#387): after a render (the app changed a row, or a row came after one,
       which changes its gap), whenever a child of one changes size (the list narrowed or widened, so its text wraps
       onto more lines or fewer; a step's tool call opened) and whenever one gains or loses a child, the opening rows'
       heights at rest are read again, together, and each spring goes on to its row's from where it is, so it comes to
       rest where the row then is. A row with no box (an ancestor hidden) keeps its height to open to: it would read as
       none */
    /* the observers, made when a row starts to open, and let go once none is opening (a MutationObserver cannot stop
       watching one element, so letting it go stops it watching rows once they are at rest) */
    const observers = () => {
      if (!watch.current && typeof ResizeObserver !== 'undefined' && typeof MutationObserver !== 'undefined') {
        const opening = (n: Node) => [...motion.current.values()].some((r) => r.to && r.li === n);
        watch.current = { size: new ResizeObserver(() => follow.current()), kids: new MutationObserver((recs) => { if (recs.some((r) => opening(r.target))) follow.current(); }) };
      }
      return watch.current;
    };
    const idle = () => {
      for (const r of motion.current.values()) if (r.to) return;
      watch.current?.size.disconnect(); watch.current?.kids.disconnect(); watch.current = null;
    };
    /* the children of an opening row watched, those it has now and no others */
    const watchKids = (r: Run) => {
      const w = watch.current, now = new Set(Array.from(r.li.children));
      for (const c of r.seen) if (!now.has(c)) { w?.size.unobserve(c); r.seen.delete(c); }
      for (const c of now) if (!r.seen.has(c)) { w?.size.observe(c); r.seen.add(c); }
    };
    follow.current = () => {
      const opening = [...motion.current.values()].filter((r) => r.to && r.li.isConnected);
      for (const r of opening) watchKids(r);
      const open = opening.filter((r) => r.li.getClientRects().length);
      if (open.length) rest(open.map((r) => r.li)).forEach((sz, i) => open[i].to!(sz));
    };
    follow.current();
    /* the rows that start to move, each set up before any is read, and read together */
    const starts: { li: HTMLElement; k: string; leave: boolean; run?: Run; m: HTMLElement | null; from: number }[] = [];
    for (const li of lis) {
      const k = li.dataset.key!, leave = li.dataset.phase === 'leave';
      const run = motion.current.get(k);
      /* a row standing still, or already moving the way it should (other renders leave its motion alone) */
      if (leave ? run?.leave : !entering.has(k)) continue;
      if (leave) {
        /* the focus leaves a row that goes: to the next row's first control, else the previous row's */
        const at = activeIn(li);
        if (at && li.contains(at)) {
          const i = lis.indexOf(li);
          const to = [...lis.slice(i + 1), ...lis.slice(0, i).reverse()].find((x) => x.dataset.phase !== 'leave')?.querySelector<HTMLElement>(FOCUSABLE);
          to?.focus({ preventScroll: true });
        }
        li.inert = true;
      } else li.inert = false;
      if (reduced) {
        run?.end();
        /* a row that went, given back before React took it out, is still held folded, its mark small if it had not
           popped in yet */
        if (!leave && li.dataset[MOVING] !== undefined) { release(li); const m = li.querySelector<HTMLElement>(mark); if (m) m.style.transform = ''; }
        if (leave) gone(k);
        else if (!run) play(li, [{ opacity: 0 }, { opacity: 1 }], { duration: 140, fill: 'backwards' });
        continue;
      }
      const m = li.querySelector<HTMLElement>(mark);
      /* a finished animation left in place (the mark's pop) keeps a layer of its own, which Safari does not clip with the
         folding row: it showed as a broken afterimage. Nothing of it is visible any more, so it goes (only the mark's
         own: a running state's pulse inside it stays) */
      if (leave && m) for (const a of animationsOf(m)) a.cancel();
      run?.halt();
      starts.push({ li, k, leave, run, m, from: 0 });
    }
    /* turned round, or given back once folded: from the height it has (as laid out); else from closed or whole. The
       height at rest is read now, whichever way it goes: a row given back opens to what its content is now */
    for (const x of starts) x.from = x.run || x.leave || x.li.dataset[MOVING] !== undefined ? laid(x.li) : 0;
    const sizes = rest(starts.map((x) => x.li));
    starts.forEach(({ li, k, leave, run, m, from }, i) => {
      let { full, pad } = sizes[i];
      const s = new Spring(from, 'smooth', ol); s.target = leave ? 0 : full;
      /* the gap under a row is its padding: it opens and folds with the row, so a row can reach none */
      const hold = (h: number) => size(li, h, pad * Math.min(1, h / (full || 1)));
      li.dataset[MOVING] = ''; hold(from);
      if (!leave && !run && m) m.style.transform = 'scale(0.4)';
      let popped = leave || !!run;
      const seen = new Set<Element>();
      const unwatch = () => { for (const c of seen) watch.current?.size.unobserve(c); seen.clear(); };
      const clear = () => { unwatch(); release(li); if (m) m.style.transform = ''; motion.current.delete(k); idle(); };
      const stop = loop((dt) => {
        s.step(dt);
        const shut = leave && s.value <= 0.5;
        if (shut) s.jump(0);
        hold(Math.max(0, s.value));
        /* the mark pops in once its row has room for it */
        if (!popped && m && s.value >= Math.min(full, 26)) { popped = true; m.style.transform = ''; animate(m, [{ transform: `scale(${(0.6 - sq).toFixed(2)})` }, { transform: 'none' }], 'pop', POP_ONLY); }
        if (!shut && !s.settled) return;
        /* about to rest: the opening rows are read once more (at most once a frame, however many rows finish together),
           as a change the observers have not reported yet (the list narrowed earlier in this frame) or cannot see (a
           margin inside the row) would show as a jump once the row is let go; a new height moves the spring on */
        if (!leave) {
          const t = document.timeline?.currentTime, at = typeof t === 'number' ? t : null;
          if (at === null || at !== read.at) { read.at = at; follow.current(); }
          if (!s.settled) return;
        }
        /* a row that went stays folded until React takes it out: letting it go first showed it whole again for a
           frame before the render (the screen flashed on a phone) */
        if (leave) { gone(k); idle(); } else clear();
        return false;
      });
      const to = (next: Size) => { if (Math.abs(next.full - full) <= 0.5 && Math.abs(next.pad - pad) <= 0.5) return; full = next.full; pad = next.pad; s.target = full; hold(Math.max(0, s.value)); };
      const r: Run = { leave, halt: () => { stop(); unwatch(); }, end: () => { stop(); clear(); }, li, seen, to: leave ? undefined : to };
      motion.current.set(k, r);
      if (!leave) { observers()?.kids.observe(li, { childList: true }); watchKids(r); }
    });
  });
  /* unmounted, or hidden by Suspense or Activity: each motion stops and gives its styles back */
  useIsoLayoutEffect(() => () => {
    for (const r of [...motion.current.values()]) r.end();
    watch.current?.size.disconnect(); watch.current?.kids.disconnect(); watch.current = null;
    read.at = undefined;
  }, []);
  return rendered;
}
