/* Streaming and thinking states (#15): the caret's markup; what StreamStatus says and when (nothing at mount for
   history, once per answer and outcome, again for a new answer, never twice for a re-render, a Strict Mode replay or a
   change of words, nothing on the server); Thinking's header words in both languages, its clock (outside the
   button's name, empty on the server, ticking on the second from the timestamps and stopping), opening controlled
   and not, a status line without details (a row, or plain), and focus when the app closes it. The caret's zero advance, the motion and
   the layout are measured in the browser in tests/e2e/spec/stream.spec.mjs. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Activity, createElement, createRef, StrictMode, type ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { StreamingCaret, StreamStatus, Thinking, ThemeProvider, createTheme, type StreamState } from '../src';
import { inertValue } from '../src/inert';

const status = () => document.querySelector('[role=status]')!;
afterEach(() => { vi.useRealTimers(); });

describe('StreamingCaret', () => {
  it('an empty, hidden, unfocusable span with its class and ref', () => {
    const ref = createRef<HTMLSpanElement>();
    const { container } = render(<p>Hello<StreamingCaret ref={ref} className="x" style={{ color: 'red' }} /></p>);
    const c = container.querySelector('.sg-streaming-caret')!;
    expect(ref.current).toBe(c);
    expect([c.tagName, c.className, c.getAttribute('aria-hidden'), c.textContent, c.childNodes.length, c.hasAttribute('tabindex'), (c as HTMLElement).style.color])
      .toEqual(['SPAN', 'sg-streaming-caret x', 'true', '', 0, false, 'red']);
    /* not in the paragraph's text */
    expect(container.querySelector('p')!.textContent).toBe('Hello');
  });
});

describe('StreamStatus', () => {
  /* every message said, in order: each one is a new node in the region (read after each render; a
     MutationObserver would report only after the test has looked) */
  const watch = () => {
    const said: string[] = [];
    let last = status().firstChild;
    const look = () => { const n = status().firstChild; if (n && n !== last) said.push(n.textContent ?? ''); last = n; };
    return { said, look, stop: () => {} };
  };
  it('one polite, atomic, visually hidden status region, empty at mount when idle', () => {
    render(<StreamStatus />);
    const s = status();
    expect([s.getAttribute('aria-atomic'), s.className, s.textContent, document.querySelectorAll('[role=status]').length]).toEqual(['true', 'sg-visually-hidden', '', 1]);
  });
  it('history: an answer already finished, stopped or failed at mount is not said', () => {
    for (const state of ['done', 'stopped', 'error'] as StreamState[]) {
      const { unmount } = render(<StreamStatus state={state} answerId="a" />);
      expect(status().textContent).toBe('');
      unmount();
    }
  });
  it('an answer being written at mount is said once', () => {
    const { rerender } = render(<StreamStatus state="streaming" answerId={1} />);
    const w = watch();
    expect(status().textContent).toBe('Answering…');
    rerender(<StreamStatus state="streaming" answerId={1} />); w.look();
    rerender(<StreamStatus state="streaming" answerId={1} labels={{ answering: 'Writing…' }} />); w.look();
    expect([status().textContent, w.said]).toEqual(['Answering…', []]);
    w.stop();
  });
  it('each change is said once: writing, then ready, stopped or failed', () => {
    for (const [end, words] of [['done', 'Answer ready'], ['stopped', 'Answer stopped'], ['error', 'Could not finish the answer']] as const) {
      const { rerender, unmount } = render(<StreamStatus state="idle" />);
      const w = watch();
      rerender(<StreamStatus state="streaming" />); w.look();
      rerender(<StreamStatus state="streaming" />); w.look();
      rerender(<StreamStatus state={end} />); w.look();
      rerender(<StreamStatus state={end} />); w.look();
      expect(w.said).toEqual(['Answering…', words]);
      w.stop(); unmount();
    }
  });
  it('a new answer says the same words again, through idle or with a new answerId alone', () => {
    const { rerender } = render(<StreamStatus state="idle" answerId={1} />);
    const w = watch();
    rerender(<StreamStatus state="streaming" answerId={1} />); w.look();
    rerender(<StreamStatus state="done" answerId={1} />); w.look();
    /* straight on to the next answer, no idle between */
    rerender(<StreamStatus state="streaming" answerId={2} />); w.look();
    rerender(<StreamStatus state="done" answerId={2} />); w.look();
    /* idle clears the region; the next answer is said again */
    rerender(<StreamStatus state="idle" answerId={2} />); w.look();
    expect(status().textContent).toBe('');
    rerender(<StreamStatus state="streaming" answerId={2} />); w.look();
    rerender(<StreamStatus state="done" answerId={2} />); w.look();
    expect(w.said).toEqual(['Answering…', 'Answer ready', 'Answering…', 'Answer ready', 'Answering…', 'Answer ready']);
    w.stop();
  });
  it('the same state, a new answerId alone: a new node with the same words', () => {
    const { rerender } = render(<StreamStatus state="streaming" answerId={1} />);
    const first = status().firstChild;
    rerender(<StreamStatus state="streaming" answerId={2} />);
    const second = status().firstChild;
    expect([first?.textContent, second?.textContent, second !== first, second?.isConnected, first?.isConnected]).toEqual(['Answering…', 'Answering…', true, true, false]);
  });
  it('built-in words carry their language; the app’s own do not; a message keeps the language it was said in', () => {
    const { rerender } = render(<StreamStatus state="idle" locale="ko-KR" />);
    rerender(<StreamStatus state="streaming" locale="ko-KR" />);
    const said = status().firstElementChild!;
    expect([said.textContent, said.getAttribute('lang')]).toEqual(['답변을 작성하고 있습니다', 'ko-KR']);
    /* the locale changes, the message said stays as it was said */
    rerender(<StreamStatus state="streaming" locale="en-GB" />);
    expect([status().firstElementChild, said.getAttribute('lang'), said.textContent]).toEqual([said, 'ko-KR', '답변을 작성하고 있습니다']);
    rerender(<StreamStatus state="done" locale="en-GB" />);
    expect([status().textContent, status().firstElementChild!.getAttribute('lang')]).toEqual(['Answer ready', 'en-GB']);
    /* a locale without built-in words: English, marked as such */
    rerender(<StreamStatus state="streaming" answerId="b" locale="fr-FR" />);
    expect(status().firstElementChild!.getAttribute('lang')).toBe('en-US');
    rerender(<StreamStatus state="done" answerId="b" locale="fr-FR" labels={{ done: 'Réponse prête' }} />);
    expect([status().textContent, status().firstElementChild!.hasAttribute('lang')]).toEqual(['Réponse prête', false]);
  });
  it('an answer that ends before its start was said: only the end is said', () => {
    const { rerender } = render(<StreamStatus state="done" answerId={1} />);
    const w = watch();
    rerender(<StreamStatus state="done" answerId={2} />); w.look();
    rerender(<StreamStatus state="idle" answerId={2} />); w.look();
    rerender(<StreamStatus state="error" answerId={2} />); w.look();
    expect(w.said).toEqual(['Answer ready', 'Could not finish the answer']);
    w.stop();
  });
  it('an outcome is said once per attempt; writing again after it ended (continued) is a new attempt', () => {
    const { rerender } = render(<StreamStatus state="streaming" answerId="a" />);
    const w = watch();
    rerender(<StreamStatus state="done" answerId="a" />); w.look();
    rerender(<StreamStatus state="error" answerId="a" />); w.look();
    rerender(<StreamStatus state="done" answerId="a" />); w.look();
    rerender(<StreamStatus state="streaming" answerId="a" />); w.look();
    rerender(<StreamStatus state="stopped" answerId="a" />); w.look();
    expect(w.said).toEqual(['Answer ready', 'Could not finish the answer', 'Answering…', 'Answer stopped']);
    w.stop();
  });
  it('Strict Mode: the replayed effects say nothing again', async () => {
    /* every node added to the page from the start, mount included */
    const added: string[] = [];
    const mo = new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeName === 'SPAN') added.push(n.textContent ?? ''); });
    mo.observe(document.body, { childList: true, subtree: true });
    const { rerender } = render(<StrictMode><StreamStatus state="streaming" /></StrictMode>);
    await act(async () => {});
    mo.disconnect();
    expect([added, status().textContent]).toEqual([['Answering…'], 'Answering…']);
    const w = watch();
    rerender(<StrictMode><StreamStatus state="done" /></StrictMode>); w.look();
    rerender(<StrictMode><StreamStatus state="done" /></StrictMode>); w.look();
    expect(w.said).toEqual(['Answer ready']);
    w.stop();
  });
  it('a change of words says nothing; the next change uses them', () => {
    const { rerender } = render(<StreamStatus state="streaming" />);
    const w = watch();
    rerender(<StreamStatus state="streaming" labels={{ done: 'Reply ready' }} />); w.look();
    expect(w.said).toEqual([]);
    rerender(<StreamStatus state="done" labels={{ done: 'Reply ready' }} />); w.look();
    expect(w.said).toEqual(['Reply ready']);
    w.stop();
  });
  it('words: Korean from the theme, its own locale, then its own words', () => {
    const ko = createTheme({ locale: 'ko-KR' });
    const all = (el: (s: StreamState) => ReactElement) => {
      const { rerender, unmount } = render(el('idle'));
      const out = (['streaming', 'done', 'idle', 'streaming', 'stopped', 'idle', 'streaming', 'error'] as StreamState[]).map((s) => { rerender(el(s)); return status().textContent; }).filter(Boolean);
      unmount();
      return out;
    };
    expect(all((s) => <ThemeProvider theme={ko}><StreamStatus state={s} /></ThemeProvider>)).toEqual(['답변을 작성하고 있습니다', '답변을 완료했습니다', '답변을 작성하고 있습니다', '답변 작성을 중지했습니다', '답변을 작성하고 있습니다', '답변을 완료하지 못했습니다']);
    expect(all((s) => <ThemeProvider theme={ko}><StreamStatus state={s} locale="en-GB" /></ThemeProvider>)).toEqual(['Answering…', 'Answer ready', 'Answering…', 'Answer stopped', 'Answering…', 'Could not finish the answer']);
    expect(all((s) => <StreamStatus state={s} labels={{ answering: 'A', done: 'D', stopped: 'S', error: 'E' }} />)).toEqual(['A', 'D', 'A', 'S', 'A', 'E']);
  });
  it('server: empty, also while streaming; hydration says it once, after', async () => {
    const el = createElement(StreamStatus, { state: 'streaming', answerId: 'a' });
    const html = renderToString(el);
    expect(html).toBe('<div role="status" aria-atomic="true" class="sg-visually-hidden"></div>');
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect([errors, host.querySelector('[role=status]')!.textContent]).toEqual([[], 'Answering…']);
    await act(async () => root!.unmount());
    host.remove();
  });
});

describe('Thinking: the header', () => {
  const t0 = Date.UTC(2026, 10, 30, 9, 0, 0);
  it('the call with nothing set: a status line "Thinking complete", no button, no clock', () => {
    const { container } = render(<Thinking />);
    const root = container.firstElementChild!;
    expect([root.className, root.hasAttribute('data-open'), root.hasAttribute('data-active'), root.textContent]).toEqual(['sg-thinking', false, false, 'Thinking complete']);
    expect([screen.queryAllByRole('button'), container.querySelector('time'), container.querySelector('.sg-thinking__chevron')]).toEqual([[], null, null]);
  });
  it('done: how long it thought (whole seconds), the summary over it, "Thinking complete" without usable times', () => {
    const { rerender } = render(<Thinking startedAt={t0} endedAt={t0 + 12_900}>Details</Thinking>);
    const name = () => screen.getByRole('button').textContent;
    expect(name()).toBe('Thought for 12 seconds');
    rerender(<Thinking startedAt={t0} endedAt={t0 + 65_000}>Details</Thinking>);
    expect(name()).toBe('Thought for 1 minute 5 seconds');
    rerender(<Thinking startedAt={t0} endedAt={t0 + 3_600_000 + 1000}>Details</Thinking>);
    expect(name()).toBe('Thought for 1 hour 1 second');
    rerender(<Thinking startedAt={t0} endedAt={t0 + 400}>Details</Thinking>);
    expect(name()).toBe('Thought for 0 seconds');
    rerender(<Thinking startedAt={t0} endedAt={t0 + 12_000} summary="Checked the three plans">Details</Thinking>);
    expect(name()).toBe('Checked the three plans');
    for (const [s, e] of [[t0, undefined], [undefined, t0], [t0, t0 - 1], [NaN, t0], [t0, Infinity]]) {
      rerender(<Thinking startedAt={s} endedAt={e}>Details</Thinking>);
      expect(name()).toBe('Thinking complete');
    }
  });
  it('Korean from the theme, its own locale, then its own words', () => {
    const ko = createTheme({ locale: 'ko-KR' });
    const { container, rerender } = render(<ThemeProvider theme={ko}><Thinking startedAt={t0} endedAt={t0 + 65_000} /></ThemeProvider>);
    expect(container.textContent).toBe('1분 5초 동안 생각함');
    rerender(<ThemeProvider theme={ko}><Thinking startedAt={t0} endedAt={t0 + 12_000} /></ThemeProvider>);
    expect(container.textContent).toBe('12초 동안 생각함');
    rerender(<ThemeProvider theme={ko}><Thinking /></ThemeProvider>);
    expect(container.textContent).toBe('생각 완료');
    rerender(<ThemeProvider theme={ko}><Thinking active /></ThemeProvider>);
    expect(container.querySelector('.sg-thinking__title')!.textContent).toBe('생각 중…');
    rerender(<ThemeProvider theme={ko}><Thinking active locale="en-GB" /></ThemeProvider>);
    expect(container.querySelector('.sg-thinking__title')!.textContent).toBe('Thinking…');
    rerender(<Thinking active labels={{ thinking: 'Reasoning…' }} />);
    expect(container.querySelector('.sg-thinking__title')!.textContent).toBe('Reasoning…');
    rerender(<Thinking startedAt={t0} endedAt={t0 + 3000} labels={{ thoughtFor: (d) => `Reasoned for ${d}` }} />);
    expect(container.textContent).toBe('Reasoned for 3 seconds');
    rerender(<Thinking labels={{ complete: 'Reasoning done' }} />);
    expect(container.textContent).toBe('Reasoning done');
  });
});

describe('Thinking: the header’s language', () => {
  it('built-in words carry their language (English for a locale without its own words, the duration in it too); the app’s do not', () => {
    const { container, rerender } = render(<Thinking locale="ko-KR" startedAt={0} endedAt={65_000} />);
    const title = () => container.querySelector('.sg-thinking__title')!;
    expect([title().textContent, title().getAttribute('lang')]).toEqual(['1분 5초 동안 생각함', 'ko-KR']);
    rerender(<Thinking locale="fr-FR" startedAt={0} endedAt={65_000} />);
    expect([title().textContent, title().getAttribute('lang')]).toEqual(['Thought for 1 minute 5 seconds', 'en-US']);
    rerender(<Thinking locale="ko-KR" active />);
    expect(title().getAttribute('lang')).toBe('ko-KR');
    rerender(<Thinking locale="ko-KR" summary="요금제 비교" />);
    expect(title().hasAttribute('lang')).toBe(false);
    rerender(<Thinking locale="ko-KR" labels={{ complete: 'Done' }} />);
    expect(title().hasAttribute('lang')).toBe(false);
    rerender(<Thinking locale="ko-KR" startedAt={0} endedAt={3000} labels={{ thoughtFor: (d) => `Took ${d}` }} />);
    expect([title().textContent, title().hasAttribute('lang')]).toEqual(['Took 3초', false]);
  });
});

describe('Thinking: the clock', () => {
  it('beside the button, outside its name: a timer that is not announced, m:ss on the second, from startedAt', () => {
    vi.useFakeTimers();
    const start = Date.now() - 7_400;
    const { container, rerender } = render(<Thinking active startedAt={start}>Details</Thinking>);
    const btn = screen.getByRole('button');
    const clock = container.querySelector('time')!;
    expect([btn.textContent, btn.contains(clock), clock.getAttribute('role'), clock.getAttribute('aria-live'), clock.querySelector('bdi')!.getAttribute('dir'), clock.closest('[aria-live]:not(time)')]).toEqual(['Thinking…', false, 'timer', 'off', 'ltr', null]);
    expect([clock.textContent, clock.getAttribute('datetime')]).toEqual(['0:07', 'PT7S']);
    /* on the second: 7.4 s now, so 0:08 in 0.6 s */
    act(() => { vi.advanceTimersByTime(599); });
    expect(clock.textContent).toBe('0:07');
    act(() => { vi.advanceTimersByTime(1); });
    expect(clock.textContent).toBe('0:08');
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(clock.textContent).toBe('1:08');
    /* a background tab whose timers were held back: the next tick shows the time since startedAt, not a count */
    vi.setSystemTime(Date.now() + 600_000);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(clock.textContent).toBe('11:09');
    /* done: the clock goes, and no timer is left */
    rerender(<Thinking startedAt={start} endedAt={Date.now()}>Details</Thinking>);
    expect([container.querySelector('time'), vi.getTimerCount(), btn.textContent]).toEqual([null, 0, 'Thought for 11 minutes 9 seconds']);
  });
  it('one timer while active, none once unmounted; a start in the future counts from 0', () => {
    vi.useFakeTimers();
    const { container, unmount } = render(<Thinking active startedAt={Date.now() + 5_000} />);
    expect([container.querySelector('time')!.textContent, vi.getTimerCount()]).toEqual(['0:00', 1]);
    act(() => { vi.advanceTimersByTime(6_000); });
    expect([container.querySelector('time')!.textContent, vi.getTimerCount()]).toEqual(['0:01', 1]);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
  it('a start further away than setTimeout can wait: the wait is capped, not fired at once', () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(globalThis, 'setTimeout');
    const { container } = render(<Thinking active startedAt={Date.now() + 1e12} />);
    const waits = spy.mock.calls.map((c) => c[1] as number);
    expect([container.querySelector('time')!.textContent, Math.max(...waits) <= 2_147_483_647, vi.getTimerCount()]).toEqual(['0:00', true, 1]);
    act(() => { vi.advanceTimersByTime(10_000); });
    /* it did not run again and again */
    expect(spy.mock.calls.length).toBe(waits.length);
    spy.mockRestore();
  });
  it('active without startedAt: the clock’s room, empty, and no timer', () => {
    vi.useFakeTimers();
    const { container } = render(<Thinking active />);
    expect([container.querySelector('time')!.textContent, vi.getTimerCount()]).toEqual(['', 0]);
  });
  it('server: the clock’s room, empty, in the same markup hydration finds; then it ticks', async () => {
    const el = createElement(Thinking, { active: true, startedAt: Date.now() - 3_000, children: 'Details' });
    const html = renderToString(el);
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    expect([host.querySelector('time')!.textContent, host.querySelector('time')!.hasAttribute('datetime'), host.querySelector('button')!.getAttribute('aria-expanded')]).toEqual(['', false, 'false']);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect([errors, host.querySelector('time')!.textContent]).toEqual([[], '0:03']);
    await act(async () => root!.unmount());
    host.remove();
  });
  it('server: a finished one writes its duration, the same in hydration', async () => {
    const el = createElement(ThemeProvider, { theme: createTheme({ locale: 'ko-KR' }) }, createElement(Thinking, { startedAt: 0, endedAt: 75_000, children: 'x' }));
    const html = renderToString(el);
    expect(html).toContain('1분 15초 동안 생각함');
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    await act(async () => root!.unmount());
    host.remove();
  });
});

describe('Thinking: plain (#193)', () => {
  it('left out, or with details: the row, as before; without details: the plain line, the same markup', () => {
    const { container, rerender } = render(<Thinking active labels={{ thinking: 'Running write_file' }} />);
    const root = () => container.firstElementChild!;
    expect(root().className).toBe('sg-thinking');
    rerender(<Thinking plain active labels={{ thinking: 'Running write_file' }} />);
    expect([root().className, root().hasAttribute('data-active'), container.querySelector('.sg-thinking__title')!.textContent, screen.queryAllByRole('button')])
      .toEqual(['sg-thinking sg-thinking--plain', true, 'Running write_file', []]);
    /* the app's class stays */
    rerender(<Thinking plain className="x" />);
    expect([root().className, root().textContent]).toEqual(['sg-thinking sg-thinking--plain x', 'Thinking complete']);
    /* details arrive: the row and its button, the class gone; empty children are no details */
    rerender(<Thinking plain active>Reasoning</Thinking>);
    expect([root().className, screen.getByRole('button').textContent]).toEqual(['sg-thinking', 'Thinking…']);
    rerender(<Thinking plain active>{false}{null}</Thinking>);
    expect([root().className, screen.queryAllByRole('button')]).toEqual(['sg-thinking sg-thinking--plain', []]);
  });
  it('the step changes in place; the clock keeps counting from startedAt, a quiet timer; done says how long', () => {
    vi.useFakeTimers();
    const start = Date.now() - 12_000;
    const { container, rerender } = render(<Thinking plain active startedAt={start} labels={{ thinking: 'Waiting for the model' }} />);
    const clock = container.querySelector('time')!;
    expect([container.textContent, clock.getAttribute('role'), clock.getAttribute('aria-live'), container.querySelector('[role=status], [aria-live]:not(time)')])
      .toEqual(['Waiting for the model0:12', 'timer', 'off', null]);
    rerender(<Thinking plain active startedAt={start} labels={{ thinking: 'Running write_file' }} />);
    /* the same clock element, not a new one */
    expect([container.querySelector('time'), container.textContent]).toEqual([clock, 'Running write_file0:12']);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(clock.textContent).toBe('0:13');
    rerender(<Thinking plain startedAt={start} endedAt={Date.now()} labels={{ thoughtFor: (d) => `Worked for ${d}` }} />);
    expect([container.querySelector('time'), container.textContent, vi.getTimerCount()]).toEqual([null, 'Worked for 13 seconds', 0]);
  });
  it('server: the same markup hydration finds, the clock empty until then', async () => {
    vi.useFakeTimers();
    const el = createElement(Thinking, { plain: true, active: true, startedAt: Date.now() - 3_000, labels: { thinking: 'Running write_file' } });
    const html = renderToString(el);
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    expect([host.firstElementChild!.className, host.querySelector('time')!.textContent, host.querySelector('time')!.hasAttribute('datetime')]).toEqual(['sg-thinking sg-thinking--plain', '', false]);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect([errors, host.querySelector('time')!.textContent]).toEqual([[], '0:03']);
    await act(async () => root!.unmount());
    host.remove();
  });
});

describe('Thinking: opening', () => {
  it('closed by default, also while thinking: the button controls the inert panel; pressing opens and closes', () => {
    const onOpenChange = vi.fn();
    const { container } = render(<Thinking active startedAt={Date.now()} onOpenChange={onOpenChange}><p>Step one</p></Thinking>);
    const root = container.firstElementChild!, btn = screen.getByRole('button', { name: 'Thinking…' });
    const panel = document.getElementById(btn.getAttribute('aria-controls')!)!;
    expect([btn.getAttribute('type'), btn.getAttribute('aria-expanded'), panel.className, panel.hasAttribute('inert'), root.hasAttribute('data-open'), panel.textContent]).toEqual(['button', 'false', 'sg-thinking__panel', true, false, 'Step one']);
    expect(btn.querySelector('.sg-thinking__chevron')).toBeTruthy();
    fireEvent.click(btn);
    expect([btn.getAttribute('aria-expanded'), panel.hasAttribute('inert'), root.hasAttribute('data-open'), onOpenChange.mock.calls]).toEqual(['true', false, true, [[true]]]);
    fireEvent.click(btn);
    expect([btn.getAttribute('aria-expanded'), panel.hasAttribute('inert'), onOpenChange.mock.calls]).toEqual(['false', true, [[true], [false]]]);
  });
  it('defaultOpen starts it open; finishing changes the header in place and keeps the panel the reader opened', () => {
    const start = Date.now() - 4_000;
    const { rerender } = render(<Thinking active startedAt={start}>Step one</Thinking>);
    const btn = screen.getByRole('button');
    fireEvent.click(btn);
    rerender(<Thinking startedAt={start} endedAt={start + 4_000}>Step one</Thinking>);
    expect([screen.getByRole('button'), btn.textContent, btn.getAttribute('aria-expanded')]).toEqual([btn, 'Thought for 4 seconds', 'true']);
    rerender(<Thinking key="b" defaultOpen>Step one</Thinking>);
    expect(screen.getByRole('button').getAttribute('aria-expanded')).toBe('true');
  });
  it('controlled: the button asks, the prop decides', () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(<Thinking open={false} onOpenChange={onOpenChange}>Step one</Thinking>);
    const btn = screen.getByRole('button');
    fireEvent.click(btn);
    expect([onOpenChange.mock.calls, btn.getAttribute('aria-expanded')]).toEqual([[[true]], 'false']);
    rerender(<Thinking open onOpenChange={onOpenChange}>Step one</Thinking>);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
  });
  it('inert as React 18 and 19 write it: an empty string for 18 (which drops a boolean), true for 19', () => {
    expect([inertValue('18.2.0'), inertValue('18.3.1'), inertValue('19.0.0'), inertValue('19.3.1')]).toEqual(['', '', true, true]);
    /* in the markup, server and client: the attribute present */
    expect(renderToString(createElement(Thinking, null, 'x'))).toMatch(/class="sg-thinking__panel" inert=""/);
    render(<Thinking>x</Thinking>);
    expect(document.querySelector('.sg-thinking__panel')!.getAttribute('inert')).toBe('');
  });
  it('closed by the app while the focus is in the details: the focus goes to the button, before the panel turns inert', () => {
    const { rerender } = render(<Thinking open><a href="#x">Source</a></Thinking>);
    const link = screen.getByRole('link'), btn = screen.getByRole('button'), panel = document.querySelector('.sg-thinking__panel')!;
    link.focus();
    let inertAtFocus: boolean | null = null;
    btn.addEventListener('focus', () => { inertAtFocus = panel.hasAttribute('inert'); });
    rerender(<Thinking open={false}><a href="#x">Source</a></Thinking>);
    expect([document.activeElement, inertAtFocus, panel.hasAttribute('inert')]).toEqual([btn, false, true]);
  });
  it('the same with the focus inside a shadow root or a frame in the details', () => {
    const { rerender } = render(<Thinking open><div data-testid="host" /></Thinking>);
    const host = screen.getByTestId('host'), inner = document.createElement('button');
    host.attachShadow({ mode: 'open' }).append(inner);
    inner.focus();
    expect(document.activeElement).toBe(host);
    rerender(<Thinking open={false}><div data-testid="host" /></Thinking>);
    expect(document.activeElement).toBe(screen.getByRole('button'));

    const frame = document.createElement('iframe');
    const r2 = render(<Thinking open><div data-testid="slot" /></Thinking>);
    r2.getByTestId('slot').append(frame);
    const field = frame.contentDocument!.createElement('input');
    frame.contentDocument!.body.append(field);
    frame.focus(); field.focus();
    expect(document.activeElement).toBe(frame);
    r2.rerender(<Thinking open={false}><div data-testid="slot" /></Thinking>);
    expect(document.activeElement).toBe(r2.getAllByRole('button').at(-1));
    rerender(<></>);
  });
  it('without details: a status line, open or not', () => {
    const { container } = render(<Thinking active startedAt={Date.now()} open>{null}{false}</Thinking>);
    expect([screen.queryAllByRole('button'), container.querySelector('.sg-thinking__panel'), container.firstElementChild!.hasAttribute('data-open'), container.querySelector('time') !== null]).toEqual([[], null, false, true]);
  });
  it('its ref, class and other attributes on the root', () => {
    const ref = createRef<HTMLDivElement>();
    const { container } = render(<Thinking ref={ref} className="x" data-testid="t" aria-label="Reasoning">Step</Thinking>);
    expect([ref.current, ref.current!.className, ref.current!.getAttribute('aria-label')]).toEqual([container.firstElementChild, 'sg-thinking x', 'Reasoning']);
  });
});

describe('Thinking: the motion, interrupted', () => {
  const frames = (n: number) => { for (let i = 0; i < n; i++) act(() => { vi.advanceTimersByTime(16); }); };
  const owned = (root: ParentNode) => {
    const panel = root.querySelector<HTMLElement>('.sg-thinking__panel')!, con = root.querySelector<HTMLElement>('.sg-thinking__content')!, chev = root.querySelector<HTMLElement>('.sg-thinking__chevron')!;
    return [panel.style.height, con.style.transform, chev.style.transform].join('|');
  };
  it('hidden by Activity mid-way: the styles go back to the sheet, and shown again it rests open', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
    const ui = (mode: 'visible' | 'hidden', open: boolean) => <Activity mode={mode}><Thinking open={open}>Step one</Thinking></Activity>;
    const { container, rerender } = render(ui('visible', false));
    rerender(ui('visible', true));
    frames(3);
    expect(owned(container)).not.toBe('||');
    rerender(ui('hidden', true));
    expect(owned(container)).toBe('||');
    rerender(ui('visible', true));
    frames(3);
    expect([owned(container), container.querySelector('.sg-thinking')!.hasAttribute('data-open')]).toEqual(['||', true]);
    /* and it still moves when pressed */
    rerender(ui('visible', false));
    frames(2);
    expect(owned(container)).not.toBe('||');
  });
  it('motion reduced while it runs: it lands at once', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] });
    const { container, rerender } = render(<div><Thinking open={false}>Step one</Thinking></div>);
    rerender(<div><Thinking open>Step one</Thinking></div>);
    frames(2);
    expect(owned(container)).not.toBe('||');
    container.firstElementChild!.setAttribute('data-sg-reduce-motion', 'true');
    frames(1);
    expect(owned(container)).toBe('||');
  });
});
