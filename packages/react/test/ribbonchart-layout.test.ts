/* RibbonChart (#575), worked out from the data: what can be drawn, where a ribbon to another lane bends, the gaps, and a
   ribbon's shape. */
import { describe, expect, it } from 'vitest';
import { badgeHeight, gapsOf, readRibbons, shapeOf, SIZES, type Box, type RibbonLink } from '../src/ribbonchart-layout';

const lanes = ['a', 'b', 'c'].map((id) => ({ id, label: id })), columns = ['1', '2', '3', '4'].map((id) => ({ id }));
const it_ = (id: string) => ({ id, laneId: id[0], columnId: id[1], label: id });
const rib = (from: string, to: string, more: Partial<RibbonLink> = {}): RibbonLink => ({ id: `${from}${to}`, from: { itemId: from }, to: { itemId: to }, label: 'x', ...more });
const read = (ids: string[], ribbons: RibbonLink[] = []) => readRibbons(lanes, columns, ids.map(it_), ribbons);

describe('what is drawn', () => {
  it('cards by column, then lane, then as given', () => {
    const d = readRibbons(lanes, columns, [it_('b2'), it_('a1'), { ...it_('a2'), id: 'late' }, it_('a2')], []);
    expect(d.items.map((x) => x.id)).toEqual(['a1', 'late', 'a2', 'b2']);
  });
  it('leaves out, and says, an unknown lane or column, a repeated id, and a ribbon that goes nowhere or not forward', () => {
    const d = readRibbons([...lanes, lanes[0]], columns, [it_('a1'), it_('a1'), it_('z1'), it_('a9'), it_('b1'), it_('a2')],
      [rib('a1', 'a2'), rib('a1', 'a2'), rib('a1', 'b1'), rib('a2', 'a1'), rib('a1', 'gone')]);
    expect(d.items.map((x) => x.id)).toEqual(['a1', 'b1', 'a2']);
    expect(d.lost.map((x) => x.id)).toEqual(['a1', 'z1', 'a9']);
    expect(d.rows.map((x) => x.drawn)).toEqual([true, false, false, false, false]);
    expect(d.problems).toHaveLength(8);
    expect(read(['a1', 'a2'], [rib('a1', 'a2', { to: { itemId: 'a2', endRowId: 'x' } })]).rows[0].drawn).toBe(false);
  });
});

describe('a ribbon to another lane', () => {
  const route = (ids: string[], r: RibbonLink) => { const o = read(ids, [r]).routes.get(r.id); return o && [o.gap, o.late]; };
  it('one that stays in its lane has no gap to bend in', () => { expect(route(['a1', 'a2', 'a3'], rib('a1', 'a3'))).toBeUndefined(); });
  it('what is carried bends right after its card, or in the first gap past the cards of the lane it goes to', () => {
    expect(route(['a1', 'b4'], rib('a1', 'b4'))).toEqual([1, false]);
    expect(route(['a1', 'b2', 'b4'], rib('a1', 'b4'))).toEqual([2, false]);
    expect(route(['a1', 'a3', 'b2', 'b4'], rib('a1', 'b4'))).toEqual([2, false]);
    expect(route(['a1', 'a2', 'b3', 'b4'], rib('a1', 'b4')), 'no gap is clear: the first').toEqual([1, false]);
  });
  it('what came back bends right before the card it reaches, or before the cards of its own lane on the way', () => {
    expect(route(['a1', 'b4'], rib('a1', 'b4', { variant: 'returned' }))).toEqual([3, true]);
    expect(route(['a1', 'a2', 'b4'], rib('a1', 'b4', { variant: 'returned' }))).toEqual([1, true]);
    expect(route(['a1', 'a3', 'b2', 'b4'], rib('a1', 'b4', { variant: 'returned' }))).toEqual([2, true]);
  });
  it('bundles that bend in one gap stand side by side, the shortest way first, and widen it; those of one row share a place', () => {
    const d = read(['a1', 'b1', 'c2', 'b2'], [rib('a1', 'c2'), rib('b1', 'c2'), rib('a1', 'b2')]);
    expect(['a1c2', 'b1c2', 'a1b2'].map((k) => d.routes.get(k)!.slot)).toEqual([1, 0, 1]);
    expect(gapsOf(d, 'full')).toEqual([0, SIZES.full.gap + SIZES.full.slot, 56, 56]);
  });
});

it('gaps: gapBefore is held to 0 to 1, and a badge between neighbours has room', () => {
  const d = readRibbons(lanes, columns.map((c, i) => ({ ...c, gapBefore: [9, -1, NaN, 5][i] })), [it_('a1')], []);
  expect(gapsOf(d, 'full')).toEqual([0, 56, 56, 200]);
  const badge = { title: 'A rather long badge here', short: '4 s' }, e = read(['a1', 'a2'], [rib('a1', 'a2', { badge })]);
  expect(gapsOf(e, 'full')[1]).toBeGreaterThan(190);
  expect(gapsOf(e, 'compact')[1]).toBe(46);
});

describe('the shape', () => {
  const box = (x0: number, y0: number, h: number): Box => ({ x0, x1: x0 + 300, y0, y1: y0 + h });
  const xs = (d: string) => [...d.matchAll(/(-?[\d.]+),/g)].map((m) => +m[1]);
  const shape = (r: RibbonLink, a: Box, b: Box, ids = ['a1', 'a3']) => { const d = read(ids, [r]); return shapeOf(r, a, b, d, gapsOf(d, 'full'), 'full'); };
  it('what is carried narrows in the gap after its card, then runs level; what came back bends all the way, its ends capped', () => {
    const a = box(0, 0, 140), b = box(712, 10, 30);
    expect(shape(rib('a1', 'a3'), a, b).top).toBe('M300,0L300,0C328,0 328,10 356,10L712,10');
    const back = shape(rib('a1', 'a3', { variant: 'returned' }), a, b);
    expect(back.top).toContain('712,10L712,10'); expect(back.low).toMatch(/300,60L300,60$/);
  });
  it('a steep one keeps its width: its edges turn apart', () => {
    const s = shape(rib('a1', 'b2'), box(0, 0, 30), box(356, 400, 30), ['a1', 'b2']);
    const [, , top] = xs(s.top), [, , low] = xs(s.low.split('C')[1].replace(/^/, '0,0 0,0 '));
    expect(top - low).toBeGreaterThan(30);
  });
  it('bends in a gap on its way, at the place the data says, and its badge is on the longer level part (the last, where they are as long)', () => {
    const s = shape(rib('a1', 'b4'), box(0, 0, 30), box(1068, 400, 30), ['a1', 'a3', 'b2', 'b4']);   /* 300 px cards, 56 px gaps: the one before column 3 begins at 656 */
    expect(s.top).toMatch(/^M300,0L656,0C.*712,400L1068,400$/); expect([s.x, s.y]).toEqual([(712 + 1068) / 2, 415]);
  });
  it('between neighbours a badge is in the middle of the gap made for it, clear of both cards', () => {
    const r = rib('a1', 'a2', { badge: { title: 'A rather long badge here' } }), d = read(['a1', 'a2'], [r]), g = gapsOf(d, 'full'), s = shapeOf(r, box(0, 0, 30), box(300 + g[1], 0, 30), d, g, 'full');
    expect(s.x).toBe(300 + g[1] / 2);
  });
  it('along its lane a badge is before the first card the ribbon goes under, in a gap made for it', () => {
    for (const variant of ['carried', 'returned'] as const) {
      const r = rib('a1', 'a3', { variant, badge: { title: 'A rather long badge here' } }), d = read(['a1', 'a2', 'a3'], [r]), g = gapsOf(d, 'full'), s = shapeOf(r, box(0, 0, 30), box(600 + g[1] + g[2], 0, 30), d, g, 'full');
      expect(g[1]).toBeGreaterThan(190); expect(s.x).toBe(300 + g[1] / 2);
    }
  });
  it('one to another lane keeps clear of the badge of one along its lane in the same gap', () => {
    const along = rib('b1', 'b2', { variant: 'returned', badge: { title: 'A rather long badge here' } }), down = rib('a1', 'c2', { variant: 'returned' }), d = read(['a1', 'b1', 'b2', 'c2'], [along, down]), g = gapsOf(d, 'full'), end = 300 + g[1];
    const s = shapeOf(down, box(0, 0, 30), box(end, 800, 30), d, g, 'full'), b = shapeOf(along, box(0, 400, 30), box(end, 400, 30), d, g, 'full');
    expect(Math.max(...xs(s.top.split('L')[1]))).toBe(356); expect(b.x).toBe((356 + end) / 2);
  });
  it('a list in a badge makes the gap as wide as its longest line, and no line makes it wider than 200 px of text', () => {
    const gap = (description?: string | string[]) => { const r = rib('a1', 'a2', { badge: { title: 'Tools', description } }); return gapsOf(read(['a1', 'a2'], [r]), 'full')[1]; };
    const lines = ['Look up the way', 'Check the opening hours', 'Weather'];
    expect(gap(lines)).toBe(gap(lines[1])); expect(gap(lines.join(', '))).toBe(232); expect(gap('x'.repeat(400))).toBe(232); expect(gap([])).toBe(gap());
  });
  it('a badge is as tall as its lines, wrapped between words; empty ones are left out', () => {
    const tall = (description?: string | string[]) => badgeHeight({ title: 'Tools', description }, 'full');
    expect(tall()).toBe(26); expect(tall(['a', '', 'b'])).toBe(58); expect(tall(['x'.repeat(16), 'x'.repeat(16), 'x'.repeat(16)].join(' '))).toBe(74); expect(tall('x'.repeat(40))).toBe(58); expect(tall('가'.repeat(33))).toBe(74);
    expect(badgeHeight({ title: 'Tools', description: ['a', 'b'] }, 'compact')).toBe(18);
  });
  it('writes no NaN for cards that touch', () => { expect(JSON.stringify(shape(rib('a1', 'a3'), box(0, 0, 0), box(300, 0, 0)))).not.toMatch(/NaN|null/); });
});
