import { useState } from 'react';
import { Avatar, Button, Skeleton, Stack, Text } from '@satin-glass/react';

export default function Example() {
  const [loading, setLoading] = useState(true);
  return (
    <Stack gap={4} align="flex-start">
      <Button size="sm" onClick={() => setLoading((v) => !v)}>{loading ? 'Finish loading' : 'Load again'}</Button>
      {/* aria-busy says the content is on its way; the skeletons take the places of what will come */}
      <Stack direction="row" gap={3} align="center" aria-busy={loading} style={{ width: '100%', maxWidth: 360 }}>
        {loading ? <Skeleton variant="circle" size={44} /> : <Avatar name="Haneul Kim" size={44} />}
        <div style={{ flex: 1 }}>
          {loading ? <Skeleton lines={2} /> : <>
            <Text variant="headline">Haneul Kim</Text>
            <Text variant="subhead" tone="secondary">Shared photos from Seoul Forest</Text>
          </>}
        </div>
      </Stack>
    </Stack>
  );
}
