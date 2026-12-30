/* A pressed plain or neutral Button (#382, design-language.md 8.2): what the browser shows of it, in each theme and
   under the pointer, is measured in tests/e2e/spec/interact.spec.mjs and spec/message.spec.mjs; here, that the rules
   say so. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolve } from './hc';

const read = (f: string) => readFileSync(join(import.meta.dirname, '../styles', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const controls = read('controls.css'), data = ['charts', 'graphs', 'table', 'code', 'conversation'].map((f) => read(`${f}.css`)).join('\n');
const rules = (css: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim().replace(/\s+/g, ' '), body: m[2].trim().replace(/\s+/g, ' ') }));
const PRESSED = ':where(.sg-button--plain, .sg-button--neutral):where(button, [role="button"])[aria-pressed="true"]';

describe('a pressed plain or neutral Button (#382)', () => {
  it('holds the strong fill, a 1 px line in the tertiary label colour and label text, with a selector of one attribute', () => {
    const body = resolve(rules(controls).find((x) => x.selector === PRESSED)?.body, false);
    expect(body).toContain('background: var(--sg-fill-strong)');
    expect(body).toContain('color: var(--sg-label)');
    expect(body).toContain('box-shadow: var(--sg-selection-outline), inset 0 0 0 1px var(--sg-label-tertiary)');
    expect(body).toContain('--_sg-pressed: var(--sg-fill-strong)');
  });
  it('keeps the fill under the pointer and while pressed: the hover and active rules read --_sg-pressed', () => {
    for (const sel of ['.sg-button--plain:hover:not(:disabled):not([aria-disabled="true"])', '.sg-button--plain:active:not(:disabled):not([aria-disabled="true"])',
      '.sg-button--neutral:hover:not(:disabled):not([aria-disabled="true"])', '.sg-button-group > .sg-button:hover:not(:disabled):not([aria-disabled="true"])']) {
      expect(rules(controls).find((x) => x.selector === sel)?.body, sel).toMatch(/^background: var\(--_sg-pressed, /);
    }
  });
  it('takes the system selection colours in forced colours', () => {
    /* the forced-colours block after the rule, to its closing brace */
    const at = controls.indexOf('@media (forced-colors: active)', controls.indexOf(PRESSED)), open = controls.indexOf('{', at);
    let depth = 0, end = open;
    for (; end < controls.length; end++) { if (controls[end] === '{') depth++; else if (controls[end] === '}' && --depth === 0) break; }
    const fc = controls.slice(open + 1, end);
    expect(rules(fc).find((x) => x.selector.endsWith(PRESSED))?.body).toBe('--_sg-pressed: Highlight; forced-color-adjust: none; background: Highlight; color: HighlightText;');
  });
  it('is the one pressed look: message actions, CodeBlock and LogView keep no pressed fill of their own', () => {
    const own = rules(data).filter((x) => /\.sg-(message__actions|codeblock__button|logview__button)/.test(x.selector) && /\[aria-pressed="true"\]/.test(x.selector) && !x.selector.includes(':not([aria-pressed="true"])') && /background/.test(x.body));
    expect(own.map((x) => x.selector)).toEqual([]);
  });
});
