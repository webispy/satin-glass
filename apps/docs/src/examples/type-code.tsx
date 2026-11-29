import { Code, CodeBlock, Text } from '@satin-glass/react';

const body = { model: 'claude-opus-5-5', max_tokens: 1024, messages: [{ role: 'user', content: 'Hello' }] };

export default function Example() {
  return (
    <>
      <Text>
        Pass <Code>locale</Code> to <Code>createTheme</Code>.
      </Text>
      {/* nothing set: the code as it is, and a copy button */}
      <CodeBlock code="pnpm add @satin-glass/react" />
      {/* the app formats the code; a label names it, long code scrolls inside maxHeight, and readers can wrap long lines */}
      <CodeBlock code={JSON.stringify(body, null, 2)} label="JSON" maxHeight={240} showWrapToggle />
    </>
  );
}
