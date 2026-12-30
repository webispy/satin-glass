/* DataTable's rows under rows, and its groups (#715): the lines it shows, and what changed between two sets of them. No
   React and no DOM. */

/* a group's heading: a line of its own among the rows, never given to the app as one. `line` is its key among the rows' own,
   set apart from them by characters no key is written with: a group and a row may have the same key */
export class Group<T> { constructor(public key: string, public rows: readonly T[], public line = `\0group\0${key}`) {} }
export const isGroup = <T,>(x: T | Group<T>): x is Group<T> => x instanceof Group;
/* the rows shown, in order: per line its row (or a group's heading), key, level (from 1), place among its siblings and how many
   they are, whether it has rows under it and is open, the line of the row above it in the tree (-1: none), its indent in
   levels (a heading gives none) and its place among the rows alone, headings not counted */
export type Lines<T> = { rows: (T | Group<T>)[]; keys: string[]; level: number[]; pos: number[]; size: number[]; kids: boolean[]; open: boolean[]; up: number[]; indent: number[]; nth: number[] };
export function treeLines<T>(top: readonly (T | Group<T>)[], under: ((row: T) => readonly T[] | undefined) | undefined, keyOf: (row: T) => string, open: ReadonlySet<string>, folded: ReadonlySet<string>, order: (rows: readonly T[]) => readonly T[]): Lines<T> {
  const out: Lines<T> = { rows: [], keys: [], level: [], pos: [], size: [], kids: [], open: [], up: [], indent: [], nth: [] };
  const left: { rows: readonly (T | Group<T>)[]; i: number; up: number; indent: number }[] = [{ rows: top, i: 0, up: -1, indent: 0 }];
  let n = 0;
  for (let l = left[0]; l; l = left[left.length - 1]) {
    if (l.i === l.rows.length) { left.pop(); continue; }
    const row = l.rows[l.i++], group = isGroup(row), kids = group ? row.rows : under?.(row), has = !!kids?.length;
    const key = group ? row.line : keyOf(row), on = has && (group ? !folded.has(row.key) : open.has(key)), at = out.rows.push(row) - 1;
    out.keys.push(key); out.level.push(left.length); out.pos.push(l.i); out.size.push(l.rows.length); out.kids.push(has); out.open.push(on); out.up.push(l.up); out.indent.push(l.indent); out.nth.push(n);
    if (!group) n++;
    if (on) left.push({ rows: order(kids!), i: 0, up: at, indent: group ? 0 : l.indent + 1 });
  }
  return out;
}

/* one row opened or closed and nothing else changed: the lines that came or went are one run of lines under it. `at` is its
   line, `from` and `to` the run's, in the lines that have it */
export function unfolded(was: string[], now: string[], lines: Lines<unknown>, before: Lines<unknown>): { at: number; open: boolean; from: number; to: number } | null {
  const open = now.length > was.length, long = open ? now : was, short = open ? was : now, by = long.length - short.length;
  if (!by) return null;
  let i = 0;
  while (i < short.length && long[i] === short[i]) i++;
  const l = open ? lines : before, o = open ? before : lines;
  if (!i || l.up[i] !== i - 1 || !l.open[i - 1] || o.open[i - 1]) return null;
  for (let j = i; j < i + by; j++) if (l.level[j] <= l.level[i - 1]) return null;
  for (let j = i; j < short.length; j++) if (long[j + by] !== short[j]) return null;
  return { at: i - 1, open, from: i, to: i + by };
}
/* whether two trees differ only in what is open: the same top rows in the same order, and the rows both show in one order */
export function sameTree(a: { keys: string[]; lines: Lines<unknown> }, b: { keys: string[]; lines: Lines<unknown> }): boolean {
  const top = (x: typeof a) => x.keys.filter((_, i) => x.lines.level[i] === 1), t = top(a), u = top(b);
  if (t.length !== u.length || t.some((k, i) => k !== u[i])) return false;
  const at = new Map(b.keys.map((k, i) => [k, i]));
  let last = -1;
  return a.keys.every((k) => { const i = at.get(k); if (i === undefined) return true; const ok = i > last; last = i; return ok; });
}
/* the rows in motion: those under the row `key`, just opened or just closed. Closed, they are no longer lines; `gone` draws
   them (as many as could be in sight) until they have folded away, out of the grid and of reach */
export type Unfold<T> = { key: string; open: boolean; gone: { row: T; key: string; index: number; nth: number; indent: number; kids: boolean; open: boolean }[]; count: number };
