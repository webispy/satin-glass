/* CardHeader's row (#548): the actions wrap onto a row of their own, under the title at the start, when the title's
   column would be narrower than its least width, instead of squeezing the title to a letter a line. These are the
   declarations only; the measured layout (wrapped in a narrow card, unchanged in a wide one) belongs in a browser
   suite (tests/e2e/spec/parts.spec.mjs checks the dashboard's header unwrapped at 1280 and 390 px). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(import.meta.dirname, '../styles/layout.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
/* every declaration of a property across the rules with this exact selector, the last one winning */
const decl = (selector: string, prop: string) => rules.filter((r) => r.selector === selector)
  .flatMap((r) => r.body.split(';').map((d) => d.trim()).filter((d) => d.startsWith(`${prop}:`)).map((d) => d.slice(prop.length + 1).trim())).at(-1);

describe('CardHeader: the actions wrap under a title that would be squeezed', () => {
  it('the row wraps, with the same 12 px gap between rows as beside the title', () => {
    expect(decl('.sg-card__header', 'display')).toBe('flex');
    expect(decl('.sg-card__header', 'flex-wrap')).toBe('wrap');
    expect(decl('.sg-card__header', 'gap')).toBe('12px');
  });
  it('the heading claims 112 px (or the whole row, if narrower) before it grows, so the actions wrap below that', () => {
    expect(decl('.sg-card__heading', 'flex')).toBe('1 1 min(100%, 112px)');
    expect(decl('.sg-card__heading', 'min-width')).toBe('0');
  });
  it('the actions keep their width, start their row (no auto margin) and are never wider than the row', () => {
    expect(decl('.sg-card__actions', 'flex')).toBe('none');
    expect(decl('.sg-card__actions', 'max-width')).toBe('100%');
    expect(decl('.sg-card__actions', 'margin')).toBe('-4px 0');
    expect(decl('.sg-card__actions', 'margin-inline-start')).toBeUndefined();
    expect(decl('.sg-card__header', 'justify-content')).toBeUndefined();
  });
});
