import { useState } from 'react';
import { TimePicker } from '@satin-glass/react';

export default function Example() {
  /* "HH:mm", 24-hour, whatever clock the locale shows; null while empty */
  const [start, setStart] = useState<string | null>(null);
  return (
    <TimePicker label="Meeting starts" value={start} onChange={setStart} minuteStep={5} openTo="09:00"
      clearable onClear={() => setStart(null)} helperText="In 5-minute steps" name="start" style={{ maxWidth: 360 }} />
  );
}
