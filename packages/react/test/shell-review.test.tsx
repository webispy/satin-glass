/* The review of the shell components (#733): R-313 to R-319, R-369, R-370, R-372, R-383 and R-414 to R-416. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Suspense, useLayoutEffect, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Accordion, Banner, EmptyState, NavigationPage, NavigationStack, ScrollArea, Skeleton, SplitView, Tabs, Tooltip, useNavigation, type AccordionProps } from '../src';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const reduce = () => vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }) as unknown as MediaQueryList);

describe('NavigationStack', () => {
  let nav!: ReturnType<typeof useNavigation>;
  function Grab() { nav = useNavigation(); return null; }
  const touch = (x: number) => ({ pointerId: 3, button: 0, clientX: x, clientY: 100, pointerType: 'touch', isPrimary: true });
  const go = async (f: () => void) => { await act(async () => { f(); }); await waitFor(() => expect(document.querySelector('[data-moving]')).toBeNull()); };
  const wide = () => vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 600));
  const back = () => document.querySelectorAll('.sg-nav__back');

  it('a finger resting at the edge while the page goes swipes nothing, and the stack still pushes', async () => {
    reduce(); wide();
    render(<NavigationStack><NavigationPage title="Root"><Grab /></NavigationPage></NavigationStack>);
    await go(() => nav.push(<NavigationPage title="One" />));
    const box = document.querySelector('.sg-nav')!;
    fireEvent.pointerDown(box, touch(5));
    await go(() => nav.pop());
    act(() => { fireEvent.pointerMove(window, touch(300)); fireEvent.pointerUp(window, touch(300)); });
    expect(box.hasAttribute('data-moving')).toBe(false);
    await go(() => nav.push(<NavigationPage title="Two" />));
    expect(box.querySelectorAll('.sg-nav__page')).toHaveLength(2);
  });
  it('nor after a page has come and gone over the same one', async () => {
    reduce(); wide();
    const depth = vi.fn();
    render(<NavigationStack onDepthChange={depth}><Grab /></NavigationStack>);
    await go(() => nav.push(<p>one</p>));
    fireEvent.pointerDown(document.querySelector('.sg-nav')!, touch(5));
    await go(() => nav.push(<p>two</p>)); await go(() => nav.pop());
    depth.mockClear();
    await go(() => { fireEvent.pointerMove(window, touch(60)); fireEvent.pointerMove(window, touch(300)); fireEvent.pointerUp(window, touch(300)); });
    expect(depth).not.toHaveBeenCalled();
  });
  it('a swipe where two stacks share an edge takes a page off the inner one only', async () => {
    reduce(); wide();
    const outer = vi.fn(), inner = vi.fn();
    let out!: ReturnType<typeof useNavigation>;
    function Outer() { out = useNavigation(); return null; }
    render(<NavigationStack onDepthChange={outer}><Outer /></NavigationStack>);
    await go(() => out.push(<NavigationStack onDepthChange={inner}><Grab /></NavigationStack>));
    await go(() => nav.push(<p>deep</p>));
    outer.mockClear(); inner.mockClear();
    const swipe = () => go(() => { fireEvent.pointerDown(document.querySelectorAll('.sg-nav')[1] ?? document.querySelector('.sg-nav')!, touch(5)); fireEvent.pointerMove(window, touch(60)); fireEvent.pointerMove(window, touch(300)); fireEvent.pointerUp(window, touch(300)); });
    await swipe();
    expect([inner.mock.calls, outer.mock.calls]).toEqual([[[0]], []]);
    await swipe();
    expect(outer.mock.calls, 'the inner one at its first page: the outer one goes back').toEqual([[0]]);
  });
  it('nor does a second finger at the shared edge', async () => {
    reduce(); wide();
    let out!: ReturnType<typeof useNavigation>;
    const outer = vi.fn();
    function Outer() { out = useNavigation(); return null; }
    render(<NavigationStack onDepthChange={outer}><Outer /></NavigationStack>);
    await go(() => out.push(<NavigationStack><Grab /></NavigationStack>));
    await go(() => nav.push(<p>deep</p>));
    outer.mockClear();
    const inner = document.querySelectorAll('.sg-nav')[1], second = (x: number) => ({ ...touch(x), pointerId: 4 });
    fireEvent.pointerDown(inner, touch(5));
    await go(() => { fireEvent.pointerDown(inner, second(6)); fireEvent.pointerMove(window, second(60)); fireEvent.pointerMove(window, second(300)); fireEvent.pointerUp(window, second(300)); });
    expect(outer).not.toHaveBeenCalled();
  });
  it('the back button never names a page that is gone', async () => {
    reduce();
    render(<NavigationStack><NavigationPage title="Root"><Grab /></NavigationPage></NavigationStack>);
    await go(() => nav.push(<NavigationPage title="Billing" />));
    await go(() => nav.pop());
    await go(() => nav.push(<p>a page of the app’s own</p>));
    await go(() => nav.push(<NavigationPage title="Last" />));
    expect(back()[0].textContent).toBe('Back');
  });
  it('a page that changes for one with no title is no longer named', async () => {
    reduce();
    let plain!: (b: boolean) => void;
    function Page() { const [p, set] = useState(false); plain = set; return p ? <p>own</p> : <NavigationPage title="Billing" />; }
    render(<NavigationStack><Grab /><Page /></NavigationStack>);
    await go(() => nav.push(<NavigationPage title="Last" />));
    expect(back()[0].textContent).toBe('Back: Billing');
    act(() => plain(true));
    expect(back()[0].textContent).toBe('Back');
    act(() => plain(false));
    expect(back()[0].textContent).toBe('Back: Billing');
  });
  it.each([['', 'Back'], [false, 'Back'], [null, 'Back'], [0, 'Back: 0']])('a first page titled %j: %j', async (title, text) => {
    reduce();
    render(<NavigationStack><NavigationPage title={title}><Grab /></NavigationPage></NavigationStack>);
    await go(() => nav.push(<NavigationPage title="Next" />));
    expect(back()[0].textContent).toBe(text);
  });
});

describe('SplitView', () => {
  const sized = (w: number) => {
    vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([new DOMRect(0, 0, w, 600)] as unknown as DOMRectList);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, w, 600));
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(w);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(w);
  };
  it('the panes keep what is in them when the side pane changes sides', () => {
    sized(1200);
    const ui = (p: 'start' | 'end') => <SplitView resizable sidePlacement={p} sideLabel="Side" side={<input aria-label="draft" />}><input aria-label="main" /></SplitView>;
    const view = render(ui('end')), a = screen.getByLabelText('draft'), m = screen.getByLabelText('main');
    view.rerender(ui('start'));
    expect([screen.getByLabelText('draft'), screen.getByLabelText('main')]).toEqual([a, m]);
    expect(screen.getByLabelText('draft')).toBe(a);
    expect(a.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('tells of its layout once, not again when it is shown again', async () => {
    sized(1200);
    const told = vi.fn(), gate = { p: null as Promise<void> | null, wake: () => {} };
    const Gate = () => { if (gate.p) throw gate.p; return null; };
    const ui = () => <Suspense fallback={<p>loading</p>}><SplitView sideLabel="Side" side="s" onNarrowChange={told}>m</SplitView><Gate /></Suspense>;
    const view = render(ui());
    expect(told.mock.calls).toEqual([[false]]);
    gate.p = new Promise((r) => { gate.wake = r; }); view.rerender(ui());
    expect(screen.getByText('loading')).toBeTruthy();
    const wake = gate.wake; gate.p = null; await act(async () => { wake(); }); view.rerender(ui());
    await waitFor(() => expect(screen.queryByText('loading')).toBeNull());
    expect(told.mock.calls).toEqual([[false]]);
  });
});

describe('Accordion', () => {
  const items = ['a', 'b', 'c'].map((v) => ({ value: v, title: v, content: <button>in {v}</button> }));
  const open = () => screen.getAllByRole('button', { expanded: true }).map((b) => b.textContent);
  it('one at a time shows one, the last opened, and several again when it may', () => {
    const on = vi.fn(), ui = (p: Partial<AccordionProps>) => <Accordion items={items} defaultExpanded={['b', 'a', 'gone']} onExpandedChange={on} {...p} />;
    const view = render(ui({}));
    expect(open()).toEqual(['a', 'b']);
    view.rerender(ui({ multiple: false }));
    expect(open()).toEqual(['a']);
    expect(on).not.toHaveBeenCalled();
    view.rerender(ui({ multiple: true }));
    expect(open()).toEqual(['a', 'b']);
    view.rerender(ui({ multiple: false }));
    fireEvent.click(screen.getByRole('button', { name: 'a' }));
    expect(on).toHaveBeenLastCalledWith([]);
  });
  it('the focus in an accordion inside the section that closes, as well', () => {
    const inner = <Accordion defaultExpanded={['b']} items={[{ value: 'b', title: 'b', content: <button>deep</button> }]} />;
    const ui = (v: string[]) => <Accordion expanded={v} items={[{ value: 'a', title: 'a', content: inner }]} />;
    const view = render(ui(['a']));
    screen.getByText('deep').focus(); view.rerender(ui([]));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'a' }));
  });
  const Held = ({ then, ...p }: { then?: () => void } & Partial<AccordionProps>) => {
    const [v, set] = useState(['a']);
    return <><button>other</button><Accordion {...p} expanded={v} onExpandedChange={set} items={[{ value: 'a', title: 'a', content: v.length ? <button onClick={() => { set([]); then?.(); }}>done</button> : null }]} /></>;
  };
  it.each([['moving', false], ['with reduced motion', true]])('the focus of a section that closes goes to its heading: %s', (_, rm) => {
    if (rm) reduce();
    render(<Held />);
    screen.getByText('done').focus(); fireEvent.click(screen.getByText('done'));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'a' }));
  });
  it('but not when the app has put it elsewhere', () => {
    render(<Held then={() => screen.getByText('other').focus()} />);
    screen.getByText('done').focus(); fireEvent.click(screen.getByText('done'));
    expect(document.activeElement).toBe(screen.getByText('other'));
  });
});

describe('Tabs', () => {
  const ui = (vs: string[], off: string[] = []) => <Tabs aria-label="T" defaultValue="b" items={vs.map((v) => ({ value: v, label: v, disabled: off.includes(v), content: v }))} />;
  it.each([['removed', ['a', 'c'], []], ['disabled', ['a', 'b', 'c'], ['b']]])('the focus of a tab that is %s goes to the tab stop left', (_, vs, off) => {
    const view = render(ui(['a', 'b', 'c']));
    screen.getByRole('tab', { name: 'b' }).focus();
    view.rerender(ui(vs, off));
    const now = document.activeElement as HTMLElement;
    expect([now.getAttribute('role'), now.tabIndex, (now as HTMLButtonElement).disabled, now.isConnected]).toEqual(['tab', 0, false, true]);
  });
  it('nor from outside the shadow root it is in', () => {
    const outside = document.body.appendChild(document.createElement('button')), host = document.body.appendChild(document.createElement('div'));
    const box = host.attachShadow({ mode: 'open' }).appendChild(document.createElement('div'));
    const Take = ({ on }: { on: boolean }) => { useLayoutEffect(() => { if (on) outside.focus(); }, [on]); return null; };
    const at = (vs: string[], on: boolean) => <>{ui(vs)}<Accordion expanded={vs.length < 3 ? [] : ['x']} items={[{ value: 'x', title: 'x', content: <><button>in x</button><Take on={on} /></> }]} /></>;
    const view = render(at(['a', 'b', 'c'], false), { container: box });
    for (const q of ['[aria-selected="true"]', '.sg-accordion__content button']) {
      view.rerender(at(['a', 'b', 'c'], false));
      box.querySelector<HTMLElement>(q)!.focus();
      view.rerender(at(['a', 'c'], true));
      expect(document.activeElement).toBe(outside);
    }
    view.unmount(); host.remove(); outside.remove();
  });
  it('takes no focus that was not its own', () => {
    const view = render(ui(['a', 'b', 'c']));
    view.rerender(ui(['a', 'c']));
    expect(document.activeElement).toBe(document.body);
  });
  it('the underline follows a change of the writing direction, its own or around it', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
      const i = ['a', 'b', 'c'].indexOf(this.textContent ?? ''), rtl = this.closest('[dir]')?.getAttribute('dir') === 'rtl';
      return i < 0 ? 0 : (rtl ? 2 - i : i) * 100;
    });
    const host = document.body.appendChild(document.createElement('div')), box = document.createElement('div');
    host.append(box);
    render(<Tabs aria-label="T" items={['a', 'b', 'c'].map((v) => ({ value: v, label: v }))} />, { container: box });
    const at = () => parseFloat(/translate3d\((.*?)px/.exec(document.querySelector<HTMLElement>('.sg-tabs__indicator')!.style.transform)![1]);
    expect(at()).toBe(0);
    host.dir = 'rtl'; await act(async () => {});
    expect(at()).toBe(200);
    host.dir = 'ltr'; await act(async () => {});
    expect(at()).toBe(0);
    /* a nearer direction holds: nothing is moved */
    box.dir = 'ltr'; await act(async () => {});
    const list = screen.getByRole('tablist'), scroll = vi.fn(); list.scrollTo = scroll as unknown as typeof list.scrollTo;
    vi.spyOn(list, 'scrollWidth', 'get').mockReturnValue(900); vi.spyOn(list, 'clientWidth', 'get').mockReturnValue(200);
    vi.spyOn(screen.getByRole('tab', { name: 'a' }), 'getBoundingClientRect').mockReturnValue(new DOMRect(-300, 0, 100, 30));
    host.dir = 'rtl'; await act(async () => {});
    expect(scroll).not.toHaveBeenCalled();
    host.remove();
  });
});

/* first: one that has been open lets the next open at once */
it('a tooltip waiting to open does not open on another trigger that took the place', () => {
  vi.useFakeTimers();
  try {
    const ui = (k: string) => <Tooltip content="Copy" delay={300}><button key={k}>{k}</button></Tooltip>;
    const view = render(ui('one'));
    fireEvent.pointerEnter(screen.getByText('one'), { pointerType: 'mouse' });
    view.rerender(ui('two'));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText('two').getAttribute('aria-describedby')).toBeNull();
  } finally { vi.useRealTimers(); }
});

describe('Tooltip', () => {
  it.each(['replaced', 'hidden'])('closes when its trigger is %s', (how) => {
    const seen = new Map<Element, Set<() => void>>();
    vi.stubGlobal('ResizeObserver', class {
      constructor(private cb: () => void) {}
      observe(el: Element) { if (!seen.has(el)) seen.set(el, new Set()); seen.get(el)!.add(this.cb); }
      unobserve(el: Element) { seen.get(el)?.delete(this.cb); }
      disconnect() { seen.forEach((s) => s.delete(this.cb)); }
    });
    let shown = true;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return this.isConnected && this.tagName === 'BUTTON' && shown ? new DOMRect(200, 300, 80, 30) : new DOMRect(); });
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, q: string) { return q === ':focus-visible' ? true : matches.call(this, q); });
    const ui = (k: string) => <Tooltip content="Copy"><button key={k}>{k}</button></Tooltip>;
    const view = render(ui('one')), old = screen.getByText('one');
    act(() => old.focus());
    expect(old.getAttribute('aria-describedby')).toBeTruthy();
    if (how === 'replaced') view.rerender(ui('two')); else shown = false;
    act(() => { seen.get(old)!.forEach((f) => f()); });
    expect(screen.getByRole('button', { hidden: true }).getAttribute('aria-describedby')).toBeNull();
  });
});

it('a tooltip closes when its trigger is replaced as its placement changes', () => {
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, q: string) { return q === ':focus-visible' ? true : matches.call(this, q); });
  const ui = (k: string, placement: 'top' | 'bottom') => <Tooltip content="Copy" placement={placement}><button key={k}>{k}</button></Tooltip>;
  const view = render(ui('one', 'top'));
  act(() => screen.getByText('one').focus());
  expect(screen.getByText('one').getAttribute('aria-describedby')).toBeTruthy();
  view.rerender(ui('two', 'bottom'));
  expect(screen.getByText('two').getAttribute('aria-describedby')).toBeNull();
});

it('nor opens on one that takes the place as the focus comes', () => {
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, q: string) { return q === ':focus-visible' ? true : matches.call(this, q); });
  function Swap() { const [k, set] = useState('one'); return <Tooltip content="Copy"><button key={k} onFocus={() => set('two')}>{k}</button></Tooltip>; }
  render(<Swap />);
  act(() => screen.getByText('one').focus());
  expect(screen.getByText('two').getAttribute('aria-describedby')).toBeNull();
});

describe('ScrollArea', () => {
  it.each([
    ['a style written deep in it', (el: HTMLElement) => { el.style.width = '500px'; }],
    ['a transition that has ended', (el: HTMLElement) => { el.dispatchEvent(new Event('transitionend', { bubbles: true })); }],
  ])('is a tab stop once it scrolls after %s', async (_, grow) => {
    let wide = 100;
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(200);
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(() => wide);
    render(<ScrollArea><div><p>deep</p></div></ScrollArea>);
    const area = document.querySelector<HTMLElement>('.sg-scroll')!;
    expect(area.hasAttribute('tabindex')).toBe(false);
    wide = 500; grow(screen.getByText('deep'));
    await waitFor(() => expect(area.tabIndex).toBe(0));
  });
});

describe('Skeleton, Banner and EmptyState', () => {
  it.each([[Infinity, 1], [NaN, 1], [-3, 1], [0, 1], [2.5, 2], [1e9, 1000]])('%d lines draw %i', (lines, n) => {
    render(<Skeleton lines={lines} />);
    const drawn = document.querySelectorAll<HTMLElement>('.sg-skeleton');
    expect(drawn).toHaveLength(n);
    if (n > 1) expect(drawn[n - 1].style.width).toBe('62%');
  });
  it('a 0 is content', () => {
    render(<><Banner title={0} actions={0}>{0}</Banner><EmptyState title="Results" icon={0} description={0} actions={0} /></>);
    for (const c of ['banner__title', 'banner__body', 'banner__actions', 'empty__icon', 'empty__desc', 'empty__actions']) expect(document.querySelector(`.sg-${c}`)?.textContent, c).toBe('0');
  });
});
