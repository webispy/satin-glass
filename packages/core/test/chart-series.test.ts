/* The six chart series colours can be told apart, by everyone, in every theme (#791, R-494). The tokens build checks the
   same; here also that the check sees what it is for. */
import { describe, it, expect } from 'vitest';
import { contrast, themes, type ThemeName } from '../../tokens/src/index';
import { APART, distance, tooClose } from '../../tokens/scripts/vision';

const series = (t: ThemeName) => ([1, 2, 3, 4, 5, 6] as const).map((i) => themes[t][`chart-${i}`]);

describe('chart series colours', () => {
  for (const t of Object.keys(themes) as ThemeName[]) {
    it(`${t}: every pair is apart with full colour vision and the three deficiencies`, () => { expect(tooClose(series(t))).toEqual([]); });
    it(`${t}: each is clear of the card`, () => { for (const c of series(t)) expect(contrast(c, themes[t].surface)).toBeGreaterThanOrEqual(t.endsWith('hc') ? 4.5 : 3); });
  }
  it('simulates each deficiency, and holds each to its own least distance', () => {
    /* worked out apart from this code, from the published matrices; red and green leave the sRGB range in all three, so
       they show the clamping too */
    const from = (v: Parameters<typeof distance>[2]) => +distance('#ff0000', '#00ff00', v).toFixed(2);
    expect({ normal: from('normal'), protan: from('protan'), deutan: from('deutan'), tritan: from('tritan') }).toEqual({ normal: 51.98, protan: 44.09, deutan: 22.22, tritan: 47.3 });
    expect(APART).toEqual({ normal: 15, protan: 8, deutan: 8, tritan: 6 });
  });
  it('finds a pair that merges, and a colour it cannot read', () => {
    /* iris and orchid as dark had them: clearly two colours, and one to a deutan reader */
    expect(distance('#91a3ff', '#da81f5', 'normal')).toBeGreaterThan(10);
    expect(tooClose(['#91a3ff', '#da81f5']).join()).toContain('1–2 deutan 2.46 (<8)');
    /* and the earlier high-contrast coral and jade, just under: 7.95, not written as 8.0 */
    expect(tooClose(['#ffb294', '#b4eecb'])).toEqual(['1–2 deutan 7.95 (<8)']);
    expect(tooClose(['#91a3ff', 'rgba(0, 0, 0, 0.5)'])).toHaveLength(4);
    expect(tooClose(['#000000', '#ffffff'])).toEqual([]);
  });
});
