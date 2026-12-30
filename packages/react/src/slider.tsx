import { forwardRef, useEffect, useRef, useState, type CSSProperties, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type RefObject } from 'react';
import { drag, loop, motionFor, prefersReducedMotion, Spring } from '@satin-glass/core';
import { chain, cx, useMergedRefs, useIsoLayoutEffect, useLatest, useResettable } from './utils';
import { glassClass } from './glass-class';
import { usePressReset } from './press-reset';
import { decimals, stepFrom, validStep, entry } from './number-format';
import { drawnRtl } from './rtl';

export type SliderProps = Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> & {
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  /** fires once when the user lets go (or the system takes over a drag under way), or after a key that asks for another
      value, with the value asked for last (the current one when a press asked for no other). An app that adjusts or
      declines a value in `onChange` does the same here. Not after a vertical swipe that starts on the slider: a finger scrolls the page there, and leaves the value
      as it is */
  onChangeEnd?: (value: number) => void;
  /** the lowest value, at the start of the track */
  min?: number;
  /** the upper bound, at the end of the track: the highest value when it is a whole number of steps from `min` */
  max?: number;
  /** the value moves in multiples of this from `min` (arrow keys move one step; Page Up / Down a tenth of the range).
      A `max` between two multiples is not reached: the top is the last multiple below it (0 to 10 by 3 ends at 9).
      Only a positive finite number is used; any other is treated as 1 (default 1) */
  step?: number;
  disabled?: boolean;
  /** text in the bubble and for screen readers */
  format?: (value: number) => string;
  /** a bubble above the thumb shows the value while it is held, and for a moment after a key changes it */
  showValue?: boolean;
  /** submitted with forms as `name=value`: the number shown, within `min` and `max`, as plain digits (no unit or
      `format`); nothing while disabled. An empty name counts as none */
  name?: string;
  /** the id of the form it belongs to (it submits and resets with it), for a slider outside its `<form>` (the HTML
      `form` attribute; default: the form it is in) */
  form?: string;
};

/* Whether a fieldset around `field` bars it, for a control the browser does not disable itself (a div). A fieldset's
   change is told to no one below it, so those around are watched: their `disabled`, and which of their legends is the
   first (what is in that one is not barred). False on the server and in the first client render, which have no page to
   ask; the real answer comes before the first paint after hydration (the server's page may have been painted before,
   enabled). The control's own `disabled` (`own`) disables `field` too, so it is
   asked again when that changes */
function useBarred(field: RefObject<HTMLInputElement | null>, own: boolean | undefined): boolean {
  const [barred, setBarred] = useState(false);
  useIsoLayoutEffect(() => {
    const f = field.current;
    if (!f) return;
    const read = () => setBarred(f.matches(':disabled'));
    read();
    const seen = new MutationObserver(read);
    for (let s = f.closest('fieldset'); s; s = s.parentElement?.closest('fieldset') ?? null) seen.observe(s, { attributes: true, attributeFilter: ['disabled'], childList: true });
    return () => seen.disconnect();
  }, [own]);
  return barred;
}

/* how long the value bubble stays after a key changes the value (long enough to read "31 km"; a held key keeps it) */
const KEYED_BUBBLE_MS = 1000;
/* how far a finger moves before the slider knows a drag from a tap or a scroll (as PageControl's) */
const TOUCH_SLOP = 6;
export const Slider = /* @__PURE__ */ forwardRef<HTMLDivElement, SliderProps>(function Slider(
  { value, min = 0, max = 100, defaultValue = min, onChange, onChangeEnd, step: stepProp, disabled, format = (v) => String(v), showValue = true, name, form, className, style, tabIndex = 0, 'aria-disabled': ariaDisabled, ...rest }, ref,
) {
  const step = validStep(stepProp);
  const [given, setV, reset] = useResettable(value, defaultValue, onChange);
  /* shown and announced within min..max, whatever was given (a value of 0 on a 10–20 track sits at 10; one that is not
     a number, an empty input parsed, at min) */
  const v = Math.min(max, Math.max(min, Number.isNaN(given) ? min : given));
  const el = useRef<HTMLDivElement>(null);
  /* its form element: what it submits, the form it belongs to, and whether a fieldset around it is disabled (the slider
     itself, a div, is told of neither) */
  const field = useRef<HTMLInputElement>(null);
  const barred = () => !!field.current?.matches(':disabled');
  /* what it shows and says of that (the handlers ask, at the time) */
  const under = useBarred(field, disabled), off = disabled || under, unusable = !!off;
  /* ends the press under way, setting and saying nothing */
  const letGo = useRef<(() => void) | null>(null);
  const settle = usePressReset(el, field, () => { letGo.current?.(); reset(); });
  const [active, setActive] = useState(false);
  /* a key that changes the value shows the bubble for a moment (the thumb does not swell: nothing is held) */
  const [keyed, setKeyed] = useState(false);
  const keyedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(keyedTimer.current), []);
  /* the value a key asked for: the bubble shows once the value has become it, in the update the key makes (not for a
     key at the end of the track, nor when a controlled value is left as it was; the request is dropped once the key's
     event is over, so a value set later by other means does not show it) */
  const keyedTo = useRef<number | null>(null);
  useIsoLayoutEffect(() => {
    const to = keyedTo.current;
    if (to === null) return;
    keyedTo.current = null;
    if (to !== v || !showValue) return;
    setKeyed(true); clearTimeout(keyedTimer.current); keyedTimer.current = setTimeout(() => setKeyed(false), KEYED_BUBBLE_MS);
  }, [v, showValue]);
  const vRef = useLatest(v);
  /* the latest callback and range for the long-lived observer and drag handlers */
  const endRef = useLatest(onChangeEnd);
  /* the press under way, and the value asked for last in it, by the pointer or by a key. The next move, and the release,
     may come before React has committed it, so they go by this and not by the committed value */
  const pressed = useRef<{ asked?: number } | null>(null);
  /* the thumb is driven by a JS spring so it can carry character: on a press it travels with the personality's
     snappy spring; while dragged it trails the finger by `lag` and stretches with speed by `gel` (squash & stretch) */
  const motor = useRef<{ pos: Spring; W: number; tracking: boolean; gap: Spring | null; finger: number; stop: (() => void) | null } | null>(null);
  /* the nearest value on the grid from min, never past max: where max is off the grid (0 to 10 by 3) the top is the
     last value on it (9), by key, drag and End alike, as a range input's */
  const snap = (x: number) => {
    /* max is on the grid when the steps add up to it, give or take the error of the sum itself */
    const steps = (max - min) / step, whole = Math.round(steps), sum = whole * step + min;
    const onGrid = Math.abs(sum - max) <= 8 * Number.EPSILON * Math.max(Math.abs(min), Math.abs(max), Math.abs(whole * step));
    const last = onGrid ? whole : Math.floor(steps), k = Math.min(last, Math.round((x - min) / step));
    if (onGrid && k === last) return max;
    if (!(k > 0)) return min;
    /* added up in decimals, with every digit min and the step have. Not where one of them has more digits than a number
       holds for certain (1/3, 0.1 + 0.2: 15), whose error would be added up too: there it is rounded away, at six
       places, past the step's own first digits when it is finer, or at as many as the other one has */
    const sure = [min, step].filter((n) => Number(n.toPrecision(15)) === n);
    if (sure.length === 2 && Number.isSafeInteger(k)) return Math.min(max, stepFrom(min, 1, step, min, k));
    const places = Math.min(100, Math.max(6, 2 - Math.floor(Math.log10(step)), ...sure.map(decimals)));
    return Math.min(max, Math.max(min, Number((k * step + min).toFixed(places))));
  };
  const ratio = (x: number) => (x - min) / (max - min || 1);
  const ratioRef = useLatest(ratio);
  /* where the first render puts the fill, the thumb and the bubble, for the page a server sends: kept as it was then,
     so React writes it once and the motor's own values, from its first frame, are never overwritten */
  const [seed] = useState(() => { const r = Math.min(1, Math.max(0, ratio(v))).toFixed(4); return { '--_fp': r, '--_at': r } as CSSProperties; });

  const render = () => {
    const m = motor.current, s = el.current;
    if (!m || !s) return;
    const W = m.W || 1, pos = Math.min(W, Math.max(0, m.pos.value));
    const mo = motionFor(s);
    const k = mo.gel * Math.min(1.6, Math.abs(m.pos.velocity) / 900);
    s.style.setProperty('--_pos', `${pos.toFixed(2)}px`);
    s.style.setProperty('--_fp', (pos / W).toFixed(4));
    s.style.setProperty('--_gx', (1 + k).toFixed(3));
    s.style.setProperty('--_gy', (1 - k * 0.45).toFixed(3));
  };
  const run = () => {
    const m = motor.current;
    if (!m || m.stop) return;
    m.stop = loop((dt) => {
      if (m.tracking) m.pos.target = m.finger;
      /* 1:1 with the finger but for the gap it took hold across, which closes however fast the finger goes */
      if (m.tracking && m.gap) {
        m.gap.step(dt);
        if (m.gap.settled) m.gap = null;
        m.pos.jump(m.finger + (m.gap?.value ?? 0)); render();
        if (m.gap) return;
        m.stop = null; return false;
      }
      m.pos.step(dt); render();
      if (!m.tracking && m.pos.settled) { m.pos.jump(m.pos.target); render(); m.stop = null; return false; }
    });
  };
  const travelTo = (px: number, how: 'spring' | 'jump') => {
    const m = motor.current, s = el.current;
    /* no place to go to (a range that is not a number yet): the thumb stays, as a spring sent there never comes to rest */
    if (!m || !s || !Number.isFinite(px)) return;
    if (how === 'jump') { m.stop?.(); m.stop = null; m.pos.jump(px); render(); return; }
    m.pos.set('snappy', s); m.pos.target = px; run();
  };

  useIsoLayoutEffect(() => {
    const s = el.current;
    if (!s) return;
    motor.current = { pos: new Spring(0, 'snappy', s), W: s.clientWidth, tracking: false, gap: null, finger: 0, stop: null };
    s.style.setProperty('--_at', '0');   /* the motor places the thumb in px from here (--_pos) */
    travelTo(ratio(vRef.current) * s.clientWidth, 'jump');
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { const m = motor.current!; m.W = s.clientWidth; m.gap = null; travelTo(ratioRef.current(vRef.current) * m.W, 'jump'); }) : null;   /* missing in jsdom (#818) */
    ro?.observe(s);
    return () => { ro?.disconnect(); motor.current?.stop?.(); motor.current = null; };
  }, []);
  /* value changes that are not the finger (press, keyboard, a controlled update) travel on the spring */
  useIsoLayoutEffect(() => {
    const m = motor.current;
    if (m && !m.tracking) travelTo(ratio(v) * m.W, 'spring');
  }, [v, min, max]);

  /* with the motor, in a layout effect (as Switch's drag) */
  useIsoLayoutEffect(() => {
    const s = el.current;
    if (!s || unusable) return;
    /* the share of the track from its start: from the right edge right to left (controls.css), read at each press */
    let rtl = false;
    const at = (clientX: number) => {
      const r = s.getBoundingClientRect();
      return Math.min(1, Math.max(0, (rtl ? r.right - clientX : clientX - r.left) / (r.width || 1)));
    };
    /* a finger or a pen on the slider may be scrolling the page (touch-action: pan-y, controls.css), so its press
       waits: sideways for TOUCH_SLOP it takes hold, lifted before that it is a tap, and anything else is not the
       slider's, for as long as the finger is down. The mouse takes hold as it presses */
    let x0 = 0, y0 = 0, holding = false, gone = false, press: 'waits' | 'holds' | 'ignored' = 'holds';
    /* the press is prevented (no text selection, no compatibility mouse events), so the slider takes the focus
       itself; a focus given by script reads as keyboard focus (:focus-visible), so the ring is held back until a
       key is pressed (data-sg-pointer, until the next key or the focus leaves) */
    const takeFocus = () => {
      clearTimeout(keyedTimer.current); setKeyed(false); keyedTo.current = null;
      s.setAttribute('data-sg-pointer', '');
      s.focus({ preventScroll: true });
    };
    let touched = false;
    const takeHold = () => { press = 'holds'; holding = true; setActive(true); takeFocus(); };
    const valueAt = (x: number) => snap(min + at(x) * (max - min));
    const ask = (nv: number) => { const p = pressed.current!; if (nv !== (p.asked ?? vRef.current)) { p.asked = nv; setV(nv); } };
    let dropped = false;
    const off = drag(s, {
      start: ({ x, y, event }) => {
        if (barred()) return false;
        dropped = false; letGo.current = () => { dropped = true; off.cancel(); };
        x0 = x; y0 = y; pressed.current = {};
        rtl = drawnRtl(s);
        event.preventDefault();
        touched = event.pointerType === 'touch' || event.pointerType === 'pen';
        if (touched) { press = 'waits'; return; }
        takeHold();
        if (gone) return false;   /* disabled by the app as it took the focus: no drag begins */
        /* nor where it reset the form, or disabled a fieldset around */
        if (settle() || barred()) { holding = false; setActive(false); pressed.current = null; letGo.current = null; return false; }
        ask(valueAt(x));
        return gone ? false : undefined;   /* or taken down by the app as it heard of the value */
      },
      move: ({ x, y }) => {
        if (barred()) { letGo.current?.(); return; }
        const m = motor.current!;
        if (press === 'waits') {
          const dx = Math.abs(x - x0), dy = Math.abs(y - y0);
          if (Math.max(dx, dy) < TOUCH_SLOP) return;
          if (dx <= dy) { press = 'ignored'; return; }
          takeHold();
          /* the app may disable the slider, or reset the form, as it takes the focus: this drag is over then */
          if (gone || settle()) return;
          if (barred()) { letGo.current?.(); return; }
        }
        if (press === 'ignored') return;
        rtl = drawnRtl(s);
        const p = at(x);
        if (!m.tracking && Math.abs(x - x0) > 3) {
          /* from here the thumb follows the finger itself (not the stepped value), trailing by the personality's lag */
          m.tracking = true;
          const lag = motionFor(s).lag;
          if (lag > 0) m.pos.set({ response: lag, damping: 0.78 }); else { m.stop?.(); m.stop = null; }
          /* with no lag, a finger that took hold away from the thumb has it come over, as to a press, not jump */
          if (!(lag > 0) && touched) { m.gap = new Spring(m.pos.value - p * m.W, 'snappy', s); m.gap.target = 0; }
        }
        if (m.tracking) {
          m.finger = p * m.W;
          if (m.gap || (motionFor(s).lag > 0 && !prefersReducedMotion(s))) run(); else { m.pos.jump(m.finger); render(); }
        }
        ask(snap(min + p * (max - min)));
      },
      end: ({ x, y }, cancelled) => {
        const asked = pressed.current?.asked;
        pressed.current = null; letGo.current = null;
        /* a reset, or a fieldset disabled meanwhile, ended it, not the hand */
        const quiet = dropped || barred();
        if (press === 'ignored') return;
        if (press === 'waits') {
          /* a tap: the value goes to where the finger was lifted. Taken by the browser, or lifted above or below: nothing */
          press = 'ignored';
          const dx = Math.abs(x - x0), dy = Math.abs(y - y0);
          if (cancelled || quiet || (dy >= TOUCH_SLOP && dx <= dy)) return;
          rtl = drawnRtl(s);
          takeFocus();
          if (gone || settle() || barred()) return;
          const nv = valueAt(x); if (nv !== (asked ?? vRef.current)) setV(nv);
          if (!settle()) endRef.current?.(nv);
          return;
        }
        holding = false;
        const m = motor.current!;
        const was = m.tracking;
        /* let go while the thumb was still coming over: it goes on at that speed (from rest with reduced motion, so that
           it does not pass the value) */
        if (m.gap && !prefersReducedMotion(s)) m.pos.velocity = m.gap.velocity;
        m.tracking = false; m.gap = null;
        setActive(false);
        /* settle on the stepped value with the snappy spring (and let the gel relax) */
        if (was) travelTo(ratio(vRef.current) * m.W, 'spring');
        if (!quiet) endRef.current?.(asked ?? vRef.current);
      },
    });
    /* taken down mid-drag (as Switch): no release will come, so the value bubble goes and the thumb stops following the
       finger. Hidden by Suspense, the motor is gone already and is made again at the value; set up again for a new
       disabled (its own or a fieldset's), min, max or step, the motor stays, so it lets go of the finger and travels to the value (left tracking,
       the thumb stayed where the finger was and missed every later change). onChangeEnd is not called: the hand did not
       let go here */
    return () => {
      off(); gone = true; pressed.current = null; letGo.current = null;
      if (!holding) return;
      holding = false;
      setActive(false);
      const m = motor.current;
      if (m?.tracking) { m.tracking = false; m.gap = null; travelTo(ratioRef.current(vRef.current) * m.W, 'spring'); }
    };
  }, [unusable, min, max, step]);

  const onKey = (e: KeyboardEvent) => {
    el.current?.removeAttribute('data-sg-pointer');
    if (disabled || settle() || barred()) return;
    const big = Math.max(step, (max - min) / 10);
    /* ← and → move the thumb the way they point: right to left the values rise to the left (as a range input's, and
       as Chromium's accessibility Increase sends ← there); ↑ and ↓ raise and lower it either way. WebKit sends the
       arrow of the browser's own direction for VoiceOver's increment: an English Safari on a right-to-left page
       lowers the value with it (no event tells that arrow from a key) */
    const ahead = drawnRtl(e.currentTarget) ? -step : step;
    const map: Record<string, number> = { ArrowRight: ahead, ArrowUp: step, ArrowLeft: -ahead, ArrowDown: -step, PageUp: big, PageDown: -big };
    /* during a press a key goes on from what the press asked for last, which React may not have committed yet */
    const p = pressed.current, from = p?.asked ?? v;
    let nv: number | undefined;
    if (e.key in map) nv = snap(from + map[e.key]);
    else if (e.key === 'Home') nv = min;
    else if (e.key === 'End') nv = snap(max);
    if (nv === undefined) return;
    e.preventDefault();
    /* a key that changes nothing (End at the top) ends no change, and leaves the bubble to the key before it */
    if (nv !== from) { keyedTo.current = nv; if (p) p.asked = nv; setV(nv); if (!settle()) onChangeEnd?.(nv); }
    if (keyedTo.current !== null) setTimeout(() => { if (keyedTo.current === nv) keyedTo.current = null; }, 0);
  };
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    e.currentTarget.removeAttribute('data-sg-pointer');
    clearTimeout(keyedTimer.current); setKeyed(false); keyedTo.current = null;
    rest.onBlur?.(e);
  };

  const forwarded = useMergedRefs(ref, el);
  return (
    <div
      ref={forwarded}
      role="slider"
      tabIndex={off ? -1 : tabIndex}
      aria-valuemin={min} aria-valuemax={max} aria-valuenow={v} aria-valuetext={format(v)}
      aria-disabled={off || ariaDisabled}
      className={cx('sg-slider', active && 'is-active', keyed && !active && 'is-keyed', className)}
      style={{ ...seed, ...style }}
      {...rest}
      onKeyDown={chain(rest.onKeyDown, onKey)}
      onBlur={onBlur}
    >
      <span className="sg-slider__track"><span className="sg-slider__fill" /></span>
      <span className="sg-slider__thumb" />
      {showValue && <span className={cx('sg-slider__bubble', glassClass('strong'))} aria-hidden="true">{format(v)}</span>}
      <input ref={field} type="hidden" name={name || undefined} form={form} value={entry(v)} disabled={disabled} />
    </div>
  );
});
