import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Composer, ComposerSuggestions, type ComposerSuggestionsProps, type ComposerToken } from '../src';

const PEOPLE = [{ id: 'dana', label: 'Dana Kim', description: 'Design' }, { id: 'dan', label: 'Dan Park', disabled: true }, { id: 'yi', label: '이서연', keywords: ['data'] }];
const TRIGGERS: ComposerSuggestionsProps['triggers'] = [{ char: '@', label: 'People', items: PEOPLE }, { char: '/', label: 'Commands', at: 'start', items: [{ id: 'sum', label: 'summarise' }] }];
const field = () => screen.getByRole<HTMLTextAreaElement>('textbox');
/* one edit as a browser reports it (jsdom has no execCommand: the component's own edits take its fallback) */
const edit = (el: HTMLTextAreaElement, inputType: string, put = '', [s, e] = [el.selectionStart, el.selectionEnd]) => {
  el.focus(); el.setSelectionRange(s, e);
  fireEvent(el, new InputEvent('beforeinput', { bubbles: true, inputType }));
  el.setRangeText(put, s, e, 'end');
  fireEvent(el, new InputEvent('input', { bubbles: true, inputType }));
};
const type = (el: HTMLTextAreaElement, text: string) => { for (const ch of text) edit(el, 'insertText', ch); };
const setup = (props: Partial<ComposerSuggestionsProps> = {}, defaultValue = '') => {
  const onSend = vi.fn(), onTokensChange = vi.fn();
  render(<StrictMode><Composer defaultValue={defaultValue} onSend={onSend} suggestions={<ComposerSuggestions triggers={TRIGGERS} onTokensChange={onTokensChange} {...props} />} /></StrictMode>);
  return { el: field(), onSend, onTokensChange };
};
const key = (el: HTMLElement, k: string, o = {}) => fireEvent.keyDown(el, { key: k, ...o });

describe('ComposerSuggestions', () => {
  it('opens a list at the character, picks with Enter without sending, and sends the token', () => {
    const { el, onSend, onTokensChange } = setup();
    type(el, 'Ask @da');
    expect(screen.getByRole('listbox', { name: 'People' })).toBeTruthy();
    expect(el.getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id);
    expect(el.getAttribute('aria-activedescendant')).toBe(screen.getByRole('option', { name: /Dana Kim/ }).id);
    key(el, 'Enter');
    expect(el.value).toBe('Ask @Dana Kim ');
    expect(onSend).not.toHaveBeenCalled();
    const token = { char: '@', id: 'dana', text: '@Dana Kim', start: 4, end: 13 };
    expect(onTokensChange.mock.calls).toEqual([[[token]]]);
    expect(document.querySelector('.sg-composer__token')?.textContent).toBe('@Dana Kim');
    expect(el.hasAttribute('aria-controls')).toBe(false);
    fireEvent.keyUp(el, { key: 'Enter' }); key(el, 'Enter');
    expect(onSend).toHaveBeenCalledWith('Ask @Dana Kim ', [token]);
    expect(el.value).toBe('');
    expect(document.querySelector('.sg-composer__token')).toBeNull();
  });
  it('has no active row until something is typed; Enter then closes the list and sends nothing', () => {
    const { el, onSend } = setup();
    type(el, '@');
    expect(el.hasAttribute('aria-activedescendant')).toBe(false);
    key(el, 'Enter');
    expect(el.hasAttribute('aria-controls')).toBe(false);
    expect([el.value, onSend.mock.calls.length]).toEqual(['@', 0]);
    type(el, 'd');
    expect(el.hasAttribute('aria-controls'), 'stays closed for this character').toBe(false);
  });
  it('moves over a disabled row and stops at the ends', () => {
    const { el } = setup();
    type(el, '@');
    key(el, 'ArrowDown'); key(el, 'ArrowDown'); key(el, 'ArrowDown');
    expect(document.getElementById(el.getAttribute('aria-activedescendant')!)?.textContent).toBe('이서연');
    key(el, 'ArrowUp'); key(el, 'ArrowUp');
    expect(document.getElementById(el.getAttribute('aria-activedescendant')!)?.textContent).toContain('Dana Kim');
  });
  it('removes a token whole with Backspace after it, and makes it text when it is edited', () => {
    const { el, onTokensChange } = setup({ defaultTokens: [{ char: '@', id: 'dana', text: '@Dana Kim', start: 3, end: 12 }] }, 'hi @Dana Kim');
    el.focus(); el.setSelectionRange(12, 12);
    key(el, 'Backspace');
    expect(el.value).toBe('hi ');
    expect(onTokensChange).toHaveBeenLastCalledWith([]);
  });
  it('opens a command only at the start, and nothing in an address', () => {
    const { el } = setup();
    type(el, 'me@d'); expect(el.hasAttribute('aria-controls')).toBe(false);
    type(el, ' /'); expect(el.hasAttribute('aria-controls')).toBe(false);
  });
  it('leaves the keys to an IME, and follows its text', () => {
    const { el, onSend } = setup();
    type(el, '@');
    fireEvent.compositionStart(el);
    edit(el, 'insertCompositionText', 'ㅇ', [1, 1]); edit(el, 'insertCompositionText', '이', [1, 2]);
    expect(document.getElementById(el.getAttribute('aria-activedescendant')!)?.textContent).toBe('이서연');
    key(el, 'Enter', { isComposing: true, keyCode: 229 });
    expect(el.value).toBe('@이');
    fireEvent.compositionEnd(el);
    fireEvent.keyUp(el, { key: 'Enter' }); key(el, 'Enter');
    expect([el.value, onSend.mock.calls.length]).toEqual(['@이서연 ', 0]);
  });
  it('shows a remote list as it comes, and only for the last query', async () => {
    const asked: { q: string; signal: AbortSignal; answer: (x: { id: string; label: string }[]) => void; fail: () => void }[] = [];
    const { el, onSend } = setup({ triggers: [{ char: '@', label: 'People', items: (q, signal) => new Promise((answer, fail) => { asked.push({ q, signal, answer, fail: () => fail(new Error('x')) }); }) }] });
    type(el, '@a');
    expect(screen.getByRole('status').textContent).toBe('Loading…');
    const a = asked.at(-1)!;
    type(el, 'b');
    expect([a.signal.aborted, asked.at(-1)!.q]).toEqual([true, 'ab']);
    await act(async () => a.answer([{ id: '1', label: 'Old' }]));
    expect(screen.queryByRole('option')).toBeNull();
    await act(async () => asked.at(-1)!.answer([{ id: '2', label: 'Abby' }]));
    expect(screen.getByRole('option').textContent).toBe('Abby');
    type(el, 'c');
    expect(screen.queryByRole('option')).toBeNull();
    await act(async () => asked.at(-1)!.fail());
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Could not load the list'));
    expect(onSend).not.toHaveBeenCalled();
  });
  const T = (id: string, start: number, text = '@Kim') => ({ char: '@', id, text, start, end: start + text.length });
  /* an app that holds the draft, and answers an edit in its own way */
  const Held = ({ text = '', tokens = [], take = (x) => x, onSend = () => {}, told, ...p }: { text?: string; tokens?: ComposerToken[]; take?: (now: string, was: string) => string; onSend?: (t: string, k: ComposerToken[]) => void; told?: (k: ComposerToken[]) => void; sendKey?: 'mod+enter' }) => {
    const [v, setV] = useState(text);
    return (<><button onClick={() => setV('@Kim there')}>put</button>
      <Composer value={v} onChange={(e) => { const x = e.currentTarget.value; setV((was) => take(x, was)); }} onSend={onSend} {...p}
        suggestions={<ComposerSuggestions triggers={TRIGGERS} defaultTokens={tokens} onTokensChange={told} />} /></>);
  };
  const marks = () => [...document.querySelectorAll('.sg-composer__token')].map((x) => x.textContent);
  it('tells the app once of an edit, and not of one it refused', () => {
    const told = vi.fn();
    const { unmount } = render(<Held text="@Kim" tokens={[T('A', 0)]} told={told} />);
    edit(field(), 'insertText', 'x', [0, 0]); edit(field(), 'insertText', ' ', [1, 1]);
    expect(told.mock.calls).toEqual([[[T('A', 1)]], [[T('A', 2)]]]);
    unmount(); told.mockClear();
    render(<Held text="@Kim @Kim" tokens={[T('A', 0), T('B', 5)]} told={told} take={(_, was) => was} />);
    edit(field(), 'deleteByCut', '', [0, 5]);
    expect([field().value, marks(), told.mock.calls]).toEqual(['@Kim @Kim', ['@Kim', '@Kim'], []]);
  });
  it('takes back a pick the app refused, and follows one it changed', () => {
    const onSend = vi.fn();
    const { unmount } = render(<Held onSend={onSend} take={(x, was) => (x.endsWith(' ') ? was : x)} />);
    type(field(), '@dana'); key(field(), 'Enter');
    expect([field().value, marks()]).toEqual(['@dana', []]);
    unmount();
    render(<Held onSend={onSend} take={(x) => x.trimEnd()} />);
    type(field(), '@dana'); key(field(), 'Enter');
    expect([field().value, marks()]).toEqual(['@Dana Kim', ['@Dana Kim']]);
  });
  it('takes no token into text the app puts there: the same name can be another person', () => {
    const onSend = vi.fn(), told = vi.fn();
    render(<Held text="@Kim" tokens={[T('A', 0)]} onSend={onSend} told={told} />);
    fireEvent.click(screen.getByText('put'));
    key(field(), 'Enter');
    expect(onSend).toHaveBeenCalledWith('@Kim there', []);
    expect(told.mock.calls).toEqual([[[]]]);
  });
  it('shows another conversation’s draft with its key, and says so of a sent one', () => {
    const onSend = vi.fn(), told = vi.fn();
    const at = (id: string) => <Composer key={id} defaultValue="@Kim" onSend={onSend} suggestions={<ComposerSuggestions triggers={TRIGGERS} defaultTokens={[T(id, 0)]} onTokensChange={told} />} />;
    const { rerender } = render(at('a'));
    rerender(at('b'));
    key(field(), 'Enter');
    expect(onSend).toHaveBeenCalledWith('@Kim', [T('b', 0)]);
    expect(told.mock.calls).toEqual([[[]]]);
  });
  it('goes back to the first tokens on a reset, whatever defaultTokens says by then, and sends none in between', async () => {
    const onSend = vi.fn();
    const at = (id: string) => <form><Composer defaultValue="@Kim" onSend={onSend} suggestions={<ComposerSuggestions triggers={TRIGGERS} defaultTokens={[T(id, 0)]} />} /></form>;
    const { rerender } = render(at('A')); rerender(at('B'));
    const el = field();
    edit(el, 'insertText', '!', [4, 4]); el.form!.reset(); key(el, 'Enter');
    expect(onSend).toHaveBeenLastCalledWith('@Kim', []);
    fireEvent.keyUp(el, { key: 'Enter' });
    edit(el, 'insertText', 'x', [0, 0]);
    await act(async () => { el.form!.reset(); await new Promise((f) => setTimeout(f, 5)); });
    key(el, 'Enter');
    expect(onSend).toHaveBeenLastCalledWith('@Kim', [T('A', 0)]);
  });
  it('drops a token a correction wrote over, and gives out copies', () => {
    const told = vi.fn((k: ComposerToken[]) => { for (const x of k) x.id = 'changed'; }), onSend = vi.fn();
    const { unmount } = render(<Held text="@Kim hello" tokens={[T('A', 0)]} />);
    edit(field(), 'insertReplacementText', '@Kim goodbye', [0, 10]);
    expect(marks()).toEqual([]);
    unmount();
    render(<Held text="@Kim" tokens={[T('A', 0)]} told={told} onSend={onSend} />);
    edit(field(), 'insertText', ' ', [0, 0]); key(field(), 'Enter');
    expect(onSend).toHaveBeenCalledWith(' @Kim', [T('A', 1)]);
  });
  it('sends no token between a reset and its following, though the text reads the same', () => {
    const onSend = vi.fn();
    render(<form><Composer defaultValue="@Dana Kim " onSend={onSend} suggestions={<ComposerSuggestions triggers={TRIGGERS} defaultTokens={[T('A', 0, '@Dana Kim')]} />} /></form>);
    const el = field();
    edit(el, 'deleteByCut', '', [0, 10]); type(el, '@da'); key(el, 'Enter'); fireEvent.keyUp(el, { key: 'Enter' });
    expect(el.value).toBe('@Dana Kim ');
    el.form!.reset(); key(el, 'Enter');
    expect(onSend).toHaveBeenCalledWith('@Dana Kim ', []);
  });
  it('removes one of two mentions of the same person, not both', () => {
    const onSend = vi.fn();
    render(<Held text="@Kim @Kim" tokens={[T('A', 0), T('A', 5)]} onSend={onSend} />);
    const el = field(); el.focus(); el.setSelectionRange(9, 9);
    key(el, 'Backspace'); key(el, 'Enter');
    expect(onSend).toHaveBeenCalledWith('@Kim ', [T('A', 0)]);
  });
  it('has no active row again once the query is taken back', () => {
    const { el } = setup();
    type(el, '@'); key(el, 'ArrowDown'); type(el, 'd'); edit(el, 'deleteContentBackward', '', [1, 2]);
    expect(el.hasAttribute('aria-controls')).toBe(true);
    expect(el.hasAttribute('aria-activedescendant')).toBe(false);
  });
  it('waits for a new answer when a query comes back', async () => {
    const answers: ((x: { id: string; label: string }[]) => void)[] = [];
    const { el } = setup({ triggers: [{ char: '@', label: 'People', items: () => new Promise((f) => { answers.push(f); }) }] });
    type(el, '@k');
    await act(async () => answers.at(-1)!([{ id: '1', label: 'Kim' }]));
    expect(screen.getAllByRole('option')).toHaveLength(1);
    type(el, 'i'); edit(el, 'deleteContentBackward', '', [2, 3]);
    expect(screen.queryByRole('option')).toBeNull();
  });
  it('drops the old conversation’s tokens when the app changes the text during a composition', () => {
    const onSend = vi.fn();
    render(<Held text="@Kim " tokens={[T('A', 0)]} onSend={onSend} />);
    const el = field(); el.focus(); el.setSelectionRange(5, 5);
    fireEvent.compositionStart(el); edit(el, 'insertCompositionText', '이', [5, 5]);
    fireEvent.click(screen.getByText('put'));
    edit(el, 'insertCompositionText', '이', [10, 10]); fireEvent.compositionEnd(el); key(el, 'Enter');
    expect(onSend).toHaveBeenCalledWith('@Kim there이', []);
  });
  it('sends with the chord while the list is open: it is no Enter meant for a row', () => {
    const onSend = vi.fn();
    render(<Held onSend={onSend} sendKey="mod+enter" />);
    type(field(), '@da'); key(field(), 'Enter', { ctrlKey: true });
    expect(onSend).toHaveBeenCalledWith('@da', []);
  });
  it('closes when the field turns read-only, and gives the app its attributes back', () => {
    const at = (readOnly: boolean) => <Composer defaultValue="" onSend={() => {}} readOnly={readOnly} aria-controls="preview" suggestions={<ComposerSuggestions triggers={TRIGGERS} />} />;
    const { rerender } = render(at(false)), el = field();
    type(el, '@da');
    expect(el.getAttribute('aria-controls')).not.toBe('preview');
    rerender(at(true));
    expect(el.getAttribute('aria-controls')).toBe('preview');
    key(el, 'Enter');
    expect(el.value).toBe('@da');
  });
  it('keeps to its own list when the triggers change places, and when one character replaces another', () => {
    const at = (x: typeof TRIGGERS) => <Composer onSend={() => {}} suggestions={<ComposerSuggestions triggers={x} />} />;
    const { rerender } = render(at(TRIGGERS)), el = field();
    type(el, '@');
    rerender(at([...TRIGGERS].reverse()));
    expect(screen.getByRole('listbox', { name: 'People' })).toBeTruthy();
    edit(el, 'insertText', '/', [0, 1]);
    expect(screen.getByRole('listbox', { name: 'Commands' })).toBeTruthy();
  });
  it('starts with no active row each time it opens, and leaves out a second row with the same id', () => {
    const { el } = setup({ triggers: [{ char: '@', label: 'People', items: [PEOPLE[0]!, PEOPLE[0]!, PEOPLE[2]!] }] });
    type(el, '@');
    expect(screen.getAllByRole('option')).toHaveLength(2);
    key(el, 'ArrowDown'); expect(el.hasAttribute('aria-activedescendant')).toBe(true);
    edit(el, 'deleteContentBackward', '', [0, 1]); type(el, '@');
    expect(el.hasAttribute('aria-controls')).toBe(true);
    expect(el.hasAttribute('aria-activedescendant')).toBe(false);
  });
  it('comes back with the starting draft on a form reset', async () => {
    const onSend = vi.fn();
    render(<form><Composer defaultValue="@Kim" onSend={onSend} suggestions={<ComposerSuggestions triggers={TRIGGERS} defaultTokens={[T('A', 0)]} />} /></form>);
    const el = field();
    el.focus(); el.setSelectionRange(4, 4); key(el, 'Backspace');
    expect(el.value).toBe('');
    await act(async () => { el.form!.reset(); await new Promise((f) => setTimeout(f, 5)); });
    expect(document.querySelector('.sg-composer__token')?.textContent).toBe('@Kim');
    key(el, 'Enter');
    expect(onSend).toHaveBeenCalledWith('@Kim', [T('A', 0)]);
  });
  it('says what is wrong outside a Composer', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<ComposerSuggestions triggers={TRIGGERS} />)).toThrow(/goes in a Composer/);
    vi.restoreAllMocks();
  });
});
