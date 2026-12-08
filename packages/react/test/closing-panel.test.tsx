/* A modal panel that is closing takes no press and no focus (#369): once its focus has gone back it is inert until it
   has gone, and opened again mid-exit it is not, before its first focus. Whether a press then passes through it is
   checked in the browser, in tests/e2e/v05.mjs (jsdom does not honour inert). */
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Activity, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { ActionSheet, Button, Dialog, Drawer, MediaViewer, Sheet, ThemeProvider, createTheme } from '../src';

/* jsdom lays nothing out: stand in for layout so the focus traps see their stops (as overlay-nesting.test.tsx) */
const hidden = (el: Element) => { for (let e: Element | null = el; e; e = e.parentElement) if ((e as HTMLElement).style?.display === 'none') return true; return !el.isConnected; };
const saved = { op: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent'), rects: Element.prototype.getClientRects };
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return hidden(this) ? null : this.parentElement; } });
  Element.prototype.getClientRects = function (this: Element) { return (hidden(this) ? [] : [new DOMRect(0, 0, 10, 10)]) as unknown as DOMRectList; };
});
afterAll(() => {
  if (saved.op) Object.defineProperty(HTMLElement.prototype, 'offsetParent', saved.op); else delete (HTMLElement.prototype as { offsetParent?: unknown }).offsetParent;
  Element.prototype.getClientRects = saved.rects;
});
/* exits that never finish, so the panel can be looked at while it is still leaving */
const holdAnimations = () => vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise(() => {}), cancel() {}, finish() {}, onfinish: null }) as unknown as Animation);
afterEach(() => { vi.restoreAllMocks(); });

type Case = [name: string, panel: string, make: (open: boolean, close: () => void) => ReactElement];
const cases: Case[] = [
  ['Dialog', '.sg-dialog', (open, close) => <Dialog open={open} onClose={close} title="Delete?" dismissible actions={<Button>OK</Button>} />],
  ['Sheet', '.sg-sheet', (open, close) => <Sheet open={open} onClose={close} title="Edit"><button>save</button></Sheet>],
  ['ActionSheet', '.sg-actionsheet', (open, close) => <ActionSheet open={open} onClose={close} aria-label="share" actions={[{ label: 'copy' }]} />],
  ['Drawer', '.sg-drawer', (open, close) => <Drawer open={open} onClose={close} title="Filters"><button>apply</button></Drawer>],
];

describe('a closing modal panel', () => {
  it.each(cases)('%s: inert while it leaves, after the focus has gone back to the opener; opened again mid-exit, not, and the focus goes in', async (_, sel, make) => {
    function T() {
      const [open, setOpen] = useState(false);
      return <><button onClick={() => setOpen(true)}>opener</button>{make(open, () => setOpen(false))}</>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    const panel = document.querySelector(sel)!;
    await act(async () => {});
    expect(panel.hasAttribute('inert')).toBe(false);
    expect(panel.contains(document.activeElement)).toBe(true);
    holdAnimations();
    await act(async () => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    expect(panel.isConnected).toBe(true);   /* still leaving */
    expect(panel.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(opener);
    /* opened again before it has gone: the same panel, no longer inert, the focus in it */
    await act(async () => { fireEvent.click(opener); });
    expect(document.querySelector(sel)).toBe(panel);
    expect(panel.hasAttribute('inert')).toBe(false);
    expect(panel.contains(document.activeElement)).toBe(true);
  });

  it('opened again mid-exit, it is not inert by the time its contents mounting with it lay out (an autoFocus field, a child focusing in a layout effect)', async () => {
    const seen: (string | null)[] = [];
    function Probe() {
      const r = useRef<HTMLButtonElement>(null);
      useLayoutEffect(() => { seen.push(r.current!.closest('[inert]') ? 'inert' : null); r.current!.focus(); }, []);
      return <button ref={r}>probe</button>;
    }
    function T() {
      const [open, setOpen] = useState(false);
      return <><button onClick={() => setOpen(true)}>opener</button>
        <Drawer open={open} onClose={() => setOpen(false)} title="Filters">{open && <Probe />}<button>apply</button></Drawer></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    holdAnimations();
    await act(async () => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    const panel = document.querySelector('.sg-drawer')!;
    expect(panel.hasAttribute('inert')).toBe(true);
    await act(async () => { fireEvent.click(opener); });
    expect(seen).toEqual([null, null]);   /* the first opening, then the one mid-exit */
    expect(panel.hasAttribute('inert')).toBe(false);
  });

  /* Activity runs insertion effects as it hides and shows, not layout or passive ones: the panel's inert follows where
     it stands, not only what the exit did */
  const flush = () => act(async () => {});
  function Probe({ seen }: { seen: (string | null)[] }) {
    const r = useRef<HTMLButtonElement>(null);
    useLayoutEffect(() => { seen.push(r.current!.closest('[inert]') ? 'inert' : null); }, []);
    return <button ref={r}>probe</button>;
  }
  const view = (mode: 'visible' | 'hidden', open: boolean, seen: (string | null)[] = []) =>
    <Activity mode={mode}><Dialog open={open} onClose={() => {}} title="Back" actions={<Button>x</Button>}>{open && <Probe seen={seen} />}</Dialog></Activity>;
  const holdExit = () => {
    let end = () => {};
    const spy = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => {
      const finished = new Promise<void>((r) => { end = r; });
      return { finished, cancel() {}, finish() {}, playState: 'running', effect: null, addEventListener() {}, removeEventListener() {} } as unknown as Animation;
    });
    return { end: () => end(), spy };
  };

  it('Activity: opened and closed again while hidden, its exit still under way, it is inert when shown', async () => {
    const { rerender } = render(view('visible', true)); await flush();
    const panel = document.querySelector('.sg-dialog')!;
    const h = holdExit();
    rerender(view('visible', false)); await flush();
    expect(panel.hasAttribute('inert')).toBe(true);
    rerender(view('hidden', false)); await flush();
    rerender(view('hidden', true)); await flush();
    rerender(view('hidden', false)); await flush();
    rerender(view('visible', false)); await flush();
    expect(panel.isConnected).toBe(true);   /* the exit still under way */
    expect(panel.hasAttribute('inert')).toBe(true);
    await act(async () => { h.end(); });
  });

  it('Activity: its exit ended while hidden, opened again while hidden: not inert as its contents lay out when shown', async () => {
    const seen: (string | null)[] = [];
    const { rerender } = render(view('visible', true, seen)); await flush();
    const h = holdExit();
    rerender(view('visible', false, seen)); await flush();
    rerender(view('hidden', false, seen)); await flush();
    await act(async () => { h.end(); });
    h.spy.mockRestore();
    seen.length = 0;
    rerender(view('hidden', true, seen)); await flush();
    rerender(view('visible', true, seen)); await flush(); await flush();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((x) => x === null)).toBe(true);
    expect(document.querySelector('.sg-dialog')!.hasAttribute('inert')).toBe(false);
  });

  it('MediaViewer: a drag begun before a close does not close the viewer opened again before it is let go', async () => {
    const items = [{ alt: 'one', width: 800, height: 600, render: () => <div /> }];
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-media__stage') ? 1000 : 0; });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-media__stage') ? 700 : 0; });
    const onClose = vi.fn();
    const ui = (open: boolean) => <ThemeProvider theme={createTheme({ reduceMotion: false })}>
      <button id="thumb">thumb</button><MediaViewer open={open} onClose={onClose} items={items} getOrigin={() => document.getElementById('thumb')} aria-label="photos" /></ThemeProvider>;
    const { rerender } = render(ui(true)); await flush();
    const stage = document.querySelector<HTMLElement>('.sg-media__stage')!;
    const at = (y: number) => ({ pointerId: 7, button: 0, pointerType: 'mouse', clientX: 200, clientY: 200 + y });
    fireEvent.pointerDown(stage, at(0));
    fireEvent.pointerMove(window, at(60)); fireEvent.pointerMove(window, at(200));   /* past the distance that dismisses */
    holdAnimations();
    rerender(ui(false)); await flush();   /* closed by the app, the pointer still down */
    rerender(ui(true)); await flush();    /* opened again before it is let go */
    fireEvent.pointerUp(window, at(220));
    await flush();
    expect(onClose).not.toHaveBeenCalled();
  });
});
