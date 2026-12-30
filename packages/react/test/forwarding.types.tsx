/* M3 (#395): the types of the ref and attributes, checked by `tsc` (pnpm typecheck), never run. Each line is a call an
   app would write; an @ts-expect-error line must stay an error. TypeScript does not check hyphenated JSX attributes
   (aria-*, data-*) against the props, so owned ones of those are covered at run time (forwarding.test.tsx), not here. */
import { createRef, forwardRef } from 'react';
import {
  BarChart, Checkbox, ChipGroup, Container, Grid, GridItem, ChoiceList, Combobox, DataTable, DatePicker, Dialog, Drawer, ErrorIcon, Menu, NumberField, Popover, Select,
  SegmentedControl, Slider, Spinner, Stepper, Switch, Tabs, TimePicker, Tooltip, Wheel,
} from '../src';

export function TypeFixtures() {
  const div = createRef<HTMLDivElement>(), button = createRef<HTMLButtonElement>(), input = createRef<HTMLInputElement>();
  const svg = createRef<SVGSVGElement>(), figure = createRef<HTMLElement>();
  const anchor = null;
  return (
    <>
      {/* generic components keep inferring the value type through the ref */}
      <Select ref={button} options={[{ value: 'a', label: 'A' }]} onChange={(v) => { const s: 'a' = v; void s; }} data-testid="s" />
      <Tabs ref={div} items={[{ value: 'one', label: 'One' }]} onChange={(v) => { const s: 'one' = v; void s; }} id="t" />
      <SegmentedControl ref={div} options={[{ value: 'x', label: 'X' }]} onChange={(v) => { const s: 'x' = v; void s; }} />
      <ChipGroup ref={div} options={[{ value: 'y', label: 'Y' }]} onChange={(v) => { const s: 'y' = v; void s; }} />
      <Wheel ref={div} aria-label="Hour" options={[{ value: 1, label: '1' }]} onChange={(v) => { const n: number = v; void n; }} />
      <DataTable ref={div} aria-label="Rows" rows={[{ id: 'r' }]} rowKey={(r) => r.id} columns={[{ key: 'id', header: 'Id' }]} title="Rows" />

      {/* discriminated unions still tell single from multiple */}
      <Combobox ref={input} options={[]} onChange={(v) => { const s: string | null = v; void s; }} autoFocus />
      <Combobox ref={input} options={[]} multiple onChange={(v) => { const s: string[] = v; void s; }} />
      <ChoiceList ref={div} options={[{ value: 'a', label: 'A' }]} multiple onChange={(v) => { const s: 'a'[] = v; void s; }} />
      <Drawer ref={div} open onClose={() => {}} title="Menu" data-testid="d" />
      <Drawer ref={div} open onClose={() => {}} aria-label="Menu" />

      {/* SVG refs on the icons and Spinner; the figure on the charts; the button on the pickers */}
      <ErrorIcon ref={svg} aria-hidden />
      <Spinner ref={svg} />
      <BarChart ref={figure} aria-label="Sales" data={[]} x="m" series={[]} />
      <DatePicker ref={button} onFocus={() => {}} />
      <TimePicker ref={button} />
      <Dialog ref={div} open onClose={() => {}} title="Delete?" role="alertdialog" />
      <Menu ref={div} open={false} onClose={() => {}} anchor={anchor} aria-label="Actions"><span /></Menu>
      <Popover ref={div} open={false} onClose={() => {}} anchor={anchor} aria-labelledby="h"><span /></Popover>
      <Tooltip ref={div} content="Save"><button>Save</button></Tooltip>

      {/* what a component sets to work is not offered */}
      {/* @ts-expect-error the menu's role is its own */}
      <Menu open={false} onClose={() => {}} anchor={anchor} role="listbox"><span /></Menu>
      {/* @ts-expect-error a picker's button type is its own */}
      <DatePicker type="submit" />
      {/* @ts-expect-error a switch submits no form: its button type is its own */}
      <Switch type="submit" />
      {/* @ts-expect-error nor has it what only a submitting button has */}
      <Switch formAction="/save" />
      {/* @ts-expect-error */}
      <Switch formMethod="post" />
      {/* @ts-expect-error */}
      <Switch formEncType="text/plain" />
      {/* @ts-expect-error */}
      <Switch formNoValidate />
      {/* @ts-expect-error */}
      <Switch formTarget="_blank" />
      {/* @ts-expect-error what a switch submits is a string; its state is `checked` */}
      <Switch value={true} />
      {/* @ts-expect-error off is an answer: what must be agreed to is a Checkbox */}
      <Switch required />
      {/* @ts-expect-error nor can one of these be left empty */}
      <Slider required />
      {/* @ts-expect-error */}
      <Stepper required />
      {/* @ts-expect-error */}
      <SegmentedControl required options={[{ value: 'x', label: 'X' }]} />
      {/* the four in a form */}
      <Switch ref={button} name="news" value="yes" form="f" />
      <Slider ref={div} name="volume" form="f" />
      {/* the words beside a switch, and an error's */}
      <Switch label="News" description={<b>Weekly</b>} fieldClassName="row" className="mine" />
      <Checkbox label="Terms" error /><Checkbox label="Terms" error={<b>Accept them</b>} /><Checkbox label="Terms" error={undefined} />
      <NumberField label="Guests" required requiredMessage="How many guests?" />
      {/* @ts-expect-error a switch has no error: off is an answer */}
      <Switch label="News" error="No" />
      {/* @ts-expect-error a checkbox's className is its label's already */}
      <Checkbox label="Terms" fieldClassName="row" />
      {/* @ts-expect-error the browser's own message is a string */}
      <NumberField label="Guests" requiredMessage={<b>How many?</b>} />
      <Stepper ref={div} name="guests" form="f" />
      <SegmentedControl ref={div} name="view" form="f" disabled options={[{ value: 'x', label: 'X' }]} />
      {/* @ts-expect-error a select's role is its own */}
      <Select options={[]} role="listbox" />
      {/* @ts-expect-error a tooltip's id is what its trigger points to */}
      <Tooltip content="Save" id="x"><button>Save</button></Tooltip>
      {/* @ts-expect-error the wheel's tab stop is its own */}
      <Wheel aria-label="Hour" options={[]} tabIndex={0} />
      {/* Grid, GridItem and Container: the ref follows `as` */}
      <Grid ref={div} />
      <Grid as="ul" ref={createRef<HTMLUListElement>()}><GridItem as="li" value={3} ref={createRef<HTMLLIElement>()} /></Grid>
      <Grid as="a" href="#" ref={(el) => { const a: HTMLAnchorElement | null = el; void a; }} />
      <Container as="main" ref={figure} />
      <GridItem as={Handle} ref={createRef<{ focus(): void }>()} />
      {/* @ts-expect-error an input's ref on a list */}
      <Grid as="ul" ref={input} />
      {/* @ts-expect-error a div's ref on an anchor */}
      <Container as="a" ref={div} />
      {/* @ts-expect-error both column modes at once */}
      <Grid columns={2} minColumnWidth={200} />
    </>
  );
}

/* a component whose ref is a handle, not an element */
const Handle = forwardRef<{ focus(): void }, { children?: React.ReactNode }>(function Handle(p, _ref) { return <div {...p} />; });
