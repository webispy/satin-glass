/* An app's own props on a component's root or field add to what the component does, never replace it: an onKeyDown
   runs first and keeps the component's keys working (preventDefault opts out), and an aria-describedby is joined with
   the component's own description. */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import type { KeyboardEvent } from 'react';
import { Checkbox, PageControl, Radio, RadioGroup, SegmentedControl, Slider, TextField } from '../src';

const described = (el: HTMLElement) => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? `#${id}`);

describe('an app onKeyDown runs first and keeps the keys', () => {
  it('Slider', () => {
    const seen = vi.fn();
    render(<Slider aria-label="v" defaultValue={50} onKeyDown={(e) => seen(e.key)} />);
    const s = screen.getByRole('slider');
    fireEvent.keyDown(s, { key: 'ArrowRight' });
    expect(seen).toHaveBeenCalledWith('ArrowRight');
    expect(s.getAttribute('aria-valuenow')).toBe('51');
  });
  it('Slider: preventDefault in the app handler keeps the value', () => {
    render(<Slider aria-label="v" defaultValue={50} onKeyDown={(e) => e.preventDefault()} />);
    const s = screen.getByRole('slider');
    fireEvent.keyDown(s, { key: 'ArrowRight' });
    expect(s.getAttribute('aria-valuenow')).toBe('50');
  });
  it('SegmentedControl', () => {
    const seen = vi.fn();
    const opts = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
    render(<SegmentedControl aria-label="g" options={opts} defaultValue="a" onKeyDown={(e: KeyboardEvent) => seen(e.key)} />);
    const [a, b] = screen.getAllByRole('radio');
    fireEvent.keyDown(a, { key: 'ArrowRight' });
    expect(seen).toHaveBeenCalledWith('ArrowRight');
    expect(b.getAttribute('aria-checked')).toBe('true');
  });
  it('PageControl', () => {
    const seen = vi.fn();
    const { container } = render(<PageControl count={3} onKeyDown={(e) => seen(e.key)} />);
    const dots = container.querySelectorAll<HTMLElement>('.sg-pagecontrol__dot');
    fireEvent.keyDown(dots[0], { key: 'ArrowRight' });
    expect(seen).toHaveBeenCalledWith('ArrowRight');
    expect(dots[1].getAttribute('aria-current')).toBe('true');
  });
});

describe("an app aria-describedby is joined with the component's own", () => {
  it('TextField: before the helper text and the error', () => {
    const { rerender } = render(<><span id="hint">앱 설명</span><TextField label="이름" helperText="도움말" aria-describedby="hint" /></>);
    expect(described(screen.getByRole('textbox'))).toEqual(['앱 설명', '도움말']);
    rerender(<><span id="hint">앱 설명</span><TextField label="이름" error="오류" aria-describedby="hint" /></>);
    expect(described(screen.getByRole('textbox'))).toEqual(['앱 설명', '오류']);
    rerender(<><span id="hint">앱 설명</span><TextField label="이름" multiline helperText="도움말" aria-describedby="hint" /></>);
    expect(described(screen.getByRole('textbox'))).toEqual(['앱 설명', '도움말']);
  });
  it('TextField: alone, it is kept', () => {
    render(<><span id="hint">앱 설명</span><TextField label="이름" aria-describedby="hint" /></>);
    expect(described(screen.getByRole('textbox'))).toEqual(['앱 설명']);
  });
  it('Checkbox', () => {
    render(<><span id="hint">앱 설명</span><Checkbox label="약관" description="자세한 내용" aria-describedby="hint" /></>);
    expect(described(screen.getByRole('checkbox'))).toEqual(['앱 설명', '자세한 내용']);
  });
  it('Radio', () => {
    render(<><span id="hint">앱 설명</span><RadioGroup label="수단"><Radio value="a" label="A" description="자세한 내용" aria-describedby="hint" /></RadioGroup></>);
    expect(described(screen.getByRole('radio'))).toEqual(['앱 설명', '자세한 내용']);
  });
});
