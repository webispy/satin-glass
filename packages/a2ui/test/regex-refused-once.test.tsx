/* R-200: the regex function reports a pattern it will not run once, not on every evaluation */
import { fireEvent, screen } from '@testing-library/react';
import { catalogFunctions } from '../src/functions';
import { safePattern } from '../src/patterns';
import type { A2uiReport } from '../src';
import { call, checks, components, create, data, mount, path, type V } from './helpers';

const BAD = '^(a+)+$';
describe('the patterns kept', () => {
  const run = () => {
    const told: string[] = [];
    const regex = catalogFunctions('0.9', { locale: () => 'en', allowUrl: () => () => true, refused: (p) => told.push(p) }).find((f) => f.name === 'regex')!;
    return { told, judge: (pattern: string) => regex.execute({ value: 'a', pattern }, undefined as never) };
  };
  const bad = (i: number) => `^(a${i}+)+$`;
  it('one past the limit lets go of the one unused longest only', () => {
    const { told, judge } = run();
    for (let i = 0; i < 256; i++) judge(bad(i));
    judge(bad(0));      /* used again: no longer the one unused longest */
    judge(bad(256));
    for (const i of [255, 256, 0]) judge(bad(i));
    expect(told).toHaveLength(257);
    judge(bad(1));      /* the one let go */
    expect(told).toHaveLength(258);
  });
  it('a report that runs the check again, or throws, is still made once', () => {
    let told = 0;
    const regex = catalogFunctions('0.9', { locale: () => 'en', allowUrl: () => () => true, refused: () => { told++; judge(); throw new Error('report failed'); } }).find((f) => f.name === 'regex')!;
    const judge = () => regex.execute({ value: 'a', pattern: BAD }, undefined as never);
    try { judge(); } catch { /* the app's own */ }
    judge();
    expect(told).toBe(1);
  });
  it('a pattern too long to run is reported once too', () => {
    const { told, judge } = run();
    const long = 'a'.repeat(5000);
    judge(long); judge(long); judge(`${long}b`);
    expect(told).toEqual([long, `${long}b`]);
  });
});

describe.each<V>(['1.0', '0.9'])('a regex check in v%s', (v) => {
  it('with a pattern it will not run is reported once, however often the check runs', () => {
    expect(safePattern(BAD)).toBeNull();
    const reports: A2uiReport[] = [];
    const { feed } = mount({ onReport: (r) => reports.push(r) });
    feed(create(v), data(v, { code: '' }), components(v, [{ id: 'root', component: 'TextField', label: 'Code', value: path(v, '/code'),
      ...checks(v, [{ condition: call(v, 'regex', { value: path(v, '/code'), pattern: BAD }), message: 'Letters a only' }]) }]));
    const field = screen.getByRole('textbox', { name: 'Code' });
    for (const text of ['a', 'aa', 'aaa', 'b']) fireEvent.change(field, { target: { value: text } });
    const refused = reports.filter((r) => r.kind === 'diagnostic' && r.code === 'refused-pattern');
    expect(refused).toHaveLength(1);
    expect((refused[0] as { message: string }).message).toContain(BAD);
  });
});
