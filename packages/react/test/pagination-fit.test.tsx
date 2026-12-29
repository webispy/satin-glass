/* Pagination with more than two neighbours a side: the stylesheet has no width at which it turns compact, so it is
   measured (R-312). jsdom lays nothing out: an arrow is 36 px wide, the landmark as wide as the test says. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { Pagination } from '../src';

let width = 0, css: HTMLStyleElement;
const readers = new Set<() => void>();
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { f: () => void; constructor(f: () => void) { this.f = f; } observe() { readers.add(this.f); } disconnect() { readers.delete(this.f); } });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  css = document.head.appendChild(document.createElement('style')); css.textContent = '.sg-pagination__step { width: 36px; }';
});
afterEach(() => { cleanup(); css.remove(); readers.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const resize = (w: number) => act(() => { width = w; for (const f of [...readers]) f(); });
const compact = () => document.querySelector('.sg-pagination')!.hasAttribute('data-compact');
const ui = (siblings: number, page = 10) => <Pagination page={page} pageCount={20} siblings={siblings} onPageChange={() => {}} />;
/* 3 a side: 11 slots and 2 arrows of 36 px, 10 gaps of 2, 4 beside each arrow */
const NEED = 13 * 36 + 20 + 8;

describe('Pagination: three or more neighbours a side', () => {
  it('turns compact where its pages do not fit, and back', () => {
    width = NEED; render(ui(3));
    expect(compact()).toBe(false);
    resize(NEED - 1); expect(compact()).toBe(true);
    resize(NEED); expect(compact()).toBe(false);
    css.textContent += '.sg-pagination { padding: 0 24px; }';   /* its own padding is no room for pages */
    resize(NEED + 47); expect(compact()).toBe(true);
    resize(NEED + 48); expect(compact()).toBe(false);
  });
  it('a page that had the focus hands it to an arrow that can take it', () => {
    width = NEED; const { container } = render(ui(3, 1));
    container.querySelector<HTMLElement>('.sg-pagination__page')!.focus();
    resize(200);
    expect(document.activeElement).toBe(container.querySelectorAll('.sg-pagination__step')[1]);   /* on the first page the first arrow is off */
  });
  it('so does one the stylesheet hides, though the pages would fit', () => {
    width = 500; const { container } = render(<Pagination page={1} pageCount={5} siblings={3} onPageChange={() => {}} />);
    container.querySelector<HTMLElement>('.sg-pagination__page')!.focus();
    css.textContent += '.sg-pagination__pages { display: none; }';
    resize(470);
    expect([compact(), document.activeElement === container.querySelectorAll('.sg-pagination__step')[1]]).toEqual([false, true]);
  });
  it('two or fewer (a fraction drops) are left to the stylesheet, also after three: watched for the focus alone', () => {
    width = 100; const { rerender } = render(ui(2.9));
    expect([compact(), readers.size]).toEqual([false, 1]);
    rerender(ui(3)); expect([compact(), readers.size]).toEqual([true, 1]);
    rerender(ui(2)); expect([compact(), readers.size]).toEqual([false, 1]);
    resize(90); expect(compact()).toBe(false);
  });
  it('with one neighbour too, a focused page the stylesheet hides hands the focus to an arrow; focus elsewhere stays', () => {
    width = 440; const { container } = render(<><button>x</button>{ui(1, 1)}</>);
    const page = container.querySelector<HTMLElement>('.sg-pagination__page')!, other = container.querySelector('button')!;
    page.focus(); resize(420); expect(document.activeElement).toBe(page);   /* still shown */
    css.textContent += '.sg-pagination__pages { display: none; }';
    resize(380); expect(document.activeElement).toBe(container.querySelectorAll('.sg-pagination__step')[1]);
    other.focus(); resize(370); expect(document.activeElement).toBe(other);
  });
});
