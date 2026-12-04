import { useState } from 'react';
import { Button, Menu, MenuItem, MenuRadioGroup, MenuSeparator, Popover, Stack, Text } from '@satin-glass/react';
import { Bike, Car, Copy, Footprints, Info } from 'lucide-react';

export default function Example() {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [mode, setMode] = useState('walk');
  const [info, setInfo] = useState(false);
  const [infoAnchor, setInfoAnchor] = useState<HTMLButtonElement | null>(null);
  return (
    <>
      <Button ref={setAnchor} variant="tinted" startIcon={<Footprints />}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>Directions</Button>
      <Menu open={open} onClose={() => setOpen(false)} anchor={anchor} aria-label="Directions">
        {/* one of these is chosen: radios in one group, each item naming its value */}
        <MenuRadioGroup label="Travel mode" value={mode} onChange={setMode}>
          <MenuItem icon={<Footprints />} value="walk">Walk</MenuItem>
          <MenuItem icon={<Bike />} value="cycle">Cycle</MenuItem>
          <MenuItem icon={<Car />} value="drive" hint="12 min">Drive</MenuItem>
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuItem icon={<Copy />} onSelect={() => navigator.clipboard?.writeText('Heron Point')}>Copy address</MenuItem>
      </Menu>
      <Button ref={setInfoAnchor} variant="tinted" startIcon={<Info />}
        aria-haspopup="dialog" aria-expanded={info} onClick={() => setInfo((v) => !v)}>Info</Button>
      {/* 360 px wide, and narrower on a screen too small for that and 12 px each side */}
      <Popover open={info} onClose={() => setInfo(false)} anchor={infoAnchor} width={360} aria-label="About this place">
        <Stack gap={2}>
          <Text variant="headline">Heron Point</Text>
          <Text variant="subhead" tone="secondary">A lookout at the end of the coastal path. Busiest half an hour before sunset.</Text>
        </Stack>
      </Popover>
    </>
  );
}
