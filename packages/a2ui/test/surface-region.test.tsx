/* R-180: a surface's region exists only while it holds a surface, and the app can name it */
import type { ReactElement } from 'react';
import { act, render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@satin-glass/react';
import { A2uiSurface, A2uiSurfaces, useA2ui, type A2uiSession } from '../src';
import { components, create, frame, remove } from './helpers';

const text = (t: string, s = 's') => components('1.0', [{ id: 'root', component: 'Text', text: t }], s);
function draw(ui: (a2ui: A2uiSession) => ReactElement, locale = 'en') {
  const box: { a2ui?: A2uiSession } = {};
  function App() { const a2ui = useA2ui(); box.a2ui = a2ui; return ui(a2ui); }
  const r = render(<ThemeProvider theme={createTheme({ locale })}><App /></ThemeProvider>);
  return { ...r, feed: (...m: unknown[]) => act(() => { box.a2ui!.process(m); }) };
}

describe('A2uiSurface', () => {
  it('draws nothing while the agent has not created its surface, and nothing again once it is deleted', () => {
    const { container, feed } = draw((a2ui) => <A2uiSurface a2ui={a2ui} surfaceId="s" />);
    const theme = container.firstElementChild!;   /* the ThemeProvider's own element */
    expect(theme.innerHTML).toBe('');
    feed(create('1.0'), text('Hello'));
    expect(screen.getByRole('region', { name: 'Agent content' })).toBeTruthy();
    feed(remove('1.0'));
    expect(theme.innerHTML).toBe('');
  });
  it('is named by its `label`, in the page\'s language, one name per surface', () => {
    const { feed } = draw((a2ui) => <><A2uiSurface a2ui={a2ui} surfaceId="a" label="Reply 1" /><A2uiSurface a2ui={a2ui} surfaceId="b" label="Reply 2" lang="ja" /></>, 'ko');
    feed(create('1.0', 'a'), text('One', 'a'), create('1.0', 'b'), text('二', 'b'));
    const one = screen.getByRole('region', { name: 'Reply 1' }), two = screen.getByRole('region', { name: 'Reply 2' });
    const name = (r: HTMLElement) => document.getElementById(r.getAttribute('aria-labelledby')!)!;
    /* the app's words are the page's: neither the region nor its name says the session's language */
    expect(name(one).hasAttribute('lang')).toBe(false);
    expect(two.hasAttribute('lang')).toBe(false);
    expect(screen.getByText('二').closest('[lang]')?.getAttribute('lang')).toBe('ja');
  });
});

describe('A2uiSurfaces', () => {
  it('is no region while it holds no surface', () => {
    const { feed } = draw((a2ui) => <A2uiSurfaces a2ui={a2ui} />);
    expect(screen.queryByRole('region')).toBeNull();
    feed(create('1.0'), text('Hello'));
    expect(screen.getByRole('region', { name: 'Agent content' })).toBeTruthy();
  });
  it('stays the named region that holds the focus when the agent deletes the last surface', async () => {
    const { feed } = draw((a2ui) => <A2uiSurfaces a2ui={a2ui} />);
    feed(create('1.0'), components('1.0', [{ id: 'root', component: 'Button', child: 'l', action: { event: { name: 'go' } } }, { id: 'l', component: 'Text', text: 'Go' }]));
    act(() => screen.getByRole('button', { name: 'Go' }).focus());
    /* what the focus lands on, as it lands: a screen reader reads it then */
    const at: (string | null | undefined)[] = [];
    const landed = (e: globalThis.FocusEvent) => { const t = e.target as HTMLElement; at.push(t.getAttribute('role'), document.getElementById(t.getAttribute('aria-labelledby') ?? '')?.textContent); };
    document.addEventListener('focus', landed, true);
    feed(remove('1.0'));
    await frame();
    document.removeEventListener('focus', landed, true);
    expect(at).toEqual(['region', 'Agent content']);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Agent content' }));
    act(() => (document.activeElement as HTMLElement).blur());
    expect(screen.queryByRole('region')).toBeNull();
  });
  it('is named by its `label`', () => {
    const { feed } = draw((a2ui) => <A2uiSurfaces a2ui={a2ui} label="Assistant" />);
    feed(create('1.0'), text('Hello'));
    expect(screen.getByRole('region', { name: 'Assistant' })).toBeTruthy();
  });
});
