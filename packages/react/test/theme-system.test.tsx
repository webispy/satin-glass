/* A theme left to the system (#807, R-485): its element says what was asked and stays so, on the server, while hydrating
   and after, and the stylesheet answers with its media queries; what script reads follows the system once hydrated.
   That each request then paints the theme the system selects is measured in a browser. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { memo } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MediaViewer, Portal, ThemeProvider, Wheel, createTheme, useTheme, type Theme, type ThemeContrast, type ThemeMode } from '../src';

const MODES: ThemeMode[] = ['light', 'dark', 'system'], CONTRASTS: ThemeContrast[] = ['standard', 'more', 'system'];
/* a system whose settings can change */
function system(on: { dark?: boolean; more?: boolean }) {
  const heard = new Set<() => void>();
  const is = (q: string) => (q.includes('prefers-color-scheme: dark') ? !!on.dark : q.includes('prefers-contrast: more') ? !!on.more : false);
  vi.stubGlobal('matchMedia', (q: string) => ({ get matches() { return is(q); }, media: q, addEventListener: (_: string, f: () => void) => heard.add(f), removeEventListener: (_: string, f: () => void) => heard.delete(f) }));
  return (to: typeof on) => { on = to; for (const f of [...heard]) f(); };
}
const said = (el: Element | null | undefined) => ['data-sg-theme', 'data-sg-mode', 'data-sg-contrast'].map((a) => el!.getAttribute(a));
const want = (mode: ThemeMode, contrast: ThemeContrast) => (mode === 'system' || contrast === 'system' ? ['system', mode, contrast] : [`${mode}${contrast === 'more' ? '-hc' : ''}`, null, null]);
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); document.body.innerHTML = ''; });

const Read = ({ to }: { to: string[] }) => { const t = useTheme(); to.push(`${t.scheme} ${t.name}`); return null; };

describe('a theme left to the system', () => {
  for (const mode of MODES) for (const contrast of CONTRASTS) it(`${mode}, ${contrast}: the same element on the server and hydrated, its portal too, and useTheme() says the theme drawn`, async () => {
    system({ dark: true, more: true });
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {}), seen: string[] = [], recoverable: unknown[] = [];
    const tree = <ThemeProvider theme={createTheme({ mode, contrast })}><Read to={seen} /><Portal className="over"><i /></Portal></ThemeProvider>;
    const box = document.body.appendChild(document.createElement('div'));
    box.innerHTML = renderToString(tree);
    const el = box.firstElementChild!;
    expect(said(el)).toEqual(want(mode, contrast));
    const guess = `${mode === 'dark' ? 'dark' : 'light'} ${mode === 'dark' ? 'dark' : 'light'}${contrast === 'more' ? '-hc' : ''}`;
    expect(seen).toEqual([guess]);
    const records: MutationRecord[] = [], changed = new MutationObserver((r) => records.push(...r));   /* (given during act, or left for takeRecords) */
    changed.observe(el, { attributes: true, attributeFilter: ['data-sg-theme', 'data-sg-mode', 'data-sg-contrast', 'data-sg-theme-switching'] });
    const root = await act(async () => hydrateRoot(box, tree, { onRecoverableError: (e) => recoverable.push(e) }));
    expect(box.firstElementChild).toBe(el);
    records.push(...changed.takeRecords()); changed.disconnect();
    expect(records.map((r) => r.attributeName)).toEqual([]);   /* nor did it hold its transitions: no colour changed */
    expect(said(el)).toEqual(want(mode, contrast));
    expect(said(document.querySelector('.over'))).toEqual(want(mode, contrast));
    const scheme = mode === 'light' ? 'light' : 'dark', hc = contrast === 'standard' ? '' : '-hc';
    expect(seen.at(-1)).toBe(`${scheme} ${scheme}${hc}`);
    expect([recoverable, errors.mock.calls]).toEqual([[], []]);
    act(() => root.unmount());
  });

  it('nests either way round: each element says its own', () => {
    const html = renderToString(
      <ThemeProvider theme={createTheme({ mode: 'dark', contrast: 'standard' })}>
        <ThemeProvider id="a" theme={createTheme({ mode: 'system', contrast: 'system' })}><ThemeProvider id="b" theme={createTheme({ mode: 'light', contrast: 'more' })} /></ThemeProvider>
      </ThemeProvider>);
    document.body.innerHTML = html;
    expect(said(document.querySelector('.sg-root'))).toEqual(['dark', null, null]);
    expect(said(document.querySelector('#a'))).toEqual(['system', 'system', 'system']);
    expect(said(document.querySelector('#b'))).toEqual(['light-hc', null, null]);
  });

  it('the system changing holds the transitions of a theme that follows it, and of no other', () => {
    const change = system({}), seen: string[] = [];
    vi.stubGlobal('requestAnimationFrame', () => 1); vi.stubGlobal('cancelAnimationFrame', () => {});
    const { container } = render(<><ThemeProvider theme={createTheme({ mode: 'system' })}><Read to={seen} /><Portal className="over"><i /></Portal></ThemeProvider><ThemeProvider theme={createTheme({ mode: 'light' })} /></>);
    const held = () => [container.children[0], document.querySelector('.over')!, container.children[1]].map((e) => e.hasAttribute('data-sg-theme-switching'));
    expect(held()).toEqual([false, false, false]);
    /* what the theme says is never rewritten on the way, on the element or its portal: only the hold is set */
    const records: MutationRecord[] = [], changed = new MutationObserver((r) => records.push(...r));
    for (const e of [container.children[0], document.querySelector('.over')!]) changed.observe(e, { attributes: true, attributeFilter: ['data-sg-theme', 'data-sg-mode', 'data-sg-contrast', 'data-sg-theme-switching'] });
    act(() => change({ dark: true }));
    records.push(...changed.takeRecords()); changed.disconnect();
    expect(records.map((r) => r.attributeName)).toEqual(['data-sg-theme-switching', 'data-sg-theme-switching']);
    expect(seen.at(-1)).toBe('dark dark');
    expect(held()).toEqual([true, true, false]);
    expect(said(container.children[0])).toEqual(['system', 'system', 'system']);
  });

  it('the system changing renders no reader of a theme that sets everything itself', () => {
    const change = system({}); let forced = 0, follows = 0;
    const Forced = memo(function Forced() { useTheme(); forced++; return null; }), Follows = memo(function Follows() { useTheme(); follows++; return null; });
    render(<><ThemeProvider theme={createTheme({ mode: 'light', contrast: 'standard' })}><Forced /></ThemeProvider><ThemeProvider theme={createTheme({ mode: 'system' })}><Follows /></ThemeProvider></>);
    const was = [forced, follows];
    act(() => change({ dark: true, more: true }));
    expect([forced - was[0], follows > was[1]]).toEqual([0, true]);
  });

  it('MediaViewer is dark in the contrast its theme asks for; with no theme, the standard one', () => {
    system({ more: true });
    const viewer = <MediaViewer open onClose={() => {}} items={[{ src: 'a.jpg', alt: 'A' }]} />;
    const at = (theme?: Theme) => { const r = render(theme ? <ThemeProvider theme={theme}>{viewer}</ThemeProvider> : viewer), v = said(document.querySelector('.sg-media')); r.unmount(); return v; };
    expect(at(createTheme({ mode: 'light' }))).toEqual(['system', 'dark', 'system']);
    expect(at(createTheme({ mode: 'system', contrast: 'more' }))).toEqual(['dark-hc', null, null]);
    expect(at(createTheme({ mode: 'system', contrast: 'standard' }))).toEqual(['dark', null, null]);
    expect(at()).toEqual(['dark', null, null]);
  });

  it('a still Wheel fades by the system\'s contrast where its theme leaves it so, and by the theme\'s where it does not', () => {
    const change = system({});
    const wheel = (contrast: ThemeContrast) => <ThemeProvider theme={createTheme({ mode: 'system', contrast })}><Wheel aria-label="W" options={['a', 'b', 'c', 'd'].map((v) => ({ value: v, label: v }))} value="a" onChange={() => {}} /></ThemeProvider>;
    const { container } = render(<>{wheel('system')}{wheel('standard')}{wheel('more')}</>);
    const faded = () => [...container.querySelectorAll('.sg-root')].map((r) => Number((r.querySelectorAll('.sg-wheel__item')[2].firstElementChild as HTMLElement).style.opacity).toFixed(2));
    expect(faded()).toEqual(['0.40', '0.40', '0.68']);
    const says = () => [...container.querySelectorAll('.sg-root')].map(said), before = says();
    act(() => change({ more: true }));
    expect(faded()).toEqual(['0.68', '0.40', '0.68']);
    expect(says()).toEqual(before);   /* the Wheel asks the system itself: no attribute tells it */
  });
});
