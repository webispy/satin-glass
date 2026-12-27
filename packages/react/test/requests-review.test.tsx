/* A press answers only what it began on, a Send put off by an IME runs once, and the focus a card gives its record is the
   one it lost (#733 R-331, R-340, R-368); the clocks of a private-use locale (R-382). */
import { act, cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { startTransition, Suspense, useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApprovalRequest, QuestionRequest, TaskItem, TaskList, Thinking, ToolCall } from '../src';

afterEach(cleanup);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
/* a press by hand, let go: a browser clicks a button at the Space's release unless the release is prevented */
const down = (el: Element) => fireEvent.pointerDown(el, { button: 0, isPrimary: true, pointerId: 1 });
const letGo = (el: Element) => { fireEvent.pointerUp(el, { button: 0, isPrimary: true, pointerId: 1 }); fireEvent.click(el, { detail: 1 }); };
const spaceUp = (el: Element) => { const e = createEvent.keyUp(el, { key: ' ' }); fireEvent(el, e); if (!e.defaultPrevented) fireEvent.click(el, { detail: 0 }); };
const HANDS = [['Space', (el: Element) => fireEvent.keyDown(el, { key: ' ' }), spaceUp], ['the pointer', down, letGo]] as const;

describe.each(HANDS)('a press by %s', (_, press, release) => {
  const card = (scope: string, on: () => void, p = {}) => <ApprovalRequest title="Files" alwaysScope={scope} onDecide={on} {...p} />;
  it('grants the scope it began on', () => {
    const on = vi.fn(), view = render(card('Read this folder', on));
    press(button(/^Always/)); release(button(/^Always/));
    expect(on.mock.calls).toEqual([['always']]);
    view.unmount();
  });
  it('grants no other scope, and the next press does', () => {
    const on = vi.fn(), view = render(card('Read this folder', on));
    press(button(/^Always/));
    view.rerender(card('Write to every folder', on));
    release(button(/^Always/));
    expect(on).not.toHaveBeenCalled();
    press(button(/^Always/)); release(button(/^Always/));
    expect(on.mock.calls).toEqual([['always']]);
  });
  it.each([['title', { title: 'Other files' }], ['description', { description: 'More' }]])('allows nothing under another %s', (_n, p) => {
    const on = vi.fn(), view = render(card('a', on));
    press(button(/once/)); view.rerender(card('a', on, p)); release(button(/once/));
    expect(on).not.toHaveBeenCalled();
  });
  it('allows no other command', () => {
    const on = vi.fn(), ui = (cmd: string) => <ApprovalRequest title="Run" onDecide={on}><code>{cmd}</code></ApprovalRequest>, view = render(ui('ls'));
    press(button(/once/)); view.rerender(ui('rm -r x')); release(button(/once/));
    expect(on).not.toHaveBeenCalled();
  });
  it('allows no command that came as it was held, nor another scope of the same words', () => {
    const on = vi.fn(), ui = (p = {}) => <ApprovalRequest title="Run" alwaysScope="a" labels={{ always: () => 'Always' }} onDecide={on} {...p} />, view = render(ui());
    press(button(/once/)); view.rerender(ui({ children: <code>rm</code> })); release(button(/once/));
    press(button(/once/)); view.rerender(ui()); release(button(/once/));
    press(button('Always')); view.rerender(ui({ alwaysScope: 'b' })); release(button('Always'));
    expect(on).not.toHaveBeenCalled();
  });
  it('allows no other of two commands shown in turn, a clock beside them', () => {
    const on = vi.fn(), ui = (b: boolean) => <ApprovalRequest title="Run" onDecide={on}><time role="timer">0:01</time><p hidden={b}>ls</p><p hidden={!b}>rm</p></ApprovalRequest>, view = render(ui(false));
    press(button(/once/)); view.rerender(ui(true)); release(button(/once/));
    expect(on).not.toHaveBeenCalled();
  });
  it('nor of two rows whose visibility changes places', () => {
    const on = vi.fn(), row = (cmd: string, on: boolean) => <p style={{ visibility: on ? 'visible' : 'hidden' }}><time role="timer">0:01</time>{cmd}</p>;
    const ui = (b: boolean) => <ApprovalRequest title="Run" onDecide={on}>{row('ls', !b)}{row('rm', b)}</ApprovalRequest>, view = render(ui(false));
    press(button(/once/)); view.rerender(ui(true)); release(button(/once/));
    expect(on).not.toHaveBeenCalled();
  });
  it('takes the same command drawn in other elements (highlighted)', () => {
    const on = vi.fn(), ui = (c: ReactNode) => <ApprovalRequest title="Run" onDecide={on}><code>{c}</code></ApprovalRequest>, view = render(ui('git push'));
    press(button(/once/)); view.rerender(ui(<><b>git</b> push</>)); release(button(/once/));
    expect(on).toHaveBeenCalledTimes(1);
  });
  it('allows no command that changed there and back by itself, but for a clock', async () => {
    const on = vi.fn();
    let set: (s: string) => void = () => {}, tick: (n: number) => void = () => {};
    const Own = () => { const [s, f] = useState('ls'), [n, g] = useState(0); set = f; tick = g; return <><code>{s} 0</code><time role="timer">{n}</time></>; };
    render(<ApprovalRequest title="Run" onDecide={on}><Own /></ApprovalRequest>);
    press(button(/once/)); await act(async () => set('rm')); await act(async () => set('ls')); release(button(/once/));
    expect(on).not.toHaveBeenCalled();
    press(button(/once/)); act(() => tick(1)); release(button(/once/));
    expect(on).toHaveBeenCalledTimes(1);
  });
  it('held while a decision is sent and fails does not send it again', () => {
    const on = vi.fn(), view = render(card('a', on));
    press(button(/once/)); view.rerender(card('a', on, { pending: true })); view.rerender(card('a', on)); release(button(/once/));
    expect(on).not.toHaveBeenCalled();
  });
  it('made while the decision was being sent does not send it again as that ends', () => {
    const on = vi.fn(), view = render(card('a', on, { pending: true }));
    press(button(/once/)); view.rerender(card('a', on, { error: 'No network' })); release(button(/once/));
    expect(on).not.toHaveBeenCalled();
  });
  it('does not answer another question', () => {
    const on = vi.fn(), ui = (q: string) => <QuestionRequest question={q} suggestions={['Yes']} onRespond={on} />, view = render(ui('Keep it?'));
    press(button('Yes')); view.rerender(ui('Delete it?')); release(button('Yes'));
    press(button('Skip')); view.rerender(ui('Keep it?')); release(button('Skip'));
    expect(on).not.toHaveBeenCalled();
    press(button('Yes')); release(button('Yes'));
    expect(on.mock.calls).toEqual([[{ kind: 'answer', text: 'Yes' }]]);
  });
});

describe('a press by key', () => {
  it('Enter answers once however long it is held', () => {
    const on = vi.fn(); render(<ApprovalRequest title="Files" onDecide={on} />);
    const b = button(/once/);
    fireEvent.keyDown(b, { key: 'Enter' }); fireEvent.click(b, { detail: 0 });
    expect(fireEvent.keyDown(b, { key: 'Enter', repeat: true })).toBe(false);
    expect(on).toHaveBeenCalledTimes(1);
  });
  it('the Space held through an Enter is still judged by what it began on', () => {
    const on = vi.fn(), ui = (title: string) => <ApprovalRequest title={title} onDecide={on} />, view = render(ui('a')), b = button(/once/);
    fireEvent.keyDown(b, { key: ' ' }); fireEvent.keyDown(b, { key: 'Enter' }); fireEvent.click(b, { detail: 0 }); fireEvent.keyUp(b, { key: 'Enter' });
    expect(on).toHaveBeenCalledTimes(1);
    view.rerender(ui('b')); spaceUp(b);
    expect(on).toHaveBeenCalledTimes(1);
  });
  it('the Space pressed during a held Enter has its own beginning', async () => {
    const on = vi.fn(), ui = (title: string) => <ApprovalRequest title={title} onDecide={on} />, view = render(ui('a')), b = button(/once/);
    fireEvent.keyDown(b, { key: 'Enter' }); fireEvent.click(b, { detail: 0 });
    fireEvent.keyDown(b, { key: ' ' }); fireEvent.keyUp(b, { key: 'Enter' });
    await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    view.rerender(ui('b')); spaceUp(b);
    expect(on).toHaveBeenCalledTimes(1);
  });
  it('a scope the app changes as the Space is released is not granted', () => {
    const on = vi.fn();
    const App = () => { const [s, set] = useState('a'); return <ApprovalRequest title="Files" alwaysScope={s} onDecide={on} onKeyUp={() => set('b')} />; };
    render(<App />);
    fireEvent.keyDown(button(/^Always/), { key: ' ' }); spaceUp(button(/^Always/));
    expect(on).not.toHaveBeenCalled();
  });
});

describe('a Send put off by an IME', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const start = (q = 'Which?') => {
    const on = vi.fn(), ui = (question: string, p = {}) => <QuestionRequest question={question} suggestions={['Yes']} onRespond={on} {...p} />, view = render(ui(q));
    const field = screen.getByRole('textbox');
    fireEvent.compositionStart(field); fireEvent.change(field, { target: { value: '가' } });
    fireEvent.click(button('Send'));
    expect(on).not.toHaveBeenCalled();
    fireEvent.compositionEnd(field);
    return { on, field, view, ui };
  };
  const tick = () => act(() => { vi.runAllTimers(); });
  it('sends once', () => { const { on } = start(); tick(); expect(on.mock.calls).toEqual([[{ kind: 'answer', text: '가' }]]); });
  it('sends once though it is pressed again before it goes', () => {
    const { on } = start(); fireEvent.click(button('Send')); tick(); expect(on).toHaveBeenCalledTimes(1);
  });
  it('gives way to another answer', () => {
    const { on } = start(); fireEvent.click(button('Yes')); tick(); expect(on.mock.calls).toEqual([[{ kind: 'answer', text: 'Yes' }]]);
  });
  it('is dropped by a new composition', () => {
    const { on, field } = start(); fireEvent.compositionStart(field); tick(); fireEvent.compositionEnd(field); tick(); expect(on).not.toHaveBeenCalled();
  });
  it('is not put off while an answer is being sent', () => {
    const on = vi.fn(), ui = (pending: boolean) => <QuestionRequest question="Which?" pending={pending} onRespond={on} />, view = render(ui(false)), field = screen.getByRole('textbox');
    fireEvent.compositionStart(field); fireEvent.change(field, { target: { value: '가' } });
    view.rerender(ui(true)); fireEvent.click(button('Send')); view.rerender(ui(false));
    fireEvent.compositionEnd(field); tick(); expect(on).not.toHaveBeenCalled();
  });
  it('is dropped once another answer is being sent', () => {
    const on = vi.fn(), ui = (pending: boolean) => <QuestionRequest question="Which?" pending={pending} onRespond={on} />, view = render(ui(false)), field = screen.getByRole('textbox');
    fireEvent.compositionStart(field); fireEvent.change(field, { target: { value: '가' } }); fireEvent.click(button('Send'));
    view.rerender(ui(true)); view.rerender(ui(false));
    fireEvent.compositionEnd(field); tick(); expect(on).not.toHaveBeenCalled();
  });
  it('is dropped with its question', () => {
    const { on, view, ui } = start(); view.rerender(ui('Another?')); tick(); expect(on).not.toHaveBeenCalled();
  });
  it('is dropped when the question is answered', () => {
    const { on, view, ui } = start(); view.rerender(ui('Which?', { response: { kind: 'skip' } })); view.rerender(ui('Which?')); tick(); expect(on).not.toHaveBeenCalled();
  });
});

describe('the focus as a card becomes its record', () => {
  it('stays where the reader took it while the record was not ready', async () => {
    let open = () => {}, ready = false;
    const gate = new Promise<void>((r) => { open = () => { ready = true; r(); }; });
    const Late = ({ on }: { on: boolean }) => { if (on && !ready) throw gate; return null; };
    let decide = () => {};
    const App = () => {
      const [d, set] = useState<'once'>(); decide = () => startTransition(() => set('once'));
      return <><input aria-label="elsewhere" /><Suspense fallback={null}><ApprovalRequest title="Push" decision={d as 'once'} onDecide={() => {}} /><Late on={!!d} /></Suspense></>;
    };
    render(<App />);
    act(() => button(/once/).focus());
    await act(async () => { decide(); });
    act(() => screen.getByLabelText('elsewhere').focus());
    await act(async () => { open(); await gate; });
    expect(screen.queryByRole('button')).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('elsewhere'));
  });
  it('goes to the record when it was in the card', () => {
    const view = render(<ApprovalRequest title="Push" onDecide={() => {}} />);
    act(() => button(/once/).focus());
    view.rerender(<ApprovalRequest title="Push" decision="once" />);
    expect(document.activeElement).toBe(document.querySelector('.sg-request--record'));
  });
});

describe('a private-use locale', () => {
  const all = (loc: string) => (
    <>
      <ToolCall name="run" status="running" startedAt={0} locale={loc} labels={{ status: { running: 'Going' } } as never} />
      <ToolCall name="run" status="done" startedAt={0} endedAt={65_000} locale={loc} labels={{ status: { done: 'Finished' } } as never} />
      <Thinking active startedAt={0} locale={loc}>x</Thinking>
      <TaskList aria-label="t" locale={loc}><TaskItem title="a" status="running" startedAt={0} /></TaskList>
      <ApprovalRequest title="Push" askedAt={0} locale={loc} onDecide={() => {}} />
      <QuestionRequest question="Which?" askedAt={0} locale={loc} onRespond={() => {}} />
    </>
  );
  it('a tag with an underscore is read as the words read it', () => {
    const { container } = render(<ToolCall name="run" status="done" startedAt={0} endedAt={65_000} locale="ko_KR" />);
    expect(container.textContent).toContain('1분 5초');
    expect(container.querySelector('[lang="ko_KR"]')).toBeNull();
  });
  it.each(['x-company', 'not a locale'])('%s: English words and numbers, on the server too', (loc) => {
    expect(renderToString(all(loc))).toContain('Allow once');
    render(all(loc));
    expect(screen.getAllByRole('timer')[0].textContent).toMatch(/^\d+:\d\d$/);
  });
});
