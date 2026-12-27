import { useEffect, useState } from 'react';
import { LogView } from '@satin-glass/react';

export default function Example() {
  /* the app keeps the lines: it appends new lines as output arrives, and drops the oldest past a limit */
  const [log, setLog] = useState({ lines: [] as string[], first: 1 });
  useEffect(() => {
    const t = setInterval(() => {
      setLog(({ lines, first }) => {
        const n = first + lines.length;
        const next = [...lines, `[${String(n).padStart(4, '0')}] compiled src/module-${n}.ts`];
        /* keep the last 1,000: the first line's number rises by as many as are dropped */
        const drop = Math.max(0, next.length - 1000);
        return { lines: drop ? next.slice(drop) : next, first: first + drop };
      });
    }, 200);
    return () => clearInterval(t);
  }, []);
  /* nothing else set: it opens at the last line and follows it until the reader scrolls up */
  return <LogView lines={log.lines} firstLine={log.first} label="Build" />;
}
