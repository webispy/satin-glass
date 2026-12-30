import { forwardRef, useEffect, useRef, useState, type HTMLAttributes, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { prefersReducedMotion } from '@satin-glass/core';
import { cx, useMergedRefs, useIsoLayoutEffect, useLatest, useResettable } from './utils';
import { useLimitPress } from './limit-press';
import { usePressReset } from './press-reset';
import { decimals, validStep, entry } from './number-format';
import { useMessages } from './messages';
import { MinusIcon, PlusIcon } from './icons';

export type StepperProps = Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> & {
  value?: number; defaultValue?: number; onChange?: (v: number) => void;
  /** the lowest value; the − button is unavailable there (it keeps the focus, and pressing it does nothing), and a
      lower `value` or `defaultValue` shows as `min` (default: no limit) */
  min?: number;
  /** the highest value; the + button is unavailable there (it keeps the focus, and pressing it does nothing), and a
      higher `value` or `defaultValue` shows as `max` (default: no limit) */
  max?: number;
  /** how much one press adds or takes away; holding a button repeats it. Only a positive finite number is used; any
      other is treated as 1 (default 1) */
  step?: number;
  /** how the value is shown, e.g. with a unit (default: the number) */
  format?: (v: number) => ReactNode;
  /** names the group and the buttons for assistive technology ("Decrease {label}", "Increase {label}"; default "Value") */
  label?: string;
  /** the stepper cannot be used (default false): both buttons are disabled and out of the tab order, the group has
      `aria-disabled="true"`, the whole control is dimmed, and any press or hold in progress stops. The number shown
      still follows `value`. */
  disabled?: boolean;
  /** submitted with forms as `name=value`: the number shown, within `min` and `max`, as plain digits (no unit or
      `format`), and empty when it is not a number; nothing while disabled. An empty name counts as none */
  name?: string;
  /** the id of the form it belongs to (it submits and resets with it), for a stepper outside its `<form>` (the HTML
      `form` attribute; default: the form it is in) */
  form?: string;
};
export const Stepper = /* @__PURE__ */ forwardRef<HTMLDivElement, StepperProps>(function Stepper({ value, defaultValue = 0, onChange, min = -Infinity, max = Infinity, step: stepProp, format = (v) => v, label: labelProp, disabled = false, name, form, 'aria-disabled': ariaDisabled, className, ...rest }, ref) {
  const m = useMessages(), label = labelProp ?? m.value, step = validStep(stepProp);
  const [given, setV, reset] = useResettable(value, defaultValue, onChange);
  /* kept within min..max when it is shown, announced and stepped from, whatever was given (as in Slider): a default
     of 0 with a min of 1 shows 1 */
  const v = Math.min(max, Math.max(min, given));
  /* the committed value, which a press steps from (a controlled parent that did not take a step leaves it where it was),
     and a hold's own count, which goes on from each step it asked for, whether or not the parent has answered yet. A
     value committed meanwhile that the hold did not ask for (the app's own) is counted from instead */
  const vr = useLatest(v), range = useLatest({ min, max, step });
  const run = useRef(v), base = useRef(v), sent = useRef<number[]>([]);
  /* at each commit, not at the next step: two values may come between steps */
  useIsoLayoutEffect(() => {
    if (v === base.current) return;
    base.current = v;
    /* an answer to a step it asked for, and to those before it; they are asked for once */
    const i = sent.current.indexOf(v);
    if (i < 0) { run.current = v; sent.current = []; } else sent.current.splice(0, i + 1);
  }, [v]);
  /* direction of the last change, for the roll: up when increasing, down when decreasing */
  /* odometer: the new number rolls in from the side it came from, the old one rolls out the other way */
  const shown = useRef(v);
  const [dir, setDir] = useState<'up' | 'down' | undefined>(undefined);
  const [leaving, setLeaving] = useState<{ v: number; dir: 'up' | 'down'; id: number }[]>([]);
  const seq = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  useIsoLayoutEffect(() => {
    if (v === shown.current) return;
    const d = v > shown.current ? 'up' : 'down', old = shown.current;
    shown.current = v;
    /* reduced motion: a number changing is content, not motion — it just changes (two numbers cross-fading
       in one spot read as a blur) */
    if (prefersReducedMotion(root.current)) { setDir(undefined); setLeaving([]); return; }
    setDir(d);
    setLeaving((l) => [...l.slice(-2), { v: old, dir: d, id: ++seq.current }]);
  }, [v]);
  /* the hold's timers: the delay before it repeats (t) and the repeat (i) */
  const timer = useRef<{ t?: number; i?: number }>({});
  /* the sum's error is rounded away: at six places, or as many as the step or the value it steps from has when that is
     more (the value's own error, past its 15th digit, not counted); past the 100 places toFixed takes, at the digits a
     number holds */
  const sum = (from: number, d: number, step: number) => {
    const places = Math.max(6, decimals(step), decimals(Number(from.toPrecision(15))));
    return Number(places > 100 ? (from + d).toPrecision(16) : (from + d).toFixed(places));
  };
  /* one step up or down (dir) from a number, by the options of the moment: a hold goes on through a new min, max or step */
  const bump = (dir: 1 | -1, from: number, holding = false) => {
    const { min, max, step } = range.current;
    const nv = Math.min(max, Math.max(min, sum(from, dir * step, step)));
    /* counted before the app hears of it: it may commit another value there and then */
    run.current = nv;
    if (holding) sent.current.push(nv);
    if (nv !== from) setV(nv);
  };
  /* hold to repeat: after 400 ms, every 80 ms */
  const repeated = useRef(false);
  /* while a hold repeats, the number is not announced at each step (a screen reader would read a queue of numbers it
     has already passed): its live region is turned off, and once the hold ends (the button let go, a limit reached, or
     the stepper disabled) the number it stopped at is put in again, without its roll, once the last roll has ended,
     so it is said once. Only the number shown is rendered: an app's `format` is mounted once. The replay has its own
     timer and generation, so a release or leave after the hold has ended does not cancel it; a new press or step
     does, and it puts in only the number it stopped at (a number changed since is said by its own roll) */
  const [held, setHeld] = useState(false);
  const heldRef = useRef(false);
  const [replay, setReplay] = useState<{ v: number; n: number } | null>(null);
  const now = useRef<HTMLSpanElement>(null), gen = useRef(0), replayTimer = useRef<number | undefined>(undefined);
  const clearHold = () => { clearTimeout(timer.current.t); clearInterval(timer.current.i); timer.current = {}; };
  const cancelReplay = () => { gen.current++; clearTimeout(replayTimer.current); };
  const sayAgain = () => {
    cancelReplay();
    const g = gen.current, el = now.current, asked = run.current, was = vr.current;
    const rolls = el?.getAnimations?.() ?? [];
    void Promise.all(rolls.map((a) => a.finished.catch(() => {}))).then(() => {
      /* in a later commit than the one that turns the region back on, so the region is live when the number arrives */
      if (g === gen.current) replayTimer.current = window.setTimeout(() => {
        /* the number the parent settled on: the one the hold asked for last, or the one it stayed at, having refused that */
        const at = vr.current;
        if (g === gen.current && (at === asked || at === was)) setReplay({ v: at, n: ++seq.current });
      }, 0);
    });
  };
  /* ends a hold, as often as it is called: only the first call after a repeat puts the number in again */
  const stop = () => {
    clearHold();
    if (!heldRef.current) return;
    heldRef.current = false; setHeld(false); sayAgain(); sent.current = [];
  };
  /* a form's reset ends a hold, and the click its release brings is no step. Its number is said after the commit that
     brings it: one that came as the region was turned on again might not be */
  const field = useRef<HTMLInputElement>(null);
  const settle = usePressReset(root, field, () => {
    clearHold(); repeated.current = false;
    if (heldRef.current) { heldRef.current = false; setHeld(false); sent.current = []; queueMicrotask(sayAgain); }
    reset();
  });
  /* a press the stepper cancelled (disabled while it was down): the click that ends it is not a step, even when the
     stepper is enabled again before the release */
  const cancelled = useRef(false);
  /* the pointer whose press holds (and what it is: a mouse, a finger, a pen): its own release, leaving or cancelling
     ends the hold, not another pointer's */
  const by = useRef<{ id: number; type: string; on: Element | null; dir: 1 | -1 }>({ id: -1, type: '', on: null, dir: 1 });
  /* no step that way from a number: its button there is unavailable (useLimitPress) */
  const spent = (dir: 1 | -1, n: number) => dir > 0 ? n >= range.current.max : n <= range.current.min;
  const hold = (dir: 1 | -1) => (e: PointerEvent<HTMLButtonElement>) => {
    const b = e.currentTarget;
    /* only the primary button starts a hold, as only it clicks: a secondary or middle one (a mouse's, a pen's barrel)
       would step with no click, and a context menu it opens can take the release */
    if (e.button !== 0) return;
    /* a disabled button's press changes nothing, the end of a press cancelled before it included */
    if (b.matches(':disabled')) return;
    /* nor does one at the limit; another finger's hold goes on */
    if (spent(dir, vr.current)) return;
    stop(); cancelReplay(); repeated.current = false; cancelled.current = false; by.current = { id: e.pointerId, type: e.pointerType, on: e.currentTarget, dir };
    run.current = base.current = vr.current; sent.current = [];
    /* a fieldset around the stepper disabled during the press is seen when the hold would start and at each repeat; one
       disabled and enabled again in between is not (nothing tells the stepper), and its release steps as a tap would */
    timer.current.t = window.setTimeout(() => {
      if (b.matches(':disabled')) { cancelled.current = true; clearHold(); return; }
      timer.current.i = window.setInterval(() => {
        if (settle()) return;
        /* disabled since (by the stepper or a fieldset around it): no further step */
        if (b.matches(':disabled')) { cancelled.current = true; stop(); return; }
        repeated.current = true;
        if (!heldRef.current) { heldRef.current = true; setHeld(true); }
        bump(dir, run.current, true);
        /* at a limit the hold is over, before its release */
        if (spent(dir, run.current)) stop();
      }, 80);
    }, 400);
  };
  /* the click that ends a repeat or a cancelled press is not one more step; a keyboard click (detail 0) always is */
  const press = (dir: 1 | -1) => (e: MouseEvent<HTMLButtonElement>) => {
    if (e.defaultPrevented) return;   /* a reset came in its press (press-reset.ts) */
    if (e.detail > 0 && (repeated.current || cancelled.current)) { repeated.current = false; cancelled.current = false; return; }
    /* a click on the icon of a button a fieldset disables can still arrive here */
    if (e.currentTarget.matches(':disabled')) return;
    cancelReplay(); bump(dir, vr.current);
  };
  const letGo = (e: PointerEvent<HTMLButtonElement>) => { if (e.pointerId === by.current.id) stop(); };
  /* a hold whose release may never come ends where it is. A mouse with a second button down sends no pointerup until
     the last one is let go: the primary button's release is seen in a move. A context menu opened under the mouse that
     holds, on the button it holds (Ctrl+click on macOS), can take the release; a finger's long press may fire contextmenu with no menu and goes
     on (where a menu does open, the browser cancels the pointer). And the window losing focus mid-press (the one the
     stepper is in: a frame's own): the release goes elsewhere */
  const moved = (e: PointerEvent<HTMLButtonElement>) => {
    if (by.current.type === 'mouse' && e.pointerId === by.current.id && !(e.buttons & 1) && (timer.current.t ?? timer.current.i) !== undefined) stop();
  };
  const menu = (e: MouseEvent<HTMLButtonElement>) => { if (by.current.type === 'mouse' && e.currentTarget === by.current.on) stop(); };
  const end = useLatest(stop);
  useEffect(() => {
    const w = root.current?.ownerDocument.defaultView ?? window, blur = () => end.current();
    w.addEventListener('blur', blur);
    return () => w.removeEventListener('blur', blur);
  }, []);
  /* disabled: whatever press is under way ends before the next paint (its timers stop, a repeat says its number once) */
  useIsoLayoutEffect(() => {
    if (!disabled) return;
    if (timer.current.t !== undefined || timer.current.i !== undefined || heldRef.current) cancelled.current = true;
    stop();
  }, [disabled]);
  /* a hold ends at the commit that leaves it no step its way (a value or a limit the app gave): by its next repeat the
     app may have left the limit again */
  useIsoLayoutEffect(() => {
    if (timer.current.t !== undefined && spent(by.current.dir, v)) { cancelled.current = true; stop(); }
  }, [v, min, max]);
  const less = useLimitPress(), more = useLimitPress();
  /* heard by React before press-reset.ts hears of it */
  const limited = (dir: 1 | -1) => () => { settle(); return !disabled && spent(dir, vr.current); };
  /* hidden mid-hold (Activity, Suspense), the timers stop and no release comes: shown again, it is not held. The timers
     stop in a layout cleanup, which runs when a Suspense fallback hides the stepper too (a passive one does not) */
  useIsoLayoutEffect(() => { heldRef.current = false; setHeld(false); return () => { clearHold(); cancelReplay(); }; }, []);
  const again = replay !== null && replay.v === v;
  const forwarded = useMergedRefs(ref, root);
  return (
    <div ref={forwarded} role="group" aria-label={label} className={cx('sg-stepper', className)} {...rest} aria-disabled={disabled || ariaDisabled} data-disabled={disabled || undefined}>
      <button type="button" className="sg-stepper__btn" aria-label={m.decrease(label)} disabled={disabled} {...less(!disabled && v <= min, press(-1), limited(-1))} onPointerDown={hold(-1)} onPointerMove={moved} onPointerUp={letGo} onPointerLeave={letGo} onPointerCancel={letGo} onContextMenu={menu}><MinusIcon /></button>
      <span className="sg-stepper__value" aria-live={held ? 'off' : 'polite'}>
        {leaving.map((l) => (
          <span key={`out-${l.id}`} data-leave={l.dir} aria-hidden="true" onAnimationEnd={() => setLeaving((xs) => xs.filter((x) => x.id !== l.id))}>{format(l.v)}</span>
        ))}
        <span ref={now} key={again ? `${v}:${replay.n}` : v} data-roll={again ? undefined : dir}>{format(v)}</span>
      </span>
      <button type="button" className="sg-stepper__btn" aria-label={m.increase(label)} disabled={disabled} {...more(!disabled && v >= max, press(1), limited(1))} onPointerDown={hold(1)} onPointerMove={moved} onPointerUp={letGo} onPointerLeave={letGo} onPointerCancel={letGo} onContextMenu={menu}><PlusIcon /></button>
      <input ref={field} type="hidden" name={name || undefined} form={form} value={entry(v)} disabled={disabled} />
    </div>
  );
});
