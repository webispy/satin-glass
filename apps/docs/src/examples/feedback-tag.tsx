import { Stack, Tag } from '@satin-glass/react';
import { Truck } from 'lucide-react';

export default function Example() {
  return (
    /* the words carry the meaning; tone only backs them up */
    <Stack direction="row" gap={2} wrap>
      <Tag>Archived</Tag>
      <Tag tone="info" icon={<Truck />}>Shipping</Tag>
      <Tag tone="success">Delivered</Tag>
      <Tag tone="warning" variant="outline">Low stock</Tag>
      {/* href makes the tag a link to its subject; a router's link goes in component */}
      <Tag tone="accent" href="#/feedback">Order 1042</Tag>
    </Stack>
  );
}
