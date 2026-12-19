/* R-181: a filter that empties a ChoicePicker says so in a polite status, kept mounted next to the filter */
import { fireEvent, screen } from '@testing-library/react';
import { components, create, data, mount, path, type V } from './helpers';

describe.each<V>(['1.0', '0.9'])('a filterable ChoicePicker in v%s', (v) => {
  const picker = (extra: Record<string, unknown>) => [
    create(v), data(v, { pick: [] }),
    components(v, [{ id: 'root', component: 'ChoicePicker', label: 'Size', filterable: true, options: [{ label: 'Small', value: 'a' }, { label: 'Large', value: 'c' }], value: path(v, '/pick'), ...extra }]),
  ];
  it.each([
    ['a list', { variant: 'multipleSelection' }],
    ['chips', { variant: 'multipleSelection', displayStyle: 'chips' }],
    ['radio buttons', { variant: 'mutuallyExclusive' }],
  ])('as %s, says in its status that nothing matches, and nothing once something does', (_, extra) => {
    const { feed } = mount();
    feed(...picker(extra));
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'xyz' } });
    expect(screen.getByRole('status')).toBe(status);   /* the same element: a new one is not announced */
    expect(status.textContent).toBe('No matching options');
    /* the visible note says it once to a screen reader: the status is what is read */
    expect(screen.getByText('No matching options', { ignore: '[role="status"], [role="status"] *' }).closest('[aria-hidden="true"]')).not.toBeNull();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sm' } });
    expect(status.textContent).toBe('');
  });
  it('says it in the session\'s language', () => {
    const { feed } = mount({}, 'ko');
    feed(...picker({ variant: 'multipleSelection' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'xyz' } });
    expect(screen.getByRole('status').textContent).toBe('일치하는 항목 없음');
  });
  it('says the built-in word in the word\'s language, in the status and in the note', () => {
    const { feed } = mount({ locale: 'fr' }, 'ja');
    feed(...picker({ variant: 'multipleSelection' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'xyz' } });
    expect(screen.getAllByText('No matching options').map((e) => e.closest('[lang]')?.getAttribute('lang'))).toEqual(['en', 'en']);
  });
  it('a filter taken away and given again starts empty, with an empty status', () => {
    const { feed } = mount();
    feed(...picker({ variant: 'multipleSelection' }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'xyz' } });
    feed(picker({ variant: 'multipleSelection', filterable: false })[2]);
    expect(screen.queryByRole('searchbox')).toBeNull();
    feed(picker({ variant: 'multipleSelection' })[2]);
    expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
    expect(screen.getByRole('status').textContent).toBe('');
    /* with no options at all, nothing was filtered out: the note is there to read, and the status says nothing */
    feed(picker({ variant: 'multipleSelection', options: [] })[2]);
    expect(screen.getByRole('status').textContent).toBe('');
    expect(screen.getByText('No matching options').closest('[aria-hidden="true"]')).toBeNull();
  });
});
