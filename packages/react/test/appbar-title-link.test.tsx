/* AppBar's large title is a copy of its heading: a link in the title is reached once, through the heading, and the copy shows
   the ring while the large title is the one seen (#733 R-371). The built-in words of a field's buttons carry their
   language (R-374). */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useEffect, useId, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { AppBar, SearchField, ThemeProvider, createTheme } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const heading = () => document.querySelector<HTMLElement>('.sg-appbar__title')!, large = () => document.querySelector<HTMLElement>('.sg-appbar__large')!;

it('a link in the title is one tab stop and one id, and the copy still takes a press', () => {
  const go = vi.fn((e: React.MouseEvent) => e.preventDefault());
  const ui = (t: string) => <AppBar largeTitle title={<a id="up" href="/projects" onClick={go}>{t}</a>} />;
  const view = render(ui('Projects'));
  view.rerender(ui('All projects'));
  expect(heading().querySelector('a')!.tabIndex).toBe(0);
  expect(large().querySelector('a')!.tabIndex).toBe(-1);
  expect(document.querySelectorAll('#up')).toHaveLength(1);
  expect(large().textContent).toBe('All projects');
  fireEvent.click(large().querySelector('a')!);
  expect(go).toHaveBeenCalledTimes(1);
});
it('the copy of what has the focus is marked, and no other', () => {
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, q: string) { return q === ':focus-visible' ? true : matches.call(this, q); });
  render(<AppBar largeTitle title={<><a href="/a">A</a> / <a href="/b">B</a></>} />);
  const [a, b] = heading().querySelectorAll('a'), rung = () => [...large().querySelectorAll('[data-sg-ring]')].map((e) => e.textContent);
  act(() => a.focus()); expect(rung()).toEqual(['A']);
  act(() => b.focus()); expect(rung()).toEqual(['B']);
  act(() => b.blur()); expect(rung()).toEqual([]);
});
it('a large title that comes while the link has the focus shows the ring, and an editable title is one stop', () => {
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, q: string) { return q === ':focus-visible' ? true : matches.call(this, q); });
  const ui = (on: boolean) => <AppBar largeTitle={on} title={<><a href="/a">A</a><span contentEditable suppressContentEditableWarning>B</span></>} />;
  const view = render(ui(false));
  act(() => heading().querySelector('a')!.focus());
  view.rerender(ui(true));
  expect(large().querySelector('[data-sg-ring]')?.textContent).toBe('A');
  expect(large().querySelector('span')!.getAttribute('tabindex')).toBe('-1');
});
it('a link that is one no more leaves the ring to the next', async () => {
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, q: string) { return q === ':focus-visible' ? true : matches.call(this, q); });
  const ui = (href?: string) => <AppBar largeTitle title={<><a href={href}>A</a><a href="/b">B</a></>} />;
  const view = render(ui('/a'));
  await act(async () => { view.rerender(ui()); });
  act(() => heading().querySelectorAll('a')[1].focus());
  expect([...large().querySelectorAll('[data-sg-ring]')].map((e) => e.textContent)).toEqual(['B']);
  expect(large().querySelectorAll('a')[0].hasAttribute('tabindex')).toBe(false);
});
it('a link the title draws later is no stop in the copy, and the focus it is given goes to the heading\'s', async () => {
  let show = [] as (() => void)[];
  function Late() { const [on, set] = useState(false); useEffect(() => { show.push(() => set(true)); }, []); return on ? <a href="/late">Late</a> : <>Late</>; }
  render(<AppBar largeTitle title={<Late />} />);
  await act(async () => { show.forEach((f) => f()); });
  const copy = large().querySelector('a')!;
  expect(copy.tabIndex).toBe(-1);
  act(() => copy.focus());
  expect(document.activeElement).toBe(heading().querySelector('a'));
});
it('an id of the copy\'s own stays, for what points at it', () => {
  function Icon() { const id = useId(); return <svg><linearGradient id={id} /><rect fill={`url(#${id})`} /></svg>; }
  render(<AppBar largeTitle title={<a href="/x"><Icon />X</a>} />);
  const id = large().querySelector('linearGradient')!.id;
  expect(id).not.toBe('');
  expect(large().querySelector('rect')!.getAttribute('fill')).toBe(`url(#${id})`);
});
it('Clear and Cancel say which language their word is in', () => {
  const ui = (locale: string, cancelLabel?: string) => <ThemeProvider theme={createTheme({ locale })}><SearchField defaultValue="x" onCancel={() => {}} labels={{ cancel: cancelLabel }} /></ThemeProvider>;
  const langs = () => [...document.querySelectorAll('button')].map((b) => b.getAttribute('lang'));
  const view = render(ui('ja-JP'));
  expect(langs()).toEqual(['en-US', 'en-US']);
  view.rerender(ui('ja-JP', '取消'));
  expect(langs()).toEqual(['en-US', null]);
  view.rerender(ui('ko-KR'));
  expect(langs()).toEqual([null, null]);
});
