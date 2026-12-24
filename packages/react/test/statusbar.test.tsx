/* StatusBar (#27): the call with nothing set, its name in each language and by the app's own label, bare text made an
   item, the two groups and the spacer between them, dividers, StatusItem's decorative mark, StatusButton's native
   button (type, name, disabled, ref) and server rendering. Widths (the shared room, the ellipsis, the sideways scroll)
   are measured in the browser in tests/e2e/spec/statusbar.spec.mjs. */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { StatusBar, StatusItem, StatusButton, ThemeProvider, createTheme } from '../src';

const bar = () => screen.getByRole('region');

describe('StatusBar', () => {
  it('with nothing set: a region named “Status bar”, its text an item', () => {
    render(<StatusBar>Ready</StatusBar>);
    expect(bar().getAttribute('aria-label')).toBe('Status bar');
    expect(bar().className).toBe('sg-statusbar');
    expect(bar().querySelector('.sg-statusbar__item > .sg-statusbar__text')!.textContent).toBe('Ready');
    expect(bar().hasAttribute('aria-live')).toBe(false);
  });
  it('is named in Korean under a Korean theme', () => {
    render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><StatusBar>준비</StatusBar></ThemeProvider>);
    expect(bar().getAttribute('aria-label')).toBe('상태 표시줄');
  });
  it('takes the app’s name: aria-labelledby (the label stays, for when it points nowhere), then aria-label; a blank one counts as left out', () => {
    const { rerender } = render(<><h2 id="h">Build</h2><StatusBar aria-labelledby="h">x</StatusBar></>);
    expect([bar().getAttribute('aria-labelledby'), bar().getAttribute('aria-label')]).toEqual(['h', 'Status bar']);
    rerender(<StatusBar aria-label="Editor status">x</StatusBar>);
    expect(bar().getAttribute('aria-label')).toBe('Editor status');
    rerender(<StatusBar aria-label="  " aria-labelledby=" ">x</StatusBar>);
    expect([bar().getAttribute('aria-label'), bar().hasAttribute('aria-labelledby')]).toEqual(['Status bar', false]);
  });
  it('lays the children out first, then the spacer, then the trailing group; bare text in fragments too; dividers is a class', () => {
    const track = () => bar().querySelector('.sg-statusbar__track')!;
    const { rerender } = render(<StatusBar trailing={<><StatusButton>UTF-8</StatusButton>LF</>}><><StatusItem>Ready</StatusItem>{3}</></StatusBar>);
    expect([...track().children].map((c) => c.className)).toEqual(['sg-statusbar__item', 'sg-statusbar__item sg-statusbar__item--short', 'sg-statusbar__spacer', 'sg-statusbar__button', 'sg-statusbar__item sg-statusbar__item--short']);
    expect(bar().querySelector('.sg-statusbar__spacer')!.getAttribute('aria-hidden')).toBe('true');
    /* no trailing group (an empty string is none): no spacer taking room */
    rerender(<StatusBar trailing="">Ready to go</StatusBar>);
    expect([...track().children].map((c) => c.className)).toEqual(['sg-statusbar__item']);
    expect(bar().classList.contains('sg-statusbar--dividers')).toBe(false);
    rerender(<StatusBar dividers>Ready</StatusBar>);
    expect([bar().classList.contains('sg-statusbar--dividers'), bar().classList.contains('sg-statusbar--dividers-full')]).toEqual([true, false]);
    rerender(<StatusBar dividers="full">Ready</StatusBar>);
    expect([bar().classList.contains('sg-statusbar--dividers'), bar().classList.contains('sg-statusbar--dividers-full')]).toEqual([true, true]);
  });
  it('forwards its ref and other attributes to the region', () => {
    const ref = createRef<HTMLDivElement>();
    render(<StatusBar ref={ref} id="s" data-x="1">Ready</StatusBar>);
    expect([ref.current, bar().id, bar().dataset.x]).toEqual([bar(), 's', '1']);
  });
  it('renders the same on the server', () => {
    const html = renderToString(<StatusBar trailing={<StatusButton label="Alerts" icon={<svg />} />}>Ready</StatusBar>);
    expect(html).toContain('role="region"');
    expect(html).toContain('aria-label="Status bar"');
    expect(html).toContain('aria-label="Alerts"');
  });
});

describe('StatusItem', () => {
  it('hides its mark from assistive technology', () => {
    render(<StatusBar><StatusItem icon={<svg data-testid="i" />}>Connected</StatusItem></StatusBar>);
    expect(screen.getByTestId('i').parentElement!.getAttribute('aria-hidden')).toBe('true');
    expect(bar().textContent).toBe('Connected');
  });
  it('passes aria-live through for an item the app wants read out', () => {
    render(<StatusBar><StatusItem aria-live="polite">3 tasks</StatusItem></StatusBar>);
    expect(screen.getByText('3 tasks').parentElement!.getAttribute('aria-live')).toBe('polite');
  });
});

describe('StatusButton', () => {
  it('is a native button that submits nothing, named by its text', () => {
    const submit = vi.fn((e: Event) => e.preventDefault()), click = vi.fn();
    render(<form onSubmit={submit as never}><StatusButton icon={<svg />} onClick={click}>UTF-8</StatusButton></form>);
    const b = screen.getByRole('button', { name: 'UTF-8' });
    expect(b.getAttribute('type')).toBe('button');
    fireEvent.click(b);
    expect([click.mock.calls.length, submit.mock.calls.length]).toEqual([1, 0]);
  });
  it('a visible label that may be left out does not type-check (it would leave the button unnamed)', () => {
    // @ts-expect-error: false is not a label
    const bad = <StatusButton icon={<svg />}>{false}</StatusButton>;
    // @ts-expect-error: nor is an empty fragment
    const empty = <StatusButton icon={<svg />}><></></StatusButton>;
    expect([bad, empty].every(Boolean)).toBe(true);
  });
  it('icon only: named by label, shown as its title (an app’s title wins)', () => {
    const { rerender } = render(<StatusButton icon={<svg />} label="Notifications" />);
    let b = screen.getByRole('button', { name: 'Notifications' });
    expect([b.getAttribute('title'), b.classList.contains('sg-statusbar__button--icon')]).toEqual(['Notifications', true]);
    rerender(<StatusButton icon={<svg />} label="Notifications" title="3 new" />);
    b = screen.getByRole('button', { name: 'Notifications' });
    expect(b.getAttribute('title')).toBe('3 new');
  });
  it('forwards disabled, trigger attributes and its ref', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<StatusButton ref={ref} disabled aria-haspopup="menu" aria-expanded={false}>Model</StatusButton>);
    const b = screen.getByRole('button', { name: 'Model' });
    expect([ref.current, (b as HTMLButtonElement).disabled, b.getAttribute('aria-haspopup'), b.getAttribute('aria-expanded')]).toEqual([b, true, 'menu', 'false']);
  });
});

describe('StatusButton in a narrow bar (#610 R-133)', () => {
  it('with an icon, its words are its title too, for when the bar shows the icon alone; the name stays its words', () => {
    const { rerender } = render(<StatusButton icon={<svg />}>Large model</StatusButton>);
    const b = () => screen.getByRole('button', { name: 'Large model' });
    expect([b().getAttribute('title'), b().getAttribute('aria-label')]).toEqual(['Large model', null]);
    rerender(<StatusButton icon={<svg />} title="Choose a model">Large model</StatusButton>);
    expect(b().getAttribute('title')).toBe('Choose a model');
    rerender(<StatusButton>Large model</StatusButton>);
    expect(b().getAttribute('title')).toBeNull();
  });
});
