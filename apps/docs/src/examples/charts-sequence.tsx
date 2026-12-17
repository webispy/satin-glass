import { SequenceChart } from '@satin-glass/react';

export default function Example() {
  return (
    <SequenceChart aria-label="Order lookup"
      lifelines={[{ id: 'app', label: 'App' }, { id: 'api', label: 'Orders API' }, { id: 'db', label: 'Database' }]}
      messages={[
        { id: 'q', from: 'app', to: 'api', label: 'GET /orders/42', exchange: 'lookup' },
        { id: 'r', from: 'api', to: 'db', label: 'select order 42', exchange: 'lookup' },
        { id: 'rr', from: 'db', to: 'api', label: '1 row', reply: true, exchange: 'lookup' },
        { id: 'qr', from: 'api', to: 'app', label: '200 OK', reply: true, exchange: 'lookup' },
      ]} />
  );
}
