/* DataTable's columns: how wide each one is and where the frozen ones stick, with the room left over shared out (#128), widths
   by content (#378) and widths set by a reader (#32). The resizing gesture is the table's own (table.tsx); its state is here. */
import { useRef, useState, type CSSProperties, type RefObject } from 'react';
import { cx, useControllable, useIsoLayoutEffect, useLatest } from './utils';
import type { Lines } from './table-tree';
import type { Column, DataTableProps } from './table';

const SEL_W = 44, DEFAULT_W = 120, MIN_W = 64, FLOOR_W = 60;

/* (#378) columns of width 'auto'. With one shown, the table lays itself out (data.css, .sg-table--auto: table-layout
   auto, as wide as its columns' content on one line), so the first paint, on the server too, is content-sized. What
   the browser does not do as the other tables do is share the room left over: this does it, and places the sticky
   columns. Per column of the colgroup (the checkbox column too): `auto` (sized by its content), `base` (px, for the
   others), `weight` (its share of the room: a grow share, or null to share in proportion to its width), `sticky` (a
   leading frozen column) */
type AutoSpec = { auto: boolean[]; base: number[]; weight: (number | null)[]; sticky: boolean[]; held: boolean };
const NO_SPEC: AutoSpec = { auto: [], base: [], weight: [], sticky: [], held: false };
/* ResizeObservers on the box (the room: its content width) and on the leaf header cells (their border boxes:
   fractional, and changed by the padding written below), and no layout read of their own. An 'auto' column's header
   cell is observed by its content box as well: a change of content and a change of share that leave the border box as
   it was (the column widening by as much as its share shrinks, in one frame) still report it, with both boxes measured
   in that layout. A column's width is its base
   (its content's, or its px) plus its share of the room in whole pixels (--_tbl-g<n> on the table: an 'auto' column's
   cells take it as padding, a px column in its <col> and its cells' max-width). An 'auto' column's base is the width
   last measured less the share in effect when it was measured, so it is the same however the room, the rows or the
   options went, and a column narrows again when its widest content leaves. Bases are kept in hundredths of a pixel,
   and one within a hundredth or two of the last is the last: engines measure in fractions of their own (1/60 or 1/64
   px, as floats), and a share's whole pixel must not flip back and forth on such a difference. Shares are written in
   the next frame, not in the callback: a write there resizes the cells and can resize the box (a heading wrapping
   anew), which observers (this table's, or an app's on a box around it) could then only report a frame later, as an
   error. Options that change over the same cells are shared again from the widths last measured: other grow in the
   next frame too, the last ones counting; px widths and columns made 'auto' or px, which change the layout in their
   commit, in the layout effect, before that paint (no layout read, and nothing yet for an observer to report: a new
   setup would start from no shares and paint the table without its room for a frame). Sticky offsets
   (--_tbl-l<n>) and the frozen columns' width (--_stick-w, the box's scroll padding) resize nothing: they are written
   from the widths measured, as they come, and all of them on the first report after each setup (whatever an earlier
   setup left on the box). React renders every one of these at its starting value (0px, `initial`: unset, so the
   cell's fallback holds), so an 'auto' table inside another's cell does not take the outer one's; the observed key
   holds which columns are sticky, so React writing those values anew comes with a new setup */
function useAutoWidths(on: boolean, observed: string, spec: AutoSpec, box: RefObject<HTMLDivElement | null>, head: RefObject<HTMLTableSectionElement | null>) {
  const specRef = useLatest(spec);
  const run = useRef<(() => void) | null>(null);
  useIsoLayoutEffect(() => {
    const b = box.current, h = head.current, t = h?.parentElement;
    if (!on || !b || !h || !t || typeof ResizeObserver === 'undefined') return;
    const cells = new Map<Element, number>();
    h.querySelectorAll<HTMLElement>('th[data-c]').forEach((th) => cells.set(th, Number(th.dataset.c)));
    const n = cells.size;
    /* per column: the width last measured, the share in effect then, whether the column was 'auto' then, the share
       written since, the content's base (hundredths) */
    const widths: number[] = Array(n).fill(NaN), measuredWith: number[] = Array(n).fill(0), applied: number[] = Array(n).fill(0);
    const asAuto: boolean[] = Array(n).fill(false), kept: number[] = Array(n).fill(NaN);
    /* the values on the table, starting from those React rendered */
    const start = new Map<string, string>();
    for (let i = 0; i < n; i++) { start.set(`--_tbl-g${i}`, '0px'); if (specRef.current.sticky[i]) start.set(`--_tbl-l${i}`, 'initial'); }
    /* what this setup wrote (nothing yet: its first report writes every offset, and the frozen columns' width) */
    const vars = new Map<string, string>();
    let room = NaN, stickW: string | null = null, raf = 0;
    const put = (name: string, v: string) => { if (vars.get(name) !== v) { vars.set(name, v); t.style.setProperty(name, v); } };
    const shares = () => {
      const s = specRef.current;
      if (s.auto.length !== n || !(room >= 0) || widths.some((w) => Number.isNaN(w))) return null;
      const bases = widths.map((w, i) => {
        if (!s.auto[i]) return Math.round(s.base[i] * 100);
        /* a column made 'auto' since it was measured: its content's base when it was last 'auto', else its px width,
           until the observer reports it */
        if (!asAuto[i]) return Number.isNaN(kept[i]) ? Math.round((w - measuredWith[i]) * 100) : kept[i];
        const x = Math.round((w - measuredWith[i]) * 100);
        if (!(Math.abs(x - kept[i]) <= 2)) kept[i] = x;
        return kept[i];
      });
      if (bases.some((x) => !(x >= 0))) return null;
      /* in whole hundredths, so the sum and the pixels left are exact */
      const total = Math.max(0, Math.floor((room * 100 - bases.reduce((a, x) => a + x, 0)) / 100));
      const wt = bases.map((x, i) => s.weight[i] ?? x), W = wt.reduce((a, x) => a + x, 0);
      const raw = wt.map((x) => (W > 0 ? (total * x) / W : 0)), out = raw.map(Math.floor);
      /* whole pixels; what the rounding left goes one pixel at a time to the largest fractions, the first column first
         on a tie */
      let left = total - out.reduce((a, x) => a + x, 0);
      raw.map((x, i) => [x - out[i], i]).filter(([, i]) => wt[i] > 0).sort((a, z) => z[0] - a[0] || a[1] - z[1])
        .forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
      return out;
    };
    const write = () => shares()?.forEach((x, i) => { if (x !== applied[i]) { applied[i] = x; put(`--_tbl-g${i}`, `${x}px`); } });
    const update = () => {
      if (widths.some((w) => Number.isNaN(w))) return;
      const s = specRef.current;
      let acc = 0;
      for (let i = 0; i < n && s.sticky[i]; i++) { put(`--_tbl-l${i}`, `${acc}px`); acc += widths[i]; }
      if (stickW !== `${acc}px`) { stickW = `${acc}px`; b.style.setProperty('--_stick-w', stickW); }
      const next = shares();
      if (next && !raf && next.some((x, i) => x !== applied[i])) raf = requestAnimationFrame(() => { raf = 0; write(); });
    };
    const measure = (entries: ResizeObserverEntry[]) => {
      for (const e of entries) {
        if (e.target === b) { room = Math.floor(e.contentRect.width); continue; }
        const i = cells.get(e.target);
        if (i !== undefined) { widths[i] = e.borderBoxSize?.[0]?.inlineSize ?? (e.target as HTMLElement).offsetWidth; measuredWith[i] = applied[i]; asAuto[i] = !!specRef.current.auto[i]; }
      }
      update();
    };
    const ro = new ResizeObserver(measure), content = new ResizeObserver(measure);
    ro.observe(b);
    cells.forEach((_, th) => ro.observe(th, { box: 'border-box' }));
    /* the content boxes of the cells of the columns 'auto' now */
    const byContent = new Set<Element>();
    const watch = () => cells.forEach((i, th) => {
      const want = !!specRef.current.auto[i];
      if (want === byContent.has(th)) return;
      if (want) { byContent.add(th); content.observe(th); } else { byContent.delete(th); content.unobserve(th); }
    });
    watch();
    /* other options over the same cells. Columns made 'auto' or px change the layout in this commit (an 'auto' column
       loses its <col> width, a px one gains it): their shares are written before this paint, from the widths last
       measured. Anything else (grow, other px widths) moves only the shares, in the next frame like the observer's: a
       px width can change with the box in one commit, and shares from the old box's width would overflow the new */
    /* (#32) nor may widths set by the reader wait a frame: the edge is under the hand, and the box has not changed */
    const shape = (s: AutoSpec) => JSON.stringify([s.auto, s.held && s.base]);
    let laid = shape(specRef.current);
    run.current = () => {
      watch();
      const now = shape(specRef.current);
      if (now !== laid) { laid = now; write(); }
      update();
    };
    /* back to the starting values for the next columns; a table no longer 'auto' has had them taken off, and its own
       --_stick-w written, by React (an 'auto' table starts from a unitless 0, never the same text as a fixed table's
       px, so React always writes it over what was measured here) */
    return () => {
      ro.disconnect(); content.disconnect(); cancelAnimationFrame(raf); run.current = null;
      if (b.classList.contains('sg-table--auto')) vars.forEach((v, k) => { if (start.get(k) !== v) t.style.setProperty(k, start.get(k) ?? ''); });
    };
  }, [on, observed]);
  /* other widths, shares, 'auto' columns or frozen columns over the same header cells: shared again from the widths
     last measured (no layout read; the observer follows if the cells' widths change) */
  const sig = JSON.stringify(spec);
  useIsoLayoutEffect(() => { run.current?.(); }, [sig]);
}

/* ---- (#32) resizing a column */
const widthIn = (w: Record<string, number>, k: string) => {
  const v = Object.prototype.hasOwnProperty.call(w, k) ? w[k] : undefined;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined;
};
/* a resize in progress: every shown column's width as drawn when it began, in whole px (the table is laid out by them
   until it ends, so nothing but the dragged edge moves), the column dragged, and the room in the box */
export type Live = { pins: Record<string, number>; key: string; room: number; edge: number; sign: number; shape: string };
/* the shown columns' widths as drawn, for a resize that begins */
export type Drawn = { pins: Record<string, number>; took: string[]; scale: number; room: number };

/** The columns shown (`columns`), after the table's own: widths, places and classes, for the colgroup, the header and the cells. */
export function useTableColumns<T>({ columns, columnWidths, defaultColumnWidths, onColumnWidthsChange, columnLines, selectable, renderDetail, childRows, groupBy, lines, box, head }: {
  columns: readonly Column<T>[]; defaultColumnWidths: Record<string, number>; lines: Lines<T> | null;
  box: RefObject<HTMLDivElement | null>; head: RefObject<HTMLTableSectionElement | null>;
} & Pick<DataTableProps<T>, 'columnWidths' | 'onColumnWidthsChange' | 'columnLines' | 'selectable' | 'renderDetail' | 'childRows' | 'groupBy'>) {
  const cols = columns;
  /* the table's own columns come first, 44 px each: the checkboxes, then the buttons that open the rows (#31). Every
     index of a column on the page counts them (`U`); `D` is the buttons' (-1: none) */
  const D = renderDetail ? (selectable ? 1 : 0) : -1, U = (selectable ? 1 : 0) + (renderDetail ? 1 : 0);
  const C = cols.length + U;
  /* (#715) the first column carries the tree. Under headings alone it does where there is no column of the table's own for
     their buttons: the rows then start where the headings' names do */
  const branched = !!childRows || (!!groupBy && !U);
  /* the column at an index of the colgroup (null: one of the table's own) */
  const colAt = (i: number) => (i < U ? null : cols[i - U]);
  const ownClass = (i: number) => `sg-table__sticky ${i === D ? 'sg-table__toggle' : 'sg-table__check'}`;
  /* (#32) the widths set over the columns' own, and a resize in progress. With any (`fixed`), the columns are as wide as
     they are told, none has a share of the room left over, and that room stays empty after the last one */
  const [set, setWidths] = useControllable<Record<string, number>>(columnWidths, defaultColumnWidths, onColumnWidthsChange);
  const [live, setLive] = useState<Live | null>(null);
  /* (60 leaves 24 px for the header's own button in the last column, which ends 12 px further in for its grip; any
     column is the last once those after it are hidden) */
  const minOf = (c: Column<T>) => (typeof c.minWidth === 'number' && Number.isFinite(c.minWidth) ? Math.max(FLOOR_W, Math.ceil(c.minWidth)) : MIN_W);
  const setOf = (c: Column<T>) => widthIn(set, c.key);
  const fixed = !!live || cols.some((c) => setOf(c) !== undefined);
  const widthOf = (c: Column<T>): number | 'auto' => live?.pins[c.key] ?? setOf(c) ?? (c.width === 'auto' ? 'auto' : typeof c.width === 'number' ? c.width : DEFAULT_W);
  const resizable = cols.some((c) => c.resizable), last = C - 1;
  /* (#378) a shown 'auto' column lays the table out by its content (useAutoWidths); without one, the px widths. A
     resize in progress keeps the layout it began in */
  const auto = cols.some((c) => c.width === 'auto' && setOf(c) === undefined);
  const bases = [...Array<number>(U).fill(SEL_W), ...cols.map((c) => { const w = widthOf(c); return w === 'auto' ? DEFAULT_W : w; })];
  const isAuto = (i: number) => { const c = colAt(i); return !!c && widthOf(c) === 'auto'; };
  /* (#128) growing columns share the room left over; the rest keep their widths, the checkbox column its 44 px. The
     server and the first render use the widths (the browser spreads the room over every column then); the room is
     measured before the first paint on the client */
  const growRaw = (c: Column<T>) => (fixed ? 0 : typeof c.grow === 'number' && Number.isFinite(c.grow) && c.grow > 0 ? c.grow : 0);
  /* shares against the largest, so huge weights cannot overflow to Infinity */
  const growMax = cols.reduce((a, c) => Math.max(a, growRaw(c)), 0);
  const growOf = (c: Column<T>) => (growMax ? growRaw(c) / growMax : 0);
  const G = cols.reduce((a, c) => a + growOf(c), 0);
  /* (#32) the checkbox column keeps its 44 px in a table that can be resized, as in one with widths set: it would lose
     its share of the room at the first resize, and every column would move. So do both of the table's own columns in one
     whose rows open: a button in 60 px stood away from its row, and a group's heading (#715) from the names under it */
  const even = !G && !fixed && (resizable || groupBy ? U > 0 : !!renderDetail) && cols.length > 0;
  const baseSum = bases.reduce((a, b) => a + b, 0), shareOf = (c: Column<T>, i: number) => (even ? bases[i] / (baseSum - SEL_W * U) : G ? growOf(c) / G : 0);
  const shared = even || G > 0;
  const [boxW, setBoxW] = useState(0);
  /* also for the frozen columns of a table that can be resized, whose rows open or have rows under them (`crowded`, below), and for the
     details' own width */
  const free = fixed || resizable || !!renderDetail || !!lines, needBox = free || (shared && !auto);
  useIsoLayoutEffect(() => {
    const b = box.current;
    if (!needBox || !b) return;
    /* the content box, rounded down so the columns never overflow by a fraction */
    const cs = getComputedStyle(b);
    /* the unrounded width, less the borders and a classic scrollbar (offsetWidth − clientWidth) and the padding */
    setBoxW(Math.floor(b.getBoundingClientRect().width - (b.offsetWidth - b.clientWidth) - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)));
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setBoxW(Math.floor(e.contentRect.width)));
    ro.observe(b);
    return () => ro.disconnect();
  }, [needBox]);
  const widths = !auto && shared && boxW > baseSum ? bases.map((w, i) => { const col = colAt(i); return col ? w + (boxW - baseSum) * shareOf(col, i) : w; }) : bases;
  /* what a resize in progress has added to its column (--_tbl-dx, written on the box by the gesture alone: a move
     renders nothing), and the room left over after the last column, which its cells take as padding at the end */
  const liveAt = live ? cols.findIndex((c) => c.key === live.key) + U : -1;
  const dx = (i: number) => (i === liveAt ? ' + var(--_tbl-dx, 0px)' : '');
  const spare = live ? `max(0px, ${live.room - baseSum}px + var(--_tbl-far, 0px) - var(--_tbl-dx, 0px))` : auto ? `var(--_tbl-g${last})` : `${Math.max(0, boxW - baseSum)}px`;
  const endPad = { ...(fixed && { ['--_tbl-rest' as string]: spare }), ...(cols[cols.length - 1]?.resizable && { ['--_tbl-last' as string]: '24px' }) };
  /* a meter column stays on one line whatever its `wrap` */
  const wraps = cols.some((c) => c.wrap && !c.meter);
  const stickyLeft: (number | undefined)[] = [];
  /* (#32) frozen columns as wide as the box, made so by a reader or by a narrower screen, would cover every other column
     however far the table is scrolled, their own grips out of reach: with less than 64 px left beside them, they
     scroll with the rest until there is room again */
  const run = cols.findIndex((c) => !c.sticky), frozen = run < 0 ? cols.length : run;
  const lead = frozen + U;
  /* those sized by their content count as wide as they are drawn, the others as wide as they are told: a width just set
     counts in the render that sets it */
  const byContent = free && auto && bases.slice(0, lead).some((_, i) => isAuto(i));
  const [drawnW, setDrawnW] = useState<Record<number, number>>({});
  useIsoLayoutEffect(() => {
    const h = head.current;
    if (!byContent || !h || typeof ResizeObserver === 'undefined') return;
    const cells = [...h.querySelectorAll<HTMLElement>('th[data-c]')].filter((x) => +x.dataset.c! < lead);
    const ro = new ResizeObserver(() => setDrawnW((was) => { const now = Object.fromEntries(cells.map((x) => [x.dataset.c!, x.offsetWidth])); return JSON.stringify(now) === JSON.stringify(was) ? was : now; }));
    cells.forEach((x) => ro.observe(x, { box: 'border-box' }));
    return () => ro.disconnect();
  }, [byContent, lead, D, JSON.stringify(cols.map((c) => [c.key, c.group ?? null]))]);
  const crowded = free && boxW > 0 && (auto || baseSum > boxW) && widths.slice(0, lead).reduce((a, w, i) => a + (isAuto(i) ? drawnW[i] ?? 0 : w), 0) > boxW - MIN_W;
  /* the drag in progress (see gripDrag, table.tsx) */
  const gesture = useRef<{ by: object; m: Drawn; from: number; min: number; sign: number; frozen: boolean; at: number; far: number; px: number; dx: number } | null>(null);
  /* let go once, they are frozen again only when the table is back at its start: scrolled, they would jump out over the
     others, and an edge just narrowed would leave the place it was let go at */
  const [loose, setLoose] = useState(false);
  if (crowded && !loose) setLoose(true);
  const refreeze = () => { if (loose && !crowded && !gesture.current && Math.abs(box.current?.scrollLeft ?? 0) < 1) setLoose(false); };
  useIsoLayoutEffect(refreeze);
  { let acc = 0, on = true; widths.forEach((w, i) => { const col = colAt(i); const st = on && (col === null || (col.sticky && !crowded && !loose)); stickyLeft.push(st ? acc : undefined); if (st) acc += w; else on = false; }); }
  /* an 'auto' table's sticky offsets are measured (--_tbl-l<n>); until then, those that only px columns come before */
  const knownLeft: (number | undefined)[] = [];
  { let acc: number | undefined = 0; bases.forEach((w, i) => { knownLeft.push(acc); acc = acc === undefined || isAuto(i) ? undefined : acc + w; }); }
  /* frozen columns hold the inline start: the right edge right to left (#580) */
  const stickAt = (i: number): CSSProperties | undefined => (stickyLeft[i] === undefined ? undefined
    : { insetInlineStart: auto ? `var(--_tbl-l${i}${knownLeft[i] === undefined ? '' : `, ${knownLeft[i]}px`})` : live && i > liveAt ? `calc(${stickyLeft[i]}px + var(--_tbl-dx, 0px))` : stickyLeft[i] });
  const checkStyle: CSSProperties = { insetInlineStart: 0 };
  /* in an 'auto' table, an 'auto' column's cells take its share of the room as padding, and a px column's cells are
     no wider than the column (its own width and share): their content, the header's too, cannot widen it (data.css) */
  const cellStyle = (i: number, c: Column<T> | null): CSSProperties | undefined => {
    if (!auto || !c) return stickAt(i);
    return { ...stickAt(i), ...(isAuto(i) ? { ['--_tbl-gx' as string]: fixed ? '0px' : `var(--_tbl-g${i})` } : { maxWidth: `calc(${bases[i]}px + var(--_tbl-g${i}, 0px)${dx(i)}${live && i === last ? ' + var(--_tbl-rest)' : ''})` }) };
  };
  /* the starting values of what useAutoWidths writes on the table (an 'auto' table inside a cell of another must not
     take the outer one's) */
  const autoStart: Record<string, string> = {};
  if (auto) bases.forEach((_, i) => { autoStart[`--_tbl-g${i}`] = '0px'; if (stickyLeft[i] !== undefined) autoStart[`--_tbl-l${i}`] = 'initial'; });
  const stickyCount = stickyLeft.filter((x) => x !== undefined).length;
  const lastSticky = stickyCount > U ? stickyCount - 1 : -1;
  const groups = cols.some((c) => c.group);
  /* the leaf header cells observed: each column's key and group (a column moving into or out of a group moves its
     header to another row, a new cell) and whether it is sticky (React renders its offset's starting value anew). Not
     whether it is 'auto': the same cells, observed by their content boxes as well from then on, and shared again
     before the paint (a new setup would paint a frame with no shares) */
  useAutoWidths(auto, JSON.stringify([selectable, D, cols.map((c, ci) => [c.key, c.group ?? null, stickyLeft[ci + U] !== undefined])]), auto ? {
    auto: bases.map((_, i) => isAuto(i)), base: bases, held: fixed,
    /* with widths set, all of the room is the last column's, as empty room after it (--_tbl-rest) */
    weight: bases.map((_, i) => { const c = colAt(i); return !c || live ? 0 : fixed ? (i === last ? 1 : 0) : G ? growOf(c) : null; }), sticky: stickyLeft.map((x) => x !== undefined),
  } : NO_SPEC, box, head);
  const anySub = cols.some((c) => c.subheader);
  const stickyW = widths.reduce((a, w, i) => a + (stickyLeft[i] !== undefined ? w : 0), 0);
  /* a line at the end of a column (by data column; from the columns shown, so hiding one moves it) */
  /* where a column's content sits: its own `align`, else the end for a meter column (#563), else the start */
  const alignOf = (c: Column<T>) => c.align ?? (c.meter ? 'end' : 'start');
  const lineAfter = (ci: number) => ci < cols.length - 1 && (columnLines === 'all' || (columnLines === 'groups' && (cols[ci].group || '') !== (cols[ci + 1].group || '')));
  const colClass = (colIdx: number, ci: number) => cx(stickyLeft[colIdx] !== undefined && 'sg-table__sticky', colIdx === lastSticky && 'sg-table__sticky--last', lineAfter(ci) && 'sg-table__vline', colIdx === last && (fixed || cols[ci].resizable) && 'sg-table__last');
  return {
    cols, D, U, C, branched, colAt, ownClass, set, setWidths, live, setLive, minOf, fixed, widthOf, resizable, last, auto, bases, isAuto, baseSum, boxW, widths, liveAt,
    dx, wraps, stickyLeft, gesture, refreeze, stickAt, checkStyle, cellStyle, autoStart, endPad, lastSticky, groups, anySub, stickyW, alignOf, lineAfter, colClass,
  };
}
