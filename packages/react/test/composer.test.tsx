/* Composer (#16): the call with nothing set; when there is something to send and what is sent; clearing; the send keys
   (and IME composition, held keys); the one button through every status; blockedReason; readOnly and disabled; files
   pasted and dropped; the row's order; names and descriptions; the words in each language; server rendering.
   Layout, growth and the real keyboard and IME are checked in the browser (tests/e2e/composer.mjs). */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { createRef, startTransition, Suspense, use, useState } from 'react';
import { flushSync } from 'react-dom';
import { Composer, ThemeProvider, createTheme, type ComposerProps } from '../src';

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const field = () => screen.getByRole('textbox') as HTMLTextAreaElement;
const button = () => document.querySelector('.sg-composer__send') as HTMLButtonElement;
const type = (text: string) => fireEvent.change(field(), { target: { value: text } });
const enter = (init: KeyboardEventInit = {}) => fireEvent.keyDown(field(), { key: 'Enter', code: 'Enter', ...init });
const names = (el: Element, attr = 'aria-labelledby') => (el.getAttribute(attr) ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id));
const described = (el: Element) => (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent);

describe('Composer: the call with nothing set', () => {
  it('an empty field named "Message", one row growing to eight, a Send button that cannot be used yet', () => {
    const onSend = vi.fn();
    const ref = createRef<HTMLTextAreaElement>();
    const { container } = render(<Composer ref={ref} onSend={onSend} />);
    const t = field();
    expect([ref.current, screen.getByRole('textbox', { name: 'Message' }), t.value, t.rows, t.style.getPropertyValue('--_rows-max'), t.getAttribute('dir'), t.getAttribute('enterkeyhint')])
      .toEqual([t, t, '', 1, '8', 'auto', 'send']);
    const b = screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement;
    /* tabindex 0 written out: WebKit focuses a clicked button only with one */
    expect([b, b.disabled, b.getAttribute('aria-disabled'), b.type, b.getAttribute('tabindex'), described(b)]).toEqual([button(), false, 'true', 'button', '0', ['Enter a message to send.']]);
    expect(described(t)).toEqual(['Enter to send. Shift+Enter for a new line.']);
    /* no attach button, no tray, no reason, no live region */
    expect([screen.queryByRole('button', { name: 'Attach files' }), container.querySelector('.sg-composer__tray'), container.querySelector('.sg-composer__reason'), container.querySelector('[role="status"], [aria-live]')]).toEqual([null, null, null, null]);
    fireEvent.click(b); enter();
    expect(onSend).not.toHaveBeenCalled();
  });
});

describe('Composer: what is sent', () => {
  it('sends the draft exactly as typed (spaces and line breaks), then empties an uncontrolled one', () => {
    const onSend = vi.fn();
    render(<Composer onSend={onSend} />);
    type('  two\nlines \n');
    expect([button().getAttribute('aria-disabled'), described(button())]).toEqual([null, []]);
    fireEvent.click(button());
    expect([onSend.mock.calls, field().value, button().getAttribute('aria-disabled')]).toEqual([[['  two\nlines \n']], '', 'true']);
  });
  it('spaces only are nothing to send; a ready attachment makes an empty draft sendable (sent as it is)', () => {
    const onSend = vi.fn();
    const { rerender } = render(<Composer onSend={onSend} />);
    type(' \n\t ');
    fireEvent.click(button()); enter();
    expect(onSend).not.toHaveBeenCalled();
    rerender(<Composer onSend={onSend} hasSendableAttachments />);
    fireEvent.click(button());
    expect(onSend.mock.calls).toEqual([[' \n\t ']]);
  });
  it('a throw from onSend keeps the draft', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onSend = vi.fn(() => { throw new Error('offline'); });
    render(<Composer onSend={onSend} defaultValue="keep me" />);
    /* the throw reaches the page's error handler (as any event handler's), the draft stays */
    const onError = (e: ErrorEvent) => e.preventDefault();
    window.addEventListener('error', onError);
    try { fireEvent.click(button()); } catch { /* jsdom may rethrow */ }
    window.removeEventListener('error', onError);
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(field().value).toBe('keep me');
    err.mockRestore();
  });
  it('controlled: sends the value, leaves clearing to the app; onChange is the field’s own event', () => {
    const onSend = vi.fn(), seen: string[] = [];
    function App() {
      const [v, setV] = useState('hello');
      return <Composer value={v} onChange={(e) => { seen.push(e.currentTarget.value); setV(e.currentTarget.value); }} onSend={(t) => { onSend(t); setV(''); }} />;
    }
    render(<App />);
    type('hello there');
    enter();
    expect([seen, onSend.mock.calls, field().value]).toEqual([['hello there'], [['hello there']], '']);
  });
  it('controlled and not cleared by the app: the value stays', () => {
    const onSend = vi.fn();
    render(<Composer value="fixed" onChange={() => {}} onSend={onSend} />);
    fireEvent.click(button());
    expect([onSend.mock.calls, field().value]).toEqual([[['fixed']], 'fixed']);
  });
  it('form.reset(): the default comes back with no event dispatched, and retyping the same text is a change again', async () => {
    vi.useFakeTimers();
    const seen: string[] = [], inputs: string[] = [];
    render(<form><Composer onSend={() => {}} onChange={(e) => seen.push(e.currentTarget.value)} onInput={(e) => inputs.push(e.currentTarget.value)} /></form>);
    /* typed as a browser does: the value set, an input event */
    const typeIn = (v: string) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field(), v); fireEvent.input(field()); };
    typeIn('a');
    expect([button().getAttribute('aria-disabled'), seen, inputs]).toEqual([null, ['a'], ['a']]);
    await act(async () => { field().form!.reset(); vi.runAllTimers(); });
    expect([field().value, button().getAttribute('aria-disabled'), seen, inputs]).toEqual(['', 'true', ['a'], ['a']]);
    typeIn('a');
    expect([button().getAttribute('aria-disabled'), seen, inputs]).toEqual([null, ['a', 'a'], ['a', 'a']]);
  });
  it('a cancelled reset changes nothing and fires nothing', async () => {
    vi.useFakeTimers();
    const seen: string[] = [], inputs: string[] = [];
    render(<form onReset={(e) => e.preventDefault()}><Composer onSend={() => {}} onChange={(e) => seen.push(e.currentTarget.value)} onInput={(e) => inputs.push(e.currentTarget.value)} /></form>);
    type('한');
    await act(async () => { field().form!.reset(); vi.runAllTimers(); });
    expect([field().value, button().getAttribute('aria-disabled'), seen, inputs]).toEqual(['한', null, ['한'], []]);
  });
  it('form.reset() to a default draft: the button follows it', async () => {
    vi.useFakeTimers();
    render(<form><Composer onSend={() => {}} defaultValue="hello" /></form>);
    type('');
    expect(button().getAttribute('aria-disabled')).toBe('true');
    await act(async () => { field().form!.reset(); vi.runAllTimers(); });
    expect([field().value, button().getAttribute('aria-disabled')]).toEqual(['hello', null]);
  });
  it('the built-in buttons do not submit a form around it', () => {
    const submit = vi.fn((e: Event) => e.preventDefault());
    render(<form onSubmit={(e) => submit(e.nativeEvent)}><Composer onSend={() => {}} onAttach={() => {}} defaultValue="x" /></form>);
    fireEvent.click(button()); fireEvent.click(screen.getByRole('button', { name: 'Attach files' }));
    expect(submit).not.toHaveBeenCalled();
  });
});

describe('Composer: the send keys', () => {
  const setup = (props: Partial<ComposerProps> = {}) => { const onSend = vi.fn(); render(<Composer onSend={onSend} defaultValue="hi" {...props} />); return onSend; };
  it("'enter' (default): Enter sends; Shift, Alt, Ctrl or Command with Enter do not", () => {
    const onSend = setup();
    for (const m of [{ shiftKey: true }, { altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
      const e = enter(m);
      expect(e, JSON.stringify(m)).toBe(true);   /* not prevented: the browser adds its line */
    }
    expect(onSend).not.toHaveBeenCalled();
    expect(enter()).toBe(false);   /* prevented: no line added */
    expect(onSend.mock.calls).toEqual([['hi']]);
  });
  it("'mod+enter': Ctrl+Enter or Command+Enter sends (no other modifier); Enter adds a line; enterkeyhint follows", () => {
    const onSend = setup({ sendKey: 'mod+enter' });
    expect(field().getAttribute('enterkeyhint')).toBe('enter');
    expect(described(field())).toEqual(['Ctrl+Enter or Command+Enter to send. Enter for a new line.']);
    for (const m of [{}, { shiftKey: true }, { ctrlKey: true, shiftKey: true }, { metaKey: true, altKey: true }, { ctrlKey: true, metaKey: true }]) enter(m);
    expect(onSend).not.toHaveBeenCalled();
    enter({ ctrlKey: true });
    type('again'); enter({ metaKey: true });
    expect(onSend.mock.calls).toEqual([['hi'], ['again']]);
  });
  it('a key the app prevented first is left alone', () => {
    const onSend = vi.fn();
    render(<Composer onSend={onSend} defaultValue="hi" onKeyDown={(e) => e.preventDefault()} />);
    enter();
    expect(onSend).not.toHaveBeenCalled();
  });
  it('never while an IME composes: compositionstart … end, isComposing, keyCode 229', () => {
    const onSend = setup();
    fireEvent.compositionStart(field());
    expect(enter()).toBe(true);
    fireEvent.compositionEnd(field());
    enter({ isComposing: true } as KeyboardEventInit);
    enter({ keyCode: 229 } as KeyboardEventInit);
    expect(onSend).not.toHaveBeenCalled();
  });
  it('Korean: the Enter that commits the last syllable does not send; the next Enter sends the whole text once', () => {
    const onSend = vi.fn();
    render(<Composer onSend={onSend} />);
    fireEvent.compositionStart(field());
    type('안녕하세');
    type('안녕하세요');
    /* the IME takes the Enter (Safari fires compositionend before this keydown, keyCode 229) */
    fireEvent.compositionEnd(field(), { data: '요' });
    expect(enter({ keyCode: 229 } as KeyboardEventInit)).toBe(true);
    expect(onSend).not.toHaveBeenCalled();
    enter();
    enter({ repeat: true });
    expect([onSend.mock.calls, field().value]).toEqual([[['안녕하세요']], '']);
  });
  it('Send pressed while a syllable is open waits for the commit and sends the whole text', async () => {
    vi.useFakeTimers();
    const onSend = vi.fn();
    render(<Composer onSend={onSend} />);
    fireEvent.compositionStart(field());
    type('안녕');
    fireEvent.click(button());
    expect(onSend).not.toHaveBeenCalled();
    type('안녕하');
    fireEvent.compositionEnd(field());
    await act(async () => { vi.runAllTimers(); });
    expect(onSend.mock.calls).toEqual([['안녕하']]);
  });
  it('a send asked for while composing is dropped when a new composition starts instead', async () => {
    vi.useFakeTimers();
    const onSend = vi.fn();
    render(<Composer onSend={onSend} />);
    fireEvent.compositionStart(field()); type('가');
    fireEvent.click(button());
    fireEvent.compositionStart(field());
    fireEvent.compositionEnd(field());
    await act(async () => { vi.runAllTimers(); });
    expect(onSend).not.toHaveBeenCalled();
  });
  it('a held Enter sends once and adds no line to the emptied draft; a fresh press after keyup sends again', () => {
    const onSend = setup();
    expect(enter()).toBe(false);
    expect([enter({ repeat: true }), enter({ repeat: true })]).toEqual([false, false]);
    expect([onSend.mock.calls.length, field().value]).toEqual([1, '']);
    fireEvent.keyUp(field(), { key: 'Enter' });
    type('next'); enter();
    expect(onSend.mock.calls).toEqual([['hi'], ['next']]);
  });
  it('when it cannot send, Enter adds a line to a draft with text and nothing to a blank one; it never stops', () => {
    const onStop = vi.fn(), onSend = vi.fn();
    const { rerender } = render(<Composer onSend={onSend} status="streaming" onStop={onStop} defaultValue="next question" />);
    expect(enter()).toBe(true);
    rerender(<Composer onSend={onSend} status="streaming" onStop={onStop} blockedReason="No" defaultValue="next question" />);
    expect(enter()).toBe(true);
    type('   ');
    expect(enter()).toBe(false);
    expect(enter({ shiftKey: true })).toBe(true);
    expect([onSend, onStop].map((f) => f.mock.calls.length)).toEqual([0, 0]);
  });
});

describe('Composer: a send asked for while composing', () => {
  it('runs once, after the commit, by the latest render: a block the app sets in its own onCompositionEnd stops it', async () => {
    vi.useFakeTimers();
    const onSend = vi.fn();
    function App() {
      const [blocked, setBlocked] = useState<string>();
      return <Composer onSend={onSend} blockedReason={blocked} onCompositionEnd={() => setBlocked('Wait')} />;
    }
    render(<App />);
    fireEvent.compositionStart(field()); type('한');
    fireEvent.click(button());
    fireEvent.compositionEnd(field());
    await act(async () => { vi.runAllTimers(); });
    expect([onSend.mock.calls.length, field().value]).toEqual([0, '한']);
  });
  it('disabled before it runs: nothing is sent, the draft is kept', async () => {
    vi.useFakeTimers();
    const onSend = vi.fn();
    const { rerender } = render(<Composer onSend={onSend} />);
    fireEvent.compositionStart(field()); type('한');
    fireEvent.click(button());
    fireEvent.compositionEnd(field());
    rerender(<Composer onSend={onSend} disabled />);
    await act(async () => { vi.runAllTimers(); });
    expect([onSend.mock.calls.length, field().value]).toEqual([0, '한']);
  });
  it('the latest onSend is the one called', async () => {
    vi.useFakeTimers();
    const first = vi.fn(), second = vi.fn();
    const { rerender } = render(<Composer onSend={first} />);
    fireEvent.compositionStart(field()); type('한');
    fireEvent.click(button());
    fireEvent.compositionEnd(field());
    rerender(<Composer onSend={second} />);
    await act(async () => { vi.runAllTimers(); });
    expect([first.mock.calls, second.mock.calls]).toEqual([[], [['한']]]);
  });
  it('an Enter that sends before it runs consumes it: one send (text, and an attachment-only draft)', async () => {
    vi.useFakeTimers();
    for (const [props, typed] of [[{}, '한'], [{ hasSendableAttachments: true }, '']] as const) {
      const onSend = vi.fn();
      const { unmount } = render(<Composer onSend={onSend} {...props} />);
      fireEvent.compositionStart(field()); type(typed);
      fireEvent.click(button());
      fireEvent.compositionEnd(field());
      enter();
      await act(async () => { vi.runAllTimers(); });
      expect(onSend.mock.calls, JSON.stringify(props)).toEqual([[typed]]);
      unmount();
    }
  });
  it('a form reset or unmounting cancels it', async () => {
    vi.useFakeTimers();
    const onSend = vi.fn();
    const { unmount } = render(<form><Composer onSend={onSend} /></form>);
    fireEvent.compositionStart(field()); type('한');
    fireEvent.click(button());
    fireEvent.compositionEnd(field());
    unmount();
    await act(async () => { vi.runAllTimers(); });
    render(<form><Composer onSend={onSend} /></form>);
    fireEvent.compositionStart(field()); type('한');
    fireEvent.click(button());
    fireEvent.compositionEnd(field());
    fireEvent(field().form!, new Event('reset', { bubbles: true }));
    await act(async () => { vi.runAllTimers(); });
    expect(onSend).not.toHaveBeenCalled();
  });
});

describe('Composer: held keys and AltGr', () => {
  it('the Enter that committed a syllable, held: its repeats neither send nor add a line until it is released', () => {
    const onSend = vi.fn();
    render(<Composer onSend={onSend} />);
    fireEvent.compositionStart(field()); type('한');
    /* the IME's Enter (Chrome, Firefox: isComposing; its event is left alone), then the commit */
    expect(enter({ isComposing: true } as KeyboardEventInit)).toBe(true);
    fireEvent.compositionEnd(field());
    expect([enter({ repeat: true }), enter({ repeat: true }), onSend.mock.calls.length]).toEqual([false, false, 0]);
    fireEvent.keyUp(field(), { key: 'Enter' });
    expect(enter()).toBe(false);
    expect(onSend.mock.calls).toEqual([['한']]);
  });
  it('an IME that reports its Enter as "Process" (code Enter, keyCode 229): the held key\'s repeats after the commit do not send', () => {
    const onSend = vi.fn();
    render(<Composer onSend={onSend} />);
    fireEvent.compositionStart(field()); type('한');
    for (const code of ['Enter', 'NumpadEnter']) {
      expect(fireEvent.keyDown(field(), { key: 'Process', code, keyCode: 229 })).toBe(true);
      fireEvent.compositionEnd(field());
      expect([enter({ repeat: true, code }), onSend.mock.calls.length, field().value]).toEqual([false, 0, '한']);
      fireEvent.keyUp(field(), { key: 'Enter', code });
      fireEvent.compositionStart(field());
    }
    fireEvent.compositionEnd(field());
    enter();
    expect(onSend.mock.calls).toEqual([['한']]);
  });
  it('only a fresh press sends: Enter that began on a blocked draft (a line) keeps adding lines when the block clears', () => {
    const onSend = vi.fn();
    const { rerender } = render(<Composer onSend={onSend} blockedReason="Wait" defaultValue="hi" />);
    expect(enter()).toBe(true);
    rerender(<Composer onSend={onSend} defaultValue="hi" />);
    expect([enter({ repeat: true }), enter({ repeat: true }), onSend.mock.calls.length]).toEqual([true, true, 0]);
    fireEvent.keyUp(field(), { key: 'Enter' });
    expect([enter(), onSend.mock.calls.length]).toEqual([false, 1]);
  });
  it('mod+enter: a held plain Enter keeps adding lines (its repeats never send, even with Ctrl joining)', () => {
    const onSend = vi.fn();
    render(<Composer onSend={onSend} sendKey="mod+enter" defaultValue="hi" />);
    expect([enter(), enter({ repeat: true }), enter({ repeat: true, ctrlKey: true }), onSend.mock.calls.length]).toEqual([true, true, true, 0]);
  });
  it('Safari order (the commit, then the IME’s keyCode 229 Enter): its repeats do not send either', () => {
    const onSend = vi.fn();
    render(<Composer onSend={onSend} />);
    fireEvent.compositionStart(field()); type('한'); fireEvent.compositionEnd(field());
    enter({ keyCode: 229 } as KeyboardEventInit);
    enter({ repeat: true });
    expect(onSend).not.toHaveBeenCalled();
  });
  it('mod+enter: Ctrl released first, the still-held Enter adds no line to the emptied draft', () => {
    const onSend = vi.fn();
    render(<Composer onSend={onSend} sendKey="mod+enter" defaultValue="hi" />);
    expect(enter({ ctrlKey: true })).toBe(false);
    expect([enter({ repeat: true }), enter({ repeat: true, ctrlKey: true }), onSend.mock.calls]).toEqual([false, false, [['hi']]]);
    fireEvent.keyUp(field(), { key: 'Enter' });
    expect(enter()).toBe(true);   /* a fresh Enter: a line, as mod+enter wants */
  });
  it('a held Enter that only adds lines keeps adding them', () => {
    const onSend = vi.fn();
    render(<Composer onSend={onSend} status="streaming" defaultValue="x" />);
    expect([enter(), enter({ repeat: true }), enter({ repeat: true })]).toEqual([true, true, true]);
  });
  it('AltGr with Enter makes neither chord', () => {
    const onSend = vi.fn();
    const { rerender } = render(<Composer onSend={onSend} defaultValue="hi" />);
    expect(enter({ modifierAltGraph: true } as KeyboardEventInit)).toBe(true);
    rerender(<Composer onSend={onSend} sendKey="mod+enter" defaultValue="hi" />);
    enter({ ctrlKey: true, modifierAltGraph: true } as KeyboardEventInit);
    enter({ metaKey: true, modifierAltGraph: true } as KeyboardEventInit);
    expect(onSend).not.toHaveBeenCalled();
    enter({ ctrlKey: true });
    expect(onSend.mock.calls).toEqual([['hi']]);
  });
  it('the button: a held Enter acts once; Space acts on release only on the action pressed, if it could be used then and now', () => {
    const onSend = vi.fn(), onStop = vi.fn();
    const props = { onSend, onStop, defaultValue: 'hi' };
    const { rerender } = render(<Composer {...props} />);
    const b = button(); b.focus();
    expect(fireEvent.keyDown(b, { key: 'Enter', repeat: true })).toBe(false);
    const space = () => { const up = fireEvent.keyUp(b, { key: ' ' }); if (up) fireEvent.click(b, { detail: 0 }); return up; };
    /* pressed on Send, the app starts streaming, released on Stop: not a Stop */
    fireEvent.keyDown(b, { key: ' ' });
    rerender(<Composer {...props} status="streaming" />);
    expect(fireEvent.keyDown(b, { key: ' ', repeat: true })).toBe(false);
    expect([space(), onStop.mock.calls.length]).toEqual([false, 0]);
    /* pressed on a blocked Send, unblocked before release: not a send */
    rerender(<Composer {...props} blockedReason="Wait" />);
    fireEvent.keyDown(b, { key: ' ' });
    rerender(<Composer {...props} />);
    expect([space(), onSend.mock.calls.length]).toEqual([false, 0]);
    /* Space held on Send, Enter sends and is released, the app streams, Space released on Stop: one send, no stop */
    fireEvent.keyDown(b, { key: ' ' });
    fireEvent.keyDown(b, { key: 'Enter' }); fireEvent.click(b, { detail: 0 }); fireEvent.keyUp(b, { key: 'Enter' });
    rerender(<Composer {...props} status="streaming" />);
    expect([space(), onSend.mock.calls.length, onStop.mock.calls.length]).toEqual([false, 1, 0]);
    /* a press and release on Stop stops; a pointer click (detail 1) is never held back */
    fireEvent.keyDown(b, { key: ' ' });
    expect(space()).toBe(true);
    fireEvent.click(b, { detail: 1 });
    expect(onStop).toHaveBeenCalledTimes(2);
  });
});

describe('Composer: the one button', () => {
  const states = (props: Partial<ComposerProps>) => {
    const onSend = vi.fn();
    const { unmount } = render(<Composer onSend={onSend} defaultValue="hi" {...props} />);
    const b = button();
    const out = { name: b.getAttribute('aria-label'), off: b.getAttribute('aria-disabled'), native: b.disabled, busy: b.getAttribute('aria-busy'), kind: b.dataset.kind, spinner: b.querySelector('.sg-button__spinner') !== null };
    fireEvent.click(b);
    unmount();
    return { ...out, sent: onSend.mock.calls.length };
  };
  it('idle: Send; sending: "Sending", busy, the loading look, unavailable', () => {
    expect(states({})).toEqual({ name: 'Send', off: null, native: false, busy: null, kind: 'send', spinner: false, sent: 1 });
    expect(states({ status: 'sending' })).toEqual({ name: 'Sending', off: 'true', native: false, busy: 'true', kind: 'sending', spinner: true, sent: 0 });
  });
  it('streaming: "Stop answering" with onStop (even blocked or empty); "Answering", unavailable, without', () => {
    const onStop = vi.fn();
    expect(states({ status: 'streaming', onStop, blockedReason: 'No', defaultValue: '' })).toEqual({ name: 'Stop answering', off: null, native: false, busy: null, kind: 'stop', spinner: false, sent: 0 });
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(states({ status: 'streaming' })).toEqual({ name: 'Answering', off: 'true', native: false, busy: 'true', kind: 'answering', spinner: true, sent: 0 });
  });
  it('stopping: "Stopping", busy, the loading look, unavailable; calls neither onStop nor onSend (onStop still passed)', () => {
    const onStop = vi.fn();
    expect(states({ status: 'stopping', onStop })).toEqual({ name: 'Stopping', off: 'true', native: false, busy: 'true', kind: 'stopping', spinner: true, sent: 0 });
    expect(states({ status: 'stopping' })).toMatchObject({ name: 'Stopping', off: 'true', kind: 'stopping', sent: 0 });
    expect(onStop).not.toHaveBeenCalled();
    /* the default is still idle, and streaming without onStop still says "Answering" */
    expect([states({}).kind, states({ status: 'streaming' }).name]).toEqual(['send', 'Answering']);
  });
  it('Stop → Stopping → Send: one element, the focus kept; no click, Enter, Space or pointer acts while stopping; the draft stays editable', async () => {
    const onSend = vi.fn(), onStop = vi.fn();
    const props = { onSend, onStop, defaultValue: 'next' };
    const { rerender } = render(<Composer {...props} status="streaming" />);
    const b = button(); b.focus();
    const glyph = () => b.querySelector('svg:not(.sg-spinner)')!.innerHTML;
    const stopGlyph = glyph();
    fireEvent.click(b, { detail: 0 });
    expect(onStop).toHaveBeenCalledTimes(1);
    rerender(<Composer {...props} status="stopping" />);
    expect([button(), document.activeElement, b.getAttribute('aria-label'), b.getAttribute('aria-busy'), b.getAttribute('aria-disabled'), b.disabled, glyph()])
      .toEqual([b, b, 'Stopping', 'true', 'true', false, stopGlyph]);
    /* a click (assistive technology), Enter, Space, and a pointer press and click: nothing */
    expect(fireEvent.click(b, { detail: 0 })).toBe(false);
    fireEvent.keyDown(b, { key: 'Enter' }); fireEvent.click(b, { detail: 0 }); fireEvent.keyUp(b, { key: 'Enter' });
    fireEvent.keyDown(b, { key: ' ' });
    if (fireEvent.keyUp(b, { key: ' ' })) fireEvent.click(b, { detail: 0 });
    fireEvent.pointerDown(b, { button: 0, isPrimary: true, pointerId: 1 }); fireEvent.pointerUp(b, { pointerId: 1 }); fireEvent.click(b, { detail: 1 });
    expect([onStop.mock.calls.length, onSend.mock.calls.length, document.activeElement]).toEqual([1, 0, b]);
    /* the draft: editable, and Enter in it adds a line rather than sending */
    type('next one');
    expect([field().readOnly, field().disabled, field().value, enter()]).toEqual([false, false, 'next one', true]);
    expect(onSend).not.toHaveBeenCalled();
    /* Space pressed on Stop, released once it is Stopping: not a second stop */
    rerender(<Composer {...props} status="streaming" />);
    fireEvent.keyDown(b, { key: ' ' });
    rerender(<Composer {...props} status="stopping" />);
    if (fireEvent.keyUp(b, { key: ' ' })) fireEvent.click(b, { detail: 0 });
    expect(onStop).toHaveBeenCalledTimes(1);
    /* the click that release held back would have come in the same task */
    await new Promise((r) => setTimeout(r));
    /* the request settles: Send, the same node, the focus kept, the draft sendable */
    rerender(<Composer {...props} />);
    expect([button(), document.activeElement, b.getAttribute('aria-label'), b.getAttribute('aria-busy'), b.getAttribute('aria-disabled')]).toEqual([b, b, 'Send', null, null]);
    fireEvent.click(b, { detail: 0 });
    expect(onSend.mock.calls).toEqual([['next one']]);
  });
  it('a press begun while stopping and released once the request settled (Send, the draft sendable) sends nothing', async () => {
    const onSend = vi.fn(), onStop = vi.fn();
    const props = { onSend, onStop, defaultValue: 'next' };
    const { rerender } = render(<Composer {...props} status="stopping" />);
    const b = button(); b.focus();
    /* Space down on Stopping, up on Send */
    fireEvent.keyDown(b, { key: ' ' });
    rerender(<Composer {...props} />);
    expect(b.getAttribute('aria-disabled')).toBe(null);
    if (fireEvent.keyUp(b, { key: ' ' })) fireEvent.click(b, { detail: 0 });
    await new Promise((r) => setTimeout(r));
    /* a pointer down on Stopping, released on Send */
    rerender(<Composer {...props} status="stopping" />);
    fireEvent.pointerDown(b, { button: 0, isPrimary: true, pointerId: 1 });
    rerender(<Composer {...props} />);
    fireEvent.pointerUp(b, { pointerId: 1 }); fireEvent.click(b, { detail: 1 });
    expect([onSend.mock.calls.length, onStop.mock.calls.length, field().value]).toEqual([0, 0, 'next']);
    /* a fresh press on Send sends */
    fireEvent.click(b, { detail: 0 });
    expect(onSend.mock.calls).toEqual([['next']]);
  });
  it('a second finger, or Enter, on Stopping does not let a press reach Send once the request settles', async () => {
    const onSend = vi.fn(), onStop = vi.fn();
    const props = { onSend, onStop, defaultValue: 'next' };
    const { rerender } = render(<Composer {...props} status="stopping" />);
    const b = button(); b.focus();
    /* the first finger down on Stopping, a second finger down and cancelled; the request settles; the first lifts */
    fireEvent.pointerDown(b, { button: 0, isPrimary: true, pointerId: 1 });
    fireEvent.pointerDown(b, { button: 0, isPrimary: false, pointerId: 2 });
    fireEvent.pointerCancel(b, { pointerId: 2 });
    rerender(<Composer {...props} />);
    fireEvent.pointerUp(b, { pointerId: 1 }); fireEvent.click(b, { detail: 1 });
    expect(onSend).not.toHaveBeenCalled();
    /* Enter on Stopping: its keydown is cancelled, so the browser makes no click, whatever commits before it */
    rerender(<Composer {...props} status="stopping" />);
    expect(fireEvent.keyDown(b, { key: 'Enter' })).toBe(false);
    rerender(<Composer {...props} />);
    expect(fireEvent.keyDown(b, { key: 'Enter' })).toBe(true);
    expect(onSend).not.toHaveBeenCalled();
  });
  it('stopping with readOnly or disabled: the draft is locked as the app says, the button still unavailable', () => {
    const onStop = vi.fn();
    const { rerender } = render(<Composer onSend={() => {}} onStop={onStop} status="stopping" readOnly defaultValue="x" />);
    expect([field().readOnly, button().getAttribute('aria-disabled'), button().getAttribute('aria-label')]).toEqual([true, 'true', 'Stopping']);
    rerender(<Composer onSend={() => {}} onStop={onStop} status="stopping" disabled defaultValue="x" />);
    expect([field().disabled, button().disabled, button().getAttribute('aria-label')]).toEqual([true, true, 'Stopping']);
    fireEvent.click(button());
    expect(onStop).not.toHaveBeenCalled();
  });
  it('one element throughout: Send → Stop → Send keeps the node and its focus, and swaps the glyph in the same render', () => {
    const { rerender } = render(<Composer onSend={() => {}} defaultValue="hi" />);
    const b = button(); b.focus();
    const glyph = () => b.querySelector('svg:not(.sg-spinner)')!.innerHTML;
    const send = glyph();
    rerender(<Composer onSend={() => {}} status="streaming" onStop={() => {}} />);
    expect([button(), document.activeElement, b.getAttribute('aria-label'), glyph() !== send]).toEqual([b, b, 'Stop answering', true]);
    /* the draft was kept through the answer: Send can be used again at once */
    rerender(<Composer onSend={() => {}} />);
    expect([button(), document.activeElement, b.getAttribute('aria-label'), b.getAttribute('aria-disabled'), glyph()]).toEqual([b, b, 'Send', null, send]);
  });
  it('disabled: the field and every built-in action unavailable, Stop included; the button natively disabled unless it holds the focus', () => {
    const onStop = vi.fn();
    const { rerender } = render(<Composer onSend={() => {}} onAttach={() => {}} disabled status="streaming" onStop={onStop} />);
    expect([field().disabled, button().disabled, button().getAttribute('aria-disabled'), screen.getByRole('button', { name: 'Attach files' }).hasAttribute('disabled')]).toEqual([true, true, 'true', true]);
    fireEvent.click(button());
    expect(onStop).not.toHaveBeenCalled();
    rerender(<Composer onSend={() => {}} status="streaming" onStop={onStop} />);
    button().focus();
    rerender(<Composer onSend={() => {}} disabled status="streaming" onStop={onStop} />);
    expect([document.activeElement, button().disabled, button().getAttribute('aria-disabled')]).toEqual([button(), false, 'true']);
    fireEvent.click(button());
    expect(onStop).not.toHaveBeenCalled();
    fireEvent.blur(button());
    expect(button().disabled).toBe(true);
  });
  it('readOnly: the draft cannot be sent (nor emptied), Stop still works; the app describes why', () => {
    const onSend = vi.fn(), onStop = vi.fn();
    const { rerender } = render(<><p id="why">Locked while the turn runs</p><Composer onSend={onSend} readOnly defaultValue="locked" aria-describedby="why" /></>);
    expect([field().readOnly, field().disabled, button().getAttribute('aria-disabled')]).toEqual([true, false, 'true']);
    fireEvent.click(button()); enter();
    expect([onSend.mock.calls.length, field().value]).toEqual([0, 'locked']);
    expect(described(field())).toEqual(['Locked while the turn runs', 'Enter to send. Shift+Enter for a new line.']);
    rerender(<><p id="why">Locked while the turn runs</p><Composer onSend={onSend} readOnly status="streaming" onStop={onStop} defaultValue="locked" aria-describedby="why" /></>);
    fireEvent.click(button());
    expect(onStop).toHaveBeenCalledTimes(1);
  });
});

describe('Composer: blockedReason', () => {
  it('a visible reason under the row, read by the button and the field; the button focusable and guarded', () => {
    const onSend = vi.fn();
    const { container } = render(<Composer onSend={onSend} defaultValue="run it" blockedReason="This configuration needs a model." />);
    const reason = container.querySelector('.sg-composer__reason')!;
    const bar = container.querySelector('.sg-composer__bar')!;
    expect([reason.tagName, reason.textContent, bar.compareDocumentPosition(reason) & Node.DOCUMENT_POSITION_FOLLOWING]).toEqual(['P', 'This configuration needs a model.', Node.DOCUMENT_POSITION_FOLLOWING]);
    expect([button().disabled, button().getAttribute('aria-disabled'), described(button())]).toEqual([false, 'true', ['This configuration needs a model.']]);
    expect(described(field())).toEqual(['Enter to send. Shift+Enter for a new line.', 'This configuration needs a model.']);
    button().focus();
    expect(document.activeElement).toBe(button());
    fireEvent.click(button()); enter();
    expect(onSend).not.toHaveBeenCalled();
  });
  it('a blank reason is none', () => {
    const onSend = vi.fn();
    const { container } = render(<Composer onSend={onSend} defaultValue="x" blockedReason="  " />);
    fireEvent.click(button());
    expect([container.querySelector('.sg-composer__reason'), onSend.mock.calls.length]).toEqual([null, 1]);
  });
});

describe('Composer: files', () => {
  const file = (name: string, type = 'image/png') => new File(['x'], name, { type });
  const clip = (files: File[], text?: string) => ({ files, types: [...(files.length ? ['Files'] : []), ...(text !== undefined ? ['text/plain'] : [])], getData: () => text ?? '' });
  it('paste: files go to onFiles once, in order; a paste of files only adds no text; with text, the text goes in', () => {
    const onFiles = vi.fn();
    render(<Composer onSend={() => {}} onFiles={onFiles} />);
    const a = file('a.png'), b = file('b.pdf', 'application/pdf');
    expect(fireEvent.paste(field(), { clipboardData: clip([a, b]) })).toBe(false);
    expect(fireEvent.paste(field(), { clipboardData: clip([a], 'a.png') })).toBe(true);
    expect(onFiles.mock.calls).toEqual([[[a, b], 'paste'], [[a], 'paste']]);
    /* a paste passes no DataTransfer */
    expect(onFiles.mock.calls.map((c) => c.length)).toEqual([2, 2]);
  });
  it('paste: plain text is left alone; nothing is taken without onFiles, when disabled, or after the app prevented it', () => {
    const onFiles = vi.fn();
    const { rerender } = render(<Composer onSend={() => {}} onFiles={onFiles} />);
    expect(fireEvent.paste(field(), { clipboardData: clip([], 'hello') })).toBe(true);
    rerender(<Composer onSend={() => {}} onFiles={onFiles} onPaste={(e) => e.preventDefault()} />);
    fireEvent.paste(field(), { clipboardData: clip([file('a.png')]) });
    rerender(<Composer onSend={() => {}} />);
    expect(fireEvent.paste(field(), { clipboardData: clip([file('a.png')]) })).toBe(true);
    expect(onFiles).not.toHaveBeenCalled();
  });
  it('drop: an outline while files are dragged over (through children), the files on drop; text drags are left alone', () => {
    const onFiles = vi.fn();
    const { container, rerender } = render(<Composer onSend={() => {}} onFiles={onFiles} />);
    const root = container.querySelector('.sg-composer')!;
    const a = file('a.png');
    const dt = { types: ['Files'], files: [a], dropEffect: 'none' };
    fireEvent.dragEnter(root, { dataTransfer: dt });
    fireEvent.dragEnter(field(), { dataTransfer: dt });
    fireEvent.dragLeave(root, { dataTransfer: dt });
    expect(root.hasAttribute('data-dropping')).toBe(true);
    expect(fireEvent.dragOver(field(), { dataTransfer: dt })).toBe(false);
    expect(fireEvent.drop(field(), { dataTransfer: dt })).toBe(false);
    expect([root.hasAttribute('data-dropping'), onFiles.mock.calls]).toEqual([false, [[[a], 'drop', dt]]]);
    /* leaving clears it; a text drag never shows it */
    fireEvent.dragEnter(root, { dataTransfer: dt }); fireEvent.dragLeave(root, { dataTransfer: dt });
    const text = { types: ['text/plain'], files: [] };
    fireEvent.dragEnter(root, { dataTransfer: text });
    expect(fireEvent.drop(root, { dataTransfer: text })).toBe(true);
    expect([root.hasAttribute('data-dropping'), onFiles.mock.calls.length]).toEqual([false, 1]);
    /* disabled mid-drag: the outline goes */
    fireEvent.dragEnter(root, { dataTransfer: dt });
    rerender(<Composer onSend={() => {}} onFiles={onFiles} disabled />);
    expect(root.hasAttribute('data-dropping')).toBe(false);
  });
  it('a drop something inside handled (the field’s own onDrop, a control in a slot) is not taken again; the outline still goes', () => {
    const onFiles = vi.fn();
    const { container } = render(<Composer onSend={() => {}} onFiles={onFiles} onDrop={(e) => e.preventDefault()}
      leading={<div data-testid="target" onDrop={(e) => e.preventDefault()} />} />);
    const root = container.querySelector('.sg-composer')!;
    const dt = { types: ['Files'], files: [file('a.png')] };
    for (const target of [field(), screen.getByTestId('target')]) {
      fireEvent.dragEnter(root, { dataTransfer: dt });
      fireEvent.drop(target, { dataTransfer: dt });
      expect(root.hasAttribute('data-dropping')).toBe(false);
    }
    expect(onFiles).not.toHaveBeenCalled();
  });
  it('drop: the DataTransfer is passed, during the drop event (so its entries can be read before any await)', () => {
    const seen: [File[], string, unknown, boolean][] = [];
    let over = false;
    const done = () => { over = true; };
    document.addEventListener('drop', done);
    const { container } = render(<Composer onSend={() => {}} onFiles={(files, source, dt) => { seen.push([files, source, dt, over]); }} />);
    const root = container.querySelector('.sg-composer')!;
    const a = file('a.png'), folder = new File([], 'notes', { type: '' });
    const dt = { types: ['Files'], files: [folder, a], items: [] };
    fireEvent.dragEnter(root, { dataTransfer: dt });
    fireEvent.drop(root, { dataTransfer: dt });
    document.removeEventListener('drop', done);
    /* a drop whose files list an empty entry (as a folder may be listed): onFiles runs, and the entry tells it apart */
    expect(seen.length).toBe(1);
    expect(seen[0][0]).toEqual([folder, a]);
    expect([seen[0][1], seen[0][2] === dt, seen[0][3], over]).toEqual(['drop', true, false, true]);
  });
  it('drop: an empty files list with file entries in items (a folder, in some browsers) still reaches onFiles, taken', () => {
    const onFiles = vi.fn();
    const { container } = render(<Composer onSend={() => {}} onFiles={onFiles} />);
    const root = container.querySelector('.sg-composer')!;
    const dt = { types: ['Files'], files: [], items: [{ kind: 'file' }] };
    expect(fireEvent.drop(root, { dataTransfer: dt })).toBe(false);
    expect(onFiles.mock.calls).toEqual([[[], 'drop', dt]]);
  });
  it('drop: no files (an empty list, no file entries), disabled, or handled inside: onFiles is not called, with or without a DataTransfer', () => {
    const onFiles = vi.fn();
    const { container, rerender } = render(<Composer onSend={() => {}} onFiles={onFiles} />);
    const root = container.querySelector('.sg-composer')!;
    /* nothing to hand over: left to the browser (not prevented) */
    expect(fireEvent.drop(root, { dataTransfer: { types: ['Files'], files: [] } })).toBe(true);
    expect(fireEvent.drop(root, { dataTransfer: { types: ['Files'], files: [], items: [{ kind: 'string' }] } })).toBe(true);
    rerender(<Composer onSend={() => {}} onFiles={onFiles} disabled />);
    fireEvent.drop(root, { dataTransfer: { types: ['Files'], files: [file('a.png')] } });
    expect(onFiles).not.toHaveBeenCalled();
  });
  it('files taken while a file is already over the card: the outline shows at once', () => {
    const { container, rerender } = render(<Composer onSend={() => {}} />);
    const root = container.querySelector('.sg-composer')!;
    const dt = { types: ['Files'], files: [file('a.png')] };
    fireEvent.dragEnter(root, { dataTransfer: dt });
    expect([root.hasAttribute('data-dropping'), fireEvent.dragOver(root, { dataTransfer: dt })]).toEqual([false, true]);
    rerender(<Composer onSend={() => {}} onFiles={() => {}} />);
    expect([root.hasAttribute('data-dropping'), fireEvent.dragOver(root, { dataTransfer: dt })]).toEqual([true, false]);
  });
  it('a drag that ends elsewhere clears the outline', () => {
    const { container } = render(<Composer onSend={() => {}} onFiles={() => {}} />);
    const root = container.querySelector('.sg-composer')!;
    fireEvent.dragEnter(root, { dataTransfer: { types: ['Files'], files: [] } });
    act(() => { document.dispatchEvent(new Event('dragend')); });
    expect(root.hasAttribute('data-dropping')).toBe(false);
  });
});

describe('Composer: slots, attachments, names', () => {
  it('the row: leading, Attach, trailing, the button, in a group named "Message options"; Attach calls onAttach', () => {
    const onAttach = vi.fn();
    render(<Composer onSend={() => {}} onAttach={onAttach} leading={<button type="button">Model</button>} trailing={<button type="button">Tools</button>} />);
    const g = screen.getByRole('group', { name: 'Message options' });
    expect([...g.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(['Model', 'Attach files', 'Tools', 'Send']);
    fireEvent.click(screen.getByRole('button', { name: 'Attach files' }));
    expect(onAttach).toHaveBeenCalledTimes(1);
  });
  it('attachments: a tray above the field, placed as they are', () => {
    const { container } = render(<Composer onSend={() => {}} attachments={<div data-testid="card" />} />);
    const tray = container.querySelector('.sg-composer__tray')!;
    expect([tray.querySelector('[data-testid="card"]') !== null, tray.compareDocumentPosition(field()) & Node.DOCUMENT_POSITION_FOLLOWING]).toEqual([true, Node.DOCUMENT_POSITION_FOLLOWING]);
  });
  it('attachmentsSummary: one line of the app’s words above the tray, only with it; left out, blank or a boolean, none; not live', () => {
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={<div />} attachmentsSummary="3 files · 1.2 MB · 1 uploading" />);
    const summary = () => container.querySelector('.sg-composer__summary');
    const tray = container.querySelector('.sg-composer__tray')!;
    expect([summary()?.textContent, summary()!.nextElementSibling === tray, summary()!.closest('[aria-live], [role="status"]'), summary()!.hasAttribute('role')])
      .toEqual(['3 files · 1.2 MB · 1 uploading', true, null, false]);
    /* not a Tab stop (the tray does not scroll here): it describes nothing */
    expect(tray.hasAttribute('aria-describedby')).toBe(false);
    for (const none of [undefined, '', '   ', false, true, null]) {
      rerender(<Composer onSend={() => {}} attachments={<div />} attachmentsSummary={none} />);
      expect(summary()).toBeNull();
    }
    rerender(<Composer onSend={() => {}} attachmentsSummary="2 files" />);
    expect(summary()).toBeNull();
    rerender(<Composer onSend={() => {}} attachments={<div />} attachmentsSummary={<><b>2</b> files</>} />);
    expect(summary()?.innerHTML).toBe('<b>2</b> files');
  });
  it('a tray that is a Tab stop is described by the summary, while it keeps the stop', () => {
    let fire: () => void = () => {};
    vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { fire = cb; } observe() {} disconnect() {} });
    const wide = { scrollWidth: 900, clientWidth: 480 };
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-composer__tray') ? wide.scrollWidth : 0; });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-composer__tray') ? wide.clientWidth : 0; });
    const { container, rerender } = render(<Composer onSend={() => {}} attachments={<div />} attachmentsSummary="3 files" />);
    const tray = container.querySelector('.sg-composer__tray')!;
    act(() => fire());
    const desc = () => document.getElementById(tray.getAttribute('aria-describedby') ?? '')?.textContent;
    expect([tray.getAttribute('role'), desc()]).toEqual(['group', '3 files']);
    /* focused, it keeps the stop (and the description) after it stops scrolling */
    act(() => (tray as HTMLElement).focus());
    wide.scrollWidth = 480; act(() => fire());
    expect(desc()).toBe('3 files');
    rerender(<Composer onSend={() => {}} attachments={<div />} />);
    expect([tray.getAttribute('role'), tray.hasAttribute('aria-describedby')]).toEqual(['group', false]);
    vi.unstubAllGlobals();
  });
  it('a tray that scrolls sideways is a named stop in the Tab order ("Attachments"); one that does not is neither', () => {
    let fire: () => void = () => {};
    vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { fire = cb; } observe() {} disconnect() {} });
    const wide = { scrollWidth: 900, clientWidth: 480 };
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-composer__tray') ? wide.scrollWidth : 0; });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-composer__tray') ? wide.clientWidth : 0; });
    const { container } = render(<Composer onSend={() => {}} locale="ko-KR" attachments={<div />} />);
    const tray = container.querySelector('.sg-composer__tray')!;
    act(() => fire());
    expect([tray.getAttribute('role'), tray.getAttribute('tabindex'), names(tray).map((n) => [n?.textContent, n?.getAttribute('lang')])]).toEqual(['group', '0', [['첨부 파일', 'ko-KR']]]);
    const stop = () => [tray.getAttribute('role'), tray.getAttribute('tabindex')];
    /* across its width, both ways: one pixel over is a stop, none over is not */
    wide.scrollWidth = 480;
    act(() => fire());
    expect([tray.hasAttribute('role'), tray.hasAttribute('tabindex'), tray.hasAttribute('aria-labelledby')]).toEqual([false, false, false]);
    wide.scrollWidth = 481; act(() => fire());
    expect(stop()).toEqual(['group', '0']);
    /* focused: it keeps its stop when it stops scrolling until the focus leaves, and gains none it has already */
    act(() => (tray as HTMLElement).focus());
    wide.scrollWidth = 480; act(() => fire());
    expect([stop(), document.activeElement === tray]).toEqual([['group', '0'], true]);
    wide.scrollWidth = 481; act(() => fire());
    expect(stop()).toEqual(['group', '0']);
    wide.scrollWidth = 480; act(() => fire());
    act(() => (tray as HTMLElement).blur());
    expect(stop()).toEqual([null, null]);
    vi.unstubAllGlobals();
  });
  it('names: a visible label, aria-labelledby, aria-label win over "Message"; the placeholder is not the name', () => {
    const { rerender } = render(<Composer onSend={() => {}} label="Follow-up" placeholder="Ask anything" />);
    expect([screen.getByRole('textbox', { name: 'Follow-up' }), field().getAttribute('aria-label'), field().placeholder]).toEqual([field(), null, 'Ask anything']);
    rerender(<><span id="n">Reply</span><Composer onSend={() => {}} aria-labelledby="n" /></>);
    expect(screen.getByRole('textbox', { name: 'Reply' })).toBe(field());
    rerender(<Composer onSend={() => {}} aria-label="Reply to Ana" />);
    expect(screen.getByRole('textbox', { name: 'Reply to Ana' })).toBe(field());
    rerender(<Composer onSend={() => {}} aria-label="  " placeholder="Ask anything" />);
    expect(screen.getByRole('textbox', { name: 'Message' })).toBe(field());
    /* an empty or blank label, or a boolean, is no label: no <label>, and the field is still named */
    for (const blank of ['', '   ', true, false] as const) {
      rerender(<Composer onSend={() => {}} label={blank} />);
      expect([screen.getByRole('textbox', { name: 'Message' }), document.querySelector('label')], String(blank)).toEqual([field(), null]);
    }
    /* a number is text */
    rerender(<Composer onSend={() => {}} label={0} />);
    expect(screen.getByRole('textbox', { name: '0' })).toBe(field());
    /* both of the app's names are passed on: aria-labelledby when it resolves, else aria-label */
    rerender(<><h2 id="reply-heading">Reply</h2><Composer onSend={() => {}} aria-label="Write a reply" aria-labelledby="reply-heading" /></>);
    expect([screen.getByRole('textbox', { name: 'Reply' }), field().getAttribute('aria-label')]).toEqual([field(), 'Write a reply']);
    rerender(<Composer onSend={() => {}} aria-label="Write a reply" aria-labelledby="reply-heading" />);
    expect(screen.getByRole('textbox', { name: 'Write a reply' })).toBe(field());
  });
  it('the field takes the textarea attributes (id, name, maxLength, rows); the card takes className and style', () => {
    const { container } = render(<Composer onSend={() => {}} id="c" name="draft" maxLength={20} minRows={2} maxRows={1} className="mine" style={{ marginTop: 3 }} />);
    const t = field(), root = container.querySelector('.sg-composer') as HTMLElement;
    expect([t.id, t.name, t.maxLength, t.rows, t.style.getPropertyValue('--_rows-max'), root.className, root.style.marginTop]).toEqual(['c', 'draft', 20, 2, '2', 'sg-composer mine', '3px']);
  });
});

describe('Composer: words', () => {
  it('Korean from the theme; every built-in word marked with its language, nothing else', () => {
    const { container } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Composer onSend={() => {}} onAttach={() => {}} leading={<button type="button">모델</button>} /></ThemeProvider>);
    expect([screen.getByRole('textbox', { name: '메시지' }) === field(), button().getAttribute('aria-label'), screen.getByRole('group', { name: '메시지 옵션' }) !== null, described(field()), described(button()), screen.getByRole('button', { name: '파일 첨부' }) !== null, button().getAttribute('lang')])
      .toEqual([true, '보내기', true, ['Enter로 보내고 Shift+Enter로 줄을 바꿉니다.'], ['보낼 메시지를 입력하세요.'], true, 'ko-KR']);
    const marked = [...container.querySelectorAll('[lang]:not(.sg-root)')].map((e) => [e.getAttribute('aria-label') ?? e.textContent, e.getAttribute('lang')]);
    expect(marked).toEqual([['파일 첨부', 'ko-KR'], ['보내기', 'ko-KR'], ['메시지', 'ko-KR'], ['메시지 옵션', 'ko-KR'], ['Enter로 보내고 Shift+Enter로 줄을 바꿉니다.', 'ko-KR'], ['보낼 메시지를 입력하세요.', 'ko-KR']]);
  });
  it('no theme, on a Korean page: the default English words are marked English', () => {
    const host = document.createElement('section'); host.lang = 'ko'; document.body.append(host);
    render(<Composer onSend={() => {}} />, { container: host });
    expect([names(field())[0]?.textContent, names(field())[0]?.getAttribute('lang'), button().getAttribute('lang'), document.getElementById(field().getAttribute('aria-describedby')!)!.getAttribute('lang')]).toEqual(['Message', 'en-US', 'en-US', 'en-US']);
    host.remove();
  });
  it('every state in Korean, and the mod+enter hint', () => {
    const ko = createTheme({ locale: 'ko-KR' });
    const { rerender } = render(<ThemeProvider theme={ko}><Composer onSend={() => {}} status="sending" sendKey="mod+enter" /></ThemeProvider>);
    expect([button().getAttribute('aria-label'), described(field())]).toEqual(['보내는 중', ['Ctrl+Enter 또는 Command+Enter로 보내고 Enter로 줄을 바꿉니다.']]);
    rerender(<ThemeProvider theme={ko}><Composer onSend={() => {}} status="streaming" onStop={() => {}} /></ThemeProvider>);
    expect(button().getAttribute('aria-label')).toBe('답변 중지');
    rerender(<ThemeProvider theme={ko}><Composer onSend={() => {}} status="streaming" /></ThemeProvider>);
    expect(button().getAttribute('aria-label')).toBe('답변 중');
    rerender(<ThemeProvider theme={ko}><Composer onSend={() => {}} status="stopping" onStop={() => {}} /></ThemeProvider>);
    expect([button().getAttribute('aria-label'), button().getAttribute('lang')]).toEqual(['중지 중', 'ko-KR']);
  });
  it('the stopping word: labels.stopping, then the locale, then the theme, then the default', () => {
    const ko = createTheme({ locale: 'ko-KR' });
    const { rerender } = render(<ThemeProvider theme={ko}><Composer onSend={() => {}} status="stopping" labels={{ stopping: 'Cancelling' }} /></ThemeProvider>);
    expect([button().getAttribute('aria-label'), button().getAttribute('title'), button().hasAttribute('lang')]).toEqual(['Cancelling', 'Cancelling', false]);
    rerender(<ThemeProvider theme={ko}><Composer onSend={() => {}} status="stopping" locale="en-GB" /></ThemeProvider>);
    expect([button().getAttribute('aria-label'), button().getAttribute('lang')]).toEqual(['Stopping', 'en-GB']);
    rerender(<Composer onSend={() => {}} status="stopping" locale="ko-KR" />);
    expect(button().getAttribute('aria-label')).toBe('중지 중');
    rerender(<Composer onSend={() => {}} status="stopping" />);
    expect([button().getAttribute('aria-label'), button().getAttribute('lang')]).toEqual(['Stopping', 'en-US']);
  });
  it('a locale of its own marks its words with lang; a language without words gets English, marked "en"; labels win', () => {
    const { rerender } = render(<Composer onSend={() => {}} locale="ko-KR" leading={<button type="button">Model</button>} />);
    const group = () => screen.getByRole('group');
    /* the field's and the row's built-in names are text marked Korean; the draft and the slot are not */
    expect([button().getAttribute('aria-label'), button().getAttribute('lang'), document.getElementById(field().getAttribute('aria-describedby')!)!.getAttribute('lang'), field().hasAttribute('lang'),
      names(field()).map((n) => [n?.textContent, n?.getAttribute('lang')]), names(group()).map((n) => [n?.textContent, n?.getAttribute('lang')]), group().hasAttribute('lang'), screen.getByRole('button', { name: 'Model' }).closest('[lang]')])
      .toEqual(['보내기', 'ko-KR', 'ko-KR', false, [['메시지', 'ko-KR']], [['메시지 옵션', 'ko-KR']], false, null]);
    rerender(<ThemeProvider theme={createTheme({ locale: 'fr-FR' })}><Composer onSend={() => {}} /></ThemeProvider>);
    expect([button().getAttribute('aria-label'), button().getAttribute('lang'), names(field())[0]?.getAttribute('lang')]).toEqual(['Send', 'en', 'en']);
    /* the app's own words are in the app's language: not marked */
    rerender(<Composer onSend={() => {}} locale="ko-KR" labels={{ send: 'Go', field: 'Prompt', group: 'Prompt options', hintEnter: 'Enter goes.' }} />);
    expect([button().getAttribute('aria-label'), button().hasAttribute('lang'), screen.getByRole('textbox', { name: 'Prompt' }) === field(), names(field())[0]?.hasAttribute('lang'), screen.getByRole('group', { name: 'Prompt options' }) !== null, names(group())[0]?.hasAttribute('lang'), described(field()), document.getElementById(field().getAttribute('aria-describedby')!)!.hasAttribute('lang')])
      .toEqual(['Go', false, true, false, true, false, ['Enter goes.'], false]);
  });
});

describe('Composer: sizing where the browser cannot (the fallback)', () => {
  it('an answer streaming beside an unchanged draft measures nothing; the emptied draft after a send is measured', () => {
    vi.stubGlobal('CSS', { supports: (p: string) => (p === 'field-sizing' ? false : true) });
    const reads = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('aria-hidden') === 'true' ? 40 : 0; });
    const App = ({ n, status }: { n: number; status: 'idle' | 'streaming' }) => <><p>{'word '.repeat(n)}</p><Composer onSend={() => {}} status={status} onStop={() => {}} defaultValue="draft" /></>;
    const { rerender } = render(<App n={0} status="idle" />);
    enter();
    rerender(<App n={0} status="streaming" />);
    const before = reads.mock.calls.length;
    for (let n = 1; n <= 20; n++) rerender(<App n={n} status="streaming" />);
    expect([before > 0, reads.mock.calls.length - before]).toEqual([true, 0]);
    vi.unstubAllGlobals();
  });
});

describe('Composer: what has not been committed, resets, pointer presses, the card', () => {
  it('a transition that unblocks and changes onSend but suspends: Enter still acts on what is shown (blocked)', async () => {
    const before = vi.fn(), after = vi.fn();
    let release!: () => void;
    const wait = new Promise<void>((r) => { release = r; });
    let unblock!: () => void;
    function Later({ on }: { on: boolean }) { if (on) use(wait); return null; }
    function App() {
      const [on, setOn] = useState(false);
      unblock = () => startTransition(() => setOn(true));
      return <Suspense fallback={<p>loading</p>}><Composer onSend={on ? after : before} blockedReason={on ? undefined : 'Wait'} defaultValue="hi" /><Later on={on} /></Suspense>;
    }
    render(<App />);
    await act(async () => { unblock(); });
    expect([document.querySelector('.sg-composer__reason')?.textContent, button().getAttribute('aria-disabled')]).toEqual(['Wait', 'true']);
    enter();
    expect([before.mock.calls.length, after.mock.calls.length, field().value]).toEqual([0, 0, 'hi']);
    await act(async () => { release(); await wait; });
    enter();
    expect(after.mock.calls).toEqual([['hi']]);
  });
  it('a pointer pressed on Stop and released once the answer ended (the button now Send) does nothing; the keyboard and assistive technology still activate', () => {
    const onSend = vi.fn(), onStop = vi.fn();
    const props = { onSend, onStop, defaultValue: 'next' };
    const { rerender } = render(<Composer {...props} status="streaming" />);
    const b = button();
    fireEvent.pointerDown(b, { button: 0, isPrimary: true });
    rerender(<Composer {...props} />);
    fireEvent.click(b, { detail: 1 });
    expect([onSend.mock.calls.length, onStop.mock.calls.length, field().value]).toEqual([0, 0, 'next']);
    /* pressed on a blocked Send, unblocked before release: nothing */
    rerender(<Composer {...props} blockedReason="Wait" />);
    fireEvent.pointerDown(b, { button: 0, isPrimary: true });
    rerender(<Composer {...props} />);
    fireEvent.click(b, { detail: 1 });
    expect(onSend).not.toHaveBeenCalled();
    /* a cancelled press leaves nothing behind; a press and release on the same action acts */
    fireEvent.pointerDown(b, { button: 0, isPrimary: true });
    rerender(<Composer {...props} status="streaming" />);
    fireEvent.pointerCancel(b);
    fireEvent.pointerDown(b, { button: 0, isPrimary: true });
    fireEvent.click(b, { detail: 1 });
    expect(onStop).toHaveBeenCalledTimes(1);
    /* a click with no press before it (keyboard, assistive technology) acts */
    rerender(<Composer {...props} />);
    fireEvent.click(b, { detail: 0 });
    expect(onSend.mock.calls).toEqual([['next']]);
  });
  it('a reset whose propagation the app stops is still heard: the draft and React follow, retyping counts', async () => {
    vi.useFakeTimers();
    const seen: string[] = [];
    render(<form onReset={(e) => e.stopPropagation()}><Composer onSend={() => {}} onChange={(e) => seen.push(e.currentTarget.value)} /></form>);
    const typeIn = (v: string) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field(), v); fireEvent.input(field()); };
    typeIn('a');
    await act(async () => { field().form!.reset(); vi.runAllTimers(); });
    expect([field().value, button().getAttribute('aria-disabled')]).toEqual(['', 'true']);
    typeIn('a');
    expect([button().getAttribute('aria-disabled'), seen]).toEqual([null, ['a', 'a']]);
  });
  it('a send asked for while composing is dropped by a reset that runs before it (propagation stopped too); a cancelled reset keeps it', async () => {
    vi.useFakeTimers();
    for (const [handler, expected] of [[(e: { stopPropagation: () => void }) => e.stopPropagation(), []], [(e: { preventDefault: () => void }) => e.preventDefault(), [['edited']]]] as const) {
      const onSend = vi.fn();
      const { unmount } = render(<form onReset={handler as never}><Composer onSend={onSend} defaultValue="template" /></form>);
      fireEvent.compositionStart(field()); type('edited');
      fireEvent.click(button());
      fireEvent.compositionEnd(field());
      await act(async () => { field().form!.reset(); vi.runAllTimers(); });
      expect(onSend.mock.calls).toEqual(expected);
      unmount();
    }
  });
  it('two resets in one task: the restored draft can be sent', async () => {
    vi.useFakeTimers();
    const onSend = vi.fn();
    render(<form><Composer onSend={onSend} defaultValue="template" /></form>);
    fireEvent.click(button());
    expect([onSend.mock.calls, field().value, button().getAttribute('aria-disabled')]).toEqual([[['template']], '', 'true']);
    await act(async () => { field().form!.reset(); field().form!.reset(); vi.runAllTimers(); });
    expect([field().value, button().getAttribute('aria-disabled')]).toEqual(['template', null]);
    fireEvent.click(button());
    expect(onSend.mock.calls).toEqual([['template'], ['template']]);
  });
  it('the card\'s class or style changing (a line height) sizes the field again; the same style in a new object does not', () => {
    vi.stubGlobal('CSS', { supports: (p: string) => (p === 'field-sizing' ? false : true) });
    const reads = vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('aria-hidden') === 'true' ? 40 : 0; });
    const view = (line: number, cls?: string) => <Composer onSend={() => {}} value={'one\ntwo'} onChange={() => {}} className={cls} style={{ '--line': `${line}px` } as React.CSSProperties} />;
    const { rerender } = render(view(20));
    const count = (el: React.ReactElement) => { const n = reads.mock.calls.length; rerender(el); return reads.mock.calls.length - n; };
    expect([count(view(20)), count(view(32)) > 0, count(view(32, 'big')) > 0, count(view(32, 'big'))]).toEqual([0, true, true, 0]);
  });
});

describe('Composer: shadow roots, a held pointer, an app that blocks in its own key handler', () => {
  it('a reset inside a shadow root is heard: a send asked for while composing is dropped, the draft follows', async () => {
    vi.useFakeTimers();
    const host = document.createElement('div'); document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div'); shadow.append(mount);
    const onSend = vi.fn();
    const { unmount } = render(<form><Composer onSend={onSend} defaultValue="template" /></form>, { container: mount });
    const t = shadow.querySelector('textarea')!, b = shadow.querySelector('.sg-composer__send') as HTMLButtonElement;
    fireEvent.compositionStart(t); fireEvent.change(t, { target: { value: 'edited' } });
    fireEvent.click(b);
    fireEvent.compositionEnd(t);
    await act(async () => { t.form!.reset(); vi.runAllTimers(); });
    expect([onSend.mock.calls, t.value, b.getAttribute('aria-disabled')]).toEqual([[], 'template', null]);
    unmount(); host.remove();
  });
  it('the reset listener moves with the field when its root changes (the app moves the composer into a shadow root)', async () => {
    vi.useFakeTimers();
    const onSend = vi.fn();
    const mount = document.createElement('div'); document.body.append(mount);
    const { rerender } = render(<form><Composer onSend={onSend} defaultValue="template" data-n={0} /></form>, { container: mount });
    const host = document.createElement('div'); document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.append(mount);
    rerender(<form><Composer onSend={onSend} defaultValue="template" data-n={1} /></form>);
    const t = shadow.querySelector('textarea')!, b = shadow.querySelector('.sg-composer__send') as HTMLButtonElement;
    fireEvent.compositionStart(t); fireEvent.change(t, { target: { value: 'edited' } });
    fireEvent.click(b);
    fireEvent.compositionEnd(t);
    await act(async () => { t.form!.reset(); vi.runAllTimers(); });
    expect(onSend).not.toHaveBeenCalled();
    host.remove();
  });
  it('mouse held on Stop, Enter stops by keyboard; the mouse released on the Send it became sends nothing', () => {
    const onSend = vi.fn(), onStop = vi.fn();
    const props = { onSend, onStop, defaultValue: 'next' };
    const { rerender } = render(<Composer {...props} status="streaming" />);
    const b = button();
    fireEvent.pointerDown(b, { button: 0, isPrimary: true });
    fireEvent.keyDown(b, { key: 'Enter' }); fireEvent.click(b, { detail: 0 }); fireEvent.keyUp(b, { key: 'Enter' });
    rerender(<Composer {...props} />);
    fireEvent.click(b, { detail: 1 });
    expect([onStop.mock.calls.length, onSend.mock.calls.length, field().value]).toEqual([1, 0, 'next']);
    /* a press released elsewhere is over: the record does not outlive it */
    rerender(<Composer {...props} status="streaming" />);
    fireEvent.pointerDown(b, { button: 0, isPrimary: true });
    fireEvent.pointerUp(document.body);
    rerender(<Composer {...props} />);
    fireEvent.click(b, { detail: 1 });
    expect(onSend.mock.calls).toEqual([['next']]);
  });
  it('the app blocks in its own onKeyDown (flushSync): that Enter sends nothing, by the block it committed', () => {
    const first = vi.fn(), second = vi.fn();
    function App() {
      const [blocked, setBlocked] = useState<string>();
      return <Composer onSend={blocked ? second : first} blockedReason={blocked} defaultValue="still editing"
        onKeyDown={(e) => { if (e.key === 'Enter') flushSync(() => setBlocked('Wait')); }} />;
    }
    render(<App />);
    enter();
    expect([first.mock.calls.length, second.mock.calls.length, field().value, document.querySelector('.sg-composer__reason')?.textContent]).toEqual([0, 0, 'still editing', 'Wait']);
  });
});

describe('Composer: a held pointer in shadow roots and with other pointers; the built-in name for checkers', () => {
  for (const mode of ['open', 'closed'] as const) {
    it(`in a ${mode} shadow root: mouse held on Stop, Enter stops; released on the button (now Send) it sends nothing`, () => {
      const host = document.createElement('div'); document.body.append(host);
      const shadow = host.attachShadow({ mode });
      const mount = document.createElement('div'); shadow.append(mount);
      const onSend = vi.fn(), onStop = vi.fn();
      const props = { onSend, onStop, defaultValue: 'next' };
      const { rerender, unmount } = render(<Composer {...props} status="streaming" />, { container: mount });
      const b = shadow.querySelector('.sg-composer__send') as HTMLButtonElement, t = shadow.querySelector('textarea')!;
      fireEvent.pointerDown(b, { button: 0, isPrimary: true, pointerId: 1 });
      fireEvent.keyDown(b, { key: 'Enter' }); fireEvent.click(b, { detail: 0 }); fireEvent.keyUp(b, { key: 'Enter' });
      rerender(<Composer {...props} />);
      /* released on the button: the window sees the shadow host as the target */
      fireEvent.pointerUp(b, { pointerId: 1, composed: true });
      fireEvent.click(b, { detail: 1 });
      expect([onStop.mock.calls.length, onSend.mock.calls.length, t.value]).toEqual([1, 0, 'next']);
      unmount(); host.remove();
    });
  }
  it('another pointer released elsewhere leaves a held press as it is; the same pointer released elsewhere ends it', () => {
    const onSend = vi.fn(), onStop = vi.fn();
    const props = { onSend, onStop, defaultValue: 'next' };
    const { rerender } = render(<Composer {...props} status="streaming" />);
    const b = button();
    fireEvent.pointerDown(b, { button: 0, isPrimary: true, pointerId: 1 });
    fireEvent.pointerUp(document.body, { pointerId: 2 });
    rerender(<Composer {...props} />);
    fireEvent.pointerUp(b, { pointerId: 1 });
    fireEvent.click(b, { detail: 1 });
    expect([onSend.mock.calls.length, field().value]).toEqual([0, 'next']);
    rerender(<Composer {...props} status="streaming" />);
    fireEvent.pointerDown(b, { button: 0, isPrimary: true, pointerId: 1 });
    fireEvent.pointerUp(document.body, { pointerId: 1 });
    rerender(<Composer {...props} />);
    fireEvent.click(b, { detail: 1 });
    expect(onSend.mock.calls).toEqual([['next']]);
  });
  it('the built-in field name: a visually hidden, language-marked node by reference, and the same word as aria-label', () => {
    render(<Composer onSend={() => {}} locale="ko-KR" />);
    const node = names(field())[0]!;
    expect([field().getAttribute('aria-label'), node.textContent, node.className, node.getAttribute('aria-hidden'), node.hasAttribute('hidden'), node.getAttribute('lang'), screen.getByRole('textbox', { name: '메시지' }) === field()])
      .toEqual(['메시지', '메시지', 'sg-visually-hidden', 'true', false, 'ko-KR', true]);
  });
});

describe('Composer: server rendering', () => {
  it('the server markup is the first client render, and hydrates without a mismatch', async () => {
    const el = <Composer onSend={() => {}} onAttach={() => {}} defaultValue="draft" blockedReason="Wait" leading={<b>x</b>} />;
    const html = renderToString(el);
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    await act(async () => { root?.unmount(); });
    host.remove();
    /* both as the DOM writes them (attribute case, style text) */
    const { container } = render(el);
    const server = document.createElement('div'); server.innerHTML = html;
    const ids = (h: string) => h.replace(/sg-(composer-(name|group|tray|summary|hint|reason|empty)|field)-[^" ]+/g, '$1').replace(/style="[^"]*"/g, (m) => m.replace(/[\s;]/g, ''));
    expect(ids(container.innerHTML)).toBe(ids(server.innerHTML));
  });
  it('a summary renders on the server and hydrates without a mismatch', async () => {
    const el = <Composer onSend={() => {}} attachments={<div />} attachmentsSummary="3 files · 1.2 MB" />;
    const html = renderToString(el);
    expect(html).toContain('3 files · 1.2 MB');
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect([errors, host.querySelector('.sg-composer__summary')?.textContent]).toEqual([[], '3 files · 1.2 MB']);
    await act(async () => { root?.unmount(); });
    host.remove();
  });
  it('stopping renders from its props on the server and hydrates without a mismatch, announcing nothing', async () => {
    const el = <ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Composer onSend={() => {}} status="stopping" onStop={() => {}} defaultValue="draft" /></ThemeProvider>;
    const html = renderToString(el);
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const b = host.querySelector('.sg-composer__send')!;
    expect([b.getAttribute('aria-label'), b.getAttribute('aria-busy'), b.getAttribute('aria-disabled'), b.getAttribute('data-kind'), host.querySelector('[aria-live], [role="status"], [role="alert"]')]).toEqual(['중지 중', 'true', 'true', 'stopping', null]);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect([errors, host.querySelector('.sg-composer__send') === b, b.getAttribute('aria-label')]).toEqual([[], true, '중지 중']);
    await act(async () => { root?.unmount(); });
    host.remove();
    /* the composer's server markup is its client render (a mismatched attribute would be kept from the server
       unnoticed); the theme's root settles its system settings after mounting, so it is left out */
    const { container } = render(el);
    const server = document.createElement('div'); server.innerHTML = html;
    const ids = (h: string) => h.replace(/sg-(composer-(name|group|tray|summary|hint|reason|empty)|field)-[^" ]+/g, '$1').replace(/style="[^"]*"/g, (m) => m.replace(/[\s;]/g, ''));
    const card = (root: Element) => ids(root.querySelector('.sg-composer')!.outerHTML);
    expect(card(container)).toBe(card(server));
  });
});
