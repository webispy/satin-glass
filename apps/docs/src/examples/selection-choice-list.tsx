import { useState } from 'react';
import { ChoiceList, ListSection, Stack } from '@satin-glass/react';

export default function Example() {
  const [units, setUnits] = useState('km');
  const [alerts, setAlerts] = useState<string[]>(['closures']);
  return (
    <Stack gap={4} style={{ maxWidth: 360 }}>
      {/* the section's header is only seen: the list takes its own name */}
      <ListSection header="Units">
        <ChoiceList aria-label="Units" value={units} onChange={setUnits} options={[
          { value: 'km', label: 'Kilometres' },
          { value: 'mi', label: 'Miles' },
        ]} />
      </ListSection>
      {/* multiple: the value is an array, and each row a checkbox */}
      <ListSection header="Tell me about">
        <ChoiceList multiple aria-label="Tell me about" value={alerts} onChange={setAlerts} options={[
          { value: 'closures', label: 'Closures', description: 'Paths and places I have saved' },
          { value: 'weather', label: 'Weather warnings' },
          { value: 'news', label: 'News', trailing: 'Weekly' },
        ]} />
      </ListSection>
    </Stack>
  );
}
