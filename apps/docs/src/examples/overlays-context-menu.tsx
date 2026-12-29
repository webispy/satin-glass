import { useState } from 'react';
import { Card, CardBody, ContextMenu, MenuItem, MenuSeparator, Text } from '@satin-glass/react';

export default function Example() {
  const [last, setLast] = useState('Right-click or long-press the card, or press Shift+F10 on it.');
  return (
    <>
      {/* one child that takes the focus, so the keyboard can open the menu too. Not everyone finds this menu: offer its
          actions somewhere else as well */}
      <ContextMenu aria-label="Sunset Hill" menu={<>
        <MenuItem onSelect={() => setLast('Shared.')}>Share</MenuItem>
        <MenuItem onSelect={() => setLast('Added to favourites.')}>Add to favourites</MenuItem>
        <MenuSeparator />
        <MenuItem tone="danger" onSelect={() => setLast('Deleted.')}>Delete</MenuItem>
      </>}>
        <Card interactive style={{ width: 240 }} onClick={() => setLast('Opened.')}>
          <CardBody>
            <Text variant="headline" as="span">Sunset Hill</Text>
            <Text variant="subhead" tone="secondary" as="span">2.4 km</Text>
          </CardBody>
        </Card>
      </ContextMenu>
      <Text variant="footnote" tone="secondary" role="status">{last}</Text>
    </>
  );
}
