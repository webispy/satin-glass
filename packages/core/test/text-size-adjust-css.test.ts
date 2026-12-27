// @vitest-environment node
/* Where lines may run past the screen, a phone's browser must not enlarge the text: a diff grew when its wrapping was
   turned off. No engine the e2e runs does this, so the rule itself is checked. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';

const css = readFileSync(join(import.meta.dirname, '../styles/data.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('text-size-adjust', () => {
  for (const part of ['.sg-codeblock__scroll', '.sg-logview__scroll', '.sg-diffview__scroll']) {
    it(`keeps the set size in ${part}`, () => {
      const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(([, sel, body]) => sel.split(',').some((s) => s.trim() === part) && /(^|[\s;])text-size-adjust:\s*100%/.test(body));
      expect(rule?.[2]).toMatch(/-webkit-text-size-adjust:\s*100%/);
    });
  }
});
