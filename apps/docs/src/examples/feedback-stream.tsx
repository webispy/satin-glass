import { useEffect, useRef, useState } from 'react';
import { Button, Stack, StreamingCaret, StreamStatus, Text, Thinking, type StreamState } from '@satin-glass/react';

const answer = 'For a team of five, the Team plan costs less than five Personal plans and adds shared folders.';

export default function Example() {
  const [state, setState] = useState<StreamState>('idle');
  const [answerId, setAnswerId] = useState(0);
  const [thinking, setThinking] = useState<{ startedAt: number; endedAt?: number } | null>(null);
  const [shown, setShown] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const ask = () => {
    clearTimeout(timer.current);
    setAnswerId((n) => n + 1);
    setState('streaming');
    setShown('');
    const startedAt = Date.now();
    setThinking({ startedAt });
    /* a stand-in for the model: thinks for 3 seconds, then writes a word at a time */
    timer.current = setTimeout(() => {
      setThinking({ startedAt, endedAt: Date.now() });
      const words = answer.match(/\S+\s*/g)!;
      const write = (i: number) => {
        setShown(words.slice(0, i).join(''));
        if (i < words.length) timer.current = setTimeout(() => write(i + 1), 80);
        else setState('done');
      };
      write(0);
    }, 3000);
  };
  const stop = () => {
    clearTimeout(timer.current);
    setThinking((t) => (t && !t.endedAt ? { ...t, endedAt: Date.now() } : t));
    setState('stopped');
  };

  return (
    <Stack gap={3}>
      {/* one status region for the whole conversation, outside the list of messages */}
      <StreamStatus state={state} answerId={answerId} />
      <Stack direction="row" gap={2}>
        <Button size="sm" onClick={ask}>Ask</Button>
        <Button size="sm" variant="neutral" onClick={stop} disabled={state !== 'streaming'}>Stop</Button>
      </Stack>
      {thinking && (
        <Thinking key={answerId} active={!thinking.endedAt} startedAt={thinking.startedAt} endedAt={thinking.endedAt}>
          <Text variant="subhead" tone="secondary">Comparing the Team plan with five Personal plans.</Text>
        </Thinking>
      )}
      {thinking?.endedAt && (
        /* reserve one line of height while nothing has arrived: the caret takes no room */
        <Text style={{ minHeight: '1lh' }}>
          {shown}
          {/* at the end of what has arrived, while it is still arriving */}
          {state === 'streaming' && <StreamingCaret />}
        </Text>
      )}
    </Stack>
  );
}
