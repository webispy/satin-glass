// What changed, for `pnpm e2e:changed` and `pnpm e2e:affected`. (`pnpm test:changed` has a list of its own, from
// the merge base with whatever base it is given, as Vitest's `--changed` compares: scripts/test-changed.mjs.)
//
// Base: `--base <ref>` or E2E_BASE; otherwise the merge base with main on a branch, and HEAD on main
// (that is, what is not committed yet). Uncommitted and untracked files always count.
import { execFileSync } from 'node:child_process';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();

export function changedFiles(argv = process.argv.slice(2), envBase) {
  const i = argv.indexOf('--base');
  let base = i >= 0 ? argv[i + 1] : envBase;
  if (!base) {
    const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
    base = branch === 'main' ? 'HEAD' : git('merge-base', 'main', 'HEAD');
  }
  const files = new Set([
    /* --no-renames: a file moved counts at both its paths (the old one may still be named somewhere) */
    ...git('diff', '--name-only', '--no-renames', base).split('\n'),
    ...git('ls-files', '--others', '--exclude-standard').split('\n'),
  ].filter(Boolean));
  return { base, files: [...files].sort() };
}
