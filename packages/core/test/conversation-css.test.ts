/* The conversation components' small rules from the second audit (#302): what the browser shows of them (the chevron's
   centre, the two fades in turn, the bubble's type) is measured in tests/e2e/spec/attachment.spec.mjs,
   spec/composer-dock.spec.mjs and spec/message.spec.mjs; here, that the rules say so. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(import.meta.dirname, '../styles/data.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));
const rule = (selector: string) => rules.filter((r) => r.selector === selector).map((r) => r.body).join(';');
const decl = (body: string, prop: string) => body.split(';').map((d) => d.trim().replace(/\s+/g, ' ')).filter((d) => d.startsWith(`${prop}:`)).at(-1)?.slice(prop.length + 1).trim();
/* evaluates a px length written with var(), calc(), max(), min() and clamp(), given the custom properties and 100% */
const px = (expr: string, vars: Record<string, number>, pct = 0) => Function(`return ${expr.replace(/var\((--[\w-]+)(?:, ([\d.]+))?\)/g, (_, n, fb) => String(vars[n] ?? fb)).replace(/100%/g, String(pct)).replace(/(-?[\d.]+)px/g, '$1').replace(/calc\(/g, '(').replace(/clamp\(/g, 'clampf(').replace(/max\(/g, 'Math.max(').replace(/min\(/g, 'Math.min(')}`.replace('return ', 'const clampf = (a, b, c) => Math.min(Math.max(a, b), c); return '))() as number;

describe('conversation components (#302)', () => {
  it("a chat bubble's text is callout, as the type table says", () => {
    const b = rule('.sg-message__bubble');
    expect([decl(b, 'font-size'), decl(b, 'line-height')]).toEqual(['var(--sg-text-callout-size)', 'var(--sg-text-callout-line)']);
  });
  it("the attachment chevron's centre is an action glyph's, for small controls of 32, 48 and 56 px; its end margin goes on a narrow card and before actions", () => {
    const c = rule('.sg-attachment__chevron');
    for (const ctrl of [32, 48, 56]) {
      /* a card of 280: the main part's content is 280 less 8 at the start and 8 at the end; --_stack with no actions */
      const vars = { '--_row': 52, '--_nest': 8, '--sg-size-control-sm': ctrl, '--_stack': 8 + 36 + 10 + 96 + 8, '--_actions': 0 };
      const top = (vars['--_nest'] - 1) + px(decl(c, 'margin-block-start')!, vars) + 8;   /* the main part's top padding, then half the 16 px glyph */
      const end = 8 + px(decl(c, 'margin-inline-end')!, vars, 280 - 16) + 8;   /* the main part's 8 px end padding, then half the glyph */
      const glyph = { end: 6 + ctrl / 2, top: Math.max(4, (52 - ctrl) / 2) + ctrl / 2 };   /* .sg-attachment__actions' margins */
      expect([end, top]).toEqual([glyph.end, glyph.top]);
      expect(px(decl(c, 'margin-inline-end')!, vars, 140 - 16)).toBe(0);   /* narrow: stacked */
      expect(px(decl(c, 'margin-inline-end')!, { ...vars, '--_actions': 1 }, 280 - 16)).toBe(0);   /* actions after it */
    }
  });
  it("the composer's limit fill: the accent text colour in high contrast, by the nearest theme boundary or the system's setting; forced colours still Highlight", () => {
    expect(decl(rules.find((r) => r.selector === '.sg-composer__limit-fill')!.body, 'background')).toBe('var(--_composer-limit, var(--sg-accent))');
    expect(decl(rule(':where(:root, [data-sg-theme])'), '--_composer-limit')).toBe('var(--sg-accent)');
    expect(decl(rule(':where([data-sg-theme$="-hc"])'), '--_composer-limit')).toBe('var(--sg-accent-text)');
    expect(decl(rule(':where(:root:not([data-sg-theme]))'), '--_composer-limit')).toBe('var(--sg-accent-text)');
    expect(css).toMatch(/@media \(forced-colors: active\)[\s\S]*\.sg-composer__limit-fill \{ forced-color-adjust: none; background: Highlight; \}/);
  });
  it("the composer's reason balances its lines", () => {
    expect(decl(rule('.sg-composer__reason'), 'text-wrap')).toBe('balance');
  });
  it('in a dock with content above the card, Jump to latest fades in once that content has faded out, and it comes back once the button has gone', () => {
    const dock = rules.find((r) => r.selector.endsWith(':has(> .sg-composer-dock__float > .sg-composer-dock__above)') && r.selector.includes(':not([data-sg-above-held]'));
    expect(decl(dock!.body, '--_sg-ml-jump-in')).toBe('sg-ml-jump-in var(--sg-duration-fast) ease-out var(--sg-duration-fast) backwards, sg-ml-jump-wait var(--sg-duration-fast) step-end');
    expect(decl(rule('.sg-messagelist__jump-button.sg-button'), 'animation')).toBe('var(--_sg-ml-jump-in, sg-fade-in-plain var(--sg-duration-fast) ease-out backwards)');
    expect(css).toMatch(/@keyframes sg-ml-jump-in \{ from \{ opacity: 0; \} \}/);   /* its own name: a change of place starts the entrance again */
    expect(css).toMatch(/@keyframes sg-ml-jump-wait \{ from, to \{ visibility: hidden; \} \}/);   /* hidden while it waits: not pressed, not a Tab stop */
    /* Jump reached from the content above by the keyboard (the dock marks it) holds that content while it has the focus */
    for (const x of ['[data-sg-above-held]', ':has(.sg-messagelist__jump-button[data-sg-kept])']) expect(dock!.selector).toContain(x);
    /* an alert kept (keepAbove, #375) holds it too, unless a press on Jump to latest began in its place */
    expect(dock!.selector).toContain('[data-sg-above-kept]:not([data-sg-above-yield])');
    expect(decl(rule('.sg-composer-dock__above'), 'transition')).toBe('opacity var(--sg-duration-fast) ease var(--sg-duration-fast), visibility 0s var(--sg-duration-fast)');
  });
});
