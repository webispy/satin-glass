/* #733: the overlays' items of the second whole-library review. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { StrictMode, useState, type ReactNode } from 'react';
import { ActionSheet, createTheme, Dialog, Drawer, HoverCard, Menu, MenuItem, Portal, Select, Sheet, ThemeProvider, Toaster, useToast, type ToastOptions } from '../src';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.removeAttribute('style'); });
const noop = () => {};
const key = (k: string) => fireEvent.keyDown(document.activeElement!, { key: k });

describe('Menu', () => {
  function M({ items }: { items: ReactNode }) { const [a, set] = useState<HTMLElement | null>(null); return <><button ref={set}>open</button><Menu open={!!a} onClose={noop} anchor={a} aria-label="m">{items}</Menu></>; }
  const at = () => document.activeElement?.textContent;
  it('opens on the first item that shows, and the arrows pass one that does not (R-354)', () => {
    render(<M items={<><MenuItem style={{ visibility: 'hidden' }}>one</MenuItem><MenuItem>two</MenuItem><MenuItem style={{ visibility: 'hidden' }}>three</MenuItem><MenuItem>four</MenuItem></>} />);
    expect(at()).toBe('two');
    key('ArrowDown'); expect(at()).toBe('four');
    key('ArrowDown'); expect(at()).toBe('two');
    key('ArrowUp'); expect(at()).toBe('four');
    key('Home'); expect(at()).toBe('two');
  });
  it('passes one hidden by what is around it, or disabled by a fieldset, though it is among the items', () => {
    render(<M items={<><fieldset disabled><MenuItem>one</MenuItem></fieldset><div hidden><MenuItem>two</MenuItem></div><MenuItem>three</MenuItem><MenuItem>four</MenuItem></>} />);
    expect(at()).toBe('three');
    key('ArrowUp'); expect(at()).toBe('four');
    key('Home'); expect(at()).toBe('three');
  });
  it('goes on from an item disabled while it has the focus (R-426)', () => {
    const items = (off: string) => <>{['1', '2', '3', '4'].map((x) => <MenuItem key={x} disabled={x === off}>{x}</MenuItem>)}</>;
    const { rerender } = render(<M items={items('')} />);
    expect(at()).toBe('1');
    rerender(<M items={items('1')} />);
    key('ArrowUp'); expect(at()).toBe('4');
    key('ArrowUp'); expect(at()).toBe('3');
    rerender(<M items={items('3')} />);
    key('ArrowDown'); expect(at()).toBe('4');
    key('ArrowUp'); expect(at()).toBe('2');
  });
  it('typed letters go on from there too (R-426)', () => {
    const items = (off: boolean) => <><MenuItem>Apple</MenuItem><MenuItem disabled={off}>Banana</MenuItem><MenuItem>Apricot</MenuItem></>;
    const { rerender } = render(<M items={items(false)} />);
    key('b'); expect(at()).toBe('Banana');
    rerender(<M items={items(true)} />);
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 1000);
    key('a'); expect(at()).toBe('Apricot');
  });
});

it('a title of 0 is a title: Drawer, Sheet and ActionSheet show it and are named by it (R-427)', () => {
  for (const ui of [<Drawer open onClose={noop} title={0}>x</Drawer>, <Sheet open onClose={noop} title={0}>x</Sheet>, <ActionSheet open onClose={noop} title={0} actions={[]} />]) {
    const { unmount } = render(ui);
    expect(screen.getByRole('dialog', { name: '0' })).toBeTruthy();
    unmount(); document.body.replaceChildren();
  }
});

describe('the words a theme of another language falls back to English for are marked so (R-374)', () => {
  const ja = (children: ReactNode, messages?: object) => <ThemeProvider theme={createTheme({ locale: 'ja-JP', messages: messages as never })}>{children}</ThemeProvider>;
  it('a Drawer\'s close button and an ActionSheet\'s Cancel; not the app\'s own words', () => {
    const a = render(ja(<Drawer open onClose={noop} title="題" labels={{}}>x</Drawer>));
    expect(screen.getByRole('button', { name: 'Close' }).lang).toBe('en-US');
    a.unmount();
    const b = render(ja(<ActionSheet open onClose={noop} title="題" actions={[]} />));
    expect(screen.getByRole('button', { name: 'Cancel' }).lang).toBe('en-US');
    b.unmount();
    render(ja(<ActionSheet open onClose={noop} title="題" actions={[]} labels={{ cancel: '閉じる' }} />));
    expect(screen.getByRole('button', { name: '閉じる' }).lang).toBe('');
  });
  it('the toaster\'s name and a toast\'s dismiss button, and the toast keeps its own language', () => {
    let toast = (_: ToastOptions) => {};
    const T = () => { toast = useToast(); return null; };
    render(ja(<Toaster><T /></Toaster>));
    act(() => toast({ title: 'こんにちは' }));
    const region = screen.getByRole('region', { name: 'Notifications' });
    expect(region.closest('[lang]')!.getAttribute('lang')).toBe('ja-JP');
    expect(within(region).getByRole('button').lang).toBe('en-US');
  });
  it('the toaster keeps the name the app points at', () => {
    render(ja(<><h2 id="alerts">Alerts</h2><Toaster aria-labelledby="alerts" /></>));
    expect(screen.getByRole('region', { name: 'Alerts' })).toBeTruthy();
  });
  it('nothing is marked where the words are the theme\'s', () => {
    render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Drawer open onClose={noop} title="x">x</Drawer></ThemeProvider>);
    expect(screen.getByRole('button', { name: '닫기' }).hasAttribute('lang')).toBe(false);
  });
});

describe('Drawer: the side follows the direction it is written in (R-373)', () => {
  const wrap = () => document.querySelector<HTMLElement>('.sg-drawer-wrap')!;
  const dir = (e: Element) => e.closest('[dir]')?.getAttribute('dir') ?? null;
  it('its own dir is its place\'s too', () => { render(<Drawer open onClose={noop} dir="rtl" title="x">x</Drawer>); expect(dir(wrap())).toBe('rtl'); });
  it('a Portal\'s own dir comes before the provider\'s', () => {
    render(<ThemeProvider dir="ltr"><Portal dir="rtl" data-testid="p">x</Portal></ThemeProvider>);
    expect(screen.getByTestId('p').getAttribute('dir')).toBe('rtl');
  });
  it('a provider\'s dir goes into its portals; "auto" and none do not', () => {
    const at = (d?: string) => { const { unmount } = render(<ThemeProvider dir={d}><Drawer open onClose={noop} title="x">x</Drawer></ThemeProvider>); const r = dir(wrap()); unmount(); return r; };
    expect([at('rtl'), at('ltr'), at('auto'), at()]).toEqual(['rtl', 'ltr', null, null]);
    const { unmount } = render(<ThemeProvider dir="rtl"><ThemeProvider><Drawer open onClose={noop} title="x">x</Drawer></ThemeProvider></ThemeProvider>);
    expect(dir(wrap())).toBe('rtl'); unmount();
  });
});

it('Toaster moved to the other edge: a toast already shown is swiped towards the new one (R-307)', async () => {
  let toast = (_: ToastOptions) => {};
  const T = () => { toast = useToast(); return null; };
  const { rerender } = render(<Toaster position="top"><T /></Toaster>);
  act(() => toast({ title: 'Hi', duration: Infinity }));
  rerender(<Toaster position="bottom"><T /></Toaster>);
  const e = document.querySelector<HTMLElement>('.sg-toast')!, ev = (y: number) => ({ pointerId: 1, button: 0, isPrimary: true, clientX: 10, clientY: y });
  fireEvent.pointerDown(e, ev(100));
  fireEvent.pointerMove(window, ev(110)); fireEvent.pointerMove(window, ev(160));
  expect(e.style.transform).toMatch(/translateY\((5\d|60)px\)/);   /* with the hand, not held back */
  fireEvent.pointerUp(window, ev(160));
  expect(e.inert).toBe(true);
});

describe('HoverCard', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  const enter = (e: Element) => { fireEvent.pointerEnter(e, { pointerType: 'mouse' }); act(() => { vi.advanceTimersByTime(2000); }); };
  it('Escape over the card, the pointer gone from its trigger: the next hover opens it; over the trigger, only the one after it has left (R-352)', () => {
    render(<HoverCard content="card" delay={10}><button>t</button></HoverCard>);
    const t = screen.getByText('t'), card = () => document.querySelector('.sg-hovercard'), open = () => t.getAttribute('aria-expanded') === 'true';
    enter(t); expect(open()).toBe(true);
    fireEvent.pointerLeave(t, { pointerType: 'mouse' });
    fireEvent.keyDown(document.body, { key: 'Escape' }); act(() => { vi.advanceTimersByTime(2000); });
    expect(open()).toBe(false);
    enter(t); expect(open()).toBe(true); expect(card()).toBeTruthy();
    /* the pointer still on the trigger */
    fireEvent.keyDown(document.body, { key: 'Escape' }); act(() => { vi.advanceTimersByTime(2000); });
    enter(t); expect(open()).toBe(false);
    fireEvent.pointerLeave(t, { pointerType: 'mouse' }); enter(t); expect(open()).toBe(true);
  });
  it('a trigger in a shadow root: the card is given its words as a name (R-355)', () => {
    vi.useRealTimers();
    const host = document.body.appendChild(document.createElement('div')), root = host.attachShadow({ mode: 'open' }), at = root.appendChild(document.createElement('div'));
    const r = render(<HoverCard content="card" defaultOpen><button> Details </button></HoverCard>, { container: at });
    expect(document.querySelector('.sg-hovercard')!.getAttribute('aria-label')).toBe('Details');
    r.unmount();
    const label = root.appendChild(document.createElement('span')); label.id = 'lab'; label.textContent = 'By reference';
    const at2 = root.appendChild(document.createElement('div')), q = render(<HoverCard content="card" defaultOpen><button aria-labelledby="lab" /></HoverCard>, { container: at2 });
    expect(document.querySelector('.sg-hovercard')!.getAttribute('aria-label')).toBe('By reference');
    expect(document.querySelector('.sg-hovercard')!.hasAttribute('aria-labelledby')).toBe(false);   /* that id is of another tree here */
    q.unmount();
    const at3 = root.appendChild(document.createElement('div')), u = render(<HoverCard content="card" defaultOpen><button title="By title"><span aria-hidden="true">i</span></button></HoverCard>, { container: at3 });
    expect(document.querySelector('.sg-hovercard')!.getAttribute('aria-label')).toBe('By title');
    u.unmount();
    const at4 = root.appendChild(document.createElement('div')), v = render(<HoverCard content="card" defaultOpen><button /></HoverCard>, { container: at4 });
    expect(['aria-label', 'aria-labelledby'].some((k) => document.querySelector('.sg-hovercard')!.hasAttribute(k))).toBe(false);
    v.unmount(); host.remove();
    render(<HoverCard content="card" defaultOpen><button>Plain</button></HoverCard>);
    expect(document.querySelector('.sg-hovercard')!.hasAttribute('aria-label')).toBe(false);
  });
});

it('Dialog: the control that took the focus is the one shown, where the marked one could not (R-351)', async () => {
  const boxes = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return this.id === 'far' ? new DOMRect(0, 900, 80, 30) : new DOMRect(0, 0, 300, 200); });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);
  vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
  render(<Dialog open onClose={noop} title="t"><button data-autofocus="" disabled>no</button><button id="far">yes</button></Dialog>);
  expect(document.activeElement!.id).toBe('far');
  await act(async () => {});
  expect(document.querySelector('.sg-dialog__scroll')!.scrollTop).toBeGreaterThan(0);
  boxes.mockRestore();
});

it('Dialog: a marked control that sends the focus back to the field that had it keeps it there (#759)', async () => {
  vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockReturnValue(document.body);
  render(<Dialog open onClose={noop} title="t"><button>before</button><input autoFocus aria-label="field" /><button data-autofocus="" onFocus={() => screen.getByLabelText('field').focus()}>mark</button></Dialog>);
  await act(async () => {});
  expect(document.activeElement).toBe(screen.getByLabelText('field'));
});

it('a page\'s one-axis overflow is as it was once a modal has closed (R-304)', () => {
  const b = document.body;
  for (const [k, v, p] of [['overflow-x', 'hidden', ''], ['overflow-y', 'scroll', 'important']] as const) {
    b.removeAttribute('style'); b.style.setProperty(k, v, p);
    const { unmount } = render(<Dialog open onClose={noop} title="t">x</Dialog>);
    expect(b.style.overflow).toBe('hidden');
    unmount();
    expect([b.style.getPropertyValue(k), b.style.getPropertyPriority(k), b.style.getPropertyValue(k === 'overflow-x' ? 'overflow-y' : 'overflow-x')]).toEqual([v, p, '']);
  }
});

it('Menu: an item whose focus handler sends the focus on keeps it there, on opening and on the arrows (#759)', async () => {
  const to = () => document.querySelector<HTMLElement>('[data-to]')!.focus();
  const menu = (first: boolean) => <Menu open onClose={() => {}} anchor={new DOMRect(0, 0, 10, 10)}><MenuItem onFocus={first ? to : undefined}>one</MenuItem><MenuItem onFocus={first ? undefined : to}>two</MenuItem><MenuItem>three</MenuItem><MenuItem data-to="">four</MenuItem></Menu>;
  const r = render(menu(true)); await act(async () => {});
  expect(document.activeElement!.hasAttribute('data-to')).toBe(true);
  r.unmount();
  render(menu(false)); await act(async () => {});
  expect(document.activeElement!.textContent).toContain('one');
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
  expect(document.activeElement!.hasAttribute('data-to')).toBe(true);
});

it('another library\'s panel over a Dialog stays exposed and keeps the focus while a Select in the dialog opens and closes (#768)', async () => {
  const hidden = (e: Element) => e.closest('[aria-hidden="true"]') !== null, tick = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  const dialogs = (second: boolean) => <StrictMode><p>page</p><Dialog open onClose={noop} title="Trip"><Select label="Sort" defaultValue="a" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} /></Dialog><Dialog open={second} onClose={noop} title="Sure?">x</Dialog></StrictMode>;
  const { container, rerender } = render(dialogs(false)); await tick();
  const picker = document.body.appendChild(document.createElement('div')); picker.innerHTML = '<input>';
  try {
    const field = screen.getByLabelText('Sort');
    fireEvent.click(field); await tick(); expect(screen.getByRole('listbox')).toBeTruthy();
    expect([hidden(picker), hidden(container)]).toEqual([false, true]);
    picker.querySelector('input')!.focus(); await tick(); expect(document.activeElement).toBe(picker.firstChild);
    fireEvent.pointerDown(document.body); await act(async () => { await new Promise((r) => setTimeout(r, 700)); });
    expect(screen.queryByRole('listbox')).toBeNull(); expect(hidden(picker)).toBe(false); expect(document.activeElement).toBe(picker.firstChild);
    rerender(dialogs(true)); await tick(); expect(hidden(picker)).toBe(true);
    rerender(dialogs(false)); await tick(); await act(async () => { await new Promise((r) => setTimeout(r, 700)); });
    expect(hidden(picker)).toBe(false);
  } finally { picker.remove(); }
});
