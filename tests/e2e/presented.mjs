// What reached the screen during a sample, by Chromium's own account (#253). Not a suite: perf.mjs uses it.
//
// The rAF sampler in perf.mjs counts a frame as dropped when two callbacks' frame times are more than 25 ms apart.
// That misses what the compositor does on its own, and counts frames that were not lost: when the main thread runs
// one frame behind and catches up, the frame time jumps two vsyncs while every vsync still showed a new frame.
// Chromium records each frame opportunity (a BeginFrame) in a `PipelineReporter` trace event (category
// `disabled-by-default-devtools.timeline.frame`), with what became of it: presented with every update, presented
// with some update missing (partial: the compositor drew, the main thread's part came later), dropped, or nothing to
// draw.
//
// One opportunity (its layer tree, frame source and sequence, in the renderer that marked the sample) may have
// several reporters: the main one and a fork, made when a new BeginFrame arrives while the main thread still works on
// an earlier one. A presentation, whole or partial, supersedes a drop: a fork dropped while the main reporter
// presented the frame did not leave the screen without a new frame. A drop beside "nothing to draw" stays a drop.
// Only drops Chromium marks as affecting smoothness count against a sample.
export const CATEGORIES = ['disabled-by-default-devtools.timeline.frame', 'blink.user_timing'];
export const FROM = 'sg-presented-from', TO = 'sg-presented-to';
const STATES = new Set(['STATE_DROPPED', 'STATE_NO_UPDATE_DESIRED', 'STATE_PRESENTED_PARTIAL', 'STATE_PRESENTED_ALL']);
const num = (x) => typeof x === 'number' && Number.isFinite(x);
const show = (x) => { try { return JSON.stringify(x)?.slice(0, 160) ?? String(x); } catch { return String(x); } };

/* the opportunities of one sample, and which of them are the measured layer tree's. The marks are the sample's first
   and last frame times; a frame's reporter begins within a fraction of a millisecond of its frame time, on either
   side, so the window is [first frame - 1 ms, last frame - 1 ms): the first frame's reporter in, the last's out.
   The measured layer tree is the stream (layer tree and frame source) that reported the first frame.
   The record is not judged (`invalid`) when it cannot be read whole: marks missing, doubled, out of order or not of
   one renderer, a reporter without the fields or the id this reads, one in the window that never ended, or frames
   missing. A reporter is written when its frame is settled, so a frame still open when tracing stopped can be absent
   altogether. Chromium reports every BeginFrame while the page asks for frames (the sampler does throughout),
   numbered in sequence for each stream: so a sequence missing in a stream, no reporter for the first frame, or more
   than a frame (at the rate there, and 15 % for timing) between the measured tree's last reporter and the window's
   end, means the record is incomplete. Not handled yet, and so not judged: a stream that hands over to another
   within the sample, and BeginFrames Chromium throttles without a reporter (#253) */
const EDGE = 1000;
export function opportunities(events) {
  const marks = (name) => events.filter((e) => e?.name === name && e.ph !== 'M');
  const froms = marks(FROM), tos = marks(TO);
  if (froms.length !== 1 || tos.length !== 1) return { invalid: `the sample marks are missing or doubled (${froms.length} from, ${tos.length} to)` };
  const [from] = froms, [to] = tos;
  if (!['I', 'i', 'R'].includes(from.ph) || !['I', 'i', 'R'].includes(to.ph) || !num(from.pid) || from.pid !== to.pid || !num(from.ts) || !num(to.ts) || to.ts <= from.ts) return { invalid: 'the sample marks are not one window of one renderer' };
  const pid = from.pid, lo = from.ts - EDGE, hi = to.ts - EDGE;
  const reporters = events.filter((x) => x?.name === 'PipelineReporter');
  const stray = reporters.find((x) => !num(x.pid) || !num(x.ts));
  if (stray) return { invalid: `a reporter without a renderer or a time: ${show(stray)}` };
  /* nestable async events: an id is reused and its spans nest, so an end closes the latest open begin of its id (of
     the same scope and type: local 17 is not local "17") */
  const open = new Map(), slots = new Map();
  for (const e of reporters.filter((x) => x.pid === pid).sort((a, b) => a.ts - b.ts)) {
    const [scope, value] = e.id2?.local !== undefined ? ['local', e.id2.local] : e.id2?.global !== undefined ? ['global', e.id2.global] : ['id', e.id];
    if (!(typeof value === 'string' || num(value))) return { invalid: `a reporter without an id: ${show(e)}` };
    const id = JSON.stringify([scope, typeof value, value]);
    const stack = open.get(id) ?? open.set(id, []).get(id);
    if (e.ph === 'e') { stack.pop(); continue; }
    if (e.ph !== 'b') continue;
    const inside = e.ts >= lo && e.ts < hi;
    stack.push(inside);
    if (!inside) continue;
    const r = e.args?.frame_reporter;
    if (!r || !STATES.has(r.state) || !num(r.frame_sequence) || !num(r.frame_source) || !num(r.layer_tree_host_id) || typeof r.affects_smoothness !== 'boolean') return { invalid: `a reporter without the fields this reads: ${show(r ?? e.args)}` };
    const k = `${r.layer_tree_host_id}/${r.frame_source}/${r.frame_sequence}`;
    const s = slots.get(k) ?? { ts: e.ts, stream: `${r.layer_tree_host_id}/${r.frame_source}`, sequence: r.frame_sequence, presented: false, partial: false, dropped: false, smoothDrop: false, smoothPartial: false, reporters: [] };
    s.ts = Math.min(s.ts, e.ts);
    s.reporters.push(r.state.replace('STATE_', '').toLowerCase() + (r.frame_type === 'FORKED' ? ' (fork)' : ''));
    if (r.state === 'STATE_PRESENTED_ALL') s.presented = true;
    if (r.state === 'STATE_PRESENTED_PARTIAL') { s.partial = true; s.smoothPartial ||= r.affects_smoothness; }
    if (r.state === 'STATE_DROPPED') { s.dropped = true; s.smoothDrop ||= r.affects_smoothness; }
    slots.set(k, s);
  }
  const unended = [...open.values()].flat().filter(Boolean).length;
  if (unended) return { invalid: `${unended} reporter(s) in the window never ended (the trace stopped too early)` };
  if (!slots.size) return { invalid: 'no frame reporters in the window' };
  const list = [...slots.values()].sort((a, b) => a.ts - b.ts).map(({ presented, partial, dropped, smoothDrop, smoothPartial, ...s }) => ({
    ...s,
    state: presented ? 'presented' : partial ? 'partial' : dropped ? 'dropped' : 'none',
    smooth: presented ? false : partial ? smoothPartial : smoothDrop,
  }));
  const streams = Map.groupBy(list, (s) => s.stream);
  for (const [stream, slots] of streams) {
    const seq = slots.map((s) => s.sequence).sort((a, b) => a - b), missing = seq.at(-1) - seq[0] + 1 - seq.length;
    if (missing) return { invalid: `frames missing from the record: ${missing} of ${stream}'s sequence` };
  }
  const firstFrame = list.filter((s) => s.ts < lo + 2 * EDGE);
  if (new Set(firstFrame.map((s) => s.stream)).size !== 1) return { invalid: `frames missing from the record: ${firstFrame.length ? 'two streams' : 'nothing'} reported the first frame` };
  const tree = firstFrame[0].stream, measured = streams.get(tree);
  if (measured.length < 2) return { invalid: `frames missing from the record: one frame from ${tree}` };
  const [prev, last] = measured.slice(-2), tail = to.ts - last.ts, each = last.ts - prev.ts;
  if (tail > each * 1.15) return { invalid: `frames missing from the record: ${(tail / 1000).toFixed(1)} ms between ${tree}'s last frame and the sample's (a frame is ${(each / 1000).toFixed(1)} ms)` };
  return { from: from.ts, to: to.ts, tree, slots: list };
}

/* the sample's verdict: no dropped opportunity that affects smoothness, in any stream, and no long task. Partial
   opportunities are counted, not judged; `rawPartial` counts every partial reporter, forks and those Chromium does not
   count for smoothness included. `long`: the long tasks' start times, in ms from the sample's first frame time.
   `first`: the design language's exception for a first action on the page (section 3, the measurements): one stall
   of the measured layer tree (consecutive dropped opportunities) that begins within its first three opportunities and
   is over within 100 ms (by its next opportunity not dropped), no drop elsewhere, and at most one long task, starting
   within the opening (the first three opportunities, through that stall) */
export function judge(events, { first = false, long = [] } = {}) {
  const o = opportunities(events);
  if (o.invalid) return { ...o, pass: false };
  const bad = (s) => s.smooth && s.state === 'dropped';
  const dropped = o.slots.filter(bad).length, partial = o.slots.filter((s) => s.smooth && s.state === 'partial').length;
  const rawPartial = o.slots.reduce((n, s) => n + s.reporters.filter((r) => r.startsWith('presented_partial')).length, 0);
  const tree = o.slots.filter((s) => s.stream === o.tree), stalls = [];
  tree.forEach((s, i) => {
    if (!bad(s)) return;
    const last = stalls.at(-1);
    if (last && last.end === i - 1) { last.end = i; last.until = s.ts; } else stalls.push({ start: i, end: i, at: s.ts, until: s.ts });
  });
  const over = (s) => tree[s.end + 1]?.ts;
  const elsewhere = o.slots.filter((s) => s.stream !== o.tree && bad(s)).length;
  const warmUp = first && stalls.length === 1 && !elsewhere && stalls[0].start < 3 && over(stalls[0]) !== undefined && (over(stalls[0]) - stalls[0].at) / 1000 <= 100 + 0.5;
  const opening = Math.max(tree[Math.min(3, tree.length - 1)].ts, warmUp ? over(stalls[0]) : -Infinity);
  const longOk = long.length === 0 || (first && long.length === 1 && long[0] >= 0 && o.from + long[0] * 1000 < opening);
  const pass = (dropped === 0 || warmUp) && longOk;
  return { pass, warmUp, opportunities: o.slots.length, dropped, partial, rawPartial, stalls: stalls.length, long: long.length };
}
