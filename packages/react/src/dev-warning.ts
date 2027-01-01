/* What a component says to the app's developer about how it is used: in the browser's console, in development only,
   never from the server and never from a render React may give up. It changes nothing the component does.

   Only what the component can tell for certain is said. A value no option has yet, a field no row has, a control the app
   may name with a <label> of its own: each is also how a correct app looks, so none is a warning (#825).

   None of it stays in an app's production bundle (#853, scripts/dev-warnings.test.mjs). A component goes through one of
   the four functions that ask for `process.env.NODE_ENV`: inDev, devWarn, useDevWarning and useDataWarnings. Once a bundler
   has written 'production' there, each is an empty function, and esbuild and rolldown drop its calls with what they are
   given. So give them functions, and inside those work out what only a warning needs, with nothing of the module's own
   but what production uses too: esbuild keeps whatever a dropped function names, so the helpers below come as an argument
   (HELPERS). The question stands in each of the four, in a `try`, for these reasons:
   - a page has no `process` in a production bundle either, so `typeof process` cannot be what is asked. One that loads
     the package with no bundler at all counts as development and must not throw: the question does, and `catch` goes on;
   - neither bundler works out a constant made with a `try`, and a call of a function that only calls an empty one stays. */
import { isValidElement, useEffect, useRef, type DependencyList, type ReactNode } from 'react';
import { shownSlot } from './badge-slot';

/** Internal. Runs `note` in development only: what is found of a problem as the data is read, to be said later */
export function inDev(note: () => void): void {
  try { if (process.env.NODE_ENV !== 'production') run(note); } catch (e) { passOn(e); note(); }
}
/** Internal. Says a problem found as something happens (a press, a call), once for `by`: an object of the instance's own,
    such as a ref it has anyway. `kind` is the component and what is wrong in a word or two, the same whatever the values
    in `problem`, which gives the words, or `false` for none */
export function devWarn(by: object, component: string, kind: string, problem: Problem): void {
  try { if (process.env.NODE_ENV !== 'production') run(() => say(by, component, kind, problem)); } catch (e) { passOn(e); say(by, component, kind, problem); }
}
/* eslint-disable react-hooks/rules-of-hooks -- in a bundle the answer is fixed. Unbundled, NODE_ENV is read at each call
   (the constant there was before was fixed at import), so a runtime that changes it under a mounted component changes the
   component's hooks */
/** Internal. The same for a problem of a component's options, said once a render that has it is committed. `problem` is
    asked after each commit, or after one that changes `deps`. Call it once for each kind of problem, always in the same
    order */
export function useDevWarning(component: string, kind: string, problem: Problem, deps?: DependencyList): void {
  try { if (process.env.NODE_ENV !== 'production') run(() => useSaid(component, kind, problem, deps)); } catch (e) { passOn(e); useSaid(component, kind, problem, deps); }
}
/** Internal. The same for the problems with the data of a chart or tree, each said once per component; `begun` is whether
    it has said any */
export function useDataWarnings(component: string, problems: Problems, deps?: DependencyList): void {
  try { if (process.env.NODE_ENV !== 'production') run(() => useSaidEach(component, problems, deps)); } catch (e) { passOn(e); useSaidEach(component, problems, deps); }
}
/* eslint-enable react-hooks/rules-of-hooks */

/* what is run throws an error of its own (the app's, or its console's): marked, so that the `catch` above knows it from the
   question's and lets it out as it is, and nothing is run twice */
class Thrown { constructor(readonly error: unknown) {} }
function run(f: () => void) { try { f(); } catch (e) { throw new Thrown(e); } }
function passOn(e: unknown) { if (e instanceof Thrown) throw e.error; }

/* Each instance says a problem once. A list of hundreds with the same one says the first MAX_SAID, then that the rest are
   not reported: counted for each kind of problem, so one does not hide another */
const MAX_SAID = 20;
const said = new Map<string, number>(), saidBy = new WeakMap<object, Set<string>>();

function say(by: object, component: string, kind: string, problem: Problem) {
  const key = `${component} ${kind}`, own = saidBy.get(by) ?? new Set();
  if (typeof document === 'undefined' || own.has(key)) return;
  const words = problem(HELPERS);
  if (!words) return;
  saidBy.set(by, own.add(key));
  const n = (said.get(key) ?? 0) + 1;
  if (n > MAX_SAID + 1) return;
  said.set(key, n);
  console.warn(n > MAX_SAID ? `@satin-glass/react ${component}: more with the same problem (${kind}) are not reported` : `@satin-glass/react ${component}: ${words}`);
}
const useSaid = (component: string, kind: string, problem: Problem, deps?: DependencyList) => {
  const by = useRef(null);
  useEffect(() => say(by, component, kind, problem), deps);   // eslint-disable-line react-hooks/exhaustive-deps -- the caller's
};
/* the first MAX_SAID are said, then that the rest are not: `seen` keeps no more, however many malformed records a long run
   brings */
const useSaidEach = (component: string, problems: Problems, deps?: DependencyList) => {
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (typeof document === 'undefined') return;
    for (const problem of problems(!!seen.current, HELPERS)) {
      const s = (seen.current ??= new Set());
      if (s.size >= MAX_SAID || s.has(problem)) continue;
      s.add(problem);
      console.warn(`@satin-glass/react ${component}: ${problem}`);
      if (s.size === MAX_SAID) console.warn(`@satin-glass/react ${component}: further problems of this kind are not reported`);
    }
  }, deps);   // eslint-disable-line react-hooks/exhaustive-deps -- the caller's
};

/** Internal. An option that names something, but is left out, blank or not text */
export const blank = (name: unknown): boolean => typeof name !== 'string' || !name.trim();
/** Internal. A title that shows no text: left out, or blank. A 0 is one that does, and what an element shows is not known */
export const untitled = (title: ReactNode): boolean => (typeof title === 'string' ? blank(title) : !shownSlot(title));

/* what only a warning needs, given to its `problem` */
/* the first value that comes a second time. The answer for an array is kept with it: a list asked about after every commit
   is gone through once */
const answers = new WeakMap<readonly unknown[], { first: unknown }>();
const repeated = <T>(values: readonly T[]): T | undefined => {
  let answer = answers.get(values);
  if (!answer) { const seen = new Set<T>(); answers.set(values, answer = { first: values.find((v) => seen.has(v) || !seen.add(v)) }); }
  return answer.first as T | undefined;
};
/* an icon that brings a name of its own: `<img alt>`, or an svg with a label or a `<title>`. Its children are gone through
   here (arrays and other lists, as React draws them), not by React's Children, which throws a promise among them that
   is still pending: what a promise brings is not looked at */
const titled = (child: unknown): boolean => (child && typeof child === 'object' && Symbol.iterator in child ? [...(child as Iterable<unknown>)].some(titled) : isValidElement(child) && child.type === 'title');
const named = (icon: ReactNode): boolean => {
  if (!isValidElement(icon)) return false;
  const p = icon.props as Record<string, unknown>;
  return ![p['aria-label'], p.alt, p.title].every(blank) || titled(p.children);
};
/* what to say of an icon's button that nothing names. Its name as it is drawn: the app's own `aria-label` or `title` takes
   the place of the one `label` gives, undefined too */
const namelessIcon = (own: { 'aria-label'?: string; 'aria-labelledby'?: string; title?: string }, label: unknown, icon: ReactNode, inTooltip: boolean): string | false => {
  if (named(icon)) return false;
  const names = ['aria-label' in own ? own['aria-label'] : label, 'title' in own ? own.title : inTooltip ? undefined : label, own['aria-labelledby']];
  return names.every(blank) && 'it has no name for a screen reader: give it a `label` that says what it does (an `aria-label` or a `title` given too takes its place)';
};
/* of a chart, whose plot takes its name from this option alone */
const namelessChart = (label: unknown): string | false => blank(label) && 'it has no `aria-label`: give it one that says what it shows';
/* of a panel, while it is open: its `title` names it, and only without one do `aria-labelledby` and `aria-label`, so a
   title of spaces takes the name away */
const namelessPanel = (open: boolean, title: ReactNode, labelledBy: unknown, label: unknown): string | false =>
  open && untitled(title) && (shownSlot(title) || (blank(labelledBy) && blank(label))) && 'it has no name for a screen reader: give it a `title`, or an `aria-label` and no `title`';
const unknown = (option: string, all: readonly string[], given: readonly unknown[]): string | false => {
  const odd = given.find((v) => v !== undefined && !all.includes(v as string));
  return odd !== undefined && `\`${option}\` is ${typeof odd === 'string' ? `"${odd}"` : odd === null ? 'null' : `of type ${typeof odd}`}, which is not one of ${all.join(', ')}: it is left out`;
};
const HELPERS = { blank, untitled, repeated, named, namelessIcon, namelessChart, namelessPanel, unknown };
type Problem = (helpers: typeof HELPERS) => string | false;
type Problems = (begun: boolean, helpers: typeof HELPERS) => Iterable<string>;
