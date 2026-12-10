/* The form side of the choice fields that are not native controls (Select, Combobox, DatePicker, DateRangePicker,
   TimePicker, ChipGroup): `required`, `form` and a form's reset, the same on each. Internal: not exported. Checkbox
   and RadioGroup, native controls whose checked state React holds, take only the reset from this hook (not
   `required` or `form`, which stay native).

   What a field submits stays its own (named hidden inputs). An element of the field that takes `form` too (its own
   control, or for ChipGroup a hidden <output>) tells which form it belongs to: its live `.form` (the nearest
   ancestor, or the one `form` names). With `required` this renders a carrier: a nameless <select> (not a text field,
   so a form's implicit submission by Enter is unchanged), visually hidden, out of the Tab order and the
   accessibility tree. It holds one option, empty while nothing is chosen, so it is invalid then, with the field's own
   words as the message, and the form will not submit; a reset of the form leaves it as it is; the server renders it
   too.

   A check of a form fires invalid on each invalid control. It shows the fields' messages (aria-invalid, the text
   under them) only on a sure sign of the user's submit, per form: the browser focusing one of its carriers (a submit
   or reportValidity() whose first invalid control is a carrier; the carrier hands the focus to its field's focus
   target), a click on one of the form's submit buttons that nothing cancelled (Enter in a field clicks the default
   one), or Enter where HTML submits a form without a submit button (a text-like field, no more than one of them). A
   plain checkValidity() shows nothing; nor does a script's requestSubmit() or reportValidity() whose first invalid
   control is a native one. A message stays until a value is chosen, the form is reset after the check, or the
   field is no longer required.

   A reset is heard first (capture, on the window and on a shadow root) and acted on once its event is over, unless
   it was cancelled: each field of the form (its elements) puts back its latest committed default, quietly and at
   once. So a reset made during React's commit (a form action) gets the new default, and the form's data is the
   reset one from the next task on. A field hidden in an <Activity> takes the reset when it is shown again, with the
   default it has then; until then its value, and the form's data and validity, stay as they were. One that has
   never been shown misses it. A hidden Checkbox or Radio is the exception: the browser resets the native input at
   once, so the form's data and validity change while it is hidden, and only its state waits to be shown. Pressing the form's reset button (or a label of it) is not leaving the field: an
   open panel or a half-typed Combobox waits for the reset; inside a closed shadow root an open panel may hear that
   press first. */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { useIsoLayoutEffect } from './utils';

type Item = { carrier: HTMLSelectElement; seq: number; show: (seq: number) => void };
type Owned = { form?: HTMLFormElement | null };
const formOf = (el: unknown) => ((el as Owned | null)?.form ?? null);
/* invalid events and resets, in the order they happened: a reset hides only what an earlier check showed */
let seq = 0;
/* the invalid events of the checks made in this task, by form, and the sure signs that one is the user's submit: a
   carrier focused by the browser, or a submit gesture that nothing cancelled (read in the next task, once over) */
type Check = { items: Item[]; focused: boolean; gestures: Set<Event> };
const checks = new Map<HTMLFormElement | null, Check>();
/* all of this task's, also those a reset closed (the reset may yet be cancelled) */
let made: Check[] = [];
let flushTimer: ReturnType<typeof setTimeout> | undefined;
const flush = () => {
  flushTimer = undefined;
  const all = made;
  made = [];
  all.forEach(({ items, focused, gestures }) => {
    if (!focused && ![...gestures].some((g) => !g.defaultPrevented)) return;
    /* still invalid and on the page: a choice since then has its own say */
    items.forEach((it) => { if (it.carrier.isConnected && !it.carrier.validity.valid) it.show(it.seq); });
  });
  checks.clear();
};
/* what HTML submits a form by on Enter in one of its fields (implicit submission): its default button, by a click
   (heard as one), or with none, the form itself while it has no more than one field that blocks it */
const blocking = /^(text|search|url|tel|email|password|date|month|week|time|datetime-local|number)$/;
const submitsOnEnter = (t: HTMLInputElement, f: HTMLFormElement) => {
  if (!blocking.test(t.type)) return false;
  const els = Array.from(f.elements);
  /* image buttons are not in its elements: look where the form is, for those it owns (also by `form`) */
  const images = Array.from((f.getRootNode() as ParentNode).querySelectorAll?.('input[type="image"]') ?? []).some((el) => formOf(el) === f);
  if (images || els.some((el) => (el as HTMLButtonElement).type === 'submit' && (el.tagName === 'BUTTON' || el.tagName === 'INPUT'))) return false;
  return els.filter((el) => el.tagName === 'INPUT' && blocking.test((el as HTMLInputElement).type)).length <= 1;
};
/* the user's submit gestures in this task, by form */
const submitting = new Map<HTMLFormElement, Set<Event>>();
const isSubmit = (el: unknown) => {
  const b = el as { tagName?: string; type?: string; disabled?: boolean } | null;
  return !!b && (b.tagName === 'BUTTON' || b.tagName === 'INPUT') && (b.type === 'submit' || b.type === 'image') && !b.disabled;
};
/* the form whose reset button is being pressed, from the press to its release */
let resetPress: HTMLFormElement | null = null;
const resetOf = (t: Element | null) => {
  const el = (t?.closest?.('label') as HTMLLabelElement | null)?.control ?? t?.closest?.('button, input');
  return el && (el as HTMLButtonElement).type === 'reset' && !(el as HTMLButtonElement).disabled ? formOf(el) : null;
};
/* each field's reset, on its own element (the form lists it), kept while the field is hidden */
const FIELD = Symbol.for('satin-glass.form-field');
type Field = { heard: (at: number) => void; reset: (at: number, taken: boolean) => void };
/* where the events are heard: the field's own window (an iframe's, for one rendered in it), before an overlay's own
   outside press on the document; and a shadow root itself, whose targets a closed one hides from the window and
   whose resets do not leave it. No instanceof: another window's elements have other constructors */
const watched = new WeakSet<EventTarget>();
const watch = (root: Node) => {
  const doc = root.nodeType === 9 ? (root as Document) : root.ownerDocument;
  const win = doc?.defaultView;
  if (win) listen(win);
  if (root.nodeType === 11 && 'host' in root) listen(root);
};
const listen = (at: EventTarget) => {
  if (watched.has(at)) return;
  watched.add(at);
  const target = (e: Event) => e.composedPath()[0] as Element;
  const submit = (f: HTMLFormElement | null, e: Event) => {
    if (!f) return;
    let set = submitting.get(f);
    if (!set) { submitting.set(f, (set = new Set())); setTimeout(() => submitting.delete(f!)); }
    set.add(e);
  };
  at.addEventListener('click', (e) => {
    const b = target(e)?.closest?.('button, input');
    /* a submit that skips validation (formnovalidate, a novalidate form, as a draft) is no check of it */
    const f = formOf(b);
    if (isSubmit(b) && f && !f.noValidate && !(b as HTMLButtonElement).formNoValidate) submit(f, e);
  }, true);
  at.addEventListener('keydown', (e) => {
    const t = target(e), k = e as KeyboardEvent, f = formOf(t);
    if (k.key === 'Enter' && !k.isComposing && t?.tagName === 'INPUT' && f && !f.noValidate && submitsOnEnter(t as HTMLInputElement, f)) submit(f, e);
  }, true);
  at.addEventListener('pointerdown', (e) => { resetPress = resetOf(target(e)); }, true);
  const release = () => { if (resetPress) setTimeout(() => { resetPress = null; }); };
  at.addEventListener('pointerup', release, true);
  at.addEventListener('pointercancel', release, true);
  at.addEventListener('reset', (e) => {
    const f = e.target as HTMLFormElement | null;
    if (f?.tagName !== 'FORM') return;
    const n = ++seq;
    /* a check waiting for this form is closed: a later one starts afresh (and this reset hides what it shows) */
    checks.delete(f); submitting.delete(f);
    const fields = new Set<Field>();
    for (const el of Array.from(f.elements)) { const x = (el as unknown as Record<symbol, { current: Field } | undefined>)[FIELD]; if (x) fields.add(x.current); }
    /* from now until it is taken or dropped, a field shown again waits for it */
    fields.forEach((x) => x.heard(n));
    if (!fields.size) return;
    /* once the event is over: unless the app cancelled it, and after the commit it may have come in */
    setTimeout(() => { const taken = !e.defaultPrevented; flushSync(() => fields.forEach((x) => x.reset(n, taken))); });
  }, true);
};

export type FormFieldOptions = {
  /** an element of the field given the field's `form` (its own control): its `.form` is the form the field belongs
      to, and it takes the focus when its carrier is found invalid by a submit, unless `focus` is given */
  control: RefObject<{ form: HTMLFormElement | null; focus?: () => void; getRootNode(): Node } | null>;
  /** what takes the focus in place of `control` */
  focus?: () => void;
  required?: boolean;
  /** the id of the form the field belongs to (the HTML `form` attribute) */
  form?: string;
  disabled?: boolean;
  /** a value is chosen (committed), so a required field is satisfied */
  filled: boolean;
  /** the words for a required field left empty, in the field's locale */
  message: string;
  /** after a reset of the field's form that was not cancelled: put the default back, calling no onChange */
  onReset?: () => void;
};

/** `missing`: the field's message while a failed submit shows it, else undefined (merge it after the app's `error`).
    `nodes`: render them next to the field's hidden inputs. `pressingReset`: see the top of this file */
export function useFormField({ control, focus, required, form, disabled, filled, message, onReset }: FormFieldOptions): { missing: string | undefined; nodes: ReactNode; pressingReset: () => boolean; resetWaiting: () => boolean } {
  const carrier = useRef<HTMLSelectElement>(null);
  const [shown, setShown] = useState(false);
  const blocked = Boolean(required) && !filled && !disabled;
  /* chosen, no longer required or disabled: the message goes */
  useEffect(() => { if (!blocked) setShown(false); }, [blocked]);
  useIsoLayoutEffect(() => { carrier.current?.setCustomValidity(blocked ? message : ''); }, [blocked, message, required]);

  /* the committed ones: a render that never commits (a suspended transition) does not reach a reset or a focus. The
     control as last committed too: a callback ref is briefly null during a commit, when React may reset a form */
  const resetRef = useRef(onReset);
  const focusRef = useRef(focus);
  const owner = useRef(control.current);
  const own = () => control.current ?? owner.current;
  /* the order of the check that showed the message */
  const shownAt = useRef(-1);
  /* a reset is pending from its event until it is taken (or dropped, if cancelled); one taken while the field is
     hidden in an <Activity> (its effects cleaned up) waits, to be taken when it is shown again with the default it
     then has, after the field's own effects of that showing. Until the render with the reset value commits, the field
     does not match anything to its old value (Combobox its text): `resetWaiting` */
  const live = useRef(false);
  /* the resets heard and not yet taken or dropped, and the last one taken while hidden */
  const undecided = useRef(new Set<number>());
  const taken = useRef<number | null>(null);
  const [epoch, setEpoch] = useState(0);
  const epochNow = useRef(epoch);
  epochNow.current = epoch;
  const until = useRef(-1);
  const apply = (at: number) => {
    taken.current = null;
    until.current = epochNow.current + 1;
    setEpoch((n) => n + 1);
    if (shownAt.current < at) setShown(false);
    resetRef.current?.();
  };
  const field = useRef<Field>({
    heard: (at) => { undecided.current.add(at); },
    reset: (at, ok) => {
      if (!undecided.current.delete(at)) return;
      if (ok) { if (live.current) apply(at); else taken.current = at; }
      /* dropped, with none left waiting: a render, so the field matches what it holds now (it did not meanwhile) */
      else if (!undecided.current.size && taken.current == null) setEpoch((n) => n + 1);
    },
  });
  useIsoLayoutEffect(() => {
    resetRef.current = onReset; focusRef.current = focus;
    const el = control.current;
    if (!el) return;
    owner.current = el;
    /* left on the element when hidden: the form still lists it */
    (el as unknown as Record<symbol, unknown>)[FIELD] = field;
    watch(el.getRootNode());
  });
  /* the reset value has committed (its render's effects): the field's own matching may run again */
  useEffect(() => { if (until.current >= 0 && epoch >= until.current) until.current = -1; }, [epoch]);
  useEffect(() => {
    live.current = true;
    if (taken.current != null) apply(taken.current);
    return () => { live.current = false; };
  }, []);

  const onInvalid = () => {
    const c = carrier.current;
    if (!c) return;
    const f = c.form;
    let k = checks.get(f);
    if (!k) { checks.set(f, (k = { items: [], focused: false, gestures: new Set() })); made.push(k); }
    /* each event asks again: a submit may follow a plain check in the same task */
    if (f) submitting.get(f)?.forEach((g) => k!.gestures.add(g));
    k.items.push({ carrier: c, seq: ++seq, show: (n) => { shownAt.current = n; setShown(true); } });
    flushTimer ??= setTimeout(flush);
  };
  /* only the browser focuses it (a submit): a sure sign, and the field takes the focus */
  const onFocus = () => {
    const k = checks.get(carrier.current?.form ?? null);
    if (k) k.focused = true;
    (focusRef.current ?? (() => own()?.focus?.()))();
  };

  const nodes = required && (
        /* the field's value is its own; this only says whether there is one */
        <select ref={carrier} className="sg-visually-hidden" aria-hidden="true" tabIndex={-1} required form={form} disabled={disabled}
          onInvalid={onInvalid} onFocus={onFocus} data-sg-form-carrier="">
          {/* one option, so it is always the chosen one, and a reset leaves it: empty (invalid) or not */}
          <option value={filled ? '1' : ''} />
        </select>
  );
  /** a press on the reset button of the field's form is under way: not a reason to leave the field */
  const pressingReset = () => !!resetPress && resetPress === own()?.form;
  /** a reset waits for the field to be shown again (it sets what it resets once it is) */
  const resetWaiting = () => undecided.current.size > 0 || taken.current != null || until.current >= 0;
  return { missing: shown && blocked ? message : undefined, nodes, pressingReset, resetWaiting };
}
