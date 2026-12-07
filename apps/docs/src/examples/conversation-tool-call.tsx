import { useState } from 'react';
import { CodeBlock, KeyValueList, ToolCall } from '@satin-glass/react';

export default function Example() {
  /* times are the app's, in Unix epoch ms (from the server, with clockOffset if this device's clock may be off) */
  const [startedAt] = useState(() => Date.now() - 4_000);
  return (
    <div>
      {/* the least to set: a row with the call's state */}
      <ToolCall name="list_files" status="done" />
      {/* with details: closed until opened; the arguments and the result with their own times */}
      <ToolCall name="read_file" status="done" summary="src/app.ts" startedAt={0} endedAt={380}
        input={{ content: <CodeBlock label="JSON" code={'{ "path": "src/app.ts" }'} />, durationMs: 12 }}
        output={{ content: <CodeBlock label="JSON" code={'{ "bytes": 2048 }'} />, durationMs: 368 }}>
        <KeyValueList density="compact" items={[{ label: 'Requested by', value: 'Model call 3' }, { label: 'Ran on', value: 'sandbox-2' }]} />
      </ToolCall>
      {/* running: a clock from startedAt */}
      <ToolCall name="run_tests" status="running" summary="pnpm test" startedAt={startedAt} />
      {/* repeated calls of one tool: the group's own status and count, the calls inside */}
      <ToolCall name="search" status="done" count={2} summary="tool call" startedAt={0} endedAt={1_240}>
        <ToolCall name="search" status="done" summary="tool call" startedAt={0} endedAt={610} />
        <ToolCall name="search" status="done" summary="status dot" startedAt={630} endedAt={1_240} />
      </ToolCall>
      <ToolCall name="git_push" status="failed" summary="origin main" startedAt={0} endedAt={2_400} error="Rejected: the branch has moved on. Pull first." />
      {/* skipped: it never began */}
      <ToolCall name="deploy" status="skipped" summary="Stopped before it ran" />
    </div>
  );
}
