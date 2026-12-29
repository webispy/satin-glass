import { useState } from 'react';
import { Button, Sheet, TextField } from '@satin-glass/react';

export default function Example() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('Heron Point');
  const [draft, setDraft] = useState(name);
  return (
    <>
      <Button variant="filled" aria-haspopup="dialog" onClick={() => { setDraft(name); setOpen(true); }}>Edit {name}</Button>
      {/* onClose: Escape, the scrim and a swipe down; each drops the draft, as Cancel does. The focus starts on the
          field marked data-autofocus, or else on the first control, Cancel */}
      <Sheet open={open} onClose={() => setOpen(false)} title="Edit place"
        leading={<Button variant="plain" onClick={() => setOpen(false)}>Cancel</Button>}
        trailing={<Button variant="plain" onClick={() => { setName(draft); setOpen(false); }}>Done</Button>}>
        <TextField label="Name" value={draft} onChange={(e) => setDraft(e.target.value)} data-autofocus />
      </Sheet>
    </>
  );
}
