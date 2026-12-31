/* TransitionGraph's data and layout (#546), apart from the component so that tests can lay out graphs without
   rendering them. Internal: the node and edge types are exported from the package through transitiongraph.tsx, the
   rest is not.

   Layout (pure, deterministic): ranks by breadth-first distance from the first node over every valid non-self edge;
   declaration order within a rank, each node placed under its parents in the rank above where there is room. Edges to
   the next rank are straight; back edges, edges within a rank and both edges of an opposed pair are quadratic curves,
   each bending to its own left; an edge across two or more ranks that would cross a node leaves and arrives square to
   the nodes' sides and arcs round them. An edge's bend grows in steps until its curve passes no other node and its
   value pill meets no node, arrowhead or earlier pill (then a pill on another edge's line slides along its own, off it);
   when one cannot, the ranks and then the nodes are spread further
   apart and the layout runs again. Self edges are written in their node as a count. Positions are in layout units
   (px at scale 1). */
import { COLOR } from './chart-kit';
import type { ChartSeries } from './charts';
import { inDev } from './dev-warning';

/** one node of a TransitionGraph (its `nodes`): a step, a state, a kind of request */
export type TransitionNode = {
  /** unique among the nodes: what an edge's `from` and `to` name (a later node with the same id is left out) */
  id: string;
  /** its name: drawn in the node (past about 180 px with an ellipsis, in full in a tooltip), its accessible name and
      its row in the nodes' table */
  label: string;
  /** a quieter second line under the label: also read with the node and in the nodes' table */
  description?: string;
  /** the `key` of one of the graph's `kinds`: a mark in its colour before the label, and the kind's name in the legend,
      what is read with the node and the nodes' table */
  kind?: string;
  /** 'unused': expected but never reached (a dashed outline, read as "Unused") */
  state?: 'unused';
};
/** one edge of a TransitionGraph (its `edges`): `to` followed `from` */
export type TransitionEdge = {
  /** the id of the node it leaves */
  from: string;
  /** the id of the node it reaches; the same as `from` for a node that follows itself (written as a count in the node) */
  to: string;
  /** how many times it was taken: drawn at its middle with `format` (by default compact, and in full in the
      edges' table and the tooltip). Left out (or not a finite number): no label, and an empty cell, never read as 0 */
  value?: number;
  /** 'unused': expected but never taken (dashed); 'unexpected': taken but not expected (a heavier line and an outline on
      its value, in the danger colour) */
  state?: 'unused' | 'unexpected';
};

/* ---- measurements (layout units: px at scale 1) */
export const NODE_H = 40;       /* a control's height (--sg-size-control-md) */
const NODE_H2 = 52;      /* with a description under the label */
const NODE_PAD = 12;     /* a small control's padding */
const NODE_MIN = 72, NODE_MAX = 200;
const MARK = 8, MARK_GAP = 6;   /* a kind's mark before the label */
export const SIZES = { label: 14, desc: 12, self: 13, pill: 12 } as const;
export const PILL_H = 18, PILL_PAD = 6;
const SELF_GAP = 8;      /* between a node's label and its self count */
const SELF_PAD = 6;      /* inside a self count's capsule (a self edge with a state) */
const ARROW_L = 6, ARROW_W = 3.25;
const MARGIN = 8;
const END_GAP = 9;       /* the least distance between two edge ends on one side */
const CORNER = 12;       /* --sg-radius-md: ends stay off the rounded corners */
const STEP = 12;         /* a bend's growth per try */
const TRIES = 5;   /* a bend grows at most 4 steps: past that the detour reads as a fault, and the ranks spread instead */
/* where along its edge a value pill may sit, in turn */
const SLIDES = [0.5, 0.42, 0.58, 0.34, 0.66];
/* the spacings tried in turn, [between nodes in a rank, between ranks] */
const SPACINGS: [number, number][] = [[60, 64], [60, 80], [60, 96], [60, 112], [76, 96], [76, 112], [92, 128]];

export type Role = keyof typeof SIZES;
export type Measure = (text: string, role: Role) => number;
/** near enough before fonts are measured: Latin about 0.56 em, wide characters (Hangul) about 0.95 em */
export const estimate: Measure = (t, role) => [...t].reduce((a, c) => a + (c.charCodeAt(0) > 0x1100 ? 0.95 : 0.56) * SIZES[role], 0);
export const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

type P = { x: number; y: number };
type Box = { x0: number; y0: number; x1: number; y1: number };
type Side = 'top' | 'bottom' | 'left' | 'right';
export type LNode = { id: string; node: TransitionNode; rank: number; x: number; y: number; w: number; h: number; self?: TransitionEdge; selfText?: string; marked: boolean; cut: boolean };
export type LEdge = { key: string; edge: TransitionEdge; d: string; arrow: P[]; pill: (Box & { text: string; cx: number; cy: number }) | null };
export type Layout = { W: number; H: number; nodes: LNode[]; edges: LEdge[]; byId: Map<string, LNode>; ranks: string[][]; failures: number; failedPairs: string[] };
/* keys of an ordered and of an unordered pair of ids: JSON, so that no id (whatever it holds) can make two pairs one */
const edgeKey = (from: string, to: string) => JSON.stringify([from, to]);
const pairKey = (e: TransitionEdge) => (e.from < e.to ? edgeKey(e.from, e.to) : edgeKey(e.to, e.from));

const boxOf = (n: LNode, pad = 0): Box => ({ x0: n.x - n.w / 2 - pad, y0: n.y - n.h / 2 - pad, x1: n.x + n.w / 2 + pad, y1: n.y + n.h / 2 + pad });
const hits = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const inside = (p: P, b: Box) => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;
const q = (a: P, c: P, b: P, t: number): P => ({ x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x, y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y });
export const r1 = (v: number) => Math.round(v * 10) / 10;
/** a point on a quadratic (one control point) or cubic (two) curve */
const at = (a: P, cs: P[], b: P, t: number): P => {
  if (cs.length === 1) return q(a, cs[0], b, t);
  const u = 1 - t, [c, d] = cs;
  return { x: u * u * u * a.x + 3 * u * u * t * c.x + 3 * u * t * t * d.x + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * c.y + 3 * u * t * t * d.y + t * t * t * b.y };
};

/** the graph as drawn: nodes once by id, kinds once by key (each with its colour), edges between known nodes once by
    pair (self edges apart); every input edge with whether it is drawn (the table keeps them all); and the problems
    with the data, said once in the browser's console, in development */
export type Graph = {
  ns: TransitionNode[]; es: TransitionEdge[]; self: Map<string, TransitionEdge>;
  kindOf: Map<string, { label: string; color: string }>; kinds: (ChartSeries & { color: string })[];
  rows: { edge: TransitionEdge; drawn: boolean }[]; problems: string[];
};
export function readGraph(nodes: readonly TransitionNode[], edges: readonly TransitionEdge[], kindsIn: readonly ChartSeries[] = []): Graph {
  const problems: string[] = [];
  const ns: TransitionNode[] = [], seen = new Set<string>();
  for (const n of nodes) {
    if (seen.has(n.id)) { inDev(() => problems.push(`a second node with the id "${n.id}" is left out`)); continue; }
    seen.add(n.id); ns.push(n);
  }
  const kinds: (ChartSeries & { color: string })[] = [], kindOf = new Map<string, { label: string; color: string }>();
  kindsIn.forEach((k, i) => {
    if (kindOf.has(k.key)) return;
    const color = k.color ?? COLOR(i);
    kinds.push({ ...k, color }); kindOf.set(k.key, { label: k.label, color });
  });
  const es: TransitionEdge[] = [], self = new Map<string, TransitionEdge>(), pairs = new Set<string>();
  const rows = edges.map((e) => {
    if (e.value !== undefined && !finite(e.value)) inDev(() => problems.push(`the value of the edge from "${e.from}" to "${e.to}" is not a finite number, and is left out`));
    if (!seen.has(e.from) || !seen.has(e.to)) { inDev(() => problems.push(`the edge from "${e.from}" to "${e.to}" names a node the graph does not have, and is not drawn`)); return { edge: e, drawn: false }; }
    const k = edgeKey(e.from, e.to);
    if (pairs.has(k)) { inDev(() => problems.push(`a second edge from "${e.from}" to "${e.to}" is not drawn`)); return { edge: e, drawn: false }; }
    pairs.add(k);
    if (e.from === e.to) self.set(e.from, e); else es.push(e);
    /* a self edge is its count or its state in the node: with neither, nothing shows it */
    return { edge: e, drawn: e.from !== e.to || finite(e.value) || !!e.state };
  });
  return { ns, es, self, kindOf, kinds, rows, problems };
}

export function layoutGraph(g: Graph, fmt: (v: number) => string, measure: Measure = estimate, rtl = false): Layout {
  const { ns, es, self, kindOf } = g;
  /* ranks: breadth first from the first node over every edge; restarts one rank below the deepest so far */
  const out = new Map<string, string[]>();
  for (const e of es) { const l = out.get(e.from) ?? []; l.push(e.to); out.set(e.from, l); }
  const rank = new Map<string, number>();
  let deepest = -1;
  for (const start of ns) {
    if (rank.has(start.id)) continue;
    const r0 = es.length === 0 ? 0 : deepest + 1;
    rank.set(start.id, r0); deepest = Math.max(deepest, r0);
    const queue = [start.id];
    while (queue.length) {
      const id = queue.shift()!, r = rank.get(id)!;
      for (const to of out.get(id) ?? []) if (!rank.has(to)) { rank.set(to, r + 1); deepest = Math.max(deepest, r + 1); queue.push(to); }
    }
  }
  const ranks: string[][] = [];
  for (const n of ns) { const r = rank.get(n.id)!; (ranks[r] ??= []).push(n.id); }
  for (let r = 0; r < ranks.length; r++) ranks[r] ??= [];
  /* sizes */
  const base = new Map<string, LNode>();
  for (const n of ns) {
    const s = self.get(n.id), selfText = !s ? undefined : finite(s.value) ? `↻ ${fmt(s.value)}` : s.state ? '↻' : undefined;
    const marked = n.kind !== undefined && kindOf.has(n.kind);
    const head = (marked ? MARK + MARK_GAP : 0) + measure(n.label, 'label') + (selfText ? SELF_GAP + measure(selfText, 'self') + (s?.state ? 2 * SELF_PAD : 0) : 0);
    const inner = Math.max(head, n.description ? measure(n.description, 'desc') : 0), need = Math.ceil(inner + 2 * NODE_PAD + 2);
    base.set(n.id, { id: n.id, node: n, rank: rank.get(n.id)!, x: 0, y: 0, w: Math.min(NODE_MAX, Math.max(NODE_MIN, need)), h: n.description ? NODE_H2 : NODE_H, self: s, selfText, marked, cut: need > NODE_MAX });
  }
  /* try with more room until every edge finds a clear bend, keeping the best: ranks further apart first (height is
     cheaper than width in a card), then nodes further apart too */
  let best: Layout | null = null, settle = () => best!;
  for (const [gx, gy] of SPACINGS) {
    /* an opposed pair whose edge finds no clear bend may turn round as a pair (each edge still bends to the same side
       of the other), once per pair */
    const flips = new Set<string>();
    let L = arrange(ns, es, ranks, base, fmt, measure, gx, gy, flips), turned = new Set<string>();
    for (let k = 0; k < 3 && L.failures > 0; k++) {
      const more = L.failedPairs.filter((p) => !flips.has(p));
      if (!more.length) break;
      for (const p of more) flips.add(p);
      const M = arrange(ns, es, ranks, base, fmt, measure, gx, gy, flips);
      if (M.failures < L.failures) { L = M; turned = new Set(flips); } else break;
    }
    if (!best || L.failures < best.failures) { best = L; settle = () => arrange(ns, es, ranks, base, fmt, measure, gx, gy, turned, true); }
    if (L.failures === 0) break;
  }
  /* the drawing chosen, once more with its values slid off other edges' lines: too dear for every try */
  const drawn = settle();
  return rtl ? mirror(drawn) : drawn;
}

/** the finished drawing reflected for right-to-left: every x (nodes, curves and their control points, arrowheads,
    pills) measured from the other side; the text is the nodes' and the pills' own, and stays upright */
function mirror(L: Layout): Layout {
  const fx = (x: number) => L.W - x;
  for (const n of L.nodes) n.x = fx(n.x);
  const edges = L.edges.map((e) => ({
    ...e,
    d: e.d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x: string, y: string) => `${r1(fx(+x))} ${y}`),
    arrow: e.arrow.map((p) => ({ x: fx(p.x), y: p.y })),
    pill: e.pill ? { ...e.pill, x0: fx(e.pill.x1), x1: fx(e.pill.x0), cx: fx(e.pill.cx) } : null,
  }));
  return { ...L, edges };
}

function arrange(ns: TransitionNode[], es: TransitionEdge[], ranks: string[][], base: Map<string, LNode>, fmt: (v: number) => string, measure: Measure, GX: number, GY: number, flips: Set<string>, slide = false): Layout {
  const byId = new Map<string, LNode>();
  for (const [id, n] of base) byId.set(id, { ...n });
  /* each rank as tall as its tallest node (one with a description is taller), its nodes centred in it */
  const mid: number[] = [];
  let top = 0;
  for (const row of ranks) { const h = Math.max(NODE_H, ...row.map((id) => byId.get(id)!.h)); mid.push(top + h / 2); top += h + GY; }
  /* x: rank 0 centred; each later node under the mean of its parents in the rank above, in order, GX apart */
  for (let r = 0; r < ranks.length; r++) {
    const row = ranks[r].map((id) => byId.get(id)!);
    const want = row.map((n) => {
      if (r === 0) return 0;
      const ps = es.filter((e) => (e.to === n.id && byId.get(e.from)!.rank === r - 1) || (e.from === n.id && byId.get(e.to)!.rank === r - 1)).map((e) => byId.get(e.to === n.id ? e.from : e.to)!.x);
      return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0;
    });
    const total = row.reduce((a, n) => a + n.w, 0) + GX * (row.length - 1);
    let x = -total / 2;
    row.forEach((n) => { n.x = x + n.w / 2; x += n.w + GX; });
    if (r > 0) {
      /* pull towards the parents, keeping order and gaps: forward sweep from the wanted places, then centre the error */
      const at: number[] = [];
      row.forEach((n, i) => { at[i] = i === 0 ? want[i] : Math.max(want[i], at[i - 1] + row[i - 1].w / 2 + GX + n.w / 2); });
      const shift = row.reduce((a, _, i) => a + (want[i] - at[i]), 0) / row.length;
      row.forEach((n, i) => { n.x = at[i] + shift; });
      /* the shift may break no gap (it moves every node alike) */
    }
    row.forEach((n) => { n.y = mid[r]; });
  }
  const nodesL = ns.map((n) => byId.get(n.id)!);
  const rankOf = (id: string) => byId.get(id)!.rank;
  const pairSet = new Set(es.map((e) => edgeKey(e.from, e.to)));
  const opposed = (e: TransitionEdge) => pairSet.has(edgeKey(e.to, e.from));

  /* each edge: its two sides, its first bend and its left normal (from the centres) */
  type Plan = { e: TransitionEdge; a: LNode; b: LNode; sa: Side; sb: Side; b0: number; pa?: P; pb?: P; round?: boolean; reach?: number; sign?: number };
  const between = (a: LNode, b: LNode) => {
    const row = ranks[a.rank], i = row.indexOf(a.id), j = row.indexOf(b.id);
    return Math.abs(i - j) > 1;
  };
  const segmentClear = (p: P, c: P, others: LNode[]) => {
    return others.every((n) => { const bx = boxOf(n, 6); for (let t = 0.05; t < 0.96; t += 0.05) if (inside({ x: p.x + (c.x - p.x) * t, y: p.y + (c.y - p.y) * t }, bx)) return false; return true; });
  };
  const plans: Plan[] = es.map((e) => {
    const a = byId.get(e.from)!, b = byId.get(e.to)!, dr = b.rank - a.rank;
    const opp = opposed(e);
    if (dr === 0) {
      if (between(a, b)) {
        /* bend to the left of travel: rightwards bends up (over the row), leftwards down */
        const up = b.x > a.x;
        return { e, a, b, sa: up ? 'top' : 'bottom', sb: up ? 'top' : 'bottom', b0: 60 };
      }
      return { e, a, b, sa: b.x > a.x ? 'right' : 'left', sb: b.x > a.x ? 'left' : 'right', b0: opp ? 30 : 16, sign: opp && flips.has(pairKey(e)) ? -1 : 1 };
    }
    const down = dr > 0;
    const sa: Side = down ? 'bottom' : 'top', sb: Side = down ? 'top' : 'bottom';
    if (Math.abs(dr) >= 2) {
      const pa = { x: a.x, y: down ? a.y + a.h / 2 : a.y - a.h / 2 }, pb = { x: b.x, y: down ? b.y - b.h / 2 : b.y + b.h / 2 };
      const others = nodesL.filter((n) => n !== a && n !== b);
      if (!segmentClear(pa, pb, others)) {
        /* round the nodes between: on the side the edge bends to (its left) */
        const dx = b.x - a.x, dy = b.y - a.y, left = { x: dy, y: -dx };
        const s: Side = left.x < 0 || (left.x === 0 && !down) ? 'left' : 'right';
        /* after the usual bends, one more that clears the widest node between (a long label can make one far wider
           than the ends) */
        const lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y);
        const reach = others.filter((n) => n.y > lo && n.y < hi).reduce((m, n) => Math.max(m, s === 'right' ? n.x + n.w / 2 - pa.x : pa.x - (n.x - n.w / 2)), 0);
        return { e, a, b, sa: s, sb: s, b0: 28, round: true, reach: reach + 16 };
      }
    }
    return { e, a, b, sa, sb, b0: opp ? 22 : dr === 1 ? 0 : 24, sign: opp && flips.has(pairKey(e)) ? -1 : 1 };
  });

  /* the ends: per node side, sorted by where each edge heads, spread over the side's straight middle */
  const portMid = (n: LNode, s: Side): P => s === 'top' ? { x: n.x, y: n.y - n.h / 2 } : s === 'bottom' ? { x: n.x, y: n.y + n.h / 2 } : s === 'left' ? { x: n.x - n.w / 2, y: n.y } : { x: n.x + n.w / 2, y: n.y };
  const control = (p0: P, p1: P, bend: number): P => {
    const dx = p1.x - p0.x, dy = p1.y - p0.y, len = Math.hypot(dx, dy) || 1;
    return { x: (p0.x + p1.x) / 2 + (dy / len) * bend, y: (p0.y + p1.y) / 2 - (dx / len) * bend };
  };
  type End = { plan: Plan; which: 'a' | 'b'; key: number };
  const sides = new Map<string, { n: LNode; s: Side; list: End[] }>();
  for (const plan of plans) {
    const m0 = portMid(plan.a, plan.sa), m1 = portMid(plan.b, plan.sb), c = control(m0, m1, (plan.b0 || 0.01) * (plan.sign ?? 1));
    for (const which of ['a', 'b'] as const) {
      const n = which === 'a' ? plan.a : plan.b, s = which === 'a' ? plan.sa : plan.sb, far = which === 'a' ? m1 : m0;
      const horiz = s === 'top' || s === 'bottom';
      /* aim: the control point, nudged towards the far end so two edges to one place keep their order */
      const key = horiz ? c.x * 0.7 + far.x * 0.3 : c.y * 0.7 + far.y * 0.3;
      const k = JSON.stringify([n.id, s]);
      (sides.get(k) ?? sides.set(k, { n, s, list: [] }).get(k)!).list.push({ plan, which, key });
    }
  }
  for (const { n, s, list } of sides.values()) {
    const horiz = s === 'top' || s === 'bottom';
    list.sort((u, v) => u.key - v.key);
    const len = horiz ? n.w - 2 * CORNER : n.h - 2 * CORNER + 8;
    const span = list.length <= 1 ? 0 : Math.min(len, Math.max(len * 0.7, (list.length - 1) * END_GAP));
    const m = portMid(n, s);
    list.forEach((end, i) => {
      const off = list.length <= 1 ? 0 : -span / 2 + (span * i) / (list.length - 1);
      const p = horiz ? { x: m.x + off, y: m.y } : { x: m.x, y: m.y + off };
      if (end.which === 'a') end.plan.pa = p; else end.plan.pb = p;
    });
  }

  /* bends: shortest edges first; each grows until its curve passes no other node and its pill is clear */
  const fmtv = (v: number | undefined) => (finite(v) ? fmt(v) : null);
  const pills: Box[] = [];
  const nodeBoxes = nodesL.map((n) => boxOf(n, ARROW_L + 1));
  const order = [...plans].sort((u, v) => Math.hypot(u.pb!.x - u.pa!.x, u.pb!.y - u.pa!.y) - Math.hypot(v.pb!.x - v.pa!.x, v.pb!.y - v.pa!.y));
  let failures = 0; const failedPairs: string[] = [];
  const placed = new Map<TransitionEdge, { cs: P[]; pill: LEdge['pill'] }>();
  for (const plan of order) {
    const { pa, pb, a, b, e } = plan;
    const text = fmtv(e.value), w = text ? measure(text, 'pill') + 2 * PILL_PAD : 0;
    const others = nodesL.filter((n) => n !== a && n !== b).map((n) => boxOf(n, 5));
    let found: { cs: P[]; pill: LEdge['pill'] } | null = null, fallback: { cs: P[]; pill: LEdge['pill'] } | null = null;
    const bends = Array.from({ length: TRIES }, (_, i) => plan.b0 + (plan.b0 === 0 && i > 0 ? 8 : 0) + i * STEP);
    /* a side route's cubic reaches out three quarters of its bend: the wide try is a third more than the reach, then
       steps on from there */
    if (plan.reach !== undefined) { const wide = Math.ceil(plan.reach / 0.75); for (let k = 0; k < 3; k++) if (wide + k * STEP > bends[bends.length - 1]) bends.push(wide + k * STEP); }
    for (let i = 0; i < bends.length && !found; i++) {
      const bend = bends[i];
      /* round the nodes between: leave and arrive square to the side (a cubic), the bend its reach outwards */
      const out = plan.sa === 'left' ? -1 : 1;
      const cs = plan.round ? [{ x: pa!.x + out * bend, y: pa!.y }, { x: pb!.x + out * bend, y: pb!.y }] : [control(pa!, pb!, bend * (plan.sign ?? 1))];
      let ok = true;
      /* checked every few units along it (its control polygon bounds its length), so a long one skips no node */
      const pts = [pa!, ...cs, pb!], len = pts.slice(1).reduce((s, q, k) => s + Math.hypot(q.x - pts[k].x, q.y - pts[k].y), 0);
      const n = Math.max(25, Math.ceil(len / 4));
      for (let k = 1; k < n && ok; k++) { const t = k / n; if (t < 0.03 || t > 0.97) continue; const p = at(pa!, cs, pb!, t); if (others.some((bx) => inside(p, bx))) ok = false; }
      /* the pill at the curve's middle, else slid along it a little either way */
      let pill: LEdge['pill'] = null;
      if (text) {
        let clear = false;
        for (const tt of SLIDES) {
          const m = at(pa!, cs, pb!, tt);
          const box = { x0: m.x - w / 2, x1: m.x + w / 2, y0: m.y - PILL_H / 2, y1: m.y + PILL_H / 2, text, cx: m.x, cy: m.y };
          const grown = { x0: box.x0 - 2, y0: box.y0 - 2, x1: box.x1 + 2, y1: box.y1 + 2 };
          if (!pill) pill = box;
          if (!nodeBoxes.some((bx) => hits(grown, bx)) && !pills.some((bx) => hits(grown, bx))) { pill = box; clear = true; break; }
        }
        if (!clear) ok = false;
      }
      if (i === 0) fallback = { cs, pill };
      if (ok) found = { cs, pill };
    }
    if (!found) { failures++; if (opposed(e)) failedPairs.push(pairKey(e)); }
    const got = found ?? fallback!;
    if (got.pill) pills.push(got.pill);
    placed.set(e, got);
  }

  /* every curve is known now: a value lying on another edge's line reads as that edge's, so it slides along its own to
     where the fewest lines cross it, nearest its middle */
  if (slide) {
    const line = (q: Plan) => { const cs = placed.get(q.e)!.cs; return Array.from({ length: 61 }, (_, k) => at(q.pa!, cs, q.pb!, k / 60)); };
    const curves = order.map((q) => {
      const ps = line(q), xs = ps.map((p) => p.x), ys = ps.map((p) => p.y);
      return { q, ps, all: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } };
    });
    const wider = (bx: Box, g: number): Box => ({ x0: bx.x0 - g, y0: bx.y0 - g, x1: bx.x1 + g, y1: bx.y1 + g });
    /* the lines through a value first; then those within 3 of it */
    const crossed = (q: Plan, bx: Box) => {
      const near = wider(bx, 3);
      return curves.reduce((c, o) => {
        if (o.q === q || !hits(near, o.all)) return c;
        return c + (o.ps.some((p) => inside(p, bx)) ? 1000 : o.ps.some((p) => inside(p, near)) ? 1 : 0);
      }, 0);
    };
    const boxAt = (q: Plan, t: number): Box => {
      const { cs, pill } = placed.get(q.e)!, w = pill!.x1 - pill!.x0, m = at(q.pa!, cs, q.pb!, t);
      return { x0: m.x - w / 2, x1: m.x + w / 2, y0: m.y - PILL_H / 2, y1: m.y + PILL_H / 2 };
    };
    const ts = Array.from({ length: 25 }, (_, k) => 0.5 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.025);
    const valued = order.filter((q) => placed.get(q.e)!.pill);
    const now = new Map<Plan, Box>(valued.map((q) => [q, placed.get(q.e)!.pill!]));
    for (const plan of valued) {
      let least = crossed(plan, now.get(plan)!), best: Map<Plan, Box> | null = null;
      for (const t of ts) {
        if (least === 0) break;
        const bx = boxAt(plan, t), g = wider(bx, 2);
        if (nodeBoxes.some((n) => hits(g, n))) continue;
        const c = crossed(plan, bx);
        if (c >= least) continue;
        /* the values in the way make room, each where it is on no other line; else this place is taken */
        const moved = new Map<Plan, Box>([[plan, bx]]);
        const blocked = valued.filter((o) => o !== plan && hits(g, now.get(o)!));
        const ok = blocked.every((o) => ts.some((u) => {
          const to = boxAt(o, u), room = wider(to, 2);
          if (nodeBoxes.some((n) => hits(room, n)) || crossed(o, to) > 0 || valued.some((v) => v !== o && hits(room, moved.get(v) ?? now.get(v)!))) return false;
          moved.set(o, to); return true;
        }));
        if (ok) { least = c; best = moved; }
      }
      best?.forEach((bx, q) => now.set(q, bx));
    }
    for (const [q, bx] of now) { const got = placed.get(q.e)!; got.pill = { ...got.pill!, ...bx, cx: (bx.x0 + bx.x1) / 2, cy: (bx.y0 + bx.y1) / 2 }; }
  }

  /* paths and arrowheads; then the bounds */
  const edgesL: LEdge[] = plans.map((plan) => {
    const { pa, pb, e } = plan, { cs, pill } = placed.get(e)!, c = cs[cs.length - 1];
    const dx = pb!.x - c.x, dy = pb!.y - c.y, len = Math.hypot(dx, dy) || 1, u = { x: dx / len, y: dy / len };
    const baseP = { x: pb!.x - u.x * ARROW_L, y: pb!.y - u.y * ARROW_L };
    const arrow = [{ x: baseP.x - u.y * ARROW_W, y: baseP.y + u.x * ARROW_W }, { x: pb!.x, y: pb!.y }, { x: baseP.x + u.y * ARROW_W, y: baseP.y - u.x * ARROW_W }];
    const end = { x: pb!.x - u.x * (ARROW_L - 1), y: pb!.y - u.y * (ARROW_L - 1) };
    const d = `M${r1(pa!.x)} ${r1(pa!.y)}${cs.length === 1 ? 'Q' : 'C'}${cs.map((k) => `${r1(k.x)} ${r1(k.y)} `).join('')}${r1(end.x)} ${r1(end.y)}`;
    return { key: edgeKey(e.from, e.to), edge: e, d, arrow, pill, _cs: cs, _a: pa!, _b: pb! } as LEdge & { _cs: P[]; _a: P; _b: P };
  });
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (p: P) => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); };
  for (const n of nodesL) { const bx = boxOf(n); grow({ x: bx.x0, y: bx.y0 }); grow({ x: bx.x1, y: bx.y1 }); }
  for (const le of edgesL as (LEdge & { _cs: P[]; _a: P; _b: P })[]) {
    for (let t = 0; t <= 1; t += 0.05) grow(at(le._a, le._cs, le._b, t));
    if (le.pill) { grow({ x: le.pill.x0, y: le.pill.y0 }); grow({ x: le.pill.x1, y: le.pill.y1 }); }
  }
  if (!Number.isFinite(x0)) { x0 = y0 = 0; x1 = y1 = 0; }
  const ox = MARGIN - x0, oy = MARGIN - y0;
  for (const n of nodesL) { n.x += ox; n.y += oy; }
  const shiftP = (p: P) => ({ x: p.x + ox, y: p.y + oy });
  const shiftD = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, a: string, b: string) => `${r1(+a + ox)} ${r1(+b + oy)}`);
  const edgesOut = edgesL.map((le) => ({
    key: le.key, edge: le.edge, d: shiftD(le.d), arrow: le.arrow.map(shiftP),
    pill: le.pill ? { ...le.pill, x0: le.pill.x0 + ox, x1: le.pill.x1 + ox, y0: le.pill.y0 + oy, y1: le.pill.y1 + oy, cx: le.pill.cx + ox, cy: le.pill.cy + oy } : null,
  }));
  return { W: Math.ceil(x1 - x0 + 2 * MARGIN), H: Math.ceil(y1 - y0 + 2 * MARGIN), nodes: nodesL, edges: edgesOut, byId, ranks, failures, failedPairs };
}

