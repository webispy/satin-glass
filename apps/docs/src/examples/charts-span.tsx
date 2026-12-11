import { useState } from 'react';
import { SpanChart, Text, type SpanItem } from '@satin-glass/react';

const t0 = 1765440000000;
const items: SpanItem[] = [
  { id: 'c1', laneId: 'main', startedAt: t0, endedAt: t0 + 1850, label: 'Plan the task', kind: 'model' },
  { id: 't1', laneId: 'main', startedAt: t0 + 1900, endedAt: t0 + 4200, label: 'web_search', kind: 'tool', status: 'failed' },
  { id: 'c2', laneId: 'sub-1', startedAt: t0 + 400, endedAt: t0 + 3100, label: 'Write the fix', kind: 'model' },
  { id: 't2', laneId: 'sub-1', startedAt: t0 + 3200, label: 'run_tests', kind: 'tool' },   // running
];

export default function Example() {
  const [chosen, setChosen] = useState<SpanItem | null>(null);
  return (
    <>
      <SpanChart aria-label="Run timeline" now={t0 + 5000} selectable onSelectedChange={(_, item) => setChosen(item)}
        lanes={[{ id: 'main', label: 'Main' }, { id: 'sub-1', label: 'sub-1' }]}
        kinds={[{ key: 'model', label: 'Model call' }, { key: 'tool', label: 'Tool run' }]}
        items={items} />
      <Text variant="footnote" tone="secondary">{chosen ? `Chosen: ${chosen.label}` : 'Choose a bar.'}</Text>
    </>
  );
}
