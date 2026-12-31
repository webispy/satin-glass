// node scripts/ci-plan.mjs — CI's e2e plan (.github/workflows/ci.yml): which e2e jobs run, as a GitHub Actions matrix.
//
// A pull request runs, in Chromium, only the suites of what it changes: tests/e2e/affected.mjs picks them (the
// exports its changed lines reach, and those that render them or read their contexts; what it cannot trace by
// component falls back to e2e:changed's categories, or to every suite). The suites that cover every page (render
// matrix, axe, edge cases, the sweep …) are left to main. A pull request that changes nothing the e2e suites look at
// (docs prose, the CHANGELOG) runs none. When all it changes reaches only some docs pages (a docs page or example, an
// export not on every page), the suites that walk every page walk only those (`pages`, E2E_PAGES; affected.mjs says
// when it cannot narrow). The suites picked are split into one to eight jobs by their estimated time, which counts
// the pages.
// On main, and when run by hand, the full run split by engine as before: Chromium with the setting variants and
// English in six jobs, WebKit and Firefox in five each: Firefox two suites of checks at a time and its motion
// suites one, WebKit one suite at a time.
//
// `--inert`, first and without the workspace installed: on a pull request whose every changed file is prose the suites
// never read (Markdown, docs/, LICENSE, the issue and pull request templates), writes `inert=1`, so CI skips the
// install and the plan.
//
// Environment: EVENT (github.event_name), ENGINES (the dispatch input), BASE (the pull request's base commit),
// GITHUB_OUTPUT. Writes `matrix` (JSON) and `run` ('1' when there are e2e jobs) and prints what it decided and why.
import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

const out = (k, v) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };
const pr = process.env.EVENT === 'pull_request';
if (process.argv.includes('--inert')) {
  if (!pr) process.exit(0);
  const r = spawnSync('git', ['diff', '--name-only', '--no-renames', process.env.BASE], { encoding: 'utf8' });
  if (r.status !== 0) { console.error(r.stderr); process.exit(1); }
  const files = r.stdout.split('\n').filter(Boolean);
  const inert = files.length > 0 && files.every((f) => /\.md$|^docs\/|^LICENSE$|^packages\/[^/]+\/LICENSE$|^\.github\/(ISSUE_TEMPLATE\/|PULL_REQUEST_TEMPLATE)/.test(f));
  console.log(inert ? `only prose changed (${files.join(', ')}): no e2e jobs` : `${files.length} file(s) changed: plan the e2e jobs`);
  if (inert) { out('inert', '1'); out('matrix', JSON.stringify({ include: [{ engine: 'none' }] })); out('run', ''); }
  process.exit(0);
}
const of = { chromium: 6, webkit: 5, firefox: 5 };
/* WebKit and Firefox draw slower on a shared runner: their motion suites run one at a time there, in more jobs.
   The suites of checks (those that count frames are with the motion suites: run.mjs): two at a time in Firefox,
   whose five jobs then took 3,747 s for 5,868 s (run 52870504903 against 52864473366, one commit apart), no suite
   failing first. Not in WebKit: two of the suites that walk every page took more than twice as long each side by
   side, and one ran out of its time (#862) */
const jobs = { webkit: '1', firefox: '2' };
const motion = { webkit: '1', firefox: '1' };
/* Left out permanently, not while waiting for a fix: WebKit on the Linux runner stops drawing for 60-200 ms as each
   wheel turn starts and draws frames far apart after it (Chromium and Firefox on the same runner draw every 16.7 ms).
   The wheel lens's squeeze is a spring that advances at most 1/30 s a frame (wheel.tsx), while its hold ends on the
   first frame at or after an elapsed-time deadline. With gaps longer than 1/30 s, the lens is less squeezed when it
   lets go, comes to rest later, and shows fewer frames than the fixed-time checks in spec/wheel-motion.spec.mjs expect (in the
   CI image on 2026-12-14: 13 checks failed with four CPUs, 19 with one). At 1/30 s a frame or faster, the cap does
   not apply and the motion is unaffected. The suite runs in WebKit on macOS in the nightly run (nightly.yml) instead
   (#299) */
const skip = { webkit: 'spec/wheel-motion.spec.mjs' };

let include;
if (pr) {
  const r = spawnSync('node', ['tests/e2e/affected.mjs', '--base', process.env.BASE, '--json'], { encoding: 'utf8' });
  if (r.status !== 0) { console.error(r.stderr || r.stdout); process.exit(1); }
  const pick = JSON.parse(r.stdout);
  console.log(`picked by ${pick.how}${pick.all ? ': every suite' : `: ${pick.files.join(', ') || '(none)'}`}`);
  if (pick.pages) console.log(`  pages: ${pick.pages.join(', ')} (the suites that walk every page walk only these)`);
  else if (pick.everyPage) console.log(`  every page: ${pick.everyPage}`);
  for (const w of [...(pick.fallback ?? []), ...(pick.why ?? [])]) console.log(`  ${w}`);
  if (pick.exports?.length) console.log(`  exports: ${pick.exports.join(', ')}`);
  if (!pick.all && !pick.files.length && !pick.broad.length) {
    console.log('no e2e suite looks at what this pull request changes: no e2e jobs');
    out('matrix', JSON.stringify({ include: [{ engine: 'none' }] })); out('run', '');
    process.exit(0);
  }
  /* a job for every 300 s of suite time, one to eight. The times are a suite's on a CI runner with 2 suites at once
     (tests/e2e/times.json), so a job takes about half of its share of them only while both places are busy, and more
     whenever one suite runs alone: the checks and the motion suites run one phase after the other, so a pick with one
     suite in each takes about the sum of the two. Setting up comes on top */
  const files = pick.all ? '' : pick.files.join(','), broad = pick.all ? '' : pick.broad.join(','), pages = pick.all ? '' : (pick.pages ?? []).join(',');
  /* E2E_TIMING=0, as the jobs planned here run (ci.yml): the timing suites are in the runner's list otherwise */
  const list = spawnSync('node', ['tests/e2e/run.mjs'], { encoding: 'utf8', env: { ...process.env, E2E_LIST: '1', E2E_ENGINES: 'chromium', E2E_FILES: files, E2E_BROAD: broad, E2E_PAGES: pages, E2E_CHANGED: '1', E2E_TIMING: '0' } });
  /* the runner must know every suite picked, and run at least one: a pick it cannot run must not pass as empty */
  const count = /^(\d+) suites, ~(\d+)s of suite time/m.exec(list.stdout);
  if (list.status !== 0 || !count || +count[1] === 0) { console.error(`the runner cannot run this pick: ${(list.stderr || list.stdout).trim()}`); process.exit(1); }
  const secs = +count[2];
  const n = Math.max(1, Math.min(8, Math.ceil(secs / 300)));
  console.log(`~${secs}s of suite time: ${n} job(s)`);
  include = Array.from({ length: n }, (_, i) => ({ engine: 'chromium', shard: i + 1, of: n, full: '', jobs: '', motion: '', skip: '', files, broad, pages }));
} else {
  /* the input by hand: each engine once, and only ones there are */
  const asked = [...new Set((process.env.ENGINES || 'chromium,webkit,firefox').split(',').map((s) => s.trim()).filter(Boolean))];
  const unknown = asked.filter((e) => !(e in of));
  if (unknown.length || !asked.length) { console.error(`engines: ${unknown.join(', ') || 'none given'}; choose from ${Object.keys(of).join(', ')}`); process.exit(1); }
  include = asked.flatMap((engine) => Array.from({ length: of[engine] }, (_, i) => ({ engine, shard: i + 1, of: of[engine], full: '1', jobs: jobs[engine] ?? '', motion: motion[engine] ?? '', skip: skip[engine] ?? '', files: '', broad: '', pages: '' })));
}
out('matrix', JSON.stringify({ include })); out('run', '1');
console.log(include.map((j) => `${j.engine} ${j.shard}/${j.of}`).join('\n'));
