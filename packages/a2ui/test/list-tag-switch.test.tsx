/* R-151: a horizontal List follows its overflow on the element it draws now, after the agent switches it between
   ul and ol (`listStyle` is in v0.9's catalog, not 1.0's) */
import { screen } from '@testing-library/react';
import { components, create, mount, tick } from './helpers';

const v = '0.9';
describe('a horizontal List', () => {
  afterEach(() => vi.restoreAllMocks());
  it('takes the Tab stop when it overflows after it became an ordered list', async () => {
    let over = false;
    const list = (el: HTMLElement) => el.getAttribute('role') === 'list';
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return list(this) && over ? 500 : 0; });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return list(this) ? 100 : 0; });
    const { feed } = mount();
    const tree = (style: string, text: string) => components(v, [
      { id: 'root', component: 'List', direction: 'horizontal', listStyle: style, children: ['a', 'b'] },
      { id: 'a', component: 'Text', text }, { id: 'b', component: 'Text', text: 'Second' },
    ]);
    feed(create(v), tree('unordered', 'First'));
    expect(screen.getByRole('list').tagName).toBe('UL');
    feed(tree('ordered', 'First'));
    expect(screen.getByRole('list').tagName).toBe('OL');
    /* a wider item arrives: the list now overflows */
    over = true;
    feed(tree('ordered', 'A much longer first item'));
    await tick();
    expect(screen.getByRole('list').tabIndex).toBe(0);
  });
});
