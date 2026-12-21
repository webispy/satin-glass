/* Escape and a chart's hover details (#605, R-066; WCAG 1.4.13): only the plot's own key handler took Escape, so the
   details the pointer had opened could not be put away while the focus was anywhere else. Line, bar and scatter charts
   read Escape on the window while hover details show, as Heatmap does: the details go and stay away from that point
   until the pointer moves to another, presses or leaves. The listener takes nothing from anything else: an Escape a
   field or an overlay has taken is left alone, whichever of them listened first, and it is there only while hover
   details are. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { Suspense, useState, type ReactElement } from 'react';
import { LineChart, BarChart, ScatterChart, Heatmap, SpanChart, Dialog, Button, Select } from '../src';

/* the plot measures 480 px (a ResizeObserver that reports it at once, to a chart alone: a Select's list is left to
   stand as it opened) */
let RO: unknown;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { if (el.closest('.sg-chart, .sg-heatmap, .sg-spanchart')) queueMicrotask(() => this.cb([{ target: el, contentRect: { width: 480 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
beforeEach(() => { RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO; });
afterEach(() => { (globalThis as any).ResizeObserver = RO; cleanup(); vi.restoreAllMocks(); });

const data = [
  { d: 'Mon', a: 4, b: 2 }, { d: 'Tue', a: 5, b: 3 }, { d: 'Wed', a: 3, b: 6 }, { d: 'Thu', a: 6, b: 1 }, { d: 'Fri', a: 2, b: 4 },
];
const series = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }];
const mount = async (ui: ReactElement) => { const r = render(ui); await act(async () => {}); await act(async () => {}); return r; };
const plot = (c: HTMLElement) => c.querySelector<HTMLElement>('.sg-chart__plot')!;
const tip = (c: HTMLElement) => c.querySelector('.sg-chart__tip-title')?.textContent ?? null;
const move = (c: HTMLElement, at: { clientX?: number; clientY?: number }) => act(() => { fireEvent.pointerMove(plot(c), { pointerType: 'mouse', ...at }); });
const escape = (el: Element = document.body, init: KeyboardEventInit = {}) => { let ok = true; act(() => { ok = fireEvent.keyDown(el, { key: 'Escape', ...init }); }); return ok; };
/* the keydown listeners on the window now: those added less those removed */
const listening = () => {
  const on = new Set<unknown>();
  const add = vi.spyOn(window, 'addEventListener'), rm = vi.spyOn(window, 'removeEventListener');
  return () => {
    for (const [t, fn] of add.mock.calls.splice(0)) if (t === 'keydown') on.add(fn);
    for (const [t, fn] of rm.mock.calls.splice(0)) if (t === 'keydown') on.delete(fn);
    return on.size;
  };
};

/* each chart, with a place of the pointer over one point and over another (jsdom lays nothing out: the plot starts at
   0,0; the scatter's points are found where the chart drew them) */
const scatter = [{ n: 'p', x: 1, y: 1 }, { n: 'q', x: 5, y: 5 }];
const dotAt = (c: HTMLElement, i: number) => { const o = c.querySelector(`circle[data-i="${i}"]`)!; return { clientX: +o.getAttribute('cx')!, clientY: +o.getAttribute('cy')! }; };
const charts: [string, ReactElement, (c: HTMLElement) => [object, string], (c: HTMLElement) => [object, string]][] = [
  ['LineChart', <LineChart aria-label="Load" data={data} x="d" series={series} />, () => [{ clientX: 140 }, 'Tue'], () => [{ clientX: 360 }, 'Thu']],
  ['BarChart', <BarChart aria-label="Load" data={data} x="d" series={series} />, () => [{ clientX: 160 }, 'Tue'], () => [{ clientX: 340 }, 'Thu']],
  ['BarChart, horizontal', <BarChart aria-label="Load" orientation="horizontal" data={data} x="d" series={series} />, () => [{ clientY: 60 }, 'Tue'], () => [{ clientY: 160 }, 'Thu']],
  ['ScatterChart', <ScatterChart aria-label="Cost" data={scatter} x="x" y="y" pointLabel="n" />, (c) => [dotAt(c, 0), 'p'], (c) => [dotAt(c, 1), 'q']],
];

for (const [name, ui, one, other] of charts) describe(`${name}: Escape puts hover details away wherever the focus is`, () => {
  it('with the focus elsewhere: the details go, stay away from that point, and come back on another', async () => {
    const { container: c } = await mount(<><button>elsewhere</button>{ui}</>);
    const [at, title] = one(c), [at2, title2] = other(c);
    c.querySelector('button')!.focus();
    move(c, at);
    expect(tip(c)).toBe(title);
    /* nothing of the key is taken: whatever else listens still gets it (a listener put on the window after the
       chart's), not prevented */
    const later = vi.fn();
    window.addEventListener('keydown', later);
    expect(escape(c.querySelector('button')!)).toBe(true);
    window.removeEventListener('keydown', later);
    expect(later).toHaveBeenCalledTimes(1);
    expect(tip(c)).toBeNull();
    move(c, at);
    expect(tip(c)).toBeNull();
    move(c, at2);
    expect(tip(c)).toBe(title2);
    move(c, at);
    expect(tip(c)).toBe(title);
  });

  it('the point shows again once the pointer has left the plot', async () => {
    const { container: c } = await mount(ui);
    const [at, title] = one(c);
    move(c, at);
    escape();
    expect(tip(c)).toBeNull();
    act(() => { fireEvent.pointerLeave(plot(c), { pointerType: 'mouse' }); });
    move(c, at);
    expect(tip(c)).toBe(title);
  });

  it('on the plot itself, Escape on hover details keeps them away from that point too', async () => {
    const { container: c } = await mount(ui);
    const [at, title] = one(c), [at2, title2] = other(c);
    act(() => plot(c).focus());
    move(c, at);
    expect(tip(c)).toBe(title);
    /* the plot's own handler takes it (prevented: not also a dialog's around it) */
    expect(escape(plot(c))).toBe(false);
    expect(tip(c)).toBeNull();
    move(c, at);
    expect(tip(c)).toBeNull();
    move(c, at2);
    expect(tip(c)).toBe(title2);
  });

  it('leaves an Escape that something else took, and one that ends an IME composition', async () => {
    const { container: c } = await mount(<><input onKeyDown={(e) => { if (e.key === 'Escape') e.preventDefault(); }} />{ui}</>);
    const [at, title] = one(c);
    move(c, at);
    expect(escape(c.querySelector('input')!)).toBe(false);
    expect(tip(c)).toBe(title);
    escape(document.body, { isComposing: true });
    expect(tip(c)).toBe(title);
    escape(document.body, { keyCode: 229 });
    expect(tip(c)).toBe(title);
    for (const key of ['Enter', 'a', 'Esc']) { act(() => { fireEvent.keyDown(document.body, { key }); }); expect(tip(c)).toBe(title); }
    escape();
    expect(tip(c)).toBeNull();
  });

  it('listens on the window only while hover details show, and not after it is taken down', async () => {
    const count = listening();
    const { container: c, unmount } = await mount(ui);
    const [at] = one(c), [at2] = other(c);
    expect(count()).toBe(0);
    move(c, at);
    expect(count()).toBe(1);
    move(c, at2);
    expect(count()).toBe(1);
    act(() => { fireEvent.pointerLeave(plot(c), { pointerType: 'mouse' }); });
    expect(count()).toBe(0);
    /* details the keys opened are the plot's own to put away (the focus is on it) */
    act(() => { plot(c).focus(); fireEvent.keyDown(plot(c), { key: 'ArrowRight' }); });
    expect(tip(c)).not.toBeNull();
    expect(count()).toBe(0);
    move(c, at);
    expect(count()).toBe(1);
    unmount();
    expect(count()).toBe(0);
  });

  it('on the plot, Escape as it repeats and keys that step nowhere keep the details away; a key that steps lets go', async () => {
    const { container: c } = await mount(ui);
    const [at, title] = one(c);
    act(() => plot(c).focus());
    move(c, at);
    escape(plot(c));
    escape(plot(c), { repeat: true });
    for (const key of ['Shift', 'a', 'Tab']) act(() => { fireEvent.keyDown(plot(c), { key }); });
    move(c, at);
    expect(tip(c)).toBeNull();
    /* the keys take a point (the last, not the pointer's), then leave it: the pointer shows its own again */
    act(() => { fireEvent.keyDown(plot(c), { key: 'End' }); });
    expect(tip(c)).not.toBeNull();
    escape(plot(c));
    expect(tip(c)).toBeNull();
    move(c, at);
    expect(tip(c)).toBe(title);
  });

  it('on the plot, Escape after a key that steps nowhere (Shift) keeps the details away from that point as well', async () => {
    const { container: c } = await mount(ui);
    const [at, title] = one(c);
    act(() => plot(c).focus());
    move(c, at);
    act(() => { fireEvent.keyDown(plot(c), { key: 'Shift' }); });
    expect(tip(c)).toBe(title);
    escape(plot(c));
    expect(tip(c)).toBeNull();
    move(c, at);
    expect(tip(c)).toBeNull();
  });

  it('a press on the point brings its details back', async () => {
    const { container: c } = await mount(ui);
    const [at, title] = one(c);
    move(c, at);
    escape();
    move(c, at);
    expect(tip(c)).toBeNull();
    act(() => { fireEvent.pointerDown(plot(c), { pointerType: 'mouse', ...at }); });
    expect(tip(c)).toBe(title);
  });

  it('hidden by Suspense, it does not listen; shown again with the details, it does', async () => {
    const never = new Promise<never>(() => {});
    function Gate({ hold }: { hold: boolean }): null { if (hold) throw never; return null; }
    const count = listening();
    const { container: c, rerender } = await mount(<Suspense fallback={null}>{ui}<Gate hold={false} /></Suspense>);
    move(c, one(c)[0]);
    expect(count()).toBe(1);
    await act(async () => { rerender(<Suspense fallback={null}>{ui}<Gate hold /></Suspense>); });
    expect(count()).toBe(0);
    await act(async () => { rerender(<Suspense fallback={null}>{ui}<Gate hold={false} /></Suspense>); });
    expect(tip(c)).toBe(one(c)[1]);
    expect(count()).toBe(1);
    escape();
    expect(tip(c)).toBeNull();
    expect(count()).toBe(0);
  });
});

describe('a chart in a dialog: the dialog still gets its Escape', () => {
  function InDialog({ onClose }: { onClose: (why: string) => void }) {
    const [open, setOpen] = useState(true);
    return <Dialog open={open} title="Report" onClose={(why) => { onClose(why); setOpen(false); }} actions={<Button>Done</Button>}><LineChart aria-label="Load" data={data} x="d" series={series} /></Dialog>;
  }
  it('with the focus on a button of the dialog and hover details open, Escape closes the dialog, once', async () => {
    const onClose = vi.fn();
    await mount(<InDialog onClose={onClose} />);
    const c = document.body;
    move(c, { clientX: 140 });
    expect(tip(c)).toBe('Tue');
    const done = [...c.querySelectorAll('button')].find((b) => b.textContent === 'Done')!;
    act(() => done.focus());
    escape(done);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith('escape');
  });
});

describe('a point put away that the chart no longer has', () => {
  it('is forgotten: the point that takes its index shows', async () => {
    const chart = (rows: typeof data) => <LineChart aria-label="Load" data={rows} x="d" series={series} />;
    const { container: c, rerender } = await mount(chart(data));
    move(c, { clientX: 140 });
    expect(tip(c)).toBe('Tue');
    escape();
    expect(tip(c)).toBeNull();
    move(c, { clientX: 140 });
    expect(tip(c)).toBeNull();
    await act(async () => { rerender(chart([])); });
    await act(async () => { rerender(chart(data.map((d) => ({ ...d, d: `${d.d}!` })))); });
    move(c, { clientX: 140 });
    expect(tip(c)).toBe('Tue!');
  });
});

describe('BarChart, horizontal: the row a touch tapped', () => {
  it('stays through an Escape elsewhere (it goes with a tap elsewhere), and a hovering pointer\'s still goes', async () => {
    const count = listening();
    const { container: c } = await mount(<BarChart aria-label="Load" orientation="horizontal" data={data} x="d" series={series} />);
    act(() => { plot(c).focus(); fireEvent.pointerDown(plot(c), { pointerType: 'touch', clientY: 60 }); });
    act(() => { fireEvent.pointerUp(plot(c), { pointerType: 'touch', clientY: 60 }); fireEvent.pointerLeave(plot(c), { pointerType: 'touch' }); });
    expect(tip(c)).toBe('Tue');
    expect(count()).toBe(0);
    escape();
    expect(tip(c)).toBe('Tue');
    /* a tap elsewhere takes the focus from the plot */
    act(() => { plot(c).blur(); });
    expect(tip(c)).toBeNull();
    /* tapped again, put away with Escape on the plot, and a mouse that then comes onto that row shows it */
    act(() => { plot(c).focus(); fireEvent.pointerDown(plot(c), { pointerType: 'touch', clientY: 60 }); fireEvent.pointerLeave(plot(c), { pointerType: 'touch' }); });
    escape(plot(c));
    expect(tip(c)).toBeNull();
    move(c, { clientY: 60 });
    expect(tip(c)).toBe('Tue');
    move(c, { clientY: 160 });
    expect(tip(c)).toBe('Thu');
    escape();
    expect(tip(c)).toBeNull();
  });
});

describe('Escape with a layer open beside the chart: the layer first, whichever listened first', () => {
  const options = [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }];
  const line = <LineChart aria-label="Load" data={data} x="d" series={series} />;
  const heat = <Heatmap aria-label="Load" data={[{ d: 'r1', a: 1, b: 2 }, { d: 'r2', a: 3, b: 4 }]} y="d" columns={[{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }]} />;
  const trigger = (c: HTMLElement) => c.querySelector<HTMLElement>('[aria-haspopup="listbox"]')!;
  const openList = async (c: HTMLElement) => { act(() => trigger(c).focus()); await act(async () => { fireEvent.keyDown(trigger(c), { key: 'ArrowDown' }); }); expect(trigger(c).getAttribute('aria-expanded')).toBe('true'); };
  const cases: [string, ReactElement, (c: HTMLElement) => void, (c: HTMLElement) => boolean][] = [
    ['LineChart', line, (c) => move(c, { clientX: 140 }), (c) => tip(c) !== null],
    ['Heatmap', heat, (c) => act(() => { fireEvent.pointerMove(c.querySelectorAll('.sg-heatmap__cell')[1], { pointerType: 'mouse' }); }), (c) => !!c.querySelector('.sg-heatmap__tip')],
  ];
  for (const [name, chart, hover, shown] of cases) for (const first of ['the chart', 'the list'] as const) {
    it(`${name}, ${first} first: one Escape closes the list and leaves the details, the next puts them away`, async () => {
      const { container: c } = await mount(<><Select aria-label="Fruit" options={options} />{chart}</>);
      if (first === 'the chart') { hover(c); await openList(c); } else { await openList(c); hover(c); }
      expect(shown(c)).toBe(true);
      const at = document.activeElement ?? document.body;
      await act(async () => { fireEvent.keyDown(at, { key: 'Escape' }); });
      expect(trigger(c).getAttribute('aria-expanded')).toBe('false');
      expect(shown(c)).toBe(true);
      await act(async () => { fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }); });
      expect(shown(c)).toBe(false);
    });
  }
});

/* SpanChart, the rest of R-066: its pointer's details too, in both of its forms. With nothing to choose, the plot is one
   picture and the pointer's place finds the mark (480 px over 7 s: the first item's bar under x 60, the second's under
   x 330, both at y 10); with items to choose, each bar is a button the pointer goes over */
describe('SpanChart: Escape puts hover details away wherever the focus is', () => {
  const T0 = 1765440000000, s = (sec: number) => T0 + sec * 1000;
  const props = {
    'aria-label': 'Run', lanes: [{ id: 'main', label: 'Main' }], now: s(7), domain: [s(0), s(7)] as [number, number],
    items: [{ id: 'a', laneId: 'main', startedAt: s(0), endedAt: s(2), label: 'Model call' }, { id: 'b', laneId: 'main', startedAt: s(4), endedAt: s(6), label: 'Tool' }],
  };
  const spanTip = (c: HTMLElement) => c.querySelector('.sg-spanchart__tip .sg-chart__tip-title')?.textContent ?? null;
  const spanPlot = (c: HTMLElement) => c.querySelector<HTMLElement>('.sg-spanchart__plot')!;
  const at = (c: HTMLElement, x: number, pointerType = 'mouse') => act(() => { fireEvent.pointerMove(spanPlot(c), { pointerType, clientX: x, clientY: 10 }); });
  const bar = (c: HTMLElement, name: string) => [...c.querySelectorAll<HTMLButtonElement>('button.sg-spanchart__hit')].find((b) => b.getAttribute('aria-label')?.startsWith(name))!;

  it('the picture: with the focus elsewhere the details go, stay away from that mark, and come back on another', async () => {
    const { container: c } = await mount(<><button>elsewhere</button><div data-sg-reduce-motion="true"><SpanChart {...props} /></div></>);
    c.querySelector('button')!.focus();
    at(c, 60);
    expect(spanTip(c)).toBe('Model call');
    expect(escape(c.querySelector('button')!)).toBe(true);   /* not taken */
    expect(spanTip(c)).toBeNull();
    at(c, 62);
    expect(spanTip(c)).toBeNull();
    at(c, 330);
    expect(spanTip(c)).toBe('Tool');
    at(c, 60);
    expect(spanTip(c)).toBe('Model call');
    /* and once the pointer has left the plot */
    escape();
    act(() => { fireEvent.pointerLeave(spanPlot(c), { pointerType: 'mouse' }); });
    at(c, 60);
    expect(spanTip(c)).toBe('Model call');
  });

  it('the picture: on the plot, Escape keeps the details away too; a key that steps lets go', async () => {
    const { container: c } = await mount(<div data-sg-reduce-motion="true"><SpanChart {...props} /></div>);
    act(() => spanPlot(c).focus());
    at(c, 60);
    expect(spanTip(c)).toBe('Model call');
    expect(escape(spanPlot(c))).toBe(false);   /* the plot's own handler takes it */
    expect(spanTip(c)).toBeNull();
    at(c, 60);
    expect(spanTip(c)).toBeNull();
    act(() => { fireEvent.keyDown(spanPlot(c), { key: 'Home' }); });
    expect(spanTip(c)).toBe('Model call');
  });

  it('the picture: a mark a touch tapped stays; an Escape something else took is left alone', async () => {
    const { container: c } = await mount(<><input onKeyDown={(e) => { if (e.key === 'Escape') e.preventDefault(); }} /><div data-sg-reduce-motion="true"><SpanChart {...props} /></div></>);
    at(c, 60);
    expect(escape(c.querySelector('input')!)).toBe(false);
    expect(spanTip(c)).toBe('Model call');
    act(() => { fireEvent.pointerDown(spanPlot(c), { pointerType: 'touch', clientX: 330, clientY: 10 }); });
    expect(spanTip(c)).toBe('Tool');
    escape();
    expect(spanTip(c)).toBe('Tool');
  });

  it('bars to choose: the details of the bar under the pointer go with the focus elsewhere, and come back on another bar', async () => {
    const count = listening();
    const { container: c, unmount } = await mount(<><button>elsewhere</button><div data-sg-reduce-motion="true"><SpanChart {...props} selectable /></div></>);
    c.querySelector('button')!.focus();
    expect(count()).toBe(0);
    act(() => { fireEvent.pointerOver(bar(c, 'Model call'), { pointerType: 'mouse' }); });
    expect(spanTip(c)).toBe('Model call');
    expect(count()).toBe(1);
    escape();
    expect(spanTip(c)).toBeNull();
    expect(count()).toBe(0);
    /* over the same bar again without leaving it (a child's over): still away */
    act(() => { fireEvent.pointerOver(bar(c, 'Model call'), { pointerType: 'mouse' }); });
    expect(spanTip(c)).toBeNull();
    act(() => { fireEvent.pointerOut(bar(c, 'Model call'), { pointerType: 'mouse' }); fireEvent.pointerOver(bar(c, 'Tool'), { pointerType: 'mouse' }); });
    expect(spanTip(c)).toBe('Tool');
    unmount();
    expect(count()).toBe(0);
  });

  it('bars to choose: with a bar focused, Escape on it puts away the pointer\'s details of another bar or its own; the focus and its ring stay', async () => {
    const { container: c } = await mount(<div data-sg-reduce-motion="true"><SpanChart {...props} selectable /></div>);
    act(() => bar(c, 'Model call').focus());
    expect(c.querySelector('.sg-spanchart__focus')).not.toBeNull();
    for (const over of ['Tool', 'Model call']) {
      act(() => { fireEvent.pointerOver(bar(c, over), { pointerType: 'mouse' }); });
      expect(spanTip(c)).toBe(over);
      expect(escape(bar(c, 'Model call'))).toBe(false);   /* taken: not also a dialog's around it */
      expect(spanTip(c)).toBeNull();
      expect(document.activeElement).toBe(bar(c, 'Model call'));
      expect(c.querySelector('.sg-spanchart__focus')).not.toBeNull();
      /* still away from that bar while the pointer stays on it */
      act(() => { fireEvent.pointerOver(bar(c, over), { pointerType: 'mouse' }); });
      expect(spanTip(c)).toBeNull();
      act(() => { fireEvent.pointerOut(bar(c, over), { pointerType: 'mouse' }); });
    }
    /* with no pointer's details showing, Escape on the bar is left to what is around */
    expect(escape(bar(c, 'Model call'))).toBe(true);
  });

  it('bars to choose: a bar a touch tapped stays, also after a key at an end that moved nothing; an IME\'s Escape is left alone', async () => {
    const { container: c } = await mount(<div data-sg-reduce-motion="true"><SpanChart {...props} selectable /></div>);
    /* focused first (jsdom's focus is visible: the keys'), then the tap makes it the touch's */
    act(() => { bar(c, 'Tool').focus(); fireEvent.pointerDown(bar(c, 'Tool'), { pointerType: 'touch' }); });
    expect(spanTip(c)).toBe('Tool');
    act(() => { fireEvent.keyDown(bar(c, 'Tool'), { key: 'End' }); });   /* the last bar already: the focus stays */
    expect(document.activeElement).toBe(bar(c, 'Tool'));
    escape();
    escape(bar(c, 'Tool'));
    expect(spanTip(c)).toBe('Tool');
    /* the pointer's details: an Escape that ends a composition neither puts them away nor keeps them away later */
    act(() => { fireEvent.pointerOver(bar(c, 'Model call'), { pointerType: 'mouse' }); });
    expect(spanTip(c)).toBe('Model call');
    expect(escape(bar(c, 'Tool'), { isComposing: true })).toBe(true);
    expect(escape(bar(c, 'Tool'), { keyCode: 229 })).toBe(true);
    expect(spanTip(c)).toBe('Model call');
  });

  it('the picture: a touch tap, then keys: the keys own the item, and Escape keeps it away from the pointer', async () => {
    const { container: c } = await mount(<div data-sg-reduce-motion="true"><SpanChart {...props} /></div>);
    act(() => { fireEvent.pointerDown(spanPlot(c), { pointerType: 'touch', clientX: 60, clientY: 10 }); });
    expect(spanTip(c)).toBe('Model call');
    act(() => { spanPlot(c).focus(); fireEvent.keyDown(spanPlot(c), { key: 'End' }); });
    expect(spanTip(c)).toBe('Tool');
    expect(escape(spanPlot(c))).toBe(false);
    expect(spanTip(c)).toBeNull();
    at(c, 330);
    expect(spanTip(c)).toBeNull();
    at(c, 60);
    expect(spanTip(c)).toBe('Model call');
  });
});
