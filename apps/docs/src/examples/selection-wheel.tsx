import { useState } from 'react';
import { Wheel, WheelGroup } from '@satin-glass/react';

type Unit = 'min' | 'hour' | 'day';

export default function Example() {
  const [count, setCount] = useState(10);
  const [unit, setUnit] = useState<Unit>('min');
  return (
    /* WheelGroup puts the columns under one lens; each Wheel still has a name of its own. A single Wheel needs no group */
    <WheelGroup aria-label="Remind me before" style={{ maxWidth: 240 }}>
      <Wheel aria-label="How many" align="end" value={count} onChange={setCount}
        options={Array.from({ length: 30 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} />
      <Wheel aria-label="Unit" align="start" value={unit} onChange={setUnit} options={[
        { value: 'min', label: 'minutes' },
        { value: 'hour', label: 'hours' },
        { value: 'day', label: 'days' },
      ]} />
    </WheelGroup>
  );
}
