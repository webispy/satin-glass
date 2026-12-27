/* #733: A2UI's items of the second whole-library review. */
import { act, fireEvent, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { against } from '../src/components/inputs';
import { satinCatalogV1 } from '../src/satin';
import { a11y, call, checks, components, create, data, mount, path, tick, type V } from './helpers';

const VERSIONS: V[] = ['1.0', '0.9'];
const text = (id: string, t = id) => ({ id, component: 'Text', text: t });

it('a paragraph of more pieces than a call takes arguments is drawn (R-384)', () => {
  const { feed, container } = mount();
  feed(create('1.0'), components('1.0', [text('root', '1,000 '.repeat(80_000).trim())]));
  expect(container.textContent!.length).toBeGreaterThan(479_000);
}, 60_000);

it.each(VERSIONS)('v%s: nothing chosen is not the option whose value is empty, which can be chosen (R-385)', (v) => {
  const { feed, session } = mount();
  feed(create(v), data(v, { x: [] }), components(v, [{ id: 'root', component: 'ChoicePicker', label: 'Pick', options: [{ label: 'None', value: '' }, { label: 'Yes', value: 'yes' }], value: path(v, '/x') }]));
  const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement;
  expect([radio('None').checked, radio('Yes').checked]).toEqual([false, false]);
  act(() => { fireEvent.click(radio('None')); });
  expect(session().surfaces[0].dataModel.get('/x')).toEqual(['']);
  expect(radio('None').checked).toBe(true);
  act(() => { fireEvent.click(radio('Yes')); });
  expect(session().surfaces[0].dataModel.get('/x')).toEqual(['yes']);
});

it('bounds and values are compared by the fraction of a second too, however each is written (R-386)', () => {
  expect(against('10:00:00.500', '10:00:00', false)).toBe(true);
  expect(against('10:00', '10:00:00.000', true)).toBe(false);
  expect(against('10:00:00.5', '10:00:00.50', true)).toBe(false);
  expect(against('10:00:00.5', '10:00:00.45', false)).toBe(true);
  expect(against('2026-01-01T10:00:00.1', '2026-01-01T10:00', false)).toBe(true);
  /* instants too, past the milliseconds a Date holds */
  expect(against('2026-01-01T10:00:00.0009+01:00', '2026-01-01T09:00:00.0001Z', false)).toBe(true);
  expect(against('2026-01-01T10:00:00.0001+01:00', '2026-01-01T09:00:00.0001Z', false)).toBe(false);
  /* a bound of a day alone, as before: any time of it is within */
  expect([against('2026-01-01T10:00', '2026-01-01', false), against('2026-01-02T00:00', '2026-01-01', false)]).toEqual([false, true]);
});

it.each(VERSIONS)('v%s: a time refused by a range is let go when the range changes, and is not written (R-387)', async (v) => {
  const { feed, session, container } = mount();
  const field = (max: string) => components(v, [{ id: 'root', component: 'DateTimeInput', label: 'At', enableDate: false, enableTime: true, value: path(v, '/t'), min: '08:00', max }]);
  feed(create(v), data(v, { t: '09:00' }), field('08:30'));
  const button = () => container.querySelector('button')!;
  act(() => { fireEvent.click(button()); });
  const done = screen.getByRole('button', { name: /done/i });
  /* the wheel's next hour: 10:00, past the maximum */
  const hour = document.querySelector<HTMLElement>('[role="spinbutton"]')!;
  act(() => { hour.focus(); fireEvent.keyDown(hour, { key: 'ArrowUp' }); });
  act(() => { fireEvent.click(done); });
  await tick();
  const refused = button().textContent;
  expect(session().surfaces[0].dataModel.get('/t')).toBe('09:00');
  feed(field('12:00'));
  expect(button().textContent).toContain('9:00');
  expect(refused === null).toBe(false);
  expect(session().surfaces[0].dataModel.get('/t')).toBe('09:00');
});

it('a Table that no longer sorts is in the agent\'s order again (R-388)', () => {
  const { feed, container } = mount({ additionalCatalogs: [satinCatalogV1] });
  const table = (sortable: boolean, cols = ['id', 'n']) => components('1.0', [{ id: 'root', component: 'Table', catalogId: satinCatalogV1.id, caption: 'T', rowKey: 'id', sortable, columns: cols.map((key) => ({ key, label: key })), rows: [{ id: 'b', n: 2 }, { id: 'a', n: 1 }] }]);
  const order = () => [...container.querySelectorAll('tbody th')].map((x) => x.textContent);
  feed(create('1.0'), table(true));
  act(() => { fireEvent.click(screen.getByRole('button', { name: /^id/ })); });
  expect(order()).toEqual(['a', 'b']);
  feed(table(false)); expect(order()).toEqual(['b', 'a']);
  feed(table(true)); expect(order()).toEqual(['b', 'a']);
  /* also when a column's label is still on its way as it ends */
  act(() => { fireEvent.click(screen.getByRole('button', { name: /^id/ })); });
  const late = table(false); (late.updateComponents.components[0] as { columns: { label: unknown }[] }).columns[0].label = path('1.0', '/pending');
  feed(late); feed(table(true)); expect(order()).toEqual(['b', 'a']);
});

it('a label that cannot name the control leaves it the description (R-389)', () => {
  const { feed, container } = mount();
  feed(create('1.0'), components('1.0', [{ id: 'root', component: 'TextField', label: 'Email', value: '', '@accessibility': { label: 'Contact', description: 'Use your work address' } }]));
  const input = container.querySelector('input')!;
  expect(input.hasAttribute('aria-label')).toBe(false);
  expect(input.getAttribute('aria-describedby')!.split(' ').map((i) => document.getElementById(i)?.textContent)).toContain('Use your work address');
});

it.each(VERSIONS)('v%s: a press on why a Modal\'s button is blocked does not open the Modal; one on the button, free again, does (R-390)', (v) => {
  const { feed, container } = mount();
  feed(create(v), data(v, { ok: '' }), components(v, [{ id: 'root', component: 'Modal', trigger: 'go', content: 'in', ...a11y(v, 'M') }, text('in', 'Inside'),
    { id: 'go', component: 'Button', child: 'l', action: { event: { name: 'x', context: {} } }, ...checks(v, [{ condition: call(v, 'required', { value: path(v, '/ok') }), message: 'Fill it in' }]) }, text('l', 'Go')]));
  const button = container.querySelector('button')!;
  act(() => { fireEvent.click(button); });
  expect(screen.queryByRole('dialog')).toBeNull();
  const why = [...container.querySelectorAll('*')].filter((e) => e.textContent === 'Fill it in' && !e.closest('[aria-live]')).at(-1)!;
  act(() => { fireEvent.click(why); });
  expect(screen.queryByRole('dialog')).toBeNull();
  feed(data(v, 'yes', 's', '/ok'));
  act(() => { fireEvent.click(button); });
  expect(screen.getByRole('dialog')).toBeTruthy();
});

it('the filter\'s own words are read in the session\'s language, the options in the agent\'s (R-439)', () => {
  const { feed, container } = mount({}, 'ko-KR');
  feed(create('1.0'), components('1.0', [{ id: 'root', component: 'ChoicePicker', label: 'Pick', filterable: true, options: [{ label: 'One', value: '1' }], value: [] }]));
  expect(container.querySelector('input[type="search"]')!.closest('[lang]')!.getAttribute('lang')).toMatch(/^ko/);
  expect(screen.getByRole('radio').closest('[lang]')?.getAttribute('lang') ?? null).toBe(container.querySelector('[data-sg-theme]')!.getAttribute('lang'));
});
