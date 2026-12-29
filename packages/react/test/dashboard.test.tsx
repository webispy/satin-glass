import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import {
  Tabs, Tooltip, Banner, ScatterChart, EmptyState, Pagination, pageWindow, Stat, Tag, Accordion, Card, CardHeader, CardBody, DataTable, niceTicks,
  LineChart, BarChart, DonutChart, BarMeter, IntervalPlot, type Column,
} from '../src';

describe('Tabs', () => {
  const items = [{ value: 'a', label: 'A', content: 'Panel A' }, { value: 'b', label: 'B', content: 'Panel B', disabled: true }, { value: 'c', label: 'C', content: 'Panel C' }];
  it('tablist / tab / tabpanel wiring; arrow keys select and skip disabled; Home / End', () => {
    render(<Tabs aria-label="보기" items={items} />);
    const [a, , c] = screen.getAllByRole('tab');
    expect(a.getAttribute('aria-selected')).toBe('true');
    const panel = screen.getByRole('tabpanel');
    expect(panel.getAttribute('aria-labelledby')).toBe(a.id);
    expect(a.getAttribute('aria-controls')).toBe(panel.id);
    a.focus(); fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' });
    expect(c.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toBe('Panel C');
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'Home' });
    expect(a.getAttribute('aria-selected')).toBe('true');
  });
  it('manual activation: arrows move focus only, Enter selects', () => {
    render(<Tabs aria-label="보기" activation="manual" items={items} />);
    const [a, , c] = screen.getAllByRole('tab');
    a.focus(); fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' });
    expect(document.activeElement).toBe(c);
    expect(a.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'Enter' });
    expect(c.getAttribute('aria-selected')).toBe('true');
  });
  it('each tab mounts its own content: state does not carry over between contents of the same shape (#121)', () => {
    const field = (v: string) => <><span>note</span><input aria-label="field" defaultValue={v} /></>;
    render(<Tabs aria-label="보기" items={[{ value: 'a', label: 'A', content: field('alpha') }, { value: 'b', label: 'B', content: field('beta') }]} />);
    const panel = screen.getByRole('tabpanel');
    const [a, b] = screen.getAllByRole('tab');
    const input = () => screen.getByRole('textbox', { name: 'field' }) as HTMLInputElement;
    fireEvent.change(input(), { target: { value: 'typed' } });
    expect(input().value).toBe('typed');
    fireEvent.click(b);
    expect(input().value).toBe('beta');
    /* the panel itself stays (its id, its slide); only what is in it is new */
    expect(screen.getByRole('tabpanel')).toBe(panel);
    expect(panel.getAttribute('aria-labelledby')).toBe(b.id);
    fireEvent.click(a);
    expect(input().value).toBe('alpha');
  });
  it('the shown tab keeps its content mounted when the items are given again', () => {
    const items = () => [{ value: 'a', label: 'A', content: <input aria-label="field" defaultValue="alpha" /> }, { value: 'b', label: 'B', content: 'b' }];
    const { rerender } = render(<Tabs aria-label="보기" items={items()} />);
    const input = screen.getByRole('textbox', { name: 'field' }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'typed' } });
    rerender(<Tabs aria-label="보기" items={items()} />);
    expect(screen.getByRole('textbox', { name: 'field' })).toBe(input);
    expect(input.value).toBe('typed');
  });
  it('the selected tab keeps its content when the items are reordered', () => {
    const a = { value: 'a', label: 'A', content: <input aria-label="field" defaultValue="alpha" /> };
    const b = { value: 'b', label: 'B', content: <input aria-label="field" defaultValue="beta" /> };
    const { rerender } = render(<Tabs aria-label="보기" value="b" items={[a, b]} />);
    const input = screen.getByRole('textbox', { name: 'field' }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'typed' } });
    rerender(<Tabs aria-label="보기" value="b" items={[b, a]} />);
    expect(screen.getByRole('textbox', { name: 'field' })).toBe(input);
    expect(input.value).toBe('typed');
    const [first] = screen.getAllByRole('tab');
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(first.id);
  });
  it('focus in the content that goes moves to the panel; focus on a tab stays there', () => {
    function App() {
      const [v, setV] = useState('a');
      return <Tabs aria-label="보기" value={v} onChange={setV} items={[
        { value: 'a', label: 'A', content: <button onClick={() => setV('b')}>next</button> },
        { value: 'b', label: 'B', content: <button onClick={() => setV('a')}>back</button> },
      ]} />;
    }
    render(<App />);
    const next = screen.getByRole('button', { name: 'next' });
    next.focus(); fireEvent.click(next);
    const panel = screen.getByRole('tabpanel');
    expect(screen.getByRole('button', { name: 'back' })).toBeTruthy();
    expect(document.activeElement).toBe(panel);
    const [a, b] = screen.getAllByRole('tab');
    b.focus(); fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowLeft' });
    expect(a.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(a);
  });
  it('under StrictMode, focus already on the body stays there on a later switch', () => {
    const items = [{ value: 'a', label: 'A', content: 'a' }, { value: 'b', label: 'B', content: <input aria-label="field" autoFocus /> }, { value: 'c', label: 'C', content: 'c' }];
    const { rerender } = render(<StrictMode><Tabs aria-label="보기" value="a" items={items} /></StrictMode>);
    rerender(<StrictMode><Tabs aria-label="보기" value="b" items={items} /></StrictMode>);
    act(() => { (document.activeElement as HTMLElement).blur(); });
    expect(document.activeElement).toBe(document.body);
    rerender(<StrictMode><Tabs aria-label="보기" value="c" items={items} /></StrictMode>);
    expect(document.activeElement).toBe(document.body);
  });
});

describe('Tooltip', () => {
  it('shows on keyboard focus, describes its trigger, hides on Escape (after its short fade)', async () => {
    render(<Tooltip content="설명"><button>정보</button></Tooltip>);
    const b = screen.getByRole('button');
    b.matches = ((sel: string) => sel === ':focus-visible' || Element.prototype.matches.call(b, sel)) as typeof b.matches;
    act(() => { b.focus(); });
    const tip = screen.getByRole('tooltip');
    expect(b.getAttribute('aria-describedby')).toContain(tip.id);
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    expect(b.getAttribute('aria-describedby') ?? '').not.toContain(tip.id);   /* no longer describes it at once */
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });
});

describe('Banner / EmptyState', () => {
  it('banner: live role by tone; dismiss calls back', async () => {
    const on = vi.fn();
    render(<Banner tone="danger" title="실패" live onDismiss={on} labels={{ dismiss: '닫기' }}>본문</Banner>);
    expect(screen.getByRole('alert').textContent).toContain('실패');
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    await vi.waitFor(() => expect(on).toHaveBeenCalled());
  });
  it('empty state renders title, description and actions', () => {
    render(<EmptyState title="결과 없음" description="필터를 바꿔 보세요" actions={<button>초기화</button>} />);
    expect(screen.getByText('결과 없음')).toBeTruthy();
    expect(screen.getByRole('button', { name: '초기화' })).toBeTruthy();
  });
  it('empty state: left out, the title is no heading; level makes it one at that level, with the same class', () => {
    const { rerender, container } = render(<EmptyState title="결과 없음" />);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(container.querySelector('div.sg-empty__title')?.textContent).toBe('결과 없음');
    rerender(<EmptyState title="결과 없음" level={2} />);
    expect(screen.getByRole('heading', { level: 2, name: '결과 없음' }).className).toBe('sg-empty__title');
    rerender(<EmptyState title="결과 없음" level={4} />);
    expect(screen.getByRole('heading', { level: 4 })).toBeTruthy();
  });
});

describe('Pagination', () => {
  it('page window keeps a constant size and shows gaps', () => {
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(1, 20)).toEqual([1, 2, 3, 4, 5, null, 20]);
    expect(pageWindow(10, 20)).toEqual([1, null, 9, 10, 11, null, 20]);
    expect(pageWindow(20, 20)).toEqual([1, null, 16, 17, 18, 19, 20]);
    for (let p = 1; p <= 20; p++) expect(pageWindow(p, 20)).toHaveLength(7);
  });
  it('current page is aria-current; prev unavailable on the first page; clicks report', () => {
    const on = vi.fn();
    render(<Pagination page={1} pageCount={10} onPageChange={on} />);
    expect(screen.getByRole('button', { name: 'Page 1' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: 'Previous page' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(on).toHaveBeenCalledWith(2);
  });
  it('says how many digits a long page count has, for the stylesheet to switch to the compact form sooner', () => {
    const digits = (pageCount: number) => {
      const { container, unmount } = render(<Pagination page={1} pageCount={pageCount} onPageChange={() => {}} />);
      const nav = container.querySelector('.sg-pagination') as HTMLElement, v = [nav.getAttribute('data-digits'), nav.style.getPropertyValue('--_digits')];
      unmount();
      return v;
    };
    expect(digits(40)).toEqual([null, '2']);
    expect(digits(120)).toEqual(['3', '3']);
    expect(digits(4500)).toEqual(['4', '4']);
    expect(digits(123456789)).toEqual(['7', '9']);
  });
});

describe('Stat / Tag / CardHeader', () => {
  it('says the direction in words; colour follows whether up is good', () => {
    const { container, rerender } = render(<Stat label="방문" value="1,204" delta="+12%" labels={{ up: '증가', down: '감소' }} />);
    expect(container.textContent).toContain('증가');
    expect(container.querySelector('.sg-stat__delta')!.getAttribute('data-good')).toBe('good');
    rerender(<Stat label="오류" value="3" delta="+2%" invert />);
    expect(container.querySelector('.sg-stat__delta')!.getAttribute('data-good')).toBe('bad');
    rerender(<Stat label="비용" value="$1" delta="-4%" invert />);
    expect(container.querySelector('.sg-stat__delta')!.getAttribute('data-good')).toBe('good');
  });
  it('deltaMeaning sets the colour over invert; the arrow and the words still follow the direction', () => {
    const { container, rerender } = render(<Stat label="방문" value="1" delta={5} direction="up" deltaMeaning="increase-is-good" />);
    const delta = () => container.querySelector('.sg-stat__delta')!;
    const state = () => [delta().getAttribute('data-good'), delta().querySelector('.sg-visually-hidden')!.textContent!.trim(), delta().querySelector('path')!.getAttribute('d')];
    const up = state()[2];
    expect(state()).toEqual(['good', 'Up', up]);
    /* the same mounted Stat: good, neutral, good again */
    rerender(<Stat label="방문" value="1" delta={5} direction="up" deltaMeaning="neutral" />);
    expect(state()).toEqual(['neutral', 'Up', up]);
    rerender(<Stat label="방문" value="1" delta={5} direction="up" deltaMeaning="increase-is-good" />);
    expect(state()).toEqual(['good', 'Up', up]);
    /* over invert, both ways */
    rerender(<Stat label="방문" value="1" delta={5} direction="up" invert deltaMeaning="increase-is-good" />);
    expect(state()[0]).toBe('good');
    rerender(<Stat label="방문" value="1" delta={5} direction="up" deltaMeaning="decrease-is-good" />);
    expect(state()[0]).toBe('bad');
    rerender(<Stat label="방문" value="1" delta={-5} direction="down" invert deltaMeaning="neutral" />);
    expect(state()[0]).toBe('neutral');
    rerender(<Stat label="방문" value="1" delta={-5} direction="down" deltaMeaning="decrease-is-good" />);
    expect(state().slice(0, 2)).toEqual(['good', 'Down']);
    /* no change is neutral whatever the meaning */
    rerender(<Stat label="방문" value="1" delta={0} direction="flat" deltaMeaning="increase-is-good" />);
    expect(state().slice(0, 2)).toEqual(['neutral', 'No change']);
    /* left out: invert's colours, as before */
    rerender(<Stat label="방문" value="1" delta={5} direction="up" />);
    expect(state()[0]).toBe('good');
    rerender(<Stat label="방문" value="1" delta={5} direction="up" invert />);
    expect(state()[0]).toBe('bad');
  });
  it('the sparkline takes the change\'s colour, neutral included', () => {
    const { container } = render(<Stat label="방문" value="1" delta={5} direction="up" deltaMeaning="neutral" trend={[1, 2, 3]} />);
    const spark = container.querySelector('.sg-stat__spark')!.outerHTML;
    expect(spark).toContain('--sg-accent');
    expect(spark).not.toMatch(/--sg-(success|danger)/);
  });
  it('the direction words can be elements, with a language of their own', () => {
    const { container } = render(<Stat label="Visits" value="1" delta="+5" labels={{ up: <span lang="ko">증가</span> }} />);
    const word = container.querySelector('.sg-stat__delta .sg-visually-hidden [lang="ko"]')!;
    expect(word.textContent).toBe('증가');
  });
  it('loading shows a skeleton and is aria-busy', () => {
    const { container } = render(<Stat label="방문" value="1" loading />);
    expect(container.firstElementChild!.getAttribute('aria-busy')).toBe('true');
    expect(container.querySelector('.sg-skeleton')).toBeTruthy();
  });
  it('loading: a skeleton for each part it stands for, as tall as that part, so the card keeps its height', () => {
    const heights = (el: Element) => [...el.querySelectorAll('.sg-skeleton')].map((s) => { const st = (s as HTMLElement).style; return [st.height, st.margin]; });
    const { container, rerender } = render(<Stat label="방문" value="1" delta="+2%" hint="지난주보다" trend={[1, 2, 3]} loading />);
    /* the value's line (2 + 38), the foot's (over the foot itself, laid out unseen: a hint can wrap), the sparkline
       (32, with its 8 / -6 margins) */
    expect(heights(container)).toEqual([['30px', '6px 0px 4px'], ['12px', '0px'], ['32px', '8px 0px -6px']]);
    /* the value's and the sparkline's are blocks with a skeleton's corners; the foot's is a line of text (#301) */
    expect([...container.querySelectorAll('.sg-skeleton')].map((x) => x.className.match(/sg-skeleton--(\w+)/)?.[1])).toEqual(['rect', 'text', 'rect']);
    const foot = container.querySelector('.sg-stat__foot--loading')!;
    expect([foot.getAttribute('aria-hidden'), foot.querySelector('.sg-stat__hint')!.textContent]).toEqual(['true', '지난주보다']);
    rerender(<Stat label="방문" value="1" loading />);
    expect(heights(container)).toEqual([['30px', '6px 0px 4px']]);
  });
  it('tag: tone, outline, and span attributes pass through', () => {
    const { container } = render(<Tag tone="warning" variant="outline" id="t1" aria-label="재고 부족 상품">재고 부족</Tag>);
    const t = container.querySelector('.sg-tag')!;
    expect(t.getAttribute('data-tone')).toBe('warning');
    expect(t.classList.contains('sg-tag--outline')).toBe(true);
    expect(t.id).toBe('t1');
  });
  it('tag: the text sits in its own label (which truncates), the icon outside it, and the whole text is still read', () => {
    const { container } = render(<Tag tone="info" icon={<svg data-testid="i" />}>run 20261125-052849-1ff2 · #3</Tag>);
    const t = container.querySelector('.sg-tag')!;
    const label = t.querySelector(':scope > .sg-tag__label')!;
    expect(label.textContent).toBe('run 20261125-052849-1ff2 · #3');
    expect(t.firstElementChild!.tagName.toLowerCase()).toBe('svg');
    expect(label.contains(t.querySelector('svg'))).toBe(false);
    expect(t.textContent).toBe('run 20261125-052849-1ff2 · #3');
    /* like Chip: no title is added; the full text stays in the DOM */
    expect(t.hasAttribute('title')).toBe(false);
  });
  it('card header: a heading of the given level, a description, trailing actions', () => {
    render(<Card><CardHeader title="하루 방문" description="최근 30일" level={2} actions={<button type="button">더 보기</button>} /><CardBody>…</CardBody></Card>);
    expect(screen.getByRole('heading', { level: 2, name: '하루 방문' })).toBeTruthy();
    expect(screen.getByText('최근 30일')).toBeTruthy();
    expect(screen.getByRole('button', { name: '더 보기' })).toBeTruthy();
  });
});

describe('Accordion', () => {
  it('buttons control regions; single mode closes the other', () => {
    render(<Accordion multiple={false} items={[{ value: 'a', title: 'A', content: 'aa' }, { value: 'b', title: 'B', content: 'bb' }]} />);
    const [a, b] = screen.getAllByRole('button');
    fireEvent.click(a);
    expect(a.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById(a.getAttribute('aria-controls')!)!.getAttribute('role')).toBe('region');
    fireEvent.click(b);
    expect(a.getAttribute('aria-expanded')).toBe('false');
    expect(b.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('charts', () => {
  it('nice ticks', () => {
    expect(niceTicks(0, 97, 5)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(niceTicks(3, 4.2, 4)[0]).toBeLessThanOrEqual(3);
  });
  const data = [{ d: '월', a: 3, b: 5 }, { d: '화', a: 4, b: 2 }, { d: '수', a: 6, b: 7 }];
  const series = [{ key: 'a', label: '방문' }, { key: 'b', label: '가입' }];
  it('line chart: a labelled figure, a hidden data table, a legend that hides series (never the last)', () => {
    const { container } = render(<LineChart aria-label="방문 추이" data={data} x="d" series={series} />);
    const table = container.querySelector('table')!;
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    const keys = screen.getAllByRole('button');
    fireEvent.click(keys[0]);
    expect(keys[0].getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(keys[1]);
    expect(keys[1].getAttribute('aria-pressed')).toBe('true');
  });
  it('line chart: a gap breaks the line and the area, and closes or opens at once when the data changes', async () => {
    const RO0 = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { cb: ResizeObserverCallback; constructor(cb: ResizeObserverCallback) { this.cb = cb; } observe() { this.cb([{ contentRect: { width: 480 } } as ResizeObserverEntry], this as unknown as ResizeObserver); } unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    const gappy = [{ d: '월', a: 2 }, { d: '화', a: 4 }, { d: '수', a: null }, { d: '목', a: 8 }, { d: '금', a: 6 }, { d: '토', a: Number.NaN }, { d: '일', a: 4 }];
    const full = gappy.map((d, i) => ({ ...d, a: i === 2 ? 10 : i === 5 ? 5 : d.a }));
    const one = [{ key: 'a', label: '방문' }];
    const subpaths = (el: Element | null) => (el?.getAttribute('d')!.match(/M/g) ?? []).length;
    /* every point of the line, as [x, y] */
    const points = (el: Element) => [...el.getAttribute('d')!.matchAll(/[ML]([\d.]+),([\d.]+)/g)].map((m) => [+m[1], +m[2]]);
    const { container, rerender } = render(<LineChart aria-label="방문" data={gappy} x="d" series={one} area curve="linear" />);
    const line = () => container.querySelector('.sg-chart__line')!;
    const fill = () => container.querySelector('path[data-fade]');
    /* three runs (월–화, 목–금, 일 alone, a dot); the area only under the runs of two or more */
    expect(subpaths(line())).toBe(3);
    expect(line().getAttribute('d')).toContain('h0');
    expect(subpaths(fill())).toBe(2);
    expect(points(line())).toHaveLength(5);
    expect(within(container.querySelector('table')!).getAllByRole('row')[3].textContent).toContain('—');
    /* filled in: one line at once, the new point (10) rising from the straight line between its neighbours (4, 8) */
    rerender(<LineChart aria-label="방문" data={full} x="d" series={one} area curve="linear" />);
    expect(subpaths(line())).toBe(1);
    const [, b, c, d] = points(line());
    expect(c[1]).toBeCloseTo((b[1] + d[1]) / 2, 1);
    await waitFor(() => { const [, b1, c1, d1] = points(line()); expect(c1[1]).toBeLessThan(Math.min(b1[1], d1[1]) - 1); }, { timeout: 3000 });
    /* gaps again: broken at once */
    rerender(<LineChart aria-label="방문" data={gappy} x="d" series={one} area curve="linear" />);
    expect(subpaths(line())).toBe(3);
    globalThis.ResizeObserver = RO0;
  });
  it('bar chart, stacked: the readout goes down the bar as drawn (positives from the last series, then negatives)', () => {
    const d = [{ d: '월', a: 3, b: -2, c: 5, e: -1 }];
    const s4 = [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }, { key: 'e', label: 'E' }];
    const { container } = render(<BarChart aria-label="채널" data={d} x="d" series={s4} stacked />);
    fireEvent.keyDown(container.querySelector('.sg-chart__plot')!, { key: 'ArrowRight' });
    expect(container.querySelector('[aria-live]')!.textContent).toBe('월: C 5, A 3, B −2, E −1');
    const { container: g } = render(<BarChart aria-label="채널" data={d} x="d" series={s4} />);
    fireEvent.keyDown(g.querySelector('.sg-chart__plot')!, { key: 'ArrowRight' });
    expect(g.querySelector('[aria-live]')!.textContent).toBe('월: A 3, B −2, C 5, E −1');
  });
  it('bar chart: arrow keys announce the category', () => {
    const { container } = render(<BarChart aria-label="채널" data={data} x="d" series={series} />);
    const plot = container.querySelector('.sg-chart__plot')!;
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(container.querySelector('[aria-live]')!.textContent).toContain('월');
  });
  it('donut: percentages; marks', () => {
    const { container } = render(<><DonutChart aria-label="기기" data={[{ label: '모바일', value: 3 }, { label: 'PC', value: 1 }]} locale="en-US" /><BarMeter value={50} /><IntervalPlot value={80} low={75} high={85} /></>);
    expect(container.textContent).toContain('75%');
    expect((container.querySelector('.sg-barmeter__fill') as HTMLElement).style.width).toMatch(/^50(\.0+)?%$/);
    expect((container.querySelector('.sg-interval__dot') as HTMLElement).style.left).toMatch(/^80(\.0+)?%$/);
  });
});

describe('ScatterChart', () => {
  const data = [
    { name: 'Kestrel', cost: 12, score: 71, vendor: 'n' }, { name: 'Wren', cost: 0.4, score: 58, vendor: 'h' },
    { name: 'Osprey', cost: 3, score: 66, vendor: 'n' }, { name: 'Gap', cost: null, score: 50, vendor: 'h' },
  ];
  const groups = [{ key: 'n', label: '노스' }, { key: 'h', label: '하버' }];
  it('draws a highlighted point last, over the others: a hollow one (high contrast) would cover its centre', () => {
    const RO0 = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { cb: ResizeObserverCallback; constructor(cb: ResizeObserverCallback) { this.cb = cb; } observe() { this.cb([{ contentRect: { width: 480 } } as ResizeObserverEntry], this as unknown as ResizeObserver); } unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    try {
      const { container } = render(<ScatterChart aria-label="s" data={data} x="cost" y="score" pointLabel="name" highlight={['Kestrel']} />);
      expect([...container.querySelectorAll<SVGElement>('.sg-scatter__point')].map((c) => c.dataset.i)).toEqual(['1', '2', '0']);
    } finally { globalThis.ResizeObserver = RO0; }
  });
  it('a labelled figure; the data table lists every point; keys walk left to right; log ticks; highlight; legend', () => {
    /* a ResizeObserver that reports a width, so the plot draws */
    const RO0 = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { cb: ResizeObserverCallback; constructor(cb: ResizeObserverCallback) { this.cb = cb; } observe() { this.cb([{ contentRect: { width: 480 } } as ResizeObserverEntry], this as unknown as ResizeObserver); } unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    const { container } = render(<ScatterChart aria-label="비용 대비 점수" data={data} x="cost" y="score" pointLabel="name" group="vendor" groups={groups}
      xScale="log" xLabel="비용" yLabel="점수" highlight={['Osprey']} />);
    expect(screen.getByRole('figure', { name: '비용 대비 점수' })).toBeTruthy();
    const rows = [...container.querySelectorAll('table tbody tr')].map((tr) => tr.textContent);
    expect(rows).toHaveLength(4);
    expect(rows[3]).toContain('—');
    /* every column header has a name: the corner over the points' names is an empty data cell, the groups' column is
       the series (M6, #395) */
    expect([...container.querySelectorAll('thead th')].map((th) => th.textContent)).toEqual(['비용', '점수', 'Series']);
    expect(container.querySelector('thead tr')!.firstElementChild!.tagName).toBe('TD');
    expect(container.querySelectorAll('.sg-scatter__point')).toHaveLength(3);
    expect(container.querySelector('.sg-scatter__label')!.textContent).toBe('Osprey');
    const ticks = [...container.querySelectorAll('.sg-chart__tick')].map((t) => t.textContent);
    expect(ticks).toEqual(expect.arrayContaining(['1', '10']));
    const plot = container.querySelector<HTMLElement>('.sg-chart__plot')!;
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(container.querySelector('[aria-live]')!.textContent).toMatch(/^Wren/);
    fireEvent.keyDown(plot, { key: 'End' });
    expect(container.querySelector('[aria-live]')!.textContent).toMatch(/^Kestrel/);
    fireEvent.click(screen.getByRole('button', { name: '하버' }));
    expect(container.querySelectorAll('.sg-scatter__point')).toHaveLength(2);
    globalThis.ResizeObserver = RO0;
  });
  it('switching between linear and log and back keeps drawing (the old range is in the other scale\'s units)', () => {
    const RO0 = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { cb: ResizeObserverCallback; constructor(cb: ResizeObserverCallback) { this.cb = cb; } observe() { this.cb([{ contentRect: { width: 480 } } as ResizeObserverEntry], this as unknown as ResizeObserver); } unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    const wide = [{ name: 'a', price: 9000, sold: 40 }, { name: 'b', price: 120000, sold: 12 }, { name: 'c', price: 31000, sold: 25 }];
    const chart = (s: 'linear' | 'log') => <ScatterChart aria-label="가격 대비 판매량" data={wide} x="price" y="sold" pointLabel="name" xScale={s} locale="en-US" />;
    const { container, rerender } = render(chart('log'));
    /* let the move to linear finish (the springs run on animation frames), so the next move starts from a linear range */
    vi.useFakeTimers();
    rerender(chart('linear'));
    act(() => { vi.advanceTimersByTime(3000); });
    rerender(chart('log'));
    act(() => { vi.advanceTimersByTime(3000); });
    vi.useRealTimers();
    expect(container.querySelectorAll('.sg-scatter__point')).toHaveLength(3);
    const ticks = [...container.querySelectorAll('.sg-chart__tick')].map((t) => t.textContent);
    expect(ticks).toEqual(expect.arrayContaining(['10K', '100K'])   /* locale fixed: the default follows the machine's (1만 on a Korean one) */);
    globalThis.ResizeObserver = RO0;
  });
});

describe('DataTable', () => {
  type R = { id: string; name: string; score: number | null; cost: number };
  const rows: R[] = [{ id: '1', name: 'Beta', score: 80, cost: 2 }, { id: '2', name: 'alpha', score: null, cost: 1 }, { id: '3', name: 'Gamma', score: 95, cost: 3 }];
  const cols: Column<R>[] = [
    { key: 'name', header: '서버', sortable: true, sticky: true },
    { key: 'score', header: '점수', group: '일반', align: 'end', sortable: true, firstSort: 'desc', description: '처리율' },
    { key: 'cost', header: '비용', group: '비용', subheader: '1K 요청당', align: 'end', sortable: true },
  ];
  function T(p: Partial<React.ComponentProps<typeof DataTable<R>>>) { return <DataTable<R> aria-label="서버" rows={rows} columns={cols} rowKey={(r) => r.id} {...p} />; }
  const names = () => [...document.querySelectorAll('tbody:last-of-type tr')].map((tr) => tr.querySelector('th')?.textContent);
  it('aria-describedby describes the grid, not the box that scrolls around it', () => {
    const { container } = render(<><p id="note">Scores of the last 7 days</p><T aria-describedby="note" /></>);
    const grid = screen.getByRole('grid', { name: '서버', description: 'Scores of the last 7 days' });
    expect(grid.tagName).toBe('TABLE');
    expect(container.querySelector('.sg-table')!.hasAttribute('aria-describedby')).toBe(false);
  });
  it("a reset of a form around the table leaves its selection and every tick as they are (the selection is the table's)", async () => {
    function S() { const [s, setS] = useState<string[]>([]); return <form><T selectable selected={s} onSelectedChange={setS} /></form>; }
    const { container } = render(<S />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows' }));
    const ticks = () => screen.getAllByRole('checkbox').map((b) => (b as HTMLInputElement).checked);
    expect(ticks()).toEqual([true, true, true, true]);
    await act(async () => { container.querySelector('form')!.reset(); await new Promise((r) => setTimeout(r, 5)); });
    expect(ticks()).toEqual([true, true, true, true]);
    expect([...new FormData(container.querySelector('form')!)]).toEqual([]);
  });
  it('each row checkbox is named by the built-in words and its row header, unless labels.selectRow names it (#395)', () => {
    const { unmount } = render(<T selectable locale="ko-KR" />);
    /* Korean puts the row first */
    expect(screen.getAllByRole('checkbox', { name: /^(?!모든 ).+ 행 선택$/ }).map((b) => b.getAttribute('aria-describedby'))).toEqual([null, null, null]);
    expect(screen.getByRole('checkbox', { name: 'Beta 행 선택' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'alpha 행 선택' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /서버/ }));   /* sorted, each checkbox is still named after its own row */
    for (const tr of screen.getAllByRole('row').filter((r) => r.querySelector('th[scope="row"]'))) {
      const box = tr.querySelector<HTMLElement>('input[type="checkbox"]')!;
      expect(screen.getByRole('checkbox', { name: `${tr.querySelector('th')!.textContent} 행 선택` })).toBe(box);
    }
    unmount();
    const { unmount: u2 } = render(<T selectable />);
    expect(screen.getAllByRole('checkbox', { name: /^Select row \S/ })).toHaveLength(3);
    u2();
    /* an app's name wins; a callback that names only some rows leaves the rest with the built-in one */
    render(<T selectable labels={{ selectRow: (r) => (r.name === 'Beta' ? 'Beta 고르기' : r.name === 'alpha' ? ' ' : undefined) }} />);
    expect(screen.getByRole('checkbox', { name: 'Beta 고르기' }).hasAttribute('aria-labelledby')).toBe(false);
    expect(screen.getAllByRole('checkbox', { name: /^Select row / }).map((b) => b.closest('tr')!.querySelector('th')!.textContent)).toEqual(['alpha', 'Gamma']);
  });
  it('a grid with column groups, aria-sort, sorting cycles (empties last in both directions)', () => {
    render(<T />);
    expect(screen.getByRole('grid', { name: '서버' })).toBeTruthy();
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(expect.arrayContaining(['일반', '비용']));
    const score = screen.getByRole('button', { name: /점수/ });
    fireEvent.click(score);
    expect(names()).toEqual(['Gamma', 'Beta', 'alpha']);
    expect(score.closest('th')!.getAttribute('aria-sort')).toBe('descending');
    fireEvent.click(score);
    expect(names()).toEqual(['Beta', 'Gamma', 'alpha']);
    fireEvent.click(score);
    expect(names()).toEqual(['Beta', 'alpha', 'Gamma']);
    fireEvent.click(screen.getByRole('button', { name: /서버/ }));
    expect(names()).toEqual(['alpha', 'Beta', 'Gamma']);
  });
  it('announces each sort, and turning it off', () => {
    const { container } = render(<T />);
    const live = () => container.querySelector('[aria-live]')!.textContent;
    const cost = screen.getByRole('button', { name: /비용/ });
    expect(live()).toBe('');
    fireEvent.click(cost); expect(live()).toBe('비용 sorted ascending');
    fireEvent.click(cost); expect(live()).toBe('비용 sorted descending');
    fireEvent.click(cost); expect(live()).toBe('비용 no longer sorted');
    /* another render (selection, a parent's) keeps the words until another sort replaces them */
    fireEvent.click(screen.getByRole('button', { name: /점수/ })); fireEvent.click(screen.getByRole('button', { name: /점수/ })); fireEvent.click(screen.getByRole('button', { name: /점수/ }));
    expect(live()).toBe('점수 no longer sorted');
  });
  it('a controlled sort turned off is announced, and stays so through other renders (StrictMode)', () => {
    const { container, rerender } = render(<StrictMode><T sort={{ key: 'cost', dir: 'asc' }} /></StrictMode>);
    rerender(<StrictMode><T sort={null} /></StrictMode>);
    rerender(<StrictMode><T sort={null} density="compact" /></StrictMode>);
    expect(container.querySelector('[aria-live]')!.textContent).toBe('비용 no longer sorted');
  });
  it('a missing value shows a dash and is read as "None" (no label on a role-less span)', () => {
    const { container } = render(<T />);
    const none = container.querySelector('.sg-table__none')!;
    expect(none.getAttribute('aria-label')).toBeNull();
    expect(none.querySelector('[aria-hidden="true"]')!.textContent).toBe('–');
    expect(none.querySelector('.sg-visually-hidden')!.textContent).toBe('None');
    expect(none.closest('td')!.textContent).toBe('–None');
  });
  it('manual sort only reports', () => {
    const on = vi.fn();
    render(<T manualSort onSortChange={on} />);
    fireEvent.click(screen.getByRole('button', { name: /점수/ }));
    expect(on).toHaveBeenCalledWith({ key: 'score', dir: 'desc' });
    expect(names()).toEqual(['Beta', 'alpha', 'Gamma']);
  });
  it('selection: header checkbox (indeterminate), shift-click range, Space on a row', () => {
    function S() { const [s, setS] = useState<string[]>([]); return <><T selectable selected={s} onSelectedChange={setS} /><output>{s.slice().sort().join(',')}</output></>; }
    render(<S />);
    const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
    fireEvent.click(boxes[1]);
    expect((boxes[0]).indeterminate).toBe(true);
    fireEvent.click(boxes[3], { shiftKey: true });
    expect(document.querySelector('output')!.textContent).toBe('1,2,3');
    fireEvent.click(boxes[0]);
    expect(document.querySelector('output')!.textContent).toBe('');
    const cell = document.querySelector<HTMLElement>('tbody:last-of-type tr th')!;
    cell.focus(); fireEvent.keyDown(cell, { key: ' ' });
    expect(document.querySelector('output')!.textContent).toBe('1');
  });
  it('keyboard: arrows move between cells; one tab stop', () => {
    render(<T />);
    const first = document.querySelector<HTMLElement>('[data-r="-1"][data-c="0"]')!;
    const stops = () => [...document.querySelectorAll<HTMLElement>('.sg-table [tabindex="0"]')];
    expect(stops()).toHaveLength(1);
    stops()[0].focus();
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    expect((document.activeElement as HTMLElement).closest('[data-r]')!.getAttribute('data-r')).toBe('0');
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect((document.activeElement as HTMLElement).closest('[data-r]')!.getAttribute('data-c')).toBe('2');
    expect(stops()).toHaveLength(1);
    void first;
  });
  it('pinned rows, empty values, empty state, loading skeleton', () => {
    const { rerender } = render(<T pinnedRows={[{ id: 'best', name: '가장 좋음', score: 95, cost: 1 }]} />);
    expect(document.querySelector('.sg-table__pinned')!.textContent).toContain('가장 좋음');
    expect(document.querySelector('.sg-table__none')).toBeTruthy();
    rerender(<T rows={[]} empty="없음" />);
    expect(screen.getByText('없음')).toBeTruthy();
    rerender(<T rows={[]} loading />);
    expect(document.querySelectorAll('tbody .sg-skeleton').length).toBeGreaterThan(0);
  });
  it('shift range is anchored to a row, not a position: sorting in between keeps it', () => {
    function S() { const [s, setS] = useState<string[]>([]); return <><T selectable selected={s} onSelectedChange={setS} /><output>{s.slice().sort().join(',')}</output></>; }
    render(<S />);
    const rowBox = (name: string) => [...document.querySelectorAll('tbody:last-of-type tr')].find((tr) => tr.querySelector('th')?.textContent === name)!.querySelector('input')!;
    fireEvent.click(rowBox('Gamma'));                                   /* anchor: Gamma (third) */
    fireEvent.click(screen.getByRole('button', { name: /서버/ }));     /* alpha, Beta, Gamma */
    fireEvent.click(screen.getByRole('button', { name: /서버/ }));     /* Gamma, Beta, alpha */
    fireEvent.click(rowBox('Beta'), { shiftKey: true });                /* Gamma..Beta, not position 3..2 */
    expect(document.querySelector('output')!.textContent).toBe('1,3');
  });
  it('hidden columns: not rendered; hiding the sorted column ends the sort; the tab stop stays on the grid', () => {
    const on = vi.fn();
    const { rerender } = render(<T onSortChange={on} />);
    const stops = () => [...document.querySelectorAll<HTMLElement>('.sg-table [tabindex="0"]')];
    fireEvent.click(screen.getByRole('button', { name: /비용/ }));
    stops()[0].focus();
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect((document.activeElement as HTMLElement).closest('[data-r]')!.getAttribute('data-c')).toBe('2');
    rerender(<T onSortChange={on} hiddenColumns={['cost']} />);
    expect(screen.queryByRole('button', { name: /비용/ })).toBeNull();
    expect(screen.getByRole('grid').getAttribute('aria-colcount')).toBe('2');
    expect(on).toHaveBeenLastCalledWith(null);
    expect(stops()).toHaveLength(1);
    expect(stops()[0].closest('[data-r]')!.getAttribute('data-c')).toBe('1');
  });
  it('the sort arrow shares a line with the title, not with a longer second line', () => {
    const { container } = render(<T />);
    const btn = screen.getByRole('button', { name: /비용/ });
    const line = btn.querySelector('.sg-table__titleline')!;
    expect([...line.children].map((c) => c.getAttribute('class'))).toEqual(['sg-table__title', 'sg-table__sort']);
    expect(line.nextElementSibling!.className).toBe('sg-table__sub');
    expect(container.querySelectorAll('.sg-table__sortbtn > .sg-table__sort')).toHaveLength(0);
  });
});
