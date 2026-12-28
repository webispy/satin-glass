import { RibbonChart, RibbonHeader, RibbonRow } from '@satin-glass/react';

const items = [
  { id: 'build', laneId: 'build', columnId: '1', label: 'Build', rows: [{ id: 'bundle', text: 'Bundle, 1.8 MB' }] },
  { id: 'test', laneId: 'test', columnId: '2', label: 'Test', rows: [{ id: 'in', tone: 'carried', text: 'Bundle' }, { id: 'out', tone: 'returned', text: '412 passed' }] },
  { id: 'ship', laneId: 'build', columnId: '3', label: 'Ship', rows: [{ id: 'in', tone: 'carried', text: 'Bundle' }, { id: 'report', tone: 'added', text: 'Test report' }] },
] as const;

export default function Example() {
  return (
    <RibbonChart aria-label="Release 214"
      lanes={[{ id: 'build', label: 'Build' }, { id: 'test', label: 'Test' }]}
      columns={[{ id: '1', label: '10:02' }, { id: '2', label: '10:03' }, { id: '3', label: '10:05' }]}
      items={items} detail="summary"
      ribbons={[
        { id: 'a', from: { itemId: 'build', rowId: 'bundle' }, to: { itemId: 'test', rowId: 'in' }, label: 'The bundle' },
        { id: 'b', from: { itemId: 'build', rowId: 'bundle' }, to: { itemId: 'ship', rowId: 'in' }, label: 'The bundle' },
        { id: 'c', from: { itemId: 'test', rowId: 'out' }, to: { itemId: 'ship', rowId: 'report' }, label: 'The test report', variant: 'returned' },
      ]}
      renderItem={(item) => (
        <>
          <RibbonHeader>{item.label}</RibbonHeader>
          {item.rows.map((row) => <RibbonRow key={row.id} rowId={row.id} tone={'tone' in row ? row.tone : undefined}>{row.text}</RibbonRow>)}
        </>
      )} />
  );
}
