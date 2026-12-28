import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { focusables, trapFocus, pushLayer, inLayerAbove, tabFrom, createLayerOrder, setLayerOrder, openedIn, openedInside, pastClosed, overlayAround, retireHidden } from '../src';

/* jsdom lays nothing out: offsetParent is always null. Stand in for layout: an element in the document and not under
   display: none has its parent as offsetParent. */
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get(this: HTMLElement) {
      for (let e: HTMLElement | null = this; e; e = e.parentElement) if (e.style.display === 'none') return null;
      return this.isConnected ? this.parentElement : null;
    },
  });
});
afterEach(() => { document.body.innerHTML = ''; });

const html = (s: string) => { const d = document.createElement('div'); d.innerHTML = s; document.body.appendChild(d); return d; };
const tab = (root: HTMLElement, shiftKey = false) => root.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }));

describe('focusables', () => {
  it('leaves out what Tab cannot reach: inside [inert], visibility: hidden, all but one radio of a group', () => {
    const d = html(`<button id="a">a</button><div inert><button id="b">b</button></div><button id="c" style="visibility:hidden">c</button>
      <input type="radio" name="g" id="r1"><input type="radio" name="g" id="r2" checked><input type="radio" name="g" id="r3">
      <input type="radio" name="h" id="s1"><input type="radio" name="h" id="s2"><button id="z">z</button>`);
    expect(focusables(d).map((e) => e.id)).toEqual(['a', 'r2', 's1', 'z']);
    (d.querySelector('#r3') as HTMLElement).focus();   /* the focused radio is the group's stop */
    expect(focusables(d).map((e) => e.id)).toEqual(['a', 'r3', 's1', 'z']);
  });
  it('leaves out native controls taken out of the order with tabindex="-1"', () => {
    const d = html('<button id="a">a</button><button id="b" tabindex="-1">b</button><input id="c" tabindex="-1"><a href="#" id="e" tabindex="-1">e</a>');
    expect(focusables(d).map((e) => e.id)).toEqual(['a']);
  });
  it('leaves out controls in a disabled fieldset (the browser skips them; the edge of a popover is before them)', () => {
    const d = html('<button id="a">a</button><fieldset disabled><button id="b">b</button><input id="c"></fieldset><button id="z">z</button>');
    expect(focusables(d).map((e) => e.id)).toEqual(['a', 'z']);
  });
  it('groups radios in one pass', () => {
    const d = html(Array.from({ length: 300 }, (_, i) => `<input type="radio" name="g${i % 3}">`).join(''));
    const name = vi.spyOn(HTMLInputElement.prototype, 'name', 'get');
    expect(focusables(d)).toHaveLength(3);
    expect(name.mock.calls.length).toBeLessThan(300 * 5);   /* a scan per radio would read names 300 × 300 times */
    name.mockRestore();
  });
});

describe('trapFocus', () => {
  it('passes over a stop that refuses focus instead of holding Tab where it is', () => {
    const d = html('<button id="a">a</button><button id="b">b</button><button id="c">c</button>');
    const release = trapFocus(d);
    expect(document.activeElement?.id).toBe('a');
    (d.querySelector('#b') as HTMLElement).focus = () => {};   /* e.g. disabled a moment ago */
    tab(d); expect(document.activeElement?.id).toBe('c');
    tab(d); expect(document.activeElement?.id).toBe('a');
    tab(d, true); expect(document.activeElement?.id).toBe('c');
    release();
  });

  it('says what it focused: as it began (first), and on resume (null when it left the focus where it was)', () => {
    const d = html('<button id="a">a</button><button id="b" data-autofocus>b</button>');
    const out = html('<button id="o">o</button>').firstElementChild as HTMLElement;
    const trap = trapFocus(d);
    expect(trap.first.id).toBe('b');
    expect(trap.resume()).toBeNull();
    out.focus();
    expect(trap.resume()?.id).toBe('b');
    expect(document.activeElement?.id).toBe('b');
    trap();
  });

  it('gives focus back to the layer below when its opener has gone (a menu item that opened a dialog)', () => {
    const trigger = html('<button id="t">open</button>').firstElementChild as HTMLElement;
    const menu = html('<div><button id="item">item</button></div>');
    const popMenu = pushLayer(() => {}, false, menu, { inert: false, back: () => trigger });
    (menu.querySelector('#item') as HTMLElement).focus();
    const dialog = html('<div><button id="ok">ok</button></div>');
    const popDialog = pushLayer(() => {}, true, dialog);
    const release = trapFocus(dialog);
    expect(document.activeElement?.id).toBe('ok');
    popMenu(); menu.remove();   /* the menu closes and unmounts under the dialog */
    popDialog(); release();
    expect(document.activeElement).toBe(trigger);
  });

  it('gives focus back to the layer below when its opener is still there but folding away (inert) or refuses focus', () => {
    for (const refuse of ['inert', 'focus'] as const) {
      const trigger = html('<button id="t">open</button>').firstElementChild as HTMLElement;
      const menu = html('<div><button id="item">item</button></div>'), item = menu.querySelector('#item') as HTMLElement;
      const popMenu = pushLayer(() => {}, false, menu, { inert: false, back: () => trigger });
      item.focus();
      const dialog = html('<div><button id="ok">ok</button></div>');
      const popDialog = pushLayer(() => {}, true, dialog);
      const release = trapFocus(dialog);
      popMenu();   /* the menu's exit has begun: it is still in the document */
      if (refuse === 'inert') menu.setAttribute('inert', ''); else item.focus = () => {};
      popDialog(); release();
      expect(document.activeElement, refuse).toBe(trigger);
      document.body.innerHTML = '';
    }
  });

  it('goes down the chain only as far as a modal still open: an opener under it is not given the focus', () => {
    const a = html('<button id="a">a</button>').firstElementChild as HTMLElement;
    a.focus();
    const sheet = html('<div><button id="b">b</button></div>'), b = sheet.querySelector('#b') as HTMLElement;
    const popSheet = pushLayer(() => {}, true, sheet); const relSheet = trapFocus(sheet, b);
    const dialog = html('<div><button id="c">c</button></div>'), c = dialog.querySelector('#c') as HTMLElement;
    const popDialog = pushLayer(() => {}, true, dialog); const relDialog = trapFocus(dialog, c);
    const top = html('<div><button id="d">d</button></div>');
    const popTop = pushLayer(() => {}, true, top); const relTop = trapFocus(top);
    c.remove(); b.focus = () => {};   /* the opener gone, the one below it connected but refusing focus */
    popTop(); relTop();
    /* and not on to the page's `a`, which the dialog still open hides: into that dialog */
    expect(document.activeElement).toBe(dialog);
    popDialog(); relDialog(); popSheet(); relSheet();
  });
  it('goes on down the chain past an opener that refuses focus, to one no open modal hides', () => {
    const a = html('<button id="a">a</button>').firstElementChild as HTMLElement;
    a.focus();
    const sheet = html('<div><button id="b">b</button></div>'), b = sheet.querySelector('#b') as HTMLElement;
    const popSheet = pushLayer(() => {}, true, sheet); const relSheet = trapFocus(sheet, b);
    const top = html('<div><button id="d">d</button></div>');
    const popTop = pushLayer(() => {}, true, top); const relTop = trapFocus(top);
    popSheet(); relSheet();   /* the sheet closed under it: its control, the opener, is still connected */
    b.focus = () => {};
    popTop(); relTop();
    expect(document.activeElement).toBe(a);
  });
  /* #372: a way back from outside a trap (an anchored panel's anchor) past an overlay closed since */
  it('pastClosed: an element in a closed overlay gives way to where that overlay goes back, and on down; others are kept', () => {
    const opener = html('<button id="o">o</button>').firstElementChild as HTMLElement;
    const sheet = html('<div><button id="s">s</button></div>'), s = sheet.querySelector('#s') as HTMLElement;
    const dialog = html('<div><button id="d">d</button></div>'), d = dialog.querySelector('#d') as HTMLElement;
    const popSheet = pushLayer(() => {}, true, sheet, { back: () => opener });
    const popDialog = pushLayer(() => {}, true, dialog, { back: () => s });
    expect(pastClosed(d)).toBe(d);   /* both open */
    popDialog();
    expect(pastClosed(d)).toBe(s);   /* the dialog closed (still connected while its exit runs): to the sheet's control */
    popSheet();
    expect(pastClosed(d)).toBe(opener);   /* and the sheet: on to the page */
    expect(pastClosed(opener)).toBe(opener);
    expect(pastClosed(null)).toBeNull();
    /* opened again: not closed any more */
    const again = pushLayer(() => {}, true, dialog);
    expect(pastClosed(d)).toBe(d);
    again(); opener.remove();
  });
  it('pastClosed: ways back that call it in turn and lead round two closed overlays end nowhere, without looping', () => {
    const one = html('<div><button id="x">x</button></div>'), x = one.querySelector('#x') as HTMLElement;
    const two = html('<div><button id="y">y</button></div>'), y = two.querySelector('#y') as HTMLElement;
    pushLayer(() => {}, false, one, { back: () => pastClosed(y) })();
    pushLayer(() => {}, false, two, { back: () => pastClosed(x) })();
    expect(pastClosed(x)).toBeNull();
    expect(pastClosed(y)).toBeNull();
  });
  /* #308: a way back that two closed overlays give each other leads nowhere, and does not loop */
  it('a way back that leads round two closed overlays stops, rather than focusing a control in either', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    const one = html('<div><button id="x">x</button></div>'), x = one.querySelector('#x') as HTMLElement;
    const two = html('<div><button id="y">y</button></div>'), y = two.querySelector('#y') as HTMLElement;
    const popOne = pushLayer(() => {}, false, one, { back: () => y });
    const popTwo = pushLayer(() => {}, false, two, { back: () => x });
    x.focus();
    const dialog = html('<div><button id="ok">ok</button></div>');
    const popDialog = pushLayer(() => {}, true, dialog); const relDialog = trapFocus(dialog);
    popOne(); popTwo();   /* both closed, still connected while their exits run */
    popDialog();
    expect(() => relDialog()).not.toThrow();
    expect([x, y]).not.toContain(document.activeElement);
    page.remove();
  });
  /* #308: an overlay opened again forgets the way back it had as it closed before; set aside (Activity) and removed,
     it is not taken for that earlier opening */
  it('an overlay re-opened and then set aside is not followed to the way back of its earlier opening', () => {
    const first = html('<button id="a">a</button>').firstElementChild as HTMLElement;
    const sheet = html('<div><button id="s">s</button></div>'), s = sheet.querySelector('#s') as HTMLElement;
    pushLayer(() => {}, true, sheet, { back: () => first })();   /* opened from `first`, closed */
    const again = pushLayer(() => {}, true, sheet);            /* opened again */
    const pop = html('<div><button id="q">q</button></div>'), q = pop.querySelector('#q') as HTMLElement;
    const popPop = pushLayer(() => {}, false, pop, { back: () => s });
    q.focus();
    const dialog = html('<div><button id="ok">ok</button></div>');
    const popDialog = pushLayer(() => {}, true, dialog); const relDialog = trapFocus(dialog);
    popPop();
    again.pause(true); again();   /* set aside, then taken down, as Activity does */
    popDialog(); relDialog();
    expect(document.activeElement).not.toBe(first);
  });
  it('…nor when the earlier registration goes while the later one still holds the element', () => {
    const first = html('<button id="a">a</button>').firstElementChild as HTMLElement;
    const sheet = html('<div><button id="s">s</button></div>'), s = sheet.querySelector('#s') as HTMLElement;
    const old = pushLayer(() => {}, true, sheet, { back: () => first });
    const again = pushLayer(() => {}, true, sheet);   /* registered again before the first went */
    const pop = html('<div><button id="q">q</button></div>'), q = pop.querySelector('#q') as HTMLElement;
    const popPop = pushLayer(() => {}, false, pop, { back: () => s });
    q.focus();
    const dialog = html('<div><button id="ok">ok</button></div>');
    const popDialog = pushLayer(() => {}, true, dialog); const relDialog = trapFocus(dialog);
    popPop();
    old();
    again.pause(true); again();
    popDialog(); relDialog();
    expect(document.activeElement).not.toBe(first);
  });
  it('an overlay closed while an earlier registration of its element is set aside still leaves its way back', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    const sheet = html('<div><button id="s">s</button></div>'), s = sheet.querySelector('#s') as HTMLElement;
    const old = pushLayer(() => {}, true, sheet);
    old.pause(true);                                     /* set aside (Activity) */
    const now = pushLayer(() => {}, true, sheet, { back: () => page });
    const pop = html('<div><button id="q">q</button></div>'), q = pop.querySelector('#q') as HTMLElement;
    const popPop = pushLayer(() => {}, false, pop, { back: () => s });
    q.focus();
    const dialog = html('<div><button id="ok">ok</button></div>');
    const popDialog = pushLayer(() => {}, true, dialog); const relDialog = trapFocus(dialog);
    popPop(); now(); old();   /* the popover and the sheet closed, the set-aside registration taken down */
    popDialog(); relDialog();
    expect(document.activeElement).toBe(page);
  });
  it('…also with its element removed from the page before the set-aside registration is taken down (#435)', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    const sheet = html('<div><button id="s">s</button></div>'), s = sheet.querySelector('#s') as HTMLElement;
    const old = pushLayer(() => {}, true, sheet, { back: () => null });
    old.pause(true);
    const now = pushLayer(() => {}, true, sheet, { back: () => page });
    sheet.remove();
    now(); old();   /* the newer one first, then the older, set aside */
    expect(pastClosed(s)).toBe(page);
  });
  for (const order of ['older first', 'newer first'] as const) it(`…and with both registrations set aside, taken down ${order} (#435)`, () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    const sheet = html('<div><button id="s">s</button></div>'), s = sheet.querySelector('#s') as HTMLElement;
    const old = pushLayer(() => {}, true, sheet, { back: () => null });
    old.pause(true);
    const now = pushLayer(() => {}, true, sheet, { back: () => page });
    now.pause(true);
    sheet.remove();
    if (order === 'older first') { old(); now(); } else { now(); old(); }
    expect(pastClosed(s)).toBe(page);
  });
  it('…and with the later one from another copy of this module (no sequence): not written over (#435)', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    const sheet = html('<div><button id="s">s</button></div>'), s = sheet.querySelector('#s') as HTMLElement;
    const old = pushLayer(() => {}, true, sheet, { back: () => null });
    old.pause(true);
    const now = pushLayer(() => {}, true, sheet, { back: () => page });
    sheet.remove();
    now();
    /* as another copy would have left it */
    const rec = (globalThis as unknown as Record<symbol, { gone: WeakMap<HTMLElement, { seq?: number }> }>)[Symbol.for('satin-glass.core.overlay')]!.gone.get(sheet);
    expect(rec).toBeTruthy(); delete rec!.seq;
    old();
    expect(pastClosed(s)).toBe(page);
  });
  it('a layer set aside whose overlay was closed while hidden is closed at once, and open again once reopened (#435)', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    const dialog = html('<div><button id="in">in</button></div>'), inner = dialog.querySelector('#in') as HTMLElement;
    const pop = pushLayer(() => {}, true, dialog, { back: () => page });
    pop.pause(true);
    expect(pastClosed(inner)).toBe(inner);   /* set aside (hidden) is not closed */
    retireHidden(dialog, true);
    expect(pastClosed(inner)).toBe(page);
    retireHidden(dialog, false);
    expect(pastClosed(inner)).toBe(inner);
    pop.pause(false); pop();
  });
  it('retiring an overlay closed while hidden leaves the hidden overlay around it open (#435)', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    const outer = html('<div id="o"><button id="beside">beside</button><div id="i"><button id="in">in</button></div></div>');
    const o = outer.querySelector('#o') as HTMLElement, i = outer.querySelector('#i') as HTMLElement;
    const popO = pushLayer(() => {}, true, o, { back: () => page });
    const popI = pushLayer(() => {}, true, i, { back: () => o.querySelector('#beside') });
    popO.pause(true); popI.pause(true);
    retireHidden(i, true);
    const beside = o.querySelector('#beside') as HTMLElement;
    expect(pastClosed(beside)).toBe(beside);
    expect(pastClosed(i.querySelector('#in') as HTMLElement)).toBe(beside);
    popI(); popO();
  });
  it('overlayAround: the layer whose element holds the node, not one that only shares its portal (#435)', () => {
    const host = html('<div id="a"><button id="in">in</button></div><div id="b"><button id="beside">beside</button></div>');
    const a = host.querySelector('#a') as HTMLElement, b = host.querySelector('#b') as HTMLElement;
    const pop = pushLayer(() => {}, true, a);
    expect(overlayAround(a.querySelector('#in')!)).toBe(a);
    expect(overlayAround(b.querySelector('#beside')!)).toBe(null);
    pop();
  });
  it('a layer set aside and taken down as its element leaves the page (an unmount) leaves its way back (#435)', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    const dialog = html('<div><button id="in">in</button></div>'), inner = dialog.querySelector('#in') as HTMLElement;
    const pop = pushLayer(() => {}, true, dialog, { back: () => page });
    pop.pause(true);   /* layout cleanup first */
    dialog.remove();
    pop();
    expect(pastClosed(inner)).toBe(page);
  });
  it('…but not one set aside and taken down while still in the page (an Activity hiding it, then a remount)', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    const dialog = html('<div><button id="in">in</button></div>'), inner = dialog.querySelector('#in') as HTMLElement;
    const pop = pushLayer(() => {}, true, dialog, { back: () => page });
    pop.pause(true);
    pop();
    expect(pastClosed(inner)).toBe(inner);
  });
  it('…also while that set-aside registration is still there as the focus goes back', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    const sheet = html('<div><button id="s">s</button></div>'), s = sheet.querySelector('#s') as HTMLElement;
    const old = pushLayer(() => {}, true, sheet);
    old.pause(true);
    const now = pushLayer(() => {}, true, sheet, { back: () => page });
    const pop = html('<div><button id="q">q</button></div>'), q = pop.querySelector('#q') as HTMLElement;
    const popPop = pushLayer(() => {}, false, pop, { back: () => s });
    q.focus();
    const dialog = html('<div><button id="ok">ok</button></div>');
    const popDialog = pushLayer(() => {}, true, dialog); const relDialog = trapFocus(dialog);
    popPop(); now();
    popDialog(); relDialog();
    expect(document.activeElement).toBe(page);
    old();
  });
  it('an opener in an overlay set aside and then opened again and closed is not where the focus goes back', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    const sheet = html('<div><button id="s">s</button></div>'), s = sheet.querySelector('#s') as HTMLElement;
    const old = pushLayer(() => {}, true, sheet, { back: () => page });
    s.focus();
    const dialog = html('<div><button id="ok">ok</button></div>');
    const popDialog = pushLayer(() => {}, true, dialog); const relDialog = trapFocus(dialog);   /* opened from `s` */
    old.pause(true);
    const now = pushLayer(() => {}, true, sheet, { back: () => page });
    now();   /* that sheet closed, its exit running: `s` still connected */
    popDialog(); relDialog();
    expect(document.activeElement).not.toBe(s);
    old();
  });
  /* #290: the sheet's control is still connected and takes focus while the sheet's exit runs */
  it('closing two modals together, gives the focus past an opener whose overlay has closed, to the one below it', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    page.focus();
    const sheet = html('<div><button id="b">b</button></div>'), b = sheet.querySelector('#b') as HTMLElement;
    const popSheet = pushLayer(() => {}, true, sheet); const relSheet = trapFocus(sheet, b);
    const dialog = html('<div><button id="ok">ok</button></div>');   /* beside the sheet, not inside it */
    const popDialog = pushLayer(() => {}, true, dialog); const relDialog = trapFocus(dialog);
    popSheet(); relSheet();   /* the confirmation closes both, the sheet first */
    popDialog(); relDialog();
    expect(document.activeElement).toBe(page);
  });
  it('still gives the focus back to an opener beside the closed overlay in one portal, or inside the trap\'s own panel', () => {
    /* beside an inline dialog in <main> (a layer matched by its portal, not by its element) */
    const main = html('<button id="p">p</button><section><button id="ok">ok</button></section>');
    const page = main.querySelector('#p') as HTMLElement, panel = main.querySelector('section') as HTMLElement;
    page.focus();
    let pop = pushLayer(() => {}, true, panel); let release = trapFocus(panel, main.querySelector('#ok'));
    pop(); release();
    expect(document.activeElement).toBe(page);
    /* the focus in a panel that stays: back to its own field */
    const field = document.createElement('input'); panel.prepend(field);
    field.focus();
    pop = pushLayer(() => {}, true, panel); release = trapFocus(panel, main.querySelector('#ok'));
    pop(); release();
    expect(document.activeElement).toBe(field);
  });
  it('an inline dialog inside a sheet that closed first gives the focus past the sheet\'s button', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    page.focus();
    const sheet = html('<div><button id="b">b</button><div id="d"><button id="ok">ok</button></div></div>');
    const b = sheet.querySelector('#b') as HTMLElement, inline = sheet.querySelector('#d') as HTMLElement;
    const popSheet = pushLayer(() => {}, true, sheet); const relSheet = trapFocus(sheet, b);
    const popDialog = pushLayer(() => {}, true, inline); const relDialog = trapFocus(inline);
    popSheet(); relSheet();   /* the sheet first, while the dialog inside it holds the focus */
    popDialog(); relDialog();
    expect(document.activeElement).toBe(page);
  });
  it('an opener in an overlay re-opened in its place (during its exit) still takes the focus back', () => {
    const page = html('<button id="p">p</button>').firstElementChild as HTMLElement;
    page.focus();
    const sheet = html('<div><button id="b">b</button></div>'), b = sheet.querySelector('#b') as HTMLElement;
    let popSheet = pushLayer(() => {}, true, sheet); const relSheet = trapFocus(sheet, b);
    const dialog = html('<div><button id="ok">ok</button></div>');
    const popDialog = pushLayer(() => {}, true, dialog); const relDialog = trapFocus(dialog);
    popSheet(); relSheet();
    popSheet = pushLayer(() => {}, true, sheet);   /* opened again, the same panel */
    popDialog(); relDialog();
    expect(document.activeElement).toBe(b);
    popSheet();
  });
  it('a dialog opened from a dialog that has itself closed goes back to the first one\'s opener', () => {
    const opener = html('<button id="o">o</button>').firstElementChild as HTMLElement;
    opener.focus();
    const sheet = html('<div><button id="row">row</button></div>');
    const popSheet = pushLayer(() => {}, true, sheet); const relSheet = trapFocus(sheet);
    const dialog = html('<div><button id="ok">ok</button></div>');
    const popDialog = pushLayer(() => {}, true, dialog); const relDialog = trapFocus(dialog);
    popSheet(); relSheet(); sheet.remove();
    popDialog(); relDialog();
    expect(document.activeElement).toBe(opener);
  });
  /* #291: a field inside the overlay that took the focus as it mounted (React's autoFocus runs before the overlay's
     layout effect sets up its trap) is not where the focus goes back to: the caller says what had it before */
  it('gives the focus back to `from`, what had it before the overlay opened, not to its own field focused on mounting', () => {
    const trigger = html('<button id="t">open</button>').firstElementChild as HTMLElement;
    trigger.focus();
    const sheet = html('<div><button id="close">close</button><input id="q"></div>');
    (sheet.querySelector('#q') as HTMLElement).focus();
    const pop = pushLayer(() => {}, true, sheet); const release = trapFocus(sheet, null, trigger);
    pop(); release();   /* still in the document: its exit runs */
    expect(document.activeElement).toBe(trigger);
  });
  it('takes no `from` inside the overlay or out of the document, nor the focus inside it as the trap begins', () => {
    for (const which of ['inside', 'gone', 'body'] as const) {
      const sheet = html('<div><input id="field"><button id="ok">ok</button></div>'), ok = sheet.querySelector('#ok') as HTMLElement;
      (sheet.querySelector('#field') as HTMLElement).focus();
      const from = which === 'inside' ? ok : which === 'gone' ? document.createElement('button') : document.body;
      const release = trapFocus(sheet, null, from);
      ok.focus();
      release();
      expect(document.activeElement, which).toBe(ok);   /* nowhere to go back to: left where it is */
      document.body.innerHTML = '';
    }
  });
  it('with a `from` that has gone, gives the focus back to what has it as the trap begins, outside the overlay', () => {
    /* a menu item opened it and the menu closed in the same commit; the menu gave its button the focus back */
    const button = html('<button id="more">more</button>').firstElementChild as HTMLElement;
    const item = document.createElement('button');
    button.focus();
    const dialog = html('<div><button id="ok">ok</button></div>');
    const pop = pushLayer(() => {}, true, dialog); const release = trapFocus(dialog, null, item);
    pop(); release();
    expect(document.activeElement).toBe(button);
  });
  it('prefers the focus outside the overlay as the trap begins to `from` (a popover opened beside it took it meanwhile)', () => {
    const trigger = html('<button id="t">open</button>').firstElementChild as HTMLElement;
    const pop = html('<div><button id="p">in popover</button></div>'), inPop = pop.querySelector('#p') as HTMLElement;
    inPop.focus();
    const dialog = html('<div><button id="ok">ok</button></div>');
    const layer = pushLayer(() => {}, true, dialog); const release = trapFocus(dialog, null, trigger);
    layer(); release();
    expect(document.activeElement).toBe(inPop);
  });
  it('takes neither a control pressed inside the overlay nor a `from` that cannot take the focus', () => {
    const trigger = html('<button id="t">open</button>').firstElementChild as HTMLElement;
    const sheet = html('<div><button id="in">in</button><input id="q"></div>'), inside = sheet.querySelector('#in') as HTMLElement;
    trigger.focus();
    inside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));   /* pressed a moment ago, inside it */
    (sheet.querySelector('#q') as HTMLElement).focus();
    const odd = document.body.appendChild(document.createElementNS('urn:test', 'x'));
    const layer = pushLayer(() => {}, true, sheet); const release = trapFocus(sheet, null, odd);
    (sheet.querySelector('#q') as HTMLElement).focus();
    expect(() => { layer(); release(); }).not.toThrow();
    expect(document.activeElement?.id).toBe('q');   /* nowhere to go back to: left where it is */
  });
  it('with `from` null (nothing had the focus), gives it back to the control pressed (Safari), else to none inside it', () => {
    for (const pressedFirst of [true, false]) {
      const trigger = html('<button id="t">open</button>').firstElementChild as HTMLElement;
      if (pressedFirst) trigger.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      else document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));   /* no control pressed */
      const sheet = html('<div><button id="close">close</button><input id="q"></div>'), q = sheet.querySelector('#q') as HTMLElement;
      q.focus();
      const pop = pushLayer(() => {}, true, sheet); const release = trapFocus(sheet, null, null);
      pop(); release();
      /* with no opener, the focus is left where it is (on the trap's first stop) until the sheet unmounts */
      if (pressedFirst) expect(document.activeElement).toBe(trigger);
      else expect(document.activeElement?.id).toBe('close');
      document.body.innerHTML = '';
    }
  });
});

describe('tabFrom', () => {
  it('outside a trap, the layer that holds the element decides', () => {
    const panel = html('<button id="p">p</button>');
    const tab = vi.fn(() => true);
    const pop = pushLayer(() => {}, false, panel, { inert: false, tab });
    expect(tabFrom(panel.querySelector('#p') as HTMLElement, true)).toBe(true);
    expect(tab).toHaveBeenCalledWith(panel.querySelector('#p'), true);
    pop();
    expect(tabFrom(panel.querySelector('#p') as HTMLElement)).toBe(false);
  });

  it('moves on from an element inside a trap, and leaves the rest to the browser', () => {
    const d = html('<button id="a">a</button><button id="b">b</button>');
    const outside = html('<button id="x">x</button>').firstElementChild as HTMLElement;
    const release = trapFocus(d);
    expect(tabFrom(d.querySelector('#b') as HTMLElement)).toBe(true);
    expect(document.activeElement?.id).toBe('a');   /* wraps inside the trap */
    expect(tabFrom(d.querySelector('#a') as HTMLElement, true)).toBe(true);
    expect(document.activeElement?.id).toBe('b');
    expect(tabFrom(outside)).toBe(false);
    release();
  });
});

describe('layer stack', () => {
  it('a press inside a layer opened above is not outside the one below', () => {
    const popover = html('<div>popover</div>'), list = html('<ul><li>option</li></ul>'), page = html('<p>page</p>');
    const a = pushLayer(() => {}, false, popover.firstElementChild as HTMLElement, { inert: false });
    const b = pushLayer(() => {}, false, list.firstElementChild as HTMLElement, { inert: false });
    expect(inLayerAbove(popover.firstElementChild as HTMLElement, list.querySelector('li'))).toBe(true);
    expect(inLayerAbove(popover.firstElementChild as HTMLElement, page)).toBe(false);
    expect(inLayerAbove(list.firstElementChild as HTMLElement, popover)).toBe(false);   /* below is not above */
    b(); a();
  });

  it('tells two panels mounted in one container apart', () => {
    const host = html('<div id="a"><button id="x">x</button></div><div id="b"><button id="y">y</button></div>');
    const a = host.querySelector('#a') as HTMLElement, b = host.querySelector('#b') as HTMLElement;
    const tabA = vi.fn(() => true), tabB = vi.fn(() => true);
    const popA = pushLayer(() => {}, false, a, { inert: false, tab: tabA }), popB = pushLayer(() => {}, false, b, { inert: false, tab: tabB });
    expect(inLayerAbove(a, a.querySelector('#x'))).toBe(false);   /* its own content, not the layer above's */
    expect(inLayerAbove(a, b.querySelector('#y'))).toBe(true);
    tabFrom(a.querySelector('#x') as HTMLElement);
    expect(tabA).toHaveBeenCalled(); expect(tabB).not.toHaveBeenCalled();
    popB(); popA();
  });

  /* a layer set aside while its overlay is hidden (Suspense): it keeps its place but locks, hides, takes and holds
     nothing, so the shown layers around it work as if it were not there; brought back, it is where it was (#79) */
  it('a paused layer keeps its place and does nothing until it is resumed', () => {
    const host = html('<div id="a"><button id="x">x</button></div><div id="b"><button id="y">y</button></div>');
    const app = document.createElement('main'); document.body.append(app);
    const a = host.querySelector('#a') as HTMLElement, b = host.querySelector('#b') as HTMLElement;
    const escA = vi.fn(), escB = vi.fn(), tabB = vi.fn(() => true);
    const popA = pushLayer(escA, true, a), popB = pushLayer(escB, true, b, { tab: tabB });
    expect(document.body.style.overflow).toBe('hidden');
    popB.pause(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(escB).not.toHaveBeenCalled(); expect(escA).toHaveBeenCalledTimes(1);   /* the shown one below takes it */
    expect(inLayerAbove(a, b.querySelector('#y'))).toBe(false);   /* it holds nothing while paused */
    expect(tabFrom(b.querySelector('#y') as HTMLElement)).toBe(false); expect(tabB).not.toHaveBeenCalled();
    popA.pause(true);
    expect(document.body.style.overflow).toBe('');
    expect(app.getAttribute('aria-hidden')).toBeNull();
    popA.pause(false); popB.pause(false);
    expect(document.body.style.overflow).toBe('hidden');
    expect(app.getAttribute('aria-hidden')).toBe('true');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(escB).toHaveBeenCalledTimes(1);   /* back on top, where it was */
    popB(); popA(); app.remove();
    expect(document.body.style.overflow).toBe('');
    expect(app.getAttribute('aria-hidden')).toBeNull();
  });
  it('a trap resumed takes the focus back, itself when nothing in it can', () => {
    const root = html('<div id="t"><button id="in">in</button></div><button id="out">out</button>');
    const t = root.querySelector('#t') as HTMLElement;
    const pop = pushLayer(() => {}, true, t);
    const trap = trapFocus(t);
    (root.querySelector('#out') as HTMLElement).focus();
    trap.resume();
    expect(document.activeElement).toBe(root.querySelector('#in'));
    root.querySelector('#in')!.remove();
    (root.querySelector('#out') as HTMLElement).focus();
    trap.resume();
    expect(document.activeElement).toBe(t);
    trap(); pop();
  });
  it('a trap resumed passes over a control that no longer takes the focus', () => {
    const root = html('<div id="t"><button id="a" data-autofocus>a</button><button id="b">b</button></div><button id="out">out</button>');
    const t = root.querySelector('#t') as HTMLElement, a = root.querySelector('#a') as HTMLButtonElement;
    const pop = pushLayer(() => {}, true, t);
    const trap = trapFocus(t);
    expect(document.activeElement).toBe(a);
    a.disabled = true;   /* disabled while hidden */
    (root.querySelector('#out') as HTMLElement).focus();
    trap.resume();
    expect(document.activeElement).toBe(root.querySelector('#b'));
    trap(); pop();
  });
  it('a trap resumed under a modal opened above it meanwhile leaves the focus to that one', () => {
    const root = html('<div id="t"><button id="in">in</button></div><div id="m"><button id="top">top</button></div>');
    const t = root.querySelector('#t') as HTMLElement, m = root.querySelector('#m') as HTMLElement;
    const pop = pushLayer(() => {}, true, t);
    const trap = trapFocus(t);
    pop.pause(true);
    const popM = pushLayer(() => {}, true, m);   /* opened while the first was hidden */
    (document.activeElement as HTMLElement | null)?.blur();
    pop.pause(false); trap.resume();
    expect(t.contains(document.activeElement)).toBe(false);
    popM(); trap(); pop();
  });
  /* #115: closed while hidden, under a modal opened meanwhile outside what was hidden: its opener lies under that
     modal (aria-hidden), so the focus goes into the modal, not back to the opener */
  it('a trap closed while hidden gives the focus to a modal opened above meanwhile, not to its opener', () => {
    /* each in its own portal, as an app's page and two overlays are */
    const opener = html('<button id="open">open</button>').firstElementChild as HTMLElement;
    const t = html('<div id="t"><button id="in">in</button></div>').firstElementChild as HTMLElement;
    const m = html('<div id="m"><button id="top">top</button></div>').firstElementChild as HTMLElement;
    opener.focus();
    const pop = pushLayer(() => {}, true, t);
    const trap = trapFocus(t);
    pop.pause(true);
    opener.focus();   /* hidden, it let the focus go; the same button opens the other modal */
    const popM = pushLayer(() => {}, true, m);
    const trapM = trapFocus(m);
    (document.activeElement as HTMLElement | null)?.blur();   /* on <body> (or still in the hidden panel) */
    trap(); pop(); t.remove();
    expect(document.activeElement).toBe(m.querySelector('#top'));
    trapM(); popM();
    expect(document.activeElement).toBe(opener);   /* that modal, closed, gives it back to the opener */
  });
  it('a trap closed while hidden goes home past a layer that only locks the scroll (it hides nothing)', () => {
    const opener = html('<button id="open">open</button>').firstElementChild as HTMLElement;
    const t = html('<div id="t"><button id="in">in</button></div>').firstElementChild as HTMLElement;
    const menu = html('<div id="menu"><button id="item">item</button></div>').firstElementChild as HTMLElement;
    opener.focus();
    const pop = pushLayer(() => {}, true, t);
    const trap = trapFocus(t);
    pop.pause(true);
    const popMenu = pushLayer(() => {}, true, menu, { inert: false });   /* a context menu: scroll lock only */
    (document.activeElement as HTMLElement | null)?.blur();
    trap(); pop();
    expect(document.activeElement).toBe(opener);
    popMenu();
  });
  it('the modal given the focus takes it where its own trap would: its chosen first stop', () => {
    const opener = html('<button id="open">open</button>').firstElementChild as HTMLElement;
    const t = html('<div id="t"><button id="in">in</button></div>').firstElementChild as HTMLElement;
    const m = html('<div id="m"><button id="del">delete</button><button id="cancel">cancel</button></div>').firstElementChild as HTMLElement;
    opener.focus();
    const pop = pushLayer(() => {}, true, t);
    const trap = trapFocus(t);
    pop.pause(true);
    const popM = pushLayer(() => {}, true, m);
    const trapM = trapFocus(m, m.querySelector<HTMLElement>('#cancel'));   /* an action sheet starts on Cancel */
    (document.activeElement as HTMLElement | null)?.blur();
    trap(); pop();
    expect(document.activeElement).toBe(m.querySelector('#cancel'));
    trapM(); popM();
  });
  it('a trap closed while a modal opened from inside it holds the focus leaves the focus there', () => {
    const opener = html('<button id="open">open</button>').firstElementChild as HTMLElement;
    const t = html('<div id="t"><button id="in">in</button><div id="c"><button id="c1">1</button><button id="c2">2</button></div></div>').firstElementChild as HTMLElement;
    const c = t.querySelector('#c') as HTMLElement;
    opener.focus();
    const pop = pushLayer(() => {}, true, t);
    const trap = trapFocus(t);
    const popC = pushLayer(() => {}, true, c);   /* an inline modal panel inside it, still open */
    const trapC = trapFocus(c);
    (c.querySelector('#c2') as HTMLElement).focus();
    trap(); pop();
    expect(document.activeElement).toBe(c.querySelector('#c2'));
    trapC(); popC();
  });
  it('a trap closed with the focus on <body> while an inline modal inside it is open, a dialog under both: the focus goes into the inline modal', () => {
    const D = html('<div id="d"><button id="d1">d1</button></div>').firstElementChild as HTMLElement;
    const pd = pushLayer(() => {}, true, D);   /* an older dialog under both */
    const opener = D.querySelector('#d1') as HTMLElement;
    opener.focus();
    const t = html('<div id="t"><button id="in">in</button><div id="c"><button id="c1">1</button></div></div>').firstElementChild as HTMLElement;
    const c = t.querySelector('#c') as HTMLElement;
    const pop = pushLayer(() => {}, true, t); const trap = trapFocus(t);
    const popC = pushLayer(() => {}, true, c); const trapC = trapFocus(c);
    (document.activeElement as HTMLElement | null)?.blur();
    trap(); pop();
    expect(c.contains(document.activeElement)).toBe(true);   /* not the older dialog, which the inline modal hides */
    trapC(); popC(); pd();
  });
  it('a modal hidden as a trap began and shown again since counts as opened since: the focus goes into it', () => {
    const opener = html('<button id="open">open</button>').firstElementChild as HTMLElement;
    const a = html('<div id="a"><button id="ain">a</button></div>').firstElementChild as HTMLElement;
    const b = html('<div id="b"><button id="bin">b</button></div>').firstElementChild as HTMLElement;
    const popA = pushLayer(() => {}, true, a);
    const trapA = trapFocus(a);
    popA.pause(true);
    opener.focus();
    const popB = pushLayer(() => {}, true, b);
    const trapB = trapFocus(b);   /* opened from the page while A was hidden */
    popA.pause(false); trapA.resume();   /* A shown again, over the page */
    (document.activeElement as HTMLElement | null)?.blur();
    popB(); trapB(); b.remove();
    expect(a.contains(document.activeElement)).toBe(true);
    popA(); trapA();
  });
  it('a release runs once: called again, it does not take a newer trap on the same root out', () => {
    const opener = html('<button id="open">open</button>').firstElementChild as HTMLElement;
    const t = html('<div id="t"><button id="x">x</button><button id="y">y</button></div>').firstElementChild as HTMLElement;
    opener.focus();
    const first = trapFocus(t);
    first();
    expect(document.activeElement).toBe(opener);
    const second = trapFocus(t);
    (t.querySelector('#y') as HTMLElement).focus();
    first();   /* the old release again */
    expect(document.activeElement).toBe(t.querySelector('#y'));
    expect(tabFrom(t.querySelector('#y') as HTMLElement)).toBe(true);   /* the newer trap still takes Tab */
    second();
  });
  it('a trap closed while a modal it opened is above still gives the focus home inside its own layer chain', () => {
    const opener = html('<button id="open">open</button>').firstElementChild as HTMLElement;
    const a = html('<div id="a"><button id="ain">a</button></div>').firstElementChild as HTMLElement;
    const b = html('<div id="b"><button id="bin">b</button></div>').firstElementChild as HTMLElement;
    opener.focus();
    const popA = pushLayer(() => {}, true, a);
    const trapA = trapFocus(a);
    const popB = pushLayer(() => {}, true, b);
    const trapB = trapFocus(b);   /* opened from inside A */
    trapB(); popB();
    expect(document.activeElement).toBe(a.querySelector('#ain'));
    trapA(); popA();
    expect(document.activeElement).toBe(opener);
  });
  it('an outer trap set up under a trap with focus, from a control of its own (#358): its own way back, the inner one\'s view of the modals shown since', () => {
    const page = html('<button id="a">A</button><button id="b">B</button>');
    const o = createLayerOrder(), i = createLayerOrder(o);
    const host = (ord: ReturnType<typeof createLayerOrder>, inner: string) => { const h = document.createElement('div'); document.body.appendChild(h); setLayerOrder(h, ord); h.innerHTML = inner; return h.firstElementChild as HTMLElement; };
    const outer = host(o, '<div id="o"><button id="oin">o</button><div id="m"><button id="min">m</button></div></div>');
    const inner = host(i, '<div id="i"><button id="iin">i</button></div>');
    const m = outer.querySelector('#m') as HTMLElement;
    (page.querySelector('#a') as HTMLElement).focus();
    const popI = pushLayer(() => {}, true, inner); const trapI = trapFocus(inner);
    expect(document.activeElement).toBe(inner.querySelector('#iin'));
    /* an inline modal inside the outer one, shown after the inner trap began */
    const popM = pushLayer(() => {}, true, m, { order: createLayerOrder(o) });
    const popO = pushLayer(() => {}, true, outer); const trapO = trapFocus(outer, undefined, page.querySelector('#b'));
    trapI(); popI();
    expect(m.contains(document.activeElement)).toBe(true);
    /* the outer trap let go while that modal stays: it keeps the focus */
    trapO();
    expect(m.contains(document.activeElement)).toBe(true);
    popM(); popO();
  });
  it('an outer trap set up under a trap with focus, from a control of its own, gives the focus back there (#358)', () => {
    const page = html('<button id="a">A</button><button id="b">B</button>');
    const o = createLayerOrder(), i = createLayerOrder(o);
    const host = (ord: ReturnType<typeof createLayerOrder>, inner: string) => { const h = document.createElement('div'); document.body.appendChild(h); setLayerOrder(h, ord); h.innerHTML = inner; return h.firstElementChild as HTMLElement; };
    const outer = host(o, '<div id="o"><button id="oin">o</button></div>');
    const inner = host(i, '<div id="i"><button id="iin">i</button></div>');
    (page.querySelector('#a') as HTMLElement).focus();
    const popI = pushLayer(() => {}, true, inner); const trapI = trapFocus(inner);
    const popO = pushLayer(() => {}, true, outer); const trapO = trapFocus(outer, undefined, page.querySelector('#b'));
    expect(document.activeElement).toBe(inner.querySelector('#iin'));
    trapI(); popI();
    expect(document.activeElement).toBe(outer.querySelector('#oin'));
    trapO(); popO();
    expect(document.activeElement).toBe(page.querySelector('#b'));
  });
  it('an outer trap set up under a trap with focus, with no opener named, keeps the inner one\'s way back over a recent press (#358 review)', () => {
    const page = html('<button id="a">A</button><button id="b">B</button>');
    const o = createLayerOrder(), i = createLayerOrder(o);
    const host = (ord: ReturnType<typeof createLayerOrder>, inner: string) => { const h = document.createElement('div'); document.body.appendChild(h); setLayerOrder(h, ord); h.innerHTML = inner; return h.firstElementChild as HTMLElement; };
    const outer = host(o, '<div id="o"><button id="oin">o</button></div>');
    const inner = host(i, '<div id="i"><button id="iin">i</button></div>');
    (page.querySelector('#b') as HTMLElement).dispatchEvent(new Event('pointerdown', { bubbles: true }));
    (page.querySelector('#a') as HTMLElement).focus();
    const popI = pushLayer(() => {}, true, inner); const trapI = trapFocus(inner);
    const popO = pushLayer(() => {}, true, outer); const trapO = trapFocus(outer);
    trapI(); popI();
    trapO(); popO();
    expect(document.activeElement).toBe(page.querySelector('#a'));
  });
  describe('an outer trap set up under a trap with focus (#358 review)', () => {
    const setup = (page: string) => {
      const p = html(page);
      const o = createLayerOrder(), i = createLayerOrder(o);
      const host = (ord: ReturnType<typeof createLayerOrder>, inner: string) => { const h = document.createElement('div'); document.body.appendChild(h); setLayerOrder(h, ord); h.innerHTML = inner; return h.firstElementChild as HTMLElement; };
      const outer = host(o, '<div id="o"><button id="oin">o</button></div>');
      const inner = host(i, '<div id="i"><button id="iin">i</button></div>');
      return { p, o, i, outer, inner };
    };
    it('from an SVG link: back to it', () => {
      const { p, outer, inner } = setup('<button id="a">A</button><svg><a id="b" href="#x" tabindex="0"><text>B</text></a></svg>');
      (p.querySelector('#a') as HTMLElement).focus();
      const popI = pushLayer(() => {}, true, inner); const trapI = trapFocus(inner);
      const popO = pushLayer(() => {}, true, outer); const trapO = trapFocus(outer, undefined, p.querySelector('#b'));
      trapI(); popI(); trapO(); popO();
      expect(document.activeElement).toBe(p.querySelector('#b'));
    });
    it('named from inside the trap above, a recent press elsewhere: the inner one\'s way back', () => {
      const { p, outer, inner } = setup('<button id="a">A</button><button id="b">B</button>');
      (p.querySelector('#a') as HTMLElement).focus();
      const popI = pushLayer(() => {}, true, inner); const trapI = trapFocus(inner);
      (p.querySelector('#b') as HTMLElement).dispatchEvent(new Event('pointerdown', { bubbles: true }));
      const popO = pushLayer(() => {}, true, outer); const trapO = trapFocus(outer, undefined, inner.querySelector('#iin'));
      trapI(); popI(); trapO(); popO();
      expect(document.activeElement).toBe(p.querySelector('#a'));
    });
    it('a third trap opened from the inner one, closed last: back to the outer one\'s own opener', () => {
      const { p, i, outer, inner } = setup('<button id="a">A</button><button id="b">B</button>');
      (p.querySelector('#a') as HTMLElement).focus();
      const popI = pushLayer(() => {}, true, inner); const trapI = trapFocus(inner);
      const popO = pushLayer(() => {}, true, outer); const trapO = trapFocus(outer, undefined, p.querySelector('#b'));
      const third = document.createElement('div'); third.innerHTML = '<button id="tin">t</button>';
      const th = document.createElement('div'); document.body.appendChild(th); setLayerOrder(th, createLayerOrder(i)); th.appendChild(third);
      const popT = pushLayer(() => {}, true, third); const trapT = trapFocus(third);
      expect(document.activeElement).toBe(third.querySelector('#tin'));
      trapI(); popI(); trapO(); popO();
      trapT(); popT();
      expect(document.activeElement).toBe(p.querySelector('#b'));
    });
  });
  it('a trap set up before its layer is still left out of Tab while that layer is paused', () => {
    const root = html('<div id="t"><button id="x">x</button><button id="y">y</button></div>');
    const t = root.querySelector('#t') as HTMLElement;
    const trap = trapFocus(t);
    const pop = pushLayer(() => {}, true, t);
    pop.pause(true);
    expect(tabFrom(root.querySelector('#x') as HTMLElement)).toBe(false);
    pop.pause(false);
    expect(tabFrom(root.querySelector('#x') as HTMLElement)).toBe(true);
    pop(); trap();
  });
  it('a paused layer beside a trap in the same portal leaves the trap taking Tab', () => {
    const host = html('<div id="s"><button>s</button></div><div id="t"><button id="x">x</button><button id="y">y</button></div>');
    const s = host.querySelector('#s') as HTMLElement, t = host.querySelector('#t') as HTMLElement;
    const popS = pushLayer(() => {}, false, s, { inert: false });
    const trap = trapFocus(t);
    popS.pause(true);
    expect(tabFrom(host.querySelector('#x') as HTMLElement)).toBe(true);
    trap(); popS();
  });
  it('a trap belongs to the nearest layer holding it, whichever was pushed last', () => {
    const host = html('<div id="o"><div id="i"><div id="t"><button id="x">x</button><button id="y">y</button></div></div></div>');
    const o = host.querySelector('#o') as HTMLElement, i = host.querySelector('#i') as HTMLElement, t = host.querySelector('#t') as HTMLElement;
    const popI = pushLayer(() => {}, false, i, { inert: false });
    const popO = pushLayer(() => {}, false, o, { inert: false });   /* the outer one pushed after */
    const trap = trapFocus(t);
    popI.pause(true);
    expect(tabFrom(host.querySelector('#x') as HTMLElement)).toBe(false);
    trap(); popO(); popI();
  });
  it('a paused layer inside a trap leaves the trap taking Tab', () => {
    /* a core user's inline (not portalled) panel inside a dialog, set aside while the dialog stays shown */
    const root = html('<div id="t"><button id="x">x</button><div id="c"><button id="y">y</button></div><button id="z">z</button></div>');
    const t = root.querySelector('#t') as HTMLElement, c = root.querySelector('#c') as HTMLElement;
    const pop = pushLayer(() => {}, true, t);
    const trap = trapFocus(t);
    const popC = pushLayer(() => {}, false, c, { inert: false });
    popC.pause(true);
    expect(tabFrom(root.querySelector('#x') as HTMLElement)).toBe(true);
    expect(document.activeElement).toBe(root.querySelector('#y'));
    popC(); trap(); pop();
  });

  it('Escape that ends an IME composition does not close the top layer', () => {
    const esc = vi.fn();
    const pop = pushLayer(esc, false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 229 } as KeyboardEventInit));
    expect(esc).not.toHaveBeenCalled();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(esc).toHaveBeenCalledTimes(1);
    pop();
  });

  it('Escape already taken by what has the focus (preventDefault) does not close the top layer too', () => {
    const esc = vi.fn();
    const dialog = html('<input id="f">'), f = dialog.querySelector('#f') as HTMLInputElement;
    const pop = pushLayer(esc, true, dialog);
    const own = (e: KeyboardEvent) => { if (e.key === 'Escape') e.preventDefault(); };   /* a combobox putting its text back */
    f.addEventListener('keydown', own);
    f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(esc).not.toHaveBeenCalled();
    f.removeEventListener('keydown', own);
    f.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(esc).toHaveBeenCalledTimes(1);
    pop();
  });

  it('a modal hides an app that holds a live region; a live region or the toaster at the top of <body> stays', () => {
    const app = html('<main><span aria-live="polite"></span></main>');
    const live = html(''); live.setAttribute('aria-live', 'polite');
    const toasts = html('<div class="sg-toaster"></div>'); toasts.className = 'sg-portal sg-portal--toasts';
    const dialog = html('<div role="dialog"></div>');
    const pop = pushLayer(() => {}, true, dialog.firstElementChild as HTMLElement);
    expect(app.getAttribute('aria-hidden')).toBe('true');
    expect(live.hasAttribute('aria-hidden')).toBe(false);
    expect(toasts.hasAttribute('aria-hidden')).toBe(false);
    expect(dialog.hasAttribute('aria-hidden')).toBe(false);
    pop();
    expect(app.hasAttribute('aria-hidden')).toBe(false);
  });
});

/* a modal trap keeps the focus at the document's level, not only Tab inside it: a control taken out with the focus
   on it, or a script focusing the page, leaves the focus outside, where the next Tab reaches the page under it */
describe('a modal trap holds the focus', () => {
  /* the microtasks, and a frame and the task after it (a removed control's focus is given back then) */
  const flush = () => new Promise<void>((r) => requestAnimationFrame(() => setTimeout(() => setTimeout(r, 0), 0)));
  const setup = (before?: () => void) => {
    const page = html('<button id="p">p</button>');
    before?.();
    const portal = html('<div id="d"><button id="a">a</button><div id="step"><button id="b">b</button></div><button id="c">c</button></div>');
    const d = portal.querySelector('#d') as HTMLElement;
    (page.querySelector('#p') as HTMLElement).focus();
    const pop = pushLayer(() => {}, true, d);
    const trap = trapFocus(d);
    return { page, portal, d, pop, trap, $: (id: string) => document.getElementById(id) as HTMLElement };
  };

  it('takes the focus back into the trap when the focused control is removed', async () => {
    const { d, pop, trap, $ } = setup();
    $('b').focus();
    $('step').remove();   /* a wizard's step replaced */
    expect(document.activeElement).toBe(document.body);
    await flush();
    expect(document.activeElement).toBe($('a'));   /* the first stop: the control that had it is gone */
    expect(d.contains(document.activeElement)).toBe(true);
    pop(); trap();
  });

  it('gives the focus back while the content goes on changing (a ticking clock)', async () => {
    const { d, pop, trap, $ } = setup();
    $('b').focus();
    $('step').remove();
    let back = false;
    for (let k = 0; k < 200 && !back; k++) {
      d.append(document.createElement('span'));
      await new Promise((r) => setTimeout(r, 0));
      back = document.activeElement === $('a');
    }
    expect(back).toBe(true);
    pop(); trap();
  });

  it('takes Tab into the trap while the focus is lost and not yet given back', () => {
    const { pop, trap, $ } = setup();
    $('b').focus();
    $('step').remove();
    expect(document.activeElement).toBe(document.body);
    const e = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    document.body.dispatchEvent(e);
    expect([e.defaultPrevented, document.activeElement]).toEqual([true, $('a')]);
    pop(); trap();
  });

  it('takes Tab to the panel itself when no stop is left in it', () => {
    const page = html('<button id="p">p</button>'), portal = html('<div id="d"><div id="w"><button id="a">a</button></div></div>');
    const d = portal.querySelector('#d') as HTMLElement;
    (page.firstElementChild as HTMLElement).focus();
    const pop = pushLayer(() => {}, true, d), trap = trapFocus(d);
    d.querySelector('#w')!.remove();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(d);
    pop(); trap();
  });

  it('leaves the focus alone when something else in the trap is removed', async () => {
    const { pop, trap, $ } = setup();
    $('c').focus();
    $('step').remove();   /* not the focused control */
    await flush();
    expect(document.activeElement).toBe($('c'));
    pop(); trap();
  });

  it('does not chase a focus handler in the trap that sends the focus back to the page', async () => {
    const { pop, trap, $ } = setup();
    $('c').focus();
    let sent = 0;
    const away = () => { if (sent++ < 50) $('p').focus(); };
    const all = ['a', 'b', 'c', 'd'].map($);
    for (const b of all) b.addEventListener('focus', away);   /* every stop and the panel: none keeps it */
    $('p').focus();
    await flush();
    const n = sent;   /* each tried once as the focus came back (the last stop first), then left where they sent it */
    expect(n).toBeLessThanOrEqual(5);
    await flush();
    expect(sent).toBe(n);
    for (const b of all) b.removeEventListener('focus', away);
    pop(); trap();
  });

  it('gives up, until the next task, on a script that keeps sending the focus back to the page a microtask at a time', async () => {
    const { pop, trap, $ } = setup();
    $('c').focus();
    let sent = 0;
    const away = () => { if (sent < 100) queueMicrotask(() => { sent++; $('p').focus(); }); };
    $('c').addEventListener('focus', away);
    $('p').focus();
    await flush();
    expect(sent).toBeLessThanOrEqual(3);
    $('c').removeEventListener('focus', away);
    pop(); trap();
  });

  it('remembers the control a document listener before it moved the focus on to', async () => {
    const away = (e: Event) => { if ((e.target as HTMLElement).id === 'a') document.getElementById('b')!.focus(); };
    document.addEventListener('focusin', away, true);   /* set up before the trap */
    const { pop, trap, $ } = setup();
    $('c').focus(); $('a').focus();
    expect(document.activeElement).toBe($('b'));
    document.removeEventListener('focusin', away, true);
    await flush();
    $('step').remove();   /* b, the focused one */
    await flush();
    expect(document.activeElement).toBe($('a'));
    pop(); trap();
  });

  it('remembers the control a focusin handler moved the focus on to, not the one it left', async () => {
    const { pop, trap, $ } = setup();
    $('a').addEventListener('focusin', () => $('b').focus(), { once: true });
    $('c').focus(); $('a').focus();
    expect(document.activeElement).toBe($('b'));
    await flush();
    $('step').remove();   /* b, the focused one */
    await flush();
    expect(document.activeElement).toBe($('a'));
    pop(); trap();
  });

  it('takes the focus back from the page where the first stop\'s focus handler sent it as the trap began', async () => {
    const page = html('<button id="p">p</button>'), portal = html('<div id="d"><button id="a">a</button><button id="b">b</button></div>');
    const d = portal.querySelector('#d') as HTMLElement, a = d.querySelector('#a') as HTMLElement;
    a.addEventListener('focus', () => (page.firstElementChild as HTMLElement).focus(), { once: true });
    const pop = pushLayer(() => {}, true, d), trap = trapFocus(d);
    expect(document.activeElement?.id).toBe('p');
    await flush();
    expect(document.activeElement).toBe(a);
    pop(); trap();
  });

  it('knows the focused control removed when it stopped the focus event on its way up', async () => {
    const { pop, trap, $ } = setup();
    $('b').addEventListener('focusin', (e) => e.stopPropagation());
    $('b').focus();
    $('step').remove();
    await flush();
    expect(document.activeElement).toBe($('a'));
    pop(); trap();
  });

  it('knows the focused control removed when it stopped the focus event inside a shadow root', async () => {
    const { pop, trap, $ } = setup();
    const host = document.createElement('div'); $('d').append(host);
    const sr = host.attachShadow({ mode: 'open' }); sr.innerHTML = '<button id="i1">1</button><button id="i2">2</button>';
    const [i1, i2] = [sr.getElementById('i1') as HTMLElement, sr.getElementById('i2') as HTMLElement];
    i2.addEventListener('focusin', (e) => e.stopPropagation());
    i1.focus(); i2.focus();   /* a move inside the shadow root: the document does not hear it */
    await flush();
    i2.remove();
    await flush();
    expect(document.activeElement).toBe($('a'));
    pop(); trap();
  });

  it('knows the focused control removed by its own focus handler', async () => {
    const { pop, trap, $ } = setup();
    $('b').addEventListener('focus', () => $('step').remove(), { once: true });
    $('b').focus();
    expect(document.activeElement).toBe(document.body);
    await flush();
    expect(document.activeElement).toBe($('a'));
    pop(); trap();
  });

  it('gives the focus back when the stop the trap began on takes itself out as it is focused', async () => {
    const page = html('<button id="p">p</button>'), portal = html('<div id="d"><div id="w"><button id="a">a</button></div><button id="b">b</button></div>');
    const d = portal.querySelector('#d') as HTMLElement, a = d.querySelector('#a') as HTMLElement;
    (page.firstElementChild as HTMLElement).focus();
    a.addEventListener('focus', () => d.querySelector('#w')!.remove(), { once: true });
    const pop = pushLayer(() => {}, true, d), trap = trapFocus(d, a);
    expect(document.activeElement).toBe(document.body);
    await flush();
    expect(document.activeElement?.id).toBe('b');
    pop(); trap();
  });

  it('still holds the page when a registration of its panel above it is set aside', async () => {
    const { d, pop, trap, $ } = setup();
    const again = pushLayer(() => {}, true, d);   /* the same panel registered again, then hidden (paused) */
    again.pause(true);
    $('c').focus();
    $('p').focus();
    await flush();
    expect(document.activeElement).toBe($('c'));
    again(); pop(); trap();
  });

  it('is not handed to a trap whose own layer is set aside: an inline panel inside it, or one beside it in its portal', async () => {
    const { d, pop, trap, $ } = setup();
    const inline = document.createElement('div'); inline.innerHTML = '<button id="i">i</button>'; d.append(inline);
    const beside = document.createElement('div'); beside.innerHTML = '<button id="s">s</button>'; d.parentElement!.append(beside);
    const popI = pushLayer(() => {}, false, inline, { inert: false }), trapI = trapFocus(inline);
    const popS = pushLayer(() => {}, false, beside, { inert: false }), trapS = trapFocus(beside);
    popI.pause(true); popS.pause(true);   /* both hidden for now, their traps set up after the dialog's */
    $('c').focus();
    $('p').focus();
    await flush();
    expect(document.activeElement).toBe($('c'));
    trapS(); popS(); trapI(); popI();
    /* nor to a trap in no layer that shares the dialog's portal (a core user's own panel) */
    const own = document.createElement('div'); own.innerHTML = '<button id="o">o</button>'; d.parentElement!.append(own);
    const trapO = trapFocus(own);
    $('c').focus();
    $('p').focus();
    await flush();
    expect(document.activeElement).toBe($('c'));
    trapO(); pop(); trap();
  });

  it('knows a focused SVG link removed, also one the trap began on', async () => {
    const { d, pop, trap, $ } = setup();
    d.insertAdjacentHTML('beforeend', '<svg><a id="g" href="#x"><text>g</text></a></svg>');
    const g = d.querySelector('#g') as unknown as HTMLElement;
    g.focus();
    expect(document.activeElement).toBe(g);
    await flush();   /* its own arrival, seen */
    g.closest('svg')!.remove();
    await flush();
    expect(document.activeElement).toBe($('a'));
    pop(); trap();
    const portal = html('<div><svg><a id="g2" href="#x"><text>g</text></a></svg><button id="z">z</button></div>');
    const d2 = portal.firstElementChild as HTMLElement, g2 = d2.querySelector('#g2') as unknown as HTMLElement;
    const pop2 = pushLayer(() => {}, true, d2), trap2 = trapFocus(d2, g2);
    expect(document.activeElement).toBe(g2);
    await flush();
    g2.closest('svg')!.remove();
    await flush();
    expect(document.activeElement).toBe($('z'));
    pop2(); trap2();
  });

  it('is held by the newest setup in the top layer, also after an older one on the same root is let go', async () => {
    const portal = html('<div id="d"><div id="r1"><button id="x">x</button></div><div id="r2"><button id="y">y</button></div></div>');
    const page = html('<button id="p">p</button>');
    const d = portal.querySelector('#d') as HTMLElement, r1 = d.querySelector('#r1') as HTMLElement, r2 = d.querySelector('#r2') as HTMLElement;
    const pop = pushLayer(() => {}, true, d);
    const a1 = trapFocus(r1), b = trapFocus(r2), a2 = trapFocus(r1);
    a1();   /* the older setup on r1 */
    (page.querySelector('#p') as HTMLElement).focus();
    await flush();
    expect(document.activeElement?.id).toBe('x');   /* r1's newer setup, not r2's */
    a2(); b(); pop();
  });

  it('waits a frame after the latest loss, so a control that gives the focus back itself on the next frame does', async () => {
    const { d, pop, trap, $ } = setup();
    $('b').focus();
    $('step').remove();   /* lost once */
    await Promise.resolve();
    const x = document.createElement('button'); x.textContent = 'x'; d.append(x);
    x.focus(); x.remove();   /* another control took it, and went too: its owner gives it back a frame later, if lost,
                                asking for that frame only after a microtask */
    queueMicrotask(() => queueMicrotask(() => requestAnimationFrame(() => { if (document.activeElement === document.body) $('c').focus(); })));
    await flush();
    expect(document.activeElement).toBe($('c'));
    pop(); trap();
  });

  it('gives up on a control that is moved each time it takes the focus (rendered again, a moment later)', async () => {
    const { d, pop, trap, $ } = setup();
    let moved = 0;
    const move = (e: Event) => { const el = e.currentTarget as HTMLElement; if (moved++ < 50) queueMicrotask(() => d.append(el)); };
    $('b').addEventListener('focus', move);
    $('b').focus();
    for (let k = 0; k < 10; k++) await flush();
    expect(moved).toBeLessThanOrEqual(4);   /* its own, and three given back */
    $('b').removeEventListener('focus', move);
    /* the reader goes on: a later loss is given back again */
    $('c').focus();
    $('c').remove();
    await flush();
    expect(d.contains(document.activeElement)).toBe(true);
    pop(); trap();
  });

  it('puts the focus back on the focused control when it is moved (taken out and put back)', async () => {
    const { d, pop, trap, $ } = setup();
    $('b').focus();
    d.append($('b'));   /* a list sorted again */
    await flush();
    expect(document.activeElement).toBe($('b'));
    pop(); trap();
  });

  it('takes the focus back from a control on the page a script focused, to the control that had it', async () => {
    const { pop, trap, $ } = setup();
    $('c').focus();
    $('p').focus();
    await flush();   /* once the task that moved it is done */
    expect(document.activeElement).toBe($('c'));
    pop(); trap();
  });

  it('lets the focus go to a layer opened above it, the toaster and live regions', async () => {
    /* there before the modal: what it leaves out of what it hides */
    const { pop, trap, $ } = setup(() => {
      const toasts = html('<div class="sg-toaster"><button id="t">undo</button></div>'); toasts.className = 'sg-portal sg-portal--toasts';
      const live = html('<button id="l">retry</button>'); live.setAttribute('role', 'status');
    });
    expect($('p').closest('[aria-hidden="true"]')).not.toBeNull();   /* the page is hidden, these are not */
    const menu = html('<button id="m">m</button>');
    const popM = pushLayer(() => {}, false, menu, { inert: false });
    $('m').focus(); await flush();
    expect(document.activeElement).toBe($('m'));
    $('t').focus(); await flush();
    expect(document.activeElement).toBe($('t'));
    $('l').focus(); await flush();
    expect(document.activeElement).toBe($('l'));
    popM(); pop(); trap();
  });

  /* a panel of another library's, opened from the modal into <body> (#768) */
  const hidden = (e: Element) => e.getAttribute('aria-hidden') === 'true';
  it('leaves what joined <body> since it opened exposed, whatever opens and closes above it', async () => {
    const { page, pop, trap, $ } = setup();
    const picker = html('<input id="day">');
    const menu = html('<button id="m">m</button>'), popM = pushLayer(() => {}, false, menu, { inert: false });
    expect([hidden(picker), hidden(page)]).toEqual([false, true]);
    $('day').focus(); await flush();
    expect(document.activeElement).toBe($('day'));
    popM(); await flush();
    expect(hidden(picker)).toBe(false); expect(document.activeElement).toBe($('day'));
    /* moved within <body>, it is still the same one; what stands in for it is new, and over the modal too */
    document.body.prepend(picker); const other = html('<input>'); pushLayer(() => {}, false, menu, { inert: false })();
    expect([hidden(picker), hidden(other)]).toEqual([false, false]);
    /* a part of the page there from the start is still taken back from */
    $('p').focus(); await flush(); expect($('d').contains(document.activeElement)).toBe(true);
    pop(); trap(); expect([picker, other, page].map(hidden)).toEqual([false, false, false]);
  });
  it('a modal opened after it has it underneath, until that one closes', () => {
    const { pop, trap } = setup();
    const picker = html('<input>'), second = html('<div><button>x</button></div>'), pop2 = pushLayer(() => {}, true, second);
    expect(hidden(picker)).toBe(true);
    pop2(); expect(hidden(picker)).toBe(false);
    pop(); trap();
  });
  it('set aside and shown again, by its removal or by a new layer of the same opening, it keeps what was over it; opened again, it starts anew', () => {
    const order = createLayerOrder(), page = html('<p>page</p>'), portal = html('<div><button>a</button></div>'); setLayerOrder(portal, order);
    let pop = pushLayer(() => {}, true, portal.firstElementChild as HTMLElement);
    const picker = html('<input>');
    pop.pause(true); const meanwhile = html('<p>came while it was hidden</p>'); pop.pause(false);
    expect([page, picker, meanwhile].map(hidden)).toEqual([true, false, true]);
    pop.pause(true); pop(); const again = html('<p>and this</p>');
    pop = pushLayer(() => {}, true, portal.firstElementChild as HTMLElement);
    expect([page, picker, meanwhile, again].map(hidden)).toEqual([true, false, true, true]);
    pop(); pop = pushLayer(() => {}, true, portal.firstElementChild as HTMLElement);
    expect(hidden(picker)).toBe(true);
    pop();
  });
  it('the order given to the portal after its layer was pushed (as React runs effects): the same', () => {
    const order = createLayerOrder(), portal = html('<div><button>a</button></div>'), el = portal.firstElementChild as HTMLElement;
    let pop = pushLayer(() => {}, true, el); setLayerOrder(portal, order);
    const picker = html('<input>');
    pop.pause(true); pop(); setLayerOrder(portal, null);
    pop = pushLayer(() => {}, true, el); setLayerOrder(portal, order);
    expect(hidden(picker)).toBe(false);
    pop();
  });
  it('two layers of one opening: set aside only once neither is shown; closed, though a layer that hides nothing goes on, the next starts anew', () => {
    const order = createLayerOrder(), portal = html('<div></div><div></div><div></div>'); setLayerOrder(portal, order);
    const [a, b, c] = Array.from(portal.children) as HTMLElement[];
    const popA = pushLayer(() => {}, true, a), popB = pushLayer(() => {}, true, b), popC = pushLayer(() => {}, false, c, { inert: false });
    popA.pause(true); const picker = html('<input>'); popA.pause(false);
    expect(hidden(picker)).toBe(false);
    popA.pause(true); popB.pause(true); setLayerOrder(portal, order); const page = html('<p>page</p>'); popA.pause(false);
    expect([picker, page].map(hidden)).toEqual([false, true]);
    popA(); popB.pause(false); popB();
    const again = pushLayer(() => {}, true, a); expect(hidden(picker)).toBe(true);
    again(); popC();
  });
  it('a layer pushed before its portal is in <body>: what is there once it is, is under it', () => {
    const portal = document.createElement('div'); portal.innerHTML = '<div></div>';
    const pop = pushLayer(() => {}, true, portal.firstElementChild as HTMLElement);
    const page = html('<p>page</p>'); document.body.append(portal); setLayerOrder(portal, createLayerOrder());
    expect(hidden(page)).toBe(true); pop();
  });
  it('a portal put in <body> after its layer was pushed is the library\'s all the same as it closes', () => {
    const { pop, trap } = setup();
    const late = document.createElement('div'); late.innerHTML = '<div></div>';
    const popL = pushLayer(() => {}, false, late.firstElementChild as HTMLElement, { inert: false }); document.body.append(late); popL();
    expect(hidden(late)).toBe(true); pop(); trap();
  });
  it('an order its portal gave up while shown keeps nothing for the next opening', () => {
    const order = createLayerOrder(), portal = html('<div></div>'), el = portal.firstElementChild as HTMLElement; setLayerOrder(portal, order);
    let pop = pushLayer(() => {}, true, el); const picker = html('<input>'); setLayerOrder(portal, null);
    expect(hidden(picker)).toBe(false);
    pop(); setLayerOrder(portal, order); pop = pushLayer(() => {}, true, el);
    expect(hidden(picker)).toBe(true); pop();
  });
  it('a portal of the library\'s with no layer shown is hidden as before, unlike another library\'s', () => {
    const { pop, trap } = setup(); const foreign = html('<input>');
    const plain = html('<i></i>'); plain.className = 'sg-portal';
    const left = html('<div></div>'), popL = pushLayer(() => {}, false, left.firstElementChild as HTMLElement, { inert: false }); popL();
    expect([plain, left, foreign].map(hidden)).toEqual([true, true, false]);
    pop(); trap();
  });

  it('lets an overlay opened above it take the focus before its layer is pushed (its trap first, an autoFocus field)', async () => {
    const { pop, trap, $ } = setup();
    pop.pause(true); const sheet = html('<input id="s0"><button id="s1">s1</button>'); pop.pause(false);   /* the sheet's portal is there as the page is hidden again */
    expect(sheet.getAttribute('aria-hidden')).toBe('true');
    $('s0').focus();   /* an autoFocus field as it mounts */
    const trapS = trapFocus(sheet, $('s0')), popS = pushLayer(() => {}, true, sheet);
    await flush();
    expect(document.activeElement).toBe($('s0'));
    $('a').focus();   /* now under the sheet */
    await flush();
    expect(document.activeElement).toBe($('s0'));
    popS(); trapS(); pop(); trap();
  });

  it('takes the focus back when the focused control inside a shadow root in the trap is removed', async () => {
    const { pop, trap, $ } = setup();
    const host = document.createElement('div'); $('d').append(host);
    const sr = host.attachShadow({ mode: 'open' }); sr.innerHTML = '<button id="in">in</button>';
    const inner = sr.getElementById('in') as HTMLElement;
    inner.focus();
    expect(sr.activeElement).toBe(inner);
    await flush();   /* the host's own arrival, seen */
    inner.remove();
    await flush();
    expect(document.activeElement).toBe($('a'));
    pop(); trap();
  });

  it('holds nothing once released, under a modal opened above it, or set aside', async () => {
    const { pop, trap, $ } = setup();
    /* a modal above (an action sheet from the dialog) holds the page now: its trap, not this one */
    const sheet = html('<button id="s1">s1</button><button id="s2">s2</button>');
    const popS = pushLayer(() => {}, true, sheet), trapS = trapFocus(sheet);
    $('s2').focus();
    $('a').focus();   /* the dialog is under the sheet, hidden: back to the sheet */
    await flush();
    expect(document.activeElement).toBe($('s2'));
    popS(); trapS();
    $('a').focus();
    pop.pause(true);   /* hidden (Activity): nothing hides the page */
    $('p').focus(); await flush();
    expect(document.activeElement).toBe($('p'));
    pop.pause(false);
    trap.resume();
    pop(); trap();
    $('p').focus(); await flush();
    expect(document.activeElement).toBe($('p'));
  });

  it('leaves a trap outside any layer (a core user\'s own panel) as it was', async () => {
    const page = html('<button id="p">p</button>'), panel = html('<button id="x">x</button>');
    const trap = trapFocus(panel);
    (page.querySelector('#p') as HTMLElement).focus(); await flush();
    expect(document.activeElement?.id).toBe('p');
    trap();
  });
});

/* the order of layers by their openings (#104): an overlay opened inside another is above it whatever the order its
   layers register in, unrelated ones keep the order they were opened in, and a layer set aside and pushed again
   comes back to its place */
describe('layer order', () => {
  const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  it('puts a child above its parent when the child registers first, and keeps unrelated openings in order', () => {
    const got: string[] = [];
    const a = createLayerOrder(), a1 = createLayerOrder(a), a2 = createLayerOrder(a1), b = createLayerOrder();
    const host = (o: ReturnType<typeof createLayerOrder>) => { const h = document.createElement('div'); document.body.appendChild(h); setLayerOrder(h, o); const el = document.createElement('div'); h.appendChild(el); return el; };
    /* the grandchild, then its parent, then the root register (React connects children first) */
    const pa2 = pushLayer(() => got.push('a2'), false, host(a2));
    const pa1 = pushLayer(() => got.push('a1'), false, host(a1));
    const pa = pushLayer(() => got.push('a'), true, host(a));
    const pb = pushLayer(() => got.push('b'), true, null, { order: b });   /* opened after: on top */
    esc(); pb();
    esc(); pa2();
    esc(); pa1();
    esc(); pa();
    expect(got).toEqual(['b', 'a2', 'a1', 'a']);
  });
  it('brings a layer set aside and pushed again for the same opening back to its place, under one opened since', () => {
    const got: string[] = [];
    const a = createLayerOrder(), a1 = createLayerOrder(a);
    let pa = pushLayer(() => got.push('a'), true, null, { order: a });
    let pa1 = pushLayer(() => got.push('a1'), true, null, { order: a1 });
    pa1.pause(true); pa.pause(true); pa1(); pa();   /* both hidden, then taken down (an Activity hiding them) */
    const pc = pushLayer(() => got.push('c'), true);   /* an unrelated one opened meanwhile, without an order */
    pa1 = pushLayer(() => got.push('a1'), true, null, { order: a1 });   /* shown again, child first */
    pa = pushLayer(() => got.push('a'), true, null, { order: a });
    esc(); pc(); esc(); pa1(); esc(); pa();
    expect(got).toEqual(['c', 'a1', 'a']);
  });
  /* an opening whose layers were all removed was closed: its next layer is a new opening (#147 review) */
  it('puts an opening closed and pushed again above one opened since (a long-lived portal, a tooltip shown again)', () => {
    const got: string[] = [];
    const a = createLayerOrder();
    let pa = pushLayer(() => got.push('a'), false, null, { order: a });
    pa();
    const pd = pushLayer(() => got.push('d'), true, null, { order: createLayerOrder() });   /* a dialog opened since */
    pa = pushLayer(() => got.push('a'), false, null, { order: a });
    esc(); pa(); esc(); pd();
    expect(got).toEqual(['a', 'd']);
  });
  it('keeps the rank of an opening that never had a layer: a parent ranked by its child stays under it', () => {
    const got: string[] = [];
    const a = createLayerOrder(), a1 = createLayerOrder(a);
    const pa1 = pushLayer(() => got.push('a1'), false, null, { order: a1 });   /* ranks a, then a1 */
    const pa = pushLayer(() => got.push('a'), false, null, { order: a });
    esc(); pa1(); esc(); pa();
    expect(got).toEqual(['a1', 'a']);
  });
  it('keeps an opening with a layer still pushed in its place when another of its layers goes and comes back', () => {
    const got: string[] = [];
    const a = createLayerOrder();
    const pa = pushLayer(() => got.push('a'), false, null, { order: a });
    let pa2 = pushLayer(() => {}, false, null, { order: a });
    const pd = pushLayer(() => got.push('d'), false, null, { order: createLayerOrder() });
    pa2(); pa2 = pushLayer(() => got.push('a2'), false, null, { order: a });
    esc(); pd(); esc(); pa2(); esc(); pa();
    expect(got).toEqual(['d', 'a2', 'a']);
  });
  it('a portal whose order is forgotten leaves its layers out of that opening', () => {
    document.body.innerHTML = '';
    const got: string[] = [];
    const h = document.createElement('div'), el = document.createElement('div'); h.appendChild(el); document.body.appendChild(h);
    const a = createLayerOrder();
    setLayerOrder(h, a);
    const ph = pushLayer(() => got.push('h'), false, el);
    setLayerOrder(h, null);
    /* the opening closed and pushed again: renewed, without carrying the forgotten portal's layer along */
    const pa = pushLayer(() => {}, false, null, { order: a }); pa();
    const pd = pushLayer(() => got.push('d'), false);
    const pa2 = pushLayer(() => got.push('a'), false, null, { order: a });
    esc(); pa2(); esc(); pd(); esc(); ph();
    expect(got).toEqual(['a', 'd', 'h']);
  });
  it('keeps the order layers are pushed in when none is given', () => {
    const got: string[] = [];
    const p1 = pushLayer(() => got.push('1'), false), p2 = pushLayer(() => got.push('2'), false);
    esc(); p2(); esc(); p1();
    expect(got).toEqual(['2', '1']);
  });
  it('keeps <body> in stack order, moving the lower portal, when a portal learns its order late', () => {
    document.body.innerHTML = '';
    const mk = () => { const h = document.createElement('div'); h.className = 'p'; document.body.appendChild(h); const el = document.createElement('div'); h.appendChild(el); return { h, el }; };
    const c = mk(), a = mk(), b = mk();   /* <body>: C A B */
    const oa = createLayerOrder(), ob = createLayerOrder(), oc = createLayerOrder();
    setLayerOrder(a.h, oa); const pa = pushLayer(() => {}, false, a.el);
    setLayerOrder(b.h, ob); const pb = pushLayer(() => {}, false, b.el);
    const pc = pushLayer(() => {}, false, c.el);   /* pushed before its portal has its order */
    setLayerOrder(c.h, oc);
    expect([...document.body.children]).toEqual([a.h, b.h, c.h]);
    pc(); pb(); pa();
  });
  it('keeps the focus inside a portal it moves', () => {
    document.body.innerHTML = '';
    const top = document.createElement('div'), under = document.createElement('div');
    document.body.append(top, under);   /* in the wrong order: the upper one first */
    const input = document.createElement('input'); under.appendChild(input);   /* in the one that moves */
    const oUnder = createLayerOrder(), oTop = createLayerOrder(oUnder);
    setLayerOrder(top, oTop); setLayerOrder(under, oUnder);
    const pTop = pushLayer(() => {}, false, top);
    input.focus();
    const pUnder = pushLayer(() => {}, false, input);   /* the lower one moves in front */
    expect([...document.body.children]).toEqual([under, top]);
    expect(document.activeElement).toBe(input);
    pUnder(); pTop();
  });
  /* traps set up inner first (both open at once): closing them in either order ends on the page's opener, through each
     one still open */
  const nest = (n: number) => {
    document.body.innerHTML = '';
    const page = document.createElement('button'); page.textContent = 'page'; document.body.appendChild(page); page.focus();
    const orders: ReturnType<typeof createLayerOrder>[] = [];
    for (let i = 0; i < n; i++) orders.push(createLayerOrder(orders[i - 1] ?? null));
    const els = orders.map((o, i) => { const h = document.createElement('div'); document.body.appendChild(h); setLayerOrder(h, o); const el = document.createElement('div'); el.innerHTML = `<button>b${i}</button>`; h.appendChild(el); return el; });
    const layers: { pop: () => void; rel: () => void }[] = [];
    for (let i = n - 1; i >= 0; i--) { const pop = pushLayer(() => {}, true, els[i]); const rel = trapFocus(els[i]); layers[i] = { pop, rel }; }
    return { page, els, layers };
  };
  const close = (l: { pop: () => void; rel: () => void }, el: HTMLElement) => { l.pop(); l.rel(); el.parentElement!.remove(); };
  it('inner first, closed inner first: the focus goes to the outer one, then to the page', () => {
    const { page, els, layers } = nest(2);
    expect(document.activeElement?.textContent).toBe('b1');
    close(layers[1], els[1]); expect(document.activeElement?.textContent).toBe('b0');
    close(layers[0], els[0]); expect(document.activeElement).toBe(page);
  });
  it('inner first, closed outer first: the inner one gives the focus to the page', () => {
    const { page, els, layers } = nest(2);
    close(layers[0], els[0]);
    close(layers[1], els[1]); expect(document.activeElement).toBe(page);
  });
  it('three, inner first: each closing hands the focus to the one under it', () => {
    const { page, els, layers } = nest(3);
    expect(document.activeElement?.textContent).toBe('b2');
    close(layers[2], els[2]); expect(document.activeElement?.textContent).toBe('b1');
    close(layers[1], els[1]); expect(document.activeElement?.textContent).toBe('b0');
    close(layers[0], els[0]); expect(document.activeElement).toBe(page);
  });
  /* the way back taken over from an inner trap (#104) meets a modal that hides the page (#115) */
  const box = (o: ReturnType<typeof createLayerOrder> | null, inner: string) => { const h = document.createElement('div'); document.body.appendChild(h); if (o) setLayerOrder(h, o); const el = document.createElement('div'); el.innerHTML = inner; h.appendChild(el); return el; };
  const btn = (el: HTMLElement, id: string) => el.querySelector('#' + id) as HTMLButtonElement;
  it('inner first, under a modal opened between them: closing the inner one gives the focus to that modal', () => {
    document.body.innerHTML = '';
    const a = createLayerOrder();
    const A = box(a, '<button id="a1">a1</button>');
    const pa = pushLayer(() => {}, true, A);
    const B = box(createLayerOrder(), '<button id="b1">b1</button>');   /* unrelated, opened meanwhile */
    const pb = pushLayer(() => {}, true, B); const tb = trapFocus(B);
    const C = box(createLayerOrder(a), '<button id="c1">c1</button>');   /* opened inside A, above B */
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    const ta = trapFocus(A);   /* A's trap set up while C holds the focus */
    expect(document.activeElement).toBe(btn(C, 'c1'));
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(btn(B, 'b1'));   /* not A's control, which B hides */
    ta(); pa(); tb(); pb();
  });
  it('inner first: the outer one\'s first stop in an inline modal, disabled, does not send the focus under that modal', () => {
    document.body.innerHTML = '';
    const page = document.createElement('button'); document.body.appendChild(page); page.focus();
    const a = createLayerOrder();
    const C = box(createLayerOrder(a), '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    const A = box(a, '<button id="a1">a1</button><div id="inl"><button id="x">x</button></div>');
    const pa = pushLayer(() => {}, true, A); const ta = trapFocus(A, btn(A, 'x'));
    const inl = A.querySelector('#inl') as HTMLElement;
    const pi = pushLayer(() => {}, true, inl);   /* an inline modal inside A, opened since */
    btn(A, 'x').disabled = true;
    (document.activeElement as HTMLElement | null)?.blur();
    pc(); tc(); C.parentElement!.remove();
    expect(inl.contains(document.activeElement)).toBe(true);   /* not a1, under the inline modal */
    pi(); ta(); pa();
  });
  it('inner first: a released outer setup no longer takes the focus when another on its root is still set up', () => {
    document.body.innerHTML = '';
    const page = document.createElement('button'); document.body.appendChild(page); page.focus();
    const a = createLayerOrder();
    const C = box(createLayerOrder(a), '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    const A = box(a, '<button id="a1">a1</button><button id="a2">a2</button>');
    const pa = pushLayer(() => {}, true, A);
    const t1 = trapFocus(A, btn(A, 'a1'));   /* takes over C's way back */
    (document.activeElement as HTMLElement | null)?.blur();
    const t2 = trapFocus(A, btn(A, 'a2'));   /* a second setup on the same root */
    t1();
    btn(C, 'c1').focus();
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(btn(A, 'a2'));   /* the setup still there, not the released one's a1 */
    t2(); pa();
  });
  it('inner first: the outer one keeps the inner one\'s history of what was shown, so a modal shown since still covers', () => {
    document.body.innerHTML = '';
    const page = document.createElement('button'); document.body.appendChild(page);
    const M = box(null, '<button id="m1">m1</button>');
    const pm = pushLayer(() => {}, true, M);
    pm.pause(true);   /* hidden */
    page.focus();
    const a = createLayerOrder();
    const C = box(createLayerOrder(a), '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    pm.pause(false);   /* shown again, over the page */
    const A = box(a, '<button id="a1">a1</button>');
    const pa = pushLayer(() => {}, true, A); const ta = trapFocus(A);
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(btn(A, 'a1'));
    pa(); ta(); A.parentElement!.remove();
    expect(document.activeElement).toBe(btn(M, 'm1'));   /* not the page's opener, which M hides */
    pm();
  });
  it('inner first: a non-modal outer trap set up by the inner one\'s focus handler still takes over its way back', () => {
    document.body.innerHTML = '';
    const page = document.createElement('button'); document.body.appendChild(page); page.focus();
    const a = createLayerOrder();
    const C = box(createLayerOrder(a), '<button id="c1">c1</button>');
    const A = box(a, '<button id="a1">a1</button>');
    let pa: (() => void) | undefined, ta: (() => void) | undefined;
    btn(C, 'c1').addEventListener('focus', () => { if (!ta) { pa = pushLayer(() => {}, false, A); ta = trapFocus(A); } });   /* not modal: no cover to fall back on */
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    expect(ta).toBeDefined();
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(btn(A, 'a1'));
    ta!(); pa!();
  });
  it('an inline trap inside a dialog, its opener gone, leaves the focus in that dialog, not the one under it', () => {
    document.body.innerHTML = '';
    const A = box(null, '<button id="a1">a1</button>');
    const pa = pushLayer(() => {}, true, A); const ta = trapFocus(A);
    const B = box(null, '<button id="op">op</button><div id="inl"><button id="i1">i1</button></div>');
    const pb = pushLayer(() => {}, true, B); const tb = trapFocus(B);
    const inl = B.querySelector('#inl') as HTMLElement;
    const pi = pushLayer(() => {}, true, inl); const ti = trapFocus(inl);
    btn(B, 'op').remove();   /* its opener gone */
    pi(); ti();
    expect(B.contains(document.activeElement)).toBe(true);
    expect(inl.contains(document.activeElement)).toBe(false);   /* not in the closing panel, about to go */
    tb(); pb(); ta(); pa();
  });
  it('inner first, released before its layer is taken down: the focus still goes to the non-modal outer trap', () => {
    document.body.innerHTML = '';
    const page = document.createElement('button'); document.body.appendChild(page); page.focus();
    const a = createLayerOrder();
    const C = box(createLayerOrder(a), '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    const A = box(a, '<button id="a1">a1</button>');
    const pa = pushLayer(() => {}, false, A); const ta = trapFocus(A);
    tc(); pc(); C.parentElement!.remove();   /* the trap first, then the layer */
    expect(document.activeElement).toBe(btn(A, 'a1'));
    ta(); pa();
  });
  it('a trap opened with nothing focused, under a modal shown before it: closing it gives that modal the focus', () => {
    document.body.innerHTML = '';
    const B = box(null, '<button id="b1">b1</button>');
    const pb = pushLayer(() => {}, true, B);
    (document.activeElement as HTMLElement | null)?.blur();   /* <body> */
    const C = box(null, '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    (document.activeElement as HTMLElement | null)?.blur();
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(btn(B, 'b1'));
    pb();
  });
  it('a modal shown by a focus handler on the way back is the one given the focus', () => {
    document.body.innerHTML = '';
    const B = box(null, '<button id="op">op</button>');
    const pb = pushLayer(() => {}, true, B);
    const M = box(null, '<button id="m1">m1</button>');
    let pm: (() => void) | undefined;
    btn(B, 'op').focus();
    const C = box(null, '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    btn(B, 'op').addEventListener('focus', () => { pm = pushLayer(() => {}, true, M); btn(B, 'op').blur(); }, { once: true });
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(btn(M, 'm1'));   /* not B, which M now hides */
    pm!(); pb();
  });
  it('a modal a focus handler shows on the way back, the opener left focused under it, takes the focus', () => {
    document.body.innerHTML = '';
    const B = box(null, '<button id="op">op</button>');
    const pb = pushLayer(() => {}, true, B);
    const M = box(null, '<button id="m1">m1</button>');
    let pm: (() => void) | undefined;
    btn(B, 'op').focus();
    const C = box(null, '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    btn(B, 'op').addEventListener('focus', () => { pm = pushLayer(() => {}, true, M); }, { once: true });
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(btn(M, 'm1'));   /* not op, which M now hides */
    pm!(); pb();
  });
  it('entering a layer through a trap that holds only items reached by the arrow keys focuses the first of them', () => {
    document.body.innerHTML = '';
    const page = document.createElement('button'); document.body.appendChild(page);
    const R = box(null, '<div role="menu"><div role="menuitem" tabindex="-1" id="r1">r1</div></div>');
    const pr = pushLayer(() => {}, true, R); const tr = trapFocus(R);
    page.focus();   /* the opener, under R */
    const C = box(null, '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    page.remove();   /* nothing to go back to */
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(R.querySelector('#r1'));   /* not the panel itself */
    tr(); pr();
  });
  it('the dialog given the focus opens a menu from its first control\'s focus handler: the focus stays in the menu', () => {
    document.body.innerHTML = '';
    const P = box(null, '<button id="p1">p1</button><button id="p2">p2</button>');
    const pp = pushLayer(() => {}, true, P); const tp = trapFocus(P);
    const op = document.createElement('button'); P.appendChild(op); op.focus();   /* the child's opener */
    const C = box(null, '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    op.remove();
    const Mn = box(null, '<div role="menu"><button id="m1">m1</button></div>');
    let pm: (() => void) | undefined;
    btn(P, 'p1').addEventListener('focus', () => { pm = pushLayer(() => {}, false, Mn, { inert: false }); btn(Mn, 'm1').focus(); }, { once: true });
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(btn(Mn, 'm1'));   /* not pulled back to p2 */
    pm!(); tp(); pp();
  });
  it('the dialog given the focus shows a modal from its first control\'s focus handler: the focus goes into that modal', () => {
    document.body.innerHTML = '';
    const P = box(null, '<button id="p1">p1</button>');
    const pp = pushLayer(() => {}, true, P); const tp = trapFocus(P);
    const op = document.createElement('button'); P.appendChild(op); op.focus();
    const C = box(null, '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    op.remove();
    const M = box(null, '<button id="m1">m1</button>');
    let pm: (() => void) | undefined;
    btn(P, 'p1').addEventListener('focus', () => { pm = pushLayer(() => {}, true, M); }, { once: true });
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(btn(M, 'm1'));
    pm!(); tp(); pp();
  });
  it('inner first, the outer trap holding only items reached by the arrow keys: closing the inner one focuses the first item', () => {
    document.body.innerHTML = '';
    const page = document.createElement('button'); document.body.appendChild(page); page.focus();
    const a = createLayerOrder();
    const C = box(createLayerOrder(a), '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    const A = box(a, '<div role="menuitem" tabindex="-1" id="r1">r1</div>');
    const pa = pushLayer(() => {}, true, A); const ta = trapFocus(A);
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(A.querySelector('#r1'));
    ta(); pa();
  });
  it('a trap whose marked first stop is disabled for now starts on the next control', () => {
    document.body.innerHTML = '';
    const page = document.createElement('button'); document.body.appendChild(page); page.focus();
    const S = box(null, '<input id="q" data-autofocus disabled><button id="cancel">cancel</button>');
    const ps = pushLayer(() => {}, true, S); const ts = trapFocus(S);
    expect(document.activeElement).toBe(btn(S, 'cancel'));   /* not left on the page under it */
    ts(); ps();
  });
  it('the dialog given the focus moves it, from its first control\'s focus handler, to a field of its own: it stays there', () => {
    document.body.innerHTML = '';
    const P = box(null, '<button id="p1">p1</button><button id="p2">p2</button><input id="bad">');
    const pp = pushLayer(() => {}, true, P); const tp = trapFocus(P);
    const op = document.createElement('button'); P.appendChild(op); op.focus();
    const C = box(null, '<button id="c1">c1</button>');
    const pc = pushLayer(() => {}, true, C); const tc = trapFocus(C);
    op.remove();
    btn(P, 'p1').addEventListener('focus', () => (P.querySelector('#bad') as HTMLElement).focus(), { once: true });
    pc(); tc(); C.parentElement!.remove();
    expect(document.activeElement).toBe(P.querySelector('#bad'));   /* not p2 */
    tp(); pp();
  });
  it('a child set aside while its parents were closed and opened again comes back above them', () => {
    const got: string[] = [];
    const a = createLayerOrder(), b = createLayerOrder(a), c = createLayerOrder(b);
    let pa = pushLayer(() => got.push('a'), false, null, { order: a });
    let pb = pushLayer(() => got.push('b'), false, null, { order: b });
    let pc = pushLayer(() => got.push('c'), false, null, { order: c });
    pc.pause(true); pc(); pb(); pa();   /* c hidden and taken down; a and b closed */
    const pd = pushLayer(() => got.push('d'), false);   /* opened meanwhile */
    pa = pushLayer(() => got.push('a'), false, null, { order: a });   /* re-opened during their exits */
    pb = pushLayer(() => got.push('b'), false, null, { order: b });
    pc = pushLayer(() => got.push('c'), false, null, { order: c });   /* shown again */
    esc(); pc(); esc(); pb(); esc(); pa(); esc(); pd();
    expect(got).toEqual(['c', 'b', 'a', 'd']);
  });
  it('three, inner first, the middle one closed first: the inner one then gives the focus to the outer one', () => {
    const { page, els, layers } = nest(3);
    close(layers[1], els[1]);
    close(layers[2], els[2]); expect(document.activeElement?.textContent).toBe('b0');
    close(layers[0], els[0]); expect(document.activeElement).toBe(page);
  });
  /* <body> follows the stack (#147 review) */
  const portal = (o: ReturnType<typeof createLayerOrder>, inner = '') => { const h = document.createElement('div'); h.innerHTML = inner; document.body.appendChild(h); setLayerOrder(h, o); const el = document.createElement('div'); h.appendChild(el); return { h, el }; };
  it('keeps a portal that holds none of its opening\'s layers (a context menu\'s scrim) just under the one that does', () => {
    document.body.innerHTML = '';
    const a = createLayerOrder(), m = createLayerOrder();
    const A = portal(a);
    let pa = pushLayer(() => {}, true, A.el); pa();   /* dialog A leaving */
    const S = portal(m), M = portal(m);   /* the scrim's portal, then the menu's */
    const pm = pushLayer(() => {}, false, M.el);
    pa = pushLayer(() => {}, true, A.el);   /* A re-opened during its exit: above the menu */
    expect([...document.body.children]).toEqual([S.h, M.h, A.h]);
    pa(); pm();
  });
  it('without moveBefore, moves the other portal rather than one holding an iframe or media', () => {
    document.body.innerHTML = '';
    const a = createLayerOrder(), b = createLayerOrder();
    const A = portal(a);
    let pa = pushLayer(() => {}, true, A.el); pa();   /* A leaving */
    const B = portal(b, '<iframe></iframe>');
    const page = B.h.querySelector('iframe')!.contentDocument;
    const pb = pushLayer(() => {}, true, B.el);
    pa = pushLayer(() => {}, true, A.el);   /* A re-opened: above B, and A moves, not B */
    expect([...document.body.children]).toEqual([B.h, A.h]);
    expect(B.h.querySelector('iframe')!.contentDocument).toBe(page);   /* not loaded again */
    pa(); pb();
  });
  it('a portal given a closed opening\'s order after its layer was pushed takes a new place too', () => {
    document.body.innerHTML = '';
    const got: string[] = [];
    const a = createLayerOrder();
    let pa = pushLayer(() => got.push('old'), false, null, { order: a }); pa();   /* a closed */
    const pb = pushLayer(() => got.push('b'), true, null, { order: createLayerOrder() });
    const h = document.createElement('div'), el = document.createElement('div'); h.appendChild(el); document.body.appendChild(h);
    pa = pushLayer(() => got.push('a'), false, el);   /* pushed before its portal has its order */
    setLayerOrder(h, a);
    esc(); pa(); esc(); pb();
    expect(got).toEqual(['a', 'b']);
  });
  it('openedIn reads a layer\'s own order before its portal\'s', () => {
    document.body.innerHTML = '';
    const outer = createLayerOrder(), inner = createLayerOrder(outer);
    const O = portal(outer); const po = pushLayer(() => {}, false, O.el);
    const H = portal(createLayerOrder());   /* a portal with an unrelated order */
    const pi = pushLayer(() => {}, false, H.el, { order: inner });
    expect(openedIn(H.el)).toBe(O.el);
    pi(); po();
  });
  it('a trap set up above a modal that has the focus, under a menu holding the scroll, sends the focus to that menu, and to where a trap starts', () => {
    document.body.innerHTML = '';
    for (const trapped of [false, true]) {
      const a = createLayerOrder(), m = createLayerOrder(a);
      const B = portal(createLayerOrder(), '<button>b</button>');
      const A = portal(a, '<button>a</button>');
      const M = portal(m, '<button>delete</button><button>cancel</button>');
      /* M open inside A: a menu holding the scroll (no trap), or a sheet whose trap starts on Cancel */
      const pm = pushLayer(() => {}, true, M.h, { inert: trapped });
      const rm = trapped ? trapFocus(M.h, M.h.querySelectorAll('button')[1] as HTMLElement) : null;
      let pa = pushLayer(() => {}, true, A.h); pa();   /* A closing, M still open */
      const pb = pushLayer(() => {}, true, B.h); const rb = trapFocus(B.h);   /* B opened meanwhile takes the focus */
      expect(document.activeElement?.textContent).toBe('b');
      pa = pushLayer(() => {}, true, A.h);   /* A re-opened: above B, M above it */
      const ra = trapFocus(A.h);
      expect(document.activeElement?.textContent).toBe(trapped ? 'cancel' : 'delete');
      ra(); pa(); rb(); pb(); rm?.(); pm();
      document.body.innerHTML = '';
    }
  });
  it('a trap that starts on a control that no longer takes the focus still takes the hand-off, on its next control', () => {
    document.body.innerHTML = '';
    const a = createLayerOrder(), m = createLayerOrder(a);
    const A = portal(a, '<button>a</button>');
    const M = portal(m, '<button>start</button><button>next</button>');
    const startBtn = M.h.querySelector('button') as HTMLButtonElement;
    const pm = pushLayer(() => {}, true, M.h); const rm = trapFocus(M.h, startBtn);
    let pa = pushLayer(() => {}, true, A.h); pa();
    const B = portal(createLayerOrder(), '<button>b</button>');
    const pb = pushLayer(() => {}, true, B.h); const rb = trapFocus(B.h);
    startBtn.disabled = true;
    pa = pushLayer(() => {}, true, A.h); const ra = trapFocus(A.h);
    expect(document.activeElement?.textContent).toBe('next');
    ra(); pa(); rb(); pb(); rm(); pm();
  });
  it('openedIn, its layer removed, reads its own portal, not a sibling layer sharing it', () => {
    document.body.innerHTML = '';
    const parent = createLayerOrder();
    const P = portal(parent); const pp = pushLayer(() => {}, false, P.el);
    const H = portal(createLayerOrder(parent));
    const sib = document.createElement('div'); H.h.appendChild(sib);
    const pf = pushLayer(() => {}, false, H.el);
    const ps = pushLayer(() => {}, false, sib, { order: createLayerOrder() });
    pf();
    expect(openedIn(H.el)).toBe(P.el);
    ps(); pp();
  });
  it('openedInside reads a paused layer\'s own order too', () => {
    document.body.innerHTML = '';
    const outer = createLayerOrder();
    const O = portal(outer); const po = pushLayer(() => {}, false, O.el);
    const H = portal(createLayerOrder());   /* its portal's order unrelated */
    const pi = pushLayer(() => {}, false, H.el, { order: createLayerOrder(outer) });
    expect(openedInside(H.el, O.el)).toBe(true);
    pi.pause(true);
    expect(openedInside(H.el, O.el)).toBe(true);
    pi(); po();
  });
  it('moves with moveBefore where there is one', () => {
    document.body.innerHTML = '';
    const proto = Element.prototype as { moveBefore?: (n: Node, c: Node | null) => void };
    const calls: Node[] = [];
    proto.moveBefore = function (this: Element, n: Node, c: Node | null) { calls.push(n); this.insertBefore(n, c); };
    try {
      const a = createLayerOrder(), b = createLayerOrder();
      const A = portal(a);
      let pa = pushLayer(() => {}, true, A.el); pa();
      const B = portal(b, '<iframe></iframe>');
      const pb = pushLayer(() => {}, true, B.el);
      pa = pushLayer(() => {}, true, A.el);
      expect([...document.body.children]).toEqual([B.h, A.h]);
      expect(calls.length).toBe(1);
      pa(); pb();
    } finally { delete proto.moveBefore; }
  });
});
