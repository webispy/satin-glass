/* Where the focus goes after a pop (#605 R-080): back to the control that opened the page; when that control cannot
   take it any more (disabled or hidden meanwhile), to the title of the page now shown, never left on <body>. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, act, waitFor } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { NavigationPage, NavigationStack, useNavigation } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const reduce = () => vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }) as MediaQueryList);

type How = { off?: boolean; hide?: 'hidden' | 'display'; sendOn?: boolean; largeTitle?: boolean };
function Root({ off = false, hide, sendOn = false, largeTitle = false }: How) {
  const nav = useNavigation();
  return (
    <NavigationPage title="Settings" largeTitle={largeTitle}>
      <button type="button" disabled={off} hidden={hide === 'hidden'} style={hide === 'display' ? { display: 'none' } : undefined}
        onFocus={sendOn ? () => screen.getByRole('button', { name: 'Other' }).focus() : undefined}
        onClick={() => nav.push(<Profile />)}>Profile</button>
      <button type="button">Other</button>
    </NavigationPage>
  );
}
function Profile() {
  return <NavigationPage title="Profile"><p>profile</p></NavigationPage>;
}
const title = (name: string) => screen.getByRole('heading', { level: 1, name }).querySelector('[data-sg-nav-title]');
const stack = () => document.querySelector('.sg-nav')!;
const pages = () => stack().querySelectorAll(':scope > .sg-nav__page').length;
const settled = (n: number) => waitFor(() => expect([pages(), stack().hasAttribute('data-moving')]).toEqual([n, false]));
/* the opener focused and pressed, the page it opened shown, then (optionally) the stack rendered again, and Back */
async function there(wrap: (root: ReactElement) => ReactElement, first: How, then?: How) {
  reduce();
  const r = render(wrap(<Root {...first} />));
  const opener = screen.getByRole('button', { name: 'Profile' });
  opener.focus();
  await act(async () => { opener.click(); });
  await settled(2);
  expect(document.activeElement).toBe(title('Profile'));
  if (then) r.rerender(wrap(<Root {...then} />));
  await act(async () => { r.container.querySelector<HTMLElement>('.sg-nav__back')!.click(); });
  await settled(1);
  return opener;
}
const plain = (root: ReactElement) => <NavigationStack>{root}</NavigationStack>;

describe('NavigationStack: the focus after a pop', () => {
  it('goes back to the control that opened the page', async () => {
    const opener = await there(plain, {});
    expect(document.activeElement).toBe(opener);
  });

  it('goes to the page\'s title when that control was disabled meanwhile', async () => {
    const opener = await there(plain, {}, { off: true });
    expect((opener as HTMLButtonElement).disabled).toBe(true);
    expect(document.activeElement).toBe(title('Settings'));
  });

  for (const hide of ['hidden', 'display'] as const) {
    it(`goes to the page's title when that control was hidden meanwhile (${hide})`, async () => {
      await there(plain, {}, { hide });
      expect(document.activeElement).toBe(title('Settings'));
    });
  }

  it('with a large title, to the title in the heading', async () => {
    await there(plain, { largeTitle: true }, { largeTitle: true, off: true });
    expect(document.activeElement).toBe(title('Settings'));
  });

  it('stays where the opener\'s own focus handler sent it', async () => {
    await there(plain, {}, { sendOn: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Other' }));
  });

  it('still goes back when onDepthChange calls flushSync', async () => {
    function App({ root }: { root: ReactElement }) {
      const [, set] = useState(0);
      return <NavigationStack onDepthChange={() => { flushSync(() => set((x) => x + 1)); }}>{root}</NavigationStack>;
    }
    const opener = await there((root) => <App root={root} />, {});
    expect(document.activeElement).toBe(opener);
  });
});
