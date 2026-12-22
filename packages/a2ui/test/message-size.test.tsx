/* A message is refused for its size before web_core validates it: zod 3 keeps an error for every wrong item, so a
   malformed message of a few hundred kilobytes could take a gigabyte. */
import { act } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { MessageProcessor } from '@a2ui/web_core';
import { satinCatalogV1 } from '../src/satin';
import type { A2uiReport } from '../src';
import { MAX_PARTS, MAX_VALUES, oversize } from '../src/size';
import { components, create, data, mount, type V } from './helpers';

const list = (n: number, x: (i: number) => unknown = () => 1) => Array.from({ length: n }, (_, i) => x(i));
const said = (reports: A2uiReport[]) => reports.map((r) => (r.kind === 'input' ? r.message : r.kind));

const PARTS = 'more than 20,000 values besides the cells of records', VALUES = 'more than 100,000 values';
const fields = (n: number, x: unknown, name = 'k') => Object.fromEntries(list(n, (i) => [`${name}${i}`, x]) as [string, unknown][]);

test.each([1, 'a', null, true, {}, []])('list items and an object\'s fields count one each, up to the lower limit (%j)', (x) => {
  expect(oversize(list(MAX_PARTS - 1, () => x))).toBeUndefined();
  expect(oversize(list(MAX_PARTS, () => x))).toBe(PARTS);
  expect(oversize(fields(MAX_PARTS - 1, x))).toBeUndefined();
  expect(oversize(fields(MAX_PARTS, x))).toBe(PARTS);
  expect(oversize({ a: list(MAX_PARTS / 2, () => x), b: fields(MAX_PARTS / 2, x) })).toBe(PARTS);
});

test('the plain cells of a list\'s records count only towards the higher limit', () => {
  /* 2 for the list and its record */
  for (const x of [1, 'a', null]) {
    expect(oversize([fields(MAX_VALUES - 2, x)])).toBeUndefined();
    expect(oversize([fields(MAX_VALUES - 1, x)])).toBe(VALUES);
  }
  /* a cell no record takes is an error each, so it is no plain cell */
  for (const x of [true, NaN, {}, []]) expect(oversize([fields(MAX_PARTS, x)])).toBe(PARTS);
  expect(oversize([fields(MAX_PARTS, 1, '@')])).toBe(PARTS);
  /* one more value at the lower limit: a cell fits, and one with no name is no cell */
  const full = list(MAX_PARTS - 2);
  expect(oversize([...full, { a: 1 }])).toBeUndefined();
  expect(oversize([...full, { '': 1 }])).toBe(PARTS);
});

test('counts holes, and ends on a deep or a circular message', () => {
  expect(oversize(new Array(4_000_000_000))).toBe(PARTS);
  let deep: unknown = 1; for (let i = 0; i < MAX_PARTS + 1; i++) deep = [deep];
  expect(oversize(deep)).toBe(PARTS);
  const round: unknown[] = []; round.push(round);
  expect(oversize(round)).toBe(PARTS);
});

const refusal = (what: string) => `A message that holds ${what} was refused; the agent should send less in one message.`;
test.each<V>(['1.0', '0.9'])('v%s: an oversized message is refused unread, and the rest of the feed applies', (v) => {
  const reports: A2uiReport[] = [], sent: unknown[] = [];
  const { feed, container } = mount({ onReport: (r) => reports.push(r), onOutbound: (m) => sent.push(m) });
  feed(create(v));
  const read = vi.spyOn(MessageProcessor.prototype, 'processMessages');
  try {
    feed(components(v, [{ id: 'root', component: 'ChoicePicker', value: [], options: list(MAX_PARTS, () => ({})) }]),
      data(v, { rows: list(5000, () => fields(20, 1)) }),
      components(v, [{ id: 'root', component: 'Text', text: 'Still here' }]));
    expect(read).toHaveBeenCalledTimes(1);
  } finally { read.mockRestore(); }
  expect(said(reports)).toEqual([
    refusal(PARTS),
    refusal(VALUES),
  ]);
  expect(sent).toEqual([]);
  expect(container.textContent).toContain('Still here');
});

test('JSONL is held to the same limit, line by line', () => {
  const reports: A2uiReport[] = [];
  const { session, feed } = mount({ onReport: (r) => reports.push(r) });
  feed(create('1.0'));
  const lines = [data('1.0', { big: list(MAX_VALUES) }), components('1.0', [{ id: 'root', component: 'Text', text: 'Next line' }])];
  act(() => session().process(lines.map((l) => JSON.stringify(l)).join('\n')));
  expect(said(reports)).toEqual([refusal(PARTS)]);
  expect(session().surfaces[0].componentsModel.get('root')).toBeDefined();
});

test('a full Table, and a full Log\'s lines, each arrive in one message', () => {
  const reports: A2uiReport[] = [];
  const { feed, container } = mount({ onReport: (r) => reports.push(r), additionalCatalogs: [satinCatalogV1] });
  const surface = (id: string, root: Record<string, unknown>) =>
    ({ version: '1.0', createSurface: { surfaceId: id, catalogId: satinCatalogV1.id, components: [{ id: 'root', ...root }] } });
  const columns = list(18, (c) => ({ key: `c${c}`, label: `C${c}` }));
  const rows = list(5000, (i) => Object.fromEntries(columns.map((c) => [(c as { key: string }).key, i])));
  feed(surface('t', { component: 'Table', caption: 'Orders', rowKey: 'c0', columns, rows }));
  feed(surface('l', { component: 'Log', label: 'Build', log: { '@path': '/log' } }), data('1.0', { log: { lines: list(10_000, (i) => `line ${i}`) } }, 'l'));
  expect(reports).toEqual([]);
  expect(container.querySelector('[role="table"], table, [role="grid"]')?.getAttribute('aria-rowcount')).toBe('5001');
  expect(container.textContent).toContain('line 9999');
});
