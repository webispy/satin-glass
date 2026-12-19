import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { focusables } from '@satin-glass/core';
import { MediaViewer, type MediaViewerProps } from '../src';

/* MediaViewer keeps the items before and after the one shown mounted, moved off the stage: what an item's `render`
   draws there (a button, a video's controls) is out of reach of Tab and of the focus (#605, R-072) */
const labels = { close: 'Close', previous: 'Previous', next: 'Next' };
const items = [1, 2, 3, 4, 5].map((k) => ({ alt: `item ${k}`, width: 4, height: 3, render: () => <button>play {k}</button> }));
const show = (props: Partial<MediaViewerProps> = {}) => render(<MediaViewer open onClose={() => {}} items={items} defaultIndex={1} labels={labels} {...props} />);
const slides = () => [...document.querySelectorAll('[data-sg-slide]')];
const dialog = () => screen.getByRole('dialog');
const play = (k: number) => screen.getByText(`play ${k}`);
afterEach(() => vi.restoreAllMocks());
/* jsdom lays nothing out (no offsetParent): every control is taken as laid out, as it is in a browser */
const laidOut = () => vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) { return this.parentElement; });

describe('MediaViewer: the items beside the one shown (#605, R-072)', () => {
  it('are inert, and the one shown is not, as the viewer pages', () => {
    show();
    const inert = () => slides().map((s) => [s.getAttribute('data-sg-slide'), s.hasAttribute('inert'), s.getAttribute('aria-hidden')]);
    expect(inert()).toEqual([['0', true, 'true'], ['1', false, null], ['2', true, 'true']]);
    fireEvent.keyDown(dialog(), { key: 'ArrowRight' });
    expect(inert()).toEqual([['1', true, 'true'], ['2', false, null], ['3', true, 'true']]);
    fireEvent.keyDown(dialog(), { key: 'End' });
    expect(inert()).toEqual([['3', true, 'true'], ['4', false, null]]);
  });
  it('are no stop for Tab: it goes from the shown item\'s control to the close button', () => {
    laidOut();
    show();
    expect(focusables(dialog()).map((el) => el.textContent || el.getAttribute('aria-label'))).toEqual(['play 2', 'Close', 'Previous', 'Next']);
    act(() => play(2).focus());
    fireEvent.keyDown(play(2), { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(play(2));
    fireEvent.keyDown(play(2), { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next' }));
  });
  it('a control focused in the item shown gives the focus to the viewer as its item is paged away, and the keys go on', () => {
    show();
    act(() => play(2).focus());
    fireEvent.keyDown(play(2), { key: 'ArrowRight' });
    expect(play(2).closest('[data-sg-slide]')!.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(dialog());
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(screen.getByText('4 / 5')).toBeTruthy();
  });
  it('a player with its controls keeps its own keys: the arrows seek, and do not page (R-075)', () => {
    show({ items: items.map((x) => ({ ...x, render: () => <video controls data-testid={x.alt} /> })) });
    fireEvent.keyDown(screen.getByTestId('item 2'), { key: 'ArrowRight' });
    expect(screen.getByText('2 / 5')).toBeTruthy();
    fireEvent.keyDown(dialog(), { key: 'ArrowRight' });
    expect(screen.getByText('3 / 5')).toBeTruthy();
  });
  it('the browser\'s shortcuts and the keys of a widget in the viewer\'s actions are left alone (R-182)', () => {
    show({ actions: <div role="slider" tabIndex={0} aria-label="volume" aria-valuenow={1} /> });
    for (const [key, mod] of [['+', 'ctrlKey'], ['-', 'metaKey'], ['0', 'ctrlKey'], ['ArrowLeft', 'altKey']] as const)
      expect(fireEvent.keyDown(dialog(), { key, [mod]: true }), key).toBe(true);
    expect(fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' })).toBe(true);
    expect(screen.getByText('2 / 5')).toBeTruthy();
  });
  it('a player in an open shadow root too', () => {
    const root = (el: HTMLElement | null) => { if (el && !el.shadowRoot) el.attachShadow({ mode: 'open' }).innerHTML = '<video controls></video>'; };
    show({ items: items.map((x) => ({ ...x, render: () => <div ref={root} data-testid={x.alt} /> })) });
    fireEvent.keyDown(screen.getByTestId('item 2').shadowRoot!.querySelector('video')!, { key: 'ArrowRight', composed: true });
    expect(screen.getByText('2 / 5')).toBeTruthy();
  });
  it('so it does when the browser has already dropped the focus from the inert item', () => {
    /* as a browser may: the focus leaves a control the moment it turns inert, before layout effects run */
    const set = Element.prototype.setAttribute;
    vi.spyOn(Element.prototype, 'setAttribute').mockImplementation(function (this: Element, k: string, v: string) {
      set.call(this, k, v);
      if (k === 'inert' && document.activeElement && this.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    });
    show();
    act(() => play(2).focus());
    fireEvent.keyDown(play(2), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(dialog());
  });
  it('and when its item is taken away by a move of more than one', () => {
    show();
    act(() => play(2).focus());
    fireEvent.keyDown(play(2), { key: 'End' });
    expect(screen.queryByText('play 2')).toBeNull();
    expect(document.activeElement).toBe(dialog());
  });
  it('so it does for a control whose focus event the item kept to itself', () => {
    const quiet = items.map((it, k) => ({ ...it, render: () => <button onFocus={(e) => e.stopPropagation()}>quiet {k + 1}</button> }));
    show({ items: quiet });
    const b = screen.getByText('quiet 2');
    act(() => b.focus());
    fireEvent.keyDown(b, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(dialog());
  });
  it('and for one whose item is taken away by a move of more than one, or dropped by the browser first', () => {
    const quiet = items.map((it, k) => ({ ...it, render: () => <button onFocus={(e) => e.stopPropagation()}>quiet {k + 1}</button> }));
    const { unmount } = show({ items: quiet });
    /* the close button is noted first: it is not the one to go by */
    act(() => screen.getByRole('button', { name: 'Close' }).focus());
    const b = screen.getByText('quiet 2');
    act(() => b.focus());
    fireEvent.keyDown(b, { key: 'End' });
    expect(screen.queryByText('quiet 2')).toBeNull();
    expect(document.activeElement).toBe(dialog());
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(screen.getByText('4 / 5')).toBeTruthy();
    unmount();
    const set = Element.prototype.setAttribute;
    vi.spyOn(Element.prototype, 'setAttribute').mockImplementation(function (this: Element, k: string, v: string) {
      set.call(this, k, v);
      if (k === 'inert' && document.activeElement && this.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    });
    show({ items: quiet });
    act(() => screen.getByRole('button', { name: 'Close' }).focus());
    const c = screen.getByText('quiet 2');
    act(() => c.focus());
    fireEvent.keyDown(c, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(dialog());
  });
  it('and for a control that is no HTML element, and for the focus an app moved on as the viewer opened', () => {
    const drawn = items.map((it, k) => ({ ...it, render: () => <svg tabIndex={0} aria-label={`drawing ${k + 1}`} /> }));
    const { unmount } = show({ items: drawn });
    act(() => screen.getByRole('button', { name: 'Close' }).focus());
    const g = screen.getByLabelText('drawing 2');
    act(() => g.focus());
    fireEvent.keyDown(g, { key: 'End' });
    expect(document.activeElement).toBe(dialog());
    unmount();
    /* the opening gives the focus to the close button; the app hands it on to its own control, before any render */
    show({ onFocus: (e) => { if ((e.target as HTMLElement).hasAttribute('data-sg-close')) play(2).focus(); } });
    expect(document.activeElement).toBe(play(2));
    fireEvent.keyDown(play(2), { key: 'End' });
    expect(screen.queryByText('play 2')).toBeNull();
    expect(document.activeElement).toBe(dialog());
  });
  it('closed with the focused item taken away in the same update: the closing viewer takes no focus', async () => {
    const onFocus = vi.fn();
    const ui = (open: boolean, i: number) => <MediaViewer open={open} onClose={() => {}} items={items} index={i} labels={labels} onFocus={onFocus} />;
    const { rerender } = render(ui(true, 1));
    act(() => play(2).focus());
    onFocus.mockClear();
    /* the exit held, so the viewer is still there */
    vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise<void>(() => {}), cancel() {}, finish() {}, onfinish: null }) as unknown as Animation);
    rerender(ui(false, 4));   /* the fifth item: the second one's slide is taken away */
    await act(async () => {});
    expect(screen.queryByText('play 2')).toBeNull();
    expect(onFocus).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(dialog());
    expect(dialog().contains(document.activeElement)).toBe(false);
  });
  it('closed and paged in one update, the closing viewer does not take the focus on its way', async () => {
    const onFocus = vi.fn();
    const ui = (open: boolean, i: number) => <MediaViewer open={open} onClose={() => {}} items={items} index={i} labels={labels} onFocus={onFocus} />;
    const { rerender } = render(ui(true, 1));
    act(() => play(2).focus());
    onFocus.mockClear();
    /* the exit held, so the viewer is still there */
    vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise<void>(() => {}), cancel() {}, finish() {}, onfinish: null }) as unknown as Animation);
    rerender(ui(false, 2));
    await act(async () => {});
    expect(onFocus).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(dialog());
  });
  it('the focus on a control of the bar stays there as the viewer pages', () => {
    show();
    const close = screen.getByRole('button', { name: 'Close' });
    act(() => close.focus());
    fireEvent.keyDown(close, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(close);
  });
  it('the focus moved elsewhere by the app is left there', () => {
    function T({ i }: { i: number }) { return <><input aria-label="outside" /><MediaViewer open onClose={() => {}} items={items} index={i} labels={labels} /></>; }
    const { rerender } = render(<T i={1} />);
    act(() => play(2).focus());
    const outside = screen.getByLabelText('outside');
    act(() => outside.focus());
    rerender(<T i={2} />);
    expect(document.activeElement).toBe(outside);
  });
});
