/* A modal panel that is closing takes no press and no focus (#369): once its focus has gone back it is inert until it
   has gone, and opened again mid-exit it is not, before its first focus. Whether a press then passes through it is
   checked in the browser, in tests/e2e/spec/v05.spec.mjs (jsdom does not honour inert). */
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Activity, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { ActionSheet, Button, Dialog, Drawer, MediaViewer, Menu, MenuItem, Popover, Sheet, ThemeProvider, createTheme } from '../src';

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
  it('a menu that outlives the dialog its button was in (the dialog gone): the focus goes to the dialog\'s opener (#372)', async () => {
    let set: { dialog(v: boolean): void; menu(v: boolean): void } = { dialog() {}, menu() {} };
    let sortEl: HTMLButtonElement | null = null;
    function T() {
      const [dialog, setDialog] = useState(false), [menu, setMenu] = useState(false), [, force] = useState(0);
      set = { dialog: setDialog, menu: setMenu };
      return <><button onClick={() => setDialog(true)}>opener</button>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Sort">
          <button ref={(b) => { if (b) sortEl = b; }} onClick={() => { force(1); setMenu(true); }}>sort</button>
        </Dialog>
        {/* mounted beside the dialog, anchored to a button in it */}
        <Menu open={menu} onClose={() => setMenu(false)} anchor={sortEl} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    expect(menu.contains(document.activeElement)).toBe(true);
    await act(async () => { set.dialog(false); });
    await act(async () => {});
    expect(sort.isConnected).toBe(false);   /* the dialog has gone, its button with it */
    await act(async () => { set.menu(false); });
    expect(document.activeElement).toBe(opener);
  });

  it('a menu that outlives the dialog its button was in, the dialog unmounted rather than closed: the focus goes to the dialog\'s opener (#435)', async () => {
    let set: { show(v: boolean): void; menu(v: boolean): void } = { show() {}, menu() {} };
    let sortEl: HTMLButtonElement | null = null;
    function T() {
      const [show, setShow] = useState(false), [menu, setMenu] = useState(false), [, force] = useState(0);
      set = { show: setShow, menu: setMenu };
      return <><button onClick={() => setShow(true)}>opener</button>
        {show && <Dialog open onClose={() => setShow(false)} title="Sort">
          <button ref={(b) => { if (b) sortEl = b; }} onClick={() => { force(1); setMenu(true); }}>sort</button>
        </Dialog>}
        <Menu open={menu} onClose={() => setMenu(false)} anchor={sortEl} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    expect(menu.contains(document.activeElement)).toBe(true);
    await act(async () => { set.show(false); });   /* unmounted outright */
    await act(async () => {});
    expect(sort.isConnected).toBe(false);
    await act(async () => { set.menu(false); });
    expect(document.activeElement).toBe(opener);
  });
  it('a menu whose button the app removes as it closes the dialog: the focus goes to the dialog\'s opener (#435)', async () => {
    let set: { dialog(v: boolean): void; menu(v: boolean): void } = { dialog() {}, menu() {} };
    let sortEl: HTMLButtonElement | null = null;
    function T() {
      const [dialog, setDialog] = useState(false), [menu, setMenu] = useState(false), [, force] = useState(0);
      set = { dialog: setDialog, menu: setMenu };
      return <><button onClick={() => setDialog(true)}>opener</button>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Sort">
          {dialog && <button ref={(b) => { if (b) sortEl = b; }} onClick={() => { force(1); setMenu(true); }}>sort</button>}
        </Dialog>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={sortEl} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    expect(menu.contains(document.activeElement)).toBe(true);
    holdAnimations();
    await act(async () => { set.dialog(false); });   /* closed, its button removed with that render */
    expect(sort.isConnected).toBe(false);
    await act(async () => { set.menu(false); });
    expect(document.activeElement).toBe(opener);
  });
  it('a menu opened from a field beside its button, both removed as the dialog closes: the focus goes to the dialog\'s opener (#435)', async () => {
    let set: { dialog(v: boolean): void; menu(v: boolean): void } = { dialog() {}, menu() {} };
    let sortEl: HTMLButtonElement | null = null;
    function T() {
      const [dialog, setDialog] = useState(false), [menu, setMenu] = useState(false), [, force] = useState(0);
      set = { dialog: setDialog, menu: setMenu };
      return <><button onClick={() => setDialog(true)}>opener</button>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Sort">
          {dialog && <><input aria-label="find" onKeyDown={() => { force(1); setMenu(true); }} />
            <button ref={(b) => { if (b) sortEl = b; }}>sort</button></>}
        </Dialog>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={sortEl} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const find = screen.getByLabelText('find'); find.focus(); fireEvent.keyDown(find, { key: 'ArrowDown' });
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    expect(menu.contains(document.activeElement)).toBe(true);
    holdAnimations();
    await act(async () => { set.dialog(false); });
    expect(find.isConnected).toBe(false);
    await act(async () => { set.menu(false); });
    expect(document.activeElement).toBe(opener);
  });
  it('a menu outside the Activity that hid its dialog, the dialog closed while hidden: the focus goes to the dialog\'s opener (#435)', async () => {
    let set: { mode(v: 'visible' | 'hidden'): void; dialog(v: boolean): void; menu(v: boolean): void } = { mode() {}, dialog() {}, menu() {} };
    let sortEl: HTMLButtonElement | null = null;
    function T() {
      const [mode, setMode] = useState<'visible' | 'hidden'>('visible'), [dialog, setDialog] = useState(false), [menu, setMenu] = useState(false), [, force] = useState(0);
      set = { mode: setMode, dialog: setDialog, menu: setMenu };
      return <><button onClick={() => setDialog(true)}>opener</button>
        <Activity mode={mode}><Dialog open={dialog} onClose={() => setDialog(false)} title="Sort">
          <button ref={(b) => { if (b) sortEl = b; }} onClick={() => { force(1); setMenu(true); }}>sort</button>
        </Dialog></Activity>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={sortEl} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    expect(menu.contains(document.activeElement)).toBe(true);
    await act(async () => { set.mode('hidden'); });
    await act(async () => { set.dialog(false); });
    await act(async () => { set.mode('visible'); });
    await act(async () => {});
    await act(async () => { set.menu(false); });
    expect(document.activeElement).toBe(opener);
  });
  it('…the menu closed while that Activity is still hidden: the focus goes to the dialog\'s opener at once (#435)', async () => {
    let set: { mode(v: 'visible' | 'hidden'): void; dialog(v: boolean): void; menu(v: boolean): void } = { mode() {}, dialog() {}, menu() {} };
    let sortEl: HTMLButtonElement | null = null;
    function T() {
      const [mode, setMode] = useState<'visible' | 'hidden'>('visible'), [dialog, setDialog] = useState(false), [menu, setMenu] = useState(false), [, force] = useState(0);
      set = { mode: setMode, dialog: setDialog, menu: setMenu };
      return <><button onClick={() => setDialog(true)}>opener</button>
        <Activity mode={mode}><Dialog open={dialog} onClose={() => setDialog(false)} title="Sort">
          <button ref={(b) => { if (b) sortEl = b; }} onClick={() => { force(1); setMenu(true); }}>sort</button>
        </Dialog></Activity>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={sortEl} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    await act(async () => { set.mode('hidden'); });
    await act(async () => { set.dialog(false); });
    await act(async () => { set.menu(false); });
    expect(document.activeElement).toBe(opener);
  });
  it('…unmounted while hidden in the same update that closes the menu: the focus goes to the dialog\'s opener (#435)', async () => {
    let set: { mode(v: 'visible' | 'hidden'): void; gone(): void } = { mode() {}, gone() {} };
    let sortEl: HTMLButtonElement | null = null;
    function T() {
      const [mode, setMode] = useState<'visible' | 'hidden'>('visible'), [show, setShow] = useState(false), [menu, setMenu] = useState(false), [, force] = useState(0);
      set = { mode: setMode, gone: () => { setShow(false); setMenu(false); } };
      return <><button onClick={() => setShow(true)}>opener</button>
        {show && <Activity mode={mode}><Dialog open onClose={() => setShow(false)} title="Sort">
          <button ref={(b) => { if (b) sortEl = b; }} onClick={() => { force(1); setMenu(true); }}>sort</button>
        </Dialog></Activity>}
        <Menu open={menu} onClose={() => setMenu(false)} anchor={sortEl} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    await act(async () => { set.mode('hidden'); });
    await act(async () => { set.gone(); });
    await act(async () => {});
    expect(document.activeElement).toBe(opener);
  });
  it('…closed, opened and closed again while hidden, the menu closed before it shows: the focus goes to the dialog\'s opener (#435)', async () => {
    let set: { mode(v: 'visible' | 'hidden'): void; dialog(v: boolean): void; menu(v: boolean): void } = { mode() {}, dialog() {}, menu() {} };
    let sortEl: HTMLButtonElement | null = null;
    function T() {
      const [mode, setMode] = useState<'visible' | 'hidden'>('visible'), [dialog, setDialog] = useState(false), [menu, setMenu] = useState(false), [, force] = useState(0);
      set = { mode: setMode, dialog: setDialog, menu: setMenu };
      return <><button onClick={() => setDialog(true)}>opener</button>
        <Activity mode={mode}><Dialog open={dialog} onClose={() => setDialog(false)} title="Sort">
          <button ref={(b) => { if (b) sortEl = b; }} onClick={() => { force(1); setMenu(true); }}>sort</button>
        </Dialog></Activity>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={sortEl} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    await act(async () => { set.mode('hidden'); });
    await act(async () => { set.dialog(false); });
    await act(async () => { set.dialog(true); });
    await act(async () => { set.dialog(false); });
    await act(async () => { set.menu(false); });
    expect(document.activeElement).toBe(opener);
  });
  it('a menu in a dialog opened from a popover\'s second button: closed after the dialog, the focus goes to that button (#372)', async () => {
    let set: { dialog(v: boolean): void; menu(v: boolean): void } = { dialog() {}, menu() {} };
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const [dialog, setDialog] = useState(false), [menu, setMenu] = useState(false), [, force] = useState(0);
      set = { dialog: setDialog, menu: setMenu };
      return <><button ref={a} onClick={() => force(1)}>anchor</button>
        <Popover open onClose={() => {}} anchor={a.current} aria-label="filters">
          <button>first</button><button onClick={() => setDialog(true)}>second</button>
          <Dialog open={dialog} onClose={() => setDialog(false)} title="Sort">
            <button ref={b} onClick={() => setMenu(true)}>sort</button>
            <Menu open={menu} onClose={() => setMenu(false)} anchor={b.current} aria-label="sort by"><MenuItem>name</MenuItem></Menu>
          </Dialog>
        </Popover></>;
    }
    render(<T />);
    fireEvent.click(screen.getByText('anchor'));
    await screen.findByRole('dialog', { name: 'filters' });
    await act(async () => {});
    const second = screen.getByText('second'); second.focus(); fireEvent.click(second);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    expect(menu.contains(document.activeElement)).toBe(true);
    holdAnimations();
    await act(async () => { set.dialog(false); });
    await act(async () => { set.menu(false); });
    expect(document.activeElement).toBe(second);
  });

  it('a way back that leads into the menu itself (its dialog reopened from an item, then closed): Tab does not loop (#372)', async () => {
    let set: { dialog(v: boolean): void } = { dialog() {} };
    function T() {
      const [dialog, setDialog] = useState(false), [menu, setMenu] = useState(false);
      const b = useRef<HTMLButtonElement>(null);
      set = { dialog: setDialog };
      return <><button onClick={() => setDialog(true)}>opener</button>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Sort">
          <button ref={b} onClick={() => setMenu(true)}>sort</button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={b.current} aria-label="sort by"><MenuItem>name</MenuItem></Menu>
        </Dialog></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    const item = menu.querySelector<HTMLElement>('[role="menuitem"]')!; item.focus();
    holdAnimations();
    await act(async () => { set.dialog(false); });    /* closed, leaving; the item keeps the focus */
    await act(async () => { set.dialog(true); });     /* opened again from the item, mid-exit */
    await act(async () => { set.dialog(false); });    /* and closed: its way back is the item */
    if (!menu.contains(document.activeElement)) item.focus();
    /* an error in a handler is reported to the window, not thrown to the caller */
    const errors: unknown[] = [], onError = (e: ErrorEvent) => { errors.push(e.error); e.preventDefault(); };
    window.addEventListener('error', onError);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    try { fireEvent.keyDown(document.activeElement!, { key: 'Tab' }); } finally { window.removeEventListener('error', onError); quiet.mockRestore(); }
    expect(errors).toEqual([]);
  });

  it('two panels whose ways back lead into each other (a dialog reopened from the inner one\'s item, closed): Tab does not loop (#372)', async () => {
    let set: { dialog(v: boolean): void } = { dialog() {} };
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const [dialog, setDialog] = useState(false), [pop, setPop] = useState(false), [menu, setMenu] = useState(false);
      set = { dialog: setDialog };
      return <><button onClick={() => setDialog(true)}>opener</button>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Filters">
          <button ref={a} onClick={() => setPop(true)}>more</button>
          <Popover open={pop} onClose={() => setPop(false)} anchor={a.current} aria-label="more">
            <button>one</button><button ref={b} onClick={() => setMenu(true)}>last</button>
            <Menu open={menu} onClose={() => setMenu(false)} anchor={b.current} aria-label="sort by"><MenuItem>name</MenuItem></Menu>
          </Popover>
        </Dialog></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const more = screen.getByText('more'); more.focus(); fireEvent.click(more);
    await screen.findByRole('dialog', { name: 'more' });
    await act(async () => {});
    const last = screen.getByText('last'); last.focus(); fireEvent.click(last);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    const item = menu.querySelector<HTMLElement>('[role="menuitem"]')!; item.focus();
    holdAnimations();
    await act(async () => { set.dialog(false); });
    await act(async () => { set.dialog(true); });
    await act(async () => { set.dialog(false); });
    if (!menu.contains(document.activeElement)) item.focus();
    const errors: unknown[] = [], onError = (e: ErrorEvent) => { errors.push(e.error); e.preventDefault(); };
    window.addEventListener('error', onError);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    try { fireEvent.keyDown(document.activeElement!, { key: 'Tab' }); } finally { window.removeEventListener('error', onError); quiet.mockRestore(); }
    expect(errors).toEqual([]);
  });

  it('a way back past a closed dialog that ends nowhere, under a modal still open: the focus goes into that modal (#372)', async () => {
    let set: { inner(v: boolean): void; menu(v: boolean): void } = { inner() {}, menu() {} };
    let sortEl: HTMLButtonElement | null = null;
    function T() {
      const [inner, setInner] = useState(false), [menu, setMenu] = useState(false), [gone, setGone] = useState(false), [, force] = useState(0);
      set = { inner: setInner, menu: setMenu };
      return <>
        <Dialog open onClose={() => {}} title="Base">
          <button>stay</button>{!gone && <button onClick={() => { setInner(true); }}>open inner</button>}
          <Dialog open={inner} onClose={() => setInner(false)} title="Inner">
            <button ref={(x) => { if (x) sortEl = x; }} onClick={() => { force(1); setMenu(true); setGone(true); }}>sort</button>
          </Dialog>
        </Dialog>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={sortEl} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    await act(async () => {});
    const openInner = screen.getByText('open inner'); openInner.focus(); fireEvent.click(openInner);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);   /* also removes the inner dialog's opener */
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    expect(menu.contains(document.activeElement)).toBe(true);
    holdAnimations();
    await act(async () => { set.inner(false); });
    await act(async () => { set.menu(false); });
    expect(document.querySelector('.sg-dialog')!.contains(document.activeElement)).toBe(true);
    expect(menu.contains(document.activeElement)).toBe(false);
  });

  it('Tab from a menu whose button cannot be a tab stop, after the dialog it was opened from closed: on from that button, not from the dialog (#372)', async () => {
    let set: { dialog(v: boolean): void; menu(v: boolean): void } = { dialog() {}, menu() {} };
    function T() {
      const a = useRef<HTMLButtonElement>(null);
      const [dialog, setDialog] = useState(false), [menu, setMenu] = useState(false);
      set = { dialog: setDialog, menu: setMenu };
      return <><button ref={a} tabIndex={-1} onClick={() => setDialog(true)}>opener</button><button>after</button>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Sort">
          <button onClick={() => setMenu(true)}>sort</button>
        </Dialog>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={a.current} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);   /* opened with the focus in the dialog */
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    holdAnimations();
    await act(async () => { set.dialog(false); });
    const dialog = document.querySelector('.sg-dialog')!;
    expect(dialog.hasAttribute('inert')).toBe(true);
    menu.querySelector<HTMLElement>('[role="menuitem"]')!.focus();
    await act(async () => { fireEvent.keyDown(document.activeElement!, { key: 'Tab' }); });
    expect(dialog.contains(document.activeElement)).toBe(false);
  });

  it('a way back that refuses the focus (the inner dialog\'s opener hidden in the base dialog): into the base dialog (#372)', async () => {
    let set: { inner(v: boolean): void; menu(v: boolean): void } = { inner() {}, menu() {} };
    let sortEl: HTMLButtonElement | null = null;
    function T() {
      const [inner, setInner] = useState(false), [menu, setMenu] = useState(false), [, force] = useState(0);
      set = { inner: setInner, menu: setMenu };
      return <>
        <Dialog open onClose={() => {}} title="Base">
          <button>stay</button><button onClick={() => setInner(true)}>open inner</button>
          <Dialog open={inner} onClose={() => setInner(false)} title="Inner">
            <button ref={(x) => { if (x) sortEl = x; }} onClick={() => { force(1); setMenu(true); }}>sort</button>
          </Dialog>
        </Dialog>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={sortEl} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    await act(async () => {});
    const openInner = screen.getByText('open inner'); openInner.focus(); fireEvent.click(openInner);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    /* hidden meanwhile: it takes no focus (jsdom lays nothing out, so its focus() is made to do nothing) */
    openInner.hidden = true; openInner.focus = () => {};
    holdAnimations();
    await act(async () => { set.inner(false); });
    await act(async () => { set.menu(false); });
    expect(document.activeElement).toBe(screen.getByText('stay'));
  });

  it('a way back the app moves on from (its focus handler focuses a field): the field keeps the focus (#372)', async () => {
    let set: { inner(v: boolean): void; menu(v: boolean): void } = { inner() {}, menu() {} };
    let sortEl: HTMLButtonElement | null = null, armed = false;
    function T() {
      const [inner, setInner] = useState(false), [menu, setMenu] = useState(false), [, force] = useState(0);
      const field = useRef<HTMLInputElement>(null);
      set = { inner: setInner, menu: setMenu };
      return <>
        <Dialog open onClose={() => {}} title="Base">
          <button>stay</button><input ref={field} aria-label="search" />
          <button onClick={() => setInner(true)} onFocus={() => { if (armed) field.current!.focus(); }}>open inner</button>
          <Dialog open={inner} onClose={() => setInner(false)} title="Inner">
            <button ref={(x) => { if (x) sortEl = x; }} onClick={() => { force(1); setMenu(true); }}>sort</button>
          </Dialog>
        </Dialog>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={sortEl} aria-label="sort by"><MenuItem>name</MenuItem></Menu></>;
    }
    render(<T />);
    await act(async () => {});
    const openInner = screen.getByText('open inner'); openInner.focus(); fireEvent.click(openInner);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    holdAnimations();
    await act(async () => { set.inner(false); });
    armed = true;   /* from here, the focus coming back to the button moves on to the field */
    await act(async () => { set.menu(false); });
    expect(document.activeElement).toBe(screen.getByLabelText('search'));
  });

  it('a menu that closes after the dialog it was opened in: the focus goes to the dialog\'s opener, not to nothing (#372)', async () => {
    let set: { dialog(v: boolean): void; menu(v: boolean): void } = { dialog() {}, menu() {} };
    function T() {
      const [dialog, setDialog] = useState(false), [menu, setMenu] = useState(false);
      const b = useRef<HTMLButtonElement>(null);
      set = { dialog: setDialog, menu: setMenu };
      return <><button onClick={() => setDialog(true)}>opener</button>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Sort">
          <button ref={b} onClick={() => setMenu(true)}>sort</button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={b.current} aria-label="sort by"><MenuItem>name</MenuItem></Menu>
        </Dialog></>;
    }
    render(<T />);
    const opener = screen.getByText('opener');
    opener.focus(); fireEvent.click(opener);
    await act(async () => {});
    const sort = screen.getByText('sort'); sort.focus(); fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    await act(async () => {});
    expect(menu.contains(document.activeElement)).toBe(true);
    holdAnimations();
    /* the app closes the dialog with the menu still open (the dialog leaving, inert; the menu keeps the focus), then
       the menu */
    await act(async () => { set.dialog(false); });
    const dialog = document.querySelector('.sg-dialog')!;
    expect(dialog.isConnected && dialog.hasAttribute('inert')).toBe(true);
    expect(menu.contains(document.activeElement)).toBe(true);
    await act(async () => { set.menu(false); });
    expect(document.activeElement?.textContent).toBe('opener');
    expect(document.activeElement).toBe(opener);
  });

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
