/* MessageList in a scaled ancestor keeps its place in its own pixels, and Tab's look ahead knows every stop (#733 R-339,
   R-367); MediaViewer's index, origin and sizes (R-336 to R-338). */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaViewer, MessageList } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
type M = { id: string; text: string };
const make = (a: number, b: number): M[] => Array.from({ length: b - a }, (_, i) => ({ id: `m${a + i}`, text: `Message ${a + i}` }));

describe('MessageList', () => {
  /* rows of 100 px in a scroller of 300, drawn `k` times their size, 50 px down the page */
  const lay = (s: HTMLElement, g: { top: number }, k: number) => {
    const rows = () => [...s.querySelectorAll('.sg-messagelist__row')];
    Object.defineProperty(s, 'scrollTop', { configurable: true, get: () => g.top, set: (v: number) => { g.top = v; } });
    Object.defineProperty(s, 'scrollHeight', { configurable: true, get: () => rows().length * 100 });
    Object.defineProperty(s, 'clientHeight', { configurable: true, get: () => 300 });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this === s ? 300 : 0; });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const box = (top: number, h: number) => { const t = 50 + top * k, height = h * k; return { top: t, bottom: t + height, height, left: 0, right: 300 * k, width: 300 * k, x: 0, y: t, toJSON() {} } as DOMRect; };
      if (this === s) return box(0, 300);
      const row = this.closest('.sg-messagelist__row');
      return box((row ? rows().indexOf(row) * 100 : 0) - g.top, row ? 100 : rows().length * 100);
    });
  };
  it.each([1, 0.8, 1.5])('drawn at %s: earlier messages leave the ones in view where they were', (k) => {
    vi.spyOn(performance, 'now').mockReturnValue(0);
    const ui = (items: M[]) => <MessageList<M> items={items} itemKey={(m) => m.id} renderItem={(m) => <p>{m.text}</p>} virtualize={false} defaultFollow={false} />;
    const { container, rerender } = render(ui(make(10, 40)));
    const s = container.querySelector('section')!, g = { top: 0 };
    lay(s, g, k);
    g.top = 1005; fireEvent.scroll(s); g.top = 1000; fireEvent.scroll(s);
    rerender(ui(make(10, 40)));
    rerender(ui(make(7, 40)));
    expect(g.top).toBe(1300);
  });

  describe('Tab in a long history', () => {
    beforeEach(() => {
      vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(() => [{}] as unknown as DOMRectList);
      vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) { return this.parentElement; });
    });
    it.each([['a video with controls', <video key="v" controls />], ['a sound with controls', <audio key="a" controls />], ['a frame', <iframe key="f" title="f" />], ['a disclosure', <details key="d"><summary>more</summary></details>]])('%s before a button is the stop Shift+Tab comes to', (_n, stop) => {
      const { container } = render(<MessageList<M> items={make(0, 300)} itemKey={(m) => m.id} defaultFollow={false}
        renderItem={(m) => (m.id === 'm299' ? <>{stop}<button>play</button></> : <p>{m.text}</p>)} />);
      expect(container.querySelectorAll('.sg-messagelist__row').length).toBeLessThan(300);
      const b = screen.getByRole('button', { name: 'play' });
      act(() => b.focus());
      const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
      act(() => { b.dispatchEvent(e); });
      expect([e.defaultPrevented, document.activeElement]).toEqual([false, b]);
    });
  });
});

describe('MediaViewer', () => {
  const items = ['A', 'B', 'C'].map((alt) => ({ alt, src: `${alt}.png`, width: 600, height: 400 }));
  const count = () => document.querySelector('.sg-media__count')!.textContent;
  it.each([[0.5, '1 / 3'], [1.9, '2 / 3'], [-0.5, '1 / 3'], [NaN, '1 / 3'], [Infinity, '3 / 3'], [-4, '1 / 3']])('index %s: %s', (index, said) => {
    const view = render(<MediaViewer open onClose={() => {}} items={items} index={index} />);
    expect(count()).toBe(said);
    view.unmount();
    render(<MediaViewer open onClose={() => {}} items={items} defaultIndex={index} />);
    expect(count()).toBe(said);
    expect(document.querySelector('[data-sg-slide]:not([aria-hidden]) img')).not.toBeNull();
  });
  it('another item come to its place: its thumbnail is the one hidden, and has the focus on close', async () => {
    const [a, b] = items;
    const ui = (list: typeof items, open = true) => (
      <>
        {list.map((it) => <button key={it.alt} data-thumb={it.alt}>{it.alt}</button>)}
        <MediaViewer open={open} onClose={() => {}} items={list} index={0} getOrigin={(i) => document.querySelector<HTMLElement>(`[data-thumb="${list[i].alt}"]`)} />
      </>
    );
    const hidden = () => [...document.querySelectorAll<HTMLElement>('[data-thumb]')].filter((t) => t.style.visibility === 'hidden').map((t) => t.dataset.thumb);
    const view = render(ui([a, b]));
    expect(hidden()).toEqual(['A']);
    view.rerender(ui([b, a]));
    expect(hidden()).toEqual(['B']);
    view.rerender(ui([b, a], false));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect((document.activeElement as HTMLElement).dataset.thumb).toBe('B');
    /* closed as they change places */
    view.rerender(ui([a, b])); view.rerender(ui([b, a], false));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(hidden()).toEqual([]);
    expect((document.activeElement as HTMLElement).dataset.thumb).toBe('B');
  });
  it('two slides of one source: the one that says its size loaded first, the other has it too', () => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1000); vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(800);
    render(<MediaViewer open onClose={() => {}} defaultIndex={0} items={[{ alt: 'one', src: 't.png' }, { alt: 'two', src: 't.png', width: 600, height: 1200 }]} />);
    const im = document.querySelectorAll('img')[1];
    Object.defineProperty(im, 'naturalWidth', { value: 600 }); Object.defineProperty(im, 'naturalHeight', { value: 1200 });
    fireEvent.load(im);
    const f = document.querySelector<HTMLElement>('.sg-media__frame')!;
    expect(parseFloat(f.style.height) / parseFloat(f.style.width)).toBeCloseTo(2);
  });
  it('a photo that no longer says its size has the one it loaded with', () => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(1000); vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(800);
    const src = 'tall.png', view = render(<MediaViewer open onClose={() => {}} items={[{ alt: 'T', src, width: 600, height: 1200 }]} />);
    const im = document.querySelector('img')!;
    Object.defineProperty(im, 'naturalWidth', { value: 600 }); Object.defineProperty(im, 'naturalHeight', { value: 1200 });
    fireEvent.load(im);
    view.rerender(<MediaViewer open onClose={() => {}} items={[{ alt: 'T', src }]} />);
    const f = document.querySelector<HTMLElement>('.sg-media__frame')!;
    expect(parseFloat(f.style.height) / parseFloat(f.style.width)).toBeCloseTo(2);
  });
});
