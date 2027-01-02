// @vitest-environment node
/* The tint of what is chosen or can be pressed (#608, R-095; foundation.css): a tinted button, a chosen chip. It is
   mixed in the stylesheet, so the build's contrast pairs, which read plain colours, do not see it: here, how strong it
   is, that its text stays readable, and who uses it. That it follows an app's own accent is checked in a browser
   (tests/e2e/spec/settings.spec.mjs). */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { themes } from '@satin-glass/tokens';
import { parse, mix, over, contrast, type Rgba } from './colour';

const DIR = join(import.meta.dirname, '../styles');
const css = Object.fromEntries(readdirSync(DIR).filter((f) => f.endsWith('.css')).map((f) => [f, readFileSync(join(DIR, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')]));
/* color-mix(in srgb, soft, text p%): premultiplied, as the browser mixes a translucent colour with an opaque one */
const tint = (soft: Rgba, text: Rgba, p: number): Rgba => {
  const a = soft[3] * (1 - p) + p;
  return [...[0, 1, 2].map((i) => (soft[i] * soft[3] * (1 - p) + text[i] * p) / a), a] as Rgba;
};
const users = (name: string) => Object.values(css).flatMap((s) => [...s.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[2].includes(`var(--${name})`)).map((m) => m[1].trim())).join('\n');

describe('the accent tint', () => {
  it('takes its share of the accent\'s text colour from the theme: 6 % in light, 10 % in dark', () => {
    expect([...css['foundation.css'].matchAll(/--_sg-tint: ([^;]+);/g)].map((m) => m[1])).toEqual(['var(--_light, 6%)var(--_dark, 10%)']);
  });
  it.each([['light', 0.06, 0.18], ['dark', 0.1, 0.28]] as const)('%s: its text is over 4.5:1 on a card, a page and a grouped page, at rest, under the pointer, in a field and in a neutral Banner', (theme, p, alpha) => {
    const t = themes[theme] as Record<string, string>, fill = tint(parse(t['accent-soft']), parse(t['accent-text']), p), ink = parse(t['accent-on-soft']);
    expect(fill[3]).toBeCloseTo(alpha, 2);
    for (const ground of ['surface', 'bg', 'bg-grouped']) {
      const page = parse(t[ground]), field = over(parse(t['groove-soft']), page), banner = over(parse(t.fill), page), hover = mix(fill, 0.92, parse(t.accent));
      for (const [state, f, under] of [['at rest', fill, page], ['under the pointer', hover, page], ['under the pointer in a neutral Banner', hover, banner], ['a chip in a field', fill, field]] as const)
        expect(contrast(ink, over(f, under)), `${ground}, ${state}`).toBeGreaterThan(4.5);
    }
    /* an attached sidebar's current item: its subtitle and count */
    expect(contrast(parse(t['label-secondary']), over(fill, parse(t.surface)))).toBeGreaterThan(4.5);
    /* a chosen transition graph node's count of unexpected self-transitions, in the danger colour */
    expect(contrast(parse(t['danger-on-soft']), over(fill, parse(t.surface)))).toBeGreaterThan(4.5);
  });
  it('colours tinted buttons and chosen things; halos, ranges and tags keep the soft tint', () => {
    const firm = users('_accent-tint'), soft = users('sg-accent-soft');
    for (const s of ['.sg-button--tinted', '.sg-chip[aria-pressed="true"]', '.sg-combobox__chip {', '.sg-combobox__count', '.sg-sidebar__item[aria-current="page"]', '.sg-logview__hit--active', '.sg-transitiongraph__node[aria-pressed="true"]'].map((x) => x.replace(' {', ''))) expect(firm).toContain(s);
    for (const s of ['.sg-field__control:focus-within', '.sg-calendar__seg', '.sg-tag[data-tone="accent"]']) { expect(soft).toContain(s); expect(firm).not.toContain(s); }
  });
  it('is set on every part that uses it: a var() in it resolves where it is declared', () => {
    const set = css['foundation.css'].match(/:where\(([^()]*)\) \{\s*--_accent-tint:/)![1].split(', ');
    for (const s of users('_accent-tint').split('\n')) expect(set.some((c) => s.includes(c)), s).toBe(true);
    expect(set).toHaveLength(6);
  });
});
