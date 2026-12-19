/* R-083: a ThemeProvider whose theme is written in place (a new object with the same settings at each render, as the
   README shows), or that is given none, hands down the same theme, so a memoised reader does not render again */
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { memo, useState, type ReactElement } from 'react';
import { act } from 'react';
import { ThemeProvider, createTheme, useTheme, type Theme } from '../src';

let renders = 0;
let seen: unknown[] = [];
const Reader = memo(function Reader() { renders++; const t = useTheme(); seen.push(t); return <span>{t.scheme}</span>; });

function Parent({ theme }: { theme: () => Theme | undefined }) {
  const [n, setN] = useState(0);
  (globalThis as { bump?: () => void }).bump = () => setN((x) => x + 1);
  const t = theme();
  return <ThemeProvider theme={t} data-n={n}><Reader /></ThemeProvider>;
}
const bump = () => act(() => { (globalThis as { bump?: () => void }).bump!(); });
const run = (theme: () => Theme | undefined, el?: (p: ReactElement) => ReactElement) => {
  renders = 0; seen = [];
  const tree = <Parent theme={theme} />;
  return render(el ? el(tree) : tree);
};

describe('a ThemeProvider whose parent renders again', () => {
  it('with a theme written in place: its readers do not render again', () => {
    run(() => createTheme({ mode: 'dark' }));
    bump(); bump();
    expect(renders).toBe(1);
  });
  it('with no theme: its readers do not render again', () => {
    run(() => undefined);
    bump();
    expect(renders).toBe(1);
  });
  it('with tokens written in place: a new tokens object is a new theme (compared as given)', () => {
    run(() => createTheme({ mode: 'dark', tokens: { radiusMd: '10px' } as Theme['tokens'] }));
    bump();
    expect(renders).toBe(2);
  });
  it('a setting that changes still reaches its readers', () => {
    let mode: Theme['mode'] = 'dark';
    run(() => createTheme({ mode }));
    mode = 'light';
    bump();
    expect(renders).toBe(2);
    expect((seen.at(-1) as { scheme: string }).scheme).toBe('light');
  });
});
