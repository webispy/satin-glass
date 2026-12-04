// The docs' spec sheets (#/spec), read from the sources: for every exported component, what a designer or a tester
// checks it against — its parts with their corners, spacing, sizes, text and material as tokens (with the value each
// token has in the default light theme and the lively motion), its variants, the states its stylesheet draws, how
// each setting (high contrast, reduced transparency, reduced motion, forced colours…) redraws it, what moves and on
// which spring, the roles, ARIA attributes and keys its code handles, and the docs pages and e2e suites that show and
// check it. Nothing is kept by hand: apps/docs runs this before it starts, builds or typechecks, and the output
// (apps/docs/src/generated/specs.json) is not committed.
//
// Sources: scripts/components.json (where each export is, the classes it writes, its pages and suites — CI keeps it
// current), apps/docs/src/generated/props.json (its options), packages/core/styles/*.css (the rules for its classes,
// parsed with PostCSS) and packages/tokens/src (the token values).
//
// How a rule is placed: each selector of a rule is expanded over the alternatives of :is() and :where(), then read
// as compounds. A rule belongs to a component when its last compound (the subject) holds one of the component's own
// classes; a rule with a class of another component anywhere in the selector styles it inside that component and is
// only named (`styledIn`). What else the compounds and the at-rules ask for decides where the declarations go:
//   a state      :hover, :focus-visible, :disabled, [aria-checked="true"]… ([aria-pressed="false"] is "not selected")
//   a setting    forced colours, prefers-contrast, a high-contrast theme, reduced transparency or motion, right to left
//   a variant    a modifier class, any other attribute or pseudo-class, a width or container query
//   a part       a pseudo-element (::before) is a part of its own
// and only declarations with none of these are the part's defaults.
//   node scripts/docs-specs.mjs [--show Name,Name]
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import { tsImport } from 'tsx/esm/api';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const read = (p) => readFileSync(`${ROOT}${p}`, 'utf8');
const OUT = 'apps/docs/src/generated/specs.json';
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
    const text = name.startsWith('spring-') && !name.endsWith('-duration') ? `spring ${name.slice(7)}`
      : TOKEN.has(name) ? `${name} (${TOKEN.get(name)})` : name;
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
/* the classes a compound selects by: not those inside :not() or :has(), which exclude or look elsewhere */
const stripFns = (c) => { let s = c, m; while ((m = /:(not|has)\(/.exec(s))) s = s.slice(0, m.index) + s.slice(closeOf(s, m.index + m[0].length - 1) + 1); return s; };
const classesIn = (compound) => [...stripFns(compound).matchAll(/\.(sg-[a-z0-9_-]+)/g)].map((m) => m[1]);
/* a compound's conditions besides its classes, as written: [attr], :pseudo(…), ::pseudo-element */
function qualifiers(compound) {
  const out = [];
  for (let i = 0; i < compound.length;) {
    const c = compound[i];
    if (c === '[') { const j = compound.indexOf(']', i); out.push(compound.slice(i, j + 1)); i = j + 1; continue; }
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

/* a qualifier as a state ('' for the enabled default), or null */
const STATES = [
  [/^:hover$|^\[data-sg-lit\]$/, 'hover'],
  [/^:active$|^\[data-(sg-)?press(ed|ing)/, 'pressed'],
  [/^:focus-visible$|^:focus-within$|^:focus$/, 'focus'],
  [/^:disabled$|^\[aria-disabled|^\[data-disabled|^\[disabled\]$|^:read-only$|^\[readonly\]$/, 'disabled'],
  [/^\[aria-invalid|^:invalid$|^:user-invalid$|^\[data-invalid/, 'invalid'],
  [/^\[aria-(checked|selected|pressed|current)|^:checked$|^\[data-(selected|checked|on|picked)\b|^\[data-state="?(on|checked)/, 'selected'],
  [/^\[aria-expanded|^\[data-(open|expanded)\b|^\[open\]$|^:popover-open$/, 'open'],
  [/^\[data-(sg-)?(drag|dragging|panning)\b/, 'dragging'],
  [/^:placeholder-shown$|^:empty$|^\[data-empty/, 'empty'],
  [/^\[data-(loading|busy)\b|^\[aria-busy/, 'loading'],
  [/^\[data-active\b/, 'active'],
];
function stateOf(q) {
  if (/^:indeterminate$|^\[aria-checked="?mixed/.test(q)) return 'mixed';
  for (const [re, s] of STATES) if (re.test(q)) return /="?false"?\]$/.test(q) ? `not ${s}` : s;
  const not = /^:not\((.*)\)$/.exec(q);
  if (not && !/[\s,>+~]/.test(not[1]) && !/\.sg-/.test(not[1])) {
    const s = stateOf(not[1]);
    if (s === 'disabled' || s === 'not disabled') return '';   /* :not(:disabled): the enabled default */
    if (s) return s.startsWith('not ') ? s.slice(4) : `not ${s}`;
  }
  return null;
}
function settingOfQualifier(q) {
  if (/data-sg-theme[$*^]?="?[a-z-]*-hc|data-sg-contrast/.test(q)) return 'high-contrast';
  if (/data-sg-theme[$*^]?="?dark/.test(q)) return 'dark';
  if (/data-sg-reduce-transparency/.test(q)) return /="?false/.test(q) ? '' : 'reduced-transparency';
  if (/data-sg-reduce-motion/.test(q)) return 'reduced-motion';
  if (/^:dir\(rtl\)$|\[dir="?rtl|data-sg-rtl/.test(q)) return 'rtl';
  if (/^\[data-sg-theme\]$/.test(q)) return '';   /* any theme root: no condition */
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
  space: /^(padding(-[a-z]+)*|gap|row-gap|column-gap|margin(-[a-z]+)*|inset(-[a-z]+)*)$/,
  type: /^(font|font-size|font-weight|line-height|letter-spacing|text-transform|font-variant-numeric|text-align)$/,
  material: /^(background|background-color|backdrop-filter|-webkit-backdrop-filter|box-shadow|border|border-(top|bottom|left|right|block|inline)(-[a-z]+)?|border-color|border-width|outline|outline-offset|outline-color|color|opacity|filter|fill|stroke|stroke-width)$/,
  motion: /^(transition|transition-[a-z-]+|animation|animation-[a-z-]+)$/,
};
/* a private variable set from a size, space, radius or text token, or in px (--_h: var(--sg-size-control-md)) */
const SIZED = /var\(--sg-(size|space|radius|text)-|\dpx\b/;
const groupOf = (p, v) => Object.keys(GROUPS).find((g) => GROUPS[g].test(p)) ?? (/^--_/.test(p) && SIZED.test(v) ? 'vars' : undefined);

/* ---- the source of an export and the unexported code it reaches, for roles, ARIA and keys ---- */
const FILES = manifest.files;
function sourceOf(name) {
  const e = manifest.exports[name], chunks = [];
  const take = (file, lines) => { const [a, b = a] = lines.split('-').map(Number); chunks.push(read(`${SRC}${file}`).split('\n').slice(a - 1, b).join('\n')); };
  const [file, lines] = e.src.split(':');
  take(file, lines);
  for (const internal of e.internals) {
    const [mod, decl] = internal.split(':');
    if (/^(utils|glass-class|inert|messages)$/.test(mod)) continue;   /* helpers every component reaches */
    const f = `${mod}.tsx` in FILES ? `${mod}.tsx` : `${mod}.ts`;
    const d = FILES[f]?.find((x) => x.name === decl);
    if (d) take(f, d.lines);
  }
  return chunks.join('\n');
}
const KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown', 'Enter', 'Escape', 'Tab', 'Backspace', 'Delete'];
function a11yOf(name) {
  const src = sourceOf(name);
  /* role="x" in JSX or role: 'x' in props; not [role="x"] in a selector string, which finds others' elements */
  const roles = new Set([...src.matchAll(/(?<!\[)\brole[=:]\s*\{?\s*['"]([a-z]+)['"]/g)].map((m) => m[1]));
  for (const m of src.matchAll(/\brole[=:]\s*\{?[^}\n]*\?\s*'([a-z]+)'\s*:\s*'([a-z]+)'/g)) { roles.add(m[1]); roles.add(m[2]); }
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
  for (const [el, role] of [['dialog', 'dialog'], ['nav', 'navigation'], ['aside', 'complementary'], ['table', 'table'], ['ul', 'list'], ['ol', 'list'], ['progress', 'progressbar'], ['meter', 'meter']]) {
    if (new RegExp(`<${el}\\b`).test(src)) roles.add(role);
  }
  for (const m of src.matchAll(/<input\b[^>]*\btype=["'](checkbox|radio)["']/g)) roles.add(m[1]);
  const aria = new Set([...src.matchAll(/['"]?(aria-[a-z]+)['"]?\s*[=:]/g)].map((m) => m[1]));
  const keys = KEYS.filter((k) => new RegExp(`['"]${k}['"]|[{,]\\s*${k}\\s*:`).test(src));   /* 'Home', or { Home: … } */
  if (!keys.some((k) => k.startsWith('Arrow')) && /startsWith\(['"]Arrow|['"]Arrow['"]/.test(src)) keys.unshift('Arrow keys');
  /* Space only where a key is compared with it (a literal space elsewhere is text: a formatter, a join) */
  if (/\bkey\s*[!=]==?\s*['"] ['"]|case\s+['"] ['"]\s*:|\[[^\]\n]*['"] ['"][^\]\n]*\]\.includes\([^)]*key|['"]Space(bar)?['"]/.test(src)) keys.push('Space');
  if (/\bkey\.length === 1\b|typeahead|typeAhead/.test(src)) keys.push('typeahead');
  const e = manifest.exports[name], focus = [];
  /* an overlay on the layer stack (core's pushLayer) is dismissed with Escape there, not in its own code */
  if (e.core.includes('pushLayer') && !keys.includes('Escape')) keys.push('Escape');
  if (e.core.includes('trapFocus')) focus.push('trap');
  if (/restoreFocus|returnFocus|\.focus\(\)/.test(src) || e.core.some((c) => c === 'focusables' || c === 'canFocus')) focus.push('moves focus');
  /* roving: a tab stop that moves (tabIndex={current ? 0 : -1}), not an element only kept out of the tab order */
  if (/rovingKeys|tabIndex=\{[^}\n]*\?\s*0\s*:\s*-1|tabIndex=\{[^}\n]*\?\s*-1\s*:\s*0/.test(src)) focus.push('roving tabindex');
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

function sheet(name) {
  const e = manifest.exports[name], p = PROPS[name];
  const own = new Set(), shared = new Set();
  for (const c of e.classes) {
    const hit = c.endsWith('*') ? ALL_CLASSES.filter((k) => k.startsWith(c.slice(0, -1))) : [c];
    for (const k of hit) (SHARED.test(k) ? shared : own).add(k);
  }
  /* the blocks of the exports it renders (Composer renders Button) are theirs: their sheets list those rules, unless
     nothing would be left (IconButton is a Button with a modifier) */
  const theirs = new Set(e.uses.filter((u) => manifest.exports[u]).flatMap((u) => manifest.exports[u].classes.map(blockOf)));
  const kept = [...own].filter((c) => !theirs.has(blockOf(c)));
  if (kept.length) for (const c of [...own]) if (!kept.includes(c)) own.delete(c);
  const blocks = new Set([...own].map(blockOf));
  const mine = (c) => own.has(c) || blocks.has(blockOf(c));
  const parts = new Map(), variants = new Map(), states = new Map(), adapts = new Map(), motion = [], settings = new Set(), styledIn = new Set();
  const put = (map, key, prop, value) => { if (!map.has(key)) map.set(key, {}); map.get(key)[prop] = value; };
  for (const r of RULES) {
    const atSettings = r.at.map(settingOfAt);
    const atVariant = r.at.filter((a, i) => atSettings[i] === null);
    for (const sel of expand(r.selector)) {
      const compounds = compoundsOf(sel), subject = compounds.at(-1) ?? '';
      const subjectOwn = classesIn(subject).filter((c) => own.has(c));
      if (!subjectOwn.length) continue;
      const foreign = compounds.flatMap(classesIn).find((c) => !mine(c) && !SHARED.test(c));
      if (foreign) { styledIn.add(blockOf(foreign)); continue; }
      const part = subjectOwn.find((c) => !c.includes('--')) ?? blockOf(subjectOwn[0]);
      const qs = compounds.flatMap(qualifiers);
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
      const mods = compounds.flatMap(classesIn).filter((c) => c.includes('--') && own.has(c) && c !== part);
      if (mods.length) vary.unshift(mods.map((c) => `.${c}`).join(''));
      vary.push(...atVariant);
      for (const s of set) settings.add(s);
      for (const a of r.at) if (/hover:\s*hover/.test(a)) settings.add('hover-pointer');
      const at = `${part}${pseudo}`, variant = [...new Set(vary)].join(' '), state = [...new Set(st)].join(' + '), setting = [...new Set(set)].join(' + ');
      for (const [prop, raw] of r.decls) {
        const g = groupOf(prop, raw);
        if (!g) continue;
        const value = show(raw);
        if (g === 'motion') {
          if (/^(transition|animation)$|-(duration|timing-function|name)$/.test(prop) && !/^none\b/.test(value))
            motion.push({ part: at, when: [variant, state, setting].filter(Boolean).join(' · '), prop, value });
          continue;
        }
        const label = [at, (state || setting) && variant, state && setting && `(${state})`, prop].filter(Boolean).join(' ');
        if (setting) put(adapts, setting, label, value);
        else if (state) put(states, state, label, value);
        else if (variant) put(variants, variant, at === blockOf(at) ? prop : `${at} ${prop}`, value);
        else put(parts, at, prop, value);
      }
    }
  }
  const byGroup = (o) => { const out = {}; for (const [k, v] of Object.entries(o)) (out[groupOf(k, '1px')] ??= {})[k] = v; return out; };
  const rank = (c) => (c === blockOf(c) ? 0 : c.includes('::') ? 2 : 1);
  const sorted = (map) => [...map].sort(([a], [b]) => byText(a, b));
  return {
    category: e.category,
    import: `@satin-glass/react/${e.category}`,
    description: p?.description ?? '',
    parts: [...parts].sort(([a], [b]) => rank(a) - rank(b) || byText(a, b)).map(([cls, props]) => ({ cls, ...byGroup(props) })),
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
const demos = {};   /* 'IconButton' -> [{ page, section, label }], the first its main demo */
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
    if (!refs) continue;
    const fn = fns.filter((x) => x.at < tag.index).at(-1)?.name, page = fn && pageOf(fn);
    if (!page) continue;
    for (const [, n] of refs[1].matchAll(/'(\w+)'/g)) (demos[n] ??= []).push({ page, section: id?.[1] ?? null, label: pageLabel[page] });
  }
}

/* ---- every exported component (props.json lists them with their options), and the props-like types ---- */
const names = Object.keys(PROPS).filter((n) => PROPS[n].kind === 'component' && manifest.exports[n]).sort(byText);
const components = {};
for (const n of names) components[n] = { ...sheet(n), demos: demos[n] ?? [] };
const types = Object.fromEntries(Object.keys(PROPS).filter((n) => PROPS[n].kind === 'type').sort(byText)
  .map((n) => [n, { category: PROPS[n].category, demos: demos[n] ?? [] }]));
const out = { components, types };

const shown = process.argv.indexOf('--show');
if (shown > 0) { for (const n of process.argv[shown + 1].split(',')) console.log(JSON.stringify(components[n] ?? types[n], null, 1)); process.exit(0); }
mkdirSync(`${ROOT}apps/docs/src/generated`, { recursive: true });
writeFileSync(`${ROOT}${OUT}`, JSON.stringify(out, null, 1) + '\n');
console.log(`wrote ${names.length} spec sheets`);
