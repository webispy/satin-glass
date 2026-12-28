// @vitest-environment node
/* Foundation rules for the stylesheets (design-language.md 3. 성능 규칙, 8. 깊이, 9. 모서리), checked on every file:
   · what animates: transform / translate / scale / rotate / opacity freely; colours, backgrounds and shadows
     (paint only); anything else only when css-allowlist.json names it with a reason
   · corners come from the radius tokens (or the parent's --_radius): no raw px radius
   · shadows come from the shadow / depth tokens: raw colours only in outlines (inset 0 0 0 Npx …, high contrast
     and focus) and in a transparent "no shadow" for transitions
   · times come from the duration / spring tokens, except in endless loops (spinners, skeletons: a rhythm, not a
     response)
   · a scroll area that keeps scrolling to itself (overscroll-behavior: contain, so the page behind a panel stays
     put) names each axis: `contain` on both makes a trackpad rubber-band the axis that has nothing to scroll (a
     vertical list bounced sideways in Chrome on macOS); the other axis takes `none`, or `auto` to hand the gesture
     on, unless css-allowlist.json says why */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import postcss, { type AtRule, type Container, type Document, type Rule } from 'postcss';

const DIR = new URL('../styles/', import.meta.url);
const allow = JSON.parse(readFileSync(new URL('./css-allowlist.json', import.meta.url), 'utf8')) as Record<'animate' | 'radius' | 'shadow' | 'time' | 'scroll', { selector: string; property?: string; value?: string; reason: string }[]>;
const FREE = new Set(['transform', 'translate', 'scale', 'rotate', 'opacity']);
const PAINT = new Set(['color', 'background-color', 'background', 'border-color', 'outline-color', 'box-shadow', 'fill', 'stroke', 'stroke-dashoffset']);
const TIME = /(?<![\w.-])(?!0+(\.0+)?m?s\b)\d+(\.\d+)?m?s\b/g;   /* a zero time is an instant switch, not a duration */

type Hit = { file: string; selector: string; what: string };
/* a value written for reduced motion, var(--_rm-…, normal), is checked by its normal value: the reduced one (an
   opacity fade, none) is built in foundation.css from the boundary flag */
function normal(val: string) {
  let out = val, i: number;
  while ((i = out.indexOf('var(--_rm-')) >= 0) {
    const comma = out.indexOf(',', i);
    let depth = 1, j = i + 4;
    for (; j < out.length && depth; j++) { if (out[j] === '(') depth++; else if (out[j] === ')') depth--; }
    out = comma > 0 && comma < j ? out.slice(0, i) + out.slice(comma + 1, j - 1).trim() + out.slice(j) : out.slice(0, i) + out.slice(j);
  }
  return out;
}
/* `overscroll-behavior: contain` for both axes (one value; case and !important aside) */
const overscrollBoth = (body: string) => [...body.matchAll(/(?:^|;)\s*overscroll-behavior\s*:\s*([^;]+)/gi)]
  .map(([, v]) => v.toLowerCase().replace(/!\s*important/, '').trim()).filter((v) => v === 'contain').map((v) => `overscroll-behavior: ${v}`);
function scan() {
  const out: Record<'animate' | 'radius' | 'shadow' | 'time' | 'scroll', Hit[]> = { animate: [], radius: [], shadow: [], time: [], scroll: [] };
  for (const file of readdirSync(DIR).filter((f) => f.endsWith('.css'))) {
    const css = readFileSync(new URL(file, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, name, body] of css.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?\})\s*\}/g))
      for (const [, prop] of body.matchAll(/([a-z-]+)\s*:/g)) if (!FREE.has(prop) && !PAINT.has(prop)) out.animate.push({ file, selector: `@keyframes ${name}`, what: prop });
    for (const [, sel0, body] of css.replace(/@keyframes\s+[\w-]+\s*\{[\s\S]*?\}\s*\}/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const selector = sel0.trim().replace(/\s+/g, ' ');
      /* overscroll-behavior: contain for both axes at once */
      for (const h of overscrollBoth(body)) out.scroll.push({ file, selector, what: h });
      for (const d of body.split(';')) {
        const m = /^\s*([a-z-]+)\s*:\s*([\s\S]+)$/.exec(d); if (!m) continue;
        const prop = m[1], val = normal(m[2].trim());
        if (prop === 'transition-duration' || prop === 'transition-delay' || prop === 'animation-delay')
          for (const t of val.replace(/var\([^)]*\)/g, '').match(TIME) ?? []) out.time.push({ file, selector, what: t });
        if (prop === 'transition' || prop === 'transition-property') {
          for (const part of val.split(/,(?![^(]*\))/)) {
            const p = part.trim().split(/\s+/)[0];
            if (p && p !== 'none' && !FREE.has(p) && !PAINT.has(p)) out.animate.push({ file, selector, what: p });
          }
          for (const t of val.replace(/var\([^)]*\)/g, '').match(TIME) ?? []) out.time.push({ file, selector, what: t });
        }
        if ((prop === 'animation' || prop === 'animation-duration') && !/\binfinite\b/.test(val))
          for (const t of val.replace(/var\([^)]*\)/g, '').match(TIME) ?? []) out.time.push({ file, selector, what: t });
        if (/^border(-[a-z]+)*-radius$/.test(prop) && /(?<![\w.-])[1-9]\d*(\.\d+)?px\b/.test(val) && !/var\(/.test(val)) out.radius.push({ file, selector, what: val });
        if (prop === 'box-shadow') {
          const raw = val.split(/,(?![^(]*\))/).map((s) => s.trim()).filter((s) => /rgba?\(|#[0-9a-f]{3,8}\b/i.test(s.replace(/var\([^)]*\)/g, '')));
          const fine = (s: string) => /^inset 0 0 0 [\d.]+px /.test(s) || /^0 0 0 (0 )?rgba\(0, 0, 0, 0\)$/.test(s) || /^0 0 0 [\d.]+px /.test(s);
          for (const s of raw) if (!fine(s)) out.shadow.push({ file, selector, what: s });
        }
      }
    }
  }
  return out;
}
const listed = (kind: keyof typeof allow, h: Hit) => allow[kind].some((a) => h.selector.includes(a.selector) && (!a.property || a.property === h.what) && (!a.value || a.value === h.what) && a.reason.length > 10);
const show = (hs: Hit[]) => hs.map((h) => `${h.file} ${h.selector.slice(0, 80)} → ${h.what}`);

describe('stylesheets follow the foundation rules', () => {
  const hits = scan();
  it('animate only transform / opacity / paint, or an exception listed with its reason', () => expect(show(hits.animate.filter((h) => !listed('animate', h)))).toEqual([]));
  it('take corners from the radius tokens', () => expect(show(hits.radius.filter((h) => !listed('radius', h)))).toEqual([]));
  it('take shadows from the shadow and depth tokens', () => expect(show(hits.shadow.filter((h) => !listed('shadow', h)))).toEqual([]));
  it('take times from the duration and spring tokens (loops excepted)', () => expect(show(hits.time.filter((h) => !listed('time', h)))).toEqual([]));
  it('keep a scroll to itself axis by axis (overscroll-behavior: contain names its axes)', () => expect(show(hits.scroll.filter((h) => !listed('scroll', h)))).toEqual([]));
  it('the docs app keeps its scroll areas to themselves axis by axis too', () => {
    const css = readFileSync(new URL('../../../apps/docs/src/docs.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, sel, body]) => overscrollBoth(body).map((h) => `docs.css ${sel.trim().slice(0, 60)} → ${h}`));
    expect(found).toEqual([]);
  });
  it('every exception still matches something (no stale entries)', () => {
    const all = [...hits.animate.map((h) => ['animate', h] as const), ...hits.radius.map((h) => ['radius', h] as const), ...hits.shadow.map((h) => ['shadow', h] as const), ...hits.time.map((h) => ['time', h] as const), ...hits.scroll.map((h) => ['scroll', h] as const)];
    const stale = (['animate', 'radius', 'shadow', 'time', 'scroll'] as const).flatMap((k) => allow[k].filter((a) => !all.some(([kk, h]) => kk === k && h.selector.includes(a.selector) && (!a.property || a.property === h.what))).map((a) => `${k}: ${a.selector} ${a.property ?? ''}`));
    expect(stale).toEqual([]);
  });
});

/* `!im\70 ortant` (or a `!` with a comment after it) is !important to a browser and to the minifier, not to PostCSS:
   at the end of the value, a `!` that is not escaped, then comments, then a name whose escapes spell "important" */
const escapedImportant = (value: string) => {
  const m = /(?<!\\)!(?:\s|\/\*[\s\S]*?\*\/)*((?:[a-z]|\\[0-9a-f]{1,6}\s?|\\[^0-9a-f\n])+)\s*$/i.exec(value);
  if (!m) return false;
  const word = m[1].replace(/\\([0-9a-f]{1,6})\s?/gi, (_, h) => { const c = parseInt(h, 16); return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : '\ufffd'; })
    .replace(/\\(.)/g, '$1');
  return word.toLowerCase() === 'important';
};

/* `!important` only where a rule holds a state the library must keep (a hidden panel, a row while it moves, a theme
   switch's single frame, forced colours), each listed in css-allowlist.json by file, enclosing at-rules, exact
   selector and property, with its reason. Inside styles.layer.css an `!important` beats an app's unlayered
   `!important`, so any other rule raises its specificity instead, and the Getting started guide's promise (unlayered app styles
   win) holds for it (#460 L3). */
describe('!important only for states, each listed with its reason', () => {
  type Important = { file: string; at: string; selector: string; property: string };
  const found: Important[] = [];
  /* parsed (PostCSS, as docs-specs.mjs), so a string with a brace or a semicolon in it, or a declaration before a
     nested rule, is read as CSS reads it; each declaration is known with its rule and the at-rules around it */
  for (const file of readdirSync(DIR).filter((f) => f.endsWith('.css'))) {
    postcss.parse(readFileSync(new URL(file, DIR), 'utf8')).walkDecls((d) => {
      if (!d.important && !escapedImportant(d.value)) return;
      const around: string[] = [];
      let selector = '';
      for (let n: Container | Document | undefined = d.parent; n && n.type !== 'root'; n = n.parent as Container | undefined) {
        const prelude = n.type === 'rule' ? (n as Rule).selector : n.type === 'atrule' ? `@${(n as AtRule).name} ${(n as AtRule).params}`.trim() : '';
        if (n === d.parent && n.type === 'rule') selector = prelude.replace(/\s+/g, ' ');
        else around.unshift(prelude.replace(/\s+/g, ' '));
      }
      found.push({ file, at: around.join(' '), selector, property: d.prop });
    });
  }
  const list = (allow as unknown as { important: { file: string; at?: string; selector: string; properties: string[]; reason: string }[] }).important;
  const matches = (a: (typeof list)[number], h: Important) => a.file === h.file && (a.at ?? '') === h.at && a.selector === h.selector && a.properties.includes(h.property);
  it('no !important outside the list', () =>
    expect(found.filter((h) => !list.some((a) => matches(a, h) && a.reason.length > 10)).map((h) => `${h.file} ${h.at} ${h.selector} → ${h.property}`)).toEqual([]));
  it('every listed !important still matches one', () =>
    expect(list.flatMap((a) => a.properties.filter((p) => !found.some((h) => matches({ ...a, properties: [p] }, h))).map((p) => `${a.selector} ${p}`))).toEqual([]));
});

/* No `:dir()`: Chrome and Edge before 120 (the oldest the Getting started guide names is 113) drop a rule that has it, and bundlers' CSS
   minifiers (lightningcss, in Vite) rewrite it into a list of right-to-left languages, so `dir="rtl"` alone would not
   match. Directional rules use logical properties, or the --_sg-start / --_sg-end keywords that the nearest `[dir]` sets
   (foundation.css), or a mark a component sets from its computed direction (data-sg-rtl). */
describe('right to left does not depend on :dir()', () => {
  const offenders: string[] = [];
  for (const file of readdirSync(DIR).filter((f) => f.endsWith('.css'))) {
    const css = readFileSync(new URL(file, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, sel] of css.matchAll(/([^{}]+)\{[^{}]*\}/g)) if (sel.includes(':dir(')) offenders.push(`${file}: ${sel.trim().replace(/\s+/g, ' ')}`);
  }
  it('no selector uses :dir()', () => expect(offenders).toEqual([]));
});

/* Prose's rules (foundation.css) are zero specificity, each inside one :where(). In `:where(.sg-prose … X)` alone,
   the root is part of the subject's own compound, where Chromium's ancestor filter does not read it, and a rule
   whose subject has no tag or class of its own (`:first-child:not(…)`) is tried on nearly every element of a page,
   Prose or not: on the docs' conversation page the Prose rules were about half of a full-page style recalculation
   (#253). Each rule that reaches into a Prose names the root again in an ancestor compound, `:where(.sg-prose)
   :where(.sg-prose …)`, which the filter does read, so an element with no Prose around it skips the rule at once. */
describe('a rule that reaches into a Prose names its root where the browser can skip it', () => {
  const split = (sel: string) => { const out: string[] = []; let depth = 0, cur = ''; for (const ch of sel) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && !depth) { out.push(cur.trim()); cur = ''; } else cur += ch; } return [...out, cur.trim()]; };
  const unfiltered: string[] = [];
  let filtered = 0;
  for (const file of readdirSync(DIR).filter((f) => f.endsWith('.css'))) {
    const css = readFileSync(new URL(file, DIR), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, sel] of css.matchAll(/([^{}]+)\{[^{}]*\}/g))
      for (const c of split(sel.trim().replace(/\s+/g, ' '))) {
        /* a descendant or child of the root (siblings of the root are not inside it, and stay as they are) */
        if (/^:where\(\.sg-prose\) :where\(\.sg-prose\s*[> ]/.test(c)) filtered++;
        else if (/^:where\(\.sg-prose[\w.-]*\s*[> ]/.test(c) || (c.startsWith(':where(.sg-prose)') && c !== ':where(.sg-prose)')) unfiltered.push(`${file}: ${c.slice(0, 80)}`);
      }
  }
  it('every :where(.sg-prose …) rule starts with :where(.sg-prose)', () => expect(unfiltered).toEqual([]));
  it('the check has rules to look at', () => expect(filtered).toBeGreaterThan(50));
});
