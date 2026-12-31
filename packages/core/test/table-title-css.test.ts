/* DataTable's column titles (#600): a title wraps between words only, and a word too long for its column ends in an
   ellipsis on its line, as a cell's text does. It used to break anywhere (overflow-wrap: anywhere), so "Customer" in
   an 88 px column read "Custome / r" and its one stray letter made the whole header a line taller. The ellipsis needs
   a block box: the title is a <span>, a flex item of the head (a column) or of the title's line (a row, beside the
   sort arrow), and it may shrink in both. What the title's own clip would cut is let out: a focus ring inside it, and
   a term's dotted underline. The measured titles are checked in the browser in tests/e2e/spec/data.spec.mjs
   ('column titles'). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/* the screen's rules; print's, at the end of the sheet, apart */
const [css, print = ''] = readFileSync(join(import.meta.dirname, '../styles/table.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split(/^@media print \{/m);
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));
/* a rule written once: two with one selector would leave which of them wins to their order */
const rule = (selector: string) => { const found = rules.filter((r) => r.selector === selector); expect(found.map((r) => r.selector)).toEqual([selector]); return found[0]?.body ?? ''; };
/* a property's value in a rule: the last written, the one that holds */
const decl = (body: string, prop: string) => body.split(';').map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]).filter(([name]) => name === prop).at(-1)?.[1];
/* the properties that decide where a title's line breaks and what happens to what does not fit */
const BREAKS = ['white-space', 'word-break', 'overflow-wrap', 'word-wrap', 'line-break', 'hyphens', 'overflow', 'overflow-x', 'overflow-y', 'text-overflow'];

describe('DataTable: a column title', () => {
  it('wraps between words, in Korean too, and is not broken inside a word that does not fit', () => {
    const title = rule('.sg-table__title');
    /* overflow-wrap is inherited: left unset, `anywhere` or `break-word` from a container would break such a word */
    expect([decl(title, 'white-space'), decl(title, 'word-break'), decl(title, 'overflow-wrap')]).toEqual(['normal', 'keep-all', 'normal']);
    expect([decl(title, 'word-wrap'), decl(title, 'hyphens')]).toEqual([undefined, undefined]);
  });
  it('ends a word too long for its column in an ellipsis', () => {
    const title = rule('.sg-table__title');
    expect([decl(title, 'overflow'), decl(title, 'text-overflow')]).toEqual(['hidden', 'ellipsis']);
  });
  it('may shrink to its column, in the head and on the line it shares with the sort arrow', () => {
    const title = rule('.sg-table__title'), head = rule('.sg-table__head'), line = rule('.sg-table__titleline');
    expect([decl(title, 'min-width'), decl(title, 'max-width')]).toEqual(['0', '100%']);
    expect([decl(head, 'display'), decl(head, 'min-width'), decl(head, 'max-width')]).toEqual(['inline-flex', '0', '100%']);
    expect([decl(line, 'display'), decl(line, 'min-width'), decl(line, 'max-width')]).toEqual(['inline-flex', '0', '100%']);
    /* the arrow keeps its size: the title is what gives way */
    expect(rules.filter((r) => r.selector === '.sg-table__sort').map((r) => decl(r.body, 'flex')).filter(Boolean)).toEqual(['none']);
  });
  it('does not cut the focus ring of a control inside it', () => {
    expect(decl(rule('.sg-table__title:has(:focus-visible)'), 'overflow')).toBe('visible');
  });
  it('gives a term 2 px below its line for the dotted underline, taken back so that nothing moves', () => {
    const term = rule('.sg-table__title--term');
    expect([decl(term, 'text-underline-offset'), decl(term, 'padding-bottom'), decl(term, 'margin-bottom')]).toEqual(['4px', '2px', '-2px']);
  });
  it('no other rule that names the title changes how it breaks or is cut', () => {
    /* every rule with the title in its selector (not the title's line, another part), but the two above */
    const others = rules.filter((r) => /\.sg-table__title(?![a-z])/.test(r.selector) && !['.sg-table__title', '.sg-table__title:has(:focus-visible)'].includes(r.selector));
    expect(others.map((r) => r.selector)).toContain('.sg-table__title--term');
    expect(others.flatMap((r) => BREAKS.filter((p) => decl(r.body, p) !== undefined).map((p) => `${r.selector} { ${p} }`))).toEqual([]);
  });
  it('on paper is whole: nothing to point at says what an ellipsis hides (R-492)', () => {
    expect(print).toMatch(/\.sg-table__title \{ overflow-wrap: break-word; overflow: visible; \}/);
  });
});
