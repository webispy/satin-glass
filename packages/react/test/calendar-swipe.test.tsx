/* A calendar's month turned by a sideways swipe (#930): which swipes turn it, that no day is chosen by one, and what
   happens at the first and the last month, right to left and with reduced motion. How it moves is the e2e suite's. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { Calendar, RangeCalendar, type CalendarProps } from '../src';

let now = 0;
beforeEach(() => {
  now = 1000;
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300);
  /* an animation here takes 20 ms */
  (Element.prototype as unknown as { animate: unknown }).animate = function () { let stop = () => {}; const a = { cancel: () => stop(), finish() {}, startTime: 0, finished: new Promise((y, n) => { setTimeout(y, 20); stop = n; }) }; a.finished.catch(() => {}); return a; };
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); delete (Element.prototype as unknown as { animate?: unknown }).animate; });

const jan = new Date(2026, 0, 1);
const view = () => document.querySelector<HTMLElement>('.sg-calendar__view')!;
/* what is seen in the header, and what a screen reader is told */
const chips = () => [...document.querySelectorAll('.sg-calendar__chip')].map((c) => c.textContent).join(' ');
const title = () => document.querySelector('.sg-calendar h2')!.textContent;
const day = (iso: string) => document.querySelector<HTMLElement>(`[data-date="${iso}"]`)!;
const fire = (type: string, x: number, y = 200, o: object = {}, on: Element = view()) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y });
  for (const [k, v] of Object.entries({ pointerId: 1, isPrimary: true, pointerType: 'touch', timeStamp: now, ...o })) Object.defineProperty(e, k, { value: v });
  act(() => { on.dispatchEvent(e); });
};
/* from the middle of the screen by dx and dy in ten steps; slow: a month's width in a second or so */
const swipe = (dx: number, { dy = 0, slow = true, end = 'pointerup', on = view(), o = {} }: { dy?: number; slow?: boolean; end?: string; on?: Element; o?: object } = {}) => {
  fire('pointerdown', 300, 200, o, on);
  for (let i = 1; i <= 10; i++) { now += slow ? 40 : 8; fire('pointermove', 300 + (dx * i) / 10, 200 + (dy * i) / 10, o, on); }
  fire(end, 300 + dx, 200 + dy, o, on);
};
const tap = (d: Element) => { fire('pointerdown', 200, 200, {}, d); fire('pointerup', 200, 200, {}, d); fireEvent.click(d, { detail: 1 }); };
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const rest = () => wait(1000);
const show = (p: Partial<CalendarProps> = {}) => render(<Calendar locale="en-GB" defaultMonth={jan} {...p} />);

describe('a swipe across the days', () => {
  it('turns one month, towards the finger, and the header names it at once', async () => {
    show(); swipe(-120);
    await wait(80);
    /* the days themselves, and what a screen reader hears of them, turn once all is still */
    expect(chips()).toBe('February 2026'); expect(title()).toBe('January 2026'); expect(day('2026-01-15')).not.toBeNull();
    await rest(); expect(title()).toBe('February 2026'); expect(day('2026-02-15')).not.toBeNull(); expect(day('2026-01-15')).toBeNull();
    swipe(120); await rest(); expect(title()).toBe('January 2026');
    expect(view().hasAttribute('data-swiping')).toBe(false);
  });
  it('a short slow one goes back, a short quick one turns', async () => {
    show(); swipe(-50); await rest(); expect(title()).toBe('January 2026');
    swipe(-50, { slow: false }); await rest(); expect(title()).toBe('February 2026');
  });
  it('three on end turn three months, in one render of the days', async () => {
    show();
    for (let i = 0; i < 3; i++) { swipe(-120); await wait(90); expect(day('2026-01-15')).not.toBeNull(); }
    await rest(); expect(title()).toBe('April 2026'); expect(day('2026-04-15')).not.toBeNull();
  });
  it('up or down, with a mouse, from the edge of the screen, or taken by the browser: nothing turns', async () => {
    show();
    swipe(-40, { dy: 120 }); await rest(); swipe(-120, { o: { pointerType: 'mouse' } }); await rest(); swipe(-120, { end: 'pointercancel' }); await rest();
    fire('pointerdown', 10); now += 40; fire('pointermove', 150); fire('pointerup', 150); await rest();
    expect(title()).toBe('January 2026'); expect(view().hasAttribute('data-swiping')).toBe(false);
  });
  it('a second finger lets the months go back, and leaves the two to the browser', async () => {
    show(); fire('pointerdown', 300); now += 40; fire('pointermove', 150);
    const touch = (n: number) => { const e = new Event('touchmove', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'touches', { value: Array(n).fill({}) }); view().dispatchEvent(e); return e.defaultPrevented; };
    expect(touch(1)).toBe(true); expect(touch(2)).toBe(false);
    fire('pointerdown', 200, 200, { pointerId: 2, isPrimary: false }); expect([touch(1), touch(2)]).toEqual([false, false]);
    fire('pointerup', 150); await rest();
    expect(title()).toBe('January 2026'); expect(view().hasAttribute('data-swiping')).toBe(false);
  });
  it('a whole month wide, three times on end: three months, each named', async () => {
    show();
    /* past the start of a swipe, then to the very place: nothing is left to move */
    for (const m of ['February', 'March', 'April']) { fire('pointerdown', 600); now += 40; fire('pointermove', 580); now += 40; fire('pointermove', 256); now += 200; fire('pointerup', 256); await wait(70); expect(chips()).toBe(`${m} 2026`); }
    await rest(); expect(title()).toBe('April 2026');
  });
  it('where nothing can be animated it still arrives', async () => {
    delete (Element.prototype as unknown as { animate?: unknown }).animate;
    show(); swipe(-120); await rest(); expect(day('2026-02-15')).not.toBeNull(); expect(view().hasAttribute('data-swiping')).toBe(false);
  });
  it('right to left it goes the other way', async () => {
    render(<div dir="rtl" style={{ direction: 'rtl' }}><Calendar locale="en-GB" defaultMonth={jan} /></div>);
    swipe(120); await rest(); expect(title()).toBe('February 2026');
  });
});

describe('what a swipe leaves alone', () => {
  it('the click that ends one chooses no day; the next tap does', async () => {
    const onChange = vi.fn(); show({ onChange });
    const d = day('2026-01-15'); swipe(-120, { on: d }); fireEvent.click(d, { detail: 1 }); await rest();
    expect(onChange).not.toHaveBeenCalled();
    tap(day('2026-02-10'));
    expect(onChange).toHaveBeenCalledTimes(1);
  });
  it('a range half chosen stays as it was', async () => {
    const onChange = vi.fn();
    render(<RangeCalendar locale="en-GB" defaultMonth={jan} onChange={onChange} />);
    tap(day('2026-01-15')); swipe(-120); await rest(); tap(day('2026-02-03'));
    const last = onChange.mock.calls.at(-1)![0] as { start: Date; end: Date };
    expect([last.start.getMonth(), last.start.getDate(), last.end.getMonth(), last.end.getDate()]).toEqual([0, 15, 1, 3]);
  });
  it.each(['Enter', 'ArrowRight', ' '])('%s before the days have turned chooses and moves nothing: it brings them there', async (key) => {
    const onChange = vi.fn(); show({ onChange }); act(() => day('2026-01-01').focus()); swipe(-120);
    expect(fireEvent.keyDown(document.activeElement!, { key })).toBe(false);   /* so no click comes of it */
    expect(onChange).not.toHaveBeenCalled(); expect(document.activeElement).toBe(day('2026-02-01'));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' }); expect(document.activeElement).toBe(day('2026-02-02'));
  });
  it('an arrow pressed on the way goes on from the month it is going to', async () => {
    show(); swipe(-120); fireEvent.click(document.querySelectorAll('.sg-calendar__nav button')[1]); await rest(); expect(title()).toBe('March 2026');
  });
  it('a tap on the months at rest, before the days have turned, is the day under it', async () => {
    const onChange = vi.fn(); show({ onChange }); swipe(-120); await wait(100);
    expect(view().hasAttribute('data-swiping')).toBe(true);
    const at = vi.fn(() => day('2026-02-10')); (document as unknown as { elementFromPoint: unknown }).elementFromPoint = at;
    /* and the click the browser makes of the same tap, which iOS can give no count, is not a second one */
    try { fire('pointerdown', 200); fire('pointerup', 200); fireEvent.click(day('2026-02-10'), { detail: 0 }); } finally { delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint; }
    expect(onChange.mock.calls.map(([d]) => (d as Date).getMonth() * 100 + (d as Date).getDate())).toEqual([110]);
  });
  it('so is a mouse\'s press, on a machine with both', async () => {
    const onChange = vi.fn(); show({ onChange }); swipe(-120); await wait(100); const m = { pointerType: 'mouse' };
    (document as unknown as { elementFromPoint?: unknown }).elementFromPoint = () => day('2026-02-10');
    try { fire('pointerdown', 200, 200, m); fire('pointerup', 200, 200, m); } finally { delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint; }
    expect(onChange).toHaveBeenCalledTimes(1); expect((onChange.mock.calls[0][0] as Date).getMonth()).toBe(1);
  });
  it('a tap at the edge of the screen too; and a day of another calendar is never pressed for it', async () => {
    const onChange = vi.fn(), other = vi.fn(); render(<><Calendar locale="en-GB" defaultMonth={jan} onChange={onChange} /><Calendar locale="en-GB" defaultMonth={jan} onChange={other} /></>);
    const d = document as unknown as { elementFromPoint?: unknown }; let under = () => day('2026-02-08');
    d.elementFromPoint = () => under();
    try {
      swipe(-120); await wait(100); const old = day('2026-01-04'); fire('pointerdown', 20, 200, {}, old); fire('pointerup', 20, 200, {}, old); fireEvent.click(view(), { detail: 1 });
      expect(onChange).toHaveBeenCalledTimes(1); expect((onChange.mock.calls[0][0] as Date).getMonth()).toBe(1); now += 1000;
      under = () => document.querySelectorAll<HTMLElement>('.sg-calendar')[1].querySelector<HTMLElement>('[data-date="2026-01-10"]')!;
      swipe(-120); await wait(100); fire('pointerdown', 200); fire('pointerup', 200); expect(other).not.toHaveBeenCalled(); expect(onChange).toHaveBeenCalledTimes(1);
    } finally { delete d.elementFromPoint; }
  });
  it('Tab, from the header too, finds the days that are shown', async () => {
    show(); act(() => document.querySelectorAll<HTMLElement>('.sg-calendar__nav button')[1].focus()); swipe(-120);
    expect(fireEvent.keyDown(document.activeElement!, { key: 'Tab' })).toBe(true); expect(view().hasAttribute('data-swiping')).toBe(false);
    expect(document.querySelectorAll('.sg-day[tabindex="0"]')).toHaveLength(1); expect(document.querySelector('.sg-day[tabindex="0"]')).toBe(day('2026-02-01'));
  });
  it('a tap a few px before the months are in place is the day that was seen, not the one that comes there', async () => {
    (globalThis as unknown as { DOMMatrixReadOnly: unknown }).DOMMatrixReadOnly = class { m41 = -317; };   /* 7 px short of -324 */
    const at = vi.fn((_x: number, _y: number) => day('2026-02-10')); (document as unknown as { elementFromPoint?: unknown }).elementFromPoint = at;
    try { show(); swipe(-120); fire('pointerdown', 200); fire('pointerup', 200); expect(at.mock.calls[0][0]).toBe(193); expect(day('2026-02-10').getAttribute('aria-pressed')).toBe('true'); }
    finally { delete (globalThis as unknown as { DOMMatrixReadOnly?: unknown }).DOMMatrixReadOnly; delete (document as unknown as { elementFromPoint?: unknown }).elementFromPoint; }
  });
  it('a press at the edge that slides a little chooses nothing of the month underneath', async () => {
    const onChange = vi.fn(); show({ onChange }); swipe(-120); await wait(100);
    const old = day('2026-01-04'); fire('pointerdown', 20, 200, {}, old); fire('pointermove', 29, 200, {}, old); fire('pointerup', 29, 200, {}, old); fireEvent.click(old, { detail: 0 });
    expect(onChange).not.toHaveBeenCalled(); await rest(); expect(title()).toBe('February 2026');
    tap(day('2026-02-04')); expect(onChange).toHaveBeenCalledTimes(1);
  });
  it('a click with no finger (a screen reader) before the days have turned is of the month they say', async () => {
    const onChange = vi.fn(); show({ onChange }); swipe(-120);
    const t = performance.now(); vi.spyOn(performance, 'now').mockReturnValue(t + 500);   /* the finger's own click would have come */
    fireEvent.click(day('2026-01-20'), { detail: 0 });
    expect((onChange.mock.calls[0][0] as Date).getMonth()).toBe(0); await rest(); expect(title()).toBe('January 2026'); expect(chips()).toBe('January 2026');
  });
  it('the focus stays on the days', async () => {
    show(); act(() => day('2026-01-01').focus()); swipe(-120); await rest();
    expect(document.activeElement).toBe(day('2026-02-01'));
    cleanup(); show(); act(() => day('2025-12-31').focus()); swipe(-120); await rest();   /* a neighbouring month's day */
    expect(document.activeElement).toBe(day('2026-02-28')); expect(document.querySelectorAll('.sg-day[tabindex="0"]')).toHaveLength(1);
  });
  it('the end being chosen shows on the strip, as faint as on the days', async () => {
    render(<RangeCalendar locale="en-GB" defaultMonth={jan} />); tap(day('2026-01-13')); fireEvent.pointerEnter(day('2026-01-15')); fireEvent.mouseEnter(day('2026-01-15')); fireEvent.pointerMove(day('2026-01-15'), { pointerType: 'mouse' }); act(() => day('2026-01-15').focus());
    swipe(-20); fire('pointerdown', 300); now += 40; fire('pointermove', 280);
    const runs = [...document.querySelectorAll<HTMLElement>('.sg-calendar__strip [data-at="0"] .sg-calendar__run')];
    expect(runs.map((r) => [r.dataset.kind, r.style.getPropertyValue('--_n')])).toEqual([['faint', '3']]);
  });
});

describe('what changes meanwhile', () => {
  const at = (p: Partial<CalendarProps>) => <Calendar locale="en-GB" defaultMonth={jan} {...p} />;
  it('a value from the app ends the swipe: the finger let go turns nothing more', async () => {
    const { rerender } = render(at({ value: jan })); fire('pointerdown', 300); now += 40; fire('pointermove', 150);
    rerender(at({ value: new Date(2026, 5, 1) })); now += 40; fire('pointermove', 100); fire('pointerup', 100); await rest();
    expect(title()).toBe('June 2026'); expect(view().hasAttribute('data-swiping')).toBe(false);
  });
  it.each([['max', { max: new Date(2026, 0, 31) }], ['min', { min: new Date(2026, 2, 1) }], ['value', { value: new Date(2026, 0, 20) }]])('a %s from the app takes the strip away at once, a month on its way with it', async (_, p) => {
    const { rerender } = render(at({ value: new Date(2026, 0, 15) })); swipe(-120); await wait(70); rerender(at({ value: new Date(2026, 0, 15), ...p }));
    expect(chips()).toBe(chips().replace('February', 'January')); expect(view().hasAttribute('data-swiping')).toBe(false); await rest();
    if (_ === 'min') return;
    expect(title()).toBe('January 2026'); expect(chips()).toBe('January 2026'); expect(view().hasAttribute('data-swiping')).toBe(false);
  });
  it('the days on the strip are the calendar\'s, changed on the way too', async () => {
    const { rerender } = render(at({})); swipe(-120);
    act(() => { rerender(at({ isDateDisabled: () => true })); });
    expect(document.querySelectorAll('.sg-calendar__strip .sg-day:not([aria-disabled="true"])')).toHaveLength(0);
  });
  it('a focus moved does not draw the strip again', async () => {
    show({ isDateDisabled: () => false }); swipe(-120); await rest(); cleanup();
    const asked = vi.fn(() => false); show({ isDateDisabled: asked }); swipe(-20); await rest(); act(() => day('2026-01-01').focus()); asked.mockClear();
    fireEvent.keyDown(day('2026-01-01'), { key: 'ArrowRight' }); expect(document.activeElement).toBe(day('2026-01-02')); expect(asked.mock.calls.length).toBeLessThanOrEqual(84);
  });
  it('reduced motion asked for under the finger, and a calendar gone before its swipe is done', async () => {
    const { container, unmount } = show(); fire('pointerdown', 300); now += 40; fire('pointermove', 150);
    container.setAttribute('data-sg-reduce-motion', 'true'); fire('pointercancel', 150); expect(view().hasAttribute('data-swiping')).toBe(false);
    /* and before the next move; then the other way: it turns at the release */
    container.removeAttribute('data-sg-reduce-motion'); fire('pointerdown', 300); now += 40; fire('pointermove', 150); container.setAttribute('data-sg-reduce-motion', 'true'); now += 40; fire('pointermove', 140); expect(view().hasAttribute('data-swiping')).toBe(false); fire('pointerup', 140); await rest(); expect(title()).toBe('January 2026');
    fire('pointerdown', 300); now += 40; fire('pointermove', 150); container.removeAttribute('data-sg-reduce-motion'); now += 40; fire('pointermove', 140); fire('pointerup', 140); expect(title()).toBe('February 2026'); expect(view().hasAttribute('data-swiping')).toBe(false);
    swipe(-120); unmount(); await rest();
  });
  it.each(['pointercancel', 'pointerup'])('reduced motion asked for between two swipes, the second ending in %s: the first has arrived', async (end) => {
    const { container } = show(); swipe(-120); container.setAttribute('data-sg-reduce-motion', 'true');
    swipe(-20, { end }); await rest(); expect(title()).toBe('February 2026'); expect(view().hasAttribute('data-swiping')).toBe(false);
    swipe(120); await rest(); expect(title()).toBe('January 2026');
  });
  it.each([['max', { max: new Date(2026, 0, 31) }], ['min', { min: new Date(2026, 0, 2) }]])('a %s changed under a finger: that press chooses nothing, the next one does', async (_, p) => {
    const onChange = vi.fn(), { rerender } = render(at({ onChange })); swipe(-120); await wait(100); const old = day('2026-01-20');
    fire('pointerdown', 200, 200, {}, old); rerender(at({ onChange, ...p }));
    /* nor with a key, or another pointer's click, before it is let go */
    fireEvent.keyDown(old, { key: 'Shift' }); fire('pointerup', 500, 200, { pointerId: 7, pointerType: 'mouse' }, document.body); const t = performance.now(); vi.spyOn(performance, 'now').mockReturnValue(t + 500);
    fire('pointerup', 200, 200, {}, old); fireEvent.click(old, { detail: 0 });
    expect(onChange).not.toHaveBeenCalled(); expect(view().hasAttribute('data-swiping')).toBe(false);
    tap(day('2026-01-21')); expect(onChange).toHaveBeenCalledTimes(1);
  });
  it.each(['pointercancel', 'pointerup'])('reduced motion asked for between a press on the moving months and its swipe, ending in %s: they arrive', async (end) => {
    const { container } = show(); swipe(-120); fire('pointerdown', 300); container.setAttribute('data-sg-reduce-motion', 'true'); now += 40; fire('pointermove', 280); fire(end, 280);
    expect(view().hasAttribute('data-swiping')).toBe(false); await rest(); expect(title()).toBe('February 2026');
  });
  it('reduced motion asked for as the months go back: a press then chooses nothing of its own', async () => {
    const onChange = vi.fn(), { container } = render(at({ onChange })); swipe(-40); container.setAttribute('data-sg-reduce-motion', 'true');
    const d = day('2026-01-15'); tap(d); expect(onChange).not.toHaveBeenCalled(); expect(view().hasAttribute('data-swiping')).toBe(false); tap(d); expect(onChange).toHaveBeenCalledTimes(1);
  });
  it('reduced motion given up between the press and the swipe: the days are hidden only for a strip that is there', async () => {
    const { container } = show(); container.setAttribute('data-sg-reduce-motion', 'true'); fire('pointerdown', 300); container.removeAttribute('data-sg-reduce-motion'); now += 40; fire('pointermove', 150);
    expect(view().hasAttribute('data-swiping')).toBe(true); expect(document.querySelector('.sg-calendar__strip')).not.toBeNull(); fire('pointercancel', 150); await rest();
  });
  it('in a shadow root a second swipe takes over from the first', async () => {
    const host = document.body.appendChild(document.createElement('div')), box = host.attachShadow({ mode: 'open' }).appendChild(document.createElement('div'));
    const r = render(at({}), { container: box }); const v = box.querySelector('.sg-calendar__view')!;
    const o = { composed: true }; const press = (t: string, x: number) => { const e = new MouseEvent(t, { bubbles: true, cancelable: true, clientX: x, clientY: 200, ...o }); for (const [k, w] of Object.entries({ pointerId: 1, isPrimary: true, pointerType: 'touch', timeStamp: now })) Object.defineProperty(e, k, { value: w }); act(() => { v.dispatchEvent(e); }); };
    press('pointerdown', 300); now += 40; press('pointermove', 290); now += 200; press('pointermove', 180); press('pointerup', 180);
    press('pointerdown', 300); expect(box.querySelector('[data-date="2026-01-15"]')).not.toBeNull(); press('pointercancel', 300); await rest();
    expect(box.querySelector('[data-date="2026-02-15"]')).not.toBeNull(); r.unmount(); host.remove();
  });
});

describe('the ends, and reduced motion', () => {
  it('nothing past min and max', async () => {
    show({ min: new Date(2026, 0, 5), max: new Date(2026, 1, 20) });
    swipe(120); await rest(); expect(title()).toBe('January 2026');
    swipe(-120); await rest(); expect(title()).toBe('February 2026'); swipe(-120); await rest(); expect(title()).toBe('February 2026');
  });
  it('reduced motion: the month turns at the release, and nothing follows the finger', async () => {
    render(<div data-sg-reduce-motion="true"><Calendar locale="en-GB" defaultMonth={jan} /></div>);
    fire('pointerdown', 300); now += 40; fire('pointermove', 150); expect(view().hasAttribute('data-swiping')).toBe(false);
    fire('pointerup', 150); expect(title()).toBe('February 2026');
  });
  it('two months turn by one', async () => {
    const was = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { if (el.classList.contains('sg-rangecalendar')) this.cb([{ contentRect: { width: 1280 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver); } unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    try {
      render(<RangeCalendar locale="en-GB" defaultMonth={jan} months={2} />); expect(title()).toMatch(/^January.*February/);
      act(() => day('2026-02-10').focus()); swipe(-120); await rest(); expect(title()).toMatch(/^February.*March/);
      expect(document.activeElement).toBe(day('2026-02-10'));   /* now in the first grid */
      swipe(120); await rest(); expect(document.activeElement).toBe(day('2026-02-10'));
    } finally { globalThis.ResizeObserver = was; }
  });
});

describe('the months drawn beforehand', () => {
  const coarse = (yes: boolean) => vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({ matches: yes && q.includes('pointer: coarse'), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
  const strip = () => document.querySelector('.sg-calendar__strip');
  it('on a touch screen, at rest: out of reach, and with no control in them', async () => {
    coarse(true); show(); expect(strip()).toBeNull(); await rest();
    expect(strip()!.getAttribute('aria-hidden')).toBe('true'); expect(strip()!.hasAttribute('inert')).toBe(true); expect(strip()!.querySelector('button, [data-date], [tabindex]')).toBeNull();
    expect(strip()!.querySelectorAll('.sg-calendar__peek')).toHaveLength(5);
  });
  it('not with a mouse, and never on the server', async () => {
    coarse(false); show(); await rest(); expect(strip()).toBeNull();
    expect(renderToString(<Calendar defaultMonth={jan} />)).not.toContain('sg-calendar__strip');
  });
  it('they are the months round the one shown', async () => {
    coarse(true); show(); await rest(); const first = () => strip()!.querySelector('[data-at="1"] .sg-day:not([data-outside])')!.closest('tr')!.textContent;
    const feb = first(); swipe(-120); await rest(); expect(strip()!.querySelector('[data-at="0"] .sg-day:not([data-outside])')!.closest('tr')!.textContent).toBe(feb);
  });
});
