import { useState } from 'react';
import { CodeBlock, KeyValueList, Tag, ToolCall, summarizeToolCallStatuses } from '@satin-glass/react';
import { FolderOpen } from 'lucide-react';

export default function Example() {
  /* times are the app's, in Unix epoch ms (from the server, with clockOffset if this device's clock may be off) */
  const [startedAt] = useState(() => Date.now() - 4_000);
  return (
    <div>
      {/* the least to set: a row with the call's state */}
      <ToolCall name="list_files" status="done" />
      {/* a title in the reader's words first, the tool's own name after it; the tool's icon before the title */}
      <ToolCall name="list_files" title="List folder" icon={<FolderOpen />} status="done" summary="src/components" startedAt={0} endedAt={420} />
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
      {/* stopped: it ran and ended before it finished; unknown: the record does not say how it ended */}
      <ToolCall name="read_file" status="stopped" summary="logs/build.log" startedAt={0} endedAt={3_200} />
      <ToolCall name="run_tests" status="unknown" summary="pnpm test" />
      {/* a narrow panel: wrap lets the whole text be read; trailing describes the call (in a row with details, read
          in its description, not in its name) */}
      <ToolCall wrap name="transfer_to_research_agent" title="#1 triage_agent: Hand off to research_agent" status="done"
        trailing={<Tag>Set by code</Tag>} />
      {/* a group's status and failure count from its runs' statuses ("×3 1 failed") */}
      {(() => {
        const runs = ['done', 'failed', 'running'] as const;
        const g = summarizeToolCallStatuses(runs)!;
        return <ToolCall name="web_search" status={g.status} count={runs.length} failedCount={g.failedCount} />;
      })()}
    </div>
  );
}
