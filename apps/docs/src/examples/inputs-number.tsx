import { useState } from 'react';
import { NumberField, Stack } from '@satin-glass/react';

export default function Example() {
  /* onChange gets the number once it is committed (leaving the field, Enter, a step or a form submit), or null when emptied */
  const [weight, setWeight] = useState<number | null>(12.5);
  return (
    <Stack gap={4} style={{ maxWidth: 360 }}>
      <NumberField label="Weight" unit="kg" min={0} step={0.1} value={weight} onChange={setWeight}
        helperText="The up and down arrow keys change it by 0.1" />
      {/* a percentage's value is the fraction: 0.15 shows as 15%; wheel: the mouse wheel steps it while it has focus */}
      <NumberField label="Tip" formatOptions={{ style: 'percent' }} min={0} max={1} defaultValue={0.15} wheel />
      {/* a number out of range is an error; outOfRange="clamp" takes the limit instead, for a setting that applies at once */}
      <NumberField label="Zoom" formatOptions={{ style: 'percent' }} min={0.25} max={4} defaultValue={1} outOfRange="clamp" />
      <NumberField label="Price" name="price" formatOptions={{ style: 'currency', currency: 'EUR' }} min={0} defaultValue={1249.5} />
    </Stack>
  );
}
