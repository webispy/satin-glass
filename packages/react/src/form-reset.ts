/* A form's reset, for a control whose value React holds. Internal: not exported. The choice fields take it through
   form-field.tsx, with `required`; Checkbox and RadioGroup take this alone, and Switch, Slider, Stepper and
   SegmentedControl through press-reset.ts, so that an app that uses only those does not load the validation. A name is for what is submitted: a field with none
   is reset too, as a native one is.

   An element of the field tells which form it belongs to: its live `.form` (the nearest ancestor, or the one its `form`
   attribute names). It is the field's own control, or where that is not a form element (Slider) a hidden input, which
   is there with or without a name.

   A reset is heard first (capture, on the window and on a shadow root) and acted on once its event is over, unless
   it was cancelled: each field of the form (its elements) puts back its latest committed default, quietly and at
   once. So a reset made during React's commit (a form action) gets the new default, and the form's data is the
   reset one from the next task on. A field hidden in an <Activity> takes the reset when it is shown again, with the
   default it has then; until then its value, and the form's data and validity, stay as they were. One that has
   never been shown misses it. A hidden Checkbox or Radio is the exception: the browser resets the native input at
   once, so the form's data and validity change while it is hidden, and only its state waits to be shown. */
import { useEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { useIsoLayoutEffect, useLatest } from './utils';

/** An element of a field that belongs to its form */
export type Owner = { form: HTMLFormElement | null; getRootNode(): Node };
/* resets, and form-field.tsx's invalid events, in the order they happened */
let seq = 0;
export const nextSeq = () => ++seq;
/* each field's reset, on its own element (the form lists it), kept while the field is hidden */
const FIELD = Symbol.for('satin-glass.form-field');
type Field = { heard: (at: number, e: Event) => void; reset: (at: number, taken: boolean) => void };
/** A property of a form itself: a control named as one (`elements`, `tagName`) takes its place on the form, not on the
    form's prototype, which is asked here (its own window's, an iframe's too) */
export const native = <K extends keyof HTMLFormElement>(f: HTMLFormElement, key: K): HTMLFormElement[K] => Reflect.get(Object.getPrototypeOf(f) as object, key, f) as HTMLFormElement[K];
/** Where a field's events are heard, each place once (`seen`): the field's own window (an iframe's, for one rendered in
    it), before an overlay's own outside press on the document; and a shadow root itself, whose targets a closed one
    hides from the window and whose resets do not leave it. No instanceof: another window's elements have other
    constructors */
export const watchFrom = (root: Node, seen: WeakSet<EventTarget>, listen: (at: EventTarget) => void) => {
  const doc = root.nodeType === 9 ? (root as Document) : root.ownerDocument;
  for (const at of [doc?.defaultView, root.nodeType === 11 && 'host' in root ? root : null]) if (at && !seen.has(at)) { seen.add(at); listen(at); }
};
const watched = new WeakSet<EventTarget>();
const listen = (at: EventTarget) => at.addEventListener('reset', (e) => {
  const f = e.target as HTMLFormElement | null;
  if (!f || native(f, 'tagName') !== 'FORM') return;
  const n = nextSeq(), fields = new Set<Field>();
  for (const el of Array.from(native(f, 'elements'))) { const x = (el as unknown as Record<symbol, { current: Field } | undefined>)[FIELD]; if (x) fields.add(x.current); }
  /* from now until it is taken or dropped, a field shown again waits for it */
  fields.forEach((x) => x.heard(n, e));
  if (!fields.size) return;
  /* once the event is over: unless the app cancelled it, and after the commit it may have come in */
  setTimeout(() => { const taken = !e.defaultPrevented; flushSync(() => fields.forEach((x) => x.reset(n, taken))); });
}, true);

/** `onReset`: after a reset of the form `control` belongs to that was not cancelled, put the default back, calling no
    onChange, and end a press or drag under way, whose release or next step would undo it. Called with the reset's
    order (nextSeq). Returns `own`, the control or, while its ref is detached, the one last committed; and `waiting`: a
    reset waits for the field to be shown again (it sets what it resets once it is). `settle` acts for this field alone,
    now, on the resets whose event is over (until then the app may cancel it): true when one was taken */
export function useFormReset<T extends Owner>(control: RefObject<T | null>, onReset: (at: number) => void): { own: () => T | null; waiting: () => boolean; settle: () => boolean } {
  /* the committed ones: a render that never commits (a suspended transition) does not reach a reset. The control as
     last committed too: a callback ref is briefly null during a commit, when React may reset a form */
  const resetRef = useRef(onReset);
  const owner = useRef(control.current);
  /* a reset is pending from its event until it is taken (or dropped, if cancelled); one taken while the field is
     hidden in an <Activity> (its effects cleaned up) waits, to be taken when it is shown again with the default it
     then has, after the field's own effects of that showing. Until the render with the reset value commits, the field
     does not match anything to its old value (Combobox its text): `waiting` */
  const live = useRef(false);
  /* the resets heard and not yet taken or dropped, and the last one taken while hidden */
  const undecided = useRef(new Map<number, Event>());
  const taken = useRef<number | null>(null);
  const [epoch, setEpoch] = useState(0);
  const epochNow = useLatest(epoch);
  const until = useRef(-1);
  const apply = (at: number) => {
    taken.current = null;
    until.current = epochNow.current + 1;
    setEpoch((n) => n + 1);
    resetRef.current(at);
  };
  const field = useRef<Field>({
    heard: (at, e) => { undecided.current.set(at, e); },
    reset: (at, ok) => {
      if (!undecided.current.delete(at)) return;
      if (ok) { if (live.current) apply(at); else taken.current = at; }
      /* dropped, with none left waiting: a render, so the field matches what it holds now (it did not meanwhile) */
      else if (!undecided.current.size && taken.current == null) setEpoch((n) => n + 1);
    },
  });
  useIsoLayoutEffect(() => {
    resetRef.current = onReset;
    const el = control.current;
    if (!el) return;
    owner.current = el;
    /* left on the element when hidden: the form still lists it */
    (el as unknown as Record<symbol, unknown>)[FIELD] = field;
    watchFrom(el.getRootNode(), watched, listen);
  });
  /* the reset value has committed (its render's effects): the field's own matching may run again */
  useEffect(() => { if (until.current >= 0 && epoch >= until.current) until.current = -1; }, [epoch]);
  useEffect(() => {
    live.current = true;
    if (taken.current != null) apply(taken.current);
    return () => { live.current = false; };
  }, []);
  return {
    own: () => control.current ?? owner.current,
    settle: () => {
      let any = false;
      if (live.current) undecided.current.forEach((e, at) => {
        if (e.eventPhase) return;
        const ok = !e.defaultPrevented;
        any ||= ok; flushSync(() => field.current.reset(at, ok));
      });
      return any;
    },
    waiting: () => undecided.current.size > 0 || taken.current != null || until.current >= 0,
  };
}
