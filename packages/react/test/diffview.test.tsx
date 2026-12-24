/* DiffView (#29): diffLines' documented results (not its algorithm), and the folded runs: open across updates, and
   the focus when an update takes a focused fold button away. Layout and contrast are measured in the browser. */
import { describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { DiffView, ThemeProvider, createTheme, diffLines, type DiffRow } from '../src';

/* a compact view of the rows: kind, text, numbers */
const brief = (rows: DiffRow[]) => rows.map((r) => {
  switch (r.kind) {
    case 'same': return `= ${r.text} ${r.beforeNumber}/${r.afterNumber}`;
    case 'changed': return `~ ${r.before}>${r.after} ${r.beforeNumber}/${r.afterNumber}`;
    case 'added': return `+ ${r.after} -/${r.afterNumber}`;
    case 'removed': return `- ${r.before} ${r.beforeNumber}/-`;
  }
});

describe('diffLines', () => {
  it('gives no rows for two empty texts, and all added or all removed against empty text', () => {
    expect(diffLines('', '')).toEqual([]);
    expect(brief(diffLines('', 'a\nb'))).toEqual(['+ a -/1', '+ b -/2']);
    expect(brief(diffLines('a\nb\n', ''))).toEqual(['- a 1/-', '- b 2/-']);
  });

  it('makes no extra row for a final newline, and keeps an empty line before it', () => {
    expect(brief(diffLines('a\n', 'a\n'))).toEqual(['= a 1/1']);
    expect(brief(diffLines('a\n', 'a'))).toEqual(['= a 1/1']);
    expect(brief(diffLines('a\n\n', 'a\n'))).toEqual(['= a 1/1', '-  2/-']);
  });

  it('reads CR LF and CR as LF', () => {
    expect(brief(diffLines('a\r\nb\r\n', 'a\nb\n'))).toEqual(['= a 1/1', '= b 2/2']);
    expect(brief(diffLines('a\rb', 'a\nc'))).toEqual(['= a 1/1', '~ b>c 2/2']);
  });

  it('gives every row of identical texts as the same, numbered from 1 on each side', () => {
    expect(brief(diffLines('x\ny\nz', 'x\ny\nz'))).toEqual(['= x 1/1', '= y 2/2', '= z 3/3']);
  });

  it('pairs the first removals and additions of a run as changed rows, and leaves the rest removed or added', () => {
    expect(brief(diffLines('a\nb\nc\nd\ne', 'a\nB\ne'))).toEqual(['= a 1/1', '~ b>B 2/2', '- c 3/-', '- d 4/-', '= e 5/3']);
    expect(brief(diffLines('a\nb\ne', 'a\nB\nC\nD\ne'))).toEqual(['= a 1/1', '~ b>B 2/2', '+ C -/3', '+ D -/4', '= e 3/5']);
    expect(brief(diffLines('a\nb', 'A\nB'))).toEqual(['~ a>A 1/1', '~ b>B 2/2']);
  });

  it('numbers each side on its own: an unchanged line keeps both numbers when they differ', () => {
    const rows = diffLines('one\ntwo\nthree', 'zero\none\ntwo\nthree');
    expect(brief(rows)).toEqual(['+ zero -/1', '= one 1/2', '= two 2/3', '= three 3/4']);
  });

  it('matches repeated lines in order', () => {
    expect(brief(diffLines('x\nx\nx', 'x\nx'))).toEqual(['= x 1/1', '= x 2/2', '- x 3/-']);
    expect(brief(diffLines('a\nx\nb\nx', 'x\nb\nx\nc'))).toEqual(['- a 1/-', '= x 2/1', '= b 3/2', '= x 4/3', '+ c -/4']);
  });

  it('keeps an empty line as a line of its own', () => {
    expect(brief(diffLines('a\n\nb', 'a\nb'))).toEqual(['= a 1/1', '-  2/-', '= b 3/2']);
  });

  it('compares long texts with many changes in reasonable time and keeps every line', () => {
    const a = Array.from({ length: 3000 }, (_, i) => `line ${i}`).join('\n');
    const b = Array.from({ length: 3000 }, (_, i) => (i % 3 === 0 ? `edited ${i}` : `line ${i}`)).join('\n');
    const rows = diffLines(a, b);
    const before = rows.filter((r) => r.kind !== 'added').length, after = rows.filter((r) => r.kind !== 'removed').length;
    expect(before).toBe(3000);
    expect(after).toBe(3000);
    expect(rows.filter((r) => r.kind === 'changed').length).toBe(1000);
  });

  it('skips the search when one side has nothing between the shared lines', () => {
    expect(brief(diffLines('a\nz', 'a\nb\nc\nz'))).toEqual(['= a 1/1', '+ b -/2', '+ c -/3', '= z 2/4']);
    expect(brief(diffLines('a\nb\nc\nz', 'a\nz'))).toEqual(['= a 1/1', '- b 2/-', '- c 3/-', '= z 4/2']);
  });

  it('past the search limit, aligns approximately but never marks equal lines as changed', () => {
    /* about 1,500 different lines on each side around one shared line: too many changes to search (D ≈ 3,000) */
    const side = (p: string) => [...Array.from({ length: 750 }, (_, i) => `${p} ${i}`), 'anchor', ...Array.from({ length: 750 }, (_, i) => `${p} ${i + 750}`)].join('\n');
    const rows = diffLines(side('left'), side('right'));
    for (const r of rows) if (r.kind === 'changed') expect(r.before).not.toBe(r.after);
    const count = (k: DiffRow['kind']) => rows.filter((r) => r.kind === k).length;
    expect(count('same') + count('changed') + count('removed')).toBe(1501);
    expect(count('same') + count('changed') + count('added')).toBe(1501);
    expect(rows.some((r) => r.kind === 'same' && r.text === 'anchor')).toBe(true);
    /* each side's numbers run 1, 2, 3 … in order */
    const nums = (get: (r: DiffRow) => number | undefined) => rows.map(get).filter((n): n is number => n !== undefined);
    const b = nums((r) => (r.kind === 'added' ? undefined : r.beforeNumber)), a = nums((r) => (r.kind === 'removed' ? undefined : r.afterNumber));
    expect(b).toEqual(Array.from({ length: 1501 }, (_, i) => i + 1));
    expect(a).toEqual(Array.from({ length: 1501 }, (_, i) => i + 1));
  });

  it('past the search limit, keeps the lines each side has once as unchanged (one line inserted at the start, 3,000 appended)', () => {
    const base = Array.from({ length: 4000 }, (_, i) => `line ${i}`);
    const after = ['inserted', ...base, ...Array.from({ length: 3000 }, (_, i) => `new ${i}`)];
    const rows = diffLines(base.join('\n'), after.join('\n'));
    const count = (k: DiffRow['kind']) => rows.filter((r) => r.kind === k).length;
    expect({ same: count('same'), added: count('added'), changed: count('changed'), removed: count('removed') }).toEqual({ same: 4000, added: 3001, changed: 0, removed: 0 });
    expect(brief(rows.slice(0, 2))).toEqual(['+ inserted -/1', '= line 0 1/2']);
    expect(brief(rows.slice(-1))).toEqual(['+ new 2999 -/7001']);
  });
});

/* rows with ids: a change, ten unchanged rows, a change; context 1 folds the eight in the middle */
const run = (edit: string): DiffRow[] => [
  { kind: 'changed', before: 'a', after: edit, id: 'a' },
  ...Array.from({ length: 10 }, (_, i): DiffRow => ({ kind: 'same', text: `line ${i}`, id: `s${i}` })),
  { kind: 'added', after: 'z', id: 'z' },
];
const fold = () => screen.getByRole('button', { name: /unchanged rows/ });
const flush = () => act(async () => { await Promise.resolve(); });

describe('DiffView folding', () => {
  it('keeps a run open across an update that keeps the run', () => {
    const { rerender } = render(createElement(DiffView, { rows: run('b'), context: 1 }));
    expect(fold().getAttribute('aria-expanded')).toBe('false');
    expect(fold().textContent).toBe('Show 8 unchanged rows');
    fireEvent.click(fold());
    expect(fold().getAttribute('aria-expanded')).toBe('true');
    expect(fold().textContent).toBe('Hide 8 unchanged rows');
    expect(screen.getAllByText('line 4')).toHaveLength(2);
    rerender(createElement(DiffView, { rows: run('c'), context: 1 }));
    expect(fold().getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByText('line 4')).toHaveLength(2);
  });

  it('does not let an index stand for an id: a run keyed by the id "i:1" is not the second row by index', () => {
    const rows = run('b').map((r, i) => (i === 1 ? { ...r, id: undefined } : r));
    const { rerender } = render(createElement(DiffView, { rows, context: 1 }));
    fireEvent.click(fold());
    /* the run's first row now has the id "1": a different key from index 1 */
    rerender(createElement(DiffView, { rows: rows.map((r, i) => (i === 1 ? { ...r, id: '1' } : r)), context: 1 }));
    expect(fold().getAttribute('aria-expanded')).toBe('false');
  });

  it('moves the focus to the scroller when an update takes the focused fold button away', async () => {
    const { rerender } = render(createElement(DiffView, { rows: run('b'), context: 1, label: 'file.txt' }));
    act(() => fold().focus());
    expect(document.activeElement).toBe(fold());
    /* the run is gone: every row changed */
    rerender(createElement(DiffView, { rows: run('b').map((r, i): DiffRow => (r.kind === 'same' ? { kind: 'changed', before: r.text, after: `${r.text}!`, id: `c${i}` } : r)), context: 1, label: 'file.txt' }));
    await flush();
    expect(screen.queryByRole('button', { name: /unchanged rows/ })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'file.txt' }));
  });

  it('does not pull the focus after the reader has left the fold button', async () => {
    const { rerender } = render(createElement(DiffView, { rows: run('b'), context: 1 }));
    act(() => fold().focus());
    /* a blur to nowhere (a click on the page's background): no related target, the button still in the page */
    act(() => fold().blur());
    await flush();
    rerender(createElement(DiffView, { rows: run('b').map((r, i): DiffRow => (r.kind === 'same' ? { kind: 'changed', before: r.text, after: `${r.text}!`, id: `c${i}` } : r)), context: 1 }));
    await flush();
    expect(document.activeElement).toBe(document.body);
  });

  it('still moves the focus when the reader left the button and came straight back before the update', async () => {
    const { rerender } = render(createElement(DiffView, { rows: run('b'), context: 1, label: 'file.txt' }));
    act(() => fold().focus());
    /* away and back in one task: the blur's check runs after the button has the focus again */
    act(() => { fold().blur(); fold().focus(); });
    await flush();
    rerender(createElement(DiffView, { rows: run('b').map((r, i): DiffRow => (r.kind === 'same' ? { kind: 'changed', before: r.text, after: `${r.text}!`, id: `c${i}` } : r)), context: 1, label: 'file.txt' }));
    await flush();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'file.txt' }));
  });

  it('in a shadow root: moves the focus to the scroller when the focused fold button goes, not after the reader left it', async () => {
    const host = document.createElement('div'); document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' }), mount = document.createElement('div'); shadow.append(mount);
    const root = (await import('react-dom/client')).createRoot(mount);
    const gone = run('b').map((r, i): DiffRow => (r.kind === 'same' ? { kind: 'changed', before: r.text, after: `${r.text}!`, id: `c${i}` } : r));
    const button = () => shadow.querySelector<HTMLButtonElement>('.sg-diffview__fold-button');
    try {
      await act(async () => { root.render(createElement(DiffView, { rows: run('b'), context: 1, label: 'file.txt' })); });
      act(() => button()!.focus());
      expect(shadow.activeElement).toBe(button());
      await act(async () => { root.render(createElement(DiffView, { rows: gone, context: 1, label: 'file.txt' })); });
      await flush();
      expect(button()).toBeNull();
      expect(shadow.activeElement).toBe(shadow.querySelector('.sg-diffview__scroll'));
      /* the run back, the reader on its button and then off it: an update that takes it away leaves the focus alone */
      await act(async () => { root.render(createElement(DiffView, { rows: run('b'), context: 1, label: 'file.txt' })); });
      act(() => button()!.focus());
      act(() => button()!.blur());
      await flush();
      await act(async () => { root.render(createElement(DiffView, { rows: gone, context: 1, label: 'file.txt' })); });
      await flush();
      expect(shadow.activeElement).toBeNull();
      /* the run back, the reader on its button, then on a control outside the shadow root that takes the run away in
         the same task: the control keeps the focus */
      await act(async () => { root.render(createElement(DiffView, { rows: run('b'), context: 1, label: 'file.txt' })); });
      const outside = document.createElement('button'); document.body.append(outside);
      act(() => button()!.focus());
      const { flushSync } = await import('react-dom');
      act(() => { outside.focus(); flushSync(() => root.render(createElement(DiffView, { rows: gone, context: 1, label: 'file.txt' }))); });
      await flush();
      expect(document.activeElement).toBe(outside);
      outside.remove();
    } finally {
      await act(async () => root.unmount()); host.remove();
    }
  });

  it('past the search limit with no line unique to both sides, takes the middle whole at once', () => {
    const a = Array.from({ length: 3000 }, (_, i) => `a${i % 2}`).join('\n'), b = Array.from({ length: 3000 }, (_, i) => `b${i % 2}`).join('\n');
    const t0 = performance.now(), rows = diffLines(a, b), ms = performance.now() - t0;
    expect(rows.length).toBe(3000);
    expect(rows.every((r) => r.kind === 'changed')).toBe(true);
    expect(ms).toBeLessThan(5000);
  });

  it('writes the gutters in the locale\'s digits, without grouping', () => {
    render(createElement(DiffView, { rows: [{ kind: 'same', text: 'x', beforeNumber: 1200, afterNumber: 1201 }], locale: 'ar-EG' }));
    const nums = [...document.querySelectorAll('.sg-diffview__row .sg-diffview__num')].map((n) => n.textContent);
    expect(nums.every((t) => /[\u0660-\u0669]{4}$/.test(t ?? ''))).toBe(true);
  });
});

describe('DiffView words and text', () => {
  const rows: DiffRow[] = [
    { kind: 'changed', before: 'a', after: 'b', beforeNumber: 1, afterNumber: 1 },
    ...Array.from({ length: 6 }, (_, i): DiffRow => ({ kind: 'same', text: `s${i}`, beforeNumber: i + 2, afterNumber: i + 2 })),
  ];
  it('marks its built-in words with their language inside text of another (locale "ko" in an English page)', () => {
    const { container } = render(createElement('div', { lang: 'en' }, createElement(DiffView, { rows, context: 1, showWrapToggle: true, locale: 'ko' })));
    const head = [...container.querySelectorAll('.sg-diffview__columns > .sg-diffview__side')];
    expect(head.map((h) => [h.textContent?.replace(/[−+]/g, ''), h.getAttribute('lang')])).toEqual([['이전', 'ko'], ['이후', 'ko']]);
    const wrap = screen.getByRole('button', { name: '줄바꿈' });
    expect(wrap.getAttribute('lang')).toBe('ko');
    const fold = container.querySelector('.sg-diffview__fold-button')!;
    expect([fold.textContent, fold.getAttribute('lang')]).toEqual(['변경 없는 행 5개 보기', 'ko']);
    const region = screen.getByRole('region');
    const name = document.getElementById(region.getAttribute('aria-labelledby')!)!;
    expect([name.textContent, name.getAttribute('lang')]).toEqual(['변경 사항', 'ko']);
    /* the words read and not shown: the position, the kind, the side's name, "Same as before" */
    const sr = [...container.querySelectorAll('.sg-diffview__sr')].map((e) => e.getAttribute('lang'));
    expect(sr.length).toBeGreaterThan(4);
    expect(sr.every((l) => l === 'ko')).toBe(true);
  });

  it('leaves an app\'s own words to the page\'s language, and marks a theme\'s with the theme\'s', () => {
    const { container } = render(createElement(ThemeProvider, { theme: createTheme({ locale: 'ko-KR', messages: { diffView: { before: '원본' } } }) },
      createElement(DiffView, { rows, labels: { after: 'Request 42' } })));
    const head = [...container.querySelectorAll('.sg-diffview__columns > .sg-diffview__side')];
    expect(head.map((h) => [h.textContent?.replace(/[−+]/g, ''), h.getAttribute('lang')])).toEqual([['원본', 'ko-KR'], ['Request 42', null]]);
  });

  it('reads CR LF and CR in an app\'s rows as LF, so the server\'s markup and the client\'s text agree', async () => {
    const crlf: DiffRow[] = [{ kind: 'same', text: 'one\r\ntwo\rthree' }, { kind: 'changed', before: 'a\r\nb', after: 'a\r\nc' }];
    const html = renderToString(createElement(DiffView, { rows: crlf }));
    expect(html).not.toContain('\r');
    const mount = document.createElement('div'); mount.innerHTML = html; document.body.append(mount);
    const errors: unknown[] = [];
    const root = hydrateRoot(mount, createElement(DiffView, { rows: crlf }), { onRecoverableError: (e) => errors.push(e) });
    await act(async () => {});
    expect(errors).toEqual([]);
    expect(mount.querySelector('.sg-diffview__row .sg-diffview__text')!.textContent).toBe('one\ntwo\nthree');
    await act(async () => root.unmount()); mount.remove();
  });
});

describe('DiffView marks, indents and rules (#609 R-245)', () => {
  const row = (r: DiffRow) => render(createElement(DiffView, { rows: [r] })).container.querySelector('.sg-diffview__row')!;
  it('marks each side that changed, not the row', () => {
    const marks = (r: DiffRow) => [...row(r).querySelectorAll('.sg-diffview__mark')].map((m) => [m.closest<HTMLElement>('td')!.dataset.side, m.textContent, m.getAttribute('aria-hidden')]);
    expect(marks({ kind: 'changed', before: 'a', after: 'b' })).toEqual([['before', '−', 'true'], ['after', '+', 'true']]);
    cleanup(); expect(marks({ kind: 'removed', before: 'a' })).toEqual([['before', '−', 'true']]);
    cleanup(); expect(marks({ kind: 'added', after: 'b' })).toEqual([['after', '+', 'true']]);
    cleanup(); expect(marks({ kind: 'same', text: 'a' }).map((m) => m[1])).toEqual(['', '']);
    cleanup(); expect(row({ kind: 'changed', before: 'a', after: 'b' }).querySelector('.sg-diffview__kind')!.textContent).toBe('Changed');
  });
  it('gives each indented line its indent, the text as given', () => {
    const hangs = (text: string) => {
      const t = row({ kind: 'same', text }).querySelector('.sg-diffview__text')!;
      expect(t.textContent).toBe(text);
      const out = [...t.querySelectorAll<HTMLElement>('.sg-diffview__hang')].map((s) => [s.textContent, s.style.getPropertyValue('--_in')]);
      cleanup(); return out;
    };
    expect(hangs('{\n  "a": 1,\n\n    "b": 2\n}\n')).toEqual([['  "a": 1,', '2'], ['    "b": 2', '4']]);
    expect(hangs('no indent')).toEqual([]);
    expect(hangs('   \n')).toEqual([]);
    /* whole tab stops where there is a tab, and at most 16 columns */
    expect(hangs('\t\tx').concat(hangs('  \tx'), hangs('\t x'), hangs(`${' '.repeat(30)}x`)).map((h) => h[1])).toEqual(['8', '4', '4', '16']);
  });
  it('rules off two changed items in a row when either runs over several lines', () => {
    const apart = (...rows: DiffRow[]) => {
      const out = [...render(createElement(DiffView, { rows })).container.querySelectorAll('.sg-diffview__row')].map((r) => r.hasAttribute('data-sg-apart'));
      cleanup(); return out;
    };
    const one: DiffRow = { kind: 'changed', before: 'a', after: 'b' }, tall: DiffRow = { kind: 'changed', before: 'a\nb', after: 'c' }, same: DiffRow = { kind: 'same', text: 'x\ny' };
    expect(apart(one, one, tall, one, same, tall)).toEqual([false, false, true, true, false, false]);
    expect(apart({ kind: 'removed', before: 'a\r\nb' }, { kind: 'added', after: 'c' })).toEqual([false, true]);
  });
});
