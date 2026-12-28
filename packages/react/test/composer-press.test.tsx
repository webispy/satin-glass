/* Composer: a press on an empty part of the card focuses the field, and keeps the focus there; everything else in the
   card keeps its press. Real coordinates, engines and scrolling are checked in the browser (composer.spec.mjs). */
import { describe, it, expect, vi } from 'vitest';
import { createPortal } from 'react-dom';
import { render, screen, fireEvent, createEvent } from '@testing-library/react';
import { Composer, type ComposerProps } from '../src';

const field = () => screen.getByRole('textbox') as HTMLTextAreaElement;
const q = (s: string) => document.querySelector(s) as HTMLElement;
type At = { x?: number; y?: number };
const pointer = (type: 'pointerDown' | 'pointerMove' | 'pointerCancel', el: Element, init: object = {}) => {
  const e = createEvent[type](el, { button: 0, isPrimary: true, ...init });
  for (const [k, v] of Object.entries({ clientX: 0, clientY: 0, isPrimary: true, ...init })) if ((e as unknown as Record<string, unknown>)[k] !== v) Object.defineProperty(e, k, { value: v });
  fireEvent(el, e);
};
/* a press from one element to another; says whether the mousedown's default (moving the focus) was prevented */
const press = (from: Element, to: Element = from, init: object = {}, end: At = {}) => {
  pointer('pointerDown', from, init);
  const kept = !fireEvent.mouseDown(from, { button: 0, ...init });
  fireEvent.click(to, { detail: 1, clientX: end.x ?? 0, clientY: end.y ?? 0 });
  return kept;
};
const show = (props: Partial<ComposerProps> = {}) => render(<Composer onSend={() => {}} defaultValue="hello" {...props} />);
const focused = () => document.activeElement === field();

describe('Composer: a press on an empty part', () => {
  it.each([['.sg-composer'], ['.sg-composer__body'], ['.sg-composer__bar'], ['.sg-composer__field'], ['.sg-field__control']])('%s focuses the field', (s) => {
    show({ leading: <button>Model</button> });
    press(q(s));
    expect(focused()).toBe(true);
  });
  it.each([['stacked', 'scroll', '.sg-composer__controls-list'], ['inline', undefined, '.sg-composer__bar--end']] as const)('%s %s: the row too', (layout, controlsOverflow, s) => {
    show({ layout, controlsOverflow, trailing: <button>Model</button> } as Partial<ComposerProps>);
    press(q(s));
    expect(focused()).toBe(true);
  });
  it('the row\'s own box while it does not scroll; not while it does (a stop of its own)', () => {
    show({ trailing: <button>Model</button> });
    const row = q('.sg-composer__controls');
    row.setAttribute('tabindex', '-1');
    press(row);
    expect(focused()).toBe(false);
    row.removeAttribute('tabindex');
    press(row);
    expect(focused()).toBe(true);
  });
  it('the tray beside its cards does, a card does not', () => {
    show({ attachments: <div data-testid="card">a.txt</div> });
    press(screen.getByTestId('card'));
    expect(focused()).toBe(false);
    press(q('.sg-composer__tray-list'));
    expect(focused()).toBe(true);
  });
  it.each([['mouse', true], ['touch', false], ['pen', false]])('a %s press: the browser %s kept from bringing the field into view', (pointerType, preventScroll) => {
    show();
    const focus = vi.spyOn(field(), 'focus');
    press(q('.sg-composer'), undefined, { pointerType });
    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll });
  });
  it('leaves the caret where it was, and keeps the focus and the selection of a focused field', () => {
    show();
    field().setSelectionRange(1, 3, 'backward');
    expect(press(q('.sg-composer'))).toBe(false);
    expect([field().selectionStart, field().selectionEnd, field().selectionDirection]).toEqual([1, 3, 'backward']);
    const blur = vi.fn();
    field().addEventListener('blur', blur);
    expect(press(q('.sg-composer__body'))).toBe(true);
    expect(blur).not.toHaveBeenCalled();
    expect([field().selectionStart, field().selectionEnd]).toEqual([1, 3]);
  });
  it('in a shadow root: focuses, then keeps the focus', () => {
    const root = document.body.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
    const { unmount } = render(<Composer onSend={() => {}} />, { container: root.appendChild(document.createElement('div')) });
    const card = root.querySelector('.sg-composer')!;
    expect(press(card)).toBe(false);
    expect(root.activeElement).toBe(root.querySelector('textarea'));
    expect(press(card)).toBe(true);
    unmount(); root.host.remove();
  });
  it('a read-only field takes it; a disabled one, or one in a disabled fieldset, does not', () => {
    const { rerender } = show({ readOnly: true });
    press(q('.sg-composer'));
    expect(focused()).toBe(true);
    field().blur();
    rerender(<Composer onSend={() => {}} disabled />);
    press(q('.sg-composer'));
    expect(focused()).toBe(false);
    rerender(<fieldset disabled><Composer onSend={() => {}} /></fieldset>);
    press(q('.sg-composer'));
    expect(focused()).toBe(false);
  });
});

describe('Composer: what keeps its press', () => {
  it('controls, a disabled one, words in an element and bare words in the row', () => {
    const { unmount } = show({ leading: <><button data-testid="off" disabled>Off</button><span data-testid="words">12 left</span></>, blockedReason: 'No model' });
    for (const el of [screen.getByTestId('off'), screen.getByTestId('words'), q('.sg-composer__send'), q('.sg-composer__ledge'), q('.sg-composer__reason')]) {
      expect(press(el)).toBe(false);
      expect(focused()).toBe(false);
    }
    unmount();
    show({ leading: 'Bare words' });
    press(q('.sg-composer__controls-list'));
    expect(focused()).toBe(false);
  });
  it('what a slot draws elsewhere (a portal), though React hands its events up', () => {
    show({ leading: <>{createPortal(<div data-testid="far" className="sg-composer__bar" />, document.body)}</> });
    press(screen.getByTestId('far'));
    expect(focused()).toBe(false);
  });
  it('a composer in a slot of another gets its own press', () => {
    render(<Composer onSend={() => {}} aria-label="outer" leading={<Composer onSend={() => {}} aria-label="inner" />} />);
    press(document.querySelectorAll('.sg-composer')[1]);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'inner' }));
  });
  it('a press that began on something else, moved, was cancelled, or was not a plain one', () => {
    show({ leading: <button>Model</button> });
    const card = q('.sg-composer');
    press(screen.getByRole('button', { name: 'Model' }), card);
    press(card, card, {}, { x: 5 });
    press(card, card, { button: 2 });
    press(card, card, { shiftKey: true });
    press(card, card, { isPrimary: false });
    pointer('pointerDown', card); pointer('pointerCancel', card); fireEvent.click(card, { detail: 1 });
    fireEvent.click(card, { detail: 0 });
    expect(focused()).toBe(false);
    press(card, card, { pointerType: 'touch' }, { x: 8 });
    expect(focused()).toBe(true);
  });
  it('a drag that comes back to where it began', () => {
    show();
    const card = q('.sg-composer');
    pointer('pointerDown', card); pointer('pointerMove', card, { clientX: 100 }); pointer('pointerMove', card); fireEvent.click(card, { detail: 1 });
    expect(focused()).toBe(false);
    pointer('pointerDown', card); pointer('pointerMove', card, { clientX: 2 }); fireEvent.click(card, { detail: 1 });
    expect(focused()).toBe(true);
  });
  it('a press let go outside is over: a control that stops its own press does not hand it on', () => {
    show({ leading: <button onPointerDown={(e) => e.stopPropagation()}>Model</button> });
    const card = q('.sg-composer');
    pointer('pointerDown', card);
    press(screen.getByRole('button', { name: 'Model' }), card);
    expect(focused()).toBe(false);
  });
  it('a press that selected words: they stay; words selected before do not stop the next press', () => {
    show();
    let words = '';
    vi.spyOn(document, 'getSelection').mockImplementation(() => ({ isCollapsed: !words, toString: () => words }) as Selection);
    const card = q('.sg-composer');
    pointer('pointerDown', card); words = 'some'; fireEvent.click(card, { detail: 1 });
    expect(focused()).toBe(false);
    press(card);
    expect(focused()).toBe(true);
    vi.restoreAllMocks();
  });
});
