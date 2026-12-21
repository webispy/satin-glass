/* MenuItem with href (#623): a link item, an <a role="menuitem">, so a menu row that goes somewhere has a link's own
   actions (its context menu, a middle click, dragging the address). Choosing it asks the menu to close and leaves the
   following to the browser; the app's onClick first can keep both from happening. Space chooses it as it does a
   button item; disabled, it has no address; inside a radio group it is a radio, and `checked` does not make it one. */
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { createRef, forwardRef, type ComponentProps, type ReactElement } from 'react';
import { Menu, MenuItem, MenuRadioGroup, type MenuItemProps } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const AT = new DOMRect(0, 0, 10, 10);
const press = (el: Element, init: MouseEventInit = {}, type = 'click') => { const e = new MouseEvent(type, { bubbles: true, cancelable: true, button: type === 'auxclick' ? 1 : 0, ...init }); act(() => { el.dispatchEvent(e); }); return !e.defaultPrevented; };

it('an <a> with the menu item\'s role, out of the tab order, its ref the anchor; the same on the server', () => {
  const ref = createRef<HTMLAnchorElement>();
  render(<Menu open onClose={() => {}} anchor={AT} aria-label="m"><MenuItem ref={ref} href="/docs" hint="⌘D">Docs</MenuItem></Menu>);
  const a = screen.getByRole('menuitem', { name: /Docs/ });
  expect([a.tagName, a.getAttribute('href'), a.getAttribute('tabindex'), a.hasAttribute('aria-checked'), ref.current]).toEqual(['A', '/docs', '-1', false, a]);
  expect(a.className).toBe('sg-menu__item');
  expect(renderToString(<MenuItem href="/docs">Docs</MenuItem>)).toMatch(/^<a role="menuitem"[^>]* href="\/docs"/);
});

it('chosen: the app\'s onClick first, then the menu asks to close and onSelect runs; the click is left to the browser', () => {
  const order: string[] = [];
  render(<Menu open onClose={(r) => order.push(`close ${r}`)} anchor={AT} aria-label="m">
    <MenuItem href="#a" onClick={() => order.push('click')} onSelect={() => order.push('select')}>A</MenuItem>
  </Menu>);
  expect(press(screen.getByRole('menuitem', { name: 'A' }))).toBe(true);
  expect(order).toEqual(['click', 'close select', 'select']);
});

it('a modifier key\'s click is chosen too (the browser opens its tab); an onClick that prevents it keeps the menu open and the link not followed', () => {
  const close = vi.fn(), opened = vi.spyOn(window, 'open').mockImplementation(() => null);
  const { rerender } = render(<Menu open onClose={close} anchor={AT} aria-label="m"><MenuItem href="#a">A</MenuItem></Menu>);
  for (const key of ['ctrlKey', 'metaKey', 'shiftKey']) expect(press(screen.getByRole('menuitem'), { [key]: true })).toBe(true);
  expect([close.mock.calls.length, opened.mock.calls.length]).toEqual([3, 0]);
  close.mockClear();
  rerender(<Menu open onClose={close} anchor={AT} aria-label="m"><MenuItem href="#a" onClick={(e) => e.preventDefault()}>A</MenuItem></Menu>);
  expect(press(screen.getByRole('menuitem'))).toBe(false);
  expect(close).not.toHaveBeenCalled();
});

it('a middle click is the browser\'s alone: the menu stays open, nothing is chosen', () => {
  const close = vi.fn(), chosen = vi.fn();
  render(<Menu open onClose={close} anchor={AT} aria-label="m"><MenuItem href="#a" onSelect={chosen}>A</MenuItem></Menu>);
  expect(press(screen.getByRole('menuitem'), {}, 'auxclick')).toBe(true);
  expect([close.mock.calls.length, chosen.mock.calls.length]).toEqual([0, 0]);
});

it('Space chooses it once when let go on it (the page does not scroll; a held key\'s repeats do nothing); Enter is the link\'s own', () => {
  const clicks = vi.fn(), close = vi.fn();
  render(<Menu open onClose={close} anchor={AT} aria-label="m"><MenuItem href="#a" onClick={clicks}>A</MenuItem><MenuItem>B</MenuItem></Menu>);
  const a = screen.getByRole('menuitem', { name: 'A' });
  act(() => a.focus());
  expect(fireEvent.keyDown(a, { key: ' ' })).toBe(false);
  expect(fireEvent.keyDown(a, { key: ' ', repeat: true })).toBe(false);
  fireEvent.keyUp(a, { key: ' ' });
  fireEvent.keyUp(a, { key: ' ' });
  expect([clicks.mock.calls.length, close.mock.calls.length]).toEqual([1, 1]);
  /* Enter is not taken: the browser follows the link and fires its click */
  expect(fireEvent.keyDown(a, { key: 'Enter' })).toBe(true);
  /* let go somewhere else: not chosen, then or later */
  fireEvent.keyDown(a, { key: ' ' });
  const b = screen.getByRole('menuitem', { name: 'B' });
  act(() => b.focus());
  fireEvent.keyUp(b, { key: ' ' });
  act(() => a.focus());
  fireEvent.keyUp(a, { key: ' ' });
  expect(clicks).toHaveBeenCalledTimes(1);
});

it('an app\'s onKeyDown that prevents Space keeps it from choosing', () => {
  const clicks = vi.fn();
  render(<Menu open onClose={() => {}} anchor={AT} aria-label="m"><MenuItem href="#a" onClick={clicks} onKeyDown={(e) => { if (e.key === ' ') e.preventDefault(); }}>A</MenuItem></Menu>);
  const a = screen.getByRole('menuitem');
  act(() => a.focus());
  fireEvent.keyDown(a, { key: ' ' }); fireEvent.keyUp(a, { key: ' ' });
  expect(clicks).not.toHaveBeenCalled();
});

it('disabled: no address to follow by any way, inert (its handlers and what is around it hear nothing), and still the menu item it was', () => {
  const on = vi.fn(), aux = vi.fn(), around = vi.fn(), close = vi.fn();
  render(<div onClick={around} onAuxClick={around}><Menu open onClose={close} anchor={AT} aria-label="m"><MenuItem href="/x" target="_blank" rel="noopener" download disabled onClick={on} onAuxClick={aux}>X</MenuItem></Menu></div>);
  const a = screen.getByRole('menuitem');
  expect([a.tagName, a.getAttribute('aria-disabled'), ...['href', 'target', 'rel', 'download', 'aria-describedby'].map((n) => a.hasAttribute(n))]).toEqual(['A', 'true', false, false, false, false, false]);
  expect(press(a)).toBe(false);
  expect(press(a, {}, 'auxclick')).toBe(false);
  act(() => a.focus()); fireEvent.keyDown(a, { key: ' ' }); fireEvent.keyUp(a, { key: ' ' });
  expect([on, aux, around, close].map((f) => f.mock.calls.length)).toEqual([0, 0, 0, 0]);
});

it('disabled: a new tab is not described; and a Space pressed while disabled does not choose it once enabled', () => {
  const on = vi.fn();
  const ui = (off: boolean) => <Menu open onClose={() => {}} anchor={AT} aria-label="m"><MenuItem href="/x" target="_blank" disabled={off} onClick={on}>X</MenuItem></Menu>;
  const { rerender } = render(ui(true));
  const a = screen.getByRole('menuitem');
  expect(a.hasAttribute('aria-describedby')).toBe(false);
  act(() => a.focus());
  fireEvent.keyDown(a, { key: ' ' });
  rerender(ui(false));
  fireEvent.keyUp(a, { key: ' ' });
  expect(on).not.toHaveBeenCalled();
  expect(a.hasAttribute('aria-describedby')).toBe(true);
});

it('Space with a modifier held chooses it with that modifier, as a click would (the browser\'s new tab)', () => {
  const seen: boolean[][] = [];
  render(<Menu open onClose={() => {}} anchor={AT} aria-label="m"><MenuItem href="#a" onClick={(e) => { seen.push([e.ctrlKey, e.metaKey, e.shiftKey]); e.preventDefault(); }}>A</MenuItem></Menu>);
  const a = screen.getByRole('menuitem');
  act(() => a.focus());
  fireEvent.keyDown(a, { key: ' ', ctrlKey: true }); fireEvent.keyUp(a, { key: ' ', ctrlKey: true });
  fireEvent.keyDown(a, { key: ' ', shiftKey: true }); fireEvent.keyUp(a, { key: ' ', shiftKey: true });
  expect(seen).toEqual([[true, false, false], [false, false, true]]);
});

it('opening a new tab says so in its description, and keeps the opener out (as Link); a download does not', () => {
  render(<Menu open onClose={() => {}} anchor={AT} aria-label="m"><MenuItem href="https://example.com" target="_blank">Out</MenuItem><MenuItem href="/f.pdf" target="_blank" download>File</MenuItem></Menu>);
  const out = screen.getByRole('menuitem', { name: 'Out' }), file = screen.getByRole('menuitem', { name: 'File' });
  expect(out.getAttribute('rel')).toMatch(/noopener/);
  expect(document.getElementById(out.getAttribute('aria-describedby')!)?.textContent).toMatch(/new tab/i);
  expect(file.hasAttribute('aria-describedby')).toBe(false);
});

it('inside a radio group the link options are ignored (it is a radio), and with href `checked` is ignored; each says so', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const L = MenuItem as unknown as (p: Record<string, unknown>) => ReactElement;   /* past the types, as an untyped caller */
  render(<Menu open onClose={() => {}} anchor={AT} aria-label="m">
    <MenuRadioGroup value="a" onChange={() => {}}><L href="/a" value="a">A</L></MenuRadioGroup>
    <L href="/b" checked>B</L>
  </Menu>);
  const a = screen.getByRole('menuitemradio', { name: 'A' }), b = screen.getByRole('menuitem', { name: 'B' });
  expect([a.tagName, a.hasAttribute('href'), a.getAttribute('aria-checked')]).toEqual(['BUTTON', false, 'true']);
  expect([b.tagName, b.hasAttribute('aria-checked'), !!b.querySelector('.sg-menu__check')]).toEqual(['A', false, false]);
  expect(warn.mock.calls.map((c) => String(c[0]))).toEqual([expect.stringMatching(/ignored inside a MenuRadioGroup/), expect.stringMatching(/`checked` is ignored with `href`/)]);
});

it('a button item is as it was: its ref a button\'s', () => {
  const ref = createRef<HTMLButtonElement>();
  render(<Menu open onClose={() => {}} anchor={AT} aria-label="m"><MenuItem ref={ref} checked>Pin</MenuItem></Menu>);
  expect([ref.current?.tagName, ref.current?.getAttribute('aria-checked')]).toEqual(['BUTTON', 'true']);
});

it('an item that becomes a link, or stops being one, keeps the focus in an open menu; the ref follows it', () => {
  const r = createRef<HTMLButtonElement | HTMLAnchorElement>();
  const ui = (to?: string) => <Menu open onClose={() => {}} anchor={AT} aria-label="m"><MenuItem>A</MenuItem><MenuItem href={to} ref={r}>B</MenuItem></Menu>;
  const { rerender } = render(ui('/b'));
  act(() => screen.getByRole('menuitem', { name: 'B' }).focus());
  for (const to of [undefined, '/b']) {
    rerender(ui(to));
    const b = screen.getByRole('menuitem', { name: 'B' });
    expect([b.tagName, document.activeElement === b, r.current === b]).toEqual([to ? 'A' : 'BUTTON', true, true]);
  }
  /* a Space held as it changes, and let go on the new element: not a press on it */
  const clicks = vi.fn();
  const held = (to?: string) => <Menu open onClose={() => {}} anchor={AT} aria-label="m"><MenuItem>A</MenuItem><MenuItem href={to} ref={r} onClick={(e) => { clicks(); e.preventDefault(); }}>B</MenuItem></Menu>;
  rerender(held('/b'));
  fireEvent.keyDown(r.current!, { key: ' ' });
  rerender(held(undefined)); rerender(held('/c'));
  fireEvent.keyUp(r.current!, { key: ' ' });
  expect([r.current?.tagName, document.activeElement === r.current, clicks.mock.calls.length]).toEqual(['A', true, 0]);
  /* one without the focus does not take it */
  act(() => screen.getByRole('menuitem', { name: 'A' }).focus());
  rerender(ui(undefined));
  expect(document.activeElement?.textContent).toBe('A');
});

/* the types (checked here only by tsc): href and a choice do not go together, also with an href that may be left out;
   such an href is taken; a button's ref, an anchor's or either fits; the options pass on whole, as an app's wrapper
   does, and read back with ComponentProps (a choice included) */
// @ts-expect-error a link is not a choice
void (() => <MenuItem href="/a" checked>A</MenuItem>);
const maybe = undefined as string | undefined, either = createRef<HTMLButtonElement | HTMLAnchorElement>(), button = createRef<HTMLButtonElement>();
void (() => <><MenuItem href={maybe} ref={either}>A</MenuItem><MenuItem ref={button} checked>B</MenuItem></>);
// @ts-expect-error a link is not a choice
void (() => <MenuItem href={maybe} checked>A</MenuItem>);
const Wrapped = (p: MenuItemProps) => <MenuItem {...p} />;
/* a ref written inline is given its form's element: a button item's ref reads what only a button has, as it always
   could; a link item's, what only an anchor has; a wrapper passes its own ref, for either, with an href or none */
void (() => <><MenuItem ref={(el) => { if (el) el.disabled = true; }}>A</MenuItem><MenuItem href="/a" ref={(el) => { void el?.hash; }}>B</MenuItem></>);
/* (an href that may be left out with a ref written inline: the element is either, and written so, as the form is
   not known) */
void (() => <MenuItem href={maybe} ref={(el: HTMLButtonElement | HTMLAnchorElement | null) => { el?.focus(); }}>A</MenuItem>);
const Forwards = forwardRef<HTMLButtonElement | HTMLAnchorElement, { to?: string }>(function Forwards({ to }, ref) { return <MenuItem href={to} ref={ref}>A</MenuItem>; });
void Forwards;
const pin: ComponentProps<typeof MenuItem> = { checked: true, children: 'Pin' };
void [Wrapped, pin];
