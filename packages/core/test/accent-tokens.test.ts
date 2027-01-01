// @vitest-environment node
/* accentTokens (#890): the accent family worked out from one brand colour. What is painted is worked out here with the
   stylesheets' own mixes (colour.ts), apart from the function's approximations. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { accentTokens, themes, type ThemeName } from '@satin-glass/tokens';
import { ACCENT_GROUNDS } from '../../tokens/src/accent';
import { contrast, mix, over, parse, type Rgba } from './colour';

const NAMES = Object.keys(themes) as ThemeName[];
/* a value as the theme draws it: the branch whose flags are set */
const pick = (value: string, theme: ThemeName) => {
  const rail = /^var\(--_hc\) var\(--_light\) (#[\da-f]{6})$/.exec(value);   /* dark high contrast's alone */
  if (rail) return theme === 'dark-hc' ? rail[1] : '';
  const m = /^var\(--_hc, var\(--_light, (.+?)\)var\(--_dark, (.+?)\)\)var\(--_std, var\(--_light, (.+?)\)var\(--_dark, (.+?)\)\)$/.exec(value);
  if (!m) throw new Error(`not the four themes' value: ${value}`);
  return m[1 + ['light', 'dark', 'light-hc', 'dark-hc'].indexOf(theme)];
};
const drawn = (brand: string, theme: ThemeName) => Object.fromEntries(Object.entries(accentTokens(brand)).map(([k, v]) => [k, pick(v, theme)]));
/* hues round the wheel at pale, middle and deep lightness, greys, black and white, and a few real ones */
const BRANDS = ['#555ff1', '#0a7a5c', '#03c75a', '#3617ce', '#fee500', '#ff6a00', '#00a3e0', '#e4002b', '#002060', '#7f7f7f', '#767676', '#777777', '#8070d3', '#111111', '#000000', '#ffffff', '#fafafa',
  ...['ff', '99', '55'].flatMap((v) => [`#${v}0000`, `#${v}${v}00`, `#00${v}00`, `#00${v}${v}`, `#0000${v}`, `#${v}00${v}`]), '#ffc0cb', '#c0ffee', '#d0d0ff'];
const tint = (soft: Rgba, text: Rgba, p: number): Rgba => {
  const a = soft[3] * (1 - p) + p;
  return [...[0, 1, 2].map((i) => (soft[i] * soft[3] * (1 - p) + text[i] * p) / a), a] as Rgba;
};

/* a highlighted row under the pointer (table.css) */
const highlighted = (th: Record<string, string>) => over(parse(th['info-soft']), mix(parse(th.surface), 0.965, parse(th.label)));

describe('accentTokens', () => {
  afterEach(() => vi.restoreAllMocks());

  it('works with the grounds the themes have', () => {
    for (const t of NAMES) {
      const th = themes[t] as Record<string, string>, line = (s: string) => over(parse(th[s]), parse(th.surface)).slice(0, 3).map(Math.round);
      const [card, bg, grouped, firm, row, ...lines] = ACCENT_GROUNDS[t] as string[], painted = (s: string, g: string) => over(parse(th[s]), parse(th[g])).slice(0, 3).map(Math.round);
      expect([card, bg, grouped]).toEqual([th.surface, th.bg, th['bg-grouped']]);
      expect(th['bg-elevated']).toBe(th.surface);
      if (!t.endsWith('hc')) expect(lines.map((l) => parse(l).slice(0, 3))).toEqual([line('danger-soft'), line('success-soft')]);
      expect(parse(firm).slice(0, 3)).toEqual(painted('fill-strong', t.startsWith('dark') ? 'surface' : 'bg-grouped'));
      expect(parse(row).slice(0, 3)).toEqual(highlighted(th).slice(0, 3).map(Math.round));
    }
  });

  it.each(BRANDS)('%s: text, ink, marks and the ring are readable where they are drawn, in the four themes', (brand) => {
    for (const t of NAMES) {
      const a = drawn(brand, t), th = themes[t] as Record<string, string>, hc = t.endsWith('hc'), dark = t.startsWith('dark'), text = hc ? 7 : 4.5;
      const c = (k: string) => parse(a[k]), pages = ['surface', 'bg', 'bg-grouped'].map((g) => parse(th[g]));
      const row = [0, 1, 2].map((i) => pages[0][i] * 0.91 + c('accent')[i] * 0.09).concat(1) as Rgba;   /* color-mix(in srgb): table.css */
      for (const face of ['accent', 'accent-hover', 'accent-pressed', 'accent-mark']) expect(contrast(c('on-accent'), c(face)), `${t} ink on ${face}`).toBeGreaterThanOrEqual(text);
      for (const g of pages) {
        for (const k of ['accent-text', 'link-text']) expect(contrast(c(k), g), `${t} ${k}`).toBeGreaterThanOrEqual(text);
        if (!hc) for (const under of [g, over(parse(th.groove), g)]) expect(contrast(c('accent-mark'), under), `${t} mark`).toBeGreaterThanOrEqual(3);
        /* a plain button hovered and pressed, a chosen tab */
        for (const s of ['fill-hover', 'fill-strong']) expect(contrast(c('accent-text'), over(parse(th[s]), g)), `${t} text on ${s}`).toBeGreaterThanOrEqual(text);
        if (!hc) expect(contrast(c('accent-text'), over(c('glass-selection'), g)), `${t} text of a chosen tab`).toBeGreaterThanOrEqual(text);
        /* a tinted button or chip (foundation.css, controls.css), at rest, hovered and in a field */
        const soft = c('accent-soft'), firm = hc ? soft : tint(soft, c('accent-text'), dark ? 0.1 : 0.06);
        /* a field at rest and hovered; with `grooves: 'flat'` it is the fills */
        const fields = Object.fromEntries(['groove-soft', 'groove-hover', 'fill', 'fill-hover'].map((s) => [`field ${s}`, over(firm, over(parse(th[s]), g))]));
        for (const [state, painted] of Object.entries({ soft: over(soft, g), rest: over(firm, g), hovered: over(mix(firm, 0.92, c('accent')), g), ...fields }))
          expect(contrast(c('accent-on-soft'), painted), `${t} on-soft, ${state}`).toBeGreaterThanOrEqual(text);
      }
      for (const g of [row, highlighted(th)]) expect(contrast(c('link-text'), g), `${t} link in a chosen or highlighted row`).toBeGreaterThanOrEqual(text);
      for (const g of [...pages, row, highlighted(th), over(parse(th['danger-soft']), pages[0]), over(parse(th['success-soft']), pages[0])]) expect(contrast(c('focus-ring'), g), `${t} ring`).toBeGreaterThanOrEqual(hc ? 4.5 : 3);
    }
  });

  it('keeps the brand on the faces under text, and as the mark where it is seen on the page', () => {
    for (const t of ['light', 'dark'] as const) for (const b of BRANDS) expect(drawn(b, t).accent).toBe(b);
    expect(drawn('#0a7a5c', 'light')['accent-mark']).toBe('#0a7a5c');
    expect(drawn('#fee500', 'light')['accent-mark']).not.toBe('#fee500');
    expect(drawn('#fee500', 'dark')['accent-mark']).toBe('#fee500');
    /* a navy tab line on black */
    for (const b of BRANDS) expect(contrast(parse(drawn(b, 'dark-hc')['accent-mark']), parse('#000000')), b).toBeGreaterThan(2.7);
    /* what fills a rail there, sunken or flat (fill-strong), on a card and on the page, and the light knob on it */
    const dark = themes['dark-hc'] as Record<string, string>;
    for (const b of BRANDS) {
      const fill = parse(drawn(b, 'dark-hc')['accent-on-rail']);
      for (const g of ['surface', 'bg-grouped']) for (const rail of ['groove', 'fill-strong']) expect(contrast(fill, over(parse(dark[rail]), parse(dark[g]))), `${b} on ${rail} over ${g}`).toBeGreaterThanOrEqual(3);
      expect(contrast(fill, parse('#f3f4f8')), `${b} under a knob`).toBeGreaterThanOrEqual(3);
      /* and as a mark on no rail (#918): on a card, the page and the strip of a busy table, and under a tick */
      for (const g of ['surface', 'bg']) expect(contrast(fill, parse(dark[g])), `${b} on ${g}`).toBeGreaterThanOrEqual(3);
      expect(contrast(fill, over(parse(drawn(b, 'dark-hc')['accent-soft']), parse(dark.surface))), `${b} on its tint`).toBeGreaterThanOrEqual(3);
      expect(contrast(fill, parse(drawn(b, 'dark-hc')['on-accent'])), `${b} under a tick`).toBeGreaterThanOrEqual(3);
    }
    /* hovered and pressed differ from the face and from each other, black and white too */
    for (const t of NAMES) for (const b of BRANDS) { const a = drawn(b, t); expect(new Set([a.accent, a['accent-hover'], a['accent-pressed']]).size, `${b} ${t}`).toBe(3); }
  });

  it('takes #rgb, capitals and spaces around; anything else warns and leaves the built-in accent', () => {
    expect(accentTokens(' #0A7 ')).toEqual(accentTokens('#00aa77'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const bad of ['green', 'rgb(0, 128, 0)', '#12345', '#0a7a5cff', 'var(--brand)', '', undefined as unknown as string]) expect(accentTokens(bad)).toEqual({});
    expect(warn).toHaveBeenCalledTimes(7);
  });

  it('gives every token of the family there is, and no other', () => {
    const family = Object.keys(themes.light).filter((k) => /accent|link-text|focus-ring|glass-selection/.test(k));
    expect(Object.keys(accentTokens('#0a7a5c')).sort()).toEqual([...family, 'accent-mark', 'accent-on-rail'].sort());
  });

  it('a rule that draws a mark falls back to the accent, for an app that sets only that', () => {
    for (const f of ['controls', 'selection', 'layout', 'navigation', 'table', 'charts', 'graphs', 'conversation', 'code', 'foundation'])
      expect(readFileSync(join(import.meta.dirname, `../styles/${f}.css`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').match(/var\(--sg-accent-mark(?!, var\(--sg-accent\)\))/g), f).toBeNull();
  });
});
