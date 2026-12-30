/* #823 (R-504): the links the library makes go through the app's own link component, set once on a ThemeProvider */
// components: ThemeProvider, Link, Button, IconButton, Card, Tag, ListItem, SidebarItem, MenuItem, Breadcrumbs, AttachmentCard, SourceList, Citation
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, forwardRef, type ReactElement, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { AttachmentCard, Breadcrumbs, Button, Card, IconButton, Link, List, ListItem, Menu, MenuItem, SidebarItem, SourceList, Tag, ThemeProvider, type LinkComponent, type LinkComponentAttributes } from '../src';

const went = vi.fn();
/* as a router's link does: its own <a>, the app's onClick first, a plain click taken, and a prefetch beside it */
const Router = forwardRef<HTMLAnchorElement, LinkComponentAttributes>(function Router({ href, onClick, ...rest }, ref) {
  return <><a ref={ref} {...rest} href={href} data-routed="" onClick={(e) => {
    onClick?.(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    e.preventDefault(); went(href);
  }} /><link rel="prefetch" href={href} /></>;
});
const AT = new DOMRect(0, 0, 10, 10), noop = () => {}, icon = <svg />;
const under = (ui: ReactNode, link: LinkComponent = Router) => <ThemeProvider linkComponent={link}>{ui}</ThemeProvider>;
const routed = (name: string) => screen.getByText(name).closest('a')!.hasAttribute('data-routed');
beforeEach(() => went.mockClear());
afterEach(cleanup);

const ALL: [string, (href: string, more?: object) => ReactElement][] = [
  ['Link', (href, more) => <Link href={href} {...more}>Go</Link>],
  ['Button', (href, more) => <Button href={href} {...more}>Go</Button>],
  ['IconButton', (href, more) => <IconButton href={href} icon={<b>Go</b>} label="Go" {...more} />],
  ['Card', (href, more) => <Card href={href} {...more}>Go</Card>],
  ['Tag', (href, more) => <Tag href={href} {...more}>Go</Tag>],
  ['ListItem', (href, more) => <List><ListItem href={href} title="Go" {...more} /></List>],
  ['SidebarItem', (href, more) => <SidebarItem href={href} {...more}>Go</SidebarItem>],
  ['MenuItem', (href, more) => <Menu open onClose={noop} anchor={AT} aria-label="m"><MenuItem href={href} {...more}>Go</MenuItem></Menu>],
];

describe.each(ALL)('%s', (_, ui) => {
  it('goes through it for a path, as the <a> it replaces', () => {
    const attrs = () => Object.fromEntries([...screen.getByText('Go').closest('a')!.attributes].filter((a) => a.name !== 'data-routed').map((a) => [a.name, a.value.replace(/_r_\w+_|:r\w+:/g, '')]));
    const more = { 'data-x': '1', id: 'x', lang: 'de', 'aria-describedby': 'd' };
    render(<ThemeProvider>{ui('/inbox', more)}</ThemeProvider>); const native = attrs(); expect(routed('Go')).toBe(false); cleanup();
    const ref = createRef<HTMLElement>(), onClick = vi.fn();
    render(under(ui('/inbox', { ...more, ref, onClick })));
    expect(routed('Go')).toBe(true); expect(attrs()).toEqual(native);
    expect(ref.current).toBe(screen.getByText('Go').closest('a'));
    fireEvent.click(screen.getByText('Go'));
    expect(onClick).toHaveBeenCalledTimes(1); expect(went.mock.calls).toEqual([['/inbox']]);
  });
  it('stays native for another address, another window and a download', () => {
    for (const href of ['https://example.com/', 'mailto:a@b.c', '//example.com', '/\\example.com', '/\t/example.com', ' //example.com', ' /inbox', '#part', '?q=1', './x', 'x', '']) { render(under(ui(href))); expect([href, routed('Go')]).toEqual([href, false]); cleanup(); }
    for (const more of [{ target: '_blank' }, { target: 'side' }, { target: '_SELF' }, { download: true }, { download: '' }]) { render(under(ui('/file', more))); expect([more, routed('Go')]).toEqual([more, false]); cleanup(); }
    for (const more of [{ target: '_self' }, { download: false }]) { render(under(ui('/file', more))); expect([more, routed('Go')]).toEqual([more, true]); cleanup(); }
  });
});

it('the nearest provider decides; one without the option takes the outer one, and "a" goes back', () => {
  render(under(<>
    <ThemeProvider><Link href="/a">Inherits</Link></ThemeProvider>
    <ThemeProvider linkComponent="a"><Link href="/a">Native</Link></ThemeProvider>
  </>));
  expect([routed('Inherits'), routed('Native')]).toEqual([true, false]);
});

it('a component of its own comes first, "a" and "button" too', () => {
  const Own = (p: { to: string; children?: ReactNode }) => <a data-own="" href={p.to}>{p.children}</a>;
  render(under(<><Link component={Own} to="/x">Own</Link><Link component="a" href="/x">Plain</Link><Card component="a" href="/x">Card</Card><Tag component="a" href="/x">Tag</Tag><Button component="a" href="/x">Button</Button></>));
  expect(screen.getByText('Own').hasAttribute('data-own')).toBe(true);
  for (const n of ['Plain', 'Card', 'Tag', 'Button']) expect([n, routed(n)]).toEqual([n, false]);
});

it('files and sources stay native: their addresses come from data', () => {
  render(under(<><AttachmentCard name="report.pdf" href="/files/1" /><SourceList sources={[{ id: '1', title: 'Doc', url: '/docs' }]} linkProps={{ component: undefined } as object} /></>));
  expect(document.querySelectorAll('a')).toHaveLength(2); expect(document.querySelector('[data-routed]')).toBeNull();
});

it('Breadcrumbs: every level with a path, in the trail and in the folded menu, but no script', () => {
  const items = ['Home', 'One', 'Two', 'Three', 'Here'].map((label, i) => ({ label, href: `/${i}` }));
  render(under(<Breadcrumbs items={[{ label: 'Bad', href: 'javascript:x' }, ...items]} maxItems={3} />));
  expect(routed('Three')).toBe(true); expect(screen.getByText('Bad').closest('a')).toBeNull();
  fireEvent.click(screen.getByRole('button', { expanded: false }));
  const item = screen.getAllByRole('menuitem').find((e) => e.tagName === 'A')!;
  expect(item.hasAttribute('data-routed')).toBe(true);
  fireEvent.click(item); expect(went).toHaveBeenCalledWith(item.getAttribute('href'));
  expect(screen.getByText('Here').closest('a')).toBeNull();
});

it('Breadcrumbs: a focused level that comes to be drawn by it keeps the focus', () => {
  const at = (link: LinkComponent) => under(<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Here' }]} />, link);
  const r = render(at('a')); screen.getByText('Home').closest('a')!.focus();
  const Other = forwardRef<HTMLAnchorElement, LinkComponentAttributes>((p, ref) => <a ref={ref} {...p} data-other="" />);
  for (const [link, is] of [[Router, 'data-routed'], [Other, 'data-other'], ['a', 'href']] as const) {
    r.rerender(at(link)); const a = screen.getByText('Home').closest('a')!;
    expect(a.hasAttribute(is)).toBe(true); expect(document.activeElement).toBe(a);
  }
});

it('MenuItem: Space goes through it, a modifier is left to the browser, and the app can keep the menu open', () => {
  const onClose = vi.fn();
  const at = (more: object) => under(<Menu open onClose={onClose} anchor={AT} aria-label="m"><MenuItem href="/a" {...more}>Go</MenuItem></Menu>);
  const r = render(at({}));
  const el = screen.getByRole('menuitem'); act(() => el.focus());
  fireEvent.keyDown(el, { key: ' ' }); fireEvent.keyUp(el, { key: ' ' });
  expect(went).toHaveBeenCalledTimes(1); expect(onClose).toHaveBeenCalledTimes(1);
  fireEvent.click(el, { metaKey: true }); expect(went).toHaveBeenCalledTimes(1);
  r.rerender(at({ onClick: (e: Event) => e.preventDefault() })); onClose.mockClear();
  fireEvent.click(el); expect(went).toHaveBeenCalledTimes(1); expect(onClose).not.toHaveBeenCalled();
});

it.each([
  ['MenuItem', (off: boolean): ReactElement => <Menu open onClose={noop} anchor={AT} aria-label="m"><MenuItem href="/a" disabled={off}>Go</MenuItem></Menu>],
  ['Button', (off: boolean) => <Button href="/a" loading={off}>Go</Button>],
  ['IconButton', (off: boolean) => <IconButton href="/a" disabled={off} icon={<b>Go</b>} label="Go" />],
] as const)('%s: unavailable, it is a native link with no address, and a menu item keeps the focus through the change', (name, ui) => {
  const r = render(under(ui(false))), link = () => screen.getByText('Go').closest('a')!;
  act(() => link().focus()); expect(document.activeElement).toBe(link());
  r.rerender(under(ui(true)));
  expect([routed('Go'), link().hasAttribute('href'), link().getAttribute('aria-disabled')]).toEqual([false, false, 'true']);
  if (name === 'MenuItem') expect(document.activeElement).toBe(link());
  r.rerender(under(ui(false))); expect(routed('Go')).toBe(true); if (name === 'MenuItem') expect(document.activeElement).toBe(link());
});

it('ListItem: a disabled link row is still followed, through it', () => {
  const onClick = vi.fn(); render(under(<List><ListItem href="/a" title="Go" disabled onClick={onClick} /></List>));
  fireEvent.click(screen.getByText('Go')); expect(went).toHaveBeenCalledTimes(1); expect(onClick).not.toHaveBeenCalled();
});

it('the server draws the same, and the page takes it over without a word', async () => {
  const ui = under(<>{ALL.filter(([n]) => n !== 'MenuItem').map(([n, f]) => <div key={n}>{f('/inbox')}</div>)}<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Here' }]} /></>);
  const box = document.body.appendChild(document.createElement('div')); box.innerHTML = renderToString(ui);
  expect(box.querySelectorAll('a[data-routed]')).toHaveLength(ALL.length);
  const error = vi.spyOn(console, 'error').mockImplementation(noop), root = await act(async () => hydrateRoot(box, ui));
  expect(error).not.toHaveBeenCalled(); error.mockRestore(); act(() => root.unmount()); box.remove();
});
