/* A provider inside another takes from it each setting it leaves out (#807, R-487), on the server and in the browser
   alike; one that says 'system' or false says so. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { memo, type ReactNode } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MotionScope, Pagination, Portal, ThemeProvider, createTheme, useMotion, useTheme, type ResolvedTheme, type Theme } from '../src';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); document.body.innerHTML = ''; });
const T = ({ theme, id, className, children }: { theme?: Theme; id?: string; className?: string; children?: ReactNode }) => <ThemeProvider id={id} className={className} theme={theme}>{children}</ThemeProvider>;
const FIVE = ['mode', 'contrast', 'reduceTransparency', 'reduceMotion', 'light'] as const;
const five = (t: Theme) => FIVE.map((k) => t[k]);
const attrs = (el: Element | null) => Object.fromEntries(['theme', 'mode', 'contrast', 'reduce-motion', 'reduce-transparency', 'grooves', 'motion'].map((a) => [a, el!.getAttribute(`data-sg-${a}`)]));
let seen: Record<string, ResolvedTheme> = {};
const Read = ({ as }: { as: string }) => { seen[as] = useTheme(); return null; };
const APP = createTheme({ mode: 'dark', contrast: 'more', reduceTransparency: true, reduceMotion: true, light: false });

describe('createTheme', () => {
  it('gives back what it was given, and no more', () => {
    expect(createTheme()).toEqual({});
    expect(createTheme({ locale: 'ko-KR', light: false })).toStrictEqual({ locale: 'ko-KR', light: false });
  });
});

describe('a provider inside another', () => {
  it('with none outside, takes the defaults', () => {
    render(<T><Read as="a" /></T>);
    expect(five(seen.a)).toEqual(['system', 'system', 'system', 'system', true]);
  });
  it('that sets only the language keeps the rest: a Korean island in a forced-dark app, on the server and hydrated', async () => {
    const tree = <T theme={createTheme({ mode: 'dark' })}><T id="ko" theme={createTheme({ locale: 'ko-KR' })}><Read as="ko" /><Pagination page={1} pageCount={3} onChange={() => {}} /></T></T>;
    const html = renderToString(tree), box = document.body.appendChild(document.createElement('div'));
    box.innerHTML = html;
    const ko = box.querySelector('#ko')!, was = ko.outerHTML;
    expect(attrs(ko)).toMatchObject({ theme: 'system', mode: 'dark', contrast: 'system' });
    expect(ko.getAttribute('lang')).toBe('ko-KR');
    expect(ko.querySelector('nav')!.getAttribute('aria-label')).toBe('페이지 이동');
    expect([seen.ko.scheme, seen.ko.name]).toEqual(['dark', 'dark']);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {}), recoverable: unknown[] = [];
    const root = await act(async () => hydrateRoot(box, tree, { onRecoverableError: (e) => recoverable.push(e) }));
    expect([recoverable, errors.mock.calls]).toEqual([[], []]);
    expect(was).toContain('data-sg-mode="dark"');
    expect(attrs(box.querySelector('#ko'))).toMatchObject({ theme: 'system', mode: 'dark', contrast: 'system' });
    act(() => root.unmount());
  });
  it('takes all five through levels that leave them out, its portal too', () => {
    render(<T theme={APP}><T><T id="in" theme={createTheme({ grooves: 'flat' })}><Read as="in" /><Portal className="over"><i /></Portal></T></T></T>);
    expect(five(seen.in)).toEqual(['dark', 'more', true, true, false]);
    expect([seen.in.name, seen.in.reducedTransparency, seen.in.reducedMotion]).toEqual(['dark-hc', true, true]);
    for (const at of ['#in', '.over']) expect(attrs(document.querySelector(at)), at).toMatchObject({ theme: 'dark-hc', 'reduce-motion': 'true', 'reduce-transparency': 'true', grooves: 'flat' });
  });
  it('that says false, or a value, sets its own; the one inside it takes those', () => {
    render(<T theme={APP}><T theme={createTheme({ mode: 'light', reduceTransparency: false, reduceMotion: false, light: true })}><T><Read as="in" /></T></T></T>);
    expect(five(seen.in)).toEqual(['light', 'more', false, false, true]);
    expect([seen.in.name, seen.in.reducedTransparency, seen.in.reducedMotion]).toEqual(['light-hc', false, false]);
  });
  it('that says \'system\' follows the device again, and so does the one inside it', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
    const back = createTheme({ mode: 'system', contrast: 'system', reduceTransparency: 'system', reduceMotion: 'system' });
    render(<T theme={APP}><T theme={back}><T id="in"><Read as="in" /></T></T></T>);
    expect(five(seen.in)).toEqual(['system', 'system', 'system', 'system', false]);
    expect(attrs(document.querySelector('#in'))).toMatchObject({ theme: 'system', mode: 'system', contrast: 'system', 'reduce-motion': 'false', 'reduce-transparency': 'false' });
  });
  it('an option given as undefined is left out', () => {
    render(<T theme={APP}><T theme={createTheme({ mode: undefined, light: undefined })}><Read as="in" /></T></T>);
    expect(five(seen.in)).toEqual(five(APP));
  });
  it('the reduced transparency class counts as true for the providers inside, which can still say false; on an inner one it wins', () => {
    render(<T className="sg-reduce-transparency" theme={createTheme({ reduceTransparency: false })}><T><Read as="in" /></T><T theme={createTheme({ reduceTransparency: false })}><Read as="not" /><T className="sg-reduce-transparency"><Read as="own" /></T></T></T>);
    expect([seen.in.reducedTransparency, seen.not.reducedTransparency, seen.own.reducedTransparency]).toEqual([true, false, true]);
  });
  it('takes a change of the outer settings, through a memoised child, and nothing from a new object with the same ones', () => {
    let renders = 0;
    const Child = memo(function Child() { renders++; seen.child = useTheme(); return null; });
    const Mid = memo(function Mid() { return <T theme={createTheme({ locale: 'ko-KR' })}><Child /></T>; });
    const tree = (mode: 'light' | 'dark') => <T theme={createTheme({ mode, contrast: 'standard' })}><Mid /></T>;
    const { rerender } = render(tree('light'));
    expect(seen.child.name).toBe('light');
    const before = renders;
    rerender(tree('light'));
    expect(renders).toBe(before);
    rerender(tree('dark'));
    expect([seen.child.name, seen.child.locale]).toEqual(['dark', 'ko-KR']);
  });
  it('messages, tokens and the motion personality pass as before: words add up, tokens stay on their element, MotionScope is in between', () => {
    let motion: string | undefined;
    const Moves = () => { motion = useMotion(); return null; };
    render(<T theme={createTheme({ motion: 'calm', tokens: { accent: '#0a7' }, messages: { cancel: 'No' } })}><MotionScope motion="playful"><T id="in" theme={createTheme({ messages: { hiddenLevels: 'More' } })}><Read as="in" /><Moves /></T></MotionScope></T>);
    expect(seen.in.messages).toMatchObject({ cancel: 'No', hiddenLevels: 'More' });
    expect(seen.in.tokens).toBeUndefined();
    expect(document.querySelector<HTMLElement>('#in')!.style.length).toBe(0);
    expect([motion, attrs(document.querySelector('#in')).motion]).toEqual(['playful', 'playful']);
    expect(seen.in.motion).toBe('playful');   /* useTheme() says the personality in effect, not only this theme's own */
  });
});
