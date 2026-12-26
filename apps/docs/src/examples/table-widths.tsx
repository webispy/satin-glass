import { useState } from 'react';
import { DataTable, type Column } from '@satin-glass/react';

type Row = { id: string; run: string; model: string; seconds: number };

const rows: Row[] = [
  { id: 'a', run: 'Nightly regression, long inputs', model: 'small', seconds: 41.2 },
  { id: 'b', run: 'Nightly regression, short inputs', model: 'large', seconds: 96.8 },
];

const columns: Column<Row>[] = [
  { key: 'run', header: 'Run', width: 200, resizable: true, minWidth: 120 },
  { key: 'model', header: 'Model', resizable: true },
  { key: 'seconds', header: 'Seconds', align: 'end', resizable: true },
];

export default function Example() {
  /* the widths by column key: store them with the reader's settings to restore them next time */
  const [widths, setWidths] = useState<Record<string, number>>({});
  return (
    <DataTable aria-label="Runs" rows={rows} columns={columns} rowKey={(r) => r.id}
      columnWidths={widths} onColumnWidthsChange={setWidths} />
  );
}
