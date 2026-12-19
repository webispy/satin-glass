/* KeyValueList (#9): the description list it writes, which rows get a copy button and what they copy, what is said
   after a copy or a refused one, values that open in place, the words in each language, and server rendering. Layout
   (aligned columns, stacking under 320 px, row heights) is measured in the browser in
   tests/e2e/spec/keyvalue.spec.mjs. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { createElement, createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { KeyValueList, ThemeProvider, createTheme, type KeyValueItem } from '../src';

const items: KeyValueItem[] = [
  { label: 'Model', value: 'opus' },
  { label: 'Tokens', value: 0 },
  { label: 'Status', value: <b>200 OK</b> },
  { label: 'Status code', value: <b>200</b>, copyText: '200' },
  { label: 'Secret', value: 'xyz', copyText: false },
  { label: 'Error', value: null },
  { label: 'Done', value: true },
  { label: 'Note', value: '' },
];
const status = () => document.querySelector('[role=status]')!;
const setClipboard = (writeText: ((t: string) => Promise<void>) | undefined) =>
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText ? { writeText } : undefined });
afterEach(() => { setClipboard(undefined); vi.useRealTimers(); });

describe('KeyValueList: the call with nothing set', () => {
  it('writes a dl of rows, each a dt and a dd, with no copy buttons', () => {
    const ref = createRef<HTMLDListElement>();
    const { container } = render(<KeyValueList ref={ref} aria-label="Call" items={items.slice(0, 2)} />);
    const dl = container.querySelector('dl')!;
    expect(ref.current).toBe(dl);
    expect(dl.getAttribute('aria-label')).toBe('Call');
    expect([...dl.children].map((r) => [r.tagName, [...r.children].map((c) => c.tagName).join('+')])).toEqual([['DIV', 'DT+DD'], ['DIV', 'DT+DD']]);
    expect([...dl.querySelectorAll('dt')].map((d) => d.textContent)).toEqual(['Model', 'Tokens']);
    expect([...dl.querySelectorAll('dd')].map((d) => d.textContent)).toEqual(['opus', '0']);
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(dl.className).toBe('sg-kv sg-kv--regular');
    /* the status region is beside the list, not inside it, and starts empty */
    expect([dl.contains(status()), status().textContent]).toEqual([false, '']);
  });
  it('an empty value shows a dash, read as None; 0 is a value', () => {
    render(<KeyValueList items={items} />);
    const dd = (label: string) => screen.getByText(label, { selector: 'dt' }).nextElementSibling!;
    for (const l of ['Error', 'Done', 'Note']) {
      expect(dd(l).querySelector('[aria-hidden=true]')!.textContent, l).toBe('—');
      expect(dd(l).querySelector('.sg-visually-hidden')!.textContent, l).toBe('None');
    }
    expect(dd('Tokens').textContent).toBe('0');
  });
  it('no rows: an empty dl without the grouped decoration, still holding its ref', () => {
    const ref = createRef<HTMLDListElement>();
    render(<KeyValueList ref={ref} items={[]} />);
    expect([ref.current!.children.length, ref.current!.classList.contains('sg-kv--empty')]).toEqual([0, true]);
  });
  it('options: density, plain, mono and the label width (a number is px, capped at 40%)', () => {
    const { container, rerender } = render(<KeyValueList items={items.slice(0, 1)} density="compact" plain mono labelWidth={136} />);
    const dl = container.querySelector('dl')!;
    expect(dl.className).toBe('sg-kv sg-kv--compact sg-kv--plain');
    expect(dl.style.getPropertyValue('--_label')).toBe('minmax(0, min(136px, 40%))');
    expect(dl.querySelector('dd')!.hasAttribute('data-mono')).toBe(true);
    rerender(<KeyValueList items={[{ label: 'a', value: 'b', mono: false }]} mono labelWidth="12em" />);
    expect([dl.style.getPropertyValue('--_label'), dl.querySelector('dd')!.hasAttribute('data-mono')]).toEqual(['minmax(0, min(12em, 40%))', false]);
  });
  it('the inset (--sg-kv-inset) in the style reaches the dl beside the label width', () => {
    const { container } = render(<KeyValueList items={items.slice(0, 1)} plain labelWidth={100} style={{ ['--sg-kv-inset' as string]: '0px', color: 'red' }} />);
    const dl = container.querySelector('dl')!;
    expect([dl.style.getPropertyValue('--sg-kv-inset'), dl.style.getPropertyValue('--_label'), dl.style.color]).toEqual(['0px', 'minmax(0, min(100px, 40%))', 'red']);
  });
});

describe('KeyValueList: copying', () => {
  it('copyable: a button on each row with something to copy, named after its label', () => {
    render(<KeyValueList copyable items={items} />);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Copy Model', 'Copy Tokens', 'Copy Status code']);
    expect(screen.getByRole('button', { name: 'Copy Model' }).closest('dd')).not.toBeNull();
    expect(document.querySelector('dl')!.classList.contains('sg-kv--actions')).toBe(true);
  });
  it('no row to copy: no action column', () => {
    render(<KeyValueList copyable items={[{ label: 'a', value: <i>x</i> }, { label: 'b', value: null }]} />);
    expect(document.querySelector('dl')!.classList.contains('sg-kv--actions')).toBe(false);
  });
  it('writes the exact text, shows a check for 1.5 s and says so each time, the same row twice included', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(() => Promise.resolve());
    setClipboard(writeText);
    render(<KeyValueList copyable items={items} />);
    const btn = screen.getByRole('button', { name: 'Copy Status code' });
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    expect(writeText.mock.calls).toEqual([['200']]);
    expect(btn.querySelector('.sg-copy-glyph')!.hasAttribute('data-done')).toBe(true);
    expect([status().textContent, document.activeElement, btn.getAttribute('aria-label')]).toEqual(['Copied', btn, 'Copy Status code']);
    const said = status().firstElementChild;
    await act(async () => { fireEvent.click(btn); });
    /* a new node, so a screen reader says it again */
    expect([status().textContent, status().firstElementChild === said]).toEqual(['Copied', false]);
    await act(async () => { vi.advanceTimersByTime(1499); });
    expect(btn.querySelector('.sg-copy-glyph')!.hasAttribute('data-done')).toBe(true);
    await act(async () => { vi.advanceTimersByTime(1); });
    expect([btn.querySelector('.sg-copy-glyph')!.hasAttribute('data-done'), status().textContent]).toEqual([false, '']);
  });
  it('a newer copy wins: an older write settling late changes nothing', async () => {
    let first!: () => void;
    const writeText = vi.fn().mockImplementationOnce(() => new Promise<void>((r) => { first = r; })).mockImplementation(() => Promise.resolve());
    setClipboard(writeText);
    render(<KeyValueList copyable items={items} />);
    const [a, b] = [screen.getByRole('button', { name: 'Copy Model' }), screen.getByRole('button', { name: 'Copy Tokens' })];
    await act(async () => { fireEvent.click(a); });
    await act(async () => { fireEvent.click(b); });
    await act(async () => { first(); });
    expect([a.querySelector('[data-done]'), b.querySelector('[data-done]') !== null]).toEqual([null, true]);
  });
  it('refused (or no clipboard): says so and offers the exact text, focused and selected; Escape goes back to the button', async () => {
    for (const writeText of [undefined, () => Promise.reject(new Error('denied'))]) {
      setClipboard(writeText);
      const { unmount } = render(<KeyValueList copyable items={items} />);
      const btn = screen.getByRole('button', { name: 'Copy Status code' });
      await act(async () => { fireEvent.click(btn); });
      const field = screen.getByRole('textbox', { name: 'Status code, to copy' }) as HTMLInputElement;
      expect([field.value, field.readOnly, document.activeElement, field.selectionStart, field.selectionEnd]).toEqual(['200', true, field, 0, 3]);
      expect(status().textContent).toBe('Could not copy. Copy it from the field under the value.');
      expect(btn.querySelector('[data-done]')).toBeNull();
      fireEvent.keyDown(field, { key: 'Escape' });
      expect([screen.queryByRole('textbox'), document.activeElement]).toEqual([null, btn]);
      unmount();
    }
  });
  it('text of several lines: the refused copy offers it in a text area, line breaks kept', async () => {
    setClipboard(undefined);
    render(<KeyValueList copyable items={[{ label: 'Body', value: 'a', copyText: 'a\nb' }]} />);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    const field = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect([field.tagName, field.value, field.selectionEnd - field.selectionStart]).toEqual(['TEXTAREA', 'a\nb', 3]);
  });
  it('an id of "1" and a second row without one: distinct keys, and feedback on the right row only', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    setClipboard(() => Promise.resolve());
    render(<KeyValueList copyable items={[{ id: '1', label: 'A', value: 'same' }, { label: 'B', value: 'same' }]} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy A' })); });
    expect(screen.getAllByRole('button').map((b) => b.querySelector('[data-done]') !== null)).toEqual([true, false]);
    expect(err.mock.calls.filter((c) => String(c[0]).includes('same key'))).toEqual([]);
    err.mockRestore();
  });
  it('a row removed and put back does not bring back its failure field', async () => {
    setClipboard(undefined);
    const { rerender } = render(<KeyValueList copyable items={items} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy Model' })); });
    rerender(<KeyValueList copyable items={items.slice(1)} />);
    await act(async () => {});
    rerender(<KeyValueList copyable items={items} />);
    expect(screen.queryByRole('textbox')).toBeNull();
  });
  it('an earlier check still goes while a newer copy waits; leaving an old field keeps the newer copy', async () => {
    vi.useFakeTimers();
    let release!: () => void;
    setClipboard(vi.fn().mockImplementationOnce(() => Promise.resolve()).mockImplementationOnce(() => new Promise<void>((r) => { release = r; })));
    render(<KeyValueList copyable items={items} />);
    const [a, b] = [screen.getByRole('button', { name: 'Copy Model' }), screen.getByRole('button', { name: 'Copy Tokens' })];
    await act(async () => { fireEvent.click(a); });
    await act(async () => { fireEvent.click(b); });
    await act(async () => { vi.advanceTimersByTime(1500); });
    expect(a.querySelector('[data-done]')).toBeNull();
    await act(async () => { release(); });
    expect(b.querySelector('[data-done]')).not.toBeNull();
    /* a refused copy's field left after another copy started: the other copy still lands */
    let late!: () => void;
    setClipboard(vi.fn().mockImplementationOnce(() => Promise.reject(new Error('no'))).mockImplementationOnce(() => new Promise<void>((r) => { late = r; })));
    await act(async () => { fireEvent.click(a); });
    const field = screen.getByRole('textbox');
    await act(async () => { fireEvent.click(b); });
    fireEvent.blur(field);
    await act(async () => { late(); });
    expect([b.querySelector('[data-done]') !== null, status().textContent]).toEqual([true, 'Copied']);
  });
  it('a pending copy whose row goes and comes back lands nowhere; removing another row keeps a newer pending copy', async () => {
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    const { rerender } = render(<KeyValueList copyable items={items} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy Model' })); });
    rerender(<KeyValueList copyable items={items.slice(1)} />);
    await act(async () => {});
    rerender(<KeyValueList copyable items={items} />);
    await act(async () => { reject(new Error('no')); });
    expect([screen.queryByRole('textbox'), status().textContent]).toEqual([null, '']);
    /* A shows a check, B is pending, A's row goes (rows with ids, so B keeps its identity): B still lands */
    const keyed = items.map((it) => ({ ...it, id: it.label }));
    rerender(<KeyValueList copyable items={keyed} />);
    let release!: () => void;
    setClipboard(vi.fn().mockImplementationOnce(() => Promise.resolve()).mockImplementationOnce(() => new Promise<void>((r) => { release = r; })));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy Model' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy Tokens' })); });
    rerender(<KeyValueList copyable items={keyed.slice(1)} />);
    await act(async () => { release(); });
    expect([screen.getByRole('button', { name: 'Copy Tokens' }).querySelector('[data-done]') !== null, status().textContent]).toEqual([true, 'Copied']);
  });
  it('refused after the focus moved on: the field is shown but does not take the focus', async () => {
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    render(<><KeyValueList copyable items={items} /><button>elsewhere</button></>);
    const btn = screen.getByRole('button', { name: 'Copy Model' });
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    screen.getByRole('button', { name: 'elsewhere' }).focus();
    await act(async () => { reject(new Error('no')); });
    expect([screen.getByRole('textbox') !== null, document.activeElement?.textContent]).toEqual([true, 'elsewhere']);
    /* pressed again and refused again: a new field, which takes the focus this time */
    setClipboard(undefined);
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    const field = screen.getByRole('textbox') as HTMLInputElement;
    expect([document.activeElement, field.selectionEnd! - field.selectionStart!]).toEqual([field, 4]);
  });
  it('refused after a click on blank space (the focus left the button for the page): the focus stays put', async () => {
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    render(<KeyValueList copyable items={items} />);
    const btn = screen.getByRole('button', { name: 'Copy Model' });
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    btn.blur();
    await act(async () => { reject(new Error('no')); });
    expect([screen.getByRole('textbox') !== null, document.activeElement]).toEqual([true, document.body]);
  });
  it('refused inside a shadow root after the focus moved to another control there: the field does not take the focus', async () => {
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    const host = document.createElement('div'); document.body.append(host);
    const root = host.attachShadow({ mode: 'open' }), mount = document.createElement('div'); root.append(mount);
    render(<><KeyValueList copyable items={items} /><input aria-label="elsewhere" /></>, { container: mount });
    const btn = root.querySelector('button')!, other = root.querySelector('input')!;
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    other.focus();
    await act(async () => { reject(new Error('no')); });
    expect([root.querySelector('.sg-kv__field') !== null, root.activeElement]).toEqual([true, other]);
    host.remove();
  });
  it('refused inside a closed shadow root after the focus moved to another control there: the field does not take the focus', async () => {
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    const host = document.createElement('div'); document.body.append(host);
    const root = host.attachShadow({ mode: 'closed' }), mount = document.createElement('div'); root.append(mount);
    render(<><KeyValueList copyable items={items} /><input aria-label="elsewhere" /></>, { container: mount });
    const btn = root.querySelector('button')!, other = root.querySelector('input')!;
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    other.focus();
    await act(async () => { reject(new Error('no')); });
    expect([root.querySelector('.sg-kv__field') !== null, root.activeElement]).toEqual([true, other]);
    host.remove();
  });
  it('ids and labels that look alike do not share feedback; copyText "" means nothing to copy', async () => {
    setClipboard(() => Promise.resolve());
    render(<KeyValueList copyable items={[{ id: 'x\ny', label: 'z', value: 'one' }, { id: 'x', label: 'y\nz', value: 'one' }, { label: 'E', value: 'v', copyText: '' }]} />);
    const [a, b] = screen.getAllByRole('button');
    await act(async () => { fireEvent.click(a); });
    expect([a.querySelector('[data-done]') !== null, b.querySelector('[data-done]') !== null, screen.getAllByRole('button').length]).toEqual([true, false, 2]);
  });
  it('the field goes when focus leaves it, and when its row goes', async () => {
    setClipboard(undefined);
    const { rerender } = render(<KeyValueList copyable items={items} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy Model' })); });
    fireEvent.blur(screen.getByRole('textbox'));
    expect(screen.queryByRole('textbox')).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy Model' })); });
    rerender(<KeyValueList copyable items={items.slice(1)} />);
    expect([screen.queryByRole('textbox'), status().textContent]).toEqual([null, '']);
  });
});

describe('KeyValueList: words', () => {
  it('Korean from the theme, the list’s own locale, then its own words', () => {
    const { rerender } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><KeyValueList copyable items={items.slice(0, 1).concat({ label: '오류', value: null })} /></ThemeProvider>);
    expect(screen.getByRole('button').getAttribute('aria-label')).toBe('Model 복사');
    expect(document.querySelector('.sg-visually-hidden:not([role])')!.textContent).toBe('없음');
    rerender(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><KeyValueList locale="en-GB" copyable items={items.slice(0, 1)} /></ThemeProvider>);
    expect(screen.getByRole('button').getAttribute('aria-label')).toBe('Copy Model');
    rerender(<KeyValueList copyable labels={{ copy: (l) => `Copy the ${l.toLowerCase()}`, empty: 'n/a' }} items={items.slice(0, 1).concat({ label: 'E', value: null })} />);
    expect([screen.getByRole('button').getAttribute('aria-label'), screen.getByText('n/a').textContent]).toEqual(['Copy the model', 'n/a']);
  });
});

describe('KeyValueList: a value that is cut', () => {
  it('without ResizeObserver, a cut value still becomes a button and nothing throws (R-167)', () => {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { width: this.classList.contains('sg-kv__probe') ? 500 : 100 } as DOMRect;
    });
    const RO = globalThis.ResizeObserver;
    delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
    try {
      const { unmount } = render(<KeyValueList overflow="truncate" items={[{ label: 'Trace', value: '00-9a1f3c7e5b2d4086' }]} />);
      expect(document.querySelector('button.sg-kv__more')).not.toBeNull();
      unmount();
    } finally { rect.mockRestore(); globalThis.ResizeObserver = RO; }
  });
  /* jsdom has no layout: a list as wide as `room`, and every one-line copy of a value 500 px wide */
  const layout = (room: { w: number }) => {
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { width: this.classList.contains('sg-kv__probe') ? 500 : room.w } as DOMRect;
    });
    const RO = globalThis.ResizeObserver, seen: (() => void)[] = [];
    globalThis.ResizeObserver = class { constructor(cb: () => void) { seen.push(cb); } observe() {} disconnect() {} unobserve() {} } as unknown as typeof ResizeObserver;
    return { resize: (w: number) => act(() => { room.w = w; seen.forEach((cb) => cb()); }), restore: () => { rect.mockRestore(); globalThis.ResizeObserver = RO; } };
  };
  it('a string or number cut to one line becomes a button that opens it in place, described "Show in full"; a node always wraps', () => {
    const l = layout({ w: 100 });
    try {
      render(<KeyValueList overflow="truncate" items={[{ label: 'Trace', value: '00-9a1f3c7e5b2d4086' }, { label: 'Node', value: <i>a long node</i> }]} />);
      const more = screen.getByRole('button', { name: '00-9a1f3c7e5b2d4086' });
      expect([more.getAttribute('aria-expanded'), document.getElementById(more.getAttribute('aria-describedby')!)!.textContent]).toEqual(['false', 'Show in full']);
      fireEvent.click(more);
      expect([more.getAttribute('aria-expanded'), more.hasAttribute('aria-describedby'), document.querySelectorAll('.sg-kv__value--truncate').length]).toEqual(['true', false, 1]);
      fireEvent.click(more);
      expect(more.getAttribute('aria-expanded')).toBe('false');
    } finally { l.restore(); }
  });
  it('open, then wide enough: it closes and is text again; with the focus it stays a button until the focus leaves', () => {
    const l = layout({ w: 100 });
    try {
      render(<KeyValueList overflow="truncate" items={[{ label: 'Trace', value: '00-9a1f3c7e5b2d4086' }]} />);
      const more = screen.getByRole('button');
      fireEvent.click(more);
      l.resize(600);
      expect(screen.queryByRole('button')).toBeNull();
      l.resize(100);
      const again = screen.getByRole('button');
      again.focus(); fireEvent.focus(again);
      l.resize(600);
      expect([screen.queryByRole('button'), document.activeElement]).toEqual([again, again]);
      /* fits now: pressing it opens nothing and it offers nothing */
      fireEvent.click(again);
      expect([again.hasAttribute('aria-expanded'), again.hasAttribute('aria-describedby')]).toEqual([false, false]);
      fireEvent.blur(again);
      expect(screen.queryByRole('button')).toBeNull();
    } finally { l.restore(); }
  });
  it('not cut: plain text, no button', () => {
    render(<KeyValueList overflow="truncate" items={[{ label: 'a', value: 'short' }]} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('KeyValueList server rendering', () => {
  it('the same markup on the server and in hydration, copy buttons and their names included', async () => {
    const el = createElement(KeyValueList, { copyable: true, overflow: 'truncate', items });
    const html = renderToString(el);
    expect(html).toContain('aria-label="Copy Model"');
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    await act(async () => root!.unmount());
    host.remove();
  });
});
