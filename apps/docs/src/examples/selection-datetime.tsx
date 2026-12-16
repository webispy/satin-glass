import { useState } from 'react';
import { DateTimePicker, Stack, toDateTimeString } from '@satin-glass/react';

export default function Example() {
  /* "2026-12-24T18:30": a wall-clock date and time with no time zone; turn it into an instant in the time zone you mean */
  const [departure, setDeparture] = useState<string | null>(null);
  return (
    <Stack gap={4} style={{ maxWidth: 360 }}>
      {/* from now, in 5-minute steps; stays empty until a day is picked */}
      <DateTimePicker label="Departure" value={departure} onChange={setDeparture}
        min={toDateTimeString(new Date())} minuteStep={5} name="departure" required />
    </Stack>
  );
}
