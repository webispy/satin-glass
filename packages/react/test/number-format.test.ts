/* NumberField's grammar (#8): what each locale writes, what it reads back, and steps on the grid. */
import { describe, it, expect } from 'vitest';
import { numberSyntax, plain, stepFrom, type NumberFormatOptions } from '../src/number-format';

describe('plain', () => {
  it('writes a number without exponent', () => {
    expect([plain(1e-7), plain(1.5e-7), plain(-2.5e-8), plain(1e21), plain(1234.5), plain(0)]).toEqual(['0.0000001', '0.00000015', '-0.000000025', '1000000000000000000000', '1234.5', '0']);
  });
});

describe('parse: the locale, read back', () => {
  const read = (locale: string, texts: string[], o?: Parameters<typeof numberSyntax>[1], unit?: string) => texts.map((t) => numberSyntax(locale, o, unit).parse(t));
  it('en-US and ko-KR: comma groups, point decimals', () => {
    for (const l of ['en-US', 'ko-KR']) {
      expect(read(l, ['1,234.5', '1234.5', '-5', '−5', '+5', '1.', '.5', '', '  ', '1,234,567'])).toEqual([1234.5, 1234.5, -5, -5, 5, 1, 0.5, null, null, 1234567]);
      expect(read(l, ['1 2', '1..2', '12a', '1,23', '12,34', '1234,567', '-', ',5', '1,234.5.6'])).toEqual(Array(9).fill(undefined));
    }
  });
  it('ko-KR: full-width digits', () => {
    expect(read('ko-KR', ['１２３', '１，２３４'.replace('，', ',')])).toEqual([123, 1234]);
  });
  it('de-DE: the group sign is never a decimal sign', () => {
    expect(read('de-DE', ['1.234,5', '1234,5', '1.234', '-1.234.567,25'])).toEqual([1234.5, 1234.5, 1234, -1234567.25]);
    expect(read('de-DE', ['1.2', '1,234.5', '12.34'])).toEqual([undefined, undefined, undefined]);
  });
  it('fr-FR: spaces group (any space), a point decimal is taken too', () => {
    expect(read('fr-FR', ['1 234,5', '1 234,5', '1 234,5', '1234,5', '1234.5'])).toEqual([1234.5, 1234.5, 1234.5, 1234.5, 1234.5]);
    expect(read('fr-FR', ['12 34', '1 2'])).toEqual([undefined, undefined]);
  });
  it('ar-EG: Arabic-Indic digits and signs, bidi marks ignored', () => {
    expect(read('ar-EG', ['١٬٢٣٤٫٥', '؜-‏١٢', '1234.5'])).toEqual([1234.5, -12, 1234.5]);
  });
  it('hi-IN: lakh grouping, and Devanagari digits', () => {
    expect(read('hi-IN', ['12,34,567.89', '1,234', '1,23,456'])).toEqual([1234567.89, 1234, 123456]);
    expect(read('hi-IN', ['123,456', '1,234,567'])).toEqual([undefined, undefined]);
    expect(read('hi-IN-u-nu-deva', ['१२,३४,५६७.८९'])).toEqual([1234567.89]);
  });
  it('affixes on their own side, one sign on the minus side', () => {
    expect(read('en-US', ['5$', '5-', '%15', '++5', '-+5'], { style: 'currency', currency: 'USD' })).toEqual(Array(5).fill(undefined));
    expect(read('en-US', ['%15', '15%%'], { style: 'percent' })).toEqual([undefined, undefined]);
    expect(read('en-US', ['5-'])).toEqual([undefined]);
    expect(read('en-US', ['+5', '++5'], { signDisplay: 'always' })).toEqual([5, undefined]);
    /* a plus only before the number, even where the minus goes after it */
    expect(read('fy', ['5+', '+5'], { style: 'currency', currency: 'USD' })).toEqual([undefined, 5]);
    expect(read('de-DE', ['€5'], { style: 'currency', currency: 'EUR' })).toEqual([undefined]);
  });
  it('digits outside the BMP (mathbold) by code point', () => {
    const s = numberSyntax('en-US-u-nu-mathbold');
    expect([s.parse('𝟓'), s.parse('𝟏𝟐.𝟓'), s.edit(12.5), s.parse(s.display(1234)), s.parse('𝟏,𝟐𝟑𝟒𝟓𝟔𝟕')]).toEqual([5, 12.5, '𝟏𝟐.𝟓', 1234, undefined]);
  });
  it('a locale that writes the minus after the number reads it there, and a leading one too', () => {
    const s = numberSyntax('fy', { style: 'currency', currency: 'USD' });
    expect(s.display(-5)).toMatch(/-$/);
    expect([s.parse(s.display(-5)), s.parse(s.edit(-5)), s.parse('-5')]).toEqual([-5, -5, -5]);
  });
  it('percent: the value is the fraction, exactly', () => {
    expect(read('en-US', ['15', '15%', '7', '0.5%', '-3 %'], { style: 'percent' })).toEqual([0.15, 0.15, 0.07, 0.005, -0.03]);
    expect(read('en-US', ['1%2', '%%5'], { style: 'percent' })).toEqual([undefined, undefined]);
  });
  it('currency and units: the affixes where the locale puts them', () => {
    expect(read('en-US', ['$1,234.50', '-$5', '1234.5', '$-5'], { style: 'currency', currency: 'USD' })).toEqual([1234.5, -5, 1234.5, -5]);
    expect(read('de-DE', ['1.234,50 €', '-5 €', '5€'], { style: 'currency', currency: 'EUR' })).toEqual([1234.5, -5, 5]);
    expect(read('en-US', ['1€2', '1$2'], { style: 'currency', currency: 'EUR' })).toEqual([undefined, undefined]);
    expect(read('en-US', ['12 kg', '12kg', '12'], { style: 'unit', unit: 'kilogram' })).toEqual([12, 12, 12]);
    expect(read('ko-KR', ['12명', '12 명', '12'], undefined, '명')).toEqual([12, 12, 12]);
    expect(read('ko-KR', ['명12명'], undefined, '명')).toEqual([undefined]);
  });
});

describe('display and edit', () => {
  it('shows the locale, edits the plain number at its own precision', () => {
    const en = numberSyntax('en-US'), de = numberSyntax('de-DE'), ar = numberSyntax('ar-EG');
    expect([en.display(1234.5), de.display(1234.5), en.edit(1234.5), de.edit(1234.5), ar.edit(12.5)]).toEqual(['1,234.5', '1.234,5', '1234.5', '1234,5', '١٢٫٥']);
    expect([en.display(0.0001), en.display(1.23456), en.edit(1.23456)]).toEqual(['0.0001', '1.23456', '1.23456']);
    const cur = numberSyntax('en-US', { style: 'currency', currency: 'USD' });
    expect([cur.display(1.23456), cur.edit(1.23456)]).toEqual(['$1.23', '1.23456']);
    const pct = numberSyntax('en-US', { style: 'percent' });
    expect([pct.display(0.15), pct.edit(0.15), pct.display(0.155), pct.edit(0.07)]).toEqual(['15%', '15', '15.5%', '7']);
  });
  it('round-trips: what is shown and what is edited read back as the value', () => {
    const cases: [string, Parameters<typeof numberSyntax>[1]][] = [['en-US', undefined], ['de-DE', undefined], ['fr-FR', undefined], ['ar-EG', undefined], ['hi-IN', undefined], ['ko-KR', { style: 'percent' }], ['de-DE', { style: 'currency', currency: 'EUR' }], ['en-US', { style: 'unit', unit: 'kilometer-per-hour' }]];
    for (const [l, o] of cases) {
      const s = numberSyntax(l, o);
      for (const v of [0, 1234567.25, -12.5, 0.07]) {
        expect(s.parse(s.edit(v)), `${l} edit ${v}`).toBe(v);
        if (o?.style !== 'currency') expect(s.parse(s.display(v)), `${l} display ${v}`).toBe(v);
      }
    }
  });
});

describe('round: the number the shown text stands for', () => {
  it('takes the fraction digits the format shows, a currency its own, and leaves the rest alone', () => {
    const cases: [NumberFormatOptions | undefined, number, number][] = [
      [{ style: 'currency', currency: 'USD' }, 1.239, 1.24],
      [{ style: 'currency', currency: 'KRW' }, 1234.5, 1235],
      [{ style: 'currency', currency: 'USD', maximumFractionDigits: 4 }, 1.23456, 1.2346],
      [{ maximumFractionDigits: 0 }, -2.5, -3],
      [{ maximumFractionDigits: 0 }, -0.4, 0],
      [{ minimumFractionDigits: 2 }, 1.23456, 1.235],
      [{ style: 'percent', maximumFractionDigits: 1 }, 0.12345, 0.123],
      [{ style: 'percent', maximumFractionDigits: 0 }, 0.075, 0.08],
      [undefined, 1.23456789, 1.23456789],
      [{ useGrouping: false }, 1.23456789, 1.23456789],
      [{ style: 'percent' }, 0.12345, 0.12345],
      [{ style: 'unit', unit: 'kilogram' }, 1.23456, 1.23456],
    ];
    for (const [o, v, want] of cases) expect(numberSyntax('en-US', o).round(v), JSON.stringify([o, v])).toBe(want);
  });
  it('is what the shown text reads back as, in any locale', () => {
    const usd: NumberFormatOptions = { style: 'currency', currency: 'USD' };
    for (const l of ['en-US', 'ko-KR', 'de-DE', 'ar-EG', 'hi-IN']) for (const o of [usd, { maximumFractionDigits: 2 }, { style: 'percent', maximumFractionDigits: 1 }] as NumberFormatOptions[]) {
      const s = numberSyntax(l, o);
      for (const v of [1.005, 1.015, 2.675, -1.239, 1234567.895, 0.0005, 0.07]) expect(s.parse(s.display(v)), `${l} ${JSON.stringify(o)} ${v}`).toBe(s.round(v));
    }
  });
});

describe('stepFrom: the grid, exactly', () => {
  it('moves on the grid origin + k·step, off-grid values to the next point that way', () => {
    expect([stepFrom(0.1, 1, 0.1, 0), stepFrom(0.2, 1, 0.1, 0), stepFrom(0.3, -1, 0.1, 0)]).toEqual([0.2, 0.3, 0.2]);
    expect([stepFrom(0.12, 1, 0.1, 0.05), stepFrom(0.12, -1, 0.1, 0.05), stepFrom(0.15, 1, 0.1, 0.05)]).toEqual([0.15, 0.05, 0.25]);
    expect([stepFrom(7, 1, 5, 0), stepFrom(7, -1, 5, 0), stepFrom(5, 1, 5, 0, 10)]).toEqual([10, 5, 55]);
    expect([stepFrom(-1, 1, 0.25, 0), stepFrom(1e-7, 1, 1e-7, 0)]).toEqual([-0.75, 2e-7]);
    expect([stepFrom(0, 1, 1e-21, 0), stepFrom(0.5e-21, 1, 1e-21, 0), stepFrom(1e16, 1, 2, 0), stepFrom(10000000000000012, 1, 2, 0)]).toEqual([1e-21, 1e-21, 10000000000000002, 10000000000000014]);
    expect([stepFrom(-7, -1, 5, 0), stepFrom(-7, 1, 5, 0)]).toEqual([-10, -5]);
  });
});
