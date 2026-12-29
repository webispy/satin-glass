/* The Calendar's arrows at min and max keep the focus (#805, R-473): aria-disabled, not natively disabled, which
   dropped it to the page. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Calendar } from '../src';

Element.prototype.scrollIntoView ??= () => {};
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const d = (y: number, m: number, n = 1) => new Date(y, m, n, 12);
const arrow = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const at = (name: string) => [document.activeElement === arrow(name), arrow(name).disabled, arrow(name).getAttribute('aria-disabled')];
const title = () => document.querySelector('.sg-calendar h2')!.textContent;

describe('a Calendar arrow at its limit', () => {
  it.each([
    ['Next month', 'day', d(2026, 9), 'November 2026'], ['Previous month', 'day', d(2026, 9), 'September 2026'],
    ['Next year', 'month', d(2026, 10), 'November 2027'], ['Previous year', 'month', d(2026, 8), 'September 2025'],
  ] as const)('%s: the press that gets there keeps the focus, and one more does nothing', async (name, openTo, from, end) => {
    const around = vi.fn(), bounds = openTo === 'day' ? { min: d(2026, 8, 10), max: d(2026, 10, 20) } : { min: d(2025, 8, 10), max: d(2027, 10, 20) };
    render(<div onClick={around}><Calendar locale="en-US" openTo={openTo} defaultMonth={from} {...bounds} /></div>);
    expect(arrow(name).getAttribute('aria-disabled')).toBe(null);
    act(() => arrow(name).focus());
    await userEvent.keyboard('{Enter}');
    expect([title(), ...at(name)]).toEqual([end, true, false, 'true']);
    around.mockClear();
    await userEvent.keyboard('{Enter}');
    expect([title(), around.mock.calls.length, ...at(name)]).toEqual([end, 0, true, false, 'true']);
  });
  it('the years: paged to an end, the arrow keeps the focus and pages no further', async () => {
    /* jsdom lays nothing out: a list of 1000 px seen through 200, paged 600 at a time */
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(200);
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(1000);
    const by = vi.fn(function (this: Element, o: ScrollToOptions) { this.scrollTop = Math.max(0, Math.min(800, this.scrollTop + Math.sign(o.top!) * 600)); fireEvent.scroll(this); });
    const had = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollBy');
    Object.defineProperty(Element.prototype, 'scrollBy', { configurable: true, value: by });
    /* no row has a height here, so which way a page goes is told by the step the list is asked for */
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return Math.floor(Number(this.dataset.i ?? 0) / 3) * 50; });
    try {
      render(<Calendar locale="en-US" openTo="year" defaultMonth={d(1970, 0)} min={d(1970, 0)} max={d(2029, 11)} />);
      for (const [name, pages] of [['Later years', 2], ['Earlier years', 2]] as const) {
        act(() => arrow(name).focus());
        by.mockClear();
        for (let i = 0; i < pages; i++) { expect(arrow(name).getAttribute('aria-disabled')).toBe(null); await userEvent.keyboard('{Enter}'); }
        expect(at(name)).toEqual([true, false, 'true']);
        await userEvent.keyboard('{Enter}');
        expect(by).toHaveBeenCalledTimes(pages);
      }
    } finally { if (had) Object.defineProperty(Element.prototype, 'scrollBy', had); else delete (Element.prototype as { scrollBy?: unknown }).scrollBy; }
  });
});

describe('a press begun at the limit, which moves before its release', () => {
  const ui = (max: Date, around: () => void) => <div onClick={around}><Calendar locale="en-US" defaultMonth={d(2026, 9)} max={max} /></div>;
  it('Space: its release does nothing, and the next one goes', async () => {
    const around = vi.fn(), user = userEvent.setup();
    const { rerender } = render(ui(d(2026, 9, 20), around));
    act(() => arrow('Next month').focus());
    await user.keyboard('{ >}'); rerender(ui(d(2027, 9, 20), around)); await user.keyboard('{/ }');
    expect([title(), around.mock.calls.length]).toEqual(['October 2026', 0]);
    await user.keyboard(' ');
    expect(title()).toEqual('November 2026');
  });
  it('a pointer: its click reaches nothing, and the next one goes', () => {
    const around = vi.fn();
    const { rerender } = render(ui(d(2026, 9, 20), around));
    const press = (move = () => {}) => { fireEvent.pointerDown(arrow('Next month'), { pointerId: 3 }); move(); fireEvent.pointerUp(arrow('Next month'), { pointerId: 3 }); fireEvent.click(arrow('Next month'), { detail: 1 }); };
    press(() => rerender(ui(d(2027, 9, 20), around)));
    expect([title(), around.mock.calls.length]).toEqual(['October 2026', 0]);
    press();
    expect([title(), around.mock.calls.length]).toEqual(['November 2026', 1]);
  });
});
