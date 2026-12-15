/* The icon sizes of Tag and of a list row's leading box (#131): --sg-tag-icon-size (12 px unless set) and
   --sg-list-leading-icon-size (18 px). The stylesheets only read them (no rule declares them), so a value set on the
   element or on a container wins, and they are registered as inherited lengths. The slots size an svg that is their
   child, or the one svg in a span that is; a span holding several svgs (a composed icon) keeps its own sizes. The
   selectors are pinned as written: each weighs (0,1,1) (:where() adds nothing), as the descendant rules they
   replace did, so an app's override of those still wins. The measured
   sizes (default and set, wrapped and composed icons, the leading box and the separator) are checked in the browser
   in tests/e2e/spec/edge.spec.mjs. */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const load = (file: string) => {
  const css = readFileSync(join(import.meta.dirname, '../styles', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return { css, rules: [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] })) };
};
const feedback = load('feedback.css'), layout = load('layout.css');
/* a declaration's value by its property name (the name up to the first colon, spaces around it allowed) */
const decl = (body: string, prop: string) => body.split(';').map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]).find(([name]) => name === prop)?.[1];
const rule = (sheet: { rules: { selector: string; body: string }[] }, selector: string) => sheet.rules.filter((r) => r.selector === selector).map((r) => r.body).join(';');
const registration = (css: string, name: string) => {
  const at = css.match(new RegExp(`@property ${name}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  return [decl(at, 'syntax'), decl(at, 'inherits'), decl(at, 'initial-value')];
};
const svgRules = (sheet: { rules: { selector: string }[] }, scope: string) => sheet.rules.filter((r) => r.selector.includes(scope) && /\bsvg\b/.test(r.selector)).map((r) => r.selector);

describe('Tag: the icon size', () => {
  it('registered as an inherited length, 12 px unless set', () => {
    expect(registration(feedback.css, '--sg-tag-icon-size')).toEqual(['"<length>"', 'true', '12px']);
    expect(decl(rule(feedback, '.sg-tag'), '--_tag-icon')).toBe('var(--sg-tag-icon-size, 12px)');
  });
  it('sizes an svg child and the one svg in a span, not every svg inside; an svg in the text stays 12 px', () => {
    expect(svgRules(feedback, '.sg-tag')).toEqual([
      '.sg-tag > svg, .sg-tag > :where(span:not(.sg-tag__label)) > svg:where(:only-of-type)',
      '.sg-tag > :where(.sg-tag__label) svg',
      /* a linked tag's icon, in the span that hides it from screen readers (#547) */
      '.sg-tag__icon > :where(span) > svg:where(:only-of-type)',
    ]);
    const icon = rule(feedback, '.sg-tag > svg, .sg-tag > :where(span:not(.sg-tag__label)) > svg:where(:only-of-type)');
    expect([decl(icon, 'width'), decl(icon, 'height'), decl(icon, 'flex')]).toEqual(['var(--_tag-icon)', 'var(--_tag-icon)', 'none']);
    const text = rule(feedback, '.sg-tag > :where(.sg-tag__label) svg');
    expect([decl(text, 'width'), decl(text, 'height')]).toEqual(['12px', '12px']);
  });
});

describe('List: the leading icon size', () => {
  it('registered as an inherited length, 18 px unless set', () => {
    expect(registration(layout.css, '--sg-list-leading-icon-size')).toEqual(['"<length>"', 'true', '18px']);
  });
  it('the box is 30 px or the icon, whichever is larger, and sizes an svg child and the one svg in a span', () => {
    const box = rule(layout, '.sg-list-item__leading');
    expect(decl(box, '--_lead-icon')).toBe('var(--sg-list-leading-icon-size, 18px)');
    expect([decl(box, 'width'), decl(box, 'height')]).toEqual(['max(30px, var(--_lead-icon))', 'max(30px, var(--_lead-icon))']);
    expect(svgRules(layout, '.sg-list-item__leading')).toEqual(['.sg-list-item__leading > svg, .sg-list-item__leading > :where(span) > svg:where(:only-of-type)']);
    const icon = rule(layout, '.sg-list-item__leading > svg, .sg-list-item__leading > :where(span) > svg:where(:only-of-type)');
    expect([decl(icon, 'width'), decl(icon, 'height')]).toEqual(['var(--_lead-icon)', 'var(--_lead-icon)']);
  });
  it('the separator starts at the text: the row reads the same size (58 px at the default)', () => {
    expect(decl(rule(layout, '.sg-list-row[data-has-leading="true"]'), '--_inset')).toBe('calc(28px + max(30px, var(--sg-list-leading-icon-size, 18px)))');
  });
});

describe('the icon sizes are only read', () => {
  it('no rule in any stylesheet declares them, so the caller\'s value (on the element or around it) is the one read', () => {
    const sheets = readdirSync(join(import.meta.dirname, '../styles')).filter((f) => f.endsWith('.css')).map(load);
    expect(sheets.length).toBeGreaterThan(5);
    for (const name of ['--sg-tag-icon-size', '--sg-list-leading-icon-size'])
      expect(sheets.flatMap((s) => s.rules).filter((r) => !r.selector.startsWith('@property') && decl(r.body, name) !== undefined).map((r) => r.selector)).toEqual([]);
  });
});
