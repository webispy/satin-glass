import { useState } from 'react';
import { AppBar, IconButton, List, ListItem } from '@satin-glass/react';
import { Plus } from 'lucide-react';

export default function Example() {
  const [places, setPlaces] = useState(['Hangang Park', 'Seoul Forest', 'Naksan Park', 'Haneul Park', 'Seokchon Lake', 'Olympic Park']);
  /* transparentAtTop: the bar turns to glass once something scrolls under it. It watches the window; give scrollTarget
     when something else scrolls, as this box does */
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  return (
    <div ref={setBox} tabIndex={0} role="region" aria-label="Favourites" style={{ height: 280, overflow: 'auto' }}>
      {/* level: the title is a heading, 1 unless set; 2 or deeper where the page has a title above it */}
      <AppBar title="Favourites" level={3} transparentAtTop scrollTarget={box}
        trailing={<IconButton icon={<Plus />} label="Add place" onClick={() => setPlaces((p) => [`New place ${p.length + 1}`, ...p])} />} />
      <div style={{ padding: 12 }}>
        <List>{places.map((p) => <ListItem key={p} title={p} />)}</List>
      </div>
    </div>
  );
}
