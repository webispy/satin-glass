import { CalendarHeatmap } from '@satin-glass/react';

const runs = [
  { date: '2026-10-01', value: 12 }, { date: '2026-10-02', value: 18 }, { date: '2026-10-05', value: 7 },
  { date: '2026-10-06', value: 24 }, { date: '2026-10-07', value: 31 }, { date: '2026-10-13', value: 9 },
  { date: '2026-10-20', value: 0 }, { date: '2026-10-28', value: 42 }, { date: '2026-11-03', value: 16 },
];

export default function Example() {
  return <CalendarHeatmap aria-label="Runs per day" data={runs} start="2026-10-01" end="2026-11-30" />;
}
