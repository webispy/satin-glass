/* Tab order, ways back and remembered focus through open shadow roots (#460 M1); the React side is in
   packages/react/test/shadow-root.test.tsx, the browser's in tests/e2e/spec/shadow-root.spec.mjs. */
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { focusables, trapFocus, pushLayer, pastClosed, hearFocusIn } from '../src';

/* jsdom lays nothing out: stand in for layout (as overlay.test.ts), through shadow hosts */
const saved = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent');
afterAll(() => { if (saved) Object.defineProperty(HTMLElement.prototype, 'offsetParent', saved); });
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get(this: HTMLElement) {
      for (let e: Element | null = this; e;) {
        if ((e as HTMLElement).style?.display === 'none') return null;
        const r = e.parentNode;
        e = e.parentElement ?? (r && r.nodeType === 11 ? (r as ShadowRoot).host : null);
      }
      return this.isConnected ? this.parentElement ?? document.body : null;
    },
  });
});
afterEach(() => { document.body.innerHTML = ''; });

const html = (s: string) => { const d = document.createElement('div'); d.innerHTML = s; document.body.appendChild(d); return d; };
const shadow = (host: Element, s: string, init: ShadowRootInit = { mode: 'open' }) => { const r = host.attachShadow(init); r.innerHTML = s; return r; };
const ids = (l: HTMLElement[]) => l.map((e) => e.id);

describe('focusables through shadow roots', () => {
  it('visits a host\'s tree in its place, with what is slotted in its slot', () => {
    const d = html('<button id="a">a</button><div id="w"><button id="l">l</button></div><button id="z">z</button>');
    shadow(d.querySelector('#w')!, '<button id="s1">s1</button><slot></slot><button id="s2">s2</button>');
    expect(ids(focusables(d))).toEqual(['a', 's1', 'l', 's2', 'z']);
  });
  it('a radio group outside a form is one per tree: two roots\' groups of one name keep a stop each', () => {
    const d = html('<div id="p"></div><div id="q"></div>');
    shadow(d.querySelector('#p')!, '<input type="radio" name="choice" id="p1"><input type="radio" name="choice" id="p2">');
    shadow(d.querySelector('#q')!, '<input type="radio" name="choice" id="q1"><input type="radio" name="choice" id="q2" checked>');
    expect(ids(focusables(d))).toEqual(['p1', 'q2']);
  });
  it('a host that hands the focus on (delegatesFocus) is no stop of its own', () => {
    const d = html('<button id="a">a</button><div id="w" tabindex="0"></div>');
    const w = d.querySelector('#w')!;
    const r = shadow(w, '<button id="in">in</button>', { mode: 'open', delegatesFocus: true });
    /* jsdom does not keep the flag; browsers do (the e2e suite checks Tab there) */
    if (!r.delegatesFocus) Object.defineProperty(r, 'delegatesFocus', { value: true });
    expect(ids(focusables(d))).toEqual(['a', 'in']);
  });
  it('a host taken out of the order (tabindex="-1") takes its controls with it; a host without one does not', () => {
    const d = html('<div id="x" tabindex="-1"></div><div id="y"></div>');
    const inX = shadow(d.querySelector('#x')!, '<button id="x1">x1</button><button id="x2">x2</button>').querySelector<HTMLElement>('#x1')!;
    shadow(d.querySelector('#y')!, '<button id="y1">y1</button>');
    expect(ids(focusables(d))).toEqual(['y1']);
    /* the focus put in there by a script: listed, so Tab steps on from it */
    inX.focus();
    expect(ids(focusables(d))).toEqual(['x1', 'y1']);
  });
  it('a root that is itself a host is walked from its shadow tree', () => {
    const d = html('<div id="w"><button id="l">l</button></div>'), w = d.querySelector<HTMLElement>('#w')!;
    shadow(w, '<button id="s">s</button><slot></slot>');
    expect(ids(focusables(w))).toEqual(['s', 'l']);
  });
});

describe('ways back through shadow hosts', () => {
  it('pastClosed: a control inside a custom element in a closed overlay gives way to where that overlay goes back', () => {
    const opener = html('<button id="o">o</button>').firstElementChild as HTMLElement;
    const dialog = html('<div><div id="w"></div></div>');
    const inner = shadow(dialog.querySelector('#w')!, '<button id="b">b</button>').querySelector<HTMLElement>('#b')!;
    const pop = pushLayer(() => {}, true, dialog, { back: () => opener });
    expect(pastClosed(inner)).toBe(inner);
    pop();
    expect(pastClosed(inner)).toBe(opener);
  });
});

describe('the focus remembered inside a shadow root', () => {
  it('a move between two controls in one shadow root is heard (it is no focusin on the trap)', () => {
    const d = html('<div id="w"></div>'), out = html('<button id="out">out</button>').firstElementChild as HTMLElement;
    const r = shadow(d.querySelector('#w')!, '<button id="a">a</button><button id="b">b</button>');
    const a = r.querySelector<HTMLElement>('#a')!, b = r.querySelector<HTMLElement>('#b')!;
    const heard: string[] = [];
    const stop = hearFocusIn(d, (t) => heard.push(t.id));
    a.focus(); b.focus();
    expect(heard).toEqual(['a', 'b']);
    stop(); a.focus();
    expect(heard).toEqual(['a', 'b']);
    /* a widget moved out of `root` once visited is not heard there any more */
    const again = hearFocusIn(d, (t) => heard.push(t.id));
    b.focus(); document.body.append(d.querySelector('#w')!); a.focus(); b.focus();
    expect(heard).toEqual(['a', 'b', 'b']);   /* the move inside `root`, then nothing */
    again(); d.append(document.querySelector('#w')!);
    /* a trap shown again puts it back on the last one */
    const release = trapFocus(d);
    a.focus(); b.focus(); out.focus();
    expect(release.resume()).toBe(b);
    release();
  });
});
