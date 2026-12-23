/* A plain List's inset (#609 R-115): the rows' text sits --sg-list-inset in from the content around the list. The
   stylesheet only reads it (never declares it), so a value set on the list or on a card around it wins, and it is
   registered as an inherited length. The lined-up demo is measured in tests/e2e/spec/display.spec.mjs */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(import.meta.dirname, '../styles/layout.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
const decl = (body: string, prop: string) => body.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${prop}:`))?.slice(prop.length + 1).trim();

describe('List plain: the inset', () => {
  it('registered as an inherited length, 16 px unless set', () => {
    const at = css.match(/@property --sg-list-inset\s*\{([^}]*)\}/)?.[1] ?? '';
    expect([decl(at, 'syntax'), decl(at, 'inherits'), decl(at, 'initial-value')]).toEqual(['"<length>"', 'true', '16px']);
  });
  it('only a plain list takes it, off the 16 px its rows are padded by', () => {
    const readers = rules.filter((r) => decl(r.body, 'margin-inline')?.includes('--sg-list-inset'));
    expect(readers.map((r) => [r.selector, decl(r.body, 'margin-inline')])).toEqual([['.sg-list--plain', 'calc(var(--sg-list-inset, 16px) - 16px)']]);
  });
  it('no rule declares it, so the caller\'s value is the one read', () => {
    expect(rules.filter((r) => !r.selector.startsWith('@property') && decl(r.body, '--sg-list-inset') !== undefined)).toEqual([]);
  });
});
