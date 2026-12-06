/* Heading levels (#303): AppBar's title is the page's h1 unless `level` says otherwise, and no heading at all without a
   title; with a large title there is still one heading (the large copy is hidden and not a heading); ListSection's
   header is an h2 under it, or `level`. ColumnChooser opens its panel where `placement` says, below its button's end by
   default. */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { AppBar, ColumnChooser, ListSection, NavigationPage, NavigationStack } from '../src';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act } from 'react';

afterEach(cleanup);

describe('AppBar level', () => {
  it('is the page\'s h1 with nothing set, or the level given', () => {
    render(<AppBar title="Settings" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy();
    cleanup();
    render(<AppBar title="Details" level={2} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Details' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });
  it('has no heading without a title, and keeps its three cells', () => {
    const { container } = render(<AppBar leading={<button>Back</button>} trailing={<button>Edit</button>} />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(container.querySelector('.sg-appbar__bar')!.children.length).toBe(3);
  });
  it.each([[null], [undefined], [false], [true], ['']])('a title of %s is no title: no heading, no large copy, the small title not held hidden', (title) => {
    const { container } = render(<AppBar title={title as never} largeTitle />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(container.ownerDocument.querySelector('.sg-appbar__large')).toBeNull();
    expect(container.querySelector('.sg-appbar')!.hasAttribute('data-large')).toBe(false);
  });
  it('0 is a title', () => {
    render(<AppBar title={0} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('0');
  });
  it('renders the same heading on the server and hydrates without a mismatch', async () => {
    const ui = <><AppBar title="Library" level={2} largeTitle /><ListSection header="Sound" level={3}><ul /></ListSection></>;
    const host = document.createElement('div');
    host.innerHTML = renderToString(ui);
    document.body.appendChild(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => { root = hydrateRoot(host, ui, { onRecoverableError: (e) => errors.push(e) }); });
      expect(errors).toEqual([]);
      expect([...host.querySelectorAll('h1, h2, h3, h4')].map((h) => h.tagName)).toEqual(['H2', 'H3']);
    } finally {
      /* the root is not Testing Library's: unmount it, or its scroll and resize listeners outlive the test */
      await act(async () => root?.unmount());
      host.remove();
    }
  });
  it('with a large title, exposes one heading: the large copy is hidden and not a heading', () => {
    const { container } = render(<AppBar title="Library" largeTitle />);
    expect(screen.getAllByRole('heading').map((h) => [h.tagName, h.textContent])).toEqual([['H1', 'Library']]);
    const large = container.ownerDocument.querySelector('.sg-appbar__large')!;
    expect([large.tagName, large.getAttribute('aria-hidden'), large.textContent]).toEqual(['DIV', 'true', 'Library']);
  });
});

describe('ListSection level', () => {
  it('is an h2 with nothing set (h1 → h2 under an AppBar), or the level given', () => {
    render(<><AppBar title="Settings" /><ListSection header="Sound"><ul /></ListSection><ListSection header="Alerts" level={3}><ul /></ListSection></>);
    expect(screen.getAllByRole('heading').map((h) => [h.tagName, h.textContent])).toEqual([['H1', 'Settings'], ['H2', 'Sound'], ['H3', 'Alerts']]);
  });
  it('has no heading without a header, whatever its level; 0 is a header', () => {
    for (const header of [undefined, null, false, true, '']) {
      const { container } = render(<ListSection header={header as never} level={4} footer="Note"><ul /></ListSection>);
      expect(screen.queryByRole('heading')).toBeNull();
      expect(container.querySelector('section')!.firstChild!.nodeName).toBe('UL');
      cleanup();
    }
    render(<ListSection header={0}><ul /></ListSection>);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('0');
  });
});

describe('NavigationPage level', () => {
  it('is the AppBar\'s h1 with nothing set, or the level given, and its title still takes the focus target', () => {
    render(<NavigationStack><NavigationPage title="Settings" level={2}><p>body</p></NavigationPage></NavigationStack>);
    const h = screen.getByRole('heading', { level: 2, name: 'Settings' });
    expect(h.querySelector('[data-sg-nav-title]')).not.toBeNull();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    cleanup();
    render(<NavigationStack><NavigationPage title="Settings"><p>body</p></NavigationPage></NavigationStack>);
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy();
  });
  it('with no title, no heading and no large copy; the page itself is the focus target', () => {
    for (const title of [null, false, '']) {
      const { container } = render(<NavigationStack><NavigationPage title={title} largeTitle><p>body</p></NavigationPage></NavigationStack>);
      expect(screen.queryByRole('heading')).toBeNull();
      expect(container.querySelector('.sg-appbar__large')).toBeNull();
      const page = container.querySelector('.sg-navpage')!;
      expect([page.getAttribute('tabindex'), page.hasAttribute('data-sg-nav-title'), container.querySelectorAll('[data-sg-nav-title]').length]).toEqual(['-1', true, 1]);
      cleanup();
    }
  });
});

describe('ColumnChooser placement', () => {
  const columns = [{ key: 'a', header: 'A' }, { key: 'b', header: 'B' }];
  const box = (el: Element) => (el as HTMLElement).style;
  it('opens below its button, end edges aligned, with nothing set; above it with "top-end"; at its start with "bottom-start"', () => {
    /* the button at a known place; the panel's own size is 0 in jsdom, so its left edge is the button's right edge */
    const rect = { x: 300, y: 100, left: 300, top: 100, right: 380, bottom: 132, width: 80, height: 32, toJSON() {} } as DOMRect;
    const orig = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) { return this.classList.contains('sg-colchooser__button') ? rect : orig.call(this); };
    try {
      for (const [placement, below, left] of [[undefined, true, 380], ['top-end', false, 380], ['bottom-start', true, 300]] as const) {
        render(<ColumnChooser columns={columns} hidden={[]} onHiddenChange={() => {}} placement={placement} />);
        fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
        const panel = document.querySelector('.sg-colchooser')!;
        const top = parseFloat(box(panel).top);
        expect(below ? top >= 132 : top <= 100).toBe(true);
        expect(parseFloat(box(panel).left)).toBe(left);
        cleanup();
      }
    } finally { HTMLElement.prototype.getBoundingClientRect = orig; }
  });
});
