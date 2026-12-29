import { BarChart } from '@satin-glass/react';

const data = [
  { month: 'Jul', app: 820, web: 540 },
  { month: 'Aug', app: 910, web: 510 },
  { month: 'Sep', app: 1040, web: 600 },
  { month: 'Oct', app: 1180, web: 640 },
];

export default function Example() {
  return (
    /* side by side; add stacked to pile the series up, or orientation="horizontal" for long category names */
    <BarChart aria-label="Monthly orders by channel" data={data} x="month" height={200}
      series={[{ key: 'app', label: 'App' }, { key: 'web', label: 'Web' }]} caption="Orders placed, July to October." />
  );
}
