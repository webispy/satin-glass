/* MessageList's end (#12, #16): --sg-messagelist-end-inset is registered as an inherited length and only read here, so
   a ComposerDock (or an app) sets it around the list; it pads the list's end and the scroll padding. While Jump to
   latest shows, the scroller's end padding stops at the room under the button (the button is never in its own
   scroller's padding: Chromium and WebKit scroll a focused button into view by it, which moved the list to its end),
   and what can take the focus in the list keeps clear of the button by a scroll margin of specificity 0. The browser
   side (Tab to the button leaves the list where it is, a focused action clear of it) is measured in
   tests/e2e/spec/composer-dock.spec.mjs and tests/e2e/spec/messagelist.spec.mjs. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(import.meta.dirname, '../styles/conversation.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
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
  it('the glow is as tall as the card and its ledge, from the list\'s bottom (the content above has its own fill)', () => {
    expect(decl(rule(FADE), '--_dock-glow-h')).toBe('calc(var(--_dock-card, var(--_dock-h, 0px)) + var(--_dock-lift, 0px))');
    expect(rules.filter((r) => decl(r.body, '--_dock-band-at') !== undefined)).toEqual([]);
  });
});

/* the owner saw the fade cover the frame around the dock (its hairline, an inset shadow, and its rounded corners) and,
   scrolling to the end, the list's scrollbar fade under it: the fade is the list's, drawn in its scroller. Then the
   scrollbar end 16 px short of the frame's bottom (at the column's), 4 px from its top: the list runs down to the
   area's bottom, its bottom rim its top one. Painted results: tests/e2e/spec/composer-dock.spec.mjs (classic
   scrollbars in Chromium) */
describe('ComposerDock: the glow stays inside the frame and off the scrollbar', () => {
  it('the content takes the whole area (no end padding), so the room is the column and the bottom inset under it', () => {
    const content = rule('.sg-composer-dock__content');
    expect([decl(content, 'box-sizing'), decl(content, 'padding-block-end')]).toEqual(['border-box', undefined]);
    expect(decl(rule('.sg-composer-dock'), '--sg-messagelist-end-inset')).toBe('calc(var(--_dock-h, 0px) + var(--sg-composer-dock-bottom-inset, 12px))');
    /* Jump to latest's room, from the area's bottom (the list's end inset is) */
    const held = rules.filter((r) => r.selector.startsWith('.sg-composer-dock:not([data-sg-above-held]') && decl(r.body, '--_sg-ml-jump-at'));
    expect(held.map((r) => decl(r.body, '--_sg-ml-jump-at'))).toEqual(['calc(var(--_dock-card, var(--_dock-h, 0px)) + var(--sg-composer-dock-bottom-inset, 12px))']);
  });
  it('the column sits 12 px in from the list\'s view (its measured side: rim and scrollbar; the rim alone until measured)', () => {
    /* a card 12 px from the dock's edge covered a classic scrollbar inside a rounded frame (the docs' demo at 390 px) */
    expect(decl(rule('.sg-composer-dock__float'), 'inline-size')).toBe('min(var(--sg-composer-dock-max-width, 768px), 100% - 2 * (12px + var(--_dock-side, var(--sg-messagelist-frame-radius, 0px) * 3 / 8)))');
  });
  it('the glow is the list\'s last box, sticky to the view\'s bottom from both sides, taking no room, where the column is', () => {
    const f = rules.find((r) => r.selector === FADE)?.body ?? '';   /* the first: the forced colours' one follows */
    expect([decl(f, 'content'), decl(f, 'display'), decl(f, 'position'), decl(f, 'z-index'), decl(f, 'pointer-events')]).toEqual(['""', 'block', 'sticky', '1', 'none']);
    expect(decl(f, 'inset-block')).toBe('calc(100% - var(--_dock-glow-h)) 0');
    expect(decl(f, 'block-size')).toBe('var(--_dock-glow-h)');
    /* the column's measured place in the list (ComposerDock); 12 px in from the sides until then (inside the messages'
       padding, 16 px less the rim) and in reduced transparency */
    expect(decl(f, '--_dock-g12')).toBe('calc(12px - var(--_ml-rim, 0px))');
    expect(decl(f, 'inline-size')).toBe('var(--_dock-rt-w, var(--_dock-gw, auto))');
    expect(decl(f, 'margin')).toBe('calc(-1 * var(--_dock-glow-h)) var(--_dock-rt-m, var(--_dock-ge, var(--_dock-g12))) 0 var(--_dock-rt-m, var(--_dock-gx, var(--_dock-g12)))');
    expect([decl(f, '--_dock-rt-w'), decl(f, '--_dock-rt-m'), decl(f, '--_dock-rt-glow')]).toEqual(['var(--_rt) auto', 'var(--_rt) var(--_dock-g12)', 'var(--_rt) none']);
    expect(decl(rule('.sg-messagelist__list'), 'padding')).toMatch(/^8px calc\(16px - var\(--_ml-rim, 0px\)\)/);
    /* the background colour, casting a wide shadow of it (no flat band: a spread under the blur), clipped 12 px in
       from the list's sides, as the box was */
    expect(decl(f, 'background')).toBe('var(--_dock-c)');
    expect(decl(f, 'box-shadow')).toBe('var(--_dock-rt-glow, 0 0 64px 40px var(--_dock-c))');
    expect(decl(f, 'clip-path')).toBe('inset(-104px calc(-1 * max(0px, var(--_dock-ge, var(--_dock-g12)) - var(--_dock-g12))) 0 calc(-1 * max(0px, var(--_dock-gx, var(--_dock-g12)) - var(--_dock-g12))))');
    /* off at the end (the latest message rests just above the column, where the glow is dense); on while messages pass
       behind the card, Jump to latest shown */
    expect([decl(f, 'opacity'), decl(f, 'transition')]).toEqual(['0', 'opacity var(--sg-duration-fast) ease']);
    expect(decl(rule(`${FADE.replace('::after', '')}[data-jump]::after`), 'opacity')).toBe('1');
  });
  it('a list inside a message does not take the column\'s place; a dock\'s own list inside a message takes its dock\'s', () => {
    for (const sel of ['.sg-composer-dock__content .sg-messagelist .sg-messagelist', '.sg-composer-dock__content .sg-messagelist .sg-composer-dock__content .sg-messagelist .sg-messagelist']) {
      expect(['--_dock-gx', '--_dock-ge', '--_dock-gw'].map((k) => decl(rule(sel), k)), sel).toEqual(['initial', 'initial', 'initial']);
    }
    const own = rule('.sg-composer-dock__content .sg-messagelist, .sg-composer-dock__content .sg-messagelist .sg-composer-dock__content .sg-messagelist');
    expect(['--_dock-gx', '--_dock-ge', '--_dock-gw'].map((k) => decl(own, k))).toEqual(['inherit', 'inherit', 'inherit']);
  });
  it('no fade of the dock\'s own over the content (it covered the scrollbar and the frame), in forced colours either', () => {
    expect(rules.filter((r) => r.selector.includes('sg-composer-dock__fade'))).toEqual([]);
    const forced = css.match(/@media \(forced-colors: active\) \{\s*\.sg-composer-dock > \.sg-composer-dock__content \.sg-messagelist::after \{([^}]*)\}/)?.[1] ?? '';
    expect([decl(forced, 'background'), decl(forced, 'box-shadow'), decl(forced, 'inline-size'), decl(forced, 'margin-inline')]).toEqual(['Canvas', 'none', 'auto', 'var(--_dock-g12)']);
  });
});

/* the owner saw the list's thumb cut square at the top of the docs' floating composer (#250): an app's rounded frame
   around the list. --sg-messagelist-frame-radius, set by the app, keeps the list off the corners it meets (the rim,
   design-language.md §9) and the paddings give it back. Painted results: tests/e2e/spec/composer-dock.spec.mjs and
   tests/e2e/spec/messagelist.spec.mjs (classic scrollbars in Chromium) */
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
  it('in a ComposerDock, the bottom rim is the top one (1 px at least), and the column\'s measures move to the list\'s bottom by the inset less it', () => {
    /* the dock's own list, directly or in an app's wrapper; a list inside a message keeps its own rim */
    /* the dock's own list, directly or in a wrapper, and a dock's inside a message; a list inside a message keeps its own */
    const own = rule('.sg-composer-dock__content .sg-messagelist, .sg-composer-dock__content .sg-messagelist .sg-composer-dock__content .sg-messagelist');
    expect([decl(rule('.sg-composer-dock__content .sg-messagelist .sg-messagelist'), '--_ml-rim-be'), decl(rule('.sg-composer-dock__content .sg-messagelist .sg-messagelist'), '--_dock-lift')]).toEqual(['var(--_ml-rim-b)', '0px']);
    const be = decl(own, '--_ml-rim-be')!, lift = decl(own, '--_dock-lift')!;
    const at = (R: number) => evaluate(be, vars(R));
    expect([at(16), at(32), at(0), at(2)]).toEqual([4, 8, 1, 1]);
    /* from the list's own rim: a radius on a wrapper or the list itself moves both alike */
    const up = (R: number, inset: string) => evaluate(lift.replace('var(--_ml-rim-be)', `${at(R)}px`), { '--sg-composer-dock-bottom-inset': inset });
    expect([up(16, '12px'), up(16, '0px'), up(0, '16px'), up(32, '16px')]).toEqual([8, -4, 15, 8]);
    /* the scroll padding, from the list's end inset (the column and the inset), less the rim (Jump to latest shown or not) */
    expect(decl(rule('.sg-composer-dock .sg-messagelist:not([data-jump])'), 'scroll-padding-block-end')).toBe('calc(var(--sg-messagelist-end-inset, 0px) + 28px - var(--_ml-rim-be, 0px))');
    expect(decl(rule('.sg-messagelist[data-jump]'), 'scroll-padding-block-end')).toBe(`max(0px, ${AT} - var(--_ml-rim-be, 0px))`);
  });
});

/* the owner saw, with a file attached in the floating composer, the ledge's shadow end at the card's top edge beside it
   and the card's start fainter there (it falls 8 px down): a step beside the card's top corners. With a ledge, the
   floating shadow is a layer of the card's own, grown up over the room the ledge shows, one shape; without one, the
   card's own, as before. Painted results: tests/e2e/spec/composer-dock.spec.mjs (the pixels beside the side),
   spec/composer-motion.spec.mjs (frame by frame) */
describe('ComposerDock: one floating shadow around the ledge and the card', () => {
  const LEDGED = '.sg-composer-dock__main > .sg-composer:has(> .sg-composer__ledge[data-sg-fit])';
  it('without a ledge, the card casts it itself (an app\'s overflow on the card cannot clip it); with one, a layer of the card\'s does', () => {
    expect(decl(rule('.sg-composer-dock__main > .sg-composer'), 'box-shadow')).toMatch(/var\(--sg-shadow-md\)$/);
    expect(decl(rule(LEDGED), 'box-shadow')).not.toMatch(/shadow-md/);
    expect(decl(rule(`${LEDGED}:not([data-dropping]):has(.sg-composer__field .sg-field__control:focus-within)`), 'box-shadow')).not.toMatch(/shadow-md/);
    expect(rules.filter((r) => /\.sg-composer-dock__main > \.sg-composer::before/.test(r.selector))).toEqual([]);
  });
  it('the layer: the card\'s box and corners, grown up by the ledge\'s room (read as 0 below 0)', () => {
    const l = rule(`${LEDGED}::before`);
    expect([decl(l, 'position'), decl(l, 'z-index'), decl(l, 'inset'), decl(l, 'pointer-events')]).toEqual(['absolute', '-1', 'calc(-1 * max(0px, var(--_sg-composer-room, 0px))) 0 0', 'none']);
    expect([decl(l, 'border-radius'), decl(l, 'box-shadow')]).toEqual(['inherit', 'var(--sg-shadow-md)']);
    /* its top corners: the card's while the room is less than the difference, then the ledge's, so no step */
    const top = decl(l, 'border-start-start-radius')!;
    expect(top).toBe('max(var(--sg-radius-lg), var(--_radius) - max(0px, var(--_sg-composer-room, 0px)))');
    const r = (room: number) => evaluate(top, { '--sg-radius-lg': '16px', '--_radius': '26px', '--_sg-composer-room': `${room}px` });
    expect([r(-8), r(0), r(4), r(10), r(34)]).toEqual([26, 26, 22, 16, 16]);
  });
  it('the room: the ledge\'s height at rest, on the layer alone (not inherited: nothing else restyles each frame)', () => {
    expect(css).toMatch(/@property --_sg-composer-room \{ syntax: "<length>"; inherits: false; initial-value: 0px; \}/);
    expect(decl(rule(`${LEDGED}::before`), '--_sg-composer-room')).toBe('var(--_sg-composer-ledge, calc(var(--sg-text-footnote-line) + 16px))');
    expect(css).not.toMatch(/sg-composer__ledge-shadow/);
  });
});

/* #255: the rows' visually hidden text (position: absolute) is placed against the scroller, inside its clip; placed
   against an outer ancestor, that text made the page as tall as the history. Positioned without a z-index, the
   scroller makes no stacking context, so Jump to latest and a ComposerDock's glow stack as before */
describe('MessageList: the containing block of its messages', () => {
  it('the scroller is positioned, and makes no stacking context', () => {
    expect(decl(rule('.sg-messagelist'), 'position')).toBe('relative');
    expect(decl(rule('.sg-messagelist'), 'z-index')).toBeUndefined();
  });
});

/* #301: any scroll area, positioned or not: visually hidden text is pinned to its containing block's corner, not left at
   its place in the flow, where far down a long list it lay outside the scroll area's clip and grew the page */
describe('visually hidden text: pinned to its containing block', () => {
  const foundation = readFileSync(join(import.meta.dirname, '../styles/foundation.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const body = [...foundation.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].trim() === '.sg-visually-hidden').map((m) => m[2]).join(';');
  it('out of flow, at the start corner, with no margin to carry it outside', () => {
    expect(decl(body, 'position')).toBe('absolute !important');
    expect([decl(body, 'inset-block-start'), decl(body, 'inset-inline-start'), decl(body, 'margin')]).toEqual(['0', '0', '0']);
  });
});
