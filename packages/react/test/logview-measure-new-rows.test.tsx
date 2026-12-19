/* R-192: a LogView whose lines do not wrap measures the text of the rows a commit adds or changes, not of every row it
   draws: an append to a log drawn whole reads no row's text back from the page */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { act, render, cleanup } from '@testing-library/react';
import { LogView } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const lines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`);

/* reads of a row's text (textContent), and measurements of one (a range selecting its contents) */
const watch = () => {
  let reads = 0, measured = 0;
  const own = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent')!;
  vi.spyOn(Node.prototype, 'textContent', 'get').mockImplementation(function (this: Node) {
    if (this instanceof HTMLElement && this.classList.contains('sg-logview__text')) reads++;
    return own.get!.call(this);
  });
  const select = Range.prototype.selectNodeContents;
  vi.spyOn(Range.prototype, 'selectNodeContents').mockImplementation(function (this: Range, n: Node) {
    if (n instanceof HTMLElement && n.classList.contains('sg-logview__text')) measured++;
    return select.call(this, n);
  });
  return { get reads() { return reads; }, get measured() { return measured; }, reset() { reads = 0; measured = 0; } };
};

describe('a LogView drawn whole, lines not wrapped', () => {
  it('an append measures the new row alone', () => {
    const w = watch();
    const { rerender } = render(<LogView lines={lines(400)} virtualize={false} wrap={false} />);
    expect(w.measured).toBe(400);
    w.reset();
    rerender(<LogView lines={lines(401)} virtualize={false} wrap={false} />);
    expect(w.reads).toBe(0);
    expect(w.measured).toBe(1);
  });
  it('a log emptied and filled again is measured again: nothing is kept of it', () => {
    const w = watch();
    const { rerender } = render(<LogView lines={lines(50)} virtualize={false} wrap={false} />);
    rerender(<LogView lines={[]} virtualize={false} wrap={false} />);
    w.reset();
    rerender(<LogView lines={lines(50)} virtualize={false} wrap={false} />);
    expect(w.measured).toBe(50);
  });
  it('a font that arrives has every row measured again', () => {
    const face = (family: string) => ({ family, status: 'loaded' }), faces: unknown[] = [];
    const arrives = (f: unknown) => { faces.push(f); act(() => { fonts.dispatchEvent(Object.assign(new Event('loadingdone'), { fontfaces: [f] })); }); };
    const real = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, p) => { const s = real.call(window, el, p); return new Proxy(s, { get: (t, k) => (k === 'fontFamily' ? 'Arial, "O\'Brien, Mono", monospace' : Reflect.get(t, k, t)) }); });
    const fonts = Object.assign(new EventTarget(), { forEach: (f: (x: unknown) => void) => faces.forEach(f) }), own = Object.getOwnPropertyDescriptor(document, 'fonts');
    Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
    try {
      const w = watch();
      render(<LogView lines={lines(50)} virtualize={false} wrap={false} />);
      w.reset();
      arrives(face('"O\'Brien, Mono"'));
      expect(w.measured).toBe(50);
      /* ones the log is not written in (part of its font's name, an icon font): nothing to measure */
      w.reset();
      arrives(face('Mono')); arrives(face('"Some Icons"'));
      expect(w.measured).toBe(0);
    } finally { if (own) Object.defineProperty(document, 'fonts', own); else delete (document as { fonts?: unknown }).fonts; }
  });
  it('a rewritten line is measured again; the others are not', () => {
    const w = watch();
    const first = lines(50);
    const { rerender } = render(<LogView lines={first} virtualize={false} wrap={false} />);
    w.reset();
    const next = first.slice(); next[20] = 'a much longer line than the others around it';
    rerender(<LogView lines={next} virtualize={false} wrap={false} />);
    expect(w.measured).toBe(1);
  });
});
