// @vitest-environment node
/* Panel scroll areas inside rounded glass (#242). Each stops short of the corners it meets (the rim): a margin of
   --_rim on both inline sides and --_rim-b on each block side that meets a rounded corner. The values are fitted to
   the panel's own radius token so that the scroller's square corner lies inside the curve,
   (R − rim)² + (R − rim-b)² ≤ R², and the curve never cuts its scrollbar's thumb. The paddings give back what the rim takes, so at rest nothing moves. The
   modal panels (Drawer, Sheet, Dialog) also keep the bar's room (scrollbar-gutter: stable) and give it back from the
   end padding by the measured gutter (--_bar), never closer than a focus ring's reach to the content. CSS cannot take
   the square root of a length, so the values are constants per panel: this keeps them true to the radius tokens.
   The browser checks the rest by geometry (tests/e2e/spec/v05.spec.mjs, spec/rtl.spec.mjs): the scrollers' corners against the
   panels' curves, the text not rewrapping, the focus rings; spec/sidebar.spec.mjs and spec/v06.spec.mjs for the Sidebar and
   the column chooser, below). */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { radius } from '@satin-glass/tokens';

const sheet = (f: string) => readFileSync(join(import.meta.dirname, '../styles', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rulesOf = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));
const rules = [...rulesOf(sheet('overlays.css')), ...rulesOf(sheet('selection.css')), ...rulesOf(sheet('foundation.css')), ...rulesOf(sheet('navigation.css')), ...rulesOf(['charts', 'graphs', 'table', 'code', 'conversation'].map((f) => sheet(`${f}.css`)).join('\n'))];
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

/* a radius token, read through a public option's fallback: var(--sg-sidebar-radius, var(--sg-radius-xl)) is the xl one */
const R = (token: string) => px(radius[token.replace(/^var\(--sg-[a-z-]+-radius, /, '').replace(/^var\(--sg-radius-|\)+$/g, '') as keyof typeof radius]);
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

/* the column chooser (#245): a popover (16) whose list scrolls; its checkboxes draw their focus ring outside the box,
   so the rim takes 6 of the 10 px block padding and leaves the ring's 4 */
describe('the column chooser keeps its list inside the popover\'s rounded clip (#245)', () => {
  const pb = rule('.sg-popover.sg-colchooser'), sb = rule('.sg-colchooser > [data-sg-content]');
  const vars = { '--_rim': decl(pb, '--_rim')!, '--_rim-b': decl(pb, '--_rim-b')! };
  const r = R(decl(rule('.sg-popover'), '--_radius')!), i = evaluate(vars['--_rim'], vars), b = evaluate(vars['--_rim-b'], vars);
  const at = (v: string) => evaluate(v, vars);
  it(`the list's corner lies inside the ${r} px curve, with clearance`, () => {
    expect(r - Math.hypot(r - i, r - b)).toBeGreaterThan(0.2);
  });
  it('the margins are the rim on every side, the paddings give it back, and a ring fits at the ends', () => {
    const m = sides(decl(sb, 'margin')!), pd = sides(decl(sb, 'padding')!);
    expect([at(m.bs), at(m.ie), at(m.be), at(m.is)]).toEqual([b, i, b, i]);
    expect([at(m.bs) + at(pd.bs), at(m.ie) + at(pd.ie), at(m.be) + at(pd.be), at(m.is) + at(pd.is)]).toEqual([10, 14, 10, 14]);
    expect(Math.min(at(pd.bs), at(pd.be), at(pd.is), at(pd.ie))).toBeGreaterThanOrEqual(ring());
    /* a checkbox reached by Tab comes into view with its ring */
    expect(px(decl(sb, 'scroll-padding-block')!)).toBe(ring());
  });
  it('the real input lies over the drawn box, so Tab scrolls the box and its ring into view', () => {
    const rowPad = px(sides(decl(rule('.sg-colchooser .sg-check'), 'padding')!).bs), boxTop = px(decl(rule('.sg-check__box'), 'margin-top')!);
    const input = rule('.sg-colchooser .sg-check__input');
    expect(px(decl(input, 'top')!)).toBe(rowPad + boxTop);
    /* from the inline start, so right to left too; a nested row's box is as far in as its padding */
    expect([decl(input, 'left'), decl(input, 'inset-inline-start')]).toEqual(['auto', '0']);
    expect(decl(rule('.sg-colchooser__item--nested .sg-check__input'), 'inset-inline-start')).toBe(decl(rule('.sg-colchooser .sg-colchooser__item--nested'), 'padding-inline-start'));
  });
  it('capped to its least height, it still shows Show all (32 px) with its ring above and below, forced colours\' 1 px borders and the rim taken', () => {
    const room = /^var\(--_ts-room, (.+)\)$/.exec(decl(pb, '--_min-room')!)!;
    expect(px(room[1]) - 2 * b - 2).toBeGreaterThanOrEqual(32 + 2 * ring());
    /* with a theme's touch sizes (#913) the button is 40 px */
    const touch = /^var\(--_ts\) (.+)$/.exec(decl(pb, '--_ts-room')!)!;
    expect(px(touch[1]) - 2 * b - 2).toBeGreaterThanOrEqual(40 + 2 * ring());
  });
});

/* the floating Sidebar (#244): the glass (22) rounds its corners; the list takes the rim where it meets one (the
   frame's first or last child), the frame instead while it scrolls as a whole; the paddings give it back */
describe('the floating sidebar keeps its scrollers inside the glass\'s rounded clip (#244)', () => {
  const sg = rule('.sg-sidebar.sg-glass'), list = rule('.sg-sidebar__scroll');
  const r = R(decl(rule('.sg-sidebar'), '--_radius')!);
  const base = { '--_rim': decl(sg, '--_rim')!, '--_rim-b': decl(sg, '--_rim-b')!, '--_pad': decl(list, '--_pad')!, '--_ri': decl(list, '--_ri')!, '--_rb-s': decl(list, '--_rb-s')!, '--_rb-e': decl(list, '--_rb-e')! };
  const i = evaluate(base['--_rim'], base), b = evaluate(base['--_rim-b'], base), pad = evaluate(base['--_pad'], base);
  /* the list's variables where it is the first and last child (alone in the frame) */
  const rimmed = { ...base, '--_ri': base['--_rim'], '--_rb-s': base['--_rim-b'], '--_rb-e': base['--_rim-b'] };
  it(`a rimmed scroller's corner lies inside the ${r} px curve, with clearance`, () => {
    expect(r - Math.hypot(r - i, r - b)).toBeGreaterThan(0.2);
  });
  it('the list where it meets a corner: the rim on that end and both sides, given back by its paddings; the fade and scroll padding short by it', () => {
    expect(decl(rule('.sg-sidebar.sg-glass > .sg-sidebar__frame > .sg-sidebar__scroll:is(:first-child, :last-child), .sg-sidebar.sg-glass > .sg-sidebar__frame[data-sg-scrolls] > .sg-sidebar__scroll'), '--_ri')).toBe('var(--_rim)');
    expect(decl(rule('.sg-sidebar.sg-glass > .sg-sidebar__frame > .sg-sidebar__scroll:first-child'), '--_rb-s')).toBe('var(--_rim-b)');
    expect(decl(rule('.sg-sidebar.sg-glass > .sg-sidebar__frame > .sg-sidebar__scroll:last-child'), '--_rb-e')).toBe('var(--_rim-b)');
    const mb = rule('.sg-sidebar.sg-glass > .sg-sidebar__frame:not([data-sg-scrolls]) > .sg-sidebar__scroll:is(:first-child, :last-child)');
    const m = sides(decl(mb, 'margin')!), pd = sides(decl(list, 'padding')!);
    const at = (v: string, vars = rimmed) => evaluate(v, vars);
    expect([at(m.bs), at(m.ie), at(m.be), at(m.is)]).toEqual([b, i, b, i]);
    expect([at(m.bs) + at(pd.bs), at(m.ie) + at(pd.ie), at(m.be) + at(pd.be), at(m.is) + at(pd.is)]).toEqual([pad, pad, pad, pad]);
    expect(decl(mb, 'border-radius')).toBe('0');
    /* unrimmed (between a header and a footer, or attached): the paddings it always had */
    expect([pd.bs, pd.ie, pd.be].map((v) => at(v, base))).toEqual([pad, pad, pad]);
    const sp = sides(decl(list, 'scroll-padding-block')!);
    expect([at(sp.bs), at(sp.ie)].map((v) => v + b)).toEqual([24, 24]);
    expect(evaluate(decl(rule('.sg-sidebar__scroll[data-sg-more-start]'), '--_fade-s')!, rimmed) + b).toBe(24);
    expect(evaluate(decl(rule('.sg-sidebar__scroll[data-sg-more-end]'), '--_fade-e')!, rimmed) + b).toBe(24);
  });
  it('the strip kept clear of the fade is the end padding the rim leaves, or the scrollbar\'s gutter when wider', () => {
    /* (the same selector again under forced colours drops the mask) */
    const size = rules.map((x) => x.selector === '.sg-sidebar__scroll[data-sg-more-start], .sg-sidebar__scroll[data-sg-more-end]' && decl(x.body, 'mask-size')).find(Boolean)!;
    const strip = size.slice(size.indexOf(',') + 1).trim().replace(/ 100%$/, '');
    expect([0, 11, 15].map((bar) => evaluate(strip, { ...rimmed, '--_bar': `${bar}px` }))).toEqual([pad - i, 11, 15]);
    expect(evaluate(strip, { ...base, '--_bar': '0px' })).toBe(pad);
  });
  it('the frame while it scrolls: the rim on every side, given back by the slots, a ring kept at each end and the content as much shorter as the frame', () => {
    const fb = rule('.sg-sidebar.sg-glass > .sg-sidebar__frame[data-sg-scrolls]'), vars = { ...base, '--_slot-b': decl(fb, '--_slot-b')! };
    const at = (v: string) => evaluate(v, vars);
    const m = sides(decl(fb, 'margin')!);
    expect([at(m.bs), at(m.ie), at(m.be), at(m.is)]).toEqual([b, i, b, i]);
    expect(decl(fb, 'border-radius')).toBe('0');
    const h = sides(decl(rule('.sg-sidebar.sg-glass > .sg-sidebar__frame[data-sg-scrolls] > .sg-sidebar__header'), 'padding')!);
    const f = sides(decl(rule('.sg-sidebar.sg-glass > .sg-sidebar__frame[data-sg-scrolls] > .sg-sidebar__footer'), 'padding')!);
    /* the slots' own paddings: header 10 10 8, footer 10 */
    expect([at(h.is), at(h.ie), at(f.is), at(f.ie)].map((v) => v + i)).toEqual([10, 10, 10, 10]);
    expect(Math.min(at(h.bs), at(f.be), at(h.is), at(f.is))).toBeGreaterThanOrEqual(ring());
    expect(at(h.bs) + b - 10).toBeLessThanOrEqual(2);   /* the header's content no more than 2 px further down */
    expect(at(f.be) + b - 10).toBeLessThanOrEqual(2);
    expect([at(h.bs) + at(h.be) + b, at(f.bs) + at(f.be) + b]).toEqual([18, 20]);   /* all of the rim given back */
    expect(at(h.be)).toBeGreaterThanOrEqual(ring());
  });
  it('the attached and plain sidebars take no rim, nor one nested in a glass sidebar (every rim rule is scoped to its own frame)', () => {
    expect(rules.filter((x) => decl(x.body, '--_rim') && x.selector.includes('sg-sidebar')).map((x) => x.selector)).toEqual(['.sg-sidebar.sg-glass']);
    const rimRules = rules.filter((x) => x.selector.startsWith('.sg-sidebar.sg-glass') && x.selector !== '.sg-sidebar.sg-glass');
    expect(rimRules.length).toBeGreaterThanOrEqual(7);
    for (const x of rimRules) for (const part of x.selector.split(/,(?![^(]*\))/)) expect(part.trim(), part).toMatch(/^\.sg-sidebar\.sg-glass > \.sg-sidebar__frame[^ ]* (> |$)|^\.sg-sidebar\.sg-glass > \.sg-sidebar__frame\[data-sg-scrolls\]$/);
  });
  it('the list\'s least height (where the frame starts to scroll) is short by its rims, so the handoff stays at 120 px of list and padding', () => {
    const mh = decl(list, 'min-height')!.replace(/^min\((.*), 100%\)$/, '$1');
    for (const [s0, e0] of [[0, 0], [b, 0], [0, b], [b, b]]) expect(evaluate(mh, { ...base, '--_rb-s': `${s0}px`, '--_rb-e': `${e0}px` }) + s0 + e0).toBe(120);
  });
});
