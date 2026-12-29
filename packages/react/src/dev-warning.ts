/* What a component says to the app's developer about how it is used: in the browser's console, in development only (DEV),
   never from the server and never from a render React may give up. It changes nothing the component does.

   Only what the component can tell for certain is said. A value no option has yet, a field no row has, a control the app
   may name with a <label> of its own: each is also how a correct app looks, so none is a warning (#825). */
import { useEffect, useRef, type ReactNode } from 'react';
import { shownSlot } from './badge-slot';
import { DEV } from './utils';

/* Each instance says a problem once. A list of hundreds with the same one says the first MAX_SAID, then that the rest are
   not reported: counted for each kind of problem, so one does not hide another */
const MAX_SAID = 20;
const said = new Map<string, number>();
type Seen = { current: boolean };

/** Internal. Says a problem found as something happens (a press, a call), once for `seen`. `kind` is the component and
    what is wrong in a word or two, the same whatever the values in `problem` */
export function devWarn(seen: Seen, component: string, kind: string, problem: string): void {
  if (!DEV || typeof document === 'undefined' || seen.current) return;
  seen.current = true;
  const key = `${component} ${kind}`, n = (said.get(key) ?? 0) + 1;
  if (n > MAX_SAID + 1) return;
  said.set(key, n);
  console.warn(n > MAX_SAID ? `@satin-glass/react ${component}: more with the same problem (${kind}) are not reported` : `@satin-glass/react ${component}: ${problem}`);
}

const useSaid = (component: string, kind: string, problem: string | false) => {
  const seen = useRef(false);
  useEffect(() => { if (problem) devWarn(seen, component, kind, problem); }, [component, kind, problem]);
};
/** Internal. Says a problem seen in a render, once it is committed; `false` for none. Call it once for each kind of
    problem, always in the same order. In production it is an empty function: work out a costly `problem` behind DEV */
export const useDevWarning: (component: string, kind: string, problem: string | false) => void = DEV ? useSaid : () => {};

/** Internal. The first value that comes a second time */
export const repeated = <T>(values: readonly T[]): T | undefined => { const seen = new Set<T>(); return values.find((v) => seen.has(v) || !seen.add(v)); };
/** Internal. An option that names something, but is left out, blank or not text */
export const blank = (name: unknown): boolean => typeof name !== 'string' || !name.trim();
/** Internal. The same for a chart, whose plot takes its name from this option alone */
export const useChartName = (chart: string, label: unknown): void =>
  useDevWarning(chart, 'no name', DEV && blank(label) && 'it has no `aria-label`: give it one that says what it shows');
/** Internal. A title that shows no text: left out, or blank. A 0 is one that does, and what an element shows is not known */
export const untitled = (title: ReactNode): boolean => (typeof title === 'string' ? blank(title) : !shownSlot(title));
/** Internal. The same for a panel, while it is open: its `title` names it, and only without one do `aria-labelledby` and
    `aria-label`, so a title of spaces takes the name away */
export const usePanelName = (panel: string, open: boolean, title: ReactNode, labelledBy: unknown, label: unknown): void =>
  useDevWarning(panel, 'no name', DEV && open && untitled(title) && (shownSlot(title) || (blank(labelledBy) && blank(label))) && 'it has no name for a screen reader: give it a `title`, or an `aria-label` and no `title`');
