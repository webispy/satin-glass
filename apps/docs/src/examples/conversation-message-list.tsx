import { useCallback, useState } from 'react';
import { Message, MessageList } from '@satin-glass/react';

type Turn = { id: string; speaker: 'user' | 'assistant'; text: string; at: number };
const start = Date.UTC(2026, 10, 30, 9, 0);
const first: Turn[] = [
  { id: 'm1', speaker: 'user', text: 'Where were we?', at: start },
  { id: 'm2', speaker: 'assistant', text: 'At the list that follows new messages.', at: start + 60_000 },
];
const older: Turn[] = [
  { id: 'm0', speaker: 'assistant', text: 'Hello! What shall we look at?', at: start - 86_400_000 },
];

export default function Example() {
  const [items, setItems] = useState(first);
  const [hasOlder, setHasOlder] = useState(true);
  /* stable: each message is drawn again only when it changes */
  const renderItem = useCallback((m: Turn) => <Message speaker={m.speaker}>{m.text}</Message>, []);
  return (
    /* the list needs a bounded height: here a fixed one; in a flex column, give it flex: 1 and min-block-size: 0 */
    <MessageList
      style={{ height: 240 }}
      items={items}
      itemKey={(m) => m.id}
      renderItem={renderItem}
      /* a date above each day's first message, in the given time zone (default UTC) */
      dateOf={(m) => m.at}
      timeZone="Asia/Seoul"
      /* older messages: a button, and loading near the top; the promise tells the list when it is done */
      hasOlder={hasOlder}
      onLoadOlder={async () => {
        await new Promise((r) => setTimeout(r, 600));
        setItems((xs) => [...older, ...xs]);
        setHasOlder(false);
      }}
    />
  );
}
