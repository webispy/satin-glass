/* TabBar and AvatarGroup read their children: a fragment's count one by one, and what is not a Tab is no tab (#810 R-476). */
// components: TabBar, Tab, AvatarGroup
import { Fragment, lazy, StrictMode, type ComponentType, type ReactElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Avatar, AvatarGroup, Tab, TabBar, type TabBarProps, type TabProps } from '../src';

let warn: MockInstance<typeof console.warn>, error: MockInstance<typeof console.error>;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); error = vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

/* `children` is typed as Tab elements; what an app can still pass (a condition's `false`) goes through here */
const Bar = ({ children, ...rest }: Omit<TabBarProps, 'children'> & { children?: ReactNode }) => <TabBar aria-label="t" {...rest}>{children as ReactElement<TabProps>[]}</TabBar>;
const names = () => screen.queryAllByRole('tab').map((t) => t.textContent);
const selected = () => screen.getAllByRole('tab').filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent);
const MyTab = ({ id }: { id: string }) => <Tab value={id} label={id} />;

describe('TabBar: its children', () => {
  it('a fragment\'s tabs, nested ones too, each in its place', () => {
    render(<Bar><Tab value="a" label="A" /><><Tab value="b" label="B" /><><Tab value="c" label="C" /></></><Tab value="d" label="D" /></Bar>);
    expect(names()).toEqual(['A', 'B', 'C', 'D']);
    expect(warn).not.toHaveBeenCalled(); expect(error).not.toHaveBeenCalled();
  });

  it('conditional children: false and null are nothing, on their own or in a fragment', () => {
    render(<Bar>{false}<Tab value="a" label="A" />{null}<>{false}<Tab value="b" label="B" />{null}</></Bar>);
    expect(names()).toEqual(['A', 'B']);
    expect(warn).not.toHaveBeenCalled();
  });

  it('a <div> is not a tab: left out, and said once per bar', () => {
    const bar = (n: number) => <StrictMode><Bar><Tab value="a" label="A" /><div>{n}</div></Bar></StrictMode>;
    const r = render(bar(1));
    r.rerender(bar(2));
    expect(names()).toEqual(['A']);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toMatch(/^@satin-glass\/react TabBar: <div> .*`<Tab>` elements directly or in a fragment/);
    render(bar(1));
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('a component that returns a Tab cannot be read: left out, and named in the warning', () => {
    render(<Bar><MyTab id="x" /><Tab value="a" label="A" /></Bar>);
    expect(names()).toEqual(['A']);
    expect(selected()).toEqual(['A']);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain('<MyTab>');
  });

  it('an app\'s own component with a Tab\'s options is read as a tab, as it always was', () => {
    const Own = (_: TabProps) => null;
    render(<Bar><Own value="a" label="A" /><Tab value="b" label="B" /></Bar>);
    expect(names()).toEqual(['A', 'B']);
    expect(warn).not.toHaveBeenCalled();
  });

  it('a value alone does not make a tab: a field, a label made inside, a number', () => {
    const Inside = (_: { value: string }) => null, Odd = (_: { value: number; label: string }) => null;
    render(<Bar><input value="x" readOnly /><Inside value="y" /><Odd value={3} label="Three" /><Tab value="" label="Empty" /><Tab value="a" label="A" /></Bar>);
    expect(names()).toEqual(['Empty', 'A']);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('a Tab written in a server component may come as a lazy reference, and is a tab', () => {
    const Ref = lazy(async () => ({ default: Tab as ComponentType<TabProps> }));
    render(<Bar><Ref value="a" label="A" /><><Ref value="b" label="B" /></></Bar>);
    expect(names()).toEqual(['A', 'B']);
    expect(warn).not.toHaveBeenCalled();
  });

  it('starts on the first enabled tab, one in a fragment included', () => {
    render(<Bar><Tab value="a" label="A" disabled /><><Tab value="b" label="B" disabled /><Tab value="c" label="C" /></><Tab value="d" label="D" /></Bar>);
    expect(selected()).toEqual(['C']);
  });

  it('the arrow keys go through a fragment\'s tabs in order', () => {
    const on = vi.fn();
    render(<Bar onChange={on}><Tab value="a" label="A" /><><Tab value="b" label="B" /><Tab value="c" label="C" /></><Tab value="d" label="D" /></Bar>);
    screen.getAllByRole('tab')[0].focus();
    for (let i = 0; i < 4; i++) fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(on.mock.calls.map((c) => c[0])).toEqual(['b', 'c', 'd', 'a']);
    expect(document.activeElement?.textContent).toBe('A');
  });

  it('the server draws the same tabs as for the direct form, and warns of nothing', () => {
    const a = <Tab key="a" value="a" label="A" />, b = <Tab key="b" value="b" label="B" />, c = <Tab key="c" value="c" label="C" />;
    const html = renderToString(<Bar>{a}<>{b}<>{c}</></><div /></Bar>);
    expect(html).toBe(renderToString(<Bar>{a}{b}{c}</Bar>));
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('AvatarGroup: its children', () => {
  it('a fragment\'s portraits count one by one: the same group and +N as the direct form', () => {
    const direct = renderToString(<AvatarGroup max={3}><Avatar name="Ann" /><Avatar name="Bo" /><Avatar name="Cy" /><Avatar name="Di" /><Avatar name="Ed" /></AvatarGroup>);
    const el = <AvatarGroup max={3}><Avatar name="Ann" /><><Avatar name="Bo" /><><Avatar name="Cy" /></></><><Avatar name="Di" /><Avatar name="Ed" /></></AvatarGroup>;
    expect(renderToString(el)).toBe(direct);
    error.mockClear();   /* React 18 says that a layout effect does nothing on the server */
    const { container } = render(el);
    expect([...container.querySelectorAll('.sg-avatar')].map((x) => x.getAttribute('aria-label'))).toEqual(['Ann', 'Bo', 'Cy']);
    expect(container.querySelector('.sg-avatar-group__more')?.textContent).toBe('+2');
    expect(error).not.toHaveBeenCalled();
  });

  it('two fragments whose portraits have the same keys: each keeps its own', () => {
    const { container } = render(<AvatarGroup><><Avatar key="x" name="Ann" /></><><Avatar key="x" name="Bo" /></></AvatarGroup>);
    expect(container.querySelectorAll('.sg-avatar')).toHaveLength(2);
    expect(error).not.toHaveBeenCalled();
  });

  it('a fragment\'s portrait cannot take the key of a direct one, whatever the app\'s keys', () => {
    for (const sep of ['/', ':']) {
      const { container, unmount } = render(<AvatarGroup><Avatar key={`a${sep}.$b`} name="Ann" /><Fragment key="a"><Avatar key="b" name="Bo" /></Fragment></AvatarGroup>);
      expect(container.querySelectorAll('.sg-avatar')).toHaveLength(2);
      expect(error).not.toHaveBeenCalled();
      unmount();
    }
  });

  it('a component that draws an Avatar is still a portrait, given the size', () => {
    const Person = ({ size }: { size?: number }) => <Avatar name="Ann" size={size} />;
    const { container } = render(<AvatarGroup size={24}><Person /><Avatar name="Bo" /></AvatarGroup>);
    expect([...container.querySelectorAll<HTMLElement>('.sg-avatar')].map((x) => x.style.getPropertyValue('--_s'))).toEqual(['24px', '24px']);
    expect(warn).not.toHaveBeenCalled();
  });
});
