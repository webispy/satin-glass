import { useRef, useState } from 'react';
import { AttachmentCard, MediaViewer, Stack } from '@satin-glass/react';

/* any small picture works as the thumbnail; the viewer shows the full-size one */
const photo = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 120 90"><defs><linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="#ffb37a"/><stop offset="1" stop-color="#6f5bbf"/></linearGradient></defs><rect width="120" height="90" fill="url(#s)"/><circle cx="80" cy="38" r="10" fill="#ffe7b0"/><path d="M0 66 30 48 54 60 84 42 120 56V90H0z" fill="#2c2350"/></svg>')}`;

const notes = 'Bring the site plans and the survey photos.\n';

export default function Example() {
  const [open, setOpen] = useState(false);
  const tile = useRef<HTMLElement>(null);
  return (
    <Stack gap={2} style={{ maxWidth: 280 }}>
      {/* nothing set: the name, and the type from its extension ("PDF"); no buttons, nothing to press */}
      <AttachmentCard name="report.pdf" />
      {/* a link to the file (here a file made on the spot), with its size (decimal units, in the locale) and a Remove
          button */}
      <AttachmentCard name="notes.txt" bytes={notes.length} href={`data:text/plain;charset=utf-8,${encodeURIComponent(notes)}`} download onRemove={() => {}} />
      {/* a picture: its thumbnail in the tile, and the app's viewer opening out of it */}
      <AttachmentCard name="Sunrise.jpg" mimeType="image/jpeg" bytes={2_400_000} thumbnailSrc={photo} thumbnailRef={tile}
        onOpen={() => setOpen(true)} onRemove={() => {}} />
      <MediaViewer open={open} onClose={() => setOpen(false)} getOrigin={() => tile.current}
        items={[{ src: photo, alt: 'Sunrise over the hills', width: 1200, height: 900 }]} />
      {/* queued: picked, to upload when the message is sent ("Uploads when sent · 1.24 MB"); Remove takes it away */}
      <AttachmentCard name="floor-plan.pdf" bytes={1_240_000} status="queued" onRemove={() => {}} />
      {/* uploading: the percentage below the name and a bar along the bottom edge; Cancel stops it */}
      <AttachmentCard name="site-survey.mp4" bytes={48_200_000} status="uploading" progress={0.42} onCancel={() => {}} />
      {/* failed: why, then Retry and Remove (two separate things: send it again, or take it away) */}
      <AttachmentCard name="budget-2027.xlsx" status="error" error="The connection was lost." onRetry={() => {}} onRemove={() => {}} />
    </Stack>
  );
}
