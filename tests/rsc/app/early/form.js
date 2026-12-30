'use client';
import { useEffect, useState } from 'react';
import { Button, Dialog, NumberField, TextField, ThemeProvider, createTheme } from '@satin-glass/react';

const theme = createTheme({ mode: 'dark', locale: 'en-GB' });

export function Form() {
  const [name, setName] = useState('');
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);   // hydrated: what browser.mjs waits for
  return (
    <ThemeProvider theme={theme} data-early={ready ? 'hydrated' : 'server'}>
      <TextField label="Note" defaultValue="" />
      <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} />
      <NumberField label="Weight" defaultValue={null} />
      <output id="name">{name}</output>
      <Button onClick={() => setOpen(true)}>Delete…</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Delete this?" actions={<Button onClick={() => setOpen(false)}>Cancel</Button>}>It can’t be undone.</Dialog>
    </ThemeProvider>
  );
}
