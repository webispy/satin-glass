/* An app's own props on a component's root or field add to what the component does, never replace it: an onKeyDown
   runs first and keeps the component's keys working (preventDefault opts out), an aria-describedby is joined with the
   component's own description, and a trigger's ref survives Tooltip and HoverCard (in React 18 too, where the ref is
   on the element rather than in its props). Run under React 19 and, by vitest.react18.config.ts, React 18. */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { createElement, createRef, type KeyboardEvent } from 'react';
import { Button, Checkbox, HoverCard, PageControl, Radio, RadioGroup, SegmentedControl, Slider, TextField, Tooltip } from '../src';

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

describe("a trigger's ref survives", () => {
  it('Tooltip: an object ref and a callback ref', () => {
    const obj = createRef<HTMLButtonElement>();
    let fromCallback: HTMLButtonElement | null = null;
    render(<>
      <Tooltip content="굵게"><Button ref={obj}>B</Button></Tooltip>
      <Tooltip content="기울임"><button ref={(n) => { fromCallback = n; }}>I</button></Tooltip>
    </>);
    expect(obj.current?.textContent).toBe('B');
    expect(fromCallback).not.toBeNull();
  });
  it('a legacy string ref is left out rather than merged', async () => {
    const { refOf } = await import('../src/utils');
    expect(refOf(createElement('button', { ref: 'save' } as never))).toBeUndefined();
    const obj = createRef<HTMLButtonElement>();
    expect(refOf(<button ref={obj} />)).toBe(obj);
  });
  it('HoverCard', () => {
    const obj = createRef<HTMLButtonElement>();
    render(<HoverCard content="카드"><button ref={obj}>열기</button></HoverCard>);
    expect(obj.current?.textContent).toBe('열기');
  });
});
