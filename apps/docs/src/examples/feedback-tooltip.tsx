import { useState } from 'react';
import { IconButton, Stack, Text, Tooltip } from '@satin-glass/react';
import { Bold, Italic } from 'lucide-react';

export default function Example() {
  const [bold, setBold] = useState(false);
  const [italic, setItalic] = useState(false);
  return (
    <Stack gap={2}>
      {/* a tooltip describes its control and does not name it, so each button keeps its label. Touch shows no tooltip:
          put nothing essential in one */}
      <Stack direction="row" gap={2} role="group" aria-label="Text style">
        <Tooltip content="Sets the whole note in bold">
          <IconButton icon={<Bold />} label="Bold" aria-pressed={bold} onClick={() => setBold((v) => !v)} />
        </Tooltip>
        <Tooltip content="Sets the whole note in italics" placement="bottom">
          <IconButton icon={<Italic />} label="Italic" aria-pressed={italic} onClick={() => setItalic((v) => !v)} />
        </Tooltip>
      </Stack>
      <Text style={{ fontWeight: bold ? 700 : undefined, fontStyle: italic ? 'italic' : undefined }}>Water the herbs in the morning.</Text>
    </Stack>
  );
}
