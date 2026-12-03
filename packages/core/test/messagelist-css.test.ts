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

describe('ComposerDock: what the room written on the dock may not feed back into', () => {
  it('the content gives the dock no size of its own (size containment), so the dock\'s measure never resizes the dock', () => {
    expect(decl(rule('.sg-composer-dock__content'), 'contain')).toBe('size');
  });
  it('the solid band (reduced transparency, forced colours) stops at the card while the content above is hidden', () => {
    const fade = rule('.sg-composer-dock__fade');
    expect(decl(fade, '--_dock-band')).toBe('var(--_dock-band-at, var(--sg-messagelist-end-inset))');
    expect(decl(fade, '--_dock-rt-fade')).toBe('var(--_rt) linear-gradient(0deg, var(--_dock-c) var(--_dock-band), transparent 0)');
    const band = rules.find((r) => r.selector.endsWith(':has(> .sg-composer-dock__content .sg-messagelist[data-jump])') && decl(r.body, '--_dock-band-at'));
    expect(band?.selector.startsWith('.sg-composer-dock:not([data-sg-above-held]')).toBe(true);
  });
});
