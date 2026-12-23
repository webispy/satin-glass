/* An empty `href` is a link to this document, in every component that takes one. */
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { Breadcrumbs, List, ListItem } from '../src';

/* (Testing Library's role query does not take an empty href for a link) */
const linksIn = (c: HTMLElement) => [...c.querySelectorAll<HTMLAnchorElement>('a[href]')];

it('ListItem: href="" is a link, with onClick or without', () => {
  const onClick = vi.fn();
  const { container } = render(<List><ListItem title="Here" href="" /><ListItem title="Pressed" href="" onClick={onClick} /><ListItem title="Plain" /><ListItem title="Button" onClick={() => {}} /></List>);
  const links = linksIn(container);
  expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([['Here', ''], ['Pressed', '']]);
  links[1].click();
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Button']);
  expect(screen.getByText('Plain').closest('a, button')).toBeNull();
});

it('Breadcrumbs: a level with href="" is a link; a script address is still none', () => {
  const { container } = render(<Breadcrumbs items={[{ label: 'Here', href: '' }, { label: 'Script', href: 'javascript:void 0' }, { label: 'Now' }]} />);
  expect(linksIn(container).map((l) => [l.textContent, l.getAttribute('href')])).toEqual([['Here', '']]);
});

it('Breadcrumbs: a focused level that becomes a link with href="", or stops being one, keeps the focus', () => {
  const trail = (href?: string) => <Breadcrumbs items={[{ label: 'Here', href, onClick: () => {} }, { label: 'Now' }]} />;
  const { container, rerender } = render(trail());
  const level = () => container.querySelector<HTMLElement>('.sg-crumb__item:is(a, button)')!;
  level().focus();
  for (const href of ['', undefined]) {
    rerender(trail(href));
    expect(level().tagName).toBe(href === '' ? 'A' : 'BUTTON');
    expect(document.activeElement).toBe(level());
  }
});
