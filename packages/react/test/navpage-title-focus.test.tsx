/* Where a NavigationPage's focus ring shows (#600 R-012). Focus goes to the title inside the page's one heading, so
   what a screen reader reads stays the same; with a large title, that heading is see-through at the top of the page
   (the large copy shows instead), so the bar marks which title is the more visible one and the ring is drawn round
   that one. The large copy holds no second focus target. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { act } from 'react';
import { AppBar, NavigationPage, NavigationStack, useNavigation } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const reduce = () => vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }) as MediaQueryList);

describe('NavigationPage with a large title', () => {
  it('has one focus target, in the heading; the large copy is marked as the copy and holds none', () => {
    const { container } = render(<NavigationStack><NavigationPage title="Settings" largeTitle><p>body</p></NavigationPage></NavigationStack>);
    const targets = container.querySelectorAll('[data-sg-nav-title]');
    expect(targets.length).toBe(1);
    expect(targets[0].closest('h1')).toBe(screen.getByRole('heading', { level: 1, name: 'Settings' }));
    const copy = container.querySelector('.sg-appbar__large')!;
    expect(copy.getAttribute('aria-hidden')).toBe('true');
    expect(copy.querySelectorAll('[tabindex]').length).toBe(0);
    expect(copy.querySelector('[data-sg-nav-copy]')?.textContent).toBe('Settings');
  });

  it('a push focuses the heading\'s title, and the bar marks the large title as the one shown at the top', async () => {
    reduce();
    let nav!: ReturnType<typeof useNavigation>;
    function Grab() { nav = useNavigation(); return null; }
    const { container } = render(<NavigationStack><NavigationPage title="Settings"><Grab /><p>root</p></NavigationPage></NavigationStack>);
    await act(async () => { nav.push(<NavigationPage title="Profile" largeTitle><p>profile</p></NavigationPage>); });
    const heading = screen.getByRole('heading', { level: 1, name: 'Profile' });
    expect(document.activeElement).toBe(heading.querySelector('[data-sg-nav-title]'));
    const top = container.querySelectorAll('.sg-navpage')[1];
    expect(top.querySelector('.sg-appbar')!.hasAttribute('data-large-shown')).toBe(true);
  });

  it('a page without a large title is not marked', () => {
    const { container } = render(<NavigationStack><NavigationPage title="Settings"><p>body</p></NavigationPage></NavigationStack>);
    expect(container.querySelector('.sg-appbar')!.hasAttribute('data-large-shown')).toBe(false);
  });
});

describe('AppBar large title: which title is the more visible one', () => {
  /* the hand-over's progress p = (bar bottom − large title top) / its height: the large title fades as 1 − 1.6 p and the
     small one comes in as (p − 0.45) / 0.55, so they are equally faint at p = 1 / 1.88 ≈ 0.532 */
  const at = (header: HTMLElement, large: HTMLElement, p: number) => {
    const rect = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 300, width: 300, x: 0, y: top, toJSON() {} }) as DOMRect;
    vi.spyOn(header.querySelector('.sg-appbar__bar') as HTMLElement, 'getBoundingClientRect').mockReturnValue(rect(0, 100));
    vi.spyOn(large, 'getBoundingClientRect').mockReturnValue(rect(100 - p * 40, 40));
    act(() => { window.dispatchEvent(new Event('scroll')); });
  };
  it('is the large title until the two cross, then the small one, and back', () => {
    const { container } = render(<AppBar title="Inbox" largeTitle />);
    const header = container.querySelector('header')!, large = container.querySelector('.sg-appbar__large') as HTMLElement;
    expect(header.hasAttribute('data-large-shown')).toBe(true);
    const seen = [0.2, 0.5, 0.56, 0.8, 1, 0.5, 0].map((p) => { at(header, large, p); return header.hasAttribute('data-large-shown'); });
    expect(seen).toEqual([true, true, false, false, false, true, true]);
  });
  it('keeps its mark through a render, and drops it with the large title', () => {
    const { container, rerender } = render(<AppBar title="Inbox" largeTitle />);
    const header = container.querySelector('header')!;
    at(header, container.querySelector('.sg-appbar__large') as HTMLElement, 1);
    rerender(<AppBar title="Inbox" largeTitle trailing={<button type="button">Edit</button>} />);
    expect(header.hasAttribute('data-large-shown')).toBe(false);
    rerender(<AppBar title="Inbox" />);
    expect(header.hasAttribute('data-large-shown')).toBe(false);
    vi.restoreAllMocks();   /* the bar back at the top of the page */
    rerender(<AppBar title="Inbox" largeTitle />);
    expect(header.hasAttribute('data-large-shown')).toBe(true);
  });
  it('measures a NavigationPage\'s hand-over on the large title\'s text, not the room kept round it for the ring', () => {
    const real = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const cs = real.call(window, el, pseudo);
      return (el as Element).classList.contains('sg-appbar__large') ? ({ ...cs, paddingTop: '4px', paddingBottom: '4px' } as CSSStyleDeclaration) : cs;
    });
    const rect = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 300, width: 300, x: 0, y: top, toJSON() {} }) as DOMRect;
    /* the text 40 px tall with 4 px above and below it, a quarter of the way under the bar */
    const progress = (root: Element, scroller: EventTarget) => {
      const header = root.querySelector('header')!;
      vi.spyOn(header.querySelector('.sg-appbar__bar') as HTMLElement, 'getBoundingClientRect').mockReturnValue(rect(0, 100));
      vi.spyOn(root.querySelector('.sg-appbar__large') as HTMLElement, 'getBoundingClientRect').mockReturnValue(rect(100 - 10 - 4, 48));
      act(() => { scroller.dispatchEvent(new Event('scroll')); });
      return header.style.getPropertyValue('--_p');
    };
    const page = render(<NavigationStack><NavigationPage title="Settings" largeTitle><p>body</p></NavigationPage></NavigationStack>);
    expect(progress(page.container, page.container.querySelector('.sg-nav__scroll')!)).toBe('0.250');
    page.unmount();
    /* an app's own AppBar: its padding is its own and counts as before */
    const bar = render(<AppBar title="Inbox" largeTitle />);
    expect(progress(bar.container, window)).toBe('0.292');
  });
  it('a plain title is shown in the copy as it is', () => {
    const { container } = render(<AppBar title="Inbox" largeTitle />);
    expect(container.querySelector('.sg-appbar__large')!.textContent).toBe('Inbox');
  });
});
