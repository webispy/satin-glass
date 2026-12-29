/* Accordion's look (#221): flush by default, inset on request, a class on its own root only. */
import { describe, it, expect, afterEach } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { render, cleanup } from '@testing-library/react';
import { Accordion } from '../src';

afterEach(cleanup);
const items = [{ value: 'a', title: 'A', content: 'x' }];

describe('Accordion variant', () => {
  it('is flush when left out, inset when asked, the same on the server', () => {
    const { container, rerender } = render(<Accordion items={items} />);
    expect(container.firstElementChild!.className).toBe('sg-accordion');
    rerender(<Accordion items={items} variant="inset" className="mine" />);
    expect(container.firstElementChild!.className).toBe('sg-accordion sg-accordion--inset mine');
    expect(renderToString(createElement(Accordion, { items, variant: 'inset' }))).toContain('class="sg-accordion sg-accordion--inset"');
  });
  /* the CSS reaches only the root's own items (child combinators): tests/e2e/spec/v05.spec.mjs checks the computed
     style */
  it('a nested accordion keeps its own class', () => {
    const { container } = render(<Accordion variant="inset" defaultExpanded={['a']} items={[{ value: 'a', title: 'A', content: <Accordion items={items} /> }]} />);
    const [outer, inner] = container.querySelectorAll('.sg-accordion');
    expect(outer.classList.contains('sg-accordion--inset')).toBe(true);
    expect(inner.classList.contains('sg-accordion--inset')).toBe(false);
  });
});
