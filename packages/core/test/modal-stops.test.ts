// @vitest-environment jsdom
/* What a modal's Tab stops at, and where the focus goes as it opens (#605 R-075, R-184). jsdom lays nothing out: an element
   in the document has its parent as offsetParent, a fixed one none, as in browsers. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { canFocus, firstStop, focusables, trapFocus } from '../src';

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true, get(this: HTMLElement) { return this.isConnected && this.style.position !== 'fixed' ? this.parentElement : null; },
  });
  Object.defineProperty(HTMLElement.prototype, 'isContentEditable', {
    configurable: true, get(this: HTMLElement) { /* a value that is none of these inherits, as in browsers */
      const c = this.closest('[contenteditable="" i], [contenteditable="true" i], [contenteditable="plaintext-only" i], [contenteditable="false" i]'); return !!c && c.getAttribute('contenteditable') !== 'false'; },
  });
});
afterEach(() => { document.body.innerHTML = ''; });
/* a panel in a portal, as the React package's are */
const panel = (s: string) => { const host = document.body.appendChild(document.createElement('div')); host.innerHTML = `<div id="panel">${s}</div>`; return host.firstElementChild as HTMLElement; };
const tab = (to: Element, shiftKey = false) => { const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }); to.dispatchEvent(e); return e; };
const ids = (l: HTMLElement[]) => l.map((e) => e.id);

describe('the stops of a modal', () => {
  it('editable text, a summary, an embedded page, a player with its controls, a fixed control', () => {
    const p = panel(`<div id="rich" contenteditable="true"><b contenteditable="true" id="nested">x</b></div><p id="plain" contenteditable="false">x</p>
      <details><summary id="sum">s</summary><summary id="second">t</summary></details><iframe id="frame"></iframe>
      <audio id="song" controls></audio><video id="film" controls></video><video id="bare"></video><button id="fixed" style="position: fixed">f</button>`);
    expect(ids(focusables(p))).toEqual(['rich', 'sum', 'frame', 'song', 'film', 'fixed']);
    for (const el of focusables(p)) expect([el.id, canFocus(el)]).toEqual([el.id, true]);
  });
  it('not one taken out of the order', () => {
    const p = panel('<div contenteditable="true" tabindex="-1"></div><iframe tabindex="-1"></iframe><button id="a">a</button>');
    expect(ids(focusables(p))).toEqual(['a']);
  });
  it('opening puts the focus past an embedded page and a player; Tab goes to them', () => {
    const p = panel('<iframe id="frame"></iframe><video id="film" controls></video><button id="a">a</button>');
    expect(firstStop(p)?.id).toBe('a');
    const release = trapFocus(p);
    expect(document.activeElement?.id).toBe('a');
    tab(document.activeElement!);
    expect(document.activeElement?.id).toBe('frame');
    release();
  });
  it('with nothing but an embedded page, on the panel', () => {
    const p = panel('<iframe id="frame"></iframe>'), release = trapFocus(p);
    expect(document.activeElement).toBe(p);
    release();
  });
});
it('editable text is a stop only where it can be edited; a button in it that is not editable text stays one', () => {
  const p = panel('<div id="typo" contenteditable="typo"></div><div id="ed" contenteditable><div id="in" contenteditable></div><button id="b" contenteditable="false"></button></div>');
  expect(ids(focusables(p))).toEqual(['ed', 'b']);
  expect(firstStop(p)?.id).toBe('ed');
});
it('a marked control that refuses the focus as the modal opens gives way to the next, not to an embedded page', () => {
  const release = trapFocus(panel('<button data-autofocus disabled></button><iframe></iframe><button id="b"></button>'));
  expect(document.activeElement?.id).toBe('b');
  release();
});
