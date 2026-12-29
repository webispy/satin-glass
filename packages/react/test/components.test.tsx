import { renderToString } from 'react-dom/server';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor, within } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { Activity, createRef, forwardRef, Suspense, startTransition, use, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, IconButton, Switch, Slider, SegmentedControl, TextField, Dialog, Menu, MenuItem, MenuRadioGroup, MenuSeparator, Popover, TabBar, Tab, Stepper, ThemeProvider, createTheme, Chip, Portal, Tabs,
  Sheet, ActionSheet, Avatar, Badge, Card, useLocale, Toaster, Banner, Meter, Stat, Pagination, WeekdayPicker, DataTable, describeWeekdays,
  Sidebar, SidebarSection, SidebarItem, List, ListItem, PageControl, SearchField } from '../src';

describe('Button', () => {
  it('a glass button is pressable glass (the light gathers when pressed, from the keyboard too), not while it cannot be pressed', () => {
    const { rerender } = render(<Button variant="glass">공유</Button>);
    const b = screen.getByRole('button', { name: '공유' });
    expect(b.classList.contains('sg-glass')).toBe(true);
    expect(b.classList.contains('sg-pressable')).toBe(true);
    /* the server's markup of a loading button (natively disabled until it hydrates) */
    expect(renderToString(<Button variant="glass" loading>공유</Button>)).not.toContain('sg-pressable');
    rerender(<Button variant="glass" disabled>공유</Button>); expect(b.classList.contains('sg-pressable')).toBe(false);
    rerender(<Button variant="glass" loading>공유</Button>); expect(b.classList.contains('sg-pressable')).toBe(false);
    rerender(<Button variant="glass" aria-disabled>공유</Button>); expect(b.classList.contains('sg-pressable')).toBe(false);
    rerender(<Button variant="glass" aria-disabled="true">공유</Button>); expect(b.classList.contains('sg-pressable')).toBe(false);
    rerender(<Button variant="tinted">공유</Button>); expect(b.classList.contains('sg-pressable')).toBe(false);
  });
  it('renders variants, forwards clicks, and blocks clicks while loading', () => {
    const on = vi.fn();
    const { rerender } = render(<Button variant="filled" onClick={on}>저장</Button>);
    const b = screen.getByRole('button', { name: '저장' });
    expect(b.className).toContain('sg-button--filled');
    fireEvent.click(b); expect(on).toHaveBeenCalledTimes(1);
    rerender(<Button variant="filled" onClick={on} loading>저장</Button>);
    expect(b.getAttribute('aria-disabled')).toBe('true'); expect(b.getAttribute('aria-busy')).toBe('true');
    expect(fireEvent.click(b)).toBe(false);   /* default prevented */
    expect(on).toHaveBeenCalledTimes(1);
  });
  it('keeps the focus when a press starts loading, and stays in the Tab order while loading (#122)', () => {
    const on = vi.fn();
    function Send() {
      const [busy, setBusy] = useState(false);
      return <Button variant="filled" loading={busy} onClick={() => { on(); setBusy(true); }}>보내기</Button>;
    }
    render(<Send />);
    const b = screen.getByRole('button', { name: '보내기' }) as HTMLButtonElement;
    act(() => b.focus());
    fireEvent.click(b);
    expect(on).toHaveBeenCalledTimes(1);
    /* not natively disabled: a disabled button would drop the focus to the page */
    expect(b.disabled).toBe(false); expect(b.tabIndex).toBe(0);
    expect(document.activeElement).toBe(b);
    expect(b.getAttribute('aria-disabled')).toBe('true'); expect(b.getAttribute('aria-busy')).toBe('true');
    /* it keeps its name */
    expect(screen.getByRole('button', { name: '보내기' })).toBe(b);
    /* a second press (Enter and Space click a native button) does nothing */
    expect(fireEvent.click(b)).toBe(false);
    expect(on).toHaveBeenCalledTimes(1);
  });
  it('a loading submit button submits nothing and resets nothing (#122)', () => {
    const submit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault()), reset = vi.fn();
    const { rerender } = render(<form onSubmit={submit} onReset={reset}><Button type="submit" loading>보내기</Button><Button type="reset" loading>지우기</Button></form>);
    fireEvent.click(screen.getByRole('button', { name: /보내기/ }));
    fireEvent.click(screen.getByRole('button', { name: /지우기/ }));
    expect(submit).not.toHaveBeenCalled(); expect(reset).not.toHaveBeenCalled();
    /* the same buttons once loading ends */
    rerender(<form onSubmit={submit} onReset={reset}><Button type="submit">보내기</Button><Button type="reset">지우기</Button></form>);
    fireEvent.click(screen.getByRole('button', { name: '보내기' }));
    fireEvent.click(screen.getByRole('button', { name: '지우기' }));
    expect(submit).toHaveBeenCalledTimes(1); expect(reset).toHaveBeenCalledTimes(1);
  });
  it('a click on a loading button does not reach a clickable parent, as a disabled button\'s would not (#122)', () => {
    const row = vi.fn();
    const { rerender } = render(<div onClick={row}><Button loading>보내기</Button></div>);
    fireEvent.click(screen.getByRole('button', { name: /보내기/ }));
    expect(row).not.toHaveBeenCalled();
    rerender(<div onClick={row}><Button>보내기</Button></div>);
    fireEvent.click(screen.getByRole('button', { name: '보내기' }));
    expect(row).toHaveBeenCalledTimes(1);
  });
  it('keeps disabled native, also while loading, and keeps an icon button\'s name while it loads (#122)', () => {
    const { rerender } = render(<><Button disabled>보관</Button><IconButton icon="→" label="다음" loading /></>);
    const off = screen.getByRole('button', { name: '보관' }) as HTMLButtonElement;
    expect(off.disabled).toBe(true); expect(off.hasAttribute('aria-disabled')).toBe(false);
    const icon = screen.getByRole('button', { name: '다음' }) as HTMLButtonElement;
    expect(icon.disabled).toBe(false); expect(icon.getAttribute('aria-disabled')).toBe('true'); expect(icon.getAttribute('aria-busy')).toBe('true');
    rerender(<><Button disabled loading>보관</Button><IconButton icon="→" label="다음" /></>);
    const both = screen.getByRole('button', { name: /보관/ }) as HTMLButtonElement;
    expect(both.disabled).toBe(true); expect(both.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByRole('button', { name: '다음' }).hasAttribute('aria-disabled')).toBe(false);
  });
  it('an app\'s own aria-disabled stands when the button is not loading, and loading overrides it (#122)', () => {
    const on = vi.fn();
    const { rerender } = render(<Button aria-disabled onClick={on}>더 보기</Button>);
    const b = screen.getByRole('button', { name: '더 보기' });
    expect(b.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(b); expect(on).toHaveBeenCalledTimes(1);   /* the app guards its own aria-disabled */
    rerender(<Button aria-disabled={false} aria-busy={false} loading onClick={on}>더 보기</Button>);
    expect(b.getAttribute('aria-disabled')).toBe('true'); expect(b.getAttribute('aria-busy')).toBe('true'); expect(b.getAttribute('data-loading')).toBe('true');
    fireEvent.click(b); expect(on).toHaveBeenCalledTimes(1);
  });
  it('renders as a link with component="a"', () => {
    render(<Button component="a" href="/x">이동</Button>);
    expect(screen.getByRole('link', { name: '이동' }).getAttribute('href')).toBe('/x');
  });
  it('renders through a router\'s link, which gets its own options, the ref and the class', () => {
    const RouterLink = forwardRef<HTMLAnchorElement, { to: string; className?: string; children?: ReactNode }>(function RouterLink({ to, ...p }, r) { return <a ref={r} {...p} href={`/app${to}`} />; });
    const ref = createRef<HTMLAnchorElement>(), icon = createRef<HTMLAnchorElement>();
    render(<><Button component={RouterLink} to="/x" ref={ref} className="mine">이동</Button><IconButton component={RouterLink} to="/y" ref={icon} icon="→" label="다음" /></>);
    const a = screen.getByRole('link', { name: '이동' });
    expect(a.getAttribute('href')).toBe('/app/x'); expect(a.classList.contains('mine')).toBe(true); expect(a.classList.contains('sg-button')).toBe(true);
    expect(ref.current).toBe(a); expect(icon.current).toBe(screen.getByRole('link', { name: '다음' }));
  });
  it('hands a component no href, type, disabled or role of its own, so one that spreads its props last keeps its link', () => {
    const got: Record<string, unknown>[] = [];
    const Spreads = forwardRef<HTMLAnchorElement, { to: string; children?: ReactNode }>(function Spreads({ to, ...p }, r) { got.push(p); return <a ref={r} href={`/app${to}`} {...p} />; });
    const { rerender } = render(<Button component={Spreads} to="/x">이동</Button>);
    expect(screen.getByRole('link', { name: '이동' }).getAttribute('href')).toBe('/app/x');
    expect(['href', 'type', 'disabled', 'role'].filter((k) => k in got.at(-1)!)).toEqual([]);
    /* blocked, it is left without one, and is told so: its click is prevented */
    for (const block of [{ disabled: true }, { loading: true }]) {
      rerender(<Button component={Spreads} to="/x" {...block}>이동</Button>);
      const a = screen.getByText('이동').closest('a')!;
      expect([a.hasAttribute('href'), a.getAttribute('aria-disabled')]).toEqual([false, 'true']);
      expect(['type', 'disabled', 'role'].filter((k) => k in got.at(-1)!)).toEqual([]);
      expect(fireEvent.click(a)).toBe(false);
    }
  });
  it('hands a component the href it was given, blocked too: an adapter may need it to render', () => {
    const got: unknown[] = [], href = { pathname: '/x' };
    const PathLink = forwardRef<HTMLAnchorElement, { href: { pathname: string }; children?: ReactNode }>(function PathLink({ href, ...p }, r) { got.push(href); return <a ref={r} href={href.pathname} {...p} />; });
    const { rerender } = render(<Button component={PathLink} href={href}>이동</Button>);
    expect(screen.getByRole('link', { name: '이동' }).getAttribute('href')).toBe('/x');
    for (const block of [{ disabled: true }, { loading: true }]) {
      rerender(<Button component={PathLink} href={href} {...block}>이동</Button>);
      const a = screen.getByText('이동').closest('a')!;
      expect(got.at(-1)).toBe(href);
      expect(a.getAttribute('aria-disabled')).toBe('true');
      expect(fireEvent.click(a)).toBe(false);
      expect(renderToString(<Button component={PathLink} href={href} {...block}>이동</Button>)).toContain('aria-disabled="true"');
    }
    expect(renderToString(<IconButton component={PathLink} href={href} disabled icon="→" label="다음" />)).toContain('aria-disabled="true"');
  });
  it('is a link when given an href, and a disabled link cannot be followed', () => {
    const on = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    const { rerender } = render(<><Button href="/x" onClick={on}>이동</Button><IconButton href="/y" icon="→" label="다음" /></>);
    const a = screen.getByRole('link', { name: '이동' });
    expect(a.tagName).toBe('A'); expect(a.getAttribute('href')).toBe('/x'); expect(a.hasAttribute('type')).toBe(false);
    expect(screen.getByRole('link', { name: '다음' }).getAttribute('href')).toBe('/y');
    fireEvent.click(a); expect(on).toHaveBeenCalledTimes(1);
    rerender(<><Button href="/x" onClick={on} disabled>이동</Button><IconButton href="/y" icon="→" label="다음" /></>);
    const off = screen.getByRole('link', { name: '이동' });
    expect(off.hasAttribute('href')).toBe(false);
    expect(off.getAttribute('aria-disabled')).toBe('true');
    expect(fireEvent.click(off)).toBe(false);   /* default prevented */
    expect(on).toHaveBeenCalledTimes(1);
  });
});

describe('Switch', () => {
  it('toggles uncontrolled and reports changes', () => {
    const on = vi.fn();
    render(<Switch aria-label="Wi-Fi" onChange={on} />);
    const s = screen.getByRole('switch', { name: 'Wi-Fi' });
    expect(s.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(s);
    expect(s.getAttribute('aria-checked')).toBe('true');
    expect(on).toHaveBeenCalledWith(true);
  });
  it('stays put when controlled and the parent ignores the change', () => {
    render(<Switch aria-label="x" checked={false} onChange={() => {}} />);
    const s = screen.getByRole('switch'); fireEvent.click(s);
    expect(s.getAttribute('aria-checked')).toBe('false');
  });
});

describe('Slider', () => {
  it('keyboard moves by step, Home/End jump, value is clamped', () => {
    const end = vi.fn();
    render(<Slider aria-label="거리" defaultValue={50} step={5} onChangeEnd={end} />);
    const s = screen.getByRole('slider');
    fireEvent.keyDown(s, { key: 'ArrowRight' }); expect(s.getAttribute('aria-valuenow')).toBe('55');
    fireEvent.keyDown(s, { key: 'End' }); expect(s.getAttribute('aria-valuenow')).toBe('100');
    fireEvent.keyDown(s, { key: 'ArrowRight' }); expect(s.getAttribute('aria-valuenow')).toBe('100');
    fireEvent.keyDown(s, { key: 'Home' }); expect(s.getAttribute('aria-valuenow')).toBe('0');
    expect(end).toHaveBeenCalledWith(0);
  });
  it('a key that changes the value shows the bubble for a moment, without the press swell; a blur hides it', () => {
    vi.useFakeTimers();
    try {
      render(<Slider aria-label="거리" defaultValue={50} />);
      const s = screen.getByRole('slider');
      expect(s.classList.contains('is-keyed')).toBe(false);
      fireEvent.keyDown(s, { key: 'ArrowRight' });
      expect(s.classList.contains('is-keyed')).toBe(true);
      expect(s.classList.contains('is-active')).toBe(false);
      act(() => { vi.advanceTimersByTime(600); });
      fireEvent.keyDown(s, { key: 'ArrowRight' });   /* a held key keeps it */
      act(() => { vi.advanceTimersByTime(600); });
      expect(s.classList.contains('is-keyed')).toBe(true);
      act(() => { vi.advanceTimersByTime(500); });
      expect(s.classList.contains('is-keyed')).toBe(false);
      fireEvent.keyDown(s, { key: 'ArrowLeft' }); expect(s.classList.contains('is-keyed')).toBe(true);
      fireEvent.blur(s); expect(s.classList.contains('is-keyed')).toBe(false);
      fireEvent.keyDown(s, { key: 'Tab' }); expect(s.classList.contains('is-keyed')).toBe(false);   /* not a value change */
    } finally { vi.useRealTimers(); }
  });
  it('a key that leaves the value as it was shows no bubble: the end of the track, a controlled value kept', async () => {
    const { rerender } = render(<Slider aria-label="거리" defaultValue={100} />);
    const s = screen.getByRole('slider');
    fireEvent.keyDown(s, { key: 'End' }); fireEvent.keyDown(s, { key: 'ArrowRight' });
    expect(s.classList.contains('is-keyed')).toBe(false);
    const on = vi.fn();
    rerender(<Slider aria-label="거리" value={40} onChange={on} />);
    fireEvent.keyDown(s, { key: 'ArrowRight' });
    expect(on).toHaveBeenCalledWith(41);
    expect(s.classList.contains('is-keyed')).toBe(false);
    await act(() => new Promise((r) => setTimeout(r, 20)));
    rerender(<Slider aria-label="거리" value={41} onChange={on} />);   /* set later, by other means: no bubble */
    expect(s.classList.contains('is-keyed')).toBe(false);
    fireEvent.keyDown(s, { key: 'ArrowRight' });   /* the app takes this one, in the key's update */
    expect(on).toHaveBeenLastCalledWith(42);
    rerender(<Slider aria-label="거리" value={42} onChange={on} />);
    expect(s.classList.contains('is-keyed')).toBe(true);
  });
  it('a press holds the focus ring back (data-sg-pointer) until a key; showValue off shows no bubble', () => {
    render(<Slider aria-label="거리" defaultValue={50} showValue={false} />);
    const s = screen.getByRole('slider');
    fireEvent.pointerDown(s, { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 10, clientY: 10 });
    fireEvent.pointerUp(window, { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 10, clientY: 10 });
    expect(document.activeElement).toBe(s);
    expect(s.hasAttribute('data-sg-pointer')).toBe(true);
    fireEvent.keyDown(s, { key: 'ArrowRight' });
    expect(s.hasAttribute('data-sg-pointer')).toBe(false);
    expect(s.classList.contains('is-keyed')).toBe(false);
  });
});

describe('PageControl', () => {
  it('the focus is on the current dot and moves with it (arrows, Home, End): each dot names its page', () => {
    const on = vi.fn();
    render(<PageControl count={4} defaultPage={1} onPageChange={on} label="사진" />);
    const dots = within(screen.getByRole('group', { name: '사진' })).getAllByRole('button');
    expect(dots.map((d) => d.tabIndex)).toEqual([-1, 0, -1, -1]);
    act(() => dots[1].focus());
    fireEvent.keyDown(dots[1], { key: 'ArrowRight' });
    expect(on).toHaveBeenLastCalledWith(2);
    expect(document.activeElement).toBe(dots[2]);
    expect(dots[2].getAttribute('aria-current')).toBe('true');
    expect(dots.map((d) => d.tabIndex)).toEqual([-1, -1, 0, -1]);
    fireEvent.keyDown(dots[2], { key: 'End' }); expect(document.activeElement).toBe(dots[3]); expect(on).toHaveBeenLastCalledWith(3);
    fireEvent.keyDown(dots[3], { key: 'ArrowRight' }); expect(document.activeElement).toBe(dots[3]); expect(on).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(dots[3], { key: 'Home' }); expect(document.activeElement).toBe(dots[0]); expect(on).toHaveBeenLastCalledWith(0);
    expect(screen.getByRole('group', { name: '사진' }).hasAttribute('tabindex')).toBe(false);
  });
  it('a page the app declines keeps the focus on the current dot; right to left the arrows follow the row', () => {
    const on = vi.fn();
    const { rerender } = render(<PageControl count={3} page={0} onPageChange={on} label="사진" />);
    const group = screen.getByRole('group', { name: '사진' }), dots = within(group).getAllByRole('button');
    act(() => dots[0].focus());
    fireEvent.keyDown(dots[0], { key: 'ArrowRight' });
    expect(on).toHaveBeenLastCalledWith(1);
    expect(document.activeElement).toBe(dots[0]);   /* declined: page stays 0 */
    rerender(<PageControl count={3} page={1} onPageChange={on} label="사진" />);
    expect(document.activeElement).toBe(dots[1]);   /* taken: the focus follows, onto the current dot */
    expect(dots[1].getAttribute('aria-current')).toBe('true');
    group.style.direction = 'rtl';
    fireEvent.keyDown(dots[1], { key: 'ArrowLeft' });
    expect(on).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(dots[1], { key: 'ArrowRight' });
    expect(on).toHaveBeenLastCalledWith(0);
  });
  it('in a shadow root the focus follows the page too', () => {
    const host = document.createElement('div'); document.body.append(host);
    const box = document.createElement('div'); host.attachShadow({ mode: 'open' }).append(box);
    try {
      render(<PageControl count={3} defaultPage={0} label="사진" />, { container: box });
      const root = host.shadowRoot!, dots = [...root.querySelectorAll<HTMLElement>('.sg-pagecontrol__dot')];
      act(() => dots[0].focus());
      fireEvent.keyDown(dots[0], { key: 'ArrowRight' });
      expect(root.activeElement).toBe(dots[1]);
      expect(dots[1].getAttribute('aria-current')).toBe('true');
    } finally { host.remove(); }
  });
  it('a tabIndex given to the control is the current dot\'s', () => {
    render(<PageControl count={3} defaultPage={1} label="사진" tabIndex={-1} />);
    const group = screen.getByRole('group', { name: '사진' });
    expect(within(group).getAllByRole('button').map((d) => d.tabIndex)).toEqual([-1, -1, -1]);
    expect(group.hasAttribute('tabindex')).toBe(false);
  });
});

describe('SegmentedControl', () => {
  it('is a radiogroup with roving focus and arrow-key selection', () => {
    render(<SegmentedControl aria-label="보기" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }]} />);
    const radios = screen.getAllByRole('radio');
    expect(radios[0].getAttribute('aria-checked')).toBe('true');
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1]);
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowLeft' });
    expect(screen.getAllByRole('radio')[2].getAttribute('aria-checked')).toBe('true');
  });
  it('arrow keys, Home and End skip disabled segments', () => {
    render(<SegmentedControl aria-label="보기" options={[{ value: 'a', label: 'A', disabled: true }, { value: 'b', label: 'B' }, { value: 'c', label: 'C', disabled: true }, { value: 'd', label: 'D' }]} defaultValue="b" />);
    const group = screen.getByRole('radiogroup'), checked = () => screen.getAllByRole('radio').findIndex((r) => r.getAttribute('aria-checked') === 'true');
    fireEvent.keyDown(group, { key: 'ArrowRight' }); expect(checked()).toBe(3);
    fireEvent.keyDown(group, { key: 'ArrowRight' }); expect(checked()).toBe(1);
    fireEvent.keyDown(group, { key: 'End' }); expect(checked()).toBe(3);
    fireEvent.keyDown(group, { key: 'Home' }); expect(checked()).toBe(1);
  });
  it('right to left, the left arrow goes to the next segment and the right arrow back; up and down stay (#62)', () => {
    render(<div dir="rtl"><SegmentedControl aria-label="보기" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }]} /></div>);
    const group = screen.getByRole('radiogroup'), checked = () => screen.getAllByRole('radio').findIndex((r) => r.getAttribute('aria-checked') === 'true');
    fireEvent.keyDown(group, { key: 'ArrowLeft' }); expect(checked()).toBe(1);
    fireEvent.keyDown(group, { key: 'ArrowRight' }); expect(checked()).toBe(0);
    fireEvent.keyDown(group, { key: 'ArrowDown' }); expect(checked()).toBe(1);
    fireEvent.keyDown(group, { key: 'ArrowUp' }); expect(checked()).toBe(0);
    /* from a focused segment, the focus moves with it */
    screen.getAllByRole('radio')[0].focus();
    fireEvent.keyDown(screen.getAllByRole('radio')[0], { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(screen.getAllByRole('radio')[1]);
  });
});

describe('TabBar', () => {
  it('right to left, the left arrow goes to the next tab (#62)', () => {
    const on = vi.fn();
    render(<div dir="rtl"><TabBar aria-label="메인" defaultValue="home" onChange={on}><Tab value="home" label="홈" /><Tab value="map" label="지도" /><Tab value="me" label="나" /></TabBar></div>);
    const home = screen.getByRole('tab', { name: '홈' });
    home.focus();
    fireEvent.keyDown(home, { key: 'ArrowLeft' });
    expect(on).toHaveBeenLastCalledWith('map');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: '지도' }));
  });
  /* a horizontal tablist leaves ↑/↓ to the page, which scrolls past the bar (#389); SegmentedControl keeps them */
  it('leaves the up and down arrows to the page', () => {
    const on = vi.fn();
    render(<TabBar aria-label="메인" defaultValue="home" onChange={on}><Tab value="home" label="홈" /><Tab value="map" label="지도" /></TabBar>);
    const home = screen.getByRole('tab', { name: '홈' });
    home.focus();
    for (const key of ['ArrowDown', 'ArrowUp']) expect(fireEvent.keyDown(home, { key })).toBe(true);   /* not prevented */
    expect(on).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(home);
    expect(fireEvent.keyDown(home, { key: 'ArrowRight' })).toBe(false);
    expect(on).toHaveBeenLastCalledWith('map');
  });
  it('renders tabs and selects on click', () => {
    const on = vi.fn();
    render(<TabBar aria-label="메인" onChange={on}><Tab value="home" label="홈" /><Tab value="map" label="지도" /></TabBar>);
    fireEvent.click(screen.getByRole('tab', { name: '지도' }));
    expect(on).toHaveBeenCalledWith('map');
    expect(screen.getByRole('tab', { name: '지도' }).getAttribute('aria-selected')).toBe('true');
  });
  it('keeps the tabs (and arrow keys) inside one tablist when the track scrolls', () => {
    render(<TabBar aria-label="메인"><Tab value="home" label="홈" /><Tab value="map" label="지도" disabled /><Tab value="me" label="나" /></TabBar>);
    const list = screen.getByRole('tablist');
    expect(list.querySelectorAll(':scope > [role=tab]').length).toBe(3);
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: '나' }).getAttribute('aria-selected')).toBe('true');
  });
});

describe('TextField', () => {
  it('links label, helper and error; clear button empties an uncontrolled field', () => {
    render(<TextField label="이름" defaultValue="헤론" clearable error="필수 항목" />);
    const input = screen.getByLabelText('이름') as HTMLInputElement;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(input.getAttribute('aria-describedby')!)!.textContent).toBe('필수 항목');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(input.value).toBe('');
  });
});

describe('Stepper', () => {
  it('respects min and max', () => {
    render(<Stepper label="인원" defaultValue={1} min={1} max={2} />);
    expect(screen.getByRole('button', { name: 'Decrease 인원' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Increase 인원' }));
    expect(screen.getByText('2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Increase 인원' }).getAttribute('aria-disabled')).toBe('true');
  });
});

describe('Chip', () => {
  it('toggles aria-pressed through onSelectedChange', () => {
    function T() { const [on, set] = useState(false); return <Chip selected={on} onSelectedChange={set}>바다</Chip>; }
    render(<T />);
    const c = screen.getByRole('button', { name: '바다' });
    fireEvent.click(c); expect(c.getAttribute('aria-pressed')).toBe('true');
  });
  it('does not toggle when disabled (#167)', () => {
    const change = vi.fn();
    render(<Chip selected={false} onSelectedChange={change} disabled>스키</Chip>);
    fireEvent.click(screen.getByRole('button', { name: '스키' }));
    expect(change).not.toHaveBeenCalled();
  });
});

describe('Dialog', () => {
  it('opens as a modal alertdialog when asked, closes on Escape and unmounts after the exit', async () => {
    function T() {
      const [open, setOpen] = useState(true);
      return <Dialog role="alertdialog" open={open} onClose={() => setOpen(false)} title="삭제할까요?" actions={<Button>취소</Button>}>되돌릴 수 없어요.</Dialog>;
    }
    render(<T />);
    const d = screen.getByRole('alertdialog', { name: '삭제할까요?' });
    expect(d.getAttribute('aria-modal')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('is a dialog with nothing set (0.9; an alertdialog before)', () => {
    render(<Dialog open onClose={() => {}} title="Settings">Body</Dialog>);
    expect(screen.getByRole('dialog', { name: 'Settings' }).getAttribute('aria-modal')).toBe('true');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('Menu', () => {
  it('focuses the first item, moves with arrows and selects', async () => {
    const pick = vi.fn();
    function T() {
      const ref = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<>
        <button ref={ref} onClick={() => setOpen(true)}>열기</button>
        <Menu open={open} onClose={() => setOpen(false)} anchor={ref.current} aria-label="메뉴">
          <MenuItem>하나</MenuItem><MenuItem onSelect={pick}>둘</MenuItem>
        </Menu>
      </>);
    }
    render(<T />);
    fireEvent.click(screen.getByText('열기'));
    const menu = await screen.findByRole('menu');
    expect(document.activeElement?.textContent).toBe('하나');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toBe('둘');
    fireEvent.click(document.activeElement!);
    expect(pick).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
  });
  it('type-ahead as in Select: a few letters, a repeated letter, a bare Hangul consonant; the hint is not matched (#395, L2)', () => {
    render(<Menu open onClose={() => {}} anchor={null} aria-label="파일">
      <MenuItem hint="Shift+N">새 파일</MenuItem><MenuItem>새 창</MenuItem><MenuItem hint="저장">열기</MenuItem><MenuItem>저장</MenuItem>
      <MenuItem>Save as</MenuItem><MenuItem>Share</MenuItem><MenuItem disabled>Sort</MenuItem>
    </Menu>);
    const menu = screen.getByRole('menu');
    const at = () => document.activeElement?.querySelector('.sg-menu__item-label')?.textContent;
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const type = (key: string, after = 100) => { now += after; fireEvent.keyDown(menu, { key }); };
    screen.getAllByRole('menuitem')[0].focus();
    type('ㅈ', 1000); expect(at()).toBe('저장');                 /* not 열기, whose hint says 저장 */
    type('ㅅ', 1000); expect(at()).toBe('새 파일');
    type('ㅅ'); expect(at()).toBe('새 창');      /* repeated: the next one */
    type('s', 1000); expect(at()).toBe('Save as');
    type('h'); expect(at()).toBe('Share');      /* "sh" */
    type('s', 1000); expect(at()).toBe('Save as');   /* from Share, wrapping past the disabled Sort */
    type('x', 1000); expect(at()).toBe('Save as');
    type('s'); expect(at()).toBe('Share');      /* a search that found nothing ("x") is dropped: "s", not "xs" */
    vi.restoreAllMocks();
  });
  it('type-ahead leaves a key with Ctrl, Cmd or Alt alone (#395, L2)', () => {
    render(<Menu open onClose={() => {}} anchor={null} aria-label="편집">
      <MenuItem>Undo</MenuItem><MenuItem>Copy</MenuItem><MenuItem>Paste</MenuItem>
    </Menu>);
    const menu = screen.getByRole('menu');
    screen.getAllByRole('menuitem')[0].focus();
    for (const mod of ['ctrlKey', 'metaKey', 'altKey']) {
      expect(fireEvent.keyDown(menu, { key: 'c', [mod]: true })).toBe(true);   /* not prevented */
      expect(document.activeElement?.textContent).toBe('Undo');
    }
    fireEvent.keyDown(menu, { key: 'c' });
    expect(document.activeElement?.textContent).toBe('Copy');
  });
  it('type-ahead starts afresh when the menu opens again (#395, L2)', async () => {
    function T() {
      const ref = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<>
        <button ref={ref} onClick={() => setOpen((o) => !o)}>열기</button>
        <Menu open={open} onClose={() => setOpen(false)} anchor={ref.current} aria-label="메뉴">
          <MenuItem>Save</MenuItem><MenuItem>Share</MenuItem><MenuItem>Help</MenuItem>
        </Menu>
      </>);
    }
    render(<T />);
    fireEvent.click(screen.getByText('열기'));
    let menu = await screen.findByRole('menu');
    fireEvent.keyDown(menu, { key: 's' });
    fireEvent.keyDown(menu, { key: 'Escape' });
    fireEvent.click(screen.getByText('열기'));
    menu = await screen.findByRole('menu');
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Save'));
    fireEvent.keyDown(menu, { key: 'h' });   /* "h", not "sh" */
    expect(document.activeElement?.textContent).toBe('Help');
  });
  it('a checked item outside a radio group stays a checkbox; a plain item a menuitem', () => {
    render(<Menu open onClose={() => {}} anchor={null} aria-label="보기">
      <MenuItem checked>격자</MenuItem><MenuItem checked={false}>미리보기</MenuItem><MenuItem>새로 고침</MenuItem>
    </Menu>);
    expect(screen.getByRole('menuitemcheckbox', { name: '격자' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('menuitemcheckbox', { name: '미리보기' }).getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('menuitem', { name: '새로 고침' }).hasAttribute('aria-checked')).toBe(false);
    expect(screen.queryAllByRole('menuitemradio')).toHaveLength(0);
  });
  it('a radio group: menuitemradio items in a named group, the one matching value checked with the check mark', () => {
    render(<Menu open onClose={() => {}} anchor={null} aria-label="길찾기">
      <MenuRadioGroup label="이동 수단" value="walk">
        <MenuItem value="walk">도보</MenuItem><MenuItem value="car">자동차</MenuItem>
      </MenuRadioGroup>
      <MenuSeparator />
      <MenuItem>주소 복사</MenuItem>
    </Menu>);
    const group = screen.getByRole('group', { name: '이동 수단' });
    const radios = screen.getAllByRole('menuitemradio');
    expect(radios.map((r) => r.textContent)).toEqual(['도보', '자동차']);
    expect(radios.every((r) => group.contains(r))).toBe(true);
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    expect(radios[0].querySelector('.sg-menu__check')).not.toBeNull();
    expect(radios[1].querySelector('.sg-menu__check')).toBeNull();
    expect(group.contains(screen.getByRole('menuitem', { name: '주소 복사' }))).toBe(false);
  });
  it('a radio group without a label takes its aria-label, or no name; no value checks none', () => {
    const { rerender } = render(<Menu open onClose={() => {}} anchor={null} aria-label="모델">
      <MenuRadioGroup><MenuItem value="a">표준</MenuItem><MenuItem value="b">빠름</MenuItem></MenuRadioGroup>
    </Menu>);
    const group = screen.getByRole('group');
    expect(group.hasAttribute('aria-label') || group.hasAttribute('aria-labelledby')).toBe(false);
    expect(screen.getAllByRole('menuitemradio').map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false']);
    rerender(<Menu open onClose={() => {}} anchor={null} aria-label="모델">
      <MenuRadioGroup aria-label="응답 모델"><MenuItem value="a">표준</MenuItem></MenuRadioGroup>
    </Menu>);
    expect(screen.getByRole('group', { name: '응답 모델' })).toBeTruthy();
  });
  it('choosing a radio item closes the menu, then calls onChange (only for a new value), then its onSelect', async () => {
    const calls: string[] = [];
    function T() {
      const [open, setOpen] = useState(true); const [v, setV] = useState('walk');
      return (<>
        <button onClick={() => setOpen(true)}>열기</button>
        <Menu open={open} onClose={(r) => { calls.push(`close:${r}`); setOpen(false); }} anchor={null} aria-label="길찾기">
          <MenuRadioGroup label="이동 수단" value={v} onChange={(x) => { calls.push(`change:${x}`); setV(x); }}>
            <MenuItem value="walk" onSelect={() => calls.push('select:walk')}>도보</MenuItem>
            <MenuItem value="car" onSelect={() => calls.push('select:car')}>자동차</MenuItem>
            <MenuItem value="train" disabled>기차</MenuItem>
          </MenuRadioGroup>
        </Menu>
      </>);
    }
    render(<T />);
    fireEvent.click(screen.getByRole('menuitemradio', { name: '자동차' }));
    expect(calls).toEqual(['close:select', 'change:car', 'select:car']);
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    fireEvent.click(screen.getByText('열기'));
    expect((await screen.findByRole('menuitemradio', { name: '자동차' })).getAttribute('aria-checked')).toBe('true');
    calls.length = 0;
    fireEvent.click(screen.getByRole('menuitemradio', { name: '기차' }));
    expect(calls).toEqual([]);
    fireEvent.click(screen.getByRole('menuitemradio', { name: '자동차' }));
    expect(calls).toEqual(['close:select', 'select:car']);
  });
  it('in a radio group, the group value alone checks an item and decides a change; an item\'s own checked is ignored', () => {
    const change = vi.fn();
    render(<Menu open onClose={() => {}} anchor={null} aria-label="m">
      <MenuRadioGroup value="a" onChange={change}>
        <MenuItem value="a" checked={false}>가</MenuItem><MenuItem value="b" checked>나</MenuItem>
      </MenuRadioGroup>
    </Menu>);
    const radios = screen.getAllByRole('menuitemradio');
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual(['true', 'false']);
    expect(radios.map((r) => !!r.querySelector('.sg-menu__check'))).toEqual([true, false]);
    fireEvent.click(radios[0]);
    expect(change).not.toHaveBeenCalled();
  });
  it('a menu opened from inside a radio group does not inherit it, nor do its keys move the outer menu', async () => {
    const outer = vi.fn(), inner = vi.fn();
    render(<Menu open onClose={() => {}} anchor={null} aria-label="바깥">
      <MenuRadioGroup label="고르기" value="a" onChange={outer}>
        <MenuItem value="a">가</MenuItem>
        <Menu open onClose={() => {}} anchor={null} aria-label="안쪽">
          <MenuItem value="b" onSelect={inner}>복사</MenuItem>
          <MenuItem checked>격자</MenuItem>
        </Menu>
      </MenuRadioGroup>
    </Menu>);
    const nested = screen.getByRole('menu', { name: '안쪽' });
    /* a key in the inner menu bubbles to the outer one through the portal; only the inner menu moves its focus */
    const copy = within(nested).getByRole('menuitem', { name: '복사' });
    act(() => copy.focus());
    fireEvent.keyDown(copy, { key: 'ArrowDown' });
    expect(document.activeElement?.textContent).toBe('격자');
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(document.activeElement).toBe(copy);
    expect(within(nested).queryAllByRole('menuitemradio')).toHaveLength(0);
    expect(within(nested).getByRole('menuitemcheckbox', { name: '격자' })).toBeTruthy();
    fireEvent.click(within(nested).getByRole('menuitem', { name: '복사' }));
    expect(inner).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
  });
  it('a radio group calls the onChange that is on screen, not one from a render that has not committed', async () => {
    const first = vi.fn(), second = vi.fn();
    const never = new Promise<never>(() => {});
    function Wait(): ReactNode { return use(never); }
    let go: () => void = () => {};
    function T() {
      const [next, setNext] = useState(false);
      go = () => startTransition(() => setNext(true));
      return (<>
        <Menu open onClose={() => {}} anchor={null} aria-label="m">
          <MenuRadioGroup value="a" onChange={next ? second : first}><MenuItem value="a">가</MenuItem><MenuItem value="b">나</MenuItem></MenuRadioGroup>
        </Menu>
        {/* rendered after the group: the transition renders the group with the new callback, then suspends here */}
        {next && <Wait />}
      </>);
    }
    render(<Suspense fallback={null}><T /></Suspense>);
    await act(async () => go());
    /* the transition is still pending: the menu on screen is the committed one */
    fireEvent.click(screen.getByRole('menuitemradio', { name: '나' }));
    expect(second).not.toHaveBeenCalled();
    expect(first).toHaveBeenCalledWith('b');
  });
  it('in a radio group, a role or aria-checked passed to an item does not override the group\'s', () => {
    render(<Menu open onClose={() => {}} anchor={null} aria-label="m">
      <MenuRadioGroup value="a">
        <MenuItem value="a" aria-checked={false}>가</MenuItem><MenuItem value="b" aria-checked role="menuitemcheckbox" data-x="1">나</MenuItem>
      </MenuRadioGroup>
      <MenuItem aria-checked="mixed" role="menuitemcheckbox">밖</MenuItem>
    </Menu>);
    const radios = screen.getAllByRole('menuitemradio');
    expect(radios.map((r) => `${r.textContent}:${r.getAttribute('aria-checked')}`)).toEqual(['가:true', '나:false']);
    /* other attributes still pass through */
    expect(radios[1].getAttribute('data-x')).toBe('1');
    /* outside a group, the app's own attributes still win, as before */
    expect(screen.getByRole('menuitemcheckbox', { name: '밖' }).getAttribute('aria-checked')).toBe('mixed');
  });
  it('a radio group label of 0 is shown and names the group', () => {
    render(<Menu open onClose={() => {}} anchor={null} aria-label="m">
      <MenuRadioGroup label={0}><MenuItem value="a">가</MenuItem></MenuRadioGroup>
    </Menu>);
    const group = screen.getByRole('group', { name: '0' });
    expect(group.querySelector('.sg-menu__label')?.textContent).toBe('0');
  });
  it('the arrow keys go through radio items in a group as through any item', async () => {
    render(<Menu open onClose={() => {}} anchor={null} aria-label="m">
      <MenuItem>위</MenuItem>
      <MenuRadioGroup label="고르기" value="a"><MenuItem value="a">가</MenuItem><MenuItem value="b">나</MenuItem></MenuRadioGroup>
    </Menu>);
    const menu = await screen.findByRole('menu');
    await waitFor(() => expect(document.activeElement?.textContent).toBe('위'));
    fireEvent.keyDown(menu, { key: 'ArrowDown' }); expect(document.activeElement?.textContent).toBe('가');
    fireEvent.keyDown(menu, { key: 'ArrowDown' }); expect(document.activeElement?.textContent).toBe('나');
    fireEvent.keyDown(menu, { key: 'ArrowDown' }); expect(document.activeElement?.textContent).toBe('위');
  });
  it('a menu open from the first render: the server leaves the portal out, and hydrated, the group is named with its choice checked', async () => {
    const el = (
      <div>
        <button>길찾기</button>
        <Menu open onClose={() => {}} anchor={null} aria-label="길찾기">
          <MenuRadioGroup label="이동 수단" value="car"><MenuItem value="walk">도보</MenuItem><MenuItem value="car">자동차</MenuItem></MenuRadioGroup>
        </Menu>
      </div>
    );
    const html = renderToString(el);
    expect(html).not.toContain('role="menu"');
    expect(html).not.toContain('menuitemradio');
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    const group = await screen.findByRole('group', { name: '이동 수단' });
    expect(within(group).getAllByRole('menuitemradio').map((r) => `${r.textContent}:${r.getAttribute('aria-checked')}`)).toEqual(['도보:false', '자동차:true']);
    await act(async () => root!.unmount());
    host.remove();
  });
});

describe('Popover: focus back when its anchor has gone (Safari)', () => {
  /* Safari does not focus a button on click: the focusable container around it (a page's <main tabindex=-1>) has the
     focus instead, and the panel took the anchor for where the focus goes back. Once the anchor has gone, the focus is
     not given to that container either: nothing was really focused there */
  function S({ tool, open, keep, tab = -1 }: { tool: boolean; open: boolean; keep?: boolean; tab?: number }) {
    const [a, setA] = useState<HTMLButtonElement | null>(null);
    return (<main tabIndex={tab} data-testid="main">
      {tool && <button ref={setA}>컬럼 폭</button>}<button>전체 화면</button>
      {(tool || keep) && <Popover open={open} onClose={() => {}} anchor={a} aria-label="폭"><button>슬라이더</button></Popover>}
    </main>);
  }
  /* the press; Safari focuses the container, and not as a keyboard focus (jsdom calls every focus :focus-visible) */
  const notVisible = (e: HTMLElement) => { const m = e.matches.bind(e); e.matches = (q: string) => q === ':focus-visible' ? false : m(q); };
  const safariPress = () => { const m = screen.getByTestId('main'); notVisible(m); m.focus(); };
  it('two popovers opened together from that press, the inner one focusing its field: the outer one, its anchor gone, does not put the focus on the container either', async () => {
    /* the inner one's effects run first: it records the container (not a keyboard's focus) and focuses its field; the
       outer one inherits the container from it, with how it was focused, not the field's :focus-visible */
    function N({ tool, open }: { tool: boolean; open: boolean }) {
      const [a, setA] = useState<HTMLButtonElement | null>(null), [b, setB] = useState<HTMLButtonElement | null>(null);
      return (<main tabIndex={-1} data-testid="main">
        {tool && <button ref={setA}>도구</button>}<button>다른</button>
        <Popover open={open} onClose={() => {}} anchor={a} aria-label="바깥"><button ref={setB}>안쪽 열기</button>
          <Popover open={open} onClose={() => {}} anchor={b} aria-label="안쪽"><input aria-label="값" /></Popover></Popover>
      </main>);
    }
    const { rerender } = render(<N tool open={false} />);
    safariPress();
    rerender(<N tool open />);
    await screen.findByRole('dialog', { name: '안쪽' });
    act(() => screen.getByLabelText('값').focus());
    rerender(<N tool={false} open={false} />);
    await act(async () => {});
    expect(document.activeElement).not.toBe(screen.getByTestId('main'));
  });
  for (const [keep, tab] of [[false, -1], [true, -1], [false, 0]] as const) it(`${keep ? 'the anchor removed first, then the panel' : 'the anchor and the panel removed together'} (container tabindex ${tab}): the focus is not put on the container`, async () => {
    const { rerender } = render(<S tool open={false} tab={tab} />);
    safariPress();
    rerender(<S tool open tab={tab} />);
    await screen.findByRole('dialog', { name: '폭' });
    act(() => screen.getByText('슬라이더').focus());
    if (keep) { rerender(<S tool={false} open keep tab={tab} />); await act(async () => {}); }
    /* closed while mounted (open false), or taken out with its anchor */
    rerender(keep ? <S tool={false} open={false} keep tab={tab} /> : <S tool={false} open={false} tab={tab} />);
    await act(async () => {});
    expect(document.activeElement).not.toBe(screen.getByTestId('main'));
  });
  for (const how of ['keys', 'press', 'programmatic, tabindex -1'] as const) it(`anchored to a part of the button that opened it (${how}): that part gone, the focus goes back to the button`, async () => {
    function B({ part, open }: { part: boolean; open: boolean }) {
      const [a, setA] = useState<HTMLSpanElement | null>(null);
      return (<><button data-testid="opener" tabIndex={how === 'programmatic, tabindex -1' ? -1 : undefined}>{part && <span ref={setA}>▾</span>}열기</button>
        <Popover open={open} onClose={() => {}} anchor={a} aria-label="부분"><button>안</button></Popover></>);
    }
    const { rerender } = render(<B part open={false} />);
    if (how === 'press') notVisible(screen.getByTestId('opener'));   /* a browser that focuses the button it presses */
    screen.getByTestId('opener').focus();
    rerender(<B part open />);
    await screen.findByRole('dialog', { name: '부분' });
    act(() => screen.getByText('안').focus());
    rerender(<B part={false} open />); await act(async () => {});
    rerender(<B part={false} open={false} />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('opener')));
  });
  it('a container with no role focused from the keyboard, its anchor gone: the focus goes back to it, as before', async () => {
    const { rerender } = render(<S tool open={false} tab={0} />);
    screen.getByTestId('main').focus();
    rerender(<S tool open tab={0} />);
    await screen.findByRole('dialog', { name: '폭' });
    act(() => screen.getByText('슬라이더').focus());
    rerender(<S tool={false} open keep tab={0} />); await act(async () => {});
    rerender(<S tool={false} open={false} keep tab={0} />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('main')));
  });
  it('the anchor given after it opened, the container tabbed to: the focus goes back to the container, as before', async () => {
    function L({ tool, open, late }: { tool: boolean; open: boolean; late: boolean }) {
      const [a, setA] = useState<HTMLButtonElement | null>(null);
      return (<main tabIndex={0} data-testid="main">{tool && <button ref={setA}>컬럼 폭</button>}
        <Popover open={open} onClose={() => {}} anchor={late ? a : null} aria-label="폭"><button>슬라이더</button></Popover></main>);
    }
    const { rerender } = render(<L tool open={false} late={false} />);
    screen.getByTestId('main').focus();
    rerender(<L tool open late={false} />);
    act(() => screen.getByText('슬라이더').focus());
    rerender(<L tool open late />); await act(async () => {});
    rerender(<L tool={false} open late />); await act(async () => {});
    rerender(<L tool={false} open={false} late />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('main')));
  });
  it('a group (role="GROUP toolbar": a structural role first) Safari focused, its anchor gone: not given the focus', async () => {
    function G({ tool, open }: { tool: boolean; open: boolean }) {
      const [a, setA] = useState<HTMLButtonElement | null>(null);
      return (<div role="GROUP toolbar" aria-label="묶음" tabIndex={-1} data-testid="g">{tool && <button ref={setA}>도구</button>}
        <Popover open={open} onClose={() => {}} anchor={a} aria-label="묶음 판"><button>안</button></Popover></div>);
    }
    const { rerender } = render(<G tool open={false} />);
    const g = screen.getByTestId('g'); notVisible(g); g.focus();
    rerender(<G tool open />);
    await screen.findByRole('dialog', { name: '묶음 판' });
    act(() => screen.getByText('안').focus());
    rerender(<G tool={false} open />); await act(async () => {});
    rerender(<G tool={false} open={false} />); await act(async () => {});
    expect(document.activeElement).not.toBe(g);
  });
  it('a widget holding the anchor (a toolbar), the anchor gone: the focus goes back to the toolbar, as before', async () => {
    function T({ tool, open }: { tool: boolean; open: boolean }) {
      const [a, setA] = useState<HTMLButtonElement | null>(null);
      return (<div role="future-toolbar toolbar" tabIndex={0} data-testid="bar">{tool && <button tabIndex={-1} ref={setA}>도구</button>}
        <Popover open={open} onClose={() => {}} anchor={a} aria-label="도구 판"><button>안</button></Popover></div>);
    }
    const { rerender } = render(<T tool open={false} />);
    notVisible(screen.getByTestId('bar')); screen.getByTestId('bar').focus();
    rerender(<T tool open />);
    await screen.findByRole('dialog', { name: '도구 판' });
    act(() => screen.getByText('안').focus());
    rerender(<T tool={false} open />); await act(async () => {});
    rerender(<T tool={false} open={false} />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('bar')));
  });
  for (const [what, wrap] of [
    ['a splitter (a focusable separator)', (k: ReactNode) => <div role="separator" aria-orientation="vertical" tabIndex={0} data-testid="w">{k}</div>],
    ['a grid cell with no role of its own', (k: ReactNode) => <table role="grid"><tbody><tr><td tabIndex={0} data-testid="w">{k}</td></tr></tbody></table>],
  ] as const) it(`${what} the pointer focused, its part gone: the focus goes back to it, as before`, async () => {
    function W({ part, open }: { part: boolean; open: boolean }) {
      const [a, setA] = useState<HTMLSpanElement | null>(null);
      return (<>{wrap(part && <span ref={setA}>⋮</span>)}<Popover open={open} onClose={() => {}} anchor={a} aria-label="위젯 판"><button>안</button></Popover></>);
    }
    const { rerender } = render(<W part open={false} />);
    const w = screen.getByTestId('w'); notVisible(w); w.focus();
    rerender(<W part open />);
    await screen.findByRole('dialog', { name: '위젯 판' });
    act(() => screen.getByText('안').focus());
    rerender(<W part={false} open />); await act(async () => {});
    rerender(<W part={false} open={false} />);
    await waitFor(() => expect(document.activeElement).toBe(w));
  });
  it('the anchor still there: the focus goes back to it', async () => {
    const { rerender } = render(<S tool open={false} />);
    safariPress();
    rerender(<S tool open />);
    await screen.findByRole('dialog', { name: '폭' });
    act(() => screen.getByText('슬라이더').focus());
    rerender(<S tool open={false} />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('컬럼 폭')));
  });
});

describe('Popover', () => {
  function T({ width }: { width?: number | string }) {
    const [a, setA] = useState<HTMLButtonElement | null>(null);
    return (<><button ref={setA}>열기</button><Popover open onClose={() => {}} anchor={a} width={width} aria-label="설정"><p>내용</p></Popover></>);
  }
  it('fits its content when width is left out: no size of its own', async () => {
    render(<T />);
    const pop = await screen.findByRole('dialog', { name: '설정' });
    expect(pop.className).not.toContain('sg-popover--sized');
    expect(pop.style.getPropertyValue('--_w')).toBe('');
  });
  it('takes width as px for a number and as given for a string, and lets it go again', async () => {
    const { rerender } = render(<T width={360} />);
    const pop = await screen.findByRole('dialog', { name: '설정' });
    expect(pop.className).toContain('sg-popover--sized');
    expect(pop.style.getPropertyValue('--_w')).toBe('360px');
    rerender(<T width="24rem" />);
    expect(pop.style.getPropertyValue('--_w')).toBe('24rem');
    rerender(<T />);
    expect(pop.className).not.toContain('sg-popover--sized');
    expect(pop.style.getPropertyValue('--_w')).toBe('');
  });
});

describe('ThemeProvider', () => {
  it('a theme switch holds transitions for the frame that draws it, on its element and its portals only', () => {
    const frames: FrameRequestCallback[] = [];
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => { frames.push(f); return frames.length; });
    try {
      const tree = (mode: 'light' | 'dark', accent?: string) => (
        <div>
          <ThemeProvider data-testid="a" theme={createTheme({ mode, tokens: accent ? { accent } : undefined })}><Portal className="pa"><span /></Portal></ThemeProvider>
          <ThemeProvider data-testid="b" theme={createTheme({ mode: 'light' })}><span /></ThemeProvider>
        </div>
      );
      const { rerender } = render(tree('light'));
      const a = screen.getByTestId('a'), b = screen.getByTestId('b'), pa = document.querySelector('.pa') as HTMLElement;
      const held = () => [a, pa, b, document.documentElement].map((e) => e.hasAttribute('data-sg-theme-switching'));
      expect(held()).toEqual([false, false, false, false]);   /* not on the first render */
      rerender(tree('light', '#0a7'));
      expect(held()).toEqual([false, false, false, false]);   /* the same theme */
      rerender(tree('dark'));
      expect(held()).toEqual([true, true, false, false]);   /* the provider beside it and the page keep their transitions */
      const run = () => act(() => { const now = frames.splice(0); now.forEach((f) => f(0)); });
      run();   /* the frame that draws the switch: still held */
      expect(held()).toEqual([true, true, false, false]);
      run();
      expect(held()).toEqual([false, false, false, false]);
    } finally { raf.mockRestore(); }
  });
  it('sets the theme name and token overrides on its element', () => {
    const { container } = render(<ThemeProvider theme={createTheme({ mode: 'dark', contrast: 'more', tokens: { accent: '#0a7' } })}><span /></ThemeProvider>);
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset.sgTheme).toBe('dark-hc');
    expect(root.style.getPropertyValue('--sg-accent')).toBe('#0a7');
  });
  it('draws grooves inset by default; a nested theme inherits flat unless it sets its own', () => {
    const { container } = render(
      <ThemeProvider theme={createTheme({ grooves: 'flat' })}>
        <ThemeProvider theme={createTheme({ mode: 'dark' })}><i /></ThemeProvider>
        <ThemeProvider theme={createTheme({ grooves: 'inset' })}><b /></ThemeProvider>
      </ThemeProvider>,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset.sgGrooves).toBe('flat');
    expect(container.querySelector('i')!.parentElement!.dataset.sgGrooves).toBe('flat');
    expect(container.querySelector('b')!.parentElement!.dataset.sgGrooves).toBe('inset');
    const { container: plain } = render(<ThemeProvider><span /></ThemeProvider>);
    expect((plain.firstElementChild as HTMLElement).dataset.sgGrooves).toBe('inset');
  });
});

describe('Locale', () => {
  const ko = createTheme({ locale: 'ko-KR' });
  function Show({ id }: { id: string }) { return <output data-testid={id}>{useLocale()}</output>; }
  it('resolves the nearest provider that sets one, else en-US; only a set locale becomes lang', () => {
    render(<>
      <Show id="none" />
      <ThemeProvider theme={ko} data-testid="ko">
        <Show id="outer" />
        <ThemeProvider theme={createTheme({ mode: 'dark' })} data-testid="dark"><Show id="inherit" /></ThemeProvider>
        <ThemeProvider theme={createTheme({ locale: 'ja-JP' })} data-testid="ja"><Show id="inner" /></ThemeProvider>
      </ThemeProvider>
    </>);
    expect(['none', 'outer', 'inherit', 'inner'].map((id) => screen.getByTestId(id).textContent)).toEqual(['en-US', 'ko-KR', 'ko-KR', 'ja-JP']);
    expect(screen.getByTestId('ko').getAttribute('lang')).toBe('ko-KR');
    expect(screen.getByTestId('dark').hasAttribute('lang')).toBe(false);
    expect(screen.getByTestId('ja').getAttribute('lang')).toBe('ja-JP');
  });
  it("a component's own locale beats the provider's", () => {
    render(<ThemeProvider theme={ko}><WeekdayPicker aria-label="themed" /><WeekdayPicker aria-label="own" locale="en-US" /></ThemeProvider>);
    expect(screen.getByRole('group', { name: 'themed' }).querySelector('button')!.getAttribute('aria-label')).toBe('일 (일요일)');
    expect(screen.getByRole('group', { name: 'own' }).querySelector('button')!.getAttribute('aria-label')).toBe('S (Sunday)');
    /* an override is marked in its own language; the rest inherit the provider's lang */
    expect(screen.getByRole('group', { name: 'own' }).getAttribute('lang')).toBe('en-US');
    expect(screen.getByRole('group', { name: 'themed' }).hasAttribute('lang')).toBe(false);
  });
  it('portals carry the lang and the words', () => {
    render(<>
      <ThemeProvider theme={ko}><Portal><span data-testid="ko" /></Portal><Toaster /></ThemeProvider>
      <ThemeProvider><Portal><span data-testid="unset" /></Portal></ThemeProvider>
    </>);
    expect(screen.getByTestId('ko').parentElement!.getAttribute('lang')).toBe('ko-KR');
    expect(screen.getByTestId('unset').parentElement!.hasAttribute('lang')).toBe(false);
    expect(screen.getByRole('region', { name: '알림' })).toBeTruthy();
  });
  it('built-in words in English by default and in Korean for ko; explicit labels win', () => {
    const { unmount } = render(<>
      <Banner title="t" onDismiss={() => {}} />
      <Meter label="m" value={37} /><Meter label="n" value={Number.NaN} />
      <Pagination page={2} pageCount={5} onPageChange={() => {}} />
    </>);
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeTruthy();
    expect(screen.getByRole('meter', { name: 'm' }).getAttribute('aria-valuetext')).toBe('37%');
    expect(screen.getByText('Unavailable')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next page' })).toBeTruthy();
    unmount();
    render(<ThemeProvider theme={ko}>
      <Banner title="t" onDismiss={() => {}} /><Banner title="u" onDismiss={() => {}} labels={{ dismiss: '알림 닫기' }} />
      <Meter label="n" value={Number.NaN} />
      <Stat label="s" value="1" delta="+3%" />
      <Pagination page={2} pageCount={5} onPageChange={() => {}} />
    </ThemeProvider>);
    expect(screen.getByRole('button', { name: '닫기' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '알림 닫기' })).toBeTruthy();
    expect(screen.getByText('알 수 없음')).toBeTruthy();
    expect(screen.getByText('증가')).toBeTruthy();
    expect(screen.getByRole('navigation', { name: '페이지 이동' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '다음 페이지' })).toBeTruthy();
  });
  it('describeWeekdays is plain: en-US unless given a locale', () => {
    expect(describeWeekdays([1, 2, 3, 4, 5])).toBe('Weekdays');
    expect(describeWeekdays([1, 3, 5])).toBe('Mon, Wed, Fri');
    expect(describeWeekdays([1, 2, 3, 4, 5], { locale: 'ko-KR' })).toBe('주중');
  });
  it('DataTable sorts text the locale\'s way, digits by value', () => {
    type R = { id: string; name: string };
    const rows: R[] = ['ä', 'z', 'b', 'item 10', 'item 2'].map((name, i) => ({ id: String(i), name }));
    const T = (p: { locale?: string }) => <DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={[{ key: 'name', header: 'Name', sortable: true }]} defaultSort={{ key: 'name', dir: 'asc' }} {...p} />;
    const names = (c: HTMLElement) => [...c.querySelectorAll('tbody:last-of-type tr')].map((tr) => tr.querySelector('th')?.textContent);
    const en = render(<T />);
    expect(names(en.container)).toEqual(['ä', 'b', 'item 2', 'item 10', 'z']);
    en.unmount();
    const sv = render(<ThemeProvider theme={createTheme({ locale: 'sv-SE' })}><T /></ThemeProvider>);
    expect(names(sv.container)).toEqual(['b', 'item 2', 'item 10', 'z', 'ä']);
    sv.unmount();
    expect(names(render(<ThemeProvider theme={createTheme({ locale: 'sv-SE' })}><T locale="en-US" /></ThemeProvider>).container)).toEqual(['ä', 'b', 'item 2', 'item 10', 'z']);
  });
});

describe('Overlay unmounted while open', () => {
  it('releases the scroll lock and focus trap (e.g. a route change mid-animation)', () => {
    const { unmount } = render(<Dialog open onClose={() => {}} title="열림">내용</Dialog>);
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).not.toBe('hidden');
  });
});

describe('Chip with remove', () => {
  it('is a group with its own remove button (no button inside a button)', () => {
    const rm = vi.fn();
    render(<Chip onRemove={rm}>서울</Chip>);
    const remove = screen.getByRole('button', { name: 'Remove 서울' });
    expect(remove.closest('button')).toBe(remove);
    expect(remove.parentElement?.closest('button')).toBeNull();
    fireEvent.click(remove); expect(rm).toHaveBeenCalled();
  });
  it('puts the ref and other attributes on the chip, disabled on the remove button', () => {
    const ref = { current: null as HTMLElement | null };
    render(<Chip ref={ref} onRemove={() => {}} id="c1" data-city="seoul" title="도시" disabled>서울</Chip>);
    const chip = screen.getByRole('group', { name: '서울' });
    expect(ref.current).toBe(chip);
    expect([chip.id, chip.dataset.city, chip.title]).toEqual(['c1', 'seoul', '도시']);
    expect((screen.getByRole('button', { name: 'Remove 서울' }) as HTMLButtonElement).disabled).toBe(true);
    expect(chip.dataset.disabled).toBe('true');   /* the whole input chip dims (#167) */
  });
});

describe('Sheet', () => {
  /* drag the grabber down by dy px and let go */
  const swipe = (el: Element, dy: number) => {
    fireEvent.pointerDown(el, { pointerId: 1, clientX: 100, clientY: 100, button: 0, pointerType: 'touch' });
    for (let y = 10; y <= dy; y += 10) fireEvent.pointerMove(window, { pointerId: 1, clientX: 100, clientY: 100 + y });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 100, clientY: 100 + dy });
  };
  it('a swipe down closes it only when dismissible; a refused one springs back', () => {
    const close = vi.fn();
    const { rerender } = render(<Sheet open onClose={close} title="필터" dismissible={false}>내용</Sheet>);
    const panel = screen.getByRole('dialog', { name: '필터' });
    const handle = panel.querySelector('[data-sg-drag]')!;
    swipe(handle, 400);
    expect(close).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
    rerender(<Sheet open onClose={close} title="필터">내용</Sheet>);
    swipe(handle, 400);
    expect(close).toHaveBeenCalledWith('swipe');
  });
  it('a refused swipe resists: the sheet follows the finger only a little', () => {
    render(<Sheet open onClose={() => {}} title="필터" dismissible={false}>내용</Sheet>);
    const panel = screen.getByRole('dialog', { name: '필터' });
    const handle = panel.querySelector('[data-sg-drag]')!;
    fireEvent.pointerDown(handle, { pointerId: 2, clientX: 100, clientY: 100, button: 0, pointerType: 'touch' });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 100, clientY: 110 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 100, clientY: 200 });
    const y = parseFloat(panel.style.transform.replace('translateY(', ''));
    expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(30);
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 100, clientY: 200 });
  });
  /* #291: React focuses an autoFocus field as it mounts, before the sheet's trap is set up */
  it('closed, gives the focus back to its trigger, not to its own autoFocus field', async () => {
    function T() {
      const [open, setOpen] = useState(false), [q, setQ] = useState('');
      return (<>
        <button onClick={() => setOpen(true)}>검색 열기</button>
        <Sheet open={open} onClose={() => setOpen(false)} title="검색">
          <SearchField value={q} onChange={(e) => setQ(e.target.value)} placeholder="장소 검색" autoFocus />
        </Sheet>
      </>);
    }
    render(<T />);
    const trigger = screen.getByRole('button', { name: '검색 열기' });
    trigger.focus();
    act(() => { trigger.click(); });
    expect(document.activeElement).toBe(screen.getByPlaceholderText('장소 검색'));
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });
  it('opened while hidden by Activity and shown from another control, gives the focus back to that control', async () => {
    const close = vi.fn();
    const view = (mode: 'visible' | 'hidden', field: boolean) => (<>
      <button>가</button><button>나</button>
      <Activity mode={mode}><Sheet open onClose={close} title="숨김">{field && <input aria-label="칸" autoFocus />}</Sheet></Activity>
    </>);
    const { rerender } = render(view('hidden', false));
    screen.getByRole('button', { name: '가' }).focus();
    rerender(view('hidden', false));
    const b = screen.getByRole('button', { name: '나' });
    b.focus();
    rerender(view('visible', true));   /* shown, with a field that takes the focus as it mounts */
    expect(document.activeElement).toBe(screen.getByLabelText('칸'));
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    expect(close).toHaveBeenCalledWith('escape');
    rerender(<><button>가</button><button>나</button></>);
    expect(document.activeElement).toBe(b);
  });
  it('re-opened during its exit with an autoFocus field that mounts again, gives the focus back to its trigger', async () => {
    const anim = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise(() => {}), cancel() {}, finish() {}, playState: 'running', effect: { getTiming: () => ({ fill: 'both' }) } }) as unknown as Animation);
    try {
      const view = (open: boolean) => (<>
        <button>열기</button>
        <Sheet open={open} onClose={() => {}} title="다시">{open && <input aria-label="칸" autoFocus />}</Sheet>
      </>);
      const { rerender } = render(view(false));
      const trigger = screen.getByRole('button', { name: '열기' });
      trigger.focus();
      rerender(view(true)); await act(async () => {});
      expect(document.activeElement).toBe(screen.getByLabelText('칸'));
      rerender(view(false)); await act(async () => {});   /* its exit runs (never ends here) */
      expect(document.activeElement).toBe(trigger);
      rerender(view(true)); await act(async () => {});    /* again, mid-exit: the field mounts and takes the focus */
      expect(document.activeElement).toBe(screen.getByLabelText('칸'));
      rerender(view(false)); await act(async () => {});
      expect(document.activeElement).toBe(trigger);
    } finally { anim.mockRestore(); }
  });
  /* #290: the Sheet's button stays connected and focusable while the Sheet's exit runs */
  it('closed together with a Dialog opened from it beside it, gives the focus back to the page button', async () => {
    const anim = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise(() => {}), cancel() {}, finish() {}, playState: 'running', effect: { getTiming: () => ({ fill: 'both' }) } }) as unknown as Animation);
    try {
      function T() {
        const [sheet, setSheet] = useState(false), [dialog, setDialog] = useState(false);
        return (<>
          <button onClick={() => setSheet(true)}>필터</button>
          <Sheet open={sheet} onClose={() => setSheet(false)} title="필터"><button onClick={() => setDialog(true)}>초기화</button></Sheet>
          <Dialog open={dialog} onClose={() => setDialog(false)} title="초기화할까요?"
            actions={<Button onClick={() => { setDialog(false); setSheet(false); }}>확인</Button>} />
        </>);
      }
      render(<T />);
      const page = screen.getByRole('button', { name: '필터' });
      page.focus();
      act(() => { page.click(); });
      const reset = screen.getByRole('button', { name: '초기화' });
      reset.focus();
      act(() => { reset.click(); });
      await act(async () => {});
      act(() => { screen.getByRole('button', { name: '확인' }).click(); });   /* closes both; the sheet's exit runs on */
      await act(async () => {});
      expect(document.activeElement).toBe(page);
    } finally { anim.mockRestore(); }
  });
  /* #308: a Popover opened from a button in the Sheet, a Dialog from a button in the Popover; all three closed in one
     update. The Popover's way back (its anchor in the Sheet) is still connected while the Sheet's exit runs */
  it('closed together with a Popover opened from it and a Dialog opened from that, gives the focus back to the page button (#308)', async () => {
    const anim = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise(() => {}), cancel() {}, finish() {}, playState: 'running', effect: { getTiming: () => ({ fill: 'both' }) } }) as unknown as Animation);
    try {
      function T() {
        const opts = useRef<HTMLButtonElement>(null);
        const [sheet, setSheet] = useState(false), [pop, setPop] = useState(false), [dialog, setDialog] = useState(false);
        return (<>
          <button onClick={() => setSheet(true)}>필터</button>
          <Sheet open={sheet} onClose={() => setSheet(false)} title="필터"><button ref={opts} onClick={() => setPop(true)}>옵션</button></Sheet>
          <Popover open={pop} onClose={() => setPop(false)} anchor={opts.current} aria-label="옵션"><button onClick={() => setDialog(true)}>초기화</button></Popover>
          <Dialog open={dialog} onClose={() => setDialog(false)} title="초기화할까요?"
            actions={<Button onClick={() => { setSheet(false); setPop(false); setDialog(false); }}>확인</Button>} />
        </>);
      }
      render(<T />);
      const page = screen.getByRole('button', { name: '필터' });
      page.focus();
      act(() => { page.click(); });
      const opts = screen.getByRole('button', { name: '옵션' });
      opts.focus();
      act(() => { opts.click(); });
      await act(async () => {});
      const reset = screen.getByRole('button', { name: '초기화' });
      reset.focus();
      act(() => { reset.click(); });
      await act(async () => {});
      act(() => { screen.getByRole('button', { name: '확인' }).click(); });   /* closes all three; the exits run on */
      await act(async () => {});
      expect(document.activeElement).toBe(page);
    } finally { anim.mockRestore(); }
  });
  it('mounted open with a Dialog open inside it, each with an autoFocus field: closing both gives the focus back to the trigger', async () => {
    function T() {
      const [shown, setShown] = useState(false), [inner, setInner] = useState(true);
      return (<>
        <button onClick={() => setShown(true)}>열기</button>
        {shown && (
          <Sheet open onClose={() => setShown(false)} title="바깥">
            <input aria-label="바깥 칸" autoFocus />
            <Dialog open={inner} onClose={() => setInner(false)} title="안쪽" dismissible actions={<Button>확인</Button>}><input aria-label="안쪽 칸" autoFocus /></Dialog>
          </Sheet>
        )}
      </>);
    }
    render(<T />);
    const trigger = screen.getByRole('button', { name: '열기' });
    trigger.focus();
    act(() => { trigger.click(); });
    expect(document.activeElement).toBe(screen.getByLabelText('안쪽 칸'));
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '안쪽' })).toBeNull());
    expect(screen.getByRole('dialog', { name: '바깥' }).contains(document.activeElement)).toBe(true);   /* left in the sheet (#104) */
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });
});

describe('ActionSheet', () => {
  it('without a title takes its name from aria-label or aria-labelledby', () => {
    const { rerender } = render(<ActionSheet open onClose={() => {}} aria-label="사진" actions={[{ label: '삭제' }]} />);
    expect(screen.getByRole('dialog', { name: '사진' })).toBeTruthy();
    rerender(<><h2 id="as-h">앨범</h2><ActionSheet open onClose={() => {}} aria-labelledby="as-h" actions={[{ label: '삭제' }]} /></>);
    expect(screen.getByRole('dialog', { name: '앨범' })).toBeTruthy();
    rerender(<ActionSheet open onClose={() => {}} title="공유" aria-label="사진" actions={[{ label: '삭제' }]} />);
    expect(screen.getByRole('dialog', { name: '공유' })).toBeTruthy();
  });
});

describe('Avatar and Badge', () => {
  it('an avatar without a name is decorative; with one it is a named image', () => {
    const { container, rerender } = render(<Avatar />);
    const el = container.querySelector('.sg-avatar')!;
    expect(el.getAttribute('aria-hidden')).toBe('true'); expect(el.hasAttribute('role')).toBe(false);
    rerender(<Avatar name="Ada Lovelace" />);
    expect(screen.getByRole('img', { name: 'Ada Lovelace' }).textContent).toBe('AL');
  });
  it('a badge, a dot too, can be named with label (or aria-label)', () => {
    render(<><Badge dot label="새 메시지" /><Badge aria-label="알림 3개">{3}</Badge><Badge>{5}</Badge></>);
    expect(screen.getByRole('img', { name: '새 메시지' }).className).toContain('sg-badge--dot');
    expect(screen.getByRole('img', { name: '알림 3개' }).textContent).toBe('3');
    expect(screen.getAllByRole('img')).toHaveLength(2);
  });
});

describe('Card', () => {
  it('interactive is a button that takes button attributes; plain is a div', () => {
    const on = vi.fn();
    const ref = { current: null as HTMLElement | null };
    const { rerender } = render(<Card ref={ref} interactive onClick={on} name="pick">장소</Card>);
    const b = screen.getByRole('button', { name: '장소' });
    expect(ref.current).toBe(b); expect(b.getAttribute('type')).toBe('button'); expect(b.getAttribute('name')).toBe('pick');
    fireEvent.click(b); expect(on).toHaveBeenCalled();
    rerender(<Card ref={ref}>장소</Card>);
    expect(ref.current?.tagName).toBe('DIV');
  });
});

describe('ListItem', () => {
  /* an action row's control is what takes focus and what a screen reader lands on, so the caller's attributes and
     the ref go there; the li keeps only the library's own and what concerns it as a list item (#117) */
  it.each([
    ['button', { onClick: () => {} }, 'BUTTON'],
    ['link', { href: '#step-1' }, 'A'],
  ] as const)('a %s row sends its attributes, style and ref to the control, not the li', (_, action, tag) => {
    let target: EventTarget | null = null;
    const key = vi.fn((e: React.KeyboardEvent) => { target = e.currentTarget; });
    const ref = { current: null as HTMLElement | null };
    const { container, rerender } = render(
      <>
        <p id="d1">Ran 3 tools</p>
        <List plain>
          <ListItem ref={ref} title="Step 1" {...action} aria-current="step" aria-label="Step 1, done" aria-describedby="d1" id="step-1"
            data-step="1" onKeyDown={key} className="mine" style={{ color: 'red' }} aria-posinset={3} aria-setsize={9} />
        </List>
      </>,
    );
    const li = container.querySelector('li')!;
    const control = li.firstElementChild as HTMLElement;
    expect(control.tagName).toBe(tag);
    expect(screen.getByRole(tag === 'A' ? 'link' : 'button', { name: 'Step 1, done', description: 'Ran 3 tools', current: 'step' })).toBe(control);
    expect(ref.current).toBe(control);
    ref.current!.focus();
    expect(document.activeElement).toBe(control);
    expect(control.getAttribute('aria-current')).toBe('step');
    expect(control.getAttribute('aria-label')).toBe('Step 1, done');
    expect(control.getAttribute('aria-describedby')).toBe('d1');
    expect(control.id).toBe('step-1');
    expect(control.dataset.step).toBe('1');
    expect(control.className).toBe('sg-list-item sg-list-item--action mine');
    expect(control.style.color).toBe('red');
    fireEvent.keyDown(control, { key: 'Enter' });
    expect(key).toHaveBeenCalledTimes(1);
    expect(target).toBe(control);
    /* the li carries the library's attributes and the row's place in the list, nothing else */
    expect([...li.attributes].map((a) => a.name).sort()).toEqual(['aria-posinset', 'aria-setsize', 'class']);
    expect(li.className).toBe('sg-list-row');
    expect(control.hasAttribute('aria-posinset')).toBe(false);
    /* the ref follows the row when it stops being an action */
    rerender(<List plain><ListItem ref={ref} title="Step 1" /></List>);
    expect(ref.current?.tagName).toBe('LI');
  });
  it('hidden, slot and aria-level stay on the li of an action row', () => {
    const { container } = render(<List><ListItem title="Gone" onClick={() => {}} hidden slot="steps" aria-level={2} /><ListItem title="Shown" href="/" /></List>);
    const [gone, shown] = container.querySelectorAll('li');
    expect(gone.hidden).toBe(true);
    expect(gone.getAttribute('slot')).toBe('steps');
    expect(gone.getAttribute('aria-level')).toBe('2');
    const button = gone.querySelector('button')!;
    expect(['hidden', 'slot', 'aria-level'].some((a) => button.hasAttribute(a))).toBe(false);
    expect(shown.hidden).toBe(false);
  });
  it('the library keeps its own type, handler, href and tone over the caller\'s; a new tab gets noopener', () => {
    const on = vi.fn();
    render(
      <List>
        <ListItem title="Run" onClick={on} tone="danger" {...({ type: 'submit', 'data-tone': 'x' } as object)} />
        <ListItem title="Docs" href="/docs" target="_BLANK" rel="noreferrer opener" />
        <ListItem title="Here" href="/here" rel="nofollow" hrefLang="ko" download="here.txt" referrerPolicy="no-referrer" />
        <ListItem title="Off" onClick={on} target="_blank" download rel="tag" />
      </List>,
    );
    const run = screen.getByRole('button', { name: 'Run' });
    expect(run.getAttribute('type')).toBe('button');
    expect(run.dataset.tone).toBe('danger');
    fireEvent.click(run); expect(on).toHaveBeenCalledTimes(1);
    const docs = screen.getByRole('link', { name: 'Docs' });
    expect(docs.getAttribute('href')).toBe('/docs');
    expect(docs.getAttribute('target')).toBe('_BLANK');
    expect(docs.getAttribute('rel')).toBe('noreferrer noopener');
    const here = screen.getByRole('link', { name: 'Here' });
    expect(here.getAttribute('rel')).toBe('nofollow');
    expect(here.getAttribute('hreflang')).toBe('ko');
    expect(here.getAttribute('download')).toBe('here.txt');
    expect(here.getAttribute('referrerpolicy')).toBe('no-referrer');
    /* the link-only attributes mean nothing on a button row */
    const off = screen.getByRole('button', { name: 'Off' });
    expect(off.hasAttribute('target')).toBe(false);
    expect(off.hasAttribute('download')).toBe(false);
    /* rel is any element's attribute (RDFa), so it goes where the others go */
    expect(off.getAttribute('rel')).toBe('tag');
  });
  it('with href and onClick the row is a link that runs onClick when clicked; disabled stops a button row', () => {
    const on = vi.fn();
    render(<List><ListItem title="Both" href="/both" onClick={on} /><ListItem title="Held" href="/held" onClick={on} disabled /><ListItem title="Off" onClick={on} disabled /></List>);
    /* an enabled link row runs onClick before it is followed, as on Button and Link */
    fireEvent.click(screen.getByRole('link', { name: 'Both' }));
    expect(on).toHaveBeenCalledTimes(1);
    on.mockClear();
    /* a link cannot be disabled (it is still followed), but disabled keeps its onClick from running, as before */
    fireEvent.click(screen.getByRole('link', { name: 'Held' }));
    expect(on).not.toHaveBeenCalled();
    const off = screen.getByRole('button', { name: 'Off' });
    expect((off as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(off);
    expect(on).not.toHaveBeenCalled();
  });
  it('a plain row keeps everything, ref included, on the li', () => {
    const ref = { current: null as HTMLElement | null };
    const { container } = render(
      <List><ListItem ref={ref} title="Email" aria-current="true" id="mail" data-k="v" className="mine" style={{ color: 'red' }} rel="me" /></List>,
    );
    const li = container.querySelector('li')!;
    expect(ref.current).toBe(li);
    expect(li.getAttribute('aria-current')).toBe('true');
    expect(li.id).toBe('mail');
    expect(li.dataset.k).toBe('v');
    expect(li.getAttribute('rel')).toBe('me');
    expect(li.className).toBe('sg-list-row sg-list-item mine');
    expect(li.style.color).toBe('red');
    expect(li.querySelector('button, a')).toBeNull();
  });
});

describe('List density, separators and a selected row (#124)', () => {
  it('a List with nothing set renders as before; density and separators add their classes', () => {
    const { container, rerender } = render(<List><ListItem title="A" /><ListItem title="B" onClick={() => {}} /></List>);
    const ul = container.querySelector('ul')!;
    expect(ul.className).toBe('sg-list');
    expect(container.querySelector('.sg-list-item__check, [aria-current], .sg-list-item__trailing')).toBeNull();
    rerender(<List density="compact" separators={false}><ListItem title="A" /></List>);
    expect(ul.className).toBe('sg-list sg-list--compact sg-list--no-separators');
    rerender(<List titleLines={2}><ListItem title="A" /></List>);
    expect(ul.className).toBe('sg-list sg-list--title-2');
    rerender(<List titleLines={1}><ListItem title="A" /></List>);
    expect(ul.className).toBe('sg-list');
    rerender(<List density="regular" separators><ListItem title="A" /></List>);
    expect(ul.className).toBe('sg-list');
  });
  it.each([
    ['button', { onClick: () => {} }],
    ['link', { href: '#a' }],
  ] as const)('selected on a %s row: aria-current="true" and the check on the control; the other rows keep the check\'s room', (role, action) => {
    const { container } = render(
      <List><ListItem title="A" subtitle="1.2 s" {...action} selected /><ListItem title="B" {...action} selected={false} /></List>,
    );
    const a = screen.getByRole(role, { name: /^A/, current: true });
    expect(a.getAttribute('aria-current')).toBe('true');
    expect(a.parentElement!.hasAttribute('aria-current')).toBe(false);
    const b = screen.getByRole(role, { name: 'B', current: false });
    expect(b.hasAttribute('aria-current')).toBe(false);
    /* both keep a check, hidden from assistive technology; only the selected one is marked to show (by CSS) */
    const checks = container.querySelectorAll('.sg-list-item__check');
    expect(checks).toHaveLength(2);
    checks.forEach((c) => expect(c.getAttribute('aria-hidden')).toBe('true'));
    expect([...checks].map((c) => c.hasAttribute('data-on'))).toEqual([true, false]);
    expect(a.contains(checks[0])).toBe(true);
  });
  it('selected on a plain row puts aria-current on the li, which stays out of the tab order', () => {
    const { container } = render(<List><ListItem title="Step 2" selected /></List>);
    const li = container.querySelector('li')!;
    expect(li.getAttribute('aria-current')).toBe('true');
    expect(li.hasAttribute('tabindex')).toBe(false);
    expect(li.querySelector('.sg-list-item__check')!.hasAttribute('data-on')).toBe(true);
  });
  it('selected keeps a row\'s own aria-current token, and overrides a false; not selected, the caller\'s value goes through', () => {
    render(
      <List>
        <ListItem title="Page" href="/p" selected aria-current="page" />
        <ListItem title="Step" onClick={() => {}} selected aria-current="step" />
        <ListItem title="Off" onClick={() => {}} selected aria-current={false} />
        <ListItem title="OffStr" onClick={() => {}} selected aria-current="false" />
        <ListItem title="Own" onClick={() => {}} aria-current="location" />
        <ListItem title="Unset" onClick={() => {}} selected={false} aria-current="date" />
      </List>,
    );
    expect(screen.getByRole('link', { name: 'Page' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: 'Step' }).getAttribute('aria-current')).toBe('step');
    expect(screen.getByRole('button', { name: 'Off' }).getAttribute('aria-current')).toBe('true');
    expect(screen.getByRole('button', { name: 'OffStr' }).getAttribute('aria-current')).toBe('true');
    expect(screen.getByRole('button', { name: 'Own' }).getAttribute('aria-current')).toBe('location');
    const unset = screen.getByRole('button', { name: 'Unset' });
    expect(unset.getAttribute('aria-current')).toBe('date');
    expect(unset.querySelector('.sg-list-item__check')!.hasAttribute('data-on')).toBe(false);
  });
  it('a row\'s own data-selected goes through, with selected or without', () => {
    const { container } = render(
      <List><ListItem title="A" data-selected="mine" /><ListItem title="B" onClick={() => {}} data-selected="mine" selected /><ListItem title="C" href="/c" data-selected="mine" selected={false} /></List>,
    );
    const [a, b, c] = container.querySelectorAll('li');
    expect(a.dataset.selected).toBe('mine');
    expect((b.firstElementChild as HTMLElement).dataset.selected).toBe('mine');
    expect((c.firstElementChild as HTMLElement).dataset.selected).toBe('mine');
  });
  it('server markup matches the client\'s, so a selected row hydrates without a mismatch', async () => {
    const tree = <List density="compact" separators={false}><ListItem title="A" selected onClick={() => {}} /><ListItem title="B" selected={false} href="/b" /><ListItem title="C" selected /></List>;
    const host = document.createElement('div');
    host.innerHTML = renderToString(tree);
    document.body.appendChild(host);
    const server = host.querySelector('button')!;
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const recoverable = vi.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => { root = hydrateRoot(host, tree, { onRecoverableError: recoverable }); });
      expect(recoverable).not.toHaveBeenCalled();
      expect(err).not.toHaveBeenCalled();
      /* React kept the server's nodes */
      expect(host.querySelector('button')).toBe(server);
      expect(host.querySelectorAll('[aria-current="true"]')).toHaveLength(2);
    } finally {
      act(() => root?.unmount());
      err.mockRestore();
      host.remove();
    }
  });
});

describe('Disabled slider', () => {
  it('ignores the keyboard', () => {
    render(<Slider aria-label="d" disabled defaultValue={40} />);
    const s = screen.getByRole('slider');
    fireEvent.keyDown(s, { key: 'End' });
    expect(s.getAttribute('aria-valuenow')).toBe('40');
  });
});

describe('roving groups with a disabled first item', () => {
  it('keep an enabled item in the tab order', () => {
    render(<SegmentedControl aria-label="seg" options={[{ value: 'a', label: 'A', disabled: true }, { value: 'b', label: 'B' }]} />);
    const radios = screen.getAllByRole('radio');
    expect(radios[1].getAttribute('aria-checked')).toBe('true');
    expect(radios.map((r) => r.tabIndex)).toEqual([-1, 0]);
  });
  it('keep one even when the chosen value is disabled', () => {
    render(<TabBar aria-label="bar" value="a"><Tab value="a" label="A" disabled /><Tab value="b" label="B" /></TabBar>);
    expect(screen.getAllByRole('tab').map((t) => t.tabIndex)).toEqual([-1, 0]);
    render(<Tabs aria-label="tabs" value="a" items={[{ value: 'a', label: 'A', disabled: true, content: 'a' }, { value: 'b', label: 'B', content: 'b' }]} />);
    expect(screen.getAllByRole('tab').slice(2).map((t) => t.tabIndex)).toEqual([-1, 0]);
  });
  it('Tabs, right to left: the left arrow goes to the next tab (#62)', () => {
    render(<div dir="rtl"><Tabs aria-label="tabs" defaultValue="a" items={[{ value: 'a', label: 'A', content: 'a' }, { value: 'b', label: 'B', content: 'b' }, { value: 'c', label: 'C', content: 'c' }]} /></div>);
    const a = screen.getByRole('tab', { name: 'A' });
    a.focus();
    fireEvent.keyDown(a, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'B' }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(a);
  });
});

describe('Portal', () => {
  it('writes no theme settings without a ThemeProvider (the system ones apply)', () => {
    render(<Portal><span data-testid="out" /></Portal>);
    const host = screen.getByTestId('out').parentElement!;
    expect(host.hasAttribute('data-sg-reduce-motion')).toBe(false);
    expect(host.hasAttribute('data-sg-theme')).toBe(false);
  });
  it('carries the resolved settings inside one', () => {
    render(<ThemeProvider theme={createTheme({ mode: 'dark', reduceMotion: true, grooves: 'flat' })}><Portal><span data-testid="in" /></Portal></ThemeProvider>);
    const host = screen.getByTestId('in').parentElement!;
    expect(host.dataset.sgReduceMotion).toBe('true');
    expect({ ...host.dataset }).toMatchObject({ sgTheme: 'system', sgMode: 'dark', sgContrast: 'system' });   /* the contrast is the system's */
    expect(host.dataset.sgGrooves).toBe('flat');
  });
  /* the class on a provider reduces transparency inside it in CSS; a panel in a portal leaves its DOM, so the provider
     resolves the class too and the portal carries it (#91) */
  it('carries reduced transparency given as the class on the provider', () => {
    render(<ThemeProvider theme={createTheme({ reduceTransparency: false })} className="app sg-reduce-transparency"><Portal><span data-testid="cls" /></Portal></ThemeProvider>);
    const host = screen.getByTestId('cls').parentElement!;
    expect(host.dataset.sgReduceTransparency).toBe('true');
    expect(host.classList.contains('sg-reduce-transparency')).toBe(true);
    /* the provider's own element says so too, so its attribute and its class agree */
    expect(host.ownerDocument.querySelector('.app')!.getAttribute('data-sg-reduce-transparency')).toBe('true');
  });
  it('takes the class as HTML does: whole tokens split on ASCII whitespace', () => {
    render(<>
      <ThemeProvider theme={createTheme({ reduceTransparency: false })} className="no-sg-reduce-transparency-here"><Portal><span data-testid="near" /></Portal></ThemeProvider>
      {/* a non-breaking space is part of a class token in HTML: "app\u00a0sg-reduce-transparency" is one unrelated class */}
      <ThemeProvider theme={createTheme({ reduceTransparency: false })} className={'app\u00a0sg-reduce-transparency'}><Portal><span data-testid="nbsp" /></Portal></ThemeProvider>
      <ThemeProvider theme={createTheme({ reduceTransparency: false })} className={'app\tsg-reduce-transparency'}><Portal><span data-testid="tab" /></Portal></ThemeProvider>
    </>);
    expect(screen.getByTestId('near').parentElement!.dataset.sgReduceTransparency).toBe('false');
    expect(screen.getByTestId('nbsp').parentElement!.dataset.sgReduceTransparency).toBe('false');
    expect(screen.getByTestId('tab').parentElement!.dataset.sgReduceTransparency).toBe('true');
  });
  /* the reported call: the class alone, the setting left at 'system'. Written "true" from the server on, so the CSS,
     the portals after hydration and useTheme agree from the first paint */
  it('with the class alone (setting left to the system), the provider is reduced from the server render on', () => {
    const html = renderToString(<ThemeProvider className="sg-reduce-transparency"><span>x</span></ThemeProvider>);
    expect(html).toMatch(/data-sg-reduce-transparency="true"/);
  });
});

describe('Sidebar', () => {
  it('floats as glass by default; attached is an opaque panel with no glass, whatever `glass` says', () => {
    const { container, rerender } = render(<Sidebar aria-label="Docs"><SidebarItem>Home</SidebarItem></Sidebar>);
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toContain('sg-glass');
    expect(root.className).not.toContain('sg-sidebar--attached');
    rerender(<Sidebar aria-label="Docs" attached glass><SidebarItem>Home</SidebarItem></Sidebar>);
    expect(root.className).toContain('sg-sidebar--attached');
    expect(root.className).not.toContain('sg-glass');
    rerender(<Sidebar aria-label="Docs" glass={false}><SidebarItem>Home</SidebarItem></Sidebar>);
    expect(root.className).not.toContain('sg-glass');
  });
  it('names the navigation landmark; header and footer sit outside it, in order, and only when given', () => {
    const { container, rerender } = render(
      <Sidebar aria-label="Sessions" header={<span>Brand</span>} footer={<button type="button">New session</button>}>
        <SidebarItem>One</SidebarItem>
      </Sidebar>,
    );
    const nav = screen.getByRole('navigation', { name: 'Sessions' });
    expect(nav.contains(screen.getByText('One'))).toBe(true);
    expect(nav.contains(screen.getByText('Brand'))).toBe(false);
    expect(nav.contains(screen.getByRole('button', { name: 'New session' }))).toBe(false);
    const frame = container.querySelector('.sg-sidebar__frame')!;
    expect([...frame.children].map((e) => e.className)).toEqual(['sg-sidebar__header', 'sg-sidebar__scroll', 'sg-sidebar__footer']);
    expect(container.firstElementChild!.hasAttribute('aria-label')).toBe(false);
    rerender(<Sidebar aria-label="Sessions" header={null} footer={false}><SidebarItem>One</SidebarItem></Sidebar>);
    expect(container.querySelector('.sg-sidebar__header, .sg-sidebar__footer')).toBeNull();
    rerender(<Sidebar aria-label="Sessions" header={true} footer={0}><SidebarItem>One</SidebarItem></Sidebar>);
    expect(container.querySelector('.sg-sidebar__header')).toBeNull();
    expect(container.querySelector('.sg-sidebar__footer')?.textContent).toBe('0');
  });
  it('focus within the list reads its edges again: a list moved without a scroll event (Firefox) is not left marked', async () => {
    render(<Sidebar aria-label="Docs"><SidebarItem>Inbox</SidebarItem><SidebarItem>Sent</SidebarItem></Sidebar>);
    const n = screen.getByRole('navigation', { name: 'Docs' });
    let top = 40;
    Object.defineProperty(n, 'scrollHeight', { configurable: true, get: () => 400 });
    Object.defineProperty(n, 'clientHeight', { configurable: true, get: () => 200 });
    Object.defineProperty(n, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
    fireEvent.scroll(n);
    await waitFor(() => expect(n.hasAttribute('data-sg-more-start')).toBe(true));
    /* back at the top with no scroll event (a direction changed with its scrollTop in one task, in Firefox) */
    top = 0;
    fireEvent.focusIn(screen.getByRole('button', { name: 'Inbox' }));
    await waitFor(() => expect(n.hasAttribute('data-sg-more-start')).toBe(false));
    expect(n.hasAttribute('data-sg-more-end')).toBe(true);
    /* the list itself, which Firefox stops on, reads them too */
    top = 200;
    fireEvent.focusIn(n);
    await waitFor(() => expect(n.hasAttribute('data-sg-more-end')).toBe(false));
    expect(n.hasAttribute('data-sg-more-start')).toBe(true);
  });
  it('forwards its ref to the panel; role and the landmark name and description go to the one <nav>', () => {
    let el: HTMLElement | null = null;
    render(<><Sidebar ref={(e) => { el = e; }} id="side" role="navigation" aria-label="Docs" aria-describedby="hint"><SidebarItem>Home</SidebarItem></Sidebar><p id="hint">All pages</p></>);
    expect(el!.classList.contains('sg-sidebar')).toBe(true);
    expect(el!.id).toBe('side');
    expect(el!.hasAttribute('role')).toBe(false);
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Docs' }).getAttribute('aria-describedby')).toBe('hint');
  });
  it('a section is a group named by its header; without one (untyped callers) it is an unnamed group', () => {
    render(
      <Sidebar aria-label="Docs">
        <SidebarSection header="Library"><SidebarItem>All</SidebarItem><SidebarItem>Starred</SidebarItem></SidebarSection>
        <SidebarSection header={undefined as unknown as string}><SidebarItem>Loose</SidebarItem></SidebarSection>
        <SidebarSection header={0}><SidebarItem>Zero</SidebarItem></SidebarSection>
        <SidebarSection header={true}><SidebarItem>Flag</SidebarItem></SidebarSection>
      </Sidebar>,
    );
    const lib = screen.getByRole('group', { name: 'Library' });
    expect(lib.contains(screen.getByRole('button', { name: 'Starred' }))).toBe(true);
    expect(screen.getByRole('group', { name: '0' }).contains(screen.getByRole('button', { name: 'Zero' }))).toBe(true);
    const loose = screen.getByRole('button', { name: 'Loose' }).closest('[role="group"]')!;
    expect(loose.hasAttribute('aria-labelledby')).toBe(false);
    const flag = screen.getByRole('button', { name: 'Flag' }).closest('[role="group"]')!;
    expect(flag.hasAttribute('aria-labelledby')).toBe(false);
    expect(flag.querySelector('.sg-sidebar__section-header')).toBeNull();
  });
  it('the label and count name an item, as they show; the subtitle describes it', () => {
    const { rerender } = render(
      <Sidebar aria-label="Docs"><SidebarItem icon={<svg />} subtitle="direct · haiku" count={3} selected>Quarterly report</SidebarItem></Sidebar>,
    );
    const item = screen.getByRole('button', { name: 'Quarterly report 3' });
    expect(item.getAttribute('aria-current')).toBe('page');
    const sub = document.getElementById(item.getAttribute('aria-describedby')!)!;
    expect(sub.textContent).toBe('direct · haiku');
    expect(sub.getAttribute('aria-hidden')).toBe('true');
    /* an icon with a name of its own still names an icon-only item, as in 0.5 */
    /* an app's own description is kept beside the subtitle; its own name wins */
    rerender(<Sidebar aria-label="Docs"><SidebarItem subtitle="sub" aria-label="Report, 3 turns" aria-describedby="ext">Report</SidebarItem><span id="ext">extra</span></Sidebar>);
    const own = screen.getByRole('button', { name: 'Report, 3 turns' });
    expect(own.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent)).toEqual(['sub', 'extra']);
    rerender(<Sidebar aria-label="Docs"><SidebarItem icon={<img alt="Settings" />} /></Sidebar>);
    screen.getByRole('button', { name: 'Settings' });
    rerender(<Sidebar aria-label="Docs"><SidebarItem href="/x">Plain</SidebarItem></Sidebar>);
    const link = screen.getByRole('link', { name: 'Plain' });
    expect(link.hasAttribute('aria-describedby')).toBe(false);
  });
  it('marks the frame while it scrolls as a whole (its rim, #244), watching the frame and its slots; unmarks it on unmount', () => {
    const fired: ResizeObserverCallback[] = [], watched = new Set<Element>();
    vi.stubGlobal('ResizeObserver', class { constructor(cb: ResizeObserverCallback) { fired.push(cb); } observe(e: Element) { watched.add(e); } disconnect() { watched.clear(); } });
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
    const size = { content: 400, box: 300 };
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-sidebar__frame') ? size.content : 0; });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-sidebar__frame') ? size.box : 0; });
    try {
      const { container, unmount } = render(<Sidebar aria-label="Docs" header={<span>Brand</span>} footer={<span>Account</span>}><SidebarItem>Home</SidebarItem></Sidebar>);
      const frame = container.querySelector('.sg-sidebar__frame')!;
      expect([frame, ...frame.children].every((e) => watched.has(e))).toBe(true);
      const fire = () => act(() => { fired.forEach((f) => f([], {} as ResizeObserver)); frames.splice(0).forEach((f) => f(0)); });
      fire();
      expect(frame.hasAttribute('data-sg-scrolls')).toBe(true);
      size.content = 300;
      fire();
      expect(frame.hasAttribute('data-sg-scrolls')).toBe(false);
      size.content = 301;
      fire();
      expect(frame.hasAttribute('data-sg-scrolls')).toBe(true);
      unmount();
      expect(frame.hasAttribute('data-sg-scrolls')).toBe(false);
    } finally {
      vi.restoreAllMocks(); vi.unstubAllGlobals();
    }
  });
});

describe('SearchField landmark (#395)', () => {
  it('names its search landmark as its field; two fields give two landmarks told apart; landmark={false} gives none', () => {
    render(<><SearchField aria-label="Find a product" /><SearchField label="Filter the list" landmark={false} /><SearchField /></>);
    expect(screen.getByRole('search', { name: 'Find a product' })).toBeTruthy();
    expect(screen.getByRole('search', { name: 'Search' })).toBeTruthy();
    expect(screen.getAllByRole('search')).toHaveLength(2);
    expect(screen.getByRole('searchbox', { name: 'Filter the list' }).closest('.sg-search')!.hasAttribute('role')).toBe(false);
    expect(screen.getByRole('searchbox', { name: 'Find a product' })).toBeTruthy();
  });
  it('a visible label elsewhere (aria-labelledby) names both; a blank aria-label gives way to label, then the word, on both', () => {
    render(<><h2 id="h">Places</h2><SearchField aria-labelledby="h" /><SearchField aria-label=" " label="Docs" /><SearchField aria-label="" label=" " /></>);
    expect(screen.getByRole('search', { name: 'Places' })).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: 'Places' })).toBeTruthy();
    expect(screen.getByRole('search', { name: 'Docs' })).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: 'Docs' })).toBeTruthy();
    expect(screen.getByRole('search', { name: 'Search' })).toBeTruthy();
    expect(screen.getByRole('searchbox', { name: 'Search' })).toBeTruthy();
  });
  it('a labelledby whose ids are not there leaves the string name on the landmark', () => {
    render(<SearchField aria-labelledby="missing" label="Docs" />);
    expect(screen.getByRole('search', { name: 'Docs' })).toBeTruthy();
  });
});

describe('Tabs keepMounted (#395, L9)', () => {
  function Field({ id }: { id: string }) { return <input aria-label={`field ${id}`} />; }
  const items = [
    { value: 'a', label: 'A', content: <Field id="a" /> },
    { value: 'b', label: 'B', content: <Field id="b" /> },
    { value: 'c', label: 'C', content: <Field id="c" /> },
  ];
  it('keeps a tab once shown mounted while hidden; one not yet shown is not mounted; each tab controls its own panel', async () => {
    render(<Tabs aria-label="T" items={items} keepMounted />);
    const a = screen.getByLabelText('field a') as HTMLInputElement;
    fireEvent.change(a, { target: { value: 'typed' } });
    expect(screen.queryByLabelText('field c')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'B' }));
    await waitFor(() => expect(screen.getByLabelText('field b')).toBeTruthy());
    expect((screen.getByLabelText('field a', { selector: 'input' }) as HTMLInputElement).value).toBe('typed');
    expect(a.closest('[role="tabpanel"]')!.hasAttribute('hidden')).toBe(true);
    expect(screen.getByRole('tabpanel', { name: 'B' })).toBeTruthy();
    for (const tab of screen.getAllByRole('tab')) expect(document.getElementById(tab.getAttribute('aria-controls')!)!.getAttribute('aria-labelledby')).toBe(tab.id);
    fireEvent.click(screen.getByRole('tab', { name: 'A' }));
    await waitFor(() => expect(screen.getByRole('tabpanel', { name: 'A' })).toBeTruthy());
    expect(screen.getByLabelText('field a')).toBe(a);
  });
  it('every tab has its panel from the server render on; only the selected one has content', () => {
    const html = renderToString(<Tabs aria-label="T" items={items} keepMounted />);
    const box = document.createElement('div'); box.innerHTML = html;
    expect(box.querySelectorAll('[role="tabpanel"]')).toHaveLength(3);
    for (const tab of box.querySelectorAll('[role="tab"]')) expect(box.querySelector(`#${CSS.escape(tab.getAttribute('aria-controls')!)}`)).toBeTruthy();
    expect(box.querySelectorAll('input')).toHaveLength(1);
    expect(box.querySelectorAll('[role="tabpanel"]:not([hidden])')).toHaveLength(1);
  });
  it('a tab skipped while its content suspends is not mounted later, and does not hold back the next', async () => {
    let ready = false, resolve = () => {};
    const gate = new Promise<void>((r) => { resolve = () => { ready = true; r(); }; });
    let mounted = 0;
    function Slow() { if (!ready) throw gate; useEffect(() => { mounted++; }, []); return <input aria-label="field b" />; }
    const list = [items[0], { value: 'b', label: 'B', content: <Slow /> }, items[2]];
    render(<Suspense fallback="loading"><Tabs aria-label="T" items={list} keepMounted /></Suspense>);
    fireEvent.click(screen.getByRole('tab', { name: 'B' }));
    fireEvent.click(screen.getByRole('tab', { name: 'C' }));
    await waitFor(() => expect(screen.getByRole('tabpanel', { name: 'C' })).toBeTruthy());
    expect(screen.getByLabelText('field c')).toBeTruthy();
    await act(async () => { resolve(); await gate; });
    expect(screen.queryByLabelText('field b')).toBeNull();
    expect(mounted).toBe(0);
  });
  it('focus taken before hydration is handed over; a focus that left the panel earlier is not taken back', async () => {
    function App({ v, editing }: { v: string; editing: boolean }) {
      const list = [{ value: 'a', label: 'A', content: editing ? <input aria-label="field a" /> : <span>done</span> }, items[1]];
      return <Tabs aria-label="T" items={list} keepMounted value={v} />;
    }
    const box = document.createElement('div'); document.body.append(box);
    box.innerHTML = renderToString(<App v="a" editing />);
    (box.querySelector('input') as HTMLInputElement).focus();
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => { root = hydrateRoot(box, <App v="a" editing />); });
    await act(async () => { root.render(<App v="b" editing />); });
    await waitFor(() => expect(document.activeElement).toBe(within(box).getByRole('tabpanel', { name: 'B' })));
    /* back on A, its field is focused and then goes (an edit that ends): the focus falls to the page, and a later
       switch leaves it there */
    await act(async () => { root.render(<App v="a" editing />); });
    await waitFor(() => expect(within(box).getByRole('tabpanel', { name: 'A' })).toBeTruthy());
    within(box).getByLabelText('field a').focus();
    await act(async () => { root.render(<App v="a" editing={false} />); });
    (document.activeElement as HTMLElement | null)?.blur();
    expect(document.activeElement).toBe(document.body);
    await act(async () => { root.render(<App v="b" editing={false} />); });
    expect(document.activeElement).toBe(document.body);
    act(() => root.unmount()); box.remove();
  });
  it('a panel that has the focus itself hands it on at the next switch', async () => {
    const { rerender } = render(<Tabs aria-label="T" items={items} keepMounted value="a" />);
    screen.getByRole('tabpanel', { name: 'A' }).focus();
    rerender(<Tabs aria-label="T" items={items} keepMounted value="b" />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('tabpanel', { name: 'B' })));
  });
  it('removing the selected tab while the focus is on the page leaves it there; an edit ended by the switch hands it over', async () => {
    const { rerender } = render(<Tabs aria-label="T" items={items} keepMounted value="a" />);
    expect(document.activeElement).toBe(document.body);
    rerender(<Tabs aria-label="T" items={items.slice(1)} keepMounted value="b" />);
    await waitFor(() => expect(screen.getByRole('tabpanel', { name: 'B' })).toBeTruthy());
    expect(document.activeElement).toBe(document.body);
    /* the field B's focus is in goes in the same update that switches to C */
    const withField = (on: boolean) => [items[1], { ...items[1], value: 'x', label: 'X', content: on ? <input aria-label="field x" /> : <span>saved</span> }];
    rerender(<Tabs aria-label="T" items={withField(true)} keepMounted value="x" />);
    await waitFor(() => expect(screen.getByLabelText('field x')).toBeTruthy());
    screen.getByLabelText('field x').focus();
    rerender(<Tabs aria-label="T" items={withField(false)} keepMounted value="b" />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('tabpanel', { name: 'B' })));
  });
  it('focus in a panel being hidden, or removed with its tab, moves to the panel shown; off by default', async () => {
    const { rerender: r0, unmount } = render(<Tabs aria-label="T" items={items} keepMounted value="b" />);
    screen.getByLabelText('field b').focus();
    r0(<Tabs aria-label="T" items={items.filter((i) => i.value !== 'b')} keepMounted value="a" />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('tabpanel', { name: 'A' })));
    unmount();
    const { rerender } = render(<Tabs aria-label="T" items={items} keepMounted value="a" />);
    screen.getByLabelText('field a').focus();
    rerender(<Tabs aria-label="T" items={items} keepMounted value="b" />);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('tabpanel', { name: 'B' })));
    rerender(<Tabs aria-label="T" items={items.slice(1)} keepMounted value="b" />);
    expect(screen.queryByLabelText('field a')).toBeNull();
    rerender(<Tabs aria-label="T" items={items} value="b" />);
    expect(screen.getAllByRole('tabpanel', { hidden: true })).toHaveLength(1);
  });
});
