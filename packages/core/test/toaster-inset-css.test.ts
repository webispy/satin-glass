/* The toasts' distance from their edge (#600). --sg-toaster-inset is the app's, for a screen with a bar at the toasts'
   edge: a CSS length (76px). The stack starts that far in, never nearer than its own 12 px (16 px at the bottom) or
   the safe-area inset, and --_clear (the Toaster's own, past a modal's handles) adds to it. --_toast-inset, the Toaster's
   too, is read before the app's: 0px where a modal's handles cannot be cleared from the app's inset. The stylesheets
   only read the variable (never declare it), so a value on the Toaster or on the page's root is the one read. It is
   registered as an inherited length, 0 unless set: where @property is supported, a value that is no length leaves
   the stack where it was (without it, Firefox before 128, such a value makes the declaration invalid).
   Every rule for the stack in every Core stylesheet is read, nested in a conditional rule or not, so a later rule
   that placed it differently fails here. What `top` and `bottom` resolve to is a browser's to show
   (packages/react/test/toaster-inset.test.tsx lists the cases). */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(import.meta.dirname, '../styles');
const read = (file: string) => readFileSync(join(dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/* every innermost rule of a sheet (a rule inside @media or @supports comes with its own selector) */
const rulesOf = (sheet: string) => [...sheet.matchAll(/([^{};]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
/* every declaration of a rule, in order: [name, value] */
const decls = (body: string) => body.split(';').filter((d) => d.includes(':')).map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]);
const sheets = readdirSync(dir).filter((f) => f.endsWith('.css')).map((file) => ({ file, rules: rulesOf(read(file)) }));
/* the rules whose selector names the stack (.sg-toaster or .sg-toaster--bottom; not .sg-toast or another class that
   starts the same), in every sheet */
const NAMES = /\.sg-toaster(--bottom)?(?![\w-])/;
const stackRules = sheets.flatMap((s) => s.rules.filter((r) => !r.selector.startsWith('@') && NAMES.test(r.selector)).map((r) => ({ ...r, file: s.file })));
/* what can place a fixed box from its edge */
const PLACES = /^(top|bottom|inset|inset-block|inset-block-start|inset-block-end|margin|margin-top|margin-bottom|margin-block|margin-block-start|margin-block-end|transform|translate|position)$/;

describe('Toaster: the inset', () => {
  it('registered as an inherited length, 0 unless set', () => {
    const at = read('overlays.css').match(/@property --sg-toaster-inset\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(Object.fromEntries(decls(at))).toEqual({ syntax: '"<length>"', inherits: 'true', 'initial-value': '0px' });
  });
  it('the stack has its two rules in all the stylesheets, and what places it is declared once each', () => {
    /* (the third holds its right edge clear of a scrollbar the scroll lock hid, at either edge: nothing of its place from the top or the bottom) */
    /* (the pile's own rules, and the opened stack's height, scrolling and cut cards, are not about its place: they set none of it) */
    const pile = /\.sg-toast-pile|\[data-(open|sg-scrolls|sg-cut)\]/, own = stackRules.filter((r) => !pile.test(r.selector));
    expect(stackRules.filter((r) => pile.test(r.selector) && !r.selector.includes('.sg-toast-pile')).flatMap((r) => decls(r.body)).filter(([name]) => PLACES.test(name))).toEqual([]);
    expect(own.map((r) => `${r.file}: ${r.selector}`)).toEqual(['overlays.css: .sg-toaster', 'overlays.css: .sg-toaster--bottom', 'overlays.css: .sg-toaster, .sg-toaster--bottom']);
    expect(decls(own[2].body).map(([name]) => name)).toEqual(['right']);
    const placing = own.flatMap((r) => decls(r.body).filter(([name]) => PLACES.test(name)).map(([name, value]) => `${r.selector} { ${name}: ${value} }`));
    expect(placing).toEqual([
      '.sg-toaster { position: fixed }',
      /* at the top: the largest of 12 px, the inset (the Toaster's, else the app's) and the safe-area inset, then the Toaster's own move */
      '.sg-toaster { top: calc(max(12px, var(--_toast-inset, var(--sg-toaster-inset, 0px)), env(safe-area-inset-top)) + var(--_clear, 0px)) }',
      /* at the bottom: the same from the bottom edge, with its own 16 px */
      '.sg-toaster--bottom { top: auto }',
      '.sg-toaster--bottom { bottom: calc(max(16px, var(--_toast-inset, var(--sg-toaster-inset, 0px)), env(safe-area-inset-bottom)) + var(--_clear, 0px)) }',
    ]);
  });
  it('no rule in any stylesheet declares the app\'s variable or the Toaster\'s two', () => {
    const declaring = sheets.flatMap((s) => s.rules.filter((r) => !r.selector.startsWith('@property'))
      .flatMap((r) => decls(r.body).filter(([name]) => ['--sg-toaster-inset', '--_toast-inset', '--_clear'].includes(name)).map(([name]) => `${s.file}: ${r.selector} { ${name} }`)));
    expect(declaring).toEqual([]);
  });
});
