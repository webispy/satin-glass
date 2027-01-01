// The docs' list of tokens (the reference's Tokens guide, reference/#/guide/tokens): every --sg-* variable tokens.css
// declares, its value in each of the four themes, and the components that read it. Nothing is kept by hand: apps/docs
// runs this with docs-specs.mjs before it starts, builds or typechecks, and the output
// (apps/docs/src/generated/tokens.json) is not committed.
//
// Sources: packages/tokens/dist/tokens.css (the file an app loads, so the packages are built first, as the docs need
// anyway), packages/tokens/src (which names are the palette's and the themes'), packages/core/styles/*.css (the rules
// that read a token) and scripts/components.json (the classes each export writes, and where its code is).
//
// Values: a theme's are those of an element with data-sg-theme set to it, with inset grooves, the lively motion and touch
// sizes off; what the system's settings, flat grooves or touch sizes change is left out.
// Where a token is used: a rule's components are those that write a class of the last part of its selector that has
// one; its own code counts too, with the helpers it calls (var(--sg-…) in an inline style; a name with a part filled
// in counts for every token it can be). A token another token's value is built from names that token (`by`). Left out:
// what a component gets through another one it renders, and what core's scripts read (the guide says so).
// It stops, naming the token or the selector, where tokens.css is older than the tokens' source, holds a selector or a
// nested rule it does not know, or leaves a token without a value in one of the themes.
//   node scripts/docs-tokens.mjs [--show name,name]
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { tsImport } from 'tsx/esm/api';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(`${ROOT}${p}`, 'utf8');
const CSS = 'packages/tokens/dist/tokens.css', OUT = 'apps/docs/src/generated/tokens.json';
const THEMES = ['light', 'dark', 'light-hc', 'dark-hc'];
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const stop = (why) => { console.error(`docs-tokens: ${why}`); process.exit(1); };
if (!existsSync(`${ROOT}${CSS}`)) stop(`${CSS} is not there; run \`pnpm build\` first`);
const manifest = JSON.parse(read('scripts/components.json')).exports;
const { palette, themes, defaultMotion } = await tsImport(`${ROOT}packages/tokens/src/index.ts`, import.meta.url);

/* ---- the declarations of each selector, media queries (the system's settings, print) left out; the dark
   themes' own are under `@media screen` alone, which every page on a screen is ---- */
const rules = [], conditional = new Map();
postcss.parse(read(CSS), { from: CSS }).walkRules((rule) => {
  if (rule.parent.type === 'rule') stop(`${CSS}: \`${rule.selector}\` is nested in \`${rule.parent.selector}\`, which this script does not read`);
  if (rule.parent.type !== 'root' && !(rule.parent.name === 'media' && rule.parent.params === 'screen')) { rule.walkDecls(/^--sg-/, (d) => { conditional.set(d.prop, `@${rule.parent.name} ${rule.parent.params}`); }); return; }
  const decls = rule.nodes.filter((n) => n.type === 'decl');
  /* the private flags that say which theme is drawn (--_hc, --_light …) and a token left unset hold no value to list */
  if (rule.selector.startsWith(':where(') && decls.every((d) => d.prop.startsWith('--_') || d.value === 'initial')) return;
  rules.push({ selectors: rule.selectors, decls });
});
const names = [];
for (const { decls } of rules) for (const d of decls) if (d.prop.startsWith('--sg-') && !names.includes(d.prop)) names.push(d.prop);

/* what an element of the theme has: the root's values, then those of the rules that match the element itself, the more
   specific over the less (each selector here is `:root` or attributes, which weigh the same) and the later over the earlier */
const ATTR = /\[data-sg-(theme|motion|reduce-motion|grooves|touch-sizes)(?:([$~]?=)"([^"]*)")?\]/g;
/* a theme left to the system, or none set: the media queries' answers, which are the four themes again */
const system = (s) => s.includes('[data-sg-theme="system"]') || s === ':root:not([data-sg-theme])';
for (const { selectors, decls } of rules) for (const s of selectors) {
  if (decls.some((d) => d.prop.startsWith('--')) && s !== ':root' && !system(s) && s.replace(ATTR, '') !== '') stop(`${CSS}: the selector \`${s}\` is not one this script knows; teach it to matches()`);
}
const matches = (sel, theme) => {
  if (sel === ':root') return true;
  if (system(sel)) return false;
  const has = { theme, motion: defaultMotion, 'reduce-motion': 'false', grooves: 'inset', 'touch-sizes': 'off' };
  return [...sel.matchAll(ATTR)].every(([, name, op, value]) => !op || (op === '=' ? has[name] === value : op === '~=' ? has[name].split(' ').includes(value) : has[name].endsWith(value)));
};
const weight = (sel) => (sel === ':root' ? 1 : [...sel.matchAll(ATTR)].length);
const valuesOf = (theme) => {
  const has = new Map(), by = new Map();
  for (const { selectors, decls } of rules) {
    const w = Math.max(0, ...selectors.filter((s) => matches(s, theme)).map(weight));
    if (w) for (const d of decls) if (w >= (by.get(d.prop) ?? 0)) { has.set(d.prop, d.value); by.set(d.prop, w); }
  }
  return has;
};
/* a spring is worked out from the motion personality's private value, where motion is not reduced */
const settle = (has, value) => value.replace(/^var\(--_rmv-[\w-]+, var\((--_m-[\w-]+)\)\)$/, (_, k) => has.get(k) ?? value);
const themed = Object.fromEntries(THEMES.map((t) => [t, valuesOf(t)]));
/* what fills a rail has a colour of its own in one high-contrast theme (packages/tokens/src/rail.ts); in the others it is
   unset, and the part draws the colour it is named after */
for (const t of THEMES) for (const [n, v] of themed[t]) {
  const m = /^var\(--_hc\) var\(--_(light|dark)\) (#[\da-f]{6})$/.exec(v);
  if (m) themed[t].set(n, t === (m[1] === 'light' ? 'dark-hc' : 'light-hc') ? m[2] : 'unset');
}
for (const [n, at] of conditional) if (!names.includes(n)) stop(`${CSS}: ${n} is declared only in \`${at}\`, so it has no value of its own to show`);
for (const t of THEMES) {
  for (const n of names) if (!themed[t].has(n)) stop(`${CSS}: ${n} has no value in the theme ${t}`);
  /* the build, against the source it was made from */
  for (const [k, v] of Object.entries(themes[t])) if (themed[t].get(`--sg-${k}`) !== String(v)) stop(`${CSS} is not of the current source (--sg-${k} in ${t} is \`${themed[t].get(`--sg-${k}`)}\`, not \`${v}\`); run \`pnpm build\` first`);
}
for (const [hue, steps] of Object.entries(palette)) for (const [k, v] of Object.entries(steps)) if (themed.light.get(`--sg-${hue}-${k}`) !== String(v)) stop(`${CSS} is not of the current source (--sg-${hue}-${k}); run \`pnpm build\` first`);

/* ---- who reads it ---- */
const readsOf = (text) => [...text.matchAll(/--sg-[\w-]+/g)].map((m) => m[0]);
const users = new Map(names.map((n) => [n, new Set()]));
const exact = new Map(), prefixes = [];   /* class -> the exports that write it; sg-glass--* as a prefix */
for (const [name, e] of Object.entries(manifest)) for (const c of e.classes ?? []) {
  if (c.endsWith('*')) prefixes.push([c.slice(0, -1), name]);
  else exact.set(c, [...(exact.get(c) ?? []), name]);
}
const writers = (c) => [...(exact.get(c) ?? []), ...prefixes.filter(([p]) => c.startsWith(p)).map(([, n]) => n)];
for (const file of readdirSync(`${ROOT}packages/core/styles`).filter((f) => f.endsWith('.css')).sort(byText)) {
  postcss.parse(read(`packages/core/styles/${file}`), { from: file }).walkRules((rule) => {
    const tokens = rule.nodes.filter((n) => n.type === 'decl').flatMap((d) => readsOf(d.value)).filter((n) => users.has(n));
    if (!tokens.length) return;
    /* native nesting: a nested rule without a class of its own is on its parent's element */
    let selectors = rule.selectors;
    for (let p = rule.parent; p && p.type !== 'root' && !selectors.some((s) => /\.sg-/.test(s)); p = p.parent) if (p.type === 'rule') selectors = p.selectors;
    for (const s of selectors) {
      const last = s.split(/(?<=[^\s>+~,(])[\s>+~]+(?![^([]*[)\]])/).filter((part) => /\.sg-/.test(part)).at(-1) ?? '';
      for (const [, c] of last.replace(/:not\([^)]*\)/g, '').matchAll(/\.(sg-[\w-]+)/g)) for (const w of writers(c)) for (const n of tokens) users.get(n).add(w);
    }
  });
}
/* an export's own code and that of the declarations it reaches (its `internals`), without comments */
const files = {}, linesOf = (f) => (files[f] ??= read(`packages/react/src/${f}`).split('\n'));
const declOf = (mod, name) => {
  const file = existsSync(`${ROOT}packages/react/src/${mod}.tsx`) ? `${mod}.tsx` : `${mod}.ts`, lines = linesOf(file);
  const from = lines.findIndex((l) => new RegExp(`^(?:export )?(?:const|let|function) ${name}\\b`).test(l));
  if (from < 0) return '';
  const next = lines.findIndex((l, i) => i > from && /^(?:export |const |let |function |type |interface |\/\*)/.test(l));
  return lines.slice(from, next < 0 ? undefined : next).join('\n');
};
const words = (code) => new Set([...code.matchAll(/'([a-z]+)'/g)].map((m) => m[1]));
const tones = words(/^export type Tone = .*$/m.exec(read('packages/react/src/utils.ts'))[0]);
for (const [name, e] of Object.entries(manifest)) {
  if (!e.src) continue;
  const [file, lines] = e.src.split(':'), [from, to] = lines.split('-').map(Number);
  const code = [linesOf(file).slice(from - 1, to ?? from).join('\n'), ...e.internals.map((x) => declOf(...x.split(':')))].join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const known = new Set([...words(code), ...tones]);
  for (const [, n] of code.matchAll(/var\((--sg-(?:[\w-]|\$\{[^}]*\})+)/g)) {
    if (!n.includes('${')) { users.get(n)?.add(name); continue; }
    /* a name with a part filled in: any token that fits; where nothing before the part says which kind, only a word the
       code (or the tones' type) names */
    const re = new RegExp(`^${n.replace(/\$\{[^}]*\}/g, '([\\w]+)')}$`), open = n.startsWith('--sg-${');
    for (const t of names) { const m = re.exec(t); if (m && (!open || known.has(m[1]))) users.get(t).add(name); }
  }
}
const built = (n) => names.filter((o) => o !== n && THEMES.some((t) => readsOf(themed[t].get(o)).includes(n))).sort(byText);

/* ---- the groups, in the order the guide shows them ---- */
const hues = new RegExp(`^--sg-(${Object.keys(palette).join('|')})-\\d+$`);
const own = (n) => n.slice(5).replace('-on-rail', '');   /* what fills a rail is listed after the colour it stands in for */
const GROUPS = [
  ['theme', (n) => own(n) in themes.light], ['palette', (n) => hues.test(n)], ['space', (n) => /^--sg-space-/.test(n)],
  ['radius', (n) => /^--sg-radius-/.test(n)], ['type', (n) => /^--sg-(font|text)-/.test(n)], ['size', (n) => /^--sg-size-/.test(n)],
  ['motion', (n) => /^--sg-(spring|motion|duration|ease)-/.test(n)], ['layer', (n) => /^--sg-z-/.test(n)],
  ['depth', (n) => /^--sg-(depth|shadow|lit|selection|surface-outline)/.test(n)], ['material', () => true],
];
const groups = Object.fromEntries(GROUPS.map(([g]) => [g, []]));
for (const n of names) {
  const values = THEMES.map((t) => settle(themed[t], themed[t].get(n)));
  const component = [...users.get(n)].filter((x) => /^[A-Z]/.test(x)).sort(byText), by = built(n);
  groups[GROUPS.find(([, is]) => is(n))[0]].push({ name: n, values: new Set(values).size === 1 ? values.slice(0, 1) : values, used: component, ...(by.length && { by }) });
}

/* the themes' own order, not the order the depth tokens and flat grooves bring in */
const order = Object.keys(themes.light);
groups.theme.sort((a, b) => order.indexOf(own(a.name)) - order.indexOf(own(b.name)) || a.name.length - b.name.length);

const shown = process.argv.indexOf('--show');
if (shown > 0) { for (const n of process.argv[shown + 1].split(',')) console.log(JSON.stringify(Object.values(groups).flat().find((x) => x.name === `--sg-${n.replace(/^--sg-/, '')}`), null, 1)); process.exit(0); }
mkdirSync(`${ROOT}apps/docs/src/generated`, { recursive: true });
writeFileSync(`${ROOT}${OUT}`, JSON.stringify(groups) + '\n');
console.log(`wrote ${names.length} tokens (${Object.entries(groups).map(([g, l]) => `${g} ${l.length}`).join(', ')})`);
