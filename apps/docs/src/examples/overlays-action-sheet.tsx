import { useState } from 'react';
import { ActionSheet, Button, Text } from '@satin-glass/react';

export default function Example() {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState('Not sent yet.');
  return (
    <>
      <Button variant="neutral" aria-haspopup="dialog" onClick={() => setOpen(true)}>Share options…</Button>
      {/* choosing a row closes the sheet, then calls its onSelect; the closing row at the foot is there already */}
      <ActionSheet open={open} onClose={() => setOpen(false)} title="Heron Point" message="How would you like to send this place?"
        actions={[
          { label: 'As a link', onSelect: () => setSent('Sent as a link.') },
          { label: 'As a map image', onSelect: () => setSent('Sent as a map image.') },
          { label: 'Take it back', tone: 'danger', onSelect: () => setSent('Taken back.') },
        ]} />
      <Text variant="footnote" tone="secondary" role="status">{sent}</Text>
    </>
  );
}
