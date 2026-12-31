/* The types of the options (#812), checked by `tsc` (pnpm typecheck), never run. Each line is a call an app would write;
   an @ts-expect-error line must stay an error. */
import { createElement, createRef, forwardRef, type AnchorHTMLAttributes, type ComponentProps, type ReactNode, type Ref } from 'react';
import {
  Accordion, ActionSheet, BarChart, Breadcrumbs, Button, CalendarHeatmap, ChipGroup, ChoiceList, ColumnChooser, Combobox, ComposerSuggestions, CopyIcon,
  DataTable, describeWeekdays, DonutChart, Heatmap, IconButton, KeyValueList, LineChart, MediaViewer, ScatterChart, SegmentedControl, Select,
  SequenceChart, SpanChart, Sparkline, Stat, Tab, TabBar, Tabs, TransitionGraph, TreeView, WeekdayPicker, Wheel, type Column,
} from '../src';
/* every component's options by name, from the package's entry (scripts/components.mjs --check finds one that is missing) */
import type {
  ButtonComponentProps, ButtonGroupProps, ButtonLinkProps, ButtonOrLinkProps, ButtonProps, CardBodyProps, CardMediaProps, GlassProps, IconButtonComponentProps, IconButtonLinkProps,
  IconButtonOrLinkProps, IconButtonProps, IconProps, ListProps, ListSectionProps, MenuSeparatorProps, ScrollFadeProps, TabBarActionProps, ToasterProps, VisuallyHiddenProps, WheelGroupProps,
} from '../src';

/* T and nothing wider or narrower, nor `any` (which alone makes `1 & V` take a 0) */
const exactly = <T,>() => <V,>(_: V & (0 extends 1 & V ? never : [V] extends [T] ? ([T] extends [V] ? unknown : never) : never)) => {};
// @ts-expect-error an `any` is not a string
void (() => exactly<string>()(JSON.parse('')));

/* a router's link: a destination of its own in place of `href` */
type RouterLinkProps = { to: string; replace?: boolean; children?: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>;
const RouterLink = forwardRef<HTMLAnchorElement, RouterLinkProps>(function RouterLink({ to, replace: _r, ...rest }, ref) { return <a ref={ref} {...rest} href={to} />; });
/* one that takes the `href` itself, a wider type than Button's (as Next.js's does) */
const PathLink = (p: { href: string | { pathname: string }; className?: string; children?: ReactNode; ref?: Ref<HTMLAnchorElement> }) => <a ref={p.ref} className={p.className}>{p.children}</a>;

export function ButtonFixtures({ maybe }: { maybe?: string }) {
  const button = createRef<HTMLButtonElement>(), anchor = createRef<HTMLAnchorElement>(), either = createRef<HTMLButtonElement | HTMLAnchorElement>();
  return (
    <>
      {/* a button: the ref and the events are the button's */}
      <Button ref={button} type="submit" name="save" form="f" disabled onClick={(e) => { e.currentTarget.checkValidity(); }}>Save</Button>
      <Button ref={(el) => { if (el) el.disabled = true; }}>Save</Button>
      <Button component="button">Save</Button>
      <IconButton ref={button} icon="+" label="Add" onClick={(e) => { e.currentTarget.checkValidity(); }} />

      {/* a link: they are the anchor's */}
      <Button ref={anchor} href="/" target="_blank" rel="noopener" download hrefLang="en" disabled loading onClick={(e) => { void e.currentTarget.hash; }}>Home</Button>
      <Button href={String('/')} onClick={(e) => { void e.currentTarget.hash; }} ref={(el) => { void el?.hash; }}>Home</Button>
      <Button component="a" href="/">Home</Button>
      <IconButton ref={anchor} href="/" icon="+" label="Home" onClick={(e) => { void e.currentTarget.hash; }} />
      {/* @ts-expect-error an anchor has no checkValidity */}
      <Button href="/" onClick={(e) => { e.currentTarget.checkValidity(); }}>Home</Button>
      {/* @ts-expect-error an anchor has no checkValidity */}
      <IconButton href="/" icon="+" label="Home" onClick={(e) => { e.currentTarget.checkValidity(); }} />

      {/* a ref written inline is the element's own (a ref made elsewhere for the other element is not caught: the form for
          either takes it) */}
      {/* @ts-expect-error an anchor is not disabled */}
      <Button href="/" ref={(el) => { if (el) el.disabled = true; }}>Home</Button>
      {/* @ts-expect-error an anchor is not disabled */}
      <IconButton href="/" ref={(el) => { if (el) el.disabled = true; }} icon="+" label="Home" />
      {/* @ts-expect-error a button has no address */}
      <Button ref={(el) => { void el?.hash; }}>Save</Button>
      {/* @ts-expect-error an input's ref on a button or a link */}
      <Button href="/" ref={createRef<HTMLInputElement>()}>Home</Button>

      {/* an href that may be left out, and with it a ref and a handler for either */}
      {/* @ts-expect-error either element may be an anchor, which has no checkValidity */}
      <Button href={maybe} onClick={(e) => { e.currentTarget.checkValidity(); }}>Maybe</Button>
      <Button href={maybe} target="_blank" hrefLang="en" referrerPolicy="no-referrer" variant="plain">Maybe</Button>
      {/* @ts-expect-error Button draws its own children */}
      <Button dangerouslySetInnerHTML={{ __html: 'x' }} />
      {/* @ts-expect-error Button draws its own children */}
      <Button href={maybe} dangerouslySetInnerHTML={{ __html: 'x' }} />
      {/* @ts-expect-error and so does an icon's */}
      <IconButton href={maybe} icon="+" label="Maybe" dangerouslySetInnerHTML={{ __html: 'x' }} />
      <Button href={maybe} ref={(el: HTMLElement | null) => { el?.focus(); }} onClick={() => {}}>Maybe</Button>
      <Button href={maybe} ref={either} onClick={(e) => { e.currentTarget.focus(); }}>Maybe</Button>
      <Button href={maybe} ref={(el) => el?.focus()}>Maybe</Button>
      <IconButton href={maybe} ref={either} icon="+" label="Maybe" onClick={(e) => { e.currentTarget.focus(); }} />
      <IconButton href={maybe} ref={(el) => el?.focus()} icon="+" label="Maybe" />
      {/* another tag, and an anchor without an href (a file input's label, an anchor a script fills in) */}
      <Button component="label">Choose a file</Button>
      <Button component="a">Later</Button>
      <IconButton component="label" icon="+" label="Choose a file" />

      {/* a component: its own options, ref and events */}
      <Button component={RouterLink} to="/x" replace ref={anchor} variant="filled" startIcon="+" onClick={(e) => { void e.currentTarget.hash; }}>Go</Button>
      <IconButton component={RouterLink} to="/x" ref={anchor} icon="+" label="Go" onClick={(e) => { void e.currentTarget.hash; }} />
      <Button component={PathLink} href={{ pathname: '/x' }}>Go</Button>
      {/* @ts-expect-error `to` is the router's: a button has none */}
      <Button to="/x">Go</Button>
      {/* @ts-expect-error `to` is the router's: an icon's button has none */}
      <IconButton to="/x" icon="+" label="Go" />
      {/* @ts-expect-error the router's link needs its `to` */}
      <Button component={RouterLink}>Go</Button>
      {/* @ts-expect-error a number is no `to` */}
      <IconButton component={RouterLink} to={1} icon="+" label="Go" />
      {/* @ts-expect-error a button's ref on a router's link */}
      <Button component={RouterLink} to="/x" ref={button}>Go</Button>
      {/* @ts-expect-error an icon's button still needs its label */}
      <IconButton component={RouterLink} to="/x" icon="+" />
    </>
  );
}

/* an app's wrappers: of a button, of a link, of either, and of a router's link */
const Wrapped = forwardRef<HTMLButtonElement, ButtonProps>(function Wrapped(p, ref) { return <Button ref={ref} {...p} />; });
const WrappedIcon = forwardRef<HTMLButtonElement, IconButtonProps>(function WrappedIcon(p, ref) { return <IconButton ref={ref} {...p} />; });
const WrappedLink = (p: ButtonLinkProps) => <Button {...p} />;
const WrappedIconLink = (p: IconButtonLinkProps) => <IconButton {...p} />;
const Either = (p: ComponentProps<typeof Button>) => <Button {...p} />;
const EitherIcon = (p: ComponentProps<typeof IconButton>) => <IconButton {...p} />;
const Quiet = ({ size = 'sm', ...p }: Omit<ButtonProps, 'variant'>) => <Button variant="plain" size={size} {...p} />;
const Plain = (p: Omit<ComponentProps<typeof Button>, 'variant'>) => <Button variant="plain" {...p} />;
const PlainIcon = (p: Omit<ComponentProps<typeof IconButton>, 'variant'>) => <IconButton variant="neutral" {...p} />;
const eitherOf: ButtonOrLinkProps[] = [{ href: '/' }, { type: 'submit' }], eitherIcon: IconButtonOrLinkProps = { icon: '+', label: 'Add' };
interface Own extends ButtonProps { hot?: boolean }
const Extended = ({ hot, ...p }: Own) => <Button tone={hot ? 'danger' : 'accent'} {...p} />;
const routed: ButtonComponentProps<typeof RouterLink> = { component: RouterLink, to: '/x', children: 'Go' };
const routedIcon: IconButtonComponentProps<typeof RouterLink> = { component: RouterLink, to: '/x', icon: '+', label: 'Go' };
void [Wrapped, WrappedIcon, WrappedLink, WrappedIconLink, Either, EitherIcon, Quiet, Plain, PlainIcon, eitherOf, eitherIcon, Extended, routed, routedIcon];
void [createElement(Button, { variant: 'plain' }, 'Save'), createElement(Button, { href: '/' }, 'Home'), createElement(IconButton, { icon: '+', label: 'Add' })];

const options = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] as const;
const grouped = [{ value: 'a', label: 'A' }, { label: 'More', options: [{ value: 'b', label: 'B' }, { value: 'c', label: 'C' }] }] as const;
const ids = ['a', 'b'] as const, numbers = [1, 2, 3] as const, domain = [0, 10] as const;
const series = [{ key: 'v', label: 'V' }] as const;
const rows = [{ id: 'r1', n: 1 }, { id: 'r2', n: 2 }] as const;
const columns = [{ key: 'id', header: 'Id' }, { key: 'n', header: 'N' }] as const;
/* a column's key names the row's fields for the editor to offer, and takes a computed column's own name (R-515). Alike
   only if they are the same type: a plain `string`, which offers nothing, is told from the union */
type Alike<A, B> = (<G>() => G extends A ? 1 : 2) extends (<G>() => G extends B ? 1 : 2) ? true : false;
type Row = { id: string; n: number };
exactly<true>()(null! as Alike<Column<Row>['key'], 'id' | 'n' | (string & {})>);
exactly<false>()(null! as Alike<Column<Row>['key'], string>);
const own: Column<Row>[] = [{ key: 'id', header: 'Id' }, { key: 'double', header: 'Double', render: (r) => r.n * 2 }];
const byName = (key: string): Column<Row> => ({ key, header: key });
/* columns written for a wider row still serve a narrower one */
const wider: Column<{ id: string }>[] = [{ key: 'id', header: 'Id' }], narrower: Column<Row>[] = wider;
/* a key alone says nothing about the row: columns made on their own still go with any rows, and their row is unknown */
const columnsOf = <T,>(cols: Column<T>[]) => cols;
const alone = columnsOf([{ key: 'total', header: 'Total', render: () => '–' }]), alsoRows: Column<Row>[] = alone;
exactly<Column<unknown>[]>()(alone);
void [own, byName, narrower, alsoRows, <ColumnChooser columns={[{ key: 'x', header: 'X', render: (r) => (typeof r === 'string' ? r.toUpperCase() : '') }]} hidden={[]} onHiddenChange={() => {}} />];
const turns = [{ value: 1, label: '1' }, { value: 2, label: '2' }] as const;
const sections = [{ value: 'a', title: 'A', content: 'x' }] as const;
const actions = [{ label: 'A', onSelect: () => {} }] as const;
const crumbs = [{ label: 'Home', href: '/' }] as const;
const pictures = [{ src: '/a.png', alt: 'A' }] as const;
const facts = [{ id: 'a', label: 'A', value: '1' }] as const;
const files = [{ id: 'a', label: 'A', children: [{ id: 'b', label: 'B' }] }] as const;
const triggers = [{ char: '/', label: 'Commands', items: [{ id: 'a', label: 'A', keywords: ids }] }] as const;
const slices = [{ label: 'A', value: 1 }] as const;
const days = [{ date: '2026-01-01', value: 1 }] as const;
const lanes = [{ id: 'l', label: 'L' }] as const;
const spans = [{ id: 'i', laneId: 'l', start: 0, end: 1, label: 'I' }] as const;
const nodes = [{ id: 'a', label: 'A' }] as const;
const edges = [{ from: 'a', to: 'a', value: 1 }] as const;
const lifelines = [{ id: 'a', label: 'A' }] as const;
const messages = [{ id: 'm', from: 'a', to: 'a', label: 'M' }] as const;
const tabs = [<Tab key="a" value="a" label="A" icon="+" />] as const;

/* a list written `as const` is taken (declared above: one written in the option itself is not read-only to TypeScript),
   and where the value's type comes from it, `onChange` is given the union of its values */
export function ConstFixtures() {
  return (
    <>
      <Select options={options} onChange={(v) => exactly<'a' | 'b'>()(v)} />
      <Select options={grouped} onChange={(v) => exactly<'a' | 'b' | 'c'>()(v)} />
      <SegmentedControl options={options} onChange={(v) => exactly<'a' | 'b'>()(v)} />
      <ChipGroup options={options} onChange={(v) => exactly<'a' | 'b'>()(v)} />
      <Combobox options={options} onChange={(v) => exactly<'a' | 'b' | null>()(v)} />
      <Combobox options={grouped} multiple defaultValue={ids} onChange={(v) => exactly<('a' | 'b' | 'c')[]>()(v)} />
      <Tabs items={options} onChange={(v) => exactly<'a' | 'b'>()(v)} />
      <ChoiceList options={options} onChange={(v) => exactly<'a' | 'b'>()(v)} />
      {/* (a part of the values chosen: every option's value is still taken, and given back) */}
      <Combobox options={grouped} multiple value={['a'] as const} onChange={(v) => exactly<('a' | 'b' | 'c')[]>()(v)} />
      <ChoiceList options={options} multiple value={['a'] as const} onChange={(v) => exactly<('a' | 'b')[]>()(v)} />
      <ChoiceList options={options} multiple value={ids} defaultValue={ids} onChange={(v) => exactly<('a' | 'b')[]>()(v)} />
      <Wheel aria-label="N" options={turns} onChange={(v) => exactly<1 | 2>()(v)} />
      {/* a list whose values are any string still is one of strings */}
      <Select options={[] as { value: string; label: string }[]} onChange={(v) => exactly<string>()(v)} />

      <TabBar aria-label="Main">{tabs}</TabBar>
      <Accordion items={sections} expanded={ids} defaultExpanded={ids} value={ids} defaultValue={ids} onExpandedChange={(v) => exactly<string[]>()(v)} />
      <ActionSheet open onClose={() => {}} title="T" actions={actions} />
      <Breadcrumbs items={crumbs} />
      <MediaViewer open onClose={() => {}} items={pictures} />
      <KeyValueList items={facts} />
      <TreeView aria-label="Files" items={files} selectable="multiple" expanded={ids} defaultExpanded={ids} selected={ids} defaultSelected={ids} />
      <WeekdayPicker aria-label="Days" value={numbers} defaultValue={numbers} onChange={(v) => exactly<number[]>()(v)} />
      <span>{describeWeekdays(numbers)}</span>
      <ComposerSuggestions triggers={triggers} />

      <DataTable aria-label="Rows" rows={rows} columns={columns} rowKey="id" pinnedRows={rows} hiddenColumns={ids} selected={ids} defaultSelected={ids} expanded={ids} defaultExpanded={ids}
        openRows={ids} defaultOpenRows={ids} collapsedGroups={ids} defaultCollapsedGroups={ids} onSelectedChange={(v) => exactly<string[]>()(v)} />
      <ColumnChooser columns={columns} hidden={ids} onHiddenChange={() => {}} />

      <LineChart aria-label="C" data={rows} x="id" series={series} />
      <BarChart aria-label="C" data={rows} x="id" series={series} />
      <ScatterChart aria-label="C" data={rows} x="n" y="n" pointLabel="id" groups={series} highlight={ids} />
      <DonutChart aria-label="C" data={slices} />
      <Sparkline aria-label="C" values={numbers} />
      <Stat label="S" value="1" trend={numbers} />
      <Heatmap aria-label="C" data={rows} columns={series} y="id" domain={domain} />
      <CalendarHeatmap aria-label="C" data={days} domain={domain} />
      <SpanChart aria-label="C" axis="value" lanes={lanes} items={spans} kinds={series} domain={domain} />
      <TransitionGraph aria-label="C" nodes={nodes} edges={edges} kinds={series} />
      <SequenceChart aria-label="C" lifelines={lifelines} messages={messages} />
    </>
  );
}

/* each is the options of the component it is named after */
type Named = {
  group: ButtonGroupProps; body: CardBodyProps; media: CardMediaProps; glass: GlassProps; button: GlassProps<'button'>; icon: IconProps; list: ListProps; section: ListSectionProps;
  separator: MenuSeparatorProps; fade: ScrollFadeProps; action: TabBarActionProps; toaster: ToasterProps; hidden: VisuallyHiddenProps; wheels: WheelGroupProps;
};
export const named: Named = {
  group: { vertical: true }, body: { id: 'b' }, media: { src: '/a.png', alt: '' }, glass: { variant: 'regular', id: 'g' }, button: { as: 'button', type: 'button' },
  icon: { width: 16 } satisfies ComponentProps<typeof CopyIcon>, list: { plain: true }, section: { header: 'H' }, separator: { id: 's' }, fade: { edge: 'top' },
  action: { icon: '+', label: 'Add' }, toaster: { position: 'top' }, hidden: { children: 'x' }, wheels: { rows: 5, children: null },
};
