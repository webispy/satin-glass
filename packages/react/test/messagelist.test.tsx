/* MessageList (#12): the call with nothing set (a named, focusable section holding a list), the name's precedence, the
   words in each language, the server's window (the latest 30, no spacer) and hydration, positions in a window, Show
   all, rows drawn again only when their item or the renderer changes, day labels in a time zone (midnight, DST, an
   undated item, Today / Yesterday after hydration and at the next midnight), following with mocked geometry (a move up
   leaves, a move down near the end follows again, a shrinking end does not leave, a nested scroller keeps its wheel,
   controlled follow asks once and never echoes), the count, Jump to latest and its focus, older history (one request
   at a time, failure and retry, loadingOlder, loading on approach once, a stale settlement), a focused row kept as a
   range of its own, and so is a row an open popover points at. Scrolling, measuring and anchoring are measured in
   tests/e2e/spec/messagelist.spec.mjs. */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { createPortal } from 'react-dom';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { Suspense, createRef, startTransition, useState } from 'react';
import { MessageList, Popover, ThemeProvider, createTheme, type MessageListProps } from '../src';

type M = { id: string; text: string; at?: number };
const make = (n: number, from = 0): M[] => Array.from({ length: n }, (_, i) => ({ id: `m${from + i}`, text: `Message ${from + i}` }));
const base = { itemKey: (m: M) => m.id, renderItem: (m: M) => <p>{m.text}</p> };
const List = (p: Partial<MessageListProps<M>> & { items: readonly M[] }) => <MessageList<M> {...base} {...p} />;
const rows = (c: ParentNode) => [...c.querySelectorAll('.sg-messagelist__row')];
const texts = (c: ParentNode) => rows(c).map((r) => r.querySelector('.sg-messagelist__item')!.textContent);

/* frames run when the test says so */
let queue: FrameRequestCallback[] = [];
const realRaf = window.requestAnimationFrame, realCaf = window.cancelAnimationFrame;
/* the clock: each scroll the test makes is a second after the last, so a reader's move does not still hold the list's
   own writes when the test goes on (the hold is tested on its own, with fake timers) */
let clock = 0;
beforeEach(() => {
  clock = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  /* jsdom lays nothing out: an element has a box unless it is under display: none (what the Tab check reads where
     checkVisibility is missing, as in jsdom and Safari before 17.4) */
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) { return (this.closest('[style*="display: none"]') ? [] : [{}]) as unknown as DOMRectList; });
  vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) { return this.closest('[style*="display: none"]') ? null : this.parentElement; });
  queue = [];
  window.requestAnimationFrame = (cb) => { queue.push(cb); return queue.length; };
  window.cancelAnimationFrame = () => {};
});
afterEach(() => { window.requestAnimationFrame = realRaf; window.cancelAnimationFrame = realCaf; vi.useRealTimers(); vi.restoreAllMocks(); });
const flush = () => act(() => { for (let i = 0; i < 4 && queue.length; i++) queue.splice(0).forEach((f) => f(performance.now())); });

/* a scroller of a given height and content, scrolled where the test puts it */
type Geo = { top: number; height: number; client: number; rows?: number; grew?: [number, number]; pad?: number; off?: number; labels?: boolean };
/* the scroll height: given, or 100 px a row (rows: true); the room kept for the jump button counts, as on a page */
function geometry(el: HTMLElement, g: Geo) {
  const height = () => (g.rows ? rows(el).length * g.rows : g.height) + (el.querySelector<HTMLElement>('.sg-messagelist__clear') ? parseFloat(el.querySelector<HTMLElement>('.sg-messagelist__clear')!.style.blockSize) : 0);
  Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => g.top, set: (v: number) => { g.top = Math.max(0, Math.min(v, height() - g.client)); } });
  Object.defineProperty(el, 'scrollHeight', { configurable: true, get: height });
  Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => g.client });
  return g;
}
/* a page laid out as rows of `g.rows` px from the top of the list, the view at the scroller's top */
function layout(el: HTMLElement, g: Geo) {
  const box = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 300, width: 300, x: 0, y: top, toJSON() {} }) as DOMRect;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    /* the scroller `off` px down the page, when the test says so */
    const off = g.off ?? 0;
    if (this === el) return box(off, g.client);
    const li = this.closest('.sg-messagelist__row');
    /* a row whose message is marked data-gone has no box (display: none) */
    if (li && li.querySelector('[data-gone]') && (this === li || this.parentElement === li)) return box(0, 0);
    /* a row in a window at its place in the data (its position), else in the page's order */
    const place = (x: Element) => (x.hasAttribute('aria-posinset') ? Number(x.getAttribute('aria-posinset')) - 1 : rows(el).indexOf(x));
    const extra = (i: number) => (g.grew && i > g.grew[0] ? g.grew[1] : 0);
    const tall = (i: number) => g.rows! + (g.grew && i === g.grew[0] ? g.grew[1] : 0);
    /* a message's content `pad` px below its row's top (the row's padding), when the test says so */
    const pad = this !== li && g.pad ? g.pad : 0;
    /* with labels (a list drawn whole): a day label 30 px tall above a row's message */
    const label = (x: Element) => (g.labels && x.querySelector(':scope > time.sg-messagelist__day') ? 30 : 0);
    if (li && el.contains(li) && g.labels) {
      const all = rows(el), i = all.indexOf(li), y = off + i * g.rows! + extra(i) + all.slice(0, i).reduce((a, x) => a + label(x), 0) - g.top;
      if (this === li) return box(y, tall(i) + label(li));
      if (this.parentElement === li) return box(y + (this.classList.contains('sg-messagelist__item') ? label(li) : 0) + pad, tall(i) - pad);
    }
    if (li && el.contains(li) && (this === li || this.parentElement === li)) return box(off + place(li) * g.rows! + extra(place(li)) - g.top + pad, tall(place(li)) - pad);
    return box(off - g.top, 0);
  });
}
const scrollTo = (el: HTMLElement, g: Geo, top: number) => { g.top = top; fireEvent.scroll(el); flush(); clock += 1000; };

describe('MessageList: the call with nothing set', () => {
  it('a focusable section named "Conversation" holding a list, one item per message, nothing else', () => {
    const ref = createRef<HTMLElement>();
    const { container } = render(<MessageList ref={ref} items={make(3)} itemKey={(m) => m.id} renderItem={(m) => <p>{m.text}</p>} />);
    const s = container.querySelector('section')!;
    expect([ref.current, s.tabIndex, s.getAttribute('aria-label'), s.className]).toEqual([s, 0, 'Conversation', 'sg-messagelist']);
    expect(screen.getByRole('region', { name: 'Conversation' })).toBe(s);
    const ol = s.querySelector('ol')!;
    expect([ol.getAttribute('role'), texts(s), rows(s).map((r) => r.getAttribute('aria-posinset'))]).toEqual(['list', ['Message 0', 'Message 1', 'Message 2'], [null, null, null]]);
    expect([s.querySelector('.sg-messagelist__head'), s.querySelector('[role="status"]'), s.querySelector('.sg-messagelist__jump'), s.querySelector('time'), s.querySelectorAll('[aria-live]').length]).toEqual([null, null, null, null, 0]);
    expect(s.closest('[role="log"], [role="feed"]')).toBeNull();
  });
  it('empty: an empty named list', () => {
    const { container } = render(<List items={[]} />);
    expect([rows(container).length, container.querySelector('ol')]).toEqual([0, expect.anything()]);
  });
  it('the name: a non-blank aria-labelledby, then aria-label, then labels.conversation, then the locale\'s word', () => {
    const { container, rerender } = render(<><h2 id="t">Ada</h2><List items={make(1)} aria-labelledby="t" aria-label="x" /></>);
    const s = () => container.querySelector('section')!;
    expect([s().getAttribute('aria-labelledby'), s().getAttribute('aria-label')]).toEqual(['t', null]);
    rerender(<><h2 id="t">Ada</h2><List items={make(1)} aria-labelledby="  " aria-label="Chat with Ada" /></>);
    expect([s().getAttribute('aria-labelledby'), s().getAttribute('aria-label')]).toEqual([null, 'Chat with Ada']);
    rerender(<List items={make(1)} aria-label=" " labels={{ conversation: 'Support' }} />);
    expect(s().getAttribute('aria-label')).toBe('Support');
    rerender(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><List items={make(1)} /></ThemeProvider>);
    expect(s().getAttribute('aria-label')).toBe('대화');
  });
  it('className and style on the scroller; other attributes passed on', () => {
    const { container } = render(<List items={make(1)} className="x" style={{ height: 200 }} id="c" data-k="1" />);
    const s = container.querySelector('section')!;
    expect([s.className, s.style.height, s.id, s.dataset.k]).toEqual(['sg-messagelist x', '200px', 'c', '1']);
  });
});

describe('MessageList: the window', () => {
  it('the server writes the latest 30 of a long history, real rows with positions, no spacer above them', () => {
    const html = renderToString(<List items={make(200)} />);
    const host = document.createElement('div'); host.innerHTML = html;
    const r = rows(host);
    expect([r.length, r[0].getAttribute('aria-posinset'), r.at(-1)!.getAttribute('aria-posinset'), r[0].getAttribute('aria-setsize'), host.querySelectorAll('.sg-messagelist__spacer').length]).toEqual([30, '171', '200', '200', 0]);
  });
  it('up to 50 messages, all of them, with no positions; hydrating without a mismatch', async () => {
    const el = <List items={make(50)} />;
    const host = document.createElement('div'); host.innerHTML = renderToString(el); document.body.append(host);
    expect(rows(host).length).toBe(50);
    const errors: unknown[] = [];
    await act(async () => { hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect([errors, rows(host).length, rows(host)[0].hasAttribute('aria-posinset')]).toEqual([[], 50, false]);
    host.remove();
  });
  it('a long history hydrates without a mismatch, then stands for the rows above with a hidden spacer', async () => {
    const el = <List items={make(200)} />;
    const host = document.createElement('div'); host.innerHTML = renderToString(el); document.body.append(host);
    const errors: unknown[] = [];
    await act(async () => { hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    const sp = host.querySelector('.sg-messagelist__spacer') as HTMLElement;
    expect([errors, sp.getAttribute('aria-hidden'), parseFloat(sp.style.blockSize) > 0, rows(host).length]).toEqual([[], 'true', true, 30]);
    host.remove();
  });
  it('virtualize: false renders every message; true windows a short one', () => {
    const { container, rerender } = render(<List items={make(120)} virtualize={false} />);
    expect([rows(container).length, container.querySelector('.sg-messagelist__all')]).toEqual([120, null]);
    rerender(<List items={make(10)} virtualize />);
    expect(rows(container).map((r) => r.getAttribute('aria-posinset'))).toEqual(Array.from({ length: 10 }, (_, i) => String(i + 1)));
  });
  it('Show all loaded messages renders every one; the gone button hands its focus to the scroller', () => {
    const { container } = render(<List items={make(120)} />);
    const all = screen.getByRole('button', { name: 'Show all loaded messages' });
    all.focus();
    fireEvent.click(all);
    const s = container.querySelector('section')!;
    expect([rows(s).length, s.querySelectorAll('.sg-messagelist__spacer').length, rows(s)[0].hasAttribute('aria-posinset'), screen.queryByRole('button', { name: 'Show all loaded messages' }), document.activeElement]).toEqual([120, 0, false, null, s]);
  });
  it('a row is drawn again only when its item or the renderer changes', () => {
    const draw = vi.fn((m: M) => <p>{m.text}</p>);
    const items = make(10);
    const { rerender } = render(<MessageList<M> items={items} itemKey={(m) => m.id} renderItem={draw} />);
    expect(draw).toHaveBeenCalledTimes(10);
    draw.mockClear();
    /* a token into the last message: a new array, one new item */
    rerender(<MessageList<M> items={[...items.slice(0, -1), { ...items[9], text: 'grown' }]} itemKey={(m) => m.id} renderItem={draw} />);
    expect(draw.mock.calls.map((c) => c[0].text)).toEqual(['grown']);
    draw.mockClear();
    /* older messages before it: the existing ones are not drawn again */
    const grown = { ...items[9], text: 'grown' };
    rerender(<MessageList<M> items={[...items.slice(0, -1), grown]} itemKey={(m) => m.id} renderItem={draw} />);
    draw.mockClear();
    rerender(<MessageList<M> items={[...make(2, 100), ...items.slice(0, -1), grown]} itemKey={(m) => m.id} renderItem={draw} />);
    expect(draw.mock.calls.map((c) => c[0].id)).toEqual(['m100', 'm101']);
    draw.mockClear();
    const other = vi.fn((m: M) => <p>{m.text}</p>);
    rerender(<MessageList<M> items={[...make(2, 100), ...items]} itemKey={(m) => m.id} renderItem={other} />);
    expect(other).toHaveBeenCalledTimes(12);
  });
  it('10 000 messages appended at once to a followed list: only the end is drawn', () => {
    const draw = vi.fn((m: M) => <p>{m.text}</p>);
    const { container, rerender } = render(<MessageList<M> items={make(100)} itemKey={(m) => m.id} renderItem={draw} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 100 * 96, client: 300 });
    scrollTo(s, g, 100 * 96 - 300);
    draw.mockClear();
    g.height = 10100 * 96;
    rerender(<MessageList<M> items={make(10100)} itemKey={(m) => m.id} renderItem={draw} />);
    const pos = rows(s).map((x) => Number(x.getAttribute('aria-posinset')));
    expect([draw.mock.calls.length < 20, pos.at(-1), rows(s).length < 20]).toEqual([true, 10100, true]);
  });
  it('crossing 50 messages keeps the focused message and the one an open popover points at', () => {
    function Row({ m }: { m: M }) {
      const [el, setEl] = useState<HTMLButtonElement | null>(null);
      return (<><button type="button" ref={setEl}>{m.text}</button>{m.id === 'm3' && el && <Popover open anchor={el} onClose={() => {}} aria-label="More"><p>menu</p></Popover>}</>);
    }
    const renderItem = (m: M) => <Row m={m} />;
    const { container, rerender } = render(<MessageList<M> items={make(50)} itemKey={(m) => m.id} renderItem={renderItem} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 50 * 96, client: 300 });
    scrollTo(s, g, 50 * 96 - 300);
    const button = screen.getByRole('button', { name: 'Message 1' });
    act(() => { button.focus(); });
    g.height = 51 * 96;
    rerender(<MessageList<M> items={make(51)} itemKey={(m) => m.id} renderItem={renderItem} />);
    const pos = rows(s).map((x) => Number(x.getAttribute('aria-posinset')));
    expect([pos.includes(2), pos.includes(4), pos.at(-1), pos.length < 20, document.activeElement, screen.getByRole('dialog', { name: 'More' }) !== null]).toEqual([true, true, 51, true, button, true]);
  });
  it('the messages in view hold their place when the first is removed as earlier ones arrive, and through a reorder', () => {
    const items = make(20);
    const { container, rerender } = render(<List items={items} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 0, client: 300, rows: 100 });
    layout(s, g);
    scrollTo(s, g, 300);
    /* m3 at the top of the view, m4 100 px down: m3 removed, two earlier messages before m0; m4 stays 100 px down */
    const now = [...make(2, 100), ...items.slice(0, 3), ...items.slice(4)];
    rerender(<List items={now} defaultFollow={false} />);
    expect(g.top).toBe(400);
    /* m2 at the top: m1 and m2 swap (the same height, so nothing is resized); m2 stays at the top */
    rerender(<List items={[...now.slice(0, 3), now[4], now[3], ...now.slice(5)]} defaultFollow={false} />);
    expect(g.top).toBe(300);
  });
  it('Tab from the last message with an action: the messages ahead are mounted until one has an action', () => {
    const items = make(200);
    const { container } = render(<MessageList<M> items={items} itemKey={(m) => m.id} defaultFollow={false}
      renderItem={(m) => (Number(m.id.slice(1)) % 25 === 0 || Number(m.id.slice(1)) === 120 ? <button type="button">{m.text}</button> : <p>{m.text}</p>)} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 200 * 96, client: 300 });
    layout(s, { ...g, rows: 96, get top() { return g.top; } } as Geo);
    scrollTo(s, g, 200); scrollTo(s, g, 0);
    const first = screen.getByRole('button', { name: 'Message 0' });
    act(() => { first.focus(); });
    fireEvent.keyDown(first, { key: 'Tab' });
    expect(screen.queryByRole('button', { name: 'Message 25' })).not.toBeNull();
    /* from 25 on, 25 messages without one, then 50, 75, 100, 120: no message has one within 50 after 120 */
    const at120 = () => screen.queryByRole('button', { name: 'Message 120' });
    act(() => { screen.getByRole('button', { name: 'Message 25' }).focus(); });
    for (const k of [50, 75, 100]) { fireEvent.keyDown(document.activeElement!, { key: 'Tab' }); act(() => { screen.getByRole('button', { name: `Message ${k}` }).focus(); }); }
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    act(() => { at120()!.focus(); });
    const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => { at120()!.dispatchEvent(ev); });
    /* none within reach (150 is 30 ahead: it has one), so the next is 125... no: 125 has one (25 * 5) */
    expect(ev.defaultPrevented).toBe(false);
    expect(screen.queryByRole('button', { name: 'Message 125' })).not.toBeNull();
  });
  it('Tab with nothing to take the focus within reach: the furthest message takes it', () => {
    const items = make(200);
    const { container } = render(<MessageList<M> items={items} itemKey={(m) => m.id} defaultFollow={false}
      renderItem={(m) => (m.id === 'm0' || m.id === 'm150' ? <button type="button">{m.text}</button> : <p>{m.text}</p>)} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 200 * 96, client: 300 });
    layout(s, { ...g, rows: 96, get top() { return g.top; } } as Geo);
    scrollTo(s, g, 200); scrollTo(s, g, 0);
    const first = screen.getByRole('button', { name: 'Message 0' });
    act(() => { first.focus(); });
    const ev = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => { first.dispatchEvent(ev); });
    const li = document.activeElement!;
    expect([ev.defaultPrevented, li.className, li.getAttribute('aria-posinset')]).toEqual([true, 'sg-messagelist__row', '51']);
    const again = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => { li.dispatchEvent(again); });
    expect([again.defaultPrevented, document.activeElement!.getAttribute('aria-posinset')]).toEqual([true, '101']);
    const third = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    act(() => { document.activeElement!.dispatchEvent(third); });
    expect([third.defaultPrevented, screen.queryByRole('button', { name: 'Message 150' }) !== null]).toEqual([false, true]);
  });
  it('a focused row stays mounted, after the window, as a range of its own', () => {
    const items = make(200).map((m) => ({ ...m }));
    const { container } = render(<MessageList<M> items={items} itemKey={(m) => m.id} renderItem={(m) => <button type="button">{m.text}</button>} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 200 * 96, client: 300 });
    layout(s, { ...g, rows: 96, get top() { return g.top; } } as Geo);
    scrollTo(s, g, 200 * 96 - 300);
    act(() => { (rows(s).at(-1)!.querySelector('button') as HTMLElement).focus(); });
    scrollTo(s, g, 0);
    const r = rows(s), pos = r.map((x) => Number(x.getAttribute('aria-posinset')));
    expect([pos[0], pos.at(-1), r.length < 20, document.activeElement?.textContent]).toEqual([1, 200, true, 'Message 199']);
    /* a spacer between the window and the kept row */
    expect(r.at(-1)!.previousElementSibling!.className).toBe('sg-messagelist__spacer');
  });
});

describe('MessageList: a row an open popover points at', () => {
  it('stays mounted while the popover is open, after the window', () => {
    function Row({ m }: { m: M }) {
      const [el, setEl] = useState<HTMLButtonElement | null>(null);
      return (<><button type="button" ref={setEl}>{m.text}</button>{m.id === 'm199' && el && <Popover open anchor={el} onClose={() => {}} aria-label="More"><p>menu</p></Popover>}</>);
    }
    const { container } = render(<MessageList<M> items={make(200)} itemKey={(m) => m.id} renderItem={(m) => <Row m={m} />} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 200 * 96, client: 300 });
    scrollTo(s, g, 200 * 96 - 300);
    act(() => { (document.activeElement as HTMLElement | null)?.blur(); });
    scrollTo(s, g, 0);
    const pos = rows(s).map((x) => Number(x.getAttribute('aria-posinset')));
    expect([pos[0], pos.at(-1), screen.getByRole('dialog', { name: 'More' }) !== null]).toEqual([1, 200, true]);
  });
});

describe('MessageList: words', () => {
  it('Korean under a Korean locale; labels win', async () => {
    const { container, rerender } = render(<List items={make(120)} locale="ko-KR" hasOlder onLoadOlder={() => new Promise(() => {})} />);
    expect([screen.getByRole('button', { name: '이전 메시지 불러오기' }) !== null, screen.getByRole('button', { name: '불러온 메시지 모두 보기' }) !== null, container.querySelector('section')!.getAttribute('aria-label')]).toEqual([true, true, '대화']);
    fireEvent.click(screen.getByRole('button', { name: '이전 메시지 불러오기' }));
    expect(screen.getByRole('button', { name: '이전 메시지를 불러오는 중…' }).getAttribute('aria-disabled')).toBe('true');
    rerender(<List items={make(120)} locale="ko-KR" hasOlder onLoadOlder={() => new Promise(() => {})} labels={{ loadingOlder: 'Wait', showAll: 'All', conversation: 'Chat' }} />);
    expect([screen.getByRole('button', { name: 'Wait' }) !== null, screen.getByRole('button', { name: 'All' }) !== null, container.querySelector('section')!.getAttribute('aria-label')]).toEqual([true, true, 'Chat']);
  });
});

describe('MessageList: days', () => {
  const at = (iso: string) => Date.parse(iso);
  const dated = (...iso: (string | null)[]): M[] => iso.map((d, i) => ({ id: `d${i}`, text: `t${i}`, at: d ? at(d) : undefined }));
  const labels = (c: ParentNode) => rows(c).map((r) => { const t = r.querySelector('time.sg-messagelist__day'); return t ? `${t.getAttribute('datetime')} ${t.textContent}` : '-'; });
  it('the server writes absolute dates in the time zone (UTC by default); one per day; an undated item breaks the run', () => {
    const items = dated('2026-11-29T23:30Z', '2026-11-30T00:30Z', null, '2026-11-30T01:00Z');
    const host = document.createElement('div');
    host.innerHTML = renderToString(<List items={items} dateOf={(m) => m.at} />);
    expect(labels(host)).toEqual(['2026-11-29 November 29, 2026', '2026-11-30 November 30, 2026', '-', '2026-11-30 November 30, 2026']);
    host.innerHTML = renderToString(<List items={items} dateOf={(m) => m.at} timeZone="Asia/Seoul" locale="ko-KR" />);
    expect(labels(host)).toEqual(['2026-11-30 2026년 11월 30일', '-', '-', '2026-11-30 2026년 11월 30일']);
  });
  it('a day is a civil day across a DST change (25 hours in New York on 1 November 2026)', () => {
    const items = dated('2026-11-01T03:30Z', '2026-11-01T04:30Z', '2026-11-02T04:30Z', '2026-11-02T05:30Z');
    const host = document.createElement('div');
    host.innerHTML = renderToString(<List items={items} dateOf={(m) => new Date(m.at!)} timeZone="America/New_York" />);
    expect(labels(host)).toEqual(['2026-10-31 October 31, 2026', '2026-11-01 November 1, 2026', '-', '2026-11-02 November 2, 2026']);
  });
  it('an unknown zone is UTC; an invalid date has no label', () => {
    const host = document.createElement('div');
    host.innerHTML = renderToString(<List items={[...dated('2026-11-30T23:30Z'), { id: 'x', text: 'x', at: NaN }]} dateOf={(m) => m.at} timeZone="Mars/Olympus" />);
    expect(labels(host)).toEqual(['2026-11-30 November 30, 2026', '-']);
  });
  it('once in the browser: "Today" and "Yesterday" by the calendar in the zone, again at its next midnight', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    /* 8 March 2026 in New York is 23 hours long: yesterday is the 7th by the calendar, not 24 hours back */
    vi.setSystemTime(at('2026-03-08T20:00Z'));
    const items = dated('2026-03-06T17:00Z', '2026-03-07T17:00Z', '2026-03-08T06:30Z', '2026-03-08T17:00Z');
    const { container } = render(<List items={items} dateOf={(m) => m.at} timeZone="America/New_York" />);
    expect(labels(container)).toEqual(['2026-03-06 March 6, 2026', '2026-03-07 Yesterday', '2026-03-08 Today', '-']);
    /* past midnight in New York (04:00 UTC on the 9th, EDT) */
    act(() => { vi.advanceTimersByTime(at('2026-03-09T04:00:30Z') - at('2026-03-08T20:00Z')); });
    expect(labels(container)).toEqual(['2026-03-06 March 6, 2026', '2026-03-07 March 7, 2026', '2026-03-08 Yesterday', '-']);
  });
  it('"Today" moves at the zone\'s midnight on a day that loses an hour (New York, 8 March 2026, from 00:30)', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(at('2026-03-08T05:30Z'));
    const { container } = render(<List items={dated('2026-03-08T05:00Z')} dateOf={(m) => m.at} timeZone="America/New_York" />);
    expect(labels(container)).toEqual(['2026-03-08 Today']);
    /* midnight on the 9th is 04:00 UTC (EDT), 22 h 30 min later, not 23 h 30 min */
    act(() => { vi.advanceTimersByTime(at('2026-03-09T04:00:01Z') - at('2026-03-08T05:30Z')); });
    expect(labels(container)).toEqual(['2026-03-08 Yesterday']);
  });
  it('days are exact where a zone started a day at an odd minute (Kathmandu 1919, Monrovia 1971), in either order', () => {
    const host = document.createElement('div');
    host.innerHTML = renderToString(<List items={dated('1919-12-29T18:17Z', '1919-12-29T18:20Z')} dateOf={(m) => m.at} timeZone="Asia/Kathmandu" />);
    expect(labels(host).map((x) => x.slice(0, 10))).toEqual(['1919-12-29', '1919-12-30']);
    host.innerHTML = renderToString(<List items={dated('1971-07-01T00:44:45Z')} dateOf={(m) => m.at} timeZone="Africa/Monrovia" />);
    const later = labels(host)[0].slice(0, 10);
    host.innerHTML = renderToString(<List items={dated('1971-07-01T00:43:00Z', '1971-07-01T00:44:45Z')} dateOf={(m) => m.at} timeZone="Africa/Monrovia" />);
    expect([later, labels(host).map((x) => x.slice(0, 10))]).toEqual(['1971-07-01', ['1971-06-30', '1971-07-01']]);
  });
  it('a hydrated list keeps the server\'s dates through hydration, then says Today', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(at('2026-11-30T12:00Z'));
    const el = <List items={dated('2026-11-30T09:00Z')} dateOf={(m) => m.at} />;
    const host = document.createElement('div'); host.innerHTML = renderToString(el); document.body.append(host);
    expect(labels(host)).toEqual(['2026-11-30 November 30, 2026']);
    const errors: unknown[] = [];
    await act(async () => { hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect([errors, labels(host)]).toEqual([[], ['2026-11-30 Today']]);
    host.remove();
  });
});

describe('MessageList: following', () => {
  const setup = (p: Partial<MessageListProps<M>> = {}, n = 10) => {
    const onFollowChange = vi.fn();
    const utils = render(<List items={make(n)} onFollowChange={onFollowChange} {...p} />);
    const s = utils.container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000, client: 300 });
    /* where the list put itself at first (its own write, which jsdom's observer never makes) */
    scrollTo(s, g, 700);
    onFollowChange.mockClear();
    return { ...utils, s, g, onFollowChange };
  };
  const jump = () => document.querySelector<HTMLButtonElement>('.sg-messagelist__jump-button:not([aria-hidden])');
  it('a move up leaves the end once; Jump to latest shows; a move down into 24 px of the end follows again', () => {
    const { s, g, onFollowChange } = setup();
    expect([onFollowChange.mock.calls, jump()]).toEqual([[], null]);
    scrollTo(s, g, 695);
    expect([onFollowChange.mock.calls, jump()?.textContent]).toEqual([[[false]], 'Jump to latest']);
    scrollTo(s, g, 400);
    expect(onFollowChange).toHaveBeenCalledTimes(1);
    scrollTo(s, g, 670);
    expect([onFollowChange.mock.calls.length, jump()?.textContent]).toEqual([1, 'Jump to latest']);
    scrollTo(s, g, 680);
    expect([onFollowChange.mock.calls, jump()]).toEqual([[[false], [true]], null]);
  });
  it('no room for Jump to latest above the view\'s top: hidden (out of the Tab order), its focus to the scroller; shown again once it fits', () => {
    type IO = { cb: IntersectionObserverCallback; el?: Element };
    const made: IO[] = [];
    const Real = (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver;
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = class {
      cb: IntersectionObserverCallback; el?: Element;
      constructor(cb: IntersectionObserverCallback) { this.cb = cb; made.push(this); }
      observe(el: Element) { this.el = el; } disconnect() {} unobserve() {} takeRecords() { return []; }
    };
    try {
      const { s, g } = setup();
      scrollTo(s, g, 400);
      const b = jump()!;
      const at = (top: number) => act(() => { for (const o of made) if (o.el === b) o.cb([{ rootBounds: { top: 100 } as DOMRectReadOnly, boundingClientRect: { top } as DOMRectReadOnly } as IntersectionObserverEntry], o as unknown as IntersectionObserver); });
      act(() => b.focus());
      at(90);
      const wrap = s.querySelector('.sg-messagelist__jump')!;
      /* hidden, and no longer said to show: no room kept clear of it */
      expect([wrap.hasAttribute('data-cramped'), document.activeElement === s, s.hasAttribute('data-jump')]).toEqual([true, true, false]);
      /* the root's bounds are already the view's top less the ring's room: a button 2 px under them fits */
      at(102);
      expect([wrap.hasAttribute('data-cramped'), s.hasAttribute('data-jump')]).toEqual([false, true]);
    } finally { (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = Real; }
  });
  it('a shrinking end (the browser clamping) is not a move up', () => {
    const { s, g, onFollowChange } = setup();
    g.height = 950;
    scrollTo(s, g, 650);
    expect(onFollowChange).not.toHaveBeenCalled();
  });
  it('input alone never leaves the end: a wheel, PageUp, a nested scroller taking the move; only the list moving does', () => {
    const { s, g, onFollowChange } = setup({ renderItem: (m) => <div style={{ overflowY: 'auto' }} data-k={m.id}>{m.text}</div> });
    fireEvent.wheel(s, { deltaY: -40 });
    fireEvent.keyDown(s, { key: 'PageUp' });
    fireEvent.wheel(s.querySelector('[data-k="m9"]')!, { deltaY: -40 });
    flush();
    expect(onFollowChange).not.toHaveBeenCalled();
    scrollTo(s, g, 690);
    expect(onFollowChange.mock.calls).toEqual([[false]]);
  });
  it('while a wheel may still move the list, it does not pull back to the end; after, it catches up', () => {
    const { s, g, rerender, onFollowChange } = setup();
    vi.mocked(performance.now).mockRestore();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    fireEvent.wheel(s, { deltaY: -40 });
    g.height = 1100;
    rerender(<List items={make(11)} onFollowChange={onFollowChange} />);
    expect(g.top).toBe(700);
    act(() => { vi.advanceTimersByTime(600); });
    expect([g.top, onFollowChange.mock.calls]).toEqual([800, []]);
  });
  it('a fling back into the end: no write to the end while the list bounces past it (WebKit on iOS reads the bounce)', () => {
    const { s, g, onFollowChange } = setup();
    scrollTo(s, g, 400);
    vi.mocked(performance.now).mockRestore();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const at = (top: number, ms = 16) => { g.top = top; fireEvent.scroll(s); flush(); act(() => { vi.advanceTimersByTime(ms); }); };
    /* the fling: into the end zone (following again), past the end, then back */
    at(600); at(690); at(730);
    /* coming back, the bounce goes on as the hold of the last move down runs out: the list does not cut it short */
    const back = [726, 718, 708].map((top) => { at(top, 200); return g.top; });
    expect([onFollowChange.mock.calls, back]).toEqual([[[false], [true]], [726, 718, 708]]);
    at(700, 600);
    expect(g.top).toBe(700);
    /* back at the end, the bounce is over: a move up leaves it */
    at(650);
    expect(onFollowChange.mock.calls).toEqual([[false], [true], [false]]);
  });
  it('past the end, held there longer than a move holds the list: no write back to the end', () => {
    const { s, g } = setup();
    scrollTo(s, g, 400);
    vi.mocked(performance.now).mockRestore();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const at = (top: number, ms = 16) => { g.top = top; fireEvent.scroll(s); flush(); act(() => { vi.advanceTimersByTime(ms); }); };
    at(690); at(730, 800);
    expect(g.top).toBe(730);
  });
  it('a message arriving while the list is held past the end: no write until the bounce is back, then the new end', () => {
    const { s, g, rerender, onFollowChange } = setup();
    scrollTo(s, g, 400);
    vi.mocked(performance.now).mockRestore();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const at = (top: number, ms = 16) => { g.top = top; fireEvent.scroll(s); flush(); act(() => { vi.advanceTimersByTime(ms); }); };
    at(690); at(730, 800);
    g.height = 1100;
    rerender(<List items={make(11)} onFollowChange={onFollowChange} />);
    flush(); act(() => { vi.advanceTimersByTime(600); });
    expect(g.top).toBe(730);
    const back = [720, 706].map((top) => { at(top, 200); return g.top; });
    expect(back).toEqual([720, 706]);
    at(700, 600);
    expect([g.top, onFollowChange.mock.calls]).toEqual([800, [[false], [true]]]);
  });
  it('a message arriving while the list bounces back from past the end: followed once the bounce is over', () => {
    const { s, g, rerender, onFollowChange } = setup();
    scrollTo(s, g, 400);
    vi.mocked(performance.now).mockRestore();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const at = (top: number, ms = 16) => { g.top = top; fireEvent.scroll(s); flush(); act(() => { vi.advanceTimersByTime(ms); }); };
    at(690); at(730); at(726);
    g.height = 1100;
    rerender(<List items={make(11)} onFollowChange={onFollowChange} />);
    flush();
    const during = [718, 708].map((top) => { at(top, 200); return g.top; });
    expect(during).toEqual([718, 708]);
    at(700, 600);
    expect([g.top, onFollowChange.mock.calls]).toEqual([800, [[false], [true]]]);
    /* and a move up from there, the bounce over, leaves the end */
    at(760);
    expect(onFollowChange.mock.calls).toEqual([[false], [true], [false]]);
  });
  it('End on the scroller follows again, even where it does not move the list', () => {
    const { s, onFollowChange } = setup({ follow: false });
    fireEvent.keyDown(s, { key: 'End' });
    expect(onFollowChange.mock.calls).toEqual([[true]]);
  });
  it('controlled: asks once while the owner holds its value, never echoes a prop change', () => {
    const { s, g, onFollowChange, rerender } = setup({ follow: true });
    scrollTo(s, g, 650);
    scrollTo(s, g, 600);
    expect(onFollowChange.mock.calls).toEqual([[false]]);
    rerender(<List items={make(10)} onFollowChange={onFollowChange} follow={false} />);
    rerender(<List items={make(10)} onFollowChange={onFollowChange} follow />);
    expect(onFollowChange).toHaveBeenCalledTimes(1);
  });
  it('controlled: a declined request does not stop following (the next message is followed)', () => {
    const { s, g, onFollowChange, rerender } = setup({ follow: true });
    scrollTo(s, g, 600);
    expect(onFollowChange.mock.calls).toEqual([[false]]);
    g.height = 1100;
    rerender(<List items={make(11)} onFollowChange={onFollowChange} follow />);
    expect(g.top).toBe(800);
  });
  it('the count: messages appended while away, not a growing answer, older messages or a returning tail', () => {
    const { s, g, rerender, onFollowChange } = setup();
    scrollTo(s, g, 500);
    const items = make(10);
    rerender(<List items={[...items, ...make(1, 10)]} onFollowChange={onFollowChange} />);
    expect(jump()!.textContent).toBe('Jump to latest · 1 new message');
    expect(screen.getByRole('button', { name: 'Jump to latest 1 new message' })).toBe(jump());
    rerender(<List items={[...items, { id: 'm10', text: 'grown' }, ...make(2, 11)]} onFollowChange={onFollowChange} />);
    rerender(<List items={[...make(3, 100), ...items, { id: 'm10', text: 'grown more' }, ...make(2, 11)]} onFollowChange={onFollowChange} />);
    expect(screen.getByRole('button', { name: 'Jump to latest 3 new messages' })).toBe(jump());
    /* replacement data with no surviving tail: a new baseline */
    rerender(<List items={make(5, 500)} onFollowChange={onFollowChange} />);
    expect(jump()!.textContent).toBe('Jump to latest');
  });
  it('the count in Korean, in the locale\'s digits', () => {
    const { s, g, rerender, onFollowChange } = setup({ locale: 'ko-KR' });
    scrollTo(s, g, 500);
    rerender(<List items={make(13)} onFollowChange={onFollowChange} locale="ko-KR" />);
    expect(screen.getByRole('button', { name: '최신 메시지로 이동 새 메시지 3개' })).toBe(jump());
  });
  it('Jump to latest: to the end, following, the count gone, its focus handed to the scroller', () => {
    const { s, g, rerender, onFollowChange } = setup();
    scrollTo(s, g, 300);
    rerender(<List items={make(12)} onFollowChange={onFollowChange} />);
    const b = jump()!;
    b.focus();
    fireEvent.click(b);
    flush();
    expect([g.top, onFollowChange.mock.calls, document.activeElement, jump()]).toEqual([700, [[false], [true]], s, null]);
  });
  it('Jump to latest with follow={false} held: to the end once, asking for true once', () => {
    const { s, g, onFollowChange, rerender } = setup({ follow: false });
    scrollTo(s, g, 300);
    expect(onFollowChange).not.toHaveBeenCalled();
    fireEvent.click(jump()!);
    flush();
    expect([g.top, onFollowChange.mock.calls]).toEqual([700, [[true]]]);
    /* the jump is done: the next message is not followed */
    g.height = 1100;
    rerender(<List items={make(11)} onFollowChange={onFollowChange} follow={false} />);
    flush();
    expect(g.top).toBe(700);
  });
  it('the count: the first messages (a first page that came late) are the baseline; a message sent again is not new', () => {
    const onFollowChange = vi.fn();
    const { container, rerender } = render(<List items={[]} defaultFollow={false} onFollowChange={onFollowChange} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000, client: 300 });
    rerender(<List items={make(3)} defaultFollow={false} onFollowChange={onFollowChange} />);
    scrollTo(s, g, 300);
    expect(jump()?.textContent).toBe('Jump to latest');
    const [a, b, c] = make(3);
    rerender(<List items={[a, c]} defaultFollow={false} onFollowChange={onFollowChange} />);
    rerender(<List items={[a, c, b]} defaultFollow={false} onFollowChange={onFollowChange} />);
    expect(jump()?.textContent).toBe('Jump to latest');
    rerender(<List items={[a, c, b, ...make(1, 9)]} defaultFollow={false} onFollowChange={onFollowChange} />);
    expect(jump()?.textContent).toBe('Jump to latest · 1 new message');
  });
  it('Jump to latest pressed by pointer leaves the focus where it was', () => {
    const { s, g } = setup();
    scrollTo(s, g, 300);
    const other = document.createElement('button'); document.body.append(other); other.focus();
    fireEvent.click(jump()!);
    expect(document.activeElement).toBe(other);
    other.remove();
  });
});

describe('MessageList: older history', () => {
  function deferred() { let resolve!: () => void, reject!: (e: unknown) => void; const promise = new Promise<void>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }
  it('one request at a time: loading words on the same button, aria-disabled, a hidden spinner; then back', async () => {
    let d = deferred();
    const load = vi.fn(() => d.promise);
    render(<List items={make(5)} hasOlder onLoadOlder={load} />);
    const b = screen.getByRole('button', { name: 'Load earlier messages' });
    fireEvent.click(b); fireEvent.click(b);
    expect([load.mock.calls.length, b.textContent, b.getAttribute('aria-disabled'), b.querySelector('[aria-hidden="true"] [role="progressbar"]') !== null]).toEqual([1, 'Loading earlier messages…', 'true', true]);
    fireEvent.click(b);
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => { d.resolve(); await d.promise; });
    expect([b.textContent, b.hasAttribute('aria-disabled'), screen.getByRole('status').textContent]).toEqual(['Load earlier messages', false, '']);
    d = deferred();
    fireEvent.click(b);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('a rejected load says so in a status that was there before; the button retries and the status clears', async () => {
    const d = deferred();
    const load = vi.fn(() => d.promise);
    render(<List items={make(5)} hasOlder onLoadOlder={load} />);
    const status = screen.getByRole('status');
    fireEvent.click(screen.getByRole('button', { name: 'Load earlier messages' }));
    await act(async () => { d.reject(new Error('offline')); await d.promise.catch(() => {}); });
    expect([screen.getByRole('status'), status.textContent]).toEqual([status, 'Could not load earlier messages']);
    fireEvent.click(screen.getByRole('button', { name: 'Load earlier messages' }));
    expect([load.mock.calls.length, status.textContent]).toEqual([2, '']);
  });
  it('earlier messages put above the focused load button, now above the view: the focus goes to the scroller; a failure, or a load that adds nothing above, keeps it (#302)', async () => {
    let d = deferred();
    const load = vi.fn(() => d.promise);
    const { container, rerender } = render(<List items={make(5, 10)} hasOlder onLoadOlder={load} />);
    const b = screen.getByRole('button', { name: 'Load earlier messages' }), scroller = container.querySelector('.sg-messagelist') as HTMLElement;
    act(() => b.focus());
    fireEvent.click(b);
    await act(async () => { d.reject(new Error('offline')); await d.promise.catch(() => {}); });
    flush();
    expect(document.activeElement).toBe(b);
    /* the button above the scroller's top, as earlier messages would push it */
    vi.spyOn(b, 'getBoundingClientRect').mockReturnValue({ top: -600, bottom: -568, left: 0, right: 100, width: 100, height: 32, x: 0, y: -600, toJSON() {} } as DOMRect);
    d = deferred();
    fireEvent.click(b);
    await act(async () => { d.resolve(); await d.promise; });
    flush();
    expect(document.activeElement).toBe(b);   /* settled, but nothing was put above yet */
    rerender(<List items={[...make(5, 0), ...make(5, 10)]} hasOlder onLoadOlder={load} />);
    flush();
    expect(document.activeElement).toBe(scroller);
  });
  it('the first message removed (not a prepend): the focus stays on the button', () => {
    const { rerender } = render(<List items={make(5, 10)} hasOlder onLoadOlder={() => {}} />);
    const b = screen.getByRole('button', { name: 'Load earlier messages' });
    act(() => b.focus());
    vi.spyOn(b, 'getBoundingClientRect').mockReturnValue({ top: -600, bottom: -568, left: 0, right: 100, width: 100, height: 32, x: 0, y: -600, toJSON() {} } as DOMRect);
    rerender(<List items={make(4, 11)} hasOlder onLoadOlder={() => {}} />);
    flush();
    expect(document.activeElement).toBe(b);
  });
  it('a reorder that moves the first message down is not a prepend: the focus stays on the button', () => {
    const { rerender } = render(<List items={make(5, 10)} hasOlder onLoadOlder={() => {}} />);
    const b = screen.getByRole('button', { name: 'Load earlier messages' });
    act(() => b.focus());
    vi.spyOn(b, 'getBoundingClientRect').mockReturnValue({ top: -600, bottom: -568, left: 0, right: 100, width: 100, height: 32, x: 0, y: -600, toJSON() {} } as DOMRect);
    const xs = make(5, 10);
    rerender(<List items={[xs[1], xs[0], ...xs.slice(2)]} hasOlder onLoadOlder={() => {}} />);
    flush();
    expect(document.activeElement).toBe(b);
  });
  it('a prepend, then an append before the next frame: the focus still moves once the frame comes', () => {
    const { container, rerender } = render(<List items={make(5, 10)} hasOlder onLoadOlder={() => {}} />);
    const b = screen.getByRole('button', { name: 'Load earlier messages' });
    act(() => b.focus());
    vi.spyOn(b, 'getBoundingClientRect').mockReturnValue({ top: -600, bottom: -568, left: 0, right: 100, width: 100, height: 32, x: 0, y: -600, toJSON() {} } as DOMRect);
    rerender(<List items={[...make(5, 0), ...make(5, 10)]} hasOlder onLoadOlder={() => {}} />);
    rerender(<List items={[...make(5, 0), ...make(6, 10)]} hasOlder onLoadOlder={() => {}} />);
    flush();
    expect(document.activeElement).toBe(container.querySelector('.sg-messagelist'));
  });
  it('earlier messages put above while the button is still in view: it keeps the focus', () => {
    const { rerender } = render(<List items={make(5, 10)} hasOlder onLoadOlder={() => {}} />);
    const b = screen.getByRole('button', { name: 'Load earlier messages' });
    act(() => b.focus());
    vi.spyOn(b, 'getBoundingClientRect').mockReturnValue({ top: 8, bottom: 40, left: 0, right: 100, width: 100, height: 32, x: 0, y: 8, toJSON() {} } as DOMRect);
    rerender(<List items={[...make(5, 0), ...make(5, 10)]} hasOlder onLoadOlder={() => {}} />);
    flush();
    expect(document.activeElement).toBe(b);
  });
  it('a throw is a failure; loadingOlder holds it busy; no promise frees it on the next turn', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const load = vi.fn(() => { throw new Error('x'); });
    const { rerender } = render(<List items={make(5)} hasOlder onLoadOlder={load} />);
    fireEvent.click(screen.getByRole('button', { name: 'Load earlier messages' }));
    expect(screen.getByRole('status').textContent).toBe('Could not load earlier messages');
    const sync = vi.fn();
    rerender(<List items={make(5)} hasOlder onLoadOlder={sync} loadingOlder />);
    fireEvent.click(screen.getByRole('button', { name: 'Loading earlier messages…' }));
    expect(sync).not.toHaveBeenCalled();
    rerender(<List items={make(5)} hasOlder onLoadOlder={sync} />);
    fireEvent.click(screen.getByRole('button', { name: 'Load earlier messages' }));
    fireEvent.click(screen.getByRole('button', { name: 'Loading earlier messages…' }));
    act(() => { vi.runAllTimers(); });
    fireEvent.click(screen.getByRole('button', { name: 'Load earlier messages' }));
    expect(sync).toHaveBeenCalledTimes(2);
  });
  it('loads once as the reader comes within a view of the top, moving up; not again until they leave and come back', async () => {
    const d = deferred();
    const load = vi.fn(() => d.promise);
    const { container } = render(<List items={make(10)} hasOlder onLoadOlder={load} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 700, height: 1000, client: 300 });
    scrollTo(s, g, 700);
    scrollTo(s, g, 350);
    expect(load).not.toHaveBeenCalled();
    scrollTo(s, g, 250);
    scrollTo(s, g, 100);
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => { d.reject(new Error('x')); await d.promise.catch(() => {}); });
    scrollTo(s, g, 50); scrollTo(s, g, 0);
    expect(load).toHaveBeenCalledTimes(1);
    scrollTo(s, g, 500); scrollTo(s, g, 200);
    expect(load).toHaveBeenCalledTimes(2);
  });
  it('a short list that scrolls (200 px past a 300 px view) loads as the reader scrolls to the top', () => {
    const load = vi.fn(() => new Promise<void>(() => {}));
    const { container } = render(<List items={make(5)} hasOlder onLoadOlder={load} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 500, client: 300 });
    scrollTo(s, g, 200);
    scrollTo(s, g, 120);
    expect(load).not.toHaveBeenCalled();
    scrollTo(s, g, 0);
    expect(load).toHaveBeenCalledTimes(1);
  });
  it('content shrinking under the reader (the browser pulling the end in) does not load', () => {
    const load = vi.fn(() => new Promise<void>(() => {}));
    const { container } = render(<List items={make(10)} hasOlder onLoadOlder={load} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000, client: 300 });
    scrollTo(s, g, 700);
    g.height = 450;
    scrollTo(s, g, 150);
    expect(load).not.toHaveBeenCalled();
  });
  it('not on mount when both ends are in view', () => {
    const load = vi.fn(() => new Promise<void>(() => {}));
    const { container } = render(<List items={make(2)} hasOlder onLoadOlder={load} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 300, client: 300 });
    scrollTo(s, g, 0);
    expect(load).not.toHaveBeenCalled();
  });
  it('the last page removes a focused button: the focus goes to the scroller', () => {
    const { container, rerender } = render(<List items={make(5)} hasOlder onLoadOlder={() => {}} />);
    screen.getByRole('button', { name: 'Load earlier messages' }).focus();
    rerender(<List items={make(5)} hasOlder={false} onLoadOlder={() => {}} />);
    expect([screen.queryByRole('button', { name: 'Load earlier messages' }), document.activeElement]).toEqual([null, container.querySelector('section')]);
  });
  it('a settlement after unmount is ignored', async () => {
    const d = deferred();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = render(<List items={make(5)} hasOlder onLoadOlder={() => d.promise} />);
    fireEvent.click(screen.getByRole('button', { name: 'Load earlier messages' }));
    unmount();
    await act(async () => { d.reject(new Error('late')); await d.promise.catch(() => {}); });
    expect(err).not.toHaveBeenCalled();
  });
});

/* an observer the test drives: what the page's would tell the list */
type FakeRO = { cb: ResizeObserverCallback; els: Set<Element> };
function fakeObserver() {
  const made: FakeRO[] = [];
  const Real = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class { cb: ResizeObserverCallback; els = new Set<Element>(); constructor(cb: ResizeObserverCallback) { this.cb = cb; made.push(this as unknown as FakeRO); } observe(e: Element) { this.els.add(e); } unobserve(e: Element) { this.els.delete(e); } disconnect() { this.els.clear(); } } as unknown as typeof ResizeObserver;
  const fire = (target: Element, w: number, hgt: number) => act(() => { for (const r of made) if (r.els.has(target)) r.cb([{ target, contentRect: { width: w, height: hgt }, borderBoxSize: [{ blockSize: hgt, inlineSize: w }] } as unknown as ResizeObserverEntry], r as unknown as ResizeObserver); });
  /* many elements of one size in one callback per observer, as a page reports a frame's changes together */
  const fireAll = (targets: Element[], w: number, hgt: number) => act(() => { for (const r of made) { const es = targets.filter((t) => r.els.has(t)).map((target) => ({ target, contentRect: { width: w, height: hgt }, borderBoxSize: [{ blockSize: hgt, inlineSize: w }] }) as unknown as ResizeObserverEntry); if (es.length) r.cb(es, r as unknown as ResizeObserver); } });
  return { fire, fireAll, restore: () => { globalThis.ResizeObserver = Real; } };
}

describe('MessageList: round two', () => {
  let draw = vi.fn((m: M) => <p>{m.text}</p>);
  beforeEach(() => { draw = vi.fn((m: M) => <p>{m.text}</p>); });
  const at = (s: HTMLElement) => rows(s).map((x) => Number(x.getAttribute('aria-posinset')));
  it('away from the end, 4 900 messages appended at once: the rows in view stay, the window bounded', () => {
    const { container, rerender } = render(<MessageList<M> items={make(100)} itemKey={(m) => m.id} renderItem={draw} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 100 * 96, client: 300 });
    layout(s, { ...g, rows: 96, get top() { return g.top; } } as Geo);
    scrollTo(s, g, 93 * 96);
    scrollTo(s, g, 93 * 96 - 10);
    const before = at(s);
    expect(before.includes(94)).toBe(true);
    draw.mockClear();
    g.height = 5000 * 96;
    rerender(<MessageList<M> items={make(5000)} itemKey={(m) => m.id} renderItem={draw} defaultFollow={false} />);
    const after = at(s);
    expect([after.includes(94), after.includes(5000), draw.mock.calls.length < 30]).toEqual([true, false, true]);
  });
  it('5 000 inserted between the window\'s first and last rows, or its last row moved to the end: a bounded window', () => {
    const items = make(1000);
    const { container, rerender } = render(<MessageList<M> items={items} itemKey={(m) => m.id} renderItem={draw} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000 * 96, client: 300 });
    layout(s, { ...g, rows: 96, get top() { return g.top; } } as Geo);
    scrollTo(s, g, 500 * 96);
    scrollTo(s, g, 500 * 96 - 10);
    const mid = at(s);
    const lastKey = `m${mid.at(-1)! - 1}`;
    draw.mockClear();
    rerender(<MessageList<M> items={[...items.slice(0, 501), ...make(5000, 2000), ...items.slice(501)]} itemKey={(m) => m.id} renderItem={draw} defaultFollow={false} />);
    expect([rows(s).length < 40, draw.mock.calls.length < 40]).toEqual([true, true]);
    draw.mockClear();
    rerender(<MessageList<M> items={[...items.filter((m) => m.id !== lastKey), items.find((m) => m.id === lastKey)!]} itemKey={(m) => m.id} renderItem={draw} defaultFollow={false} />);
    expect([rows(s).length < 40, draw.mock.calls.length < 40]).toEqual([true, true]);
  });
  it('a render React sets aside (a suspended transition) never receives a request: the committed callback does', async () => {
    const a = vi.fn(), b = vi.fn();
    const never = new Promise(() => {});
    const Hang = ({ on }: { on: boolean }) => { if (on) throw never; return null; };
    let set!: (v: boolean) => void;
    function App() {
      const [next, setNext] = useState(false); set = setNext;
      return <Suspense fallback={<p>wait</p>}><List items={make(10)} onFollowChange={next ? b : a} /><Hang on={next} /></Suspense>;
    }
    const { container } = render(<App />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000, client: 300 });
    scrollTo(s, g, 700);
    await act(async () => { startTransition(() => set(true)); });
    expect(container.querySelector('section')).toBe(s);
    scrollTo(s, g, 500);
    expect([a.mock.calls, b.mock.calls]).toEqual([[[false]], []]);
  });
  it('a viewport grown at the same width draws the rows it now shows', () => {
    const ro = fakeObserver();
    try {
      const { container } = render(<MessageList<M> items={make(200)} itemKey={(m) => m.id} renderItem={draw} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 200 * 96, client: 300 });
      ro.fire(s, 300, 300);
      scrollTo(s, g, 50 * 96); scrollTo(s, g, 50 * 96 - 10);
      const small = rows(s).length;
      g.client = 1500;
      ro.fire(s, 300, 1500);
      flush();
      expect(rows(s).length).toBeGreaterThan(small + 10);
    } finally { ro.restore(); }
  });
  it('the scrollbar let go: the drag\'s last move counts (leaving the end) before anything held is written', () => {
    const onFollowChange = vi.fn();
    const { container, rerender } = render(<List items={make(10)} onFollowChange={onFollowChange} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000, client: 300 });
    scrollTo(s, g, 700);
    fireEvent.pointerDown(s);
    g.height = 1100;
    rerender(<List items={make(11)} onFollowChange={onFollowChange} />);
    expect(g.top).toBe(700);   /* held while dragged */
    g.top = 300;
    fireEvent.pointerUp(window);
    expect([g.top, onFollowChange.mock.calls]).toEqual([300, [[false]]]);
  });
  it('hidden with the scrollbar held (Suspense), and let go meanwhile: followed again once shown', async () => {
    const never = new Promise<void>(() => {});
    const Wait = ({ on }: { on: boolean }) => { if (on) throw never; return null; };
    const ui = (n: number, on: boolean) => <Suspense fallback={null}><List items={make(n)} /><Wait on={on} /></Suspense>;
    const { container, rerender } = render(ui(10, false));
    const s = container.querySelector('section')!, g = geometry(s, { top: 0, height: 1000, client: 300 });
    scrollTo(s, g, 700);
    fireEvent.pointerDown(s, { pointerId: 1 });
    await act(async () => { rerender(ui(10, true)); });
    fireEvent.pointerUp(window, { pointerId: 1 });
    await act(async () => { rerender(ui(10, false)); });
    g.height = 1100;
    rerender(ui(11, false));
    expect(g.top).toBe(800);
  });
  it('the list let go where the page stops the release, or as the window loses the focus: followed again (#603 R-156)', () => {
    for (const end of ['stopped', 'blur', 'another pointer'] as const) {
      const { container, rerender, unmount } = render(<List items={make(10)} />);
      const s = container.querySelector('section')!, g = geometry(s, { top: 0, height: 1000, client: 300 });
      scrollTo(s, g, 700);
      fireEvent.pointerDown(s, { pointerId: 1 });
      const stop = (e: Event) => e.stopPropagation();
      document.body.addEventListener('pointerup', stop);
      if (end === 'blur') fireEvent.blur(window); else fireEvent.pointerUp(s, { pointerId: end === 'stopped' ? 1 : 2 });
      document.body.removeEventListener('pointerup', stop);
      g.height = 1100;
      rerender(<List items={make(11)} />);
      expect(g.top, end).toBe(end === 'another pointer' ? 700 : 800);
      unmount();
    }
  });
  it('Tab: a message\'s own Shift+Tab handler keeps the focus; a hidden or disabled control is not a stop', () => {
    const items = make(200);
    const renderItem = (m: M) => {
      const i = Number(m.id.slice(1));
      if (i === 120) return <textarea aria-label="edit" onKeyDown={(e) => { if (e.key === 'Tab' && e.shiftKey) e.preventDefault(); }} />;
      if (i === 125) return <button type="button" style={{ display: 'none' }}>hidden</button>;
      if (i === 128) return <fieldset disabled><button type="button">off</button></fieldset>;
      if (i === 150) return <button type="button">next</button>;
      return <p>{m.text}</p>;
    };
    /* no checkVisibility here (jsdom, as Safari before 17.4): the boxes and computed visibility decide */
    expect(typeof (HTMLElement.prototype as unknown as { checkVisibility?: unknown }).checkVisibility).toBe('undefined');
    {
      const { container } = render(<MessageList<M> items={items} itemKey={(m) => m.id} defaultFollow={false} renderItem={renderItem} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 200 * 96, client: 300 });
      layout(s, { ...g, rows: 96, get top() { return g.top; } } as Geo);
      scrollTo(s, g, 118 * 96); scrollTo(s, g, 118 * 96 - 10);
      const ta = screen.getByRole('textbox', { name: 'edit' });
      act(() => { ta.focus(); });
      const back = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
      act(() => { ta.dispatchEvent(back); });
      expect([back.defaultPrevented, document.activeElement]).toEqual([true, ta]);
      fireEvent.keyDown(ta, { key: 'Tab' });
      expect(screen.queryByRole('button', { name: 'next' })).not.toBeNull();
    }
  });
  it('the messages in view hold their place when the first four are removed (the fifth in view is kept)', () => {
    const items = make(40);
    const { container, rerender } = render(<List items={items} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 0, client: 600, rows: 100 });
    layout(s, g);
    scrollTo(s, g, 1000);
    rerender(<List items={[...items.slice(0, 10), ...items.slice(14)]} defaultFollow={false} />);
    expect(g.top).toBe(600);
  });
  it('a loader retired in the commit that a move up came with is not called', () => {
    const load = vi.fn(() => new Promise<void>(() => {}));
    const { container, rerender } = render(<List items={make(10)} hasOlder onLoadOlder={load} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000, client: 300 });
    scrollTo(s, g, 700);
    g.top = 100;   /* the move, not yet read by a frame */
    rerender(<List items={make(10)} hasOlder={false} onLoadOlder={load} />);
    flush();
    expect(load).not.toHaveBeenCalled();
  });
  it('the count: the old tail replaced in the same update ([A, B, C] to [A, B, D]) counts D; a counted message removed leaves the rest counted', () => {
    const { container, rerender } = render(<List items={make(3)} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000, client: 300 });
    scrollTo(s, g, 300);
    const [a, b] = make(3), d = make(1, 9)[0], e = make(1, 10)[0];
    rerender(<List items={[a, b, d]} defaultFollow={false} />);
    expect(screen.getByRole('button', { name: 'Jump to latest 1 new message' })).toBeTruthy();
    rerender(<List items={[a, b, d, e]} defaultFollow={false} />);
    rerender(<List items={[a, b, d]} defaultFollow={false} />);
    expect(screen.getByRole('button', { name: 'Jump to latest 1 new message' })).toBeTruthy();
  });
  it('a wheel a nested scroller takes does not hold the list; input that never moves it holds it at most 600 ms', () => {
    vi.mocked(performance.now).mockRestore();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const { container, rerender } = render(<List items={make(10)} renderItem={(m) => <div style={{ overflowY: 'auto' }} data-k={m.id}>{m.text}</div>} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000, client: 300 });
    g.top = 700; fireEvent.scroll(s); flush();
    act(() => { vi.advanceTimersByTime(500); });
    const inner = s.querySelector<HTMLElement>('[data-k="m9"]')!;
    geometry(inner, { top: 20, height: 200, client: 100 });
    fireEvent.wheel(inner, { deltaY: -40 });
    g.height = 1100;
    rerender(<List items={make(11)} renderItem={(m) => <div style={{ overflowY: 'auto' }} data-k={m.id}>{m.text}</div>} />);
    expect(g.top).toBe(800);
    for (let i = 0; i < 6; i++) { fireEvent.wheel(s, { deltaY: -40 }); act(() => { vi.advanceTimersByTime(150); }); }
    g.height = 1200;
    rerender(<List items={make(12)} renderItem={(m) => <div style={{ overflowY: 'auto' }} data-k={m.id}>{m.text}</div>} />);
    act(() => { vi.advanceTimersByTime(100); });
    expect(g.top).toBe(900);
  });
  it('a callback ref\'s cleanup (React 19) runs as the list goes, in place of the call with null', () => {
    const calls: string[] = [];
    const cb = (el: HTMLElement | null) => { calls.push(el ? 'attach' : 'null'); return () => { calls.push('cleanup'); }; };
    const { unmount } = render(<MessageList<M> ref={cb} items={make(2)} itemKey={(m) => m.id} renderItem={(m) => <p>{m.text}</p>} />);
    unmount();
    expect(calls).toEqual(['attach', 'cleanup']);
  });
  it('"Today" turns over at the first midnight where a clock set back across midnight dates it twice (St John\'s, 1 November 2009)', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(Date.parse('2009-10-31T22:00Z'));
    const { container } = render(<List items={[{ id: 'x', text: 'x', at: Date.parse('2009-10-31T20:00Z') }]} dateOf={(m) => m.at} timeZone="America/St_Johns" />);
    const label = () => container.querySelector('time.sg-messagelist__day')!.textContent;
    expect(label()).toBe('Today');
    act(() => { vi.advanceTimersByTime(Date.parse('2009-11-01T02:30:01Z') - Date.parse('2009-10-31T22:00Z')); });
    expect(label()).toBe('Yesterday');
  });
});

describe('MessageList: round three', () => {
  const lay = (s: HTMLElement, g: Geo) => layout(s, new Proxy(g, { get: (t, k) => (k === 'rows' ? 96 : t[k as keyof Geo]) }) as Geo);
  const at = (s: HTMLElement) => rows(s).map((x) => Number(x.getAttribute('aria-posinset')));
  it('5 000 inserted just above the row the reader moved to before the frame came: that row is drawn and kept in place', () => {
    const items = make(1000);
    const { container, rerender } = render(<List items={items} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 500 * 96); scrollTo(s, g, 500 * 96 - 1);
    g.top = 503 * 96;   /* the reader's move, no frame yet */
    g.height = 6000 * 96;
    rerender(<List items={[...items.slice(0, 503), ...make(5000, 5000), ...items.slice(503)]} defaultFollow={false} />);
    flush();
    expect([g.top, at(s).includes(5504), rows(s).length < 40]).toEqual([5503 * 96, true, true]);
  });
  it('4 900 appended while a wheel holds the list: the rows around the reader stay drawn; the end is drawn as it is gone to', async () => {
    const { container, rerender } = render(<List items={make(100)} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 100 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 100 * 96 - 300);
    fireEvent.wheel(s, { deltaY: -40 });
    g.height = 5000 * 96;
    rerender(<List items={make(5000)} />);
    expect([at(s).includes(100), at(s).includes(5000), g.top]).toEqual([true, false, 100 * 96 - 300]);
    clock += 1000;
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    flush();
    expect([at(s).includes(5000), g.top]).toEqual([true, 5000 * 96 - 300]);
  });
  it('End in a list held at follow={false}: the next 4 900 messages do not move the window to the new end', () => {
    const onFollowChange = vi.fn();
    const { container, rerender } = render(<List items={make(100)} follow={false} onFollowChange={onFollowChange} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 100 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 100 * 96 - 310); scrollTo(s, g, 100 * 96 - 300);
    fireEvent.keyDown(s, { key: 'End' });
    flush();
    g.height = 5000 * 96;
    rerender(<List items={make(5000)} follow={false} onFollowChange={onFollowChange} />);
    flush();
    expect([at(s).includes(100), at(s).includes(5000), g.top]).toEqual([true, false, 100 * 96 - 300]);
  });
  it('a first page that comes late, defaultFollow={false}: it opens at its end, once', () => {
    const ro = fakeObserver();
    try {
      const { container, rerender } = render(<List items={[]} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 0, client: 300 });
      lay(s, g);
      ro.fire(s, 300, 300);
      g.height = 100 * 96;
      rerender(<List items={make(100)} defaultFollow={false} />);
      ro.fire(s, 300, 300);
      flush();
      expect([g.top, at(s).includes(100)]).toEqual([100 * 96 - 300, true]);
      g.height = 101 * 96;
      rerender(<List items={make(101)} defaultFollow={false} />);
      ro.fire(s, 300, 300);
      expect(g.top).toBe(100 * 96 - 300);
    } finally { ro.restore(); }
  });
  it('an image above the view that grew before an append was measured: the append keeps the correction', () => {
    const items = make(60);
    const { container, rerender } = render(<List items={items} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 60 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 41 * 96 + 5); scrollTo(s, g, 41 * 96);
    g.grew = [38, 80];   /* row 39 drawn 80 px taller, the observer not told yet */
    g.height += 80;
    rerender(<List items={make(61)} defaultFollow={false} />);
    expect(g.top).toBe(41 * 96 + 80);
  });
  it('controlled follow={true} held: after a declined request and a return to the end, the next move up asks again', () => {
    const onFollowChange = vi.fn();
    const { container } = render(<List items={make(10)} follow onFollowChange={onFollowChange} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000, client: 300 });
    scrollTo(s, g, 700);
    scrollTo(s, g, 600);
    scrollTo(s, g, 695);
    scrollTo(s, g, 600);
    expect(onFollowChange.mock.calls).toEqual([[false], [false]]);
  });
  it('the focused message removed: the scroller takes the focus', () => {
    const { container, rerender } = render(<MessageList<M> items={make(10)} itemKey={(m) => m.id} renderItem={(m) => <button type="button">{m.text}</button>} />);
    act(() => { screen.getByRole('button', { name: 'Message 9' }).focus(); });
    rerender(<MessageList<M> items={make(9)} itemKey={(m) => m.id} renderItem={(m) => <button type="button">{m.text}</button>} />);
    expect(document.activeElement).toBe(container.querySelector('section'));
  });
  it('a time out of Date\'s range is undated (the server does not throw)', () => {
    const host = document.createElement('div');
    host.innerHTML = renderToString(<List items={[{ id: 'a', text: 'a', at: 1e18 }, { id: 'b', text: 'b', at: Date.parse('2026-11-30T09:00Z') }]} dateOf={(m) => m.at} />);
    expect([...host.querySelectorAll('time.sg-messagelist__day')].map((t) => t.getAttribute('datetime'))).toEqual(['2026-11-30']);
  });
});

describe('MessageList: round four', () => {
  const lay = (s: HTMLElement, g: Geo) => layout(s, new Proxy(g, { get: (t, k) => (k === 'rows' ? 96 : t[k as keyof Geo]) }) as Geo);
  const at = (s: HTMLElement) => rows(s).map((x) => Number(x.getAttribute('aria-posinset')));
  for (const how of ['an upward wheel', 'the scrollbar held'] as const) {
    it(`4 900 earlier messages arriving at the end of a followed list during ${how}: the view kept in the same commit`, () => {
      const { container, rerender } = render(<List items={make(100, 5000)} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 100 * 96, client: 300 });
      lay(s, g);
      scrollTo(s, g, 100 * 96 - 310); scrollTo(s, g, 100 * 96 - 300);
      if (how === 'an upward wheel') fireEvent.wheel(s, { deltaY: -40 }); else fireEvent.pointerDown(s);
      g.height = 5000 * 96;
      rerender(<List items={[...make(4900), ...make(100, 5000)]} />);
      expect([g.top, at(s).includes(5000)]).toEqual([4999 * 96 - 204, true]);
      if (how === 'the scrollbar held') fireEvent.pointerUp(window);
    });
  }
  for (const grew of [80, 404, 600]) {
    it(`an image above the view grown ${grew} px before an append is measured: the reader's message kept`, () => {
      const { container, rerender } = render(<List items={make(60)} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 60 * 96, client: 300 });
      lay(s, g);
      scrollTo(s, g, 41 * 96 + 5); scrollTo(s, g, 41 * 96);
      g.grew = [38, grew]; g.height += grew;
      rerender(<List items={make(61)} defaultFollow={false} />);
      expect(g.top).toBe(41 * 96 + grew);
    });
  }
  it('5 000 inserted between the row the reader moved to and the one they left, before the frame: the view stays', () => {
    const items = make(1000);
    const { container, rerender } = render(<List items={items} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 500 * 96 + 1); scrollTo(s, g, 500 * 96);
    g.top = 498 * 96;   /* two rows up, no frame yet */
    g.height = 6000 * 96;
    rerender(<List items={[...items.slice(0, 499), ...make(5000, 5000), ...items.slice(499)]} defaultFollow={false} />);
    flush();
    expect([g.top, at(s).includes(499)]).toEqual([498 * 96, true]);
  });
  it('a row grown 3 000 px, the reader 1 500 px into it, two appends before it is measured: no loop, the view kept', () => {
    const { container, rerender } = render(<List items={make(60)} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 60 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 41 * 96 + 5); scrollTo(s, g, 41 * 96);
    g.grew = [41, 3000]; g.height += 3000;
    g.top = 41 * 96 + 1500;
    rerender(<List items={make(61)} defaultFollow={false} />);
    rerender(<List items={make(62)} defaultFollow={false} />);
    expect([g.top, at(s).includes(42)]).toEqual([41 * 96 + 1500, true]);
    /* the frame (jsdom has no observer to measure the row: only the position is checked) */
    flush();
    expect(g.top).toBe(41 * 96 + 1500);
  });
  it('a private-use locale: the count and the dates fall back to en-US formats', () => {
    const { container, rerender } = render(<List items={make(3)} locale="x-company" defaultFollow={false} dateOf={() => Date.parse('2026-11-30T09:00Z')} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000, client: 300 });
    scrollTo(s, g, 300);
    rerender(<List items={make(5)} locale="x-company" defaultFollow={false} dateOf={() => Date.parse('2026-11-30T09:00Z')} />);
    expect(screen.getByRole('button', { name: 'Jump to latest 2 new messages' })).toBeTruthy();
  });
  it('End on an empty list held at follow={false}: the first page that comes late still opens at its end', () => {
    const ro = fakeObserver();
    try {
      const { container, rerender } = render(<List items={[]} follow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 0, client: 300 });
      lay(s, g);
      ro.fire(s, 300, 300);
      fireEvent.keyDown(s, { key: 'End' });
      g.height = 100 * 96;
      rerender(<List items={make(100)} follow={false} />);
      ro.fire(s, 300, 300);
      flush();
      expect(g.top).toBe(100 * 96 - 300);
    } finally { ro.restore(); }
  });
});

describe('MessageList: round five', () => {
  const lay = (s: HTMLElement, g: Geo) => layout(s, new Proxy(g, { get: (t, k) => (k === 'rows' ? 96 : t[k as keyof Geo]) }) as Geo);
  const at = (s: HTMLElement) => rows(s).map((x) => Number(x.getAttribute('aria-posinset')));
  it('an append 120 000 px inside a tall message not yet measured mounts a bounded number of rows', () => {
    const draw = vi.fn((m: M) => <p>{m.text}</p>);
    const { container, rerender } = render(<MessageList<M> items={make(1000)} itemKey={(m) => m.id} renderItem={draw} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 41 * 96 + 5); scrollTo(s, g, 41 * 96);
    g.grew = [41, 130000]; g.height += 130000;
    g.top = 41 * 96 + 120000;
    draw.mockClear();
    rerender(<MessageList<M> items={make(1001)} itemKey={(m) => m.id} renderItem={draw} defaultFollow={false} />);
    rerender(<MessageList<M> items={make(1002)} itemKey={(m) => m.id} renderItem={draw} defaultFollow={false} />);
    flush();
    expect([rows(s).length <= 70, draw.mock.calls.length <= 140, g.top]).toEqual([true, true, 41 * 96 + 120000]);
  });
  it('1 000 earlier messages arriving during a long scrollbar jump: the row at the destination is kept there', () => {
    const items = make(1000);
    const { container, rerender } = render(<List items={items} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 700 * 96 + 1); scrollTo(s, g, 700 * 96);
    fireEvent.pointerDown(s);
    g.top = 400 * 96;   /* the jump, no frame yet: nothing drawn there */
    g.height = 2000 * 96;
    rerender(<List items={[...make(1000, 5000), ...items]} defaultFollow={false} />);
    flush();
    fireEvent.pointerUp(window);
    flush();
    expect([g.top, at(s).includes(1401)]).toEqual([1400 * 96, true]);
  });
  it('after a move up, a row below the new top that grew does not let the old top win an insertion between them', () => {
    const items = make(1000);
    const { container, rerender } = render(<List items={items} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 500 * 96 + 1); scrollTo(s, g, 500 * 96);
    g.top = 498 * 96;
    g.grew = [498, 30]; g.height = 6000 * 96 + 30;
    rerender(<List items={[...items.slice(0, 499), ...make(5000, 5000), ...items.slice(499)]} defaultFollow={false} />);
    flush();
    expect(g.top).toBe(498 * 96);
  });
  it('a scroll frame before the observer reports an image above that grew: the correction still comes', () => {
    const ro = fakeObserver();
    try {
      const { container } = render(<List items={make(60)} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 60 * 96, client: 300 });
      lay(s, g);
      scrollTo(s, g, 41 * 96 + 5); scrollTo(s, g, 41 * 96);
      g.top = 41 * 96 + 1; fireEvent.scroll(s);
      g.grew = [38, 600]; g.height += 600;
      flush();   /* the frame first */
      const li = rows(s).find((x) => x.querySelector('.sg-messagelist__item')!.textContent === 'Message 38')!;
      ro.fire(li, 300, 96 + 600);
      expect(g.top).toBe(41 * 96 + 1 + 600);
    } finally { ro.restore(); }
  });
});

/* #165: a size change the observer has not reported yet, meeting the reader's move or a data update before it does.
   The reader moves the layout they last saw, so the list keeps, for every row drawn, where it stood then (its top and
   its message's top in the scroller's content); the row at the view's top there, after the move, is the one kept, and
   whatever has moved it since without being measured is put right */
describe('MessageList: an unmeasured change meeting a move or an update (#165)', () => {
  const lay = (s: HTMLElement, g: Geo) => layout(s, new Proxy(g, { get: (t, k) => (k === 'rows' ? 96 : t[k as keyof Geo]) }) as Geo);
  const at = (s: HTMLElement) => rows(s).map((x) => Number(x.getAttribute('aria-posinset')));
  const rowOf = (s: HTMLElement, text: string) => rows(s).find((x) => x.querySelector('.sg-messagelist__item')!.textContent === text)!;
  it('an image above the view grown 600 px, then a 1 px move and an append before the observer: the correction kept', () => {
    const { container, rerender } = render(<List items={make(60)} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 60 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 41 * 96 + 5); scrollTo(s, g, 41 * 96);
    g.grew = [38, 600]; g.height += 600;
    g.top = 41 * 96 + 1;   /* the reader's move, no frame yet */
    rerender(<List items={make(61)} defaultFollow={false} />);
    expect(g.top).toBe(41 * 96 + 1 + 600);
    flush();
    expect(g.top).toBe(41 * 96 + 1 + 600);
  });
  for (const frame of [false, true]) {
    it(`the same with the scrollbar let go before the observer${frame ? ', a frame between' : ''}: the correction still comes`, () => {
      const ro = fakeObserver();
      try {
        const { container } = render(<List items={make(60)} defaultFollow={false} />);
        const s = container.querySelector('section')!;
        const g = geometry(s, { top: 0, height: 60 * 96, client: 300 });
        lay(s, g);
        scrollTo(s, g, 41 * 96 + 5); scrollTo(s, g, 41 * 96);
        fireEvent.pointerDown(s);
        g.grew = [38, 600]; g.height += 600;
        g.top = 41 * 96 + 1; fireEvent.scroll(s);
        if (frame) flush();
        fireEvent.pointerUp(window);
        ro.fire(rowOf(s, 'Message 38'), 300, 96 + 600);
        expect(g.top).toBe(41 * 96 + 1 + 600);
      } finally { ro.restore(); }
    });
  }
  it('two rows up, the new top grown 600 px and a scroll frame before the observer, then 5 000 inserted below it: the view stays', () => {
    const items = make(1000);
    const { container, rerender } = render(<List items={items} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 500 * 96 + 1); scrollTo(s, g, 500 * 96);
    g.top = 498 * 96; fireEvent.scroll(s);
    g.grew = [498, 600]; g.height += 600;
    flush();   /* the scroll frame, the growth not reported */
    g.height = 6000 * 96 + 600;
    rerender(<List items={[...items.slice(0, 499), ...make(5000, 5000), ...items.slice(499)]} defaultFollow={false} />);
    flush();
    expect([g.top, at(s).includes(499)]).toEqual([498 * 96, true]);
  });
  it('a row in view grown before the observer, then a long scrollbar jump up: the frame draws the destination and keeps it', () => {
    const { container } = render(<List items={make(1000)} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000 * 96, client: 300 });
    lay(s, g);
    scrollTo(s, g, 700 * 96 + 1); scrollTo(s, g, 700 * 96);
    fireEvent.pointerDown(s);
    g.grew = [700, 600]; g.height += 600;   /* below the destination, not reported */
    g.top = 400 * 96; fireEvent.scroll(s);   /* nothing drawn there */
    flush();
    expect([g.top, at(s).includes(401), at(s).includes(701)]).toEqual([400 * 96, true, false]);
    fireEvent.pointerUp(window);
    flush();
    expect([g.top, at(s).includes(401)]).toEqual([400 * 96, true]);
  });
  it('a long scrollbar jump to rows not drawn lands where the scrollbar put it, the message 8 px below its row\'s top', () => {
    const { container } = render(<List items={make(1000)} defaultFollow={false} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 1000 * 96, client: 300, pad: 8 });
    lay(s, g);
    scrollTo(s, g, 700 * 96 + 1); scrollTo(s, g, 700 * 96);
    fireEvent.pointerDown(s);
    g.top = 400 * 96 + 30; fireEvent.scroll(s);
    flush();
    fireEvent.pointerUp(window);
    flush();
    expect([g.top, at(s).includes(401)]).toEqual([400 * 96 + 30, true]);
  });
  it('more than 60 rows in view (10 px rows, a 900 px view): every row in view is drawn, at the end and in the middle', () => {
    const ro = fakeObserver();
    try {
      const { container } = render(<List items={make(1000)} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 1000 * 10, client: 900 });
      layout(s, new Proxy(g, { get: (t, k) => (k === 'rows' ? 10 : t[k as keyof Geo]) }) as Geo);
      /* the observer reports the view and every row drawn, frame by frame, until the window stands still */
      const report = () => { ro.fire(s, 300, 900); for (let i = 0; i < 6; i++) { ro.fireAll(rows(s), 300, 10); flush(); } };
      g.top = 1000 * 10 - 900;
      report();
      const end = at(s);
      expect([g.top, end.at(-1), end.includes(1000 - 89)]).toEqual([1000 * 10 - 900, 1000, true]);
      scrollTo(s, g, 500 * 10 + 3); scrollTo(s, g, 500 * 10);
      report();
      const mid = at(s);
      expect([mid.includes(501), mid.includes(501 + 89), mid.length <= 3 * 90 + 2]).toEqual([true, true, true]);
    } finally { ro.restore(); }
  });
  it('the first rows measured 1 px tall: the window still holds no more than 16 px rows would fill', () => {
    const ro = fakeObserver();
    try {
      const { container } = render(<List items={make(1000)} />);
      const s = container.querySelector('section')!;
      geometry(s, { top: 1000 * 96 - 300, height: 1000 * 96, client: 300 });
      ro.fire(s, 300, 300);
      for (let i = 0; i < 4; i++) { for (const r of rows(s)) ro.fire(r, 300, 1); flush(); }
      expect(rows(s).length).toBeLessThanOrEqual(60);
    } finally { ro.restore(); }
  });
  it('every message drawn: a long move with no commit, then a row above the view grown and reported, is put right', () => {
    const ro = fakeObserver();
    try {
      const { container } = render(<List items={make(100)} virtualize={false} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 100 * 96, client: 300 });
      lay(s, g);
      scrollTo(s, g, 20 * 96 + 5); scrollTo(s, g, 20 * 96);
      scrollTo(s, g, 40 * 96);
      g.grew = [36, 600]; g.height += 600;
      ro.fire(rowOf(s, 'Message 36'), 300, 96 + 600);
      expect(g.top).toBe(40 * 96 + 600);
    } finally { ro.restore(); }
  });
  it('a row below the view\'s top grown, an update, then a move past it, all before the report: the move is read on the layout reported', () => {
    const ro = fakeObserver();
    try {
      const { container, rerender } = render(<List items={make(40)} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 40 * 96, client: 300 });
      lay(s, g);
      ro.fire(s, 300, 300);
      for (const r of rows(s)) ro.fire(r, 300, 96);
      scrollTo(s, g, 20 * 96 + 5); scrollTo(s, g, 20 * 96);
      g.grew = [22, 600]; g.height += 600;
      rerender(<List items={make(40)} defaultFollow={false} className="x" />);
      expect(g.top).toBe(20 * 96);
      g.top = 23 * 96; fireEvent.scroll(s);
      ro.fire(rowOf(s, 'Message 22'), 300, 96 + 600);
      expect(g.top).toBe(23 * 96 + 600);
    } finally { ro.restore(); }
  });
  it('a row above the view grown far, a move before the report: the refresh near the edge keeps the row moved to', () => {
    const ro = fakeObserver();
    try {
      const { container } = render(<List items={make(40)} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 40 * 96, client: 300 });
      lay(s, g);
      scrollTo(s, g, 1005); scrollTo(s, g, 1000);
      g.grew = [9, 1600]; g.height += 1600;
      g.top = 1400; fireEvent.scroll(s); flush();
      ro.fire(rowOf(s, 'Message 9'), 300, 96 + 1600);
      expect(g.top).toBe(3000);
    } finally { ro.restore(); }
  });
  it('a day label added above the message in view, then reported: the view moves once, by the label', () => {
    const ro = fakeObserver();
    const day = Date.parse('2026-11-30T09:00Z'), next = Date.parse('2026-12-01T09:00Z');
    const items = (split: boolean) => make(40).map((m, i) => ({ ...m, at: split && i >= 10 ? next : day }));
    try {
      const { container, rerender } = render(<List items={items(false)} dateOf={(m) => m.at} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 40 * 96 + 30, client: 300, labels: true });
      lay(s, g);
      ro.fire(s, 300, 300);
      for (const r of rows(s)) ro.fire(r, 300, r.getBoundingClientRect().height);
      scrollTo(s, g, 1080); scrollTo(s, g, 1076);   /* message 10's row ends 10 px into the view */
      g.height += 30;
      rerender(<List items={items(true)} dateOf={(m) => m.at} defaultFollow={false} />);
      expect(g.top).toBe(1106);
      const li = rowOf(s, 'Message 10');
      ro.fire(li, 300, li.getBoundingClientRect().height);
      expect(g.top).toBe(1106);
    } finally { ro.restore(); }
  });
  it('a day label added above a message that got as much shorter (its row no taller): read where it is, not as reported', () => {
    const ro = fakeObserver();
    const day = Date.parse('2026-11-30T09:00Z'), next = Date.parse('2026-12-01T09:00Z');
    const items = (split: boolean) => make(40).map((m, i) => ({ ...m, at: split && i >= 10 ? next : day }));
    try {
      const { container, rerender } = render(<List items={items(false)} dateOf={(m) => m.at} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 40 * 96 + 30, client: 300, labels: true });
      lay(s, g);
      ro.fire(s, 300, 300);
      for (const r of rows(s)) ro.fire(r, 300, r.getBoundingClientRect().height);
      scrollTo(s, g, 515); scrollTo(s, g, 510);
      g.grew = [10, -30];
      rerender(<List items={items(true)} dateOf={(m) => m.at} defaultFollow={false} />);
      expect(g.top).toBe(510);
      g.top = 1020;   /* message 10 at the view's top */
      ro.fire(s, 300, 300);
      expect(g.top).toBe(1020);
    } finally { ro.restore(); }
  });
  it('then that row grows below its message, an update and a move to it before the report: its message read where it is', () => {
    const ro = fakeObserver();
    const day = Date.parse('2026-11-30T09:00Z'), next = Date.parse('2026-12-01T09:00Z');
    const items = (split: boolean) => make(40).map((m, i) => ({ ...m, at: split && i >= 10 ? next : day }));
    try {
      const { container, rerender } = render(<List items={items(false)} dateOf={(m) => m.at} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 40 * 96 + 30, client: 300, labels: true });
      lay(s, g);
      ro.fire(s, 300, 300);
      for (const r of rows(s)) ro.fire(r, 300, r.getBoundingClientRect().height);
      scrollTo(s, g, 515); scrollTo(s, g, 510);
      g.grew = [10, -30];
      rerender(<List items={items(true)} dateOf={(m) => m.at} defaultFollow={false} />);
      g.grew = [10, 70]; g.height += 100;   /* grown 100 px below its message */
      rerender(<List items={items(true)} dateOf={(m) => m.at} defaultFollow={false} className="x" />);
      expect(g.top).toBe(510);
      g.top = 1020;   /* message 10 at the view's top */
      const li = rowOf(s, 'Message 10');
      ro.fire(li, 300, li.getBoundingClientRect().height);
      expect(g.top).toBe(1020);
    } finally { ro.restore(); }
  });
  it('a row in view shrunk 60 px, an update, then a move before the report: the move is read on the layout reported', () => {
    const ro = fakeObserver();
    try {
      const { container, rerender } = render(<List items={make(40)} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 40 * 96, client: 300 });
      lay(s, g);
      ro.fire(s, 300, 300);
      for (const r of rows(s)) ro.fire(r, 300, 96);
      scrollTo(s, g, 955); scrollTo(s, g, 950);
      g.grew = [9, -60]; g.height -= 60;
      rerender(<List items={make(40)} defaultFollow={false} className="x" />);
      expect(g.top).toBe(950);
      g.top = 1056;   /* message 11's top, as last reported */
      ro.fire(rowOf(s, 'Message 9'), 300, 36);
      expect(g.top).toBe(996);
    } finally { ro.restore(); }
  });
  it('the row in view shrunk 900 px (out of the rows read around the view), an update, a move, then the report: read on the layout reported', () => {
    const ro = fakeObserver();
    try {
      const { container, rerender } = render(<List items={make(40)} defaultFollow={false} />);
      const s = container.querySelector('section')!;
      const g = geometry(s, { top: 0, height: 40 * 96 + 904, client: 100, grew: [0, 904] });
      lay(s, g);
      ro.fire(s, 300, 100);
      for (const r of rows(s)) ro.fire(r, 300, r.getBoundingClientRect().height);
      scrollTo(s, g, 805); scrollTo(s, g, 800);   /* 800 px into the first message, 1 000 px tall */
      g.grew = [0, 4]; g.height -= 900;
      rerender(<List items={make(40)} defaultFollow={false} className="x" />);
      expect(g.top).toBe(800);
      g.top = 1050;
      ro.fire(rowOf(s, 'Message 0'), 300, 100);
      expect(g.top).toBe(150);
    } finally { ro.restore(); }
  });
  it('a hidden row far below: the rows in view are still found (the scroller 1 000 px down the page)', () => {
    const { container, rerender } = render(<List items={make(100)} virtualize={false} defaultFollow={false} renderItem={(m) => (m.id === 'm50' ? <p data-gone="">{m.text}</p> : <p>{m.text}</p>)} />);
    const s = container.querySelector('section')!;
    const g = geometry(s, { top: 0, height: 100 * 96, client: 300, off: 1000 });
    lay(s, g);
    scrollTo(s, g, 40 * 96 + 5); scrollTo(s, g, 40 * 96);
    g.grew = [38, 600]; g.height += 600;
    rerender(<List items={make(101)} virtualize={false} defaultFollow={false} renderItem={(m) => (m.id === 'm50' ? <p data-gone="">{m.text}</p> : <p>{m.text}</p>)} />);
    expect(g.top).toBe(40 * 96 + 600);
  });
});

describe('MessageList: a conversation switched by key starts afresh', () => {
  it('the count and the pending request belong to one conversation', () => {
    function Chat() {
      const [id, setId] = useState('a');
      return (<><button type="button" onClick={() => setId('b')}>switch</button><List key={id} items={make(3, id === 'a' ? 0 : 50)} hasOlder onLoadOlder={() => new Promise(() => {})} /></>);
    }
    render(<Chat />);
    fireEvent.click(screen.getByRole('button', { name: 'Load earlier messages' }));
    expect(screen.getByRole('button', { name: 'Loading earlier messages…' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'switch' }));
    expect(screen.getByRole('button', { name: 'Load earlier messages' })).toBeTruthy();
  });
});

describe('MessageList: paging by the part of the view that can be read', () => {
  type P = { id: string; kind: string };
  const kinds = ['button', 'input', 'textarea', 'editable', 'inner', 'listbox', 'link', 'dialog', 'portal', 'plain'];
  const draw = (m: P) => {
    switch (m.kind) {
      case 'button': return <button type="button" data-k="button">b</button>;
      case 'input': return <input data-k="input" />;
      case 'textarea': return <textarea data-k="textarea" />;
      case 'editable': return <div contentEditable suppressContentEditableWarning data-k="editable">e</div>;
      case 'inner': return <div data-k="inner" style={{ overflowY: 'auto' }}><button type="button" data-k="inner-button">i</button></div>;
      case 'listbox': return <div role="listbox" tabIndex={0} data-k="listbox">l</div>;
      case 'link': return <a href="#x" data-k="link">a</a>;
      case 'dialog': return <div role="dialog" aria-label="d"><button type="button" data-k="dialog-button">d</button></div>;
      case 'portal': return createPortal(<button type="button" data-k="portal">p</button>, document.body);
      default: return <p tabIndex={-1} data-k="plain">p</p>;
    }
  };
  const mount = (styles: Record<string, string> = {}) => {
    const items = kinds.map((kind) => ({ id: kind, kind }));
    const utils = render(<MessageList<P> items={items} itemKey={(m) => m.id} renderItem={draw} />);
    const s = utils.container.querySelector('section')!;
    const g = { top: 600 };
    Object.defineProperty(s, 'clientHeight', { configurable: true, get: () => 300 });
    Object.defineProperty(s, 'scrollHeight', { configurable: true, get: () => 2000 });
    Object.defineProperty(s, 'scrollTop', { configurable: true, get: () => g.top, set: () => {} });
    const to = vi.fn();
    (s as unknown as { scrollTo: typeof to }).scrollTo = to;
    /* the stylesheet's values on the scroller (jsdom loads none) */
    const real = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
      const cs = real.call(window, el, pseudo);
      if (el !== s) return cs;
      const vars: Record<string, string> = { '--sg-messagelist-focus-clearance': styles.clearance ?? '0px', '--sg-messagelist-end-inset': styles.inset ?? '0px' };
      return { ...cs, writingMode: 'horizontal-tb', scrollPaddingBlockStart: styles.start ?? '0px', scrollPaddingBlockEnd: styles.end ?? '0px', overflowY: 'auto', getPropertyValue: (k: string) => vars[k] ?? cs.getPropertyValue(k) } as CSSStyleDeclaration;
    });
    const tops = () => to.mock.calls.map((c) => c[0].top);
    return { ...utils, s, g, to, tops, k: (name: string) => document.querySelector<HTMLElement>(`[data-k="${name}"]`)! };
  };
  const key = (el: Element, k: string, init: KeyboardEventInit = {}) => { const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }); act(() => { el.dispatchEvent(e); }); return e.defaultPrevented; };
  it('Page Down and Space on the scroller: a page less an eighth of the part not covered, smooth', () => {
    const { s, g, to, tops } = mount({ end: '100px' });
    expect(key(s, 'PageDown')).toBe(true);
    clock += 1000;
    g.top = 775;
    expect(key(s, ' ')).toBe(true);
    expect([tops(), to.mock.calls[0][0].behavior]).toEqual([[775, 950], 'smooth']);
  });
  it('pressed again before the smooth scroll arrives (or held): a page on from where it is going', () => {
    const { s, tops } = mount({ end: '100px' });
    key(s, 'PageDown'); key(s, 'PageDown'); key(s, 'PageUp', {}); key(s, ' ', { shiftKey: true });
    expect(tops()).toEqual([775, 950, 775, 600]);
  });
  it('End between two page keys: the second goes a page from the end, not from where the first was going (#605 R-073)', () => {
    const { s, g, tops } = mount({ end: '100px' });
    key(s, 'PageUp'); key(s, 'End');
    g.top = 1700;
    key(s, 'PageUp');
    expect(1700 - tops()[1]).toBeCloseTo(600 - tops()[0], 6);
  });
  it('while Jump to latest shows, the room kept clear of it is covered too', () => {
    const { s, tops } = mount({ end: '60px', clearance: '64px' });
    s.setAttribute('data-jump', '');
    key(s, 'PageDown');
    expect(tops()).toEqual([600 + (300 - 60 - 64) * 0.875]);
  });
  it('paging up while Jump to latest is hidden sizes the page for the button that will show over it', () => {
    const { s, tops } = mount({ end: '20px', inset: '20px' });
    key(s, 'PageUp');
    /* the room at the end (20) and the button's room (its 40 px and 24 px, before it is measured) */
    expect(tops()).toEqual([600 - (300 - 84) * 0.875]);
  });
  it('a scroll padding in percent is of the view; one left as calc() leaves the key to the browser', () => {
    const a = mount({ start: '10%' });
    key(a.s, 'PageDown');
    expect(a.tops()).toEqual([600 + 270 * 0.875]);
    cleanup(); vi.restoreAllMocks();
    const b = mount({ end: 'calc(10% + 4px)' });
    expect([key(b.s, 'PageDown'), b.to.mock.calls.length]).toEqual([false, 0]);
  });
  it('reduced motion (the nearest theme boundary): an instant step', () => {
    const host = document.createElement('div');
    host.setAttribute('data-sg-reduce-motion', 'true');
    document.body.appendChild(host);
    const { container } = render(<MessageList<P> items={[{ id: 'a', kind: 'plain' }]} itemKey={(m) => m.id} renderItem={draw} />, { container: host });
    const s = container.querySelector('section')!;
    Object.defineProperty(s, 'clientHeight', { configurable: true, get: () => 300 });
    Object.defineProperty(s, 'scrollHeight', { configurable: true, get: () => 2000 });
    const to = vi.fn();
    (s as unknown as { scrollTo: typeof to }).scrollTo = to;
    key(s, 'PageDown');
    expect(to.mock.calls[0][0].behavior).toBe('instant');
    host.remove();
  });
  it('left to the browser: Home, End, arrows, modifiers, an IME\'s keys, and a key a message\'s own handler took', () => {
    const { s, to, k } = mount();
    for (const kk of ['Home', 'ArrowDown', 'ArrowUp']) key(s, kk);
    key(s, 'PageDown', { ctrlKey: true }); key(s, 'PageDown', { shiftKey: true }); key(s, ' ', { isComposing: true });
    k('plain').addEventListener('keydown', (e) => e.preventDefault());
    key(k('plain'), 'PageDown');
    expect(to).not.toHaveBeenCalled();
  });
  it('never from a field, a textarea, an editor, a widget with keys of its own, a dialog in a message, or a portal', () => {
    const { to, k } = mount();
    for (const n of ['input', 'textarea', 'editable', 'listbox', 'dialog-button', 'portal']) { expect(key(k(n), 'PageDown')).toBe(false); expect(key(k(n), ' ')).toBe(false); }
    expect(to).not.toHaveBeenCalled();
  });
  it('Space on a button presses it; Page Down from it pages the list; Space on a link pages (Enter follows it)', () => {
    const { to, k } = mount();
    expect(key(k('button'), ' ')).toBe(false);
    expect(key(k('button'), 'PageDown')).toBe(true);
    expect(key(k('link'), ' ')).toBe(true);
    expect(to).toHaveBeenCalledTimes(2);
  });
  it('a scroller inside a message that can still move that way keeps the key; at its end, the list pages', () => {
    const { to, k } = mount();
    const inner = k('inner');
    const g = { top: 0 };
    Object.defineProperty(inner, 'scrollHeight', { configurable: true, get: () => 400 });
    Object.defineProperty(inner, 'clientHeight', { configurable: true, get: () => 100 });
    Object.defineProperty(inner, 'scrollTop', { configurable: true, get: () => g.top });
    expect(key(k('inner-button'), 'PageDown')).toBe(false);
    expect(key(k('inner-button'), 'PageUp')).toBe(true);   /* at its top: up is the list's */
    g.top = 300;
    expect(key(k('inner-button'), 'PageDown')).toBe(true);
    expect(to).toHaveBeenCalledTimes(2);
  });
});
