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

describe('MessageList: the room at its end', () => {
  it('registered as an inherited length, 0 unless set, and declared by no MessageList rule', () => {
    const at = css.match(/@property --sg-messagelist-end-inset\s*\{([^}]*)\}/)?.[1] ?? '';
    expect([decl(at, 'syntax'), decl(at, 'inherits'), decl(at, 'initial-value')]).toEqual(['"<length>"', 'true', '0px']);
    expect(rules.filter((r) => r.selector.includes('sg-messagelist') && decl(r.body, '--sg-messagelist-end-inset') !== undefined).map((r) => r.selector)).toEqual([]);
  });
  it('the list pads its end by it, and the scroller keeps it as scroll padding', () => {
    expect(decl(rule('.sg-messagelist__list'), 'padding')).toBe('8px 16px calc(8px + var(--sg-messagelist-end-inset, 0px))');
    /* specificity 0 while Jump to latest is hidden: an app's own scroll padding on the list wins */
    expect(decl(rule(':where(.sg-messagelist)'), 'scroll-padding-block-end')).toBe('var(--sg-messagelist-end-inset, 0px)');
    expect(decl(rule('.sg-messagelist'), 'scroll-padding-block-end')).toBeUndefined();
  });
});

describe('MessageList: Jump to latest is not in its own scroller\'s padding', () => {
  it('while it shows, the padding is the room under the button, which the button sits 12 px above', () => {
    expect(decl(rule('.sg-messagelist[data-jump]'), 'scroll-padding-block-end')).toBe(AT);
    expect(decl(rule('.sg-messagelist__jump-button.sg-button'), 'inset-block-end')).toBe(`calc(12px + ${AT})`);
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
    expect(decl(fade, '--_dock-band')).toBe('var(--_dock-band-at, var(--_dock-h, 0px))');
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
    expect(decl(f, '--_dock-fade-h')).toBe('calc(var(--_dock-h, 0px) + 28px)');
    expect(decl(f, 'inset-block')).toBe('calc(100% - var(--_dock-fade-h)) 0');
    expect(decl(f, 'block-size')).toBe('var(--_dock-fade-h)');
    expect(decl(f, 'margin')).toBe('calc(-1 * var(--_dock-fade-h)) 12px 0');
    /* solid from the list's bottom to the card's middle, then clear at the top */
    expect(decl(f, 'background')).toBe('var(--_dock-rt-fade, linear-gradient(0deg, var(--_dock-c) var(--_dock-mid, 0px), color-mix(in srgb, var(--_dock-c) 0%, transparent)))');
  });
  it('no fade of the dock\'s own over the content (it covered the scrollbar and the frame), in forced colours either', () => {
    expect(rules.filter((r) => r.selector.includes('sg-composer-dock__fade'))).toEqual([]);
    const forced = css.match(/@media \(forced-colors: active\) \{\s*\.sg-composer-dock > \.sg-composer-dock__content \.sg-messagelist::after \{([^}]*)\}/)?.[1] ?? '';
    expect(decl(forced, 'background')).toBe('linear-gradient(0deg, Canvas var(--_dock-band), transparent 0)');
  });
});
