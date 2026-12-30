// @vitest-environment node
/* Code areas inside rounded corners (#250), the rule the panels follow (#242, design-language.md §9): a scroller that
   a rounded box clips, or that is rounded itself, stops short of the corners it meets, so its square corners lie
   inside the curve, (R − i)² + (R − b)² ≤ R², and the curve neither cuts its scrollbar's thumb (CodeBlock: the
   figure clips its code area, which took 5 px of a classic thumb's middle at each end) nor lets it be drawn square
   past it (a Prose `pre`: its own radius does not clip its own scrollbars). The rims are constants beside the radius
   token, as the panels' are; what they take, the paddings give back, so the code stays where it was. The browser side
   (the corners against the curve, the code's place, the figure's height) is measured in tests/e2e/spec/code.spec.mjs. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolve } from './hc';
import { radius } from '@satin-glass/tokens';

const sheet = (f: string) => readFileSync(join(import.meta.dirname, '../styles', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rulesOf = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));
const data = rulesOf(['charts', 'graphs', 'table', 'code', 'conversation'].map((f) => sheet(`${f}.css`)).join('\n')), foundation = rulesOf(sheet('foundation.css'));
const rule = (rules: typeof data, selector: string) => rules.filter((r) => r.selector === selector).map((r) => r.body).join(';');
const decl = (body: string, prop: string) => body.split(';').map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]).filter(([n]) => n === prop).at(-1)?.[1];
const px = (v: string) => { const m = /^(-?[\d.]+)px$/.exec(v.trim()); if (!m) throw new Error(`not a px length: ${v}`); return +m[1]; };
function evaluate(expr: string, vars: Record<string, string>): number {
  let s = expr;
  for (let i = 0; i < 10 && /var\(/.test(s); i++) s = s.replace(/var\((--[\w-]+)(?:,\s*([^()]*))?\)/g, (_, n, fb) => vars[n] ?? fb ?? `<${n}?>`);
  if (/[<?]/.test(s)) throw new Error(`unresolved: ${s}`);
  const js = s.replace(/(-?[\d.]+)px/g, '$1').replace(/calc\(/g, '(').replace(/max\(/g, 'Math.max(');
  if (!/^[\d.\s()+\-*/,Mathmax]+$/.test(js)) throw new Error(`cannot evaluate: ${s}`);
  return Function(`return ${js}`)() as number;
}
const sides = (v: string) => {
  const parts: string[] = []; let depth = 0, cur = '';
  for (const ch of v.trim()) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ' ' && !depth) { if (cur) parts.push(cur); cur = ''; } else cur += ch; }
  if (cur) parts.push(cur);
  const [t, r = t, b = t, l = r] = parts;
  return { bs: t, ie: r, be: b, is: l };
};
const inside = (R: number, i: number, b: number) => (R - i) ** 2 + (R - b) ** 2 <= R * R;

describe('CodeBlock: the code area stops short of the figure\'s rounded corners', () => {
  const block = rule(data, '.sg-codeblock');
  const R = px(radius[decl(block, '--_radius')!.replace(/^var\(--sg-radius-|\)$/g, '') as keyof typeof radius]);
  const v: Record<string, string> = { '--_rim': decl(block, '--_rim')!, '--_rim-b': decl(block, '--_rim-b')! };
  const i = px(v['--_rim']), b = px(v['--_rim-b']);
  const scroll = rule(data, '.sg-codeblock__scroll'), head = rule(data, '.sg-codeblock--head .sg-codeblock__scroll');
  it('its square corners lie inside the curve of the radius token', () => {
    expect([R, i, b]).toEqual([16, 4, 6]);
    expect(inside(R, i, b)).toBe(true);
  });
  it('the rim is its margin, the paddings give it back (12 16 14, as before); with a head, its top meets the head', () => {
    const m = sides(decl(scroll, 'margin')!), p = sides(decl(scroll, 'padding')!);
    expect([m.bs, m.ie, m.be, m.is].map((x) => evaluate(x, v))).toEqual([b, i, b, i]);
    expect([evaluate(m.bs, v) + evaluate(p.bs, v), evaluate(m.ie, v) + evaluate(p.ie, v), evaluate(m.be, v) + evaluate(p.be, v)]).toEqual([12, 16, 14]);
    expect([decl(head, 'margin-block-start'), decl(head, 'padding-block-start')]).toEqual(['0', '12px']);
  });
  it('the head\'s line is the label\'s, spanning the figure, one pixel under the head as before (in every theme)', () => {
    const label = rule(data, '.sg-codeblock--head > .sg-codeblock__label');
    expect(decl(label, 'box-sizing')).toBe('content-box');
    expect([false, true].map((hc) => resolve(decl(label, 'border-bottom'), hc))).toEqual(['1px solid var(--sg-separator)', '1px solid var(--sg-separator-strong)']);
    expect(decl(rule(data, '.sg-codeblock--head > .sg-codeblock__label'), 'border-bottom-color')).toBe('CanvasText');   /* forced colours, last */
    expect(data.filter((r) => r.selector.includes('sg-codeblock__scroll') && /border-top/.test(r.body))).toEqual([]);
  });
  it('maxHeight is the code area\'s with its rims and the head\'s line: the figure is as tall as before', () => {
    expect(decl(scroll, 'box-sizing')).toBe('border-box');   /* the cap holds its padding outside a .sg-root too */
    const at = (body: string) => evaluate(decl(body, 'max-height')!, { ...v, '--_max-h': '260px' });
    expect([at(scroll), at(head)]).toEqual([260 - 2 * b, 260 - b - 1]);
  });
  it('beside the buttons (no head), the rim is the buttons\' margin, so the code stays as far from them', () => {
    expect(decl(rule(data, '.sg-codeblock:not(.sg-codeblock--head) > .sg-codeblock__actions'), 'margin-inline-start')).toBe('var(--_rim)');
  });
  it('the focus ring follows the corners, inside them by the rim', () => {
    expect(decl(scroll, 'border-radius')).toBe('calc(var(--_radius) - var(--_rim))');
  });
});

describe('Prose pre: its scrollbars stay inside its own rounded corners', () => {
  const pre = foundation.find((r) => r.selector.startsWith(':where(.sg-prose) :where(.sg-prose pre:not(') && decl(r.body, 'white-space') === 'pre')!.body;
  const R = px(radius[decl(pre, 'border-radius')!.replace(/^var\(--sg-radius-|\)$/g, '') as keyof typeof radius]);
  it('a transparent border is the rim: inside the curve, and the padding gives it back (12 16 14)', () => {
    const w = sides(decl(pre, 'border-width')!), p = sides(decl(pre, 'padding')!);
    expect(decl(pre, 'border')).toBe('solid transparent');
    const [b, i] = [px(w.bs), px(w.ie)];
    expect([px(w.be), px(w.is)]).toEqual([b, i]);
    expect(inside(R, i, b)).toBe(true);
    expect([px(p.bs) + b, px(p.ie) + i, px(p.be) + b]).toEqual([12, 16, 14]);
  });
  it('the hairline is an outline 1 px in (an inset shadow is drawn inside the border)', () => {
    expect([decl(pre, 'outline'), decl(pre, 'outline-offset'), decl(pre, 'box-shadow')]).toEqual(['1px solid var(--_pr-rule)', '-1px', undefined]);
  });
  it('in forced colours, the rim stays, in the page\'s colour', () => {
    const forced = sheet('foundation.css').slice(sheet('foundation.css').lastIndexOf('@media (forced-colors: active) {\n  :where(.sg-prose) :where(.sg-prose pre'));
    const r = rulesOf(forced).find((x) => decl(x.body, 'border-color'));
    expect(r?.selector.startsWith(':where(.sg-prose) :where(.sg-prose pre:not(')).toBe(true);
    expect(r?.selector.includes('kbd')).toBe(false);
    expect(decl(r!.body, 'border-color')).toBe('Canvas');
  });
});
