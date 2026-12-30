// node scripts/nightly-report.mjs [--dry] — what nightly-report.yml runs once a run of a nightly workflow (nightly.yml,
// nightly-axe.yml) has completed, for a scheduled night: when it did not pass, opens an issue, or comments on the one
// still open. --dry prints it instead.
//
// node scripts/nightly-report.mjs --last-pass <workflow file> — what the plan job of each nightly workflow asks: prints the
// commit of the last scheduled night that passed before this run, or nothing when none is known to have.
//
// Both judge a night the same way (`outcome`). It passed when every job it should have (`jobs` in NIGHTS) is there and
// passed, its step of the suites included, whatever GitHub says of the run as a whole: one can end green with a shard
// missing or cancelled. A night on which main had not changed since a pass runs none of them, and its plan job records so
// in a step of its own (`unchanged`): it is no pass and no failure. A night run again is judged by the jobs of the
// attempt that ended alone: after Re-run failed jobs GitHub lists the ones carried over there too, not marked as such, so
// one that is not listed did not run, whatever it did in an attempt before.
//
// A night that passed is not reported, but it may end the count: one run again that then passes takes
// `Stop the line: ` off the open issues when fewer than three nights are left without a pass.
//
// Two different things end a night without a pass, and each has its own issue (#817):
//   - a check failed: the step that runs the suites failed in a job. The product or a test is wrong;
//   - the run did not finish: no runner came, a job ran out of its time or was stopped, or another step (an install, a
//     build, one after the suites) failed. That night says nothing against the product.
// A night with both is one with a failed check, and says which jobs did not finish. The jobs of the attempt that ended
// tell them apart (a job that never got a runner has no steps); when they cannot be read, the run's conclusion does,
// less exactly.
//
// The third scheduled night in a row without a pass, for either reason, stops the line (CONTRIBUTING.md, Tests while
// working): the issue's title starts with `Stop the line: ` and its text says so first, until a night passes and the
// issue is closed. The count is of the nights as they stand now, from the latest back to the last that passed, whichever
// night is being reported: the titles of the open issues of both kinds follow it, and the text tells of the attempt that
// ended. Left out of it are the nights that ran nothing (main unchanged), those still running, and a green one whose jobs
// cannot be read, or (before #817) do not say what they did: neither a pass nor a failure. An older night run again opens
// no issue once a later one has passed.
//
// The open issue is found by its label (one for each workflow and kind of night), whatever its title has become, or by
// the exact title for one from before the labels, among all the open ones. Each text ends with a marker of its run and
// attempt; when one is already there, in an issue of either kind, open or closed, or in a comment, written by this
// workflow's own account, nothing is posted.
//
// Environment: RUN_PATH, RUN_ID, RUN_ATTEMPT, RUN_SHA, RUN_BRANCH, RUN_STARTED and RUN_CONCLUSION (the completed run),
// GH_TOKEN, GITHUB_REPOSITORY and GITHUB_SERVER_URL. With --last-pass: GH_TOKEN, GITHUB_REPOSITORY, GITHUB_REF_NAME and
// GITHUB_RUN_ID.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const STOP_AT = 3;

/** the account the workflow's own token posts as (github-actions[bot]): a marker counts only in what it wrote */
export const REPORTER = 41898282;

/** the plan job's step that runs only when main has not changed since a night that passed */
const UNCHANGED = 'Main unchanged since a night that passed: nothing to run';

/** each nightly workflow: `plan` (the job that says whether main has changed), `unchanged` (its step that records that it
    has not), `job` (how the names of the jobs that run the suites start), `jobs` (each of those names), `step` (the name
    of their step that runs the suites) and `stepWas` (its name in the nights before #817),
    `subject` and `title` (the text's and the title's first words), `label` (its issues' labels start with it),
    `was` (the title of its issues before #817) and `rerun` (what to do about a failed check) */
export const NIGHTS = {
  'nightly.yml': {
    plan: 'Has main changed since the last night that passed?', unchanged: UNCHANGED, job: 'WebKit on macOS', jobs: [1, 2, 3, 4].map((n) => `WebKit on macOS ${n}/4`), step: 'The suites', stepWas: 'Run node tests/e2e/run.mjs', subject: 'WebKit on macOS', title: 'Nightly e2e: WebKit on macOS', label: 'nightly-webkit',
    rerun: 'Rerun each failed suite alone before fixing; a suite that then passes goes into tests/e2e/FLAKES.md.',
  },
  'nightly-axe.yml': {
    plan: 'Has main changed since the last night that passed?', unchanged: UNCHANGED, job: 'axe over the whole reference', jobs: ['axe over the whole reference'], step: 'The suites', stepWas: "Run # the image's browsers run as root, and Firefox starts only when the home directory is root's too. Set here and", subject: 'The nightly axe scan', title: 'Nightly axe: the scan', label: 'nightly-axe', was: 'Nightly axe: reference pages failed',
    rerun: 'Run it again after a build (pnpm build && pnpm --filter docs build, then E2E_ENGINES=chromium E2E_FILES=spec/axe.spec.mjs,spec/axe-open.spec.mjs E2E_REFERENCE=all E2E_PAGES=reference node tests/e2e/run.mjs) before fixing; a scan that then passes goes into tests/e2e/FLAKES.md.',
  },
};

/** what each job of the suites came to: `failed` (the suites' step), `unfinished`, each a line; `passed`, a count; and
    `state`: `passed` (all there, all passed), `unchanged` (none ran, as the plan job recorded), `not`, or `unknown`: a
    night from before #817, whose plan job kept no record, that does not say what it did */
export function outcome(jobs, { plan, unchanged, job, jobs: names, step, stepWas }) {
  const failed = [], unfinished = [], suites = jobs.filter((x) => x.name.startsWith(job)), ran = suites.some((j) => j.conclusion !== 'skipped');
  let passed = 0;
  for (const j of suites) {
    const steps = j.steps ?? [], bad = steps.find((s) => s.conclusion === 'failure');
    const ended = (how) => steps.some((s) => (s.name === step || s.name === stepWas) && s.conclusion === how);
    if (j.conclusion === 'success' && ended('success')) passed++;
    else if (j.conclusion === 'success') unfinished.push(`${j.name}: ended green without running the suites`);
    else if (ended('failure')) failed.push(j.name);
    else if (j.conclusion === 'skipped') { if (ran) unfinished.push(`${j.name}: skipped`); }
    else if (!steps.length) unfinished.push(`${j.name}: no runner took it (${j.conclusion})`);
    else if (bad && ended('success')) unfinished.push(`${j.name}: the suites passed, and the step "${bad.name}" after them failed`);
    else if (bad) unfinished.push(`${j.name}: the step "${bad.name}" failed, so the suites did not run to their end`);
    else {
      const at = steps.find((s) => s.conclusion === 'cancelled') ?? steps.find((s) => s.status !== 'completed');
      unfinished.push(`${j.name}: ${j.conclusion ?? j.status}${at ? ` during "${at.name}"` : ''} (out of time, or stopped)`);
    }
  }
  /* one that is not there at all, where others are */
  const missing = names.filter((n) => !suites.some((j) => j.name === n));
  if (ran) unfinished.push(...missing.map((n) => `${n}: not in the run`));
  const whole = !missing.length && passed === suites.length;
  /* before #817 the plan job wrote its decision in its log alone: there, a plan that passed and suites all skipped say it */
  const planned = jobs.find((j) => j.name === plan), record = planned?.steps?.find((x) => x.name === unchanged), was = !record;
  const idle = planned?.conclusion === 'success' && (was || record.conclusion === 'success') && suites.length > 0 && !ran && jobs.every((j) => ['success', 'skipped'].includes(j.conclusion));
  const unclear = was && (!ran || (!missing.length && suites.every((j) => j.conclusion === 'success')));
  return { failed, unfinished, passed, state: whole ? 'passed' : idle ? 'unchanged' : unclear ? 'unknown' : 'not' };
}

/** the scheduled runs, newest first, each green one with the conclusion its own jobs give it: `success` only for a night
    that passed, `unchanged`, `incomplete`, or `unknown` when they cannot be read or do not say. `jobsOf(run)` reads a run's
    jobs, or gives null; it is asked from the newest back to the first pass before the run `run`, and no further. `run`
    ({ id, attempt, sha, conclusion, passed }) is the attempt that ended, `passed` when its jobs say so: that is how its
    night stands, unless a later attempt has ended */
export function judged(runs, run, jobsOf, night) {
  const listed = runs.find((r) => r.databaseId === run.id), later = listed?.conclusion && listed.attempt > run.attempt;
  const own = { databaseId: run.id, headSha: run.sha, attempt: run.attempt, conclusion: run.passed ? 'success' : run.conclusion === 'success' ? 'incomplete' : run.conclusion };
  const all = later ? runs : [...runs.filter((r) => r !== listed), own].sort((a, b) => b.databaseId - a.databaseId);
  let found = false;
  return all.map((r) => {
    if (found || r.conclusion !== 'success' || (r === own && run.passed)) return r;
    const jobs = jobsOf(r), state = jobs ? outcome(jobs, night).state : 'unknown';
    found = state === 'passed' && r.databaseId < run.id;
    return { ...r, conclusion: { passed: 'success', not: 'incomplete' }[state] ?? state };
  });
}

/** how many scheduled nights in a row have not passed, as the nights stand now: `runs` newest first, as `judged` */
export function streak(runs) {
  const ended = runs.filter((r) => r.conclusion && !['unchanged', 'unknown'].includes(r.conclusion)), end = ended.findIndex((r) => r.conclusion === 'success');
  return end < 0 ? ended.length : end;
}

/** the commit of the last scheduled night that passed before the run `id`, '' when none has: `runs` as `judged` */
export const lastPass = (runs, id) => runs.find((r) => r.databaseId < id && r.conclusion === 'success')?.headSha ?? '';

/** what tells one attempt of one run apart from every other, at the end of each text posted (not shown by GitHub) */
export const marker = (id, attempt) => `<!-- nightly-report: run ${id}, attempt ${attempt} -->`;

/** the issue: its title, the titles of this kind of night's open issue (either form), its label, the text, and `either`,
    the titles and labels of both kinds.
    `night` is the workflow's part of NIGHTS; `run` is { id, attempt, sha, conclusion, url, repo } */
export function report({ jobs, runs, night, run }) {
  const { failed, unfinished, passed } = jobs ? outcome(jobs, night) : { failed: [], unfinished: [], passed: 0 };
  /* the jobs not read: `failure` may be a check or a step before it, and is taken for a check, so as not to hide one */
  const read = failed.length + unfinished.length > 0, bad = jobs ? failed.length > 0 : run.conclusion === 'failure';
  /* nothing of the suites ran: what stopped it is another job, or the run itself */
  const other = jobs?.find((j) => !j.name.startsWith(night.job) && !['success', 'skipped'].includes(j.conclusion));
  const kind = bad ? 'failed' : 'did not finish', base = `${night.title} ${kind}`;
  const how = bad ? 'failed a check' : read || !jobs ? 'did not finish' : `did not run (${other ? `the job "${other.name}": ${other.conclusion}` : `the run: ${run.conclusion}`})`;
  const nights = runs ? streak(runs) : 0, since = runs ? lastPass(runs, run.id) : null;
  const past = Boolean(runs?.some((r) => r.databaseId >= run.id && r.conclusion === 'success')), stop = nights >= STOP_AT;
  const end = runs?.findIndex((r) => r.conclusion === 'success'), unknown = runs?.slice(0, end < 0 ? undefined : end).filter((r) => r.conclusion === 'unknown').length;
  const lines = [];
  if (stop) lines.push(`**Stop the line: ${nights} scheduled nights in a row without a pass.** Until a scheduled night passes, only changes meant to make it pass land on main (CONTRIBUTING.md, Tests while working).`);
  lines.push(`${night.subject} ${how} on main at ${run.sha}: ${run.url}/${run.repo}/actions/runs/${run.id}/attempts/${run.attempt}`);
  if (read) lines.push([...failed.map((n) => `- ${n}: a check failed`), ...unfinished.map((l) => `- ${l}`), ...(passed ? [`- passed: ${passed}`] : [])].join('\n'));
  else if (!jobs) lines.push(`The run's jobs could not be read; the run ended with: ${run.conclusion}.`);
  if (!runs) lines.push('The nights before this one could not be read, so they are not counted here.');
  else if (past) lines.push('This is an older attempt: a later one, or a later night, has passed.');
  else if (!stop) lines.push(`Scheduled nights in a row without a pass: ${nights} (the third stops the line).`);
  if (unknown) lines.push(`Not counted, as their jobs could not be read or do not say what they did: ${unknown} night(s) that ended green.`);
  if (runs) lines.push(`Commits since the last night that passed: ${since ? `${run.url}/${run.repo}/compare/${since}...${run.sha}` : '(no night has passed yet)'}`);
  lines.push(bad ? night.rerun : 'No check failed: this says nothing about the commits above. Run the workflow again by hand (Actions, Run workflow); when it does not finish either, what needs fixing is the workflow or its runners.');
  lines.push(marker(run.id, run.attempt));
  const titles = (of) => [`${night.title} ${of}`, `Stop the line: ${night.title} ${of}`, ...(of === 'failed' && night.was ? [night.was] : [])], labels = { failed: `${night.label}: failed`, 'did not finish': `${night.label}: unfinished` };
  return { title: stop ? `Stop the line: ${base}` : base, titles: titles(kind), label: labels[kind], either: { titles: Object.keys(labels).flatMap(titles), labels: Object.values(labels) }, body: lines.join('\n\n'), nights, stop, past };
}

const asCommand = () => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (asCommand()) {
  const env = process.env, repo = env.GITHUB_REPOSITORY, asked = process.argv.indexOf('--last-pass') + 1, path = asked ? process.argv[asked] ?? '' : env.RUN_PATH;
  const file = path.replace(/@.*$/, '').split('/').pop(), night = NIGHTS[file];
  if (!night) { console.error(`::error::no nightly workflow is known as ${path}`); process.exit(1); }
  const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] });
  /* every page of a list, one object a line */
  const all = (path, jq) => gh('api', '--paginate', `repos/${repo}/${path}`, '--jq', jq).split('\n').filter(Boolean).map((l) => JSON.parse(l));
  /* a read of the night that fails leaves its part out of the report; it does not stop it. Said on stderr: the planner
     reads stdout */
  const tried = (f) => { try { return f(); } catch (e) { console.error(`::warning::${String(e.message).split('\n')[0]}`); return null; } };
  const jobsAt = (id, attempt) => tried(() => all(`actions/runs/${id}/attempts/${attempt}/jobs?per_page=100`, '.jobs[] | {name, status, conclusion, steps: [.steps[]? | {name, status, conclusion}]}'));
  const jobsOf = (r) => jobsAt(r.databaseId, r.attempt);
  /* gh's --status success together with --event schedule lists nothing, even with a scheduled night that passed: all are
     listed, and told apart here */
  const nightsOn = (branch) => tried(() => JSON.parse(gh('run', 'list', '-R', repo, '--workflow', file, '--branch', branch, '--event', 'schedule', '--limit', '200', '--json', 'databaseId,headSha,conclusion,attempt')));
  if (asked) {
    /* the nights before this one (an older night run again must not go by a later one); no other needs reading */
    const id = +env.GITHUB_RUN_ID, before = (nightsOn(env.GITHUB_REF_NAME) ?? []).filter((r) => r.databaseId < id);
    console.log(lastPass(judged(before, { id }, jobsOf, night), id)); process.exit(0);
  }
  const run = { id: +env.RUN_ID, attempt: +env.RUN_ATTEMPT, sha: env.RUN_SHA, conclusion: env.RUN_CONCLUSION, url: env.GITHUB_SERVER_URL, repo };
  const jobs = jobsAt(run.id, run.attempt);
  /* a green run whose jobs cannot be read says nothing either way: this job's own red run says that */
  if (run.conclusion === 'success' && !jobs) { console.log(`::error::run ${run.id} ended green and its jobs could not be read: not checked`); process.exit(1); }
  const state = jobs && outcome(jobs, night).state;
  if (state === 'unchanged' && run.conclusion === 'success') { console.log(`run ${run.id}, attempt ${run.attempt}: main unchanged, nothing to run`); process.exit(0); }
  const pick = '.[] | select(.pull_request | not) | {number, title, body, by: .user.id, labels: [.labels[].name]}';
  /* the open issues of both kinds, read whole */
  const openOf = ({ titles, labels }) => all('issues?state=open&per_page=100', pick).filter((i) => i.labels.some((l) => labels.includes(l)) || titles.includes(i.title));
  /* the title of each says whether the line is stopped now */
  const retitle = (issues, stop) => {
    for (const i of issues) {
      const bare = i.title.replace(/^Stop the line: /, ''), now = `${stop ? 'Stop the line: ' : ''}${bare === night.was ? `${night.title} failed` : bare}`;
      if (now !== i.title) gh('issue', 'edit', String(i.number), '-R', repo, '--title', now);
    }
  };
  const nights = nightsOn(env.RUN_BRANCH), runs = nights && judged(nights, { ...run, passed: state === 'passed' }, jobsOf, night);
  if (state === 'passed') {
    console.log(`run ${run.id}, attempt ${run.attempt}: every job passed`);
    /* how many are left is known only from a list that has come and is new enough to have this run; else the titles
       stay. A title that cannot be put right is said, and does not turn the report of a good night red */
    if (nights?.some((r) => r.databaseId === run.id) && !process.argv.includes('--dry')) tried(() => retitle(openOf(report({ jobs, runs, night, run }).either), streak(runs) >= STOP_AT));
    process.exit(0);
  }
  const { title, titles, label, either, body, stop, nights: count, past } = report({ jobs, runs, night, run });
  if (process.argv.includes('--dry')) console.log(`${title} [${label}]\n\n${body}`);
  else {
    if (stop) console.log(`::error title=Stop the line::${count} scheduled nights in a row without a pass`);
    /* the issues are read whole, or nothing is posted: a list that fails must not read as "none open" */
    const mark = marker(run.id, run.attempt);
    const ours = (i) => i.labels.some((l) => either.labels.includes(l)) || either.titles.includes(i.title);
    /* the titles follow also when this attempt is already reported; with the nights not read they stay */
    const opened = openOf(either);
    const open = opened.filter((i) => i.labels.includes(label) || titles.includes(i.title)).sort((a, b) => b.labels.includes(label) - a.labels.includes(label) || a.number - b.number)[0];
    if (runs) retitle(opened, stop);
    /* of either kind: the same attempt read again may turn out to be the other one (its jobs unread the first time) */
    const touched = all(`issues?state=all&since=${env.RUN_STARTED}&per_page=100`, pick).filter(ours);
    const has = (x) => x.by === REPORTER && (x.body ?? '').includes(mark);
    if (touched.some((i) => has(i) || all(`issues/${i.number}/comments?since=${env.RUN_STARTED}&per_page=100`, '.[] | {body, by: .user.id}').some(has))) {
      console.log(`run ${run.id}, attempt ${run.attempt} is already reported`); process.exit(0);
    }
    if (!open && past) { console.log('an older attempt, a later one or a later night has passed and no issue is open: nothing to report'); process.exit(0); }
    if (!open?.labels.includes(label)) gh('label', 'create', label, '-R', repo, '--force', '--color', 'bfdadc', '--description', 'Kept by scripts/nightly-report.mjs, which finds its open issue by it');
    if (!open) gh('issue', 'create', '-R', repo, '--title', title, '--label', label, '--body', body);
    else {
      if (!open.labels.includes(label)) gh('issue', 'edit', String(open.number), '-R', repo, '--add-label', label);
      gh('issue', 'comment', String(open.number), '-R', repo, '--body', body);
    }
  }
}
