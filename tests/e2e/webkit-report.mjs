// node tests/e2e/webkit-report.mjs — in CI's WebKit jobs, after a run.mjs that failed (.github/workflows/ci.yml): says
// which of its failures are only timing checks, and exits 0 when all of them are, 1 otherwise.
//
// WebKit on a shared Linux runner misses one timing check or another now and then (#113): it draws frames late or not
// at all. A failed check that is marked as a timing check (`{ timing: true }` in fixtures.mjs, printed after
// `[timing] `), in a suite of run.mjs's motion phase that ran to its end, is a warning on the run and in the job's
// summary. Everything else fails the job: a check without that mark (the wrong value chosen, the focus lost), whatever
// its suite; a suite of the checks phase; a crash, an error or a timeout no check printed; a page or console error. The
// timing checks count in full in the nightly run on macOS (nightly.yml).
//
// It reads tests/e2e/last-run.log as run.mjs writes it: each suite's heading, `--- phase <name>, exit <n>` (or
// `signal <name>`) under it, then its output, whose last line is line-reporter.mjs's count; and at its end the run's own
// line, `=== DONE  <suites> suites, <failed> failed, run <id>`. The evidence must be whole for a warning: every record in
// that form, as many FAIL lines in each failed one as its count says, as many suites and failed suites as the run's line
// says, and that line from this job's own run, once, with nothing after it.
import { appendFileSync, existsSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { TIMING } from './timing-mark.mjs';

const isTiming = (check) => check.startsWith(TIMING);

/** what names one invocation of the runner: in CI the job's run and attempt; elsewhere nothing to tell runs apart by */
export const runId = (env) => (env.GITHUB_RUN_ID ? `${env.GITHUB_RUN_ID}.${env.GITHUB_RUN_ATTEMPT ?? 1}` : 'local');

/** the run's own last line in the log, which run.mjs writes when it has come to its end */
export const doneLine = (suites, failed, env) => `=== DONE  ${suites} suites, ${failed} failed, run ${runId(env)}\n`;

/** a log read whole: `records`, one for each attempt of a suite in the order they ended, each { name, pass, phase, exit,
    last, count, checks } (`count` the FAIL lines as printed, `checks` each once); `done`, the run's own line, when it is
    the log's last; and `odd`, what is there and is none of these, each a line */
export function readLog(text) {
  const records = [], odd = [];
  let done = null;
  const blocks = text.replace(/\r\n?/g, '\n').split(/^(?==== )/m).filter((b) => b.trim());
  blocks.forEach((b, i) => {
    const lines = b.split('\n'), head = /^=== (PASS|FAIL) {2}(\S.*?) {2}\(\d+s\)$/.exec(lines[0]), how = /^--- phase (\w+), (?:exit (\d+)|(signal \w+))$/.exec(lines[1] ?? '');
    const end = /^=== DONE {2}(\d+) suites, (\d+) failed, run (\S+)$/.exec(b.trimEnd());
    if (end) { if (i === blocks.length - 1) done = { suites: +end[1], failed: +end[2], id: end[3] }; else odd.push('the run\'s last line is not the last of its log'); return; }
    if (/^=== DONE/.test(b)) { odd.push('there is more after the run\'s last line'); return; }
    if (!head || !how) { odd.push(`a record this cannot read: ${lines[0].slice(0, 120)}`); return; }
    const out = lines.slice(2).filter((l) => l.trim()), pass = head[1] === 'PASS', name = head[2];
    const fails = out.filter((l) => /^FAIL \S/.test(l)), exit = how[2] ?? how[3];
    for (const l of out) if (/^\s*FAIL\b/.test(l) && !/^FAIL \S/.test(l)) odd.push(`${name}: a failure this cannot read: ${l.trim().slice(0, 120)}`);
    if (out.filter((l) => /^\d+ (CHECKS )?FAILED\b|^ALL PASSED$/i.test(l)).length > 1) odd.push(`${name}: more than one count in its output`);
    if (pass && (exit !== '0' || fails.length)) odd.push(`${name}: recorded as passed, with ${exit === '0' ? `${fails.length} failed check(s)` : exit}`);
    records.push({ name, pass, phase: how[1], exit, count: fails.length, last: (out.at(-1) ?? '').trim(), checks: [...new Set(fails.map((l) => l.slice(5)))] });
  });
  return { records, done, odd };
}

/** why a failed suite fails the job, or '' when all that failed in it are timing checks of the motion phase */
export function reason({ phase, exit, last, count, checks }) {
  if (exit !== '1') return `ended with ${exit}`;
  if (/^all passed$/i.test(last)) return 'failed after all its checks passed';
  const other = /^\d+ FAILED, (\d+) not by a check$/i.exec(last);
  if (other) return `${other[1]} failure(s) no check printed (an error, a timeout, a test stopped or not run)`;
  if (!/^\d+ (CHECKS )?FAILED$/i.test(last)) return 'stopped before its end';
  if (!checks.length) return 'failed without a failed check';
  if (+/^\d+/.exec(last)[0] !== count) return `its count says ${/^\d+/.exec(last)[0]} failed and its output holds ${count}: a failure is not in the log`;
  if (checks.some((c) => /page error|console error/i.test(c))) return 'a page error';
  if (phase !== 'motion') return 'a failed check in a suite that does not measure motion';
  if (!checks.every(isTiming)) return 'a failed check that is not a timing check';
  return '';
}

/** a log's verdict for the run `id`: `errors`, each a line, and `warnings`, each { suite, checks } */
export function verdict(text, id = 'local') {
  const { records, done, odd } = readLog(text), errors = [], warnings = [];
  /* an attempt counts unless the same suite is recorded as passed after it, by a run that came to its own count */
  const failed = records.filter((r, i) => !r.pass && !records.some((x, k) => k > i && x.name === r.name && x.pass && x.exit === '0' && /^all passed$/i.test(x.last)));
  for (const s of failed) {
    const why = reason(s);
    /* the checks that failed the job named first */
    if (why) errors.push(`${s.name}: ${why}${s.checks.length ? ` (${[...s.checks].sort((a, b) => isTiming(a) - isTiming(b)).join('; ')})` : ''}`);
    else warnings.push({ suite: s.name, checks: s.checks });
  }
  /* no failed suite at all: the run stopped before the suites, or wrote no log */
  if (!failed.length) errors.push('no failed suite in tests/e2e/last-run.log (the run stopped before the suites, or wrote no log)');
  errors.push(...odd);
  const names = (l) => new Set(l.map((r) => r.name)).size;
  if (!done) { if (!odd.some((o) => o.includes('last line'))) errors.push('the run did not write its last line: it stopped before its end'); }
  else {
    if (done.id !== id) errors.push(`the log is of another run (${done.id}, not ${id})`);
    if (done.suites !== names(records)) errors.push(`the run says it ran ${done.suites} suite(s) and its log holds ${names(records)}`);
    if (done.failed !== names(failed)) errors.push(`the run says ${done.failed} suite(s) failed and its log holds ${names(failed)}`);
  }
  return { errors: [...new Set(errors)], warnings };
}

const asCommand = () => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (asCommand()) {
  const file = new URL('./last-run.log', import.meta.url);
  const { errors, warnings } = verdict(existsSync(file) ? readFileSync(file, 'utf8') : '', runId(process.env));
  const esc = (s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A'), cell = (s) => s.replace(/[\\|]/g, '\\$&');
  const md = ['### WebKit on a CI runner: failed timing checks (#113)', '', 'Reported, not failing the job: they count on macOS, in the nightly run (nightly.yml). Every one is listed here (the run shows at most 10 as warnings).', ''];
  for (const { suite, checks } of warnings) {
    md.push(`- **${suite}**`);
    for (const c of checks) { console.log(`::warning title=WebKit on a CI runner (#113)::${esc(`${suite}: ${c}`.slice(0, 900))}`); md.push(`  - ${cell(c)}`); }
  }
  if (!warnings.length) md.push('None.');
  if (errors.length) md.push('', '**Failing the job:**', '');
  for (const e of errors) { console.log(`::error title=WebKit e2e::${esc(e.slice(0, 900))}`); md.push(`- ${cell(e)}`); }
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md.join('\n')}\n`);
  process.exitCode = errors.length ? 1 : 0;
}
