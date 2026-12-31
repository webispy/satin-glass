/* Breadcrumbs folds by the width it has (#600): the floors each level keeps, which levels go into "…" and in what
   order, what an open menu holds, where the focus goes, and what is rendered where nothing can be measured.
   jsdom has no layout. What is tested here is what the component does with the sizes a ResizeObserver reports: the
   sizes themselves are given below, as the stylesheet would give them (navigation.css), and are not a test of it.
   Whether a browser lays the trail and its ruler out to these sizes is for the e2e suites. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { useLayoutEffect, type ComponentProps, type MouseEvent as ReactMouseEvent, type ReactElement } from 'react';
import { Breadcrumbs, type Crumb } from '../src';

/* The stylesheet's sizes at 14 px text: a name keeps 2.5em (35 px), the current page twice that; beside it the item's
   padding (12 px), a separator (18 px) and an icon (22 px); "…" is 32 px. A name's own width is its text's, from
   `names` (a name not listed is 200 px).
   The observer here reports as a browser's does: after `frame()` (a layout), each box it watches whose size is not
   the one it last reported, 0 × 0 at first (so a box with no size is never reported); nothing once disconnected.
   Only the trail's list and its ruler have sizes. An open menu hears of the list's too, and closes when its anchor has
   no box: the "…" button has one while it is in the page. */
type World = { room: number; slot: number; names: Record<string, number>; keep: number; styled: boolean; laid: boolean };
let undo: (() => void) | undefined;
afterEach(() => { cleanup(); undo?.(); undo = undefined; });
function layout(room: number, names: Record<string, number>, styled = true) {
  const world: World = { room, slot: room, names, keep: 35, styled, laid: true };
  /* a separator before every level but the first in its row (the stylesheet's :first-child), and before "…" unless it
     is the one measured alone */
  const sep = (p: Element) => (p.previousElementSibling && !p.classList.contains('sg-crumb__probe--alone') ? 18 : 0);
  const around = (p: Element) => sep(p) + 12 + (p.hasAttribute('data-sg-icon') ? 22 : 0);
  const name = (p: Element) => p.getAttribute('data-label') ?? p.textContent!;
  const size = (el: Element): number | null => {
    if (!el.matches('.sg-breadcrumbs > ol, .sg-crumb__probe, .sg-crumb__floor')) return null;
    if (!world.laid || !el.isConnected) return 0;
    /* the list is as wide as the room. A width written on it would win over the stylesheet's (and an app's), as an
       inline style does in a browser, up to the slot the trail is in (max-width: 100%) */
    if (el.matches('ol')) { const own = parseFloat((el as HTMLElement).style.width); return own ? Math.min(own, world.slot) : world.room; }
    if (!world.styled) return 0;   /* inline boxes: no size to report */
    if (el.matches('.sg-crumb__floor')) return around(el.parentElement!) + world.keep * (el.parentElement!.hasAttribute('data-sg-current') ? 2 : 1);
    return el.classList.contains('sg-crumb__probe--more') ? sep(el) + 32 : around(el) + (world.names[name(el)] ?? 200);
  };
  const live = new Set<Observer>();
  let reports = 0;
  class Observer {
    private last = new Map<Element, number>();
    constructor(private cb: (entries: unknown[]) => void) {}
    observe(el: Element) { if (size(el) !== null && !this.last.has(el)) { this.last.set(el, 0); live.add(this); } }
    unobserve(el: Element) { this.last.delete(el); }
    disconnect() { this.last.clear(); live.delete(this); }
    flush() {
      const entries: unknown[] = [];
      this.last.forEach((was, el) => { const w = size(el)!; if (w !== was) { this.last.set(el, w); entries.push({ target: el, contentRect: { width: w }, borderBoxSize: [{ inlineSize: w }] }); } });
      if (entries.length) { reports++; this.cb(entries); }
    }
  }
  const RO = globalThis.ResizeObserver;
  globalThis.ResizeObserver = Observer as unknown as typeof ResizeObserver;
  const rects = Element.prototype.getClientRects;
  Element.prototype.getClientRects = function (this: Element) { return this.matches('.sg-crumb__more') && this.isConnected ? ([this.getBoundingClientRect()] as unknown as DOMRectList) : rects.call(this); };
  undo = () => { globalThis.ResizeObserver = RO; Element.prototype.getClientRects = rects; };
  /* a frame: layout, then the observers, again while a report changed a box (a browser stops at some depth; a trail
     that never settles fails here) */
  const frame = () => act(() => { for (let i = 0, before = -1; before !== reports; i++) { if (i > 20) throw new Error('the trail does not settle'); before = reports; [...live].forEach((o) => o.flush()); } });
  return { world, frame, resize: (w: number) => { world.room = world.slot = w; frame(); }, live: () => live.size, reports: () => reports };
}
/* what the trail shows, in order: each level's name, and … for the fold */
const shown = (nav: Element) => Array.from(nav.querySelectorAll('ol > li')).map((li) => (li.classList.contains('sg-crumb--more') ? '…' : li.querySelector('.sg-crumb__label')!.textContent));
const list = (nav: Element) => nav.querySelector('ol')!;
const folded = async () => (await screen.findAllByRole('menuitem')).map((x) => x.textContent);
/* rendered, and laid out once */
function mount(l: ReturnType<typeof layout>, ui: ReactElement) {
  const r = render(ui);
  l.frame();
  return { ...r, nav: r.container.querySelector('nav')! };
}

/* five levels, so the count rule (more than five) folds none. Least widths: Home 42 (its own: narrower than its floor
   of 47), Documents 65, 2026 60 (its own, under its floor of 65), Travel plans 65, the current page 100: 332 in all.
   With "…" (50 after a separator, 32 at the start): 317 without Documents, 257 without 2026 as well, 197 without
   Home, 132 for "…" and the current page. At their own widths the five take 532. */
const NAMES = { Home: 30, Documents: 70, 2026: 30, 'Travel plans': 80, 'Autumn walking route': 190 };
const trail = (): Crumb[] => [{ label: 'Home', href: '#h' }, { label: 'Documents', href: '#d' }, { label: '2026', href: '#y' }, { label: 'Travel plans', href: '#p' }, { label: 'Autumn walking route' }];
const ALL = ['Home', 'Documents', '2026', 'Travel plans', 'Autumn walking route'];

describe('Breadcrumbs in narrow room', () => {
  it('with room for every level at its floor, shows them all; a level no wider than its floor keeps its own width', () => {
    const l = layout(332, NAMES);
    const { nav } = mount(l, <Breadcrumbs items={trail()} />);
    expect(shown(nav)).toEqual(ALL);
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(true);
    expect(Array.from(nav.querySelectorAll('ol > li')).map((li) => li.hasAttribute('data-sg-whole'))).toEqual([true, false, true, false, false]);
    expect(screen.queryByRole('button')).toBeNull();
    /* a pixel less, and the first level after the head goes into "…" */
    l.resize(331);
    expect(shown(nav)).toEqual(['Home', '…', '2026', 'Travel plans', 'Autumn walking route']);
  });
  it('folds on the observer\'s first report, as few levels as the room asks, and names them in the menu in their order', async () => {
    const l = layout(300, NAMES);
    const r = render(<Breadcrumbs items={trail()} />), nav = r.container.querySelector('nav')!;
    /* rendered, nothing reported yet: the count rule's trail, without floors */
    expect(shown(nav)).toEqual(ALL);
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(false);
    l.frame();
    expect(l.reports()).toBe(1);
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(true);
    /* the "…" button and the landmark are named as for a trail folded by count */
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBe(nav);
    const more = screen.getByRole('button', { name: 'Show hidden levels' });
    expect([more.getAttribute('aria-haspopup'), more.getAttribute('aria-expanded')]).toEqual(['menu', 'false']);
    expect(Array.from(nav.querySelectorAll('[aria-current="page"]')).map((x) => x.textContent)).toEqual(['Autumn walking route']);
    fireEvent.click(more);
    expect(await folded()).toEqual(['Documents', '2026']);
  });
  it('gives up levels in order: after the head down to the parent, then the head, then the parent; never the current page', () => {
    const l = layout(600, NAMES);
    const { nav } = mount(l, <Breadcrumbs items={trail()} />);
    const at = (w: number) => { l.resize(w); return shown(nav).join(' > '); };
    expect(at(317)).toBe('Home > … > 2026 > Travel plans > Autumn walking route');
    expect(at(316)).toBe('Home > … > Travel plans > Autumn walking route');
    expect(at(257)).toBe('Home > … > Travel plans > Autumn walking route');
    expect(at(256)).toBe('… > Travel plans > Autumn walking route');
    /* "…" starts the trail: no separator before it */
    expect(nav.querySelector('.sg-crumb--more .sg-crumb__sep')).toBeNull();
    expect(at(197)).toBe('… > Travel plans > Autumn walking route');
    expect(at(196)).toBe('… > Autumn walking route');
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(true);
    /* no room for "…" and the current page at its floor: of the trails that do not fit, this one asks for the least,
       and without floors it shrinks */
    expect(at(131)).toBe('… > Autumn walking route');
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(false);
    /* and back, each level as soon as it fits again */
    expect(at(132)).toBe('… > Autumn walking route');
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(true);
    expect(at(197)).toBe('… > Travel plans > Autumn walking route');
    expect(at(257)).toBe('Home > … > Travel plans > Autumn walking route');
    expect(at(331)).toBe('Home > … > 2026 > Travel plans > Autumn walking route');
    expect(at(332)).toBe('Home > Documents > 2026 > Travel plans > Autumn walking route');
    expect(nav.querySelector('.sg-crumb--more')).toBeNull();
  });
  it('does not fold a level narrower than the "…" that would replace it, unless the trail fits that way', () => {
    /* a 20 px parent and a current page whose floor is 100: 120 as they are, 132 as "…" and the current page */
    const l = layout(119, { Up: 8, 'Autumn walking route': 190 });
    const { nav } = mount(l, <Breadcrumbs items={[{ label: 'Up', href: '#u' }, { label: 'Autumn walking route' }]} />);
    expect(shown(nav)).toEqual(['Up', 'Autumn walking route']);
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(false);
    expect(screen.queryByRole('button')).toBeNull();
    l.resize(40);
    expect(shown(nav)).toEqual(['Up', 'Autumn walking route']);
    l.resize(120);
    expect(shown(nav)).toEqual(['Up', 'Autumn walking route']);
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(true);
    /* it does fold where the trail fits that way: 20 + 45 + 100 = 165 as it is, 32 + 45 + 100 = 177 with "…" for the
       20 px level, and 132 for "…" and the current page */
    cleanup(); undo?.();
    const m = layout(140, { Up: 8, Hi: 15, 'Autumn walking route': 190 });
    const second = mount(m, <Breadcrumbs items={[{ label: 'Up', href: '#u' }, { label: 'Hi', href: '#i' }, { label: 'Autumn walking route' }]} />);
    expect(shown(second.nav)).toEqual(['…', 'Autumn walking route']);
    expect(list(second.nav).hasAttribute('data-sg-fit')).toBe(true);
    m.resize(165);
    expect(shown(second.nav)).toEqual(['Up', 'Hi', 'Autumn walking route']);
  });
  it('charges a level what the stylesheet holds it to: its own width where it keeps that, its floor otherwise, to a fraction of a pixel', () => {
    const four = (): Crumb[] => [{ label: 'A', href: '#a' }, { label: 'B', href: '#b' }, { label: 'C', href: '#c' }, { label: 'Autumn walking route' }];
    const whole = (nav: Element) => Array.from(nav.querySelectorAll('ol > li')).map((li) => li.hasAttribute('data-sg-whole'));
    /* three levels 0.4 px over their floors keep their own widths, 47.4 + 65.4 + 65.4, beside the current page's
       floor of 100: 278.2 in all, not the 277 of their floors. The one allowance is half a pixel on the total */
    const l = layout(277.75, { A: 35.4, B: 35.4, C: 35.4, 'Autumn walking route': 190 });
    const { nav } = mount(l, <Breadcrumbs items={four()} />);
    expect(shown(nav).join('')).toBe('ABCAutumn walking route');
    expect(whole(nav)).toEqual([true, true, true, false]);
    /* (the trail fits, by the half pixel it may be over: its floors apply) */
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(true);
    l.resize(277.65);
    expect(shown(nav).join('')).toBe('A…CAutumn walking route');
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(true);
    l.resize(277.75);
    expect(shown(nav).join('')).toBe('ABCAutumn walking route');
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(true);
    /* 0.6 px over, a level has its floor and is charged that: 277 in all */
    cleanup(); undo?.();
    const m = layout(276.55, { A: 35.6, B: 35.6, C: 35.6, 'Autumn walking route': 190 });
    const second = mount(m, <Breadcrumbs items={four()} />);
    expect(shown(second.nav).join('')).toBe('ABCAutumn walking route');
    expect(whole(second.nav)).toEqual([false, false, false, false]);
    expect(list(second.nav).hasAttribute('data-sg-fit')).toBe(true);
    m.resize(276.45);
    expect(shown(second.nav).join('')).toBe('A…CAutumn walking route');
  });
  it('marks a level that has an icon the same on the level and on its box in the ruler, whatever the icon is drawn with', () => {
    const l = layout(900, NAMES);
    const icons = [<svg key="i" />, '★', false, '', 0];
    const { nav } = mount(l, <Breadcrumbs items={trail().map((c, i) => ({ ...c, icon: icons[i] }))} />);
    const marks = (sel: string) => Array.from(nav.querySelectorAll(sel)).map((x) => x.hasAttribute('data-sg-icon'));
    expect(marks('ol > li')).toEqual([true, true, false, false, true]);
    expect(marks('.sg-breadcrumbs__ruler [data-sg-level]')).toEqual([true, true, false, false, true]);
  });
  it('measures a ruler, not the trail: the count rule\'s levels whatever is folded, text names out of the page\'s text, and no width written on the list', () => {
    const l = layout(300, { ...NAMES, Docs: 30 });
    const { nav, rerender } = mount(l, <Breadcrumbs items={trail().map((c, i) => (i === 2 ? { ...c, label: <b>Docs</b> } : c))} />);
    const ruler = nav.querySelector('.sg-breadcrumbs__ruler')!;
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    expect([ruler.getAttribute('aria-hidden'), ruler.hasAttribute('inert')]).toEqual(['true', true]);
    expect(Array.from(ruler.querySelectorAll('[data-sg-level]')).map((p) => p.getAttribute('data-sg-level'))).toEqual(['0', '1', '2', '3', '4']);
    /* a name that is text is in the page once; a label that is not is rendered again in the ruler */
    expect(screen.getAllByText('Home')).toHaveLength(1);
    expect(ruler.textContent).toBe('Docs');
    /* nothing in the ruler passes for a level, a link or the current page */
    expect(ruler.querySelector('.sg-crumb, .sg-crumb__item, .sg-crumb__label, .sg-crumb__sep, a, button, svg, [aria-current], [href]')).toBeNull();
    expect(list(nav).getAttribute('style')).toBeNull();
    l.resize(200); l.resize(600);
    expect(list(nav).getAttribute('style')).toBeNull();
    /* levels the count rule folds are not in the ruler: it is as wide as the trail that rule shows */
    rerender(<Breadcrumbs maxItems={3} items={trail()} />);
    expect(Array.from(ruler.querySelectorAll('[data-sg-level]')).map((p) => p.getAttribute('data-sg-level'))).toEqual(['0', '3', '4']);
    expect(Array.from(ruler.children).map((p) => p.getAttribute('data-sg-level') ?? (p.classList.contains('sg-crumb__probe--aside') ? 'aside' : '…'))).toEqual(['0', '…', '3', '4', 'aside', 'aside']);
  });
  it('settles when the app gives the list a width of its own (a 200 px list in a 500 px slot)', () => {
    /* the list's width is the room, whatever is folded: no report follows the fold, and the trail stays as it is */
    const l = layout(200, NAMES);
    l.world.slot = 500;
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { nav } = mount(l, <Breadcrumbs items={trail()} />);
      expect(shown(nav)).toEqual(['…', 'Travel plans', 'Autumn walking route']);
      expect(l.reports()).toBe(1);
      for (let i = 0; i < 5; i++) l.frame();
      expect(l.reports()).toBe(1);
      expect(shown(nav)).toEqual(['…', 'Travel plans', 'Autumn walking route']);
      expect(list(nav).getAttribute('style')).toBeNull();
      expect(errors).not.toHaveBeenCalled();
    } finally { errors.mockRestore(); }
  });
  it('the count rule holds: width folds further, and gives back no more than it took', () => {
    const l = layout(600, { A: 60, B: 60, C: 60, D: 60, E: 60, F: 60 });
    const { nav } = mount(l, <Breadcrumbs maxItems={4} items={'ABCDEF'.split('').map((label, i) => ({ label, href: i < 5 ? '#' : undefined }))} />);
    const at = (w: number) => { l.resize(w); return shown(nav).join(' > '); };
    /* least widths: A 47, E 65, F its own 90 (under the current page's floor of 100); "…" 50, or 32 at the start */
    expect(shown(nav).join(' > ')).toBe('A > … > E > F');
    expect(at(252)).toBe('A > … > E > F');
    expect(at(251)).toBe('… > E > F');
    expect(at(187)).toBe('… > E > F');
    expect(at(186)).toBe('… > F');
    expect(at(2000)).toBe('A > … > E > F');
  });
  it('maxItems 0 never folds, by count or for want of room: the levels shrink instead', () => {
    const l = layout(600, NAMES);
    const { nav } = mount(l, <Breadcrumbs maxItems={0} items={trail()} />);
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(true);
    l.resize(200);
    expect(shown(nav)).toEqual(ALL);
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(false);
    expect(screen.queryByRole('button')).toBeNull();
  });
  it('maxItems Infinity folds no trail by count, and any for want of room', () => {
    const letters = 'ABCDEFGHIJKL'.split(''), names = Object.fromEntries(letters.map((x) => [x, 60]));
    const l = layout(2000, names);
    const { nav } = mount(l, <Breadcrumbs maxItems={Infinity} items={letters.map((label) => ({ label, href: '#' }))} />);
    expect(shown(nav)).toEqual(letters);
    /* least widths: A 47, each of the others 65, L (the current page) its own 90: 787 in all */
    l.resize(787);
    expect(shown(nav)).toEqual(letters);
    l.resize(786);
    expect(shown(nav).join('')).toBe('A…CDEFGHIJKL');
    l.resize(300);   /* A, "…", K and L: 47 + 50 + 65 + 90 = 252; with J as well, 317 */
    expect(shown(nav).join('')).toBe('A…KL');
  });
  it('the counts say which levels are kept longest: two from the top and the current page alone', () => {
    const l = layout(600, NAMES);
    const { nav } = mount(l, <Breadcrumbs itemsBeforeCollapse={2} itemsAfterCollapse={1} items={trail()} />);
    const at = (w: number) => { l.resize(w); return shown(nav).join(' > '); };
    /* the levels between go first, from the top: 2026 (60, for a 50 px "…"), then Travel plans; then the head, from
       the fold up */
    expect(at(331)).toBe('Home > Documents > … > Travel plans > Autumn walking route');
    expect(at(321)).toBe('Home > Documents > … > Autumn walking route');
    expect(at(256)).toBe('Home > … > Autumn walking route');
    expect(at(191)).toBe('… > Autumn walking route');
  });
  it('ArrowDown on the closed "…" opens its menu and does not scroll the page; with a modifier it is left alone (R-479)', async () => {
    mount(layout(300, NAMES), <Breadcrumbs items={trail()} />);
    const more = screen.getByRole('button', { name: 'Show hidden levels' });
    act(() => more.focus());
    expect(fireEvent.keyDown(more, { key: 'ArrowDown', metaKey: true })).toBe(true);
    expect(more.getAttribute('aria-expanded')).toBe('false');
    expect(fireEvent.keyDown(more, { key: 'ArrowDown' })).toBe(false);
    expect(await folded()).toEqual(['Documents', '2026']);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    /* again, with the menu open: it stays */
    fireEvent.keyDown(more, { key: 'ArrowDown' });
    expect(more.getAttribute('aria-expanded')).toBe('true');
  });
  it('an open menu keeps its levels while the room grows, takes more as it shrinks, and lets them go when it closes', async () => {
    const l = layout(300, NAMES);
    const { nav } = mount(l, <Breadcrumbs items={trail()} />);
    const more = screen.getByRole('button', { name: 'Show hidden levels' });
    fireEvent.click(more);
    expect(await folded()).toEqual(['Documents', '2026']);
    l.resize(600);
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    expect(await folded()).toEqual(['Documents', '2026']);
    l.resize(200);
    expect(shown(nav)).toEqual(['…', 'Travel plans', 'Autumn walking route']);
    expect(await folded()).toEqual(['Home', 'Documents', '2026']);
    l.resize(600);
    expect(shown(nav)).toEqual(['…', 'Travel plans', 'Autumn walking route']);
    /* closed: the room is there, so every level comes back */
    fireEvent.click(more);
    expect(shown(nav)).toEqual(ALL);
  });
  it('a name that changes is measured again: a shorter one lets the folded level back, a longer one folds it', () => {
    const l = layout(331, { ...NAMES, Docs: 30, 'A much longer name for the documents': 240 });
    const named = (second: string) => trail().map((c, i) => (i === 1 ? { ...c, label: second } : c));
    const { nav, rerender } = mount(l, <Breadcrumbs items={trail()} />);
    expect(shown(nav)).toEqual(['Home', '…', '2026', 'Travel plans', 'Autumn walking route']);
    /* Docs is 60 wide, under its floor: 327 in all */
    rerender(<Breadcrumbs items={named('Docs')} />); l.frame();
    expect(shown(nav)).toEqual(['Home', 'Docs', '2026', 'Travel plans', 'Autumn walking route']);
    expect(nav.querySelectorAll('ol > li')[1].hasAttribute('data-sg-whole')).toBe(true);
    rerender(<Breadcrumbs items={named('A much longer name for the documents')} />); l.frame();
    expect(shown(nav)).toEqual(['Home', '…', '2026', 'Travel plans', 'Autumn walking route']);
    /* the same levels again: nothing is reported, and nothing changes */
    const reports = l.reports();
    rerender(<Breadcrumbs items={named('A much longer name for the documents')} />); l.frame();
    expect(l.reports()).toBe(reports);
    expect(shown(nav)).toEqual(['Home', '…', '2026', 'Travel plans', 'Autumn walking route']);
  });
  it('a folded label that is not text is still measured: one that gets shorter comes back, new JSX with the same words changes nothing', () => {
    const l = layout(331, { ...NAMES, Docs: 30 });
    const labelled = (second: string) => trail().map((c, i) => (i === 1 ? { ...c, label: <b>{second}</b> } : c));
    const { nav, rerender } = mount(l, <Breadcrumbs items={labelled('Documents')} />);
    expect(shown(nav)).toEqual(['Home', '…', '2026', 'Travel plans', 'Autumn walking route']);
    const reports = l.reports();
    rerender(<Breadcrumbs items={labelled('Documents')} />); l.frame();
    expect(l.reports()).toBe(reports);
    rerender(<Breadcrumbs items={labelled('Docs')} />); l.frame();
    expect(shown(nav)).toEqual(['Home', 'Docs', '2026', 'Travel plans', 'Autumn walking route']);
    expect(nav.querySelectorAll('ol > li')[1].hasAttribute('data-sg-whole')).toBe(true);
  });
  it('another language or text size moves the floors with no change to the list\'s box, and the trail follows', () => {
    const l = layout(335, NAMES);
    const { nav } = mount(l, <Breadcrumbs items={trail()} />);
    expect(shown(nav)).toEqual(ALL);
    /* Korean's 3em: 42 px. Home 42 and 2026 60 as they are, the others 72, the current page 114: 360 in all, 338
       without Documents and 278 without 2026 too */
    l.world.keep = 42; l.frame();
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(true);
    l.world.keep = 35; l.frame();
    expect(shown(nav)).toEqual(ALL);
  });
});

describe('Breadcrumbs: the counts', () => {
  const letters = () => 'ABCDEF'.split('').map((label, i) => ({ label, href: i < 5 ? '#' : undefined }));
  const six = (extra: Partial<ComponentProps<typeof Breadcrumbs>>) => {
    const r = render(<Breadcrumbs items={letters()} {...extra} />);
    const nav = r.container.querySelector('nav')!, out = { shown: shown(nav).join(''), current: Array.from(nav.querySelectorAll('ol [aria-current="page"]')).map((x) => x.textContent).join('') };
    r.unmount();
    return out;
  };
  it('the current page has a place whatever the counts say', () => {
    for (const after of [0, -3, 0.5, NaN]) expect(six({ itemsAfterCollapse: after })).toEqual({ shown: 'A…F', current: 'F' });
    expect(six({ itemsBeforeCollapse: 0, itemsAfterCollapse: 0 })).toEqual({ shown: '…F', current: 'F' });
  });
  it('fractions count as the whole number below; counts that leave no middle fold nothing', () => {
    expect(six({ itemsBeforeCollapse: 1.9, itemsAfterCollapse: 2.9 }).shown).toBe('A…EF');
    expect(six({ itemsBeforeCollapse: 3, itemsAfterCollapse: 3 }).shown).toBe('ABCDEF');
    expect(six({ itemsBeforeCollapse: 4, itemsAfterCollapse: 4 }).shown).toBe('ABCDEF');
    expect(six({ itemsBeforeCollapse: 99, itemsAfterCollapse: 0 })).toEqual({ shown: 'ABCDEF', current: 'F' });
    expect(six({ itemsBeforeCollapse: Infinity, itemsAfterCollapse: Infinity }).shown).toBe('ABCDEF');
  });
  it('under width pressure too: a tail of 0 still ends at the current page, and overlapping counts give up the head first', () => {
    const l = layout(2000, Object.fromEntries('ABCDEF'.split('').map((x) => [x, 60])));
    const { nav, rerender } = mount(l, <Breadcrumbs itemsAfterCollapse={0} items={letters()} />);
    expect(shown(nav).join('')).toBe('A…F');   /* 47 + 50 + 90 = 187 */
    l.resize(186);
    expect(shown(nav).join('')).toBe('…F');
    expect(nav.querySelector('ol [aria-current="page"]')!.textContent).toBe('F');
    /* four from the top and four to the end of six: the tail has its four, the head the two that are left */
    l.resize(2000);
    rerender(<Breadcrumbs itemsBeforeCollapse={4} itemsAfterCollapse={4} items={letters()} />); l.frame();
    expect(shown(nav).join('')).toBe('ABCDEF');
    l.resize(397);   /* 47 + 65 × 4 + 90 = 397 */
    expect(shown(nav).join('')).toBe('ABCDEF');
    l.resize(396);   /* without B, for a "…": 47 + 50 + 65 × 3 + 90 = 382 */
    expect(shown(nav).join('')).toBe('A…CDEF');
    l.resize(381);   /* without A: 32 + 65 × 3 + 90 = 317 */
    expect(shown(nav).join('')).toBe('…CDEF');
    l.resize(316);
    expect(shown(nav).join('')).toBe('…DEF');
  });
});

describe('Breadcrumbs: a level chosen from the "…" menu', () => {
  const choose = async (c: Partial<Crumb>, init?: MouseEventInit) => {
    const l = layout(300, NAMES);
    mount(l, <Breadcrumbs items={trail().map((x) => (x.label === '2026' ? { label: x.label, ...c } : x))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show hidden levels' }));
    const item = await screen.findByRole('menuitem', { name: '2026' });
    fireEvent.click(item, init);
    return item;
  };
  afterEach(() => { location.hash = ''; });
  it('with onClick alone: called once, with the press itself', async () => {
    const seen: unknown[] = [];
    const item = await choose({ onClick: (e) => { e.stopPropagation(); seen.push([e.type, e.currentTarget, e.nativeEvent instanceof MouseEvent, e.isPropagationStopped()]); } });
    expect(seen).toEqual([['click', item, true, true]]);
    expect(screen.getByRole('button', { name: 'Show hidden levels' }).getAttribute('aria-expanded')).toBe('false');
  });
  /* a link the browser follows: the item is an <a> with the level's address, and the press is left to it (not
     prevented). That the browser follows it, and that it is drawn as the button rows, is checked in a browser
     (tests/e2e/spec/display.spec.mjs, the lab's trail); a modifier's new tab and <base target> are the browser's own */
  const menuOpen = () => screen.getByRole('button', { name: 'Show hidden levels' }).getAttribute('aria-expanded');
  const pressed = async (c: Partial<Crumb>, init?: MouseEventInit) => {
    const l = layout(300, NAMES);
    mount(l, <Breadcrumbs items={trail().map((x) => (x.label === '2026' ? { label: x.label, ...c } : x))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show hidden levels' }));
    const item = await screen.findByRole('menuitem', { name: '2026' });
    const e = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
    act(() => { item.dispatchEvent(e); });
    return { item, followed: !e.defaultPrevented };
  };
  it.each(['docs/2026', '/top', '?year=2026', '#y', 'https://example.com/a?b=1#c', 'mailto:someone@example.com'])('with href %s: a link to it, followed by the browser, the menu closed', async (href) => {
    const { item, followed } = await pressed({ href });
    expect([item.tagName, item.getAttribute('href'), followed, menuOpen()]).toEqual(['A', href, true, 'false']);
  });
  it('with href and onClick: the handler first (the menu already asked to close), then the browser follows the link', async () => {
    const seen: unknown[] = [];
    const { item, followed } = await pressed({ href: '#y', onClick: (e) => { seen.push([e.type, e.currentTarget, menuOpen()]); } });
    expect(seen).toEqual([['click', item, 'true']]);
    expect([followed, menuOpen()]).toEqual([true, 'false']);
  });
  it('with href and a handler that prevents the click: not followed, and the menu still closes', async () => {
    const on = vi.fn((e: ReactMouseEvent) => e.preventDefault());
    const { followed } = await pressed({ href: '#y', onClick: on });
    expect(on).toHaveBeenCalledTimes(1);
    expect([followed, menuOpen()]).toEqual([false, 'false']);
  });
  it.each(['ctrlKey', 'metaKey', 'shiftKey'] as const)('with %s held: left to the browser (its new tab or window), the menu closed', async (key) => {
    const opened = vi.spyOn(window, 'open').mockImplementation(() => null);
    try {
      const { followed } = await pressed({ href: '#y' }, { [key]: true });
      expect([followed, opened.mock.calls.length, menuOpen()]).toEqual([true, 0, 'false']);
    } finally { opened.mockRestore(); }
  });
  /* the scheme as the browser reads it: any case, leading spaces and control characters, tabs and line ends inside */
  const scripts = ['javascript:void 0', ' JaVaScRiPt:void 0', 'java\tscr\nipt:void 0', '\u0001javascript:void 0'];
  it.each(scripts.map((href) => JSON.stringify(href)))('a javascript: URL is no link, in the menu or the trail, under React 18 as well: %s', async (json) => {
    const href = JSON.parse(json) as string, on = vi.fn();
    const l = layout(300, NAMES);
    mount(l, <Breadcrumbs items={trail().map((x) => (x.label === '2026' || x.label === 'Home' ? { label: x.label, href, onClick: on } : x))} />);
    /* in the trail: a button, with the handler */
    const shownLevel = screen.getByRole('button', { name: 'Home' });
    expect(shownLevel.tagName).toBe('BUTTON');
    fireEvent.click(screen.getByRole('button', { name: 'Show hidden levels' }));
    const item = await screen.findByRole('menuitem', { name: '2026' });
    expect([item.tagName, item.hasAttribute('href')]).toEqual(['BUTTON', false]);
    fireEvent.click(item);
    expect(on).toHaveBeenCalledTimes(1);
    expect(menuOpen()).toBe('false');
  });
  it('the check reads the same on the server: the markup has no such link', () => {
    const html = renderToString(<Breadcrumbs items={[{ label: 'A', href: ' JaVa\tScript:alert(1)' }, { label: 'B' }]} />);
    expect(html).not.toMatch(/href=/);
  });
});

describe('Breadcrumbs: the focus and the menu when the trail changes', () => {
  const link = (name: string) => screen.getByRole('link', { name });
  const more = () => screen.getByRole('button', { name: 'Show hidden levels' });
  it('from a level that folds, to "…", without scrolling; its menu stays closed', () => {
    const l = layout(332, NAMES);
    mount(l, <Breadcrumbs items={trail()} />);
    const asked: unknown[] = [], focus = HTMLElement.prototype.focus;
    const spy = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, o?: FocusOptions) { asked.push(o?.preventScroll); focus.call(this, o); });
    try {
      act(() => link('Documents').focus());
      asked.length = 0;
      l.resize(331);
      expect(document.activeElement).toBe(more());
      expect(asked).toEqual([true]);
      expect(more().getAttribute('aria-expanded')).toBe('false');
      expect(screen.queryByRole('menu')).toBeNull();
      /* more levels fold: it stays on "…" */
      l.resize(200);
      expect(document.activeElement).toBe(more());
    } finally { spy.mockRestore(); }
  });
  it('from a "…" that goes, to the first level it gave back', () => {
    const l = layout(300, NAMES);
    mount(l, <Breadcrumbs items={trail()} />);
    act(() => more().focus());
    /* one of its levels back, "…" still there: it keeps the focus */
    l.resize(320);
    expect(document.activeElement).toBe(more());
    l.resize(600);
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.activeElement).toBe(link('Documents'));
  });
  it('a level that stays keeps the focus, and focus outside the trail is left where it is', () => {
    const l = layout(332, NAMES);
    const { container } = mount(l, <><button type="button">Elsewhere</button><Breadcrumbs items={trail()} /></>);
    const home = link('Home');
    act(() => home.focus());
    l.resize(300);
    expect(document.activeElement).toBe(home);
    const other = container.querySelector('button')!;
    act(() => other.focus());
    l.resize(100); l.resize(600); l.resize(100);
    expect(document.activeElement).toBe(other);
    /* nor is it taken from the page itself */
    act(() => other.blur());
    l.resize(600);
    expect(document.activeElement).toBe(document.body);
  });
  it('Escape in a menu whose "…" goes as it closes: to the first level it gave back', async () => {
    const l = layout(300, NAMES);
    const { nav } = mount(l, <Breadcrumbs items={trail()} />);
    fireEvent.click(more());
    const menu = await screen.findByRole('menu');
    await act(async () => {});
    expect(menu.contains(document.activeElement)).toBe(true);
    l.resize(600);
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    await act(async () => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    expect(shown(nav)).toEqual(ALL);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(document.activeElement).toBe(link('Documents'));
  });
  /* by the options, not the room: the same hand-offs */
  it('options that fold the focused level: to "…", whose menu stays closed', () => {
    const l = layout(2000, NAMES);
    const { nav, rerender } = mount(l, <Breadcrumbs maxItems={5} items={trail()} />);
    act(() => link('Documents').focus());
    rerender(<Breadcrumbs maxItems={4} items={trail()} />); l.frame();
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    expect(document.activeElement).toBe(more());
    expect(more().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();
    /* and from no folding at all */
    cleanup(); undo?.();
    const m = layout(2000, {});
    const six = (max: number) => <Breadcrumbs maxItems={max} items={'ABCDEF'.split('').map((label, i) => ({ label, href: i < 5 ? '#' : undefined }))} />;
    const second = mount(m, six(0));
    act(() => link('B').focus());
    second.rerender(six(4)); m.frame();
    expect(shown(second.nav).join('')).toBe('A…EF');
    expect(document.activeElement).toBe(more());
  });
  it('a level that becomes a link, or stops being one, keeps the focus: in the trail, and in an open menu', async () => {
    const l = layout(2000, {});
    /* C is folded into the menu, E is shown; each a link or a button by \`as\` */
    const six = (as: { C: boolean; E: boolean }) => <Breadcrumbs maxItems={4} items={'ABCDEF'.split('').map((label, i) => ({ label, href: i === 5 ? undefined : (label === 'C' || label === 'E') && !as[label] ? undefined : '#' }))} />;
    const { nav, rerender } = mount(l, six({ C: true, E: true }));
    expect(shown(nav).join('')).toBe('A…EF');
    act(() => link('E').focus());
    rerender(six({ C: true, E: false })); l.frame();
    expect([document.activeElement?.tagName, document.activeElement?.textContent]).toEqual(['BUTTON', 'E']);
    fireEvent.click(more());
    const menu = await screen.findByRole('menu');
    await act(async () => {});
    const c = () => screen.getByRole('menuitem', { name: 'C' });
    act(() => c().focus());
    for (const C of [false, true]) {
      rerender(six({ C, E: false })); l.frame();
      expect([c().tagName, document.activeElement === c(), menu.isConnected, more().getAttribute('aria-expanded')]).toEqual([C ? 'A' : 'BUTTON', true, true, 'true']);
    }
  });
  it('…the same level when the menu starts at another one by then', async () => {
    const l = layout(2000, {});
    const six = (head: number, cLinks: boolean) => <Breadcrumbs maxItems={4} itemsBeforeCollapse={head} items={'ABCDEF'.split('').map((label, i) => ({ label, href: i === 5 || (label === 'C' && !cLinks) ? undefined : '#' }))} />;
    const { nav, rerender } = mount(l, six(2, true));
    fireEvent.click(more());
    await screen.findByRole('menu');
    await act(async () => {});
    const before = screen.getAllByRole('menuitem').map((r) => r.textContent).join('');
    act(() => screen.getByRole('menuitem', { name: 'C' }).focus());
    rerender(six(1, false)); l.frame();
    const after = screen.getAllByRole('menuitem').map((r) => r.textContent).join('');
    expect([before, after, shown(nav).join('')]).toEqual(['CD', 'BCD', 'A…EF']);
    expect([document.activeElement?.tagName, document.activeElement?.textContent]).toEqual(['BUTTON', 'C']);
  });
  it('"…" focused, then maxItems 0: to the first level it gave back', () => {
    const l = layout(300, NAMES);
    const { nav, rerender } = mount(l, <Breadcrumbs items={trail()} />);
    act(() => more().focus());
    rerender(<Breadcrumbs maxItems={0} items={trail()} />); l.frame();
    expect(shown(nav)).toEqual(ALL);
    expect(document.activeElement).toBe(link('Documents'));
  });
  it('a level that passes between the head and the tail is the same element, and keeps the focus', () => {
    const l = layout(2000, NAMES);
    const { nav, rerender } = mount(l, <Breadcrumbs items={trail()} />);
    const home = link('Home');
    act(() => home.focus());
    for (const [max, head] of [[5, 0], [5, 1], [0, 0], [0, 1], [3, 1]]) {
      rerender(<Breadcrumbs maxItems={max} itemsBeforeCollapse={head} items={trail()} />); l.frame();
      expect(shown(nav)[0]).toBe('Home');
      expect(link('Home')).toBe(home);
      expect(document.activeElement).toBe(home);
    }
    /* the parent too, with "…" coming and going before it */
    const parent = link('Travel plans');
    act(() => parent.focus());
    for (const max of [5, 3, 0, 4]) {
      rerender(<Breadcrumbs maxItems={max} items={trail()} />); l.frame();
      expect(link('Travel plans')).toBe(parent);
      expect(document.activeElement).toBe(parent);
    }
  });
  it('a focus that is elsewhere when the trail changes is not taken', () => {
    const l = layout(2000, NAMES);
    const { container, rerender } = mount(l, <><button type="button">Elsewhere</button><Breadcrumbs maxItems={5} items={trail()} /></>);
    const other = container.querySelector('button')!;
    act(() => other.focus());
    rerender(<><button type="button">Elsewhere</button><Breadcrumbs maxItems={4} items={trail()} /></>); l.frame();
    expect(document.activeElement).toBe(other);
    rerender(<><button type="button">Elsewhere</button><Breadcrumbs maxItems={0} items={trail()} /></>); l.frame();
    expect(document.activeElement).toBe(other);
  });
  it('a focus that the same commit puts elsewhere (an app\'s own hand-off) is left there', () => {
    /* the level has the focus when the commit begins, and folds; a layout effect that runs before the trail's own
       puts the focus on another control: it is on something, so it is not handed on to "…" */
    function Mover({ to }: { to?: string }) { useLayoutEffect(() => { if (to) screen.getByRole('button', { name: to }).focus(); }); return null; }
    const page = (max: number, to?: string) => <><Mover to={to} /><button type="button">Elsewhere</button><Breadcrumbs maxItems={max} items={trail()} /></>;
    const l = layout(2000, NAMES);
    const { nav, rerender } = mount(l, page(5));
    act(() => link('Documents').focus());
    rerender(page(4, 'Elsewhere')); l.frame();
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Elsewhere' }));
  });
  it('the focus is read as the trail is committed, not as it was rendered', () => {
    /* A render may be committed later than it ran (under a transition), and the reader may move the focus between
       the two. Here that is something run while the tree renders, after the trail's own render */
    function Between({ run }: { run?: () => void }) { run?.(); return null; }
    const page = (max: number, run?: () => void) => <><Breadcrumbs maxItems={max} items={trail()} /><Between run={run} /></>;
    const l = layout(2000, NAMES);
    const { nav, rerender } = mount(l, page(5));
    /* onto a level that the commit hides: it had no focus when the trail rendered, and "…" has it afterwards */
    rerender(page(4, () => link('Documents').focus())); l.frame();
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    expect(document.activeElement).toBe(more());
    /* and off a level that the commit hides: it had the focus when the trail rendered, and nothing takes it back */
    rerender(page(5)); l.frame();
    act(() => link('Documents').focus());
    rerender(page(4, () => link('Documents').blur())); l.frame();
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    expect(document.activeElement).toBe(document.body);
  });
  it('in a shadow root, a level that stays but is moved past "…" to put the trail in order has the focus given back', () => {
    /* an element that is taken out to be put elsewhere loses the focus (here as in a browser). React puts it back
       where it can see what had it; in a shadow root it sees the host, and the trail gives it back itself */
    const six = (head: number, tail: number) => <Breadcrumbs maxItems={3} itemsBeforeCollapse={head} itemsAfterCollapse={tail} items={'ABCDEF'.split('').map((label, i) => ({ label, href: i < 5 ? '#' : undefined }))} />;
    const host = document.body.appendChild(document.createElement('div')), root = host.attachShadow({ mode: 'open' }), box = root.appendChild(document.createElement('div'));
    try {
      const l = layout(2000, {});
      const r = render(six(2, 1), { container: box });
      l.frame();
      const nav = box.querySelector('nav')!, b = nav.querySelectorAll('a')[1];
      expect(shown(nav).join('')).toBe('AB…F');
      act(() => b.focus());
      expect(root.activeElement).toBe(b);
      r.rerender(six(0, 5)); l.frame();
      expect(shown(nav).join('')).toBe('…BCDEF');
      expect(nav.querySelectorAll('a')[0]).toBe(b);
      expect(root.activeElement).toBe(b);
      r.unmount();
    } finally { host.remove(); }
  });
  it('a level that is no longer a control and has no "…" to go to: the last level that is one', () => {
    const path = (names: string) => <Breadcrumbs maxItems={4} items={names.split('').map((label, i) => ({ label, href: i < names.length - 1 ? '#' : undefined }))} />;
    const l = layout(2000, {});
    const { nav, rerender } = mount(l, path('ABCDEF'));
    expect(shown(nav).join('')).toBe('A…EF');
    /* the path is shorter than where the focus was */
    act(() => link('E').focus());
    rerender(path('ABC')); l.frame();
    expect(shown(nav).join('')).toBe('ABC');
    expect(document.activeElement).toBe(link('B'));
    /* the focused level is the current page now, which is not a control: the level above it */
    rerender(path('AB')); l.frame();
    expect(document.activeElement).toBe(link('A'));
    /* nothing above the current page: nothing to give it to */
    rerender(path('A')); l.frame();
    expect(document.activeElement).toBe(document.body);
  });
  it('an open menu whose "…" goes with the options is closed, and is not open when "…" comes back', async () => {
    const l = layout(300, NAMES);
    const { nav, rerender } = mount(l, <Breadcrumbs items={trail()} />);
    fireEvent.click(more());
    const menu = await screen.findByRole('menu');
    await act(async () => {});
    expect(menu.contains(document.activeElement)).toBe(true);
    rerender(<Breadcrumbs maxItems={0} items={trail()} />); l.frame();
    expect(shown(nav)).toEqual(ALL);
    expect(screen.queryByRole('menu')).toBeNull();
    /* the focus was in the menu: to the first level it listed */
    expect(document.activeElement).toBe(link('Documents'));
    rerender(<Breadcrumbs items={trail()} />); l.frame();
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    expect(more().getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();
    /* the level that had the focus folded again: "…" has it, closed */
    expect(document.activeElement).toBe(more());
  });
  it('another length of path, or a count that gives a level back, closes an open menu, with "…" still there and with it gone', async () => {
    /* six levels in ample room, folded by their number: the menu lists B, C and D */
    const path = (names: string, head = 1) => <Breadcrumbs maxItems={4} itemsBeforeCollapse={head} items={names.split('').map((label, i) => ({ label, href: i < names.length - 1 ? '#' : undefined }))} />;
    const m = layout(2000, {});
    const first = mount(m, path('ABCDEF'));
    fireEvent.click(more());
    expect(await folded()).toEqual(['B', 'C', 'D']);
    await act(async () => {});
    first.rerender(path('ABCDE')); m.frame();
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(shown(first.nav).join('')).toBe('A…DE');
    expect(more().getAttribute('aria-expanded')).toBe('false');
    expect(first.nav.contains(document.activeElement)).toBe(true);
    /* the same path again, other names at the same places: the same levels, the menu stays as it is */
    fireEvent.click(more());
    expect(await folded()).toEqual(['B', 'C']);
    first.rerender(path('AXYDE')); m.frame();
    expect(more().getAttribute('aria-expanded')).toBe('true');
    expect(await folded()).toEqual(['X', 'Y']);
    /* a longer path is another path, though "…" would list what it listed and one more */
    first.rerender(path('AXYDEF')); m.frame();
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(shown(first.nav).join('')).toBe('A…EF');
    expect(more().getAttribute('aria-expanded')).toBe('false');
    /* and the same path with a second level kept at the top: X is no longer the menu's */
    fireEvent.click(more());
    expect(await folded()).toEqual(['X', 'Y', 'D']);
    first.rerender(path('AXYDEF', 2)); m.frame();
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(shown(first.nav).join('')).toBe('AX…EF');
    expect(more().getAttribute('aria-expanded')).toBe('false');
    /* and a path too short for a "…" at all */
    cleanup(); undo?.();
    const l = layout(300, NAMES);
    const { nav, rerender } = mount(l, <Breadcrumbs items={trail()} />);
    fireEvent.click(more());
    const menu = await screen.findByRole('menu');
    await act(async () => {});
    expect(menu.contains(document.activeElement)).toBe(true);
    rerender(<Breadcrumbs items={[{ label: 'Home', href: '#h' }, { label: 'Documents', href: '#d' }, { label: '2026' }]} />); l.frame();
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(shown(nav)).toEqual(['Home', 'Documents', '2026']);
    expect(screen.queryByRole('button')).toBeNull();
    expect(nav.contains(document.activeElement)).toBe(true);
  });
});

describe('Breadcrumbs where nothing can be measured', () => {
  it('with no observer reporting (a test DOM) shows what the count rule gives, with no floors', () => {
    const { container } = render(<Breadcrumbs items={trail()} />);
    const nav = container.querySelector('nav')!;
    expect(shown(nav)).toEqual(ALL);
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(false);
    expect(nav.querySelector('[data-sg-whole]')).toBeNull();
    expect(list(nav).getAttribute('style')).toBeNull();
  });
  it('a trail with no box (hidden) reports nothing and keeps the count rule\'s trail; given one, it folds for its width', () => {
    const l = layout(300, NAMES);
    l.world.laid = false;
    const { nav } = mount(l, <Breadcrumbs items={trail()} />);
    expect(l.reports()).toBe(0);
    expect(shown(nav)).toEqual(ALL);
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(false);
    l.world.laid = true; l.frame();
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    /* hidden again, it stays as it was; shown at another width, it follows that */
    l.world.laid = false; l.frame();
    expect(shown(nav)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    l.world.room = l.world.slot = 600; l.world.laid = true; l.frame();
    expect(shown(nav)).toEqual(ALL);
  });
  it('before the stylesheet is there (the ruler\'s boxes have no size), folds nothing and sets no floors', () => {
    const l = layout(100, NAMES, false);
    const { nav } = mount(l, <Breadcrumbs items={trail()} />);
    expect(shown(nav)).toEqual(ALL);
    expect(list(nav).hasAttribute('data-sg-fit')).toBe(false);
    expect(nav.querySelector('[data-sg-whole]')).toBeNull();
    /* once it is there, the boxes are reported */
    l.world.styled = true; l.frame();
    expect(shown(nav)).toEqual(['…', 'Autumn walking route']);
  });
  it('"…" at the start of a trail has no separator before it, folded by count as by width', () => {
    const { container } = render(<Breadcrumbs maxItems={2} itemsBeforeCollapse={0} items={'ABCD'.split('').map((label) => ({ label }))} />);
    const nav = container.querySelector('nav')!;
    expect(shown(nav)).toEqual(['…', 'C', 'D']);
    expect(nav.querySelector('ol > li')!.querySelector('.sg-crumb__sep')).toBeNull();
    expect(nav.querySelectorAll('.sg-crumb__sep')).toHaveLength(2);
  });
  it('watches the ruler while mounted: again when the count rule\'s levels change, no longer once unmounted', () => {
    const l = layout(600, NAMES);
    const { nav, rerender, unmount } = mount(l, <Breadcrumbs items={trail()} />);
    expect(l.live()).toBe(1);
    /* a sixth level: by count the middle folds, and the new trail is measured */
    rerender(<Breadcrumbs items={[...trail().slice(0, 4), { label: 'Seoul', href: '#s' }, trail()[4]]} />); l.frame();
    expect(l.live()).toBe(1);
    expect(shown(nav)).toEqual(['Home', '…', 'Seoul', 'Autumn walking route']);
    l.resize(256);   /* 42 + 50 + 65 (Seoul is 200 px here) + 100 = 257 */
    expect(shown(nav)).toEqual(['…', 'Seoul', 'Autumn walking route']);
    unmount();
    expect(l.live()).toBe(0);
  });
  it('the server renders the count rule\'s trail; hydrating it in narrow room reports no mismatch, and it folds on the first report after', async () => {
    const html = renderToString(<Breadcrumbs items={trail()} />);
    expect(html).not.toMatch(/data-sg-fit|data-sg-whole|sg-crumb--more|style=/);
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    const l = layout(300, NAMES);
    const errors: unknown[] = [], logged = vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a); });
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => { root = hydrateRoot(host, <Breadcrumbs items={trail()} />, { onRecoverableError: (e) => errors.push(e) }); });
      expect(errors).toEqual([]);
      /* hydrated as the server sent it; the fold is the observer's */
      expect(shown(host.querySelector('nav')!)).toEqual(ALL);
      l.frame();
      expect(errors).toEqual([]);
      expect(shown(host.querySelector('nav')!)).toEqual(['Home', '…', 'Travel plans', 'Autumn walking route']);
    } finally {
      await act(async () => { root?.unmount(); });
      logged.mockRestore(); host.remove();
    }
  });
});
