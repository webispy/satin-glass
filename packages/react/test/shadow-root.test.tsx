/* Rendered inside an open shadow root (#460 M1): document.activeElement is then the shadow host, and an event heard on
   the document names the host as its target. Keys move within the component, overlays (in <body>) give the focus back
   to the control itself, and the press that toggles an overlay is told from one outside it. Checked in the browser
   too, with the stylesheet in the document and in the shadow root, in tests/e2e/spec/shadow-root.spec.mjs. */
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Banner, Button, ChoiceList, Dialog, Menu, MenuItem, NumberField, Tabs, TextField, ThemeProvider, createTheme } from '../src';
import { activeIn, closestDeep, composedParent, containsDeep, deepActive, eventOrigin, eventWithin, holdsFocus, isFocused, pathMatch, shadowRootsOf } from '@satin-glass/core';

/* jsdom lays nothing out: stand in for layout so the focus traps see their stops (as overlay-nesting.test.tsx) */
const hidden = (el: Element) => { for (let e: Element | null = el; e; e = e.parentElement) if ((e as HTMLElement).style?.display === 'none') return true; return !el.isConnected; };
const saved = { op: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent'), rects: Element.prototype.getClientRects };
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return hidden(this) ? null : this.parentElement ?? document.body; } });
  Element.prototype.getClientRects = function (this: Element) { return (hidden(this) ? [] : [new DOMRect(0, 0, 10, 10)]) as unknown as DOMRectList; };
});
afterAll(() => {
  if (saved.op) Object.defineProperty(HTMLElement.prototype, 'offsetParent', saved.op);
  Element.prototype.getClientRects = saved.rects;
});
const hosts: HTMLElement[] = [];
afterEach(() => { cleanup(); hosts.splice(0).forEach((h) => h.remove()); vi.useRealTimers(); });

/* a tree rendered into a div inside an open shadow root, as a web component would */
function inShadow(ui: ReactElement) {
  const host = document.createElement('div'); host.id = 'widget'; document.body.append(host); hosts.push(host);
  const root = host.attachShadow({ mode: 'open' }), box = document.createElement('div');
  root.append(box);
  render(ui, { container: box });
  return { host, root };
}
/* events as the browser sends them: composed, so they cross the shadow root to the document */
const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, composed: true, cancelable: true }));
const press = (el: Element) => { el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true })); el.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true })); };

describe('focus helpers across shadow roots', () => {
  it('read the focus from the tree asked about', () => {
    const host = document.createElement('div'); document.body.append(host); hosts.push(host);
    const root = host.attachShadow({ mode: 'open' }), b = document.createElement('button'), out = document.createElement('button');
    root.append(b); document.body.append(out); hosts.push(out);
    b.focus();
    expect(document.activeElement).toBe(host);
    expect(activeIn(b)).toBe(b);
    expect(isFocused(b)).toBe(true);
    expect(holdsFocus(host)).toBe(true);   /* the page's view: its host */
    expect(deepActive()).toBe(b);
    expect(containsDeep(document.body, b)).toBe(true);
    expect(containsDeep(out, b)).toBe(false);
    out.focus();
    expect(activeIn(b)).toBe(null);
    expect(isFocused(b)).toBe(false);
    expect(deepActive()).toBe(out);
  });
  it('find where an event happened, before the shadow root retargeted it', () => {
    const host = document.createElement('div'); document.body.append(host); hosts.push(host);
    const b = document.createElement('button'); host.attachShadow({ mode: 'open' }).append(b);
    let origin: EventTarget | null = null, target: EventTarget | null = null, within = false;
    const on = (e: Event) => { origin = eventOrigin(e); target = e.target; within = eventWithin(e, b); };
    document.addEventListener('pointerdown', on, true);
    b.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
    document.removeEventListener('pointerdown', on, true);
    expect(target).toBe(host);
    expect(origin).toBe(b);
    expect(within).toBe(true);
  });
});

describe('focus helpers: edges', () => {
  it('a node in no document has no focus of its own; a detached link is not a shadow root', () => {
    const lone = document.createElement('button'), a = document.createElement('a');
    a.href = 'https://example.com/';
    expect(activeIn(lone)).toBe(null);
    expect(isFocused(lone)).toBe(false);
    expect(containsDeep(document.body, a)).toBe(false);   /* its root is itself, whose .host is a string */
    expect(composedParent(a)).toBe(null);
    expect(shadowRootsOf(a)).toEqual([]);
  });
  it('a slotted element is laid out in its slot, inside the host\'s shadow root', () => {
    const host = document.createElement('div'); document.body.append(host); hosts.push(host);
    const root = host.attachShadow({ mode: 'open' }), wrap = document.createElement('section'), slot = document.createElement('slot');
    wrap.append(slot); root.append(wrap);
    const child = document.createElement('span'); host.append(child);
    expect(composedParent(child)).toBe(slot);
    expect(shadowRootsOf(child)).toEqual([root]);
    expect(closestDeep(slot, 'div')).toBe(host);
  });
  it('after dispatch, an event is read by its retargeted target; a window target is no node', () => {
    const host = document.createElement('div'); document.body.append(host); hosts.push(host);
    const b = document.createElement('button'); host.attachShadow({ mode: 'open' }).append(b);
    let kept: Event | null = null;
    const on = (e: Event) => { kept = e; };
    document.addEventListener('pointerdown', on, true);
    b.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
    document.removeEventListener('pointerdown', on, true);
    expect(eventOrigin(kept!)).toBe(host);
    expect(eventWithin(kept!, host)).toBe(true);
    expect(pathMatch(kept!, 'div')).toBe(host);
    const w = new Event('resize'); window.dispatchEvent(w);
    expect(eventWithin(w, document.body)).toBe(false);
  });
});

describe('keys inside a shadow root', () => {
  const items = ['A', 'B', 'C'].map((v) => ({ value: v, label: `Tab ${v}`, content: <p>panel {v}</p> }));
  it('Tabs with manual activation: arrows move the focus one tab at a time, Enter selects', () => {
    const { root } = inShadow(<Tabs aria-label="Views" activation="manual" items={items} />);
    const tabs = [...root.querySelectorAll<HTMLElement>('[role="tab"]')];
    act(() => tabs[0].focus());
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(root.activeElement).toBe(tabs[1]);
    fireEvent.keyDown(tabs[1], { key: 'ArrowRight' });
    expect(root.activeElement).toBe(tabs[2]);
    fireEvent.keyDown(tabs[2], { key: 'Enter' });
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');
  });
  it('ChoiceList: an arrow moves the focus and the choice', () => {
    const { root } = inShadow(<ChoiceList aria-label="Route" defaultValue="a" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }]} />);
    const rows = [...root.querySelectorAll<HTMLElement>('[data-sg-choice]')];
    act(() => rows[0].focus());
    fireEvent.keyDown(rows[0], { key: 'ArrowDown' });
    expect(root.activeElement).toBe(rows[1]);
    expect(rows[1].getAttribute('aria-checked')).toBe('true');
  });
});

describe('overlays opened from inside a shadow root', () => {
  function MenuDemo() {
    const [open, setOpen] = useState(false), [at, setAt] = useState<HTMLButtonElement | null>(null);
    return <><Button ref={setAt} onClick={() => setOpen((o) => !o)} data-open={String(open)}>Open menu</Button>
      <Menu open={open} anchor={at} onClose={() => setOpen(false)} aria-label="Actions"><MenuItem onSelect={() => {}}>Copy</MenuItem><MenuItem onSelect={() => {}}>Paste</MenuItem></Menu></>;
  }
  it('a menu closed with Escape gives the focus back to its button itself, not the host', async () => {
    const { host, root } = inShadow(<MenuDemo />);
    const btn = root.querySelector('button')!;
    act(() => btn.focus());
    await act(async () => { press(btn); });
    const menu = document.querySelector<HTMLElement>('[role="menu"]')!;
    expect(menu).not.toBeNull();
    expect(host.contains(menu)).toBe(false);   /* in <body> */
    await act(async () => { key(document.activeElement!, 'Escape'); });
    expect(root.activeElement).toBe(btn);
  });
  it('a press on its button closes the menu the button opened (the anchor toggles itself)', async () => {
    const { root } = inShadow(<MenuDemo />);
    const btn = root.querySelector('button')!;
    act(() => btn.focus());
    await act(async () => { press(btn); });
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
    expect(btn.dataset.open).toBe('true');
    await act(async () => { press(btn); });
    expect(btn.dataset.open).toBe('false');
  });
  it('a press outside, on the page, still closes it', async () => {
    const { root } = inShadow(<MenuDemo />);
    const out = document.createElement('button'); document.body.append(out); hosts.push(out);
    const btn = root.querySelector('button')!;
    act(() => btn.focus());
    await act(async () => { press(btn); });
    expect(btn.dataset.open).toBe('true');
    await act(async () => { press(out); });
    expect(btn.dataset.open).toBe('false');
  });
  it('a dialog closed with Escape gives the focus back to the control that opened it', async () => {
    function T() {
      const [open, setOpen] = useState(false);
      return <><Button onClick={() => setOpen(true)}>Open dialog</Button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Confirm" actions={<Button onClick={() => setOpen(false)}>OK</Button>} /></>;
    }
    const { root } = inShadow(<T />);
    const btn = root.querySelector('button')!;
    act(() => btn.focus());
    await act(async () => { press(btn); });
    const dlg = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dlg.contains(document.activeElement)).toBe(true);
    await act(async () => { key(document.activeElement!, 'Escape'); });
    expect(root.activeElement).toBe(btn);
  });
  it('a custom element inside a dialog that holds the focus keeps it inside the dialog', async () => {
    /* the panel's own view: the custom element's host, which the dialog contains */
    function T() {
      const [open, setOpen] = useState(false);
      return <><Button onClick={() => setOpen(true)}>Open</Button>
        <Dialog open={open} onClose={() => setOpen(false)} title="With a widget"><div data-x="custom" /></Dialog></>;
    }
    const { root } = inShadow(<T />);
    const btn = root.querySelector('button')!;
    act(() => btn.focus());
    await act(async () => { press(btn); });
    const dlg = document.querySelector<HTMLElement>('[role="dialog"]')!;
    const custom = dlg.querySelector<HTMLElement>('[data-x="custom"]')!;
    const inner = document.createElement('button'); inner.textContent = 'inner';
    custom.attachShadow({ mode: 'open' }).append(inner);
    act(() => inner.focus());
    expect(holdsFocus(dlg)).toBe(true);
    await act(async () => { key(inner, 'Escape'); });
    expect(root.activeElement).toBe(btn);
  });
});

/* a part of the tree rendered into a shadow root of its own (a custom element inside a dialog) */
function Shadowed({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null), [box, setBox] = useState<HTMLElement | null>(null);
  useEffect(() => { const r = host.current!.shadowRoot ?? host.current!.attachShadow({ mode: 'open' }); const b = document.createElement('div'); r.append(b); setBox(b); }, []);
  return <div ref={host} data-x="shadowed">{box && createPortal(children, box)}</div>;
}
const shadowOf = () => document.querySelector<HTMLElement>('[data-x="shadowed"]')!.shadowRoot!;

describe('a dialog holding a custom element', () => {
  function T() {
    const [open, setOpen] = useState(false), [menu, setMenu] = useState(false), [at, setAt] = useState<HTMLButtonElement | null>(null);
    return <><Button onClick={() => setOpen(true)}>Open</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Widget" actions={<Button onClick={() => setOpen(false)}>Done</Button>}>
        <Shadowed><button>first</button><button ref={setAt} onClick={() => setMenu(true)}>more</button>
          <Menu open={menu} anchor={at} onClose={() => setMenu(false)} aria-label="More"><MenuItem onSelect={() => {}}>One</MenuItem></Menu></Shadowed>
      </Dialog></>;
  }
  const tab = async (shiftKey = false) => { await act(async () => { deepActive()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, composed: true, cancelable: true })); }); return (deepActive()?.textContent ?? '').trim(); };
  it('Tab and Shift+Tab visit the controls inside it, in order, and stay in the dialog', async () => {
    render(<T />);
    const opener = document.querySelector('button')!;
    act(() => opener.focus());
    await act(async () => { press(opener); });
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) seen.push(await tab());
    /* round and round the dialog's stops, the custom element's two among them, in order */
    const i = seen.indexOf('first');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(seen[i + 1]).toBe('more');
    expect(seen).not.toContain('Open');
    expect(document.querySelector('[role="dialog"]')!.contains(document.activeElement)).toBe(true);
    /* and back */
    for (let n = 0; n < 6 && (deepActive()?.textContent ?? '').trim() !== 'more'; n++) await tab();
    expect(await tab(true)).toBe('first');
  });
  it('a menu opened from inside it gives the focus back to that control, and the dialog then to its opener', async () => {
    render(<T />);
    const opener = document.querySelector('button')!;
    act(() => opener.focus());
    await act(async () => { press(opener); });
    const more = [...shadowOf().querySelectorAll('button')].find((b) => b.textContent === 'more')!;
    act(() => more.focus());
    await act(async () => { press(more); });
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
    await act(async () => { key(deepActive()!, 'Escape'); });
    expect(shadowOf().activeElement).toBe(more);
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();   /* only the menu closed */
    await act(async () => { key(deepActive()!, 'Escape'); });
    expect(document.activeElement).toBe(opener);
  });
});

describe('a banner dismissed with the focus in it', () => {
  /* reduced motion: one fade (stood in for: jsdom has no animations), then the focus moves on */
  const anim = Element.prototype.animate;
  beforeAll(() => { Element.prototype.animate = function () { return { finished: Promise.resolve(), cancel() {} } as unknown as Animation; }; });
  afterAll(() => { Element.prototype.animate = anim; });
  function T({ after = true }: { after?: boolean }) {
    const [on, setOn] = useState(true);
    return <div data-sg-reduce-motion="true">
      <Shadowed><button>before</button></Shadowed>
      {on && <Banner title="Saved" onDismiss={() => setOn(false)} />}
      {after && <Shadowed><button>after</button></Shadowed>}
    </div>;
  }
  const dismissed = async () => {
    const b = document.querySelector<HTMLElement>('button[aria-label="Dismiss"]')!;
    act(() => b.focus());
    await act(async () => { press(b); await new Promise((r) => setTimeout(r, 0)); });
    return (deepActive()?.textContent ?? '').trim();
  };
  it('goes on to the next control, inside a custom element after it', async () => {
    render(<T />);
    expect(await dismissed()).toBe('after');
  });
  it('or back to the one before it, inside a custom element too', async () => {
    render(<T after={false} />);
    expect(await dismissed()).toBe('before');
  });
});

describe('themes and words carried to overlays', () => {
  it('a dialog opened from a tree with its own provider takes that provider\'s theme and language', async () => {
    function T() { const [open, setOpen] = useState(false); return <><Button onClick={() => setOpen(true)}>Open</Button><Dialog open={open} onClose={() => setOpen(false)} title="T" /></>; }
    const { root } = inShadow(<ThemeProvider theme={createTheme({ mode: 'dark', locale: 'ko-KR', tokens: { 'radius-xl': '3px' } })}><T /></ThemeProvider>);
    const btn = root.querySelector('button')!;
    act(() => btn.focus());
    await act(async () => { press(btn); });
    const portal = document.querySelector('[role="dialog"]')!.closest<HTMLElement>('.sg-portal')!;
    expect({ ...portal.dataset }).toMatchObject({ sgTheme: 'system', sgMode: 'dark', sgContrast: 'system' });
    expect(portal.getAttribute('lang')).toBe('ko-KR');
    expect(portal.style.getPropertyValue('--sg-radius-xl')).toBe('3px');
  });
});

describe('forms inside a shadow root', () => {
  it('a NumberField commits the edit when its form is submitted (a submit does not leave the shadow root)', () => {
    const seen: unknown[] = [];
    const { root } = inShadow(<form onSubmit={(e) => { e.preventDefault(); seen.push(new FormData(e.currentTarget).get('n')); }}><NumberField label="Count" name="n" defaultValue={1} /></form>);
    const input = root.querySelector<HTMLInputElement>('[role="spinbutton"]')!;
    act(() => input.focus());
    fireEvent.focus(input); fireEvent.input(input, { target: { value: '7' } });
    act(() => { root.querySelector('form')!.requestSubmit(); });
    expect(seen).toEqual(['7']);
  });
  it('a form reset puts a NumberField and a TextField back to their defaults', async () => {
    const { root } = inShadow(<form><NumberField label="Count" name="n" defaultValue={1} /><TextField label="Name" name="t" defaultValue="a" /></form>);
    const num = root.querySelector<HTMLInputElement>('[role="spinbutton"]')!, txt = root.querySelector<HTMLInputElement>('input[name="t"], input:not([role]):not([type="hidden"])')!;
    act(() => num.focus()); fireEvent.focus(num); fireEvent.input(num, { target: { value: '9' } }); fireEvent.blur(num);
    fireEvent.input(txt, { target: { value: 'changed' } });
    vi.useFakeTimers();
    act(() => { root.querySelector('form')!.reset(); vi.runAllTimers(); });
    expect(num.value).toBe('1');
    expect(txt.value).toBe('a');
  });
  it('a field mounted before it is put into the page still commits on submit (the document is listened to as before)', () => {
    const seen: unknown[] = [];
    const box = document.createElement('div');
    render(<form onSubmit={(e) => { e.preventDefault(); seen.push(new FormData(e.currentTarget).get('n')); }}><NumberField label="n" name="n" defaultValue={1} /></form>, { container: box });
    document.body.append(box); hosts.push(box);
    const input = box.querySelector<HTMLInputElement>('[role="spinbutton"]')!;
    act(() => input.focus()); fireEvent.focus(input); fireEvent.input(input, { target: { value: '4' } });
    act(() => { box.querySelector('form')!.requestSubmit(); });
    expect(seen).toEqual(['4']);
  });
});
