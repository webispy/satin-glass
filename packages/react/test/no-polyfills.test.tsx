import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { useEffect } from 'react';
import { Select, DatePicker, Calendar, Dialog, Toaster, useToast, LineChart, Slider, Tabs, Sheet, Button, DataTable } from '../src';

/* An app's own unit tests render the components in plain jsdom, which has no element.animate, element.getAnimations,
   ResizeObserver, matchMedia, element.scrollIntoView, element.scrollBy or pointer capture; the stubs in setup.ts are
   this repository's, not the app's (#818). This file removes those stubs (each test file has its own jsdom) to check
   that the components render, open, move and close without them */
const P = Element.prototype as Partial<Element>;
delete P.animate; delete P.getAnimations; delete P.setPointerCapture; delete P.releasePointerCapture; delete P.hasPointerCapture;
delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
delete (window as Partial<Window>).matchMedia;

/* an error thrown in an event handler or a frame callback reaches the window, not the test */
const errors: unknown[] = [];
window.addEventListener('error', (e) => { errors.push(e.error ?? e.message); e.preventDefault(); });
afterEach(() => { expect(errors.splice(0)).toEqual([]); });

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const opts = [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }];

describe('plain jsdom, no polyfills (#818)', () => {
  it('has none of them', () => {
    const b = document.body as Partial<HTMLElement>;
    for (const f of [b.animate, b.getAnimations, b.setPointerCapture, b.scrollIntoView, b.scrollBy, (window as Partial<Window>).matchMedia,
      (globalThis as { ResizeObserver?: unknown }).ResizeObserver]) expect(f).toBeUndefined();
  });

  it('a Select opens, takes a choice and closes', async () => {
    render(<Select label="Fruit" options={opts} defaultValue="a" />);
    fireEvent.click(screen.getByRole('combobox'));
    await flush();
    fireEvent.click(screen.getByRole('option', { name: 'Banana' }));
    await flush();
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('combobox').textContent).toContain('Banana');
  });

  it('a DatePicker opens its calendar and closes it with Escape', async () => {
    render(<DatePicker label="Day" defaultValue={new Date(2026, 11, 1)} />);
    fireEvent.click(screen.getByRole('button', { name: /Day/ }));
    await flush();
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await flush();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it("a Calendar's month grid moves with the arrow keys", async () => {
    render(<Calendar aria-label="c" locale="en-US" openTo="month" defaultMonth={new Date(2026, 4, 1)} />);
    const list = screen.getAllByRole('listbox')[0];
    list.querySelector<HTMLElement>('[tabindex="0"]')!.focus();
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    await flush();
    expect(document.activeElement?.textContent).toContain('June');
  });

  it('a Dialog and a Sheet open and close', async () => {
    for (const open of [(o: boolean) => <Dialog open={o} onClose={() => {}} title="Ask" actions={<Button>OK</Button>} />, (o: boolean) => <Sheet open={o} onClose={() => {}} title="More">x</Sheet>]) {
      const { rerender, unmount } = render(open(true));
      await flush();
      expect(screen.getByRole('dialog')).toBeTruthy();
      rerender(open(false));
      await flush();
      expect(screen.queryByRole('dialog')).toBeNull();
      unmount();
    }
  });

  it('a Toaster shows a toast and lets it go', async () => {
    let dismiss = () => {};
    function Show() { const toast = useToast(); useEffect(() => { dismiss = toast({ title: 'Saved' }); }, []); return null; }
    render(<Toaster><Show /></Toaster>);
    await flush();
    expect(document.querySelector('.sg-toast')?.textContent).toContain('Saved');
    act(() => dismiss());
    await flush();
    expect(document.querySelector('.sg-toast:not([hidden])')).toBeNull();
  });

  it("a Toaster's pile opens", async () => {
    function Show() { const toast = useToast(); useEffect(() => { for (const t of 'ABCD') toast({ title: t, duration: Infinity }); }, []); return null; }
    render(<Toaster><Show /></Toaster>);
    await flush();
    const pile = document.querySelector<HTMLButtonElement>('.sg-toast-pile')!;
    fireEvent.click(pile);
    await flush();
    expect(pile.getAttribute('aria-expanded')).toBe('true');
  });

  it('a LineChart, a Slider and Tabs render and respond', async () => {
    render(<>
      <LineChart aria-label="Load" data={[{ d: 1, a: 2 }, { d: 2, a: 3 }]} x="d" series={[{ key: 'a', label: 'A' }]} />
      <Slider aria-label="Level" defaultValue={20} />
      <Tabs aria-label="Views" items={[{ value: 'one', label: 'One', content: 'first' }, { value: 'two', label: 'Two', content: 'second' }]} />
    </>);
    await flush();
    expect(screen.getByRole('img', { name: 'Load' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('21');
    fireEvent.click(screen.getByRole('tab', { name: 'Two' }));
    await flush();
    expect(screen.getByRole('tab', { name: 'Two' }).getAttribute('aria-selected')).toBe('true');
  });

  it('a DataTable with a sticky column sized by its content, and selection, renders and sorts', async () => {
    const rows = [{ id: 'a', name: 'Beta', n: 2 }, { id: 'b', name: 'Alpha', n: 1 }];
    render(<DataTable aria-label="Items" rows={rows} rowKey={(r) => r.id} selectable
      columns={[{ key: 'name', header: 'Name', sortable: true, resizable: true, width: 'auto', sticky: true }, { key: 'n', header: 'N', align: 'end' }]} />);
    await flush();
    fireEvent.click(screen.getAllByRole('button', { name: /Name/ })[0]);
    await flush();
    expect(screen.getAllByRole('row')[1].textContent).toContain('Alpha');
  });
});
