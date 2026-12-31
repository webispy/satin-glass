/* RibbonChart (#575), what is worked out from the data alone: what of it can be drawn, how wide each gap between two
   columns is, and in which gap a ribbon to another lane bends. Then, from the measured cards and rows, a ribbon's
   shape. Everything is in the reading direction (x grows towards the inline end); the stylesheet mirrors it. */
import { inDev } from './dev-warning';

/** how much a RibbonChart's card shows: 'full', 'summary' or 'compact' */
export type RibbonDetail = 'full' | 'summary' | 'compact';
/** One lane of a RibbonChart (its `lanes`): a row for who or what the steps on it belong to. */
export type RibbonLane = {
  /** unique among the lanes: what an item's `laneId` names (a later lane with the same id is left out) */
  id: string;
  /** its name, at the start of its row (in a chart narrower than 640 px, above it) */
  label: string;
};
/** One column of a RibbonChart (its `columns`): steps that began together, in order. */
export type RibbonColumn = {
  /** unique among the columns: what an item's `columnId` names (a later column with the same id is left out) */
  id: string;
  /** written above the column: a time, a date, a step's number */
  label?: string;
  /** how much wider than usual the gap before the column is, from 0 (default) to 1 (the widest): for a long wait or a
      quiet interval. The chart has no time scale, so the app says how wide */
  gapBefore?: number;
};
/** One card of a RibbonChart (its `items`). Fields of the app's own may be added; `renderItem` is given them back. */
export type RibbonItem = {
  /** unique among the items: what a ribbon's ends name; keeps focus and selection across changes */
  id: string;
  /** the `id` of the lane its card is on; an item naming a lane or a column that is not there is not drawn */
  laneId: string;
  /** the `id` of the column its card is in; cards in one lane and column stand one under another, in the items' order */
  columnId: string;
  /** the card's accessible name, and what it shows when the chart has no `renderItem` */
  label: string;
  /** a quieter second line: read with the card, and shown under the label when the chart has no `renderItem` */
  description?: string;
};
/** One end of a RibbonChart's ribbon: a whole card, one of its rows, or several rows, one after another. */
export type RibbonEnd = {
  /** the `id` of the item */
  itemId: string;
  /** the `rowId` of the RibbonRow in that item's card it leaves from or reaches (default: the whole card's side) */
  rowId?: string;
  /** through this row, for a band as tall as several rows (with `rowId`, its first) */
  endRowId?: string;
};
/** The small label on a RibbonChart's ribbon. */
export type RibbonBadge = {
  /** the first line, in bold: what ran, or how long it took */
  title: string;
  /** quieter text under the title: a string, or a list with a line for each entry (the tools that ran). A line wider than 200 px
      wraps; an empty one is left out. Not shown at `detail="compact"`, where it is still read */
  description?: string | readonly string[];
  /** what it says at `detail="compact"`, a word or a number (default: `title`) */
  short?: string;
};
/** One ribbon of a RibbonChart (its `ribbons`): what carried on from a part of one card into a part of a later one. */
export type RibbonLink = {
  /** unique among the ribbons */
  id: string;
  /** where it leaves: a part of an earlier card */
  from: RibbonEnd;
  /** where it arrives: a part of a card in a later column. One that does not go forward is not drawn (it stays in the
      table, marked) */
  to: RibbonEnd;
  /** what passed along it, in words: read with both cards, and its row's heading in the table */
  label: string;
  /** 'carried' (default): the same thing carried on (a plain band; it narrows to the row it reaches right after its card, then
      runs level); 'returned': something was asked for and came back (a hatched band, one long bend) */
  variant?: 'carried' | 'returned';
  /** a small label on the ribbon */
  badge?: RibbonBadge;
};

/** each step's sizes, px: a card, the least gap between two columns, what one more bundle in a gap adds to it, the
    tallest end of a 'returned' ribbon, and what `gapBefore` adds at most */
export const SIZES = {
  full: { card: 300, gap: 56, slot: 40, cap: 60, wide: 144 },
  summary: { card: 200, gap: 48, slot: 36, cap: 36, wide: 122 },
  compact: { card: 104, gap: 34, slot: 18, cap: 14, wide: 46 },
} as const satisfies Record<RibbonDetail, object>;

type Place = { col: number; lane: number; at: number };
/** in which gap a ribbon to another lane bends (the one before this column), at which of its sides, and its place there */
export type RibbonRoute = { gap: number; late: boolean; slot: number; next: boolean };
export type ReadRibbons<T extends RibbonItem = RibbonItem> = {
  lanes: RibbonLane[]; columns: RibbonColumn[];
  /** the drawn items, by column, then lane, then as given */
  items: T[];
  place: Map<string, Place>;
  /** every ribbon as given, with whether the data lets it be drawn */
  rows: { ribbon: RibbonLink; drawn: boolean }[];
  /** items that are not drawn */
  lost: T[];
  /** how a ribbon to another lane runs; none for one that stays in its lane */
  routes: Map<string, RibbonRoute>;
  /** how many bundles bend in the gap before a column */
  bundles: number[];
  /** whether a ribbon along a lane has its badge in that gap: the bundles keep to their places at its start */
  badged: boolean[];
  problems: string[];
};

function first<X extends { id: string }>(xs: readonly X[], what: string, problems: string[]): X[] {
  const seen = new Set<string>();
  return xs.filter((x) => { if (seen.has(x.id)) { inDev(() => problems.push(`two ${what} have the id ${JSON.stringify(x.id)}; the later one is left out`)); return false; } seen.add(x.id); return true; });
}
const bundleOf = (r: RibbonLink) => JSON.stringify([r.from.itemId, r.from.rowId ?? null, r.variant ?? 'carried']);

export function readRibbons<T extends RibbonItem>(lanes: readonly RibbonLane[], columns: readonly RibbonColumn[], items: readonly T[], ribbons: readonly RibbonLink[]): ReadRibbons<T> {
  const problems: string[] = [];
  const ls = first(lanes, 'lanes', problems), cs = first(columns, 'columns', problems);
  const li = new Map(ls.map((l, i) => [l.id, i])), ci = new Map(cs.map((c, i) => [c.id, i]));
  const place = new Map<string, Place>(), lost: T[] = [], kept: T[] = [];
  items.forEach((x, at) => {
    const lane = li.get(x.laneId), col = ci.get(x.columnId);
    if (!place.has(x.id) && lane !== undefined && col !== undefined) { place.set(x.id, { col, lane, at }); kept.push(x); return; }
    inDev(() => problems.push(place.has(x.id) ? `two items have the id ${JSON.stringify(x.id)}; the later one is not drawn`
      : lane === undefined ? `the item ${JSON.stringify(x.id)} names a lane that is not there (${JSON.stringify(x.laneId)})`
        : `the item ${JSON.stringify(x.id)} names a column that is not there (${JSON.stringify(x.columnId)})`));
    lost.push(x);
  });
  const by = (x: T) => place.get(x.id)!;
  kept.sort((a, b) => by(a).col - by(b).col || by(a).lane - by(b).lane || by(a).at - by(b).at);

  const ids = new Set<string>();
  const rows = ribbons.map((ribbon) => {
    const a = place.get(ribbon.from.itemId), b = place.get(ribbon.to.itemId);
    const again = ids.has(ribbon.id), half = !again && a && b && [ribbon.from, ribbon.to].some((e) => e.endRowId !== undefined && e.rowId === undefined);
    const drawn = !again && !!a && !!b && !half && b.col > a.col;
    ids.add(ribbon.id);
    if (!drawn) inDev(() => {
      const why = again ? 'repeats an id' : !a || !b ? `names an item that is not drawn (${JSON.stringify((!a ? ribbon.from : ribbon.to).itemId)})` : half ? 'has an `endRowId` without a `rowId`' : 'does not go forward to a later column';
      problems.push(`the ribbon ${JSON.stringify(ribbon.id)} ${why}; it is not drawn`);
    });
    return { ribbon, drawn };
  });

  /* a ribbon to another lane bends in one gap between two columns, where no card is, the first that leaves its level parts
     (in its own lane before it, in the other after it) clear of cards: what is carried looks from its own card on, what
     came back from the card it reaches back. Bundles (ribbons leaving one row together) that bend in one gap stand side by side
     in it, the one with the least way to go first */
  const spots = [...place.values()];
  const clear = (a: Place, b: Place, gap: number) => !spots.some((p) => (p.lane === a.lane && p.col > a.col && p.col < gap) || (p.lane === b.lane && p.col >= gap && p.col < b.col));
  const routes = new Map<string, RibbonRoute>(), gaps = new Map<number, Map<string, number>>();
  for (const { ribbon: r, drawn } of rows) {
    if (!drawn) continue;
    const a = place.get(r.from.itemId)!, b = place.get(r.to.itemId)!;
    if (a.lane === b.lane) continue;
    const late = r.variant === 'returned', ways = Array.from({ length: b.col - a.col }, (_, i) => (late ? b.col - i : a.col + 1 + i)), gap = ways.find((g) => clear(a, b, g)) ?? ways[0];
    const g = gaps.get(gap) ?? new Map<string, number>(); gaps.set(gap, g);
    const key = bundleOf(r); g.set(key, Math.max(g.get(key) ?? 0, Math.abs(b.lane - a.lane)));
    routes.set(r.id, { gap, late, slot: 0, next: b.col === a.col + 1 });
  }
  for (const { ribbon: r, drawn } of rows) {
    const o = drawn && routes.get(r.id);
    if (o) o.slot = [...gaps.get(o.gap)!].sort((p, q) => p[1] - q[1]).findIndex(([k]) => k === bundleOf(r));
  }
  const badged = cs.map(() => false);
  for (const { ribbon: r, drawn } of rows) {
    const a = place.get(r.from.itemId), b = place.get(r.to.itemId);
    if (drawn && r.badge && a!.lane === b!.lane) badged[a!.col + 1] = true;
  }
  return { lanes: ls, columns: cs, items: kept, place, rows, lost, routes, bundles: cs.map((_, i) => gaps.get(i)?.size ?? 0), badged, problems };
}

/** near enough for a gap to hold a badge before any font is known, so that the server and the browser lay out the same */
const textWidth = (t: string, px: number) => [...t].reduce((w, c) => w + (c.charCodeAt(0) > 0x1100 ? 1 : 0.6) * px, 0);
/** the lines under a badge's title */
export const badgeLines = (b: RibbonBadge): readonly string[] => (typeof b.description === 'string' ? [b.description] : b.description ?? []).filter(Boolean);
export const badgeText = (b: RibbonBadge, detail: RibbonDetail) => (detail === 'compact' ? [b.short ?? b.title] : [b.title, ...badgeLines(b)]);
/** the widest a badge's text gets before it wraps, px (the stylesheet's `max-width` of the badge, less its sides) */
const BADGE = 200;
/** a badge's height, px, near enough: its lines as they wrap between words */
export function badgeHeight(b: RibbonBadge, detail: RibbonDetail): number {
  if (detail === 'compact') return 18;
  return badgeText(b, detail).reduce((h, t) => {
    let lines = 1, at = 0;
    for (const word of t.split(/\s+/)) {
      const w = textWidth(word, 12), on = at ? at + 7.2 + w : w;
      if (on <= BADGE) at = on; else { const fit = w > BADGE ? BADGE - 12 : BADGE, of = Math.ceil(w / fit); lines += (at ? 1 : 0) + of - 1; at = w - (of - 1) * fit; }   /* a word wider than a line breaks after the last letter that fits */
    }
    return h + lines * 16;
  }, 10);
}

/** the column of the first card after `a` on its lane, up to column `end`: a ribbon along the lane goes under it */
const firstPast = (d: ReadRibbons, a: Place, end: number) => [...d.place.values()].reduce((c, p) => (p.lane === a.lane && p.col > a.col ? Math.min(c, p.col) : c), end);

/** the gap before each column, px (0 before the first) */
export function gapsOf(d: ReadRibbons, detail: RibbonDetail): number[] {
  const S = SIZES[detail], out = d.columns.map((c, i) => {
    if (!i) return 0;
    const more = Number.isFinite(c.gapBefore) ? Math.min(1, Math.max(0, c.gapBefore!)) : 0;
    return Math.max(S.gap + more * S.wide, S.gap + Math.max(0, d.bundles[i] - 1) * S.slot);
  });
  /* a badge in the gap right after its card has room, past the bundles that go down it */
  for (const { ribbon: r, drawn } of d.rows) {
    if (!drawn || !r.badge) continue;
    const a = d.place.get(r.from.itemId)!, b = d.place.get(r.to.itemId)!, there = a.col + 1;
    if (b.col !== there && !(a.lane === b.lane && firstPast(d, a, b.col) === there)) continue;
    const text = Math.max(...badgeText(r.badge, detail).map((t) => textWidth(t, 12)));
    const w = (detail === 'compact' ? text : Math.min(BADGE, text)) + (detail === 'compact' ? 12 : 20) + 12;
    const past = a.lane === b.lane && d.bundles[there] ? S.gap + (d.bundles[there] - 1) * S.slot : 0;
    out[there] = Math.max(out[there], Math.ceil(past + w));
  }
  return out.map((g) => Math.round(g));
}

export type Box = { x0: number; x1: number; y0: number; y1: number };
/** `x`, `y`: where its badge stands; `mid`: its middle line, level from x0, bending between s and e, level to x1 */
export type RibbonShape = { band: string; top: string; low: string; x: number; y: number; mid: { x0: number; s: number; e: number; x1: number; y0: number; y1: number } };
const n = (v: number) => Math.round(v * 10) / 10;

/** a ribbon from the inline end of `a` to the inline start of `b` */
export function shapeOf(r: RibbonLink, a: Box, b: Box, d: ReadRibbons, gaps: number[], detail: RibbonDetail): RibbonShape {
  const S = SIZES[detail], back = r.variant === 'returned', cap = back ? S.cap : Infinity;
  const x = a.x1, to = b.x0, a0 = a.y0, a1 = Math.min(a.y1, a0 + cap), b0 = b.y0, b1 = Math.min(b.y1, b0 + cap);
  const o = d.routes.get(r.id), alone = !o || (d.bundles[o.gap] < 2 && !d.badged[o.gap]), gap = o ? gaps[o.gap] : 0, across = !!o && o.next && alone && back;
  /* where the bend starts and ends */
  const from = d.place.get(r.from.itemId)!, there = from.col + 1;
  let left = x; if (o) for (let i = there; i < o.gap; i++) left += gaps[i] + S.card;   /* where its gap begins */
  const s = !o || across ? x : left + (alone ? (o.late ? gap - S.gap : 0) : o.slot * S.slot);
  const e = Math.min(to, !o ? (back ? to : x + S.gap) : across ? to : s + S.gap);
  /* a steep ribbon keeps its width: one of its edges turns later than the other */
  const dt = b0 - a0, db = b1 - a1, drop = dt * db > 0 ? Math.min(Math.abs(dt), Math.abs(db)) : 0, w = Math.min(a1 - a0, b1 - b0, (e - s) * 0.62);
  const t = Math.sign(dt) * (drop / (drop + (e - s) || 1)) * (w / 1.5), m = (s + e) / 2;
  const p = (px: number, py: number) => `${n(px)},${n(py)}`;
  const top = `M${p(x, a0)}L${p(s, a0)}C${p(m + t, a0)} ${p(m + t, b0)} ${p(e, b0)}L${p(to, b0)}`;
  const low = `${p(e, b1)}C${p(m - t, b1)} ${p(m - t, a1)} ${p(s, a1)}L${p(x, a1)}`;
  /* the badge: at the middle of the longer level part of a ribbon that goes to another lane; on one along its lane, before
     the first card it goes under: of the level part of what is carried, of the bend of what came back, and in the gap
     right after its card, of what is left of that past the bundles that go down it. */
  const end = o ? d.place.get(r.to.itemId)!.col : firstPast(d, from, d.place.get(r.to.itemId)!.col);
  let stop = to; if (!o) { stop = x + gaps[there]; for (let i = there + 1; i <= end; i++) stop += S.card + gaps[i]; stop = Math.min(stop, to); }
  const near = end === there, down = !o && d.bundles[there] ? Math.min(stop, x + S.gap + (d.bundles[there] - 1) * S.slot) : x;
  const bx = near ? (o && !across ? (x + to) / 2 : (down + stop) / 2) : o ? (s - x > to - e ? (x + s) / 2 : (e + to) / 2) : ((back ? down : e) + stop) / 2;
  const u = e > s ? Math.min(1, Math.max(0, (bx - s) / (e - s))) : 1, v = u * u * (3 - 2 * u);
  const y0 = a0 + (b0 - a0) * v, y1 = a1 + (b1 - a1) * v;
  return { band: `${top}L${p(to, b1)}L${low}Z`, top, low: `M${p(to, b1)}L${low}`, x: n(bx), y: n((y0 + y1) / 2), mid: { x0: x, s, e, x1: to, y0: (a0 + a1) / 2, y1: (b0 + b1) / 2 } };
}

/** points of a ribbon's middle line, and the box round them */
function lineOf(c: RibbonShape['mid']) {
  const at: [x: number, y: number][] = [];
  for (let x = c.x0; x < c.s; x += 12) at.push([x, c.y0]);
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, k = 1.5 * u * (1 - u);
    at.push([c.s * ((1 - u) ** 3 + k) + c.e * (u ** 3 + k), c.y0 + (c.y1 - c.y0) * u * u * (3 - 2 * u)]);
  }
  for (let x = c.e; x < c.x1; x += 12) at.push([x, c.y1]);
  return { at, mid: c, bend: at.filter(([x]) => x >= c.s && x <= c.e), box: { x0: c.x0, x1: c.x1, y0: Math.min(c.y0, c.y1), y1: Math.max(c.y0, c.y1) } };
}
/** whether a ribbon's middle line runs through a box */
const runs = ({ mid: c, bend }: ReturnType<typeof lineOf>, b: Box) => (c.y0 > b.y0 && c.y0 < b.y1 && c.x0 < b.x1 && c.s > b.x0) || (c.y1 > b.y0 && c.y1 < b.y1 && c.e < b.x1 && c.x1 > b.x0)
  || (c.s < b.x1 && c.e > b.x0 && bend.some(([x, y]) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1));
const hits = (a: Box, b: Box, by = 0) => a.x0 < b.x1 + by && a.x1 > b.x0 - by && a.y0 < b.y1 + by && a.y1 > b.y0 - by;
/** how far from its place a badge may go, px: past one card and the gap beside it */
const FAR = 420;
/** Moves a badge that would lie on another one, or on a card, to the nearest free place along its own ribbon: clear of the
    cards and the badges, with the ribbon's middle line passing behind it. Where there is none it stays. `area` is where
    a badge may stand. The smallest keep their places: a tall one has more ways to stand on its ribbon. A place over another ribbon of its kind counts as further off, as it would read as that one's, and so
    does one that puts two badges in another order than the rows their ribbons reach */
export function placeBadges(all: { r: RibbonLink; s: RibbonShape }[], cards: Iterable<Box>, area: Box, detail: RibbonDetail) {
  const walls = [...cards], put: (Box & { to: number })[] = [], isBack = (r: RibbonLink) => r.variant === 'returned';
  let lines: { s: RibbonShape; back: boolean; line: ReturnType<typeof lineOf> }[] | null = null;   /* worked out at the first badge that has to move */
  const list = all.filter((x) => x.r.badge).map(({ r, s }) => {
    const text = Math.max(...badgeText(r.badge!, detail).map((t) => textWidth(t, 12)));
    return { r, s, w: detail === 'compact' ? text + 12 : Math.min(BADGE, text) + 20, h: badgeHeight(r.badge!, detail) };
  }).sort((p, q) => p.w * p.h - q.w * q.h || (p.r.id < q.r.id ? -1 : 1));
  for (const { r, s, w, h } of list) {
    const box = (x: number, y: number): Box => ({ x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 });
    s.y = n(Math.max(area.y0 + h / 2, Math.min(s.y, area.y1 - h / 2)));
    const from = box(s.x, s.y);
    if (put.some((p) => hits(from, p)) || walls.some((c) => hits(from, c))) {
      lines ??= all.map((x) => ({ s: x.s, back: isBack(x.r), line: lineOf(x.s.mid) }));
      const near = (b: Box) => hits(b, from, FAR + Math.max(w, h)), own = lines.find((l) => l.s === s)!.line.at;
      const others = lines.filter((l) => l.s !== s && l.back === isBack(r) && near(l.line.box)).map((l) => l.line), stones = [...put.filter(near).map((p) => ({ b: p as Box, by: 4 })), ...walls.filter(near).map((b) => ({ b, by: 2 }))];
      const dx = Math.max(0, w / 2 - 14), dy = Math.max(0, h / 2 - 9);
      const ways: { x: number; y: number; d: number }[] = [];
      for (const [px, py] of own) {
        for (const [a, b] of [-dx, 0, dx].flatMap((a) => [-dy, 0, dy].map((b) => [a, b]))) {
          const far = Math.hypot(px + a - s.x, py + b - s.y);
          if (far <= FAR) ways.push({ x: px + a, y: py + b, d: far + Math.hypot(a, b) / 4 });
        }
      }
      let best = Infinity, to: [number, number] | null = null;
      for (const { x, y, d } of ways.sort((p, q) => p.d - q.d)) {
        if (d >= best) break;   /* nearest first: none further off can be better */
        const at = box(x, y);
        if (at.x0 < area.x0 || at.x1 > area.x1 || at.y0 < area.y0 || at.y1 > area.y1 || stones.some((o) => hits(at, o.b, o.by))) continue;
        const turned = put.filter((p) => p.x0 < at.x1 && p.x1 > at.x0 && ((p.y0 + p.y1) / 2 - y) * (p.to - s.mid.y1) < 0).length;
        let cost = d + 60 * turned;
        for (const l of others) { if (cost >= best) break; if (runs(l, at)) cost += 60; }
        if (cost < best) { best = cost; to = [x, y]; }
      }
      if (to) { s.x = n(to[0]); s.y = n(to[1]); }
    }
    put.push({ ...box(s.x, s.y), to: s.mid.y1 });
  }
}
