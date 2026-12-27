/* What an agent's message may not do, however it is built: stop the page (a surface of too many components, a table of
   too many cells, a name compared for minutes), take the page's tree down, or send two actions for one press. */
import { act, fireEvent } from '@testing-library/react';
import { MessageProcessor, NodeResolver } from '@a2ui/web_core';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { satinCatalogs, type A2uiReport } from '../src';
import { satinCatalogV1 } from '../src/satin';
import { holdsWords } from '../src/components/shared';
import { a11y, call, checks, components, create, data, mount, path, type V } from './helpers';

const VERSIONS: V[] = ['1.0', '0.9'];
const list = <T,>(n: number, x: (i: number) => T) => Array.from({ length: n }, (_, i) => x(i));
const start = (v: V, options = {}) => {
  const reports: A2uiReport[] = [], sent: unknown[] = [];
  const m = mount({ onReport: (r) => reports.push(r), onOutbound: (x) => sent.push(x), ...options });
  m.feed(create(v));
  return { ...m, reports, sent, said: () => reports.flatMap((r) => (r.kind === 'input' || r.kind === 'diagnostic' ? [r.message] : [])) };
};
const text = (id: string, t: unknown = id) => ({ id, component: 'Text', text: t });
/* `levels` Columns, each naming the next one twice, over a Text: 2^(levels + 1) - 1 components */
const doubling = (levels: number) => [...list(levels, (i) => ({ id: i ? `c${i}` : 'root', component: 'Column', children: Array(2).fill(i + 1 < levels ? `c${i + 1}` : 'leaf') })), text('leaf')];

const REMOVED = (id = 's') => `The surface '${id}' was removed: it would draw too much. A component or a list item counts 10, a Table's cell or a character of a text 1, each repeat again, up to 500,000.`;
/* the errors web_core's work ends with, and React's own word on them */
let quiet: ReturnType<typeof vi.spyOn>;
beforeEach(() => { quiet = vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => quiet.mockRestore());
const List = (id: string, componentId: string, p: string) => ({ id, component: 'List', children: { componentId, path: p } });
/* the session removes a surface once web_core is out of the work it was removed in */
const settle = () => act(async () => { await Promise.resolve(); });
const builds = () => vi.spyOn(NodeResolver.prototype as unknown as { registerNode: () => unknown }, 'registerNode');

test.each(VERSIONS)('v%s: a child repeated level after level: the building stops at the limit, the surface goes, and the feed goes on', async (v) => {
  const { feed, container, said, session } = start(v);
  feed(create(v, 'other'), components(v, [text('root', 'Beside it')], 'other'));
  feed(components(v, doubling(6)));
  expect(container.textContent!.match(/leaf/g)).toHaveLength(64);
  const built = builds();
  try {
    feed(components(v, doubling(20)));
    expect(built.mock.calls.length).toBeLessThan(101_000);   /* it would be 2,097,151 */
  } finally { built.mockRestore(); }
  await settle();
  expect(said()).toContain(REMOVED());
  expect(said().filter((m) => m === REMOVED())).toHaveLength(1);
  expect(session().surfaces.map((s) => s.id)).toEqual(['other']);
  expect(container.textContent).toContain('Beside it');
  /* the agent may start the surface again */
  feed(create(v), components(v, [text('root', 'Again')]));
  expect(container.textContent).toContain('Again');
}, 60_000);

test.each(VERSIONS)('v%s: so does a tree that is large only on the way to a small one', async (v) => {
  const { feed, said } = start(v);
  feed(components(v, [{ id: 'root', component: 'Column', children: Array(1000).fill('x') }, text('t')]));
  feed(components(v, [{ id: 'x', component: 'Column', children: Array(1000).fill('t') }, { id: 'root', component: 'Column', children: ['t'] }]));
  await settle();
  /* web_core may put the message together before it builds; either way it ends within the limit */
  expect(said().filter((m) => m !== REMOVED() && !m.includes('could not be processed'))).toEqual([]);
}, 60_000);

test.each(VERSIONS)('v%s: a template counts by the items its data has', async (v) => {
  const { feed, container, said, session } = start(v);
  feed(data(v, { a: [1, 2], b: [1, 2, 3] }));
  feed(components(v, [List('root', 'inner', '/a'), List('inner', 'item', '/b'), text('item', 'item')]));
  expect(container.textContent!.match(/item/g)).toHaveLength(6);
  /* an item far past the end leaves holes, which draw nothing and count for nothing */
  feed(data(v, list(8, () => 1), 's', '/a'), data(v, 1, 's', '/b/9999'));
  expect(container.textContent!.match(/item/g)).toHaveLength(32);
  expect(said()).toEqual([]);
  feed(data(v, list(300, () => 1), 's', '/b'), data(v, list(300, () => 1), 's', '/a'));
  await settle();
  expect(said()).toContain(REMOVED());
  expect(session().surfaces).toEqual([]);
}, 60_000);

test.each(VERSIONS)('v%s: a user\'s choice that a template reads is held to it too', async (v) => {
  const { feed, container, said, session } = start(v);
  feed(data(v, { picked: [] }), components(v, [
    { id: 'root', component: 'Column', children: ['pick', 'many'] },
    { id: 'pick', component: 'ChoicePicker', variant: 'multipleSelection', label: 'Pick', options: [{ label: 'One', value: 'a' }], value: path(v, '/picked') },
    List('many', 'c1', '/picked'), ...doubling(20).slice(1)]));
  expect(said()).toEqual([]);
  const box = [...container.querySelectorAll('button, [role="option"], [role="checkbox"]')].find((e) => e.textContent?.includes('One'))!;
  /* no error is left for the window to report */
  const caught = vi.fn((e: ErrorEvent) => e.preventDefault());
  window.addEventListener('error', caught);
  try { fireEvent.click(box); } finally { window.removeEventListener('error', caught); }
  await settle();
  expect(caught).not.toHaveBeenCalled();
  expect(said()).toContain(REMOVED());
  expect(session().surfaces).toEqual([]);
}, 60_000);

test('v1.0: a surface created whole is held to it, drawn at once or later', async () => {
  const { feed, said, session } = start('1.0');
  feed(create('1.0', 'x', { components: doubling(20) }));
  await settle();
  expect(said()).toEqual([REMOVED('x')]);
  expect(session().surfaces.map((s) => s.id)).toEqual(['s']);
}, 60_000);

test('another processor\'s surface is built as web_core builds it', () => {
  start('1.0');   /* the limit is in place */
  const proc = new MessageProcessor(satinCatalogs({ versions: ['1.0'] }));
  const n = 54_000;
  proc.processMessages([create('1.0', 'app', { components: [{ id: 'root', component: 'Column', children: Array(6).fill('c') }, { id: 'c', component: 'Column', children: Array(n / 6).fill('t') }, text('t')] })] as never);
  const resolver = new NodeResolver(proc.model.getSurface('app') as never);
  expect(resolver.activeNodeCount).toBe(n + 7);
  resolver.dispose();
}, 60_000);

test('v1.0: a value web_core throws on takes down its own surface, not the page', async () => {
  const { feed, container, said, session } = start('1.0');
  feed(components('1.0', [text('root', 'Beside it')]));
  feed(create('1.0', 'bad', { dataModel: { result: { valid: false, message: { toString: null, valueOf: null } } }, components: [{ id: 'root', component: 'TextField', label: 'A', value: '', '@checks': [{ condition: { '@path': '/result' } }] }] }));
  await settle();
  expect(container.textContent).toContain('Beside it');
  expect(session().surfaces.map((s) => s.id)).toEqual(['s']);
  expect(said()).toEqual(["The surface 'bad' was removed: it could not be drawn (Cannot convert object to primitive value)."]);
});

const HOSTILE = { toString: null, valueOf: null };
test.each(VERSIONS)('v%s: an object bound to any text is left out and reported once, and the surface stays', (v) => {
  const { feed, container, said } = start(v);
  const at = path(v, '/x');
  const all = [
    text('t', at), { id: 'f', component: 'TextField', label: at, value: at }, { id: 'c', component: 'CheckBox', label: at, value: true },
    { id: 's', component: 'Slider', label: at, min: 0, max: 10, value: at }, { id: 'p', component: 'ChoicePicker', label: at, options: [{ label: at, value: 'a' }], value: at },
    { id: 'd', component: 'DateTimeInput', label: at, value: at, enableDate: true, enableTime: true }, { id: 'i', component: 'Image', url: at }, { id: 'a', component: 'AudioPlayer', url: at, description: at },
    { id: 'b', component: 'Tabs', tabs: [{ title: at, child: 'u' }] }, text('u'),
  ];
  feed(data(v, { x: 'fine' }));
  feed(components(v, [{ id: 'root', component: 'Column', children: [...all.map((c) => c.id), 'last'] }, ...all, text('last', 'Still here')]));
  const before = said().length;
  feed(data(v, HOSTILE, 's', '/x'));
  expect(container.textContent).toContain('Still here');
  expect(container.textContent).not.toContain('object');
  const wrong = said().slice(before);
  for (const id of ['t', 'f', 'c', 's', 'p', 'd', 'b']) expect(wrong.filter((m) => m.includes(`'${id}'`)).length, id).toBeGreaterThan(0);
  expect([...new Set(wrong)]).toEqual(wrong);
  feed(data(v, 'back', 's', '/x'));
  expect(container.textContent).toContain('back');
});

test.each(VERSIONS)('v%s: a list of texts bound to a text is still shown', (v) => {
  const { feed, container, said } = start(v);
  feed(data(v, { x: ['red', 'blue'] }), components(v, [text('root', path(v, '/x'))]));
  expect(container.textContent).toContain('red,blue');
  expect(said()).toEqual([]);
});

/* 1,024 of one component, in a few hundred values */
const thousand = (leaf: Record<string, unknown>) => [...doubling(10).slice(0, -1), { ...leaf, id: 'leaf' }];
test.each([
  ['a long Text', { component: 'Text', text: '- x\n'.repeat(2000) }],
  ['a Text of many marks', { component: 'Text', text: '`x` '.repeat(200) }],
  ['a Text of bare carriage returns', { component: 'Text', text: '- x\r'.repeat(200) }],
  ['a Text bound to a list with a long one', { component: 'Text', text: path('1.0', '/listed') }],
  ['a Text bound to a wide record', { component: 'Text', text: path('1.0', '/wide') }],
  ['a Text bound to a long one', { component: 'Text', text: path('1.0', '/long') }],
  ['a ChoicePicker of many options', { component: 'ChoicePicker', value: [], options: list(1000, (i) => ({ label: `o${i}`, value: `${i}` })) }],
  ['a Table of many columns and no rows yet', { component: 'Table', catalogId: satinCatalogV1.id, caption: 'T', rowKey: 'c0', columns: list(1000, (i) => ({ key: `c${i}`, label: 'C' })), rows: path('1.0', '/none') }],
])('v1.0: what each repeat draws counts too: %s', async (_, leaf) => {
  const { feed, said, session } = start('1.0', { additionalCatalogs: [satinCatalogV1] });
  feed(data('1.0', { listed: ['- x\n'.repeat(250)], long: 'x\n'.repeat(1000), wide: Object.fromEntries(list(1000, (i) => [`k${i}`, ''])) }), components('1.0', thousand(leaf)));
  await settle();
  expect(said()).toContain(REMOVED());
  expect(session().surfaces).toEqual([]);
}, 60_000);

test('v1.0: a Table counts a cell for every column of every row, sent or not', async () => {
  const { feed, container, said } = start('1.0', { additionalCatalogs: [satinCatalogV1] });
  const table = (cols: number) => components('1.0', [{ id: 'root', component: 'Table', catalogId: satinCatalogV1.id, caption: 'Orders', rowKey: 'id', columns: list(cols, (i) => ({ key: i ? `c${i}` : 'id', label: `C${i}` })), rows: path('1.0', '/rows') }]);
  feed(data('1.0', { rows: list(5000, (i) => ({ id: `r${i}` })) }), table(60));
  await settle();
  expect(said()).toEqual([]);
  expect(container.querySelector('[aria-rowcount="5001"]')).not.toBeNull();
  /* rows past the ones it draws are not cells */
  feed(data('1.0', { rows: list(9000, (i) => ({ id: `r${i}` })) }), table(99));
  await settle();
  expect(said()).toEqual(['A table of 9000 rows: only its first 5000 are drawn.']);
  feed(table(4000));
  await settle();
  expect(said()).toContain(REMOVED());
}, 60_000);

test('v1.0: what goes gives its room back, so a surface may change for as long as it stays within the limit', async () => {
  const { feed, said, session } = start('1.0');
  /* components not sent yet: each has its place and draws nothing */
  feed(data('1.0', { a: list(2000, () => 1) }), components('1.0', [List('root', 't0', '/a')]));
  for (let i = 1; i < 30; i++) feed(components('1.0', [List('root', `t${i % 2}`, '/a')]));
  await settle();
  expect(said()).toEqual([]);
  expect(session().surfaces).toHaveLength(1);
}, 60_000);

test('v1.0: a surface created again from the report of its removal is drawn', async () => {
  const box: { feed?: (m: unknown) => void } = {};
  const bad = { dataModel: { result: { valid: false, message: { toString: null, valueOf: null } } }, components: [{ id: 'root', component: 'TextField', label: 'A', value: '', '@checks': [{ condition: { '@path': '/result' } }] }] };
  const m = mount({ onReport: (r) => { if (r.kind === 'diagnostic' && r.code === 'surface-removed') box.feed!(create('1.0', 's', { components: [text('root', 'Drawn again')] })); } });
  box.feed = (x) => m.session().process(x);
  m.feed(create('1.0', 's', bad));
  await settle();
  expect(m.container.textContent).toContain('Drawn again');
});

test.each(VERSIONS)('v%s: a press on a button inside a button sends its action alone', (v) => {
  const { feed, container, sent } = start(v);
    const action = (name: string) => ({ event: { name, context: {} } });
    feed(components(v, [{ id: 'root', component: 'Button', child: 'in', action: action('outer') }, { id: 'in', component: 'Button', child: 'label', action: action('inner') }, text('label', 'Pay')]));
    const [outer, inner] = container.querySelectorAll('button');
    fireEvent.click(inner);
    expect(sent.map((m) => (m as { action: { name: string } }).action.name)).toEqual(['inner']);
    fireEvent.click(outer);
    expect(sent.map((m) => (m as { action: { name: string } }).action.name)).toEqual(['inner', 'outer']);
    /* blocked by its checks, the outer one says nothing of a press on the inner one either */
    feed(components(v, [{ id: 'root', component: 'Button', child: 'in', action: action('outer'), ...checks(v, [{ condition: call(v, 'required', { value: path(v, '/none') }), message: 'Not yet' }]) }]));
    fireEvent.click(container.querySelectorAll('button')[1]);
    expect(sent).toHaveLength(3);
    expect(container.querySelector('[aria-live]')?.textContent).toBe('');
});

test('whole words are found in a name in time that grows with its length', () => {
  const t = performance.now();
  expect(holdsWords('a '.repeat(100_000), `${'a '.repeat(50_000)}b`)).toBe(false);
  expect(performance.now() - t).toBeLessThan(2000);   /* it took minutes */
  /* a partial match that starts inside the one before it */
  expect(holdsWords('a b a b a c', 'a b a c')).toBe(true);
  expect(holdsWords('a a a b', 'a a b')).toBe(true);
  expect(holdsWords('a b a b', 'a b c')).toBe(false);
  expect(holdsWords('3페이지', '3')).toBe(false);
  expect(holdsWords('Go to 3 now', '3')).toBe(true);
  expect(holdsWords('x', 'x y')).toBe(false);
});

test('v1.0: an agent\'s label still names a field by its words', () => {
  const { feed, container } = start('1.0');
  feed(components('1.0', [{ id: 'root', component: 'TextField', label: 'Email', value: '', ...a11y('1.0', 'Work Email address') }]));
  expect(container.querySelector('input')!.getAttribute('aria-label')).toBe('Work Email address');
});
