/* The Composer's review (#733): R-332 to R-335, R-419, R-433, R-436 and R-437. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Composer, ComposerSuggestions, type ComposerProps, type ComposerSuggestionsProps, type ComposerToken } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const PEOPLE = [{ id: 'dana', label: 'Dana Kim' }];
const AT: ComposerSuggestionsProps['triggers'] = [{ char: '@', label: 'People', items: PEOPLE }];
const field = () => screen.getByRole<HTMLTextAreaElement>('textbox');
const edit = (el: HTMLTextAreaElement, inputType: string, put = '', [s, e] = [el.selectionStart, el.selectionEnd], before = true) => {
  el.focus(); el.setSelectionRange(s, e);
  if (before) fireEvent(el, new InputEvent('beforeinput', { bubbles: true, inputType }));
  el.setRangeText(put, s, e, 'end');
  fireEvent(el, new InputEvent('input', { bubbles: true, inputType }));
};
const type = (el: HTMLTextAreaElement, text: string) => { for (const ch of text) edit(el, 'insertText', ch); };
const key = (el: HTMLElement, k: string) => fireEvent.keyDown(el, { key: k });
const later = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const ui = (s: Partial<ComposerSuggestionsProps> = {}, p: Partial<ComposerProps> = {}) => <Composer onSend={() => {}} {...p} suggestions={<ComposerSuggestions triggers={AT} {...s} />} />;
const open = () => field().hasAttribute('aria-controls');

describe('a form reset, and an edit before it is followed', () => {
  const dana: ComposerToken = { char: '@', id: 'dana', text: '@Dana Kim', start: 0, end: 9 };
  it.each([['as a browser says it', true], ['with no beforeinput', false]])('text put over the default draft is no one’s: %s', async (_, before) => {
    const onSend = vi.fn();
    render(<form>{ui({ defaultTokens: [dana] }, { defaultValue: '@Dana Kim', onSend })}</form>);
    const el = field();
    document.querySelector('form')!.reset();
    edit(el, 'insertFromPaste', '@Dana Kim hello', [0, 9], before);
    await later();
    expect(el.value).toBe('@Dana Kim hello');
    key(el, 'Enter');
    expect(onSend).toHaveBeenCalledWith('@Dana Kim hello', []);
  });
  it('what is typed after the default draft keeps its token', async () => {
    const onSend = vi.fn();
    render(<form>{ui({ defaultTokens: [dana] }, { defaultValue: '@Dana Kim', onSend })}</form>);
    const el = field();
    edit(el, 'insertText', 'x', [0, 9]);
    document.querySelector('form')!.reset();
    edit(el, 'insertText', ' hi', [9, 9]);
    await later();
    key(el, 'Enter');
    expect(onSend).toHaveBeenCalledWith('@Dana Kim hi', [dana]);
  });
  it('a syllable composed after another draft was put back is followed from the default', async () => {
    const onSend = vi.fn();
    render(<form>{ui({ defaultTokens: [dana], triggers: [{ char: '@', label: 'People', items: [{ id: 'other', label: 'Dana Kim' }] }] }, { defaultValue: '@Dana Kim', onSend })}</form>);
    const el = field();
    edit(el, 'deleteContentBackward', '', [0, 9]); type(el, '@d'); key(el, 'Enter');
    edit(el, 'deleteContentBackward', '', [9, 10]);
    expect(el.value).toBe('@Dana Kim');
    document.querySelector('form')!.reset();
    el.focus(); el.setSelectionRange(9, 9);
    fireEvent.compositionStart(el);
    edit(el, 'insertCompositionText', ' 가', [9, 9]);
    fireEvent.compositionEnd(el);
    await later();
    fireEvent.click(document.querySelector('.sg-composer__send')!);
    expect(onSend).toHaveBeenCalledWith('@Dana Kim 가', [dana]);
  });
  it('a key the app resets the form on picks and deletes nothing of the draft before', async () => {
    const view = render(<form onKeyDown={(e) => { if (e.key !== 'F1') (e.currentTarget as HTMLFormElement).reset(); }}>{ui({ defaultTokens: [] }, { defaultValue: 'the default', onKeyDown: (e) => { e.currentTarget.form!.reset(); } })}</form>);
    const el = field();
    edit(el, 'deleteContentBackward', '', [0, 11]); type(el, '@d');
    key(el, 'Enter');
    await later();
    expect([el.value, open()]).toEqual(['the default', false]);
    view.unmount();
  });
  it('a reset during a composition: what is composed on is of the default', async () => {
    const onSend = vi.fn();
    render(<form>{ui({ defaultTokens: [dana], triggers: [{ char: '@', label: 'People', items: [{ id: 'other', label: 'Dana Kim' }] }] }, { defaultValue: '@Dana Kim', onSend })}</form>);
    const el = field();
    edit(el, 'deleteContentBackward', '', [0, 9]); type(el, '@d'); key(el, 'Enter');
    fireEvent.compositionStart(el);
    document.querySelector('form')!.reset();
    await later();
    edit(el, 'insertCompositionText', ' 가', [9, 9]);
    fireEvent.compositionEnd(el);
    fireEvent.click(document.querySelector('.sg-composer__send')!);
    expect(onSend).toHaveBeenCalledWith('@Dana Kim 가', [dana]);
  });
  it('a list closed before a reset opens again for the same character after it', () => {
    render(<form>{ui()}</form>);
    type(field(), '@'); key(field(), 'Escape');
    expect(open()).toBe(false);
    document.querySelector('form')!.reset();
    type(field(), '@');
    expect(open()).toBe(true);
  });
  it('a reset the app cancels changes nothing', async () => {
    const onSend = vi.fn();
    render(<form onReset={(e) => e.preventDefault()}>{ui({ defaultTokens: [dana] }, { defaultValue: '@Dana Kim', onSend })}</form>);
    const el = field();
    edit(el, 'insertText', '!', [9, 9]);
    document.querySelector('form')!.reset();
    edit(el, 'insertText', '!', [10, 10]);
    await later();
    key(el, 'Enter');
    expect(onSend).toHaveBeenCalledWith('@Dana Kim!!', [dana]);
  });
});

describe('a trigger that changes while its list is open', () => {
  const slash = (at: 'word' | 'start') => [{ char: '/', label: 'Commands', at, items: [{ id: 'sum', label: 'summarise' }] }];
  it('closes a list its new place does not allow, and Enter picks nothing', () => {
    const view = render(ui({ triggers: slash('word') }));
    type(field(), 'please /su');
    expect(open()).toBe(true);
    view.rerender(ui({ triggers: slash('start') }));
    expect(open()).toBe(false);
    key(field(), 'Enter');
    expect(field().value).not.toContain('/summarise');
    view.rerender(ui({ triggers: slash('word') }));
    expect(open(), 'does not come back by itself').toBe(false);
  });
  it('keeps one its new place allows', () => {
    const view = render(ui({ triggers: slash('word') }));
    type(field(), '/su');
    view.rerender(ui({ triggers: slash('start') }));
    expect(open()).toBe(true);
  });
});

describe('maxLength', () => {
  it.each([[5, '@d'], [9, '@Dana Kim'], [10, '@Dana Kim ']])('%i: a pick leaves %j', (maxLength, left) => {
    render(ui({}, { maxLength }));
    type(field(), '@d'); key(field(), 'Enter');
    expect(field().value).toBe(left);
    expect(open()).toBe(false);
  });
});

it('text the browser put back before hydration can be sent at once', () => {
  const onSend = vi.fn(), box = document.body.appendChild(document.createElement('div'));
  box.innerHTML = renderToString(<Composer onSend={onSend} />);
  box.querySelector('textarea')!.value = 'a draft put back';
  let root!: ReturnType<typeof hydrateRoot>;
  act(() => { root = hydrateRoot(box, <Composer onSend={onSend} />); });
  const send = box.querySelector('.sg-composer__send')!;
  expect(send.getAttribute('aria-disabled')).toBeNull();
  fireEvent.click(send);
  expect(onSend).toHaveBeenCalledWith('a draft put back', []);
  act(() => root.unmount()); box.remove();
});

it('of rows with one id, the first is offered, or none', () => {
  render(ui({ triggers: [{ char: '@', label: 'People', items: [{ id: '1', label: 'Alex Kim' }, { id: '1', label: 'Kim Lee' }] }] }));
  type(field(), '@kim');
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Alex Kim']);
  type(field(), ' '); type(field(), '@lee');
  expect(screen.queryAllByRole('option')).toEqual([]);
});

it('a row’s icon is not in its name', () => {
  render(ui({ triggers: [{ char: '@', label: 'People', items: [{ id: '1', label: 'Dana', icon: <img alt="Profile picture" /> }] }] }));
  type(field(), '@');
  expect(screen.getByRole('option', { name: 'Dana' })).toBeTruthy();
});

it('the starting tokens are read once', () => {
  let reads = 0;
  const t = Object.defineProperty({ char: '@', id: 'dana', text: '@Dana Kim', start: 0 }, 'end', { enumerable: true, get: () => { reads++; return 9; } }) as ComposerToken;
  const view = render(ui({ defaultTokens: [t] }, { defaultValue: '@Dana Kim' }));
  const first = reads;
  view.rerender(ui({ defaultTokens: [t] }, { defaultValue: '@Dana Kim' }));
  type(field(), 'x');
  expect(reads).toBe(first);
});

it('a press on Send leaves no listener behind with the composer', () => {
  const add = vi.spyOn(window, 'addEventListener'), remove = vi.spyOn(window, 'removeEventListener');
  const of = (m: typeof add) => m.mock.calls.filter(([k]) => k === 'pointerup' || k === 'pointercancel').length;
  const view = render(<Composer onSend={() => {}} defaultValue="hi" />);
  const from = of(add) - of(remove as unknown as typeof add), send = document.querySelector('.sg-composer__send')!;
  fireEvent.pointerDown(send, { button: 0, isPrimary: true, pointerId: 1 });
  fireEvent.pointerDown(send, { button: 0, isPrimary: true, pointerId: 2 });
  expect(of(add) - of(remove as unknown as typeof add)).toBeGreaterThan(from);
  view.unmount();
  expect(of(add) - of(remove as unknown as typeof add)).toBe(from);
});
