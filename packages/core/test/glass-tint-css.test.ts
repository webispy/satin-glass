// @vitest-environment node
/* Tinted glass (#600): the content's colour seeps into the fill, 16 % of it. Clear glass is the variant over photos
   and video, with white ink, so its tint goes into the clear (dark) fill. It went into the regular fill, which is
   white in the light themes: white ink on a near-white plate (1.12–1.31:1 with the docs' six scene tints, in light
   and in light high contrast). Here: that the rule says so, and from the tokens, what white ink keeps on it over a
   white photo, the lightest ground there is, with an opaque tint (Glass's `tint` from useImageTint is one) and with
   none. The browser side (the showcase's distance labels over their photos, in the four themes) is measured in
   tests/e2e/spec/parts.spec.mjs. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { themes, type ThemeName } from '@satin-glass/tokens';
import { parse, mix, over, contrast, type Rgba } from './colour';

const css = readFileSync(join(import.meta.dirname, '../styles/foundation.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2].trim().replace(/\s+/g, ' ') }));
const at = (selector: string) => rules.findIndex((r) => r.selector === selector);
const MIX = /^--_fill: var\((--_rt-[\w-]+), color-mix\(in oklab, var\(--(?:sg-)?([\w-]+)\) (\d+)%, var\(--sg-tint, transparent\)\)\);$/;
const WHITE: Rgba = [255, 255, 255, 1];
/* the docs' six scene tints (apps/docs/src/shared.tsx, sceneTint); white is the lightest opaque tint there is */
const SCENES = ['#6f7be0', '#e07a55', '#3fb39a', '#5b3f8f', '#86aee0', '#e0a53a'];

describe('tinted glass', () => {
  const regular = rules[at('.sg-glass[data-tint]')], clear = rules[at('.sg-glass--clear[data-tint]')];
  it('clear glass mixes the tint into the clear fill, any other into that of its variant (R-412), by the same share', () => {
    expect(MIX.exec(regular.body)?.slice(1)).toEqual(['--_rt-fill', '_base', '84']);
    for (const [variant, fill] of [['', 'glass-fill'], ['--strong', 'glass-fill-strong'], ['--subtle', 'glass-fill-subtle']]) expect(rules[at(`.sg-glass${variant}`)].body).toContain(`--_base: var(--sg-${fill});`);
    expect(MIX.exec(clear.body)?.slice(1)).toEqual(['--_rt-clear', 'glass-fill-clear', '84']);
  });
  it('the clear rule comes after the regular one, which weighs the same, and is the only other tint rule', () => {
    expect(at('.sg-glass--clear[data-tint]')).toBeGreaterThan(at('.sg-glass[data-tint]'));
    expect(rules.filter((r) => r.selector.includes('[data-tint]')).map((r) => r.selector)).toEqual(['.sg-glass[data-tint]', '.sg-glass--clear[data-tint]']);
  });
  it('with reduced transparency it is the dark plate, as untinted clear glass is', () => {
    const glass = rules[at('.sg-glass')].body;
    expect(glass).toContain('--_rt-clear: var(--_rt) var(--_plate);');
    const plate = /--_plate: (rgb\(\d+, \d+, \d+\));/.exec(glass)?.[1];
    expect(contrast(WHITE, parse(plate!))).toBeGreaterThan(7);
    expect(rules[at('.sg-glass--clear')].body).toContain('--_fill: var(--_rt-clear, var(--sg-glass-fill-clear));');
  });

  /* white ink on the tinted fill over a white photo */
  const [, , base, share] = MIX.exec(clear.body) ?? [];
  const ink = (theme: ThemeName, tint: string, from = base) =>
    contrast(WHITE, over(mix(parse((themes[theme] as Record<string, string>)[from]), +share / 100, parse(tint)), WHITE));
  it.each(['light', 'dark'] as const)('%s: white ink keeps 4:1 on it over a white photo with the docs\' tints, 3.5:1 with a white tint', (theme) => {
    const docs = SCENES.map((t) => ink(theme, t));
    expect(Math.min(...docs)).toBeGreaterThan(4);       /* 4.12 (amber) to 5.02 (violet); untinted 4.53 */
    expect(ink(theme, '#ffffff')).toBeGreaterThan(3.5);   /* 3.59 */
  });
  it.each(['light-hc', 'dark-hc'] as const)('%s: white ink keeps 7:1 on it over a white photo, whatever the opaque tint', (theme) => {
    expect(Math.min(...[...SCENES, '#ffffff'].map((t) => ink(theme, t)))).toBeGreaterThan(7);   /* 8.27, 10.31 with white */
  });
  /* the dark high-contrast regular fill is opaque black, so there the old mix was darker still (19.41:1 with a white
     tint): the clear fill it now starts from is the one untinted clear glass has (11.71:1 over white) */
  it('dark-hc: no lighter than untinted clear glass allows: within 1.5 of its ratio with a white tint', () => {
    const plain = contrast(WHITE, over(parse(themes['dark-hc']['glass-fill-clear']), WHITE));
    expect(plain - ink('dark-hc', '#ffffff')).toBeLessThan(1.5);   /* 11.71 − 10.31 */
  });
  /* a tint that is not opaque, or data-tint with no --sg-tint (the mix's fallback, transparent), thins the fill: the
     mix takes 16 % of less than a colour. Glass writes data-tint only with a tint */
  it('with no --sg-tint the fill thins: 3.3:1 in light and dark, 5.8:1 and 7.1:1 in high contrast (1:1 before, in the light themes)', () => {
    expect((['light', 'dark', 'light-hc', 'dark-hc'] as const).map((t) => +ink(t, 'transparent').toFixed(2))).toEqual([3.36, 3.36, 5.85, 7.12]);
    expect((['light', 'light-hc'] as const).map((t) => +ink(t, 'transparent', 'glass-fill').toFixed(2))).toEqual([1, 1]);
  });
  it('from the regular fill it did not: under 1.4:1 in the light themes', () => {
    for (const theme of ['light', 'light-hc'] as const) expect(Math.max(...SCENES.map((t) => ink(theme, t, 'glass-fill')))).toBeLessThan(1.4);
  });
});
