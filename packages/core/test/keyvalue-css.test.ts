/* KeyValueList's inset (#195): the rows' text sits --sg-kv-inset inside the list's sides. The stylesheet only reads
   it (never declares it on a list), so a value set on the list or on a panel around it wins, and it is registered as
   an inherited length, so a bare 0 works in the hairline's calc(). The measured layout (a plain list lined up with a
   card's heading, the 288 px content-box threshold) is checked in the browser in tests/e2e/spec/keyvalue.spec.mjs. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(import.meta.dirname, '../styles/data.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
const rule = (selector: string) => rules.find((r) => r.selector === selector)?.body ?? '';
const decl = (body: string, prop: string) => body.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${prop}:`))?.slice(prop.length + 1).trim();

describe('KeyValueList: the inset', () => {
  it('registered as an inherited length, 16 px unless set', () => {
    const at = css.match(/@property --sg-kv-inset\s*\{([^}]*)\}/)?.[1] ?? '';
    expect([decl(at, 'syntax'), decl(at, 'inherits'), decl(at, 'initial-value')]).toEqual(['"<length>"', 'true', '16px']);
  });
  it('the list pads its sides with it and the hairlines reach the list\'s end edge by it', () => {
    const list = rule('.sg-kv');
    expect(decl(list, '--_kv-inset')).toBe('var(--sg-kv-inset, 16px)');
    expect(decl(list, 'padding')).toBe('0 var(--_kv-inset)');
    expect(decl(rule('.sg-kv__row + .sg-kv__row::before'), 'inset-inline')).toBe('0 calc(-1 * var(--_kv-inset))');
  });
  it('no rule declares it, so the caller\'s value (on the list or around it) is the one read', () => {
    expect(rules.filter((r) => !r.selector.startsWith('@property') && decl(r.body, '--sg-kv-inset') !== undefined).map((r) => r.selector)).toEqual([]);
  });
});
