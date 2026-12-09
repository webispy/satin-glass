/* Two copies of the package loaded at once (an app's own @satin-glass/core beside the one @satin-glass/react uses)
   share one layer stack, focus record and scroll lock (M4 in #395). */
import { describe, it, expect, vi, beforeAll } from 'vitest';

/* jsdom lays nothing out: stand in for layout as overlay.test.ts does, so the buttons can take the focus */
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get(this: HTMLElement) { return this.isConnected ? this.parentElement : null; },
  });
});

const load = async () => { vi.resetModules(); return import('../src/overlay'); };

describe('two copies of core', () => {
  it('see each other\'s layers; Escape closes only the top one, once', async () => {
    const a = await load(), b = await load();
    expect(a).not.toBe(b);
    const onA = vi.fn(), onB = vi.fn();
    const elA = document.body.appendChild(document.createElement('div'));
    const elB = document.body.appendChild(document.createElement('div'));
    const popA = a.pushLayer(onA, true, elA);
    const popB = b.pushLayer(onB, true, elB);
    expect(a.topLayerCount()).toBe(2);
    expect(b.topLayerCount()).toBe(2);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onB).toHaveBeenCalledTimes(1);
    expect(onA).not.toHaveBeenCalled();
    /* the scroll stays locked until both are gone, whichever copy removes which */
    popA();
    expect(document.body.style.overflow).toBe('hidden');
    popB();
    expect(document.body.style.overflow).toBe('');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onA).not.toHaveBeenCalled();
    elA.remove(); elB.remove();
  });

  it('leave one Escape listener: a layer opened later in either copy closes once per press', async () => {
    const a = await load(), b = await load();
    const el = document.body.appendChild(document.createElement('div'));
    /* each copy opens and closes a layer, so each has had the chance to install a listener */
    a.pushLayer(() => {}, false, el)();
    b.pushLayer(() => {}, false, el)();
    const onB = vi.fn(), onA = vi.fn();
    const popA = a.pushLayer(onA, false, el);
    const popB = b.pushLayer(() => { onB(); popB(); }, false, el);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(onB).toHaveBeenCalledTimes(1);
    expect(onA).not.toHaveBeenCalled();
    popA();
    el.remove();
  });

  it('share the focus traps: Tab inside either is its trap\'s, and the focus goes back down across copies', async () => {
    const a = await load(), b = await load();
    const opener = document.body.appendChild(document.createElement('button'));
    const outer = document.body.appendChild(document.createElement('div'));
    const inner = document.body.appendChild(document.createElement('div'));
    const outerBtn = outer.appendChild(document.createElement('button'));
    const innerBtn = inner.appendChild(document.createElement('button'));
    opener.focus();
    const popOuter = a.pushLayer(() => {}, true, outer), releaseOuter = a.trapFocus(outer);
    expect(document.activeElement).toBe(outerBtn);
    const popInner = b.pushLayer(() => {}, true, inner), releaseInner = b.trapFocus(inner, null, outerBtn);
    expect(document.activeElement).toBe(innerBtn);
    /* Tab from inside either trap is the trap's to move, whichever copy is asked */
    expect(a.tabFrom(innerBtn)).toBe(true);
    expect(b.tabFrom(outerBtn)).toBe(true);
    releaseInner(); popInner();
    expect(document.activeElement).toBe(outerBtn);
    releaseOuter(); popOuter();
    expect(document.activeElement).toBe(opener);
    opener.remove(); outer.remove(); inner.remove();
  });
});
