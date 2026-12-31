// The reporter of the specs in tests/e2e/spec (Playwright Test, #60): their output reads as a suite of its own did, so
// run.mjs, tests/e2e/failures/ and CI read it as before.
//   - The lines the checks print (PASS, FAIL, SKIP, a note) go through whole, each test's as they come: its output is
//     cut into lines (a character split between two chunks kept whole), and a line still open when the test ends is
//     put out then. A FAIL line counts when `FAIL ` starts it.
//   - A check's failure (fixtures.mjs, `check`) stands as its own FAIL line, which that test printed. A check failure
//     whose line this test did not print, and any other error (a test that threw, a hook or fixture that failed, a
//     timeout, a crash, a file that did not load), is printed: `FAIL <test> — <its first line>`, the rest of the
//     error indented under it. A test interrupted or out of time says so, whatever its checks said before.
//   - A test that was collected but did not run, and was not skipped on purpose (`test.skip`, fixtures.mjs's `skip`):
//     `FAIL <test> — not run: <why>`, or `stopped: <why>` for one that had begun. A run that stops part way so says what
//     it left out.
//   - The page errors each test attached (fixtures.mjs, `page-errors`) are added up over the run, whichever worker
//     saw them, and checked once at the end, as edge.mjs's last check did: `no page errors during the whole run`.
//   - The last line: `ALL PASSED`, or `N FAILED` with N the FAIL lines printed, then `, M not by a check` when M of
//     them are this reporter's own (an error, a timeout, a test stopped or not run): CI's WebKit job lets a motion
//     suite's failed checks pass as warnings, and only those (.github/workflows/ci.yml). The run fails whenever a FAIL
//     line was printed, though Playwright would have passed it.
import { relative } from 'node:path';
import { StringDecoder } from 'node:string_decoder';

const ANSI = /\x1b\[[0-9;]*m/g;
const clean = (s) => String(s ?? '').replace(ANSI, '').trimEnd();
/* a check's own failure (fixtures.mjs's CHECK): the check's name, or null for any other error */
const checkName = (e) => /^(?:Error: )?check: (.*)$/.exec(clean(e.message ?? e.value).split('\n')[0])?.[1] ?? null;
/* the test's name: its describe blocks and its title, not the file's */
const title = (t) => { const out = [t.title]; for (let s = t.parent; s && s.type === 'describe'; s = s.parent) out.unshift(s.title); return out.join(' › '); };
/* skipped on purpose: `test.skip` or `fixme`, at the test, its describe block or while it ran */
const skipped = (t, r) => t.expectedStatus === 'skipped' || t.annotations.concat(r?.annotations ?? []).some((a) => a.type === 'skip' || a.type === 'fixme');
/* output that came with no test (a worker's own) */
const NONE = Symbol('no test');

export default class LineReporter {
  printsToStdio() { return true; }

  onBegin(config, suite) {
    this.root = config.rootDir;
    this.tests = suite.allTests();
    this.began = new Set();
    this.ended = new Set();
    /* the tests that ran: not skipped */
    this.ran = 0;
    this.failed = 0;
    /* of them, the FAIL lines this reporter printed itself: no check's verdict */
    this.other = 0;
    this.errors = [];
    /* per test: its output not yet put out (a decoder and the open line), and the FAIL lines it printed */
    this.open = new Map();
    this.fails = new Map();
  }

  line(text) {
    process.stdout.write(`${text}\n`);
    if (/^FAIL /.test(text)) this.failed++;
  }

  /* a FAIL line of this reporter's own: a failure no check printed */
  own(text) { this.line(`FAIL ${text}`); this.other++; }

  /* a failure that is not a check's: its first line as the FAIL line, the rest (Playwright's call log, the stack) under it */
  fail(name, error) {
    const [first, ...rest] = clean(error.message ?? error.value ?? 'unknown error').split('\n');
    const stack = clean(error.stack ?? '').split('\n').filter((l) => /^\s+at /.test(l));
    this.own(`${name} — ${first}`);
    for (const l of [...rest, ...stack]) if (l.trim()) process.stdout.write(`  ${l.trimStart()}\n`);
  }

  /* a whole line of a test's output: put out, and a FAIL line kept against the test */
  out(key, text) {
    this.line(text);
    if (/^FAIL /.test(text)) { if (!this.fails.has(key)) this.fails.set(key, []); this.fails.get(key).push(text.slice(5)); }
  }

  onTestBegin(test) { this.began.add(test); }

  onStdOut(chunk, test) {
    const key = test ?? NONE;
    let o = this.open.get(key);
    if (!o) this.open.set(key, (o = { decoder: new StringDecoder('utf8'), rest: '' }));
    const lines = (o.rest + (typeof chunk === 'string' ? chunk : o.decoder.write(chunk))).split('\n');
    o.rest = lines.pop();
    for (const l of lines) this.out(key, l);
  }

  /* what is left of a test's output: a character cut short and a line with no end */
  flush(key) {
    const o = this.open.get(key);
    if (!o) return;
    this.open.delete(key);
    const tail = o.rest + o.decoder.end();
    if (tail) this.out(key, tail);
  }

  onStdErr(chunk) { process.stderr.write(chunk.toString()); }

  onTestEnd(test, result) {
    this.ended.add(test);
    this.flush(test);
    for (const a of result.attachments) if (a.name === 'page-errors' && a.body) this.errors.push(...JSON.parse(a.body.toString()));
    const name = title(test);
    if (result.status === 'skipped') {
      if (!skipped(test, result)) this.own(`${name} — not run: skipped`);
      return;
    }
    this.ran++;
    /* a check's error stands for itself only when this test printed its FAIL line (one line for one error) */
    const printed = [...(this.fails.get(test) ?? [])];
    this.fails.delete(test);
    let stood = 0, reported = 0, saidStop = false;
    for (const e of result.errors) {
      const n = checkName(e), at = n === null ? -1 : printed.findIndex((l) => l === n || l.startsWith(`${n} — `));
      if (at >= 0) { printed.splice(at, 1); stood++; continue; }
      this.fail(name, e); reported++;
      if (/timeout|timed out|interrupted/i.test(clean(e.message ?? e.value).split('\n')[0])) saidStop = true;
    }
    /* interrupted, or out of time, with no error that says so: said here, whatever else it printed before */
    if (result.status === 'interrupted' || result.status === 'timedOut') {
      if (!saidStop) this.own(`${name} — ${result.status === 'interrupted' ? 'interrupted' : 'ended timedOut'}`);
    } else if (result.status !== 'passed' && !stood && !reported) this.own(`${name} — ended ${result.status}`);
  }

  onError(error) {
    this.fail(error.location ? relative(this.root, error.location.file) : 'the run', error);
  }

  onEnd(result) {
    for (const key of [...this.open.keys()]) this.flush(key);
    /* `--list`: tests collected, none begun or ended, and the run passed: list them, no verdict */
    if (result.status === 'passed' && this.tests.length && !this.began.size && !this.ended.size) {
      for (const t of this.tests) process.stdout.write(`${title(t)}\n`);
      process.stdout.write(`${this.tests.length} tests\n`);
      return undefined;
    }
    const why = result.status === 'interrupted' ? 'the run was interrupted' : result.status === 'timedout' ? 'the run timed out' : 'the run ended before it';
    const left = this.tests.filter((t) => !this.ended.has(t) && !skipped(t));
    for (const t of left) this.own(`${title(t)} — ${this.began.has(t) ? 'stopped' : 'not run'}: ${why}`);
    /* interrupted or out of time after its last test ended: said, though every test's own verdict is in */
    if ((result.status === 'interrupted' || result.status === 'timedout') && !left.length) this.own(`the run — ${why.slice(8)}`);
    else if (result.status !== 'passed' && !this.failed) this.own(`the run — ended ${result.status}`);
    /* a run under settings (Q, fixtures.mjs `pins`) whose every test was left out checked nothing under them */
    if (process.env.Q && this.ended.size && !this.ran && !this.failed) this.own(`the run — every test was left out under ${process.env.Q}: nothing was checked`);
    /* edge.mjs's last check, over every test of the run */
    const all = [...new Set(this.errors)], seen = [...all.slice(0, 3), ...(all.length > 3 ? [`and ${all.length - 3} more`] : [])].join(' | ');
    this.line(`${this.errors.length ? 'FAIL' : 'PASS'} no page errors during the whole run${seen ? ` — ${seen}` : ''}`);
    /* CI's WebKit job reads this line and run.mjs's exit, and lets a motion suite's failed checks pass as a warning
       (#113): what no check printed is named, for it to fail the job. The page errors' line is a check's, and CI fails
       the job on it by its words */
    this.line(this.failed ? `${this.failed} FAILED${this.other ? `, ${this.other} not by a check` : ''}` : 'ALL PASSED');
    return this.failed ? { status: 'failed' } : undefined;
  }
}
