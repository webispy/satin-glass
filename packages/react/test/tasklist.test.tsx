/* TaskList (#21): a list of steps whose rows are named by their titles and described by their state and time; a
   button only with onClick, selection apart from the state (aria-current and the end check, room kept on every
   selectable row); the clock outside the name, empty on the server; what a step did always shown; English and Korean. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { TaskList, TaskItem, ThemeProvider, createTheme } from '../src';

afterEach(() => { cleanup(); vi.useRealTimers(); });

const desc = (el: Element) => el.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent).join(' | ');

describe('TaskList', () => {
  it('one step with nothing else set: a pending row in an ordered list, its state heard after its title, no tab stop', () => {
    const { container } = render(<TaskList><TaskItem title="Run tests" /></TaskList>);
    const ol = container.querySelector('ol.sg-tasklist')!;
    expect(ol.children).toHaveLength(1);
    expect(screen.queryByRole('button')).toBeNull();
    expect(ol.querySelector('.sg-tasklist__line')!.textContent).toBe(' Run tests, Not started');
    expect(ol.querySelector('.sg-tasklist__item')!.getAttribute('data-status')).toBe('pending');
    expect(ol.querySelector('.sg-statusdot')!.getAttribute('data-status')).toBe('idle');
    expect(ol.querySelector('.sg-statusdot')!.getAttribute('aria-hidden')).toBe('true');
    expect(ol.querySelector('.sg-tasklist__check')).toBeNull();
    expect(ol.querySelector('.sg-tasklist__time')).toBeNull();
  });

  it('selectable steps: buttons named by their titles, described by state, time and description; the selected one current, with the check', () => {
    const pick = vi.fn();
    const { container } = render(
      <TaskList aria-label="Plan">
        <TaskItem key="a" title="Read the repo" status="done" startedAt={1000} endedAt={13_500} selected={false} onClick={() => pick('a')} />
        <TaskItem key="b" title="Write the fix" status="running" startedAt={1000} description="2 of 5 files" selected onClick={() => pick('b')} />
      </TaskList>,
    );
    expect(screen.getByRole('list', { name: 'Plan' })).toBeTruthy();
    const [a, b] = screen.getAllByRole('button');
    expect(a.textContent).toBe(' Read the repo12 sec');
    expect(desc(a)).toBe('Done, 12 seconds');
    expect(desc(b)).toBe('Running | 2 of 5 files');
    expect(a.getAttribute('aria-current')).toBeNull();
    expect(b.getAttribute('aria-current')).toBe('true');
    /* the check's room on every selectable row, shown on the selected one */
    const checks = container.querySelectorAll('.sg-tasklist__check');
    expect(checks).toHaveLength(2);
    expect(checks[0].hasAttribute('data-on')).toBe(false);
    expect(checks[1].hasAttribute('data-on')).toBe(true);
    /* the time taken is in the row, hidden; the running clock is outside the button, a timer that is not announced */
    const took = a.querySelector('.sg-tasklist__time')!;
    expect(took.getAttribute('aria-hidden')).toBe('true');
    const clock = container.querySelectorAll('.sg-tasklist__item')[1].querySelector(':scope > .sg-tasklist__head > .sg-tasklist__time')!;
    expect(b.contains(clock)).toBe(false); expect(clock.getAttribute('role')).toBe('timer'); expect(clock.getAttribute('aria-live')).toBe('off');
    /* pressing selects; focus alone does not */
    b.focus(); expect(pick).not.toHaveBeenCalled();
    fireEvent.click(a); expect(pick).toHaveBeenCalledWith('a');
  });

  it('a clock only while running or waiting with a start; the time taken only once done, failed, stopped or unknown', () => {
    const { container, rerender } = render(<TaskList><TaskItem title="Ask before push" status="waiting" startedAt={1000} /></TaskList>);
    expect(container.querySelector('[role="timer"]')).toBeTruthy();
    rerender(<TaskList><TaskItem title="Ask before push" status="waiting" /></TaskList>);
    expect(container.querySelector('.sg-tasklist__time')).toBeNull();
    rerender(<TaskList><TaskItem title="Ask before push" status="skipped" startedAt={1000} endedAt={2000} /></TaskList>);
    expect(container.querySelector('.sg-tasklist__time')).toBeNull();
    rerender(<TaskList><TaskItem title="Ask before push" status="failed" startedAt={1000} endedAt={1380} /></TaskList>);
    expect(container.querySelector('.sg-tasklist__time')!.textContent).toBe('380 ms');
    expect(container.querySelector('.sg-tasklist__line')!.textContent).toBe(' Ask before push380 ms, Failed, 380 milliseconds');
    /* reversed times are left out */
    rerender(<TaskList><TaskItem title="Ask before push" status="done" startedAt={2000} endedAt={1000} /></TaskList>);
    expect(container.querySelector('.sg-tasklist__time')).toBeNull();
    /* stopped and unknown: the time taken, no clock, their own words */
    rerender(<TaskList><TaskItem title="Ask before push" status="stopped" startedAt={1000} endedAt={4000} /></TaskList>);
    expect(container.querySelector('[role="timer"]')).toBeNull();
    expect(container.querySelector('.sg-tasklist__line')!.textContent).toBe(' Ask before push3 sec, Stopped, 3 seconds');
    rerender(<TaskList><TaskItem title="Ask before push" status="unknown" startedAt={1000} /></TaskList>);
    expect(container.querySelector('.sg-tasklist__time')).toBeNull();
    expect(container.querySelector('.sg-tasklist__line')!.textContent).toBe(' Ask before push, State unknown');
    /* a selectable unknown step with equal ends: 0 ms, described in words, no clock */
    rerender(<TaskList><TaskItem title="Ask before push" status="unknown" startedAt={1000} endedAt={1000} selected={false} onClick={() => {}} /></TaskList>);
    expect(container.querySelector('.sg-tasklist__time')!.textContent).toBe('0 ms');
    expect(screen.getByRole('button', { name: 'Ask before push', description: 'State unknown, 0 milliseconds' })).toBeTruthy();
    expect(container.querySelector('[role="timer"]')).toBeNull();
  });

  it('what a step did is always shown, under its row', () => {
    const { container } = render(<TaskList><TaskItem title="Read" status="done"><p>read_file</p></TaskItem></TaskList>);
    expect(container.querySelector('.sg-tasklist__children')!.textContent).toBe('read_file');
  });

  it('stopped and unknown steps hydrate with their times and descriptions', async () => {
    const el = createElement(TaskList, null, createElement(TaskItem, { key: 'a', title: 'Lint', status: 'stopped', startedAt: 0, endedAt: 8000, onClick: () => {} }),
      createElement(TaskItem, { key: 'b', title: 'Notes', status: 'unknown', startedAt: 0, endedAt: 380, onClick: () => {} }));
    const html = renderToString(el);
    const box = document.createElement('div'); box.innerHTML = html; document.body.append(box);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = await act(async () => hydrateRoot(box, el));
    expect(errors).not.toHaveBeenCalled(); errors.mockRestore();
    expect([...box.querySelectorAll('button')].map((b) => desc(b))).toEqual(['Stopped, 8 seconds', 'State unknown, 380 milliseconds']);
    expect(box.querySelector('[role="timer"]')).toBeNull();
    act(() => root.unmount()); box.remove();
  });

  it('the clock is empty on the server; hydrated, it ticks and the descriptions resolve', async () => {
    const el = createElement(TaskList, null, createElement(TaskItem, { title: 'Run', status: 'running', startedAt: Date.now() - 65_000, onClick: () => {} }));
    const html = renderToString(el);
    const box = document.createElement('div'); box.innerHTML = html; document.body.append(box);
    expect(box.querySelector('[role="timer"]')!.textContent).toBe('');
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = await act(async () => hydrateRoot(box, el));
    expect(errors).not.toHaveBeenCalled(); errors.mockRestore();
    expect(box.querySelector('[role="timer"]')!.textContent).toMatch(/^1:0\d$/);
    expect(desc(box.querySelector('button')!)).toBe('Running');
    act(() => root.unmount()); box.remove();
  });

  it('titles wrap unless set otherwise: the step\'s own wrap, then its list\'s, then true; a nested list starts again', () => {
    const trunc = (c: Element, key: string) => c.querySelector(`li[data-key$="${key}"]`)!.hasAttribute('data-truncate');
    const { container, rerender } = render(<TaskList><TaskItem key="a" title="A" /><TaskItem key="b" title="B" wrap={false} /></TaskList>);
    expect([trunc(container, 'a'), trunc(container, 'b')]).toEqual([false, true]);
    rerender(<TaskList wrap={false}><TaskItem key="a" title="A" /><TaskItem key="b" title="B" wrap /></TaskList>);
    expect([trunc(container, 'a'), trunc(container, 'b')]).toEqual([true, false]);
    rerender(
      <TaskList wrap={false}>
        <TaskItem key="a" title="A">
          <TaskList><TaskItem key="n" title="Nested" /></TaskList>
        </TaskItem>
      </TaskList>,
    );
    expect([trunc(container, 'a'), trunc(container, 'n')]).toEqual([true, false]);
    /* a step outside any list wraps */
    cleanup();
    const lone = render(<TaskItem title="Alone" />).container;
    expect(lone.querySelector('li')!.hasAttribute('data-truncate')).toBe(false);
  });

  /* #387: a moving step is held by its stylesheet (data-sg-moving and two variables), never overwriting the app's
     inline style, which stands while it moves (the app changing it included) and at rest (jsdom lays nothing out, so
     its spring rests at once) */
  it('an added step leaves the app\'s own inline style alone, while it moves and at rest', async () => {
    const frames = () => act(() => new Promise<void>((r) => { let n = 0; const f = () => (++n < 6 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); }));
    const { container, rerender } = render(<TaskList><TaskItem key="a" title="A" /></TaskList>);
    rerender(<TaskList><TaskItem key="a" title="A" /><TaskItem key="b" title="B" style={{ paddingBottom: 24, alignContent: 'center' }} /></TaskList>);
    const li = container.querySelector<HTMLElement>('[data-key$="b"]')!;
    expect([li.hasAttribute('data-sg-moving'), li.style.paddingBottom, li.style.alignContent, li.style.height]).toEqual([true, '24px', 'center', '']);
    rerender(<TaskList><TaskItem key="a" title="A" /><TaskItem key="b" title="B" style={{ paddingBottom: 30, alignContent: 'start', height: 90 }} /></TaskList>);
    await frames();
    expect([li.hasAttribute('data-sg-moving'), li.style.getPropertyValue('--_row-h'), li.style.paddingBottom, li.style.alignContent, li.style.height, li.style.overflow])
      .toEqual([false, '', '30px', 'start', '90px', '']);
  });
  it('the name is the whole title either way, and the list is exposed as a list', () => {
    const long = 'Compare the costs in reports/2026-q4/costs.xlsx with last quarter and write down what changed';
    render(<TaskList aria-label="Jobs" wrap={false}><TaskItem title={long} status="done" startedAt={0} endedAt={2_000} onClick={() => {}} /></TaskList>);
    const btn = screen.getByRole('button', { name: long });
    expect(desc(btn)).toBe('Done, 2 seconds');
    expect(screen.getByRole('list', { name: 'Jobs' }).getAttribute('role')).toBe('list');
    /* a wrapper passing its own optional role on keeps the list's when it has none */
    cleanup();
    const { container } = render(<TaskList role={undefined}><TaskItem title="A" /></TaskList>);
    expect(container.querySelector('ol')!.getAttribute('role')).toBe('list');
  });

  it('wrap is the same on the server and through hydration', async () => {
    const el = <TaskList wrap={false}><TaskItem key="a" title="A" /><TaskItem key="b" title="B" wrap /></TaskList>;
    const html = renderToString(el);
    const box = document.createElement('div'); box.innerHTML = html; document.body.append(box);
    expect([...box.querySelectorAll('li')].map((li) => li.hasAttribute('data-truncate'))).toEqual([true, false]);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = await act(async () => hydrateRoot(box, el));
    expect(errors).not.toHaveBeenCalled(); errors.mockRestore();
    expect([...box.querySelectorAll('li')].map((li) => li.hasAttribute('data-truncate'))).toEqual([true, false]);
    act(() => root.unmount()); box.remove();
  });

  it('a step that is not a button is current itself', () => {
    const { container } = render(<TaskList><TaskItem title="Review" selected /></TaskList>);
    expect(container.querySelector('li')!.getAttribute('aria-current')).toBe('true');
    expect(container.querySelector('.sg-tasklist__check')!.hasAttribute('data-on')).toBe(true);
  });

  it('Korean words from the theme, and the app\'s own words over them', () => {
    const { container, rerender } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><TaskList><TaskItem title="배포" status="skipped" /></TaskList></ThemeProvider>);
    const hidden = () => container.querySelector('.sg-tasklist__line .sg-visually-hidden')!;
    expect(hidden().textContent).toBe(', 실행 안 함');
    expect(hidden().querySelector('span')!.getAttribute('lang')).toBe('ko-KR');
    rerender(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><TaskList labels={{ status: { skipped: '취소됨' } }}><TaskItem title="배포" status="skipped" /></TaskList></ThemeProvider>);
    expect(hidden().textContent).toBe(', 취소됨');
    expect(hidden().querySelector('span')!.hasAttribute('lang')).toBe(false);
    cleanup();
    const k = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><TaskList><TaskItem key="a" title="배포" status="stopped" /><TaskItem key="b" title="검토" status="unknown" /></TaskList></ThemeProvider>).container;
    expect([...k.querySelectorAll('.sg-tasklist__line .sg-visually-hidden')].map((e) => e.textContent)).toEqual([', 중지됨', ', 상태를 알 수 없음']);
  });

  /* rows in and out (the motion runs on jsdom's animation frames) */
  const keysOf = (c: Element) => [...c.querySelectorAll('ol > li')].map((li) => `${(li as HTMLElement).dataset.key!.replace(/^.*\$/, '')}${li.getAttribute('data-phase') ? '-' : ''}`);
  const until = async (ok: () => boolean) => { for (let i = 0; i < 300 && !ok(); i++) await act(() => new Promise((r) => setTimeout(r, 20))); return ok(); };
  const plan = (ks: string[]) => <TaskList>{ks.map((k) => <TaskItem key={k} title={k} onClick={() => {}} />)}</TaskList>;

  it('two steps removed together fold away in their places, inert, then go', async () => {
    const { container, rerender } = render(plan(['a', 'b', 'c', 'd']));
    rerender(plan(['a', 'd']));
    expect(keysOf(container)).toEqual(['a', 'b-', 'c-', 'd']);
    expect([...container.querySelectorAll('li[data-phase]')].every((li) => (li as HTMLElement).inert)).toBe(true);
    expect(await until(() => keysOf(container).join() === 'a,d')).toBe(true);
  });

  it('a step given back while it folds opens again and comes to rest', async () => {
    const { container, rerender } = render(plan(['a', 'b', 'c']));
    rerender(plan(['a', 'c']));
    await act(() => new Promise((r) => setTimeout(r, 40)));
    rerender(plan(['a', 'b', 'c']));
    const b = () => container.querySelector<HTMLElement>('li[data-key$="b"]')!;
    expect(keysOf(container)).toEqual(['a', 'b', 'c']);
    expect(b().inert).toBe(false);
    expect(await until(() => !b().hasAttribute('data-sg-moving') && b().style.length === 0)).toBe(true);
  });

  it('the focus in a step that goes moves to the next step', () => {
    const { rerender } = render(plan(['a', 'b', 'c']));
    screen.getByRole('button', { name: 'b' }).focus();
    rerender(plan(['a', 'c']));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'c' }));
  });

  it('a fragment\'s steps are rows of their own; removed, they go (reduced motion: at once)', async () => {
    const view = (more: boolean) => (
      <div data-sg-reduce-motion="true">
        <TaskList>
          <TaskItem key="a" title="a" />
          {more && <><TaskItem key="b" title="b" /><TaskItem key="c" title="c" /></>}
          <TaskItem key="d" title="d" />
        </TaskList>
      </div>
    );
    const { container, rerender } = render(view(true));
    expect(keysOf(container)).toEqual(['a', 'b', 'c', 'd']);
    rerender(view(false));
    expect(await until(() => keysOf(container).join() === 'a,d')).toBe(true);
  });
  it('change and previousStatus (#412): a mark and "Previous: …" after the title, hidden; read first and after the state; the name stays the title', () => {
    const { container, rerender } = render(<TaskList><TaskItem key="a" title="Search" status="done" change="edited" previousStatus="running" startedAt={0} endedAt={2_000} onClick={() => {}} /></TaskList>);
    const b = screen.getByRole('button', { name: 'Search', description: 'Edited, Done, Previous: Running, 2 seconds' });
    const meta = container.querySelector('.sg-tasklist__meta')!;
    expect(meta.getAttribute('aria-hidden')).toBe('true');
    expect(meta.textContent).toBe('Edited Previous: Running');
    expect(b.closest('li')!.getAttribute('data-change')).toBe('edited');
    /* the same status, or none: nothing; nor a word that is not a status, an inherited key included */
    rerender(<TaskList><TaskItem key="a" title="Search" status="done" previousStatus="done" onClick={() => {}} /></TaskList>);
    expect(container.querySelector('.sg-tasklist__meta')).toBeNull();
    expect(screen.getByRole('button', { name: 'Search', description: 'Done' })).toBeTruthy();
    for (const bad of ['constructor', 'toString', 'busy']) {
      rerender(<TaskList><TaskItem key="a" title="Search" status="done" previousStatus={bad as never} onClick={() => {}} /></TaskList>);
      expect(container.querySelector('.sg-tasklist__meta')).toBeNull();
    }
    /* a step without onClick: the words in the row's hidden text */
    rerender(<TaskList><TaskItem key="a" title="Search" status="pending" change="added" /></TaskList>);
    expect(container.querySelector('.sg-tasklist__line')!.textContent).toBe(' Search Added, Added, Not started');
  });
  it('a removed step: still there, no clock even while running, its time taken kept; selectable with onClick', () => {
    const pick = vi.fn();
    const { container, rerender } = render(<TaskList><TaskItem key="a" title="Deploy" status="running" change="removed" startedAt={Date.now() - 5_000} onClick={pick} /></TaskList>);
    const li = container.querySelector('li')!;
    expect(li.getAttribute('data-change')).toBe('removed'); expect(li.hasAttribute('data-clock')).toBe(false);
    expect(container.querySelector('[role="timer"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Deploy', description: 'Removed, Running' }));
    expect(pick).toHaveBeenCalledTimes(1);
    rerender(<TaskList><TaskItem key="a" title="Deploy" status="done" change="removed" startedAt={0} endedAt={1_500} /></TaskList>);
    expect(container.querySelector('.sg-tasklist__time')!.textContent).toBe('1.5 sec');
  });
  it('change words: Korean, the app\'s own, and an unknown change ignored', () => {
    const { container, rerender } = render(<TaskList locale="ko-KR"><TaskItem key="a" title="검색" status="done" change="added" previousStatus="running" onClick={() => {}} /></TaskList>);
    expect(screen.getByRole('button', { name: '검색', description: '추가됨, 완료, 이전: 실행 중' })).toBeTruthy();
    expect(container.querySelector('.sg-tasklist__change')!.getAttribute('lang')).toBe('ko-KR');
    /* the built-in words before the app's word for the state: each marked with its own language, the app's casing kept */
    rerender(<TaskList locale="ko-KR" labels={{ status: { running: 'API busy' } }}><TaskItem key="a" title="검색" status="done" previousStatus="running" onClick={() => {}} /></TaskList>);
    const parts = [...container.querySelectorAll('.sg-tasklist__was > span')];
    expect(parts.map((e) => [e.textContent, e.getAttribute('lang')])).toEqual([['이전:', 'ko-KR'], ['API busy', null]]);
    rerender(<TaskList labels={{ status: { running: 'API busy' } }}><TaskItem key="a" title="Search" status="done" previousStatus="running" onClick={() => {}} /></TaskList>);
    expect(screen.getByRole('button', { name: 'Search', description: 'Done, Previous: API busy' })).toBeTruthy();
    rerender(<TaskList labels={{ change: { added: 'New' }, was: (s) => `before: ${s}`, status: { running: 'Busy' } }}><TaskItem key="a" title="Search" status="done" change="added" previousStatus="running" onClick={() => {}} /></TaskList>);
    expect(screen.getByRole('button', { name: 'Search', description: 'New, Done, before: Busy' })).toBeTruthy();
    expect(container.querySelector('.sg-tasklist__change')!.hasAttribute('lang')).toBe(false);
    rerender(<TaskList><TaskItem key="a" title="Search" status="done" change={'moved' as never} onClick={() => {}} /></TaskList>);
    expect(container.querySelector('.sg-tasklist__meta')).toBeNull();
    expect(container.querySelector('li')!.hasAttribute('data-change')).toBe(false);
  });
  it('change and previousStatus hydrate as they render on the server', async () => {
    const el = <TaskList><TaskItem key="a" title="Search" status="done" change="removed" previousStatus="running" startedAt={0} endedAt={900} onClick={() => {}} /></TaskList>;
    const host = document.createElement('div'); host.innerHTML = renderToString(el); document.body.appendChild(host);
    const errors: unknown[] = []; const spy = vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a); });
    await act(async () => { hydrateRoot(host, el); });
    spy.mockRestore(); host.remove();
    expect(errors).toEqual([]);
  });
});
