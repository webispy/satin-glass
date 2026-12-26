import { useState } from 'react';
import { DataTable, Link, type Column } from '@satin-glass/react';

type Row = { id: string; example: string; verdict: string; reason: string };

const rows: Row[] = [
  { id: 'a', example: 'Long table, two units', verdict: 'Pass', reason: 'Both totals match, and the units are named.' },
  { id: 'b', example: 'Date without a year', verdict: 'Fail', reason: 'The answer took last year; the question meant this one.' },
];

const columns: Column<Row>[] = [
  { key: 'example', header: 'Example', width: 240 },
  { key: 'verdict', header: 'Verdict' },
];

export default function Example() {
  const [open, setOpen] = useState<string[]>(['b']);
  return (
    <DataTable aria-label="Verdicts" rows={rows} columns={columns} rowKey={(r) => r.id}
      renderDetail={(r) => <>{r.reason} <Link href="#">Open the run</Link></>}
      /* the row just opened comes last: one open row at a time */
      expanded={open} onExpandedChange={(keys) => setOpen(keys.slice(-1))} />
  );
}
