/* A linked Tag (#547): its box is a 24 × 24 px target (design language §4), the pill inside it is still drawn 22 px
   high and centred (by ::before, 1 px in from the top and the bottom), the static tag stays 22 px, and the focus ring
   and the forced-colours edge go round the pill, not the box. The measured boxes are checked in the browser. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolve } from './hc';

const css = readFileSync(join(import.meta.dirname, '../styles/feedback.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' ').replace(/^@media[^{]*\{\s*/, ''), body: m[2] }));
const decl = (body: string, prop: string) => body.split(';').map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]).find(([name]) => name === prop)?.[1];
const rule = (selector: string) => rules.filter((r) => r.selector === selector).map((r) => r.body).join(';');
const forced = css.slice(css.lastIndexOf('@media (forced-colors: active)'));

describe('Tag: a linked tag\'s target', () => {
  it('keeps the static tag 22 px high', () => {
    expect(decl(rule('.sg-tag'), 'height')).toBe('22px');
  });
  it('gives a linked tag a 24 × 24 px box, outweighing the static height', () => {
    const body = rule('.sg-tag.sg-tag--link');
    expect([decl(body, 'height'), decl(body, 'min-height'), decl(body, 'min-width')]).toEqual(['24px', '24px', '24px']);
    expect([decl(body, 'background'), decl(body, 'box-shadow')]).toEqual(['none', 'none']);
  });
  it('draws the pill 22 px high, centred in the box, behind the content and letting the pointer through', () => {
    const body = rule('.sg-tag--link::before');
    expect([decl(body, 'position'), decl(body, 'inset'), decl(body, 'z-index'), decl(body, 'pointer-events'), decl(body, 'background')]).toEqual(['absolute', '1px 0', '-1', 'none', 'var(--_bg)']);
    expect(decl(rule('.sg-tag.sg-tag--link'), 'isolation')).toBe('isolate');
  });
  it('moves the outline variant\'s and high contrast\'s edge to the pill', () => {
    expect(decl(rule('.sg-tag--link.sg-tag--outline::before'), 'box-shadow')).toBe('inset 0 0 0 1px var(--sg-separator-strong)');
    for (const sel of ['.sg-tag', '.sg-tag--link::before']) expect([false, true].map((hc) => resolve(decl(rule(sel), 'box-shadow'), hc)), sel).toEqual(['none', 'inset 0 0 0 1px currentColor']);
  });
  it('draws the shared focus ring round the pill', () => {
    expect(decl(rule('.sg-tag.sg-tag--link:focus-visible'), 'outline')).toBe('none');
    const ring = rule('.sg-tag--link:focus-visible::before');
    expect([decl(ring, 'outline'), decl(ring, 'outline-offset')]).toEqual(['var(--sg-focus-outline, 2px solid var(--sg-focus-ring, Highlight))', 'var(--sg-focus-offset, 2px)']);
    /* in the table's own stylesheet (a category's file styles only what it draws: e2e css-split) */
    expect(rule('.sg-table--virtual tbody :is(td, th) > a.sg-tag--link')).toBe('');
    expect(rule('.sg-table [data-r] a.sg-tag--link:focus-visible')).toBe('');
    const data = readFileSync(join(import.meta.dirname, '../styles/table.css'), 'utf8');
    expect(data).toContain('.sg-table--virtual tbody :is(td, th) > a.sg-tag--link { overflow: visible; }');
    expect(data).toContain('.sg-table [data-r] a.sg-tag--link:focus-visible { outline: none; }');
  });
  it('shows the chevron at rest and underlines the label only on hover, keyboard focus and press', () => {
    expect(rules.some((r) => /sg-tag-study/.test(r.selector))).toBe(false);
    expect(decl(rule('.sg-tag > .sg-tag__chevron'), 'display')).toBeUndefined();
    expect([decl(rule('.sg-tag > .sg-tag__chevron, .sg-tag > .sg-tag__arrow'), 'width'), decl(rule('.sg-tag > .sg-tag__arrow'), 'width'), decl(rule('.sg-tag > .sg-tag__arrow'), 'stroke-width')]).toEqual(['12px', '14px', '2.2']);
    const label = rule('.sg-tag--link > .sg-tag__label');
    expect(decl(label, 'text-decoration-line')).toBeUndefined();
    expect(decl(label, 'text-decoration-thickness')).toBe('2px');
    expect(css).toMatch(/@media \(hover: hover\) \{ \.sg-tag--link:hover > \.sg-tag__label \{ text-decoration-line: underline; \} \}/);
    expect(decl(rule('.sg-tag--link:is(:focus-visible, :active) > .sg-tag__label'), 'text-decoration-line')).toBe('underline');
  });
  it('in forced colours, puts the edge on the pill and leaves the focus ring to show', () => {
    expect(forced).toMatch(/\.sg-tag\.sg-tag--link \{ outline: none; \}/);
    expect(forced).toMatch(/\.sg-tag--link:not\(:focus-visible\)::before \{ outline: 1px solid CanvasText; outline-offset: -1px; \}/);
  });
});
