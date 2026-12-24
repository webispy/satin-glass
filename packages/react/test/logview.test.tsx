/* LogView (#25): the bare call (a region named "Log", Search, Wrap and Copy, numbers hidden from screen readers: one
   gutter column not wrapped (#253), one per row wrapped); every line drawn up to 200, the last 50 on the server above
   that, with no spacer, hydrating cleanly; the name's precedence; Korean by locale; Copy writes every line as a
   snapshot and, refused, offers that text; no Copy without lines; search by occurrence, said with its line, Enter and
   Shift+Enter cycling, Escape back to the Search button, Ctrl/Cmd+F inside the log; End asks to follow (again after a
   decline); Show all lines; the wrap toggle; searching İ, a rewritten last line, Enter before a query settles,
   counting through trims, stable rows, Escape from the buttons, searchable turned off; huge line numbers wrapped. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { act } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { LogView, ThemeProvider, createTheme } from '../src';

const lines = (n: number, f = (i: number) => `line ${i}`) => Array.from({ length: n }, (_, i) => f(i + 1));
const clip = (writeText?: (t: string) => Promise<void>) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText ? { writeText } : undefined });
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 200)); });

afterEach(() => { cleanup(); clip(undefined); });

describe('LogView', () => {
  it('shows 15 whole lines by default, or as much as `maxHeight` says (#609 R-113)', () => {
    const h = (el: Element) => (el.querySelector('.sg-logview__scroll') as HTMLElement).style.maxHeight;
    expect(h(render(<LogView lines={lines(40)} />).container)).toBe('308px');
    expect(h(render(<LogView lines={lines(40)} maxHeight={320} />).container)).toBe('320px');
  });
  it('the bare call: a region named "Log" with Search, Wrap and Copy, numbers hidden from screen readers', () => {
    const { container } = render(<LogView lines={['a', 'b\tc', '']} />);
    const region = screen.getByRole('region', { name: 'Log' });
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.getAttribute('dir')).toBe('ltr');
    expect(screen.getByRole('button', { name: 'Search log' }).getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('button', { name: 'Wrap lines' }).getAttribute('aria-pressed')).toBe('false');
    screen.getByRole('button', { name: 'Copy log' });
    const rows = container.querySelectorAll('.sg-logview__line');
    expect(rows.length).toBe(3);
    /* not wrapped, the numbers are one column beside the rows, hidden from screen readers; the rows hold the text */
    const gutter = container.querySelector('.sg-logview__gutter')!;
    expect(gutter.getAttribute('aria-hidden')).toBe('true');
    expect([...gutter.querySelectorAll('.sg-logview__num')].map((x) => x.textContent)).toEqual(['1', '2', '3']);
    expect(rows[1].querySelector('.sg-logview__num')).toBeNull();
    expect(rows[1].textContent).toBe('b\tc');
  });

  it('wrapped, each row carries its own number, hidden from screen readers; no gutter column', () => {
    const { container } = render(<LogView lines={['a', 'b']} defaultWrap firstLine={7} />);
    expect(container.querySelector('.sg-logview__gutter')).toBeNull();
    const num = container.querySelector('[data-line="8"] .sg-logview__num')!;
    expect(num.textContent).toBe('8');
    expect(num.getAttribute('aria-hidden')).toBe('true');
  });

  it('windowed, the gutter holds the numbers of the mounted rows, with the same spacers', () => {
    const { container } = render(<LogView lines={lines(5000)} />);
    const rows = [...container.querySelectorAll('.sg-logview__line')].map((r) => r.getAttribute('data-line'));
    const nums = [...container.querySelectorAll('.sg-logview__gutter .sg-logview__num')].map((x) => x.textContent);
    expect(nums).toEqual(rows);
    const pads = (sel: string) => [...container.querySelectorAll(`${sel} > .sg-logview__spacer`)].map((x) => (x as HTMLElement).style.height);
    expect(pads('.sg-logview__gutter')).toEqual(pads('.sg-logview__rows'));
  });

  it('every line shown, the numbers follow appends and trims in step with the rows', () => {
    const { container, rerender } = render(<LogView lines={lines(130)} firstLine={60} />);
    const same = () => {
      const rows = [...container.querySelectorAll('.sg-logview__line')].map((r) => r.getAttribute('data-line'));
      expect([...container.querySelectorAll('.sg-logview__gutter .sg-logview__num')].map((x) => x.textContent)).toEqual(rows);
      return rows;
    };
    expect(same()).toHaveLength(130);
    rerender(<LogView lines={lines(130).slice(5).concat(['x', 'y', 'z'])} firstLine={65} />);
    const rows = same();
    expect([rows[0], rows.at(-1)]).toEqual(['65', '192']);
  });

  it('the gutter numbers a log that starts below zero, across a block boundary', () => {
    const { container } = render(<LogView lines={lines(70)} firstLine={-66} />);
    const nums = [...container.querySelectorAll('.sg-logview__gutter .sg-logview__num')].map((x) => Number(x.textContent));
    expect(nums).toEqual(Array.from({ length: 70 }, (_, i) => i - 66));
  });

  it('draws every line up to 200; above that, the last 50 on the server with no spacer, hydrating cleanly', async () => {
    const few = render(<LogView lines={lines(200)} />);
    expect(few.container.querySelectorAll('.sg-logview__line').length).toBe(200);
    few.unmount();
    const el = <LogView lines={lines(5000)} />;
    const html = renderToString(el);
    const host = document.createElement('div');
    host.innerHTML = html;
    const rows = host.querySelectorAll('.sg-logview__line');
    expect(rows.length).toBe(50);
    expect(rows[0].getAttribute('data-line')).toBe('4951');
    expect(host.querySelector('.sg-logview__spacer')).toBeNull();
    document.body.appendChild(host);
    const errors = vi.fn();
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: errors }); });
    expect(errors).not.toHaveBeenCalled();
    expect(host.querySelector('[data-line="5000"]')).not.toBeNull();
    act(() => root.unmount());
    host.remove();
  });

  it('up to 200 lines, and with virtualize={false}, the server renders every line, hydrating cleanly', async () => {
    for (const el of [<LogView lines={lines(150)} />, <LogView lines={lines(300)} virtualize={false} />]) {
      const host = document.createElement('div');
      host.innerHTML = renderToString(el);
      const count = host.querySelectorAll('.sg-logview__line').length;
      expect(count).toBe(el.props.lines.length);
      document.body.appendChild(host);
      const errors = vi.fn();
      let root!: ReturnType<typeof hydrateRoot>;
      await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: errors }); });
      expect(errors).not.toHaveBeenCalled();
      expect(host.querySelectorAll('.sg-logview__line').length).toBe(count);
      act(() => root.unmount());
      host.remove();
    }
  });

  it('numbers from firstLine', () => {
    const { container } = render(<LogView lines={['x', 'y']} firstLine={41} />);
    expect([...container.querySelectorAll('.sg-logview__num')].map((n) => n.textContent)).toEqual(['41', '42']);
  });

  it('is named by aria-labelledby, then aria-label, then label', () => {
    const { rerender } = render(<LogView lines={['a']} label="Build" />);
    screen.getByRole('region', { name: 'Build' });
    expect(screen.getByText('Build').className).toContain('sg-logview__title');
    rerender(<LogView lines={['a']} label="Build" aria-label="Output of step 2" />);
    screen.getByRole('region', { name: 'Output of step 2' });
    rerender(<><span id="ext">Server log</span><LogView lines={['a']} label="Build" aria-labelledby="ext" /></>);
    screen.getByRole('region', { name: 'Server log' });
  });

  it('speaks Korean by locale', () => {
    render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><LogView lines={['a']} /></ThemeProvider>);
    screen.getByRole('region', { name: '로그' });
    screen.getByRole('button', { name: '로그 검색' });
    screen.getByRole('button', { name: '줄바꿈' });
    screen.getByRole('button', { name: '로그 복사' });
  });

  it('copies every line, as they were at the press, joined with line feeds', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    clip(writeText);
    const all = lines(5000);
    all[10] = '\tindented  ';
    all[11] = '';
    const { rerender } = render(<LogView lines={all} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy log' })); });
    rerender(<LogView lines={[...all, 'later']} />);
    expect(writeText).toHaveBeenCalledWith(all.join('\n'));
    expect(document.querySelector('.sg-logview [role="status"][aria-atomic="true"]:last-child')!.textContent).toBe('Copied');
  });

  it('refused, offers the same text in a field to copy by hand; no Copy without lines', async () => {
    clip(() => Promise.reject(new Error('no')));
    const { rerender } = render(<LogView lines={['one', 'two']} />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Copy log' })); });
    const field = screen.getByRole('textbox', { name: 'Log text to copy' }) as HTMLTextAreaElement;
    expect(field.value).toBe('one\ntwo');
    rerender(<LogView lines={[]} />);
    expect(screen.queryByRole('button', { name: 'Copy log' })).toBeNull();
  });

  it('searches every line by occurrence, says the hit and its line, and cycles', async () => {
    render(<LogView lines={['an error', 'fine', 'Error, error']} defaultFollow={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Search log' }));
    const field = screen.getByRole('searchbox', { name: 'Search log' });
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: 'ERROR' } });
    await settle();
    const status = () => document.querySelector('.sg-logview > [role="status"]')!.textContent;
    expect(document.querySelectorAll('mark').length).toBe(3);
    expect(status()).toBe('1 of 3, line 1');
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(status()).toBe('2 of 3, line 3');
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(status()).toBe('1 of 3, line 1');
    fireEvent.keyDown(field, { key: 'Enter', shiftKey: true });
    expect(status()).toBe('3 of 3, line 3');
    expect(document.querySelector('mark[data-active]')!.textContent).toBe('error');
    fireEvent.change(field, { target: { value: 'nothing' } });
    await settle();
    expect(status()).toBe('No matches');
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Search log' }));
    expect(document.querySelectorAll('mark').length).toBe(0);
  });

  const status = () => document.querySelector('.sg-logview > [role="status"]')!.textContent;
  const search = async (text: string, settleIt = true) => {
    if (!screen.queryByRole('searchbox')) fireEvent.click(screen.getByRole('button', { name: 'Search log' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: text } });
    if (settleIt) await settle();
    return screen.getByRole('searchbox');
  };

  it('finds a literal whose lower case is longer (İ) in itself', async () => {
    render(<LogView lines={['İstanbul', 'istanbul', 'xİx']} />);
    await search('İ');
    expect(document.querySelectorAll('mark').length).toBe(2);
    expect([...document.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['İ', 'İ']);
  });

  it('searches the last line again when its text is rewritten', async () => {
    const { rerender } = render(<LogView lines={['ok', 'error']} />);
    await search('error');
    expect(document.querySelectorAll('mark').length).toBe(1);
    rerender(<LogView lines={['ok', 'ready']} />);
    expect(document.querySelectorAll('mark').length).toBe(0);
    rerender(<LogView lines={['ok', 'ready', 'an error']} />);
    expect(document.querySelectorAll('mark').length).toBe(1);
  });

  it('Enter before the query has settled searches it at once (not the previous one)', async () => {
    render(<LogView lines={['alpha', 'beta', 'alpha beta']} defaultFollow={false} />);
    const field = await search('alpha');
    expect(status()).toBe('1 of 2, line 1');
    fireEvent.change(field, { target: { value: 'beta' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(status()).toBe('1 of 2, line 2');
    fireEvent.change(field, { target: { value: '' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(document.querySelectorAll('mark').length).toBe(0);
  });

  it('keeps counting through appends and trims; the active match dropped, the first kept is shown and said', async () => {
    const { rerender } = render(<LogView lines={['x1', 'y', 'x3', 'x4']} defaultFollow={false} />);
    await search('x');
    expect(status()).toBe('1 of 3, line 1');
    rerender(<LogView lines={['y', 'x3', 'x4', 'x5']} firstLine={2} defaultFollow={false} />);
    expect(status()).toBe('1 of 3, line 3');
    expect(document.querySelector('.sg-logview__count')!.textContent).toBe('1 / 3');
    expect(document.querySelector('mark[data-active]')!.closest('[data-line]')!.getAttribute('data-line')).toBe('3');
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Enter', shiftKey: true });
    expect(status()).toBe('3 of 3, line 5');
  });

  it('keeps the match arrays of lines it already searched as lines arrive (their rows are not drawn again)', async () => {
    const { rerender } = render(<LogView lines={['a1', 'a2']} />);
    await search('a');
    const before = document.querySelector('[data-line="1"] mark');
    rerender(<LogView lines={['a1', 'a2', 'a3']} />);
    expect(document.querySelector('[data-line="1"] mark')).toBe(before);
    expect(document.querySelectorAll('mark').length).toBe(3);
  });

  it('Escape from the match buttons closes the search too', async () => {
    render(<LogView lines={['a', 'a']} />);
    await search('a');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Next match' }), { key: 'Escape' });
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Search log' }));
  });

  it('turning searchable off while the search is open closes it', async () => {
    const { rerender } = render(<LogView lines={['a']} />);
    await search('a');
    rerender(<LogView lines={['a']} searchable={false} />);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(document.querySelectorAll('mark').length).toBe(0);
  });

  it('does not hang on large line numbers (wrapped, windowed)', () => {
    const { container } = render(<LogView lines={lines(400)} firstLine={2 ** 30} defaultWrap />);
    expect(container.querySelector('.sg-logview__line')).not.toBeNull();
  });

  it('folds case character by character: ΟΣ finds itself in ΟΣΑ, οσ and ος (final sigma is sigma)', async () => {
    render(<LogView lines={['ΟΣΑ', 'οσ', 'ος', 'xx']} />);
    await search('ΟΣ');
    expect([...document.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['ΟΣ', 'οσ', 'ος']);
  });

  it('lines taken away at the end take their matches with them', async () => {
    const { rerender } = render(<LogView lines={['a', 'b', 'c', 'error']} />);
    await search('error');
    expect(document.querySelectorAll('mark').length).toBe(1);
    rerender(<LogView lines={['a', 'b', 'c']} />);
    await settle();
    expect(document.querySelectorAll('mark').length).toBe(0);
    expect(status()).toBe('No matches');
  });

  it('the first match to arrive after none is chosen, marked and said', async () => {
    const { rerender } = render(<LogView lines={['a', 'b']} defaultFollow={false} />);
    await search('zzz');
    expect(status()).toBe('No matches');
    rerender(<LogView lines={['a', 'b', 'a zzz']} defaultFollow={false} />);
    expect(status()).toBe('1 of 1, line 3');
    expect(document.querySelector('mark[data-active]')!.textContent).toBe('zzz');
    expect(document.querySelector('.sg-logview__count')!.textContent).toBe('1 / 1');
  });

  it('lines arriving while a new query settles are searched for the new query, not marked with the old one', async () => {
    const { rerender } = render(<LogView lines={['alpha', 'beta']} />);
    await search('alpha');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'beta' } });
    rerender(<LogView lines={['alpha', 'beta', 'alpha beta']} />);
    expect([...document.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['beta', 'beta']);
    expect(status()).toBe('1 of 2, line 2');
  });

  it('keeps line numbers safe integers (2 ** 53): the last line may be MAX_SAFE_INTEGER itself', () => {
    const { container } = render(<LogView lines={['a', 'b']} firstLine={2 ** 53} />);
    const nums = [...container.querySelectorAll('.sg-logview__num')].map((x) => Number(x.textContent));
    expect(nums).toEqual([Number.MAX_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER]);
  });

  it('draws a frame ending at MAX_SAFE_INTEGER as numbered (one line, two lines), and keeps the line kept by a trim', () => {
    const max = Number.MAX_SAFE_INTEGER;
    const drawn = (c: HTMLElement) => [...c.querySelectorAll('.sg-logview__line')].map((l) => `${(l as HTMLElement).dataset.line}:${l.textContent}`);
    const one = render(<LogView lines={['only']} firstLine={max} />);
    expect(drawn(one.container)).toEqual([`${max}:only`]);
    one.unmount();
    const { container, rerender } = render(<LogView lines={['a', 'b']} firstLine={max - 1} />);
    expect(drawn(container)).toEqual([`${max - 1}:a`, `${max}:b`]);
    expect([...container.querySelectorAll('.sg-logview__num')].map((x) => x.textContent)).toEqual([String(max - 1), String(max)]);
    const b = container.querySelector(`.sg-logview__line[data-line="${max}"]`);
    /* the first line dropped, firstLine raised by one: the same line, the same node */
    rerender(<LogView lines={['b']} firstLine={max} />);
    expect(drawn(container)).toEqual([`${max}:b`]);
    expect(container.querySelector(`.sg-logview__line[data-line="${max}"]`)).toBe(b);
  });

  it('Show all lines, pressed with the focus on it, gives the focus to the log; then Ctrl/Cmd+F is the browser\'s', () => {
    render(<LogView lines={lines(500)} />);
    const all = screen.getByRole('button', { name: 'Show all lines' });
    all.focus();
    fireEvent.click(all);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Log' }));
    expect(fireEvent.keyDown(screen.getByRole('region', { name: 'Log' }), { key: 'f', ctrlKey: true })).toBe(true);
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('a taller maxHeight mounts enough lines for the taller view at once (paused)', () => {
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get(this: HTMLElement) { return this.classList.contains('sg-logview__scroll') ? parseFloat(this.style.maxHeight) || 0 : 0; } });
    try {
      const { container, rerender } = render(<LogView lines={lines(5000)} defaultFollow={false} maxHeight={100} />);
      const before = container.querySelectorAll('.sg-logview__line').length;
      rerender(<LogView lines={lines(5000)} defaultFollow={false} maxHeight={3000} />);
      const after = container.querySelectorAll('.sg-logview__line').length;
      expect(before).toBeLessThan(100);
      expect(after).toBeGreaterThanOrEqual(3000 / 20);
    } finally { delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight; }
  });

  it('the sideways extent follows the widest line kept, shrinking after the widest is dropped', async () => {
    const { container, rerender } = render(<LogView lines={['x'.repeat(1000), 'a', 'bb']} />);
    const width = () => (container.querySelector('.sg-logview__lines') as HTMLElement).style.minWidth;
    expect(width()).toContain(`${Math.ceil(1000 * 7.8)}px`);
    rerender(<LogView lines={['a', 'bb']} firstLine={2} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(width()).toContain(`${Math.ceil(2 * 7.8)}px`);
  });

  it('ignores Enter while an IME is composing', async () => {
    render(<LogView lines={['a', 'a']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Search log' }));
    const field = screen.getByRole('searchbox');
    fireEvent.change(field, { target: { value: 'a' } });
    await settle();
    const status = () => document.querySelector('.sg-logview > [role="status"]')!.textContent;
    const was = status();
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true, keyCode: 229 });
    expect(status()).toBe(was);
  });

  it('Ctrl/Cmd+F inside the log opens its search; outside it, the browser keeps it', () => {
    render(<><button type="button">outside</button><LogView lines={['a']} /></>);
    const outside = fireEvent.keyDown(screen.getByRole('button', { name: 'outside' }), { key: 'f', ctrlKey: true });
    expect(outside).toBe(true);
    expect(screen.queryByRole('searchbox')).toBeNull();
    const inside = fireEvent.keyDown(screen.getByRole('region', { name: 'Log' }), { key: 'f', metaKey: true });
    expect(inside).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
  });

  it('End asks to follow; a controlled follow is the parent\'s, and End asks again after a decline', () => {
    const onFollowChange = vi.fn();
    render(<LogView lines={lines(10)} follow={false} onFollowChange={onFollowChange} />);
    fireEvent.keyDown(screen.getByRole('region', { name: 'Log' }), { key: 'End' });
    expect(onFollowChange).toHaveBeenCalledWith(true);
    fireEvent.keyDown(screen.getByRole('region', { name: 'Log' }), { key: 'End' });
    expect(onFollowChange).toHaveBeenCalledTimes(2);
  });

  it('Show all lines draws every line', () => {
    const { container } = render(<LogView lines={lines(500)} />);
    expect(container.querySelectorAll('.sg-logview__line').length).toBeLessThan(500);
    fireEvent.click(screen.getByRole('button', { name: 'Show all lines' }));
    expect(container.querySelectorAll('.sg-logview__line').length).toBe(500);
    expect(screen.queryByRole('button', { name: 'Show all lines' })).toBeNull();
  });

  it('the wrap toggle wraps, and tells a controlling parent', () => {
    const onWrapChange = vi.fn();
    const { container, rerender } = render(<LogView lines={['a']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Wrap lines' }));
    expect(container.querySelector('.sg-logview')!.hasAttribute('data-wrap')).toBe(true);
    rerender(<LogView lines={['a']} wrap={false} onWrapChange={onWrapChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Wrap lines' }));
    expect(onWrapChange).toHaveBeenCalledWith(true);
    expect(container.querySelector('.sg-logview')!.hasAttribute('data-wrap')).toBe(false);
  });

  it('turns its buttons off on request', () => {
    render(<LogView lines={['a']} copyable={false} searchable={false} showWrapToggle={false} lineNumbers={false} />);
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(document.querySelector('.sg-logview__num')).toBeNull();
  });
});
