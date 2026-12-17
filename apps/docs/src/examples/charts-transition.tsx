import { TransitionGraph } from '@satin-glass/react';

export default function Example() {
  return (
    <TransitionGraph aria-label="Review flow"
      nodes={[{ id: 'plan', label: 'Plan' }, { id: 'write', label: 'Write' }, { id: 'check', label: 'Check' }]}
      edges={[
        { from: 'plan', to: 'write', value: 12 },
        { from: 'write', to: 'check', value: 9 },
        { from: 'check', to: 'write', value: 4 },
      ]} />
  );
}
