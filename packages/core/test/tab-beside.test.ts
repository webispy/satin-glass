// @vitest-environment jsdom
/* Tab goes from a modal's last stop to what is shown beside every modal (the toasts) and on to its first (#605 R-065).
   jsdom lays nothing out: an element in the document has its parent as offsetParent, as in browsers. */
import { afterEach, beforeAll, expect, it } from 'vitest';
import { pushLayer, tabBeside, tabFrom, trapFocus } from '../src';

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return this.isConnected ? this.parentElement : null; } });
});
const undo: (() => void)[] = [];
afterEach(() => { undo.splice(0).reverse().forEach((f) => f()); document.body.innerHTML = ''; });
const add = (html: string) => { const host = document.body.appendChild(document.createElement('div')); host.innerHTML = html; return host.firstElementChild as HTMLElement; };
const modal = (html: string) => { const p = add(`<div>${html}</div>`); undo.push(pushLayer(() => {}, true, p), trapFocus(p)); return p; };
const beside = (html: string) => { const e = add(`<div>${html}</div>`), off = tabBeside(e); undo.push(off); return { e, off }; };
const tab = (shiftKey = false) => { const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }); document.activeElement!.dispatchEvent(e); return e.defaultPrevented; };
const at = () => document.activeElement!.id;
const walk = (n: number, back = false) => Array.from({ length: n }, () => { tab(back); return at(); });

it('from the modal’s last stop to its stops, then to the modal’s first; backwards too', () => {
  beside('<button id="undo">u</button><button id="close">c</button>');
  modal('<button id="a">a</button><button id="b">b</button>');
  expect(at()).toBe('a');
  expect(walk(4)).toEqual(['b', 'undo', 'close', 'a']);
  expect(walk(4, true)).toEqual(['close', 'undo', 'b', 'a']);
});
it('with no modal, and once ended, the key is left alone', () => {
  const { e, off } = beside('<button id="undo">u</button>');
  (e.firstChild as HTMLElement).focus();
  expect(tab()).toBe(false);
  modal('<button id="a">a</button><button id="b">b</button>');
  off();
  expect(walk(2)).toEqual(['b', 'a']);
});
it('not one inert, on its way out', () => {
  const { e } = beside('<div><button id="old">o</button></div><button id="new">n</button>');
  (e.firstChild as HTMLElement).setAttribute('inert', '');
  modal('<button id="a">a</button>');
  expect(walk(2)).toEqual(['new', 'a']);
});
it('after the stops of the top modal only', () => {
  beside('<button id="undo">u</button>');
  modal('<button id="a">a</button><button id="b">b</button>');
  modal('<button id="c">c</button>');
  expect(walk(3)).toEqual(['undo', 'c', 'undo']);
});
it('two of them, in the document’s order whichever came first', () => {
  const one = add('<div><button id="one">1</button></div>'), two = add('<div><button id="two">2</button></div>');
  undo.push(tabBeside(two), tabBeside(one));
  modal('<button id="a">a</button>');
  expect(walk(3)).toEqual(['one', 'two', 'a']);
});
it('a modal with no stop of its own: there and back to the panel', () => {
  beside('<button id="undo">u</button>');
  const p = modal('text'); p.id = 'panel';
  expect(walk(2)).toEqual(['undo', 'panel']);
});
it('a key the app has prevented in it is the app’s', () => {
  const { e } = beside('<button id="undo">u</button>');
  modal('<button id="a">a</button>');
  tab();
  e.addEventListener('keydown', (x) => x.preventDefault());
  tab();
  expect(at()).toBe('undo');
});
it('a key stopped on its way up, not prevented, still goes round', () => {
  const { e } = beside('<button id="undo">u</button>');
  modal('<button id="a">a</button>');
  const stop = (x: Event) => x.stopPropagation();
  document.body.addEventListener('keydown', stop);
  expect(walk(2)).toEqual(['undo', 'a']);
  document.body.removeEventListener('keydown', stop);
  expect(e.isConnected).toBe(true);
});
it('a panel opened from the modal’s last or first stop hands Tab on the same way', () => {
  beside('<button id="undo">u</button>');
  modal('<button id="a">a</button><button id="b">b</button>');
  tabFrom(document.getElementById('b')!);
  expect(at()).toBe('undo');
  tabFrom(document.getElementById('a')!, true);
  expect(at()).toBe('undo');
});
