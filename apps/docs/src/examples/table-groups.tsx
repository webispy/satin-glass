import { DataTable, type Column } from '@satin-glass/react';

type Run = { id: string; name: string; project: string; seconds: number };

const runs: Run[] = [
  { id: 'a', name: 'Refund policy answer', project: 'Support', seconds: 48 },
  { id: 'b', name: 'Weekly sales summary', project: 'Reports', seconds: 22 },
  { id: 'c', name: 'Delivery delay answer', project: 'Support', seconds: 31 },
];

const columns: Column<Run>[] = [
  { key: 'name', header: 'Run', width: 240, sortable: true },
  { key: 'seconds', header: 'Seconds', align: 'end', sortable: true },
];

/* one function, not a new one at each render */
const project = (r: Run) => r.project;

export default function Example() {
  return <DataTable aria-label="Runs by project" rows={runs} columns={columns} rowKey={(r) => r.id} groupBy={project} defaultCollapsedGroups={['Reports']} />;
}
