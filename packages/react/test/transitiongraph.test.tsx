/* TransitionGraph (#546): the layout of the issue's three shapes in both languages (ranks, no value pill over a node,
   an arrowhead or another pill, edge ends apart, determinism), the data's problems (repeated nodes and pairs, missing
   nodes, values that are not numbers), the call with nothing set, reading with the arrow keys and the live region,
   choosing (controlled and uncontrolled, Escape, the roving stop, a focused node taken out), the descriptions, the
   tables, kinds and the legend, an empty graph, the server's markup and hydration, and the words in Korean. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { useState } from 'react';
import { TransitionGraph, type TransitionEdge, type TransitionGraphProps, type TransitionNode } from '../src';
import { estimate, layoutGraph, readGraph } from '../src/transitiongraph-layout';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

/* the issue's three shapes, in English and in Korean words of about the same weight */
const n = (id: string, label: string, extra?: Partial<TransitionNode>): TransitionNode => ({ id, label, ...extra });
const SHAPES = (ko: boolean) => {
  const L = (en: string, k: string) => (ko ? k : en);
  const chain = {
    nodes: [n('a', L('Order placed', '주문 접수')), n('b', L('Payment confirmed', '결제 확인')), n('c', L('Packed', '포장')), n('d', L('Shipped', '배송 중')), n('e', L('Delivered', '배송 완료'))],
    edges: [{ from: 'a', to: 'b', value: 240 }, { from: 'b', to: 'c', value: 236 }, { from: 'c', to: 'd', value: 236 }, { from: 'd', to: 'e', value: 230 },
      { from: 'd', to: 'c', value: 6 }, { from: 'e', to: 'b', state: 'unused' }] as TransitionEdge[],
  };
  const hub = {
    nodes: [n('home', L('Home', '홈')), n('search', L('Search', '검색')), n('product', L('Product page', '상품 페이지'))],
    edges: [{ from: 'search', to: 'search', value: 168 }, { from: 'home', to: 'search', value: 420 }, { from: 'search', to: 'home', value: 96 },
      { from: 'search', to: 'product', value: 310 }, { from: 'product', to: 'search', value: 142 }, { from: 'product', to: 'home', value: 3, state: 'unexpected' }] as TransitionEdge[],
  };
  const four = ['s', 'o', 'b', 'd'];
  const names: Record<string, string> = { s: L('Support', '고객 지원'), o: L('Orders', '주문'), b: L('Billing', '결제'), d: L('Delivery', '배송') };
  const all = {
    nodes: [...four.map((id) => n(id, names[id])), n('h', L('Help articles', '도움말'), { description: L('Searched for the team', '팀 대신 검색') })],
    edges: [...four.flatMap((a, i) => four.filter((b) => b !== a).map((b, j) => ({ from: a, to: b, value: [1240, 310, 96, 88, 412, 12, 54, 37, 205, 19, 4, 8][i * 3 + j] }))),
      { from: 'o', to: 'h', value: 57 }, { from: 'h', to: 'o', value: 57 }] as TransitionEdge[],
  };
  return { chain, hub, all };
};
const fmt = (v: number) => new Intl.NumberFormat('en-US').format(v);
const hit = (a: { x0: number; y0: number; x1: number; y1: number }, b: { x0: number; y0: number; x1: number; y1: number }) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/* the points of an edge's line, a quadratic or cubic read back from its path; and which values lie on another edge's line */
const points = (d: string) => {
  const v = d.match(/-?[\d.]+/g)!.map(Number), ps = Array.from({ length: v.length / 2 }, (_, i) => ({ x: v[2 * i], y: v[2 * i + 1] }));
  const mix = (q: typeof ps, t: number): { x: number; y: number } => (q.length === 1 ? q[0] : mix(q.slice(1).map((p, i) => ({ x: q[i].x + (p.x - q[i].x) * t, y: q[i].y + (p.y - q[i].y) * t })), t));
  return Array.from({ length: 101 }, (_, k) => mix(ps, k / 100));
};
const crossings = (L: ReturnType<typeof layoutGraph>) => L.edges.flatMap(({ key, pill }) => (pill ? L.edges.filter((o) => o.key !== key && points(o.d).some((p) => p.x > pill.x0 && p.x < pill.x1 && p.y > pill.y0 && p.y < pill.y1)).map((o) => `${key} on ${o.key}`) : []));

describe('TransitionGraph layout', () => {
  for (const ko of [false, true]) for (const [name, g] of Object.entries(SHAPES(ko))) {
    it(`${name} (${ko ? 'ko' : 'en'}): no pill over a node, an arrowhead or another pill; every edge found a clear place; ends apart`, () => {
      const L = layoutGraph(readGraph(g.nodes, g.edges), fmt, estimate);
      expect(L.failures).toBe(0);
      const nodes = L.nodes.map((m) => ({ x0: m.x - m.w / 2, y0: m.y - m.h / 2, x1: m.x + m.w / 2, y1: m.y + m.h / 2 }));
      const pills = L.edges.flatMap((e) => (e.pill ? [e.pill] : []));
      const heads = L.edges.map((e) => ({ x0: Math.min(...e.arrow.map((p) => p.x)), y0: Math.min(...e.arrow.map((p) => p.y)), x1: Math.max(...e.arrow.map((p) => p.x)), y1: Math.max(...e.arrow.map((p) => p.y)) }));
      pills.forEach((p, i) => {
        expect(nodes.some((b) => hit(p, b))).toBe(false);
        expect(heads.some((b) => hit(p, b))).toBe(false);
        expect(pills.some((q, j) => j !== i && hit(p, q))).toBe(false);
      });
      /* each arrowhead's tip on its node's border; ends on one side of a node at least 8 px apart */
      const ends = new Map<string, number[]>();
      for (const e of L.edges) {
        const b = L.byId.get(e.edge.to)!, tip = e.arrow[1];
        const onX = Math.abs(tip.x - (b.x - b.w / 2)) < 0.6 || Math.abs(tip.x - (b.x + b.w / 2)) < 0.6, onY = Math.abs(tip.y - (b.y - b.h / 2)) < 0.6 || Math.abs(tip.y - (b.y + b.h / 2)) < 0.6;
        expect(onX || onY).toBe(true);
        const start = /^M(-?[\d.]+) (-?[\d.]+)/.exec(e.d)!.slice(1).map(Number);
        for (const [id, p] of [[e.edge.from, { x: start[0], y: start[1] }], [e.edge.to, tip]] as const) {
          const m = L.byId.get(id)!, side = Math.abs(p.y - (m.y - m.h / 2)) < 0.6 ? 't' : Math.abs(p.y - (m.y + m.h / 2)) < 0.6 ? 'b' : Math.abs(p.x - (m.x - m.w / 2)) < 0.6 ? 'l' : 'r';
          const k = `${id}:${side}`;
          (ends.get(k) ?? ends.set(k, []).get(k)!).push(side === 't' || side === 'b' ? p.x : p.y);
        }
      }
      for (const list of ends.values()) { list.sort((a, b) => a - b); for (let i = 1; i < list.length; i++) expect(list[i] - list[i - 1]).toBeGreaterThanOrEqual(8); }
    });
  }

  it('ranks by breadth from the first node, over every edge whatever its state; the same data lays out the same', () => {
    const { chain, hub, all } = SHAPES(false);
    expect(layoutGraph(readGraph(chain.nodes, chain.edges), fmt).ranks).toEqual([['a'], ['b'], ['c'], ['d'], ['e']]);
    expect(layoutGraph(readGraph(hub.nodes, hub.edges), fmt).ranks).toEqual([['home'], ['search'], ['product']]);
    expect(layoutGraph(readGraph(all.nodes, all.edges), fmt).ranks).toEqual([['s'], ['o', 'b', 'd'], ['h']]);
    /* an edge's state does not move the graph */
    const plain = chain.edges.map(({ state: _s, ...e }) => e);
    expect(layoutGraph(readGraph(chain.nodes, plain), fmt).ranks).toEqual([['a'], ['b'], ['c'], ['d'], ['e']]);
    expect(JSON.stringify(layoutGraph(readGraph(all.nodes, all.edges), fmt))).toBe(JSON.stringify(layoutGraph(readGraph(all.nodes, all.edges), fmt)));
  });

  it('nodes with no edges between them are one rank; a description makes a node taller, and a long label is cut at 200', () => {
    const L = layoutGraph(readGraph([n('a', 'A'), n('b', 'B', { description: 'Second line' }), n('c', 'A label much too long to fit inside a node of the graph')], []), fmt);
    expect(L.ranks).toEqual([['a', 'b', 'c']]);
    expect(L.byId.get('a')!.h).toBe(40);
    expect(L.byId.get('b')!.h).toBe(52);
    expect(L.byId.get('c')!.w).toBe(200);
    expect(L.byId.get('c')!.cut).toBe(true);
    expect(L.byId.get('a')!.cut).toBe(false);
  });

  it('mirrors in right-to-left: declaration order runs from the right, and every curve bends the other way', () => {
    const { all } = SHAPES(false), g = readGraph(all.nodes, all.edges);
    const ltr = layoutGraph(g, fmt, estimate, false), rtl = layoutGraph(g, fmt, estimate, true);
    expect(ltr.byId.get('o')!.x).toBeLessThan(ltr.byId.get('d')!.x);
    expect(rtl.byId.get('o')!.x).toBeGreaterThan(rtl.byId.get('d')!.x);
    /* an opposed pair across two ranks: each path the other's reflection */
    const pair = readGraph([n('a', 'A'), n('b', 'B')], [{ from: 'a', to: 'b', value: 1 }, { from: 'b', to: 'a', value: 2 }]);
    const l = layoutGraph(pair, fmt, estimate, false), r = layoutGraph(pair, fmt, estimate, true);
    const xs = (d: string) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => +m[1]);
    l.edges.forEach((e, i) => { expect(xs(r.edges[i].d)).toEqual(xs(e.d).map((x) => +(l.W - x).toFixed(1))); expect(r.edges[i].pill!.cx).toBeCloseTo(l.W - e.pill!.cx); });
  });

  it('a back edge round a node much wider than its ends clears it', () => {
    const L = layoutGraph(readGraph([n('a', 'A'), n('b', 'A label much too long to fit inside a node of the graph'), n('c', 'C')], [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a', state: 'unused' }]), fmt);
    expect(L.failures).toBe(0);
  });

  it('a side route tries the usual bends before the wide one', () => {
    const ids = ['0', '1', '2', '3', '4'];
    const L = layoutGraph(readGraph(ids.map((i) => n(i, `N${i}`)), [['0', '1'], ['0', '2'], ['1', '3'], ['2', '4'], ['4', '0']].map(([from, to]) => ({ from, to }))), fmt);
    expect(L.failures).toBe(0);
    const M = layoutGraph(readGraph([n('a', 'A'), n('b', 'B'), n('c', 'C'), n('d', 'A label much too long to fit inside a node of the graph')], [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'b', to: 'd' }, { from: 'd', to: 'a' }]), fmt);
    expect(M.failures).toBe(0);
    /* a long chain whose second node is at its widest, and the edge back to the start */
    const seven = ['0', '1', '2', '3', '4', '5', '6'];
    const C = layoutGraph(readGraph(seven.map((i) => n(i, i === '1' ? 'A label much too long to fit inside a node of the graph' : `N${i}`)), [...seven.slice(1).map((to, i) => ({ from: seven[i], to })), { from: '6', to: '0' }]), fmt);
    expect(C.failures).toBe(0);
    /* twenty, the widest next to last: a long curve is checked closely enough to see it */
    const twenty = Array.from({ length: 20 }, (_, i) => String(i));
    const T = layoutGraph(readGraph(twenty.map((i) => n(i, i === '18' ? 'A label much too long to fit inside a node of the graph' : `N${i}`)), [...twenty.slice(1).map((to, i) => ({ from: twenty[i], to })), { from: '19', to: '0' }]), fmt);
    const back = T.edges.find((e) => e.edge.from === '19')!;
    const wide = T.nodes.find((m) => m.id === '18')!;
    const pts = back.d.match(/-?[\d.]+/g)!.map(Number);
    const [p0, c1, c2, p3] = [0, 2, 4, 6].map((k) => ({ x: pts[k], y: pts[k + 1] }));
    for (let k = 1; k < 400; k++) {
      const t = k / 400, u = 1 - t;
      const x = u ** 3 * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * p3.x, y = u ** 3 * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t ** 3 * p3.y;
      expect(x > wide.x && x < wide.x + wide.w && y > wide.y && y < wide.y + wide.h).toBe(false);
    }
  });

  it('a value on another edge\'s line slides along its own, off it (#609 R-111)', () => {
    const L = layoutGraph(readGraph(all.nodes, all.edges), fmt, estimate);
    expect(crossings(L)).toEqual([]);
    /* and each is still on its own */
    for (const e of L.edges) if (e.pill) expect(Math.min(...points(e.d).map((p) => Math.hypot(p.x - e.pill!.cx, p.y - e.pill!.cy)))).toBeLessThan(3);
  });
  it('a value on no other line is not moved onto one', () => {
    const e = (from: string, to: string, value?: number) => ({ from, to, value });
    const L = layoutGraph(readGraph(['0', '1', '3', '4', '5', '7', '8', '9'].map((i) => n(i, 'A')), [e('0', '8'), e('1', '4'), e('3', '7', 51270), e('3', '9'), e('4', '9'), e('5', '1', 83130), e('8', '1', 74855), e('8', '3', 7028), e('8', '5', 11778), e('9', '3', 43778)]), String);
    expect(crossings(L)).not.toContainEqual(expect.stringMatching(/^\["3","7"\] on/));
  });
  it('ids may hold any character', () => {
    const L = layoutGraph(readGraph([n('a\u0000b', 'A'), n('B', 'B')], [{ from: 'a\u0000b', to: 'B', value: 1 }, { from: 'B', to: 'a\u0000b', value: 2 }]), fmt);
    expect(L.edges).toHaveLength(2);
  });

  it('reads the data once: a repeated node, a repeated pair, a missing node and a value that is not a number', () => {
    const g = readGraph([n('a', 'A'), n('b', 'B'), n('a', 'Again')], [{ from: 'a', to: 'b', value: 1 }, { from: 'a', to: 'b', value: 2 }, { from: 'a', to: 'x' }, { from: 'b', to: 'a', value: NaN }]);
    expect(g.ns.map((m) => m.label)).toEqual(['A', 'B']);
    expect(g.rows.map((r) => r.drawn)).toEqual([true, false, false, true]);
    expect(g.problems).toHaveLength(4);
  });
});

/* ---- the component */
const { chain, hub, all } = SHAPES(false);
const mount = async (p: Partial<TransitionGraphProps> = {}, dir?: 'rtl') => {
  const r = render(<div dir={dir}><TransitionGraph aria-label="Flow" nodes={all.nodes} edges={all.edges} {...p} /></div>);
  await act(async () => {});
  return r.container;
};
const live = (c: HTMLElement) => c.querySelector('[aria-live]')!.textContent;
const plot = (c: HTMLElement) => c.querySelector<HTMLElement>('.sg-transitiongraph__plot')!;
const buttons = (c: HTMLElement) => [...c.querySelectorAll<HTMLButtonElement>('button.sg-transitiongraph__node')];
const nameOf = (e: Element | null) => e?.querySelector('.sg-transitiongraph__label')?.textContent ?? null;
const pressed = (c: HTMLElement) => buttons(c).filter((b) => b.getAttribute('aria-pressed') === 'true').map(nameOf);

describe('TransitionGraph', () => {
  it('the call with nothing set: a static image, one tab stop, the hint, three ranks and the back edge curved', async () => {
    const c = await mount({
      nodes: [{ id: 'plan', label: 'Plan' }, { id: 'write', label: 'Write' }, { id: 'check', label: 'Check' }],
      edges: [{ from: 'plan', to: 'write', value: 12 }, { from: 'write', to: 'check', value: 9 }, { from: 'check', to: 'write', value: 4 }],
    });
    const p = plot(c);
    expect(p.getAttribute('role')).toBe('img');
    expect(p.tabIndex).toBe(0);
    expect(c.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
    expect(c.querySelector(`#${p.getAttribute('aria-describedby')}`)!.textContent).toBe('Arrow keys read the nodes');
    expect(buttons(c)).toHaveLength(0);
    expect(c.querySelectorAll('.sg-transitiongraph__node[aria-hidden="true"]')).toHaveLength(3);
    expect(c.querySelector('.sg-chart__legend')).toBeNull();
    const d = [...c.querySelectorAll('.sg-transitiongraph__line')].map((e) => e.getAttribute('d')!);
    /* curved: the control point off the line between the ends (the opposed pair write ⇄ check) */
    const bent = d.filter((x) => { const [x0, y0, cx, cy, x1, y1] = x.match(/-?[\d.]+/g)!.map(Number); return Math.abs((x1 - x0) * (cy - y0) - (y1 - y0) * (cx - x0)) / Math.hypot(x1 - x0, y1 - y0) > 1; });
    expect(bent).toHaveLength(2);
    expect([...c.querySelectorAll('.sg-transitiongraph__value')].map((e) => e.textContent)).toEqual(['12', '9', '4']);
  });

  it('reads the nodes with the arrow keys: the first press the first node, Left the last, at an end the same again, blur and Escape let go', async () => {
    const c = await mount();
    const p = plot(c);
    p.focus();
    fireEvent.keyDown(p, { key: 'ArrowRight' });
    expect(nameOf(c.querySelector('.is-active'))).toBe('Support');
    expect(live(c)).toBe('Support: to Orders (1,240), Billing (310), Delivery (96); from Orders (88), Billing (54), Delivery (19)');
    fireEvent.keyDown(p, { key: 'ArrowDown' });
    expect(nameOf(c.querySelector('.is-active'))).toBe('Billing');   /* the nearest in the next rank */
    fireEvent.keyDown(p, { key: 'ArrowDown' });
    expect(nameOf(c.querySelector('.is-active'))).toBe('Help articles');
    expect(live(c)).toBe('Help articles: Searched for the team; to Orders (57); from Orders (57)');
    fireEvent.keyDown(p, { key: 'End' });
    const before = live(c);
    fireEvent.keyDown(p, { key: 'ArrowRight' });
    /* the same words again alternate with a trailing no-break space, so each is spoken */
    expect(live(c)).not.toBe(before);
    expect(live(c)!.trim()).toBe(before!.trim());
    fireEvent.keyDown(p, { key: 'Escape' });
    expect(c.querySelector('.is-active')).toBeNull();
    fireEvent.keyDown(p, { key: 'ArrowLeft' });
    expect(nameOf(c.querySelector('.is-active'))).toBe('Help articles');
    fireEvent.blur(p);
    expect(c.querySelector('.is-active')).toBeNull();
  });

  it('swaps Left and Right in right-to-left', async () => {
    const c = await mount({}, 'rtl');
    await act(async () => {});
    const p = plot(c);
    fireEvent.keyDown(p, { key: 'ArrowLeft' });
    expect(nameOf(c.querySelector('.is-active'))).toBe('Support');
    fireEvent.keyDown(p, { key: 'ArrowLeft' });
    expect(nameOf(c.querySelector('.is-active'))).toBe('Orders');
  });

  it('selectable, uncontrolled: toggle buttons in a group, one roving stop, a press chooses and highlights, a second press and Escape let go', async () => {
    const seen: (string | null)[] = [];
    const c = await mount({ selectable: true, onSelectedChange: (id, node) => seen.push(id === null ? null : `${id}:${node!.label}`) });
    expect(plot(c).getAttribute('role')).toBe('group');
    expect(plot(c).hasAttribute('tabindex')).toBe(false);
    expect(buttons(c).map((b) => b.tabIndex)).toEqual([0, -1, -1, -1, -1]);
    const orders = buttons(c)[1];
    expect(orders.getAttribute('aria-pressed')).toBe('false');
    expect(c.querySelector(`#${orders.getAttribute('aria-describedby')}`)!.textContent).toBe('to Support (88), Billing (412), Delivery (12), Help articles (57); from Support (1,240), Billing (37), Delivery (4), Help articles (57)');
    fireEvent.click(orders);
    expect(pressed(c)).toEqual(['Orders']);
    expect(c.querySelectorAll('.sg-transitiongraph__edge.is-incident')).toHaveLength(8);
    expect(c.querySelectorAll('.sg-transitiongraph__edge.is-muted')).toHaveLength(6);
    expect(c.querySelectorAll('.sg-transitiongraph__node.is-muted')).toHaveLength(0);   /* every node meets Orders */
    fireEvent.click(orders);
    expect(pressed(c)).toEqual([]);
    fireEvent.click(buttons(c)[4]);
    expect(c.querySelectorAll('.sg-transitiongraph__node.is-muted')).toHaveLength(3);
    fireEvent.keyDown(buttons(c)[4], { key: 'Escape' });
    expect(pressed(c)).toEqual([]);
    expect(seen).toEqual(['o:Orders', null, 'h:Help articles', null]);
    /* the arrow keys move the focus and the stop */
    buttons(c)[0].focus();
    fireEvent.keyDown(buttons(c)[0], { key: 'ArrowRight' });
    expect(document.activeElement).toBe(buttons(c)[1]);
    expect(buttons(c).map((b) => b.tabIndex)).toEqual([-1, 0, -1, -1, -1]);
    fireEvent.keyDown(buttons(c)[1], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(buttons(c)[0]);
  });

  it('selectable, controlled: an unknown id reads as none; Escape is left alone when the choice cannot change', async () => {
    const c = await mount({ selectable: true, selected: 'nope' });
    expect(pressed(c)).toEqual([]);
    expect(buttons(c)[0].tabIndex).toBe(0);
    cleanup();
    const c2 = await mount({ selectable: true, selected: 'b' });
    expect(pressed(c2)).toEqual(['Billing']);
    expect(buttons(c2)[2].tabIndex).toBe(0);
    const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    buttons(c2)[2].dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(pressed(c2)).toEqual(['Billing']);
  });

  it('a focused node taken out passes the focus to the next node left in reading order', async () => {
    let drop: () => void = () => {};
    function Host() {
      const [nodes, setNodes] = useState(all.nodes);
      drop = () => setNodes((ns) => ns.filter((m) => m.id !== 'b'));
      return <TransitionGraph aria-label="Flow" selectable nodes={nodes} edges={all.edges} />;
    }
    const r2 = render(<Host />);
    await act(async () => {});
    buttons(r2.container)[2].focus();
    await act(async () => { drop(); });
    expect(nameOf(document.activeElement)).toBe('Delivery');
    /* two taken out at once: the nearest either side (Billing and Delivery gone, Orders is nearer than Help) */
    cleanup();
    function Host2() {
      const [nodes, setNodes] = useState(all.nodes);
      drop = () => setNodes((ns) => ns.filter((m) => m.id !== 'b' && m.id !== 'd'));
      return <TransitionGraph aria-label="Flow" selectable nodes={nodes} edges={all.edges} />;
    }
    const r3 = render(<Host2 />);
    await act(async () => {});
    buttons(r3.container)[2].focus();
    await act(async () => { drop(); });
    expect(nameOf(document.activeElement)).toBe('Orders');
  });

  it('a handled Escape stops there (a dialog around keeps open); the stop rests on the chosen node once the focus leaves', async () => {
    const seen: string[] = [];
    const outside = (e: KeyboardEvent) => { if (e.key === 'Escape') seen.push('document'); };
    document.addEventListener('keydown', outside);
    const c = await mount({ selectable: true, defaultSelected: 'o' });
    buttons(c)[1].focus();
    fireEvent.keyDown(buttons(c)[1], { key: 'Escape' });
    expect(pressed(c)).toEqual([]);
    expect(seen).toEqual([]);
    document.removeEventListener('keydown', outside);
    /* moved to Billing, then out: the stop goes back to rest (the first node, nothing being chosen) */
    fireEvent.keyDown(buttons(c)[1], { key: 'ArrowRight' });
    expect(buttons(c)[2].tabIndex).toBe(0);
    await act(async () => { buttons(c)[2].blur(); });
    expect(buttons(c)[0].tabIndex).toBe(0);
  });

  it('a node is named by the words it shows (label and description); its kind and edges describe it', async () => {
    const c = await mount({ selectable: true });
    const [orders, help] = [buttons(c)[0], buttons(c)[4]];
    const text = (ids: string) => ids.split(' ').map((id) => document.getElementById(id)!.textContent).join(' ');
    expect(text(help.getAttribute('aria-labelledby')!)).toBe('Help articles Searched for the team');
    expect(text(orders.getAttribute('aria-labelledby')!)).toBe(orders.querySelector('.sg-transitiongraph__label')!.textContent);
    expect(text(help.getAttribute('aria-describedby')!)).toBe('to Orders (57); from Orders (57)');
    const looped = await mount({ selectable: true, nodes: [n('a', 'Search'), n('b', 'Results')], edges: [{ from: 'a', to: 'a', value: 168 }, { from: 'a', to: 'b' }] });
    expect(text(buttons(looped)[0].getAttribute('aria-labelledby')!)).toBe('Search 168');
  });

  it('writes values in full in the tables and announcements, however small; a compact value shows in full in a tooltip', async () => {
    const c = await mount({ nodes: [n('a', 'A'), n('b', 'B')], edges: [{ from: 'a', to: 'b', value: 1e-7 }, { from: 'b', to: 'a', value: 12345 }, { from: 'a', to: 'a', value: Number.MAX_SAFE_INTEGER }] });
    const rows = [...c.querySelectorAll('table')[0].querySelectorAll('tbody tr')].map((r) => r.children[2].textContent);
    expect(rows).toEqual(['0.0000001', '12,345', '9,007,199,254,740,991']);
    const pill = [...c.querySelectorAll<SVGGElement>('.sg-transitiongraph__pill')].find((g) => g.textContent === '12.3K')!;
    vi.useFakeTimers();
    fireEvent.pointerOver(pill, { pointerType: 'mouse' });
    await act(async () => { vi.advanceTimersByTime(600); });
    vi.useRealTimers();
    expect(document.querySelector('.sg-transitiongraph__tip')!.textContent).toBe('B → A: 12,345');
  });

  it('states, self counts, kinds, the legend and the tables', async () => {
    const kinds = [{ key: 'team', label: 'Team' }, { key: 'auto', label: 'Automatic', color: 'red' }, { key: 'team', label: 'Again' }];
    const nodes = [...all.nodes.slice(0, 4).map((m) => ({ ...m, kind: 'team' })), { ...all.nodes[4], kind: 'auto', state: 'unused' as const }];
    const c = await mount({ nodes, kinds, valueLabel: 'Requests' });
    expect([...c.querySelectorAll('.sg-transitiongraph__key')].map((k) => k.textContent)).toEqual(['Team', 'Automatic']);
    expect(c.querySelector('.sg-transitiongraph__legend')!.getAttribute('aria-label')).toBe('Flow — series');
    expect(c.querySelectorAll('.sg-transitiongraph__mark')).toHaveLength(5);
    expect(c.querySelector<HTMLElement>('.is-unused .sg-transitiongraph__mark')!.style.background).toBe('red');
    const [edges, nodeTable] = [...c.querySelectorAll('table')];
    expect(edges.querySelector('caption')!.textContent).toBe('Flow');
    expect([...edges.querySelectorAll('thead th')].map((t) => t.textContent)).toEqual(['From', 'To', 'Requests', 'State']);
    expect(nodeTable.querySelector('caption')!.textContent).toBe('Flow — nodes');
    expect([...nodeTable.querySelectorAll('tbody tr')].at(-1)!.textContent).toBe('Help articlesSearched for the teamAutomaticUnused');
    /* a self edge, an unexpected one and one naming a missing node */
    cleanup();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const c2 = await mount({ nodes: hub.nodes, edges: [...hub.edges, { from: 'home', to: 'gone', value: 2 }, { from: 'home', to: 'home', state: 'unused' }, { from: 'product', to: 'product', value: 12345 }] });
    expect([...c2.querySelectorAll('.sg-transitiongraph__self')].map((s) => s.textContent)).toEqual(['↻', '↻ 168', '↻ 12.3K']);
    expect(c2.querySelector('.sg-transitiongraph__edge.is-unexpected')).not.toBeNull();
    expect(c2.querySelector('.sg-transitiongraph__pill.is-unexpected')!.textContent).toBe('3');
    const rows = [...c2.querySelectorAll('table')[0].querySelectorAll('tbody tr')].map((r) => [...r.children].map((x) => x.textContent).join('|'));
    expect(rows).toContain('Product page|Home|3|Unexpected');
    expect(rows).toContain('Home|gone|2|Not drawn');
    expect(rows).toContain('Product page|Product page|12,345|');
    expect(console.warn).toHaveBeenCalledWith('@satin-glass/react TransitionGraph: the edge from "home" to "gone" names a node the graph does not have, and is not drawn');
  });

  it('a long label is cut with an ellipsis and shown whole in a tooltip on keyboard focus', async () => {
    const c = await mount({ selectable: true, nodes: [n('a', 'A label much too long to fit inside a node of the graph'), n('b', 'B')], edges: [{ from: 'a', to: 'b' }] });
    const b = buttons(c)[0];
    vi.spyOn(b, 'matches').mockImplementation((s: string) => s === ':focus-visible' || Element.prototype.matches.call(b, s));
    await act(async () => { b.focus(); });
    expect(document.querySelector('.sg-transitiongraph__tip')!.textContent).toBe('A label much too long to fit inside a node of the graph');
    await act(async () => { b.blur(); });
    expect(document.querySelector('.sg-transitiongraph__tip')).toBeNull();
  });

  it('an empty graph says so, with no tab stop', async () => {
    const c = await mount({ nodes: [], edges: [] });
    expect(c.querySelector('figure')!.getAttribute('aria-label')).toBe('Flow: no data');
    expect(c.querySelector('.sg-transitiongraph__empty')!.textContent).toBe('No data');
    expect(c.querySelector('[tabindex]')).toBeNull();
  });

  it('renders on the server and hydrates without a mismatch', async () => {
    const el = <TransitionGraph aria-label="흐름" locale="ko-KR" selectable defaultSelected="o" nodes={all.nodes} edges={all.edges} />;
    const html = renderToString(el);
    expect(html).toContain('aria-pressed="true"');
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    const errors: unknown[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a); });
    await act(async () => { hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    spy.mockRestore();
    host.remove();
  });

  it('writes its words in Korean', async () => {
    const c = await mount({ locale: 'ko-KR', nodes: chain.nodes, edges: chain.edges });
    expect(c.querySelector(`#${plot(c).getAttribute('aria-describedby')}`)!.textContent).toBe('방향키로 노드를 읽습니다');
    expect([...c.querySelectorAll('table')[0].querySelectorAll('thead th')].map((t) => t.textContent)).toEqual(['출발', '도착', '값', '상태']);
    fireEvent.keyDown(plot(c), { key: 'End' });
    expect(live(c)).toBe('Delivered: 나가는 엣지: Payment confirmed, 미사용; 들어오는 엣지: Shipped (230)');
  });
});
