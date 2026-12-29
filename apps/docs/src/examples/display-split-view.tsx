import { Button, ScrollArea, SplitView, useSplitView } from '@satin-glass/react';

/* the button that opens the side pane shows only while the panes are not side by side */
function Header() {
  const { narrow, setOpen } = useSplitView();
  return (
    <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 12 }}>
      <strong>Chat</strong>
      {narrow && <Button size="sm" aria-haspopup="dialog" onClick={() => setOpen(true)}>Show details</Button>}
    </header>
  );
}

/* each pane is a column; <ScrollArea fill> takes what its header leaves and scrolls, its scrollbar clear of the
   pane's rounded corners */
export default function Example() {
  return (
    <div style={{ height: 320 }}>
      <SplitView variant="panels" resizable breakpoint={640} style={{ height: '100%' }}
        sideLabel="Details" side={<ScrollArea fill padding={12} aria-label="Details">Details</ScrollArea>}>
        <Header />
        <ScrollArea fill padding={12} aria-label="Messages">Messages</ScrollArea>
      </SplitView>
    </div>
  );
}
