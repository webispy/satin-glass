/* ToolCall (#19): a row whose name is what it shows and whose description is its state, calls and time; a
   disclosure only with details, closed by default (also while running), never closed by finishing; the clock outside
   the name, empty on the server; times written short to be seen and in words to be heard; English and Korean. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { ToolCall, ThemeProvider, createTheme, summarizeToolCallStatuses, Tag } from '../src';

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
  it('a title and an icon: the title first, then the name; the icon hidden; a blank title is none; no title attribute on the root', () => {
    const { container, rerender } = render(<ToolCall name="list_files" title="List folder" icon={<svg data-i="" />} status="done" summary="src" />);
    const line = container.querySelector('.sg-toolcall__line')!;
    /* read as one word: the name's hidden copy (its least width) is out of the text a screen reader is given */
    const said = (e: Element) => { const c = e.cloneNode(true) as Element; c.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove()); return c.textContent; };
    expect(said(line)).toBe(' List folder list_files src, Done');
    expect(container.querySelector('.sg-toolcall')!.hasAttribute('title')).toBe(false);
    expect(container.querySelector('.sg-toolcall')!.getAttribute('data-titled')).toBe('true');
    const icon = container.querySelector('.sg-toolcall__icon')!;
    expect(icon.getAttribute('aria-hidden')).toBe('true'); expect(icon.querySelector('[data-i]')).toBeTruthy();
    /* with details, the button's name is the title, the name and the summary, as shown */
    rerender(<ToolCall name="list_files" title="List folder" icon={<svg />} status="running" summary="src" startedAt={0} input={{ content: 'x' }} />);
    expect(screen.getByRole('button', { name: 'List folder list_files src' })).toBeTruthy();
    /* a blank title and a false icon: as with neither */
    rerender(<ToolCall name="list_files" title="  " icon={false} status="done" />);
    expect(container.querySelector('.sg-toolcall__label')).toBeNull(); expect(container.querySelector('.sg-toolcall__icon')).toBeNull();
    expect(container.querySelector('.sg-toolcall')!.hasAttribute('data-titled')).toBe(false);
    expect(container.querySelector('.sg-toolcall__line')!.textContent).toBe(' list_files, Done');
  });
  it('a running call that becomes stopped or unknown keeps its name, focus and open state; the timer goes, the time taken shows', () => {
    for (const [status, said] of [['stopped', 'Stopped, 3.2 seconds'], ['unknown', 'State unknown, 3.2 seconds']] as const) {
      const { container, rerender } = render(<ToolCall name="read_file" title="Read file" status="running" summary="a.log" startedAt={1000} error="old" input={{ content: 'x' }} />);
      const b = screen.getByRole('button', { name: 'Read file read_file a.log' }); b.focus(); fireEvent.click(b);
      expect(container.querySelector('[role="timer"]')).toBeTruthy();
      rerender(<ToolCall name="read_file" title="Read file" status={status} summary="a.log" startedAt={1000} endedAt={4200} error="old" input={{ content: 'x' }} />);
      const after = screen.getByRole('button', { name: 'Read file read_file a.log', description: said });
      expect(after).toBe(b); expect(document.activeElement).toBe(b); expect(b.getAttribute('aria-expanded')).toBe('true');
      expect(container.querySelector('[role="timer"]')).toBeNull();
      expect(container.querySelector('.sg-toolcall__time')!.textContent).toBe('3.2 sec');
      expect(container.querySelector('.sg-toolcall__error')).toBeNull();
      cleanup();
    }
  });
  it('stopped and unknown: no time without both ends, or for reversed ones; 0 ms for equal ones; Korean words; labels win', () => {
    const time = (el: React.ReactElement) => { cleanup(); return render(el).container.querySelector('.sg-toolcall__time')?.textContent ?? null; };
    expect([time(<ToolCall name="t" status="unknown" startedAt={5} />), time(<ToolCall name="t" status="stopped" startedAt={5} endedAt={1} />),
      time(<ToolCall name="t" status="unknown" startedAt={5} endedAt={5} />), time(<ToolCall name="t" status="stopped" startedAt={Number.NaN} endedAt={5} />)]).toEqual([null, null, '0 ms', null]);
    cleanup();
    const k = render(<ToolCall locale="ko" name="t" status="stopped" />).container;
    expect(k.querySelector('.sg-toolcall__line')!.textContent).toBe(' t, 중지됨');
    cleanup();
    const o = render(<ToolCall locale="ko" name="t" status="unknown" labels={{ status: { unknown: '기록 없음' } }} />).container;
    expect(o.querySelector('.sg-toolcall__line')!.textContent).toBe(' t, 기록 없음');
  });
  it('a server and a browser that cut the least-width copy differently (one without Intl.Segmenter) hydrate without a warning (#429)', async () => {
    const { hydrateRoot } = await import('react-dom/client');
    const own = Object.getOwnPropertyDescriptor(Intl, 'Segmenter')!, name = 'e\u0301e\u0301e\u0301e\u0301x';
    const withSeg = (has: boolean) => { if (has) Object.defineProperty(Intl, 'Segmenter', own); else delete (Intl as { Segmenter?: unknown }).Segmenter; };
    const el = createElement(ToolCall, { name, title: 'T', status: 'done' });
    /* 'éééé…' with Intl.Segmenter, 'éé…' by code points */
    const cut = (has: boolean) => has ? 'e\u0301e\u0301e\u0301e\u0301…' : 'e\u0301e\u0301…';
    for (const server of [true, false]) {
      const box = document.createElement('div'); document.body.append(box);
      const recovered = vi.fn();
      let root: { unmount(): void } | undefined, errors: { mockRestore(): void } | undefined;
      try {
        withSeg(server); box.innerHTML = renderToString(el);
        const copy = box.querySelector('.sg-toolcall__name-least')!;
        expect(copy.textContent).toBe(cut(server));
        withSeg(!server);
        expect(render(el).container.querySelector('.sg-toolcall__name-least')!.textContent).toBe(cut(!server)); cleanup();
        /* watched from hydration on (React 18 also warns, server-side, of the layout effects) */
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {}); errors = spy;
        root = await act(async () => hydrateRoot(box, el, { onRecoverableError: recovered }));
        expect(spy).not.toHaveBeenCalled(); expect(recovered).not.toHaveBeenCalled();
        /* the same element, with either cut (React 19 keeps the server's, React 18 puts the browser's in place) */
        expect(box.querySelector('.sg-toolcall__name-least')).toBe(copy);
        expect([cut(server), cut(!server)]).toContain(copy.textContent);
      } finally {
        withSeg(true); errors?.mockRestore();
        if (root) act(() => root!.unmount());
        box.remove();
      }
    }
    expect(Object.getOwnPropertyDescriptor(Intl, 'Segmenter')).toEqual(own);
  });
  it('after a title, the name is one piece of text, with a hidden copy of its first four characters as its least width', () => {
    const { container, rerender } = render(<ToolCall name="search_repository" title="Search" status="done" />);
    expect([...container.querySelectorAll('.sg-toolcall__name > span')].map((e) => [e.className, e.textContent, e.getAttribute('aria-hidden')])).toEqual([['sg-toolcall__name-text', 'search_repository', null], ['sg-toolcall__name-least', 'sear…', 'true']]);
    rerender(<ToolCall name="ls" title="List" status="done" />);
    expect(container.querySelector('.sg-toolcall__name-least')!.textContent).toBe('ls');
    /* four characters as seen: an accent and its letter count as one */
    rerender(<ToolCall name={'e\u0301e\u0301e\u0301e\u0301x'} title="Accents" status="done" />);
    expect(container.querySelector('.sg-toolcall__name-least')!.textContent).toBe('e\u0301e\u0301e\u0301e\u0301…');
    /* without a title, the name is plain text, as before */
    rerender(<ToolCall name="search_repository" status="done" />);
    expect(container.querySelector('.sg-toolcall__name')!.children).toHaveLength(0);
  });
  it('the server and the browser agree on the new states and the titled row', async () => {
    const el = createElement(ToolCall, { name: 'read_file', title: 'Read file', icon: createElement('svg'), status: 'stopped', startedAt: 0, endedAt: 3200, input: { content: 'x' } });
    const html = renderToString(el);
    const box = document.createElement('div'); box.innerHTML = html; document.body.append(box);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { hydrateRoot } = await import('react-dom/client');
    const root = await act(async () => hydrateRoot(box, el));
    expect(errors).not.toHaveBeenCalled(); errors.mockRestore();
    expect(box.querySelector('.sg-toolcall__time')!.textContent).toBe('3.2 sec');
    act(() => root.unmount()); box.remove();
  });
  it('trailing (#414): after the title, name and ×n, before the summary; described, not named, in a button; read in place in a row of text', () => {
    const { container, rerender } = render(<ToolCall name="handoff" title="Hand off" status="done" count={2} summary="to research" trailing={<Tag>Set by code</Tag>} input={{ content: 'x' }} />);
    const b = screen.getByRole('button', { name: 'Hand off handoff ×2 to research', description: 'Done, 2 calls Set by code' });
    const kids = [...container.querySelector('.sg-toolcall__text')!.children].map((e) => e.className.split(' ')[0]);
    expect(kids).toEqual(['sg-toolcall__label', 'sg-toolcall__name', 'sg-toolcall__count', 'sg-toolcall__trailing']);
    /* the summary is beside them, so that it alone goes to a second line */
    expect(container.querySelector('.sg-toolcall__text')!.nextElementSibling!.className).toBe('sg-toolcall__summary');
    const desc = b.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent).join(' | ');
    expect(desc).toBe('Done, 2 calls | Set by code');
    /* without details, the row is text: the badge is read where it stands, not hidden */
    rerender(<ToolCall name="handoff" status="done" trailing={<Tag>Set by code</Tag>} />);
    const t = container.querySelector('.sg-toolcall__trailing')!;
    expect(t.getAttribute('aria-hidden')).toBeNull();
    expect(container.querySelector('.sg-toolcall__line')!.textContent).toBe(' handoff Set by code, Done');
    /* wrapped, it comes after the summary, so it does not split the name from its argument */
    rerender(<ToolCall name="model_call" status="done" summary="gpt-mini" wrap trailing={<Tag>Set by code</Tag>} />);
    expect(container.querySelector('.sg-toolcall__line')!.textContent).toBe(' model_call gpt-mini Set by code, Done');
    /* turning wrap off moves it back, the same element */
    const moved = container.querySelector('.sg-toolcall__trailing');
    rerender(<ToolCall name="model_call" status="done" summary="gpt-mini" trailing={<Tag>Set by code</Tag>} />);
    expect(container.querySelector('.sg-toolcall__line')!.textContent).toBe(' model_call Set by code gpt-mini, Done');
    expect(container.querySelector('.sg-toolcall__trailing')).toBe(moved);
    /* left out, or empty: nothing */
    for (const empty of ['', true, false, null]) {
      rerender(<ToolCall name="handoff" status="done" trailing={empty} />);
      expect(container.querySelector('.sg-toolcall__trailing')).toBeNull();
    }
  });
  it('failedCount (#417): shown after ×n and read after the calls, also while running; only whole numbers from 1 to the count; not when the status says it', () => {
    const { container, rerender } = render(<ToolCall name="search" status="running" count={3} failedCount={1} input={{ content: 'x' }} />);
    const b = screen.getByRole('button', { name: 'search ×3', description: 'Running, 3 calls, 1 failed' });
    const desc = () => document.getElementById(b.getAttribute('aria-describedby')!.split(' ')[0])!.textContent;
    const shown = () => container.querySelector('.sg-toolcall__failed');
    expect(desc()).toBe('Running, 3 calls, 1 failed');
    expect(shown()!.textContent).toBe('1 failed'); expect(shown()!.getAttribute('aria-hidden')).toBe('true');
    rerender(<ToolCall name="search" status="failed" count={3} failedCount={2} input={{ content: 'x' }} />);
    expect(desc()).toBe('Failed, 3 calls, 2 failed');
    for (const failedCount of [0, 1.5, 4, -1, NaN, Infinity]) {
      rerender(<ToolCall name="search" status="failed" count={3} failedCount={failedCount} input={{ content: 'x' }} />);
      expect(shown()).toBeNull(); expect(desc()).toBe('Failed, 3 calls');
    }
    /* all failed and the status says failed: nothing more; all failed while another status is given: said */
    rerender(<ToolCall name="search" status="failed" count={3} failedCount={3} input={{ content: 'x' }} />);
    expect(shown()).toBeNull();
    rerender(<ToolCall name="search" status="stopped" count={3} failedCount={3} input={{ content: 'x' }} />);
    expect(desc()).toBe('Stopped, 3 calls, 3 failed');
    /* a single call has no failure count */
    rerender(<ToolCall name="search" status="failed" failedCount={1} input={{ content: 'x' }} />);
    expect(shown()).toBeNull();
    /* Korean, and labels win */
    rerender(<ToolCall name="search" status="running" count={3} failedCount={1} locale="ko-KR" input={{ content: 'x' }} />);
    expect(desc()).toBe('실행 중, 3회 호출, 1회 실패');
    rerender(<ToolCall name="search" status="running" count={3} failedCount={1} labels={{ failed: (n) => `${n} error` }} input={{ content: 'x' }} />);
    expect(shown()!.textContent).toBe('1 error'); expect(shown()!.getAttribute('lang')).toBeNull();
  });
  it('summarizeToolCallStatuses: running, then failed, stopped, unknown, done, skipped; the failures counted; nothing for no calls', () => {
    expect(summarizeToolCallStatuses([])).toBeUndefined();
    expect(summarizeToolCallStatuses(['done', 'failed', 'running'])).toEqual({ status: 'running', failedCount: 1 });
    expect(summarizeToolCallStatuses(['done', 'failed', 'stopped'])).toEqual({ status: 'failed', failedCount: 1 });
    expect(summarizeToolCallStatuses(['done', 'stopped', 'skipped'])).toEqual({ status: 'stopped', failedCount: 0 });
    expect(summarizeToolCallStatuses(['done', 'unknown'])).toEqual({ status: 'unknown', failedCount: 0 });
    expect(summarizeToolCallStatuses(['skipped', 'done'])).toEqual({ status: 'done', failedCount: 0 });
    expect(summarizeToolCallStatuses(['skipped', 'skipped'])).toEqual({ status: 'skipped', failedCount: 0 });
    expect(summarizeToolCallStatuses(['failed', 'failed'])).toEqual({ status: 'failed', failedCount: 2 });
  });
  it('wrap (#415, #858): \'auto\' by default, the summary beside the text; false says so on the root; true, the root says so and the text keeps every part; a group\'s calls do not inherit it', () => {
    const { container, rerender } = render(<ToolCall name="read_file" status="done" summary="src/a.ts" />);
    const root = container.querySelector('.sg-toolcall')!, inText = () => container.querySelector('.sg-toolcall__text .sg-toolcall__summary') !== null;
    expect([root.hasAttribute('data-wrap'), root.hasAttribute('data-nowrap'), inText()]).toEqual([false, false, false]);
    rerender(<ToolCall name="read_file" status="done" wrap="auto" summary="src/a.ts" />);
    expect([root.hasAttribute('data-wrap'), root.hasAttribute('data-nowrap'), inText()]).toEqual([false, false, false]);
    rerender(<ToolCall name="read_file" status="done" wrap={false} summary="src/a.ts" />);
    expect([root.hasAttribute('data-wrap'), root.hasAttribute('data-nowrap'), inText()]).toEqual([false, true, false]);
    rerender(<ToolCall name="read_file" status="done" count={2} wrap summary="src/a.ts"><ToolCall name="read_file" status="done" /></ToolCall>);
    const all = container.querySelectorAll('.sg-toolcall');
    expect(all[0].getAttribute('data-wrap')).toBe('true'); expect(all[1].hasAttribute('data-wrap')).toBe(false);
    expect(screen.getByRole('button', { name: 'read_file ×2 src/a.ts' })).toBeTruthy();
  });
  it('the server and the browser agree on wrap, trailing and the failure count', async () => {
    const el = <ToolCall name="search" title="Search" status="running" count={3} failedCount={1} wrap trailing={<Tag>Set by code</Tag>} input={{ content: 'x' }} />;
    const html = renderToString(el);
    const host = document.createElement('div'); host.innerHTML = html; document.body.appendChild(host);
    const errors: unknown[] = []; const spy = vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a); });
    const { hydrateRoot } = await import('react-dom/client');
    await act(async () => { hydrateRoot(host, el); });
    spy.mockRestore(); host.remove();
    expect(errors).toEqual([]);
  });
});
