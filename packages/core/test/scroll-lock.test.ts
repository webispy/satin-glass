import { describe, it, expect, afterEach, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pushLayer, holdScrollLock } from '../src';

/* The page's scroll lock under a modal layer (#600: the body was padded by the scrollbar's width, which holds the
   page's content, but everything fixed to the window, a floating bar or the toasts, widened by that width whenever a
   modal opened). jsdom lays nothing out: the window's and the root's widths are given here, and the root's computed
   overflow and scrollbar-gutter, so these check what the lock writes and takes back, not that a browser then holds
   the page still. That is the classic-scrollbars test of tests/e2e/spec/edge.spec.mjs, in a browser whose scrollbars
   take room. */
const root = document.documentElement, body = document.body;
const GAP = '--sg-scroll-lock-gap';
/* `released`: how much wider the page is once the body's overflow, or the root's, is hidden (what a browser would lay out); on an
   ordinary page the lock does not read the width again, so there it is not asked for */
const page = (o: { bar: number; gutter?: string; rootOverflow?: [string, string]; contain?: [string, string]; body?: Record<string, string>; released?: number }) => {
  const width = vi.spyOn(root, 'clientWidth', 'get').mockImplementation(() => window.innerWidth - o.bar + (body.style.overflow === 'hidden' || root.style.overflowY === 'hidden' ? o.released ?? 0 : 0));
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
    const cs = real(el, pseudo);
    if (el === body) return new Proxy(cs, { get: (t, k) => (k === 'contain' ? o.contain?.[1] ?? 'none' : k in (o.body ?? {}) ? o.body![k as string] : Reflect.get(t, k)) });
    return el !== root ? cs : new Proxy(cs, { get: (t, k) => (k === 'overflowX' ? o.rootOverflow?.[0] ?? 'visible' : k === 'overflowY' ? o.rootOverflow?.[1] ?? 'visible' : k === 'contain' ? o.contain?.[0] ?? 'none'
      : k === 'getPropertyValue' ? (name: string) => (name === 'scrollbar-gutter' ? (o.gutter ?? 'auto') : t.getPropertyValue(name)) : Reflect.get(t, k)) });
  });
  return width;
};
const panel = () => { const d = document.createElement('div'); body.append(d); return d; };
const state = () => [body.style.overflow, body.style.paddingRight, root.style.getPropertyValue(GAP)];
const sheet = (css: string) => { const st = document.createElement('style'); st.textContent = css; document.head.append(st); return st; };

afterEach(() => { vi.restoreAllMocks(); body.innerHTML = ''; body.removeAttribute('style'); root.removeAttribute('style'); document.head.querySelectorAll('style').forEach((e) => e.remove()); });

describe('scroll lock', () => {
  it('pads the body by the scrollbar it hides and tells the page that width, until it unlocks', () => {
    page({ bar: 15 });
    const pop = pushLayer(() => {}, true, panel());
    expect(state()).toEqual(['hidden', '15px', '15px']);
    pop();
    expect(state()).toEqual(['', '', '']);
  });
  it('writes neither where no scrollbar takes room (a short page, overlay scrollbars)', () => {
    page({ bar: 0 });
    const pop = pushLayer(() => {}, true, panel());
    expect(state()).toEqual(['hidden', '', '']);
    pop();
    expect(state()).toEqual(['', '', '']);
  });
  it('reads the width once on an ordinary page: the scrollbar it measured is the room the lock gives back', () => {
    const width = page({ bar: 15 });
    const pop = pushLayer(() => {}, true, panel());
    expect(width).toHaveBeenCalledTimes(1);
    pop();
  });
  /* not ordinary: whether the scrollbar goes is not known beforehand, so the width is read again with the overflow
     hidden, and the gap is what the page grew by */
  it('writes neither on a page that keeps a scrollbar gutter of its own, whatever the root’s width then reads', () => {
    for (const gutter of ['stable', 'stable both-edges']) {
      const width = page({ bar: 15, gutter, released: 15 });
      const pop = pushLayer(() => {}, true, panel());
      expect(state()).toEqual(['hidden', '', '']);
      expect(width).toHaveBeenCalledTimes(1);
      pop();
      vi.restoreAllMocks();
    }
  });
  it('writes neither where the lock gives no room back: a root that scrolls or clips by itself, containment stated or implied, a body with no box', () => {
    for (const o of [{ rootOverflow: ['auto', 'scroll'] as [string, string] }, { rootOverflow: ['clip', 'visible'] as [string, string] },
      { contain: ['none', 'style'] as [string, string] }, { contain: ['layout', 'none'] as [string, string] },
      { body: { containerType: 'inline-size' } }, { body: { contentVisibility: 'auto' } }, { body: { display: 'contents' } }]) {
      const width = page({ bar: 15, ...o });
      const pop = pushLayer(() => {}, true, panel());
      expect([JSON.stringify(o), ...state()]).toEqual([JSON.stringify(o), 'rootOverflow' in o ? '' : 'hidden', '', '']);
      expect(width).toHaveBeenCalledTimes(2);
      pop();
      expect(state()).toEqual(['', '', '']);
      vi.restoreAllMocks();
    }
  });
  it('writes both where such a page does give the room back (a root that scrolls, the overflow the body’s own)', () => {
    page({ bar: 15, rootOverflow: ['auto', 'auto'], body: { overflowY: 'auto' }, released: 15 }); sheet('body { padding-right: 6px }');
    const pop = pushLayer(() => {}, true, panel());
    expect(state()).toEqual(['hidden', '21px', '15px']);
    pop();
    expect(state()).toEqual(['', '', '']);
  });
  /* #602 R-157: the window scrolls by the root there, and the body's overflow says nothing of it */
  it('hides the overflow of a root that has its own, overlay scrollbars or not, and gives back what it said inline', () => {
    const own = () => [root.style.overflowX, root.style.overflowY];
    for (const bar of [0, 15]) for (const rootOverflow of [['hidden', 'auto'], ['auto', 'scroll']] as [string, string][]) {
      page({ bar, rootOverflow, released: bar }); root.style.overflowX = rootOverflow[0];
      const pop = pushLayer(() => {}, true, panel());
      expect(own()).toEqual(['hidden', 'hidden']);
      /* the body scrolls nothing here: hidden, one of the window's height would cut the page off */
      expect(body.style.overflow).toBe('');
      pop.pause(true);
      expect(own()).toEqual([rootOverflow[0], '']);
      pop.pause(false);
      expect(own()).toEqual(['hidden', 'hidden']);
      pop();
      expect(own()).toEqual([rootOverflow[0], '']);
      vi.restoreAllMocks(); root.removeAttribute('style');
    }
  });
  it('leaves an ordinary root as it is', () => {
    page({ bar: 15 });
    const pop = pushLayer(() => {}, true, panel());
    expect([root.style.overflowX, root.style.overflowY]).toEqual(['', '']);
    pop();
  });
  it('gives back an inline overflow with its priority, and leaves a body it did not touch its one axis', () => {
    page({ bar: 0, rootOverflow: ['visible', 'scroll'] });
    root.style.setProperty('overflow-y', 'scroll', 'important'); document.body.style.overflowX = 'clip';
    const pop = pushLayer(() => {}, true, panel());
    expect(root.style.overflowY).toBe('hidden');
    pop();
    expect([root.style.overflowY, root.style.getPropertyPriority('overflow-y'), document.body.style.overflowX]).toEqual(['scroll', 'important', 'clip']);
    root.style.overflowY = ''; document.body.style.overflowX = '';
  });
  it('gives the root back when an earlier copy lets the lock go last', () => {
    page({ bar: 0, rootOverflow: ['hidden', 'auto'] });
    const theirs = earlier(shared()), mine = pushLayer(() => {}, true, panel()), last = theirs.push();
    mine();
    expect(root.style.overflowY).toBe('hidden');
    last();
    expect(root.style.overflowY).toBe('');
  });
  it('takes a browser without scrollbar-gutter (an empty computed value) as keeping none', () => {
    page({ bar: 15, gutter: '' });
    const pop = pushLayer(() => {}, true, panel());
    expect(state()).toEqual(['hidden', '15px', '15px']);
    pop();
  });
  it('adds the width to the padding the body has, its own or a stylesheet’s, and gives the body’s own back', () => {
    page({ bar: 15 }); body.style.paddingRight = '4px'; body.style.overflow = 'clip';
    let pop = pushLayer(() => {}, true, panel());
    expect(state()).toEqual(['hidden', '19px', '15px']);
    pop();
    expect(state()).toEqual(['clip', '4px', '']);
    body.removeAttribute('style'); sheet('body { padding-right: 24px }');
    pop = pushLayer(() => {}, true, panel());
    expect(state()).toEqual(['hidden', '39px', '15px']);
    pop();
    expect(state()).toEqual(['', '', '']);
  });
  it('keeps the gap while one of two modals is open, through a hold, and a layer that is no modal sets none', () => {
    page({ bar: 15 });
    const menu = pushLayer(() => {}, false, panel());
    expect(state()).toEqual(['', '', '']);
    const a = pushLayer(() => {}, true, panel()), b = pushLayer(() => {}, true, panel());
    a();
    expect(state()).toEqual(['hidden', '15px', '15px']);
    const release = holdScrollLock();
    b(); menu();
    expect(state()).toEqual(['hidden', '15px', '15px']);
    release(); release();
    expect(state()).toEqual(['', '', '']);
  });
  it('takes the gap back when the last modal is paused, and measures again when it is resumed', () => {
    page({ bar: 15 });
    const pop = pushLayer(() => {}, true, panel());
    pop.pause(true);
    expect(state()).toEqual(['', '', '']);
    vi.restoreAllMocks(); page({ bar: 11 });
    pop.pause(false);
    expect(state()).toEqual(['hidden', '11px', '11px']);
    pop();
    expect(state()).toEqual(['', '', '']);
  });
  it('leaves a declaration it did not write (a lock that hid no scrollbar)', () => {
    page({ bar: 0 }); root.style.setProperty(GAP, '8px');
    const pop = pushLayer(() => {}, true, panel());
    pop();
    expect(root.style.getPropertyValue(GAP)).toBe('8px');
  });
  /* Two copies share the lock, the stack and the holds. One of an earlier version is stood in for by its own lock
     (the lines of syncLock before this change) and a layer put on the shared stack as its pushLayer would: it sets
     `locked`, then hides the overflow and pads the body, and knows nothing of the gap */
  type Earlier = { locked: boolean; savedPad: string; savedOverflow: string; holds: number; stack: { modal?: boolean; paused?: boolean }[] };
  const shared = () => (globalThis as unknown as Record<symbol, Earlier>)[Symbol.for('satin-glass.core.overlay')];
  const earlier = (S: Earlier) => {
    const sync = () => {
      const need = S.stack.some((l) => l.modal && !l.paused) || S.holds > 0;
      if (need === S.locked) return;
      S.locked = need;
      if (need) { const sw = window.innerWidth - root.clientWidth; S.savedPad = body.style.paddingRight; S.savedOverflow = body.style.overflow; body.style.overflow = 'hidden'; if (sw > 0) body.style.paddingRight = `${sw}px`; }
      else { body.style.overflow = S.savedOverflow; body.style.paddingRight = S.savedPad; }
    };
    return { push: () => { const layer = { modal: true }; S.stack.push(layer); sync(); return () => { S.stack.splice(S.stack.indexOf(layer), 1); sync(); }; } };
  };
  it('follows the shared lock whichever copy takes it and whichever lets it go', () => {
    page({ bar: 15 });
    const old = earlier(shared());
    /* this copy takes it, the earlier one lets it go last */
    let mine = pushLayer(() => {}, true, panel()), theirs = old.push();
    expect(state()).toEqual(['hidden', '15px', '15px']);
    mine();
    expect(state()).toEqual(['hidden', '15px', '15px']);
    theirs();
    expect(state()).toEqual(['', '', '']);
    /* the earlier one takes it, this copy lets it go last */
    theirs = old.push();
    expect(state()).toEqual(['hidden', '15px', '15px']);
    mine = pushLayer(() => {}, true, panel());
    theirs();
    expect(state()).toEqual(['hidden', '15px', '15px']);
    mine();
    expect(state()).toEqual(['', '', '']);
  });
  it('is taken up by a copy loaded after an earlier one made the shared state, for the locks taken from then on', async () => {
    page({ bar: 15 });
    const KEY = Symbol.for('satin-glass.core.overlay'), g = globalThis as unknown as Record<symbol, Earlier>, was = g[KEY];
    /* the state as an earlier copy keeps it: `locked` a plain property; and that copy holding a lock already */
    const plain = { ...was, stack: [] as Earlier['stack'], locked: false, holds: 0 } as Earlier;
    expect(Object.getOwnPropertyDescriptor(plain, 'locked')?.set).toBeUndefined();
    g[KEY] = plain;
    const old = earlier(plain), held = old.push();
    expect(state()).toEqual(['hidden', '15px', '']);
    try {
      vi.resetModules();
      const later = await import('../src');
      expect(Object.getOwnPropertyDescriptor(plain, 'locked')?.set).toBeTypeOf('function');
      /* the lock it found held has no gap (the scrollbar it hid cannot be measured any more), under it or after it */
      const nested = later.pushLayer(() => {}, true, panel());
      expect(state()).toEqual(['hidden', '15px', '']);
      nested(); held();
      expect(state()).toEqual(['', '', '']);
      /* the next one has, whichever copy takes it */
      const theirs = old.push();
      expect(state()).toEqual(['hidden', '15px', '15px']);
      theirs();
      const mine = later.pushLayer(() => {}, true, panel());
      expect(state()).toEqual(['hidden', '15px', '15px']);
      mine();
      expect(state()).toEqual(['', '', '']);
    } finally { g[KEY] = was; vi.resetModules(); }
  });
});

describe('--sg-scroll-lock-gap in the stylesheets', () => {
  const dir = join(import.meta.dirname, '../styles');
  const all = readdirSync(dir).filter((f) => f.endsWith('.css')).map((f) => [f, readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')] as const);
  const css = all.find(([f]) => f === 'overlays.css')![1];
  it('is a registered length, 0 unless the lock writes it, and no stylesheet declares it', () => {
    expect(css.match(/@property\s+--sg-scroll-lock-gap\s*\{([^}]*)\}/)?.[1].replace(/\s+/g, ' ').trim()).toBe('syntax: "<length>"; inherits: true; initial-value: 0px;');
    expect(all.filter(([, text]) => /--sg-scroll-lock-gap\s*:/.test(text)).map(([f]) => f)).toEqual([]);
  });
  it('is the toasts’ right inset at both placements: the last `right` or `inset` a rule of theirs sets', () => {
    const sets = [...css.matchAll(/([^{}]*)\{([^}]*)\}/g)].filter(([, sel]) => sel.split(',').some((s) => /^\.sg-toaster(--bottom)?$/.test(s.trim())))
      .map(([, sel, decls]) => [sel.trim(), decls.match(/(?:^|;)\s*(?:right|inset|inset-inline|inset-inline-end):\s*([^;]+)/)?.[1].trim()]).filter(([, v]) => v);
    expect(sets.at(-1)).toEqual(['.sg-toaster, .sg-toaster--bottom', 'var(--sg-scroll-lock-gap, 0px)']);
  });
});
