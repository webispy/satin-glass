// @vitest-environment node
/* A tinted action in a toned Banner (#600). The tinted button's accent fill is translucent, so on a toned banner it
   mixed with the tone under it: grey-beige on warning, mauve on danger. In the four toned banners (info, success,
   warning, danger) it now takes the banner's tone: 14 % of the tone as its fill and the label colour as its text, in
   every theme (the owner's choice, among three looks), the fill mixed with 5 % of the tone under the pointer.
   The neutral banner keeps the accent; a neutral button, and one with the danger tone, keep their own. Here: that the
   rules say so, for the banner's own actions only, and outweigh the button's own in any load order; and from the
   tokens, the text against its fill, at rest and under the pointer, beside what the accent gave in the same state.
   What the rules do in a page (inheritance through an app's wrappers, a banner inside a banner, forced colours) is
   not read here: the browser side, the gallery's warning and danger banners in the four themes, is measured in
   tests/e2e/spec/data.spec.mjs. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import postcss, { type AtRule } from 'postcss';
import { themes, type ThemeName } from '@satin-glass/tokens';
import { parse, mix, over, contrast, type Rgba } from './colour';

const read = (f: string) => readFileSync(join(import.meta.dirname, '../styles', f), 'utf8');
/* every rule with the at-rules it sits in (outermost first; null for none) and its declarations */
const rules = (css: string) => {
  const out: { at: string | null; selector: string; body: string }[] = [];
  postcss.parse(css).walkRules((rule) => {
    const at: string[] = [];
    for (let up = rule.parent; up && up.type === 'atrule'; up = up.parent) at.unshift(`@${(up as AtRule).name} ${(up as AtRule).params}`);
    let body = ''; rule.walkDecls((d) => { body += `${d.prop}: ${d.value.replace(/\s+/g, ' ')}; `; });
    out.push({ at: at.join(' ') || null, selector: rule.selector.replace(/\s+/g, ' '), body: body.trim() });
  });
  return out;
};
const F = rules(read('feedback.css')), C = rules(read('controls.css')), D = rules(read('data.css'));
const one = (list: typeof F, selector: string) => { const r = list.filter((x) => x.selector === selector); expect(r, selector).toHaveLength(1); return r[0]; };
/* the weight of the selectors compared below, which hold classes, attributes and pseudo-classes only: :not() by the
   one simple selector it holds, :where() as nothing. Not a general specificity (no id, type, :is() or selector list) */
const weight = (selector: string) => (selector.replace(/:where\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '').match(/\.[\w-]+|\[[^\]]+\]|:(?!not\b)[\w-]+/g) ?? []).length;

const ACTION = '.sg-banner:not(.sg-banner--neutral) > .sg-banner__main > .sg-banner__actions .sg-button--tinted:not([data-tone="danger"])';
const OFF = '[data-sg-theme$="-hc"] .sg-banner:not(.sg-banner--neutral) > .sg-banner__main > .sg-banner__actions .sg-button--tinted:is(:disabled, [aria-disabled="true"]):where(:not([data-loading="true"]))';
const LIVE = ':hover:not(:disabled):not([aria-disabled="true"])';
const REST = 'background: color-mix(in oklab, var(--_fg) 14%, transparent); color: var(--sg-label);';
const HOVER = 'background: color-mix(in oklab, color-mix(in oklab, var(--_fg) 14%, transparent), var(--_fg) 5%);';

describe('a tinted action in a toned Banner', () => {
  it('takes 14 % of the banner\'s tone as its fill and the label colour as its text; under the pointer its fill is mixed with 5 % of the tone', () => {
    expect(one(F, ACTION)).toEqual({ at: null, selector: ACTION, body: REST });
    expect(one(F, ACTION + LIVE)).toEqual({ at: '@media (hover: hover)', selector: ACTION + LIVE, body: HOVER });
  });
  it('reaches the banner\'s own actions only (child combinators), and no other rule in the stylesheets styles a button by its banner', () => {
    expect([...F, ...C, ...D].filter((r) => /\.sg-banner.*\.sg-button--tinted/.test(r.selector)).map((r) => r.selector)).toEqual([ACTION, ACTION + LIVE, OFF]);
    /* not available, in high contrast: the one rule, no fill and the secondary colour, over the tone's */
    expect(one(F, OFF).body).toBe('background: none; color: var(--sg-label-secondary);');
    expect(weight(OFF)).toBeGreaterThan(weight(ACTION));
  });
  it('outweighs the button\'s own fill, its hover and a button group\'s hover, so the load order does not matter', () => {
    const own = one(C, '.sg-button--tinted'), hover = one(C, '.sg-button--tinted' + LIVE), group = one(C, '.sg-button-group > .sg-button' + LIVE);
    expect([own.body, hover.body]).toEqual(['background: var(--sg-accent-soft); color: var(--sg-accent-on-soft);', 'background: color-mix(in oklab, var(--sg-accent-soft), var(--sg-accent) 8%);']);
    expect([weight(own.selector), weight(hover.selector), weight(group.selector)]).toEqual([1, 4, 5]);
    expect([weight(ACTION), weight(ACTION + LIVE)]).toEqual([6, 9]);
    expect(weight(ACTION)).toBeGreaterThan(weight(hover.selector));
    expect(weight(ACTION + LIVE)).toBeGreaterThan(Math.max(weight(group.selector), weight(ACTION)));
  });
  it('reads the tone from the banner: every tone sets --_fg, the plain banner is info, and no button rule sets --_fg', () => {
    expect(one(F, '.sg-banner').body).toContain('--_bg: var(--sg-info-soft); --_fg: var(--sg-info-text);');
    for (const tone of ['success', 'warning', 'danger']) expect(one(F, `.sg-banner--${tone}`).body).toBe(`--_bg: var(--sg-${tone}-soft); --_fg: var(--sg-${tone}-text);`);
    expect(one(F, '.sg-banner--neutral').body).toBe('--_bg: var(--sg-fill); --_fg: var(--sg-label-secondary);');
    expect(F.filter((r) => /^\.sg-banner--/.test(r.selector)).map((r) => r.selector)).toEqual(['.sg-banner--success', '.sg-banner--warning', '.sg-banner--danger', '.sg-banner--neutral']);
    expect([...C, ...F, ...D].filter((r) => /\.sg-button/.test(r.selector) && /--_fg\s*:/.test(r.body)).map((r) => r.selector)).toEqual([]);
    /* a Banner above the composer (ComposerDock) changes its background and shadow, not its tone */
    expect(one(D, '.sg-composer-dock__above .sg-banner').body).not.toMatch(/--_fg\s*:|--_bg\s*:/);
  });
  it('its text is the label colour in every theme: by the token alone, with no variable set at a theme boundary', () => {
    expect([...F, ...C, ...D].filter((r) => /--_banner-ink/.test(r.body)).map((r) => r.selector)).toEqual([]);
    for (const theme of ['light', 'dark', 'light-hc', 'dark-hc'] as const) expect((themes[theme] as Record<string, string>).label, theme).toBeTruthy();
  });
  it('leaves forced colours to the system: no rule of its own there', () => {
    expect(F.filter((r) => r.at?.includes('forced-colors: active') && r.selector.includes('.sg-button')).map((r) => r.selector)).toEqual([]);
    expect(F.some((r) => r.at?.includes('forced-colors'))).toBe(true);
  });

  /* from the tokens: the banner on a card, a page and a grouped page; the button's fill over it; its text on that.
     `was` is the accent's pair in the same state (the button's own fill and hover), `now` the label colour on the
     tone's fill */
  const TONES = ['info', 'success', 'warning', 'danger'] as const, GROUNDS = ['surface', 'bg', 'bg-grouped'] as const;
  const look = (theme: ThemeName, tone: (typeof TONES)[number], ground: (typeof GROUNDS)[number]) => {
    const t = themes[theme] as Record<string, string>;
    const fg = parse(t[`${tone}-text`]), banner = over(parse(t[`${tone}-soft`]), parse(t[ground]));
    const fill = mix(fg, 0.14, parse('transparent')), ink = parse(t.label), accentInk = parse(t['accent-on-soft']);
    const was = over(parse(t['accent-soft']), banner), wasHover = over(mix(parse(t['accent-soft']), 0.92, parse(t.accent)), banner);
    const now = over(fill, banner), hover = over(mix(fill, 0.95, fg), banner);
    return {
      rest: [contrast(accentInk, was), contrast(ink, now)], hover: [contrast(accentInk, wasHover), contrast(ink, hover)],
      step: [contrast(wasHover, was), contrast(hover, now)], apart: [contrast(was, banner), contrast(now, banner)],
    };
  };
  const all = (theme: ThemeName) => TONES.flatMap((tone) => GROUNDS.map((g) => ({ tone, g, ...look(theme, tone, g) })));
  const round = (v: number) => +v.toFixed(2);
  /* on a card, [was, now] for info, success, warning, danger */
  const card = (theme: ThemeName, state: 'rest' | 'hover') => all(theme).filter((r) => r.g === 'surface').map((r) => r[state].map(round));
  it.each(['light-hc', 'dark-hc'] as const)('%s: the text on its fill is over 7:1 and no less than the accent gave, at rest and under the pointer, on any ground', (theme) => {
    for (const r of all(theme)) for (const state of ['rest', 'hover'] as const) {
      expect(r[state][1], `${r.tone} on ${r.g}, ${state}`).toBeGreaterThanOrEqual(r[state][0]);
      expect(r[state][1], `${r.tone} on ${r.g}, ${state}`).toBeGreaterThan(7);
    }
    expect(card(theme, 'rest')).toEqual(theme === 'light-hc'
      ? [[9.75, 14.5], [9.68, 14.46], [9.55, 13.87], [9.66, 13.79]] : [[7.83, 9.08], [7.81, 8.95], [8.04, 9.23], [8.1, 9.37]]);
    expect(card(theme, 'hover')).toEqual(theme === 'light-hc'
      ? [[8.61, 13.49], [8.54, 13.47], [8.42, 12.79], [8.53, 12.65]] : [[7.89, 8.07], [7.89, 7.94], [8.13, 8.2], [8.17, 8.33]]);
  });
  it.each(['light-hc', 'dark-hc'] as const)('%s: the fill stands off the banner as the accent\'s did, to within 0.02 of its ratio', (theme) => {
    /* neither reaches 3:1, before or now: 1.12 to 1.45. Dark high contrast, info on a page: 1.45 before, 1.44 now */
    for (const r of all(theme)) expect(r.apart[1], `${r.tone} on ${r.g}`).toBeGreaterThan(r.apart[0] - 0.02);
  });
  it.each(['light', 'dark'] as const)('%s: the text on its fill is over what the accent gave and over 7:1, at rest and under the pointer, on a card, a page and a grouped page', (theme) => {
    for (const r of all(theme)) for (const state of ['rest', 'hover'] as const) {
      expect(r[state][1], `${r.tone} on ${r.g}, ${state}`).toBeGreaterThan(r[state][0]);
      expect(r[state][1], `${r.tone} on ${r.g}, ${state}`).toBeGreaterThan(7);
    }
    expect(card(theme, 'rest')).toEqual(theme === 'light'
      ? [[5.1, 11.19], [5.06, 11.15], [4.99, 10.7], [5.06, 10.97]] : [[6.04, 7.88], [6.02, 7.76], [6.2, 8.04], [6.25, 8.21]]);
    expect(card(theme, 'hover')).toEqual(theme === 'light'
      ? [[4.66, 10.51], [4.62, 10.48], [4.56, 9.97], [4.61, 10.27]] : [[5.8, 7.15], [5.8, 7.03], [5.98, 7.3], [6.01, 7.46]]);
    /* the least on any of the three grounds, at rest and under the pointer: in dark, success on a card */
    expect([Math.min(...all(theme).map((r) => r.rest[1])), Math.min(...all(theme).map((r) => r.hover[1]))].map(round)).toEqual(theme === 'light' ? [9.5, 8.87] : [7.76, 7.03]);
  });
  it('under the pointer the fill steps away from the fill at rest: by how much, beside the accent\'s, in the four themes', () => {
    const span = (theme: ThemeName, i: 0 | 1) => { const v = all(theme).map((r) => r.step[i]); return [Math.min(...v), Math.max(...v)].map(round); };
    const THEMES = ['light', 'dark', 'light-hc', 'dark-hc'] as const;
    expect(THEMES.map((t) => span(t, 0))).toEqual([[1.09, 1.1], [1.04, 1.06], [1.13, 1.13], [1.01, 1.01]]);   /* the accent's */
    expect(THEMES.map((t) => span(t, 1))).toEqual([[1.06, 1.07], [1.1, 1.12], [1.07, 1.09], [1.12, 1.14]]);   /* the tone's */
  });
});
