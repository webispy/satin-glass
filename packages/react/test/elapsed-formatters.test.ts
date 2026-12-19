/* formatDuration and formatSpan share their Intl formatters (R-193): SpanChart writes spans for every item and part,
   on each tick of a running one, and a formatter is costly to build. The words are as before. */
import { describe, it, expect, vi } from 'vitest';
import { formatDuration, formatSpan } from '../src/elapsed';
import { nf } from '../src/chart-format';

describe('elapsed: formatters', () => {
  it('build each formatter once for its locale and options', () => {
    const NF = Intl.NumberFormat;
    const built = vi.fn();
    const Spy = function (this: unknown, ...a: ConstructorParameters<typeof Intl.NumberFormat>) { built(...a); return new NF(...a); } as unknown as typeof Intl.NumberFormat;
    Intl.NumberFormat = Spy;
    try {
      for (let i = 0; i < 50; i++) { formatDuration(3725 + i, 'en-GB'); formatSpan(450 + i, 'en-GB'); formatSpan(4500 + i, 'en-GB'); }
      /* hour, minute and second; millisecond; second to one decimal */
      expect(built.mock.calls.length).toBeLessThanOrEqual(5);
    } finally { Intl.NumberFormat = NF; }
  });
  it('are kept to a number: locale tags from requests do not fill a server', () => {
    const first = nf('en-x-r0', { maximumFractionDigits: 3 });
    expect(nf('en-x-r0', { maximumFractionDigits: 3 })).toBe(first);
    for (let i = 1; i <= 256; i++) nf(`en-x-r${i}`, { maximumFractionDigits: 3 });
    expect(nf('en-x-r0', { maximumFractionDigits: 3 })).not.toBe(first);
  });
  it('write the same words in both languages', () => {
    expect(formatDuration(3725, 'en-US')).toBe('1 hour 2 minutes 5 seconds');
    expect(formatSpan(450, 'en-US')).toBe('450 ms');
    expect(formatSpan(4567, 'en-US')).toBe('4.5 sec');
    expect(formatDuration(65, 'ko-KR', 'short')).toBe('1분 5초');
  });
});
