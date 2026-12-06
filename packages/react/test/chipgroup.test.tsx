/* ChipGroup (#126): one of many, a radio group of chips with one tab stop; the arrows move and choose. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { useState } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { ChipGroup, type ChipOption } from '../src';

afterEach(cleanup);
const opts: ChipOption[] = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta', disabled: true }, { value: 'c', label: 'Gamma' }, { value: 'd', label: 'Delta' }];
const radios = () => screen.getAllByRole('radio');
const stops = () => radios().filter((r) => r.tabIndex === 0).map((r) => r.textContent);

describe('ChipGroup', () => {
  it('with nothing set: a named radio group, none chosen, the first enabled chip the one tab stop', () => {
    render(<ChipGroup label="Task" options={opts} />);
    const g = screen.getByRole('radiogroup', { name: 'Task' });
    expect(g.getAttribute('aria-labelledby')).toBe(g.querySelector('.sg-chip-group__label')!.id);
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false', 'false']);
    expect(radios().every((r) => !r.hasAttribute('aria-pressed'))).toBe(true);
    expect(stops()).toEqual(['Alpha']);
    expect((radios()[1] as HTMLButtonElement).disabled).toBe(true);
  });
  it('aria-label overrides the caption\'s name; aria-labelledby overrides both; a blank aria-label is ignored', () => {
    const { rerender } = render(<ChipGroup label="Task" aria-label="Task to run" options={opts} />);
    expect(screen.getByRole('radiogroup', { name: 'Task to run' }).hasAttribute('aria-labelledby')).toBe(false);
    rerender(<><h2 id="h">Heading</h2><ChipGroup label="Task" aria-labelledby="h" options={opts} /></>);
    expect(screen.getByRole('radiogroup', { name: 'Heading' })).toBeTruthy();
    rerender(<ChipGroup label="Task" aria-label=" " options={opts} />);
    expect(screen.getByRole('radiogroup', { name: 'Task' }).hasAttribute('aria-label')).toBe(false);
  });
  it('arrows move and choose, skipping disabled chips and wrapping; Home / End; ← → follow the direction', () => {
    const onChange = vi.fn();
    render(<div dir="rtl"><ChipGroup label="Task" options={opts} defaultValue="a" onChange={onChange} /></div>);
    const r = radios();
    r[0].focus();
    fireEvent.keyDown(r[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(r[2]); expect(onChange).toHaveBeenLastCalledWith('c');
    fireEvent.keyDown(r[2], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(r[0]); expect(onChange).toHaveBeenLastCalledWith('a');
    fireEvent.keyDown(r[0], { key: 'ArrowUp' });   /* wraps to the last */
    expect(document.activeElement).toBe(r[3]);
    fireEvent.keyDown(r[3], { key: 'Home' });
    expect(document.activeElement).toBe(r[0]);
    fireEvent.keyDown(r[0], { key: 'End' });
    expect(document.activeElement).toBe(r[3]);
    /* right to left: ← goes on */
    fireEvent.keyDown(r[3], { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(r[0]); expect(onChange).toHaveBeenLastCalledWith('a');
    expect(stops()).toEqual(['Alpha']);
  });
  it('onChange once per new choice; the chosen chip again, or a disabled one, says nothing', () => {
    const onChange = vi.fn();
    render(<ChipGroup label="Task" options={opts} defaultValue="a" onChange={onChange} />);
    fireEvent.click(radios()[0]); fireEvent.click(radios()[1]);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(radios()[2]);
    expect(onChange).toHaveBeenCalledTimes(1); expect(onChange).toHaveBeenCalledWith('c');
    expect(radios()[2].getAttribute('aria-checked')).toBe('true'); expect(stops()).toEqual(['Gamma']);
  });
  it('controlled: the value decides; null is none; a value not among the options checks none and is kept', () => {
    function C() { const [v, setV] = useState<string | null>('c'); return <><ChipGroup label="Task" options={opts} value={v} onChange={setV} /><button onClick={() => setV(null)}>clear</button><button onClick={() => setV('z')}>z</button></>; }
    render(<C />);
    expect(stops()).toEqual(['Gamma']);
    fireEvent.click(screen.getByText('clear'));
    expect(radios().every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true); expect(stops()).toEqual(['Alpha']);
    fireEvent.click(screen.getByText('z'));
    expect(radios().every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true);
  });
  it('a disabled group: every chip disabled, the chosen one still checked, no tab stop', () => {
    render(<ChipGroup label="Task" options={opts} defaultValue="c" disabled />);
    expect(radios().every((r) => (r as HTMLButtonElement).disabled)).toBe(true);
    expect(radios()[2].getAttribute('aria-checked')).toBe('true'); expect(stops()).toEqual([]);
  });
  it('forms: name=value while a chip is chosen, nothing while none is; a reset goes back to the default', async () => {
    const { container } = render(<form><ChipGroup label="Task" name="task" options={opts} defaultValue="a" /></form>);
    const form = container.querySelector('form')!;
    expect(new FormData(form).get('task')).toBe('a');
    fireEvent.click(radios()[3]);
    expect(new FormData(form).get('task')).toBe('d');
    await act(async () => { form.reset(); await new Promise((r) => setTimeout(r, 0)); });
    expect(new FormData(form).get('task')).toBe('a');
    /* a cancelled reset keeps the choice */
    fireEvent.click(radios()[3]);
    form.addEventListener('reset', (e) => e.preventDefault(), { once: true });
    await act(async () => { form.reset(); await new Promise((r) => setTimeout(r, 0)); });
    expect(new FormData(form).get('task')).toBe('d');
    cleanup();
    const { container: c2 } = render(<form><ChipGroup label="Task" name="task" options={opts} /></form>);
    expect(new FormData(c2.querySelector('form')!).has('task')).toBe(false);
  });
  it('a reset inside a shadow root is heard too', async () => {
    const host = document.createElement('div'); document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' }), mount = document.createElement('div'); shadow.append(mount);
    const { createRoot } = await import('react-dom/client');
    const r = createRoot(mount);
    await act(async () => { r.render(<form><ChipGroup label="Task" name="task" options={opts} defaultValue="a" /></form>); });
    const form = shadow.querySelector('form')!;
    await act(async () => { (shadow.querySelectorAll('[role="radio"]')[2] as HTMLElement).click(); });
    expect(new FormData(form).get('task')).toBe('c');
    await act(async () => { form.reset(); await new Promise((res) => setTimeout(res, 0)); });
    expect(new FormData(form).get('task')).toBe('a');
    await act(async () => r.unmount()); host.remove();
  });
  it('the arrows start from the focused chip, not the chosen one', () => {
    const onChange = vi.fn();
    render(<ChipGroup label="Task" options={opts} defaultValue="a" onChange={onChange} />);
    const r = radios();
    r[2].focus();
    fireEvent.keyDown(r[2], { key: 'ArrowRight' });
    expect(document.activeElement).toBe(r[3]); expect(onChange).toHaveBeenCalledWith('d');
  });
  it('the chosen option disabled or removed, then back: the tab stop, the check and the form follow', () => {
    const el = (o: ChipOption[]) => <form><ChipGroup label="Task" name="task" options={o} value="c" /></form>;
    const { container, rerender } = render(el(opts));
    const fd = () => new FormData(container.querySelector('form')!).get('task');
    expect(stops()).toEqual(['Gamma']); expect(fd()).toBe('c');
    rerender(el(opts.map((o) => (o.value === 'c' ? { ...o, disabled: true } : o))));
    expect(stops()).toEqual(['Alpha']); expect(radios()[2].getAttribute('aria-checked')).toBe('true'); expect(fd()).toBeNull();
    rerender(el(opts.filter((o) => o.value !== 'c')));
    expect(stops()).toEqual(['Alpha']); expect(radios().some((r) => r.getAttribute('aria-checked') === 'true')).toBe(false); expect(fd()).toBeNull();
    rerender(el(opts));
    expect(stops()).toEqual(['Gamma']); expect(fd()).toBe('c');
  });
  it('an icon is decorative; the group is never a tab stop; a blank aria-labelledby falls back to the caption', () => {
    const untyped = { tabIndex: 0 } as object;
    render(<ChipGroup label="Task" aria-labelledby=" " {...untyped} options={[{ value: 'a', label: 'Alpha', icon: <img alt="Star" src="" /> }, { value: 'b', label: 'Beta', icon: 'B' }]} />);
    expect(screen.getByRole('radio', { name: 'Alpha' })).toBeTruthy(); expect(screen.getByRole('radio', { name: 'Beta' })).toBeTruthy();
    const g = screen.getByRole('radiogroup', { name: 'Task' });
    expect(g.hasAttribute('tabindex')).toBe(false);
  });
  it('hydrates without a mismatch', async () => {
    const el = <ChipGroup label="Task" options={opts} defaultValue="c" name="t" />;
    const host = document.createElement('div'); document.body.append(host);
    host.innerHTML = renderToString(el);
    const errors: unknown[] = [], logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]); expect(logged).not.toHaveBeenCalled();
    expect(host.querySelector('[aria-checked="true"]')!.textContent).toBe('Gamma');
    await act(async () => root!.unmount()); logged.mockRestore(); host.remove();
  });
});
