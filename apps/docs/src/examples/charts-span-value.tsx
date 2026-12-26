import { SpanChart } from '@satin-glass/react';

export default function Example() {
  return (
    <SpanChart axis="value" aria-label="Price ranges by product" valueFormat={(v) => `$${v}`}
      lanes={[{ id: 'headphones', label: 'Headphones' }, { id: 'keyboard', label: 'Keyboard' }]}
      kinds={[{ key: 'new', label: 'New' }, { key: 'used', label: 'Refurbished' }]}
      items={[
        { id: 'hn', laneId: 'headphones', start: 180, end: 420, label: 'New', kind: 'new' },
        { id: 'hr', laneId: 'headphones', start: 95, end: 260, label: 'Refurbished', kind: 'used' },
        { id: 'kn', laneId: 'keyboard', start: 60, end: 240, label: 'New', kind: 'new' },
      ]} />
  );
}
