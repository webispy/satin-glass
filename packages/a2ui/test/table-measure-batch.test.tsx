/* R-190: a table's rows are measured in one pass: every weighted cell is set to its narrowest width before any is read */
import { screen } from '@testing-library/react';
import { components, create, mount, tick, type V } from './helpers';

const t = (id: string, text: string, weight: number) => ({ id, component: 'Text', text, weight });

describe.each<V>(['1.0', '0.9'])('a table of weighted rows in v%s', (v) => {
  afterEach(() => vi.restoreAllMocks());
  const count = 8;
  const tree = (label: (i: number) => string) => components(v, [
    { id: 'root', component: 'Column', children: Array.from({ length: count }, (_, i) => `r${i}`) },
    ...Array.from({ length: count }, (_, i) => [
      { id: `r${i}`, component: 'Row', children: [`a${i}`, `b${i}`] }, t(`a${i}`, label(i), 1), t(`b${i}`, `${i}.00`, 1),
    ]).flat(),
  ]);
  /* at each read of a cell set to its narrowest width: how many cells are set so then */
  const spy = () => {
    const together: number[] = [];
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.style.width !== 'min-content') return 0;
      together.push(document.querySelectorAll<HTMLElement>('[style*="min-content"]').length);
      return 40;
    });
    return together;
  };
  it('sets every cell before it reads any, when the table is drawn', () => {
    const together = spy();
    const { feed } = mount();
    feed(create(v), tree((i) => `Item ${i}`));
    expect(screen.getByText('Item 0')).toBeTruthy();
    expect(together.length).toBeGreaterThanOrEqual(2 * count);
    expect(Math.min(...together)).toBe(2 * count);
  });
  it('gives the table the widest need left, when the rows narrow together and when the widest go', async () => {
    const widths: Record<string, number> = {};
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.style.width === 'min-content' ? widths[this.textContent ?? ''] ?? 10 : 0; });
    const min = () => parseFloat(document.querySelector<HTMLElement>('[data-a2ui-table]')!.style.getPropertyValue('--a2ui-table-min'));
    for (let i = 0; i < count; i++) { widths[`Item ${i}`] = 100; widths[`Short ${i}`] = 60 - i; }
    const { feed } = mount();
    feed(create(v), tree((i) => `Item ${i}`));
    const wide = min();
    feed(tree((i) => `Short ${i}`));
    await tick();
    expect(wide - min()).toBe(2 * 40);   /* from 100 to the widest of 60, 59, … in each half */
    feed(components(v, [{ id: 'root', component: 'Column', children: ['r5', 'r6'] }]));
    await tick();
    expect(wide - min()).toBe(2 * 45);   /* r5 is the widest left */
  });
  it('measures the rows whose text changed together, once each', async () => {
    const { feed } = mount();
    feed(create(v), tree((i) => `Item ${i}`));
    await tick();
    const together = spy();
    feed(tree((i) => `Changed ${i}`));
    await tick();
    expect(together).toHaveLength(2 * count);
    expect(Math.min(...together)).toBe(2 * count);
  });
});
