/* A double click or a double tap on what opens a panel leaves it open (#806 R-478): its second press is not one on the
   scrim, or outside the panel, that has just come under it. The rule: a press in the same place as the press after which
   the panel opened, soon after it, does not dismiss it. Any other does, at once: each case has its like that does not. */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { useRef, useState, type ReactNode } from 'react';
import { nextPress, pressBefore, samePlace } from '@satin-glass/core';
import { ActionSheet, Button, ContextMenu, Dialog, Drawer, Menu, MenuItem, Popover, Sheet, type CloseReason } from '../src';

/* jsdom cannot dispatch a trusted event, and only a person's presses count: while `trust.on`, the presses a test makes
   stand for a person's, in the record and where a panel asks about them; the rest of the core is real. That the browser
   records them itself is checked in e2e `interact` */
const trust = vi.hoisted(() => ({ on: true }));
const trusted = <E extends MouseEvent>(e: E) => ({ isTrusted: true, timeStamp: e.timeStamp, clientX: e.clientX, clientY: e.clientY, button: e.button, pointerType: (e as unknown as PointerEvent).pointerType });
vi.mock('@satin-glass/core', async (importOriginal) => {
  const m = await importOriginal<typeof import('@satin-glass/core')>();
  return { ...m, samePlace: (e: MouseEvent, ...at: [number]) => m.samePlace(trust.on ? trusted(e) : e, ...at) };
});
const record = (globalThis as unknown as Record<symbol, { press: ReturnType<typeof nextPress> | null }>)[Symbol.for('satin-glass.core.overlay')];

/* the time the events carry, apart from the clock of the page's own work */
let now = 0;
beforeEach(() => { vi.useFakeTimers(); now += 10_000; trust.on = true; record.press = null; });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const wait = (ms: number) => { now += ms; act(() => { vi.advanceTimersByTime(ms); }); };

type At = { x?: number; y?: number; type?: string; button?: number; id?: number };
const fire = (name: string, el: Element, { x = 100, y = 100, type = 'mouse', button = 0, id = 1 }: At = {}, detail = 0) => {
  const init = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button, detail };
  const e = !name.startsWith('pointer') ? new MouseEvent(name, init) : new PointerEvent(name, { ...init, pointerId: id, pointerType: type, isPrimary: true });
  Object.defineProperty(e, 'timeStamp', { value: now });
  if (trust.on && name === 'pointerdown') record.press = nextPress(trusted(e), record.press);
  act(() => { el.dispatchEvent(e); });
  return !e.defaultPrevented;
};
const down = (el: Element, at?: At) => fire('pointerdown', el, at);
const up = (el: Element, at?: At) => fire('pointerup', el, at);
const click = (el: Element, at?: At) => fire('click', el, at, 1);
const mouse = (el: Element, at?: At) => fire('mousedown', el, at, 1);
const press = (el: Element, at?: At) => { down(el, at); wait(40); up(el, at); click(el, at); };

type P = { open: boolean; onClose: (r: CloseReason) => void; anchor: HTMLElement | null };
/* an anchored panel's own button is not outside it (it toggles, or not, as the app says), so these are anchored to
   another element, as a menu opened from a row and placed at its cell */
const kinds: [string, (p: P) => ReactNode, 'scrim' | 'outside'][] = [
  ['Dialog', ({ anchor: _, ...p }) => <Dialog {...p} dismissible title="t"><button>in</button></Dialog>, 'scrim'],
  ['Sheet', ({ anchor: _, ...p }) => <Sheet {...p} title="t"><button>in</button></Sheet>, 'scrim'],
  ['ActionSheet', ({ anchor: _, ...p }) => <ActionSheet {...p} title="t" actions={[{ label: 'in' }]} />, 'scrim'],
  ['Drawer', ({ anchor: _, ...p }) => <Drawer {...p} title="t"><button>in</button></Drawer>, 'scrim'],
  ['Popover', (p) => <Popover {...p} aria-label="t"><button>in</button></Popover>, 'outside'],
  ['Menu', (p) => <Menu {...p} aria-label="t"><MenuItem>in</MenuItem></Menu>, 'outside'],
];

describe.each(kinds)('%s: a double press on what opens it', (_, panel, how) => {
  let closed: ReturnType<typeof vi.fn<(r: CloseReason) => void>>;
  const App = ({ onDown }: { onDown?: boolean }) => {
    const [open, setOpen] = useState(false), at = useRef<HTMLSpanElement>(null), show = () => setOpen(true);
    return <><button onContextMenu={show} {...(onDown ? { onPointerDown: show } : { onClick: show })}>open</button><span ref={at} />{panel({ open, onClose: (r) => { closed(r); setOpen(false); }, anchor: at.current })}</>;
  };
  const start = (p: { onDown?: boolean } = {}) => { closed = vi.fn(); render(<App {...p} />); };
  const opener = () => screen.getByText('open');
  /* what is under the pointer once it is open: the scrim, or the page */
  const under = () => (how === 'scrim' ? document.querySelector('.sg-scrim')! : document.body);
  const isOpen = () => expect(closed).not.toHaveBeenCalled();
  const isShut = () => expect(closed.mock.calls).toEqual([['backdrop']]);

  /* a second press as given, on a panel just opened: whether it stays open */
  const second = (ms: number, at: At = {}, first: At = {}, between = () => {}) => {
    start(); press(opener(), first); between(); wait(ms - 40); press(under(), { ...first, ...at });
    const kept = closed.mock.calls.length === 0;
    if (!kept) isShut();
    cleanup(); wait(3000);
    return kept;
  };

  it('stays open, and a third press closes it', () => {
    start(); press(opener()); wait(120);
    press(under(), { x: 104, y: 98 }); isOpen();
    wait(120); press(under()); isShut();
  });
  it('keeps the focus in it for that press, and for no other', () => {
    start(); press(opener()); wait(120);
    down(under()); expect(mouse(under())).toBe(false); up(under()); click(under()); isOpen();
    expect(mouse(under(), { x: 400 })).toBe(true);
    wait(100); down(under()); expect(mouse(under())).toBe(true);
  });
  if (how === 'scrim') it('stays open for the late click of the press that opened it, or of its repeat', () => {
    start({ onDown: true }); down(opener(), { type: 'touch' }); wait(60); up(under(), { type: 'touch' }); wait(350); click(under(), { type: 'touch' }); isOpen();
    cleanup(); wait(3000);
    start(); press(opener(), { type: 'touch' }); wait(120); down(under(), { type: 'touch' }); wait(40); up(under(), { type: 'touch' }); wait(350); click(under(), { type: 'touch' }); isOpen();
  });
  it('counts by the events\' own time, not by when a busy page hears them', () => {
    start(); press(opener()); wait(100); act(() => { vi.advanceTimersByTime(1500); }); press(under()); isOpen();
  });
  it('closes for a press in another place', () => { expect([second(150, { x: 116 }), second(150, { x: 117 })]).toEqual([true, false]); });
  it('closes for a later press', () => { expect([second(500), second(501), second(600)]).toEqual([true, false, false]); });
  it('closes for a press with another button', () => {
    const right = () => { down(opener(), { button: 2 }); wait(40); up(opener(), { button: 2 }); fire('contextmenu', opener(), { button: 2 }); wait(100); };
    start(); right(); down(under(), { button: 2 }); expect(mouse(under(), { button: 2 })).toBe(false); isOpen(); cleanup(); wait(3000);
    start(); right(); press(under()); isShut();
  });
  it('closes for a press of another kind of pointer', () => { expect([second(150, {}, { type: 'touch' }), second(150, { type: 'mouse' }, { type: 'touch' })]).toEqual([true, false]); });
  it('closes for a press after a key, though not a modifier held', () => {
    const key = (k: string) => () => { fireEvent.keyDown(document.activeElement!, { key: k }); };
    expect([second(150, {}, {}, key('Shift')), second(150, {}, {}, key('a'))]).toEqual([true, false]);
  });
  it('closes for a second finger\'s press elsewhere, and for one in the place after it', () => {
    const finger = (id: number, x = 100) => ({ type: 'touch', id, x });
    start(); press(opener(), finger(5)); wait(100); press(under(), finger(6)); isOpen(); cleanup(); wait(3000);
    start(); press(opener(), finger(5)); wait(100); press(under(), finger(6, 400)); isShut(); cleanup(); wait(3000);
    /* the other finger on the panel: no press to dismiss it, but the last one all the same */
    start(); press(opener(), finger(5)); wait(100); down(screen.getAllByText('in')[0], finger(6, 400)); isOpen(); wait(50); press(under(), finger(7)); isShut();
  });
  /* some assistive technology sends a click with no press before it: only a scrim hears clicks */
  if (how === 'scrim') it('closes for a click alone, elsewhere or a second after the press', () => {
    start(); press(opener()); wait(100); click(under()); isOpen(); click(under(), { x: 400 }); isShut(); cleanup(); wait(3000);
    start(); press(opener()); wait(1500); click(under()); isShut();
  });
  it('is the same whatever opened it, within a second of a press', () => {
    const later = (ms: number, at?: At) => {
      start(); press(document.body); wait(ms - 40); act(() => opener().click()); wait(100); press(under(), at);
      const kept = closed.mock.calls.length === 0; cleanup(); wait(3000); return kept;
    };
    /* (the press after it is a repeat within 500 ms of the one before) */
    expect([later(200), later(200, { x: 400 }), later(1500)]).toEqual([true, false, false]);
  });
  it('closes at once when a key opened it, straight after a press', () => {
    const opened = (key: boolean) => {
      start(); press(document.body); if (key) fireEvent.keyDown(opener(), { key: 'Enter' }); act(() => opener().click()); wait(20); press(under());
      const kept = closed.mock.calls.length === 0; cleanup(); wait(3000); return kept;
    };
    expect([opened(false), opened(true)]).toEqual([true, false]);
  });
  it('gives each opening its own', () => {
    start(); press(opener()); wait(600); press(under()); isShut(); closed.mockClear(); wait(3000);
    press(opener()); wait(100); press(under()); isOpen(); wait(100); press(under()); isShut();
  });
  /* an app's own tests: open it, press outside, expect it closed */
  it('closes for a script\'s press straight after a script\'s, or a person\'s, in the same place', () => {
    for (const first of [false, true]) {
      trust.on = first; start(); press(opener()); trust.on = false;
      expect(mouse(under())).toBe(true); press(under()); isShut(); cleanup(); wait(3000);
    }
    start(); fireEvent.click(opener());
    if (how === 'scrim') fireEvent.click(under()); else fireEvent.pointerDown(under());
    isShut();
  });
  it('Escape closes it at once', () => {
    start(); press(opener()); fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(closed.mock.calls).toEqual([['escape']]);
  });
});

describe('a double press', () => {
  const shown = () => !!document.querySelector('[role="menu"]:not([inert])'), scrim = () => document.querySelector('.sg-scrim')!;
  it('leaves a context menu open for a second right press, and closes it for a left one', () => {
    render(<ContextMenu menu={<MenuItem>in</MenuItem>} aria-label="t"><button>item</button></ContextMenu>);
    const item = screen.getByText('item'), right = { button: 2 };
    const open = () => { down(item, right); mouse(item, right); wait(30); up(item, right); fire('contextmenu', item, right); expect(shown()).toBe(true); wait(100); };
    open(); down(scrim(), right); expect(shown()).toBe(true); up(scrim(), right); wait(100); down(scrim()); expect(shown()).toBe(false);
    wait(3000); open(); down(scrim()); expect(shown()).toBe(false);
  });
  it('leaves a context menu open for the tap after the long press that opened it', () => {
    render(<ContextMenu menu={<MenuItem>in</MenuItem>} aria-label="t"><button>item</button></ContextMenu>);
    const item = screen.getByText('item'), touch = { type: 'touch' };
    down(item, touch); wait(430); expect(shown()).toBe(true); up(item, touch); wait(50);
    down(scrim(), touch); expect(shown()).toBe(true); wait(700); down(scrim(), touch); expect(shown()).toBe(false);
  });
  it('on a button that toggles its panel is two toggles, however fast', () => {
    const closed = vi.fn();
    const App = () => {
      const [open, setOpen] = useState(false), at = useRef<HTMLButtonElement>(null);
      return <><Button ref={at} aria-expanded={open} onClick={() => setOpen((o) => !o)}>toggle</Button><Popover open={open} onClose={closed} anchor={at.current} aria-label="t">x</Popover></>;
    };
    render(<App />);
    const b = screen.getByRole('button', { name: 'toggle' });
    press(b); expect(b.getAttribute('aria-expanded')).toBe('true');
    wait(60); press(b); expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(closed).not.toHaveBeenCalled();
  });
  it('does not hold back a click elsewhere on the scrim, nor the close button', () => {
    const closed = vi.fn();
    const App = () => { const [open, setOpen] = useState(false); return <><button onClick={() => setOpen(true)}>open</button><Drawer open={open} onClose={closed} title="t">x</Drawer></>; };
    render(<App />);
    press(screen.getByText('open')); wait(50);
    act(() => document.querySelector<HTMLElement>('.sg-scrim')!.click());
    press(document.querySelector('[data-sg-close]')!);
    expect(closed.mock.calls).toEqual([['backdrop'], ['action']]);
  });
});

/* the rule on plain records */
describe('the press a panel opened after', () => {
  beforeEach(() => { trust.on = false; });
  const at = (timeStamp: number, o: Partial<Parameters<typeof nextPress>[0]> = {}) => ({ isTrusted: true, timeStamp, clientX: 100, clientY: 100, button: 0, pointerType: 'mouse', ...o });
  const first = nextPress(at(1000), null);
  it.each([
    ['at once', at(1000), true], ['500 ms on', at(1500), true], ['501 ms on', at(1501), false], ['before it', at(999), false],
    ['16 px away', at(1100, { clientX: 116 }), true], ['17 px away', at(1100, { clientY: 117 }), false],
    ['another button', at(1100, { button: 2 }), false], ['another pointer type', at(1100, { pointerType: 'touch' }), false],
  ])('is repeated, or not, by a press %s', (_, e, yes) => { expect(nextPress(e, first).after).toBe(yes ? 1000 : undefined); });
  it('is not repeated once a key came between, nor by a third press', () => {
    expect(nextPress(at(1100), null).after).toBeUndefined();
    const second = nextPress(at(1200), first), third = nextPress(at(1400), second);
    expect([samePlace(at(1200), 1000, second), samePlace(at(1400), 1000, third)]).toEqual([true, false]);
  });
  it.each([
    ['its own late click', at(2000), true], ['one a moment too late', at(2001), false], ['one elsewhere', at(1100, { clientX: 117 }), false],
    ['one of another button', at(1100, { button: 2 }), false], ['a script\'s', at(1100, { isTrusted: false }), false],
  ])('covers, or not, %s', (_, e, yes) => { expect(samePlace(e, 1000, first)).toBe(yes); });
  it('covers nothing when there was none, or another came since', () => {
    expect([samePlace(at(1100), 0, first), samePlace(at(1100), 1000, null), samePlace(at(1100), 900, first)]).toEqual([false, false, false]);
  });
  it('is never a script\'s press', () => { press(document.body); expect(pressBefore()).toBe(0); });
});
