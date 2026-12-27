import { Card, CardHeader, ScrollArea } from '@satin-glass/react';

const notes = Array.from({ length: 12 }, (_, i) => `Note ${i + 1}: the beds by the wall need water every other day.`);

/* the card is 240 px high at most; the area takes what its header leaves */
export default function Example() {
  return (
    <Card style={{ maxHeight: 240 }}>
      <CardHeader title="Notes" />
      <ScrollArea fill padding={16} aria-label="Notes">
        {notes.map((n) => <p key={n} style={{ margin: '0 0 8px' }}>{n}</p>)}
      </ScrollArea>
    </Card>
  );
}
