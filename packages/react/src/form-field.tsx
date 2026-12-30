/* The form side of the choice fields that are not native controls (Select, Combobox, DatePicker, DateRangePicker,
   TimePicker, ChipGroup): `required`, `form` and a form's reset, the same on each. Internal: not exported. The reset
   is form-reset.ts's, which the other controls take on its own.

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

   Pressing the form's reset button (or a label of it) is not leaving the field: an open panel or a half-typed
   Combobox waits for the reset; inside a closed shadow root an open panel may hear that press first. */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { native, nextSeq, useFormReset, watchFrom, type Owner } from './form-reset';
import { useIsoLayoutEffect } from './utils';

type Item = { carrier: HTMLSelectElement; seq: number; show: (seq: number) => void };
type Owned = { form?: HTMLFormElement | null };
const formOf = (el: unknown) => ((el as Owned | null)?.form ?? null);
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
  const els = Array.from(native(f, 'elements'));
  /* image buttons are not in its elements: look where the form is, for those it owns (also by `form`) */
  const images = Array.from((native(f, 'getRootNode').call(f) as ParentNode).querySelectorAll?.('input[type="image"]') ?? []).some((el) => formOf(el) === f);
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
const watched = new WeakSet<EventTarget>();
const listen = (at: EventTarget) => {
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
    if (isSubmit(b) && f && !native(f, 'noValidate') && !(b as HTMLButtonElement).formNoValidate) submit(f, e);
  }, true);
  at.addEventListener('keydown', (e) => {
    const t = target(e), k = e as KeyboardEvent, f = formOf(t);
    if (k.key === 'Enter' && !k.isComposing && t?.tagName === 'INPUT' && f && !native(f, 'noValidate') && submitsOnEnter(t as HTMLInputElement, f)) submit(f, e);
  }, true);
  at.addEventListener('pointerdown', (e) => { resetPress = resetOf(target(e)); }, true);
  const release = () => { if (resetPress) setTimeout(() => { resetPress = null; }); };
  at.addEventListener('pointerup', release, true);
  at.addEventListener('pointercancel', release, true);
  /* a check waiting for this form is closed: a later one starts afresh (and this reset hides what it shows) */
  at.addEventListener('reset', (e) => { const f = e.target as HTMLFormElement; checks.delete(f); submitting.delete(f); }, true);
};

export type FormFieldOptions = {
  /** an element of the field given the field's `form` (its own control): its `.form` is the form the field belongs
      to, and it takes the focus when its carrier is found invalid by a submit, unless `focus` is given */
  control: RefObject<(Owner & { focus?: () => void }) | null>;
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
    `nodes`: render them next to the field's hidden inputs. `pressingReset`: see the top of this file. `resetWaiting`:
    a reset waits for the field to be shown again */
export function useFormField({ control, focus, required, form, disabled, filled, message, onReset }: FormFieldOptions): { missing: string | undefined; nodes: ReactNode; pressingReset: () => boolean; resetWaiting: () => boolean } {
  const carrier = useRef<HTMLSelectElement>(null);
  const [shown, setShown] = useState(false);
  const blocked = Boolean(required) && !filled && !disabled;
  /* chosen, no longer required or disabled: the message goes */
  useEffect(() => { if (!blocked) setShown(false); }, [blocked]);
  useIsoLayoutEffect(() => { carrier.current?.setCustomValidity(blocked ? message : ''); }, [blocked, message, required]);

  const focusRef = useRef(focus);
  /* the order of the check that showed the message: a reset hides only what an earlier one showed */
  const shownAt = useRef(-1);
  const { own, waiting: resetWaiting } = useFormReset(control, (at) => { if (shownAt.current < at) setShown(false); onReset?.(); });
  /* the committed one: a render that never commits (a suspended transition) does not reach a focus */
  useIsoLayoutEffect(() => { focusRef.current = focus; if (control.current) watchFrom(control.current.getRootNode(), watched, listen); });

  const onInvalid = () => {
    const c = carrier.current;
    if (!c) return;
    const f = c.form;
    let k = checks.get(f);
    if (!k) { checks.set(f, (k = { items: [], focused: false, gestures: new Set() })); made.push(k); }
    /* each event asks again: a submit may follow a plain check in the same task */
    if (f) submitting.get(f)?.forEach((g) => k!.gestures.add(g));
    k.items.push({ carrier: c, seq: nextSeq(), show: (n) => { shownAt.current = n; setShown(true); } });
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
  return { missing: shown && blocked ? message : undefined, nodes, pressingReset, resetWaiting };
}
