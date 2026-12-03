import { useState } from 'react';
import { AttachmentCard, Chip, Composer, Menu, MenuItem, MenuRadioGroup } from '@satin-glass/react';
import { Cpu } from 'lucide-react';

type Model = 'standard' | 'fast';

export default function Example() {
  const [model, setModel] = useState<Model>('standard');
  const [menu, setMenu] = useState(false);
  const [chip, setChip] = useState<HTMLElement | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [answering, setAnswering] = useState(false);
  return (
    <>
      {/* the least to set: Enter sends (Shift+Enter adds a line), one row growing to eight, named "Message" */}
      <Composer onSend={(text) => console.log('send', text)} />

      {/* two rows, Ctrl/Command+Enter sends; a model chip before the button; pasted or dropped files as cards that
          upload when the message is sent (queued), with their count above the tray; while the answer streams the button is Stop */}
      <Composer
        minRows={2}
        sendKey="mod+enter"
        placeholder="Ask about the files"
        status={answering ? 'streaming' : 'idle'}
        onStop={() => setAnswering(false)}
        onSend={(text) => { console.log('send', text, files); setFiles([]); setAnswering(true); }}
        onFiles={(added) => setFiles((now) => [...now, ...added])}
        hasSendableAttachments={files.length > 0}
        attachmentsSummary={files.length > 0 && `${files.length} ${files.length === 1 ? 'file' : 'files'}`}
        attachments={files.length > 0 && files.map((f, i) => (
          <AttachmentCard key={i} name={f.name} bytes={f.size} mimeType={f.type} status="queued"
            onRemove={() => setFiles((now) => now.filter((x) => x !== f))} />
        ))}
        leading={
          <Chip ref={setChip} icon={<Cpu />} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
            {model === 'fast' ? 'Fast' : 'Standard'}
          </Chip>
        }
      />
      <Menu open={menu} onClose={() => setMenu(false)} anchor={chip} aria-label="Model">
        <MenuRadioGroup value={model} onChange={(m) => setModel(m as Model)}>
          <MenuItem value="standard">Standard</MenuItem>
          <MenuItem value="fast">Fast</MenuItem>
        </MenuRadioGroup>
      </Menu>
    </>
  );
}
