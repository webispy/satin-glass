import { Card, CardBody, List, ListItem, Text } from '@satin-glass/react';
import { useState, type CSSProperties } from 'react';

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
    <Card style={{ maxWidth: 320 }}>
      <CardBody>
        <Text variant="headline" as="h3">Steps</Text>
        {/* a side panel: compact rows, no hairlines; the row whose details are shown below is selected, which adds a
            check at the end and aria-current="true" on its button; the other rows are selected={false}, keeping room
            for the check so nothing shifts. The card already pads its content, so --sg-list-inset (16 px unless set)
            is 0px: the rows' text lines up with the heading */}
        <List aria-label="Steps" plain density="compact" separators={false} style={{ '--sg-list-inset': '0px' } as CSSProperties}>
          {steps.map((s) => (
            <ListItem key={s.id} title={s.title} subtitle={s.subtitle} selected={s.id === shown} onClick={() => setShown(s.id)} />
          ))}
        </List>
        <Text variant="subhead" tone="secondary">Showing {step.title}, {step.subtitle}</Text>
      </CardBody>
    </Card>
  );
}
