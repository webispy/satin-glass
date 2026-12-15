/* Prose (#14): the class it sets, its size, the element it renders, and that it adds nothing else (no role, name or
   words). How the text looks is measured in the browser in tests/e2e/spec/prose.spec.mjs. */
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { createRef } from 'react';
import { Prose } from '../src';

describe('Prose', () => {
  it('the call with nothing set: a div with the class sg-prose, the children as they are', () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<Prose ref={ref}><h2>Title</h2><p>Text</p></Prose>);
    const root = container.firstElementChild!;
    expect([root.tagName, root.className, ref.current]).toEqual(['DIV', 'sg-prose', root]);
    expect(root.innerHTML).toBe('<h2>Title</h2><p>Text</p>');
    /* no role, name or live region of its own */
    expect([root.getAttribute('role'), root.getAttribute('aria-label'), root.getAttribute('aria-live')]).toEqual([null, null, null]);
  });
  it('size="sm" adds sg-prose--sm; the app’s class and attributes are kept', () => {
    const { container } = render(<Prose size="sm" className="answer" lang="ko" dir="rtl" data-x="1">x</Prose>);
    const root = container.firstElementChild!;
    expect(root.className).toBe('sg-prose sg-prose--sm answer');
    expect([root.getAttribute('lang'), root.getAttribute('dir'), root.getAttribute('data-x'), root.hasAttribute('size')]).toEqual(['ko', 'rtl', '1', false]);
  });
  it('as renders another element and takes its attributes', () => {
    const { container } = render(<Prose as="article" aria-labelledby="t"><h2 id="t">T</h2></Prose>);
    const root = container.firstElementChild!;
    expect([root.tagName, root.getAttribute('aria-labelledby')]).toEqual(['ARTICLE', 't']);
  });
  it('dangerouslySetInnerHTML passes through: HTML from a renderer', () => {
    const { container } = render(<Prose dangerouslySetInnerHTML={{ __html: '<p>a <code>b</code></p>' }} />);
    expect(container.querySelector('.sg-prose')!.innerHTML).toBe('<p>a <code>b</code></p>');
  });
  it('server markup is the same as the first client render', () => {
    const el = <Prose as="section" size="sm"><p>Hello</p></Prose>;
    const html = renderToString(el);
    const { container } = render(el);
    expect(html).toBe(container.innerHTML);
  });
});

/* the ref follows `as` (types only, checked by pnpm typecheck): a div's by default, an article's, an svg's */
export const refTypes = () => [
  <Prose key="d" ref={createRef<HTMLDivElement>()} />,
  <Prose key="a" as="article" ref={createRef<HTMLElement>()} />,
  <Prose key="s" as="svg" ref={createRef<SVGSVGElement>()} />,
];
