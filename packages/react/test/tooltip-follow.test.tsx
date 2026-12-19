/* An open tooltip stays by its trigger (#603 R-154): for another placement or size it is put again, a scroll carries
   it on the side it is on, and it closes once the area scrolled hides the trigger. jsdom lays nothing out: the trigger
   is 80 by 30, the tip 60 by 20, the area 400 by 400 at (100, 100), and the observers' reports are the test's. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Tooltip, type TooltipProps } from '../src';

let top = 300, left = 200, width = 60, areaTop = 100, fixed = false, wide = 80;
const seen = new Map<Element, Set<() => void>>();
beforeEach(() => {
  top = 300; left = 200; width = 60; areaTop = 100; fixed = false; wide = 80; seen.clear();
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: () => void) {}
    observe(el: Element) { if (!seen.has(el)) seen.set(el, new Set()); seen.get(el)!.add(this.cb); }
    unobserve(el: Element) { seen.get(el)?.delete(this.cb); }
    disconnect() { seen.forEach((s) => s.delete(this.cb)); }
  });
  const box = Element.prototype.getBoundingClientRect;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return this.id === 'trigger' ? new DOMRect(left, top, wide, 30) : this.id === 'area' ? new DOMRect(100, areaTop, 400, 400) : box.call(this);
  });
  const tip = (e: HTMLElement) => e.getAttribute('role') === 'tooltip';
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return tip(this) ? width : this.id === 'trigger' ? wide : 0; });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return tip(this) ? 20 : 0; });
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) { return this.id === 'area' ? 380 : 0; });
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) { return this.id === 'area' ? 380 : 0; });
  vi.spyOn(Element.prototype, 'clientTop', 'get').mockImplementation(function (this: Element) { return this.id === 'area' ? 10 : 0; });
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => { f(0); return 0; });
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, q: string) { return q === ':focus-visible' ? true : matches.call(this, q); });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const ui = (p: Partial<TooltipProps> = {}) => <div id="area" style={{ overflow: 'auto' }}><Tooltip content="Copy" {...p}><button id="trigger" style={fixed ? { position: 'fixed' } : undefined}>c</button></Tooltip></div>;
const opened = (p?: Partial<TooltipProps>) => { const r = render(ui(p)); act(() => { screen.getByRole('button').focus(); }); return r; };
const tip = () => screen.getByRole('tooltip');
const at = () => [tip().dataset.side, parseFloat(tip().style.left), parseFloat(tip().style.top)];
const scroll = (el: Element | Document) => { act(() => { fireEvent.scroll(el); }); };

it('another placement while open: put on that side, with no second entrance', () => {
  const { rerender } = opened();
  expect(at()).toEqual(['top', 210, 274]);
  const animate = vi.spyOn(Element.prototype, 'animate');
  rerender(ui({ placement: 'bottom' }));
  expect(at()).toEqual(['bottom', 210, 336]);
  expect(animate).not.toHaveBeenCalled();
});
it('a longer label: centred on the trigger again', () => {
  const { rerender } = opened();
  rerender(ui({ content: 'Copied to the clipboard' }));
  width = 160;
  act(() => { seen.get(tip())!.forEach((f) => f()); });
  expect(at()).toEqual(['top', 160, 274]);
});
it('carried by a scroll of the area around its trigger, on its side', () => {
  areaTop = -50;
  opened();
  top = 10;   /* no room above it in the view: put again, it would turn over */
  scroll(document.getElementById('area')!);
  expect(at()).toEqual(['top', 210, -16]);
});
it('closed once the area has scrolled its trigger out of sight', async () => {
  opened();
  top = 79;   /* behind the area's border, which is 10 px */
  scroll(document.getElementById('area')!);
  await act(async () => {});
  expect(screen.queryByRole('tooltip')).toBeNull();
});
it('a scroll elsewhere leaves it, and a closed one listens to nothing', async () => {
  opened();
  const other = document.createElement('div');
  document.body.append(other);
  top = 200;
  scroll(other);
  expect(at()).toEqual(['top', 210, 274]);
  other.remove();
  act(() => { screen.getByRole('button').blur(); });
  await act(async () => {});
  expect([...seen.values()].every((s) => s.size === 0)).toBe(true);
});
it('closed once the page has scrolled its trigger out of the view', async () => {
  areaTop = -60;   /* it shows the trigger, before and after */
  opened();
  top = -40;
  scroll(document);
  await act(async () => {});
  expect(screen.queryByRole('tooltip')).toBeNull();
});
it('a trigger fixed to the view, outside the area it is in: open through a scroll of that area', () => {
  fixed = true; top = 40;
  opened({ placement: 'bottom' });
  scroll(document.getElementById('area')!);
  expect(at()).toEqual(['bottom', 210, 76]);
});
it('closed once a smaller window leaves its trigger out of the view', async () => {
  opened();
  top = 900;
  act(() => { fireEvent(window, new Event('resize')); });
  await act(async () => {});
  expect(screen.queryByRole('tooltip')).toBeNull();
});
it.each(['the label', 'the trigger'])('%s of another size in the frame of a scroll: centred again', (what) => {
  opened();
  top = 200;
  if (what === 'the label') width = 160; else wide = 180;
  scroll(document.getElementById('area')!);
  act(() => { seen.get(tip())!.forEach((f) => f()); });
  expect(at()).toEqual(['top', what === 'the label' ? 160 : 260, 174]);
});
it('an area that clips across only: open while its trigger is below it', () => {
  render(<div id="area" style={{ overflowX: 'clip', overflowY: 'visible' }}><Tooltip content="Copy"><button id="trigger">c</button></Tooltip></div>);
  act(() => { screen.getByRole('button').focus(); });
  top = 550;
  scroll(document);
  expect(at()).toEqual(['top', 210, 524]);
});
it('a trigger in a slot: carried by the scroll area around the slot', () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<div><slot></slot></div>';
  render(<Tooltip content="Copy"><button id="trigger">c</button></Tooltip>, { container: host });
  act(() => { screen.getByRole('button').focus(); });
  top = 200;
  act(() => { fireEvent.scroll(root.firstElementChild!); });
  expect(at()).toEqual(['top', 210, 174]);
  host.remove();
});
it('closed once its area, made smaller, hides the trigger', async () => {
  opened();
  areaTop = -200;   /* ends at 190 now, above the trigger */
  act(() => { seen.get(document.getElementById('area')!)!.forEach((f) => f()); });
  await act(async () => {});
  expect(screen.queryByRole('tooltip')).toBeNull();
});
it('opened as a smooth scroll is still bringing its trigger in: open, and carried in with it', async () => {
  top = 600;   /* below the area, which ends at 490 */
  opened();
  top = 550;
  scroll(document.getElementById('area')!);
  top = 400;
  scroll(document.getElementById('area')!);
  await act(async () => {});
  expect(at()).toEqual(['top', 210, 374]);
  top = 600;
  scroll(document.getElementById('area')!);
  await act(async () => {});
  expect(screen.queryByRole('tooltip')).toBeNull();
});
it('opened with its trigger below the view: put by it as it comes in, and closed with a new placement once hidden', async () => {
  areaTop = -2000;
  const bare = (w: 'top' | 'bottom') => <Tooltip content="Copy" placement={w}><button id="trigger">c</button></Tooltip>;
  top = 1200;
  const { rerender } = render(bare('top'));
  act(() => { screen.getByRole('button').focus(); });
  top = 500;
  scroll(document);
  expect(at()).toEqual(['top', 210, 474]);
  top = 400;
  scroll(document);
  expect(at()).toEqual(['top', 210, 374]);
  top = 1200;
  rerender(bare('bottom'));
  await act(async () => {});
  expect(screen.queryByRole('tooltip')).toBeNull();
});
it('an area that clips from a breakpoint on is watched too', async () => {
  const bare = (o: 'visible' | 'auto') => <div id="area" style={{ overflow: o }}><Tooltip content="Copy"><button id="trigger">c</button></Tooltip></div>;
  const { rerender } = render(bare('visible'));
  act(() => { screen.getByRole('button').focus(); });
  rerender(bare('auto'));
  act(() => { fireEvent(window, new Event('resize')); });
  areaTop = -200;
  act(() => { seen.get(document.getElementById('area')!)!.forEach((f) => f()); });
  await act(async () => {});
  expect(screen.queryByRole('tooltip')).toBeNull();
});
