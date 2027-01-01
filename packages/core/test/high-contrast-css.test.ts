/* The high-contrast themes' own rules for controls (#600; design-language.md 4. 접근성, 8.5): what the browser
   computes and paints for them is checked in tests/e2e/spec/interact.spec.mjs, pickers.spec.mjs, sources.spec.mjs and
   ring-contrast.spec.mjs; here, that the rules say so, for the high-contrast themes only, and leave the default
   themes' rules as they were. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readdirSync } from 'node:fs';
import { resolve } from './hc';

const read = (f: string) => readFileSync(join(import.meta.dirname, '../styles', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const controls = read('controls.css'), selection = read('selection.css'), navigation = read('navigation.css'), data = ['charts', 'graphs', 'table', 'code', 'conversation'].map((f) => read(`${f}.css`)).join('\n');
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

/* a declaration as it is by default, and in high contrast */
const both = (css: string, selector: string, prop: string) => [false, true].map((hc) => resolve(decl(first(css, selector), prop), hc));

describe('high contrast is decided at the nearest boundary (#608, R-098)', () => {
  /* a rule that asked which theme is drawn would have to ask it three ways: by the name of a forced theme, by what was
     asked of one left to the system, and by the media query. The flags do, once; everything else reads them. A page with no theme is asked for alone only
     where it differs from the default theme (the focus ring's ground, a fallback on the part) */
  const FLAGS = [':where([data-sg-theme$="-hc"], [data-sg-theme="system"][data-sg-contrast="more"])', ':where(:root:not([data-sg-theme]), [data-sg-theme="system"][data-sg-contrast="system"])',
    ':where([data-sg-theme^="dark"], [data-sg-theme="system"][data-sg-mode="dark"])', ':where(:root:not([data-sg-theme]), [data-sg-theme="system"][data-sg-mode="system"])'];
  it('no rule but the flags\' own asks which theme is drawn', () => {
    const DIR = join(import.meta.dirname, '../styles');
    for (const f of readdirSync(DIR).filter((x) => x.endsWith('.css'))) for (const r of rules(read(f)))
      if (/data-sg-theme[$^*]?=|data-sg-(mode|contrast)/.test(r.selector) && !r.selector.startsWith('.sg-glass--clear[data-sg-theme'))   /* itself the boundary */
        expect(FLAGS, `${f}: ${r.selector}`).toContain(r.selector);
  });
  it('sets the flags at every theme, by the system\'s setting where one leaves it so or there is none', () => {
    /* in the token sheet, which works without core's */
    const tokens = readFileSync(join(import.meta.dirname, '../../tokens/dist/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), [more, sysMore, dark, sysDark] = FLAGS;
    expect(bodies(tokens, ':where(:root, [data-sg-theme])')).toContain('--_hc: initial; --_std: ; --_light: initial; --_dark: ;');
    expect(bodies(tokens, more)).toEqual(['--_hc: ; --_std: initial;']);
    expect(tokens).toContain(`@media (prefers-contrast: more) { ${sysMore} { --_hc: ; --_std: initial; } }`);
    expect(bodies(tokens, dark)).toEqual(['--_light: ; --_dark: initial;']);
    expect(tokens).toContain(`@media screen and (prefers-color-scheme: dark) { ${sysDark} { --_light: ; --_dark: initial; } }`);
  });
});

describe('a link\'s line (#807)', () => {
  it('on a page with no theme in the system\'s high contrast, is said by a rule an app\'s `html.x` does not outweigh', () => {
    expect(read('foundation.css')).toContain('@media (prefers-contrast: more) { :root:not([data-sg-theme]) { --_link-line: 2px; } }');
    expect(weight(':root:not([data-sg-theme])')).toBeGreaterThan(weight('html.x'));
  });
});

describe('PageControl in high contrast (#600, R-016)', () => {
  it('draws the other pages\' dots opaque in the secondary label colour, faded by default', () => {
    expect(both(controls, '.sg-pagecontrol__dot', 'opacity')).toEqual(['0.28', '1']);
    expect(both(controls, '.sg-pagecontrol__dot', 'color')).toEqual(['var(--sg-label)', 'var(--sg-label-secondary)']);
  });
  it('leaves the current dot opaque and in the accent, and the dots over media white, in every theme', () => {
    const current = first(controls, '.sg-pagecontrol__dot[aria-current="true"]');
    expect([decl(current, 'opacity'), decl(current, 'color'), decl(current, 'width')]).toEqual(['1', 'var(--sg-accent-text)', '20px']);
    expect(decls(first(controls, '.sg-pagecontrol--on-media .sg-pagecontrol__dot'))).toEqual(['color: #fff', 'opacity: 0.5']);
    expect(decls(first(controls, '.sg-pagecontrol--on-media .sg-pagecontrol__dot[aria-current="true"]'))).toEqual(['color: #fff', 'opacity: 1']);
  });
});

describe('Wheel and TimeWheel in high contrast (#600, R-018)', () => {
  const GRADIENT = 'linear-gradient(transparent, #000 22%, #000 78%, transparent)';
  it('draws no mask at the drum\'s ends, under either name of the property; by default the ends fade', () => {
    for (const p of ['-webkit-mask-image', 'mask-image']) expect(both(selection, '.sg-wheel__scroller', p), p).toEqual([GRADIENT, 'none']);
    /* and no other rule sets a wheel's mask, for any theme or setting (the rows' own fade is wheel.tsx's) */
    expect(rules(selection).filter((r) => r.selector.includes('.sg-wheel') && /mask-image/.test(r.body)).map((r) => r.selector)).toEqual(['.sg-wheel__scroller']);
  });
});

describe('controls drawn by a pale fill alone, in high contrast (#600, R-017)', () => {
  const EDGE = 'inset 0 0 0 1px var(--sg-separator-strong)';
  const BUTTONS = '.sg-button--tinted, .sg-button--neutral:where(:not([aria-pressed="true"]))';
  const CHIP = '.sg-chip:where(:not([aria-pressed="true"]):not([aria-checked="true"]))';
  const PILL = '.sg-tabs--pill > :where(.sg-tabs__list) > .sg-tabs__tab', CITATION = '.sg-citation__pill', MORE = '.sg-avatar-group__more';
  it('gives each the surface\'s 1 px edge, and none by default', () => {
    for (const [css, selector] of [[controls, BUTTONS], [controls, CHIP], [data, CITATION]]) expect(both(css, selector, 'box-shadow'), selector).toEqual(['none', EDGE]);
    /* the pills lie in one groove, which draws the edge for them all (#611) */
    expect(decl(first(navigation, PILL), 'box-shadow')).toBeUndefined();
    expect(decl(first(navigation, '.sg-tabs--pill > .sg-tabs__list'), 'box-shadow')).toBe('var(--sg-depth-inset)');
    expect(both(controls, MORE, 'box-shadow')).toEqual(['0 0 0 2px var(--sg-avatar-ring, var(--sg-surface))', EDGE]);
  });
  it('leaves what is chosen or pressed its own outline: the edge is for the others', () => {
    expect(BUTTONS).toContain('.sg-button--neutral:where(:not([aria-pressed="true"]))');
    expect(both(controls, ':where(.sg-button--plain, .sg-button--neutral):where(button, [role="button"])[aria-pressed="true"]', 'box-shadow')).toEqual(Array(2).fill('var(--sg-selection-outline), inset 0 0 0 1px var(--sg-label-tertiary)'));
    expect(both(controls, '.sg-chip[aria-pressed="true"], .sg-chip[aria-checked="true"]', 'box-shadow')).toEqual(['none', 'var(--sg-selection-outline)']);
    expect(both(navigation, PILL + '[aria-selected="true"]', 'box-shadow')).toEqual(['var(--sg-depth-raised), var(--sg-depth-raised-edge)', 'var(--sg-selection-outline)']);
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
  it('lets the "+N" edge take the place of the group\'s ring, which comes first and weighs no more', () => {
    expect(decl(first(controls, '.sg-avatar-group > *'), 'box-shadow')).toBe('0 0 0 2px var(--sg-avatar-ring, var(--sg-surface))');
    const order = rules(controls).map((r) => r.selector);
    expect(order.indexOf(MORE)).toBeGreaterThan(order.indexOf('.sg-avatar-group > *'));
    expect(weight(MORE)).toBeGreaterThanOrEqual(weight('.sg-avatar-group > *'));
  });
});

describe('the focus ring of a field and a Select in high contrast (#605, R-010)', () => {
  const RING = 'inset 0 0 0 1.5px var(--sg-focus-ring), 0 0 0 4px var(--sg-accent-soft)', ACCENT = 'inset 0 0 0 1.5px var(--sg-accent-mark, var(--sg-accent)), 0 0 0 4px var(--sg-accent-soft)';
  const FIELD = '.sg-field__control:focus-within', GLASS = '.sg-search--glass .sg-field__control:focus-within', SELECT = ['.sg-select:focus-visible', '.sg-select[aria-expanded="true"]'];
  it('draws the ring\'s inner line in the theme\'s focus colour, the glass search field\'s too, over its own shadow; by default in the accent, the glass one its halo alone', () => {
    expect(both(controls, FIELD, 'box-shadow')).toEqual([ACCENT, RING]);
    expect(both(controls, GLASS, 'box-shadow')).toEqual(['0 0 0 4px var(--sg-accent-soft), var(--_shadow)', `${RING}, var(--_shadow)`]);
    expect(both(selection, SELECT.join(', '), 'box-shadow')).toEqual([ACCENT, RING]);
    /* the glass field's own rule outweighs the plain field's */
    expect(weight(GLASS)).toBeGreaterThan(weight(FIELD));
  });
  it('keeps an invalid field\'s and an invalid Select\'s ring in the error colour, in every theme: their rules weigh more', () => {
    const ERROR = 'inset 0 0 0 1.5px var(--sg-danger), 0 0 0 4px var(--sg-danger-soft)';
    const badField = '.sg-field[data-invalid="true"] .sg-field__control:focus-within', badSelect = ['.sg-field[data-invalid="true"] .sg-select:focus-visible', '.sg-field[data-invalid="true"] .sg-select[aria-expanded="true"]'];
    expect(decl(first(controls, badField), 'box-shadow')).toBe(ERROR);
    expect(decl(first(selection, badSelect.join(', ')), 'box-shadow')).toBe(ERROR);
    expect(weight(badField)).toBeGreaterThan(Math.max(weight(FIELD), weight(GLASS)));
    for (const x of badSelect) expect(weight(x), x).toBeGreaterThan(Math.max(...SELECT.map((y) => weight(y))));
  });
  it('leaves a composer\'s field without a ring of its own: its rule outweighs the field\'s', () => {
    const own = '.sg-composer__field .sg-field__control, .sg-composer__field .sg-field__control:focus-within';
    expect(decl(first(data, own), 'box-shadow')).toBe('none');
    expect(weight(own.split(', ')[1])).toBeGreaterThan(weight(FIELD));
  });
});

describe('marks told apart in high contrast (#608, R-104 and R-106)', () => {
  const REST = ':where([data-picking]) > .sg-scatter__point:where(:not([data-picked]))', ACTIVE = '.sg-scatter__point[data-active]';
  it('scatter: while some points are picked the rest recede by default, and are hollow in their own colour, whole, in high contrast', () => {
    expect(both(data, REST, 'opacity')).toEqual(['0.55', '1']);
    expect(both(data, REST, 'fill')).toEqual(['var(--_c)', 'var(--sg-surface)']);
    expect(both(data, REST, 'stroke')).toEqual(['var(--sg-surface)', 'var(--_c)']);
  });
  it('scatter: the active point\'s ring wins over the receding, and leaves its fill alone, so one not picked stays hollow', () => {
    expect(weight(ACTIVE)).toBeGreaterThan(weight(REST));
    expect(decl(first(data, ACTIVE), 'opacity')).toBe('1');
    expect(decl(first(data, ACTIVE), 'fill')).toBeUndefined();
  });
  it('an accent Meter and BarMeter fill with the accent, in high contrast with its text colour; other tones as they were', () => {
    for (const s of ['.sg-meter', '.sg-barmeter[data-tone="accent"]']) expect(both(data, s, '--_c'), s).toEqual(['var(--sg-accent-mark, var(--sg-accent))', 'var(--sg-accent-text)']);
    for (const s of ['.sg-meter[data-tone="success"]', '.sg-barmeter[data-tone="success"]']) expect(both(data, s, '--_c'), s).toEqual(Array(2).fill('var(--sg-success-on-rail, var(--sg-success))'));
  });
  it('a donut\'s other slices are faded less in high contrast, where they keep 3:1 (#918)', () => expect(both(data, '.sg-donut__slice.is-aside', 'opacity')).toEqual(['0.45', '0.8']));
  it('what the line ahead of a timeline\'s current step is: dashed in high contrast alone (#918)', () => {
    const [plain, hc] = both(read('layout.css'), '.sg-timeline__item[data-kind="step"]:is([data-pass], :not([data-look="done"]))', '--_ahead');
    expect(plain).toBe('var(--sg-separator-strong)'); expect(hc).toMatch(/^repeating-linear-gradient/);
  });
  it('the table\'s bar fills as BarMeter does, tone by tone', () => {
    for (const t of ['accent', 'success', 'warning', 'danger', 'info']) expect(both(read('table.css'), `.sg-table__meter-track[data-tone="${t}"]`, '--_c'), t).toEqual(both(data, `.sg-barmeter[data-tone="${t}"]`, '--_c'));
  });
  it('a SplitView panel is edged by a border in high contrast only, which nothing in it can cover; a pane that holds panels has none', () => {
    const PANEL = '.sg-splitview[data-variant="panels"] > :is(.sg-splitview__main, .sg-splitview__side)', layout = read('layout.css');
    expect(both(layout, PANEL, 'border')).toEqual(['0', '1px solid var(--sg-separator-strong)']);
    expect(decl(first(layout, `${PANEL}:has(> .sg-splitview[data-variant="panels"])`), 'border')).toBe('0');
  });
});
