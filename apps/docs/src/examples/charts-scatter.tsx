import { ScatterChart } from '@satin-glass/react';

const data = [
  { name: 'Linen shirt', price: 49, sold: 320, kind: 'clothing' },
  { name: 'Wool scarf', price: 35, sold: 210, kind: 'clothing' },
  { name: 'Rain jacket', price: 120, sold: 95, kind: 'clothing' },
  { name: 'Mug', price: 14, sold: 540, kind: 'kitchen' },
  { name: 'Coaster set', price: 9, sold: 410, kind: 'kitchen' },
  { name: 'Teapot', price: 42, sold: 130, kind: 'kitchen' },
];

export default function Example() {
  return (
    /* pointLabel names each point; group puts it in one of groups, which name the groups;
       each group takes a colour and a shape of its own, or the `color` and `shape` you give it */
    <ScatterChart aria-label="Units sold by price" data={data} x="price" y="sold" pointLabel="name" height={240}
      group="kind" groups={[{ key: 'clothing', label: 'Clothing' }, { key: 'kitchen', label: 'Kitchen' }]}
      highlight={['Mug']} xLabel="Price" yLabel="Units sold" xFormat={(v) => `£${v}`} />
  );
}
