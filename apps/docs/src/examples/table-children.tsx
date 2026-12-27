import { DataTable, type Column } from '@satin-glass/react';

type Run = { id: string; name: string; seconds: number; steps?: Run[] };

const runs: Run[] = [
  { id: 'a', name: 'Refund policy answer', seconds: 48, steps: [
    { id: 'a1', name: 'Search the documents', seconds: 33 },
    { id: 'a2', name: 'Write the answer', seconds: 15 },
  ] },
  { id: 'b', name: 'Title suggestion', seconds: 3 },
];

const columns: Column<Run>[] = [
  { key: 'name', header: 'Run', width: 240, sortable: true },
  { key: 'seconds', header: 'Seconds', align: 'end', sortable: true },
];

/* one function, not a new one at each render */
const steps = (r: Run) => r.steps;

export default function Example() {
  return <DataTable aria-label="Runs" rows={runs} columns={columns} rowKey={(r) => r.id} childRows={steps} defaultOpenRows={['a']} />;
}
