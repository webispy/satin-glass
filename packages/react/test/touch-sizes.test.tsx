/* Theme touchSizes (#913): where the setting is written, and what a theme inside another and its portals get. What the
   sizes are is measured in the browser (touch-sizes.spec.mjs). */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { Portal, ThemeProvider, createTheme, useTheme, type Theme, type TouchSizes } from '../src';

afterEach(cleanup);
const Read = ({ as }: { as: string }) => <output id={as}>{useTheme().touchSizes}</output>;
const T = ({ id, touch, children }: { id: string; touch?: TouchSizes; children?: React.ReactNode }) => (
  <ThemeProvider id={id} theme={touch === undefined ? {} : { touchSizes: touch }}><Read as={`${id}-v`} /><Portal className={`${id}-p`}><i /></Portal>{children}</ThemeProvider>
);
const at = (sel: string) => document.querySelector(sel)!.getAttribute('data-sg-touch-sizes');
/* what is written on the provider, on a portal from it, and what useTheme says */
const says = (id: string) => [at(`#${id}`), at(`.${id}-p`), document.querySelector(`#${id}-v`)!.textContent];

describe('touchSizes', () => {
  it('off unless asked for, and then nothing is written: an app\'s own control sizes are left alone', () => {
    render(<T id="a"><T id="b" touch="off" /></T>);
    expect(says('a')).toEqual([null, null, 'off']); expect(says('b')).toEqual([null, null, 'off']);
    expect(renderToString(<ThemeProvider><b /></ThemeProvider>)).not.toContain('touch-sizes');
  });
  it('written where it changes, inherited without a second time, and always on a portal, which is outside', () => {
    render(<T id="a" touch="on"><T id="b"><T id="c" touch="on" /></T></T>);
    expect(says('a')).toEqual(['on', 'on', 'on']); expect(says('b')).toEqual([null, 'on', 'on']); expect(says('c')).toEqual([null, 'on', 'on']);
  });
  it('inside one that has them, off and auto put the ordinary sizes back first, and so do the portals under them', () => {
    render(<T id="a" touch="on"><T id="b" touch="off"><T id="c"><T id="d" touch="auto" /></T></T><T id="e" touch="auto"><T id="f" /></T></T>);
    expect(says('b')).toEqual(['off reset', 'off reset', 'off']); expect(says('c')).toEqual([null, 'off reset', 'off']);
    expect(says('d')).toEqual(['auto reset', 'auto reset', 'auto']);   /* the ordinary sizes are still a reset's: a portal must not find the app's */
    expect(says('e')).toEqual(['auto reset', 'auto reset', 'auto']); expect(says('f')).toEqual([null, 'auto reset', 'auto']);
  });
  it('follows a change of this theme, and of the one outside alone', () => {
    const App = ({ outer, inner }: { outer?: TouchSizes; inner?: TouchSizes }) => <T id="a" touch={outer}><T id="b" touch={inner} /></T>;
    const { rerender } = render(<App inner="off" />);
    expect(says('b')).toEqual([null, null, 'off']);
    act(() => rerender(<App outer="on" inner="off" />)); expect(says('b')).toEqual(['off reset', 'off reset', 'off']);
    act(() => rerender(<App outer="on" />)); expect(says('b')).toEqual([null, 'on', 'on']);
    act(() => rerender(<App />)); expect(says('b')).toEqual([null, null, 'off']);
  });
  it('is the same on the server as in the browser: auto is the stylesheet\'s to decide', () => {
    const theme: Theme = createTheme({ touchSizes: 'auto' });
    expect(renderToString(<ThemeProvider theme={theme}><b /></ThemeProvider>)).toContain('data-sg-touch-sizes="auto"');
  });
});
