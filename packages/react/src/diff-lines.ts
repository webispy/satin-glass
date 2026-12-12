/* DiffView's rows (#29) and diffLines, the line diff an app can call to make them. Plain: no React, no DOM, so a
   server component can call it too (src/pure.ts). Its results are documented and tested, not its algorithm: CR LF and
   CR read as LF, a final newline makes no extra row, empty text is no rows, and in each run of changes the first
   removals and additions pair up as changed rows. The algorithm is Myers' (an edit script of the fewest removals and
   additions), after the lines both texts start and end with. A middle too long to search that way (thousands of
   changes on both sides) is aligned approximately, as patience diff does: the lines that occur once in each side's
   middle, in an order both sides share (the longest increasing run of their positions), are kept as unchanged, and
   each gap between them is searched on its own; a gap still too long is taken whole, as removed lines and then added
   ones, whose pairs of equal lines are kept as unchanged rows rather than changed ones. */

/** what happened to a row: the same on both sides, changed from one to the other, only in the after side, or only in
    the before side */
export type DiffKind = 'same' | 'changed' | 'added' | 'removed';

/** One row of a DiffView: a line of text, or an item of an array, on each side it is in. A side that is absent
    differs from an empty string: '' is an empty line or item that is there. A row's text may run over several lines
    (an item's JSON): each line is a line of the view. */
export type DiffRow =
  | {
    /** the same on both sides */
    kind: 'same';
    /** the text, on both sides */
    text: string;
    /** its number on the before side (a line number, or a position from 0); none: no number */
    beforeNumber?: number;
    /** its number on the after side */
    afterNumber?: number;
    /** a stable key: it keeps a folded run open across updates (default: the row's index) */
    id?: string;
  }
  | {
    /** in both sides, with different text */
    kind: 'changed';
    /** the text on the before side */
    before: string;
    /** the text on the after side */
    after: string;
    /** its number on the before side */
    beforeNumber?: number;
    /** its number on the after side */
    afterNumber?: number;
    /** a stable key (default: the row's index) */
    id?: string;
  }
  | {
    /** only on the after side */
    kind: 'added';
    /** the text on the after side */
    after: string;
    /** its number on the after side */
    afterNumber?: number;
    /** a stable key (default: the row's index) */
    id?: string;
  }
  | {
    /** only on the before side */
    kind: 'removed';
    /** the text on the before side */
    before: string;
    /** its number on the before side */
    beforeNumber?: number;
    /** a stable key (default: the row's index) */
    id?: string;
  };

/* the text's lines: CR LF and CR as LF, no row for what follows a final newline, none for empty text */
const linesOf = (s: string): string[] => {
  if (s === '') return [];
  const out = s.replace(/\r\n?/g, '\n').split('\n');
  if (out[out.length - 1] === '') out.pop();
  return out;
};

/* the most V entries the search keeps (about 32 MB): past it, the middle is aligned on its unique lines */
const TRACE_LIMIT = 8_000_000;

/* an edit script over two lists of ids, from the start: 0 keeps a line of both, 1 removes one of a, 2 adds one of b.
   Myers' greedy search, keeping each round's V (the furthest x reached on each diagonal) to walk back from the end.
   `budget.left` is how many V entries it may keep; what it keeps is taken from it, and null means it ran out */
function editScript(a: Int32Array, b: Int32Array, budget: { left: number } = { left: TRACE_LIMIT }): Uint8Array | null {
  const n = a.length, m = b.length, max = n + m, off = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  let kept = 0, end = -1;
  for (let d = 0; d <= max && end < 0; d++) {
    kept += 2 * d + 3;
    if (kept > budget.left) { budget.left = 0; return null; }
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) { end = d; break; }
    }
  }
  const ops: number[] = [];
  let x = n, y = m;
  for (let d = end; d > 0; d--) {
    const prev = trace[d], at = (k: number) => prev[k + d + 1];
    const k = x - y;
    const pk = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
    const px = at(pk), py = px - pk;
    while (x > px && y > py) { ops.push(0); x--; y--; }
    ops.push(x === px ? 2 : 1);
    x = px; y = py;
  }
  while (x > 0 && y > 0) { ops.push(0); x--; y--; }
  budget.left -= kept;
  return Uint8Array.from(ops.reverse());
}

/* every line of a removed, then every line of b added */
const whole = (n: number, m: number) => { const o = new Uint8Array(n + m); o.fill(1, 0, n); o.fill(2, n); return o; };

/* the lines that occur once in a and once in b, as pairs of positions in a's order, cut to the longest run whose
   positions in b increase too (patience sorting: each pile's top is the smallest b position that ends a run of its
   length; a pair remembers the top of the pile before it) */
function anchors(a: Int32Array, b: Int32Array): Array<[number, number]> {
  const inA = new Map<number, number>(), inB = new Map<number, number>();
  a.forEach((v, i) => inA.set(v, inA.has(v) ? -1 : i));
  b.forEach((v, j) => inB.set(v, inB.has(v) ? -1 : j));
  const pairs: Array<[number, number]> = [];
  a.forEach((v, i) => { const j = inB.get(v); if (inA.get(v) === i && j !== undefined && j >= 0) pairs.push([i, j]); });
  const tops: number[] = [], back = new Int32Array(pairs.length);
  pairs.forEach(([, j], p) => {
    let lo = 0, hi = tops.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (pairs[tops[mid]][1] < j) lo = mid + 1; else hi = mid; }
    back[p] = lo > 0 ? tops[lo - 1] : -1;
    tops[lo] = p;
  });
  const run: Array<[number, number]> = [];
  for (let p = tops.length ? tops[tops.length - 1] : -1; p >= 0; p = back[p]) run.push(pairs[p]);
  return run.reverse();
}

/* the middle's edit script: the fewest removals and additions when the search fits its limit; else kept on the unique
   lines both sides share in order, each gap between them searched on its own and taken whole when it still does not
   fit. The gaps share one budget, as large as the first search's, so the whole comparison costs at most about twice
   that; with no such lines, the middle is taken whole at once */
function align(a: Int32Array, b: Int32Array): Uint8Array {
  if (!a.length || !b.length) return whole(a.length, b.length);
  const exact = editScript(a, b);
  if (exact) return exact;
  const marks = anchors(a, b);
  if (!marks.length) return whole(a.length, b.length);
  const budget = { left: TRACE_LIMIT };
  const gap = (x: Int32Array, y: Int32Array) => (x.length && y.length && budget.left > 0 ? editScript(x, y, budget) ?? whole(x.length, y.length) : whole(x.length, y.length));
  const out: number[] = [];
  let i0 = 0, j0 = 0;
  for (const [i, j] of marks) {
    for (const op of gap(a.subarray(i0, i), b.subarray(j0, j))) out.push(op);
    out.push(0);
    i0 = i + 1; j0 = j + 1;
  }
  for (const op of gap(a.subarray(i0), b.subarray(j0))) out.push(op);
  return Uint8Array.from(out);
}

/** Compares two texts line by line and gives the rows of a DiffView, with line numbers from 1 on each side. CR LF and
    CR are read as LF; a final newline makes no extra row; empty text has no lines, so a comparison with empty text is
    all added or all removed. In each run of changes, the first removed and added lines pair up as changed rows (as
    many as the shorter side has) and the rest stay removed or added. Repeated lines are matched in order. The rows are
    the fewest removals and additions, except past a size limit (thousands of removals and additions in all, on either side or both), where the
    alignment is approximate: the lines that occur once on each side, in an order both share, are kept as unchanged,
    the changes between them are found as before, and a stretch still too long is paired in order (a pair of equal
    lines stays unchanged).
    @param before the text before the change
    @param after the text after it
    @returns the rows, in order */
export function diffLines(before: string, after: string): DiffRow[] {
  const a = linesOf(before), b = linesOf(after);
  /* the lines as ids, so the search compares numbers */
  const ids = new Map<string, number>();
  const id = (s: string) => { let i = ids.get(s); if (i === undefined) { i = ids.size; ids.set(s, i); } return i; };
  const ai = Int32Array.from(a, id), bi = Int32Array.from(b, id);
  /* the lines both start and end with are kept as they are; only the middle is searched */
  let head = 0;
  while (head < a.length && head < b.length && ai[head] === bi[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && ai[a.length - 1 - tail] === bi[b.length - 1 - tail]) tail++;
  const midA = ai.subarray(head, a.length - tail), midB = bi.subarray(head, b.length - tail);
  const mid = align(midA, midB);
  const ops = new Uint8Array(head + mid.length + tail);
  ops.set(mid, head);

  const rows: DiffRow[] = [];
  let x = 0, y = 0;
  let gone: number[] = [], come: number[] = [];
  /* a run of changes: removals and additions pair up in order, the rest stay as they are; a pair of equal lines (a gap
     taken whole past the search's limit can hold one) is an unchanged row, not a change */
  const flush = () => {
    const pairs = Math.min(gone.length, come.length);
    for (let i = 0; i < pairs; i++) {
      const x = a[gone[i]], y = b[come[i]], beforeNumber = gone[i] + 1, afterNumber = come[i] + 1;
      rows.push(x === y ? { kind: 'same', text: x, beforeNumber, afterNumber } : { kind: 'changed', before: x, after: y, beforeNumber, afterNumber });
    }
    for (let i = pairs; i < gone.length; i++) rows.push({ kind: 'removed', before: a[gone[i]], beforeNumber: gone[i] + 1 });
    for (let i = pairs; i < come.length; i++) rows.push({ kind: 'added', after: b[come[i]], afterNumber: come[i] + 1 });
    gone = []; come = [];
  };
  for (const op of ops) {
    if (op === 0) {
      if (gone.length || come.length) flush();
      rows.push({ kind: 'same', text: a[x], beforeNumber: x + 1, afterNumber: y + 1 });
      x++; y++;
    } else if (op === 1) gone.push(x++);
    else come.push(y++);
  }
  flush();
  return rows;
}
