/* SequenceChart (#561): who sent what to whom, in what order. Lifelines are columns, each message an arrow on its own
   row between two of them: a request solid, a reply dashed. The contract is in the issue.

   Layout (pure, sequencechart-layout.ts): columns from the lifelines' heads alone, so a message streamed in never moves
   the arrows above it; rows in the given order. The heads stick to the top of the chart's scroller while the rows
   scroll under them; a chart wider than its card scrolls sideways, never scaled. Wider room spreads the columns, up to
   a limit, then centres them.

   Messages are text over the drawing (HTML, cut with an ellipsis by the browser); the drawing is one SVG of lifelines,
   dividers and arrows. Read-only (default), the plot is one image and the arrow keys read its messages; `selectable`
   makes each message a toggle button for its exchange (the messages chosen together), with one stop in the tab order.
   The heads' widths are estimated on the server and in the first client render, then measured in their font. */
import { forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { dirOf, place, pushLayer } from '@satin-glass/core';
import { cx, useControllable, useIsoLayoutEffect, useLatest, useStableId } from './utils';
import { fallbackLang, isSupplied, useLocaleOf, useMessages } from './messages';
import { Portal } from './foundation';
import { estimate, HEAD, HEAD_LEN, INSET, keyOf, layoutSequence, readSequence, ROW, TOP, type Measure, type SequenceLifeline, type SequenceMessage } from './sequencechart-layout';

export type { SequenceLifeline, SequenceMessage } from './sequencechart-layout';

export type SequenceChartProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the parties, as columns in this order (from the right in a right-to-left page) */
  lifelines: SequenceLifeline[];
  /** the messages, as rows in this order. One naming a lifeline that is not there, repeating an id or going to its
      own lifeline is not drawn (it stays in the table, marked) */
  messages: SequenceMessage[];
  /** the messages become toggle buttons: a press, Enter or Space chooses its exchange (every message sharing it); a
      press on a chosen one, or Escape, lets it go (default false: the plot is one image, read with the arrow keys) */
  selectable?: boolean;
  /** the chosen exchange (controlled; `null` for none; one the chart does not draw reads as none) */
  selected?: string | null;
  /** the exchange chosen at first (uncontrolled) */
  defaultSelected?: string | null;
  /** an exchange was chosen, with its drawn messages in order, or the choice let go (`null, []`) */
  onSelectedChange?: (exchange: string | null, messages: SequenceMessage[]) => void;
  /** past this height the rows scroll under the sticky heads (px, or any CSS length; `"100%"` keeps the chart within
      a column flex parent of a set height, such as a SplitView pane; a shorter chart keeps its own height). Default:
      no limit */
  maxHeight?: number | string;
  locale?: string;
  'aria-label': string;
  /** a note under the chart (source, what it leaves out), its figcaption */
  caption?: ReactNode;
  className?: string; style?: CSSProperties;
};

const canvases = new WeakMap<Document, CanvasRenderingContext2D | null>();
function canvasOf(doc: Document) {
  let c = canvases.get(doc);
  if (c === undefined) { c = doc.defaultView && 'CanvasRenderingContext2D' in doc.defaultView ? doc.createElement('canvas').getContext('2d') : null; canvases.set(doc, c); }
  return c;
}
const r1 = (v: number) => Math.round(v * 10) / 10;
const LABEL_PAD = 6;   /* a label's text from its sides (.sg-sequencechart__label's padding) */

export const SequenceChart = /* @__PURE__ */ forwardRef<HTMLElement, SequenceChartProps>(function SequenceChart({
  lifelines, messages, selectable = false, selected, defaultSelected = null, onSelectedChange, maxHeight,
  locale: localeProp, 'aria-label': label, caption, className, style, ...rest
}, ref) {
  const locale = useLocaleOf(localeProp), words = useMessages(locale), W = words.sequenceChart;
  const plotRef = useRef<HTMLDivElement>(null), scrollRef = useRef<HTMLDivElement>(null);
  const s = useMemo(() => readSequence(lifelines, messages), [lifelines, messages]);

  /* a problem with the data, said once per chart in the browser's console (never from the server) */
  const warned = useRef<Set<string> | null>(null);
  useEffect(() => {
    const w = (warned.current ??= new Set());
    for (const m of s.problems) if (!w.has(m)) { w.add(m); console.warn(`@satin-glass/react SequenceChart: ${m}`); }
  }, [s]);

  /* once the plot is there: the heads' font, the direction (an explicit dir wins) and the width to fill; the font again
     when one loads, the width whenever it changes */
  const [font, setFont] = useState<{ f: string } | null>(null);
  const [rtl, setRtl] = useState(false);
  const [avail, setAvail] = useState<number | undefined>(undefined);
  const empty = s.ms.length === 0;
  useIsoLayoutEffect(() => {
    const el = plotRef.current, sc = scrollRef.current;
    if (!el || !sc) return;
    const read = () => {
      const probe = el.querySelector('.sg-sequencechart__head-label'), cs = getComputedStyle(probe ?? el);
      const f = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      setFont((o) => (o?.f === f ? o : { f }));
      /* an explicit ltr or rtl wins; dir="auto", or none, is what the browser resolved */
      const dirAttr = el.closest('[dir]')?.getAttribute('dir')?.toLowerCase();
      setRtl((dirAttr === 'rtl' || dirAttr === 'ltr' ? dirAttr : getComputedStyle(el).direction) === 'rtl');
    };
    read();
    const doc = el.ownerDocument;
    let live = true;
    /* a font that finished loading may change a width whatever its name: a fresh value, so it is measured again */
    const again = () => { if (live) { read(); setFont((o) => (o ? { ...o } : o)); } };
    doc.fonts?.ready.then(again);
    doc.fonts?.addEventListener?.('loadingdone', again);
    const width = () => setAvail(sc.clientWidth || undefined);
    width();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(width);
    ro?.observe(sc);
    return () => { live = false; doc.fonts?.removeEventListener?.('loadingdone', again); ro?.disconnect(); };
  }, [empty, rest.dir]);   // eslint-disable-line react-hooks/exhaustive-deps
  const measure = useMemo<Measure>(() => {
    const doc = plotRef.current?.ownerDocument, c = font && doc ? canvasOf(doc) : null;
    if (!c || !font) return estimate;
    return (t) => { c.font = font.f; return c.measureText(t).width; };
  }, [font]);
  const L = useMemo(() => layoutSequence(s, measure, avail, rtl), [s, measure, avail, rtl]);
  /* where each label sits (centred on its arrow, inside the drawing): the lifelines and dividers break there, so a line
     never strikes a label through and whatever the chart sits on shows behind it. The width is the label as drawn
     (its text as cut, at its weight, with its padding), read once laid out; the server and the first render estimate it */
  const [drawn, setDrawn] = useState<number[] | null>(null);
  const gaps = useMemo(() => L.msgs.map((q, i) => {
    /* centred on its arrow, a label may be longer than it (its row holds nothing else): up to 8 px from the drawing's edge */
    const lo = Math.min(q.x1, q.x2) + INSET, hi = Math.max(q.x1, q.x2) - INSET, mid = (lo + hi) / 2;
    const most = Math.max(hi - lo, 2 * (Math.min(mid, L.W - mid) - 8));
    const w = Math.min(most, drawn && drawn.length === L.msgs.length ? drawn[i] : Math.ceil(estimate(q.m.label) * 12 / 13) + 2 * LABEL_PAD + 2);
    return { x: (lo + hi - w) / 2, y: TOP + q.row * ROW + 1, w, h: 16, most, mid, item: Math.max(hi - lo + 2 * INSET, w) };
  }), [L, drawn]);
  const order = useMemo(() => s.ms.map((m) => m.id), [s]);
  const index = useMemo(() => new Map(order.map((id, i) => [id, i])), [order]);
  const idBase = useStableId('sg-seq');
  const msgId = (id: string) => `${idBase}-m${index.get(id)}`;
  const rootOf = () => plotRef.current?.getRootNode() as Document | ShadowRoot | undefined;
  const msgEl = (id: string) => rootOf()?.getElementById?.(msgId(id)) ?? null;
  const nameOf = (id: string) => s.ls[s.lIndex.get(id) ?? -1]?.label ?? id;

  /* ---- the choice (selectable): an exchange */
  const [chosen, setChosen] = useControllable<string | null>(selected, defaultSelected, undefined);
  const chosenNow = selectable && chosen !== null && s.exchanges.has(chosen) ? chosen : null;
  const choose = (k: string | null) => {
    if (k === chosenNow) return;
    setChosen(k);
    /* a copy: what the app does with it leaves the chart's own list alone */
    onSelectedChange?.(k, k === null ? [] : [...(s.exchanges.get(k) ?? [])]);
  };
  /* the roving stop: the message last focused, else the first of the chosen exchange, else the first */
  const [stop, setStop] = useState<string | null>(null);
  const tabStop = stop !== null && index.has(stop) ? stop : (chosenNow !== null ? s.exchanges.get(chosenNow)![0].id : order[0]) ?? null;
  /* a focused message taken out passes the focus to the nearest one left, the later on a tie */
  const focused = useRef<string | null>(null), lastOrder = useRef<string[]>(order);
  useIsoLayoutEffect(() => {
    const was = lastOrder.current;
    lastOrder.current = order;
    const f = focused.current;
    if (!selectable || f === null || index.has(f)) return;
    focused.current = null;
    const held = rootOf()?.activeElement ?? null;
    if (held && held !== plotRef.current?.ownerDocument.body) return;
    const i = was.indexOf(f);
    let next: string | undefined;
    for (let d = 1; d < was.length && next === undefined; d++) {
      if (i + d < was.length && index.has(was[i + d])) next = was[i + d];
      else if (i - d >= 0 && index.has(was[i - d])) next = was[i - d];
    }
    /* none of the old messages left (the list replaced): the same place in the new one */
    if (next === undefined && order.length) next = order[Math.min(Math.max(i, 0), order.length - 1)];
    if (next !== undefined) { setStop(next); msgEl(next)?.focus(); }
  }, [order]);

  /* the labels' drawn widths, again whenever the drawing, its font or the chosen exchange (drawn heavier) changes */
  useIsoLayoutEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    /* as laid out (letter spacing, features, weight and padding included, cut where it is), in the chart's own px,
       whatever scale an ancestor draws it at */
    if (!el.offsetWidth) return;   // nothing laid out: the estimate stays
    const w = [...el.querySelectorAll<HTMLElement>('.sg-sequencechart__label')].map((e) => e.offsetWidth + 2);
    setDrawn((o) => (o && o.length === w.length && o.every((x, i) => x === w[i]) ? o : w));
  }, [L, font, chosenNow]);
  /* ---- reading with the arrow keys (not selectable) */
  const [act, setAct] = useState<string | null>(null);
  const actNow = !selectable && act !== null && index.has(act) ? act : null;
  const [say, setSay] = useState('');
  const step = (id: string | null, key: string): string | undefined => {
    const k = id === null ? -1 : index.get(id)!;
    if (key === 'ArrowDown') return order[id === null ? 0 : Math.min(order.length - 1, k + 1)];
    if (key === 'ArrowUp') return order[id === null ? order.length - 1 : Math.max(0, k - 1)];
    if (key === 'Home') return order[0];
    if (key === 'End') return order[order.length - 1];
    return undefined;
  };
  /* a message's route, then its type, state and place in its exchange (each place found once per data) */
  const placeIn = useMemo(() => {
    const at = new Map<SequenceMessage, number>();
    for (const ex of s.exchanges.values()) ex.forEach((m, i) => at.set(m, i));
    return at;
  }, [s]);
  const detailsOf = (m: SequenceMessage) => {
    const ex = s.exchanges.get(keyOf(m))!;
    return [m.reply ? W.reply : W.request, m.state ? W[m.state] : '', ex.length > 1 ? W.exchange((placeIn.get(m) ?? 0) + 1, ex.length) : ''].filter(Boolean).join(', ');
  };
  const routeOf = (m: SequenceMessage) => W.route(nameOf(m.from), nameOf(m.to));

  /* ---- the tooltip: a label or a head the drawing cuts, in full. After 500 ms under the pointer, at once with the
     keyboard; hidden from screen readers (the names and the table carry it). Escape puts it away; it goes on a scroll
     elsewhere and on resize, and follows its anchor when the chart scrolls */
  const [tip, setTip] = useState<string | null>(null);   /* 'm' + a message id, or 'l' + a lifeline id */
  const tipTimer = useRef(0), tipEl = useRef<HTMLDivElement>(null);
  const anchorOf = (k: string) => (k[0] === 'm' ? msgEl(k.slice(1)) : rootOf()?.getElementById?.(`${idBase}-l${s.lIndex.get(k.slice(1))}`) ?? null);
  const cutNow = (k: string) => {
    const t = anchorOf(k)?.querySelector<HTMLElement>(k[0] === 'l' ? '.sg-sequencechart__head-label' : '.sg-sequencechart__label');
    return !!t && t.scrollWidth > t.clientWidth + 1;
  };
  const tipText = (k: string | null) => {
    if (k === null) return null;
    if (k[0] === 'l') return s.ls[s.lIndex.get(k.slice(1)) ?? -1]?.label ?? null;
    const i = index.get(k.slice(1));
    return i === undefined ? null : s.ms[i].label;
  };
  const showTip = (k: string | null) => { clearTimeout(tipTimer.current); setTip(k !== null && tipText(k) !== null && cutNow(k) ? k : null); };
  const tipFrame = useRef(0);
  const hideTip = (soon = false) => { clearTimeout(tipTimer.current); cancelAnimationFrame(tipFrame.current); if (soon) tipTimer.current = window.setTimeout(() => setTip(null), 120); else setTip(null); };
  useEffect(() => () => { clearTimeout(tipTimer.current); cancelAnimationFrame(tipFrame.current); }, []);
  const tipShown = tipText(tip), tipNow = tipShown !== null ? tip : null;
  const placeTip = () => {
    const t = tipEl.current, a = tipNow !== null ? anchorOf(tipNow) : null;
    if (!t || !a) return;
    const r = (a.querySelector('.sg-sequencechart__label') ?? a).getBoundingClientRect(), sr = scrollRef.current?.getBoundingClientRect();
    /* a message's label is out of sight under the heads as well as past the scroller's edges */
    const top = sr ? (tipNow![0] === 'm' ? sr.top + HEAD : sr.top) : 0;
    if (sr && sr.width > 0 && (r.right <= sr.left || r.left >= sr.right || r.bottom <= top || r.top >= sr.bottom)) { hideTip(); return; }
    const p = place({ width: t.offsetWidth, height: t.offsetHeight }, r, 'top', 6, 8, dirOf(a as HTMLElement));
    t.style.left = `${p.x + scrollX}px`; t.style.top = `${p.y + scrollY}px`; t.dataset.side = p.side;
  };
  /* the active message (reading) comes into view, under the heads (scroll-padding), before its tooltip is placed */
  const [reads, setReads] = useState(0);
  useIsoLayoutEffect(() => { if (actNow !== null) msgEl(actNow)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [actNow, reads]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* the message read, scrolled out of sight (or under the heads): the reading stops, and the plot's ring comes back */
  const seen = useRef<string | null>(null);   /* the message that has been in sight since it was picked: a smooth scroll takes a while to reach it */
  useIsoLayoutEffect(() => { seen.current = null; }, [actNow]);
  const msgLatest = useLatest(msgEl);   /* its row is another once messages come before it */
  useEffect(() => {
    const sc = scrollRef.current;
    if (actNow === null || !sc) return;
    const check = () => {
      const a = msgLatest.current(actNow), sr = sc.getBoundingClientRect();
      if (!a || !sr.height) return;
      /* (the heads as large as the chart is drawn) */
      const r = a.getBoundingClientRect(), head = HEAD * (sc.offsetHeight ? sr.height / sc.offsetHeight : 1);
      if (r.bottom <= sr.top + head + 4 || r.top >= sr.bottom - 4 || r.right <= sr.left + 4 || r.left >= sr.right - 4) { if (seen.current === actNow) { setAct(null); hideTip(); } } else seen.current = actNow;
    };
    check();
    sc.addEventListener('scroll', check, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    ro?.observe(sc);
    return () => { sc.removeEventListener('scroll', check); ro?.disconnect(); };
  }, [actNow, index]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* the message read taken out: the reading ends (it does not come back with the message) */
  useEffect(() => { if (act !== null && actNow === null) { setAct(null); setSay(''); hideTip(); } }, [act, actNow]);   // eslint-disable-line react-hooks/exhaustive-deps
  useIsoLayoutEffect(placeTip);
  const placeLatest = useLatest(placeTip), anchorLatest = useLatest(anchorOf);
  useEffect(() => {
    if (tipNow === null) return;
    const pop = pushLayer(() => hideTip(), false, tipEl.current);
    const scroller = scrollRef.current;
    const follow = () => placeLatest.current();
    const off = (e: Event) => { if (e.target !== scroller) hideTip(); };
    const gone = () => hideTip();
    /* a press anywhere but its own anchor puts it away (a tap opened it; there is no pointer leaving) */
    const away = (e: Event) => { const a = anchorLatest.current(tipNow); if (!a || !a.contains(e.target as Node)) hideTip(); };
    addEventListener('scroll', off, true); addEventListener('resize', gone); addEventListener('pointerdown', away, true); scroller?.addEventListener('scroll', follow);
    return () => { pop(); removeEventListener('scroll', off, true); removeEventListener('resize', gone); removeEventListener('pointerdown', away, true); scroller?.removeEventListener('scroll', follow); };
  }, [tipNow]);   // eslint-disable-line react-hooks/exhaustive-deps

  const onPlotKey = (ev: KeyboardEvent<HTMLDivElement>) => {
    if (selectable || !order.length) return;
    if (ev.key === 'Escape') {
      if (actNow === null) return;
      ev.preventDefault(); ev.stopPropagation(); setAct(null); setSay(''); hideTip();
      return;
    }
    const next = step(actNow, ev.key);
    if (next === undefined) return;
    ev.preventDefault();
    setAct(next); setReads((n) => n + 1);
    const m = s.ms[index.get(next)!];
    const said = W.read(m.label, `${routeOf(m)}, ${detailsOf(m)}`);
    /* the same words twice in a row (a key at an end) end in a no-break space the second time, so they are spoken */
    setSay((o) => (o === said ? `${said}\u00a0` : said));
    cancelAnimationFrame(tipFrame.current);
    tipFrame.current = requestAnimationFrame(() => showTip(`m${next}`));
  };
  const onMsgKey = (ev: KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (ev.key === 'Escape') {
      if (chosenNow === null || (selected !== undefined && !onSelectedChange)) return;
      ev.preventDefault(); ev.stopPropagation(); choose(null); hideTip();
      return;
    }
    const next = step(id, ev.key);
    if (next === undefined) return;
    ev.preventDefault();
    setStop(next); msgEl(next)?.focus();
  };
  const onMsgFocus = (ev: FocusEvent<HTMLButtonElement>, id: string) => {
    focused.current = id; setStop(id);
    if (ev.currentTarget.matches(':focus-visible')) showTip(`m${id}`); else if (tipNow !== null && tipNow !== `m${id}`) hideTip();
  };
  const onMsgBlur = (ev: FocusEvent<HTMLButtonElement>) => {
    const next = ev.relatedTarget as Node | null;
    if (!next || !plotRef.current?.contains(next)) { focused.current = null; setStop(null); }
    hideTip();
  };
  const onTap = (k: string) => {
    const touch = tapped.current === 'touch';
    tapped.current = '';
    if (!touch) return;
    if (tipNow === k) hideTip(); else showTip(k);
  };
  const tapped = useRef<string>('');
  const onDown = (ev: PointerEvent<HTMLElement>) => { tapped.current = ev.pointerType; };
  const onOver = (k: string, touch: boolean) => {
    if (touch) return;
    if (tipNow === k) { clearTimeout(tipTimer.current); return; }
    if (!cutNow(k)) { if (tipNow !== null) hideTip(true); return; }
    clearTimeout(tipTimer.current);
    if (tipNow !== null) showTip(k); else tipTimer.current = window.setTimeout(() => showTip(k), 500);
  };
  const onOut = () => { clearTimeout(tipTimer.current); if (tipNow !== null && `m${focused.current}` !== tipNow && `m${actNow}` !== tipNow) hideTip(true); };

  const named = empty ? words.chartEmpty(label) : label;
  const hintId = `${idBase}-hint`;
  const fb = (key: keyof typeof W) => fallbackLang(locale, isSupplied(W, key));

  /* the table, on the data and the words only */
  const table = useMemo(() => {
    const word = (k: 'unrecorded' | 'notDrawn') => <span lang={fb(k)}>{W[k]}</span>;
    return (
      <div className="sg-visually-hidden">
        <table>
          <caption>{W.messages(label)}</caption>
          <thead><tr>{(['order', 'from', 'to', 'message', 'type', 'state'] as const).map((k) => <th key={k} scope="col" lang={fb(k)}>{W[k]}</th>)}</tr></thead>
          <tbody>{s.rows.map(({ message: m, drawn }, i) => (
            <tr key={i}>
              <td>{i + 1}</td><td>{nameOf(m.from)}</td><td>{nameOf(m.to)}</td><th scope="row">{m.label}</th>
              <td lang={fb(m.reply ? 'reply' : 'request')}>{m.reply ? W.reply : W.request}</td>
              <td>{m.state && word(m.state)}{m.state && !drawn && ', '}{!drawn && word('notDrawn')}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    );
  }, [s, label, W, locale]);   // eslint-disable-line react-hooks/exhaustive-deps

  const scrollStyle = maxHeight !== undefined ? { maxHeight: typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight } : undefined;
  return (
    <figure ref={ref} {...rest} className={cx('sg-chart sg-sequencechart', maxHeight !== undefined && 'sg-sequencechart--bounded', className)}
      style={{ ...scrollStyle, ...style }} aria-label={named} data-chosen={chosenNow !== null ? '' : undefined}>
      {empty ? <div className="sg-sequencechart__empty" lang={fb('noData')}>{W.noData}</div> : (
        <div ref={scrollRef} className="sg-sequencechart__scroller" style={{ '--_head': `${HEAD}px` } as CSSProperties}>
          <div ref={plotRef} className="sg-sequencechart__plot" role={selectable ? 'group' : 'img'} aria-label={label}
            tabIndex={selectable ? undefined : 0} aria-describedby={selectable ? undefined : hintId}
            style={{ '--_w': L.W, '--_body': L.body } as CSSProperties}
            onKeyDown={onPlotKey} onBlur={selectable ? undefined : () => { setAct(null); hideTip(); }}>
            <div className="sg-sequencechart__heads" aria-hidden="true">
              {L.lines.map((c, i) => (
                <span key={c.l.id} id={`${idBase}-l${i}`} className="sg-sequencechart__head" style={{ '--_x': r1(c.x), '--_cw': r1(c.w) } as CSSProperties}
                  onPointerOver={(ev) => onOver(`l${c.l.id}`, ev.pointerType === 'touch')} onPointerLeave={onOut}
                  onPointerDown={onDown} onClick={() => onTap(`l${c.l.id}`)}>
                  <span className="sg-sequencechart__head-label" dir="auto">{c.l.label}</span>
                </span>
              ))}
            </div>
            <div className="sg-sequencechart__body">
              <svg className="sg-sequencechart__svg" viewBox={`0 0 ${L.W} ${L.body}`} aria-hidden="true" focusable="false">
                <mask id={`${idBase}-gaps`} maskUnits="userSpaceOnUse" x={0} y={0} width={L.W} height={L.body}>
                  <rect x={0} y={0} width={L.W} height={L.body} fill="#fff" />
                  {gaps.map((g, i) => <rect key={i} x={r1(g.x)} y={g.y} width={r1(g.w)} height={g.h} fill="#000" />)}
                </mask>
                <g mask={`url(#${idBase}-gaps)`}>
                  {L.dividers.map((x, i) => <line key={`d${i}`} className="sg-sequencechart__divider" x1={r1(x)} x2={r1(x)} y1={0} y2={L.body} />)}
                  {L.lines.map((c) => <line key={c.l.id} className="sg-sequencechart__life" x1={r1(c.x)} x2={r1(c.x)} y1={0} y2={L.body} />)}
                </g>
                {L.msgs.map((q) => {
                  const dir = q.x2 > q.x1 ? 1 : -1, end = q.x2, tip0 = end - dir * HEAD_LEN;
                  const chosenHere = chosenNow !== null && keyOf(q.m) === chosenNow;
                  return (
                    <g key={q.m.id} className={cx('sg-sequencechart__msg', q.m.reply && 'is-reply', q.m.state && `is-${q.m.state}`, chosenHere && 'is-chosen')}>
                      <path className="sg-sequencechart__line" d={`M${r1(q.x1)} ${q.y}H${r1(tip0)}`} />
                      <path className="sg-sequencechart__arrow" d={`M${r1(tip0)} ${q.y - 3.5}L${r1(end)} ${q.y}L${r1(tip0)} ${q.y + 3.5}Z`} />
                    </g>
                  );
                })}
              </svg>
              {L.msgs.map((q, i) => {
                const Tag = (selectable ? 'button' : 'span') as 'button';
                const id = msgId(q.m.id), k = keyOf(q.m);
                const chosenHere = chosenNow !== null && k === chosenNow;
                return (
                  <Tag key={q.m.id} id={id} type={selectable ? 'button' : undefined}
                    className={cx('sg-sequencechart__item', q.m.state && `is-${q.m.state}`, chosenHere && 'is-chosen', actNow === q.m.id && 'is-active')}
                    style={{ '--_x': r1(gaps[i].mid - gaps[i].item / 2), '--_iw': r1(gaps[i].item), '--_most': r1(gaps[i].most), '--_y': TOP + q.row * ROW } as CSSProperties}
                    onPointerOver={(ev) => onOver(`m${q.m.id}`, ev.pointerType === 'touch')} onPointerLeave={onOut}
                    onPointerDown={onDown} onClick={selectable ? () => { choose(chosenHere ? null : k); onTap(`m${q.m.id}`); } : () => onTap(`m${q.m.id}`)}
                    {...(selectable ? {
                      'aria-pressed': chosenHere, tabIndex: tabStop === q.m.id ? 0 : -1,
                      'aria-labelledby': `${id}-l ${id}-r`, 'aria-describedby': `${id}-d`,
                      onKeyDown: (ev: KeyboardEvent<HTMLButtonElement>) => onMsgKey(ev, q.m.id),
                      onFocus: (ev: FocusEvent<HTMLButtonElement>) => onMsgFocus(ev, q.m.id),
                      onBlur: onMsgBlur,
                    } : { 'aria-hidden': true })}>
                    <span id={selectable ? `${id}-l` : undefined} className="sg-sequencechart__label" dir="auto">{q.m.label}</span>
                    {selectable && <span id={`${id}-r`} hidden>{routeOf(q.m)}</span>}
                    {selectable && <span id={`${id}-d`} hidden>{detailsOf(q.m)}</span>}
                  </Tag>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {caption && <figcaption className="sg-chart__caption">{caption}</figcaption>}
      {!selectable && !empty && <span id={hintId} className="sg-visually-hidden" lang={fb('hint')}>{W.hint}</span>}
      <div className="sg-visually-hidden" aria-live="polite">{say}</div>
      {table}
      {tipShown !== null && (
        <Portal className="sg-portal--passthrough sg-portal--anchored">
          <div ref={tipEl} className="sg-tooltip sg-sequencechart__tip" aria-hidden="true"
            onPointerEnter={() => clearTimeout(tipTimer.current)} onPointerLeave={onOut}>{tipShown}</div>
        </Portal>
      )}
    </figure>
  );
});

