import { useState } from 'react';
import { Avatar, IconButton, Message, MessageCopyButton, Prose } from '@satin-glass/react';
import { ThumbsDown, ThumbsUp } from 'lucide-react';

const answer = 'Two options fit: **Prose** for rich text, **CodeBlock** for code to copy.';

export default function Example() {
  /* the app keeps the feedback: one of two pressed buttons, or none (pressing the pressed one clears it) */
  const [vote, setVote] = useState<'up' | 'down' | null>(null);
  return (
    <>
      {/* the least to set: the person's own message, a bubble at the end, named "You" */}
      <Message speaker="user">How do I show an answer with a table in it?</Message>
      {/* an answer: open text with its author, the time, and the app's actions (the copy button copies the Markdown) */}
      <Message speaker="assistant" author="Assistant" avatar={<Avatar size={24} />} time={<time dateTime="2026-11-30T10:42">10:42</time>}
        actions={<>
          <MessageCopyButton copyText={answer} />
          <IconButton size="sm" label="Good answer" icon={<ThumbsUp />} aria-pressed={vote === 'up'} onClick={() => setVote(vote === 'up' ? null : 'up')} />
          <IconButton size="sm" label="Bad answer" icon={<ThumbsDown />} aria-pressed={vote === 'down'} onClick={() => setVote(vote === 'down' ? null : 'down')} />
        </>}>
        <Prose size="sm"><p>Two options fit: <strong>Prose</strong> for rich text, <strong>CodeBlock</strong> for code to copy.</p></Prose>
      </Message>
      {/* not sent: "Not sent" under the bubble, with Retry */}
      <Message speaker="user" status="failed" onRetry={() => {}}>Thanks!</Message>
      <Message speaker="system">Conversation renamed to “Rich text”</Message>
    </>
  );
}
