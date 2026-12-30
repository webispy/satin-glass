/* The droplet-bridge indicator SegmentedControl, TabBar and Tabs share. Internal: it relies on their markup (direct
   [data-sg-item] children) and is not exported from any entry point (exports.test.ts holds the public list). */
import { useRef } from 'react';
import { createBridge, createOverflowStrip, shadowRootsOf, type Bridge, type OverflowStrip } from '@satin-glass/core';
import { drawnInside, useIsoLayoutEffect, useLatest } from './utils';

const itemsOf = (c: HTMLElement) => Array.from(c.querySelectorAll<HTMLElement>(':scope > [data-sg-item]'));

/* a `dir` changed on an element or around it (through the shadow roots it is in): one observer for each root, whatever
   the number of tracks in it */
const turning = /* @__PURE__ */ new WeakMap<Node, { on: Set<(at: Node) => void>; mo: MutationObserver }>();
function onTurn(el: Element, turned: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => {};
  const hear = (at: Node) => { if (drawnInside(at, el)) turned(); };
  const roots: Node[] = [el.ownerDocument, ...shadowRootsOf(el)];
  for (const r of roots) {
    let w = turning.get(r);
    if (!w) {
      const on = new Set<(at: Node) => void>();
      w = { on, mo: new MutationObserver((l) => { for (const at of new Set(l.map((m) => m.target))) for (const f of [...on]) f(at); }) };
      w.mo.observe(r, { subtree: true, attributes: true, attributeFilter: ['dir'] });
      turning.set(r, w);
    }
    w.on.add(hear);
  }
  return () => { for (const r of roots) { const w = turning.get(r); if (w?.on.delete(hear) && !w.on.size) { w.mo.disconnect(); turning.delete(r); } } };
}

/** Shared by SegmentedControl and TabBar: the droplet-bridge indicator, on a track that scrolls sideways when
    the items do not fit (the selected item is kept in view). Returns a function that ends a press or drag of the drop, or
    a pan of the strip, committing nothing. */
export function useBridge(container: React.RefObject<HTMLElement | null>, indicator: React.RefObject<HTMLElement | null>, index: number, onDragCommit: (i: number) => void, draggable = true): () => void {
  const bridge = useRef<Bridge | null>(null), strip = useRef<OverflowStrip | null>(null), sizes = useRef<ResizeObserver | null>(null), turns = useRef<(() => void) | null>(null);
  /* as committed (#498): a render React throws away neither replaces the callback nor moves where a refused drop goes */
  const commit = useLatest(onDragCommit);
  const at = useLatest(index);
  /* set up again whenever the track, the indicator or `draggable` changes (Tabs switched from pills to the
     underline gains an indicator; a TabBar made draggable later). `draggable` alone sets up only the drop, so the
     strip keeps where the user scrolled it */
  const made = useRef<{ c: HTMLElement; ind: HTMLElement; draggable: boolean } | null>(null);
  /* the index and the items the drop was last placed for; and whether this commit's setup has placed it */
  const placed = useRef<{ index: number; items: HTMLElement[] } | null>(null), fresh = useRef(false);
  const teardown = () => { bridge.current?.destroy(); bridge.current = null; strip.current?.destroy(); strip.current = null; sizes.current?.disconnect(); sizes.current = null; turns.current?.(); turns.current = null; made.current = null; placed.current = null; };
  useIsoLayoutEffect(() => () => teardown(), []);
  useIsoLayoutEffect(() => {
    const c = container.current, ind = indicator.current, was = made.current;
    if (was && was.c === c && was.ind === ind && was.draggable === draggable) return;
    if (!c || !ind) { teardown(); return; }
    const items = () => itemsOf(c);
    const makeBridge = () => {
      bridge.current = createBridge(c, ind, {
        items, draggable,
        /* a drop released over a disabled item, or a value the (controlled) parent refuses, springs back home */
        onDragCommit: (i) => { commit.current(i); requestAnimationFrame(() => { if (at.current !== i) bridge.current?.moveTo(at.current); }); },
        onHover: (i) => items().forEach((el, j) => el.toggleAttribute('data-hover', i === j)),
      });
      bridge.current.moveTo(at.current, false);
      fresh.current = true;
    };
    if (was && was.c === c && was.ind === ind) { bridge.current?.destroy(); made.current = { c, ind, draggable }; makeBridge(); return; }
    teardown();
    made.current = { c, ind, draggable };
    makeBridge();
    strip.current = createOverflowStrip(c, items);
    strip.current.reveal(items()[index], false);
    /* the writing direction turned: every item is elsewhere, though none has changed size. The drop is there at once
       (nobody moved it), and the strip shows the selected item again */
    let dir = getComputedStyle(c).direction;
    turns.current = onTurn(c, () => {
      const d = getComputedStyle(c).direction;
      if (d === dir) return;   /* (a nearer one holds) */
      dir = d;
      bridge.current?.moveTo(at.current, false); strip.current?.reveal(items()[at.current], false);
    });
    /* items sized to their labels can change width without the track changing (e.g. a late font): the drop follows
       (retargeted, so a move in flight keeps going; held by a finger, it stays with that: bridge.ts) */
    const seen = new WeakMap<Element, number>();
    sizes.current = typeof ResizeObserver !== 'undefined' ? new ResizeObserver((entries) => {
      let moved = false;
      for (const e of entries) { const w = e.contentRect.width, was = seen.get(e.target); seen.set(e.target, w); if (was !== undefined && Math.abs(w - was) >= 0.5) moved = true; }
      if (moved) bridge.current?.moveTo(at.current);
    }) : null;
  });
  useIsoLayoutEffect(() => {
    const c = container.current;
    if (!c || !bridge.current) return;
    const items = itemsOf(c), was = placed.current, made = fresh.current;
    fresh.current = false;
    const others = !!was && (was.items.length !== items.length || items.some((el, i) => el !== was.items[i]));
    /* another selection, or other items than before (loaded later, one replaced, added or removed, another order), which
       can move the selected one, or bring the first there is, with no size reported as changed: the drop goes to it
       (during a drag, once let go: bridge.ts). The strip scrolls to a selected item that is another one, or the first there is, not
       for items that change around it: the user may have scrolled it elsewhere */
    if (!was || was.index !== index || others) {
      placed.current = { index, items };
      if (!made) bridge.current.moveTo(index);
      if (was && items[index] !== was.items[was.index]) strip.current?.reveal(items[index]);
    }
    /* watch the new first / last item for the edge fades, and every item's size */
    strip.current?.refresh();
    if (sizes.current) for (const el of items) sizes.current.observe(el);
  });
  return () => bridge.current?.cancel();
}
