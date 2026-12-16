import { Heatmap } from '@satin-glass/react';

const scores = [
  { model: 'Model A', reasoning: 82, coding: 74, maths: 61, translation: 88 },
  { model: 'Model B', reasoning: 77, coding: 88, maths: 70, translation: 72 },
  { model: 'Model C', reasoning: 64, coding: 58, maths: null, translation: 80 },
];

export default function Example() {
  return (
    <Heatmap aria-label="Benchmark scores" data={scores} y="model"
      columns={[
        { key: 'reasoning', label: 'Reasoning' },
        { key: 'coding', label: 'Coding' },
        { key: 'maths', label: 'Maths' },
        { key: 'translation', label: 'Translation' },
      ]} />
  );
}
