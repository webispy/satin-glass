// @vitest-environment jsdom
/* Whose a Tab in a modal is first (#605 R-074). jsdom lays nothing out: an element
   in the document has its parent as offsetParent, a fixed one none, as in browsers. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { pushLayer, trapFocus } from '../src';

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true, get(this: HTMLElement) { return this.isConnected && this.style.position !== 'fixed' ? this.parentElement : null; },
  });
  Object.defineProperty(HTMLElement.prototype, 'isContentEditable', {
    configurable: true, get(this: HTMLElement) { const c = this.closest('[contenteditable]'); return !!c && c.getAttribute('contenteditable') !== 'false'; },
  });
});
afterEach(() => { document.body.innerHTML = ''; });
/* a panel in a portal, as the React package's are */
const panel = (s: string) => { const host = document.body.appendChild(document.createElement('div')); host.innerHTML = `<div id="panel">${s}</div>`; return host.firstElementChild as HTMLElement; };
const tab = (to: Element, shiftKey = false) => { const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }); to.dispatchEvent(e); return e; };

describe('Tab in a modal', () => {
  /* where React hears it: at the portal's container, <body>, above the panel */
  const held = (on: (e: KeyboardEvent) => void) => {
    const p = panel('<textarea id="a"></textarea><button id="b">b</button>');
    document.body.addEventListener('keydown', on);
    const release = trapFocus(p);
    return () => { release(); document.body.removeEventListener('keydown', on); };
  };
  it('is the content\'s when it prevents it', () => {
    const release = held((e) => e.preventDefault());
    tab(document.activeElement!);
    expect(document.activeElement?.id).toBe('a');
    release();
  });
  it('steps once after a handler that leaves it, and from where that one put the focus', () => {
    const release = held(() => { document.getElementById('b')!.focus(); });
    const e = tab(document.activeElement!);
    expect(e.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('a');   /* b is the last: round to the first */
    release();
  });
  it('stays in the modal when a handler there stops the key on its way up', () => {
    const release = held((e) => e.stopPropagation());
    expect(tab(document.activeElement!).defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('b');
    release();
  });
  it('is not taken by a modal that the handler closed', () => {
    let release = () => {};
    release = held(() => release());
    expect(tab(document.activeElement!).defaultPrevented).toBe(false);
    expect(document.activeElement?.id).not.toBe('b');
  });
  it('leaves the focus where the handler put it outside: in an overlay it opened', () => {
    const out = document.body.appendChild(document.createElement('div')); out.innerHTML = '<button id="out"></button>';
    const inner: (() => void)[] = [];
    const release = held(() => { inner.push(trapFocus(out)); });
    const e = tab(document.activeElement!);
    expect(e.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('out');
    inner.forEach((f) => f()); release(); out.remove();
  });
  it('leaves it in a trap the handler set up inside the modal', () => {
    const inner: (() => void)[] = [];
    const release = held(() => {
      const d = document.createElement('div'); d.innerHTML = '<button id="yes"></button>';
      document.getElementById('panel')!.prepend(d); inner.push(trapFocus(d));
    });
    tab(document.activeElement!);
    expect(document.activeElement?.id).toBe('yes');
    inner.forEach((f) => f()); release();
  });
  it('steps on past a trap inside it that is set aside', () => {
    const p = panel('<div id="in"><button id="x"></button></div><button id="after"></button>'), outer = trapFocus(p), d = document.getElementById('in')!;
    const pop = pushLayer(() => {}, false, d), inner = trapFocus(d);
    pop.pause(true);
    document.getElementById('x')!.focus();
    tab(document.activeElement!);
    expect(document.activeElement?.id).toBe('after');
    inner(); pop(); outer();
  });
  it('takes its listener back on release, when the key never came to it', () => {
    const p = document.body.appendChild(document.createElement('div')); p.innerHTML = '<div><button id="x"></button></div>';
    const root = p.firstElementChild as HTMLElement, add = vi.spyOn(document.body, 'addEventListener'), off = vi.spyOn(document.body, 'removeEventListener');
    const release = trapFocus(root);
    p.addEventListener('keydown', (e) => e.stopPropagation());
    tab(document.getElementById('x')!); tab(document.getElementById('x')!);
    release();
    const of = (s: typeof add | typeof off) => s.mock.calls.filter((c) => c[0] === 'keydown').map((c) => c[1]);
    expect(of(add).length).toBe(2);
    for (const f of of(add)) expect(of(off)).toContain(f);
    add.mockRestore(); off.mockRestore(); p.remove();
  });
  it('a trap on <body> itself steps too', () => {
    const b = document.body.appendChild(document.createElement('div')); b.innerHTML = '<button id="one"></button><button id="two"></button>';
    const release = trapFocus(document.body);
    document.getElementById('one')!.focus();
    tab(document.activeElement!);
    expect(document.activeElement?.id).toBe('two');
    /* and leaves the key to a trap inside it that has the focus */
    const p = panel('<button id="p1"></button><button id="p2"></button>'), inner = trapFocus(p);
    tab(document.activeElement!);
    expect(document.activeElement?.id).toBe('p2');
    tab(document.activeElement!);
    expect(document.activeElement?.id).toBe('p1');
    inner(); release(); b.remove();
  });
  it('leaves no listener that acts on a later key', () => {
    const on = vi.fn(), release = held(on);
    const p = document.getElementById('panel')!;
    /* stopped between the panel and its container: never reaches it */
    const mid = document.createElement('div'); p.parentElement!.append(mid); mid.append(p);
    mid.addEventListener('keydown', (e) => e.stopPropagation(), { once: true });
    document.getElementById('a')!.focus();
    tab(document.activeElement!);
    expect(document.activeElement?.id).toBe('a');
    tab(document.activeElement!);
    expect(document.activeElement?.id).toBe('b');
    release();
  });
});
