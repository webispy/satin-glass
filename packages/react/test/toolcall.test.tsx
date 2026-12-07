/* ToolCall (#19): a row whose name is what it shows and whose description is its state, calls and time; a
   disclosure only with details, closed by default (also while running), never closed by finishing; the clock outside
   the name, empty on the server; times written short to be seen and in words to be heard; English and Korean. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { ToolCall, ThemeProvider, createTheme } from '../src';

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('ToolCall', () => {
  it('the call with nothing else set: a static row, its state heard after its name, no button, no time', () => {
    const { container } = render(<ToolCall name="read_file" status="done" />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('.sg-toolcall__line')!.textContent).toBe(' read_file, Done');
    expect(container.querySelector('.sg-toolcall__time')).toBeNull();
    expect(container.querySelector('.sg-statusdot')!.getAttribute('aria-hidden')).toBe('true');
  });
  it('with details: a button named by what it shows, described by its state, calls and time; closed, also while running', () => {
    const { container, rerender } = render(<ToolCall name="read_file" status="running" count={2} summary="src/app.ts" startedAt={1000} input={{ content: 'x' }} />);
    const b = screen.getByRole('button');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(b.textContent).toBe(' read_file ×2 src/app.ts');
    const desc = () => b.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent).join(' | ');
    expect(desc()).toBe('Running, 2 calls');
    /* the clock is outside the button, a timer that is not announced */
    const clock = container.querySelector('.sg-toolcall__time')!;
    expect(b.contains(clock)).toBe(false); expect(clock.getAttribute('role')).toBe('timer'); expect(clock.getAttribute('aria-live')).toBe('off');
    fireEvent.click(b);
    expect(b.getAttribute('aria-expanded')).toBe('true');
    /* finishing does not close what the reader opened; the time taken is shown short and described in words */
    rerender(<ToolCall name="read_file" status="failed" count={2} summary="src/app.ts" startedAt={1000} endedAt={2234} error="ENOENT" input={{ content: 'x' }} />);
    expect(b.getAttribute('aria-expanded')).toBe('true');
    /* inside the button now, hidden: the name stays what it was */
    const took = container.querySelector('.sg-toolcall__time')!;
    expect(took.textContent).toBe('1.2 sec'); expect(took.getAttribute('aria-hidden')).toBe('true'); expect(b.contains(took)).toBe(true);
    expect(b.textContent).toBe(' read_file ×2 src/app.ts1.2 sec');
    expect(desc()).toBe('Failed, 2 calls, 1.2 seconds | ENOENT');
  });
  it('times: whole milliseconds under a second, one decimal under ten, then whole units; none for a reversed span', () => {
    const t = (ms: number) => { cleanup(); return render(<ToolCall name="t" status="done" startedAt={0} endedAt={ms} />).container.querySelector('.sg-toolcall__time')?.textContent; };
    expect([t(380.9), t(999.6), t(1000), t(1299), t(9960), t(12_400), t(65_000)]).toEqual(['380 ms', '999 ms', '1 sec', '1.2 sec', '9.9 sec', '12 sec', '1 min 5 sec']);
    cleanup();
    expect(render(<ToolCall name="t" status="done" startedAt={5} endedAt={1} />).container.querySelector('.sg-toolcall__time')).toBeNull();
  });
  it('details: other details first, then Arguments and Result with their own times; the panel inert while closed', () => {
    const { container } = render(<ToolCall name="t" status="done" input={{ content: 'in', durationMs: 12 }} output={{ content: 'out' }}><p>meta</p></ToolCall>);
    const panel = container.querySelector('.sg-toolcall__panel')!;
    expect(panel.hasAttribute('inert')).toBe(true);
    expect([...container.querySelectorAll('.sg-toolcall__content > *')].map((e) => e.textContent)).toEqual(['meta', 'Arguments12 ms, 12 millisecondsin', 'Resultout']);
    expect(container.querySelector('.sg-toolcall__took')!.getAttribute('aria-hidden')).toBe('true');
    fireEvent.click(screen.getByRole('button'));
    expect(panel.hasAttribute('inert')).toBe(false);
  });
  it('the running clock counts from startedAt moved by clockOffset; empty on the server', () => {
    vi.useFakeTimers(); vi.setSystemTime(100_000);
    const html = renderToString(createElement(ToolCall, { name: 't', status: 'running', startedAt: 40_000 }));
    expect(html).toMatch(/<time class="sg-toolcall__time" role="timer" aria-live="off"><bdi dir="ltr"><\/bdi><\/time>/);
    const { container } = render(<ToolCall name="t" status="running" startedAt={40_000} clockOffset={5_000} />);
    expect(container.querySelector('.sg-toolcall__time')!.textContent).toBe('1:05');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(container.querySelector('.sg-toolcall__time')!.textContent).toBe('1:06');
  });
  it('in Korean: the built-in words and times; labels win', () => {
    const { container } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><ToolCall name="t" status="skipped" count={3} /></ThemeProvider>);
    expect(container.querySelector('.sg-toolcall__line')!.textContent).toBe(' t ×3, 실행 안 함, 3회 호출');
    cleanup();
    const k = render(<ToolCall locale="ko" name="t" status="done" startedAt={0} endedAt={380} output={{ content: 'o' }} labels={{ output: 'Output' }} />).container;
    expect(k.querySelector('.sg-toolcall__time')!.textContent).toBe('380ms');
    expect(k.querySelector('.sg-toolcall__heading')!.textContent).toBe('Output');
  });
  it('a count is a group only from 2 whole calls; an error shows only while failed; no timer without a start', () => {
    const { container, rerender } = render(<ToolCall name="t" status="failed" count={1.5} error="ENOENT" />);
    expect(container.querySelector('.sg-toolcall__count')).toBeNull();
    expect(container.querySelector('.sg-toolcall__error')!.textContent).toBe('ENOENT');
    rerender(<ToolCall name="t" status="running" count={2.9} error="ENOENT" input={{ content: 'x' }} />);
    expect(container.querySelector('.sg-toolcall__count')!.textContent).toBe('×2');
    expect(container.querySelector('.sg-toolcall__error')).toBeNull();
    expect(screen.getByRole('button').getAttribute('aria-describedby')!.split(' ')).toHaveLength(1);
    expect(container.querySelector('[role="timer"]')).toBeNull();
    rerender(<ToolCall name="t" status="running" startedAt={Number.NaN} />);
    expect(container.querySelector('[role="timer"]')).toBeNull();
  });
});
