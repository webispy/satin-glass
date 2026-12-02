import { useState } from 'react';
import { Button, Menu, MenuItem, MenuRadioGroup, MenuSeparator } from '@satin-glass/react';
import { Bike, Car, Copy, Footprints } from 'lucide-react';

export default function Example() {
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [mode, setMode] = useState('walk');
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
    </>
  );
}
