// What the site says it describes (the introduction's line under its title): a release, when it is built from that
// release's commit, or `main` past the last one. The docs are deployed on pushes to `main` (.github/workflows/pages.yml),
// so between releases they describe more than the newest published version holds (#892, R-554).
//
// Read from git: `git describe` gives the last release tag (vX.Y.Z, as the release workflow writes them, on main's own
// line of commits) and how many commits lie after it. A release's commit (`release: X.Y.Z`, which sets the packages'
// versions) reaches the site before the release workflow tags it, and nothing deploys the site again when it does: that
// commit is the release it names. Where git cannot say (no repository, as in a tarball, or a clone without its tags,
// as CI's test jobs make), the react package's version alone.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** What `git describe --tags --long` said, read: `v0.11.0-157-gbfea07e8` is 0.11.0 and past it, `v0.12.0-0-g…` is
    0.12.0 itself. Null for anything else.
    @param {string} said @returns {{ version: string, ahead: boolean } | null} */
export function readDescribe(said) {
  const m = said.trim().match(/^v(\d+\.\d+\.\d+)-(\d+)-g[0-9a-f]+$/);
  return m ? { version: m[1], ahead: m[2] !== '0' } : null;
}

const HERE = fileURLToPath(new URL('.', import.meta.url));
const PACKAGE = () => JSON.parse(readFileSync(new URL('../../packages/react/package.json', import.meta.url), 'utf8')).version;

/** The last release and whether this build is past it. `cwd` (the repository to ask) and `pkg` (the react package's
    version) are given by the tests.
    @param {{ cwd?: string, pkg?: string }} [at] @returns {{ version: string, ahead: boolean }} */
export function siteVersion({ cwd = HERE, pkg = PACKAGE() } = {}) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    /* the release's own commit, tagged or not yet */
    if (git('log', '-1', '--format=%s').trim() === `release: ${pkg}`) return { version: pkg, ahead: false };
    /* release tags only (vX.Y.Z: no other character after the v), on main's own line: a tag on a merged branch, or
       another kind of tag that is nearer, is not the release this build follows */
    const read = readDescribe(git('describe', '--tags', '--long', '--first-parent', '--match', 'v[0-9]*.[0-9]*.[0-9]*', '--exclude', 'v*[!0-9.]*'));
    if (read) return read;
  } catch { /* no git, or no tag to count from */ }
  return { version: pkg, ahead: false };
}
