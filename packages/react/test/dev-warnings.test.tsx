/* #825 (R-511): what a component says of a mistake in how it is used, in development only: once per instance, the first
   twenty of a kind, and nothing of what a correct app does too */
// components: IconButton, TabBarAction, SegmentedControl, Tab, TabBar, Select, TreeView, LineChart, RibbonChart, Heatmap, DataTable, Dialog, Sheet, ActionSheet, Drawer, Menu, MenuItem, MenuRadioGroup, Toaster, Checkbox, Radio
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, Suspense, useLayoutEffect, useState, type ReactElement } from 'react';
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

const noop = () => {}, AT = new DOMRect(0, 0, 10, 10);
const Menu = ({ l, children }: { l: Lib; children: ReactElement }) => <l.Menu open onClose={noop} anchor={AT} aria-label="m">{children}</l.Menu>;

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
  ['Dialog without a title', (l) => <l.Dialog open onClose={noop} title={none}>Text</l.Dialog>, /^Dialog: it has no name for a screen reader/],
  ['Dialog, a title left out by a condition', (l) => <l.Dialog open onClose={noop} title={false} aria-label=" ">Text</l.Dialog>, /^Dialog: it has no name/],
  ['Sheet without a name', (l) => <l.Sheet open onClose={noop}>Text</l.Sheet>, /^Sheet: it has no name/],
  ['Sheet whose blank title hides its aria-label', (l) => <l.Sheet open onClose={noop} title=" " aria-label="Filters">Text</l.Sheet>, /^Sheet: it has no name/],
  ['ActionSheet with a message alone', (l) => <l.ActionSheet open onClose={noop} message="It cannot be undone" actions={[{ label: 'Delete' }]} />, /^ActionSheet: it has no name/],
  ['ActionSheet whose blank aria-labelledby hides its aria-label', (l) => <l.ActionSheet open onClose={noop} aria-labelledby=" " aria-label="Delete" actions={[]} />, /^ActionSheet: it has no name/],
  ['Drawer without a name', (l) => <l.Drawer open onClose={noop} {...{ 'aria-label': none }}>Text</l.Drawer>, /^Drawer: it has no name/],
  ['Checkbox with a description alone', (l) => <l.Checkbox description="Once a month" />, /^Checkbox: it has a `description` and no name of its own/],
  ['Checkbox with a blank label and names', (l) => <l.Checkbox label=" " aria-label="" aria-labelledby=" " description="Once a month" />, /^Checkbox: it has a `description`/],
  ['Checkbox with a title, which its description comes before as a name', (l) => <l.Checkbox title="Offers" description="Once a month" />, /^Checkbox: it has a `description`/],
  ['Checkbox described by the app too, which names nothing', (l) => <l.Checkbox aria-describedby="x" description="Once a month" />, /^Checkbox: it has a `description`/],
  ['Radio with a description alone', (l) => <l.RadioGroup label="By" name="by"><l.Radio value="a" description="48 min" /></l.RadioGroup>, /^Radio: it has a `description` and no name of its own/],
  ['MenuItem, a link in a radio group', (l) => <Menu l={l}><l.MenuRadioGroup value="a" onChange={noop}><l.MenuItem {...{ href: '/a', value: 'a' } as object}>A</l.MenuItem></l.MenuRadioGroup></Menu>, /^MenuItem: `href` is ignored inside a MenuRadioGroup/],
  ['MenuItem, a link with `checked`', (l) => <Menu l={l}><l.MenuItem {...{ href: '/a', checked: true } as object}>A</l.MenuItem></Menu>, /^MenuItem: `checked` is ignored with `href`/],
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
    const drawn = (l: Lib) => render(ui(l)).baseElement.innerHTML.replace(/ (id|for|aria-(labelledby|describedby|controls|owns))="[^"]*"/g, ' $1');
    const html = drawn(lib);
    cleanup(); warn.mockClear(); vi.stubEnv('NODE_ENV', 'production');
    const production = await load();
    expect(drawn(production)).toBe(html);
    expect(said()).toEqual([]);
  });
});

it('says nothing of what a correct app does', async () => {
  const { IconButton, TabBarAction, SegmentedControl, Tab, TabBar, Select, TreeView, Heatmap, Tooltip, DataTable } = lib;
  const { Dialog, Sheet, Drawer, ActionSheet, MenuItem, useToast, Checkbox, Radio, RadioGroup } = lib;
  const Link = (p: object) => <a {...p}>Print</a>;
  const Reads = () => { useToast(); return null; };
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
    {/* closed; named by a number, an element, or without a title */}
    <Dialog open={false} onClose={noop} title="" /><Sheet open={false} onClose={noop} /><Drawer open={false} onClose={noop} title="" /><ActionSheet open={false} onClose={noop} actions={[]} />
    <Dialog open onClose={noop} title={0} /><Dialog open onClose={noop} title={<b>Rename</b>} /><Dialog open onClose={noop} title="" aria-label="Rename" />
    <Sheet open onClose={noop} title={0} /><Sheet open onClose={noop} aria-label="Filters" /><Sheet open onClose={noop} aria-labelledby="x" />
    <ActionSheet open onClose={noop} title="Delete?" actions={[]} /><ActionSheet open onClose={noop} aria-label="Delete" actions={[]} /><Drawer open onClose={noop} aria-label="Files" />
    {/* an item drawn on its own (a page of parts), a hook read where no toast is shown */}
    <MenuItem onSelect={noop}>Copy</MenuItem><Reads />
    {/* a description with a name: a label, the app's own, its own <label>; and neither */}
    <Checkbox label="Offers" description="Once a month" /><Checkbox label={<b>Offers</b>} description="Once a month" /><Checkbox aria-label="Offers" description="Once a month" /><Checkbox aria-labelledby="x" description="Once a month" />
    <label htmlFor="own">Offers</label><Checkbox id="own" description="Once a month" /><Checkbox /><Checkbox description=" " /><Checkbox label={0} description="Once a month" />
    <Checkbox label="Offers" description="Once a month" aria-describedby="x" />
    <RadioGroup label="By"><Radio value="a" label="Walk" description="48 min" /><Radio value="b" aria-label="Bike" description="17 min" />
      <label htmlFor="own-c">Bus</label><Radio id="own-c" value="c" description="21 min" /><Radio value="d" label={0} description="none" /></RadioGroup>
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

it('MenuItem outside a Menu: said when an onSelect is dropped, not of an onClick or a link, and not inside one', async () => {
  const items = ({ MenuItem }: Lib, on: () => void) => <><MenuItem onSelect={on}>Copy</MenuItem><MenuItem onClick={noop}>Own</MenuItem><MenuItem href="#a">Go</MenuItem><MenuItem onSelect={on} onClick={(e) => e.preventDefault()}>Kept</MenuItem><MenuItem onSelect={on} disabled>Off</MenuItem></>;
  const press = (...names: string[]) => names.forEach((n) => fireEvent.click(screen.getByText(n)));
  const on = vi.fn();
  render(items(lib, on));
  press('Own', 'Go', 'Kept', 'Off'); expect(said()).toEqual([]);
  press('Copy', 'Copy'); expect(said()).toEqual([expect.stringMatching(/^MenuItem: it was chosen, but its `onSelect` was not called/)]);
  expect(on).not.toHaveBeenCalled();
  cleanup(); warn.mockClear();
  const { MenuRadioGroup, MenuItem } = lib;
  render(<><MenuRadioGroup><MenuItem value="a">Quiet</MenuItem></MenuRadioGroup><MenuRadioGroup value="a" onChange={on}><MenuItem value="a">Chosen</MenuItem><MenuItem value="b">Other</MenuItem></MenuRadioGroup></>);
  press('Quiet', 'Chosen'); expect(said()).toEqual([]);
  press('Other'); expect(said()).toEqual([expect.stringMatching(/^MenuItem: it was chosen, but the `onChange` of its group was not called/)]);
  cleanup(); warn.mockClear();
  render(<Menu l={lib}>{items(lib, on)}</Menu>); press('Copy');
  expect(on).toHaveBeenCalledTimes(1); expect(said()).toEqual([]);
  cleanup(); vi.stubEnv('NODE_ENV', 'production');
  render(items(await load(), on)); press('Copy');
  expect(said()).toEqual([]);
});

it('a panel open from the server, whose title comes before it is drawn, is not taken for one without', async () => {
  const { Dialog, Sheet, Drawer, ActionSheet } = lib;
  const Page = () => {
    const [title, set] = useState('');
    useLayoutEffect(() => set('Rename'), []);
    return <><Dialog open onClose={noop} title={title} /><Sheet open onClose={noop} title={title} /><Drawer open onClose={noop} title={title} /><ActionSheet open onClose={noop} title={title} actions={[]} /></>;
  };
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});   /* a layout effect on the server, in React 18 */
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = renderToString(<Page />);
  quiet.mockRestore();
  render(<Page />, { container, hydrate: true });
  await act(async () => {});
  expect(screen.getAllByRole('dialog', { name: 'Rename', hidden: true })).toHaveLength(4);
  expect(said()).toEqual([]);
});

it('useToast with no Toaster: said once for the page as a toast is lost, and what it returns can still be called', async () => {
  const show = (l: Lib) => {
    let toast: ReturnType<Lib['useToast']>; const seen = new Set<unknown>();
    const Shows = () => { toast = l.useToast(); seen.add(toast); return null; };
    const r = render(<><Shows /><Shows /></>); r.rerender(<><Shows /><Shows /></>);
    expect(seen.size).toBe(1);
    expect(said()).toEqual([]);
    expect(toast!({ title: 'Saved' })()).toBeUndefined(); toast!({ title: 'Again' });
  };
  show(lib);
  expect(said()).toEqual([expect.stringMatching(/^useToast: a toast was not shown, as there is no Toaster/)]);
  cleanup(); warn.mockClear(); vi.stubEnv('NODE_ENV', 'production');
  show(await load()); expect(said()).toEqual([]);
  cleanup(); vi.unstubAllEnvs();
  const { Toaster, useToast } = await load();
  const Save = () => { const toast = useToast(); return <button onClick={() => toast({ title: 'Saved' })}>Save</button>; };
  render(<Toaster><Save /></Toaster>); fireEvent.click(screen.getByText('Save'));
  expect(document.querySelector('.sg-toast')?.textContent).toContain('Saved'); expect(said()).toEqual([]);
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
