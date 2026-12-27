/* TransitionGraph (#546): a small directed graph whose edges are counted transitions (which step followed which, how
   often, and where the observed flow left the expected one). Two to about ten nodes; the contract is in the issue.

   Layout (pure, deterministic): ranks by breadth-first distance from the first node over every valid non-self edge;
   declaration order within a rank, each node placed under its parents in the rank above where there is room. Edges to
   the next rank are straight; back edges, edges within a rank and both edges of an opposed pair are quadratic curves,
   each bending to its own left; an edge across two or more ranks that would cross a node leaves and arrives square to
   the nodes' sides and arcs round them. An edge's bend grows in steps until its curve passes no other node and its
   value pill meets no node, arrowhead or earlier pill; when one cannot, the ranks and then the nodes are spread further
   apart and the layout runs again. Self edges are written in their node as a count.

   Size: the drawing scales with its width, never above 1 and never below 0.75, by one length unit (--_u) set from the
   width of the scroller around it (a container query unit), so the SVG, the node buttons and their text scale together
   and the server draws the final geometry up to the text's measurement. Below 0.75 the plot scrolls sideways.

   Text is measured per character on the server and in the first client render, then with a canvas in each text role's
   own font (once the fonts are known, and again when one finishes loading): one correction at most per font load. */
import { forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { dirOf, place, pushLayer } from '@satin-glass/core';
import { cx, useControllable, useIsoLayoutEffect, useLatest, useStableId } from './utils';
import { fallbackLang, isSupplied, useLocaleOf, useMessages } from './messages';
import { defaultFmt, nf } from './chart-format';
import { Portal } from './foundation';
import type { ChartSeries } from './charts';
import { estimate, finite, layoutGraph, PILL_H, r1, readGraph, SIZES, type LNode, type Measure, type Role, type TransitionEdge, type TransitionNode } from './transitiongraph-layout';

export type { TransitionEdge, TransitionNode } from './transitiongraph-layout';

export type TransitionGraphProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the nodes, in order: the first starts the ranks, and a rank keeps their order in the reading direction */
  nodes: TransitionNode[];
  /** the edges, in order: each node's edges out, in this order, rank the nodes they reach. An edge naming a node that
      is not there, or repeating a pair, is not drawn (it stays in the edges' table, marked) */
  edges: TransitionEdge[];
  /** what the nodes' `kind`s are: each `key` with its `label` (legend, descriptions, table) and `color` (default: the
      chart palette in order). Left out: neutral nodes */
  kinds?: ChartSeries[];
  /** the legend of kinds above the plot when two or more are in use (default true): a list to read, not buttons, since
      hiding a kind would move the graph under the reader's eye */
  legend?: boolean;
  /** writes the values drawn on the edges (default: the locale's numbers, compact from 10,000); also those in the
      edges' table and the tooltip, which are otherwise written in full */
  format?: (v: number) => string;
  /** the heading of the values' column in the edges' table (default "Value"): the app's unit, such as "Requests" */
  valueLabel?: string;
  /** the nodes become toggle buttons: a press, Enter or Space chooses one and highlights its edges; a press on the
      chosen node, or Escape, lets it go (default false: the plot is one image, its nodes read with the arrow keys) */
  selectable?: boolean;
  /** the chosen node's id (controlled; `null` for none; an id the graph does not have reads as none) */
  selected?: string | null;
  /** the node chosen at first (uncontrolled) */
  defaultSelected?: string | null;
  /** a node was chosen, or the choice let go (`null, null`) */
  onSelectedChange?: (id: string | null, node: TransitionNode | null) => void;
  locale?: string;
  'aria-label': string;
  /** a note under the graph (source, units), its figcaption */
  caption?: ReactNode;
  className?: string; style?: CSSProperties;
};


/* ---- the component */
const NO_KINDS: ChartSeries[] = [];
/** the significant digits of a number's shortest exact writing (JavaScript's own): 1e-7 needs 1, 9007199254740991 needs
    16, 0.1 needs 1, not 17 */
const digitsOf = (v: number) => Math.min(21, Math.max(1, Math.abs(v).toString().replace(/e.*$/, '').replace('.', '').replace(/^0+/, '').replace(/0+$/, '').length));
const canvases = new WeakMap<Document, CanvasRenderingContext2D | null>();
function canvasOf(doc: Document) {
  let c = canvases.get(doc);
  if (c === undefined) { c = doc.defaultView && 'CanvasRenderingContext2D' in doc.defaultView ? doc.createElement('canvas').getContext('2d') : null; canvases.set(doc, c); }
  return c;
}
type Fonts = Record<Role, string>;
const ROLE_SEL: Record<Role, string> = { label: '.sg-transitiongraph__label', desc: '.sg-transitiongraph__desc', self: '.sg-transitiongraph__self', pill: '.sg-transitiongraph__value' };

export const TransitionGraph = /* @__PURE__ */ forwardRef<HTMLElement, TransitionGraphProps>(function TransitionGraph({
  nodes, edges, kinds: kindsIn = NO_KINDS, legend = true, format, valueLabel, selectable = false, selected, defaultSelected = null,
  onSelectedChange, locale: localeProp, 'aria-label': label, caption, className, style, ...rest
}, ref) {
  const locale = useLocaleOf(localeProp), words = useMessages(locale), W = words.transitionGraph;
  const fmt = useMemo(() => format ?? defaultFmt(locale), [format, locale]);
  /* the tables give a value in full (the drawing's may be compact) */
  const exact = useMemo(() => format ?? ((v: number) => nf(locale, { maximumSignificantDigits: digitsOf(v) }).format(v)), [format, locale]);
  const plotRef = useRef<HTMLDivElement>(null);
  const g = useMemo(() => readGraph(nodes, edges, kindsIn), [nodes, edges, kindsIn]);

  /* a problem with the data, said once per graph in the browser's console (never from the server) */
  const warned = useRef<Set<string> | null>(null);
  useEffect(() => {
    const w = (warned.current ??= new Set());
    for (const m of g.problems) if (!w.has(m)) { w.add(m); console.warn(`@satin-glass/react TransitionGraph: ${m}`); }
  }, [g]);

  /* once the plot is there: each text role's font, and the direction (an explicit dir wins); again when a font loads,
     and when a role first appears (a description, a value, a self count added after mount) */
  const roles = `${g.ns.some((m) => m.description) ? 'd' : ''}${g.es.some((e) => finite(e.value) && fmt(e.value) !== '') ? 'p' : ''}${g.self.size ? 's' : ''}`;
  const [fonts, setFonts] = useState<Fonts | null>(null);
  const [rtl, setRtl] = useState(false);
  useIsoLayoutEffect(() => {
    const el = plotRef.current;
    if (!el) return;
    const read = () => {
      const base = getComputedStyle(el.querySelector('.sg-transitiongraph__node') ?? el);
      const f = {} as Fonts;
      for (const r of Object.keys(SIZES) as Role[]) {
        const probe = el.querySelector(ROLE_SEL[r]), cs = probe ? getComputedStyle(probe) : base;
        f[r] = `${cs.fontWeight} ${SIZES[r]}px ${cs.fontFamily}`;
      }
      setFonts((o) => (o && (Object.keys(f) as Role[]).every((r) => o[r] === f[r]) ? o : f));
      const dirAttr = el.closest('[dir]')?.getAttribute('dir');
      setRtl((dirAttr === 'rtl' || dirAttr === 'ltr' ? dirAttr : getComputedStyle(el).direction) === 'rtl');   /* ("auto" is for the browser to say) */
    };
    read();
    const doc = el.ownerDocument;
    let live = true;
    /* a font that finished loading may change a width whatever its name: measured again */
    const again = () => { if (live) { read(); setFonts((o) => (o ? { ...o } : o)); } };
    doc.fonts?.ready.then(again);
    doc.fonts?.addEventListener?.('loadingdone', again);
    return () => { live = false; doc.fonts?.removeEventListener?.('loadingdone', again); };
  }, [g.ns.length === 0, roles]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* more of the plot past the inline end: the scroller's mark for that edge's fade (data.css), as DataTable sets it.
     The scroll range is read when the scroller or the plot changes size (first when the observer reports them, so a
     mount forces no layout); a scroll reads only scrollLeft. Right to left it is 0 at the start and negative towards
     the end */
  useEffect(() => {
    const plot = plotRef.current, b = plot?.parentElement;
    if (!plot || !b || typeof ResizeObserver === 'undefined') return;
    let range = 0, x = NaN;
    const mark = () => {
      /* a negative one asks the direction (a style read, no layout): left to right it is Safari's bounce past the start */
      const sl = b.scrollLeft, nx = sl >= 0 ? sl : getComputedStyle(b).direction === 'rtl' ? -sl : 0;
      if (nx === x) return;
      x = nx; b.toggleAttribute('data-sg-more-end', x < range - 0.5);
    };
    const size = () => { range = b.scrollWidth - b.clientWidth; x = NaN; mark(); };
    const ro = new ResizeObserver(size);
    ro.observe(b); ro.observe(plot);
    b.addEventListener('scroll', mark, { passive: true });
    return () => { ro.disconnect(); b.removeEventListener('scroll', mark); };
  }, [g.ns.length === 0]);   // eslint-disable-line react-hooks/exhaustive-deps
  const measure = useMemo<Measure>(() => {
    const doc = plotRef.current?.ownerDocument, c = fonts && doc ? canvasOf(doc) : null;
    if (!c || !fonts) return estimate;
    /* the values' figures are tabular: any digit measures as 0 */
    return (t, role) => { c.font = fonts[role]; return c.measureText(role === 'pill' || role === 'self' ? t.replace(/\d/g, '0') : t).width; };
  }, [fonts]);
  const L = useMemo(() => layoutGraph(g, fmt, measure, rtl), [g, fmt, measure, rtl]);
  const order = useMemo(() => L.ranks.flat(), [L]);
  const idBase = useStableId('sg-tg');
  const nodeId = (id: string) => `${idBase}-n${order.indexOf(id)}`;
  /* found in the plot's own root, so a graph inside a shadow root finds its nodes too */
  const rootOf = () => plotRef.current?.getRootNode() as Document | ShadowRoot | undefined;
  const byDomId = (id: string) => rootOf()?.getElementById?.(id) ?? null;
  const nodeEl = (id: string) => byDomId(nodeId(id));

  /* ---- the choice (selectable) */
  const [chosen, setChosen] = useControllable<string | null>(selected, defaultSelected, undefined);
  const chosenNow = selectable && chosen !== null && L.byId.has(chosen) ? chosen : null;
  const choose = (id: string | null) => {
    if (id === chosenNow) return;
    setChosen(id);
    onSelectedChange?.(id, id === null ? null : L.byId.get(id)?.node ?? null);
  };
  /* the roving stop: the node last focused, else the chosen one, else the first in reading order */
  const [stop, setStop] = useState<string | null>(null);
  const tabStop = stop !== null && L.byId.has(stop) ? stop : chosenNow ?? order[0] ?? null;
  /* a focused node taken out of the graph passes the focus to the nearest node left, in reading order */
  const focused = useRef<string | null>(null), lastOrder = useRef<string[]>(order);
  useIsoLayoutEffect(() => {
    const was = lastOrder.current;
    lastOrder.current = order;
    const f = focused.current;
    if (!selectable || f === null || L.byId.has(f)) return;
    focused.current = null;
    const root = rootOf(), doc = plotRef.current?.ownerDocument;
    const held = root?.activeElement ?? null;
    if (held && held !== doc?.body) return;
    /* the nearest survivor either side of where it stood, the later on a tie */
    const i = was.indexOf(f);
    let next: string | undefined;
    for (let d = 1; d < was.length && next === undefined; d++) {
      if (i + d < was.length && L.byId.has(was[i + d])) next = was[i + d];
      else if (i - d >= 0 && L.byId.has(was[i - d])) next = was[i - d];
    }
    if (next !== undefined) { setStop(next); nodeEl(next)?.focus(); }
  }, [L]);

  /* ---- reading with the arrow keys (not selectable): the active node, drawn with the focus ring and announced */
  const [act, setAct] = useState<string | null>(null);
  const actNow = !selectable && act !== null && L.byId.has(act) ? act : null;
  const [say, setSay] = useState('');

  /* where a key goes from a node: Right/Left in reading order, Down/Up to the nearest node of the next or previous
     rank (ties: the earlier), Home/End; at an end it stays */
  const step = (id: string, key: string): string | undefined => {
    const k = order.indexOf(id), n = L.byId.get(id)!;
    const fwd = rtl ? 'ArrowLeft' : 'ArrowRight', back = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (key === fwd) return order[Math.min(order.length - 1, k + 1)];
    if (key === back) return order[Math.max(0, k - 1)];
    if (key === 'Home') return order[0];
    if (key === 'End') return order[order.length - 1];
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      const row = L.ranks[n.rank + (key === 'ArrowDown' ? 1 : -1)];
      return row?.length ? row.reduce((b, c) => (Math.abs(L.byId.get(c)!.x - n.x) < Math.abs(L.byId.get(b)!.x - n.x) ? c : b)) : id;
    }
    return undefined;
  };

  /* what a node is read with: its description (unless it is in the node's name), kind and state, its self edge, its
     edges out and in */
  const nameOf = (id: string) => L.byId.get(id)?.node.label ?? id;
  const said = (n: LNode, named = false) => {
    const link = (e: TransitionEdge, other: string) => {
      const s = finite(e.value) ? W.link(nameOf(other), exact(e.value)) : nameOf(other);
      return e.state ? `${s}, ${W[e.state]}` : s;
    };
    const outs = L.edges.filter((le) => le.edge.from === n.id).map((le) => link(le.edge, le.edge.to));
    const ins = L.edges.filter((le) => le.edge.to === n.id).map((le) => link(le.edge, le.edge.from));
    const parts: string[] = [];
    if (n.node.description && !named) parts.push(n.node.description);
    const kind = n.node.kind !== undefined ? g.kindOf.get(n.node.kind) : undefined;
    if (kind) parts.push(kind.label);
    if (n.node.state) parts.push(W[n.node.state]);
    if (n.self) {
      const s = finite(n.self.value) ? W.self(exact(n.self.value)) : W.selfNoValue;
      parts.push(n.self.state ? `${s}, ${W[n.self.state]}` : s);
    }
    if (outs.length) parts.push(W.outgoing(outs.join(', ')));
    if (ins.length) parts.push(W.incoming(ins.join(', ')));
    if (!outs.length && !ins.length && !n.self) parts.push(W.noEdges);
    return parts.join('; ');
  };

  /* ---- the tooltip: what the drawing writes short, in full. A node's when its label or description is cut or its self
     count compact; an edge's when its value is compact. After 500 ms under the pointer, a node's at once with the
     keyboard; hidden from screen readers (the name, the description and the tables carry it all). Escape puts it away
     wherever the focus is; it goes on a scroll elsewhere and on resize, and follows its node when the plot scrolls */
  const [tip, setTip] = useState<string | null>(null);   /* 'n' + a node id, or 'e' + an edge's key (kept across updates) */
  const tipTimer = useRef(0), tipEl = useRef<HTMLDivElement>(null);
  const selfShort = (m: LNode) => !!m.self && finite(m.self.value) && m.selfText !== `↻ ${exact(m.self.value)}`;
  const tipText = (k: string | null): { head: string; more?: string } | null => {
    if (k === null) return null;
    if (k[0] === 'n') {
      const m = L.byId.get(k.slice(1));
      if (!m || !(m.cut || selfShort(m))) return null;
      return { head: m.node.label, more: [m.node.description, selfShort(m) ? `↻ ${exact(m.self!.value!)}` : ''].filter(Boolean).join(' · ') || undefined };
    }
    const le = L.edges.find((x) => x.key === k.slice(1));
    if (!le?.pill || !finite(le.edge.value) || le.pill.text === exact(le.edge.value)) return null;
    return { head: `${nameOf(le.edge.from)} → ${nameOf(le.edge.to)}: ${exact(le.edge.value)}` };
  };
  const showTip = (k: string | null) => { clearTimeout(tipTimer.current); setTip(tipText(k) ? k : null); };
  const hideTip = (soon = false) => { clearTimeout(tipTimer.current); if (soon) tipTimer.current = window.setTimeout(() => setTip(null), 120); else setTip(null); };
  useEffect(() => () => clearTimeout(tipTimer.current), []);
  const tipShown = tipText(tip), tipNow = tipShown ? tip : null;
  const tipAnchor = (k: string) => (k[0] === 'n' ? nodeEl(k.slice(1)) : byDomId(`${idBase}-e${L.edges.findIndex((x) => x.key === k.slice(1))}`));
  const placeTip = () => {
    const t = tipEl.current, a = tipNow !== null ? tipAnchor(tipNow) : null;
    if (!t || !a) return;
    const r = a.getBoundingClientRect(), sr = plotRef.current?.parentElement?.getBoundingClientRect();
    /* scrolled out of the plot's view: it goes */
    if (sr && sr.width > 0 && (r.right <= sr.left || r.left >= sr.right)) { hideTip(); return; }
    const p = place({ width: t.offsetWidth, height: t.offsetHeight }, r, 'top', 6, 8, dirOf(a as HTMLElement));
    t.style.left = `${p.x + scrollX}px`; t.style.top = `${p.y + scrollY}px`; t.dataset.side = p.side;
  };
  /* the active node (reading) scrolls into view whole, its ring included (scroll-margin), before its tooltip is placed */
  useIsoLayoutEffect(() => { if (actNow !== null) nodeEl(actNow)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [actNow]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* the node read, scrolled out of the plot's view by hand: the reading stops, and the plot's own ring comes back, as in
     the other charts (focus never goes unseen) */
  const seen = useRef<string | null>(null);   /* the node that has been in sight since it was picked: a smooth scroll takes a while to reach it */
  useIsoLayoutEffect(() => { seen.current = null; }, [actNow]);
  const nodeLatest = useLatest(nodeEl);
  useEffect(() => {
    const sc = plotRef.current?.parentElement;
    if (actNow === null || !sc) return;
    const check = () => {
      const a = nodeLatest.current(actNow), sr = sc.getBoundingClientRect();
      if (!a || !sr.width) return;
      const r = a.getBoundingClientRect();
      if (r.right <= sr.left + 4 || r.left >= sr.right - 4) { if (seen.current === actNow) { setAct(null); hideTip(); } } else seen.current = actNow;
    };
    check();
    sc.addEventListener('scroll', check, { passive: true });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    ro?.observe(sc);
    return () => { sc.removeEventListener('scroll', check); ro?.disconnect(); };
  }, [actNow, L]);   // eslint-disable-line react-hooks/exhaustive-deps
  useIsoLayoutEffect(placeTip);
  /* the listeners below place it with this render's layout, whatever has changed since they were added */
  const placeLatest = useLatest(placeTip);
  useEffect(() => {
    if (tipNow === null) return;
    const pop = pushLayer(() => hideTip(), false, tipEl.current);
    /* the plot's own scroll is heard on the scroller (it does not leave a shadow root): the tooltip follows */
    const scroller = plotRef.current?.parentElement;
    const follow = () => placeLatest.current();
    const off = (e: Event) => { if (e.target !== scroller) hideTip(); };
    const gone = () => hideTip();
    addEventListener('scroll', off, true); addEventListener('resize', gone); scroller?.addEventListener('scroll', follow);
    return () => { pop(); removeEventListener('scroll', off, true); removeEventListener('resize', gone); scroller?.removeEventListener('scroll', follow); };
  }, [tipNow]);   // eslint-disable-line react-hooks/exhaustive-deps


  const onPlotKey = (ev: KeyboardEvent<HTMLDivElement>) => {
    if (selectable || !order.length) return;
    let next: string | undefined;
    if (ev.key === 'Escape') {
      if (actNow === null) return;
      /* handled here: not also the dialog's around it (the overlays' Escape listens on the document) */
      ev.preventDefault(); ev.stopPropagation(); setAct(null); setSay(''); hideTip();
      return;
    }
    if (actNow === null) {
      const fwd = rtl ? 'ArrowLeft' : 'ArrowRight';
      if (ev.key === fwd || ev.key === 'ArrowDown' || ev.key === 'Home') next = order[0];
      else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight' || ev.key === 'ArrowUp' || ev.key === 'End') next = order[order.length - 1];
    } else next = step(actNow, ev.key);
    if (next === undefined) return;
    ev.preventDefault();
    setAct(next);
    showTip(`n${next}`);
    /* the same words twice in a row (a key at an end) end in a no-break space the second time, so they are spoken */
    const s = W.read(nameOf(next), said(L.byId.get(next)!));
    setSay((o) => (o === s ? `${s} ` : s));
  };
  const onNodeKey = (ev: KeyboardEvent<HTMLButtonElement>, id: string) => {
    if (ev.key === 'Escape') {
      /* only a choice the reader can change; otherwise Escape is left to whatever is around (a dialog) */
      if (chosenNow === null || (selected !== undefined && !onSelectedChange)) return;
      ev.preventDefault(); ev.stopPropagation(); choose(null);
      return;
    }
    const next = step(id, ev.key);
    if (next === undefined) return;
    ev.preventDefault();
    setStop(next); nodeEl(next)?.focus();
  };
  const onNodeFocus = (ev: FocusEvent<HTMLButtonElement>, id: string) => {
    focused.current = id; setStop(id);
    if (ev.currentTarget.matches(':focus-visible')) showTip(`n${id}`); else if (tipNow !== null && tipNow !== `n${id}`) hideTip();
  };
  const onNodeBlur = (ev: FocusEvent<HTMLButtonElement>) => {
    const next = ev.relatedTarget as Node | null;
    /* leaving the graph: the stop goes back to rest (the chosen node, else the first), so a choice made from outside
       is where Tab comes back in */
    if (!next || !plotRef.current?.contains(next)) { focused.current = null; setStop(null); }
    hideTip();
  };
  const onOver = (k: string, touch: boolean) => {
    if (touch) return;
    if (tipNow === k) { clearTimeout(tipTimer.current); return; }
    if (!tipText(k)) { if (tipNow !== null) hideTip(true); return; }
    clearTimeout(tipTimer.current);
    if (tipNow !== null) showTip(k); else tipTimer.current = window.setTimeout(() => showTip(k), 500);
  };
  /* the pointer left a node or a pill: its tooltip goes after the grace, unless the keyboard holds that node */
  const onOut = () => { clearTimeout(tipTimer.current); if (tipNow !== null && `n${focused.current}` !== tipNow && `n${actNow}` !== tipNow) hideTip(true); };

  /* ---- the drawing's marks */
  const incident = (e: TransitionEdge) => chosenNow !== null && (e.from === chosenNow || e.to === chosenNow);
  const linked = useMemo(() => {
    const s = new Set<string>();
    if (chosenNow !== null) for (const le of L.edges) if (le.edge.from === chosenNow || le.edge.to === chosenNow) { s.add(le.edge.from); s.add(le.edge.to); }
    return s;
  }, [L, chosenNow]);
  const present = useMemo(() => g.kinds.filter((k) => g.ns.some((n) => n.kind === k.key)), [g]);
  const empty = g.ns.length === 0;
  const named = empty ? words.chartEmpty(label) : label;
  const hintId = `${idBase}-hint`;
  /* a built-in word's language where it falls back to English (none where it is in the locale's or the theme's own) */
  const fb = (key: keyof typeof W) => fallbackLang(locale, isSupplied(W, key));

  /* the tables, on the data and the words only */
  const tables = useMemo(() => {
    const valueText = (e: TransitionEdge) => (finite(e.value) ? exact(e.value) : '');
    const word = (k: 'unused' | 'unexpected' | 'notDrawn') => <span lang={fb(k)}>{W[k]}</span>;
    const stateOf = (state: 'unused' | 'unexpected' | undefined, drawn: boolean) => <>{state && word(state)}{state && !drawn && ', '}{!drawn && word('notDrawn')}</>;
    return (
      <div className="sg-visually-hidden">
        <table>
          <caption>{label}</caption>
          <thead><tr><th scope="col" lang={fb('from')}>{W.from}</th><th scope="col" lang={fb('to')}>{W.to}</th><th scope="col" lang={valueLabel === undefined ? fb('value') : undefined}>{valueLabel ?? W.value}</th><th scope="col" lang={fb('state')}>{W.state}</th></tr></thead>
          <tbody>{g.rows.map(({ edge: e, drawn }, i) => (
            <tr key={i}><th scope="row">{nameOf(e.from)}</th><td>{nameOf(e.to)}</td><td>{valueText(e)}</td><td>{stateOf(e.state, drawn)}</td></tr>
          ))}</tbody>
        </table>
        <table>
          <caption>{W.nodes(label)}</caption>
          <thead><tr>{(['node', 'description', 'kind', 'state'] as const).map((k) => <th key={k} scope="col" lang={fb(k)}>{W[k]}</th>)}</tr></thead>
          <tbody>{g.ns.map((n) => (
            <tr key={n.id}><th scope="row">{n.label}</th><td>{n.description ?? ''}</td><td>{n.kind !== undefined ? g.kindOf.get(n.kind)?.label ?? '' : ''}</td><td>{n.state ? word(n.state) : ''}</td></tr>
          ))}</tbody>
        </table>
      </div>
    );
  }, [g, label, valueLabel, W, exact, L, locale]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <figure ref={ref} {...rest} className={cx('sg-chart sg-transitiongraph', className)} style={style} aria-label={named}
      data-chosen={chosenNow !== null ? '' : undefined}>
      {legend && present.length > 1 && (
        <ul className="sg-chart__legend sg-transitiongraph__legend" aria-label={words.chartSeries(label)}>
          {present.map((k) => (
            <li key={k.key} className="sg-chart__key sg-transitiongraph__key"><span className="sg-chart__swatch" style={{ background: k.color }} aria-hidden="true" />{k.label}</li>
          ))}
        </ul>
      )}
      {empty ? <div className="sg-transitiongraph__empty" lang={fb('noData')}>{W.noData}</div> : (
        <div className="sg-transitiongraph__scroller" style={{ '--_w': L.W, '--_h': L.H } as CSSProperties}>
          <div ref={plotRef} className="sg-transitiongraph__plot" role={selectable ? 'group' : 'img'} aria-label={label}
            tabIndex={selectable ? undefined : 0} aria-describedby={selectable ? undefined : hintId}
            onKeyDown={onPlotKey} onBlur={selectable ? undefined : () => { setAct(null); hideTip(); }}>
            <svg className="sg-transitiongraph__svg" viewBox={`0 0 ${L.W} ${L.H}`} aria-hidden="true" focusable="false">
              {L.edges.map((le) => {
                const inc = incident(le.edge), muted = chosenNow !== null && !inc;
                return (
                  <g key={le.key} className={cx('sg-transitiongraph__edge', le.edge.state && `is-${le.edge.state}`, inc && 'is-incident', muted && 'is-muted')}>
                    <path className="sg-transitiongraph__line" d={le.d} />
                    <path className="sg-transitiongraph__arrow" d={`M${le.arrow.map((p) => `${r1(p.x)} ${r1(p.y)}`).join('L')}Z`} />
                  </g>
                );
              })}
              {L.edges.map((le, i) => le.pill && (
                <g key={le.key} id={`${idBase}-e${i}`} className={cx('sg-transitiongraph__pill', le.edge.state && `is-${le.edge.state}`, incident(le.edge) && 'is-incident')}
                  onPointerOver={(ev) => onOver(`e${le.key}`, ev.pointerType === 'touch')} onPointerLeave={onOut}>
                  <rect x={r1(le.pill.x0)} y={r1(le.pill.y0)} width={r1(le.pill.x1 - le.pill.x0)} height={PILL_H} rx={PILL_H / 2} />
                  <text className="sg-transitiongraph__value" x={r1(le.pill.cx)} y={r1(le.pill.cy)} dy="0.35em" textAnchor="middle">{le.pill.text}</text>
                </g>
              ))}
            </svg>
            {L.nodes.map((n) => {
              const Tag = (selectable ? 'button' : 'span') as 'button';
              const muted = chosenNow !== null && !linked.has(n.id);
              const kind = n.marked ? g.kindOf.get(n.node.kind!) : undefined;
              return (
                <Tag key={n.id} id={nodeId(n.id)} type={selectable ? 'button' : undefined}
                  className={cx('sg-button sg-button--neutral sg-transitiongraph__node', n.node.state && `is-${n.node.state}`, muted && 'is-muted', actNow === n.id && 'is-active')}
                  style={{ '--_x': n.x - n.w / 2, '--_y': n.y - n.h / 2, '--_nw': n.w, '--_nh': n.h } as CSSProperties}
                  onPointerOver={(ev) => onOver(`n${n.id}`, ev.pointerType === 'touch')} onPointerLeave={onOut}
                  {...(selectable ? {
                    'aria-pressed': chosenNow === n.id, tabIndex: tabStop === n.id ? 0 : -1, 'aria-labelledby': [`${nodeId(n.id)}-l`, n.self && finite(n.self.value) && `${nodeId(n.id)}-s`, n.node.description && `${nodeId(n.id)}-n`].filter(Boolean).join(' '), 'aria-describedby': `${nodeId(n.id)}-d`,
                    onClick: () => choose(chosenNow === n.id ? null : n.id),
                    onKeyDown: (ev: KeyboardEvent<HTMLButtonElement>) => onNodeKey(ev, n.id),
                    onFocus: (ev: FocusEvent<HTMLButtonElement>) => onNodeFocus(ev, n.id),
                    onBlur: onNodeBlur,
                  } : { 'aria-hidden': true })}>
                  <span className="sg-transitiongraph__head">
                    {kind && <span className="sg-transitiongraph__mark" style={{ background: kind.color }} aria-hidden="true" />}
                    <span id={selectable ? `${nodeId(n.id)}-l` : undefined} className="sg-transitiongraph__label">{n.node.label}</span>
                    {/* the count is in the node's name, as the words it shows are (WCAG 2.5.3); the loop sign is not */}
                    {n.selfText && <span className={cx('sg-transitiongraph__self', n.self?.state && `is-${n.self.state}`)}><span aria-hidden="true">↻</span>{n.self && finite(n.self.value) && <> <span id={selectable ? `${nodeId(n.id)}-s` : undefined}>{fmt(n.self.value)}</span></>}</span>}
                  </span>
                  {/* a space between, so that the words the node shows read as its name does (axe, WCAG 2.5.3) */}
                  {n.node.description && ' '}
                  {n.node.description && <span id={selectable ? `${nodeId(n.id)}-n` : undefined} className="sg-transitiongraph__desc">{n.node.description}</span>}
                  {selectable && <span id={`${nodeId(n.id)}-d`} hidden>{said(n, true)}</span>}
                </Tag>
              );
            })}
          </div>
        </div>
      )}
      {caption && <figcaption className="sg-chart__caption">{caption}</figcaption>}
      {!selectable && !empty && <span id={hintId} className="sg-visually-hidden" lang={fb('hint')}>{W.hint}</span>}
      <div className="sg-visually-hidden" aria-live="polite">{say}</div>
      {tables}
      {tipShown && (
        <Portal className="sg-portal--passthrough sg-portal--anchored">
          <div ref={tipEl} className="sg-tooltip sg-transitiongraph__tip" aria-hidden="true"
            onPointerEnter={() => clearTimeout(tipTimer.current)} onPointerLeave={onOut}>
            {tipShown.head}{tipShown.more && <span className="sg-transitiongraph__tip-desc">{tipShown.more}</span>}
          </div>
        </Portal>
      )}
    </figure>
  );
});
