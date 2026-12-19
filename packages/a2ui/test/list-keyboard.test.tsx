/* R-069: a horizontal List that overflows takes the arrow keys and has a name */
import { act, fireEvent, screen } from '@testing-library/react';
import { a11y, components, create, mount, type V } from './helpers';

describe.each<V>(['1.0', '0.9'])('an overflowing horizontal List in v%s', (v) => {
  afterEach(() => vi.restoreAllMocks());
  const overflow = () => {
    const list = (el: HTMLElement) => el.getAttribute('role') === 'list';
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return list(this) ? 500 : 0; });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return list(this) ? 100 : 0; });
  };
  const cards = (extra: Record<string, unknown> = {}) => components(v, [
    { id: 'root', component: 'List', direction: 'horizontal', children: ['a', 'b'], ...extra },
    { id: 'a', component: 'Text', text: 'First' }, { id: 'b', component: 'Text', text: 'Second' },
  ]);
  it('scrolls with the arrow keys, Home and End while it has the focus', () => {
    overflow();
    const { feed } = mount();
    feed(create(v), cards());
    const list = screen.getByRole('list');
    Object.defineProperty(list, 'scrollLeft', { configurable: true, writable: true, value: 0 });   /* jsdom does not scroll */
    expect(list.tabIndex).toBe(0);
    list.focus();
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    expect(list.scrollLeft).toBe(40);
    fireEvent.keyDown(list, { key: 'End' });
    expect(list.scrollLeft).toBe(400);
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    expect(list.scrollLeft).toBe(360);
    fireEvent.keyDown(list, { key: 'Home' });
    expect(list.scrollLeft).toBe(0);
  });
  it('leaves the keys to an item that has the focus', () => {
    overflow();
    const { feed } = mount();
    feed(create(v), cards());
    const list = screen.getByRole('list');
    Object.defineProperty(list, 'scrollLeft', { configurable: true, writable: true, value: 0 });
    fireEvent.keyDown(screen.getByText('First'), { key: 'ArrowRight' });
    expect(list.scrollLeft).toBe(0);
  });
  it('is named by a built-in word, in the session\'s language', () => {
    overflow();
    const en = mount();
    en.feed(create(v), cards());
    expect(screen.getByRole('list', { name: 'List, scrolls sideways' })).toBeTruthy();
    en.unmount();
    const ko = mount({}, 'ko');
    ko.feed(create(v), cards());
    expect(screen.getByRole('list', { name: '가로로 스크롤되는 목록' })).toBeTruthy();
  });
  it('is named by the agent\'s label when it gave one, and by an app\'s word', () => {
    overflow();
    const agent = mount();
    agent.feed(create(v), cards(a11y(v, 'Nearby places')));
    expect(screen.getByRole('list', { name: 'Nearby places' })).toBeTruthy();
    agent.unmount();
    const app = mount({ words: { scrollList: 'Places, scroll sideways' } });
    app.feed(create(v), cards());
    expect(screen.getByRole('list', { name: 'Places, scroll sideways' })).toBeTruthy();
  });
  it('says its built-in name in the word\'s language', () => {
    overflow();
    const { feed } = mount({ locale: 'fr' });
    feed(create(v), cards());
    const name = document.getElementById(screen.getByRole('list').getAttribute('aria-labelledby')!)!;
    expect([name.textContent, name.getAttribute('lang')]).toEqual(['List, scrolls sideways', 'en']);
  });
  it('keeps the agent\'s description', () => {
    overflow();
    const { feed } = mount();
    feed(create(v), cards({ [v === '1.0' ? '@accessibility' : 'accessibility']: { label: 'Nearby places', description: 'Ordered by distance' } }));
    expect(screen.getByRole('list', { name: 'Nearby places', description: 'Ordered by distance' }).tabIndex).toBe(0);
  });
  it('takes the Tab stop when an item grows and nothing else changes', () => {
    let over = false;
    const list = (el: HTMLElement) => el.getAttribute('role') === 'list';
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return list(this) && over ? 500 : 0; });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return list(this) ? 100 : 0; });
    const seen = new Map<Element, () => void>();
    vi.stubGlobal('ResizeObserver', class { constructor(private cb: () => void) {} observe(el: Element) { seen.set(el, this.cb); } unobserve() {} disconnect() {} });
    try {
      const { feed } = mount();
      feed(create(v), cards());
      over = true;
      act(() => seen.get(screen.getAllByRole('listitem')[0])!());
      expect(screen.getByRole('list').tabIndex).toBe(0);
    } finally { vi.unstubAllGlobals(); }
  });
  it('has no name and no Tab stop while it fits', () => {
    const { feed } = mount();
    feed(create(v), cards());
    const list = screen.getByRole('list');
    expect(list.getAttribute('tabindex')).toBeNull();
    expect(list.getAttribute('aria-label')).toBeNull();
  });
});
