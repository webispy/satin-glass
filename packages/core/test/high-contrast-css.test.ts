/* The high-contrast themes' own rules for controls (#600; design-language.md 4. 접근성, 8.5): what the browser
   computes and paints for them is checked in tests/e2e/spec/interact.spec.mjs, pickers.spec.mjs, sources.spec.mjs and
   ring-contrast.spec.mjs; here, that the rules say so, for the high-contrast themes only, and leave the default
   themes' rules as they were. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(import.meta.dirname, '../styles', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const controls = read('controls.css'), selection = read('selection.css'), navigation = read('navigation.css'), data = read('data.css');
const HC = '[data-sg-theme$="-hc"] ';
/* every rule, in the file's order (an at-rule's prelude before its first rule is dropped: a rule inside an at-rule
   reads as one outside it) */
const rules = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' ').replace(/^@[^{]*\{\s*/, ''), body: m[2].trim().replace(/\s+/g, ' ') }));
const decl = (body: string, prop: string) => body.split(';').map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]).find(([name]) => name === prop)?.[1];
/* the bodies written under exactly that selector, in order */
const bodies = (css: string, selector: string) => rules(css).filter((r) => r.selector === selector).map((r) => r.body);
/* a body's declarations, sorted: their order in the rule is not what is checked */
const decls = (body: string) => body.split(';').map((d) => d.trim()).filter(Boolean).sort();
/* a selector's weight in classes, attributes and pseudo-classes: what is inside :where() weighs nothing, and :is()
   and :not() weigh their argument (one argument each, in the selectors measured here) */
const weight = (selector: string) => {
  let s = selector;
  for (let i = s.indexOf(':where('); i >= 0; i = s.indexOf(':where(')) {
    let depth = 1, j = i + 7;
    for (; j < s.length && depth; j++) { if (s[j] === '(') depth++; else if (s[j] === ')') depth--; }
    s = s.slice(0, i) + s.slice(j);
  }
  return (s.replace(/:(is|not)\(/g, '(').match(/\.[\w-]+|\[[^\]]*\]|:(?!:)[\w-]+/g) ?? []).length;
};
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

describe('controls drawn by a pale fill alone, in high contrast (#600, R-017)', () => {
  const EDGE = ['box-shadow: inset 0 0 0 1px var(--sg-separator-strong)'];
  const BUTTONS = ':where([data-sg-theme$="-hc"]) .sg-button--tinted, :where([data-sg-theme$="-hc"]) .sg-button--neutral:where(:not([aria-pressed="true"]))';
  const CHIP = ':where([data-sg-theme$="-hc"]) .sg-chip:where(:not([aria-pressed="true"]):not([aria-checked="true"]))';
  const PILL = `${HC}.sg-tabs--pill > :where(.sg-tabs__list) > .sg-tabs__tab:not([aria-selected="true"])`, CITATION = `${HC}.sg-citation__pill`, MORE = `${HC}.sg-avatar-group__more`;
  it('gives each the surface\'s 1 px edge and nothing else, in the stylesheet that draws the control', () => {
    for (const [css, selector] of [[controls, BUTTONS], [controls, CHIP], [controls, MORE], [navigation, PILL], [data, CITATION]]) expect(bodies(css, selector).map(decls), selector).toEqual([EDGE]);
    /* once each: no other stylesheet repeats a rule for another's control */
    for (const css of [controls, navigation, data, selection]) for (const selector of [BUTTONS, CHIP, MORE, PILL, CITATION]) {
      const owner = { [BUTTONS]: controls, [CHIP]: controls, [MORE]: controls, [PILL]: navigation, [CITATION]: data }[selector];
      if (css !== owner) expect(bodies(css, selector), selector).toEqual([]);
    }
  });
  it('leaves what is chosen or pressed its own outline: the edge is for the others', () => {
    expect(BUTTONS).toContain('.sg-button--neutral:where(:not([aria-pressed="true"]))');
    expect(decl(first(controls, ':where(.sg-button--plain, .sg-button--neutral):where(button, [role="button"])[aria-pressed="true"]'), 'box-shadow')).toBe('inset 0 0 0 1px var(--sg-label-tertiary), var(--sg-selection-outline)');
    expect(decl(first(controls, `${HC}.sg-chip[aria-pressed="true"], ${HC}.sg-chip[aria-checked="true"]`), 'box-shadow')).toBe('var(--sg-selection-outline)');
    expect(decl(first(navigation, `${HC}.sg-tabs--pill > :where(.sg-tabs__list) > .sg-tabs__tab[aria-selected="true"]`), 'box-shadow')).toBe('var(--sg-selection-outline)');
  });
  it('weighs a button\'s and a chip\'s edge as one class, under the rules that already draw a line on one', () => {
    for (const part of [...BUTTONS.split(', '), CHIP]) expect(weight(part), part).toBe(1);
    /* a transition graph's node (a neutral button) keeps its own edge, its dashed and muted states too; the chips over
       a docked composer keep their edge and their shadow */
    for (const own of ['.sg-button.sg-transitiongraph__node', '.sg-button.sg-transitiongraph__node.is-unused', '.sg-button.sg-transitiongraph__node.is-muted', '.sg-composer-dock__above .sg-chip']) {
      expect(decl(first(data, own), 'box-shadow'), own).toBeDefined();
      expect(weight(own), own).toBeGreaterThan(1);
    }
  });
  it('lets the "+N" edge take the place of the group\'s ring, which weighs less', () => {
    expect(decl(first(controls, '.sg-avatar-group > *'), 'box-shadow')).toBe('0 0 0 2px var(--sg-avatar-ring, var(--sg-surface))');
    expect(weight(MORE)).toBeGreaterThan(weight('.sg-avatar-group > *'));
  });
  it('adds no edge in the default themes: the controls\' own rules still draw no shadow', () => {
    for (const [css, selector] of [[controls, '.sg-button--tinted'], [controls, '.sg-button--neutral'], [controls, '.sg-chip'], [controls, '.sg-avatar-group__more'], [navigation, '.sg-tabs--pill > :where(.sg-tabs__list) > .sg-tabs__tab'], [data, '.sg-citation__pill']])
      expect(bodies(css, selector).map((b) => decl(b, 'box-shadow')), selector).toEqual(bodies(css, selector).map(() => undefined));
  });
});

describe('the focus ring of a field and a Select in high contrast (#605, R-010)', () => {
  const W = ':where([data-sg-theme$="-hc"]) ';
  const RING = 'inset 0 0 0 1.5px var(--sg-focus-ring), 0 0 0 4px var(--sg-accent-soft)', ACCENT = 'inset 0 0 0 1.5px var(--sg-accent), 0 0 0 4px var(--sg-accent-soft)';
  const FIELD = '.sg-field__control:focus-within', GLASS = '.sg-search--glass .sg-field__control:focus-within', SELECT = ['.sg-select:focus-visible', '.sg-select[aria-expanded="true"]'];
  const order = (css: string) => rules(css).map((r) => r.selector);
  it('draws the ring\'s inner line in the theme\'s focus colour, the glass search field\'s too, over its own shadow', () => {
    expect(bodies(controls, W + FIELD).map(decls)).toEqual([[`box-shadow: ${RING}`]]);
    expect(bodies(controls, W + GLASS).map(decls)).toEqual([[`box-shadow: ${RING}, var(--_shadow)`]]);
    expect(bodies(selection, SELECT.map((x) => W + x).join(', ')).map(decls)).toEqual([[`box-shadow: ${RING}`]]);
  });
  it('leaves the default themes the accent, and the glass search field its halo alone', () => {
    expect(decl(first(controls, FIELD), 'box-shadow')).toBe(ACCENT);
    expect(decl(first(controls, GLASS), 'box-shadow')).toBe('0 0 0 4px var(--sg-accent-soft), var(--_shadow)');
    expect(decl(first(selection, SELECT.join(', ')), 'box-shadow')).toBe(ACCENT);
  });
  it('weighs each rule as the one it follows, so it takes its place and nothing else\'s', () => {
    for (const [css, base, hc] of [[controls, FIELD, W + FIELD], [controls, GLASS, W + GLASS], [selection, SELECT.join(', '), SELECT.map((x) => W + x).join(', ')]]) {
      expect(hc.split(', ').map(weight), hc).toEqual(base.split(', ').map(weight));
      expect(order(css).indexOf(hc), hc).toBeGreaterThan(order(css).indexOf(base));
    }
    /* the glass field's own rule outweighs the plain field's, in either kind of theme */
    expect(weight(GLASS)).toBeGreaterThan(weight(FIELD));
  });
  it('keeps an invalid field\'s and an invalid Select\'s ring in the error colour, in every theme: their rules weigh more', () => {
    const ERROR = 'inset 0 0 0 1.5px var(--sg-danger), 0 0 0 4px var(--sg-danger-soft)';
    const badField = '.sg-field[data-invalid="true"] .sg-field__control:focus-within', badSelect = ['.sg-field[data-invalid="true"] .sg-select:focus-visible', '.sg-field[data-invalid="true"] .sg-select[aria-expanded="true"]'];
    expect(decl(first(controls, badField), 'box-shadow')).toBe(ERROR);
    expect(decl(first(selection, badSelect.join(', ')), 'box-shadow')).toBe(ERROR);
    expect(weight(badField)).toBeGreaterThan(Math.max(weight(W + FIELD), weight(W + GLASS)));
    for (const x of badSelect) expect(weight(x), x).toBeGreaterThan(Math.max(...SELECT.map((y) => weight(W + y))));
    /* and no rule of a high-contrast theme is written for an invalid field */
    for (const css of [controls, selection]) expect(order(css).filter((sel) => sel.includes('-hc"]') && sel.includes('data-invalid'))).toEqual([]);
  });
  it('leaves a composer\'s field without a ring of its own: its rule outweighs the field\'s', () => {
    const own = '.sg-composer__field .sg-field__control, .sg-composer__field .sg-field__control:focus-within';
    expect(decl(first(data, own), 'box-shadow')).toBe('none');
    expect(weight(own.split(', ')[1])).toBeGreaterThan(weight(W + FIELD));
  });
});
