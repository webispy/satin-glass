import { DiffView, diffLines, type DiffRow } from '@satin-glass/react';

const before = 'server:\n  port: 5173\n  open: true\n';
const after = 'server:\n  port: 5173\n  strictPort: true\n';

/* the app marks the rows itself when its items have a place rather than lines: here a list compared by position */
const rows: DiffRow[] = [
  { kind: 'same', text: 'system prompt', beforeNumber: 0, afterNumber: 0 },
  { kind: 'changed', before: 'tool result (cached)', after: 'tool result', beforeNumber: 1, afterNumber: 1 },
  { kind: 'added', after: 'assistant reply', afterNumber: 2 },
];

export default function Example() {
  return (
    <>
      {/* two texts: diffLines compares them line by line; context folds unchanged runs longer than 3 lines either side */}
      <DiffView rows={diffLines(before, after)} label="server.yaml" context={3} showWrapToggle />
      {/* rows the app marks, with words of its own for the sides and the numbers */}
      <DiffView rows={rows} label="messages" labels={{ before: 'Request 41', after: 'Request 42', position: 'Position' }} />
    </>
  );
}
