import { useState } from 'react';
import { Stack, Text, TimeWheel } from '@satin-glass/react';

export default function Example() {
  const [time, setTime] = useState('07:30');
  return (
    /* the wheels in the page itself, with no field to open: onChange is called as each one comes to rest */
    <Stack gap={2} style={{ maxWidth: 320 }}>
      <TimeWheel aria-label="Alarm time" value={time} onChange={setTime} minuteStep={5} />
      <Text variant="footnote" tone="secondary">Alarm at {time}</Text>
    </Stack>
  );
}
