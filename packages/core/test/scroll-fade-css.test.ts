/* ScrollFade's height and solid part (#201). --sg-scroll-fade-size (28 px unless set) is the height from the edge
   of the scrolling area, so a bottom fade can reach past a floating bar; --sg-scroll-fade-solid (0 unless set) keeps
   the page background solid from the edge that far. The stylesheets only read them (never declare them), so a value
   set on the fade or on an element around it wins, and both are registered as inherited lengths. The fade takes no
   room: its negative margin is its own height, read once and clamped at zero, so a negative length cannot turn the
   margin into a gap. The measured box against a floating tab bar and the gradient's stops are checked in the
   browser in tests/e2e/spec/parts.spec.mjs. */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(import.meta.dirname, '../styles/navigation.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
const rule = (selector: string) => rules.find((r) => r.selector === selector)?.body ?? '';
/* a declaration's value by its property name (the name up to the first colon, spaces around it allowed) */
const decl = (body: string, prop: string) => body.split(';')
  .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()])
  .find(([name]) => name === prop)?.[1];

const registration = (name: string) => {
  const at = css.match(new RegExp(`@property ${name}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  return [decl(at, 'syntax'), decl(at, 'inherits'), decl(at, 'initial-value')];
};
/* rules in any Core stylesheet that declare a property (the @property registrations aside) */
const declaring = (prop: string) => {
  const dir = join(import.meta.dirname, '../styles');
  return readdirSync(dir).filter((f) => f.endsWith('.css')).flatMap((file) => {
    const sheet = readFileSync(join(dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    return [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((m) => !m[1].trim().startsWith('@property') && decl(m[2], prop) !== undefined)
      .map((m) => `${file}: ${m[1].trim()}`);
  });
};

describe('ScrollFade: the size', () => {
  it('registered as an inherited length, 28 px unless set', () => {
    expect(registration('--sg-scroll-fade-size')).toEqual(['"<length>"', 'true', '28px']);
  });
  it('the fade is that tall, never less than nothing, and takes no room at either edge', () => {
    const fade = rule('.sg-scroll-fade'), top = rule('.sg-scroll-fade--top'), bottom = rule('.sg-scroll-fade--bottom');
    expect(decl(fade, '--_size')).toBe('max(0px, var(--sg-scroll-fade-size, 28px))');
    expect(decl(fade, 'height')).toBe('var(--_size)');
    expect([decl(top, 'top'), decl(top, 'margin-bottom')]).toEqual(['0', 'calc(-1 * var(--_size))']);
    expect([decl(bottom, 'bottom'), decl(bottom, 'margin-top')]).toEqual(['0', 'calc(-1 * var(--_size))']);
  });
  it('no rule in any stylesheet declares it, so the caller\'s value (on the fade or around it) is the one read', () => {
    expect(declaring('--sg-scroll-fade-size')).toEqual([]);
  });
});

/* the solid part: the page background from the edge that far, then the fade to clear; none unless set (the gradient
   as it was), never more than the fade */
describe('ScrollFade: the solid part', () => {
  it('registered as an inherited length, 0 unless set', () => {
    expect(registration('--sg-scroll-fade-solid')).toEqual(['"<length>"', 'true', '0px']);
  });
  it('read once, between 0 and the size, as where the background stops being solid', () => {
    const fade = rule('.sg-scroll-fade');
    expect(decl(fade, '--_solid')).toBe('clamp(0px, var(--sg-scroll-fade-solid, 0px), var(--_size))');
    expect(decl(fade, 'background')?.replace(/\s+/g, ' ')).toBe('linear-gradient(var(--_dir, 180deg), '
      + 'var(--sg-bg) var(--_solid), color-mix(in srgb, var(--sg-bg) 0%, transparent))');
  });
  it('no rule in any stylesheet declares it', () => {
    expect(declaring('--sg-scroll-fade-solid')).toEqual([]);
  });
});
