/* A Sheet or Drawer swiped away whose app keeps it open (a confirmation first, say) goes back to rest, the scrim with
   it (#602 R-034); one the app closes goes on from where it was let go. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Suspense, useState } from 'react';
import { Drawer, Sheet } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const at = (x: number, y: number) => ({ pointerId: 1, button: 0, pointerType: 'touch', clientX: x, clientY: y });
const swipe = (el: Element, dx: number, dy: number) => {
  fireEvent.pointerDown(el, at(100, 100));
  for (let k = 1; k <= 10; k++) fireEvent.pointerMove(window, at(100 + (dx * k) / 10, 100 + (dy * k) / 10));
  fireEvent.pointerUp(window, at(100 + dx, 100 + dy));
};
const panel = () => screen.getByRole('dialog');
const scrim = () => document.querySelector<HTMLElement>('.sg-scrim')!;
const cases = [
  ['Sheet', (open: boolean, onClose: () => void) => <Sheet open={open} onClose={onClose} title="t">x</Sheet>, () => swipe(panel().querySelector('[data-sg-drag]')!, 0, 400)],
  ['Drawer', (open: boolean, onClose: () => void) => <Drawer open={open} onClose={onClose} title="t">x</Drawer>, () => swipe(panel(), 400, 0)],
] as const;

describe.each(cases)('a %s swiped away', (_, view, go) => {
  it('that the app keeps open is back at rest, as often as it is asked', () => {
    const close = vi.fn();
    render(view(true, close));
    for (let k = 1; k <= 2; k++) {
      go();
      expect(close).toHaveBeenCalledTimes(k);
      expect([panel().style.transform, scrim().style.opacity]).toEqual(['', '']);
    }
  });
  it('that the app closes at once is not taken back first', () => {
    const seen: string[] = [];
    const App = () => { const [open, set] = useState(true); return view(open, () => { seen.push(panel().style.transform); set(false); }); };
    render(<App />);
    const anim = vi.spyOn(panel(), 'animate');
    go();
    expect(seen.length).toBe(1);
    expect(seen[0]).not.toBe('');
    expect(anim.mock.calls.some(([f]) => (f as Keyframe[]).at(-1)?.transform === 'none')).toBe(false);
  });
  it('whose app hides it as it answers is shown again at rest, with no motion left over', async () => {
    const never = new Promise<void>(() => {});
    let resume = () => {};
    const Wait = ({ on }: { on: Promise<void> | null }) => { if (on) throw on; return null; };
    const App = () => { const [on, set] = useState<Promise<void> | null>(null); resume = () => set(null); return <Suspense fallback={null}>{view(true, () => set(never))}<Wait on={on} /></Suspense>; };
    render(<App />);
    const p = panel(), anim = vi.spyOn(p, 'animate');
    go();
    await act(async () => { resume(); });
    expect(panel().style.transform).toBe('');
    expect(anim).not.toHaveBeenCalled();
  });
  it('whose app throws is back at rest too', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {}), on = (e: ErrorEvent) => e.preventDefault();
    window.addEventListener('error', on);
    render(view(true, () => { throw new Error('no'); }));
    try { act(() => { go(); }); } catch { /* the app's own */ }
    expect(panel().style.transform).toBe('');
    window.removeEventListener('error', on); quiet.mockRestore();
  });
});

/* centred (adaptive, 900 px or wider), a Sheet is a dialog and does not drag (#611 R-136) */
describe('a Sheet on a wide screen', () => {
  const view = (adaptive: boolean, close: () => void) => <Sheet open onClose={close} adaptive={adaptive} title="t">x</Sheet>;
  const handle = () => panel().querySelector('[data-sg-drag]')!;
  const wide = () => vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: media === '(min-width: 900px)', addEventListener: () => {}, removeEventListener: () => {} }));
  afterEach(() => { vi.unstubAllGlobals(); });
  it('does not drag when adaptive, and does when it is not', () => {
    wide();
    const close = vi.fn(), { rerender } = render(view(true, close));
    swipe(handle(), 0, 400);
    expect([close.mock.calls.length, panel().style.transform]).toEqual([0, '']);
    rerender(view(false, close));
    swipe(handle(), 0, 400);
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('that becomes adaptive mid-drag goes back to rest, and the release closes nothing', () => {
    wide();
    const close = vi.fn(), { rerender } = render(view(false, close));
    fireEvent.pointerDown(handle(), at(100, 100));
    fireEvent.pointerMove(window, at(100, 300));
    expect(panel().style.transform).not.toBe('');
    rerender(view(true, close));
    fireEvent.pointerUp(window, at(100, 500));
    expect([close.mock.calls.length, panel().style.transform, scrim().style.opacity]).toEqual([0, '', '']);
  });
});
