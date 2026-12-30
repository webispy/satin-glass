// node scripts/e2e-times.mjs [--write] <log>... — how long each e2e suite takes, from the `=== PASS <suite> · <engine>
// … (<seconds>s)` lines of the logs given, one line a suite as tests/e2e/times.json holds them. `--write` puts them
// into that file, which tests/e2e/run.mjs deals the shares by (E2E_SHARD) and scripts/ci-plan.mjs sizes a pull
// request's jobs by; a suite no log has keeps its number.
//
// To refresh the file, take a run or more of CI on main (the numbers are to be a CI runner's, two suites at a time in
// Chromium and one in the others):
//   gh run view <id> --log > run.log; node scripts/e2e-times.mjs --write run.log
// A suite CI has not run yet can go in from a local run (tests/e2e/last-run.log). Refresh it when the shares of a run
// end minutes apart, or a suite has grown or shrunk by much; a stale number costs time, never a check.
//
// Of a suite's lines in one log the first counts (a suite that failed runs again, alone); of several logs, the median.
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const FILE = new URL('../tests/e2e/times.json', import.meta.url);
/* a suite's label, `<suite> · <engine and which part>` as run.mjs makes it, in its two halves; a timing suite's has no
   engine (it runs in Chromium) */
export const halves = (label) => { const i = label.indexOf(' · '); return i < 0 ? [label, 'chromium'] : [label.slice(0, i), label.slice(i + 3)]; };

/* { suite: { 'chromium 1/3': seconds } } from the text of each log */
export function timesIn(logs) {
  const seen = {};
  for (const text of logs) {
    const first = new Set();
    for (const [, label, secs] of text.matchAll(/=== (?:PASS|FAIL)  (.+?)  \((\d+)s\)/g)) {
      if (first.has(label)) continue;
      first.add(label);
      const [suite, part] = halves(label);
      ((seen[suite] ??= {})[part] ??= []).push(+secs);
    }
  }
  const median = (xs) => { const s = xs.toSorted((a, b) => a - b), m = s.length >> 1; return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };
  return Object.fromEntries(Object.entries(seen).map(([suite, parts]) => [suite, Object.fromEntries(Object.entries(parts).map(([p, xs]) => [p, median(xs)]))]));
}
/* the times known with those just read put in, and the same as the file's text: a line a suite, in order */
export const merged = (known, read) => Object.fromEntries([...new Set([...Object.keys(known), ...Object.keys(read)])].sort().map((s) => {
  const parts = { ...known[s], ...read[s] };
  return [s, Object.fromEntries(Object.keys(parts).sort().map((p) => [p, parts[p]]))];
}));
export const written = (times) => `{\n${Object.entries(times).map(([s, parts]) => `  ${JSON.stringify(s)}: { ${Object.entries(parts).map(([p, n]) => `${JSON.stringify(p)}: ${n}`).join(', ')} }`).join(',\n')}\n}\n`;

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const write = process.argv.includes('--write'), logs = process.argv.slice(2).filter((a) => a !== '--write');
  const read = timesIn(logs.map((f) => readFileSync(f, 'utf8')));
  if (!Object.keys(read).length) { console.error('no suite in the logs given: node scripts/e2e-times.mjs [--write] <log>...'); process.exit(1); }
  if (write) writeFileSync(FILE, written(merged(JSON.parse(readFileSync(FILE, 'utf8')), read)));
  else process.stdout.write(written(read));
}
