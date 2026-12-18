/* NavigationStack hidden in the middle of a swipe back (#602 R-058): a Suspense boundary showing its fallback takes
   the stack's layout effects down (in a concurrent root), and the drag with them. The swipe ends there as cancelled:
   its drag styles are cleared with no slide back, the stack is not left busy, and push, pop, popToRoot and the next
   swipe work once it is shown again. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { NavigationPage, NavigationStack, useNavigation } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const reduce = () => vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }) as MediaQueryList);
const flush = () => act(async () => { await Promise.resolve(); });
const touch = (x: number) => ({ pointerId: 3, button: 0, clientX: x, clientY: 100, pointerType: 'touch', isPrimary: true });

/* a stack `deep` pages above the first, inside a boundary whose other child suspends on demand (a plain update, so
   what is shown is hidden), with the top page drawn 60 px into a swipe back */
async function swiping(deep = 1) {
  reduce();
  let nav!: ReturnType<typeof useNavigation>;
  function Grab() { nav = useNavigation(); return null; }
  const gate = { p: null as Promise<void> | null, wake: () => {} };
  const Gate = () => { if (gate.p) throw gate.p; return null; };
  const depth = vi.fn();
  const ui = () => (
    <Suspense fallback={<p>loading</p>}>
      <NavigationStack onDepthChange={depth}><NavigationPage title="Settings"><Grab /><p>root</p></NavigationPage></NavigationStack>
      <Gate />
    </Suspense>
  );
  const r = render(ui());
  const box = r.container.querySelector('.sg-nav') as HTMLElement;
  const layers = () => Array.from(box.querySelectorAll<HTMLElement>(':scope > .sg-nav__page'));
  for (let i = 1; i <= deep; i++) {
    await act(async () => { nav.push(<NavigationPage title={`Page ${i}`}><p>page {i}</p></NavigationPage>); });
    await waitFor(() => expect([layers().length, box.hasAttribute('data-moving')]).toEqual([i + 1, false]));
  }
  vi.spyOn(box, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 400, top: 0, bottom: 600, width: 400, height: 600, x: 0, y: 0, toJSON() {} } as DOMRect);
  /* what the swipe writes: each page's transform and its shade's opacity */
  const draw = (l: HTMLElement) => [l.style.transform, l.querySelector<HTMLElement>(':scope > .sg-nav__shade')!.style.opacity].join('|');
  const drawn = () => layers().slice(-2).map(draw);
  act(() => {
    fireEvent.pointerDown(box, touch(5));
    fireEvent.pointerMove(window, touch(65));
  });
  expect(box.getAttribute('data-moving')).toBe('drag');
  expect(drawn()).not.toEqual(['|', '|']);
  const hide = () => { gate.p = new Promise<void>((res) => { gate.wake = res; }); r.rerender(ui()); };
  const show = async () => {
    const wake = gate.wake; gate.p = null;
    await act(async () => { wake(); await Promise.resolve(); });
    r.rerender(ui());
    await flush();
    expect(screen.queryByText('loading')).toBeNull();
  };
  return { nav: () => nav, box, layers, draw, drawn, depth, hide, show, unmount: r.unmount };
}

describe('NavigationStack hidden by a Suspense fallback mid-swipe', () => {
  it('ends the swipe: its styles are cleared, nothing slides back, and the stack is still two deep', async () => {
    const s = await swiping();
    const anim = vi.spyOn(Element.prototype, 'animate');
    s.hide();
    expect(screen.getByText('loading')).toBeTruthy();
    expect(s.drawn()).toEqual(['|', '|']);
    await flush();
    expect(anim).not.toHaveBeenCalled();   /* no slide back in a stack nobody sees */
    await s.show();
    expect(s.box.hasAttribute('data-moving')).toBe(false);
    expect(s.layers().length).toBe(2);
    expect(s.depth.mock.calls.map(([d]) => d)).toEqual([1]);   /* cancelled: it did not pop */
  });

  it('the release that comes after the hide does nothing', async () => {
    const s = await swiping();
    s.hide();
    act(() => { fireEvent.pointerMove(window, touch(300)); fireEvent.pointerUp(window, touch(300)); });
    await s.show();
    expect(s.layers().length).toBe(2);
    expect(s.drawn()).toEqual(['|', '|']);
    expect(s.depth.mock.calls.map(([d]) => d)).toEqual([1]);
  });

  it('shown again, pop works', async () => {
    const s = await swiping();
    s.hide();
    await s.show();
    await act(async () => { s.nav().pop(); });
    await waitFor(() => expect(s.layers().length).toBe(1));
    expect(s.depth.mock.calls.at(-1)?.[0]).toBe(0);
  });

  it('shown again, popToRoot works', async () => {
    const s = await swiping(2);
    s.hide();
    await s.show();
    expect(s.layers().length).toBe(3);
    await act(async () => { s.nav().popToRoot(); });
    await waitFor(() => expect(s.layers().length).toBe(1));
    expect(s.depth.mock.calls.at(-1)?.[0]).toBe(0);
  });

  it('shown again, push works, and so does a swipe back', async () => {
    const s = await swiping();
    s.hide();
    await s.show();
    await act(async () => { s.nav().push(<NavigationPage title="Name"><p>name</p></NavigationPage>); });
    await waitFor(() => expect([s.layers().length, s.box.hasAttribute('data-moving')]).toEqual([3, false]));
    act(() => {
      fireEvent.pointerDown(s.box, touch(5));
      fireEvent.pointerMove(window, touch(300));
      fireEvent.pointerUp(window, touch(300));
    });
    await waitFor(() => expect(s.layers().length).toBe(2));
    expect(s.depth.mock.calls.at(-1)?.[0]).toBe(1);
  });

  it('removed mid-swipe: the swipe is cancelled on the pages it drew, with no error, and nothing is reported', async () => {
    const s = await swiping();
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const pages = s.layers();
    s.unmount();
    await flush();
    expect(pages.map(s.draw)).toEqual(['|', '|']);
    expect(err).not.toHaveBeenCalled();
    expect(s.depth.mock.calls.map(([d]) => d)).toEqual([1]);
  });
});
