/* ComposerDock (#16): the call with nothing set (the content and the floating column with the card; no slot
   that is not given, nothing measured in the server's HTML), hydration without a mismatch, the options as CSS
   variables over the same ones in `style` (numbers as pixels, a blank or not finite one left out, a negative one 0),
   the slots in the order Tab takes them (the content, then above, the card, below), the column measured into the
   dock's variables and measured again as a slot changes size, and MessageList following its end when the room kept
   there changes (its list observed by its border box). Layout, the room at the list's end, Jump to latest above the
   card, the chips hiding and the widths are measured in tests/e2e/composer-dock.mjs. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { createRef, type CSSProperties } from 'react';
import { Composer, ComposerDock, MessageList } from '../src';

afterEach(() => { vi.restoreAllMocks(); });

/* an observer the test drives, recording what it was asked to observe and how */
type FakeRO = { cb: ResizeObserverCallback; els: Map<Element, ResizeObserverOptions | undefined> };
function fakeObserver() {
  const made: FakeRO[] = [];
  const Real = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    cb: ResizeObserverCallback; els = new Map<Element, ResizeObserverOptions | undefined>();
    constructor(cb: ResizeObserverCallback) { this.cb = cb; made.push(this as unknown as FakeRO); }
    observe(e: Element, o?: ResizeObserverOptions) { this.els.set(e, o); }
    unobserve(e: Element) { this.els.delete(e); }
    disconnect() { this.els.clear(); }
  } as unknown as typeof ResizeObserver;
  const fire = (target: Element, hgt = 100) => act(() => {
    for (const r of made) if (r.els.has(target)) r.cb([{ target, contentRect: { width: 300, height: hgt }, borderBoxSize: [{ blockSize: hgt, inlineSize: 300 }] } as unknown as ResizeObserverEntry], r as unknown as ResizeObserver);
  });
  const options = (target: Element) => { for (const r of made) if (r.els.has(target)) return r.els.get(target); return null; };
  return { fire, options, restore: () => { globalThis.ResizeObserver = Real; } };
}

/* the column and its slots laid out: heights and tops (offsets from the dock) the test sets */
function offsets(box: Record<string, { top: number; h: number }>) {
  const of = (el: HTMLElement) => Object.entries(box).find(([cls]) => el.classList.contains(cls))?.[1];
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return of(this)?.h ?? 0; });
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return of(this)?.top ?? 0; });
}
const vars = (el: HTMLElement) => ['--_dock-h', '--_dock-card'].map((k) => el.style.getPropertyValue(k));

describe('ComposerDock: the call with nothing set', () => {
  it('the content and the floating column holding the card (the fade is the list\'s, in CSS); no other slot, nothing measured on the server', () => {
    const html = renderToString(<ComposerDock composer={<Composer onSend={() => {}} />}><p>content</p></ComposerDock>);
    const host = document.createElement('div');
    host.innerHTML = html;
    const root = host.firstElementChild as HTMLElement;
    expect(root.className).toBe('sg-composer-dock');
    expect([...root.children].map((x) => x.className)).toEqual(['sg-composer-dock__content', 'sg-composer-dock__float']);
    expect(root.querySelector('.sg-composer-dock__content')!.textContent).toBe('content');
    expect([...root.querySelector('.sg-composer-dock__float')!.children].map((x) => x.className)).toEqual(['sg-composer-dock__main']);
    expect(root.querySelector('.sg-composer-dock__main > .sg-composer')).not.toBeNull();
    expect(root.getAttribute('style')).toBeNull();
  });
  it('hydrates without a mismatch, then measures', async () => {
    const ui = <ComposerDock composer={<Composer onSend={() => {}} />} above={<button type="button">chip</button>} below={<p>notice</p>}><p>content</p></ComposerDock>;
    const host = document.createElement('div');
    host.innerHTML = renderToString(ui);
    document.body.appendChild(host);
    offsets({ 'sg-composer-dock__float': { top: 300, h: 150 }, 'sg-composer-dock__main': { top: 344, h: 80 } });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = await act(async () => hydrateRoot(host, ui));
    expect(err).not.toHaveBeenCalled();
    expect(vars(host.firstElementChild as HTMLElement)).toEqual(['150px', '106px']);
    act(() => root.unmount());
    host.remove();
  });
});

describe('ComposerDock: options', () => {
  const at = (el: Element, k: string) => (el as HTMLElement).style.getPropertyValue(k);
  it('bottomInset and maxWidth: a number in pixels, a string as written', () => {
    const { container } = render(<ComposerDock composer={null} bottomInset={20} maxWidth="min(60ch, 90%)" />);
    const root = container.firstElementChild!;
    expect([at(root, '--sg-composer-dock-bottom-inset'), at(root, '--sg-composer-dock-max-width')]).toEqual(['20px', 'min(60ch, 90%)']);
  });
  it('a negative number is 0; a blank string or a number that is not finite is left out, for the cascade', () => {
    const { container, rerender } = render(<ComposerDock composer={null} bottomInset={-4} maxWidth={Number.NaN} />);
    const root = container.firstElementChild!;
    expect([at(root, '--sg-composer-dock-bottom-inset'), at(root, '--sg-composer-dock-max-width')]).toEqual(['0px', '']);
    rerender(<ComposerDock composer={null} bottomInset="  " maxWidth={Infinity} />);
    expect([at(root, '--sg-composer-dock-bottom-inset'), at(root, '--sg-composer-dock-max-width')]).toEqual(['', '']);
  });
  it('a bare zero written as text is 0px (a length in calc())', () => {
    const { container } = render(<ComposerDock composer={null} bottomInset=" 0 " maxWidth="0.0" />);
    const root = container.firstElementChild!;
    expect([at(root, '--sg-composer-dock-bottom-inset'), at(root, '--sg-composer-dock-max-width')]).toEqual(['0px', '0px']);
  });
  it('the option wins over the same variable in style; the rest of style, className, other attributes and the ref reach the root', () => {
    const ref = createRef<HTMLDivElement>();
    const style = { '--sg-composer-dock-bottom-inset': '40px', '--sg-composer-dock-max-width': '500px', color: 'red' } as CSSProperties;
    const { container } = render(<ComposerDock ref={ref} composer={null} bottomInset={16} style={style} className="mine" data-x="1" />);
    const root = container.firstElementChild as HTMLElement;
    expect([at(root, '--sg-composer-dock-bottom-inset'), at(root, '--sg-composer-dock-max-width'), root.style.color]).toEqual(['16px', '500px', 'red']);
    expect([root.className, root.dataset.x, ref.current]).toEqual(['sg-composer-dock mine', '1', root]);
  });
  it('the slots in the order Tab takes them: the content, then above, the card, below; an empty slot is left out', () => {
    const { container, rerender } = render(
      <ComposerDock composer={<button type="button">card</button>} above={<button type="button">above</button>} below={<a href="#x">below</a>}>
        <button type="button">content</button>
      </ComposerDock>,
    );
    expect([...container.querySelectorAll('button, a')].map((x) => x.textContent)).toEqual(['content', 'above', 'card', 'below']);
    rerender(<ComposerDock composer={<button type="button">card</button>} above={false} below=""><button type="button">content</button></ComposerDock>);
    expect(container.querySelectorAll('.sg-composer-dock__above, .sg-composer-dock__below').length).toBe(0);
  });
});

describe('ComposerDock: measuring', () => {
  it('the column\'s height and, from its bottom, the card\'s top; again as a slot changes; gone on unmount', () => {
    const ro = fakeObserver();
    try {
      const box = { 'sg-composer-dock__float': { top: 400, h: 100 }, 'sg-composer-dock__main': { top: 400, h: 100 } };
      offsets(box);
      const { container, unmount } = render(<ComposerDock composer={<p>card</p>} below={<p>notice</p>}><p>content</p></ComposerDock>);
      const root = container.firstElementChild as HTMLElement;
      expect(vars(root)).toEqual(['100px', '100px']);
      /* the card grows by two lines; the column with it */
      box['sg-composer-dock__float'] = { top: 360, h: 140 };
      box['sg-composer-dock__main'] = { top: 360, h: 112 };
      ro.fire(root.querySelector('.sg-composer-dock__main')!);
      expect(vars(root)).toEqual(['140px', '140px']);
      /* the notice is a slot of its own: observed */
      expect(ro.options(root.querySelector('.sg-composer-dock__below')!)).not.toBeNull();
      unmount();
      expect(vars(root)).toEqual(['', '']);
    } finally { ro.restore(); }
  });
  it('a reason\'s ledge above the card is in the card\'s top (the slot\'s), so the glow behind the card covers it', () => {
    const ro = fakeObserver();
    try {
      /* the slot holds a 34 px ledge above a 100 px card: the column 134, the slot from its top, the card 34 below */
      offsets({ 'sg-composer-dock__float': { top: 400, h: 134 }, 'sg-composer-dock__main': { top: 400, h: 134 }, 'sg-composer': { top: 434, h: 100 } });
      const { container } = render(<ComposerDock composer={<div className="sg-composer">card</div>}><p>content</p></ComposerDock>);
      expect(vars(container.firstElementChild as HTMLElement)).toEqual(['134px', '134px']);
    } finally { ro.restore(); }
  });
  it('a slot added later is observed too', () => {
    const ro = fakeObserver();
    try {
      offsets({});
      const { container, rerender } = render(<ComposerDock composer={<p>card</p>} />);
      rerender(<ComposerDock composer={<p>card</p>} above={<p>chips</p>} />);
      expect(ro.options(container.querySelector('.sg-composer-dock__above')!)).not.toBeNull();
    } finally { ro.restore(); }
  });
  it('a slot going keeps the values until they are measured again: the room never drops to the inset alone', () => {
    const box = { 'sg-composer-dock__float': { top: 300, h: 200 }, 'sg-composer-dock__main': { top: 344, h: 100 } };
    offsets(box);
    const { container, rerender } = render(<ComposerDock composer={<p>card</p>} above={<p>chips</p>} />);
    const root = container.firstElementChild as HTMLElement;
    const removed = vi.spyOn(root.style, 'removeProperty');
    box['sg-composer-dock__float'] = { top: 344, h: 156 };
    rerender(<ComposerDock composer={<p>card</p>} above={false} />);
    expect([removed.mock.calls, vars(root)]).toEqual([[], ['156px', '156px']]);
  });
});

describe('ComposerDock: the content above, held through a press', () => {
  const setup = () => {
    const { container } = render(
      <ComposerDock composer={<button type="button">card</button>} above={<button type="button">chip</button>}>
        <button type="button">jump</button>
      </ComposerDock>,
    );
    const root = container.firstElementChild as HTMLElement;
    const [jump, chip] = [...container.querySelectorAll('button')];
    return { root, jump, chip, held: () => root.hasAttribute('data-sg-above-held') };
  };
  const ev = (type: string, pointerId = 1) => Object.assign(new Event(type, { bubbles: true }), { pointerId });
  const press = (el: Element, id = 1) => el.dispatchEvent(ev('pointerdown', id));
  const release = (id = 1, at: EventTarget = window) => at.dispatchEvent(ev('pointerup', id));
  it('the focus alone is for CSS to read: no mark', () => {
    const { chip, held } = setup();
    act(() => chip.focus());
    expect(held()).toBe(false);
  });
  it('a press that takes the focus from it: marked until the press ends and its click has run', () => {
    vi.useFakeTimers();
    try {
      const { jump, chip, held } = setup();
      act(() => chip.focus());
      act(() => { press(jump); jump.focus(); vi.runAllTimers(); });
      expect(held()).toBe(true);
      act(() => { release(); });
      expect(held()).toBe(true);   /* the click runs first */
      act(() => { vi.runAllTimers(); });
      expect(held()).toBe(false);
    } finally { vi.useRealTimers(); }
  });
  it('only the press\'s own pointer ends it, heard even when a control stops the event', () => {
    vi.useFakeTimers();
    try {
      const { jump, chip, held } = setup();
      act(() => chip.focus());
      act(() => { press(jump, 7); jump.focus(); });
      act(() => { release(8); vi.runAllTimers(); });
      expect(held()).toBe(true);   /* a second finger lifting */
      jump.addEventListener('pointerup', (e) => e.stopPropagation());
      act(() => { release(7, jump); vi.runAllTimers(); });
      expect(held()).toBe(false);
    } finally { vi.useRealTimers(); }
  });
  it('the focus moved from it to Jump to latest (Shift+Tab): Jump marked, for CSS to hold it while it has the focus', () => {
    const { container } = render(
      <ComposerDock composer={<button type="button">card</button>} above={<button type="button">chip</button>}>
        <button type="button" className="sg-messagelist__jump-button">jump</button><button type="button">other</button>
      </ComposerDock>,
    );
    const root = container.firstElementChild as HTMLElement;
    const [jump, other, chip] = [...container.querySelectorAll('button')];
    act(() => chip.focus());
    act(() => jump.focus());
    expect([jump.hasAttribute('data-sg-kept'), root.hasAttribute('data-sg-above-held')]).toEqual([true, false]);
    act(() => other.focus());
    expect(jump.hasAttribute('data-sg-kept')).toBe(false);
    act(() => jump.focus());   /* not from the content above: nothing to keep */
    expect(jump.hasAttribute('data-sg-kept')).toBe(false);
  });
  it('a press while it is not held marks nothing', () => {
    const { jump, held } = setup();
    act(() => press(jump));
    expect(held()).toBe(false);
  });
  it('a menu it opened, closed by a press outside the dock: nothing left behind', () => {
    vi.useFakeTimers();
    try {
      const { chip, held } = setup();
      const outside = document.createElement('button');
      document.body.appendChild(outside);
      chip.setAttribute('aria-expanded', 'true');
      act(() => { press(outside); outside.focus(); chip.removeAttribute('aria-expanded'); release(); vi.runAllTimers(); });
      expect(held()).toBe(false);
      /* a press inside the dock while it is open: held until that press ends, even as the menu closes */
      const jump = document.querySelector('.sg-composer-dock__content button')!;
      chip.setAttribute('aria-expanded', 'true');
      act(() => { press(jump); chip.removeAttribute('aria-expanded'); });
      expect(held()).toBe(true);
      act(() => { release(); vi.runAllTimers(); });
      expect(held()).toBe(false);
      outside.remove();
    } finally { vi.useRealTimers(); }
  });
});

describe('MessageList: room kept at its end (--sg-messagelist-end-inset)', () => {
  type M = { id: string; text: string };
  const items: M[] = Array.from({ length: 10 }, (_, i) => ({ id: `m${i}`, text: `Message ${i}` }));
  /* a scroller of 300 px over `height` px of content, scrolled where the list or the test puts it */
  const scroller = (s: HTMLElement, g: { top: number; height: number }) => {
    Object.defineProperty(s, 'scrollTop', { configurable: true, get: () => g.top, set: (v: number) => { g.top = Math.max(0, Math.min(v, g.height - 300)); } });
    Object.defineProperty(s, 'scrollHeight', { configurable: true, get: () => g.height });
    Object.defineProperty(s, 'clientHeight', { configurable: true, get: () => 300 });
  };
  it('the list is observed by its border box, so a change of its end padding is a resize: followed to the end', () => {
    const ro = fakeObserver();
    try {
      const { container } = render(<MessageList<M> items={items} itemKey={(m) => m.id} renderItem={(m) => <p>{m.text}</p>} />);
      const s = container.querySelector('section')!, ol = s.querySelector('ol')!;
      expect(ro.options(ol)).toEqual({ box: 'border-box' });
      const g = { top: 0, height: 1000 };
      scroller(s, g);
      ro.fire(s, 300);
      expect(g.top).toBe(700);
      /* the dock grew: 80 px more room at the end */
      g.height = 1080;
      ro.fire(ol, 1080);
      expect(g.top).toBe(780);
    } finally { ro.restore(); }
  });
});
