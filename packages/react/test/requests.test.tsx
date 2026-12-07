/* ApprovalRequest and QuestionRequest (#20): a group named by its arrival word and title, with a clock from askedAt;
   the buttons call back and the card becomes a record only once the app gives the decision back; pending holds every
   way to act, keeping the focus; an error is read with the buttons; the focus moves to the record only from inside the
   card; Enter sends an answer (not Shift+Enter, not while composing, not a blank one); English, Korean and the app's
   words; empty clock on the server. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createElement, useState } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { ApprovalRequest, QuestionRequest, ThemeProvider, createTheme, type ApprovalDecision, type QuestionResponse } from '../src';

afterEach(() => { cleanup(); });

const noop = () => {};

describe('ApprovalRequest', () => {
  it('with nothing else set: a group named by its arrival word and title, Allow once and Deny, no clock', () => {
    const { container } = render(<ApprovalRequest title="Push to main" onDecide={noop} />);
    const card = screen.getByRole('group', { name: 'Approval needed: Push to main' });
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Allow once', 'Deny']);
    expect(container.querySelector('[role="timer"]')).toBeNull();
    expect(container.querySelector('.sg-statusdot')!.getAttribute('data-status')).toBe('waiting');
    expect(card.hasAttribute('tabindex')).toBe(false);
  });

  it('Always allow only with a scope, which it names; a blank scope offers none', () => {
    const { rerender } = render(<ApprovalRequest title="Push" alwaysScope="git push in this repository" onDecide={noop} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Allow once', 'Always allow git push in this repository', 'Deny']);
    rerender(<ApprovalRequest title="Push" alwaysScope="  " onDecide={noop} />);
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('a press calls back; the card stays until the app gives the decision, then is its record', () => {
    const decide = vi.fn();
    const { container, rerender } = render(<ApprovalRequest title="Push to main" alwaysScope="pushes" askedAt={Date.now() - 5000} onDecide={decide} />);
    const root = container.firstElementChild!;
    fireEvent.click(screen.getByRole('button', { name: 'Always allow pushes' }));
    expect(decide).toHaveBeenCalledWith('always');
    expect(screen.getByRole('group')).toBeTruthy();
    rerender(<ApprovalRequest title="Push to main" alwaysScope="pushes" decision="always" onDecide={decide} />);
    /* the same element, now the record */
    expect(container.firstElementChild).toBe(root);
    /* a group named by its two parts (what is heard when the focus comes to it) */
    expect(screen.getByRole('group', { name: 'Always allowed: pushes Push to main' })).toBe(root);
    expect(screen.queryByRole('button')).toBeNull();
    /* an "always" record names what it covers; the dot between its parts is not read */
    expect(root.textContent).toBe('Always allowed: pushes, ·Push to main');
    expect(root.querySelector('.sg-request__sep')!.getAttribute('aria-hidden')).toBe('true');
    expect(root.getAttribute('tabindex')).toBe('-1');
    expect(root.querySelector('.sg-statusdot')!.getAttribute('data-status')).toBe('done');
  });

  it('a denial is recorded with the skipped mark; a record loaded with the conversation is shown at once', () => {
    const { container } = render(<ApprovalRequest title="Delete the branch" decision="deny" />);
    expect(container.textContent).toBe('Denied, ·Delete the branch');
    expect(container.querySelector('.sg-statusdot')!.getAttribute('data-status')).toBe('skipped');
    expect(document.activeElement).toBe(document.body);
  });

  it('the focus moves to the record from a button, not from elsewhere', () => {
    const view = (d?: ApprovalDecision) => <><input aria-label="elsewhere" /><ApprovalRequest title="Push" decision={d} onDecide={noop} /></>;
    const { container, rerender } = render(view());
    screen.getByRole('button', { name: 'Deny' }).focus();
    rerender(view('deny'));
    expect(document.activeElement).toBe(container.querySelector('.sg-request'));
    cleanup();
    const again = render(view());
    screen.getByRole('textbox', { name: 'elsewhere' }).focus();
    again.rerender(view('once'));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'elsewhere' }));
  });

  it('the focus left the card before the decision: it stays where it went; an app\'s focus handlers run alongside', async () => {
    const seen = vi.fn();
    const view = (d?: ApprovalDecision, scope?: string) => <><input aria-label="elsewhere" /><ApprovalRequest title="Push" alwaysScope={scope} decision={d} onDecide={noop} onFocus={seen} /></>;
    const { container, rerender } = render(view(undefined, 'pushes'));
    screen.getByRole('button', { name: 'Deny' }).focus();
    expect(seen).toHaveBeenCalled();
    screen.getByRole('textbox', { name: 'elsewhere' }).focus();
    rerender(view('deny', 'pushes'));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'elsewhere' }));
    cleanup();
    /* the focused button taken away while it asks: the focus is on the page, and a later decision does not take it */
    const again = render(view(undefined, 'pushes'));
    screen.getByRole('button', { name: 'Always allow pushes' }).focus();
    again.rerender(view(undefined, undefined));
    again.rerender(view('once', undefined));
    expect(again.container.querySelector('.sg-request')).not.toBe(document.activeElement);
    /* a control of the app's in the card that went before the decision: the focus is on the page, and stays there */
    cleanup();
    const Gone = () => { const [shown, setShown] = useState(true); return shown ? <button onClick={() => setShown(false)}>Hide me</button> : null; };
    const fourth = render(<ApprovalRequest title="Push" onDecide={noop}><Gone /></ApprovalRequest>);
    const hide = screen.getByRole('button', { name: 'Hide me' });
    hide.focus(); fireEvent.click(hide);
    fourth.rerender(<ApprovalRequest title="Push" decision="once"><Gone /></ApprovalRequest>);
    expect(document.activeElement).not.toBe(fourth.container.querySelector('.sg-request'));
    /* with the app's onFocus, the record still takes the focus from a button */
    cleanup();
    const third = render(view(undefined));
    screen.getByRole('button', { name: 'Deny' }).focus();
    third.rerender(view('deny'));
    expect(document.activeElement).toBe(third.container.querySelector('.sg-request'));
    void container;
  });

  it('pending: the pressed button spins, keeping the focus; no button acts; an error comes back with the buttons', () => {
    const decide = vi.fn();
    const { container, rerender } = render(<ApprovalRequest title="Push" onDecide={decide} />);
    const once = screen.getByRole('button', { name: 'Allow once' });
    once.focus(); fireEvent.click(once);
    rerender(<ApprovalRequest title="Push" onDecide={decide} pending />);
    expect(once.getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement).toBe(once);
    const deny = container.querySelectorAll('button')[1];
    expect(deny.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(deny); fireEvent.click(once);
    expect(decide).toHaveBeenCalledTimes(1);
    /* the error is not shown while sending */
    rerender(<ApprovalRequest title="Push" onDecide={decide} pending error="Could not send" />);
    expect(container.querySelector('.sg-request__error')).toBeNull();
    rerender(<ApprovalRequest title="Push" onDecide={decide} error="Could not send" />);
    const err = container.querySelector('.sg-request__error')!;
    expect(err.textContent).toBe('Could not send');
    expect(once.getAttribute('aria-describedby')).toBe(err.id);
    fireEvent.click(deny);
    expect(decide).toHaveBeenLastCalledWith('deny');
  });

  it('Korean words from the theme, in their language; the app\'s own words over them', () => {
    const ko = (labels?: object, d?: ApprovalDecision) => <ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><ApprovalRequest title="main에 push" alwaysScope="이 저장소의 git push" labels={labels} decision={d} onDecide={noop} /></ThemeProvider>;
    const { container, rerender } = render(ko());
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['한 번 허용', '이 저장소의 git push 항상 허용', '거부']);
    expect(screen.getByRole('group', { name: '승인 필요: main에 push' })).toBeTruthy();
    expect(screen.getAllByRole('button')[0].getAttribute('lang')).toBe('ko-KR');
    rerender(ko({ once: '이번만 허용', always: (s: string) => `${s} 계속 허용` }));
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['이번만 허용', '이 저장소의 git push 계속 허용', '거부']);
    expect(screen.getAllByRole('button')[0].hasAttribute('lang')).toBe(false);
    rerender(ko({ decided: { once: '이번만 허용함' } }, 'once'));
    expect(container.textContent).toBe('이번만 허용함, ·main에 push');
  });

  it('pending with no button pressed here (a reload while sending): the mark runs, every button held', () => {
    const { container } = render(<ApprovalRequest title="Push" onDecide={noop} pending />);
    expect(container.querySelector('.sg-statusdot')!.getAttribute('data-status')).toBe('running');
    expect([...container.querySelectorAll('button')].every((b) => b.getAttribute('aria-disabled') === 'true')).toBe(true);
  });

  it('the clocks are empty on the server; hydrated, they tick and every name and description resolves to its own', async () => {
    const el = createElement('div', null,
      createElement(ApprovalRequest, { title: 'Push', askedAt: Date.now() - 65_000, onDecide: noop, error: 'Failed' }),
      createElement(QuestionRequest, { question: 'Which branch?', askedAt: Date.now() - 5_000, onRespond: noop, error: 'Failed' }));
    const box = document.createElement('div'); box.innerHTML = renderToString(el); document.body.append(box);
    expect(box.querySelector('[role="timer"]')!.textContent).toBe('');
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = await act(async () => hydrateRoot(box, el));
    expect(errors).not.toHaveBeenCalled(); errors.mockRestore();
    expect(box.querySelector('[role="timer"]')!.textContent).toMatch(/^1:0\d$/);
    const refs = [...box.querySelectorAll('[aria-labelledby], [aria-describedby]')].flatMap((e) => `${e.getAttribute('aria-labelledby') ?? ''} ${e.getAttribute('aria-describedby') ?? ''}`.trim().split(/\s+/));
    expect(refs.length).toBeGreaterThan(5);
    expect(refs.every((id) => box.querySelectorAll(`[id="${id}"]`).length === 1)).toBe(true);
    const [a, q] = box.querySelectorAll('.sg-request');
    expect(a.querySelector('.sg-request__error')!.id).not.toBe(q.querySelector('.sg-request__error')!.id);
    act(() => root.unmount()); box.remove();
  });
});

describe('QuestionRequest', () => {
  const field = () => screen.getByRole('textbox', { name: 'Your answer' }) as HTMLTextAreaElement;

  it('with nothing else set: the question, a labelled field read with its keys, Send (off while blank) and Skip', () => {
    render(<QuestionRequest question="Which branch?" onRespond={noop} />);
    expect(screen.getByRole('group', { name: 'Answer needed: Which branch?' })).toBeTruthy();
    const d = field().getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent);
    expect(d).toEqual(['Enter to send. Shift+Enter for a new line.']);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Send', 'Skip']);
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('a suggestion answers at once (a blank one is not offered); Enter sends the text, not Shift+Enter, a modified Enter, an IME\'s Enter, a repeat or a blank', () => {
    const respond = vi.fn();
    render(<QuestionRequest question="Which branch?" suggestions={['main', '  ', 'release/1.2']} onRespond={respond} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['main', 'release/1.2', 'Send', 'Skip']);
    fireEvent.click(screen.getByRole('button', { name: 'release/1.2' }));
    expect(respond).toHaveBeenLastCalledWith({ kind: 'answer', text: 'release/1.2' });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(respond).toHaveBeenCalledTimes(1);
    fireEvent.change(field(), { target: { value: 'feature/x' } });
    fireEvent.keyDown(field(), { key: 'Enter', shiftKey: true });
    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true });
    fireEvent.keyDown(field(), { key: 'Enter', keyCode: 229 });
    fireEvent.keyDown(field(), { key: 'Enter', repeat: true });
    fireEvent.keyUp(field(), { key: 'Enter' });
    fireEvent.keyDown(field(), { key: 'Enter', ctrlKey: true });
    fireEvent.keyUp(field(), { key: 'Enter' });
    fireEvent.keyDown(field(), { key: 'Enter', metaKey: true });
    fireEvent.keyUp(field(), { key: 'Enter' });
    /* composing (a Korean syllable open): Enter is the IME's even when the key event does not say so */
    fireEvent.compositionStart(field());
    fireEvent.keyDown(field(), { key: 'Enter' });
    fireEvent.keyUp(field(), { key: 'Enter' });
    expect(respond).toHaveBeenCalledTimes(1);
    fireEvent.compositionEnd(field());
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(respond).toHaveBeenLastCalledWith({ kind: 'answer', text: 'feature/x' });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(respond).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(respond).toHaveBeenLastCalledWith({ kind: 'skip' });
  });

  it('an Enter held after it sent does nothing more, whatever is then held with it', () => {
    const respond = vi.fn();
    render(<QuestionRequest question="Which branch?" onRespond={respond} />);
    fireEvent.change(field(), { target: { value: 'dev' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    const repeat = fireEvent.keyDown(field(), { key: 'Enter', repeat: true, shiftKey: true });
    expect(repeat).toBe(false);
    expect(respond).toHaveBeenCalledTimes(1);
  });

  it('a repeat of an Enter pressed elsewhere, or an IME\'s Enter reported as Process, sends nothing', () => {
    const respond = vi.fn();
    render(<QuestionRequest question="Which branch?" onRespond={respond} />);
    fireEvent.change(field(), { target: { value: 'dev' } });
    expect(fireEvent.keyDown(field(), { key: 'Enter', repeat: true })).toBe(false);
    fireEvent.keyUp(field(), { key: 'Enter' });
    fireEvent.keyDown(field(), { key: 'Process', code: 'Enter' });
    fireEvent.keyDown(field(), { key: 'Enter', code: 'Enter', repeat: true });
    fireEvent.keyUp(field(), { key: 'Enter', code: 'Enter' });
    expect(respond).not.toHaveBeenCalled();
  });

  it('a suggestion offered twice is one button; a reordered list keeps the pressed one, and its focus', () => {
    const respond = vi.fn();
    const view = (list: string[], pending?: boolean) => <QuestionRequest question="Which branch?" suggestions={list} onRespond={respond} pending={pending} />;
    const { rerender } = render(view(['main', 'dev', 'main']));
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['main', 'dev', 'Send', 'Skip']);
    const dev = screen.getByRole('button', { name: 'dev' });
    dev.focus(); fireEvent.click(dev);
    rerender(view(['dev', 'main'], true));
    expect(document.activeElement).toBe(dev);
    expect(dev.getAttribute('aria-busy')).toBe('true');
  });

  it('a Send put off by an IME is dropped when the question is answered or gone first', () => {
    vi.useFakeTimers();
    const respond = vi.fn();
    const { unmount } = render(<QuestionRequest question="Which branch?" onRespond={respond} />);
    fireEvent.compositionStart(field());
    fireEvent.change(field(), { target: { value: '메인' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    fireEvent.compositionEnd(field());
    unmount();
    act(() => { vi.runAllTimers(); });
    expect(respond).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('Send pressed while an IME composes sends once the text is committed', async () => {
    vi.useFakeTimers();
    const respond = vi.fn();
    render(<QuestionRequest question="Which branch?" onRespond={respond} />);
    fireEvent.compositionStart(field());
    fireEvent.change(field(), { target: { value: '메인' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(respond).not.toHaveBeenCalled();
    fireEvent.compositionEnd(field());
    act(() => { vi.runAllTimers(); });
    expect(respond).toHaveBeenCalledWith({ kind: 'answer', text: '메인' });
    vi.useRealTimers();
  });

  it('pending: the field is read-only and keeps its text, nothing sends; then the record', () => {
    const respond = vi.fn();
    const view = (p: { pending?: boolean; response?: QuestionResponse }) => <QuestionRequest question="Which branch?" suggestions={['main']} onRespond={respond} pending={p.pending} response={p.response} />;
    const { container, rerender } = render(view({}));
    fireEvent.change(field(), { target: { value: 'dev' } });
    field().focus();
    fireEvent.keyDown(field(), { key: 'Enter' });
    rerender(view({ pending: true }));
    expect(field().readOnly).toBe(true);
    expect(field().value).toBe('dev');
    expect(screen.getByRole('button', { name: /Send/ }).getAttribute('aria-busy')).toBe('true');
    fireEvent.keyDown(field(), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'main' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(respond).toHaveBeenCalledTimes(1);
    rerender(view({ response: { kind: 'answer', text: 'dev' } }));
    expect(container.textContent).toBe('Which branch?, →dev');
    expect(screen.getByRole('group', { name: 'Which branch? dev' })).toBe(container.firstElementChild);
    expect(document.activeElement).toBe(container.firstElementChild);
    rerender(view({ response: { kind: 'skip' } }));
    expect(container.textContent).toBe('Which branch?, →Skipped');
    expect(container.querySelector('.sg-statusdot')!.getAttribute('data-status')).toBe('skipped');
  });

  it('Korean words, and the app\'s own', () => {
    const { rerender } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><QuestionRequest question="어느 브랜치?" onRespond={noop} /></ThemeProvider>);
    expect(screen.getByRole('textbox', { name: '답변' })).toBeTruthy();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['보내기', '건너뛰기']);
    rerender(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><QuestionRequest question="어느 브랜치?" response={{ kind: 'skip' }} labels={{ skipped: '넘어감' }} /></ThemeProvider>);
    expect(document.body.textContent).toContain('어느 브랜치?, →넘어감');
  });
});
