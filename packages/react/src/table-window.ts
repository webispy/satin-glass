/* DataTable's rows in view: inside a `maxHeight`, the window of rows drawn, which follows the scroll; the row at the top
   held still as rows open and close above it; and the placeholder of a fling. */
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { holdsFocus } from '@satin-glass/core';
import { useIsoLayoutEffect, useLatest } from './utils';
import { sameTree, type Group, type Lines, type Unfold } from './table-tree';

const OVERSCAN = 8, VIRTUAL_FROM = 80, FLING_SETTLE = 120, DETAIL_H = 160;

/* the row of an open row's detail in the grid: its row's place and a half (`data-r="12.5"`), so that every other row keeps
   the place it has with nothing open, and the row it belongs to is the whole part of it */
export const isDetail = (r: number) => r > 0 && r % 1 !== 0;
/* the rows' places in px with some of them open: every row `rowH` high, and after those at `at` (ascending) a detail of
   its own height. `top` is where row i starts, `row` which row or its detail is at y; `rows(i)` counts the details above i */
type Geometry = { top: (i: number) => number; row: (y: number) => number; above: (i: number) => number };
function geometry(at: number[], height: (j: number) => number, rowH: number): Geometry {
  const sum = [0];
  at.forEach((_, j) => sum.push(sum[j] + height(j)));
  /* how many of `at` satisfy `ok`, which holds for the first ones only */
  const count = (ok: (j: number) => boolean) => { let lo = 0, hi = at.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ok(m)) lo = m + 1; else hi = m; } return lo; };
  const above = (i: number) => count((j) => at[j] < i);
  return {
    above, top: (i) => i * rowH + sum[above(i)],
    row: (y) => {
      const n = count((j) => at[j] * rowH + sum[j] <= y);
      if (!n) return Math.floor(y / rowH);
      const end = (at[n - 1] + 1) * rowH + sum[n];
      return y < end ? at[n - 1] : at[n - 1] + 1 + Math.floor((y - end) / rowH);
    },
  };
}

/** `sorted` are the lines, `P` how many summary rows stand above them. `cellEl` and `rolling` (rows folding) are read in
    effects and handlers only. */
export function useTableWindow<T>({ sorted, keys, lines, open, hasDetail, folds, landed, move, rolling, maxHeight, loading, rowH, wraps, auto, boxW, P, U, box, head, pin, cellEl }: {
  sorted: readonly (T | Group<T>)[]; keys: string[]; lines: Lines<T> | null; open: { at: number[]; keys: Set<string> }; hasDetail: boolean;
  folds: { rows: string[]; run: ReadonlySet<string> }; landed: (key: string) => void; move: Unfold<T> | null; rolling: RefObject<{ key: string; run: unknown } | null>;
  maxHeight: number | string | undefined; loading: boolean | undefined; rowH: number; wraps: boolean; auto: boolean; boxW: number; P: number; U: number;
  box: RefObject<HTMLDivElement | null>; head: RefObject<HTMLTableSectionElement | null>; pin: RefObject<HTMLTableSectionElement | null>;
  cellEl: (r: number, c: number) => HTMLElement | null;
}) {
  /* rows of one height only: a column that wraps draws every row; so does an 'auto' column (its width is its widest
     row's, and never changes with the scroll) */
  const virtual = maxHeight !== undefined && sorted.length > VIRTUAL_FROM && !wraps && !auto;
  const [win, setWin] = useState({ start: 0, end: Math.min(sorted.length, 40) });
  /* (#31) with rows open, where each row is: by the details' heights as last measured, by key, and for one not drawn yet
     by the mean of the first ones measured (kept: one that went on changing would move hundreds of rows not drawn at
     every new height). With none open the rows' height says it all, as before */
  const heights = useRef(new Map<string, number>()), guess = useRef<number | null>(null);
  const [measured, setMeasured] = useState(0);
  const geo = useMemo(() => {
    if (!open.at.length) return null;
    const seen = open.at.map((i) => heights.current.get(keys[i])), known = heights.current;
    if (guess.current === null && known.size) guess.current = [...known.values()].reduce((a, h) => a + h, 0) / known.size;
    return geometry(open.at, (j) => seen[j] ?? guess.current ?? DETAIL_H, rowH);
  }, [open, keys, rowH, measured]);
  const topOf = (i: number) => geo?.top(i) ?? i * rowH;
  /* a scroller whose rows can open keeps the row at its top still as one opens or closes out of sight above it, and as
     the heights become known or change (the browser's own anchoring is off there, data.css): the first one in sight, and how far down the content it was */
  const anchored = (virtual && hasDetail) || (!!lines && maxHeight !== undefined);
  /* (with rows under rows or groups also while every row is drawn, whatever their heights: one fold can take the table over the number from which
     only those in sight are, either way) */
  const still = useRef<{ el: HTMLElement | null; r: number; y: number; rows: string[]; tree: { keys: string[]; lines: Lines<T>; i: number; top: number } | null } | null>(null);
  const placeOf = (el: HTMLElement) => el.getBoundingClientRect().top - box.current!.getBoundingClientRect().top + box.current!.scrollTop;
  const note = () => {
    const b = box.current, body = head.current?.parentElement as HTMLTableElement | undefined;
    still.current = null;
    if (!anchored || !b || !body) return;
    const top = b.getBoundingClientRect().top + (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0);
    for (const el of body.tBodies[body.tBodies.length - 1].rows) if (!el.matches('[aria-hidden]') && el.getBoundingClientRect().bottom > top + 0.5) {
      const r = Number([...el.cells].find((c) => c.dataset.r)?.dataset.r);
      still.current = { el, r, y: placeOf(el), rows: folds.rows, tree: lines && { keys, lines, i: Math.floor(r) - P, top: b.scrollTop } };
      return;
    }
    /* (#715) rows flying past are a placeholder: the row that is at the top is the one the rows' height says */
    const i = Math.floor(b.scrollTop / rowH), y = (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0) + i * rowH;
    if (lines && !geo && i < sorted.length) still.current = { el: null, r: P + i, y, rows: folds.rows, tree: { keys, lines, i, top: b.scrollTop } };
  };
  /* the scroll at the last frame, for the fling (onScroll, below) */
  const lastTop = useRef(0);
  /* where the box was scrolled to before the commit under way: WebKit, laying out rows just put in under a size container,
     can first take the content for shorter and scroll back (see `want`, table.tsx) */
  const scrolled = useRef<number | null>(null);
  const hold = () => {
    const a = still.current;
    if (anchored && box.current && scrolled.current !== null && Math.abs(box.current.scrollTop - scrolled.current) >= 1) box.current.scrollTop = scrolled.current;
    /* the same rows in the same order (`folds.rows` is kept while they are: an app may give new arrays at each render) */
    const t = a?.tree;
    if (a && t && lines && t.keys !== keys && box.current) {
      /* (#715) rows opened or closed over the same top rows: the row at the top, or the nearest above it in the tree still
         shown, stays where it was */
      const from = sameTree(t, { keys, lines }) ? t.i : -1;
      for (let i = from; i >= 0; i = t.lines.up[i]) {
        const now = keys.indexOf(t.keys[i]);
        if (now < 0) continue;
        /* where it is drawn (rows may be higher than theirs with what an app puts in them); not drawn, or moved by a motion,
           where the heights say. Rows folding away above it, if drawn, are on the page until the next commit, which finds it
           higher by them */
        const same = i === t.i && !!a.el?.isConnected, el = rolling.current && !wraps && !auto ? null : same ? a.el : cellEl(P + now, U)?.closest('tr');
        const body = head.current?.parentElement as HTMLTableElement | undefined, going = move && keys.indexOf(move.key) < now ? [...(body?.tBodies[body.tBodies.length - 1].rows ?? [])].filter((x) => x.classList.contains('sg-table__gone')).length * rowH : 0;
        /* (the one above it takes its place, but whole: not as far behind the header as that row was) */
        const y = i === t.i ? a.y : Math.max(a.y, t.top + (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0));
        const at = el ? placeOf(el) : (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0) + topOf(now) + going;
        const by = at + (!(el && same) && i === t.i && isDetail(a.r) && open.keys.has(keys[now]) ? rowH : 0) - y;
        /* (from where it was scrolled then: a shorter table may have been scrolled back already) */
        if (Math.abs(t.top + by - box.current.scrollTop) > 0.5) { box.current.scrollTop = t.top + by; lastTop.current = box.current.scrollTop; }
        break;
      }
    } else if (anchored && a && a.rows === folds.rows && box.current) {
      /* (out of the window in the same commit, it is where the heights say) */
      const by = (a.el?.isConnected ? placeOf(a.el) : (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0) + topOf(Math.floor(a.r) - P) + (isDetail(a.r) ? rowH : 0)) - a.y;
      /* (nobody scrolled: no fling to draw a placeholder for) */
      if (Math.abs(by) > 0.5) { box.current.scrollTop += by; lastTop.current = box.current.scrollTop; }
    }
    /* for the commits this one's effects bring, which come before anything else */
    if (anchored && box.current) { scrolled.current = box.current.scrollTop; queueMicrotask(() => { scrolled.current = null; }); }
    note();
  };
  const holdNow = useLatest(hold), noteNow = useLatest(note), openNow = useLatest(!!geo), anchoredNow = useLatest(anchored);
  useIsoLayoutEffect(() => { if (anchored || still.current) hold(); });
  const tell = (k: string, h: number, drawn = false) => {
    const was = heights.current.get(k);
    if (was !== undefined && Math.abs(was - h) < 0.5) return;
    heights.current.set(k, h);
    if (!drawn) { setMeasured((n) => n + 1); return; }
    /* changed on the page: the row at the top is put back before this frame is painted */
    holdNow.current();
    flushSync(() => setMeasured((n) => n + 1));
  };
  const measure = () => {
    const b = box.current;
    if (!b || !virtual) return;
    /* on paper the box is as high as its rows (table.css, print): measured there, it would take more rows, be higher by
       them, and so on. The rows drawn on screen are what is printed, and its size on screen is measured again after */
    if (b.ownerDocument.defaultView?.matchMedia?.('print').matches) return;
    const top = (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0);
    const y = b.scrollTop - top;
    /* a detail opening is not as high yet as it is counted: rows for what it has not taken are drawn as well */
    let short = 0, over = 0;
    /* and one closing still takes room it is no longer counted for: the rows that room pushes down are drawn too */
    if (move) { if (move.open) short += Math.min(move.count * rowH, b.clientHeight); else over += move.gone.length * rowH; }
    for (const k of folds.run) if (open.keys.has(k)) short += heights.current.get(k) ?? DETAIL_H; else over += heights.current.get(k) ?? DETAIL_H;
    const start = Math.max(0, (geo ? geo.row(Math.max(0, y - over)) : Math.floor((y - over) / rowH)) - OVERSCAN);
    const end = Math.min(sorted.length, (geo ? geo.row(y + b.clientHeight + short) + 1 : Math.ceil((y + b.clientHeight + short) / rowH)) + OVERSCAN);
    setWin((w) => (w.start === start && w.end === end ? w : { start, end }));
  };
  useIsoLayoutEffect(measure, [virtual, sorted.length, rowH, geo, folds.run, move]);
  /* the observer calls the latest measure: the first render's kept its row height and row count */
  const measureRef = useLatest(measure);
  useEffect(() => {
    if (!virtual || typeof ResizeObserver === 'undefined' || !box.current) return;
    const ro = new ResizeObserver(() => measureRef.current()); ro.observe(box.current);
    return () => ro.disconnect();
  }, [virtual]);
  const range = virtual ? win : { start: 0, end: sorted.length };
  /* rows flying past are drawn as a placeholder (table.tsx) */
  const [flinging, setFlinging] = useState(false);
  /* the placeholder stands for a virtual window: a table that stops being virtual (filtered to a few rows, no
     maxHeight) shows its rows */
  const fling = flinging && virtual && !geo && !loading && range.end > range.start;
  /* (#715) a branch opening longer than the window: the rows after it are drawn too, to be pushed out of sight by it */
  const after = useMemo(() => {
    const i = virtual && move?.open && !fling ? keys.indexOf(move.key) : -1, from = i + 1 + (move?.count ?? 0);
    if (i < range.start || i >= range.end) return null;
    const start = Math.max(range.end, from), end = Math.min(sorted.length, from + range.end - range.start);
    return end > start ? { start, end } : null;
  }, [virtual, move, fling, keys, range.start, range.end, sorted.length]);
  /* a motion for a row that is not drawn ends unseen: scrolled to later, the row is as it is */
  useIsoLayoutEffect(() => { for (const k of folds.run) { const i = keys.indexOf(k); if (i < range.start || i >= range.end) landed(k); } });
  /* heights measured in a box of another width are of no use for the details not drawn */
  useEffect(() => { const near = new Set(keys.slice(range.start, range.end)); let went = 0; for (const k of [...heights.current.keys()]) if (!near.has(k)) { heights.current.delete(k); went++; } if (went) { guess.current = null; setMeasured((n) => n + 1); } }, [boxW]);
  /* the window follows the scroll once per frame, just before the frame is drawn: a fast wheel or fling sends several
     scroll events a frame, and a window rendered for each was replaced before it was seen (three renders a frame on a
     fast wheel). Rendered there rather than left to React's scheduler, which would render it in a task of its own
     after that frame, and the frame would show the old window. */
  const frame = useRef(0);
  /* a fling: a frame that scrolled half the box or more draws the window's rows as one still placeholder (a tall row
     whose cells repeat, every row height, the row's line and a bar where each column's text runs), and the rows are
     rendered once no such frame has come for FLING_SETTLE ms. Rendering a window of rows that will not be read, frame
     after frame, is more than a frame holds on slower machines. Never while the grid holds the focus (the focused cell
     stays), and never in forced colours, which take the placeholder's gradients away and would leave the body blank;
     focus coming in, or a press, ends it at once. */
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const endFling = () => { clearTimeout(settle.current); settle.current = undefined; setFlinging(false); };
  const onScroll = virtual ? () => {
    /* the latest measure when the frame comes: the row height or row count may have changed since the scroll */
    if (!frame.current) frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      flushSync(() => {
        const b = box.current;
        if (b && anchoredNow.current) scrolled.current = b.scrollTop;
        measureRef.current();
        if (!b) return;
        const moved = Math.abs(b.scrollTop - lastTop.current);
        lastTop.current = b.scrollTop;
        noteNow.current();
        /* the placeholder's rows are all of one height: with rows open (#31) the rows themselves are drawn */
        if (moved < b.clientHeight / 2 || holdsFocus(b) || openNow.current) return;
        if (typeof matchMedia === 'function' && matchMedia('(forced-colors: active)').matches) return;
        setFlinging(true);
        clearTimeout(settle.current);
        settle.current = setTimeout(endFling, FLING_SETTLE);
      });
      scrolled.current = null;
    });
  } : anchored ? () => note() : undefined;
  /* the rows take the placeholder's place. WebKit, laying them out, can take the content for shorter at first and scroll
     back by the placeholder's height, at the end of the table: that was read as another fling, and the two went on in
     turns for good. The scroll is put back to where it was as the rows were rendered (after whatever anyone's handlers
     did with it), and is no move of the reader's */
  const flew = useRef(false), restAt = flew.current && !fling ? box.current?.scrollTop ?? null : null;
  useIsoLayoutEffect(() => {
    const b = box.current;
    flew.current = fling;
    if (b && restAt !== null && Math.abs(b.scrollTop - restAt) >= 1) { b.scrollTop = restAt; lastTop.current = b.scrollTop; }
  });
  useEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; clearTimeout(settle.current); settle.current = undefined; }, []);
  return { virtual, range, after, geo, topOf, anchored, note, scrolled, measure, tell, fling, flinging, endFling, onScroll };
}
