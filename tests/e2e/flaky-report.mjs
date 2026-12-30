// node tests/e2e/flaky-report.mjs — in CI, after run.mjs: reports each suite that passed only on its second run
// (from tests/e2e/flaky.json) as a warning on the workflow run and a line in the job's summary. It never fails the
// job: run.mjs already set the exit status. Locally it prints the same list.
import { existsSync, readFileSync, appendFileSync } from 'node:fs';

const FILE = new URL('./flaky.json', import.meta.url);
if (!existsSync(FILE)) process.exit(0);
let data;
try { data = JSON.parse(readFileSync(FILE, 'utf8')); } catch { process.exit(0); }
const { flaky, engines = [], commit = '?' } = data ?? {};
if (!Array.isArray(flaky) || !flaky.length) process.exit(0);
const esc = (s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const md = [`### Passed only on the second run (${engines.join(', ')}, ${commit})`, '',
  'Each failed once and passed alone: a stall or a check that depends on timing. Not a failure; a lead for tests/e2e/FLAKES.md when it repeats.', ''];
for (const f of flaky) {
  const what = f.checks?.length ? f.checks.join('; ') : f.last || 'stopped before its checks';
  const line = `${f.suite} (${f.phase}): ${what}`;
  if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Passed on the second run::${esc(line.slice(0, 900))}`);
  else console.log(line);
  md.push(`- **${f.suite}** (${f.phase}): ${what.replace(/[\\|]/g, '\\$&')}`);
}
try { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join('\n') + '\n'); } catch { /* a summary it cannot write is no failure */ }
