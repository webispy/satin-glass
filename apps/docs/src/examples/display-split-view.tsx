import { Button, SplitView, useSplitView } from '@satin-glass/react';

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

/* each pane is a column; what scrolls is a scroll area of its own. Inside a rounded panel it stops short of the
   corners, so they do not cut its scrollbar: 4 px at the sides, 6 px at a rounded end */
const scroll = (top: boolean) => ({ flex: 1, minHeight: 0, overflow: 'auto', margin: `${top ? 6 : 0}px 4px 6px`, padding: 12 });

export default function Example() {
  return (
    <div style={{ height: 320 }}>
      <SplitView variant="panels" resizable breakpoint={640} style={{ height: '100%' }}
        sideLabel="Details" side={<div style={scroll(true)}>Details</div>}>
        <Header />
        <div style={scroll(false)}>Messages</div>
      </SplitView>
    </div>
  );
}
