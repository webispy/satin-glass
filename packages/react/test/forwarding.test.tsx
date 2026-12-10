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

type Entry = { target?: string; routes?: Record<string, string>; opens?: 'hover' | 'contextmenu'; todo?: boolean; exempt?: string };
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
    it(`${name}: a callback ref`, async () => {
      let got: Element | null = null;
      await opened(e, render(fx({ ref: (n: Element | null) => { if (n) got = n; } })).container);
      expect(got).toBe(one(e.target!));
      cleanup();
    });
  }
});
