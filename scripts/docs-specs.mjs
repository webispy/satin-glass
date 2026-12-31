// The docs' spec sheets (the reference, reference/#/Button), read from the sources: for every exported component, what a designer or a tester
// checks it against — its parts with their corners, spacing, sizes, text and material as tokens (with the value each
// token has in the default light theme and the lively motion), its variants, the states its stylesheet draws, how
// each setting (high contrast, reduced transparency, reduced motion, forced colours…) redraws it, what moves and on
// which spring, the roles, ARIA attributes and keys its code handles, and the docs pages and e2e suites that show and
// check it. The reference's other entries — types (object types and aliases), hooks and functions — get their
// category and the demos that name them here; what they hold is in props.json. Nothing is kept by hand: apps/docs runs
// this before it starts, builds or typechecks, and the output (apps/docs/src/generated/specs.json) is not committed.
//
// Sources: scripts/components.json (where each export is, the classes it writes, its pages and suites — CI keeps it
// current), apps/docs/src/generated/props.json (its options), packages/core/styles/*.css (the rules for its classes,
// parsed with PostCSS) and packages/tokens/src (the token values).
//
// How a rule is placed: each selector of a rule is expanded over the alternatives of :is() and :where(), then read
// as compounds. A rule belongs to a component when a compound holds one of the component's own classes: the last
// such compound names the part, and what follows it (an element, another component's class, attributes alone) names a
// part inside it (.sg-table tbody tr, .sg-drawer__header > [data-sg-close], .sg-badge-anchor > .sg-badge; a sibling
// combinator stays in the name: li + li). A rule
// with a class of another component up to that compound styles it inside that component and is only named
// (`styledIn`). What else the compounds and the at-rules ask for decides where the declarations go:
//   a state      :hover, :focus-visible, :disabled, [aria-checked="true"], .is-shown… ([aria-pressed="false"] is
//                "not selected")
//   a setting    forced colours, prefers-contrast, a high-contrast theme, reduced transparency or motion, right to left
//   a variant    a modifier class, any other attribute or pseudo-class, a width or container query, the part inside
//                another of its kind (a glass on a glass)
//   a part       a pseudo-element (::before), and a place among siblings (:first-child) on the part or inside it, is
//                a part of its own; on an element around it, a place is a variant
// and only declarations with none of these are the part's defaults. A :not() that keeps a rule out of components'
// own elements (Prose's [class^="sg-"]) is where it applies, not a condition. A custom property that is no token and
// has a default (var(--sg-badge-ring, var(--sg-bg))) is shown as a hook: --sg-badge-ring (default bg). A modifier of the component's block that it never
// writes is another component's (.sg-check--radio is Radio's, not Checkbox's): its rules are left out. One it always
// writes (a whole argument of its only class list for that element, cx('sg-check', 'sg-check--radio', …)) is no
// variant: its rules are the defaults. An input type a rule asks for ([type="checkbox"] on an input) is met or not by
// the inputs the component renders.
//   node scripts/docs-specs.mjs [--show Name,Name]
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { tsImport } from 'tsx/esm/api';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(`${ROOT}${p}`, 'utf8');
const OUT = 'apps/docs/src/generated/specs.json';
const PLACES = 'apps/docs/src/generated/places.json';
const STYLES = 'packages/core/styles/';
const SRC = 'packages/react/src/';
/* plain code-point order: the output must not depend on the machine's locale */
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const manifest = JSON.parse(read('scripts/components.json'));
const PROPS = JSON.parse(read('apps/docs/src/generated/props.json'));
const tokens = await tsImport(`${ROOT}packages/tokens/src/index.ts`, import.meta.url);

/* ---- token values: --sg-<name> -> its value in the reference theme (light) and motion (lively) ---- */
const TOKEN = new Map();
for (const [k, v] of Object.entries(tokens.themes.light)) TOKEN.set(k, v);
for (const [k, v] of Object.entries(tokens.space)) TOKEN.set(`space-${String(k).replace('.', '_')}`, v);
for (const [k, v] of Object.entries(tokens.radius)) TOKEN.set(`radius-${k}`, k === 'full' ? 'capsule' : v);
for (const [k, v] of Object.entries(tokens.size)) TOKEN.set(`size-${k}`, v);
for (const [k, v] of Object.entries(tokens.duration)) TOKEN.set(`duration-${k}`, `${v}ms`);
for (const [k, v] of Object.entries(tokens.material)) TOKEN.set(k, v);
for (const [name, [fs, lh, fw, tr]] of [...Object.entries(tokens.typography), ...Object.entries(tokens.controlText)]) {
  TOKEN.set(`text-${name}-size`, `${fs}px`); TOKEN.set(`text-${name}-line`, `${lh}px`);
  TOKEN.set(`text-${name}-weight`, String(fw)); TOKEN.set(`text-${name}-tracking`, `${tr}em`);
}
const lively = tokens.motions[tokens.defaultMotion];
for (const n of tokens.SPRING_NAMES) TOKEN.set(`spring-${n}-duration`, `${tokens.springDuration(lively[n])}ms`);

/* the end of the parenthesised group that opens at s[open] */
function closeOf(s, open) {
  let depth = 0;
  for (let j = open; j < s.length; j++) { if (s[j] === '(') depth++; else if (s[j] === ')' && --depth === 0) return j; }
  return s.length - 1;
}
/* a value with its tokens named and resolved, innermost first: `var(--sg-radius-md)` -> `radius-md (12px)`,
   `var(--sg-spring-snappy)` -> `spring snappy`. A token's own fallback is dropped (tokens are always defined); a
   private variable (--_x, set by the component) is shown as written, with its fallback */
function show(value) {
  let v = value.replace(/\s+/g, ' ').trim(), i;
  for (let guard = 0; guard < 200 && (i = v.lastIndexOf('var(--sg-')) >= 0; guard++) {
    const end = closeOf(v, i + 3), name = v.slice(i + 4, end).split(',')[0].trim().slice(5);
    /* a custom property that is no token and comes with a default (var(--sg-badge-ring, var(--sg-bg))) is a hook an
       app or a container may set: named whole, with its default */
    const fallback = splitTop(v.slice(i + 4, end), /,/).slice(1).join(', ');
    const text = name.startsWith('spring-') && !name.endsWith('-duration') ? `spring ${name.slice(7)}`
      : TOKEN.has(name) ? `${name} (${TOKEN.get(name)})` : fallback ? `--sg-${name} (default ${fallback})` : name;
    v = v.slice(0, i) + text + v.slice(end + 1);
  }
  return v.replace(/var\((--_[a-z0-9_-]+)\)/g, '$1');
}

/* ---- the stylesheets as flat rules: { selector, at: ['@media …'], decls: [[prop, value]] } ---- */
const RULES = [];
for (const file of readdirSync(`${ROOT}${STYLES}`).filter((f) => f.endsWith('.css')).sort(byText)) {
  postcss.parse(read(`${STYLES}${file}`), { from: file }).walkRules((rule) => {
    const at = [];
    let selectors = rule.selectors;
    for (let p = rule.parent; p && p.type !== 'root'; p = p.parent) {
      if (p.type === 'atrule') {
        if (/keyframes$/i.test(p.name)) return;
        if (p.name !== 'layer') at.unshift(`@${p.name} ${p.params}`);
      } else if (p.type === 'rule') {   /* native nesting: & is the parent, else a descendant */
        const inner = selectors;
        selectors = p.selectors.flatMap((ps) => inner.map((s) => (s.includes('&') ? s.replaceAll('&', ps) : `${ps} ${s}`)));
      }
    }
    const decls = rule.nodes.filter((n) => n.type === 'decl').map((d) => [d.prop, d.value + (d.important ? ' !important' : '')]);
    if (decls.length) for (const selector of selectors) RULES.push({ file, selector: selector.replace(/\s+/g, ' ').trim(), at, decls });
  });
}

/* ---- selectors ---- */
/* split at top-level characters matched by re (not inside parentheses, brackets or quotes) */
function splitTop(s, re) {
  const out = []; let depth = 0, quote = null, cur = '';
  for (const c of s) {
    if (quote) { if (c === quote) quote = null; cur += c; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    if (depth === 0 && !quote && re.test(c)) { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}
/* one selector for each alternative of the :is() and :where() lists (at most 64) */
function expand(sel, n = 0) {
  const m = /:(is|where)\(/.exec(sel);
  if (!m || n > 6) return [sel];
  const open = m.index + m[0].length - 1, close = closeOf(sel, open);
  const before = sel.slice(0, m.index), after = sel.slice(close + 1);
  /* an alternative with combinators is a complex selector: it takes the place of the group whole */
  return splitTop(sel.slice(open + 1, close), /,/).flatMap((a) => expand(`${before}${a}${after}`, n + 1)).slice(0, 64);
}
const compoundsOf = (sel) => splitTop(sel, /[\s>+~]/);   /* combinators at the top level only, not in :has(> …) */

/* ---- a component's switches: private variables its own rules set to nothing or to `initial` (DiffView's --_inl and
   --_spl), which other rules read as `var(--_inl, A)`: A where the switch is on, the property's initial value where it
   is off. The rule that sets them with no other condition (on the component's own class) gives their default; each
   other rule that sets them (a modifier, an attribute, a container query) is a variant, and the rules that read them
   are spelt out for the default and for each variant (around them: the variant's selector but its last compound).
   Switches set on :root or a theme boundary (reduced transparency's --_rt) are settings, read as written */
{
  const SW = /^--_[a-z0-9-]+$/, flag = (v) => (v.trim() === '' ? '' : v.trim() === 'initial' ? 'initial' : null);
  const setters = RULES.filter((r) => r.decls.some(([p, v]) => SW.test(p) && flag(v) !== null));
  const names = new Set(setters.flatMap((r) => r.decls.filter(([p, v]) => SW.test(p) && flag(v) !== null).map(([p]) => p)));
  for (const n of [...names]) { const fs = new Set(setters.flatMap((r) => r.decls.filter(([p]) => p === n).map(([, v]) => flag(v)))); if (fs.size < 2) names.delete(n); }
  const state = (r) => Object.fromEntries(r.decls.filter(([p, v]) => names.has(p) && flag(v) !== null).map(([p, v]) => [p, flag(v)]));
  const own = setters.filter((r) => Object.keys(state(r)).length);
  const base = own.find((r) => !r.at.length && /^\.sg-[a-z0-9_-]+$/.test(r.selector));
  if (base) {
    const def = state(base), switches = new Set(Object.keys(def));
    const variants = own.filter((r) => r !== base && Object.keys(state(r)).every((n) => switches.has(n)))
      .map((r) => ({ prefix: r.selector.slice(0, r.selector.length - compoundsOf(r.selector).at(-1).length).trim(), at: r.at, st: { ...def, ...state(r) } }));
    /* var(--_x, A) with the switch on is A, off is nothing */
    const resolve = (v, st) => {
      let out = v, i;
      for (let guard = 0; guard < 100; guard++) {
        const m = [...out.matchAll(/var\((--_[a-z0-9-]+)\s*,/g)].reverse().find((x) => x[1] in st);
        if (!m) break;
        i = m.index; const end = closeOf(out, i + 3), fb = splitTop(out.slice(i + 4, end), /,/).slice(1).join(', ');
        out = out.slice(0, i) + (st[m[1]] === 'initial' ? fb : '') + out.slice(end + 1);
      }
      return out.replace(/\s+/g, ' ').trim();
    };
    const reads = (v) => [...switches].some((n) => new RegExp(`var\\(${n}\\b`).test(v));
    const extra = [];
    for (const r of RULES) {
      if (!r.decls.some(([, v]) => reads(v))) continue;
      const plain = r.decls.filter(([, v]) => !reads(v)), switched = r.decls.filter(([, v]) => reads(v));
      r.decls = [...plain, ...switched.map(([p, v]) => [p, resolve(v, def)]).filter(([, v]) => v)];
      for (const vr of variants) {
        const decls = switched.map(([p, v]) => [p, resolve(v, vr.st)]).filter(([, v]) => v);
        if (decls.length) extra.push({ file: r.file, selector: `${vr.prefix} ${r.selector}`, at: [...vr.at, ...r.at], decls });
      }
    }
    RULES.push(...extra);
  }
}
/* ---- high contrast (foundation.css): `var(--_hc, A)var(--_std, B)` is A by default and B in high contrast. The rule keeps
   A, and one under a high-contrast theme, a setting, says B. The --_off values, set on a button or chip that is not
   available and read by the rules that own each property, are spelt out where they are set */
{
  const OFF = { '--_off-bg': 'background', '--_off-ink': 'color', '--_off-o': 'opacity', '--_off-line': 'box-shadow' }, HC = '[data-sg-theme$="-hc"]';
  const at = (v, hc) => {
    let out = v;
    for (;;) {
      const m = /var\(--_(hc|std|off-[a-z]+)\s*(,)?/.exec(out);
      if (!m) return out.replace(/\s+/g, ' ').trim();
      const end = closeOf(out, m.index + 3), kept = m[1] === 'hc' ? !hc : m[1] === 'std' ? hc : true;
      out = out.slice(0, m.index) + (kept && m[2] ? out.slice(m.index + m[0].length, end) : '') + out.slice(end + 1);
    }
  };
  const reads = (v) => /var\(--_(hc|std|off-[a-z]+)\b/.test(v), extra = [];
  /* the colour scheme's pair, `var(--_light, A)var(--_dark, B)`: A by default. A rule under the dark theme, a setting,
     says what differs there without high contrast */
  const SCHEME = /var\(--_(light|dark),\s*/;
  const scheme = (v, deep) => {
    let out = v;
    for (let m; (m = SCHEME.exec(out));) { const end = closeOf(out, m.index + 3); out = out.slice(0, m.index) + ((m[1] === 'dark') === deep ? out.slice(m.index + m[0].length, end) : '') + out.slice(end + 1); }
    return out;
  };
  for (const r of RULES) {
    const dark = r.decls.filter(([, v]) => SCHEME.test(v)).map(([p, v]) => [p, at(scheme(v, true), false)]);
    if (!dark.length) continue;
    r.decls = r.decls.map(([p, v]) => [p, scheme(v, false)]);
    extra.push({ file: r.file, selector: `[data-sg-theme="dark"] ${r.selector}`, at: r.at, decls: dark });
  }
  for (const r of RULES) {
    if (!r.decls.some(([p, v]) => reads(v) || p in OFF)) continue;
    const hc = r.decls.filter(([p, v]) => reads(v) && !(p in OFF) && at(v, true) !== at(v, false)).map(([p, v]) => [p, at(v, true)]);
    const off = r.decls.filter(([p, v]) => p in OFF && reads(v)).map(([p, v]) => [OFF[p], at(v, true)]);
    r.decls = r.decls.filter(([p]) => !(p in OFF)).map(([p, v]) => [p, reads(v) ? at(v, false) : v]).filter(([, v]) => v);
    if (hc.length || off.length) extra.push({ file: r.file, selector: `${HC} ${r.selector}`, at: r.at, decls: [...hc, ...off] });
  }
  RULES.push(...extra);
}
/* the classes a compound selects by: not those inside :not() or :has(), which exclude or look elsewhere */
const stripFns = (c) => { let s = c, m; while ((m = /:(not|has)\(/.exec(s))) s = s.slice(0, m.index) + s.slice(closeOf(s, m.index + m[0].length - 1) + 1); return s; };
const classesIn = (compound) => [...stripFns(compound).matchAll(/\.(sg-[a-z0-9_-]+)/g)].map((m) => m[1]);
/* a compound's conditions besides its classes, as written: [attr], :pseudo(…), ::pseudo-element */
function qualifiers(compound) {
  const out = [];
  for (let i = 0; i < compound.length;) {
    const c = compound[i];
    if (c === '[') { const j = compound.indexOf(']', i); out.push(compound.slice(i, j + 1)); i = j + 1; continue; }
    /* a state class the code sets (.is-shown, .is-active), not a class of the library's own (.sg-…) */
    if (c === '.' && /^\.(is|has)-/.test(compound.slice(i))) { const m = /^\.[a-z0-9-]+/.exec(compound.slice(i)); out.push(m[0]); i += m[0].length; continue; }
    if (c === ':') {
      const m = /^::?[a-z-]+/.exec(compound.slice(i));
      let q = m[0], j = i + q.length;
      if (compound[j] === '(') { const k = closeOf(compound, j); q += compound.slice(j, k + 1); j = k + 1; }
      out.push(q); i = j; continue;
    }
    i++;
  }
  return out;
}

/* a place among siblings: a part of its own (the first dot's wider target), not a variant one could choose */
const PLACE = /^:(first|last|only)-(child|of-type)$|^:nth-(last-)?(child|of-type)\(/;
/* a qualifier as a state ('' for the enabled default), or null */
const STATES = [
  [/^:hover$|^\[data-sg-lit\]$/, 'hover'],
  [/^:active$|^\[data-(sg-)?press(ed|ing)|^\.is-pressed$/, 'pressed'],
  [/^\.is-shown$/, 'shown'],
  [/^\.is-keyed$/, 'keyed'],
  [/^:focus-visible$|^:focus-within$|^:focus$/, 'focus'],
  [/^:disabled$|^\[aria-disabled|^\[data-disabled|^\[disabled\]$|^:read-only$|^\[readonly\]$/, 'disabled'],
  [/^\[aria-invalid|^:invalid$|^:user-invalid$|^\[data-invalid/, 'invalid'],
  [/^\[aria-(checked|selected|pressed|current)|^:checked$|^\[data-(selected|checked|on|picked)\b|^\[data-state="?(on|checked)/, 'selected'],
  [/^\[aria-expanded|^\[data-(open|expanded)\b|^\[open\]$|^:popover-open$|^\.is-open$/, 'open'],
  [/^\[data-(sg-)?(drag|dragging|panning)\b/, 'dragging'],
  /* a row opening or folding away (useRows, #387) */
  [/^\[data-sg-moving\]$/, 'moving'],
  [/^:placeholder-shown$|^:empty$|^\[data-empty/, 'empty'],
  [/^\[hidden\]$|^\[data-hidden\b/, 'hidden'],
  [/^\[data-(loading|busy)\b|^\[aria-busy/, 'loading'],
  [/^\[data-active\b|^\.is-active$/, 'active'],
  /* a page pushed onto a navigation stack (depth 1 and on) */
  [/^:not\(\[data-depth="?0"?\]\)$/, 'stacked'],
];
function stateOf(q) {
  if (/^:indeterminate$|^\[aria-checked="?mixed/.test(q)) return 'mixed';
  /* focus shown only when it did not come from a pointer: the focus state itself */
  if (/^:not\(\[data-sg-pointer\]\)$/.test(q)) return '';
  if (/^\[data-depth="?0"?\]$/.test(q)) return 'not stacked';
  /* a rule that keeps out of components' own elements and opted-out subtrees (Prose: :not([class^="sg-"], …,
     [data-sg-prose-ignore])) has no condition: that is where it applies */
  if (/^:not\(/.test(q) && splitTop(q.slice(5, -1), /,/).every((a) => /\[class[\^*]=|\[data-sg-[a-z-]*ignore\]/.test(a))) return '';
  for (const [re, s] of STATES) if (re.test(q)) return /="?false"?\]$/.test(q) ? `not ${s}` : s;
  /* disabled by a fieldset around it, which the control inside shows: .sg-check:has(> :disabled) (#889) */
  /* …and nothing else asked of it: the selected tab disabled (:has(> .sg-tabs__tab[aria-selected="true"]:disabled))
     stays as written */
  if (/^:has\(/.test(q) && splitTop(q.slice(5, -1), /,/).every((a) => /:disabled$/.test(a.trim()) && !/[[:]/.test(a.trim().slice(0, -9).replace(/:(where|is)\(([^()]*)\)/g, '$2')))) return 'disabled';
  const not = /^:not\((.*)\)$/.exec(q);
  /* not disabled in either way (:not([data-disabled="true"], :has(> :disabled))): the enabled default */
  if (not && splitTop(not[1], /,/).every((a) => stateOf(a.trim()) === 'disabled')) return '';
  if (not && !/[\s,>+~]/.test(not[1]) && !/\.sg-/.test(not[1])) {
    const s = stateOf(not[1]);
    if (s === 'disabled' || s === 'not disabled') return '';   /* :not(:disabled): the enabled default */
    if (s) return s.startsWith('not ') ? s.slice(4) : `not ${s}`;
  }
  return null;
}
function settingOfQualifier(q) {
  if (/data-sg-theme[$*^]?="?[a-z-]*-hc|data-sg-contrast/.test(q)) return 'high-contrast';
  if (/data-sg-(theme[$*^]?|mode)="?dark/.test(q)) return 'dark';
  if (/data-sg-reduce-transparency/.test(q)) return /="?false/.test(q) ? '' : 'reduced-transparency';
  if (/data-sg-reduce-motion/.test(q)) return 'reduced-motion';
  if (/^:dir\(rtl\)$|\[dir="?rtl|data-sg-rtl/.test(q)) return 'rtl';
  if (/^\[data-sg-theme\]$/.test(q)) return '';   /* any theme root: no condition */
  /* the document's root when no theme is set (:root:not([data-sg-theme]) in a prefers-contrast rule): the at-rule's
     setting is the condition */
  if (/^:root$|^:not\(\[data-sg-theme\]\)$/.test(q)) return '';
  return null;
}
/* an at-rule as a setting, '' (no condition: it narrows to pointers that hover, or uses a supported feature), or null
   (a variant: a width, a container, a fallback) */
function settingOfAt(at) {
  if (/forced-colors:\s*active/.test(at)) return 'forced-colors';
  if (/forced-colors:\s*none/.test(at)) return '';
  if (/prefers-contrast/.test(at)) return 'high-contrast';
  if (/prefers-reduced-transparency/.test(at)) return 'reduced-transparency';
  if (/prefers-reduced-motion/.test(at)) return 'reduced-motion';
  if (/prefers-color-scheme:\s*dark/.test(at)) return 'dark';
  if (/hover:\s*none|pointer:\s*coarse/.test(at)) return 'touch';
  if (/^@media \((hover: hover|pointer: fine)\)( and \((hover: hover|pointer: fine)\))?$/.test(at)) return '';
  if (/^@supports (?!not)/.test(at)) return '';
  return null;
}

/* the properties a sheet shows, by group */
const GROUPS = {
  shape: /^(border(-[a-z]+)*-radius|width|height|min-width|min-height|max-width|max-height|inline-size|block-size|min-inline-size|min-block-size|max-inline-size|max-block-size|aspect-ratio)$/,
  space: /^(padding(-[a-z]+)*|gap|row-gap|column-gap|margin(-[a-z]+)*|inset(-[a-z]+)*|top|right|bottom|left)$/,
  type: /^(font|font-size|font-weight|line-height|letter-spacing|text-transform|font-variant-numeric|text-align)$/,
  material: /^(background|background-color|background-image|backdrop-filter|-webkit-backdrop-filter|box-shadow|border|border-(top|bottom|left|right|block|inline)(-[a-z]+)?|border-color|border-width|outline|outline-offset|outline-color|color|opacity|visibility|filter|fill|stroke|stroke-width)$/,
  motion: /^(transition|transition-[a-z-]+|animation|animation-[a-z-]+)$/,
};
/* a private variable set from a size, space, radius, text or blur token, or in px (--_h: var(--sg-size-control-md)) */
const SIZED = /var\(--sg-(size|space|radius|text|blur)\b|\dpx\b/;
/* a private variable set from a colour token or a colour (--_c: var(--sg-success)): what a tone changes */
const COLOURED = new RegExp(`var\\(--sg-(shadow-[a-z0-9-]+|${Object.keys(tokens.themes.light).filter((k) => /^[a-z0-9-]+$/.test(k)).join('|')})\\b|#[0-9a-f]{3,8}\\b|\\b(rgb|hsl|oklch|oklab|color-mix|color)\\(`, 'i');
/* a private colour, fill or shadow emptied (--_fill: transparent; --_shadow: none), and a part taken away (display:
   none), are material too */
const groupOf = (p, v) => Object.keys(GROUPS).find((g) => GROUPS[g].test(p))
  ?? (/^--_/.test(p) && SIZED.test(v) ? 'vars' : /^--_/.test(p) && COLOURED.test(v) ? 'material'
    : /^--_/.test(p) && /^\s*(transparent|none)\s*$/.test(v) && /fill|solid|shadow|bg|colou?r|tint|ring|line/.test(p) ? 'material'
    : p === 'display' ? 'material' : undefined);

/* ---- the source of an export and the unexported code it reaches, for roles, ARIA and keys ---- */
const FILES = manifest.files;
/* the lines of a source file the manifest names: "120-180", or several ranges ("120-180,185", a component and its
   displayName). None is a mistake: the sheet would lose its roles and keys without a word */
function linesOf(file, ranges) {
  const text = read(`${SRC}${file}`).split('\n');
  const out = ranges.split(',').map((r) => { const [a, b = a] = r.split('-').map(Number); return text.slice(a - 1, b).join('\n'); }).join('\n');
  if (!out.trim()) throw new Error(`docs-specs: no source at ${file}:${ranges}`);
  return out;
}
function sourceOf(name) {
  const e = manifest.exports[name], chunks = [];
  const take = (file, lines) => chunks.push(linesOf(file, lines));
  const [file, lines] = e.src.split(':');
  take(file, lines);
  for (const internal of e.internals) {
    const [mod, decl] = internal.split(':');
    if (/^(utils|glass-class|inert|messages|words)$/.test(mod)) continue;   /* helpers every component reaches (words: the built-in words, whose 'End' is no key) */
    const f = `${mod}.tsx` in FILES ? `${mod}.tsx` : `${mod}.ts`;
    const d = FILES[f]?.find((x) => x.name === decl);
    if (d) take(f, d.lines);
  }
  return chunks.join('\n');
}
/* the export's own code alone, without the code it reaches */
sourceOf.own = (name) => { const [file, lines] = manifest.exports[name].src.split(':'); return linesOf(file, lines); };
const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Enter', 'Escape', 'Tab', 'Backspace', 'Delete'];
/* every opening tag of an element, whole: up to the > outside its braces (an arrow function's is inside them) */
const tagsOf = (code, el) => [...code.matchAll(new RegExp(`<${el}\\b`, 'g'))].map((m) => {
  let depth = 0, i = m.index;
  for (; i < code.length; i++) { const c = code[i]; if (c === '{') depth++; else if (c === '}') depth--; else if (c === '>' && !depth) break; }
  return code.slice(m.index, i);
});
function a11yOf(name) {
  const src = sourceOf(name);
  /* role="x" in JSX or role: 'x' in props; not [role="x"] in a selector string, which finds others' elements */
  const roles = new Set([...src.matchAll(/(?<!\[)\brole[=:]\s*\{?\s*['"]([a-z]+)['"]/g)].map((m) => m[1]));
  for (const m of src.matchAll(/\brole[=:]\s*\{?[^}\n]*\?\s*'([a-z]+)'\s*:\s*'([a-z]+)'/g)) { roles.add(m[1]); roles.add(m[2]); }
  /* a role or none: role={name ? 'img' : undefined}, either way round */
  for (const m of src.matchAll(/\brole[=:]\s*\{?[^}\n]*\?\s*(?:'([a-z]+)'\s*:\s*(?:undefined|null)\b|(?:undefined|null)\s*:\s*'([a-z]+)')/g)) roles.add(m[1] ?? m[2]);
  /* the roles native elements carry without saying so (Sidebar's <nav> is a navigation landmark) */
  /* role={x}: what x can be — a const's values (MenuItem's menuitem, menuitemcheckbox, menuitemradio), or a prop's
     default and the values its type allows (Dialog's alertdialog or dialog) */
  const ROLE = /^(alert|alertdialog|dialog|menu|menuitem|menuitemcheckbox|menuitemradio|status|region|group|listbox|option|tab|tablist|tabpanel|switch|slider|spinbutton|grid|gridcell|row|tree|treeitem|radio|checkbox|button|link|img|log|progressbar|separator|toolbar|tooltip|combobox|searchbox|textbox|navigation|complementary|presentation|none)$/;
  const typeSrc = (() => {   /* its props type, in the same file (types are not in the manifest's declarations) */
    const text = read(`${SRC}${manifest.exports[name].src.split(':')[0]}`), at = text.search(new RegExp(`\\b(?:interface|type)\\s+${name}Props\\b`));
    return at < 0 ? '' : text.slice(at, text.indexOf('\n}', at) + 2);
  })();
  for (const [, v] of src.matchAll(/\brole=\{\s*([A-Za-z_]\w*)\s*\}/g)) {
    const found = [
      ...[...src.matchAll(new RegExp(`\\b(?:const|let)\\s+${v}\\s*=\\s*([^;\\n]+)`, 'g'))].map((m) => m[1]),
      ...[...src.matchAll(new RegExp(`[{,(]\\s*${v}\\s*=\\s*('[a-z]+')`, 'g'))].map((m) => m[1]),
      ...[...typeSrc.matchAll(new RegExp(`\\b${v}\\??:\\s*((?:'[a-z]+'\\s*\\|?\\s*)+)`, 'g'))].map((m) => m[1]),
    ].join(' ');
    for (const [, r] of found.matchAll(/'([a-z]+)'/g)) if (ROLE.test(r)) roles.add(r);
  }
  /* in the code, not in its comments (a comment's "<nav>" is no element); an element that says another role in
     writing (<ul role="tree">) does not carry its own, one given an expression (role={role}) may */
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
  for (const [el, role] of [['dialog', 'dialog'], ['nav', 'navigation'], ['aside', 'complementary'], ['table', 'table'], ['ul', 'list'], ['ol', 'list'], ['progress', 'progressbar'], ['meter', 'meter']]) {
    if (new RegExp(`<${el}\\b(?![^>]*\\brole=["'])`).test(code)) roles.add(role);
  }
  /* a button, and an element chosen in a const and written as <Comp> (Button's 'a' or 'button'), unless the tag always
     gives another role: role="option", role={role}; not role={off ? 'link' : undefined} */
  for (const [, tag] of code.matchAll(/<(button|[A-Z]\w*)\b/g)) {
    const els = tag === 'button' ? ['button'] : [...code.matchAll(new RegExp(`\\b(?:const|let)\\s+${tag}\\s*=\\s*([^;\\n]+)`, 'g'))].flatMap(([, v]) => [...v.matchAll(/[?:(]\s*'(a|button)'/g)].map((m) => m[1]));
    if (els.length && tagsOf(code, tag).some((t) => { const r = /\brole=("[^"]*"|\{[^\n}]*\})/.exec(t)?.[1]; return !r || /\b(undefined|null)\b/.test(r); })) for (const el of els) roles.add(el === 'a' ? 'link' : 'button');
  }
  for (const m of src.matchAll(/<input\b[^>]*\btype=["'](checkbox|radio)["']/g)) roles.add(m[1]);
  /* a heading, written out (<h2>) or at a level given (`h${level}`: ListSection, Accordion, EmptyState) */
  if (/<h[1-6]\b|`h\$\{\s*\w+\s*\}`/.test(src)) roles.add('heading');
  const aria = new Set([...src.matchAll(/['"]?(aria-[a-z]+)['"]?\s*[=:]/g)].map((m) => m[1]));
  const keys = KEYS.filter((k) => new RegExp(`['"]${k}['"]|[{,]\\s*${k}\\s*:`).test(src));   /* 'Home', or { Home: … } */
  if (!keys.some((k) => k.startsWith('Arrow')) && /startsWith\(['"]Arrow|['"]Arrow['"]/.test(src)) keys.unshift('Arrow keys');
  /* rovingKeys(…, false), its `upDown` off: a horizontal tablist that leaves ↑/↓ to the page (TabBar, #389). The
     helper's own source names both keys, so they are taken out when every call in the export's own code turns
     `upDown` off and that code does not name them itself */
  const own = sourceOf.own(name), calls = [...own.matchAll(/\brovingKeys\(.*\)\s*\}/g)].map((m) => m[0]);
  if (calls.length && calls.every((c) => /,\s*false\s*\)\s*\}$/.test(c)) && !/['"]Arrow(Up|Down)['"]/.test(own)) {
    for (const k of ['ArrowUp', 'ArrowDown']) if (keys.includes(k)) keys.splice(keys.indexOf(k), 1);
  }
  /* Space only where a key is compared with it (a literal space elsewhere is text: a formatter, a join) */
  if (/\bkey\s*[!=]==?\s*['"] ['"]|case\s+['"] ['"]\s*:|\[[^\]\n]*['"] ['"][^\]\n]*\]\.includes\([^)]*key|['"]Space(bar)?['"]/.test(src)) keys.push('Space');
  if (/\bkey\.length === 1\b|typeahead|typeAhead/.test(src)) keys.push('typeahead');
  const e = manifest.exports[name], focus = [];
  /* an overlay on the layer stack (core's pushLayer) is dismissed with Escape there, not in its own code */
  if (e.core.includes('pushLayer') && !keys.includes('Escape')) keys.push('Escape');
  if (e.core.includes('trapFocus')) focus.push('trap');
  if (/restoreFocus|returnFocus|\.focus\(\)/.test(src) || e.core.some((c) => c === 'focusables' || c === 'canFocus')) focus.push('moves focus');
  /* roving: a tab stop that moves (tabIndex={current ? 0 : -1}), not an element only kept out of the tab order */
  /* tabIndex={i === stop ? 0 : -1}; not tabIndex={disabled ? -1 : 0}, an element only kept out of the tab order */
  const moving = [...src.matchAll(/tabIndex=\{([^}\n]*)\}/g)].some(([, x]) => /-1/.test(x) && /\b0\b/.test(x)
    && /(?<![?.])\?(?![?.])/.test(x) && !/disabled|\boff\b|inert/i.test(x.split(/(?<![?.])\?(?![?.])/)[0]));
  if (/rovingKeys/.test(src) || moving) focus.push('roving tabindex');
  /* announces: a live region that is on (polite or assertive), a status or alert role, or an announcement call */
  if (/aria-live[=:]\s*\{?[^}\n]*\b(polite|assertive)\b|announce\(/.test(src) || roles.has('status') || roles.has('alert')) focus.push('announces');
  return { roles: [...roles].sort(byText), aria: [...aria].sort(byText), keys, focus };
}
const JS_MOTION = new Set(['Spring', 'animate', 'loop', 'motionFor', 'timing', 'easing', 'springTiming', 'drag', 'longPress']);
function jsMotionOf(name) {
  const e = manifest.exports[name];
  const out = e.core.filter((c) => JS_MOTION.has(c) || /spring|swipe|stretch/i.test(c));
  for (const i of e.internals) if (/useSpringFollow|useMorph|swipeExit|useRelease|enterEdge|exitEdge/.test(i)) out.push(i.split(':')[1]);
  return [...new Set(out)].sort(byText);
}

/* ---- one component's sheet ---- */
/* foundation classes many components write: summarised, not listed */
const SHARED = /^sg-(glass|pressable|scrim|focus|vh|visually-hidden|lit|sheen|portal)(?=$|__|--)/;
const blockOf = (cls) => cls.replace(/(__|--).*$/, '');
const ALL_CLASSES = [...new Set(RULES.flatMap((r) => [...r.selector.matchAll(/\.(sg-[a-z0-9_-]+)/g)].map((m) => m[1])))].sort(byText);

const kebab = (n) => n.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
function sheet(name) {
  const e = manifest.exports[name], p = PROPS[name];
  const own = new Set(), shared = new Set();
  /* a foundation class is summarised in the sheets that use it, but spelt out in its own (Glass: sg-glass) */
  const owner = (k) => blockOf(k) === `sg-${kebab(name)}`;
  for (const c of e.classes) {
    const hit = c.endsWith('*') ? ALL_CLASSES.filter((k) => k.startsWith(c.slice(0, -1))) : [c];
    for (const k of hit) (SHARED.test(k) && !owner(k) ? shared : own).add(k);
  }
  const src = sourceOf(name);
  /* the modifiers it always writes: where its own code has one class list for a class (cx('sg-check',
     'sg-check--radio', className)) and the modifier is a plain argument of it, not behind a condition. Part of what it
     is (a radio), not a variant */
  const always = new Set();
  const [file0, lines0] = e.src.split(':'), [a0, b0 = a0] = lines0.split('-').map(Number);
  const mainSrc = read(`${SRC}${file0}`).split('\n').slice(a0 - 1, b0).join('\n');
  for (const base of new Set([...own].filter((c) => !c.includes('--')))) {
    /* every class list that names the class: cx(…) with it as a quoted argument, or a className="…" with it as a word.
       With more than one (ListItem's button and its row), the modifier is not on every one */
    const lists = [
      ...[...mainSrc.matchAll(/\bcx\(/g)].map((m) => {
        const open = m.index + m[0].length - 1;
        return splitTop(mainSrc.slice(open + 1, closeOf(mainSrc, open)), /,/).map((a) => a.trim());
      }).filter((args) => args.includes(`'${base}'`)),
      ...[...mainSrc.matchAll(/className="([^"]*)"/g)].map((m) => m[1].split(' ').map((w) => `'${w}'`)).filter((args) => args.includes(`'${base}'`)),
    ];
    if (lists.length !== 1) continue;
    /* a whole argument, not behind a condition (glass && cx('sg-pagecontrol--glass', …)) */
    for (const a of lists[0]) { const m = new RegExp(`^'(${base}--[a-z0-9-]+)'$`).exec(a); if (m && own.has(m[1])) always.add(m[1]); }
  }
  /* the types of the inputs it renders, for a rule that asks for one */
  const inputTypes = new Set([...src.matchAll(/<input\b[^>]*\btype=["']([a-z]+)["']/g)].map((m) => m[1]));
  /* the blocks of the exports it renders (Composer renders Button) are theirs: their sheets list those rules, unless
     nothing would be left (IconButton is a Button with a modifier) */
  const theirs = new Set(e.uses.filter((u) => manifest.exports[u]).flatMap((u) => manifest.exports[u].classes.map(blockOf)));
  /* so is a block whose elements it renders (in a className) but not the block itself, when an export in another file
     writes the block (TreeView draws Checkbox's box, sg-check__box, without sg-check): the rules for those elements
     elsewhere (.sg-table__checkbox .sg-check__box) are not about it, and a rule that adds one of its own classes to
     them (.sg-tree__box.sg-check__box) is not a place it is styled in */
  const borrowed = new Set([...own].filter((c) => c.includes('__')).map(blockOf).filter((blk) => !own.has(blk) && !theirs.has(blk)
    && new RegExp(`className="[^"]*\\b${blk}__`).test(src)
    && Object.entries(manifest.exports).some(([n, x]) => n !== name && x.src.split(':')[0] !== file0 && x.classes.includes(blk))));
  for (const blk of borrowed) theirs.add(blk);
  /* the borrowed elements it writes: their bare rules (.sg-check__box alone) are still how they look here, the part's
     defaults; a rule that asks for anything else of theirs (.sg-check--radio .sg-check__box) is the other one's */
  const borrowedEls = new Set([...own].filter((c) => borrowed.has(blockOf(c))));
  const kept = [...own].filter((c) => !theirs.has(blockOf(c)));
  if (kept.length) for (const c of [...own]) if (!kept.includes(c)) own.delete(c);
  const blocks = new Set([...own].map(blockOf));
  const mine = (c) => own.has(c) || blocks.has(blockOf(c));
  const parts = new Map(), variants = new Map(), states = new Map(), adapts = new Map(), motion = [], settings = new Set(), styledIn = new Set();
  const privateGroup = new Map();
  /* display is shown only for a part that some rule takes away (display: none), with every value it has, so that
     where it comes back is there too; flex or grid alone is layout, not what the part looks like */
  const displays = [], hidden = new Set();
  const put = (map, key, prop, value) => { if (!map.has(key)) map.set(key, {}); map.get(key)[prop] = value; };
  for (const r of RULES) {
    const atSettings = r.at.map(settingOfAt);
    const atVariant = r.at.filter((a, i) => atSettings[i] === null);
    for (const sel of expand(r.selector)) {
      const compounds = compoundsOf(sel);
      /* the compound that names the part: the subject, or else the last one with a class of its own, the compounds
         after it (an element, an attribute, another component's class) naming a part inside it */
      let k = compounds.length - 1;
      while (k >= 0 && !classesIn(compounds[k]).some((c) => own.has(c))) k--;
      /* alone, or under a setting's root only (:where([data-sg-theme$="-hc"]) .sg-check__box) */
      const bareEl = compounds.slice(0, -1).every((c) => !classesIn(c).length && qualifiers(c).length > 0 && qualifiers(c).every((q) => settingOfQualifier(q) !== null))
        && /^\.(sg-[a-z0-9_-]+)(::[a-z-]+)?$/.exec(compounds.at(-1));
      const borrowedBare = k < 0 && bareEl && borrowedEls.has(bareEl[1]) ? bareEl[1] : null;
      if (borrowedBare) k = compounds.length - 1;
      if (k < 0) continue;
      const subjectOwn = borrowedBare ? [borrowedBare] : classesIn(compounds[k]).filter((c) => own.has(c)), tail = compounds.slice(k + 1);
      const foreign = compounds.slice(0, k + 1).flatMap(classesIn).find((c) => !mine(c) && !SHARED.test(c) && !borrowed.has(blockOf(c)));
      if (foreign) { styledIn.add(blockOf(foreign)); continue; }
      /* a class of its block it never writes is another component's: a modifier of an element it writes (.sg-check--radio
         in Checkbox), or an element in the part itself or inside it (the radio's dot). A modifier of an element a
         container writes (.sg-sidebar--attached around a SidebarItem) is a variant; an element beside it or around it
         (a card's media before CardBody) is context */
      const unwritten = (c) => blocks.has(blockOf(c)) && !own.has(c);
      if (compounds.flatMap(classesIn).some((c) => unwritten(c) && c.includes('--') && own.has(c.replace(/--.*$/, '')))) continue;
      if (compounds.slice(k).flatMap(classesIn).some((c) => unwritten(c) && !c.includes('--'))) continue;
      const context = compounds.flatMap(classesIn).filter((c) => unwritten(c) && c.includes('--'));
      /* a place among siblings names the part on the part and inside it; on an element around it, it is a condition
         (.sg-sidebar__section:first-child .sg-sidebar__section-header) */
      const qsAll = compounds.flatMap((c, i) => qualifiers(c).filter((q) => i < k || !PLACE.test(q)));
      /* [type] on an input, or on a compound with no element named (.sg-check__input[type='checkbox']) */
      const TYPE = /^\[type=["']?([a-z]+)["']?\]$/;
      /* only a type no button has, on an input or an element not named (a button[type="button"] is a condition) */
      const INPUT = /^(checkbox|radio|range|text|search|number|email|password|tel|url|date|time|datetime-local|month|week|color|file)$/;
      const inputTyped = (q) => INPUT.test(TYPE.exec(q)?.[1] ?? '');
      const types = compounds.filter((c) => !/^[a-z]/.test(c) || /^input\b/.test(c)).flatMap(qualifiers).filter(inputTyped).map((q) => TYPE.exec(q)[1]);
      if (inputTypes.size && types.some((t) => !inputTypes.has(t))) continue;
      /* the element a modifier is on (.sg-stat__foot--loading is on sg-stat__foot) */
      const anchor = subjectOwn.find((c) => !c.includes('--')) ?? subjectOwn[0].replace(/--.*$/, '');
      /* a place among siblings is part of the part's name (.sg-pagecontrol__dot:first-child::before) */
      const place = (c) => qualifiers(c).filter((q) => PLACE.test(q)).join('');
      /* a part inside it is named by its element or class (tbody tr), or, with neither, by its attributes
         ([data-sg-close]), which then are its name and no condition */
      const bare = (c) => stripFns(c).replace(/\[[^\]]*\]/g, '').replace(/::?[a-z-]+(\([^)]*\))?/g, '').replace(/\.(is|has)-[a-z0-9-]+/g, '');
      /* on an element named inside it, an attribute that is no state or setting says which element (a[href],
         abbr[title]) and is part of the name too */
      const plain = (q) => q.startsWith('[') && stateOf(q) === null && settingOfQualifier(q) === null;
      const naming = new Set(tail.flatMap((c) => qualifiers(c).filter(plain)));
      const named = (c) => qualifiers(c).filter((q) => naming.has(q)).join('');
      /* a sibling combinator stays in the name (li + li is no nested li); descendant and child read alike */
      let from = 0;
      for (let i = 0; i <= k; i++) from = sel.indexOf(compounds[i], from) + compounds[i].length;
      const joins = tail.map((c) => { const at0 = sel.indexOf(c, from), j = sel.slice(from, at0).trim(); from = at0 + c.length; return /^[+~]$/.test(j) ? ` ${j} ` : ' '; });
      const part = `${anchor}${place(compounds[k])}` + tail.map((c, i) => `${joins[i]}${bare(c) + named(c) || '*'}${place(c)}`).join('');
      const qs = qsAll.filter((q) => !inputTyped(q) && !naming.has(q));
      const pseudo = qs.find((q) => q.startsWith('::')) ?? '';
      const st = [], set = [...atSettings.filter(Boolean)], vary = [];
      for (const q of qs) {
        if (q.startsWith('::')) continue;
        const s = settingOfQualifier(q);
        if (s !== null) { if (s) set.push(s); continue; }
        const x = stateOf(q);
        if (x === '') continue;
        if (x) st.push(x); else vary.push(q);
      }
      const mods = compounds.flatMap(classesIn).filter((c) => c.includes('--') && own.has(c) && c !== anchor && !always.has(c));
      /* a modifier that says it is loading (.sg-table--loading) is that state */
      for (const c of mods.filter((c) => /--(loading|busy)$/.test(c))) st.push('loading');
      const kinds = [...context, ...mods.filter((c) => !/--(loading|busy)$/.test(c))];
      if (kinds.length) vary.unshift(kinds.map((c) => `.${c}`).join(''));
      /* the part itself inside another of its kind (a glass on a glass); not one after another (.sg-list-row +
         .sg-list-row), nor Prose's ":where(.sg-prose) .sg-prose p", the same root written twice for the selector match */
      if (k > 0 && !tail.length && classesIn(compounds[k - 1]).includes(anchor)) {
        const at0 = sel.lastIndexOf(compounds[k]), before = sel.lastIndexOf(compounds[k - 1], at0 - 1) + compounds[k - 1].length;
        if (!/[+~]/.test(sel.slice(before, at0))) vary.unshift(`.${anchor} .${anchor}`);
      }
      vary.push(...atVariant);
      for (const s of set) settings.add(s);
      for (const a of r.at) if (/hover:\s*hover/.test(a)) settings.add('hover-pointer');
      const at = `${part}${pseudo}`, variant = [...new Set(vary)].join(' '), state = [...new Set(st)].join(' + '), setting = [...new Set(set)].join(' + ');
      for (const [prop, raw] of r.decls) {
        const g = groupOf(prop, raw);
        if (!g) continue;
        if (prop.startsWith('--')) privateGroup.set(`${at}\u0000${prop}`, g);
        const value = show(raw);
        if (g === 'motion') {
          if (/^(transition|animation)$|-(duration|timing-function|name)$/.test(prop) && !/^none\b/.test(value))
            motion.push({ part: at, when: [variant, state, setting].filter(Boolean).join(' · '), prop, value });
          continue;
        }
        const label = [at, (state || setting) && variant, state && setting && `(${state})`, prop].filter(Boolean).join(' ');
        if (prop === 'display') {
          if (/^\s*none\b/.test(raw)) hidden.add(at);
          displays.push(() => hidden.has(at) && (setting ? put(adapts, setting, label, value) : state ? put(states, state, label, value)
            : variant ? put(variants, variant, at === blockOf(at) && !/[\s:[]/.test(at) ? prop : `${at} ${prop}`, value) : put(parts, at, prop, value)));
          continue;
        }
        if (setting) put(adapts, setting, label, value);
        else if (state) put(states, state, label, value);
        else if (variant) put(variants, variant, at === blockOf(at) && !/[\s:[]/.test(at) ? prop : `${at} ${prop}`, value);
        else put(parts, at, prop, value);
      }
    }
  }
  for (const show of displays) show();
  /* a private variable goes where its value put it (--_c: a colour is material) */
  const byGroup = (cls, o) => { const out = {}; for (const [k, v] of Object.entries(o)) (out[privateGroup.get(`${cls}\u0000${k}`) ?? groupOf(k, '1px')] ??= {})[k] = v; return out; };
  const rank = (c) => (c === blockOf(c) ? 0 : c.includes('::') ? 2 : 1);
  const sorted = (map) => [...map].sort(([a], [b]) => byText(a, b));
  return {
    category: e.category,
    import: `@satin-glass/react/${e.category}`,
    description: p?.description ?? '',
    parts: [...parts].sort(([a], [b]) => rank(a) - rank(b) || byText(a, b)).map(([cls, props]) => ({ cls, ...byGroup(cls, props) })),
    variants: sorted(variants).map(([when, props]) => ({ when, props })),
    states: sorted(states).map(([state, props]) => ({ state, props })),
    adapts: sorted(adapts).map(([setting, props]) => ({ setting, props })),
    motion: dedupe(motion),
    jsMotion: jsMotionOf(name),
    shared: [...shared].filter((c) => !c.includes('--') || c === 'sg-glass--overlay').sort(byText),
    a11y: a11yOf(name),
    settings: [...settings].sort(byText),
    styledIn: [...styledIn].sort(byText),
    stylesheets: e.stylesheets,
    pages: e.pages,
    suites: e.suites,
  };
}
function dedupe(list) {
  const seen = new Set();
  return list.filter((m) => { const k = `${m.part}|${m.when}|${m.prop}|${m.value}`; if (seen.has(k)) return false; seen.add(k); return true; });
}

/* ---- where each export is demonstrated: the gallery section whose <Section id="…" refs={[…]}> names it (or the
   page, <Page refs={[…]}>, for a demo above its first section) ---- */
const ROUTES_SRC = read('apps/docs/src/routes.ts');
const modules = Object.fromEntries([...ROUTES_SRC.matchAll(/const (\w+) = \(\) => import\('\.\/pages\/([\w-]+)'\)/g)].map((m) => [m[1], m[2]]));
const routeOf = {};   /* 'components:Buttons' -> 'buttons' */
const pageLabel = {};   /* 'buttons' -> { en: 'Buttons', ko: '버튼' } */
for (const m of ROUTES_SRC.matchAll(/id: '([\w-]+)', label: \{ en: '([^']*)', ko: '([^']*)' \}[^\n]*?page\((?:(\w+)|\(\) => import\('\.\/pages\/([\w-]+)'\)), '(\w+)'\)/g)) {
  routeOf[`${m[5] ?? modules[m[4]]}:${m[6]}`] = m[1];
  pageLabel[m[1]] = { en: m[2], ko: m[3] };
}
/* the example pages: whole screens that use many components, so never a component's main demo */
const EXAMPLES = new Set([...ROUTES_SRC.matchAll(/id: '([\w-]+)'[^\n]*?group: 'examples'/g)].map((m) => m[1]));
/* an opening <Section …> tag whole: its attributes hold JSX and strings with '>' in them, so the end is the first '>'
   outside braces and quotes */
function openTags(src, tag) {
  const out = [];
  for (const m of src.matchAll(new RegExp(`<${tag}\\b`, 'g'))) {
    let depth = 0, q = null, i = m.index + tag.length + 1;
    for (; i < src.length; i++) {
      const c = src[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === "'" || c === '"' || c === '`') q = c;
      else if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '>' && depth === 0) break;
    }
    out.push({ index: m.index, text: src.slice(m.index, i + 1) });
  }
  return out;
}
/* a single-quoted JS string's text: its escapes (\\', \\u2013, \\u{1F600}, \\x41, \\n) as the page renders them */
const unescape = (s) => s.replace(/\\(?:u\{([0-9a-fA-F]+)\}|u([0-9a-fA-F]{4})|x([0-9a-fA-F]{2})|(.))/g, (_, cp, u, x, c) =>
  cp || u || x ? String.fromCodePoint(parseInt(cp || u || x, 16)) : ({ n: '\n', t: '\t', r: '\r', 0: '\0' })[c] ?? c);
const demos = Object.create(null);   /* 'IconButton' -> [{ page, section, label, title }], the first its main demo */
for (const f of readdirSync(`${ROOT}apps/docs/src/pages`).filter((x) => x.endsWith('.tsx')).sort(byText)) {
  const src = read(`apps/docs/src/pages/${f}`), mod = f.replace(/\.tsx$/, '');
  /* every function in the file, with its body (to the next function): a section may sit in a helper the page renders
     (<Drawers />), so its page is found by following the helpers up to an exported page function */
  const fns = [...src.matchAll(/^(?:export )?function (\w+)/gm)].map((m, i, all) => ({ name: m[1], at: m.index, body: src.slice(m.index, all[i + 1]?.index ?? src.length) }));
  const pageOf = (fn, seen = new Set()) => {
    if (routeOf[`${mod}:${fn}`]) return routeOf[`${mod}:${fn}`];
    if (seen.has(fn)) return null;
    seen.add(fn);
    for (const f of fns) if (f.name !== fn && new RegExp(`<${fn}\\b`).test(f.body)) { const p = pageOf(f.name, seen); if (p) return p; }
    return null;
  };
  /* a page's own refs (exports it shows above its first section) come after its sections' */
  for (const tag of [...openTags(src, 'Section'), ...openTags(src, 'Page')]) {
    const refs = tag.text.match(/\brefs=\{\[([^\]]*)\]\}/), id = tag.text.match(/\bid="([\w-]+)"/);
    /* the section's own title in both languages (t({ en, ko })), shown in the link; its id when written otherwise */
    const title = tag.text.match(/\btitle=\{t\(\{ en: '((?:[^'\\]|\\.)*)', ko: '((?:[^'\\]|\\.)*)' \}\)\}/);
    if (!refs) continue;
    const fn = fns.filter((x) => x.at < tag.index).at(-1)?.name, page = fn && pageOf(fn);
    if (!page) continue;
    for (const [, n] of refs[1].matchAll(/'(\w+)'/g)) (demos[n] ??= []).push({ page, section: id?.[1] ?? null, label: pageLabel[page], title: id && title ? { en: unescape(title[1]), ko: unescape(title[2]) } : null });
  }
}

/* a component's main demo is its own section on a component's page; a screen of an example page that also shows it
   comes after (the page files are read A to Z, and form-example comes before selection) */
for (const n of Object.keys(demos)) demos[n] = [...demos[n].filter((d) => !EXAMPLES.has(d.page)), ...demos[n].filter((d) => EXAMPLES.has(d.page))];

/* ---- every exported component (props.json lists them with their options), and the reference's other entries: the
   types (object types and aliases, together), the hooks and the functions ---- */
const names = Object.keys(PROPS).filter((n) => PROPS[n].kind === 'component' && manifest.exports[n]).sort(byText);
const components = Object.create(null);
for (const n of names) components[n] = { ...sheet(n), demos: demos[n] ?? [] };
const entries = (...kinds) => Object.assign(Object.create(null), Object.fromEntries(Object.keys(PROPS).filter((n) => kinds.includes(PROPS[n].kind)).sort(byText)
  .map((n) => [n, { kind: PROPS[n].kind, category: PROPS[n].category, demos: demos[n] ?? [] }])));
const types = entries('type', 'alias'), hooks = entries('hook'), functions = entries('function');
const out = { components, types, hooks, functions };

const shown = process.argv.indexOf('--show');
if (shown > 0) { for (const n of process.argv[shown + 1].split(',')) console.log(JSON.stringify(components[n] ?? types[n] ?? hooks[n] ?? functions[n], null, 1)); process.exit(0); }
mkdirSync(`${ROOT}apps/docs/src/generated`, { recursive: true });
writeFileSync(`${ROOT}${OUT}`, JSON.stringify(out, null, 1) + '\n');
/* the gallery's search: each component's main demo, [page, section or null], or null for one no section names. A file
   of its own, so that the gallery does not load the specs for a list of names */
writeFileSync(`${ROOT}${PLACES}`, JSON.stringify(Object.fromEntries(names.map((n) => [n, demos[n]?.[0] ? [demos[n][0].page, demos[n][0].section] : null]))) + '\n');
console.log(`wrote ${names.length} spec sheets, and ${Object.keys(types).length} types, ${Object.keys(hooks).length} hooks and ${Object.keys(functions).length} functions`);
