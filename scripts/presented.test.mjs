// node --test scripts/presented.test.mjs — how tests/e2e/presented.mjs reads Chromium's frame reporters for perf.mjs
// (#253): one frame opportunity counts once, by whether anything was presented; only the sample's window and renderer
// count; a record it cannot read whole is not judged; and a first press may stall once, early and briefly.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FROM, TO, judge, opportunities } from '../tests/e2e/presented.mjs';

const PID = 7, MS = 1000, F = 16.7;
const mark = (name, ms, pid = PID) => ({ name, ph: 'I', pid, ts: ms * MS, args: {} });
let nextId = 1;
/* a reporter span: begins at `ms`, ends 5 ms later, on an id that later spans may reuse, as Chromium's do */
function reporter(ms, state, { sequence = 100 + Math.round(ms / F), smooth = true, forked = false, pid = PID, host = 2, source = 1, end = true, id } = {}) {
  const id2 = { local: `0x${(id ?? nextId++).toString(16)}` };
  const args = { frame_reporter: { state: `STATE_${state}`, frame_sequence: sequence, frame_source: source, layer_tree_host_id: host, affects_smoothness: smooth, ...(forked ? { frame_type: 'FORKED' } : {}) } };
  return [{ name: 'PipelineReporter', ph: 'b', pid, ts: ms * MS, id2, args }, ...(end ? [{ name: 'PipelineReporter', ph: 'e', pid, ts: (ms + 5) * MS, id2, args: {} }] : [])];
}
/* one opportunity per frame, `states[i]` at frame i (P presented, H partial, D dropped, d dropped but not counted for
   smoothness, N nothing to draw); a sample is such a stream with its window ending one frame after the last, and
   `extra` spans added as they are */
const STATE = { P: 'PRESENTED_ALL', H: 'PRESENTED_PARTIAL', D: 'DROPPED', d: 'DROPPED', N: 'NO_UPDATE_DESIRED' };
const stream = (states, { offset = 0, ...opts } = {}) => [...states].map((c, i) => reporter(offset + i * F, STATE[c], { sequence: 100 + i, ...opts, smooth: c !== 'd' }));
function sample(states, ...extra) {
  const spans = stream(states);
  return [mark(FROM, 0), ...spans.flat(), ...extra.flat(Infinity), mark(TO, states.length * F)];
}
const end = (id, ms) => ({ name: 'PipelineReporter', ph: 'e', pid: PID, ts: ms * MS, id2: { local: `0x${id.toString(16)}` }, args: {} });

test('every frame presented passes, and the count is of frame opportunities', () => {
  assert.deepEqual(judge(sample('PPPPPP')), { pass: true, warmUp: false, opportunities: 6, dropped: 0, partial: 0, rawPartial: 0, stalls: 0, long: 0 });
});

test('a dropped frame that affects smoothness fails the sample; one that does not is left out', () => {
  assert.equal(judge(sample('PPPDPP')).pass, false);
  assert.equal(judge(sample('PPPdPP')).pass, true);
});

test('reporters of one opportunity: a whole presentation over a partial one, and a smooth drop kept beside others', () => {
  const both = opportunities(sample('PPPPPP', reporter(2 * F, 'PRESENTED_PARTIAL', { forked: true }))).slots[2];
  assert.deepEqual([both.state, both.smooth], ['presented', false]);
  const partialFirst = opportunities(sample('PPHPPP', reporter(2 * F + 1, 'PRESENTED_ALL', { sequence: 102 }))).slots[2];
  assert.equal(partialFirst.state, 'presented');
  const drops = judge(sample('PPDPPP', reporter(2 * F + 1, 'DROPPED', { sequence: 102, smooth: false })));
  assert.deepEqual([drops.dropped, drops.opportunities], [1, 6], 'a later drop that does not count leaves the one that does');
  const drops2 = judge(sample('PPdPPP', reporter(2 * F + 1, 'DROPPED', { sequence: 102 })));
  assert.equal(drops2.dropped, 1, 'and the other way round');
});

test('a presentation supersedes a fork that dropped; nothing to draw does not', () => {
  assert.equal(judge(sample('PPPPPP', reporter(3 * F, 'DROPPED', { forked: true }))).pass, true, 'presented and a dropped fork');
  assert.equal(judge(sample('PPPPPP', reporter(3 * F, 'DROPPED', { forked: true }))).opportunities, 6);
  assert.equal(judge(sample('PPPHPP', reporter(3 * F, 'DROPPED', { forked: true }))).pass, true, 'partial and a dropped fork');
  assert.equal(judge(sample('PPPNPP', reporter(3 * F, 'DROPPED', { forked: true }))).pass, false, 'nothing to draw and a dropped fork');
});

test('an opportunity is its layer tree, frame source and sequence, not the sequence alone', () => {
  const host = judge(sample('PPPPPP', stream('PPDPP', { host: 3, offset: 5 })));
  assert.equal(host.opportunities, 11);
  assert.equal(host.dropped, 1);
  assert.equal(judge(sample('PPPPPP', stream('PPDPP', { source: 9, offset: 5 }))).dropped, 1);
  assert.match(judge(sample('PPPPPP', stream('PPPPP', { host: 3 }))).invalid, /two streams/, 'two streams at the first frame: which is measured is not known');
});

test('partial frames are counted and reported, not failed; every partial reporter is counted apart', () => {
  const r = judge(sample('PPHPPP', reporter(4 * F, 'PRESENTED_PARTIAL', { forked: true }), reporter(5 * F, 'PRESENTED_PARTIAL', { forked: true, smooth: false })));
  assert.equal(r.pass, true);
  assert.equal(r.partial, 1);
  assert.equal(r.rawPartial, 3);
});

test('only reporters that began inside the window, in the renderer that marked it', () => {
  const r = judge(sample('PPPPPP', reporter(-5, 'DROPPED', { sequence: 1 }), reporter(6 * F, 'DROPPED'), stream('PPDPPP', { pid: 9, source: 5 })));
  assert.equal(r.pass, true);
  assert.equal(r.opportunities, 6);
});

test('frames missing from the record, inside or at either end of the window, leave the sample unjudged', () => {
  const inside = sample('PPPPPP').filter((e) => !(e.name === 'PipelineReporter' && e.ts === 3 * F * MS));
  assert.match(judge(inside).invalid, /missing from the record/);
  const only = (frames, to) => [mark(FROM, 0), ...frames.map((i) => reporter(i * F, 'PRESENTED_ALL')).flat(), mark(TO, to * F)];
  assert.match(judge(only([0, 1, 2, 3], 6)).invalid, /missing from the record/, 'the end');
  assert.match(judge(only([2, 3, 4, 5], 6)).invalid, /missing from the record/, 'the start');
  /* a frame missing at the end that leaves less than one and a half frames: the window ends 7.5 ms past a frame */
  const late = [mark(FROM, 0), ...[0, 1, 2, 3, 4].map((i) => reporter(i * F, 'PRESENTED_ALL')).flat(), mark(TO, 5 * F + 7.5)];
  assert.match(judge(late).invalid, /missing from the record/, 'near the end');
  const everyOther = [mark(FROM, 0), ...[0, 1, 2, 3, 4, 5].map((i) => reporter(i * F, 'PRESENTED_ALL', { sequence: 100 + 2 * i })).flat(), mark(TO, 6 * F)];
  assert.match(judge(everyOther).invalid, /sequence/, 'every other sequence missing');
  const hole = sample('PPPPPP').filter((e) => !(e.name === 'PipelineReporter' && e.ts === 3 * F * MS));
  assert.match(judge([...hole, ...stream('PPPPP', { host: 3, offset: 5 }).flat()]).invalid, /missing from the record/, 'another stream does not fill a hole');
  const noFirst = sample('PPPPPP').filter((e) => !(e.name === 'PipelineReporter' && e.ts === 0));
  assert.match(judge(noFirst).invalid, /missing from the record/, 'the first frame');
});

test('a reporter begins a hair before or after its frame time: the first frame is in the window, the last out', () => {
  for (const shift of [-0.05, 0.05]) {
    const events = [mark(FROM, 0), ...[0, 1, 2, 3, 4, 5, 6].map((i) => reporter(i * F + shift, 'PRESENTED_ALL')).flat(), mark(TO, 6 * F)];
    const o = opportunities(events);
    assert.equal(o.invalid, undefined, `shifted ${shift} ms`);
    assert.equal(o.slots.length, 6, `shifted ${shift} ms`);
  }
});

test('a stream that changes its rate on the way is still whole', () => {
  const fast = [0, 1, 2, 3].map((i) => reporter(i * 8.35, 'PRESENTED_ALL', { sequence: 100 + i }));
  const slow = [0, 1, 2, 3].map((i) => reporter(4 * 8.35 + i * F, 'PRESENTED_ALL', { sequence: 104 + i }));
  assert.equal(judge([mark(FROM, 0), ...fast.flat(), ...slow.flat(), mark(TO, 4 * 8.35 + 4 * F)]).invalid, undefined);
});

test('a reporter in the window that never ended leaves the sample unjudged; one after the window does not', () => {
  assert.match(judge(sample('PPPPPP', reporter(2 * F + 1, 'PRESENTED_ALL', { sequence: 900, end: false }))).invalid, /never ended/);
  assert.equal(judge(sample('PPPPPP', reporter(7 * F, 'PRESENTED_ALL', { end: false }))).invalid, undefined);
});

test('an end closes a begin of its own id scope and type, in time order however the events arrive', () => {
  const local = reporter(F, 'PRESENTED_ALL', { end: false }), global = { name: 'PipelineReporter', ph: 'e', pid: PID, ts: 2 * F * MS, id2: { global: local[0].id2.local }, args: {} };
  assert.match(judge(sample('PPPPPP', local, global)).invalid, /never ended/, 'a global end does not close a local begin');
  /* a nested pair given end first: by time, the inner begin is closed by the first end */
  const outer = reporter(F, 'PRESENTED_ALL', { id: 6000, end: false }), inner = reporter(F + 2, 'PRESENTED_ALL', { id: 6000, sequence: 101, end: false });
  const events = sample('PPPPPP', end(6000, F + 4), end(6000, F + 8), inner, outer);
  assert.equal(judge(events).invalid, undefined);
  assert.match(judge(sample('PPPPPP', end(6000, F + 4), inner, outer)).invalid, /never ended/);
});

test('an end closes a begin of its own id type: 17 is not "17"', () => {
  const begin = reporter(F, 'PRESENTED_ALL', { end: false });
  begin[0].id2 = { local: 17 };
  const events = sample('PPPPPP', begin, { name: 'PipelineReporter', ph: 'e', pid: PID, ts: 2 * F * MS, id2: { local: '17' }, args: {} });
  assert.match(judge(events).invalid, /never ended/);
});

test('spans that reuse an id and nest are paired innermost first', () => {
  /* two begins on one id, then one end: the later begin (after the window) is the one it closes */
  const events = sample('PPPPPP', reporter(F, 'PRESENTED_ALL', { id: 5000, end: false }), reporter(7 * F, 'PRESENTED_ALL', { id: 5000, end: false }));
  assert.match(judge([...events, end(5000, 8 * F)]).invalid, /never ended/);
  assert.equal(judge([...events, end(5000, 8 * F), end(5000, 9 * F)]).invalid, undefined);
});

test('marks missing, doubled, out of order or from two renderers are not judged', () => {
  const events = sample('PPPPPP');
  assert.match(judge(events.filter((e) => e.name !== FROM)).invalid, /marks/);
  assert.match(judge([...events, mark(TO, 200)]).invalid, /marks/);
  assert.match(judge(events.map((e) => (e.name === TO ? { ...e, ts: -1 } : e))).invalid, /marks/);
  assert.match(judge(events.map((e) => (e.name === TO ? { ...e, pid: 9 } : e))).invalid, /marks/);
  assert.match(judge(events.map(({ pid, ...e }) => e)).invalid, /renderer|marks/, 'no renderer at all');
  assert.equal(judge([...events, { name: TO, ph: 'M', pid: PID, ts: 0, args: {} }]).invalid, undefined, 'metadata is not a mark');
  assert.match(judge(events.map((e) => (e.name === TO ? { ...e, ph: 'X' } : e))).invalid, /marks/, 'a mark is an instant');
});

test('reporters without the fields this reads are not judged, and saying so does not throw', () => {
  assert.match(judge(sample('PP', reporter(F + 1, 'SOMETHING_NEW', { sequence: 900 }))).invalid, /fields/);
  for (const field of ['affects_smoothness', 'layer_tree_host_id', 'frame_source', 'frame_sequence']) {
    const r = reporter(F + 1, 'PRESENTED_ALL', { sequence: 900 }); delete r[0].args.frame_reporter[field];
    assert.match(judge(sample('PP', r)).invalid, /fields/, field);
  }
  const noArgs = reporter(F + 1, 'PRESENTED_ALL', { sequence: 900 }); delete noArgs[0].args;
  assert.match(judge(sample('PP', noArgs)).invalid, /fields/);
  const noId = reporter(F + 1, 'PRESENTED_ALL', { sequence: 900 }); delete noId[0].id2;
  assert.match(judge(sample('PP', noId)).invalid, /id/);
  const nullId = reporter(F + 1, 'PRESENTED_ALL', { sequence: 900 }); delete nullId[0].id2; nullId[0].id = null;
  assert.match(judge(sample('PP', nullId)).invalid, /id/);
  const noPid = reporter(F, 'DROPPED', { forked: true }); delete noPid[0].pid;
  assert.match(judge(sample('PPN', noPid)).invalid, /renderer/, 'a reporter of no renderer');
  assert.match(judge([mark(FROM, 0), mark(TO, 50)]).invalid, /no frame reporters/);
});

test('a first press may stall once, within its first three frames and for at most 100 ms', () => {
  const r = judge(sample('PDDDPP'), { first: true });
  assert.deepEqual([r.pass, r.warmUp], [true, true]);
  assert.equal(judge(sample('PDDDPP')).pass, false, 'not a first press');
  assert.equal(judge(sample('PPPPDP'), { first: true }).pass, false, 'after the first three frames');
  assert.equal(judge(sample('PDPDPP'), { first: true }).pass, false, 'two stalls');
  assert.equal(judge(sample('DDDDDDP'), { first: true }).pass, true, 'six frames: 100 ms');
  assert.equal(judge(sample('DDDDDDDP'), { first: true }).pass, false, 'seven frames: longer than 100 ms');
  const over = (ms) => [mark(FROM, 0), reporter(0, 'DROPPED'), reporter(ms, 'PRESENTED_ALL', { sequence: 101 }), reporter(ms + F, 'PRESENTED_ALL', { sequence: 102 }), reporter(ms + 2 * F, 'PRESENTED_ALL', { sequence: 103 })].flat().concat(mark(TO, ms + 3 * F));
  assert.equal(judge(over(100.4), { first: true }).pass, true, 'over 100.4 ms after it began');
  assert.equal(judge(over(100.6), { first: true }).pass, false, 'over 100.6 ms after it began');
  assert.equal(judge(sample('PDDDDDD'), { first: true }).pass, false, 'never over within the sample');
  const other = stream('PPPPPPPP', { host: 3, offset: 3 });
  assert.equal(judge(sample('PPDPPP', other), { first: true }).pass, true, 'a healthy layer tree beside it changes nothing');
  assert.equal(judge(sample('PDDDDDDDP', other), { first: true }).pass, false, 'nor does it end a stall early');
  assert.equal(judge(sample('PDPPPP', stream('PPDPP', { host: 3, offset: 5 })), { first: true }).pass, false, 'a drop in another layer tree is not excused');
});

test('long tasks fail a sample; a first press may have one, starting in its opening', () => {
  assert.equal(judge(sample('PPPPPP'), { long: [10] }).pass, false, 'not a first press');
  assert.equal(judge(sample('PPPPPP'), { first: true, long: [10] }).pass, true, 'in the first three frames, no stall');
  assert.equal(judge(sample('PPPPPP'), { first: true, long: [3 * F + 1] }).pass, false, 'after the first three frames');
  assert.equal(judge(sample('PPPPPP'), { first: true, long: [3 * F] }).pass, false, 'at the start of the fourth frame');
  assert.equal(judge(sample('PPPPPP'), { first: true, long: [5, 10] }).pass, false, 'two long tasks');
  assert.equal(judge(sample('PPPPPP'), { first: true, long: [3 * F - 1] }).pass, true, 'just inside the first three frames');
  assert.equal(judge(sample('PDDDDPPP'), { first: true, long: [4 * F + 1] }).pass, true, 'inside the stall, past the third frame');
  assert.equal(judge(sample('PDDDDPPP'), { first: true, long: [6 * F] }).pass, false, 'after the stall');
});

test('the window comes from the marks, in the trace clock', () => {
  const o = opportunities(sample('PPP'));
  assert.equal(o.from, 0);
  assert.equal(o.to, 3 * F * MS);
  assert.deepEqual(o.slots.map((s) => s.state), ['presented', 'presented', 'presented']);
});
