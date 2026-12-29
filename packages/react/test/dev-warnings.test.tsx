/* #825 (R-511): what a component says of a mistake in how it is used, in development only: once per instance, the first
   twenty of a kind, and nothing of what a correct app does too */
// components: IconButton, TabBarAction, SegmentedControl, Tab, TabBar, Select, TreeView, LineChart, RibbonChart, Heatmap, DataTable
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, Suspense, type ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import type * as Package from '../src';

type Lib = typeof Package;
const COPY = Symbol.for('satin-glass.react.copy');
let warn: ReturnType<typeof vi.spyOn>, lib: Lib;
/* its own copy for each test: the count of what was said is the module's */
const load = async (): Promise<Lib> => {
  vi.resetModules(); delete (document as unknown as Record<symbol, unknown>)[COPY];
  return import('../src');
};
beforeEach(async () => { lib = await load(); warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.resetModules(); vi.restoreAllMocks(); });
const said = (): string[] => warn.mock.calls.map((c: unknown[]) => String(c[0]).replace('@satin-glass/react ', ''));
const none = undefined as never;
const icon = <svg />;
const opts = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];

const ROWS = [{ id: '1', name: 'a' }, { id: '2', name: 'b' }], COLS = [{ key: 'name', header: 'Name' }];

const WRONG: [string, (l: Lib) => ReactElement, RegExp][] = [
  ['IconButton without a label', (l) => <l.IconButton icon={icon} label={none} />, /^IconButton: it has no name for a screen reader/],
  ['IconButton with a blank one', (l) => <l.IconButton icon={icon} label=" " />, /^IconButton: /],
  ['IconButton whose label an empty aria-label replaces', (l) => <l.IconButton icon={icon} label="Save" aria-label="" title={undefined} />, /^IconButton: /],
  ['TabBarAction without a label', (l) => <l.TabBarAction icon={icon} label="" />, /^TabBarAction: /],
  ['TabBarAction, whose icon is hidden, name and all', (l) => <l.TabBarAction icon={<img alt="Search" />} label="" />, /^TabBarAction: /],
  ['SegmentedControl, an icon with a blank label', (l) => <l.SegmentedControl iconOnly aria-label="View" options={[{ value: 'a', label: 'A', icon }, { value: 'b', label: '', icon }]} />, /^SegmentedControl: the option "b"/],
  ['SegmentedControl, a label left out by a condition', (l) => <l.SegmentedControl iconOnly aria-label="View" options={[{ value: 'a', label: false, icon }]} />, /^SegmentedControl: the option "a"/],
  ['TreeView, a JSX label with a blank textValue', (l) => <l.TreeView label="Files" items={[{ id: 'a', label: <b>A</b>, textValue: ' ' }]} />, /^TreeView: item "a" has a label that is not a string/],
  ['Tab outside a TabBar', (l) => <l.Tab value="a" label="A" />, /^Tab: it shows nothing here/],
  ['Select, one value twice across groups', (l) => <l.Select label="S" options={[{ label: 'G', options: opts }, { label: 'H', options: opts }]} />, /^Select: two options have the value "a"/],
  ['TreeView without a name', (l) => <l.TreeView items={[{ id: 'a', label: 'A' }]} />, /^TreeView: it has no name/],
  ['TreeView whose blank label hides its aria-label', (l) => <l.TreeView label="" aria-label="Files" items={[{ id: 'a', label: 'A' }]} />, /^TreeView: it has no name/],
  ['DataTable without a name', (l) => <l.DataTable aria-label={none} rows={ROWS} rowKey="id" columns={COLS} />, /^DataTable: it has no `aria-label`/],
  ['DataTable, two rows with one key', (l) => <l.DataTable aria-label="T" rows={[...ROWS, ROWS[0]]} rowKey={(r) => r.id} columns={COLS} />, /^DataTable: two rows have the key "1"/],
  ['DataTable, a key field the rows do not have', (l) => <l.DataTable aria-label="T" rows={ROWS} rowKey={'uid' as never} columns={COLS} />, /^DataTable: two rows have the key "undefined"/],
  ['DataTable, an open child row with another row\'s key', (l) => <l.DataTable aria-label="T" rows={ROWS} rowKey="id" columns={COLS} childRows={(r) => (r.id === '1' ? [{ id: '2', name: 'under' }] : undefined)} defaultOpenRows={['1']} />, /^DataTable: two rows have the key "2"/],
  ['DataTable, two summary rows with one key', (l) => <l.DataTable aria-label="T" rows={ROWS} rowKey="id" columns={COLS} pinnedRows={[{ id: 'sum', name: 'Mean' }, { id: 'sum', name: 'Total' }]} />, /^DataTable: two rows have the key "sum"/],
  ['DataTable, two columns with one key', (l) => <l.DataTable aria-label="T" rows={ROWS} rowKey="id" columns={[...COLS, { key: 'name', header: 'Again' }]} />, /^DataTable: two columns have the key "name"/],
  ['LineChart without a name', (l) => <l.LineChart aria-label={none} data={[{ x: 1, y: 1 }]} x="x" series={[{ key: 'y', label: 'Y' }]} />, /^LineChart: it has no `aria-label`/],
  ['BarChart without a name', (l) => <l.BarChart aria-label={none} data={[{ x: 'a', y: 1 }]} x="x" series={[{ key: 'y', label: 'Y' }]} />, /^BarChart: it has no `aria-label`/],
  ['RibbonChart without a name', (l) => <l.RibbonChart aria-label="" lanes={[]} columns={[]} items={[]} />, /^RibbonChart: it has no `aria-label`/],
];

describe.each(WRONG)('%s', (_, ui, message) => {
  it('is said once, however often it renders, StrictMode included', async () => {
    const at = () => <StrictMode>{ui(lib)}</StrictMode>;
    const r = render(at()); r.rerender(at()); await act(async () => {}); r.rerender(at());
    expect(said()).toEqual([expect.stringMatching(message)]);
  });
  it('is not said by the server, nor in production, which draws the same', async () => {
    renderToString(ui(lib));
    expect(said()).toEqual([]);
    const drawn = (l: Lib) => render(ui(l)).container.innerHTML.replace(/ (id|for|aria-(labelledby|describedby|controls|owns))="[^"]*"/g, ' $1');
    const html = drawn(lib);
    cleanup(); warn.mockClear(); vi.stubEnv('NODE_ENV', 'production');
    const production = await load();
    expect(drawn(production)).toBe(html);
    expect(said()).toEqual([]);
  });
});

it('says nothing of what a correct app does', async () => {
  const { IconButton, TabBarAction, SegmentedControl, Tab, TabBar, Select, TreeView, Heatmap, Tooltip, DataTable } = lib;
  const Link = (p: object) => <a {...p}>Print</a>;
  render(<>
    <IconButton icon={icon} label="Save" /><Tooltip content="Save"><IconButton icon={icon} label="Save" /></Tooltip>
    <IconButton icon={icon} label={none} aria-label="Save" /><IconButton icon={icon} label={none} aria-labelledby="x" /><IconButton icon={icon} label={none} title="Save" />
    <IconButton icon={icon} label={none} component={Link} />
    {/* named by the title that `label` still gives; by its icon */}
    <IconButton icon={icon} label="Save" aria-label={undefined} /><TabBarAction icon={icon} label="Save" aria-label={undefined} />
    <IconButton icon={<img alt="Print" />} label={none} /><IconButton icon={<svg role="img" aria-label="Print" />} label={none} /><IconButton icon={<svg><title>Print</title></svg>} label={none} />
    <SegmentedControl iconOnly options={[{ value: 'a', label: false, icon: <img alt="List" /> }]} />
    <TabBar action={<TabBarAction icon={icon} label="Search" />}><><Tab value="a" label="A" /></><Tab value="b" label="B" /></TabBar>
    <SegmentedControl options={opts} /><SegmentedControl iconOnly options={[{ value: 'a', label: <b>A</b>, icon }]} />
    {/* a value whose option is not there yet, or no longer; none chosen; a choice shown to be read only */}
    <Select label="S" value="gone" options={opts} onChange={() => {}} /><Select label="S" value={null} options={opts} onChange={() => {}} /><Select label="S" value="a" options={opts} />
    <Select label="S" options={[]} />
    <TreeView aria-labelledby="x" items={[{ id: 'a', label: 'A' }]} /><TreeView aria-label="Files" items={[{ id: 'a', label: <b>A</b>, textValue: 'A' }]} />
    {/* an optional field no row has yet; groups and summary rows; no rows */}
    <DataTable aria-label="T" rows={ROWS} rowKey="id" columns={[...COLS, { key: 'paidAt', header: 'Paid' }]} pinnedRows={[{ id: '1', name: 'All' }]} groupBy={(r) => r.id} />
    <DataTable aria-label="T" rows={[]} rowKey="id" columns={COLS} loading />
    <Heatmap aria-label="h" data={[]} y="y" columns={[]} />
  </>);
  await act(async () => {});
  expect(said()).toEqual([]);
});

it('TreeView: twenty labels without a textValue do not hide a load that brought nothing', async () => {
  const { TreeView } = lib;
  const items = [{ id: 'remote', label: 'Remote', hasChildren: true }, ...Array.from({ length: 30 }, (_, i) => ({ id: `${i}`, label: <b>{i}</b> }))];
  render(<TreeView label="Files" items={items} defaultExpanded={['remote']} onLoadChildren={() => Promise.resolve()} />);
  await act(async () => {});
  expect(said().filter((m) => m.includes('not a string'))).toHaveLength(20);
  expect(said().filter((m) => m.includes('onLoadChildren for "remote" resolved'))).toHaveLength(1);
});

it('Select: a choice that a controlled value without onChange drops, as it is made, once; in production without a word', async () => {
  const { Select } = lib;
  const choose = (name: string) => { fireEvent.click(screen.getByRole('combobox')); fireEvent.click(screen.getByRole('option', { name })); };
  const r = render(<Select label="S" value="a" options={opts} />);
  choose('A'); expect(said()).toEqual([]);
  choose('B'); choose('B');
  expect(said()).toEqual([expect.stringMatching(/^Select: an option was chosen, but nothing changes/)]);
  r.unmount(); warn.mockClear();
  render(<Select label="S" defaultValue="a" options={opts} />); choose('B');
  expect(said()).toEqual([]);
  cleanup(); vi.stubEnv('NODE_ENV', 'production');
  const Quiet = (await load()).Select;
  render(<Quiet label="S" value="a" options={opts} />); choose('B');
  expect(said()).toEqual([]); expect(screen.getByRole('combobox').textContent).toBe('A');
});

it('a long list says the first twenty and that there are more; another kind of problem is still said', () => {
  const { IconButton, Tab } = lib;
  const list = (n: number) => <>{Array.from({ length: n }, (_, i) => <IconButton key={i} icon={icon} label="" />)}</>;
  const r = render(list(20)); expect(said()).toHaveLength(20);
  r.rerender(list(60)); expect(said()).toHaveLength(21);
  expect(said()[20]).toBe('IconButton: more with the same problem (no name) are not reported');
  render(<Tab value="a" label="A" />); expect(said()).toHaveLength(22);
});

it('a render React gives up says nothing, and the one that follows does', async () => {
  const { IconButton } = lib;
  let wait = true, go = () => {}; const p = new Promise<void>((r) => { go = () => { wait = false; r(); }; });
  const Later = () => { if (wait) throw p; return null; };
  render(<Suspense fallback={null}><IconButton icon={icon} label="" /><Later /></Suspense>);
  expect(said()).toEqual([]);
  await act(async () => { go(); await p; });
  expect(said()).toHaveLength(1);
});
