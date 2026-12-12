// A change to tests/e2e/run.mjs that only registers new suites: the suites it adds, or null when it does anything
// else. tests/e2e/affected.mjs runs every suite when the runner changes, because a change to it can change what any
// suite does; adding a suite (its line, its comment, its estimate in EST) changes nothing for the others, so the new
// suites alone run then (the full run on main still runs every suite).
//
// The base and the head must be the same once comments, whitespace, the new suites' registration lines and their EST
// entries are taken out, and every suite added must be new (named nowhere in the base). Registration lines:
// `perEngine(checks|motion, '<label>', '<file>.mjs');`, the form every suite in one phase and all engines takes, the
// file a suite of its own (`<name>.mjs`) or a Playwright Test spec (`spec/<name>.spec.mjs`, #60).
// Anything else (a variant, a shard, a timing suite, a phase or an option changed) is not recognised: null.
const COMMENTS = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm;
const STRINGS = /('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)/;
/* a suite's name as run.mjs gives it */
const SUITE = String.raw`(?:spec\/[\w-]+\.spec|[\w-]+)\.mjs`;
const REG = new RegExp(String.raw`^\s*perEngine\((?:checks|motion), '[^'\\\n]*', '(${SUITE})'\);[ \t]*$`, 'gm');

export function addedSuites(baseSrc, headSrc) {
  const named = (src) => new Set([...src.matchAll(new RegExp(`'(${SUITE})'`, 'g'))].map((m) => m[1]));
  const before = named(baseSrc.replace(COMMENTS, ''));
  const head = headSrc.replace(COMMENTS, '');
  const added = [...new Set([...head.matchAll(REG)].map((m) => m[1]))].filter((s) => !before.has(s));
  if (!added.length) return null;
  let rest = head;
  for (const s of added) {
    const esc = s.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');   /* every character a pattern reads, backslash first */
    /* its registration line(s), and its estimate: `'x.mjs': 12,` (or the last entry, without the comma) */
    rest = rest.replace(new RegExp(`^\\s*perEngine\\((?:checks|motion), '[^'\\\\\\n]*', '${esc}'\\);[ \\t]*$`, 'gm'), '');
    rest = rest.replace(new RegExp(`'${esc}': \\d+(?:\\.\\d+)?\\s*,?`, 'g'), '');
  }
  /* a file the base did not know is named nowhere else in what is left */
  if (added.some((s) => rest.includes(`'${s}'`))) return null;
  /* whitespace set aside outside string literals only: a space put into a file name ('a .mjs') is a change */
  const flat = (src) => src.split(STRINGS).map((part, i) => (i % 2 ? part : part.replace(/\s+/g, ' ').replace(/ ?([^\w$ ]) ?/g, '$1')))
    .join('').replace(/,(?=[}\]])/g, '');
  return flat(rest) === flat(baseSrc.replace(COMMENTS, '')) ? added.sort() : null;
}
