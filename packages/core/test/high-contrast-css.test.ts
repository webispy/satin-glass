/* The high-contrast themes' own rules for controls (#600; design-language.md 4. 접근성, 8.5): what the browser
   computes and paints for them is checked in tests/e2e/spec/interact.spec.mjs and tests/e2e/spec/pickers.spec.mjs;
   here, that the rules say so, for the high-contrast themes only, and leave the default themes' rules as they were. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(import.meta.dirname, '../styles', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const controls = read('controls.css'), selection = read('selection.css');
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

describe('Wheel and TimeWheel in high contrast (#600, R-018)', () => {
  const GRADIENT = 'linear-gradient(transparent, #000 22%, #000 78%, transparent)';
  it('draws no mask at the drum\'s ends, under either name of the property', () => {
    expect(bodies(selection, `${HC}.sg-wheel__scroller`).map(decls)).toEqual([['-webkit-mask-image: none', 'mask-image: none']]);
  });
  it('leaves the default themes\' fade at the ends, and comes after it', () => {
    const scroller = first(selection, '.sg-wheel__scroller');
    expect([decl(scroller, '-webkit-mask-image'), decl(scroller, 'mask-image')]).toEqual([GRADIENT, GRADIENT]);
    const order = rules(selection).map((r) => r.selector);
    expect(order.indexOf(`${HC}.sg-wheel__scroller`)).toBeGreaterThan(order.indexOf('.sg-wheel__scroller'));
    /* the mask is the only thing a high-contrast theme takes from the wheels in the stylesheet: the rows' own fade is
       wheel.tsx's (0.16 a row in high contrast, 0.3 otherwise) */
    expect(order.filter((sel) => sel.includes('-hc"]') && sel.includes('.sg-wheel'))).toEqual([`${HC}.sg-wheel__scroller`]);
    /* and no other rule sets a wheel's mask, for any theme or setting */
    expect(rules(selection).filter((r) => r.selector.includes('.sg-wheel') && /mask-image/.test(r.body)).map((r) => r.selector)).toEqual(['.sg-wheel__scroller', `${HC}.sg-wheel__scroller`]);
  });
});
