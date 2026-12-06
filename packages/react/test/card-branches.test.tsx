/* Card's three branches (#303): one native control or none. A plain card is a container that takes no action; an
   interactive one is a button whose body is phrasing content; one with a destination is a link. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRef, forwardRef, type AnchorHTMLAttributes } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act } from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { Card, CardBody, CardHeader, ThemeProvider } from '../src';

afterEach(cleanup);

describe('Card branches', () => {
  it('a plain card is a div, or the container `as` names, and passes on no click', () => {
    const on = vi.fn();
    const { container, rerender } = render(<Card {...({ onClick: on } as object)}><CardBody>x</CardBody></Card>);
    const root = container.firstElementChild as HTMLElement;
    expect(root.tagName).toBe('DIV'); expect(root.className).toBe('sg-card');
    fireEvent.click(root); expect(on).not.toHaveBeenCalled();
    expect(root.querySelector('.sg-card__body')!.tagName).toBe('DIV');
    rerender(<Card as="article" variant="outlined" aria-label="Report"><CardHeader title="Sales" /></Card>);
    const a = container.firstElementChild as HTMLElement;
    expect(a.tagName).toBe('ARTICLE'); expect(a.className).toBe('sg-card sg-card--outlined');
    expect(a.getAttribute('aria-label')).toBe('Report');
  });

  it('an interactive card is a type="button" whose body is a span; its own type wins; disabled holds the click', () => {
    const on = vi.fn();
    const { rerender } = render(<Card interactive onClick={on}><CardBody>Sunset Hill</CardBody></Card>);
    const b = screen.getByRole('button', { name: 'Sunset Hill' });
    expect(b.getAttribute('type')).toBe('button'); expect(b.className).toContain('sg-card--interactive');
    expect(b.querySelector('.sg-card__body')!.tagName).toBe('SPAN');
    expect(b.querySelector('div')).toBeNull();
    fireEvent.click(b); expect(on).toHaveBeenCalledTimes(1);
    rerender(<Card interactive type={undefined} onClick={on}><CardBody>Sunset Hill</CardBody></Card>);
    expect(b.getAttribute('type')).toBe('button');
    rerender(<Card interactive type="submit" disabled onClick={on}><CardBody>Sunset Hill</CardBody></Card>);
    expect(b.getAttribute('type')).toBe('submit');
    fireEvent.click(b); expect(on).toHaveBeenCalledTimes(1);
  });

  it('a card with href is a link: onClick runs first and can cancel, href="" is still a link, the body is a div', () => {
    const on = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
    const ref = { current: null as HTMLElement | null };
    render(<Card ref={ref} href="/places/1" onClick={on}><CardBody>Sunset Hill</CardBody></Card>);
    const a = screen.getByRole('link', { name: 'Sunset Hill' });
    expect(ref.current).toBe(a); expect(a.getAttribute('href')).toBe('/places/1');
    expect(a.className).toBe('sg-card sg-card--interactive'); expect(a.hasAttribute('type')).toBe(false);
    expect(a.querySelector('.sg-card__body')!.tagName).toBe('DIV');
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
    a.dispatchEvent(ev); expect(on).toHaveBeenCalled(); expect(ev.defaultPrevented).toBe(true);
    /* an empty href is still a destination: the card stays an <a> (React itself leaves an empty href out) */
    const { container } = render(<Card href="" interactive>Home</Card>);
    expect(container.firstElementChild!.tagName).toBe('A');
  });

  it('target=_blank: noopener and a new-tab description that is not part of the name; none for a download', () => {
    const { rerender } = render(<Card href="https://example.com" target="_blank" rel="opener external" aria-describedby="x">Docs</Card>);
    const a = screen.getByRole('link', { name: 'Docs' });
    expect(a.getAttribute('rel')).toBe('external noopener');
    const ids = a.getAttribute('aria-describedby')!.split(' ');
    expect(ids[0]).toBe('x');
    const notice = document.getElementById(ids[1])!;
    expect(notice.hidden).toBe(true); expect(a.contains(notice)).toBe(true); expect(notice.textContent).toBeTruthy();
    rerender(<Card href="/a.pdf" target="_blank" download labels={{ opensInNewTab: 'new tab' }}>File</Card>);
    expect(screen.getByRole('link', { name: 'File' }).getAttribute('aria-describedby')).toBeNull();
    rerender(<Card href="/b" target="_blank" labels={{ opensInNewTab: '새 탭에서 열림' }}>B</Card>);
    const b = screen.getByRole('link', { name: 'B' });
    expect(document.getElementById(b.getAttribute('aria-describedby')!)!.textContent).toBe('새 탭에서 열림');
  });

  it('an untyped caller: `as` naming a control is a div; a null component or an "a" without href is no link', () => {
    const { container, rerender } = render(<Card {...({ as: 'button', type: 'button' } as object)}>x</Card>);
    expect(container.firstElementChild!.tagName).toBe('DIV');
    rerender(<Card {...({ component: null } as object)}>x</Card>);
    expect(container.firstElementChild!.tagName).toBe('DIV');
    rerender(<Card {...({ component: 'a', href: undefined, interactive: true } as object)}>x</Card>);
    expect(container.firstElementChild!.tagName).toBe('BUTTON');
  });

  it('a router component renders the link with its own options; className and children stay functions', () => {
    type P = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'children'> & { to: string; className?: (s: { active: boolean }) => string; children?: (s: { active: boolean }) => React.ReactNode };
    const NavLink = forwardRef<HTMLAnchorElement, P>(function NavLink({ to, className, children, ...rest }, ref) {
      return <a ref={ref} href={to} className={className?.({ active: true })} {...rest}>{children?.({ active: true })}</a>;
    });
    const ref = createRef<HTMLElement>();
    render(<Card component={NavLink} ref={ref} to="/inbox" className={({ active }) => (active ? 'on' : '')}>{({ active }) => (active ? 'Inbox, open' : 'Inbox')}</Card>);
    const a = screen.getByRole('link', { name: 'Inbox, open' });
    expect(a.getAttribute('href')).toBe('/inbox'); expect(a.className).toBe('sg-card sg-card--interactive on');
    expect(ref.current).toBe(a);
  });

  it('server markup hydrates without a warning, the new-tab notice id included', async () => {
    const tree = (
      <ThemeProvider>
        <Card href="/x" target="_blank"><CardBody>X</CardBody></Card>
        <Card interactive><CardBody>Y</CardBody></Card>
        <Card as="section"><CardBody>Z</CardBody></Card>
      </ThemeProvider>
    );
    const html = renderToString(tree);
    expect(html).toContain('<span class="sg-card__body">Y</span>');
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => { root = hydrateRoot(host, tree, { onRecoverableError: (e) => { throw e; } }); });
      expect(err).not.toHaveBeenCalled();
    } finally { act(() => root?.unmount()); host.remove(); err.mockRestore(); }
  });
});

/* types: each wrong combination is a compile error (pnpm typecheck runs over the tests) */
() => {
  // @ts-expect-error a plain card takes no onClick
  <Card onClick={() => {}} />;
  // @ts-expect-error a link card cannot be disabled
  <Card href="/x" disabled />;
  // @ts-expect-error a link card is never interactive={false}
  <Card href="/x" interactive={false} />;
  // @ts-expect-error `as` names a container, not a control
  <Card as="button" />;
  // @ts-expect-error an interactive card has no `as`, even a container's
  <Card interactive as="article" onClick={() => {}} />;
  // @ts-expect-error a plain card has no type, also from a spread
  <Card {...{ className: 'x', type: 'submit' as const }} />;
  // @ts-expect-error a button card has no new-tab words
  <Card interactive labels={{ opensInNewTab: 'x' }} />;
};
