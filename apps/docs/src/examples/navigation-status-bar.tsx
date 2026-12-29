import { useState } from 'react';
import { ScrollArea, StatusBar, StatusButton, StatusDot, StatusItem } from '@satin-glass/react';

const log = `10:42 GET /places/1007 200 18 ms, from the cache, for the list of saved places near Seoul Forest and Hangang Park
10:43 GET /places/1014 200 25 ms`;

export default function Example() {
  const [wrap, setWrap] = useState(false);
  return (
    /* the bar is the last child of the app's shell, under what scrolls. It announces nothing: put aria-live on an item
       whose changes should be heard */
    <div style={{ display: 'flex', flexDirection: 'column', height: 160 }}>
      <ScrollArea fill padding={12} aria-label="Log">
        <pre style={{ margin: 0, whiteSpace: wrap ? 'pre-wrap' : 'pre' }}>{log}</pre>
      </ScrollArea>
      <StatusBar dividers trailing={
        <StatusButton aria-pressed={wrap} onClick={() => setWrap((v) => !v)}>Wrap lines</StatusButton>
      }>
        <StatusItem icon={<StatusDot status="done" />}>Connected</StatusItem>
        <StatusItem>2 requests</StatusItem>
      </StatusBar>
    </div>
  );
}
