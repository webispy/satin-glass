import { useState } from 'react';
import { Radio, RadioGroup } from '@satin-glass/react';

export default function Example() {
  const [mode, setMode] = useState('walk');
  return (
    /* the label names the group; name is the key the chosen value is submitted under */
    <RadioGroup label="Travel mode" name="mode" value={mode} onChange={setMode}>
      <Radio value="walk" label="Walk" description="Includes stairs and slopes" />
      <Radio value="cycle" label="Cycle" />
      <Radio value="drive" label="Drive" />
      <Radio value="ferry" label="Ferry (suspended)" disabled />
    </RadioGroup>
  );
}
