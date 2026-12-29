import { useState } from 'react';
import { IconButton, Message, MessageCopyButton, VariantPager } from '@satin-glass/react';
import { RotateCcw } from 'lucide-react';

export default function Example() {
  /* the app holds every version of the answer and tracks which one is shown; the pager only asks for another */
  const [versions, setVersions] = useState(['The first answer.', 'A second try, after Retry.']);
  const [shown, setShown] = useState(2);
  const [writing, setWriting] = useState(false);
  const retry = () => {
    setWriting(true);
    setVersions((v) => [...v, '']);
    setShown(versions.length + 1);   /* a new version is shown while it is being written; the pager does not announce it */
    setTimeout(() => { setVersions((v) => [...v.slice(0, -1), 'A third try.']); setWriting(false); }, 1200);
  };
  const text = versions[shown - 1];
  return (
    <Message speaker="assistant"
      actions={<>
        {/* first in an answer's actions; unavailable while a version is being written */}
        <VariantPager version={shown} versionCount={versions.length} onVersionChange={setShown} disabled={writing} />
        <MessageCopyButton copyText={text} />
        <IconButton size="sm" label="Retry" icon={<RotateCcw />} disabled={writing} onClick={retry} />
      </>}>
      {text || '…'}
    </Message>
  );
}
