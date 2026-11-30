/* Message (#13): the markup per speaker, the name (who and when), the author line, plain text kept as it is, the
   delivery line and Retry, the actions group, the words in each language, server rendering; MessageCopyButton: copy,
   the refused copy's field, no button for empty text. Layout is measured in tests/e2e/message.mjs. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { createRef } from 'react';
import { Message, MessageCopyButton, ThemeProvider, createTheme } from '../src';

afterEach(() => { vi.restoreAllMocks(); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); });
const name = (el: Element) => (el.getAttribute('aria-labelledby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent).join(', ');

describe('Message: the call with nothing set', () => {
  it('a user message: an article named "You", a bubble with the text as it is, nothing else', () => {
    const ref = createRef<HTMLElement>();
    const { container } = render(<Message ref={ref} speaker="user">{'Line one\n  line two'}</Message>);
    const a = container.querySelector('article')!;
    expect([ref.current, a.className, name(a)]).toEqual([a, 'sg-message sg-message--user', 'You']);
    const text = a.querySelector('.sg-message__bubble .sg-message__text')!;
    expect([text.textContent, text.getAttribute('dir')]).toEqual(['Line one\n  line two', 'auto']);
    expect([a.querySelector('.sg-message__head'), a.querySelector('.sg-message__meta'), a.querySelector('[role="group"]'), screen.queryAllByRole('button')]).toEqual([null, null, null, []]);
  });
  it('an assistant answer: no bubble; rich children placed as they are; named "Assistant"', () => {
    const { container } = render(<Message speaker="assistant"><p data-testid="p">Hi</p></Message>);
    const a = container.querySelector('article')!;
    expect([name(a), a.querySelector('.sg-message__bubble'), a.querySelector('.sg-message__body > [data-testid="p"]') !== null]).toEqual(['Assistant', null, true]);
  });
  it('a system notice: a centred line named "System", with its time after a dot', () => {
    const { container } = render(<Message speaker="system" time={<time dateTime="2026-11-30T10:40">10:40</time>}>Renamed</Message>);
    const a = container.querySelector('article')!;
    expect([name(a), a.querySelector('.sg-message__notice-text')!.textContent, a.querySelector('time')!.getAttribute('dateTime')]).toEqual(['System, 10:40', 'Renamed', '2026-11-30T10:40']);
  });
  it('a system notice keeps a string’s line breaks, and takes block children (hydrating without a mismatch)', async () => {
    const { container } = render(<Message speaker="system">{'One\n  two'}</Message>);
    expect([container.querySelector('.sg-message__notice-text')!.className, container.querySelector('.sg-message__notice-text')!.getAttribute('dir')]).toEqual(['sg-message__notice-text sg-message__text', 'auto']);
    const el = <Message speaker="system" time="10"><div>Notice</div></Message>;
    const host = document.createElement('div'); host.innerHTML = renderToString(el); document.body.append(host);
    const errors: unknown[] = [];
    await act(async () => { hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect([errors, host.querySelectorAll('p').length]).toEqual([[], 0]);
    host.remove();
  });
});

describe('Message: who and when', () => {
  it('an author (and avatar): a head line with the name and the time; the article named by both', () => {
    const { container } = render(<Message speaker="assistant" author="Claude" avatar={<span data-testid="av" />} time="10:42">x</Message>);
    const a = container.querySelector('article')!, head = a.querySelector('.sg-message__head')!;
    expect([name(a), head.querySelector('.sg-message__author')!.tagName, head.querySelector('[aria-hidden="true"] [data-testid="av"]') !== null, a.querySelector('.sg-message__meta')]).toEqual(['Claude, 10:42', 'BDI', true, null]);
  });
  it('no author: the time in the meta line under the content; the article named by the speaker word and the time', () => {
    const { container } = render(<Message speaker="user" time="10:41">x</Message>);
    const a = container.querySelector('article')!;
    expect([name(a), a.querySelector('.sg-message__meta .sg-message__time')!.textContent]).toEqual(['You, 10:41', '10:41']);
  });
  it('an aria-labelledby passed as undefined, or a blank author, still leaves the article named', () => {
    const { container, rerender } = render(<Message speaker="assistant" aria-labelledby={undefined}>Hi</Message>);
    expect(screen.getByRole('article', { name: 'Assistant' })).toBe(container.querySelector('article'));
    rerender(<Message speaker="assistant" author="  ">Hi</Message>);
    expect([screen.getByRole('article', { name: 'Assistant' }) !== null, container.querySelector('.sg-message__head')]).toEqual([true, null]);
  });
  it('the app’s own aria-label or aria-labelledby wins', () => {
    const { container, rerender } = render(<Message speaker="user" aria-label="Mine">x</Message>);
    expect([container.querySelector('article')!.getAttribute('aria-label'), container.querySelector('article')!.hasAttribute('aria-labelledby')]).toEqual(['Mine', false]);
    rerender(<><span id="n">N</span><Message speaker="user" aria-labelledby="n">x</Message></>);
    expect(container.querySelector('article')!.getAttribute('aria-labelledby')).toBe('n');
  });
});

describe('Message: delivery', () => {
  it('sending: a line saying so; sent: none', () => {
    const { container, rerender } = render(<Message speaker="user" status="sending">x</Message>);
    expect([container.querySelector('.sg-message__status')!.textContent, container.querySelector('article')!.getAttribute('data-status')]).toEqual(['Sending', 'sending']);
    rerender(<Message speaker="user" status="sent">x</Message>);
    expect([container.querySelector('.sg-message__meta'), container.querySelector('article')!.hasAttribute('data-status')]).toEqual([null, false]);
  });
  it('failed: "Not sent", and Retry only with onRetry', () => {
    const onRetry = vi.fn();
    const { container, rerender } = render(<Message speaker="user" status="failed">x</Message>);
    expect([container.querySelector('.sg-message__status')!.textContent, screen.queryByRole('button')]).toEqual(['Not sent', null]);
    rerender(<Message speaker="user" status="failed" onRetry={onRetry}>x</Message>);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
  it('Retry focused as it goes: the focus moves to the first action, else to the message (out of the Tab order)', () => {
    const { container, rerender } = render(<Message speaker="user" status="failed" onRetry={() => {}} actions={<button type="button">Edit</button>}>x</Message>);
    screen.getByRole('button', { name: 'Retry' }).focus();
    rerender(<Message speaker="user" status="sending" onRetry={() => {}} actions={<button type="button">Edit</button>}>x</Message>);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit' }));
    rerender(<Message speaker="user" status="failed" onRetry={() => {}}>x</Message>);
    screen.getByRole('button', { name: 'Retry' }).focus();
    rerender(<Message speaker="user" status="sending" onRetry={() => {}}>x</Message>);
    const a = container.querySelector('article')!;
    expect([document.activeElement === a, a.tabIndex]).toEqual([true, -1]);
  });
  it('Retry not focused as it goes: the focus is left where it is', () => {
    render(<><button type="button">Elsewhere</button><Message speaker="user" status="failed" onRetry={() => {}} actions={<button type="button">Edit</button>}>x</Message></>);
    const retry = screen.getByRole('button', { name: 'Retry' }), elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
    retry.focus(); elsewhere.focus();
    act(() => { retry.click(); });
    expect(document.activeElement).toBe(elsewhere);
  });
});

describe('Message: the turn shown in detail, and the app’s line', () => {
  it('selected: aria-current and a check at the end of the author line (or the line under the content)', () => {
    const { container, rerender } = render(<Message speaker="assistant" author="A" time="1" selected>x</Message>);
    const a = container.querySelector('article')!;
    expect([a.getAttribute('aria-current'), a.querySelector('.sg-message__head > .sg-message__check:last-child') !== null]).toEqual(['true', true]);
    rerender(<Message speaker="user" selected>x</Message>);
    expect(container.querySelector('.sg-message__meta > .sg-message__check:last-child')).not.toBeNull();
    rerender(<Message speaker="user">x</Message>);
    expect([container.querySelector('article')!.hasAttribute('aria-current'), container.querySelector('.sg-message__check'), container.querySelector('.sg-message__meta')]).toEqual([false, null, null]);
  });
  it('meta: the app’s line after the content and before the actions, not in the name', () => {
    const { container } = render(<Message speaker="assistant" author="A" meta={<span>3 calls · 12 s</span>} actions={<button type="button">Show calls</button>}>x</Message>);
    const extra = container.querySelector('.sg-message__meta .sg-message__extra')!;
    expect([extra.textContent, screen.getByRole('article', { name: 'A' }) !== null]).toEqual(['3 calls · 12 s', true]);
    expect(extra.compareDocumentPosition(screen.getByRole('group')) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});

describe('Message: actions and words', () => {
  it('actions: a group named "Message actions" after the content', () => {
    const { container } = render(<Message speaker="assistant" actions={<button type="button">Edit</button>}>x</Message>);
    const g = screen.getByRole('group', { name: 'Message actions' });
    expect([g.contains(screen.getByRole('button', { name: 'Edit' })), container.querySelector('.sg-message__body')!.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING]).toEqual([true, Node.DOCUMENT_POSITION_FOLLOWING]);
  });
  it('Korean words from the theme, and the message’s own over them', () => {
    const { container, rerender } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Message speaker="user" status="failed" onRetry={() => {}} actions={<i />}>x</Message></ThemeProvider>);
    expect([name(container.querySelector('article')!), container.querySelector('.sg-message__status')!.textContent, screen.getByRole('button').textContent, screen.getByRole('group').getAttribute('aria-label')]).toEqual(['나', '보내지 못했습니다', '다시 시도', '메시지 동작']);
    rerender(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Message speaker="user" labels={{ you: '홍길동', notSent: '전송 실패' }} status="failed">x</Message></ThemeProvider>);
    expect([name(container.querySelector('article')!), container.querySelector('.sg-message__status')!.textContent]).toEqual(['홍길동', '전송 실패']);
  });
  it('server markup is the same as the first client render', () => {
    const el = <Message speaker="assistant" author="A" time="1" actions={<b />}>Hi</Message>;
    const html = renderToString(el);
    const { container } = render(el);
    const ids = (h: string) => h.replace(/sg-message-(name|time)-[^" ]+/g, '$1');
    expect(ids(container.innerHTML)).toBe(ids(html));
  });
});

describe('MessageCopyButton', () => {
  it('copies the text it is given, exactly, and says so', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    render(<MessageCopyButton copyText={'**a**\n'} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy message' })); });
    expect([writeText.mock.calls[0], screen.getByRole('status').textContent]).toEqual([['**a**\n'], 'Copied']);
  });
  it('refused: says so and offers the text in a field, focused and selected', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('no')) } });
    render(<MessageCopyButton copyText={"one\ntwo"} />);
    const b = screen.getByRole('button', { name: 'Copy message' });
    b.focus();
    await act(async () => { fireEvent.click(b); });
    const field = screen.getByRole('textbox', { name: 'Message text to copy' }) as HTMLTextAreaElement;
    expect([screen.getByRole('status').textContent, field.value, document.activeElement === field, field.selectionStart, field.selectionEnd]).toEqual(['Could not copy. Select the text below to copy it.', 'one\ntwo', true, 0, 7]);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect([screen.queryByRole('textbox'), document.activeElement === b]).toEqual([null, true]);
  });
  it('new text while a refused field has the focus: the field stays with the refused text; once left, it does not come back', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('no')) } });
    const { rerender } = render(<MessageCopyButton copyText="A" />);
    const b = screen.getByRole('button', { name: 'Copy message' }); b.focus();
    await act(async () => { fireEvent.click(b); });
    const field = screen.getByRole('textbox') as HTMLInputElement;
    rerender(<MessageCopyButton copyText="B" />);
    expect([screen.getByRole('textbox') === field, field.value, document.activeElement === field]).toEqual([true, 'A', true]);
    act(() => { field.blur(); });
    rerender(<MessageCopyButton copyText="A" />);
    expect(screen.queryByRole('textbox')).toBeNull();
  });
  it('no button for empty text', () => {
    const { container } = render(<MessageCopyButton copyText="" />);
    expect(container.innerHTML).toBe('');
  });
});
