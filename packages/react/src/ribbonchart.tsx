/* RibbonChart (#575): steps as cards on lanes and columns, and ribbons that show which part of one card carried on into
   which part of a later one. The contract is in the issue.

   The cards stand in a CSS grid whose columns come from the data alone (ribbonchart-layout.ts), so the server draws them
   where they stay. The app draws what is in a card, from RibbonHeader and RibbonRow; a row and its ribbon are painted in one
   colour, so the band reads as one. The ribbons need the rows' places, so they are drawn once those are measured: one SVG
   over the cards' shadows, with the cards cut out of it.

   Each chart is one block with its own sideways scroll. The cards share one stop in the tab order (the arrow keys move it),
   and the rows that can be pressed are stops only in the card that has it. */
import { Component, createContext, forwardRef, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type ForwardedRef, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type MouseEventHandler, type ReactElement, type ReactNode, type Ref } from 'react';
import { cx, useControllable, useIsoLayoutEffect, useLatest, useMergedRefs, useStableId } from './utils';
import { useLocaleOf, useMessages, useWordLang } from './messages';
import { badgeHeight, badgeLines, badgeText, gapsOf, placeBadges, readRibbons, shapeOf, SIZES, type Box, type RibbonColumn, type RibbonDetail, type RibbonEnd, type RibbonItem, type RibbonLane, type RibbonLink, type RibbonShape } from './ribbonchart-layout';

export type { RibbonBadge, RibbonColumn, RibbonDetail, RibbonEnd, RibbonItem, RibbonLane, RibbonLink } from './ribbonchart-layout';

export type RibbonChartProps<T extends RibbonItem = RibbonItem> = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the rows, from the top: who or what the steps belong to */
  lanes: readonly RibbonLane[];
  /** the columns, in order (from the right in a right-to-left page) */
  columns: readonly RibbonColumn[];
  /** the cards, each on the lane and in the column it names; an item may carry fields of the app's own for `renderItem` */
  items: readonly T[];
  /** what joins them (default: none). A ribbon that repeats an id, names an item or a row that is not there, or does not
      go forward to a later column is not drawn (it stays in the table, marked) */
  ribbons?: readonly RibbonLink[];
  /** draws what is in a card, with RibbonHeader and RibbonRow (default: the item's label and description) */
  renderItem?: (item: T, state: { detail: RibbonDetail; selected: boolean }) => ReactNode;
  /** how much a card has room for: 'full' (default), 'summary', or 'compact' (a narrow card whose rows are thin bars,
      except for 'returned' rows and those with an `onClick`). It sets the width of the cards and the gaps; `renderItem`
      decides what to show at each. The app draws the control that changes it; the card nearest the middle of the view
      stays where it was */
  detail?: RibbonDetail;
  /** a press on a card, or Enter or Space, chooses it (default false). A press on a row with
      an `onClick`, or on another control in the card, does not */
  selectable?: boolean;
  /** the `id` of the chosen card (controlled; `null` for none): it is raised and its ribbons are outlined, also when
      `selectable` is false */
  selected?: string | null;
  /** the card chosen at first (uncontrolled) */
  defaultSelected?: string | null;
  /** called when a card that was not the chosen one is chosen, with its `id` and its item from `items` */
  onSelectedChange?: (id: string, item: T) => void;
  /** scrolls to a card on the first render and whenever `itemId` or `key` changes (a new `key` goes to the same card
      again); to one that is not there yet, once it is. The focus and the choice do not change */
  scrollTo?: { itemId: string; key?: string | number };
  locale?: string;
  'aria-label': string;
  /** a note under the chart (source, what it leaves out), its figcaption */
  caption?: ReactNode;
  className?: string; style?: CSSProperties;
};

type Chart = { detail: RibbonDetail; put: (key: string, el: HTMLElement | null) => void };
type Card = Chart & { itemId: string; current: boolean };
const CardContext = /* @__PURE__ */ createContext<Card | null>(null);
const rowKey = (item: string, row: string) => JSON.stringify([item, row]);

export type RibbonHeaderProps = HTMLAttributes<HTMLDivElement>;
/** The header of a RibbonChart's card: its name, and what the app adds (a time, tags). It lines up with the rows below it at
    every `detail`. */
export const RibbonHeader = /* @__PURE__ */ forwardRef<HTMLDivElement, RibbonHeaderProps>(function RibbonHeader({ className, ...rest }, ref) {
  const compact = useContext(CardContext)?.detail === 'compact';
  return <div ref={ref} {...rest} className={cx('sg-ribbonchart__header', compact && 'is-compact', className)} />;
});

export type RibbonRowProps = Omit<HTMLAttributes<HTMLElement>, 'onClick'> & {
  /** unique within the card: what `rowId` and `endRowId` of a ribbon's end name */
  rowId: string;
  /** 'carried' and 'returned': painted like the ribbons of that `variant`, so that the row and its ribbon read as one band;
      'added' (accent colour) and 'changed' (warning colour): marked with a bar at the start (default: plain) */
  tone?: 'carried' | 'returned' | 'added' | 'changed';
  /** makes the row a button (to open its full text, for example): `event.currentTarget` is the row, which a Popover can take
      as its anchor */
  onClick?: MouseEventHandler<HTMLElement>;
  /** with `onClick`: the button is disabled */
  disabled?: boolean;
};
/** A row of a RibbonChart's card, as wide as the card, that a ribbon can leave from or reach. At `detail="compact"` a row
    without an `onClick` is a thin bar without its contents, except for a 'returned' one. */
export const RibbonRow = /* @__PURE__ */ forwardRef<HTMLElement, RibbonRowProps>(function RibbonRow({ rowId, tone, onClick, className, children, disabled, ...rest }, ref) {
  const card = useContext(CardContext), put = card?.put, key = card ? rowKey(card.itemId, rowId) : '';
  const place = useCallback((el: HTMLElement | null) => { put?.(key, el); }, [put, key]);
  const refs = useMergedRefs(ref, place);
  const compact = card?.detail === 'compact', mark = compact && !onClick && tone !== 'returned';
  const cls = cx('sg-ribbonchart__row', compact && 'is-compact', mark && 'is-mark', className);
  if (!onClick) return <div ref={refs as Ref<HTMLDivElement>} {...rest} className={cls} data-tone={tone}>{mark ? null : children}</div>;
  /* a stop in the tab order only in the card that has the chart's */
  return <button ref={refs as Ref<HTMLButtonElement>} {...rest} type="button" disabled={disabled} tabIndex={card && !card.current ? -1 : rest.tabIndex} className={cls} data-tone={tone} onClick={onClick}>{children}</button>;
});

/* before a change of `detail` reaches the page, the card nearest the middle of the view; after it, the page and the chart
   are scrolled so that it is where it was */
type Snap = { id: string; x: number; y: number; mid: boolean } | null;
class KeepPlace extends Component<{ detail: RibbonDetail; read: () => Snap; keep: (s: Snap) => void }> {
  override getSnapshotBeforeUpdate(prev: { detail: RibbonDetail }): Snap { return prev.detail === this.props.detail ? null : this.props.read(); }
  override componentDidUpdate(_p: unknown, _s: unknown, snap: Snap) { if (snap) this.props.keep(snap); }
  override render() { return null; }
}
/* what in a card has a press of its own: a control, or anything else that takes the focus */
const CONTROLS = 'a[href], button, input, select, textarea, summary, label, audio[controls], video[controls], [tabindex], [contenteditable]:not([contenteditable="false"]), [role="button"], [role="link"]';
/** the element around this one, out of a shadow root through its host */
const up = (e: Element): Element | null => e.assignedSlot ?? e.parentElement ?? ((e.getRootNode() as ShadowRoot).host ?? null);
type Measured = { w: number; h: number; parts: Map<string, Box>; cards: Map<string, Box & { r: number }> };
const same = (a: Box | undefined, b: Box) => !!a && Math.abs(a.x0 - b.x0) + Math.abs(a.x1 - b.x1) + Math.abs(a.y0 - b.y0) + Math.abs(a.y1 - b.y1) < 0.2;
const alike = (a: Map<string, Box>, b: Map<string, Box>) => a.size === b.size && [...b].every(([k, v]) => same(a.get(k), v));

function RibbonChartImpl<T extends RibbonItem>({
  lanes, columns, items, ribbons, renderItem, detail = 'full', selectable = false, selected, defaultSelected = null, onSelectedChange, scrollTo,
  locale: localeProp, 'aria-label': label, caption, className, style, ...rest
}: RibbonChartProps<T>, ref: ForwardedRef<HTMLElement>) {
  const locale = useLocaleOf(localeProp), words = useMessages(locale), W = words.ribbonChart, idBase = useStableId('sg-rib'), lang = useWordLang(localeProp);
  const fb = (key: keyof typeof W) => lang(undefined, W, key);
  const links = ribbons ?? NONE;
  const d = useMemo(() => readRibbons(lanes, columns, items, links), [lanes, columns, items, links]);
  const gaps = useMemo(() => gapsOf(d, detail), [d, detail]);
  /* a badge stays between the columns' names and the chart's lower edge, and a chart lower than its tallest badge is made as tall */
  const names = d.columns.some((c) => c.label !== undefined) ? 32 : 2;
  const tallest = useMemo(() => Math.max(0, ...d.rows.map(({ ribbon: r, drawn }) => (drawn && r.badge ? badgeHeight(r.badge, detail) : 0))), [d, detail]);
  const byId = useMemo(() => new Map(d.items.map((x, i) => [x.id, { item: x, i }])), [d]);
  const scroller = useRef<HTMLDivElement>(null), plot = useRef<HTMLDivElement>(null), gutter = useRef<HTMLDivElement>(null);

  /* ---- where the cards and rows are, in the reading direction */
  const rows = useRef(new Map<string, HTMLElement>()), cards = useRef(new Map<string, HTMLElement>()), ro = useRef<ResizeObserver | null>(null);
  const [m, setM] = useState<Measured | null>(null);
  const away = useRef(false);   /* not laid out when last read: shown again, it is told so even where nothing has moved */
  const read = useCallback(() => {
    const p = plot.current;
    if (!p || !p.offsetWidth) { away.current = !!p; return; }   /* not laid out (hidden): the last places stay */
    const back = away.current; away.current = false;
    const o = p.getBoundingClientRect(), k = o.width / p.offsetWidth || 1, ky = o.height / p.offsetHeight || 1, rl = getComputedStyle(p).direction === 'rtl';
    const box = (e: Element): Box => { const r = e.getBoundingClientRect(); return { x0: (rl ? o.right - r.right : r.left - o.left) / k, x1: (rl ? o.right - r.left : r.right - o.left) / k, y0: (r.top - o.top) / ky, y1: (r.bottom - o.top) / ky }; };
    const next: Measured = { w: p.offsetWidth, h: p.offsetHeight, parts: new Map([...rows.current].filter(([, e]) => e.offsetWidth && e.offsetHeight).map(([key, e]) => [key, box(e)])), cards: new Map([...cards.current].map(([key, e]) => [key, { ...box(e), r: parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0 }])) };
    setM((was) => (was && !back && was.w === next.w && was.h === next.h && alike(was.parts, next.parts) && alike(was.cards, next.cards) ? was : next));
  }, []);
  /* several rows coming or changing size at once are read once, before the frame is painted */
  const due = useRef(0);
  const soon = useCallback(() => { cancelAnimationFrame(due.current); due.current = requestAnimationFrame(read); }, [read]);
  const hold = useCallback((map: Map<string, HTMLElement>, key: string, el: HTMLElement | null) => {
    const was = map.get(key);
    if (was && was !== el) ro.current?.unobserve(was);
    if (el) { map.set(key, el); ro.current?.observe(el); } else map.delete(key);
    soon();
  }, [soon]);
  const put = useCallback((key: string, el: HTMLElement | null) => hold(rows.current, key, el), [hold]);
  const putCard = useCallback((key: string, el: HTMLElement | null) => hold(cards.current, key, el), [hold]);
  const empty = !d.items.length;
  useIsoLayoutEffect(() => {
    if (!plot.current) return;
    const r = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    ro.current = r;
    r?.observe(plot.current); if (gutter.current) r?.observe(gutter.current);   /* a new width of the names' column can move the cards without resizing the plot */
    rows.current.forEach((e) => r?.observe(e)); cards.current.forEach((e) => r?.observe(e));
    /* rows that change places in a card (their order, a style's, a tone's margins), by an update of the app's own inside it, change no size. Not what the
       chart does to its own drawing, as on each hover */
    const moves = typeof MutationObserver === 'undefined' ? null : new MutationObserver((rs) => { if (rs.some((x) => !(x.target as Element).closest('.sg-ribbonchart__svg'))) soon(); });
    moves?.observe(plot.current, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden', 'data-tone'] });
    return () => { r?.disconnect(); moves?.disconnect(); ro.current = null; cancelAnimationFrame(due.current); };
  }, [empty, read, soon]);
  useIsoLayoutEffect(read, [d, detail, renderItem, read]);

  /* ---- the ribbons, once their ends are measured */
  const { shapes, missing } = useMemo(() => {
    const shapes: { r: RibbonLink; s: RibbonShape; across: boolean }[] = [], missing = new Set<string>();
    if (m) for (const { ribbon: r, drawn } of d.rows) {
      if (!drawn) continue;
      const end = (e: RibbonEnd): Box | null => {
        const c = m.cards.get(e.itemId);
        if (!c || e.rowId === undefined) return c ?? null;
        const a = m.parts.get(rowKey(e.itemId, e.rowId)), b = e.endRowId === undefined ? a : m.parts.get(rowKey(e.itemId, e.endRowId));
        return a && b && b.y1 >= a.y0 ? { x0: c.x0, x1: c.x1, y0: a.y0, y1: Math.max(a.y1, b.y1) } : null;
      };
      const a = end(r.from), b = end(r.to);
      if (!a || !b) { if (m.cards.has(r.from.itemId) && m.cards.has(r.to.itemId)) missing.add(r.id); continue; }
      shapes.push({ r, s: shapeOf(r, a, b, d, gaps, detail), across: d.routes.has(r.id) });
    }
    if (m) placeBadges(shapes, m.cards.values(), { x0: 0, x1: m.w, y0: names, y1: m.h - 2 }, detail);
    /* what is carried lies under what came back */
    shapes.sort((p, q) => Number(p.r.variant === 'returned') - Number(q.r.variant === 'returned'));
    return { shapes, missing };
  }, [m, d, gaps, detail, names]);
  /* those to another lane lie over the rest, each bundle with a line of the ground around it where it crosses them */
  const bundles = useMemo(() => {
    const out = new Map<string, typeof shapes>();
    for (const x of shapes) if (x.across) { const k = JSON.stringify([x.r.from.itemId, x.r.from.rowId ?? null, x.r.variant === 'returned']); out.set(k, [...(out.get(k) ?? []), x]); }
    return [...out];
  }, [shapes]);

  /* a problem with the data, said once per chart in the browser's console (never from the server) */
  const warned = useRef<Set<string> | null>(null);
  useEffect(() => {
    const w = (warned.current ??= new Set());
    const say = (t: string) => { if (!w.has(t)) { w.add(t); console.warn(`@satin-glass/react RibbonChart: ${t}`); } };
    d.problems.forEach(say);
    /* (as the cards are now: the places may be from before this render) */
    const gone = (e: RibbonEnd) => [e.rowId, e.endRowId].some((x) => x !== undefined && !rows.current.has(rowKey(e.itemId, x)));
    for (const { ribbon: r } of d.rows) if (missing.has(r.id) && (gone(r.from) || gone(r.to))) say(`the ribbon ${JSON.stringify(r.id)} names a row its card does not have; it is not drawn`);
  }, [d, missing]);

  /* ---- the choice, and what is read with a card */
  const [chosen, setChosen] = useControllable<string | null>(selected, defaultSelected, undefined);
  const chosenNow = chosen !== null && byId.has(chosen) ? chosen : null;
  const choose = (id: string) => {
    if (!selectable || id === chosenNow) return;
    setChosen(id); onSelectedChange?.(id, byId.get(id)!.item);
  };
  const [near, setNear] = useState<string | null>(null), [held, setHeld] = useState<string | null>(null);   /* under the pointer; with the keyboard's focus */
  const lit = [near, held, chosenNow].find((x) => x !== null && byId.has(x)) ?? null;
  const labelOf = useMemo(() => { const all = new Map(d.lost.map((x) => [x.id, x.label])); for (const x of d.items) all.set(x.id, x.label); return (id: string) => all.get(id) ?? id; }, [d]);
  /* a ribbon in words, with its badge's */
  const what = (r: RibbonLink) => (r.badge ? `${r.label} (${[r.badge.title, ...badgeLines(r.badge)].join(', ')})` : r.label);
  const about = useMemo(() => {
    const out = new Map<string, string[]>(), add = (id: string, t: string) => { out.set(id, [...(out.get(id) ?? []), t]); };
    for (const { ribbon: r, drawn } of d.rows) if (drawn && !missing.has(r.id)) { add(r.to.itemId, W.incoming(labelOf(r.from.itemId), what(r))); add(r.from.itemId, W.outgoing(labelOf(r.to.itemId), what(r))); }
    return out;
  }, [d, missing, W, labelOf]);

  /* ---- one stop in the tab order: the card last focused, else the chosen one, else the first */
  const [stop, setStop] = useState<string | null>(null);
  const tabStop = stop !== null && byId.has(stop) ? stop : chosenNow ?? d.items[0]?.id ?? null;
  const focused = useRef<{ id: string; el: Element } | null>(null), lastOrder = useRef<string[]>([]);
  const focusCard = (id: string) => { const el = cards.current.get(id); setStop(id); el?.focus({ preventScroll: true }); el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); };
  /* what had the focus went from the page: a card moved to another lane or column, or a row that can no longer be pressed,
     gives it to its card; a card taken out, to the nearest one left, the later on a tie */
  useIsoLayoutEffect(() => {
    const was = lastOrder.current, order = d.items.map((x) => x.id), f = focused.current;
    lastOrder.current = order;
    if (!f || f.el.isConnected) return;
    focused.current = null;
    const now = (plot.current?.getRootNode() as Document | ShadowRoot | undefined)?.activeElement ?? null;
    if (!plot.current || (now && now !== plot.current.ownerDocument.body)) return;
    if (byId.has(f.id)) { focusCard(f.id); return; }
    const i = was.indexOf(f.id);
    for (let k = 1; k < was.length; k++) for (const j of [i + k, i - k]) if (byId.has(was[j])) { focusCard(was[j]); return; }
    if (order.length) focusCard(order[Math.min(Math.max(i, 0), order.length - 1)]);
  });
  const onKey = (e: KeyboardEvent<HTMLElement>, id: string) => {
    if (e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey) return;   /* the card's own keys, not those of what is in it */
    if (e.key === 'Enter' || e.key === ' ') { if (selectable) { e.preventDefault(); choose(id); } return; }
    const here = d.place.get(id)!, order = d.items, i = byId.get(id)!.i, at = (x: T) => d.place.get(x.id)!;
    let to: T | undefined;
    if (e.key === 'Home') to = order[0];
    else if (e.key === 'End') to = order.at(-1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      /* along its lane */
      const by = (e.key === 'ArrowRight') === (getComputedStyle(e.currentTarget).direction !== 'rtl') ? 1 : -1;
      for (let j = i + by; j >= 0 && j < order.length; j += by) if (at(order[j]).lane === here.lane && at(order[j]).col !== here.col) { to = order[j]; break; }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      /* the next one in its stack, else the nearest card of the next lane that has one */
      const by = e.key === 'ArrowDown' ? 1 : -1, beside = order[i + by];
      if (beside && at(beside).col === here.col && at(beside).lane === here.lane) to = beside;
      else for (let l = here.lane + by; l >= 0 && l < d.lanes.length && !to; l += by) to = order.filter((x) => at(x).lane === l).sort((a, b) => Math.abs(at(a).col - here.col) - Math.abs(at(b).col - here.col))[0];
    } else return;
    e.preventDefault();
    if (to && to.id !== id) focusCard(to.id);
  };
  const onFocus = (e: FocusEvent<HTMLElement>, id: string) => { focused.current = { id, el: e.target }; setStop(id); setHeld(e.target.matches(':focus-visible') ? id : null); };
  const onBlur = (e: FocusEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) { focused.current = null; setHeld(null); } };
  const onPress = (e: MouseEvent<HTMLElement>, id: string) => {
    /* not a press in what the card opened elsewhere (a popover, which React has bubble through it), nor on a control in it */
    if (!selectable || e.defaultPrevented || !e.currentTarget.contains(e.target as Node)) return;
    for (const x of e.nativeEvent.composedPath()) { if (x === e.currentTarget) break; if (x instanceof Element && x.matches(CONTROLS)) return; }
    choose(id);
  };

  /* ---- scrolling: the lanes' names get a shadow once cards go under them; to a card; and the place kept across `detail` */
  const [moved, setMoved] = useState(false);
  /* its scrollbar is that of a second, empty scroller under it, which stays at the bottom of the view while the chart goes on
     below; each follows the other. `sent` is where one was last sent, so that its answer does not send the other back */
  const bar = useRef<HTMLDivElement>(null), sent = useRef(new Map<Element, number>());
  const follow = (from: HTMLElement | null, to: HTMLElement | null) => {
    if (!from || !to) return;
    const at = sent.current.get(from); sent.current.delete(from);
    if (at !== undefined && Math.abs(at - from.scrollLeft) < 1) return;
    if (Math.abs(to.scrollLeft - from.scrollLeft) < 1) return;
    const was = to.scrollLeft; to.scrollLeft = from.scrollLeft;
    if (to.scrollLeft !== was) sent.current.set(to, to.scrollLeft);
  };
  const onScroll = () => { setMoved(Math.abs(scroller.current?.scrollLeft ?? 0) > 1); follow(scroller.current, bar.current); };
  const [wide, setWide] = useState(0);   /* the width of what it scrolls; 0 when all of it fits */
  const measure = useCallback(() => { const s = scroller.current; if (s?.clientWidth) setWide(s.scrollWidth > s.clientWidth + 1 ? s.scrollWidth : 0); }, []);
  useIsoLayoutEffect(measure, [measure, m, d, detail]);
  useIsoLayoutEffect(() => {
    if (!scroller.current || typeof ResizeObserver === 'undefined') return;
    const r = new ResizeObserver(measure);
    r.observe(scroller.current);
    return () => r.disconnect();
  }, [empty, measure]);
  useIsoLayoutEffect(() => { sent.current.clear(); follow(scroller.current, bar.current); }, [wide]);
  const goId = scrollTo?.itemId, goKey = scrollTo?.key;
  const went = useRef<{ ask: string | null; met: boolean }>({ ask: null, met: true });   /* the last request, and whether it was met: not again when the chart is shown again */
  useIsoLayoutEffect(() => {
    const ask = goId === undefined ? null : JSON.stringify([goId, goKey ?? null]), el = goId === undefined ? undefined : cards.current.get(goId);
    if (ask !== went.current.ask) went.current = { ask, met: ask === null };
    if (went.current.met || !el || el.checkVisibility?.() === false) return;   /* not there yet, or in a chart that is not shown: later */
    went.current.met = true; el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [goId, goKey, d, m]);
  const readPlace = useLatest((): Snap => {
    const s = scroller.current;
    if (!s || !cards.current.size) return null;
    const v = s.getBoundingClientRect(), H = s.ownerDocument.documentElement.clientHeight, cx0 = (v.left + v.right) / 2, cy = (Math.max(0, v.top) + Math.min(H, v.bottom)) / 2;
    let best: Snap = null, far = Infinity;
    for (const [id, e] of cards.current) { const r = e.getBoundingClientRect(), x = (r.left + r.right) / 2, y = Math.min(Math.max(cy, r.top), r.bottom), f = Math.hypot(x - cx0, y - cy); if (f < far) { far = f; best = { id, x, y: r.top, mid: v.top <= H / 2 && v.bottom >= H / 2 }; } }
    /* at the start, it stays at the start */
    if (best && Math.abs(s.scrollLeft) <= 1) best.x = NaN;
    return best;
  });
  const keepPlace = useLatest((snap: Snap) => {
    const s = scroller.current, e = snap && cards.current.get(snap.id);
    if (!s || !e) return;
    let r = e.getBoundingClientRect();
    /* (px of the window, whatever scale an ancestor draws the chart at, to the scroller's own) */
    if (Number.isNaN(snap.x)) s.scrollLeft = 0; else s.scrollLeft += ((r.left + r.right) / 2 - snap.x) / (s.getBoundingClientRect().width / s.offsetWidth || 1);
    /* up and down only the chart in the middle of the window moves the page, so that charts stacked under each other
       changing together do not each move it */
    if (!snap.mid) return;
    r = e.getBoundingClientRect();
    let box = up(s);
    while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = up(box);
    const by = box instanceof HTMLElement ? box.getBoundingClientRect().height / box.offsetHeight || 1 : 1;
    (box ?? s.ownerDocument.scrollingElement)?.scrollBy?.({ top: (r.top - snap.y) / (box === s.ownerDocument.documentElement ? 1 : by), behavior: 'instant' });
  });
  const snapRead = useCallback(() => readPlace.current(), [readPlace]), snapKeep = useCallback((s: Snap) => keepPlace.current(s), [keepPlace]);

  /* ---- drawing */
  const S = SIZES[detail], hatch = `${idBase}-h`, mask = `${idBase}-m`, hint = `${idBase}-hint`;
  const colOf = (i: number) => i * 2 + 2, rowOf = (l: number) => l * 2 + 3;
  const cells = useMemo(() => {
    const out = new Map<string, { col: number; lane: number; items: T[] }>();
    for (const x of d.items) { const p = d.place.get(x.id)!, k = `${p.col} ${p.lane}`; if (!out.has(k)) out.set(k, { col: p.col, lane: p.lane, items: [] }); out.get(k)!.items.push(x); }
    return [...out];
  }, [d]);
  const band = ({ r, s }: (typeof shapes)[number]) => (
    <g key={r.id} data-key={r.id} className={cx('sg-ribbonchart__ribbon', `is-${r.variant ?? 'carried'}`, lit !== null && (r.from.itemId === lit || r.to.itemId === lit) && 'is-lit')}>
      <path className="sg-ribbonchart__band" d={s.band} style={r.variant === 'returned' ? { fill: `url(#${hatch})` } : undefined} />
      <path className="sg-ribbonchart__edge" d={s.top} /><path className="sg-ribbonchart__edge" d={s.low} />
    </g>
  );
  const table = useMemo(() => {
    const not = <span lang={fb('notDrawn')}>{W.notDrawn}</span>, name = (e: RibbonEnd) => labelOf(e.itemId);
    return (
      <div className="sg-visually-hidden">
        <table>
          <caption>{W.ribbons(label)}</caption>
          <thead><tr>{(['from', 'to', 'what', 'state'] as const).map((k) => <th key={k} scope="col" lang={fb(k)}>{W[k]}</th>)}</tr></thead>
          <tbody>
            {d.rows.map(({ ribbon: r, drawn }, i) => <tr key={i}><td>{name(r.from)}</td><td>{name(r.to)}</td><th scope="row">{what(r)}</th><td>{(!drawn || missing.has(r.id)) && not}</td></tr>)}
            {d.lost.map((x, i) => <tr key={`x${i}`}><td>{x.label}</td><td /><th scope="row">{x.description ?? x.label}</th><td>{not}</td></tr>)}
          </tbody>
        </table>
      </div>
    );
  }, [d, missing, W, label, locale, labelOf]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <figure ref={ref} {...rest} className={cx('sg-chart sg-ribbonchart', wide > 0 && 'is-wide', className)} style={style} aria-label={empty ? words.chartEmpty(label) : label}>
      <KeepPlace detail={detail} read={snapRead} keep={snapKeep} />
      {empty ? <div className="sg-ribbonchart__empty" lang={fb('noData')}>{W.noData}</div> : (
        <div ref={scroller} className="sg-ribbonchart__scroller" onScroll={onScroll}>
          <div ref={plot} className="sg-ribbonchart__plot" style={{
            gridTemplateColumns: `var(--_gutter) ${gaps.map((g, i) => `${i ? `${g}px ` : ''}${S.card}px`).join(' ')} 20px`,
            gridTemplateRows: `auto repeat(${d.lanes.length}, auto auto)`, minHeight: tallest ? names + tallest + 2 : undefined,
          }}>
            <div ref={gutter} className={cx('sg-ribbonchart__gutter', moved && 'is-moved')} aria-hidden="true" />
            {d.lanes.map((l, i) => <div key={l.id} className="sg-ribbonchart__lane" aria-hidden="true" style={{ gridRow: rowOf(i) }}><span dir="auto">{l.label}</span></div>)}
            {d.lanes.map((l, i) => <div key={l.id} className={cx('sg-ribbonchart__rule', i === 0 && 'is-first')} aria-hidden="true" style={{ gridRow: rowOf(i) - 1 }}><span dir="auto">{l.label}</span></div>)}
            {d.columns.map((c, i) => c.label !== undefined && <div key={c.id} className="sg-ribbonchart__tick" aria-hidden="true" dir="auto" style={{ gridColumn: colOf(i) }}>{c.label}</div>)}
            {cells.map(([k, c]) => (
              <div key={k} className="sg-ribbonchart__cell" style={{ gridColumn: colOf(c.col), gridRow: rowOf(c.lane) }}>
                {c.items.map((x) => {
                  const on = x.id === chosenNow, id = `${idBase}-${byId.get(x.id)!.i}`, col = d.columns[c.col].label;
                  return (
                    <Frame key={x.id} id={x.id} put={putCard} role="group" className={cx('sg-ribbonchart__card', selectable && 'is-selectable', on && 'is-selected')}
                      tabIndex={x.id === tabStop ? 0 : -1} aria-label={x.label} aria-describedby={`${id}-d ${hint}`} aria-current={on || undefined}
                      onClick={(e) => onPress(e, x.id)} onKeyDown={(e) => onKey(e, x.id)} onFocus={(e) => onFocus(e, x.id)} onBlur={onBlur}
                      onPointerEnter={(e) => { if (e.pointerType !== 'touch') setNear(x.id); }} onPointerLeave={() => setNear(null)}>
                      <CardItem itemId={x.id} detail={detail} put={put} current={x.id === tabStop}>
                        {renderItem ? renderItem(x, { detail, selected: on }) : <RibbonHeader><b className="sg-ribbonchart__name" dir="auto">{x.label}</b>{x.description && detail !== 'compact' && <span className="sg-ribbonchart__note" dir="auto">{x.description}</span>}</RibbonHeader>}
                      </CardItem>
                      <span id={`${id}-d`} hidden>{[d.lanes[c.lane].label, col, x.description, ...(about.get(x.id) ?? [])].filter(Boolean).join('. ')}</span>
                    </Frame>
                  );
                })}
              </div>
            ))}
            {m && (
              <svg className="sg-ribbonchart__svg" width={m.w} height={m.h} viewBox={`0 0 ${m.w} ${m.h}`} aria-hidden="true" focusable="false">
                <pattern id={hatch} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect className="sg-ribbonchart__hatch-ground" width="8" height="8" /><rect className="sg-ribbonchart__hatch" width="3" height="8" /></pattern>
                <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width={m.w} height={m.h}>
                  <rect width={m.w} height={m.h} fill="#fff" />
                  {[...m.cards].map(([id, c]) => <rect key={id} x={c.x0} y={c.y0} width={c.x1 - c.x0} height={c.y1 - c.y0} rx={c.r} fill="#000" />)}
                </mask>
                <g mask={`url(#${mask})`}>
                  {shapes.filter((x) => !x.across).map(band)}
                  {bundles.map(([k, of]) => <g key={k}>{of.map((x) => <path key={x.r.id} className="sg-ribbonchart__halo" d={`${x.s.top}${x.s.low}`} />)}{of.map(band)}</g>)}
                </g>
              </svg>
            )}
            {shapes.map(({ r, s }) => r.badge && (
              <div key={r.id} className={cx('sg-ribbonchart__badge', detail === 'compact' && 'is-compact')} aria-hidden="true" title={detail === 'compact' ? [r.badge.title, ...badgeLines(r.badge)].join(', ') : undefined} style={{ insetInlineStart: s.x, top: s.y }}>
                {badgeText(r.badge, detail).map((x, i) => (i ? <span key={i}>{x}</span> : <b key={i}>{x}</b>))}
              </div>
            ))}
          </div>
        </div>
      )}
      {wide > 0 && !empty && <div ref={bar} className="sg-ribbonchart__bar" aria-hidden="true" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onScroll={() => follow(bar.current, scroller.current)}><div style={{ ['--_w' as string]: `${wide}px` }} /></div>}
      {caption && <figcaption className="sg-chart__caption">{caption}</figcaption>}
      {!empty && <span id={hint} className="sg-visually-hidden" lang={fb('hint')}>{selectable ? `${W.hint}. ${W.choose}` : W.hint}</span>}
      {table}
    </figure>
  );
}
const NONE: readonly RibbonLink[] = [];
/* a card's box: its ref callback stays the same from render to render, so that it is not let go and taken again */
function Frame({ id, put, ...rest }: { id: string; put: (id: string, el: HTMLElement | null) => void } & Omit<HTMLAttributes<HTMLElement>, 'id'>) {
  return <div ref={useCallback((el: HTMLElement | null) => { put(id, el); }, [id, put])} {...rest} />;
}
function CardItem({ itemId, detail, put, current, children }: Card & { children: ReactNode }) {
  const v = useMemo(() => ({ itemId, detail, put, current }), [itemId, detail, put, current]);
  return <CardContext.Provider value={v}>{children}</CardContext.Provider>;
}

/** Steps as cards on lanes and columns, joined by ribbons that show which part of one card carried on into which part of a
    later one: an agent's calls, a deployment, a document's review. A ribbon's width stands for no value (a Sankey diagram's
    does). For bars on a time axis use SpanChart; for who sent what to whom, SequenceChart. One chart is one block with its
    own sideways scroll; several (one for each turn) stand under one another with the app's own headings. While a chart goes
    on below the view (the window, or the app's scroll area around the chart), its scrollbar stays at the bottom of the view;
    where the app fixes a bar of its own there, set the CSS variable `--sg-ribbonchart-bottom-inset` to that bar's height. A
    box around the chart that only clips it (for rounded corners, say) needs `overflow: clip`: inside `overflow: hidden` the
    scrollbar stays at the chart's end. The lanes' names have a column 112 px wide in every chart, the space before the
    cards included, so that charts under one another line up. For longer names set the CSS variable
    `--sg-ribbonchart-lane-width` to another length (`160px`), on the chart or on an element round them all; a chart
    narrower than 640 px puts the names above their lanes instead. For a legend outside the chart, read the ribbons'
    colours from the CSS variables `--sg-ribbonchart-carried`, `--sg-ribbonchart-returned` and, for its stripes,
    `--sg-ribbonchart-returned-hatch`: at the theme they are mixed into its `--sg-surface`. */
export const RibbonChart = /* @__PURE__ */ forwardRef(RibbonChartImpl) as <T extends RibbonItem = RibbonItem>(props: RibbonChartProps<T> & { ref?: Ref<HTMLElement> }) => ReactElement;
