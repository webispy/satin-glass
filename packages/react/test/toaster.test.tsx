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
const flush = () => act(async () => { await Promise.resolve(); });
const shown = () => [...document.querySelectorAll('.sg-toast')].map((e) => e.querySelector('.sg-toast__title')!.textContent);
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

  it('a fourth sends away the oldest that would leave anyway; toasts that stay are not pushed out, and arrivals wait', async () => {
    const out: (() => void)[] = [];
    const act1 = { label: 'Undo', onClick: () => {} };
    render(<Toaster><Show out={out} list={[
      { title: 'A', action: act1 }, { title: 'B' }, { title: 'C', duration: Infinity }, { title: 'D', duration: Infinity }, { title: 'E' },
    ]} /></Toaster>);
    await flush();
    /* D sends B away (A and C stay until dismissed); E waits, as every one shown stays */
    const live = shown;
    expect(live()).toEqual(['A', 'C', 'D']);
    /* dismissing a shown toast gives its place to the first waiting */
    await act(async () => out[0]()); await flush();
    expect(live()).toEqual(['C', 'D', 'E']);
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

  it('a waiting toast dismissed by the app never shows', async () => {
    const out: (() => void)[] = [];
    render(<Toaster><Show out={out} list={[
      { title: 'A', duration: Infinity }, { title: 'B', duration: Infinity }, { title: 'C', duration: Infinity }, { title: 'D' },
    ]} /></Toaster>);
    await flush();
    expect(shown()).toEqual(['A', 'B', 'C']);
    await act(async () => out[3]()); await act(async () => out[0]()); await flush();
    expect(shown()).not.toContain('D');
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

  it('a waiting toast takes the place of one dismissed by its button once that one has gone', async () => {
    render(<Toaster><Show list={[{ title: 'A', duration: Infinity }, { title: 'B', duration: Infinity }, { title: 'C', duration: Infinity }, { title: 'D' }]} /></Toaster>);
    await flush();
    expect(shown()).toEqual(['A', 'B', 'C']);
    fireEvent.click(document.querySelector('[data-toast="2"] .sg-toast__close')!); await flush();
    expect(shown()).toEqual(['A', 'C', 'D']);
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
