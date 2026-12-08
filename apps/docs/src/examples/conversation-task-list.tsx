import { useState } from 'react';
import { TaskItem, TaskList, ToolCall } from '@satin-glass/react';

export default function Example() {
  /* times are the app's, in Unix epoch ms (from the server, with clockOffset if this device's clock may be off) */
  const [startedAt] = useState(() => Date.now() - 41_000);
  const [selected, setSelected] = useState('fix');
  /* a step the app shows the details of: give every step `selected` and `onClick`; each has its own key */
  const step = (key: string) => ({ selected: selected === key, onClick: () => setSelected(key) });
  return (
    <TaskList aria-label="Plan">
      <TaskItem key="read" {...step('read')} title="Read the repository" status="done" startedAt={0} endedAt={12_000}>
        {/* what the step did: its tool calls, each opening and folding on its own */}
        <ToolCall name="read_file" status="done" count={2} summary="README.md" startedAt={0} endedAt={1_200} />
      </TaskItem>
      <TaskItem key="fix" {...step('fix')} title="Write the fix" status="running" startedAt={startedAt} description="2 of 5 files" />
      <TaskItem key="ask" {...step('ask')} title="Ask before pushing" status="waiting" startedAt={startedAt} />
      <TaskItem key="test" {...step('test')} title="Run the tests" />
      <TaskItem key="deploy" {...step('deploy')} title="Deploy" status="skipped" />
      {/* from a record: stopped before it finished, and one the record does not say how it ended */}
      <TaskItem key="lint" {...step('lint')} title="Lint" status="stopped" startedAt={0} endedAt={8_000} description="Stopped by you" />
      <TaskItem key="notes" {...step('notes')} title="Write the release notes" status="unknown" />
    </TaskList>
  );
}
