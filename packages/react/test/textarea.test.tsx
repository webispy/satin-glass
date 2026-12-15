/* TextField multiline grows with its text (#7): the rows it is given, the fallback twin where the browser has no
   field-sizing, the clear button's room and read-only fields. Geometry is checked in the browser
   (tests/e2e/spec/textarea.spec.mjs). */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { createElement, StrictMode, useState, createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act } from 'react';
import { TextField } from '../src';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const area = () => screen.getByRole('textbox') as HTMLTextAreaElement;
const vars = (el: HTMLElement) => [el.style.getPropertyValue('--_rows-min'), el.style.getPropertyValue('--_rows-max')];
const supports = (fieldSizing: boolean) => vi.stubGlobal('CSS', { supports: (p: string) => (p === 'field-sizing' ? fieldSizing : true) });

describe('TextField multiline rows', () => {
  it('starts at three lines with no limit, the minimum also as native rows', () => {
    render(<TextField label="Notes" multiline />);
    expect(area().rows).toBe(3);
    expect(vars(area())).toEqual(['3', '']);
    expect(area().classList.contains('sg-field__input--capped')).toBe(false);
  });

  it('takes minRows over rows over 3, and raises a smaller maxRows to the minimum', () => {
    const cases: [Record<string, unknown>, number, string][] = [
      [{ minRows: 2, rows: 8 }, 2, ''], [{ rows: 5 }, 5, ''], [{ minRows: 2.7, maxRows: 6.9 }, 2, '6'],
      [{ maxRows: 1 }, 3, '3'], [{ minRows: 4, maxRows: 4 }, 4, '4'],
      /* not a row count: as if left out */
      [{ minRows: 0, rows: Number.NaN, maxRows: Infinity }, 3, ''], [{ minRows: -2, maxRows: '5' }, 3, ''],
    ];
    for (const [p, min, max] of cases) {
      const { unmount } = render(<TextField label="Notes" multiline {...(p as object)} />);
      expect([area().rows, ...vars(area())], JSON.stringify(p)).toEqual([min, String(min), max]);
      expect(area().classList.contains('sg-field__input--capped')).toBe(max !== '');
      unmount();
    }
  });

  it("keeps the caller's style, which can set the rows' own properties too", () => {
    render(<TextField label="Notes" multiline maxRows={6} style={{ color: 'red', ['--_rows-max' as string]: 2 }} />);
    expect(area().style.color).toBe('red');
    expect(vars(area())).toEqual(['3', '2']);
  });

  it('a single-line field takes no row options', () => {
    // @ts-expect-error minRows is for a multi-line field
    const a = <TextField label="Name" minRows={2} />;
    // @ts-expect-error maxRows is for a multi-line field
    const b = <TextField label="Name" maxRows={2} />;
    expect([a, b]).toHaveLength(2);
  });
});

describe('TextField clear button', () => {
  it('keeps its room in an empty multi-line field, hidden from everyone', () => {
    const { container } = render(<TextField label="Notes" multiline clearable />);
    expect(screen.queryByRole('button')).toBeNull();
    const room = container.querySelector('.sg-field__clear--room')!;
    expect(room.tagName).toBe('SPAN');
    expect(room.getAttribute('aria-hidden')).toBe('true');
    fireEvent.input(area(), { target: { value: 'a' } });
    expect(screen.getByRole('button', { name: 'Clear' })).toBeTruthy();
    expect(container.querySelector('.sg-field__clear--room')).toBeNull();
  });

  it('a single-line field keeps no room', () => {
    const { container } = render(<TextField label="Name" clearable />);
    expect(container.querySelector('.sg-field__clear--room')).toBeNull();
  });

  it('is not shown on a read-only field, which keeps its value', () => {
    for (const multiline of [false, true] as const) {
      const { container, unmount } = render(multiline
        ? <TextField label="Notes" multiline clearable readOnly defaultValue="kept" />
        : <TextField label="Name" clearable readOnly defaultValue="kept" />);
      expect(screen.queryByRole('button')).toBeNull();
      expect(container.querySelector('.sg-field__clear--room')).toBeNull();
      expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('kept');
      unmount();
    }
  });
});

describe('TextField multiline fallback (no field-sizing)', () => {
  it('measures a twin out of focus, forms and the accessibility tree, and removes it on unmount', () => {
    supports(false);
    const { container, unmount } = render(<form><TextField label="Notes" name="notes" multiline defaultValue="a" /></form>);
    const all = container.querySelectorAll('textarea');
    expect(all).toHaveLength(2);
    const twin = all[1];
    expect(twin.getAttribute('aria-hidden')).toBe('true');
    expect([twin.tabIndex, twin.readOnly, twin.inert, twin.name, twin.id]).toEqual([-1, true, true, '', '']);
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect([...new FormData(container.querySelector('form')!).keys()]).toEqual(['notes']);
    unmount();
    expect(document.querySelectorAll('textarea')).toHaveLength(0);
  });

  it('makes no twin where the browser sizes the field, nor for a single-line field', () => {
    supports(true);
    const { container, unmount } = render(<TextField label="Notes" multiline />);
    expect(container.querySelectorAll('textarea')).toHaveLength(1);
    unmount();
    supports(false);
    const r = render(<TextField label="Name" />);
    expect(r.container.querySelectorAll('textarea')).toHaveLength(0);
  });

  it('server markup has no twin and hydrates without a mismatch', async () => {
    supports(false);
    const el = createElement(TextField, { label: 'Notes', multiline: true, maxRows: 6, defaultValue: 'one\ntwo' });
    const html = renderToString(el);
    expect(html.match(/<textarea/g)).toHaveLength(1);
    expect(html).toContain('rows="3"');
    expect(html).toMatch(/--_rows-min:3;--_rows-max:6/);
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.append(host);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => { throw e; } }); });
    expect(err).not.toHaveBeenCalled();
    expect(host.querySelectorAll('textarea')).toHaveLength(2);
    await act(async () => root!.unmount());
    host.remove();
  });
});

/* jsdom lays nothing out: a fake layout where each line of the value (or the placeholder) is `line` px of scrollHeight */
describe('TextField multiline fallback: what makes it measure again', () => {
  let line = 24;
  const lay = () => {
    line = 24;
    Object.defineProperty(HTMLTextAreaElement.prototype, 'scrollHeight', { configurable: true, get() { return (this.value || this.placeholder || ' ').split('\n').length * line; } });
  };
  afterEach(() => { delete (HTMLTextAreaElement.prototype as { scrollHeight?: number }).scrollHeight; });
  const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });

  it('a controlled edit the owner refuses is measured with the value React puts back', async () => {
    supports(false); lay();
    function NoNewLines() {
      const [v, setV] = useState('a\nb\nc');
      return <TextField label="Notes" multiline value={v} onChange={(e) => { if (!e.target.value.includes('\n\n')) setV(e.target.value); }} />;
    }
    render(<NoNewLines />);
    expect(area().style.height).toBe('72px');
    await act(async () => { fireEvent.input(area(), { target: { value: 'a\nb\nc\n\n' } }); });
    expect(area().value).toBe('a\nb\nc');
    expect(area().style.height).toBe('72px');
    await act(async () => { fireEvent.input(area(), { target: { value: 'a\nb\nc\nd' } }); });
    expect(area().style.height).toBe('96px');
  });

  it('typing in an uncontrolled field, and the clear button, measure it', async () => {
    supports(false); lay();
    render(<TextField label="Notes" multiline clearable defaultValue={'1\n2\n3\n4\n5'} />);
    expect(area().style.height).toBe('120px');
    await act(async () => { area().value = '1\n2'; fireEvent.input(area()); });
    expect(area().style.height).toBe('48px');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect([area().value, area().style.height]).toEqual(['', '24px']);
  });

  it('a form reset brings back the clear button and the height of the default value', async () => {
    supports(false); lay();
    const { container } = render(<form><TextField label="Notes" multiline clearable defaultValue={'x\ny'} /></form>);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByRole('button')).toBeNull();
    container.querySelector('form')!.reset();
    await tick();
    expect(area().value).toBe('x\ny');
    expect(screen.getByRole('button', { name: 'Clear' })).toBeTruthy();
    expect(area().style.height).toBe('48px');
  });

  it('a form reset hides the clear button of a field it empties, in a single-line field too', async () => {
    supports(true);
    const { container } = render(<form><TextField label="Name" clearable /></form>);
    fireEvent.input(screen.getByRole('textbox'), { target: { value: 'typed' } });
    expect(screen.getByRole('button', { name: 'Clear' })).toBeTruthy();
    container.querySelector('form')!.reset();
    await tick();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a form reset after switching between one line and many reads the field there now', async () => {
    supports(true);
    const { container, rerender } = render(<form><TextField label="Notes" clearable defaultValue="x" /></form>);
    rerender(<form><TextField label="Notes" multiline clearable defaultValue="x" /></form>);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByRole('button')).toBeNull();
    container.querySelector('form')!.reset();
    await tick();
    expect([area().tagName, area().value]).toEqual(['TEXTAREA', 'x']);
    expect(screen.getByRole('button', { name: 'Clear' })).toBeTruthy();
  });

  it('a new width measures it in the next frame, the same width does not', async () => {
    supports(false); lay();
    let observed: ResizeObserverCallback | undefined;
    const watched: Element[] = [];
    vi.stubGlobal('ResizeObserver', class { constructor(cb: ResizeObserverCallback) { observed = cb; } observe(el: Element) { watched.push(el); } disconnect() {} });
    render(<TextField label="Notes" multiline defaultValue="a" />);
    expect(watched).toEqual([area()]);
    const fire = (width: number) => act(async () => { observed!([{ contentRect: { width } } as ResizeObserverEntry], {} as ResizeObserver); });
    await fire(300); await tick();
    line = 48;   /* narrower: each line now wraps in two */
    await fire(300); await tick();
    expect(area().style.height).toBe('24px');
    await fire(150);
    expect(area().style.height).toBe('24px');
    await tick();
    expect(area().style.height).toBe('48px');
  });

  it('fonts that finish loading measure it', async () => {
    supports(false); lay();
    const fonts = new EventTarget();
    Object.defineProperty(document, 'fonts', { configurable: true, value: fonts });
    render(<TextField label="Notes" multiline defaultValue="a" />);
    line = 30;
    await act(async () => { fonts.dispatchEvent(new Event('loadingdone')); });
    expect(area().style.height).toBe('30px');
    delete (document as { fonts?: unknown }).fonts;
  });

  it('StrictMode: one twin, and the ref is the visible field', () => {
    supports(false); lay();
    const ref = createRef<HTMLTextAreaElement>();
    const { container } = render(<StrictMode><TextField ref={ref} label="Notes" multiline wrap="off" dir="rtl" /></StrictMode>);
    const all = container.querySelectorAll('textarea');
    expect(all).toHaveLength(2);
    expect(ref.current).toBe(all[0]);
    expect([all[1].getAttribute('wrap'), all[1].getAttribute('dir')]).toEqual(['off', 'rtl']);
  });
});
