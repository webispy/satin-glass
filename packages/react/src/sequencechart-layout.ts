/* SequenceChart's layout (#561): pure and deterministic, so the server draws what the browser draws up to the text's
   measurement. Lifelines are columns in the given order; the gap between two fits their two heads (half of each, and
   a margin), never under GAP_MIN nor over GAP_MAX, so it depends on the lifelines alone and an appended message never
   moves an earlier arrow. Messages are rows in the given order, one per row; a message's label sits on its own line
   above the arrow, centred on it and longer than it where it must be (#609 R-118). Given the width it has, the gaps grow equally up to GAP_MAX to fill it, and
   what is left centres the drawing. RTL mirrors the finished geometry. */
import { inDev } from './dev-warning';

/** one lifeline of a SequenceChart (its `lifelines`): a column for a party that sends or receives, such as an app, a
    service or a model API */
export type SequenceLifeline = {
  /** unique among the lifelines: a later one with the same id is left out (a console warning in development) */
  id: string;
  /** the head's text; cut with an ellipsis past its column, whole in a tooltip and the table */
  label: string;
  /** lifelines of one kind ("local", "model API", "web"): a divider is drawn between neighbours whose groups differ.
      Keep a group's lifelines together; it is a key, never written */
  group?: string;
};
/** one message of a SequenceChart (its `messages`): a row with an arrow from one lifeline to another, in time order */
export type SequenceMessage = {
  /** unique among the messages: a later one with the same id is not drawn (it stays in the table, marked) */
  id: string;
  /** the id of the lifeline it leaves */
  from: string;
  /** the id of the lifeline it reaches; a message with the same `from` and `to` is not drawn (it stays in the table,
      marked) */
  to: string;
  /** written above its arrow, cut with an ellipsis past the room it has; whole in what is read, a tooltip and the table */
  label: string;
  /** a reply: a dashed line (default: a request, a solid line) */
  reply?: boolean;
  /** 'unrecorded': known to have happened but not recorded, drawn quieter with an open arrowhead and read as such */
  state?: 'unrecorded';
  /** the messages that are chosen together (a request and its reply, a proxy's legs) share it; default: the message's
      own id. One namespace with the ids: an exchange equal to another message's id joins that message */
  exchange?: string;
};

export type Measure = (text: string) => number;
/** before a font is known (the server, the first client render): a width per character, wide enough for most fonts */
export const estimate: Measure = (t) => [...t].reduce((w, c) => w + (/[ᄀ-ᇿ　-鿿가-힯豈-﫿＀-￯]/.test(c) ? 13 : 7.4), 0);

export const HEAD = 40;          /* the sticky row of heads */
export const ROW = 32;           /* one message */
export const TOP = 8;            /* between the heads and the first row */
const BOTTOM = 12;
const GAP_MIN = 140, GAP_MAX = 240;
const EDGE = 16;                 /* the drawing's inline margin */
const CHIP_PAD = 12;             /* a head's text from its chip's sides */
const CHIP_GAP = 8;              /* between two neighbouring chips */
export const INSET = 16;         /* a label no longer than its arrow, from the arrow's ends */
export const ARROW_Y = 22;       /* the arrow's line within its row */
export const HEAD_LEN = 7;       /* an arrowhead's length */

export type ReadSequence = {
  ls: SequenceLifeline[];
  lIndex: Map<string, number>;
  /** every message as given, with whether it is drawn */
  rows: { message: SequenceMessage; drawn: boolean }[];
  /** the drawn messages, in order */
  ms: SequenceMessage[];
  /** each exchange key with its drawn messages, in order */
  exchanges: Map<string, SequenceMessage[]>;
  problems: string[];
};
export const keyOf = (m: SequenceMessage) => m.exchange ?? m.id;

export function readSequence(lifelines: readonly SequenceLifeline[], messages: readonly SequenceMessage[]): ReadSequence {
  const problems: string[] = [];
  const ls: SequenceLifeline[] = [], lIndex = new Map<string, number>();
  for (const l of lifelines) {
    if (lIndex.has(l.id)) { inDev(() => problems.push(`a second lifeline "${l.id}" is left out`)); continue; }
    lIndex.set(l.id, ls.length); ls.push(l);
  }
  /* a group whose lifelines are not together: a divider at every change, and said */
  inDev(() => {
    const seen = new Set<string>();
    ls.forEach((l, i) => {
      const g = l.group;
      if (g === undefined || g === ls[i - 1]?.group) return;
      if (seen.has(g)) problems.push(`the lifelines of group "${g}" are not together`);
      seen.add(g);
    });
  });
  const ids = new Set<string>();
  const rows = messages.map((m) => {
    const again = ids.has(m.id), known = !again && lIndex.has(m.from) && lIndex.has(m.to), drawn = known && m.from !== m.to;
    ids.add(m.id);
    if (!drawn) inDev(() => problems.push(again ? `a second message "${m.id}" is not drawn` : !known ? `message "${m.id}" names a lifeline that is not there; it is not drawn` : `message "${m.id}" goes to its own lifeline; it is not drawn`));
    return { message: m, drawn };
  });
  const ms = rows.filter((r) => r.drawn).map((r) => r.message);
  const exchanges = new Map<string, SequenceMessage[]>();
  for (const m of ms) { const k = keyOf(m); const a = exchanges.get(k); if (a) a.push(m); else exchanges.set(k, [m]); }
  return { ls, lIndex, rows, ms, exchanges, problems };
}

export type LLifeline = { l: SequenceLifeline; x: number; w: number; cut: boolean };
export type LMessage = { m: SequenceMessage; row: number; x1: number; x2: number; y: number };
export type SequenceLayout = { W: number; H: number; body: number; lines: LLifeline[]; msgs: LMessage[]; dividers: number[] };

/** the drawing, `avail` the width it may fill (undefined: its own, as on the server) */
export function layoutSequence(s: ReadSequence, measure: Measure, avail: number | undefined, rtl: boolean): SequenceLayout {
  const n = s.ls.length;
  /* 4 px over the measure: a canvas and the page (at any pixel density) round a text's width apart by a pixel or two */
  const want = s.ls.map((l) => Math.ceil(measure(l.label)) + 4 + 2 * CHIP_PAD);
  const gaps = want.slice(1).map((w, i) => Math.min(GAP_MAX, Math.max(GAP_MIN, Math.ceil(want[i] / 2 + w / 2 + CHIP_GAP))));
  const side = (i: number) => Math.min(want[i] ?? 0, GAP_MAX) / 2;
  const natural = n ? 2 * EDGE + side(0) + side(n - 1) + gaps.reduce((a, b) => a + b, 0) : 0;
  /* room to spare: the gaps grow equally (none past GAP_MAX, the rest shared by those still under it), then the drawing
     is centred in what is left */
  let spare = avail !== undefined ? Math.max(0, Math.floor(avail) - natural) : 0;
  for (let open = gaps.filter((g) => g < GAP_MAX).length; spare > 0.5 && open > 0; open = gaps.filter((g) => g < GAP_MAX).length) {
    const each = spare / open;
    gaps.forEach((g, i) => { if (g < GAP_MAX) { const add = Math.min(each, GAP_MAX - g); gaps[i] = g + add; spare -= add; } });
  }
  const W = Math.max(natural, avail !== undefined ? Math.floor(avail) : 0);
  const used = n ? 2 * EDGE + side(0) + side(n - 1) + gaps.reduce((a, b) => a + b, 0) : 0;
  const xs: number[] = [];
  let x = EDGE + side(0) + Math.max(0, (W - used) / 2);
  for (let i = 0; i < n; i++) { xs.push(x); x += gaps[i] ?? 0; }
  /* a chip as wide as its text, but no wider than half of each gap beside it allows */
  const room = (i: number) => Math.min(GAP_MAX, i > 0 ? gaps[i - 1] - CHIP_GAP : Infinity, i < n - 1 ? gaps[i] - CHIP_GAP : Infinity, ...(n === 1 ? [W - 2 * EDGE] : []));
  const lines: LLifeline[] = s.ls.map((l, i) => {
    const w = Math.min(want[i], room(i));
    return { l, x: xs[i], w, cut: want[i] > w + 0.5 };
  });
  const body = TOP + s.ms.length * ROW + BOTTOM;
  const msgs: LMessage[] = s.ms.map((m, row) => ({ m, row, x1: xs[s.lIndex.get(m.from)!], x2: xs[s.lIndex.get(m.to)!], y: TOP + row * ROW + ARROW_Y }));
  const dividers: number[] = [];
  for (let i = 1; i < n; i++) if (s.ls[i].group !== s.ls[i - 1].group && (s.ls[i].group !== undefined || s.ls[i - 1].group !== undefined)) dividers.push((xs[i - 1] + xs[i]) / 2);
  if (!rtl) return { W, H: HEAD + body, body, lines, msgs, dividers };
  /* reflected: the first lifeline on the right, each arrow pointing the same way between the same two lifelines */
  const f = (v: number) => W - v;
  return {
    W, H: HEAD + body, body,
    lines: lines.map((c) => ({ ...c, x: f(c.x) })),
    msgs: msgs.map((q) => ({ ...q, x1: f(q.x1), x2: f(q.x2) })),
    dividers: dividers.map(f),
  };
}
