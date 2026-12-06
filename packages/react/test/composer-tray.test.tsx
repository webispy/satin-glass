/* Composer's attachment tray and core's overflow strip (#16): which card is brought into view is decided by the cards
   in the page, not by React's children, and a tray removed while it had the focus leaves no Tab stop behind. The strip
   is replaced by a recorder: jsdom lays nothing out, so what is asserted is what the composer asks of it. */
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const reveal = vi.fn();
vi.mock('@satin-glass/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@satin-glass/core')>();
  return { ...core, createOverflowStrip: () => ({ reveal, refresh: () => {}, destroy: () => {} }) };
});
const { Composer } = await import('../src/composer');

/* MutationObserver records reach the observer after a microtask */
const settle = () => act(() => Promise.resolve());
const card = (n: string) => <div key={n} data-card={n} />;

afterEach(() => { reveal.mockClear(); vi.unstubAllGlobals(); });

describe('Composer tray', () => {
  it('a card appended inside a fragment is brought into view; one put before the others is not', async () => {
    const files = (names: string[]) => <>{names.map(card)}</>;
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={files(['a', 'b'])} />);
    await settle();
    expect(reveal).not.toHaveBeenCalled();   /* the first render stays at the start */
    rerender(<Composer onSend={() => {}} attachments={files(['a', 'b', 'c'])} />);
    await settle();
    expect(reveal).toHaveBeenLastCalledWith(container.querySelector('[data-card="c"]'));
    reveal.mockClear();
    rerender(<Composer onSend={() => {}} attachments={files(['z', 'a', 'b', 'c'])} />);
    await settle();
    expect(reveal).not.toHaveBeenCalled();
  });
  it('a keyed reorder is not an append; a card appended while the keyboard is on another card is not revealed', async () => {
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={['a', 'b', 'c'].map((n) => <button key={n} data-card={n}>{n}</button>)} />);
    await settle();
    rerender(<Composer onSend={() => {}} attachments={['b', 'c', 'a'].map((n) => <button key={n} data-card={n}>{n}</button>)} />);
    await settle();
    expect(reveal).not.toHaveBeenCalled();
    act(() => (container.querySelector('[data-card="b"]') as HTMLElement).focus());
    reveal.mockClear();
    rerender(<Composer onSend={() => {}} attachments={['b', 'c', 'a', 'd'].map((n) => <button key={n} data-card={n}>{n}</button>)} />);
    await settle();
    expect(reveal).not.toHaveBeenCalled();
  });
  it('a tray that appears with several cards once the composer is shown opens at its last card', async () => {
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={false} />);
    rerender(<Composer onSend={() => {}} attachments={[card('a'), card('b'), card('c')]} />);
    await settle();
    expect(reveal).toHaveBeenCalledWith(container.querySelector('[data-card="c"]'), false);
  });
  it('a card focused from the keyboard is brought into view', async () => {
    const { container } = render(<Composer onSend={() => {}} attachments={[<button key="x" data-card="x">x</button>, <button key="y" data-card="y">y</button>]} />);
    act(() => (container.querySelector('[data-card="y"]') as HTMLElement).focus());
    expect(reveal).toHaveBeenLastCalledWith(container.querySelector('[data-card="y"]'));
  });
  it('a tray removed while it had the focus leaves no Tab stop on the next one', () => {
    let fire: () => void = () => {};
    { const cbs: (() => void)[] = []; fire = () => cbs.forEach((f) => f()); vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { cbs.push(cb); } observe() {} disconnect() {} }); }
    const wide = { scrollWidth: 900 };
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-composer__tray') ? wide.scrollWidth : 0; });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-composer__tray') ? 480 : 0; });
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={[card('a'), card('b')]} />);
    act(() => fire());
    const tray = () => container.querySelector('.sg-composer__tray') as HTMLElement | null;
    act(() => tray()!.focus());
    expect(tray()!.getAttribute('tabindex')).toBe('0');
    rerender(<Composer onSend={() => {}} attachments={false} />);
    expect(tray()).toBeNull();
    wide.scrollWidth = 480;
    rerender(<Composer onSend={() => {}} attachments={[card('c')]} />);
    act(() => fire());
    expect([tray()!.hasAttribute('tabindex'), tray()!.hasAttribute('role')]).toEqual([false, false]);
    vi.restoreAllMocks();
  });
  /* #312: the focus on a card's control is not dropped on the page when the card goes */
  const cards = (names: string[]) => names.map((n) => <div key={n} data-card={n}><button type="button">open {n}</button><button type="button">remove {n}</button></div>);
  const btn = (c: HTMLElement, name: string) => Array.from(c.querySelectorAll('button')).find((b) => b.textContent === name) as HTMLElement;
  it('a card removed with the focus on its remove button hands it to the next card\'s, else the one before, else the field', async () => {
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={cards(['a', 'b', 'c'])} />);
    await settle();
    act(() => btn(container, 'remove b').focus());
    rerender(<Composer onSend={() => {}} attachments={cards(['a', 'c'])} />);
    await settle();
    expect(document.activeElement).toBe(btn(container, 'remove c'));
    rerender(<Composer onSend={() => {}} attachments={cards(['a'])} />);
    await settle();
    expect(document.activeElement).toBe(btn(container, 'remove a'));
    rerender(<Composer onSend={() => {}} attachments={false} />);
    await settle();
    expect(document.activeElement).toBe(container.querySelector('textarea'));
  });
  it('the same control of the next card: its first, when the first was focused', async () => {
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={cards(['a', 'b'])} />);
    await settle();
    act(() => btn(container, 'open a').focus());
    rerender(<Composer onSend={() => {}} attachments={cards(['b'])} />);
    await settle();
    expect(document.activeElement).toBe(btn(container, 'open b'));
  });
  it('the next card by the order the cards had: earlier removals in between do not shift it', async () => {
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={cards(['a', 'b', 'c', 'd'])} />);
    await settle();
    act(() => btn(container, 'remove b').focus());
    rerender(<Composer onSend={() => {}} attachments={cards(['b', 'c', 'd'])} />);
    await settle();
    expect(document.activeElement).toBe(btn(container, 'remove b'));
    rerender(<Composer onSend={() => {}} attachments={cards(['c', 'd'])} />);
    await settle();
    expect(document.activeElement).toBe(btn(container, 'remove c'));
  });
  it('a card that is a button itself: the next card takes the focus', async () => {
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={['a', 'b'].map((n) => <button key={n} type="button" data-card={n}>{n}</button>)} />);
    await settle();
    act(() => (container.querySelector('[data-card="a"]') as HTMLElement).focus());
    rerender(<Composer onSend={() => {}} attachments={[<button key="b" type="button" data-card="b">b</button>]} />);
    await settle();
    expect(document.activeElement).toBe(container.querySelector('[data-card="b"]'));
  });
  it('a blur to the page lets go: a later removal does not take the focus back', async () => {
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={cards(['a', 'b', 'c'])} />);
    await settle();
    act(() => btn(container, 'remove b').focus());
    act(() => btn(container, 'remove b').blur());
    await act(() => new Promise((r) => setTimeout(r, 0)));
    rerender(<Composer onSend={() => {}} attachments={cards(['b', 'c'])} />);
    await settle();
    expect(document.activeElement).toBe(document.body);
  });
  it('blurred and focused again in one task: the newer record is kept, and a removal hands the focus on', async () => {
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={cards(['a', 'b'])} />);
    await settle();
    act(() => { btn(container, 'remove a').focus(); btn(container, 'remove a').blur(); btn(container, 'remove a').focus(); });
    await act(() => new Promise((r) => setTimeout(r, 0)));
    rerender(<Composer onSend={() => {}} attachments={cards(['b'])} />);
    await settle();
    expect(document.activeElement).toBe(btn(container, 'remove b'));
  });
  it("an AttachmentCard's control by what it does: Open goes to the next card's Open, though that card has Retry too", async () => {
    const { AttachmentCard } = await import('../src/attachment');
    const files = (names: string[]) => names.map((n) => <AttachmentCard key={n} name={`${n}.pdf`} onOpen={() => {}} onRemove={() => {}} onRetry={() => {}} status={n === 'b' ? 'error' : 'done'} error="offline" />);
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={files(['a', 'b'])} />);
    await settle();
    act(() => (container.querySelector('.sg-attachment__main--action') as HTMLElement).focus());
    rerender(<Composer onSend={() => {}} attachments={files(['b'])} />);
    await settle();
    expect(document.activeElement).toBe(container.querySelector('.sg-attachment__main--action'));
  });
  it('a control focused before the tray listens (autoFocus) is still handed on', async () => {
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={[<div key="a"><button type="button" autoFocus>remove a</button></div>, ...cards(['b'])]} />);
    await settle();
    expect(document.activeElement?.textContent).toBe('remove a');
    rerender(<Composer onSend={() => {}} attachments={cards(['b'])} />);
    await settle();
    expect(document.activeElement).toBe(btn(container, 'remove b'));
  });
  it("a removed card's copy fades in its place, but not a card holding a custom element (a copy would connect it again)", async () => {
    const animate = vi.fn(() => ({ finished: new Promise(() => {}), cancel() {}, effect: null }));
    const was = HTMLElement.prototype.animate;
    HTMLElement.prototype.animate = animate as unknown as typeof was;
    let connected = 0;
    if (!customElements.get('sg-test-up')) customElements.define('sg-test-up', class extends HTMLButtonElement { connectedCallback() { connected++; } }, { extends: 'button' });
    try {
      const up = (n: string) => <div key={n} data-card={n}><button type="button" {...{ is: 'sg-test-up' }}>{n}</button></div>;
      const { container, rerender } = render(<Composer onSend={() => {}} attachments={[card('a'), up('b'), card('c')]} />);
      await settle();
      rerender(<Composer onSend={() => {}} attachments={[up('b'), card('c')]} />);
      await settle();
      expect(container.querySelectorAll('.sg-composer > [data-card="a"][inert]')).toHaveLength(1);
      const before = connected;
      rerender(<Composer onSend={() => {}} attachments={[card('c')]} />);
      await settle();
      expect(container.querySelector('.sg-composer > [data-card="b"]')).toBeNull();
      expect(connected).toBe(before);
    } finally { HTMLElement.prototype.animate = was; }
  });
  it('two removals committed in one task, before the observer has seen the first: the focus still goes to the next card', async () => {
    const { flushSync } = await import('react-dom');
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={cards(['a', 'b', 'c', 'd'])} />);
    await settle();
    act(() => btn(container, 'remove b').focus());
    act(() => {
      flushSync(() => rerender(<Composer onSend={() => {}} attachments={cards(['a', 'c', 'd'])} />));
      flushSync(() => rerender(<Composer onSend={() => {}} attachments={cards(['a', 'c'])} />));
    });
    await settle();
    expect(document.activeElement).toBe(btn(container, 'remove c'));
  });
  it("a removed card's copy has no names: a copied radio joins no group", async () => {
    const animate = vi.fn(() => ({ finished: new Promise(() => {}), cancel() {}, effect: null }));
    const was = HTMLElement.prototype.animate;
    HTMLElement.prototype.animate = animate as unknown as typeof was;
    try {
      const pick = (n: string) => <div key={n} data-card={n}><input type="radio" name="kind" value={n} defaultChecked={n === 'a'} /></div>;
      const { container, rerender } = render(<Composer onSend={() => {}} attachments={[pick('a'), pick('b')]} />);
      await settle();
      rerender(<Composer onSend={() => {}} attachments={[pick('b')]} />);
      await settle();
      const copy = container.querySelector('.sg-composer > [data-card="a"]');
      expect(copy).not.toBeNull();
      expect(copy!.querySelector('input')!.hasAttribute('name')).toBe(false);
    } finally { HTMLElement.prototype.animate = was; }
  });
  it('the tray itself holding the focus (it scrolls, a Tab stop) when the app clears it: the focus goes to the field', async () => {
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={cards(['a'])} />);
    await settle();
    const tray = container.querySelector('.sg-composer__tray') as HTMLElement;
    tray.tabIndex = 0;
    act(() => tray.focus());
    rerender(<Composer onSend={() => {}} attachments={null} />);
    await settle();
    expect(document.activeElement).toBe(container.querySelector('textarea'));
  });
  it('a card removed while the focus is elsewhere leaves the focus where it is', async () => {
    const { container, rerender } = render(<><input aria-label="outside" /><Composer onSend={() => {}} attachments={cards(['a', 'b'])} /></>);
    await settle();
    act(() => btn(container, 'remove a').focus());
    act(() => (container.querySelector('input') as HTMLElement).focus());
    rerender(<><input aria-label="outside" /><Composer onSend={() => {}} attachments={cards(['b'])} /></>);
    await settle();
    expect(document.activeElement).toBe(container.querySelector('input'));
  });
});

/* the row of the app's controls (stacked, 'scroll'): the same strip, asked by the composer what to bring into view */
describe('Composer row of controls', () => {
  const chip = (n: string, open = false) => <button key={n} type="button" data-chip={n} aria-expanded={open}>{n}</button>;
  const row = (names: string[], open?: string) => <Composer onSend={() => {}} onAttach={() => {}} leading={<>{names.map((n) => chip(n, n === open))}</>} />;
  const el = (c: HTMLElement, n: string) => c.querySelector(`[data-chip="${n}"]`) as HTMLElement;
  it('a control reached by the keyboard is brought into view; one the focus comes back to from a menu is not', () => {
    const { container } = render(row(['a', 'b']));
    act(() => el(container, 'a').focus());
    act(() => el(container, 'b').focus());
    expect(reveal).toHaveBeenLastCalledWith(el(container, 'b'));
    reveal.mockClear();
    /* given back from a panel in a portal */
    const portal = document.createElement('div'); portal.className = 'sg-portal';
    const item = document.createElement('button'); portal.append(item); document.body.append(portal);
    act(() => item.focus());
    act(() => el(container, 'a').focus());
    expect(reveal).not.toHaveBeenCalled();
    portal.remove();
  });
  it('a control appended at the end is brought into view, not while the keyboard is on another one or a menu is open', async () => {
    const { container, rerender } = render(row(['a', 'b']));
    await settle();
    expect(reveal).not.toHaveBeenCalled();
    rerender(row(['a', 'b', 'c']));
    await settle();
    expect(reveal).toHaveBeenLastCalledWith(el(container, 'c'));
    reveal.mockClear();
    act(() => el(container, 'a').focus());
    reveal.mockClear();
    rerender(row(['a', 'b', 'c', 'd']));
    await settle();
    expect(reveal).not.toHaveBeenCalled();
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(row(['a', 'b', 'c', 'd', 'e'], 'b'));
    await settle();
    expect(reveal).not.toHaveBeenCalled();
  });
  it('on a size change it keeps the focused control in view, else the one whose menu is open', () => {
    let fire: () => void = () => {};
    { const cbs: (() => void)[] = []; fire = () => cbs.forEach((f) => f()); vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { cbs.push(cb); } observe() {} disconnect() {} }); }
    const { container, rerender } = render(row(['a', 'b', 'c'], 'c'));
    act(() => fire());
    expect(reveal).toHaveBeenLastCalledWith(el(container, 'c'), false);
    act(() => el(container, 'a').focus());
    act(() => fire());
    expect(reveal).toHaveBeenLastCalledWith(el(container, 'a'), false);
    act(() => el(container, 'a').blur());
    rerender(row(['a', 'b', 'c']));
    reveal.mockClear();
    act(() => fire());
    expect(reveal).toHaveBeenLastCalledWith(undefined, false);
  });
  it('a row that scrolls with nothing to focus in it is a named Tab stop itself', () => {
    let fire: () => void = () => {};
    { const cbs: (() => void)[] = []; fire = () => cbs.forEach((f) => f()); vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { cbs.push(cb); } observe() {} disconnect() {} }); }
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-composer__controls') ? 600 : 0; });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-composer__controls') ? 200 : 0; });
    const { container, rerender } = render(<Composer onSend={() => {}} leading={<span>static words</span>} />);
    act(() => fire());
    const r = container.querySelector('.sg-composer__controls')!;
    expect([r.getAttribute('tabindex'), r.getAttribute('role'), document.getElementById(r.getAttribute('aria-labelledby')!)?.textContent]).toEqual(['0', 'group', 'Message options']);
    rerender(<Composer onSend={() => {}} leading={<button type="button">b</button>} />);
    act(() => fire());
    /* not a stop of its own once it holds a control (-1: out of Firefox's Tab order, where every scroller is a stop) */
    expect([r.getAttribute('tabindex'), r.hasAttribute('role')]).toEqual(['-1', false]);
    vi.restoreAllMocks();
  });
});
