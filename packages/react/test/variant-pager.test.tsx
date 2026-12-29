/* VariantPager (#24): nothing below two versions; buttons named, the position said between them; an end (or disabled)
   stays focusable and asks for nothing; out-of-range versions shown as the nearest end; the new position said once,
   only after a press the app then shows; Korean words; the app's words; the same on the server. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { StrictMode, act, useState } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { renderToString } from 'react-dom/server';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { ThemeProvider, VariantPager, createTheme } from '../src';

afterEach(() => { cleanup(); });

function Pager({ start = 2, count = 3, accept = true }: { start?: number; count?: number; accept?: boolean }) {
  const [v, setV] = useState(start);
  return <VariantPager version={v} versionCount={count} onVersionChange={(n) => { if (accept) setV(n); }} />;
}
const status = () => document.querySelector('[role="status"]')!.textContent;

describe('VariantPager', () => {
  it('renders nothing below two versions', () => {
    const { container } = render(<VariantPager version={1} versionCount={1} onVersionChange={() => {}} />);
    expect(container.innerHTML).toBe('');
  });

  it('names its buttons and says the position between them', () => {
    const { container } = render(<VariantPager version={2} versionCount={3} onVersionChange={() => {}} />);
    const [prev, next] = screen.getAllByRole('button');
    expect(prev.getAttribute('aria-label')).toBe('Previous version');
    expect(next.getAttribute('aria-label')).toBe('Next version');
    const pos = container.querySelector('.sg-variant-pager__position')!;
    expect(pos.querySelector('.sg-variant-pager__shown')!.textContent).toBe('2 / 3');
    expect(pos.querySelector('.sg-variant-pager__room')!.getAttribute('aria-hidden')).toBe('true');
    expect(pos.querySelector('.sg-visually-hidden')!.textContent).toBe('Version 2 of 3');
    expect(status()).toBe('');
  });

  it('keeps an end focusable and asks for nothing there', () => {
    const onChange = vi.fn(), outer = vi.fn();
    render(<div onClick={outer}><VariantPager version={1} versionCount={3} onVersionChange={onChange} /></div>);
    const [prev, next] = screen.getAllByRole('button');
    expect(prev.getAttribute('aria-disabled')).toBe('true');
    expect(prev.hasAttribute('disabled')).toBe(false);
    prev.focus();
    expect(document.activeElement).toBe(prev);
    fireEvent.click(prev);
    expect(onChange).not.toHaveBeenCalled();
    expect(outer).not.toHaveBeenCalled();
    expect(next.hasAttribute('aria-disabled')).toBe(false);
    fireEvent.click(next);
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it('disabled makes both unavailable and keeps the position', () => {
    const onChange = vi.fn();
    const { container } = render(<VariantPager version={2} versionCount={3} disabled onVersionChange={onChange} />);
    for (const b of screen.getAllByRole('button')) { expect(b.getAttribute('aria-disabled')).toBe('true'); fireEvent.click(b); }
    expect(onChange).not.toHaveBeenCalled();
    expect(container.textContent).toContain('2 / 3');
  });

  it('shows a version out of range as the nearest end', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(<VariantPager version={9} versionCount={3} onVersionChange={onChange} />);
    expect(container.textContent).toContain('3 / 3');
    expect(screen.getAllByRole('button')[1].getAttribute('aria-disabled')).toBe('true');
    rerender(<VariantPager version={0} versionCount={3} onVersionChange={onChange} />);
    expect(container.textContent).toContain('1 / 3');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('says the new position once the app shows it, and keeps the focus on the button pressed', () => {
    render(<Pager />);
    const next = screen.getAllByRole('button')[1];
    next.focus();
    fireEvent.click(next);
    expect(status()).toBe('Version 3 of 3');
    expect(document.activeElement).toBe(next);
    expect(next.getAttribute('aria-disabled')).toBe('true');
  });

  it('clears what it said when the app moves the version itself', () => {
    const { rerender } = render(<Pager />);
    fireEvent.click(screen.getAllByRole('button')[1]);
    expect(status()).toBe('Version 3 of 3');
    rerender(<VariantPager version={4} versionCount={4} onVersionChange={() => {}} />);
    expect(status()).toBe('');
  });

  it('says nothing for a press the app declines, nor when the app later moves there itself', async () => {
    const onChange = vi.fn();
    const { rerender } = render(<VariantPager version={2} versionCount={3} onVersionChange={onChange} />);
    fireEvent.click(screen.getAllByRole('button')[1]);
    expect(onChange).toHaveBeenCalledWith(3);
    expect(status()).toBe('');
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    rerender(<VariantPager version={3} versionCount={3} onVersionChange={onChange} />);
    expect(status()).toBe('');
  });

  it('does not keep what it said while hidden', () => {
    const pager = (v: number, c: number) => <VariantPager version={v} versionCount={c} onVersionChange={(n) => rerender(pager(n, c))} />;
    const { rerender } = render(pager(2, 3));
    fireEvent.click(screen.getAllByRole('button')[0]);
    expect(status()).toBe('Version 1 of 3');
    rerender(pager(1, 1));
    rerender(pager(1, 4));
    expect(status()).toBe('');
  });

  it('takes a version clamped by a new count for no answer to a press', () => {
    const { rerender } = render(<VariantPager version={9} versionCount={3} onVersionChange={() => {}} />);
    fireEvent.click(screen.getAllByRole('button')[0]);
    rerender(<VariantPager version={9} versionCount={2} onVersionChange={() => {}} />);
    expect(status()).toBe('');
  });

  it('says a press the app answers in two commits (a new count, then the version)', () => {
    const pager = (v: number, c: number) => <VariantPager version={v} versionCount={c} onVersionChange={(n) => { flushSync(() => rerender(pager(v, c + 1))); rerender(pager(n, c + 1)); }} />;
    const { rerender } = render(pager(2, 3));
    fireEvent.click(screen.getAllByRole('button')[1]);
    expect(status()).toBe('Version 3 of 4');
  });

  it('does not ask the app\'s words for a pager that is hidden', () => {
    const position = vi.fn((n: number, c: number) => `${n}/${c}`);
    const pager = (v: number, c: number) => <VariantPager version={v} versionCount={c} labels={{ position }} onVersionChange={() => rerender(pager(1, 0))} />;
    const { rerender } = render(pager(2, 3));
    position.mockClear();
    fireEvent.click(screen.getAllByRole('button')[0]);
    expect(position).not.toHaveBeenCalled();
  });

  it('stops a press with nowhere to go before the page\'s own listeners', () => {
    const native = vi.fn();
    const { container } = render(<div><VariantPager version={1} versionCount={3} onVersionChange={() => {}} /></div>);
    container.firstElementChild!.addEventListener('click', native);
    fireEvent.click(screen.getAllByRole('button')[0]);
    expect(native).not.toHaveBeenCalled();
    fireEvent.click(screen.getAllByRole('button')[1]);
    expect(native).toHaveBeenCalledTimes(1);
  });

  it('says nothing on mount in StrictMode', () => {
    render(<StrictMode><VariantPager version={2} versionCount={3} onVersionChange={() => {}} /></StrictMode>);
    expect(status()).toBe('');
  });

  it('speaks Korean by locale, and the app\'s words over it', () => {
    const { container, rerender } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><VariantPager version={2} versionCount={3} onVersionChange={() => {}} /></ThemeProvider>);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['이전 버전', '다음 버전']);
    expect(container.querySelector('.sg-visually-hidden')!.textContent).toBe('3개 중 2번째 버전');
    rerender(<VariantPager version={2} versionCount={3} onVersionChange={() => {}} labels={{ previous: 'Back', position: (n, c) => `Draft ${n}/${c}` }} />);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Back', 'Next version']);
    expect(container.querySelector('.sg-visually-hidden')!.textContent).toBe('Draft 2/3');
  });

  it('hydrates without a mismatch', async () => {
    const el = <VariantPager version={2} versionCount={3} onVersionChange={() => {}} />;
    const host = document.createElement('div');
    host.innerHTML = renderToString(el);
    document.body.appendChild(host);
    const errors = vi.fn();
    await act(async () => { hydrateRoot(host, el, { onRecoverableError: errors }); });
    expect(errors).not.toHaveBeenCalled();
    expect(host.textContent).toContain('2 / 3');
    expect(host.querySelector('[role="status"]')!.textContent).toBe('');
    host.remove();
  });
});
