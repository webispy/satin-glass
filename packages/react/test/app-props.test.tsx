/* An app's own props on a component's root or field add to what the component does, never replace it: an onKeyDown
   runs first and keeps the component's keys working (preventDefault opts out), an aria-describedby is joined with the
   component's own description, and a trigger's ref survives Tooltip and HoverCard (in React 18 too, where the ref is
   on the element rather than in its props). Run under React 19 and, by vitest.react18.config.ts, React 18. */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { createElement, createRef, type KeyboardEvent } from 'react';
import { Avatar, Button, Checkbox, HoverCard, IconButton, ListItem, PageControl, Radio, RadioGroup, SegmentedControl, Slider, StatusDot, TextField, Tooltip } from '../src';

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

describe('a Tooltip on any control', () => {
  const hover = async (el: HTMLElement) => {
    fireEvent.pointerEnter(el, { pointerType: 'mouse' });
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  };
  it('shows on an Avatar and a StatusDot, which take its handlers and ref', async () => {
    const avatar = createRef<HTMLSpanElement>(), dot = createRef<HTMLSpanElement>();
    render(<>
      <Tooltip content="김하늘" delay={0}><Avatar ref={avatar} name="김하늘" /></Tooltip>
      <Tooltip content="실행 중" delay={0}><StatusDot ref={dot} status="running" /></Tooltip>
    </>);
    expect(avatar.current?.classList.contains('sg-avatar')).toBe(true);
    expect(dot.current?.classList.contains('sg-statusdot')).toBe(true);
    await hover(avatar.current!);
    expect(screen.getByRole('tooltip').textContent).toBe('김하늘');
    fireEvent.pointerLeave(avatar.current!);
    await hover(dot.current!);
    expect(screen.getAllByRole('tooltip').some((t) => t.textContent === '실행 중')).toBe(true);
  });
  it('Avatar and StatusDot keep their own name and role over an app\'s attributes', () => {
    render(<><Avatar name="김하늘" data-id="7" /><StatusDot status="failed" label="실패" id="s" /></>);
    const [a, d] = screen.getAllByRole('img');
    expect(a.getAttribute('aria-label')).toBe('김하늘'); expect(a.dataset.id).toBe('7');
    expect(d.getAttribute('aria-label')).toBe('실패'); expect(d.id).toBe('s');
  });
  it('a decorative Avatar or StatusDot stays out of the Tab order', () => {
    const { container } = render(<><Avatar tabIndex={0} /><StatusDot status="done" tabIndex={0} /><Avatar name="김하늘" tabIndex={0} /></>);
    const [a, d, named] = container.querySelectorAll<HTMLElement>('.sg-avatar, .sg-statusdot');
    expect(a.hasAttribute('tabindex')).toBe(false); expect(d.hasAttribute('tabindex')).toBe(false);
    expect(named.getAttribute('tabindex')).toBe('0');
    // @ts-expect-error its content is its own
    void <StatusDot status="done" dangerouslySetInnerHTML={{ __html: '' }} />;
  });
  it('Avatar and StatusDot keep the name they set over an aria-labelledby', () => {
    render(<><span id="other">다른 이름</span><Avatar name="김하늘" aria-labelledby="other" /><StatusDot status="failed" label="실패" aria-labelledby="other" /></>);
    expect(screen.getByRole('img', { name: '김하늘' })).toBeTruthy();
    expect(screen.getByRole('img', { name: '실패' })).toBeTruthy();
  });
  it("leaves out an IconButton's native title, which it keeps on its own", () => {
    render(<>
      <Tooltip content="굵게 (⌘B)"><IconButton label="굵게" icon={<span />} /></Tooltip>
      <IconButton label="기울임" icon={<span />} />
      <Tooltip content="밑줄" disabled><IconButton label="밑줄" icon={<span />} /></Tooltip>
    </>);
    expect(screen.getByRole('button', { name: '굵게' }).hasAttribute('title')).toBe(false);
    expect(screen.getByRole('button', { name: '기울임' }).getAttribute('title')).toBe('기울임');
    expect(screen.getByRole('button', { name: '밑줄' }).getAttribute('title')).toBe('밑줄');
  });
  it("keeps a title the app gives, and a component's own title option", () => {
    render(<>
      <Tooltip content="저장 (⌘S)"><button title="저장"><svg aria-hidden="true" /></button></Tooltip>
      <Tooltip content="취소 (Esc)"><IconButton label="취소" title="취소하기" icon={<span />} /></Tooltip>
      <Tooltip content="환경설정 열기"><ListItem href="/settings" title="설정" /></Tooltip>
    </>);
    expect(screen.getByRole('button', { name: '저장' }).getAttribute('title')).toBe('저장');
    expect(screen.getByRole('button', { name: '취소' }).getAttribute('title')).toBe('취소하기');
    expect(screen.getByRole('link', { name: '설정' })).toBeTruthy();
  });
});
