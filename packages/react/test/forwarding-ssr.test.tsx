/* M3 (#395): every component's markup with no extra props, as it was before forwarding was added, so the change
   adds nothing to an app that passes nothing (the snapshot was taken on main before the change). */
import { describe, it, expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import { render, cleanup } from '@testing-library/react';
import { version } from 'react';
import { fixtures } from './forwarding.fixtures';

/* React 18 and 19 write attributes in a different order: a snapshot each */
const R = `React ${version.split('.')[0]}`;

/* what differs from run to run: ids from useId (a global count, so the order of the tests shows in them; escaped
   too, inside derived ids) and Skeleton's clock-synchronised phase; the anchored overlays' anchor, made once and left in the page */
const ids = (html: string) => html
  .replace('<button id="fx-anchor"></button>', '')
  .replace(/[^\s"'#,]*(?:_(?:5f|3a)_?[Rr][0-9a-zA-Z]|_[Rr]_|«[Rr]|:[Rr][0-9a-zA-Z]+:)[^\s"',]*/g, '«id»')
  .replace(/--_sync:\s*-?[\d.]+ms/g, '--_sync: «t»');

/* attributes in a canonical order: their order carries nothing, and a spread moved before a component's own props
   changes it */
const canonical = (html: string) => {
  const t = document.createElement('template');
  t.innerHTML = html;
  for (const el of t.content.querySelectorAll('*')) {
    const attrs = [...el.attributes].map((a) => [a.name, a.value] as const).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    for (const [n] of attrs) el.removeAttribute(n);
    for (const [n, v] of attrs) el.setAttribute(n, v);
  }
  return t.innerHTML;
};

describe('markup without extra props', () => {
  for (const [name, fx] of Object.entries(fixtures)) {
    it(`${name}: server, ${R}`, () => { expect(canonical(ids(renderToString(fx({}))))).toMatchSnapshot(); });
    it(`${name}: client, ${R}`, () => {
      const { container } = render(fx({}));
      expect(canonical(ids(document.body.innerHTML))).toMatchSnapshot();
      void container;
      cleanup();
    });
  }
});
