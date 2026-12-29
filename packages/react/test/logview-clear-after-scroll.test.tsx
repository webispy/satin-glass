/* #804 (R-471): the jump button's room must not change whether the button shows, or it comes and goes at every commit
   (React's error #185): in a LogView emptied after the reader left its end (the empty box is shorter than the probe
   line in it, so it scrolls a little), in one a line or two high, and in one whose padding an app sets */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { LogView, type LogViewProps } from '../src';

const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`);
const isBox = (el: Element) => el.classList.contains('sg-logview__scroll');
/* the scroller as the stylesheet lays it out: 8 px above the lines and `end` below, as tall as its max-height at most
   and its padding at least; a row of 20 px, or wrapped 20 px for every 40 characters. The probe (a line at the top) and
   the jump button's room (48 px, 8 under the lines) take no room but can be scrolled to */
let end = 8, top = 0;
const px = (v: string) => parseFloat(v) || 0;
const tall = (row: Element) => (row.closest('[data-wrap]') ? Math.max(1, Math.ceil(row.querySelector('.sg-logview__text')!.textContent!.length / 40)) * 20 : 20);
const sum = (h: number[]) => h.reduce((a, b) => a + b, 0);
const rowsOf = (el: Element) => [...el.querySelectorAll('.sg-logview__line')];
const spacers = (el: Element, at = '') => sum([...el.querySelectorAll<HTMLElement>(`.sg-logview__rows > .sg-logview__spacer${at}`)].map((x) => px(x.style.height)));
const linesH = (el: Element) => sum(rowsOf(el).map(tall)) + spacers(el);
const flow = (el: Element) => 8 + linesH(el) + end;
const client = (el: Element) => Math.max(8 + end, Math.min(px((el as HTMLElement).style.maxHeight), flow(el)));
const scrollable = (el: Element) => Math.max(client(el), flow(el), 28, el.querySelector('.sg-logview__room') ? 8 + linesH(el) + 8 + 48 : 0);

beforeEach(() => {
  end = 8; top = 0;
  const at = (el: Element) => Math.max(0, Math.min(top, scrollable(el) - client(el)));
  const get = (k: 'clientHeight' | 'scrollHeight' | 'offsetTop' | 'offsetHeight', f: (el: HTMLElement) => number) => vi.spyOn(HTMLElement.prototype, k, 'get').mockImplementation(function (this: HTMLElement) { return f(this); });
  const is = (el: Element, part: string) => el.classList.contains(`sg-logview__${part}`);
  get('clientHeight', (el) => (isBox(el) ? client(el) : 0));
  get('scrollHeight', (el) => (isBox(el) ? scrollable(el) : 0));
  get('offsetTop', (el) => (is(el, 'lines') ? 8 : 0));
  get('offsetHeight', (el) => (is(el, 'lines') ? linesH(el) : is(el, 'room') ? 48 : 0));
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(function (this: Element) { return isBox(this) ? (top = at(this)) : 0; });
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function (this: Element, v: number) { if (isBox(this)) { top = v; top = at(this); } });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const el = this.closest('.sg-logview__scroll');
    if (this === el) return new DOMRect(0, 0, 600, client(el));
    if (!el || !is(this, 'line')) return new DOMRect();
    const all = rowsOf(el);
    return new DOMRect(0, 8 + spacers(el, ':first-child') + sum(all.slice(0, all.indexOf(this)).map(tall)) - at(el), 600, tall(this));
  });
  const real = window.getComputedStyle;
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, p) => {
    const s = real.call(window, el, p);
    if (!isBox(el)) return s;
    const pad: Record<PropertyKey, string> = { paddingTop: '8px', paddingBottom: `${end}px` };
    return new Proxy(s, { get: (t, k) => { const v: unknown = pad[k] ?? Reflect.get(t, k, t); return typeof v === 'function' ? v.bind(t) : v; } });
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const box = () => screen.getByRole('region', { name: 'Log' });
const jump = () => screen.queryByRole('button', { name: /^Jump to end/ });
const wheel = (by: number) => { fireEvent.wheel(box(), { deltaY: by }); box().scrollTop += by; fireEvent.scroll(box()); };
const wheelUp = () => wheel(-200);
/* a parent that keeps `follow` as the log asks */
const Accepts = (p: LogViewProps) => { const [follow, setFollow] = useState(true); return <LogView {...p} follow={follow} onFollowChange={setFollow} />; };
const Declines = (p: LogViewProps) => <LogView {...p} follow={false} />;

describe('a LogView emptied after the reader scrolled up', () => {
  it.each([
    ['uncontrolled `follow`', LogView, 100, {}],
    ['a parent that accepts `follow`', Accepts, 100, {}],
    ['a parent that keeps `follow={false}`', Declines, 100, {}],
    ['only the lines around the view mounted', LogView, 1000, {}],
    ['every line mounted (`virtualize={false}`)', LogView, 1000, { virtualize: false }],
    ['long lines wrapped', LogView, 100, { defaultWrap: true }],
  ] as const)('%s: empty, with no jump button; filled again, still not followed', (_, Log, n, props) => {
    const { container, rerender } = render(<Log lines={lines(n)} {...props} />);
    wheelUp();
    expect(jump()).not.toBeNull();
    rerender(<Log lines={[]} {...props} />);
    expect(container.querySelectorAll('.sg-logview__line')).toHaveLength(0);
    expect(jump()).toBeNull();
    rerender(<Log lines={lines(n)} {...props} />);
    expect(jump()).not.toBeNull();
  });
  it('after Show all lines', () => {
    const { container, rerender } = render(<LogView lines={lines(1000)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show all lines' }));
    expect(container.querySelectorAll('.sg-logview__line')).toHaveLength(1000);
    wheelUp();
    expect(jump()).not.toBeNull();
    rerender(<LogView lines={[]} />);
    expect(jump()).toBeNull();
  });
  it('the focus on the jump button goes to the log', () => {
    const { rerender } = render(<LogView lines={lines(100)} />);
    wheelUp();
    jump()!.focus();
    rerender(<LogView lines={[]} />);
    expect(document.activeElement).toBe(box());
  });
});

describe('the jump button shows away from the end and goes at it, whatever the size', () => {
  it.each([[20, 2], [40, 1], [40, 2], [40, 3], [60, 3], [80, 4]])('maxHeight %d, %d lines', (maxHeight, n) => {
    render(<LogView lines={lines(n)} maxHeight={maxHeight} />);
    expect(jump()).toBeNull();
    wheelUp();
    expect(jump() !== null).toBe(16 + n * 20 - maxHeight > 1);   // one line and its padding fit in 40 px
    wheel(200);
    expect(jump()).toBeNull();
  });
  it('made just tall enough for its lines, it lets the button go; made shorter again, it shows it', () => {
    const at = (maxHeight: number) => <LogView lines={lines(2)} maxHeight={maxHeight} follow={false} />;
    const { rerender } = render(at(40));
    wheelUp();
    expect(jump()).not.toBeNull();
    rerender(at(60));
    expect(jump()).toBeNull();
    rerender(at(40));
    expect(jump()).not.toBeNull();
  });
  it.each([
    ['one line', 48, ['line 1'], false],
    ['a line wrapped to three rows', 78, ['x'.repeat(120)], true],
  ] as const)('an app that pads the end by 24 px: %s', (_, maxHeight, text, wrap) => {
    end = 24;
    render(<LogView lines={text} maxHeight={maxHeight} defaultWrap={wrap} />);
    wheelUp();
    expect(jump()).not.toBeNull();
    wheel(200);
    expect(jump()).toBeNull();
  });
});

it('wrapped, cleared and filled again: the row in view, several lines high, is back where it stood', () => {
  const text = lines(40).map((l, i) => (i === 10 ? 'x'.repeat(200) : l));
  const { container, rerender } = render(<LogView lines={text} defaultWrap />);
  /* 50 px into line 11, which is 100 px tall */
  fireEvent.wheel(box(), { deltaY: -200 }); box().scrollTop = 258; fireEvent.scroll(box());
  const at = () => { const r = container.querySelector('[data-line="11"]')!.getBoundingClientRect(); return [r.top, r.height]; };
  expect([at(), jump() !== null]).toEqual([[-50, 100], true]);
  rerender(<LogView lines={[]} defaultWrap />);
  expect(jump()).toBeNull();
  rerender(<LogView lines={text} defaultWrap />);
  expect([at(), jump() !== null]).toEqual([[-50, 100], true]);
});
