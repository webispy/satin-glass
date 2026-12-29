import { DonutChart } from '@satin-glass/react';

export default function Example() {
  return (
    /* the middle shows the total, then the share of the slice pointed at or reached with the arrow keys */
    <DonutChart aria-label="Orders by category" centerLabel="Orders" data={[
      { label: 'Clothing', value: 420 },
      { label: 'Kitchen', value: 260 },
      { label: 'Stationery', value: 180 },
      { label: 'Other', value: 90 },
    ]} />
  );
}
