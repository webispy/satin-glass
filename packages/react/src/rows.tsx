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
/* a row's motion under way: which way, the stop that keeps its styles (to turn it round) or gives them back */
type Run = { leave: boolean; halt: () => void; end: () => void; pad: number; full: number };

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
  const order = [...keys];
  const leaving = new Set<string>();
  if (prev) {
    for (const [i, k] of prev.order.entries()) {
      if (here.has(k)) continue;
      leaving.add(k);
      els.set(k, prev.els.get(k)!);
      let at = 0;
      for (let j = i - 1; j >= 0; j--) { const x = order.indexOf(prev.order[j]); if (x >= 0) { at = x + 1; break; } }
      order.splice(at, 0, k);
    }
  }
  /* new rows, and rows given back while they folded */
  const entering = new Set(prev ? keys.filter((k) => !prev.order.includes(k) || prev.leaving.has(k)) : []);
  const rendered = order.map((k) => cloneElement(els.get(k)!, { key: k, itemKey: k, phase: leaving.has(k) ? 'leave' : undefined }));

  const motion = useRef(new Map<string, Run>());
  useIsoLayoutEffect(() => {
    const before = shown.current;
    shown.current = { order, els, leaving };
    const ol = list.current;
    if (!ol || !before) return;
    const reduced = prefersReducedMotion(ol), sq = motionFor(ol).squash;
    const gone = (k: string) => { motion.current.delete(k); const s = shown.current!; s.order = s.order.filter((x) => x !== k); s.els.delete(k); s.leaving.delete(k); redraw((n) => n + 1); };
    const lis = Array.from(ol.querySelectorAll<HTMLElement>(`:scope > .${item}`));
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
        if (leave) gone(k);
        else if (!run) li.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, fill: 'backwards' });
        continue;
      }
      const m = li.querySelector<HTMLElement>(mark);
      /* a finished animation left in place (the mark's pop) keeps a layer of its own, which Safari does not clip with the
         folding row: it showed as a broken afterimage. Nothing of it is visible any more, so it goes (only the mark's
         own: a running state's pulse inside it stays) */
      if (leave && m) for (const a of m.getAnimations()) a.cancel();
      /* turned round: from the height it has, with the sizes it was measured at; else from closed or whole */
      run?.halt();
      const full = run?.full ?? li.scrollHeight, pad = run?.pad ?? (parseFloat(getComputedStyle(li).paddingBottom) || 0);
      const from = run ? li.getBoundingClientRect().height : leave ? li.getBoundingClientRect().height : 0;
      const s = new Spring(from, 'smooth', ol); s.target = leave ? 0 : full;
      /* the gap under a row is its padding: it opens and folds with the row, so a row can reach none */
      const size = (h: number) => { li.style.height = `${h.toFixed(2)}px`; li.style.paddingBottom = `${(pad * Math.min(1, h / (full || 1))).toFixed(2)}px`; };
      li.style.overflow = 'hidden'; size(from);
      if (!leave && !run && m) m.style.transform = 'scale(0.4)';
      let popped = leave || !!run;
      const clear = () => { li.style.overflow = ''; li.style.height = ''; li.style.paddingBottom = ''; if (m) m.style.transform = ''; motion.current.delete(k); };
      const stop = loop((dt) => {
        s.step(dt);
        const shut = leave && s.value <= 0.5;
        if (shut) s.jump(0);
        size(Math.max(0, s.value));
        /* the mark pops in once its row has room for it */
        if (!popped && m && s.value >= Math.min(full, 26)) { popped = true; m.style.transform = ''; animate(m, [{ transform: `scale(${(0.6 - sq).toFixed(2)})` }, { transform: 'none' }], 'pop', POP_ONLY); }
        if (!shut && !s.settled) return;
        /* a row that went stays folded until React takes it out: clearing its size first showed it whole again for a
           frame before the render (the screen flashed on a phone) */
        if (leave) gone(k); else clear();
        return false;
      });
      motion.current.set(k, { leave, halt: stop, end: () => { stop(); clear(); }, pad, full });
    }
  });
  /* unmounted, or hidden by Suspense or Activity: each motion stops and gives its styles back */
  useIsoLayoutEffect(() => () => { for (const r of [...motion.current.values()]) r.end(); }, []);
  return rendered;
}
