/* R-150: a table's row measures again when the agent changes its cells' weights and nothing else */
import { screen } from '@testing-library/react';
import { components, create, mount, tick, type V } from './helpers';

const t = (id: string, text: string, weight: number) => ({ id, component: 'Text', text, weight });

describe.each<V>(['1.0', '0.9'])('a table row in v%s', (v) => {
  afterEach(() => vi.restoreAllMocks());
  it('works out the table\'s minimum width again when only its cells\' weights change', async () => {
    /* every cell is 50 px at its narrowest */
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.style.width === 'min-content' ? 50 : 0; });
    const { feed } = mount();
    const rows = (a: number, b: number) => components(v, [
      { id: 'root', component: 'Column', children: ['line'] },
      { id: 'line', component: 'Row', children: ['c1', 'c2'] }, t('c1', 'Bitcoin', a), t('c2', '$43,500.25', b),
    ]);
    feed(create(v), rows(1, 1));
    const table = () => document.querySelector<HTMLElement>('[data-a2ui-table]')!;
    const min = () => parseFloat(table().style.getPropertyValue('--a2ui-table-min'));
    expect(screen.getByText('Bitcoin')).toBeTruthy();
    const half = min();   /* each cell gets half: 50 px needs 100, and the gap */
    feed(rows(1, 9));
    await tick();
    expect(min() - half).toBe(400);   /* the first cell gets a tenth: its 50 px needs 500 */
  });
});
