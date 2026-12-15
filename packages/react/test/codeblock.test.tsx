/* Code and CodeBlock (#10): the markup and names, the code kept exactly as given and copied as it is, what is said
   after a copy or a refused one (the code then selected where it is), the wrap toggle controlled and not, the words in
   each language, and server rendering. Scrolling, wrapping and the head's layout are measured in the browser in
   tests/e2e/spec/code.spec.mjs. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { createElement, createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { Code, CodeBlock, ThemeProvider, createTheme } from '../src';

const status = () => document.querySelector('[role=status]')!;
const setClipboard = (writeText: ((t: string) => Promise<void>) | undefined) =>
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText ? { writeText } : undefined });
afterEach(() => { setClipboard(undefined); vi.useRealTimers(); });

/* tabs, a blank line, spaces at the ends and a final newline: all of it is the code */
const exact = '\tif (a) {\n\n    b();  \n\t}\n';

describe('Code', () => {
  it('a code element with its class, its ref and its options', () => {
    const ref = createRef<HTMLElement>();
    render(<p>Pass <Code ref={ref} className="x" title="t">locale</Code>.</p>);
    expect([ref.current!.tagName, ref.current!.className, ref.current!.title, ref.current!.textContent]).toEqual(['CODE', 'sg-code x', 't', 'locale']);
  });
});

describe('CodeBlock: the call with nothing set', () => {
  it('a figure: no head, the copy button beside a focusable code area named "Code" holding the code exactly', () => {
    const ref = createRef<HTMLElement>();
    const { container } = render(<CodeBlock ref={ref} code={exact} />);
    const fig = container.querySelector('figure')!;
    expect(ref.current).toBe(fig);
    expect(fig.className).toBe('sg-codeblock');
    /* the buttons, whose room a label would keep: the block's own count, over one passed in */
    expect(fig.style.getPropertyValue('--_actions')).toBe('1');
    /* code runs left to right in a right-to-left page */
    expect(fig.querySelector('pre')!.getAttribute('dir')).toBe('ltr');
    expect(fig.querySelector('figcaption')).toBeNull();
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Copy code']);
    const pre = screen.getByRole('group', { name: 'Code' });
    expect([pre.tagName, pre.tabIndex, pre.firstElementChild!.tagName]).toEqual(['PRE', 0, 'CODE']);
    expect(pre.textContent).toBe(exact);
    expect(fig.hasAttribute('data-wrap')).toBe(false);
    expect(status().textContent).toBe('');
  });
  it('a label names the figure’s caption and the code area; the icon is decorative', () => {
    render(<CodeBlock code="{}" label="JSON" icon={<svg data-testid="i" />} />);
    const caption = document.querySelector('figcaption')!;
    expect([caption.textContent, caption.querySelector('[aria-hidden=true]')!.contains(screen.getByTestId('i'))]).toEqual(['JSON', true]);
    const pre = screen.getByRole('group', { name: 'JSON' });
    expect([pre.getAttribute('aria-labelledby'), pre.hasAttribute('aria-label')]).toEqual([caption.id, false]);
  });
  it('a head only with a label: none without one, with buttons or not; one with a label and no buttons', () => {
    const { container, rerender } = render(<CodeBlock code="x" copyable={false} style={{ ['--_actions' as string]: 3 }} />);
    expect([container.querySelector('figure')!.className, screen.queryAllByRole('button')]).toEqual(['sg-codeblock', []]);
    /* no buttons, whatever count was passed in */
    expect(container.querySelector('figure')!.style.getPropertyValue('--_actions')).toBe('0');
    rerender(<CodeBlock code="" />);
    expect([container.querySelector('figure')!.className, screen.queryAllByRole('button'), screen.getByRole('group').textContent]).toEqual(['sg-codeblock', [], '']);
    rerender(<CodeBlock code="x" showWrapToggle />);
    expect([container.querySelector('figure')!.className, screen.queryAllByRole('button').length]).toEqual(['sg-codeblock', 2]);
    rerender(<CodeBlock code="" label="Log" />);
    expect([container.querySelector('figure')!.className, screen.queryAllByRole('button')]).toEqual(['sg-codeblock sg-codeblock--head', []]);
  });
  /* written as a variable the stylesheet takes the rims (and the head's line) from, so the code area, rims included,
     is as tall as maxHeight (packages/core/test/codeblock-rim-css.test.ts) */
  it('maxHeight: a number is px, a string is as given', () => {
    const { rerender } = render(<CodeBlock code="x" maxHeight={240} />);
    expect(screen.getByRole('group').style.getPropertyValue('--_max-h')).toBe('240px');
    rerender(<CodeBlock code="x" maxHeight="50vh" />);
    expect(screen.getByRole('group').style.getPropertyValue('--_max-h')).toBe('50vh');
    /* a keyword cannot take the rims off: given as max-height itself */
    rerender(<CodeBlock code="x" maxHeight="inherit" />);
    expect([screen.getByRole('group').style.maxHeight, screen.getByRole('group').style.getPropertyValue('--_max-h')]).toEqual(['inherit', '']);
    /* nor a var(), whose value may be one; a bare zero is a length */
    rerender(<CodeBlock code="x" maxHeight="var(--cap, 0)" />);
    expect([screen.getByRole('group').style.maxHeight, screen.getByRole('group').style.getPropertyValue('--_max-h')]).toEqual(['var(--cap, 0)', '']);
    rerender(<CodeBlock code="x" maxHeight="0" />);
    expect(screen.getByRole('group').style.getPropertyValue('--_max-h')).toBe('0px');
    rerender(<CodeBlock code="x" maxHeight="0e0" />);
    expect(screen.getByRole('group').style.getPropertyValue('--_max-h')).toBe('0px');
    rerender(<CodeBlock code="x" maxHeight="min(50vh, 30rem)" />);
    expect(screen.getByRole('group').style.getPropertyValue('--_max-h')).toBe('min(50vh, 30rem)');
    rerender(<CodeBlock code="x" maxHeight="calc-size(max-content, min(size, 200px))" />);
    expect(screen.getByRole('group').style.getPropertyValue('--_max-h')).toBe('');
  });
  it('highlighted: the app’s markup inside the block’s own code element; the copy still writes code', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    setClipboard(writeText);
    render(<CodeBlock code={'"a": 1'} highlighted={<><span className="k">"a"</span>: 1</>} />);
    const code = screen.getByRole('group').firstElementChild!;
    expect([code.tagName, code.querySelector('.k')!.textContent, code.textContent]).toEqual(['CODE', '"a"', '"a": 1']);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    expect(writeText.mock.calls).toEqual([['"a": 1']]);
  });
});

describe('CodeBlock: copying', () => {
  it('writes the code exactly, shows a check for 1.5 s and says so each time', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(() => Promise.resolve());
    setClipboard(writeText);
    render(<CodeBlock code={exact} />);
    const btn = screen.getByRole('button', { name: 'Copy code' });
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    expect(writeText.mock.calls).toEqual([[exact]]);
    expect([btn.querySelector('.sg-copy-glyph')!.hasAttribute('data-done'), status().textContent, document.activeElement]).toEqual([true, 'Copied', btn]);
    const said = status().firstElementChild;
    await act(async () => { fireEvent.click(btn); });
    expect([status().textContent, status().firstElementChild === said]).toEqual(['Copied', false]);
    await act(async () => { vi.advanceTimersByTime(1500); });
    expect([btn.querySelector('.sg-copy-glyph')!.hasAttribute('data-done'), status().textContent]).toEqual([false, '']);
  });
  it('new code: the check and what was said go with the old code, and do not come back with it', async () => {
    setClipboard(() => Promise.resolve());
    const { rerender } = render(<CodeBlock code="a" />);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    rerender(<CodeBlock code="b" />);
    expect([screen.getByRole('button').querySelector('[data-done]'), status().textContent]).toEqual([null, '']);
    rerender(<CodeBlock code="a" />);
    expect([screen.getByRole('button').querySelector('[data-done]'), status().textContent]).toEqual([null, '']);
  });
  it('a refused copy of code that changed and changed back is forgotten, settled or pending: no focus, no selection', async () => {
    /* settled: refused for A, then B, then A again with the focus on the button */
    setClipboard(undefined);
    const { rerender, unmount } = render(<CodeBlock code="A" />);
    const btn = screen.getByRole('button');
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    rerender(<CodeBlock code="B" />);
    btn.focus(); window.getSelection()!.removeAllRanges();
    rerender(<CodeBlock code="A" />);
    expect([status().textContent, document.activeElement, window.getSelection()!.toString()]).toEqual(['', btn, '']);
    unmount();
    /* pending: pressed for A, then B and A again, and only then refused */
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    const again = render(<CodeBlock code="A" />);
    const b2 = screen.getByRole('button');
    b2.focus();
    await act(async () => { fireEvent.click(b2); });
    again.rerender(<CodeBlock code="B" />);
    again.rerender(<CodeBlock code="A" />);
    await act(async () => { reject(new Error('no')); });
    expect([status().textContent, document.activeElement, window.getSelection()!.toString()]).toEqual(['', b2, '']);
  });
  it('refused inside a shadow root after the focus moved to another control there: neither focus nor selection is taken', async () => {
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    const host = document.createElement('div'); document.body.append(host);
    const root = host.attachShadow({ mode: 'open' }), mount = document.createElement('div'); root.append(mount);
    render(<><CodeBlock code="abc" /><input aria-label="elsewhere" /></>, { container: mount });
    const btn = root.querySelector('button')!, field = root.querySelector('input')!;
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    field.focus();
    await act(async () => { reject(new Error('no')); });
    expect([root.activeElement, window.getSelection()!.toString()]).toEqual([field, '']);
    host.remove();
  });
  it('refused inside a closed shadow root after the focus moved to another control there: neither focus nor selection is taken', async () => {
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    const host = document.createElement('div'); document.body.append(host);
    const root = host.attachShadow({ mode: 'closed' }), mount = document.createElement('div'); root.append(mount);
    render(<><CodeBlock code="abc" /><input aria-label="elsewhere" /></>, { container: mount });
    const btn = root.querySelector('button')!, field = root.querySelector('input')!;
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    field.focus();
    await act(async () => { reject(new Error('no')); });
    expect([root.activeElement, window.getSelection()!.toString()]).toEqual([field, '']);
    host.remove();
  });
  /* (the selection itself is the browser's: the DOM standard has selections ignore shadow trees, as jsdom does, while
     Chromium and WebKit select there; selectAllChildren is the call WebKit honours) */
  it('refused inside a shadow root with the focus still on the button: the code area takes the focus', async () => {
    setClipboard(undefined);
    const host = document.createElement('div'); document.body.append(host);
    const root = host.attachShadow({ mode: 'open' }), mount = document.createElement('div'); root.append(mount);
    render(<CodeBlock code="abc" />, { container: mount });
    const btn = root.querySelector('button')!;
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    expect(root.activeElement).toBe(root.querySelector('pre'));
    host.remove();
  });
  it('a block in a shadow root inside a closed one, the focus moving between two controls of the closed one: nothing taken', async () => {
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    const outer = document.createElement('div'); document.body.append(outer);
    const closed = outer.attachShadow({ mode: 'closed' }), a = document.createElement('input'), inner = document.createElement('div'), b = document.createElement('input');
    closed.append(a, inner, b);
    const root = inner.attachShadow({ mode: 'open' }), mount = document.createElement('div'); root.append(mount);
    render(<CodeBlock code="abc" />, { container: mount });
    a.focus();
    await act(async () => { fireEvent.click(root.querySelector('button')!); });
    b.focus();
    await act(async () => { reject(new Error('no')); });
    expect(closed.activeElement).toBe(b);
    outer.remove();
  });
  it('the focus moving between two controls in a same-origin frame: the refusal takes nothing', async () => {
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    const frame = document.createElement('iframe'); document.body.append(frame);
    const fd = frame.contentDocument!, a = fd.createElement('input'), b = fd.createElement('input'); fd.body.append(a, b);
    render(<CodeBlock code="abc" />);
    a.focus();
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    b.focus();
    await act(async () => { reject(new Error('no')); });
    expect([fd.activeElement, window.getSelection()!.toString()]).toEqual([b, '']);
    frame.remove();
  });
  it('a block inside a shadow root, the focus moving between two controls outside it: the refusal takes nothing', async () => {
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    const host = document.createElement('div'), a = document.createElement('input'), b = document.createElement('input');
    document.body.append(a, host, b);
    const root = host.attachShadow({ mode: 'open' }), mount = document.createElement('div'); root.append(mount);
    render(<CodeBlock code="abc" />, { container: mount });
    a.focus();
    await act(async () => { fireEvent.click(root.querySelector('button')!); });
    b.focus();
    await act(async () => { reject(new Error('no')); });
    expect([document.activeElement, window.getSelection()!.toString()]).toEqual([b, '']);
    host.remove(); a.remove(); b.remove();
  });
  it('refused (or no clipboard): says so, and the code is selected where it is, the code area focused', async () => {
    for (const writeText of [undefined, () => Promise.reject(new Error('denied'))]) {
      setClipboard(writeText);
      const { unmount } = render(<CodeBlock code={exact} label="TS" />);
      const btn = screen.getByRole('button', { name: 'Copy code' });
      btn.focus();
      await act(async () => { fireEvent.click(btn); });
      const pre = screen.getByRole('group', { name: 'TS' });
      expect(status().textContent).toBe('Could not copy. You can select the code and copy it yourself.');
      expect([document.activeElement, window.getSelection()!.toString(), btn.querySelector('[data-done]')]).toEqual([pre, exact, null]);
      window.getSelection()!.removeAllRanges();
      unmount();
    }
  });
  it('refused after the focus moved on: said, but neither the focus nor the selection is taken', async () => {
    let reject!: (e: Error) => void;
    setClipboard(vi.fn().mockImplementationOnce(() => new Promise<void>((_, r) => { reject = r; })));
    render(<><CodeBlock code="abc" /><input aria-label="elsewhere" defaultValue="typed" /></>);
    const btn = screen.getByRole('button');
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    const field = screen.getByRole('textbox', { name: 'elsewhere' });
    field.focus();
    await act(async () => { reject(new Error('no')); });
    expect([status().textContent !== '', document.activeElement, window.getSelection()!.toString()]).toEqual([true, field, '']);
  });
  it('copyable false: no button, even with a label', () => {
    render(<CodeBlock code="x" label="Log" copyable={false} />);
    expect(screen.queryAllByRole('button')).toEqual([]);
  });
});

describe('CodeBlock: wrapping', () => {
  it('uncontrolled: the toggle is pressed or not, and the block wraps with it; defaultWrap starts it wrapped', () => {
    const onWrapChange = vi.fn();
    const { container, unmount } = render(<CodeBlock code="x" showWrapToggle onWrapChange={onWrapChange} />);
    const fig = container.querySelector('figure')!;
    const toggle = screen.getByRole('button', { name: 'Wrap lines' });
    expect([toggle.getAttribute('aria-pressed'), fig.hasAttribute('data-wrap')]).toEqual(['false', false]);
    /* the toggle comes before the copy button */
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Wrap lines', 'Copy code']);
    fireEvent.click(toggle);
    expect([toggle.getAttribute('aria-pressed'), fig.hasAttribute('data-wrap'), onWrapChange.mock.calls]).toEqual(['true', true, [[true]]]);
    unmount();
    render(<CodeBlock code="x" defaultWrap />);
    expect([document.querySelector('figure')!.hasAttribute('data-wrap'), screen.queryByRole('button', { name: 'Wrap lines' })]).toEqual([true, null]);
  });
  it('controlled: the toggle asks, the prop decides', () => {
    const onWrapChange = vi.fn();
    const { container, rerender } = render(<CodeBlock code="x" wrap={false} showWrapToggle onWrapChange={onWrapChange} />);
    const toggle = screen.getByRole('button', { name: 'Wrap lines' });
    fireEvent.click(toggle);
    expect([onWrapChange.mock.calls, container.querySelector('figure')!.hasAttribute('data-wrap')]).toEqual([[[true]], false]);
    rerender(<CodeBlock code="x" wrap showWrapToggle onWrapChange={onWrapChange} />);
    expect([toggle.getAttribute('aria-pressed'), container.querySelector('figure')!.hasAttribute('data-wrap')]).toEqual(['true', true]);
  });
});

describe('CodeBlock: words', () => {
  it('Korean from the theme, the block’s own locale, then its own words', async () => {
    setClipboard(undefined);
    const ko = createTheme({ locale: 'ko-KR' });
    const { rerender } = render(<ThemeProvider theme={ko}><CodeBlock code="x" showWrapToggle /></ThemeProvider>);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['줄바꿈', '코드 복사']);
    expect(screen.getByRole('group', { name: '코드' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: '코드 복사' })); });
    expect(status().textContent).toBe('복사하지 못했습니다. 코드를 선택해 직접 복사하세요.');
    rerender(<ThemeProvider theme={ko}><CodeBlock code="y" locale="en-GB" showWrapToggle /></ThemeProvider>);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Wrap lines', 'Copy code']);
    setClipboard(() => Promise.resolve());
    rerender(<CodeBlock code="z" showWrapToggle labels={{ copy: 'Copy the query', wrap: 'Soft wrap', code: 'Query', copied: 'Query copied' }} />);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Soft wrap', 'Copy the query']);
    expect(screen.getByRole('group', { name: 'Query' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy the query' })); });
    expect(status().textContent).toBe('Query copied');
    window.getSelection()!.removeAllRanges();
  });
});

describe('CodeBlock server rendering', () => {
  it('carriage returns and a NUL, which HTML parsing changes, are put back on hydration: a refused copy selects the very text', async () => {
    setClipboard(undefined);
    const crlf = 'a\r\nb\rc\u0000d\n';
    const el = createElement(CodeBlock, { code: crlf });
    const host = document.createElement('div'); host.innerHTML = renderToString(el); document.body.append(host);
    /* the server markup, parsed, reads otherwise */
    expect(host.querySelector('code')!.textContent).not.toBe(crlf);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect([errors, host.querySelector('code')!.textContent]).toEqual([[], crlf]);
    const btn = host.querySelector('button')!;
    btn.focus();
    await act(async () => { fireEvent.click(btn); });
    expect(window.getSelection()!.toString()).toBe(crlf);
    window.getSelection()!.removeAllRanges();
    await act(async () => root!.unmount());
    host.remove();
  });
  it('plain code is text, HTML and carriage returns included, in a client render and its updates', () => {
    const { container, rerender } = render(<CodeBlock code={'<b>&amp;</b>\r\n'} />);
    expect([container.querySelector('code b'), container.querySelector('code')!.textContent]).toEqual([null, '<b>&amp;</b>\r\n']);
    rerender(<CodeBlock code={'<b>x</b>'} />);
    expect([container.querySelector('code b'), container.querySelector('code')!.textContent]).toEqual([null, '<b>x</b>']);
    rerender(<CodeBlock code={'x'} highlighted={<i>x</i>} />);
    expect(container.querySelector('code')!.innerHTML).toBe('<i>x</i>');
  });
  it('the same markup on the server and in hydration, buttons and names included', async () => {
    const el = createElement(CodeBlock, { code: exact, label: 'TS', showWrapToggle: true, maxHeight: 200 });
    const html = renderToString(el);
    expect(html).toContain('aria-label="Copy code"');
    expect(html).toContain('aria-label="Wrap lines"');
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    expect(host.querySelector('pre')!.textContent).toBe(exact);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    await act(async () => root!.unmount());
    host.remove();
  });
});
