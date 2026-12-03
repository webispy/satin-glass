// @vitest-environment node
/* Panel scroll areas inside rounded glass (#242). Each stops short of the corners it meets (the rim): a margin of
   --_rim on both inline sides and --_rim-b on each block side that meets a rounded corner. The values are fitted to
   the panel's own radius token so that the scroller's square corner lies inside the curve,
   (R − rim)² + (R − rim-b)² ≤ R², and the curve never cuts its scrollbar's thumb. The paddings give back what the rim takes, so at rest nothing moves. The
   modal panels (Drawer, Sheet, Dialog) also keep the bar's room (scrollbar-gutter: stable) and give it back from the
   end padding by the measured gutter (--_bar), never closer than a focus ring's reach to the content. CSS cannot take
   the square root of a length, so the values are constants per panel: this keeps them true to the radius tokens.
   The browser checks the rest by geometry (tests/e2e/v05.mjs, rtl.mjs): the scrollers' corners against the panels'
   curves, the text not rewrapping, the focus rings. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { radius } from '@satin-glass/tokens';

const sheet = (f: string) => readFileSync(join(import.meta.dirname, '../styles', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rulesOf = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));
const rules = [...rulesOf(sheet('overlays.css')), ...rulesOf(sheet('selection.css')), ...rulesOf(sheet('foundation.css'))];
const rule = (selector: string) => {
  const r = rules.filter((x) => x.selector === selector);
  expect(r, selector).toHaveLength(1);
  return r[0].body;
};
const decl = (body: string, prop: string) => body.split(';').map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]).find(([n]) => n === prop)?.[1];
const px = (v: string) => { const m = /^(-?[\d.]+)px$/.exec(v.trim()); if (!m) throw new Error(`not a px length: ${v}`); return +m[1]; };

/* evaluates a px length written with var(), calc() and max(), given the custom properties */
function evaluate(expr: string, vars: Record<string, string>): number {
  let s = expr;
  for (let i = 0; i < 10 && /var\(/.test(s); i++) s = s.replace(/var\((--[\w-]+)(?:,\s*([^()]*))?\)/g, (_, n, fb) => vars[n] ?? fb ?? `<${n}?>`);
  if (/[<?]/.test(s)) throw new Error(`unresolved: ${s}`);
  const js = s.replace(/(-?[\d.]+)px/g, '$1').replace(/calc\(/g, '(').replace(/max\(/g, 'Math.max(');
  if (!/^[\d.\s()+\-*/,Mathmax]+$/.test(js)) throw new Error(`cannot evaluate: ${s}`);
  return Function(`return ${js}`)() as number;
}
/* the four sides of a shorthand (top right bottom left as logical block-start, inline-end, block-end, inline-start) */
const sides = (v: string) => {
  const parts: string[] = []; let depth = 0, cur = '';
  for (const ch of v.trim()) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ' ' && !depth) { if (cur) parts.push(cur); cur = ''; } else cur += ch; }
  if (cur) parts.push(cur);
  const [t, r = t, b = t, l = r] = parts;
  return { bs: t, ie: r, be: b, is: l };
};

const R = (token: string) => px(radius[token.replace(/^var\(--sg-radius-|\)$/g, '') as keyof typeof radius]);
/* a focus ring's reach outside its control: the width and offset the foundation declares */
const ring = () => { const root = rules.find((r) => decl(r.body, '--sg-focus-width'))!.body; return px(decl(root, '--sg-focus-width')!) + px(decl(root, '--sg-focus-offset')!); };

/* each panel, its scroller, the paddings it had before the rim (block-start, inline, block-end), and which block
   sides meet a rounded corner */
const PANELS = [
  { panel: '.sg-drawer', scroller: '.sg-drawer__body', pad: [4, 20, 20], top: false, modal: true },
  { panel: '.sg-sheet', scroller: '.sg-sheet__body', pad: [4, 16, 20], top: false, modal: true },
  { panel: '.sg-dialog', scroller: '.sg-dialog__scroll', pad: [24, 20, 18], top: true, modal: true },
  { panel: '.sg-menu', scroller: '.sg-menu > [data-sg-content]', pad: [6, 6, 6], top: true, modal: false },
  { panel: '.sg-listbox', scroller: '.sg-listbox > [data-sg-content]', pad: [6, 6, 6], top: true, modal: false },
] as const;

describe('the rim keeps a panel scroller inside its rounded clip (#242)', () => {
  for (const p of PANELS) {
    const pb = rule(p.panel), sb = rule(p.scroller);
    const vars: Record<string, string> = { '--_rim': decl(pb, '--_rim') ?? '', '--_rim-b': decl(pb, '--_rim-b') ?? '', ...(decl(pb, '--_nest') ? { '--_nest': decl(pb, '--_nest')! } : {}) };
    const r = R(decl(pb, '--_radius') ?? ''), i = evaluate(vars['--_rim'], vars), b = evaluate(vars['--_rim-b'], vars);
    it(`${p.panel}: the scroller's corner lies inside the ${r} px curve, with clearance`, () => {
      expect(r).toBeGreaterThan(0);
      /* radial clearance between the scroller's corner and the curve: positive, and more than rounding (0.2 px) */
      expect(r - Math.hypot(r - i, r - b)).toBeGreaterThan(0.2);
    });
    it(`${p.panel}: the margins are the rim on the sides that meet a corner, and the paddings give it back`, () => {
      const m = sides(decl(sb, 'margin') ?? ''), pd = sides(decl(sb, 'padding') ?? '');
      const at = (s: string, bar?: number) => evaluate(s, { ...vars, ...(bar === undefined ? {} : { '--_bar': `${bar}px` }) });
      expect([at(m.bs), at(m.ie), at(m.be), at(m.is)]).toEqual([p.top ? b : 0, i, b, i]);
      /* at rest (no gutter): margin + padding is the padding it had */
      const end = decl(sb, 'padding-inline-end') ?? pd.ie;
      expect([at(m.bs) + at(pd.bs), at(m.is) + at(pd.is), at(m.ie) + at(end, 0), at(m.be) + at(pd.be)]).toEqual([p.pad[0], p.pad[1], p.pad[1], p.pad[2]]);
      if (p.modal) {
        /* a focus ring fits inside at the block end; a gutter is given back from the end padding, down to a ring's reach */
        expect(at(pd.be)).toBeGreaterThanOrEqual(ring());
        for (const bar of [0, 8, 11, 15, 17]) expect(i + bar + at(end, bar)).toBe(Math.max(p.pad[1], i + bar + ring()));
      } else {
        /* the rows stay --_nest in at the block ends: the rim takes all of it, so a row's scroll margin is 0 */
        expect(at(pd.bs)).toBe(0);
      }
    });
  }
  it('the modal panels keep the bar\'s room, the anchored lists do not', () => {
    for (const p of PANELS) expect(decl(rule(p.scroller), 'scrollbar-gutter'), p.scroller).toBe(p.modal ? 'stable' : undefined);
  });
  it('a bar drawn at the inline start takes its room from that side', () => {
    for (const p of PANELS.filter((x) => x.modal)) {
      const pb = rule(p.panel), vars = { '--_rim': decl(pb, '--_rim')!, '--_rim-b': decl(pb, '--_rim-b')!, '--_bar': '11px' };
      const q = sides(decl(rule(`${p.scroller}[data-sg-bar-start]`), 'padding-inline') ?? ''), s = q.bs, e = q.ie;
      expect(evaluate(s, vars)).toBe(evaluate(decl(rule(p.scroller), 'padding-inline-end')!, vars));
      expect(evaluate(e, vars)).toBe(evaluate(sides(decl(rule(p.scroller), 'padding')!).is, vars));
    }
  });
  it('a list capped to its least height still shows one 40 px row whole, forced colours\' 1 px borders and the rim taken', () => {
    for (const p of PANELS.filter((x) => !x.modal)) {
      const pb = rule(p.panel), vars = { '--_nest': decl(pb, '--_nest')!, '--_rim-b': decl(pb, '--_rim-b')! };
      expect(px(decl(pb, '--_min-room')!) - 2 * evaluate(vars['--_rim-b'], vars) - 2, p.panel).toBeGreaterThanOrEqual(40);
    }
  });
  it('an option reached by keys stops where the first one rests (its scroll margin is what of --_nest is inside the list)', () => {
    const lb = rule('.sg-listbox'), vars = { '--_nest': decl(lb, '--_nest')!, '--_rim-b': decl(lb, '--_rim-b')! };
    expect(evaluate(decl(rule('.sg-option'), 'scroll-margin')!, vars)).toBe(0);
  });
});
