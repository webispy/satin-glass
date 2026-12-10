/* M3 (#395): each component gives its ref and an app's attributes to the element scripts/forwarding.json names as
   its target, found here by that selector (not by the attributes), so a ref and attributes that went to the same
   wrong element still fail. `routes` names where an option goes instead of the target (Checkbox's className on its
   label); `opens` names how a target that shows only while open is opened (a hover, a context menu); `todo` marks a
   component not done yet. Run under React 19 and, by vitest.react18.config.ts, React 18. */
import { describe, it, expect } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { createRef } from 'react';
import { fixtures } from './forwarding.fixtures';
import registry from '../../../scripts/forwarding.json';

type Entry = { target?: string; routes?: Record<string, string>; owned?: string[]; opens?: 'hover' | 'contextmenu'; todo?: boolean; exempt?: string };
const entries = registry as Record<string, Entry>;

/* opens a target that shows only while open, from the fixture's trigger (its first element) */
const opened = async (e: Entry, container: HTMLElement) => {
  if (!e.opens) return;
  /* a hover on the trigger button; a context menu on the element ContextMenu wraps */
  const t = (e.opens === 'hover' ? container.querySelector('button') : container.firstElementChild?.firstElementChild)!;
  await act(async () => {
    if (e.opens === 'hover') fireEvent.pointerEnter(t);
    else fireEvent.contextMenu(t, { clientX: 10, clientY: 10 });
    await new Promise((done) => setTimeout(done, 20));
  });
};

const one = (selector: string) => {
  const all = document.querySelectorAll(selector);
  expect(all.length, `${selector} matches one element`).toBe(1);
  return all[0];
};

describe('ref and attributes reach the target', () => {
  for (const [name, e] of Object.entries(entries)) {
    if (e.exempt) continue;
    if (e.todo || !e.target) { it.todo(name); continue; }
    const fx = fixtures[name];
    it(`${name}: an object ref, data-testid, className and aria-describedby`, async () => {
      expect(fx, `a fixture for ${name}`).toBeTypeOf('function');
      /* the classes the component gives itself, which an app's className joins */
      await opened(e, render(fx({})).container);
      const own = [...(e.routes?.className ? one(e.routes.className) : one(e.target!)).classList];
      cleanup();
      const ref = createRef<Element>();
      await opened(e, render(<>{fx({ ref, 'data-testid': 'app', className: 'app-class', 'aria-describedby': 'app-desc' })}<span id="app-desc">More</span></>).container);
      const el = one(e.target!);
      expect(ref.current).toBe(el);
      expect(el.getAttribute('data-testid')).toBe('app');
      const classed = e.routes?.className ? one(e.routes.className) : el;
      expect(classed.classList.contains('app-class')).toBe(true);
      expect([...classed.classList]).toEqual(expect.arrayContaining(own));
      const described = e.routes?.['aria-describedby'] ? one(e.routes['aria-describedby']) : el;
      expect((described.getAttribute('aria-describedby') ?? '').split(/\s+/)).toContain('app-desc');
      cleanup();
    });
    /* attached once, kept through a re-render with the same options (a ref merged afresh each render would detach and
       re-attach), and given null last when the component unmounts */
    it(`${name}: a callback ref`, async () => {
      const calls: (Element | null)[] = [];
      const ref = (n: Element | null) => { calls.push(n); };
      const r = render(fx({ ref }));
      await opened(e, r.container);
      const target = one(e.target!);
      expect(calls).toEqual([target]);
      r.rerender(fx({ ref }));
      expect(calls).toEqual([target]);
      r.unmount();
      expect(calls).toEqual([target, null]);
      cleanup();
    });
  }
});

/* what a component sets to work stays its own: an app's value for an owned attribute never reaches the target */
describe('owned attributes stay the component\'s', () => {
  for (const [name, e] of Object.entries(entries)) {
    if (!e.target || !e.owned?.length) continue;
    it(`${name}: ${e.owned.join(', ')}`, async () => {
      const app = Object.fromEntries(e.owned!.map((a) => [a, a === 'tabIndex' ? 7 : 'app-owned']));
      await opened(e, render(fixtures[name](app)).container);
      const el = one(e.target!);
      for (const a of e.owned!) {
        const attr = a === 'tabIndex' ? 'tabindex' : a === 'autoComplete' ? 'autocomplete' : a === 'spellCheck' ? 'spellcheck' : a;
        expect(el.getAttribute(attr), `${name} ${a}`).not.toBe(a === 'tabIndex' ? '7' : 'app-owned');
      }
      cleanup();
    });
  }
});

/* a component that renders nothing in a state has no element to give: its ref is null then */
describe('nothing rendered, no ref', () => {
  const empty: Record<string, Record<string, unknown>> = {
    SourceList: { sources: [] }, VariantPager: { versionCount: 1 }, MessageCopyButton: { copyText: '' },
  };
  for (const [name, props] of Object.entries(empty)) {
    it(name, () => {
      const ref = createRef<Element>();
      render(fixtures[name]({ ...props, ref }));
      expect(ref.current).toBeNull();
      cleanup();
    });
  }
});
