/* MessageList's end (#12, #16): --sg-messagelist-end-inset is registered as an inherited length and only read here, so
   a ComposerDock (or an app) sets it around the list; it pads the list's end and the scroll padding. While Jump to
   latest shows, the scroller's end padding stops at the room under the button (the button is never in its own
   scroller's padding: Chromium and WebKit scroll a focused button into view by it, which moved the list to its end),
   and what can take the focus in the list keeps clear of the button by a scroll margin of specificity 0. The browser
   side (Tab to the button leaves the list where it is, a focused action clear of it) is measured in
   tests/e2e/composer-dock.mjs and tests/e2e/messagelist.mjs. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(import.meta.dirname, '../styles/data.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2] }));
/* every rule with the selector, in order (a later one adds to an earlier one) */
const rule = (selector: string) => rules.filter((r) => r.selector === selector).map((r) => r.body).join(';');
const decl = (body: string, prop: string) => body.split(';').map((d) => d.trim().replace(/\s+/g, ' ')).filter((d) => d.startsWith(`${prop}:`)).at(-1)?.slice(prop.length + 1).trim();
const AT = 'var(--_sg-ml-jump-at, var(--sg-messagelist-end-inset, 0px))';
/* evaluates a px length written with var(), calc(), max() and * or / by numbers, given the custom properties */
function evaluate(expr: string, vars: Record<string, string>): number {
  let s = expr;
  for (let i = 0; i < 10 && /var\(/.test(s); i++) s = s.replace(/var\((--[\w-]+)(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (_, n, fb) => vars[n] ?? fb ?? `<${n}?>`);
  if (/[<?]/.test(s)) throw new Error(`unresolved: ${s}`);
  const js = s.replace(/(-?[\d.]+)px/g, '$1').replace(/calc\(/g, '(').replace(/max\(/g, 'Math.max(');
  if (!/^[\d.\s()+\-*/,Mathmax]+$/.test(js)) throw new Error(`cannot evaluate: ${s}`);
  return Function(`return ${js}`)() as number;
}

describe('MessageList: the room at its end', () => {
  it('registered as an inherited length, 0 unless set, and declared by no MessageList rule', () => {
    const at = css.match(/@property --sg-messagelist-end-inset\s*\{([^}]*)\}/)?.[1] ?? '';
    expect([decl(at, 'syntax'), decl(at, 'inherits'), decl(at, 'initial-value')]).toEqual(['"<length>"', 'true', '0px']);
    expect(rules.filter((r) => r.selector.includes('sg-messagelist') && decl(r.body, '--sg-messagelist-end-inset') !== undefined).map((r) => r.selector)).toEqual([]);
  });
  it('the list pads its end by it, and the scroller keeps it as scroll padding', () => {
    expect(decl(rule('.sg-messagelist__list'), 'padding')).toBe('8px calc(16px - var(--_ml-rim, 0px)) calc(max(0px, 8px - var(--_ml-rim-be, 0px)) + var(--sg-messagelist-end-inset, 0px))');
    /* specificity 0 while Jump to latest is hidden: an app's own scroll padding on the list wins */
    expect(decl(rule(':where(.sg-messagelist)'), 'scroll-padding-block-end')).toBe('max(0px, var(--sg-messagelist-end-inset, 0px) - var(--_ml-rim-be, 0px))');
    expect(decl(rule('.sg-messagelist'), 'scroll-padding-block-end')).toBeUndefined();
  });
});

describe('MessageList: Jump to latest is not in its own scroller\'s padding', () => {
  it('while it shows, the padding is the room under the button, which the button sits 12 px above', () => {
    expect(decl(rule('.sg-messagelist[data-jump]'), 'scroll-padding-block-end')).toBe(`max(0px, ${AT} - var(--_ml-rim-be, 0px))`);
    expect(decl(rule('.sg-messagelist__jump-button.sg-button'), 'inset-block-end')).toBe(`max(4px, 12px - var(--_ml-rim-be, 0px) + ${AT})`);
  });
  it('what can take the focus in the list keeps clear of the button by a scroll margin, of specificity 0, published as a variable', () => {
    expect(decl(rule('.sg-messagelist'), '--sg-messagelist-focus-clearance')).toBe('0px');
    const reg = css.match(/@property --sg-messagelist-focus-clearance\s*\{([^}]*)\}/)?.[1] ?? '';
    expect([decl(reg, 'syntax'), decl(reg, 'inherits')]).toEqual(['"<length>"', 'true']);   /* read as px in script */
    expect(decl(rule('.sg-messagelist[data-jump]'), '--sg-messagelist-focus-clearance')).toBe('calc(var(--sg-size-control-md) + 24px)');
    const sel = ':where(.sg-messagelist__list *, .sg-messagelist__head *)';
    expect(decl(rule(sel), 'scroll-margin-block-end')).toBe('var(--sg-messagelist-focus-clearance, 0px)');
  });
});

const FADE = '.sg-composer-dock > .sg-composer-dock__content .sg-messagelist::after';
describe('ComposerDock: what the room written on the dock may not feed back into', () => {
  it('the content gives the dock no size of its own (size containment), so the dock\'s measure never resizes the dock', () => {
    expect(decl(rule('.sg-composer-dock__content'), 'contain')).toBe('size');
  });
  it('the solid band (reduced transparency, forced colours) stops at the card while the content above is hidden', () => {
    const fade = rule(FADE);
    expect(decl(fade, '--_dock-band')).toBe('calc(var(--_dock-band-at, var(--_dock-h, 0px)) - var(--_ml-rim-be, 0px))');
    expect(decl(fade, '--_dock-rt-fade')).toBe('var(--_rt) linear-gradient(0deg, var(--_dock-c) var(--_dock-band), transparent 0)');
    const band = rules.find((r) => r.selector.endsWith(':has(> .sg-composer-dock__content .sg-messagelist[data-jump])') && decl(r.body, '--_dock-band-at'));
    expect(band?.selector.startsWith('.sg-composer-dock:not([data-sg-above-held]')).toBe(true);
  });
});

/* the owner saw the fade cover the frame around the dock (its hairline, an inset shadow, and its rounded corners) and,
   scrolling to the end, the list's scrollbar fade under it: the fade is the list's, drawn in its scroller, and the list
   ends at the column's bottom. Painted results: tests/e2e/composer-dock.mjs (classic scrollbars in Chromium) */
describe('ComposerDock: the fade stays inside the frame and off the scrollbar', () => {
  it('the content ends at the column\'s bottom (the bottom inset is its end padding), so the room is the column alone', () => {
    const content = rule('.sg-composer-dock__content');
    /* 1 px at least: a column on the edge (an inset of 0) still leaves the frame's bottom hairline beside the card */
    expect([decl(content, 'box-sizing'), decl(content, 'padding-block-end')]).toEqual(['border-box', 'max(1px, var(--sg-composer-dock-bottom-inset, 12px))']);
    expect(decl(rule('.sg-composer-dock'), '--sg-messagelist-end-inset')).toBe('var(--_dock-h, 0px)');
    /* the room under Jump to latest and the solid band's top, from the list's bottom: no bottom inset in either */
    const held = rules.filter((r) => r.selector.startsWith('.sg-composer-dock:not([data-sg-above-held]') && (decl(r.body, '--_sg-ml-jump-at') || decl(r.body, '--_dock-band-at')));
    expect(held.map((r) => decl(r.body, '--_sg-ml-jump-at') ?? decl(r.body, '--_dock-band-at'))).toEqual(['var(--_dock-card, var(--_dock-h, 0px))', 'var(--_dock-card, var(--_dock-h, 0px))']);
    expect(css).not.toMatch(/--sg-composer-dock-bottom-inset[^;]*\+|\+[^;]*--sg-composer-dock-bottom-inset/);
  });
  it('the fade is the list\'s last box, sticky to the view\'s bottom from both sides, taking no room, 12 px in from the sides', () => {
    const f = rules.find((r) => r.selector === FADE)?.body ?? '';   /* the first: the forced colours' one follows */
    expect([decl(f, 'content'), decl(f, 'display'), decl(f, 'position'), decl(f, 'z-index'), decl(f, 'pointer-events')]).toEqual(['""', 'block', 'sticky', '1', 'none']);
    /* from the measured column: an app's own end inset on the list changes the list's room, not the dock's fade */
    expect(decl(f, '--_dock-fade-h')).toBe('calc(var(--_dock-h, 0px) + 28px - var(--_ml-rim-be, 0px))');
    expect(decl(f, 'inset-block')).toBe('calc(100% - var(--_dock-fade-h)) 0');
    expect(decl(f, 'block-size')).toBe('var(--_dock-fade-h)');
    expect(decl(f, 'margin')).toBe('calc(-1 * var(--_dock-fade-h)) calc(12px - var(--_ml-rim, 0px)) 0');
    /* solid from the list's bottom to the card's middle, then clear at the top */
    expect(decl(f, 'background')).toBe('var(--_dock-rt-fade, linear-gradient(0deg, var(--_dock-c) calc(var(--_dock-mid, 0px) - var(--_ml-rim-be, 0px)), color-mix(in srgb, var(--_dock-c) 0%, transparent)))');
  });
  it('no fade of the dock\'s own over the content (it covered the scrollbar and the frame), in forced colours either', () => {
    expect(rules.filter((r) => r.selector.includes('sg-composer-dock__fade'))).toEqual([]);
    const forced = css.match(/@media \(forced-colors: active\) \{\s*\.sg-composer-dock > \.sg-composer-dock__content \.sg-messagelist::after \{([^}]*)\}/)?.[1] ?? '';
    expect(decl(forced, 'background')).toBe('linear-gradient(0deg, Canvas var(--_dock-band), transparent 0)');
  });
});

/* the owner saw the list's thumb cut square at the top of the docs' floating composer (#250): an app's rounded frame
   around the list. --sg-messagelist-frame-radius, set by the app, keeps the list off the corners it meets (the rim,
   design-language.md §9) and the paddings give it back. Painted results: tests/e2e/composer-dock.mjs and
   tests/e2e/messagelist.mjs (classic scrollbars in Chromium) */
describe('MessageList in an app\'s rounded frame: the rim from --sg-messagelist-frame-radius', () => {
  const list = rule('.sg-messagelist');
  const vars = (R: number, extra: Record<string, string> = {}) => {
    const v: Record<string, string> = { '--sg-messagelist-frame-radius': `${R}px`, ...extra };
    for (const k of ['--_ml-rim', '--_ml-rim-b']) v[k] = `${evaluate(decl(list, k)!, v)}px`;
    v['--_ml-rim-be'] ??= `${evaluate(decl(list, '--_ml-rim-be')!, v)}px`;
    return v;
  };
  it('registered as an inherited length, 0 unless set, and declared by no library rule', () => {
    const at = css.match(/@property --sg-messagelist-frame-radius\s*\{([^}]*)\}/)?.[1] ?? '';
    expect([decl(at, 'syntax'), decl(at, 'inherits'), decl(at, 'initial-value')]).toEqual(['"<length>"', 'true', '0px']);
    expect(rules.filter((r) => decl(r.body, '--sg-messagelist-frame-radius') !== undefined)).toEqual([]);
  });
  it('the scroller\'s square corners lie inside the curve for any radius (a ratio: the radius is the app\'s)', () => {
    for (const R of [8, 12, 16, 20, 24, 32, 48]) {
      const v = vars(R), i = parseFloat(v['--_ml-rim']), b = parseFloat(v['--_ml-rim-b']);
      expect((R - i) ** 2 + (R - b) ** 2, `R ${R}`).toBeLessThanOrEqual(R * R);
      expect(parseFloat(v['--_ml-rim-be'])).toBe(b);
    }
    /* 16: 6 from the sides, 4 from the top and bottom (a focus ring's 4 px left above the first control) */
    expect([vars(16)['--_ml-rim'], vars(16)['--_ml-rim-b']]).toEqual(['6px', '4px']);
  });
  it('the rim is the list\'s margin, of specificity 0 (an app\'s own margin wins)', () => {
    expect(decl(rule(':where(.sg-messagelist)'), 'margin')).toBe('var(--_ml-rim-b) var(--_ml-rim) var(--_ml-rim-be)');
    expect(rules.filter((r) => r.selector === '.sg-messagelist' && decl(r.body, 'margin') !== undefined)).toEqual([]);
  });
  it('the paddings give it back: the messages and Jump to latest stay where they were, unset and up to R = 32', () => {
    const split = (v: string) => { const out: string[] = []; let depth = 0, cur = ''; for (const ch of v) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ' ' && !depth) { out.push(cur); cur = ''; } else cur += ch; } return [...out, cur]; };
    const head = split(decl(rule('.sg-messagelist__head'), 'padding')!);
    const pad = split(decl(rule('.sg-messagelist__list'), 'padding')!);
    const first = decl(rule('.sg-messagelist > .sg-messagelist__list:first-child'), 'padding-block-start')!;
    const jump = decl(rule('.sg-messagelist__jump-button.sg-button'), 'inset-block-end')!;
    for (const R of [0, 8, 16, 24, 32]) {
      const v = vars(R, { '--sg-messagelist-end-inset': '50px' }), i = parseFloat(v['--_ml-rim']), b = parseFloat(v['--_ml-rim-b']);
      /* the history controls: in place up to R = 16, then 4 px kept above them for a focus ring */
      expect([evaluate(head[0], v) + b, evaluate(head[1], v) + i], `head, R ${R}`).toEqual([Math.max(8, 4 + b), 16]);
      expect([evaluate(first, v) + b, evaluate(pad[1], v) + i, evaluate(pad[2], v) + b], `list, R ${R}`).toEqual([8, 16, 58]);
      expect(evaluate(jump.replace(AT, '50px'), v) + b, `Jump to latest, R ${R}`).toBe(62);
    }
    /* a radius past the 8 px of padding, with nothing floating: the button stays its ring's reach (4 px) inside */
    expect(evaluate(jump.replace(AT, '0px'), vars(64)), 'Jump to latest, R 64').toBe(4);
    /* unset: every value as before the rim */
    const z = vars(0);
    expect([z['--_ml-rim'], z['--_ml-rim-b'], z['--_ml-rim-be']]).toEqual(['0px', '0px', '0px']);
  });
  it('in a ComposerDock, the bottom rim is only what the dock\'s bottom inset leaves short', () => {
    /* the dock's own list only: a list inside a message, in a frame of its own, keeps its full rim */
    const be = decl(rule('.sg-composer-dock__content > .sg-messagelist'), '--_ml-rim-be')!;
    const at = (R: number, inset: string) => evaluate(be, { ...vars(R), '--sg-composer-dock-bottom-inset': inset });
    expect([at(16, '12px'), at(16, '0px'), at(16, '2px'), at(32, '4px'), at(0, '0px')]).toEqual([0, 3, 2, 4, 0]);
    /* the scroll padding, measured from the column's bottom like the fade, less it (Jump to latest shown or not) */
    expect(decl(rule('.sg-composer-dock .sg-messagelist:not([data-jump])'), 'scroll-padding-block-end')).toBe('calc(var(--sg-messagelist-end-inset, 0px) + 28px - var(--_ml-rim-be, 0px))');
    expect(decl(rule('.sg-messagelist[data-jump]'), 'scroll-padding-block-end')).toBe(`max(0px, ${AT} - var(--_ml-rim-be, 0px))`);
  });
});
