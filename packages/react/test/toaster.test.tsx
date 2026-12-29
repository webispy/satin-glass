import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { StrictMode, useEffect, useState } from 'react';
import { Dialog, Toaster, useToast, ThemeProvider, createTheme, type ToastOptions } from '../src';

/* the toasts the app shows, in order, once mounted; the dismissers back in `out` */
function Show({ list, out }: { list: ToastOptions[]; out?: (() => void)[] }) {
  const toast = useToast();
  useEffect(() => { for (const t of list) { const d = toast(t); out?.push(d); } }, []);
  return null;
}
const pile = () => document.querySelector<HTMLButtonElement>('.sg-toast-pile');
const flush = () => act(async () => { await Promise.resolve(); });
const shown = () => [...document.querySelectorAll('.sg-toast:not([hidden])')].map((e) => e.querySelector('.sg-toast__title')!.textContent);
afterEach(() => vi.useRealTimers());

describe('Toaster', () => {
  it('keeps two empty live regions on the page, and gives the toasts no role of their own', async () => {
    render(<Toaster><Show list={[{ title: 'Saved' }]} /></Toaster>);
    await flush();
    const status = document.querySelector('.sg-portal--toasts [role="status"]')!, alert = document.querySelector('.sg-portal--toasts [role="alert"]')!;
    expect(status.className).toContain('sg-visually-hidden');
    expect(alert.className).toContain('sg-visually-hidden');
    expect(document.querySelector('.sg-toast')!.hasAttribute('role')).toBe(false);
    expect(screen.getByRole('region', { name: 'Notifications' })).toBeTruthy();
  });

  it('says each toast once as it is shown: its words, then its action, in the channel of its tone', async () => {
    vi.useFakeTimers();
    render(<Toaster><Show list={[
      { title: 'Saved', description: 'Seoul · 312 MB', tone: 'success' },
      { title: 'Connection lost', tone: 'danger', action: { label: 'Try again', onClick: () => {} } },
    ]} /></Toaster>);
    await flush();
    const status = document.querySelector('.sg-portal--toasts [role="status"]')!, alert = document.querySelector('.sg-portal--toasts [role="alert"]')!;
    expect(status.textContent).toBe('');
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect([...status.children].map((p) => p.textContent)).toEqual(['Saved. Seoul · 312 MB.']);
    expect([...alert.children].map((p) => p.textContent)).toEqual(['Connection lost. Try again.']);
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(status.textContent).toBe('');
    expect(alert.textContent).toBe('');
  });

  it('a toast with an action and no duration stays; an explicit duration is honoured; a plain one leaves after 4 s', async () => {
    vi.useFakeTimers();
    render(<Toaster><Show list={[
      { title: 'Undo', action: { label: 'Undo', onClick: () => {} } },
      { title: 'Timed', action: { label: 'Undo', onClick: () => {} }, duration: 6000 },
      { title: 'Plain' },
    ]} /></Toaster>);
    await flush();
    await act(async () => { await vi.advanceTimersByTimeAsync(4100); });
    expect(shown()).toEqual(['Undo', 'Timed']);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(shown()).toEqual(['Undo']);
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(shown()).toEqual(['Undo']);
  });

  it('every toast has a dismiss button with the built-in word, described by its title', async () => {
    const ko = createTheme({ locale: 'ko-KR' });
    render(<ThemeProvider theme={ko}><Toaster><Show list={[{ title: '저장했어요' }]} /></Toaster></ThemeProvider>);
    await flush();
    const b = screen.getByRole('button', { name: '닫기' });
    expect(b.getAttribute('aria-describedby')).toBe(document.querySelector('.sg-toast__title')!.id);
    fireEvent.click(b); await flush();
    expect(shown()).toEqual([]);
  });

  it('a new toast always shows: a fourth sends away the oldest timed one, else the oldest that stays goes to the pile', async () => {
    const out: (() => void)[] = [];
    const act1 = { label: 'Undo', onClick: () => {} };
    render(<Toaster><Show out={out} list={[
      { title: 'A', action: act1 }, { title: 'B' }, { title: 'C', duration: Infinity }, { title: 'D', duration: Infinity }, { title: 'E' },
    ]} /></Toaster>);
    await flush();
    /* D sends B away; E finds only toasts that stay, and the oldest, A, goes behind them */
    expect(shown()).toEqual(['C', 'D', 'E']);
    expect(pile()!.textContent).toBe('1 earlier notification');
    /* one that stays is dismissed: the pile gives its newest back, in its own place */
    await act(async () => out[2]()); await flush();
    expect(shown()).toEqual(['A', 'D', 'E']);
    expect(pile()).toBeNull();
  });


  it('the toast the focus is in is not sent away by a newer one', async () => {
    function App() {
      const toast = useToast();
      return <button onClick={() => toast({ title: `T${++n}` })}>more</button>;
    }
    let n = 0;
    render(<Toaster><App /></Toaster>);
    await flush();
    const more = screen.getByRole('button', { name: 'more' });
    fireEvent.click(more); fireEvent.click(more); fireEvent.click(more);
    act(() => (document.querySelector('[data-toast="1"] .sg-toast__close') as HTMLElement).focus());
    fireEvent.click(more); await flush();
    const live = shown;
    expect(live()).toEqual(['T1', 'T3', 'T4']);
  });

  it('a toast in the pile dismissed by the app is gone from it', async () => {
    const out: (() => void)[] = [];
    render(<Toaster><Show out={out} list={[
      { title: 'A', duration: Infinity }, { title: 'B', duration: Infinity }, { title: 'C', duration: Infinity }, { title: 'D', duration: Infinity },
    ]} /></Toaster>);
    await flush();
    expect(shown()).toEqual(['B', 'C', 'D']);
    await act(async () => out[0]()); await flush();
    expect([shown(), pile()]).toEqual([['B', 'C', 'D'], null]);
  });

});

describe('Toaster, announcing and leaving', () => {
  it('each line is read alone (the channels are not atomic), and two in a row each get their own line', async () => {
    vi.useFakeTimers();
    render(<Toaster><Show list={[{ title: 'Saved' }, { title: 'Saved' }]} /></Toaster>);
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    const status = document.querySelector('.sg-portal--toasts [role="status"]')!;
    expect(status.getAttribute('aria-atomic')).toBe('false');
    expect(document.querySelector('.sg-portal--toasts [role="alert"]')!.getAttribute('aria-atomic')).toBe('false');
    expect([...status.children].map((p) => p.textContent)).toEqual(['Saved.', 'Saved.']);
  });

  it('says a toast once under Strict Mode, and nothing once the Toaster has gone', async () => {
    vi.useFakeTimers();
    function Once() { const toast = useToast(); return <button onClick={() => toast({ title: 'Once' })}>once</button>; }
    const { unmount } = render(<StrictMode><Toaster><Once /></Toaster></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'once' }));
    expect(document.querySelectorAll('.sg-toast').length).toBe(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect([...document.querySelectorAll('.sg-portal--toasts [role="status"] p')].map((p) => p.textContent)).toEqual(['Once.']);
    unmount();
    const r2 = render(<Toaster><Show list={[{ title: 'Late' }]} /></Toaster>);
    const box = document.querySelector('.sg-portal--toasts [role="status"]')!;
    r2.unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect(box.textContent).toBe('');
  });

  it('reads a title or description made of elements by what they say: alt text and labels, not hidden parts', async () => {
    vi.useFakeTimers();
    render(<Toaster><Show list={[{ title: <span><small>Saved</small><span aria-hidden="true">✓</span></span>, description: 'Seoul', tone: 'danger' }, { title: <img alt="Upload failed" src="x.png" />, tone: 'danger' }]} /></Toaster>);
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect([...document.querySelectorAll('.sg-portal--toasts [role="alert"] p')].map((p) => p.textContent)).toEqual(['Saved. Seoul.', 'Upload failed.']);
  });

  it('a toast that leaves by itself gives up its place at once: an arrival during its exit sends no other away', async () => {
    function App() {
      const toast = useToast();
      return <>
        <button onClick={() => { toast({ title: 'A' }); toast({ title: 'B' }); toast({ title: 'C', duration: Infinity }); }}>three</button>
        <button onClick={() => toast({ title: 'D' })}>one</button>
      </>;
    }
    /* an exit that does not end until it is told to */
    let finish: () => void = () => {};
    const spy = vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element) {
      return { finished: new Promise<void>((r) => { finish = r; }), cancel() {}, finish() {}, onfinish: null } as unknown as Animation;
    });
    render(<Toaster><App /></Toaster>);
    fireEvent.click(screen.getByRole('button', { name: 'three' })); await flush();
    fireEvent.click(document.querySelector('[data-toast="3"] .sg-toast__close')!);
    fireEvent.click(screen.getByRole('button', { name: 'one' })); await flush();
    /* C still on its way out; A and B kept, D shown */
    const titles = [...document.querySelectorAll('.sg-toast')].map((e) => e.querySelector('.sg-toast__title')!.textContent);
    expect(titles).toEqual(['A', 'B', 'C', 'D']);
    await act(async () => finish()); spy.mockRestore();
  });
});

describe('Toaster, the stack', () => {
  it('one status and one alert region, empty before any toast, the same nodes after one', async () => {
    function App() { const toast = useToast(); return <button onClick={() => toast({ title: 'Hi' })}>go</button>; }
    render(<Toaster><App /></Toaster>);
    const regions = () => [...document.querySelectorAll('.sg-portal--toasts [role="status"], .sg-portal--toasts [role="alert"]')];
    const before = regions();
    expect(before.map((r) => r.getAttribute('role'))).toEqual(['status', 'alert']);
    expect(before.every((r) => r.textContent === '')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'go' })); await flush();
    expect(regions()).toEqual(before);
  });

  it('a burst of six in one go draws only the three that stay; the rest never mount', async () => {
    const seen = new Set<string>();
    const mo = new MutationObserver(() => document.querySelectorAll('.sg-toast__title').forEach((e) => seen.add(e.textContent!)));
    mo.observe(document.body, { childList: true, subtree: true });
    render(<Toaster><Show list={['1', '2', '3', '4', '5', '6'].map((title) => ({ title }))} /></Toaster>);
    await flush(); mo.disconnect();
    expect(shown()).toEqual(['4', '5', '6']);
    expect([...seen].sort()).toEqual(['4', '5', '6']);
  });

  it('a toast dismissed by its button gives its place to the newest of the pile', async () => {
    render(<Toaster><Show list={['A', 'B', 'C', 'D', 'E'].map((title) => ({ title, duration: Infinity }))} /></Toaster>);
    await flush();
    expect(shown()).toEqual(['C', 'D', 'E']);
    fireEvent.click(document.querySelector('.sg-toast:not([hidden]) .sg-toast__close')!); await flush();
    expect(shown()).toEqual(['B', 'D', 'E']);
    expect(pile()!.textContent).toBe('1 earlier notification');
  });


  it('a description of 0 is shown and said, not left bare', async () => {
    vi.useFakeTimers();
    render(<Toaster><Show list={[{ title: 'Unread', description: 0 }]} /></Toaster>);
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect(document.querySelector('.sg-toast__desc')!.textContent).toBe('0');
    expect(document.querySelector('.sg-portal--toasts [role="status"]')!.textContent).toBe('Unread. 0.');
  });
});

describe('Toaster, with a modal open', () => {
  const laid = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')!;
  beforeEach(() => { Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return this.isConnected ? this.parentElement : null; } }); });
  afterEach(() => { Object.defineProperty(HTMLElement.prototype, 'offsetParent', laid); });
  const tab = () => { fireEvent.keyDown(document.activeElement!, { key: 'Tab' }); return document.activeElement; };

  it('Tab goes from its last control to the toast’s buttons and back to its first; the action gives the focus back', async () => {
    const undo = vi.fn();
    render(<Toaster><Show list={[{ title: 'Deleted', action: { label: 'Undo', onClick: undo } }]} /><Dialog open onClose={() => {}} title="Edit"><button>first</button><button>last</button></Dialog></Toaster>);
    await flush();
    const last = screen.getByRole('button', { name: 'last' }), action = screen.getByRole('button', { name: 'Undo' });
    act(() => last.focus());
    expect(tab()).toBe(action);
    expect(tab()).toBe(screen.getByRole('button', { name: 'Dismiss' }));
    const first = tab()!;
    expect(screen.getByRole('dialog').contains(first)).toBe(true);
    expect(first).not.toBe(last);
    act(() => last.focus());
    tab();
    fireEvent.click(action); await flush();
    expect(undo).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(last);
    expect(screen.getByRole('dialog').contains(tab())).toBe(true);
  });
  it('the modal closed with the focus in a toast: the toast, dismissed, gives it back to the modal’s opener', async () => {
    const App = () => {
      const [open, set] = useState(false);
      return <Toaster><Show list={[{ title: 'Deleted', action: { label: 'Undo', onClick: () => {} } }]} /><button onClick={() => set(true)}>Edit</button><Dialog open={open} onClose={() => set(false)} title="Edit it"><button>last</button></Dialog></Toaster>;
    };
    render(<App />);
    await flush();
    const edit = screen.getByRole('button', { name: 'Edit' });
    act(() => edit.focus());
    fireEvent.click(edit); await flush();
    act(() => screen.getByRole('button', { name: 'last' }).focus());
    expect(tab()).toBe(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); await flush();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Undo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' })); await flush();
    expect(document.activeElement).toBe(edit);
  });
  it('…also when closing took out the control the focus had come from', async () => {
    const App = () => {
      const [open, set] = useState(false);
      return <Toaster><Show list={[{ title: 'Deleted', action: { label: 'Undo', onClick: () => {} } }]} /><button onClick={() => set(true)}>Edit</button><Dialog open={open} onClose={() => set(false)} title="Edit it">{open ? <button>last</button> : 'gone'}</Dialog></Toaster>;
    };
    render(<App />);
    await flush();
    const edit = screen.getByRole('button', { name: 'Edit' });
    act(() => edit.focus());
    fireEvent.click(edit); await flush();
    act(() => screen.getByRole('button', { name: 'last' }).focus());
    tab();
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' })); await flush();
    expect(document.activeElement).toBe(edit);
  });
  it('the action is described by the toast’s title, as its dismiss button is', async () => {
    render(<Toaster><Show list={[{ title: 'Deleted', action: { label: 'Undo', onClick: () => {} } }]} /></Toaster>);
    await flush();
    expect(screen.getByRole('button', { name: 'Undo' }).getAttribute('aria-describedby')).toBe(document.querySelector('.sg-toast__title')!.id);
  });
});

describe('Toaster, the pile', () => {
  /* jsdom lays nothing out: an element in the page is taken to have a box */
  const laid = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')!;
  beforeEach(() => { Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return this.isConnected ? this.parentElement : null; } }); });
  afterEach(() => { Object.defineProperty(HTMLElement.prototype, 'offsetParent', laid); });
  const retry = { label: 'Try again', onClick: () => {} };
  const errors = (...titles: string[]): ToastOptions[] => titles.map((title) => ({ title, tone: 'danger', action: retry }));
  /* one toast at each press, so that each is drawn before the next comes */
  function App({ list, dismissers }: { list: ToastOptions[]; dismissers?: (() => void)[] }) {
    const toast = useToast(), [n, setN] = useState(0);
    return <button onClick={() => { const d = toast(list[n]); dismissers?.push(d); setN(n + 1); }}>next</button>;
  }
  const next = async (times = 1) => { for (let i = 0; i < times; i++) { fireEvent.click(screen.getByRole('button', { name: 'next' })); await flush(); await flush(); } };
  const close = async (title: string) => {
    const e = [...document.querySelectorAll('.sg-toast')].find((x) => x.querySelector('.sg-toast__title')!.textContent === title)!;
    fireEvent.click(e.querySelector('.sg-toast__close')!); await flush(); await flush();
  };

  it('counts the older ones and says when they are all errors, in English and Korean', async () => {
    const { unmount } = render(<Toaster><App list={[...errors('A', 'B', 'C', 'D', 'E')]} /></Toaster>);
    await next(3); expect(pile()).toBeNull();
    await next(); expect(pile()!.textContent).toBe('1 earlier error');
    await next(); expect(pile()!.textContent).toBe('2 earlier errors');
    unmount();
    render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Toaster><App list={[{ title: '가', duration: Infinity }, ...errors('나', '다', '라', '마')]} /></Toaster></ThemeProvider>);
    await next(5); expect(pile()!.textContent).toBe('이전 알림 2개');
    fireEvent.click(pile()!); expect(pile()!.textContent).toBe('접기');
  });

  it('opened, shows them in the order they came, and closes again', async () => {
    render(<Toaster><App list={errors('A', 'B', 'C', 'D', 'E')} /></Toaster>);
    await next(5);
    expect(shown()).toEqual(['C', 'D', 'E']);
    expect(pile()!.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(pile()!); await flush();
    expect(shown()).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect([pile()!.getAttribute('aria-expanded'), pile()!.textContent]).toEqual(['true', 'Show less']);
    fireEvent.click(pile()!); await flush();
    expect(shown()).toEqual(['C', 'D', 'E']);
  });

  it('a plain toast shows over three errors, and nothing comes back when it leaves by itself', async () => {
    vi.useFakeTimers();
    render(<Toaster><App list={[...errors('A', 'B', 'C'), { title: 'Saved' }]} /></Toaster>);
    await next(4);
    expect(shown()).toEqual(['B', 'C', 'Saved']);
    await act(async () => { await vi.advanceTimersByTimeAsync(4100); });
    expect(shown()).toEqual(['B', 'C']);
    expect(pile()!.textContent).toBe('1 earlier error');
    await close('B');
    expect([shown(), pile()]).toEqual([['A', 'C'], null]);
  });

  it('its action works from the opened pile, and the pile closes once it is empty', async () => {
    const onClick = vi.fn();
    render(<Toaster><App list={[{ title: 'A', tone: 'danger', action: { label: 'Retry A', onClick } }, ...errors('B', 'C', 'D', 'E')]} /></Toaster>);
    await next(5);
    fireEvent.click(pile()!); await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Retry A' })); await flush(); await flush();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(shown()).toEqual(['B', 'C', 'D', 'E']);
    await close('B');
    expect([shown(), pile()]).toEqual([['C', 'D', 'E'], null]);
    await next(0);
    expect(document.querySelector('.sg-toaster')!.hasAttribute('data-open')).toBe(false);
  });

  it('keeps the focus: from a toast of the opened pile to the pile’s button, then to where it came from', async () => {
    render(<Toaster><App list={errors('A', 'B', 'C', 'D', 'E')} /></Toaster>);
    await next(5);
    const from = screen.getByRole('button', { name: 'next' });
    from.focus();
    act(() => pile()!.focus());
    fireEvent.click(pile()!); await flush();
    const first = () => document.querySelector<HTMLElement>('.sg-toast .sg-toast__close')!;
    act(() => first().focus()); await close('A');
    expect(document.activeElement).toBe(pile());
    act(() => first().focus()); await close('B');
    expect(pile()).toBeNull();
    expect(document.activeElement).toBe(from);
  });

  it('the toast that holds the focus is not put in the pile', async () => {
    render(<Toaster><App list={errors('A', 'B', 'C', 'D')} /></Toaster>);
    await next(3);
    act(() => document.querySelector<HTMLElement>('.sg-toast__close')!.focus());
    await next();
    expect(shown()).toEqual(['A', 'C', 'D']);
  });

  it('says each once: also those of a burst that go straight to the pile, and not again when shown', async () => {
    vi.useFakeTimers();
    render(<Toaster><Show list={errors('A', 'B', 'C', 'D')} /></Toaster>);
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    const said = () => [...document.querySelectorAll('.sg-portal--toasts [role="alert"] p')].map((p) => p.textContent!.split('.')[0]);
    expect(shown()).toEqual(['B', 'C', 'D']);
    expect(said()).toEqual(['A', 'B', 'C', 'D']);
    fireEvent.click(pile()!); await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    fireEvent.click(pile()!); await close('B'); await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect(shown()).toEqual(['A', 'C', 'D']);
    expect(said()).toEqual(['A', 'B', 'C', 'D'].filter((x) => said().includes(x)));
  });

  /* exits held until told, as in a browser (jsdom has no animations: they end at once) */
  const held = () => {
    const ends: (() => void)[] = [], real = Element.prototype.animate;
    Element.prototype.animate = function () { let end!: () => void; const finished = new Promise<void>((r) => { end = r; }); ends.push(end); return { finished, cancel() {}, onfinish: null, effect: null } as unknown as Animation; };
    return { end: async () => { for (const e of ends.splice(0)) e(); await flush(); await flush(); }, restore: () => { Element.prototype.animate = real; } };
  };
  const live = () => [...document.querySelectorAll<HTMLElement>('.sg-toast:not([hidden])')].filter((e) => !e.inert).map((e) => e.querySelector('.sg-toast__title')!.textContent);

  it('with the pile open, one a new toast displaces stays in the column, to be used', async () => {
    const h = held();
    try {
      render(<Toaster><App list={errors('A', 'B', 'C', 'D', 'E')} /></Toaster>);
      await next(4); await h.end();
      fireEvent.click(pile()!); await flush();
      await next(); await h.end();
      expect(live()).toEqual(['A', 'B', 'C', 'D', 'E']);
    } finally { h.restore(); }
  });

  it('one dismissed while another is on its way to the pile calls that one back', async () => {
    const h = held();
    try {
      render(<Toaster><App list={errors('A', 'B', 'C', 'D')} /></Toaster>);
      await next(3); await h.end(); await next();   /* A is leaving for the pile */
      expect(live()).toEqual(['B', 'C', 'D']);
      await close('B'); await h.end();
      expect([live(), pile()]).toEqual([['A', 'C', 'D'], null]);
    } finally { h.restore(); }
  });

  it('counts one on its way to the pile at once, and opened meanwhile, has it back', async () => {
    const h = held();
    try {
      render(<Toaster><App list={errors('A', 'B', 'C', 'D')} /></Toaster>);
      await next(3); await h.end(); await next();   /* A is leaving for the pile */
      expect(pile()!.textContent).toBe('1 earlier error');
      fireEvent.click(pile()!); await flush();
      expect(live()).toEqual(['A', 'B', 'C', 'D']);
      await h.end();   /* the exit it did not finish has no say any more */
      expect([live(), document.querySelectorAll('[data-leaving]').length]).toEqual([['A', 'B', 'C', 'D'], 0]);
    } finally { h.restore(); }
  });

  it('one dismissed from the opened pile is gone though the pile is closed over it as it leaves', async () => {
    const h = held();
    try {
      render(<Toaster><App list={errors('A', 'B', 'C', 'D', 'E')} /></Toaster>);
      await next(5); await h.end();
      fireEvent.click(pile()!); await flush(); await h.end();
      await close('A');
      fireEvent.click(pile()!); await flush(); await h.end();
      expect(pile()!.textContent).toBe('1 earlier error');
      expect(screen.queryByText('A')).toBeNull();
    } finally { h.restore(); }
  });

  it('one called back in the same go as its exit ends is not taken away', async () => {
    const ends: (() => void)[] = [], h = held(), real = Element.prototype.animate;
    /* the end of an exit, told to the toaster at once */
    Element.prototype.animate = function () { return { finished: { then: (f: () => void) => { ends.push(f); } }, cancel() {}, onfinish: null, effect: null } as unknown as Animation; };
    try {
      const dismissers: (() => void)[] = [];
      render(<Toaster><App list={errors('A', 'B', 'C', 'D')} dismissers={dismissers} /></Toaster>);
      await next(3); ends.splice(0); await next();   /* A is leaving for the pile */
      const over = ends.splice(0);
      act(() => { dismissers[1](); for (const f of over) f(); });
      expect(live()).toEqual(['A', 'C', 'D']);
    } finally { Element.prototype.animate = real; h.restore(); }
  });

  it('the second press of a double click closes no other toast; the keyboard’s next press does', async () => {
    render(<Toaster><App list={errors('A', 'B', 'C', 'D')} /></Toaster>);
    await next(4);
    const x = (i: number) => document.querySelectorAll('.sg-toast:not([hidden]) .sg-toast__close')[i];
    fireEvent.click(x(1), { detail: 1 }); await flush(); await flush();
    fireEvent.click(x(1), { detail: 2 }); await flush(); await flush();
    expect(shown()).toEqual(['A', 'B', 'D']);
    fireEvent.click(x(1), { detail: 0 }); await flush(); await flush();
    expect(shown()).toEqual(['A', 'D']);
    fireEvent.click(x(1), { detail: 1, clientY: 60 }); await flush(); await flush();   /* pressed elsewhere: meant */
    expect(shown()).toEqual(['A']);
  });

  it('shows a second edge only for two or more, and none once opened', async () => {
    render(<Toaster><App list={errors('A', 'B', 'C', 'D', 'E')} /></Toaster>);
    const edge = () => !!pile()!.querySelector('.sg-toast-pile__next');
    await next(4); expect(edge()).toBe(false);
    await next(); expect(edge()).toBe(true);
    fireEvent.click(pile()!); await flush(); expect(edge()).toBe(false);
  });

  it('a swipe under way when its toast is sent to the pile is over, also when the toast is called back', async () => {
    const h = held();
    try {
      render(<Toaster><App list={errors('A', 'B', 'C', 'D')} /></Toaster>);
      await next(3); await h.end();
      const a = screen.getByText('A').closest<HTMLElement>('.sg-toast')!;
      const at = (type: string, y: number, on: Element | Window = window) => fireEvent(on, Object.assign(new MouseEvent(type, { bubbles: true, clientX: 50, clientY: y }), { pointerId: 1, pointerType: 'touch' }));
      at('pointerdown', 100, a); at('pointermove', 90);
      expect(a.style.transform).toBe('translateY(-10px)');
      await next(); await close('B'); await h.end();   /* A left for the pile, and is back before it got there */
      expect([live(), a.style.transform]).toEqual([['A', 'C', 'D'], '']);
      at('pointermove', 40); at('pointerup', 40); await flush();
      expect([live(), a.style.transform]).toEqual([['A', 'C', 'D'], '']);
    } finally { h.restore(); }
  });

  it('an action that shows a toast is done with, though the new one sent its toast to the pile', async () => {
    function Retry() {
      const toast = useToast();
      return <button onClick={() => { for (const title of ['A', 'B', 'C']) toast({ title, tone: 'danger', action: { label: `Retry ${title}`, onClick: () => { toast({ title: 'Trying', duration: Infinity }); } } }); }}>start</button>;
    }
    const h = held();
    try {
      render(<Toaster><Retry /></Toaster>);
      fireEvent.click(screen.getByRole('button', { name: 'start' })); await flush(); await h.end();
      fireEvent.click(screen.getByRole('button', { name: 'Retry A' })); await flush(); await h.end();   /* the focus is not in it, as in Safari */
      expect([live(), pile()]).toEqual([['B', 'C', 'Trying'], null]);
      expect(screen.queryByText('A')).toBeNull();
    } finally { h.restore(); }
  });

  it('a press on the pile’s button does not stop the clock of the others', async () => {
    vi.useFakeTimers();
    render(<Toaster><App list={[...errors('A', 'B', 'C'), { title: 'Saved' }]} /></Toaster>);
    await next(4);
    const real = pile()!.matches.bind(pile()!);
    pile()!.matches = (q: string) => (q === ':focus-visible' ? false : real(q));
    act(() => pile()!.focus());
    await act(async () => { await vi.advanceTimersByTimeAsync(4100); });
    expect(shown()).toEqual(['B', 'C']);
  });
});
