import { useState } from 'react';
import { Stack, TextField } from '@satin-glass/react';

export default function Example() {
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  /* validation starts when the user first leaves the field, and then follows each edit */
  const invalid = touched && email !== '' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
  return (
    <Stack gap={4} style={{ maxWidth: 360 }}>
      <TextField label="Email" type="email" value={email}
        onChange={(e) => setEmail(e.target.value)} onBlur={() => setTouched(true)}
        clearable onClear={() => setEmail('')}
        helperText="We send the receipt here"
        error={invalid ? 'Enter a valid email address' : undefined} />
      {/* three lines to start, then a line at a time up to six; past six the text scrolls inside */}
      <TextField label="Notes" multiline maxRows={6} placeholder="Directions, parking…" />
    </Stack>
  );
}
