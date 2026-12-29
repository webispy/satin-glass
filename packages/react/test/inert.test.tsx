/* `inert` under React 18 and 19 (#161): React 18 drops a boolean `inert`, so every component writes it through
   INERT (src/inert.ts). Whether Tab skips a closed region is checked in the browser, in tests/e2e/spec/data.spec.mjs. */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { Accordion } from '../src';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '../src');
const items = [{ value: 'a', title: 'A', content: 'aa' }, { value: 'b', title: 'B', content: 'bb' }];

describe('inert', () => {
  it('every inert a component writes in JSX goes through INERT, never a boolean', () => {
    /* read as syntax, not text: an inert attribute (shorthand or with a value) or an inert key in a spread object, in
       every .tsx under src; its value must name INERT */
    const uses: string[] = [];
    const names = (n: ts.Node): boolean => (ts.isIdentifier(n) && n.text === 'INERT') || !!ts.forEachChild(n, (c) => names(c) || undefined);
    for (const f of readdirSync(SRC, { recursive: true }) as string[]) {
      if (!f.endsWith('.tsx')) continue;
      const file = ts.createSourceFile(f, readFileSync(join(SRC, f), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const at = (n: ts.Node) => `${f}:${file.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
      const visit = (n: ts.Node): void => {
        if (ts.isJsxAttribute(n) && n.name.getText(file) === 'inert') uses.push(`${at(n)} ${n.initializer && names(n.initializer) ? 'INERT' : n.getText(file)}`);
        if (ts.isJsxSpreadAttribute(n)) {
          const keys = (o: ts.Node): void => {
            if ((ts.isPropertyAssignment(o) || ts.isShorthandPropertyAssignment(o)) && o.name.getText(file) === 'inert')
              uses.push(`${at(o)} ${ts.isPropertyAssignment(o) && names(o.initializer) ? 'INERT' : o.getText(file)}`);
            ts.forEachChild(o, keys);
          };
          keys(n.expression);
        }
        ts.forEachChild(n, visit);
      };
      visit(file);
    }
    expect(uses.length).toBeGreaterThanOrEqual(3);   /* Accordion, NavigationStack, Thinking */
    expect(uses.filter((u) => !u.endsWith(' INERT'))).toEqual([]);
  });
  it('Accordion: a closed region carries the attribute, on the server and in the browser; an open one does not', () => {
    expect(renderToString(createElement(Accordion, { items, defaultValue: ['a'] }))).toMatch(/aria-labelledby="[^"]*-b1" class="sg-accordion__region" inert=""/);
    render(<Accordion items={items} defaultExpanded={['a']} />);
    const regions = () => [...document.querySelectorAll('.sg-accordion__region')].map((r) => r.getAttribute('inert'));
    expect(regions()).toEqual([null, '']);
    fireEvent.click(screen.getByRole('button', { name: 'B' }));
    expect(regions()).toEqual([null, null]);
  });
});
