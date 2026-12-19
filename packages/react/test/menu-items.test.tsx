/* Menu: a disabled item is inert (#607 R-088), and the first item that can be chosen is in sight as the menu opens
   (#605 R-185). */
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Menu, MenuItem } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('a disabled item runs neither its onClick nor what is around it, and keeps the menu open', () => {
  const on = vi.fn(), around = vi.fn(), close = vi.fn(), chosen = vi.fn();
  render(<div onClick={around}><Menu open onClose={close} anchor={new DOMRect(0, 0, 10, 10)} aria-label="m">
    <MenuItem disabled onClick={on} onSelect={chosen}>delete</MenuItem><MenuItem onClick={on} onSelect={chosen}>keep</MenuItem>
  </Menu></div>);
  fireEvent.click(screen.getByText('delete'));
  expect([on, around, close, chosen].map((f) => f.mock.calls.length)).toEqual([0, 0, 0, 0]);
  fireEvent.click(screen.getByText('keep'));
  expect([on, close, chosen].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
});

it('opens scrolled to the first item that can be chosen, past disabled ones that fill it', async () => {
  /* rows of 40 px in a list 100 px tall: the fourth is the first enabled */
  const row = (e: Element) => [...document.querySelectorAll('.sg-menu__item')].indexOf(e), list = (e: Element) => e.matches('.sg-menu > [data-sg-content]');
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return list(this) ? 100 : 40; });
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) { return list(this) ? 100 : 40; });
  const box = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (list(this)) return new DOMRect(0, 0, 100, 100);
    const i = row(this);
    return i < 0 ? box.call(this) : new DOMRect(0, i * 40 - this.parentElement!.scrollTop, 100, 40);
  });
  render(<Menu open onClose={() => {}} anchor={new DOMRect(0, 0, 10, 10)} aria-label="m">
    {[1, 2, 3].map((k) => <MenuItem key={k} disabled>{`off ${k}`}</MenuItem>)}<MenuItem>on</MenuItem>
  </Menu>);
  await act(async () => {});
  expect(document.activeElement?.textContent).toBe('on');
  const sc = document.querySelector('.sg-menu > [data-sg-content]')!;
  expect(sc.scrollTop).toBeGreaterThanOrEqual(60);
});
