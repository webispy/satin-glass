import { useState } from 'react';
import { describeWeekdays, Stack, Text, WeekdayPicker } from '@satin-glass/react';

export default function Example() {
  /* 0 is Sunday, whichever day the week starts on */
  const [days, setDays] = useState([1, 2, 3, 4, 5]);
  return (
    <Stack gap={2}>
      <WeekdayPicker aria-label="Repeat on" value={days} onChange={setDays} weekStartsOn={1} />
      {/* the days in words: "Weekdays", "Mon, Wed, Fri" */}
      <Text variant="footnote" tone="secondary">Repeat: {describeWeekdays(days, { locale: 'en-GB' })}</Text>
    </Stack>
  );
}
