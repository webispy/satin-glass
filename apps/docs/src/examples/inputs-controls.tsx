import { useState } from 'react';
import { Slider, Stack, Stepper, Switch } from '@satin-glass/react';

export default function Example() {
  const [offline, setOffline] = useState(true);
  const [radius, setRadius] = useState(5);
  const [guests, setGuests] = useState(2);
  return (
    <Stack gap={4} style={{ maxWidth: 360 }}>
      <Switch label="Offline maps" description="Keep the places you saved on this device"
        checked={offline} onChange={setOffline} />
      <Slider value={radius} onChange={setRadius} min={1} max={20}
        format={(v) => `${v} km`} aria-label="Search radius" />
      <Stepper value={guests} onChange={setGuests} min={1} max={12} label="Guests"
        format={(v) => (v === 1 ? '1 guest' : `${v} guests`)} />
    </Stack>
  );
}
