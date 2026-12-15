/* Tag (#547): the static span as before, the linked tag (an <a href> or a router's link), where it opens and what it
   says, and the three signatures. */
import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { createElement, createRef, forwardRef, type AnchorHTMLAttributes, type ComponentProps, type ForwardRefExoticComponent, type ReactNode, type RefAttributes } from 'react';
import { Tag, ThemeProvider, createTheme, type TagProps } from '../src';

const description = (el: Element) => (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? '').join(' ');

const RouterLink = forwardRef<HTMLAnchorElement, Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { to: string }>(function RouterLink({ to, ...rest }, ref) {
  return <a ref={ref} href={to} {...rest} />;
});
type NavState = { isActive: boolean };
const NavLink = forwardRef<HTMLAnchorElement, Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'className' | 'children'> & {
  to: string; className?: string | ((s: NavState) => string | undefined); children?: ReactNode | ((s: NavState) => ReactNode);
}>(function NavLink({ to, className, children, ...rest }, ref) {
  const s = { isActive: to === '/here' };
  return <a ref={ref} href={to} className={typeof className === 'function' ? className(s) : className} {...rest}>{typeof children === 'function' ? children(s) : children}</a>;
});
/* an icon component as icon sets write one: it passes its props on to the svg */
type Dest = { kind: 'home' } | { kind: 'item'; itemId: string };
const DestLink = forwardRef<HTMLAnchorElement, Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & Dest>(function DestLink(p, ref) {
  const { kind, ...rest } = p as Dest & Record<string, unknown>;
  delete rest.itemId;
  return <a ref={ref} href={kind === 'home' ? '/' : `/items/${(p as { itemId: string }).itemId}`} {...rest} />;
});
const Icon = (p: { 'aria-hidden'?: boolean }) => <svg data-icon="" {...p} />;

describe('Tag types', () => {
  it('holds the span, native link and router signatures apart', () => {
    const span = createRef<HTMLSpanElement>(), a = createRef<HTMLAnchorElement>();
    /* compiled, never rendered: the type errors are the test */
    const wrong = () => <>
      {/* @ts-expect-error a linked tag's ref is an anchor's */}
      <Tag href="/x" ref={span}>New</Tag>
      {/* @ts-expect-error a static tag has nowhere to open */}
      <Tag target="_blank">New</Tag>
      {/* @ts-expect-error labels are a linked tag's */}
      <Tag labels={{ opensInNewTab: 'x' }}>New</Tag>
      {/* @ts-expect-error a router link keeps its required options */}
      <Tag component={RouterLink}>Settings</Tag>
      {/* @ts-expect-error the tag draws its own children */}
      <Tag href="/x" dangerouslySetInnerHTML={{ __html: 'x' }}>New</Tag>
    </>;
    const right = () => <>
      <Tag ref={span} onClick={() => {}}>New</Tag>
      <Tag href="" ref={a} target="_blank" rel="external" labels={{ opensInNewTab: '새 창' }}>New</Tag>
      <Tag component={RouterLink} to="/settings" ref={a}>Settings</Tag>
      <Tag component={NavLink} to="/here" className={({ isActive }: NavState) => (isActive ? 'on' : undefined)}>{({ isActive }: NavState) => (isActive ? 'Here' : 'There')}</Tag>
    </>;
    expect([wrong, right].every((f) => typeof f === 'function')).toBe(true);
  });

  it('keeps each branch of a union of router props', () => {
    const wrong = () => <>
      {/* @ts-expect-error the item branch needs its itemId */}
      <Tag component={DestLink} kind="item">Item</Tag>
    </>;
    const right = () => <><Tag component={DestLink} kind="home">Home</Tag><Tag component={DestLink} kind="item" itemId="7">Item</Tag></>;
    expect([wrong, right].every((f) => typeof f === 'function')).toBe(true);
  });

  it('is the static span for createElement and ComponentProps, with a key and a displayName as before', () => {
    const keyed: ComponentProps<typeof Tag> = { key: 'status', children: 'New' };
    expect(keyed.key).toBe('status');
    expect(typeof Tag.displayName === 'string' || Tag.displayName === undefined).toBe(true);
    const exotic: ForwardRefExoticComponent<TagProps & RefAttributes<HTMLSpanElement>> = Tag;
    expect(exotic).toBe(Tag);
    const p: ComponentProps<typeof Tag> = { children: 'New', tone: 'accent' };
    expect(renderToString(createElement(Tag, p))).toBe('<span class="sg-tag" data-tone="accent"><span class="sg-tag__label">New</span></span>');
  });
});

describe('Tag', () => {
  it('renders the span it always did, with nothing set', () => {
    expect(renderToString(<Tag>배송 중</Tag>)).toBe('<span class="sg-tag" data-tone="neutral"><span class="sg-tag__label">배송 중</span></span>');
    expect(renderToString(<Tag variant="outline" icon={<Icon />} className="x" id="t">New</Tag>)).toBe('<span class="sg-tag sg-tag--outline x" data-tone="neutral" id="t"><svg data-icon=""></svg><span class="sg-tag__label">New</span></span>');
  });

  it('stays a span with onClick alone, and forwards the click and the span ref', () => {
    const onClick = vi.fn(), ref = createRef<HTMLSpanElement>();
    render(<Tag ref={ref} onClick={onClick}>New</Tag>);
    expect(ref.current?.tagName).toBe('SPAN');
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    fireEvent.click(ref.current!);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is a span without a destination at run time (an href left undefined or null)', () => {
    render(<><Tag href={undefined}>A</Tag><Tag {...({ href: null } as object)}>B</Tag></>);
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('links to its subject with href, on the server too: an anchor, named by the full label, the cue decorative', () => {
    const html = renderToString(<Tag href="/floors/2" tone="accent">2F agent loop</Tag>);
    expect(html).toMatch(/^<a data-tone="accent" href="\/floors\/2" class="sg-tag sg-tag--link"><span class="sg-tag__label">2F agent loop<\/span><svg class="sg-tag__chevron"[^>]* aria-hidden="true" focusable="false">/);
    expect(html).not.toMatch(/rel=|aria-describedby|hidden=""/);
    const ref = createRef<HTMLAnchorElement>();
    render(<Tag href="/floors/2" ref={ref}>2F agent loop with a long name</Tag>);
    const a = screen.getByRole('link', { name: '2F agent loop with a long name' });
    expect(a).toBe(ref.current);
    expect(a.getAttribute('href')).toBe('/floors/2');
  });

  it('counts an empty href as a destination', () => {
    const { container } = render(<Tag href="">Here</Tag>);
    const a = container.firstElementChild!;
    expect([a.tagName, a.getAttribute('href'), a.className]).toEqual(['A', '', 'sg-tag sg-tag--link']);
  });

  it('hides a linked tag\'s icon from screen readers in a span of its own, and leaves a static tag\'s as given', () => {
    const Bare = () => <span>STAR</span>;
    render(<><Tag href="/a" icon={<Icon />}>A</Tag><Tag href="/b" icon={<Bare />}>B</Tag><Tag href="/c" icon={<svg aria-hidden="false" data-own="" />}>C</Tag><Tag icon={<Icon />}>D</Tag></>);
    expect(screen.getAllByRole('link').map((a) => a.firstElementChild!.outerHTML.replace(/<svg.*/, '…'))).toEqual(['<span class="sg-tag__icon" aria-hidden="true">…', '<span class="sg-tag__icon" aria-hidden="true"><span>STAR</span></span>', '<span class="sg-tag__icon" aria-hidden="true">…']);
    expect(screen.getAllByRole('link').map((a) => a.textContent === a.querySelector('.sg-tag__label')!.textContent ? null : a.querySelector('.sg-tag__label')!.textContent)).toEqual([null, 'B', null]);
    expect(screen.getByRole('link', { name: 'B' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'C' })).toBeTruthy();
    expect(screen.getByText('D').parentElement!.firstElementChild!.outerHTML).toBe('<svg data-icon=""></svg>');
  });

  it('says a new tab or window opens when target is _blank (in any case), as a Link does', () => {
    render(<Tag href="https://example.com" target="_BLANK" rel="opener external" aria-describedby="own">Docs</Tag>);
    const a = screen.getByRole('link', { name: 'Docs' });
    expect(a.getAttribute('rel')).toBe('external noopener');
    expect(a.querySelector('svg.sg-tag__arrow')).not.toBeNull();
    expect(a.querySelector('svg.sg-tag__chevron')).toBeNull();
    const [own, notice] = a.getAttribute('aria-describedby')!.split(' ');
    expect(own).toBe('own');
    expect(notice).toMatch(/^sg-tag-.*-new$/);
    expect(document.getElementById(notice)!.textContent).toBe('opens in a new tab or window');
  });

  it('announces nothing for a download', () => {
    render(<Tag href="/a.pdf" target="_blank" download>PDF</Tag>);
    expect(screen.getByRole('link').hasAttribute('aria-describedby')).toBe(false);
  });

  it('takes its own words, then the theme\'s locale, and marks the built-in English under a locale without words', () => {
    const notice = () => document.getElementById(screen.getByRole('link').getAttribute('aria-describedby')!)!;
    const { rerender } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Tag href="/x" target="_blank">보고서</Tag></ThemeProvider>);
    expect([notice().textContent, notice().getAttribute('lang')]).toEqual(['새 탭 또는 창에서 열림', null]);
    rerender(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Tag href="/x" target="_blank" labels={{ opensInNewTab: '새 창' }}>보고서</Tag></ThemeProvider>);
    expect(notice().textContent).toBe('새 창');
    rerender(<ThemeProvider theme={createTheme({ locale: 'ja-JP' })}><Tag href="/x" target="_blank">報告</Tag></ThemeProvider>);
    expect([notice().textContent, notice().getAttribute('lang')]).toEqual(['opens in a new tab or window', 'en-US']);
    rerender(<ThemeProvider theme={createTheme({ locale: 'ja-JP', messages: { opensInNewTab: '新しいタブで開きます' } })}><Tag href="/x" target="_blank">報告</Tag></ThemeProvider>);
    expect([notice().textContent, notice().getAttribute('lang')]).toEqual(['新しいタブで開きます', null]);
  });

  it('hydrates what the server wrote: the same notice id and description, and no recoverable error', async () => {
    const tree = <div><Tag href="/x" target="_blank">X</Tag><Tag href="/y" target="_blank" aria-describedby="own">Y</Tag></div>;
    const host = document.createElement('div');
    host.innerHTML = renderToString(tree);
    document.body.append(host);
    const before = [...host.querySelectorAll('a')].map((a) => a.getAttribute('aria-describedby'));
    const errors: unknown[] = [];
    await act(async () => { hydrateRoot(host, tree, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    const links = [...host.querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('aria-describedby'))).toEqual(before);
    host.remove();
    expect(links.map((a) => a.getAttribute('aria-describedby')!.split(' ').length)).toEqual([1, 2]);
    expect(links.map((a) => a.querySelector('[hidden]')!.textContent)).toEqual(['opens in a new tab or window', 'opens in a new tab or window']);
  });

  it('leaves the ids React gives to what a static tag holds as they were (a static tag calls no hooks)', () => {
    const html = renderToString(<Tag><span>a</span></Tag>) + renderToString(<div><Tag>t</Tag><span /></div>);
    expect(html).not.toMatch(/id=/);
    const inside = renderToString(<div><Tag>x</Tag><Tag href="/x" target="_blank">y</Tag></div>);
    const plain = renderToString(<div><span className="sg-tag" data-tone="neutral"><span className="sg-tag__label">x</span></span><Tag href="/x" target="_blank">y</Tag></div>);
    expect(inside).toBe(plain);
  });

  it('renders through a router link, with its options, the classes and the anchor ref', () => {
    const ref = createRef<HTMLAnchorElement>();
    render(<Tag component={RouterLink} to="/floors/2" ref={ref} tone="info" variant="outline" target="_blank">2F</Tag>);
    const a = screen.getByRole('link', { name: '2F' });
    expect(a).toBe(ref.current);
    expect([a.getAttribute('href'), a.className, a.dataset.tone, a.getAttribute('rel')]).toEqual(['/floors/2', 'sg-tag sg-tag--outline sg-tag--link', 'info', 'noopener']);
    expect(description(a)).toBe('opens in a new tab or window');
  });

  it('keeps a NavLink\'s className and children as functions of its state', () => {
    render(<><Tag component={NavLink} to="/here" className={({ isActive }: NavState) => (isActive ? 'on' : undefined)}>{({ isActive }: NavState) => (isActive ? 'Here (current)' : 'Here')}</Tag>
      <Tag component={NavLink} to="/there" className="x">{() => 'There'}</Tag></>);
    const here = screen.getByRole('link', { name: 'Here (current)' });
    expect(here.className).toBe('sg-tag sg-tag--link on');
    expect(here.querySelector('.sg-tag__label')!.textContent).toBe('Here (current)');
    expect(screen.getByRole('link', { name: 'There' }).className).toBe('sg-tag sg-tag--link x');
  });

  it('is a native link to the keyboard (Tab and Enter): a tab stop with no role or key handling of its own', () => {
    const onKeyDown = vi.fn();
    render(<Tag href="/x" onKeyDown={onKeyDown}>X</Tag>);
    const a = screen.getByRole('link');
    expect(a.tabIndex).toBe(0);
    expect(a.hasAttribute('role')).toBe(false);
    fireEvent.keyDown(a, { key: ' ' });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });
});
