import { List, ListItem, Stack, Text } from '@satin-glass/react';
import { useState } from 'react';

const steps = [
  { id: 'plan', title: 'Model call', subtitle: '1.2 s · 2 tools' },
  { id: 'search', title: 'search_docs', subtitle: '0.4 s' },
  { id: 'fetch', title: 'fetch_page', subtitle: '0.9 s' },
  { id: 'answer', title: 'Model call', subtitle: '2.8 s' },
];

export default function Example() {
  const [shown, setShown] = useState('search');
  const step = steps.find((s) => s.id === shown)!;
  return (
    <Stack gap={3} style={{ maxWidth: 320 }}>
      {/* a side panel: compact rows, no hairlines; the row whose details are shown below is selected, which adds a
          check at the end and aria-current="true" on its button; the other rows are selected={false}, keeping room
          for the check so nothing shifts */}
      <List aria-label="Steps" plain density="compact" separators={false}>
        {steps.map((s) => (
          <ListItem key={s.id} title={s.title} subtitle={s.subtitle} selected={s.id === shown} onClick={() => setShown(s.id)} />
        ))}
      </List>
      <Text variant="subhead" tone="secondary">Showing {step.title}, {step.subtitle}</Text>
    </Stack>
  );
}
