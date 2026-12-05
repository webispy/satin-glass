import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { focusables, trapFocus, pushLayer, inLayerAbove, tabFrom } from '../src';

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

  it('goes on down the chain while an opener is connected but refuses focus (hidden in a layer still open)', () => {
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
    expect(document.activeElement).toBe(a);
    popDialog(); relDialog(); popSheet(); relSheet();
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
