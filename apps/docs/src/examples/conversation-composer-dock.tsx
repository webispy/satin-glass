import { useCallback, useState } from 'react';
import { Chip, Composer, ComposerDock, Message, MessageList, Text } from '@satin-glass/react';

type Turn = { id: number; speaker: 'user' | 'assistant'; text: string };
const first: Turn[] = [
  { id: 1, speaker: 'user', text: 'Can the composer float over the messages?' },
  { id: 2, speaker: 'assistant', text: 'Yes: put the list in a ComposerDock and pass the composer to it.' },
];

export default function Example() {
  const [turns, setTurns] = useState(first);
  const send = (text: string) => setTurns((xs) => [...xs, { id: xs.length + 1, speaker: 'user', text }]);
  /* stable: each message is drawn again only when it changes */
  const renderItem = useCallback((m: Turn) => <Message speaker={m.speaker}>{m.text}</Message>, []);
  return (
    /* the dock needs a bounded height, as the list does: here a fixed one; in a flex column, flex: 1 1 0 (keep its
       default min-block-size, so a tall composer grows the dock instead of being cut off) */
    <ComposerDock
      style={{ height: 420 }}
      /* 16 px under the notice (default 12), and no wider than 560 px on a wide screen (default 768) */
      bottomInset={16}
      maxWidth={560}
      /* over the card: hidden while the list is scrolled up, where Jump to latest takes its place */
      above={<Chip onClick={() => send('And on a phone?')}>And on a phone?</Chip>}
      composer={<Composer onSend={send} />}
      /* under the card: always shown */
      below={<Text variant="footnote" tone="secondary" style={{ textAlign: 'center' }}>Answers can be wrong.</Text>}
    >
      <MessageList items={turns} itemKey={(m) => m.id} renderItem={renderItem} />
    </ComposerDock>
  );
}
