import { KeyValueList, Stack, Tag } from '@satin-glass/react';

export default function Example() {
  return (
    <Stack gap={4} style={{ maxWidth: 480 }}>
      {/* nothing set: a surface as List's, 44 px rows, the label column as wide as the longest label */}
      <KeyValueList aria-label="Place" items={[
        { label: 'Address', value: '12 Harbour Road, Busan' },
        { label: 'Opening hours', value: '10:00–21:00, closed on Mondays' },
        { label: 'Phone', value: null },
      ]} />
      {/* an inspector: compact rows, values in monospace, a copy button on each row with something to copy */}
      <KeyValueList aria-label="Request" density="compact" mono copyable labelWidth={120} items={[
        { id: 'id', label: 'Request ID', value: 'req_4f9c2a7e1b83d605' },
        { id: 'trace', label: 'Trace', value: '00-9a1f3c7e5b2d4086a1c3e5f7b9d1f3a5-7c2e4a6b8d0f1e3a-01', overflow: 'truncate' },
        { id: 'ms', label: 'Duration', value: '182 ms', copyText: '182', mono: false },
        /* a node value is copied only with copyText */
        { id: 'status', label: 'Status', value: <Tag tone="success">200 OK</Tag>, copyText: '200', mono: false },
      ]} />
    </Stack>
  );
}
