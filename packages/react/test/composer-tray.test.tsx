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
    vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { fire = cb; } observe() {} disconnect() {} });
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
});
