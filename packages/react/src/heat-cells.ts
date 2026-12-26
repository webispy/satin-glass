/* The cells of a heatmap as one plot (Heatmap, CalendarHeatmap): the cell the pointer, a tap or the keys have made
   active, what the live region says of it, its tooltip's place and its being kept in view. The plot is one tab stop;
   each heatmap gives the keys' moves (`move`), the cells there are (`has`) and the words of one (`words`). Its cells
   carry data-r and data-c; its sticky names' corner is .sg-heatmap__corner. */
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useIsoLayoutEffect } from './utils';
import { onHoverEscape } from './chart-kit';

export type Cell = { r: number; c: number };
/** the cell an event's target is in (a cell of the plot's: a table around the chart may have a data-c of its own) */
export const cellAt = (e: { target: EventTarget | null }): Cell | null => {
  const el = (e.target as Element | null)?.closest?.('.sg-heatmap__cell');
  if (!el) return null;
  const r = Number(el.getAttribute('data-r')), c = Number(el.getAttribute('data-c'));
  return Number.isInteger(r) && Number.isInteger(c) ? { r, c } : null;
};

export function useHeatCells({ has, move, words, model, at = cellAt, clear = 0 }: {
  has: (c: Cell) => boolean;
  /** a key's cell from the active one (none yet: null); the left and right arrows come swapped in right-to-left. undefined: not a key of the plot's */
  move: (key: string, from: Cell | null, held: { mod: boolean; shift: boolean }) => Cell | null | undefined;
  words: (c: Cell) => string;
  /** what the cells are drawn from: placed again when it changes */
  model: unknown;
  /** the cell under a pointer (default: the one its target is in) */
  at?: (e: ReactPointerEvent<HTMLDivElement> | ReactMouseEvent<HTMLDivElement>) => Cell | null;
  /** how far inside the view a key's cell is brought, for the ring drawn outside it (3 px) and the fade; with it, the plot's own ring
      comes back as soon as the cell's is cut or under the fade (data-sg-more), not only once the cell is gone */
  clear?: number;
}) {
  const [activeState, setActive] = useState<Cell | null>(null);
  const active = activeState && has(activeState) ? activeState : null;
  if (activeState && !active) setActive(null);   /* a cell the data no longer has is let go */
  const [kbd, setKbd] = useState(false);
  /* each handled key, so a key that lands on the same cell (at an edge) still brings it back into view, and the
     announcement it makes (only keys speak; a data change does not) */
  const [nav, setNav] = useState<{ n: number; say: string }>({ n: 0, say: '' });
  const plot = useRef<HTMLDivElement>(null), frame = useRef<HTMLDivElement>(null), tip = useRef<HTMLDivElement>(null);
  /* the details are a tap's: no hover to keep, or to put away with Escape (data-sg-touch) */
  const [touch, setTouch] = useState(false);
  /* a cell whose hover details Escape put away: they stay away until the pointer moves to another cell or leaves */
  const dismissed = useRef<Cell | null>(null);
  /* the pointer type of the gesture now under way, from its pointerdown until its click or pointercancel: WebKit
     sends a tap's click as a "mouse" PointerEvent after a "touch" pointerdown */
  const downType = useRef('');
  /* a key the plot handled since it took the focus: the plot's ring shows as :focus-visible would in Chromium and
     WebKit, which Firefox keeps off after a click however the keys are then used */
  const [keyed, setKeyed] = useState(false);

  const rtl = () => { const el = plot.current; return !!el && (getComputedStyle(el).direction || el.closest('[dir]')?.getAttribute('dir')) === 'rtl'; };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let k = e.key;
    if (rtl()) k = k === 'ArrowLeft' ? 'ArrowRight' : k === 'ArrowRight' ? 'ArrowLeft' : k;
    const a = active, n = k === 'Escape' && a ? null : move(k, a, { mod: e.ctrlKey || e.metaKey, shift: e.shiftKey });
    if (n === undefined) return;
    e.preventDefault();
    setKeyed(true);
    /* Escape on hover details keeps them away from the cell under the pointer, as it does with the focus elsewhere */
    dismissed.current = n === null && !kbd ? a : null;
    setKbd(true);
    setTouch(false);
    setActive(n);
    /* the same words twice in a row (a key at an edge, two cells that read alike) end in a no-break space the second
       time, so the live region still speaks */
    const say = n ? words(n) : '';
    setNav((o) => ({ n: o.n + 1, say: say && say === o.say ? `${say}\u00a0` : say }));
  };
  const same = (x: Cell | null, z: Cell | null) => !!x && !!z && x.r === z.r && x.c === z.c;
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => { downType.current = e.pointerType; };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    setTouch(false);
    const c = at(e);
    if (dismissed.current) { if (same(c, dismissed.current)) return; dismissed.current = null; }
    setKbd(false);
    setActive((a) => (same(c, a) ? a : c));
  };
  /* the hover details stay while the pointer crosses to them and rests on them (WCAG 1.4.13), and go when it leaves both */
  const isNode = (to: EventTarget | null): to is Node => !!to && typeof (to as Node).nodeType === 'number';
  const intoTip = (to: EventTarget | null) => isNode(to) && !!tip.current?.contains(to);
  const intoPlot = (to: EventTarget | null) => isNode(to) && !!plot.current?.contains(to);
  const onPointerLeave = (e: ReactPointerEvent<HTMLElement>, into: (t: EventTarget | null) => boolean) => {
    if (e.pointerType === 'touch' || kbd || into(e.relatedTarget)) return;
    dismissed.current = null;
    setActive(null);
  };
  /* a tap shows a cell's details (a second tap on it hides them); it never stops the matrix from panning. The
     gesture's pointerdown says what made the click; the click's own type only where none came */
  const onClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    const type = downType.current || (e.nativeEvent as PointerEvent).pointerType;
    downType.current = '';
    if (type !== 'touch') return;
    const c = at(e);
    setKbd(false);
    setTouch(true);
    setActive((a) => (same(c, a) ? null : c));
  };
  /* Escape puts hover details away wherever the focus is (WCAG 1.4.13); on the plot its own key handler does it */
  const hoverOpen = !!active && !kbd && !touch;
  useIsoLayoutEffect(() => {
    if (!hoverOpen) return;
    return onHoverEscape(plot.current, () => { dismissed.current = active; setActive(null); });
  }, [hoverOpen, active?.r, active?.c]);   // eslint-disable-line react-hooks/exhaustive-deps

  /* the active cell in view (clear of the sticky row names), and the tooltip beside it, inside the chart. When the
     cell is scrolled out of the plot's view by hand, the tooltip hides and the plot's own focus ring comes back
     (data-out), so focus never goes unseen */
  const place = (reveal: boolean) => {
    const el = plot.current, box = frame.current, t = tip.current;
    if (!active) el?.removeAttribute('data-out');
    if (!el || !box || !active) return;
    const cell = el.querySelector<HTMLElement>(`[data-r="${active.r}"][data-c="${active.c}"]`);
    if (!cell) return;
    const corner = el.querySelector<HTMLElement>('.sg-heatmap__corner');
    /* how large the chart is drawn (a CSS transform around it): what is measured is in the window's px, what is set and
       what `clear`, the ring and the fade are in is in the chart's own */
    const drawn = (rect: number, own: number) => { const k = rect / own; return Number.isFinite(k) && Math.abs(k - 1) > 0.01 ? k : 1; };
    const br = box.getBoundingClientRect(), kx = drawn(br.width, box.offsetWidth), ky = drawn(br.height, box.offsetHeight);
    const isRtl = rtl(), lw = corner ? corner.getBoundingClientRect().width : 0;
    const view = () => { const pr = el.getBoundingClientRect(); return { left: pr.left + (isRtl ? 0 : lw), right: pr.right - (isRtl ? lw : 0) }; };
    if (reveal) {
      const v = view(), cr = cell.getBoundingClientRect();
      if (cr.right + clear * kx > v.right) el.scrollLeft += (cr.right - v.right) / kx + clear;
      else if (cr.left - clear * kx < v.left) el.scrollLeft -= (v.left - cr.left) / kx + clear;
      cell.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    const v = view(), cr = cell.getBoundingClientRect();
    const out = cr.right - 1 <= v.left || cr.left + 1 >= v.right;
    const f = el.hasAttribute('data-sg-more') ? 16 * kx : 0, ring = 3 * kx;
    el.toggleAttribute('data-out', out || (clear > 0 && (cr.left - ring < v.left + (isRtl ? 0 : f) - 0.5 || cr.right + ring > v.right - (isRtl ? f : 0) + 0.5)));
    if (!t) return;
    t.toggleAttribute('data-sg-touch', touch);
    t.hidden = out;
    if (out) return;
    t.style.left = '0px';   /* its own width, not one squeezed by an earlier place near the far edge */
    /* rounded up: 0.2 px short at the far edge, its words would wrap, and its new size be placed again */
    const w = Math.ceil(t.getBoundingClientRect().width / kx - 0.01), h = t.offsetHeight;
    const fr = box.getBoundingClientRect();   /* again: bringing the cell into view may have scrolled what is around the chart */
    const x = Math.min(Math.max((cr.left + cr.width / 2 - fr.left) / kx - w / 2, 0), Math.max(0, fr.width / kx - w));
    /* above the cell where the chart and the window leave room, else below it */
    const below = (cr.top - fr.top) / ky < h + 8 || cr.top < (h + 8) * ky;
    t.style.left = `${x}px`;
    t.style.top = `${((below ? cr.bottom : cr.top) - fr.top) / ky}px`;
    t.style.transform = below ? 'translateY(6px)' : 'translateY(calc(-100% - 6px))';
    t.setAttribute('data-side', below ? 'below' : 'above');
  };
  /* only a key brings its cell into view: data or a format that changes meanwhile must not undo a scroll by hand */
  const shown = useRef('');
  useIsoLayoutEffect(() => {
    const now = active ? `${active.r},${active.c},${kbd},${nav.n}` : '';
    place(kbd && shown.current !== now);
    shown.current = now;
  }, [active?.r, active?.c, kbd, touch, nav.n, model]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* the plot or the tooltip resized (a narrower chart, longer words): the cell may have moved */
  useEffect(() => {
    const el = plot.current, t = tip.current;
    if (!active || !el || typeof ResizeObserver === 'undefined') return;
    /* only a size that changed since it was observed counts (the first report may only say the size each already
       had, or may already carry a resize made before it came); only the plot's own resize brings a key's cell back
       into view (the tooltip's size changes as it is placed, and must not undo a scroll by hand) */
    const sizes = new Map<Element, string>();
    const size = (e: Element) => { const r = e.getBoundingClientRect(); const u = e === el ? 64 : 1; return `${Math.round(r.width * u)}x${Math.round(r.height * u)}`; };   /* a calendar's days change size at a fraction of a px */
    sizes.set(el, size(el));
    if (t) sizes.set(t, size(t));
    const ro = new ResizeObserver((es) => {
      const moved = es.filter((e) => { const now = size(e.target); if (sizes.get(e.target) === now) return false; sizes.set(e.target, now); return true; });
      if (moved.length) place(kbd && moved.some((e) => e.target === el));
    });
    ro.observe(el);
    if (t) ro.observe(t);
    return () => ro.disconnect();
  }, [active?.r, active?.c, kbd, touch]);   // eslint-disable-line react-hooks/exhaustive-deps

  return {
    active, kbd, keyed, say: kbd && active ? nav.say : '', plot, frame, tip,
    plotEvents: {
      onKeyDown, onPointerDown, onPointerCancel: () => { downType.current = ''; }, onPointerMove, onPointerLeave: (e: ReactPointerEvent<HTMLElement>) => onPointerLeave(e, intoTip), onClick,
      onBlur: () => { setActive(null); setKeyed(false); }, onScroll: () => place(false),
    },
    tipLeave: (e: ReactPointerEvent<HTMLElement>) => onPointerLeave(e, intoPlot),
  };
}
