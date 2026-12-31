import { forwardRef, useCallback, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { drag, isFocused, loop, motionFor, prefersReducedMotion, Spring } from '@satin-glass/core';
import { cx, useMergedRefs, useIsoLayoutEffect, useStableId, useLatest, useResettable } from './utils';
import { untitled } from './dev-warning';
import { useChoiceName } from './choice-name';
import { usePressReset } from './press-reset';
import { drawnRtl } from './rtl';

/* always a button of type "button": what makes a button submit or reset a form is not offered */
export type SwitchProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'value' | 'defaultValue' | 'type' | 'formAction' | 'formMethod' | 'formEncType' | 'formNoValidate' | 'formTarget'> & {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  /** the text beside the switch; a click on it toggles the switch, and it alone names the switch. An `aria-labelledby` or
      `aria-label` of the app's takes its place, and must contain the label's text as a word (WCAG 2.5.3): label "B",
      aria-label "Alerts for call (B)". With a label or a description there is a `<label>` around the switch, so do not
      put the switch inside another one. In a list, a switch at the end of a row is `ListItem`'s `trailing`, with an `aria-label` */
  label?: ReactNode;
  /** a smaller line under the label, read as the switch's description, not as part of its name: a switch with a
      description and no `label` needs an `aria-label`, or an `aria-labelledby` that points to its visible label. An
      app's `<label for>` on its own names it too, but with the description in the name: the browser takes the name
      from every `<label>` for a control, including the one the component puts around it */
  description?: ReactNode;
  /** class names for the `<label>` around the switch and its words, there only with a `label` or a `description`;
      `className` and `style` go on the switch itself */
  fieldClassName?: string;
  /** 'sm' is a smaller switch, for dense rows */
  size?: 'sm' | 'md';
  /** submitted with forms as `name=value` while the switch is on and not disabled; off, it adds nothing, as a native
      checkbox. The hidden input that carries it is on the page only while the switch is on. An empty name counts as
      none */
  name?: string;
  /** what is submitted while the switch is on (default "on"); not its state, which is `checked` */
  value?: string;
  /** the id of the form it belongs to (it submits and resets with it), for a switch outside its `<form>` (the HTML
      `form` attribute; default: the form it is in) */
  form?: string;
};

export const Switch = /* @__PURE__ */ forwardRef<HTMLButtonElement, SwitchProps>(function Switch({ checked, defaultChecked = false, onChange, label, description, fieldClassName, size = 'md', name, value = 'on', form, className, disabled, id, onClick, 'aria-describedby': describedBy, 'aria-labelledby': labelledBy, 'aria-label': ariaLabel, ...rest }, ref) {
  const [on, setOn, reset] = useResettable(checked, defaultChecked, onChange);
  const el = useRef<HTMLButtonElement>(null), box = useRef<HTMLLabelElement>(null);
  /* with words, a <label> holds the button; as the first of them comes, or the last goes, React makes the button anew:
     what is bound to it is bound again (`worded`), and the focus goes to the new one (`held`) */
  /* a 0 is a word, spaces alone are none, as for the name */
  const labelled = !untitled(label), described = !untitled(description), worded = labelled || described;
  const auto = useStableId('sg-switch'), iid = id || auto, names = useChoiceName('Switch', box, iid, label, description, labelledBy, ariaLabel);
  const dragged = useRef(false);
  const onRef = useLatest(on);
  /* press / drag looks live in React state so a re-render never strips them mid-gesture */
  const [pressed, setPressed] = useState(false);
  const pressedRef = useLatest(pressed);
  const [draggingSw, setDraggingSw] = useState(false);
  /* ends the press under way, committing nothing: neither its release nor the click that follows toggles */
  const letGo = useRef<(() => void) | null>(null);
  /* a press on the words is one on the switch: a reset during it ends that too */
  const [root] = useState(() => ({ get current() { return box.current ?? el.current; } }));
  const settle = usePressReset(root, el, () => { letGo.current?.(); dragged.current = false; reset(); }, worded);

  /* ---- the thumb: two edges on JS springs (like the tab bar's drop), so a retarget mid-flight keeps its speed.
     A tap retargets three times (press reach → toggle → release); CSS transitions restarted from rest each time,
     which is what made the switch feel slower than everything else. ---- */
  const eng = useRef<{ L: Spring; R: Spring; W: number; T: number; pad: number; reach: number; c0: number; pull: number; stop: (() => void) | null; squashed: boolean; wall: 'l' | 'r' | null; knock?: (() => void) | null } | null>(null);
  const geom = () => {
    const b = el.current!, cs = getComputedStyle(b), th = b.querySelector<HTMLElement>('.sg-switch__thumb')!;
    return { W: b.clientWidth, T: th.offsetHeight, pad: parseFloat(cs.getPropertyValue('--_pad')) || 2, reach: prefersReducedMotion(b) ? 0 : parseFloat(cs.getPropertyValue('--_reach')) || 6 };
  };
  const render = () => {
    const e = eng.current, b = el.current;
    if (!e || !b) return;
    const lo = e.pad, hi = e.W - e.pad;
    const l = Math.min(hi, Math.max(lo, e.L.value)), r = Math.max(lo, Math.min(hi, e.R.value));
    const th = b.querySelector<HTMLElement>('.sg-switch__thumb')!;
    th.style.setProperty('--sg-sw-l', `${l.toFixed(2)}px`);
    th.style.setProperty('--sg-sw-r', `${Math.max(r, l + 1).toFixed(2)}px`);
    /* the moment the leading edge meets the end of the rail, the knob squashes against it (personality) */
    if (e.wall && !e.squashed && ((e.wall === 'r' && e.R.value >= hi - 0.6) || (e.wall === 'l' && e.L.value <= lo + 0.6))) {
      e.squashed = true;
      squash(e.wall);
    }
  };
  const squash = (side: 'l' | 'r') => {
    const b = el.current, knob = b?.querySelector<HTMLElement>('.sg-switch__knob');
    if (!b || !knob || prefersReducedMotion(b)) return;
    const s = motionFor(b).squash;
    if (s <= 0) return;
    /* one knock on the personality's pop spring: the knob is pressed against the wall (narrower, a little taller)
       and springs back, swinging past round as far as the pop overshoots. Anchored at the wall, so the knob never
       leaves the rail. The push is sized so the deepest press is squash × 1.1 of its width (lively ≈ 15%). */
    const e = eng.current;
    e?.knock?.();
    /* the edges are measured from the inline start, drawn from the right edge right to left (controls.css) */
    knob.style.transformOrigin = (side === 'r') !== drawnRtl(b) ? 'right center' : 'left center';
    const { response, damping: z } = motionFor(b).pop, w = (2 * Math.PI) / response;
    const reachPeak = z < 1 ? Math.exp(-(z / Math.sqrt(1 - z * z)) * Math.atan(Math.sqrt(1 - z * z) / z)) : Math.exp(-1);
    const C = new Spring(0, 'pop', b); C.velocity = (s * 1.1 * w) / reachPeak;
    const paint = () => { knob.style.transform = `scale(${(1 - C.value).toFixed(4)}, ${(1 + C.value * 0.32).toFixed(4)})`; };
    const off = loop((dt) => {
      C.step(dt); paint();
      /* settled in scale units (the spring's own test is for pixels) */
      if (Math.abs(C.value) > 0.001 || Math.abs(C.velocity) > 0.02) return;
      knob.style.transform = ''; if (e) e.knock = null;
      return false;
    });
    if (e) e.knock = () => { off(); knob.style.transform = ''; e.knock = null; };
  };
  const run = () => {
    const e = eng.current;
    if (!e || e.stop) return;
    e.stop = loop((dt) => {
      e.L.step(dt); e.R.step(dt); render();
      if (e.L.settled && e.R.settled) { e.L.jump(e.L.target); e.R.jump(e.R.target); render(); e.stop = null; return false; }
    });
  };
  /* where the two edges belong for the state, a press reaching towards the other end (by nothing under
     reduced motion: geom) */
  const places = () => {
    const e = eng.current!, isOn = onRef.current, reach = pressedRef.current ? e.reach : 0;
    return { tl: isOn ? e.W - e.pad - e.T - reach : e.pad, tr: isOn ? e.W - e.pad : e.pad + e.T + reach };
  };
  /* the switch's size changed: measure again. At rest the edges go where the state says. While the thumb
     moves they keep their place along the rail and their speed, and are sent to the new end; under a finger the thumb
     keeps its place too, and the finger goes on from there */
  const remeasure = () => {
    const e = eng.current;
    if (!e) return;
    const n = geom();
    if (n.W === e.W && n.T === e.T && n.pad === e.pad) return;
    const k = (n.W - 2 * n.pad) / Math.max(1, e.W - 2 * e.pad), at = (x: number) => n.pad + (x - e.pad) * k;
    const to = at((e.L.value + e.R.value) / 2), moving = e.stop !== null;
    if (moving) for (const s of [e.L, e.R]) { s.value = at(s.value); s.velocity *= k; }
    Object.assign(e, n);
    const { tl, tr } = places();
    if (el.current!.dataset.drag !== undefined) {
      const half = (n.T + n.reach) / 2, c = Math.min(n.W - n.pad - half, Math.max(n.pad + half, to));
      e.c0 = c - e.pull; e.L.jump(c - half); e.R.jump(c + half);
    } else if (moving) { e.L.target = tl; e.R.target = tr; } else { e.L.jump(tl); e.R.jump(tr); }
    render();
  };
  /** move the edges to where the state says; the edge on the side of travel leads, the other trails a little */
  const go = (toggle: boolean) => {
    const e = eng.current, b = el.current;
    if (!e || !b) return;
    /* reduced motion: no reach on press and a rigid knob (both edges on the same short spring, no push) —
       it still slides, briefly and without overshoot, rather than snapping in three steps */
    const reduced = prefersReducedMotion(b);
    const isOn = onRef.current, { tl, tr } = places();
    if (reduced) {
      const m = motionFor(b).snappy;
      e.L.set(m); e.R.set(m); e.L.target = tl; e.R.target = tr; run();
      return;
    }
    /* short travel, quick spring: a switch moves ~20 px where a segmented control moves ~90, so it uses the
       personality's snappy spring at 0.62× response (same character, same overshoot) — otherwise it covers a
       quarter of the distance in the same time and reads as sluggish. A toggle also gets an initial push so it
       leaves at once instead of easing out of rest. */
    const snappy = motionFor(b).snappy;
    const lead = { response: snappy.response * 0.62, damping: snappy.damping };
    const trail = { response: snappy.response * 0.82, damping: Math.min(1, snappy.damping + 0.05) };
    const right = tr > e.R.target + 0.01 || tl > e.L.target + 0.01;
    if (right) { e.R.set(lead); e.L.set(trail); } else { e.L.set(lead); e.R.set(trail); }
    if (toggle) {
      e.wall = isOn ? 'r' : 'l'; e.squashed = false;
      const push = (sp: Spring, to: number) => { sp.velocity += (to - sp.value) * 7; };
      push(right ? e.R : e.L, right ? tr : tl);
      push(right ? e.L : e.R, right ? tl : tr);
    }
    e.L.target = tl; e.R.target = tr;
    run();
  };

  useIsoLayoutEffect(() => {
    const b = el.current;
    if (!b) return;
    const g = geom();
    const isOn = onRef.current;
    eng.current = { L: new Spring(isOn ? g.W - g.pad - g.T : g.pad, 'snappy', b), R: new Spring(isOn ? g.W - g.pad : g.pad + g.T, 'snappy', b), ...g, c0: 0, pull: 0, stop: null, squashed: true, wall: null };
    render();
    /* the thumb's edges are pixels measured from the switch: a switch mounted hidden (display: none — a settings bar a
       narrow layout swaps for a menu) measured 0 and kept a sliver of a thumb once shown. When its size changes,
       measure again */
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => remeasure());
    ro?.observe(b);
    return () => { ro?.disconnect(); eng.current?.stop?.(); eng.current?.knock?.(); eng.current = null; };
  }, [worded]);
  const firstOn = useRef(true);
  useIsoLayoutEffect(() => { if (firstOn.current) { firstOn.current = false; return; } go(true); }, [on]);
  useIsoLayoutEffect(() => { go(false); }, [pressed]);

  /* the drag is set up and taken down with the engine, in a layout effect: taken down in a passive one, it outlived the
     engine while the next page loaded (Suspense) or the switch unmounted, and a move in between read the null engine */
  useIsoLayoutEffect(() => {
    const b = el.current;
    if (!b || disabled) return;
    let startOn = false, box: DOMRect | null = null, engaged = false, holding = false, sign = 1;
    /* how far the pointer may stray before the switch lets go of it (the thumb then returns to where it was) */
    const SLOP_Y = 48, SLOP_X = 120;
    const off = drag(b, {
      axis: 'x',
      start: () => {
        /* a fieldset around it is disabled, which tells no one: asked at each step */
        if (b.matches(':disabled')) return false;
        letGo.current = () => { dragged.current = true; off.cancel(); };
        holding = true;
        dragged.current = false; engaged = false; startOn = onRef.current;
        const e = eng.current!;
        Object.assign(e, geom());
        const wide = e.T + e.reach;
        e.pull = 0;
        e.c0 = startOn ? e.W - e.pad - wide / 2 : e.pad + wide / 2;
        /* the edges run from the inline start: right to left, a move to the left is towards on */
        sign = drawnRtl(b) ? -1 : 1;
        box = b.getBoundingClientRect();
        setPressed(true);
      },
      move: ({ x, y, dx }) => {
        if (b.matches(':disabled')) { letGo.current?.(); return; }
        if (!dragged.current && Math.abs(dx) < 4) return;
        const e = eng.current!;
        const far = !box || y < box.top - SLOP_Y || y > box.bottom + SLOP_Y || x < box.left - SLOP_X || x > box.right + SLOP_X;
        dragged.current = true;
        if (far) {
          if (engaged) { engaged = false; setDraggingSw(false); delete b.dataset.drag; go(false); }
          return;
        }
        if (!engaged) { engaged = true; setDraggingSw(true); }
        const wide = e.T + e.reach;
        /* the direction turned mid-drag: carry on from where the thumb is, the other way */
        const now = drawnRtl(b) ? -1 : 1;
        if (now !== sign) { e.c0 += (sign - now) * dx; sign = now; }
        e.pull = sign * dx;
        const c = Math.min(e.W - e.pad - wide / 2, Math.max(e.pad + wide / 2, e.c0 + e.pull));
        /* the finger holds the thumb: both edges follow 1:1 */
        e.stop?.(); e.stop = null;
        e.L.jump(c - wide / 2); e.R.jump(c + wide / 2); render();
        b.dataset.drag = c > e.W / 2 ? 'on' : 'off';
      },
      end: (_i, cancelled) => {
        holding = false; letGo.current = null;
        const next = b.dataset.drag === 'on';
        const commit = dragged.current && engaged && !cancelled && b.dataset.drag !== undefined && !b.matches(':disabled');
        setDraggingSw(false);
        delete b.dataset.drag;
        engaged = false;
        if (commit && next !== startOn) setOn(next);
        else go(false);
        /* keep the press look until the click has toggled, so the thumb never snaps back for a frame */
        requestAnimationFrame(() => requestAnimationFrame(() => setPressed(false)));
      },
    });
    /* taken down mid-drag (hidden while the next page loads, then shown again; or disabled): no release will come here,
       so end the drag as a cancel would; the switch kept its pressed, accent look. `dragged` stays: WebKit still sends
       the hidden switch the release's click, which must not toggle it (a key's click is never swallowed, below). The
       engine is gone by now; it is made again where the state says */
    return () => {
      off(); letGo.current = null;
      if (!holding) return;
      holding = false; engaged = false;
      delete b.dataset.drag;
      setDraggingSw(false); setPressed(false);
    };
  }, [disabled, setOn, worded]);

  /* the focus, as the button is let go of: React detaches the ref while the old one is still in the page */
  const held = useRef<{ ring: boolean } | null>(null);
  const seat = useCallback((b: HTMLButtonElement | null) => {
    const old = el.current;
    if (!b) held.current = isFocused(old) ? { ring: old!.matches(':focus-visible') } : null;
    el.current = b;
  }, []);
  useIsoLayoutEffect(() => {
    const was = held.current;
    held.current = null;
    if (was && !isFocused(el.current)) el.current?.focus({ preventScroll: true, focusVisible: was.ring } as FocusOptions);
  }, [worded]);
  const forwarded = useMergedRefs(ref, seat);
  const control = (
    <>
      <button
        ref={forwarded}
        id={worded ? iid : id}
        role="switch"
        aria-checked={on}
        aria-describedby={cx(describedBy, described && `${iid}-d`) || undefined}
        disabled={disabled}
        form={form}
        /* the thumb is dragged sideways: a surface that is swiped away (Drawer) leaves the drag to it */
        data-sg-nodrag={disabled ? undefined : ''}
        className={cx('sg-switch', size === 'sm' && 'sg-switch--sm', pressed && 'is-pressed', draggingSw && 'is-dragging', className)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented || settle()) return;
          /* the click a drag ends in is the drag's, not a toggle; a click from Space or Enter (detail 0) always toggles,
             so one never waits behind a drag that was cut short */
          if (dragged.current) { dragged.current = false; if (e.detail !== 0) return; }
          /* a click on the thumb of a button a fieldset disables can still arrive here */
          if (e.currentTarget.matches(':disabled')) return;
          setOn(!on);
        }}
        {...rest}
        {...names}
        type="button"
      >
        <span className="sg-switch__thumb"><span className="sg-switch__knob" /></span>
      </button>
      {worded && (
        <span className="sg-switch-field__text">
          {labelled && <span id={names['aria-labelledby'] === `${iid}-l` ? `${iid}-l` : undefined}>{label}</span>}
          {described && <span id={`${iid}-d`} className="sg-switch-field__desc">{description}</span>}
        </span>
      )}
      {name && on && <input type="hidden" name={name} form={form} value={value} disabled={disabled} />}
    </>
  );
  if (!worded) return control;
  const onWords = (e: { target: EventTarget }) => !el.current?.contains(e.target as Node);
  /* `for` as well, though the button is inside: axe looks no further than an input in a <label> for whether what it
     labels is disabled, and would find fault with the contrast of a disabled switch's dimmed words */
  return (
    <label ref={box} htmlFor={iid} className={cx('sg-switch-field', fieldClassName)}
      /* the click a drag ends in goes to the switch, which holds the pointer; once it has let go of it (the button made
         anew in the middle), one let go over the words goes to them, and would toggle it once more: it is the drag's
         still. A press that begins on the words is a new one (a finger's drag ends in no click) */
      onPointerDown={(e) => { if (onWords(e) && !letGo.current) dragged.current = false; }}
      onClick={(e) => { if (onWords(e)) { if (dragged.current && e.detail !== 0) e.preventDefault(); dragged.current = false; } }}>
      {control}
    </label>
  );
});
