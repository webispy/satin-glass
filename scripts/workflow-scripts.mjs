// Every `run:` step of the GitHub workflows parses as bash (#428). A step that runs only at a release is otherwise
// first read by bash then: the first publish of 0.9.0 stopped on an apostrophe inside `node -e '…'`.
// usage: node scripts/workflow-scripts.mjs   (prints each failing step; exits 1 when a step cannot be read or does not
// parse)
//
// The workflows are read with a YAML parser, so every form of `run:` decodes as the runner decodes it; only the
// steps of each job are read (`jobs.<id>.steps[].run`), not a job's outputs or an action's inputs that happen to be
// called `run`. Before bash reads a step, the runner replaces each `${{ … }}` expression; here each becomes a word.
// An expression that would change the script's shape (a heredoc's delimiter) cannot be stood in for by a word, so a
// step with one fails, to be written otherwise. bash's warnings fail the check too (a heredoc never closed is only a
// warning to `bash -n`).
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parseDocument, LineCounter, isAlias, isMap, isSeq, isScalar } from 'yaml';

/** the `run:` steps of a workflow's text, each { line, script } or, for one that cannot be read, { line, error }
    (line counted from 1) */
export function runSteps(text) {
  const lineCounter = new LineCounter(), doc = parseDocument(text, { lineCounter });
  if (doc.errors.length) return [{ line: lineCounter.linePos(doc.errors[0].pos[0]).line, error: `not YAML: ${doc.errors[0].message.split('\n')[0]}` }];
  /* a node, or what an alias names (GitHub reads anchors and aliases) */
  const at = (node) => (isAlias(node) ? node.resolve(doc) : node);
  const get = (map, key) => (isMap(map) ? at(map.items.find((p) => (isScalar(p.key) ? p.key.value : p.key) === key)?.value) : undefined);
  const steps = [], jobs = get(doc.contents, 'jobs');
  if (!isMap(jobs)) return steps;
  for (const job of jobs.items) {
    const list = get(at(job.value), 'steps');
    if (!isSeq(list)) continue;
    for (const item of list.items) {
      const step = at(item);
      if (!isMap(step)) continue;
      const pair = step.items.find((p) => (isScalar(p.key) ? p.key.value : p.key) === 'run');
      if (!pair) continue;
      /* the line of the key, or of the alias that brings the step in */
      const line = lineCounter.linePos(((item === step ? pair.key.range : item.range) ?? [0])[0]).line;
      const value = at(pair.value);
      if (isScalar(value) && typeof value.value === 'string') steps.push({ line, script: value.value });
      else steps.push({ line, error: 'run: is not a string' });
    }
  }
  return steps;
}

/* an expression: `${{`, then anything but `}}` outside its single-quoted strings (where '' is a quote), then `}}` */
const EXPRESSION = /\$\{\{(?:[^}']|'(?:[^']|'')*'|\}(?!\}))*\}\}/g;

/** bash -n on a script, its expressions replaced by a word: '' when it parses without a warning, else why not */
export function parseError(script) {
  /* `<<` or `<<-` (not a here-string, `<<<`), then a delimiter word with an expression anywhere in it */
  if (/(?<!<)<<-?(?!<)\s*[^\s;&|<>()]*\$\{\{/.test(script)) return 'an expression in a heredoc delimiter: a word cannot stand in for it';
  const r = spawnSync('bash', ['-n'], { input: script.replace(EXPRESSION, 'EXPR'), encoding: 'utf8' });
  if (r.status === 0 && !r.stderr.trim()) return '';
  return (r.stderr || `bash -n exited ${r.status}`).trim();
}

/* run as the command, not imported: by the file's real path, as a link to it gives another path; no file at all
   (`node -` reading an import from stdin) is an import */
const asCommand = () => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (asCommand()) {
  const dir = join(fileURLToPath(new URL('..', import.meta.url)), '.github', 'workflows');
  let count = 0, bad = 0;
  for (const f of readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort()) {
    for (const s of runSteps(readFileSync(join(dir, f), 'utf8'))) {
      count++;
      const err = s.error ?? parseError(s.script);
      if (err) { bad++; console.log(`FAIL .github/workflows/${f}:${s.line}: ${err.replace(/\n/g, '\n  ')}`); }
    }
  }
  console.log(`workflow run steps: ${count}, ${bad ? `${bad} failed` : 'all parse as bash'}`);
  process.exit(bad ? 1 : 0);
}
