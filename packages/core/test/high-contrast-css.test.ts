/* The high-contrast themes' own rules for controls (#600; design-language.md 4. 접근성, 8.5): what the browser shows
   of them is measured in tests/e2e/spec/interact.spec.mjs; here, that the rules say so, for the high-contrast themes
   only, and leave the default themes' rules as they were. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(import.meta.dirname, '../styles', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const controls = read('controls.css');
const HC = '[data-sg-theme$="-hc"] ';
/* every rule, in the file's order (an at-rule's prelude before its first rule is dropped: a rule inside an at-rule
   reads as one outside it) */
const rules = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' ').replace(/^@[^{]*\{\s*/, ''), body: m[2].trim().replace(/\s+/g, ' ') }));
const decl = (body: string, prop: string) => body.split(';').map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]).find(([name]) => name === prop)?.[1];
/* the bodies written under exactly that selector, in order */
const bodies = (css: string, selector: string) => rules(css).filter((r) => r.selector === selector).map((r) => r.body);
/* a body's declarations, sorted: their order in the rule is not what is checked */
const decls = (body: string) => body.split(';').map((d) => d.trim()).filter(Boolean).sort();
/* the first rule written under that selector (the component's own; later ones add parts, or are forced colours') */
const first = (css: string, selector: string) => bodies(css, selector)[0] ?? '';

describe('PageControl in high contrast (#600, R-016)', () => {
  const OTHERS = `${HC}.sg-pagecontrol:not(.sg-pagecontrol--on-media) .sg-pagecontrol__dot:not([aria-current="true"])`;
  it('draws the other pages\' dots opaque, in the secondary label colour, and changes nothing else of them', () => {
    /* the dot's size, its target and its focus ring stay the shared rules' */
    expect(bodies(controls, OTHERS).map(decls)).toEqual([['color: var(--sg-label-secondary)', 'opacity: 1']]);
  });
  it('leaves the default themes\' dots faded, the current one opaque and in the accent, and the dots over media white', () => {
    const dot = first(controls, '.sg-pagecontrol__dot'), current = first(controls, '.sg-pagecontrol__dot[aria-current="true"]');
    expect([decl(dot, 'opacity'), decl(dot, 'color')]).toEqual(['0.28', 'var(--sg-label)']);
    expect([decl(current, 'opacity'), decl(current, 'color'), decl(current, 'width')]).toEqual(['1', 'var(--sg-accent-text)', '20px']);
    expect(decls(first(controls, '.sg-pagecontrol--on-media .sg-pagecontrol__dot'))).toEqual(['color: #fff', 'opacity: 0.5']);
    expect(decls(first(controls, '.sg-pagecontrol--on-media .sg-pagecontrol__dot[aria-current="true"]'))).toEqual(['color: #fff', 'opacity: 1']);
    /* no rule of a high-contrast theme reaches the current dot or a dot over media */
    const reach = rules(controls).filter((r) => r.selector.includes('-hc"]') && r.selector.includes('.sg-pagecontrol'));
    expect(reach.map((r) => r.selector)).toEqual([OTHERS]);
  });
});
