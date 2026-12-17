/* The review of #600: each case here failed before its fix. */
import { act, screen } from '@testing-library/react';
import type { A2uiReport } from '../src';
import { components, create, mount } from './helpers';

/* #606: an envelope the feed cannot even describe is reported and skipped; the ones after it still apply */
describe('a feed with an envelope that throws when it is read', () => {
  const text = (t: string) => components('1.0', [{ id: 'root', component: 'Text', text: t }]);
  const inputs = (reports: A2uiReport[]) => reports.filter((r) => r.kind === 'input').map((r) => (r as { message: string }).message);
  it('goes on after a JSONL line whose version cannot be converted to a string', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    const lines = [JSON.stringify(create('1.0')), '{"version":{"toString":null}}', '{"version":{"toString":null,"valueOf":null},"createSurface":{}}', JSON.stringify(text('After it'))].join('\n');
    expect(() => act(() => session().process(lines))).not.toThrow();
    expect(screen.getByText('After it')).toBeTruthy();
    expect(inputs(reports)).toHaveLength(2);
    expect(inputs(reports)[0]).toMatch(/protocol version .*object.* was refused/);
  });
  it.each([
    ['a number', 1, /version 1 \(a number, not text\)/],
    ['null', null, /version null \(not text\)/],
    ['an array', ['1.0'], /version that is an array, not text,/],
    ['a function that cannot be converted', Object.assign(() => {}, { toString: null }), /version that is a function, not text,/],
    ['a symbol', Symbol('v'), /version that is a symbol, not text,/],
  ])('says what a version that is %s is, without converting it', (_, version, said) => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    expect(() => act(() => session().process([{ version, createSurface: {} }, create('1.0'), text('Still fed')]))).not.toThrow();
    expect(screen.getByText('Still fed')).toBeTruthy();
    expect(inputs(reports)).toHaveLength(1);
    expect(inputs(reports)[0]).toMatch(said);
  });
  it('keeps saying a text version and a missing one as before', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    act(() => session().process([{ version: '0.7', createSurface: {} }, { createSurface: {} }]));
    expect(inputs(reports)).toEqual([
      'A message of protocol version 0.7 was refused: this session accepts 1.0, v0.9, v0.9.1, 0.9, 0.9.1.',
      'A message of protocol version 0.8 (no version) was refused: this session accepts 1.0, v0.9, v0.9.1, 0.9, 0.9.1.',
    ]);
  });
  it('reports an envelope that throws as it is read, and applies the next', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    const trap = new Proxy({}, { ownKeys() { throw new Error('no keys'); }, get() { throw new Error('no value'); } });
    expect(() => act(() => session().process([create('1.0'), trap, text('Past the trap')]))).not.toThrow();
    expect(screen.getByText('Past the trap')).toBeTruthy();
    expect(inputs(reports)).toHaveLength(1);
    expect(inputs(reports)[0]).toBe('A message that could not be read (no value) was refused.');
  });
  it('reports a place in the feed that throws when it is read, and applies the next', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    const feed: unknown[] = [create('1.0'), {}, text('Past the gap')];
    Object.defineProperty(feed, 1, { get() { throw new Error('unreadable'); } });
    expect(() => act(() => session().process(feed))).not.toThrow();
    expect(screen.getByText('Past the gap')).toBeTruthy();
    expect(inputs(reports)).toEqual(['A message that could not be read (unreadable) was refused.']);
  });
  it('refuses a feed it cannot read at all', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    const gone = Proxy.revocable([], {}); gone.revoke();
    expect(() => act(() => session().process(gone.proxy))).not.toThrow();
    expect(inputs(reports)).toHaveLength(1);
    expect(inputs(reports)[0]).toMatch(/^Input that could not be read \(.*\) was refused\.$/);
  });
  it.each([['no number', Symbol('n')], ['endless', Infinity], ['a fraction', 1.5]])('refuses a feed whose length is %s', (_, length) => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    const feed = new Proxy([create('1.0')], { get: (target, key, self) => (key === 'length' ? length : Reflect.get(target, key, self)) });
    expect(() => act(() => session().process(feed))).not.toThrow();
    expect(inputs(reports)).toEqual(['Input that could not be read (its length is not a count) was refused.']);
  });
  it('reports an envelope the processor throws on, and applies the next', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    act(() => session().process(create('1.0')));
    const proc = session().processor, real = proc.processMessages.bind(proc);
    /* an error whose message cannot be read either: the report still says something */
    const spy = vi.spyOn(proc, 'processMessages').mockImplementationOnce(() => { throw Object.defineProperty(new Error(), 'message', { get() { throw new Error('no message'); } }); }).mockImplementation(real);
    expect(() => act(() => session().process([text('Thrown on'), text('After the throw')]))).not.toThrow();
    spy.mockRestore();
    expect(inputs(reports)).toEqual(['A message could not be processed (an error with no message).']);
    expect(screen.getByText('After the throw')).toBeTruthy();
    expect(screen.queryByText('Thrown on')).toBeNull();
  });
});
