/* SequenceChart (#561): the layout (columns from the heads alone, so an appended message moves nothing; the gaps'
   limits; spreading into a wider box and centring; RTL; dividers between groups), the data's problems (repeated ids,
   missing lifelines, messages to their own lifeline, groups apart), the call with nothing set, reading with the arrow
   keys, choosing an exchange (controlled and uncontrolled, Escape, the roving stop, a focused message taken out), the
   names and descriptions, the table, an empty chart, maxHeight, the server's markup and hydration, and Korean. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { useState } from 'react';
import { SequenceChart, type SequenceChartProps, type SequenceLifeline, type SequenceMessage } from '../src';
import { estimate, layoutSequence, readSequence } from '../src/sequencechart-layout';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const LIVES: SequenceLifeline[] = [
  { id: 'app', label: 'App', group: 'local' }, { id: 'proxy', label: 'Proxy', group: 'local' },
  { id: 'api', label: 'Orders API', group: 'remote' }, { id: 'db', label: 'Database', group: 'remote' },
];
const m = (id: string, from: string, to: string, label: string, extra?: Partial<SequenceMessage>): SequenceMessage => ({ id, from, to, label, ...extra });
const MSGS: SequenceMessage[] = [
  m('q', 'app', 'proxy', 'GET /orders/42', { exchange: 'lookup' }),
  m('qp', 'proxy', 'api', 'GET /orders/42', { exchange: 'lookup' }),
  m('r', 'api', 'db', 'select order 42', { exchange: 'lookup' }),
  m('rr', 'db', 'api', '1 row', { reply: true, exchange: 'lookup' }),
  m('qr', 'api', 'proxy', '200 OK', { reply: true, exchange: 'lookup' }),
  m('qa', 'proxy', 'app', '200 OK', { reply: true, exchange: 'lookup', state: 'unrecorded' }),
  m('ping', 'app', 'api', 'GET /health'),
];
const base: SequenceChartProps = { 'aria-label': 'Order lookup', lifelines: LIVES, messages: MSGS };
const mount = async (p: Partial<SequenceChartProps> = {}) => {
  const r = render(<SequenceChart {...base} {...p} />);
  await act(async () => {});
  return r.container;
};
const items = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.sg-sequencechart__item')];
const text = (ids: string) => ids.split(' ').map((id) => document.getElementById(id)!.textContent).join(' ');
const xs = (L: ReturnType<typeof layoutSequence>) => L.lines.map((c) => c.x);

describe('SequenceChart layout', () => {
  it('columns come from the heads alone: an appended message with a long label moves no lifeline', () => {
    const a = layoutSequence(readSequence(LIVES, MSGS), estimate, undefined, false);
    const b = layoutSequence(readSequence(LIVES, [...MSGS, m('x', 'app', 'db', 'a label far longer than any column would ever give it room for')]), estimate, undefined, false);
    expect(xs(b)).toEqual(xs(a));
    expect(b.msgs.length).toBe(a.msgs.length + 1);
    expect(b.body - a.body).toBe(32);
  });
  it('gaps stay between 140 and 240; one message per 32 px row, its arrow 22 px into the row', () => {
    const long = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'A head label far, far too long for any column the chart could ever give it' }];
    const L = layoutSequence(readSequence(long, [m('1', 'a', 'b', 'x'), m('2', 'b', 'c', 'y')]), estimate, undefined, false);
    const gaps = xs(L).slice(1).map((x, i) => x - xs(L)[i]);
    expect(gaps[0]).toBe(140);
    expect(gaps[1]).toBe(240);
    expect(L.lines[2].cut).toBe(true);
    expect(L.lines[0].cut).toBe(false);
    expect(L.msgs.map((q) => q.y)).toEqual([8 + 22, 8 + 32 + 22]);
  });
  it('a wider box spreads the gaps up to 240, then centres the drawing', () => {
    const s = readSequence(LIVES, MSGS);
    const own = layoutSequence(s, estimate, undefined, false);
    const wide = layoutSequence(s, estimate, 3000, false);
    expect(wide.W).toBe(3000);
    const gaps = xs(wide).slice(1).map((x, i) => x - xs(wide)[i]);
    expect(gaps.every((g) => Math.abs(g - 240) < 0.01)).toBe(true);
    /* the drawing centred: its heads' outer edges as far from either side */
    const left = xs(wide)[0] - wide.lines[0].w / 2, right = wide.W - xs(wide)[3] - wide.lines[3].w / 2;
    expect(Math.abs(left - right) < 1).toBe(true);
    /* narrower than its own width: it keeps that width and scrolls */
    expect(layoutSequence(s, estimate, 200, false).W).toBe(own.W);
  });
  it('RTL mirrors the geometry; each arrow keeps its two lifelines', () => {
    const s = readSequence(LIVES, MSGS);
    const ltr = layoutSequence(s, estimate, undefined, false), rtl = layoutSequence(s, estimate, undefined, true);
    expect(xs(rtl)).toEqual(xs(ltr).map((x) => ltr.W - x));
    rtl.msgs.forEach((q, i) => { expect(q.x1).toBe(ltr.W - ltr.msgs[i].x1); expect(q.x2).toBe(ltr.W - ltr.msgs[i].x2); });
    expect(rtl.dividers).toEqual(ltr.dividers.map((d) => ltr.W - d));
  });
  it('a divider between neighbours of different groups, none within a group', () => {
    const L = layoutSequence(readSequence(LIVES, MSGS), estimate, undefined, false);
    expect(L.dividers).toEqual([(xs(L)[1] + xs(L)[2]) / 2]);
    expect(layoutSequence(readSequence(LIVES.map(({ group, ...l }) => l), MSGS), estimate, undefined, false).dividers).toEqual([]);
  });
  it('problems: the first id wins; missing lifelines, repeated ids and self messages are kept but not drawn; groups apart are said', () => {
    const s = readSequence([...LIVES, { id: 'app', label: 'Again', group: 'local' }, { id: 'cache', label: 'Cache', group: 'local' }],
      [m('a', 'app', 'api', 'one'), m('a', 'app', 'db', 'again'), m('b', 'app', 'nowhere', 'lost'), m('c', 'api', 'api', 'self'), m('d', 'db', 'app', 'two')]);
    expect(s.ls.map((l) => l.label)).toEqual(['App', 'Proxy', 'Orders API', 'Database', 'Cache']);
    expect(s.rows.map((r) => r.drawn)).toEqual([true, false, false, false, true]);
    expect(s.ms.map((x) => x.label)).toEqual(['one', 'two']);
    expect(s.problems).toHaveLength(5);
    expect(s.problems.some((p) => p.includes('group "local"'))).toBe(true);
  });
  it('does not read the ends of a message left out for its id', () => {
    const again = { ...m('a', 'app', 'api', 'again'), get from(): string { throw new Error('read'); } };
    expect(readSequence(LIVES, [m('a', 'app', 'api', 'one'), again]).rows.map((r) => r.drawn)).toEqual([true, false]);
  });
  it('an exchange equal to another message\'s id joins it (one namespace)', () => {
    const s = readSequence(LIVES, [m('q', 'app', 'api', 'ask'), m('r', 'api', 'app', 'answer', { reply: true, exchange: 'q' })]);
    expect(s.exchanges.get('q')!.map((x) => x.id)).toEqual(['q', 'r']);
  });
});

describe('SequenceChart', () => {
  it('the call with nothing set: one image named by its label, one tab stop, the hint; messages hidden from the tree', async () => {
    const c = await mount();
    const plot = c.querySelector<HTMLElement>('.sg-sequencechart__plot')!;
    expect(plot.getAttribute('role')).toBe('img');
    expect(plot.getAttribute('aria-label')).toBe('Order lookup');
    expect(plot.tabIndex).toBe(0);
    expect(text(plot.getAttribute('aria-describedby')!)).toBe('Up and down arrow keys read the messages');
    expect(c.querySelectorAll('button')).toHaveLength(0);
    expect(items(c).every((e) => e.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(c.querySelector('.sg-sequencechart__heads')!.getAttribute('aria-hidden')).toBe('true');
    /* a request solid, a reply dashed, the unrecorded one marked */
    const g = [...c.querySelectorAll('.sg-sequencechart__msg')];
    expect(g.map((x) => x.classList.contains('is-reply'))).toEqual([false, false, false, true, true, true, false]);
    expect(g[5].classList.contains('is-unrecorded')).toBe(true);
  });
  it('each label cuts a gap in the lifelines and dividers it crosses: one masked hole per drawn message, centred on its arrow and inside the drawing (#609 R-118)', async () => {
    const c = await mount();
    const holes = [...c.querySelectorAll('.sg-sequencechart__svg mask rect[fill="#000"]')];
    expect(holes).toHaveLength(7);
    const lines = [...c.querySelectorAll('.sg-sequencechart__line')].map((l) => l.getAttribute('d')!);
    holes.forEach((h, i) => {
      const x = +h.getAttribute('x')!, w = +h.getAttribute('width')!;
      const [x1, x2] = lines[i].match(/M([\d.]+) [\d.]+H([\d.]+)/)!.slice(1).map(Number);
      expect(w).toBeGreaterThan(0);
      expect(Math.abs(x + w / 2 - (x1 + x2) / 2)).toBeLessThanOrEqual(8);
      expect(x).toBeGreaterThanOrEqual(8 - 0.1);
      expect(x + w).toBeLessThanOrEqual(+c.querySelector<HTMLElement>('.sg-sequencechart__plot')!.style.getPropertyValue('--_w') - 8 + 0.1);
    });
    const mask = c.querySelector('.sg-sequencechart__svg mask')!;
    for (const l of c.querySelectorAll('.sg-sequencechart__life, .sg-sequencechart__divider')) expect(l.parentElement!.getAttribute('mask')).toBe(`url(#${mask.id})`);
  });
  it('reads with the arrow keys into the live region: down from the top, up from the end, Home, End, Escape', async () => {
    const c = await mount();
    const plot = c.querySelector<HTMLElement>('.sg-sequencechart__plot')!;
    const live = c.querySelector('[aria-live]')!;
    fireEvent.keyDown(plot, { key: 'ArrowDown' });
    expect(live.textContent).toBe('GET /orders/42: App to Proxy, Request, 1 of 6 in this exchange');
    expect(items(c)[0].classList.contains('is-active')).toBe(true);
    fireEvent.keyDown(plot, { key: 'End' });
    expect(live.textContent).toBe('GET /health: App to Orders API, Request');
    fireEvent.keyDown(plot, { key: 'ArrowUp' });
    expect(live.textContent).toBe('200 OK: Proxy to App, Reply, Not recorded, 6 of 6 in this exchange');
    /* the same words again at an end are spoken: they end in a no-break space */
    fireEvent.keyDown(plot, { key: 'End' });
    fireEvent.keyDown(plot, { key: 'ArrowDown' });
    expect(live.textContent).toBe('GET /health: App to Orders API, Request ');
    /* React listens at its root, the container: what is around it is the document */
    const outer = vi.fn();
    document.addEventListener('keydown', outer);
    fireEvent.keyDown(plot, { key: 'Escape' });
    expect(outer).not.toHaveBeenCalled();
    expect(c.querySelector('.is-active')).toBeNull();
    /* nothing active: Escape is left to what is around */
    fireEvent.keyDown(plot, { key: 'Escape' });
    expect(outer).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', outer);
  });
  it('the message read taken out ends the reading; it does not come back with the message', async () => {
    const { container: c, rerender } = render(<SequenceChart {...base} />);
    await act(async () => {});
    fireEvent.keyDown(c.querySelector('.sg-sequencechart__plot')!, { key: 'End' });
    expect(c.querySelector('.is-active')).not.toBeNull();
    rerender(<SequenceChart {...base} messages={MSGS.slice(0, 6)} />);
    await act(async () => {});
    rerender(<SequenceChart {...base} />);
    await act(async () => {});
    expect(c.querySelector('.is-active')).toBeNull();
    expect(c.querySelector('[aria-live]')!.textContent).toBe('');
  });
  it('selectable: buttons named by their label and route, described by type, state and place in the exchange', async () => {
    const c = await mount({ selectable: true });
    const b = [...c.querySelectorAll<HTMLButtonElement>('button')];
    expect(b).toHaveLength(7);
    expect(c.querySelector('.sg-sequencechart__plot')!.getAttribute('role')).toBe('group');
    expect(text(b[0].getAttribute('aria-labelledby')!)).toBe('GET /orders/42 App to Proxy');
    expect(text(b[5].getAttribute('aria-describedby')!)).toBe('Reply, Not recorded, 6 of 6 in this exchange');
    expect(text(b[6].getAttribute('aria-describedby')!)).toBe('Request');
    /* one stop: the first */
    expect(b.map((x) => x.tabIndex)).toEqual([0, -1, -1, -1, -1, -1, -1]);
  });
  it('choosing presses the whole exchange; a press on a chosen one, or Escape, lets it go', async () => {
    const on = vi.fn();
    const c = await mount({ selectable: true, onSelectedChange: on });
    const b = () => [...c.querySelectorAll<HTMLButtonElement>('button')];
    fireEvent.click(b()[2]);
    expect(on).toHaveBeenLastCalledWith('lookup', MSGS.slice(0, 6));
    expect(b().map((x) => x.getAttribute('aria-pressed'))).toEqual(['true', 'true', 'true', 'true', 'true', 'true', 'false']);
    expect(c.querySelectorAll('.sg-sequencechart__msg.is-chosen')).toHaveLength(6);
    fireEvent.click(b()[6]);
    expect(on).toHaveBeenLastCalledWith('ping', [MSGS[6]]);
    fireEvent.click(b()[6]);
    expect(on).toHaveBeenLastCalledWith(null, []);
    fireEvent.click(b()[0]);
    const outer = vi.fn();
    document.addEventListener('keydown', outer);
    fireEvent.keyDown(b()[0], { key: 'Escape' });
    expect(on).toHaveBeenLastCalledWith(null, []);
    expect(outer).not.toHaveBeenCalled();
    /* nothing chosen: Escape is left to what is around */
    fireEvent.keyDown(b()[0], { key: 'Escape' });
    expect(outer).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', outer);
  });
  it('controlled: the app\'s value wins; an exchange the chart does not draw is none; without selectable there is no choice', async () => {
    function Host() {
      const [v, setV] = useState<string | null>('ping');
      return <><button data-x onClick={() => setV('nope')}>x</button><SequenceChart {...base} selectable selected={v} onSelectedChange={(k) => setV(k)} /></>;
    }
    const { container: c } = render(<Host />);
    await act(async () => {});
    const b = () => [...c.querySelectorAll<HTMLButtonElement>('.sg-sequencechart__item')];
    expect(b()[6].getAttribute('aria-pressed')).toBe('true');
    /* the stop rests on the chosen exchange's first message */
    expect(b()[6].tabIndex).toBe(0);
    fireEvent.click(c.querySelector('[data-x]')!);
    expect(b().every((x) => x.getAttribute('aria-pressed') === 'false')).toBe(true);
    const plain = await mount({ selected: 'ping' });
    expect(plain.querySelector('.is-chosen')).toBeNull();
  });
  it('the roving stop: arrow keys, Home and End move the focus; a focused message taken out passes it to the nearest', async () => {
    function Host() {
      const [msgs, setMsgs] = useState(MSGS);
      return <><button data-drop onClick={() => setMsgs((x) => x.filter((y) => y.id !== 'r'))}>drop</button><SequenceChart {...base} messages={msgs} selectable /></>;
    }
    const { container: c } = render(<Host />);
    await act(async () => {});
    const b = () => [...c.querySelectorAll<HTMLButtonElement>('.sg-sequencechart__item')];
    b()[0].focus();
    fireEvent.keyDown(b()[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(b()[1]);
    fireEvent.keyDown(b()[1], { key: 'End' });
    expect(document.activeElement).toBe(b()[6]);
    fireEvent.keyDown(b()[6], { key: 'Home' });
    fireEvent.keyDown(b()[0], { key: 'ArrowDown' });
    fireEvent.keyDown(b()[1], { key: 'ArrowDown' });
    expect(document.activeElement!.textContent).toContain('select order 42');
    const was = document.activeElement;
    /* taken out while it holds the focus (the app's update, not a press that moves the focus) */
    act(() => { (c.querySelector('[data-drop]') as HTMLButtonElement).dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await act(async () => {});
    expect(was!.isConnected).toBe(false);
    expect(document.activeElement).toBe(b().find((x) => x.textContent!.includes('1 row')));
  });
  it('the list replaced while a message holds the focus: the same place in the new list', async () => {
    const other = MSGS.map((x) => ({ ...x, id: `n${x.id}`, exchange: x.exchange && `n${x.exchange}` }));
    function Host() {
      const [msgs, setMsgs] = useState(MSGS);
      return <><button data-swap onClick={() => setMsgs(other)}>swap</button><SequenceChart {...base} messages={msgs} selectable /></>;
    }
    const { container: c } = render(<Host />);
    await act(async () => {});
    const b = () => [...c.querySelectorAll<HTMLButtonElement>('.sg-sequencechart__item')];
    b()[2].focus();
    act(() => { (c.querySelector('[data-swap]') as HTMLButtonElement).dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await act(async () => {});
    expect(document.activeElement).toBe(b()[2]);
  });
  it('the app gets a copy of the exchange: changing it leaves the chart whole', async () => {
    const c = await mount({ selectable: true, onSelectedChange: (_k, list) => { list.length = 0; } });
    const b = () => [...c.querySelectorAll<HTMLButtonElement>('button')];
    fireEvent.click(b()[6]);
    await act(async () => {});
    expect(b()[6].getAttribute('aria-pressed')).toBe('true');
    expect(b()[6].tabIndex).toBe(0);
  });
  it('dir changed after mount mirrors the drawing; dir="auto" reads the resolved direction', async () => {
    const { container: c, rerender } = render(<SequenceChart {...base} dir="ltr" />);
    await act(async () => {});
    const first = () => c.querySelector('.sg-sequencechart__line')!.getAttribute('d');
    const ltr = first();
    rerender(<SequenceChart {...base} dir="rtl" />);
    await act(async () => {});
    expect(first()).not.toBe(ltr);
    rerender(<SequenceChart {...base} dir="auto" />);
    await act(async () => {});
    expect(first()).toBe(ltr);
  });
  it('the table: every message as given, drawn or not, with its type and state', async () => {
    const c = await mount({ messages: [...MSGS, m('ping', 'app', 'db', 'again'), m('self', 'api', 'api', 'loop')] });
    const t = c.querySelector('table')!;
    expect(t.querySelector('caption')!.textContent).toBe('Order lookup — messages');
    expect([...t.querySelectorAll('thead th')].map((x) => x.textContent)).toEqual(['Order', 'From', 'To', 'Message', 'Type', 'State']);
    const rows = [...t.querySelectorAll('tbody tr')].map((r) => [...r.children].map((x) => x.textContent));
    expect(rows[5]).toEqual(['6', 'Proxy', 'App', '200 OK', 'Reply', 'Not recorded']);
    expect(rows[7]).toEqual(['8', 'App', 'Database', 'again', 'Request', 'Not drawn']);
    expect(rows[8]).toEqual(['9', 'Orders API', 'Orders API', 'loop', 'Request', 'Not drawn']);
    expect(items(c)).toHaveLength(7);
  });
  it('the problems are said once in the console', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await mount({ messages: [...MSGS, m('ping', 'app', 'db', 'again')] });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('SequenceChart: a second message "ping"');
  });
  it('empty: the words for no data, the empty name, no stop, the table kept', async () => {
    const c = await mount({ messages: [m('x', 'app', 'app', 'self')] });
    expect(c.querySelector('.sg-sequencechart__empty')!.textContent).toBe('No data');
    expect(c.querySelector('figure')!.getAttribute('aria-label')).toContain('Order lookup');
    expect(c.querySelector('[tabindex]')).toBeNull();
    expect(c.querySelectorAll('tbody tr')).toHaveLength(1);
  });
  it('maxHeight bounds the figure; "100%" is written as given', async () => {
    expect((await mount({ maxHeight: 300 })).querySelector('figure')!.style.maxHeight).toBe('300px');
    const c = await mount({ maxHeight: '100%' });
    expect(c.querySelector('figure')!.style.maxHeight).toBe('100%');
    expect(c.querySelector('figure')!.classList.contains('sg-sequencechart--bounded')).toBe(true);
  });
  it('the server draws what the browser hydrates, without a mismatch', async () => {
    const el = <SequenceChart {...base} selectable defaultSelected="lookup" />;
    const html = renderToString(el);
    expect(html).toContain('sg-sequencechart__item');
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    /* watched from the hydration on: jsdom's window makes React 18 warn about layout effects in renderToString */
    const errors: unknown[] = [];
    vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a); });
    await act(async () => { hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    expect(host.querySelectorAll('[aria-pressed="true"]')).toHaveLength(6);
    host.remove();
  });
  it('Korean words', async () => {
    const c = await mount({ locale: 'ko-KR', selectable: true });
    const b = [...c.querySelectorAll<HTMLButtonElement>('button')];
    expect(text(b[5].getAttribute('aria-describedby')!)).toBe('응답, 기록되지 않음, 같은 교환의 6개 중 6번째');
    expect([...c.querySelectorAll('thead th')].map((x) => x.textContent)).toEqual(['순서', '출발', '도착', '메시지', '유형', '상태']);
  });
});
