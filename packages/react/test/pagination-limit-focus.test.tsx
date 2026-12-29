/* Pagination's arrows at the first and the last page keep the focus (#805, R-473): aria-disabled, not natively
   disabled, which dropped it to the page. */
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Pagination } from '../src';

const arrow = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const state = (b: HTMLButtonElement) => [b.disabled, b.getAttribute('aria-disabled')];

describe('an arrow with no page to go to', () => {
  it.each([['Next page', 4, 5], ['Previous page', 2, 1]])('%s: the press that gets there keeps the focus, and one more does nothing', async (name, from, to) => {
    const change = vi.fn(), around = vi.fn();
    function App() { const [n, setN] = useState(from); return <div onClick={around}><Pagination page={n} pageCount={5} onPageChange={(p) => { change(p); setN(p); }} /></div>; }
    render(<App />);
    expect(state(arrow(name))).toEqual([false, null]);
    act(() => arrow(name).focus());
    await userEvent.keyboard('{Enter}');
    expect([document.activeElement === arrow(name), ...state(arrow(name))]).toEqual([true, false, 'true']);
    around.mockClear();
    await userEvent.keyboard('{Enter}');
    expect([change.mock.calls, around.mock.calls.length]).toEqual([[[to]], 0]);
  });
});

describe('a focused page the narrow form hides', () => {
  let width = 0, css: HTMLStyleElement;
  const readers = new Set<() => void>();
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { f: () => void; constructor(f: () => void) { this.f = f; } observe() { readers.add(this.f); } disconnect() { readers.delete(this.f); } });
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => width);
    css = document.head.appendChild(document.createElement('style')); css.textContent = '.sg-pagination__step { width: 36px; }';
  });
  afterEach(() => { cleanup(); css.remove(); readers.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
  it.each([['the first page', 1, 20, 'Next page'], ['the last page', 20, 20, 'Previous page'], ['the only page: neither goes anywhere', 1, 1, 'Previous page']])('hands the focus to an arrow that goes somewhere, if one does: %s', (_, page, pageCount, name) => {
    width = 900; const { container } = render(<Pagination page={page} pageCount={pageCount} siblings={3} onPageChange={() => {}} />);
    act(() => container.querySelector<HTMLElement>('[aria-current="page"]')!.focus());
    act(() => { width = 60; for (const f of [...readers]) f(); });
    expect(document.activeElement).toBe(arrow(name));
  });
});

describe('a press begun at the limit, which moves before its release', () => {
  const ui = (pageCount: number, went: (n: number) => void, around: () => void) => <div onClick={around}><Pagination page={5} pageCount={pageCount} onPageChange={went} /></div>;
  const shown = (went: ReturnType<typeof vi.fn>) => went.mock.calls;
  it('Space: its release does nothing, and the next one goes', async () => {
    const went = vi.fn(), around = vi.fn(), user = userEvent.setup();
    const { rerender } = render(ui(5, went, around));
    act(() => arrow('Next page').focus());
    await user.keyboard('{ >}'); rerender(ui(9, went, around)); await user.keyboard('{/ }');
    expect([shown(went), around.mock.calls.length]).toEqual([[], 0]);
    await user.keyboard(' ');
    expect(shown(went)).toEqual([[6]]);
  });
  it('a pointer: its click reaches nothing, and the next one goes', () => {
    const went = vi.fn(), around = vi.fn();
    const { rerender } = render(ui(5, went, around));
    const press = (move = () => {}) => { fireEvent.pointerDown(arrow('Next page'), { pointerId: 3 }); move(); fireEvent.pointerUp(arrow('Next page'), { pointerId: 3 }); fireEvent.click(arrow('Next page'), { detail: 1 }); };
    press(() => rerender(ui(9, went, around)));
    expect([shown(went), around.mock.calls.length]).toEqual([[], 0]);
    press();
    expect([shown(went), around.mock.calls.length]).toEqual([[[6]], 1]);
  });
});
