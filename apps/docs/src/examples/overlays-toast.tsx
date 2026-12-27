import { Button, Stack, useToast } from '@satin-glass/react';

/* the app is wrapped in <Toaster> once, at its root: <ThemeProvider theme={theme}><Toaster>…</Toaster></ThemeProvider>.
   useToast() works anywhere inside it; outside it, a toast is not shown */
export default function Example() {
  const toast = useToast();
  return (
    <Stack direction="row" gap={2} wrap>
      <Button variant="neutral" onClick={() => toast({ title: 'Offline map downloaded', description: 'Seoul · 312 MB', tone: 'success' })}>
        Show a toast
      </Button>
      <Button variant="neutral" onClick={() => toast({ title: 'Connection lost', tone: 'danger', action: { label: 'Try again', onClick: () => {} } })}>
        Error with an action
      </Button>
    </Stack>
  );
}
