import { useState } from 'react';
import { DatePicker, Stack } from '@satin-glass/react';

export default function Example() {
  const [birth, setBirth] = useState<Date | null>(null);
  const [visit, setVisit] = useState<Date | null>(null);
  const today = new Date();
  /* three months on, kept in its month: 30 November gives the end of February, not March */
  const lastOfMonth = new Date(today.getFullYear(), today.getMonth() + 4, 0);
  const inThreeMonths = new Date(today.getFullYear(), today.getMonth() + 3, Math.min(today.getDate(), lastOfMonth.getDate()));
  return (
    <Stack gap={4} style={{ maxWidth: 360 }}>
      {/* a date long past: open on the year, in a decade people are likely to pick */}
      <DatePicker label="Date of birth" value={birth} onChange={setBirth}
        openTo="year" defaultMonth={new Date(1990, 0, 1)} min={new Date(1920, 0, 1)} max={today} name="birth" />
      {/* only weekdays, from today up to three months ahead; optional, so it can be cleared */}
      <DatePicker label="Visit date" weekStartsOn={1} value={visit} onChange={setVisit}
        clearable onClear={() => setVisit(null)}
        min={today} max={inThreeMonths} isDateDisabled={(d) => d.getDay() === 0 || d.getDay() === 6}
        helperText="Weekdays, within 3 months" name="visit" />
    </Stack>
  );
}
