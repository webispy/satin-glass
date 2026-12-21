// The notes of a GitHub release, from CHANGELOG.md: the install line, then that version's section without its
// heading. .github/workflows/publish-release.yml runs it in its gate, which also makes it the check that the section
// is there.
//   node scripts/release-notes.mjs <X.Y.Z> [CHANGELOG.md]   prints the notes; exits 1, saying why, when the section
//                                                          is missing, repeated, empty or not `## X.Y.Z — YYYY-MM-DD`
// A section runs from its `## ` heading to the next `## ` heading outside a code fence (or the end of the file).
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

/** That version's section of a changelog, without its heading; throws when there is not exactly one, or it is empty. */
export function changelogSection(text, version) {
  if (!VERSION.test(version)) throw new Error(`"${version}" is not a version (X.Y.Z)`);
  const lines = text.replace(/\r/g, '').split('\n');
  const heading = new RegExp(`^## ${version.replace(/\./g, '\\.')}(?=\\s|$)`);
  const exact = new RegExp(`^## ${version.replace(/\./g, '\\.')} — \\d{4}-\\d{2}-\\d{2}$`);
  const starts = [];
  // a fence closes only with its own character, at least as long, and nothing after it (CommonMark); indentation is
  // not counted, so a fence inside a list item is one too (a `## ` heading starts the line anyway)
  let fence = null, start = -1, end = lines.length;
  lines.forEach((l, i) => {
    const f = l.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (f && !fence && !(f[1][0] === '`' && f[2].includes('`'))) { fence = f[1]; return; }
    if (f && fence && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) { fence = null; return; }
    if (fence || !l.startsWith('## ')) return;
    if (heading.test(l)) starts.push(i);
    if (start >= 0 && end === lines.length && i > start) end = i;
    if (start < 0 && heading.test(l)) start = i;
  });
  if (!starts.length) throw new Error(`CHANGELOG.md has no section "## ${version} — YYYY-MM-DD"`);
  if (starts.length > 1) throw new Error(`CHANGELOG.md has ${starts.length} sections for ${version}`);
  if (!exact.test(lines[start])) throw new Error(`the heading "${lines[start]}" is not "## ${version} — YYYY-MM-DD"`);
  const body = lines.slice(start + 1, end).join('\n').trim();
  if (!body) throw new Error(`CHANGELOG.md's section for ${version} is empty`);
  return body;
}

/** The release notes: how to install this version, then its changelog section. */
export function releaseNotes(text, version) {
  const section = changelogSection(text, version);
  return ['```sh', `npm i @satin-glass/react@${version}`, '```', '', section, ''].join('\n');
}

/* run as the command, not imported: by the file's real path, as a link to it gives another path; no file at all
   (`node -` reading an import from stdin) is an import */
const asCommand = () => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (asCommand()) {
  const [version, file = 'CHANGELOG.md'] = process.argv.slice(2);
  try {
    process.stdout.write(releaseNotes(readFileSync(file, 'utf8'), version ?? ''));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
