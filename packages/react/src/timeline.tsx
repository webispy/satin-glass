/* Timeline (0.5): things in order — the steps of an order or a request, or a log of events.
   An <ol>; each item has a marker on a line that joins it to the next. The line only connects (design-language 8.1:
   a line, not a groove). Steps (status) and events (tone / icon) are told apart by type:
   - a step is done (a filled mark with a check), current (the position dot, aria-current="step") or upcoming (an
     empty ring); the line after a done step is the accent, the way travelled; shapes, not only colours, tell them
     apart, and a screen reader hears the status (labels.status);
   - an event has a dot in its tone, or its icon on a soft disc of that tone.
   When the current step moves, the move answers it the way a selection moves along its rail: the position dot
   travels along the line to the new step on the smooth spring, stretching the way it goes with the personality's
   squash, and pops into the new ring on arrival; the line it runs along fills in the accent behind it, and each step it
   passes turns done (its check draws) — or back to upcoming when it goes back. Calm: no stretch. Reduced motion:
   the marks change in place.
   An item added (a new event at the top of a log) opens its row on the smooth spring, the line reaching down to the
   next as it does, and its mark pops in; one removed folds its row away first. Reduced motion: it fades in, and goes
   at once. */
import { forwardRef, useContext, useMemo, useRef, type LiHTMLAttributes, type OlHTMLAttributes, type ReactNode } from 'react';
import { createContext } from './context';
import { loop, motionFor, prefersReducedMotion, Spring } from '@satin-glass/core';
import { cx, mergeRefs, useIsoLayoutEffect, type Tone } from './utils';
import { CheckIcon } from './icons';
import { shownSlot } from './badge-slot';
import { useMessages, useWordLang } from './messages';
import { useRows } from './rows';

/** a TimelineItem's place in a sequence of steps: done (a tick), current or upcoming (an empty ring) */
export type TimelineStatus = 'done' | 'current' | 'upcoming';
type Labels = { status?: Partial<Record<TimelineStatus, string>> };
/* the list's own words and locale, for its items */
const LabelsCtx = /* @__PURE__ */ createContext<{ labels?: Labels; locale?: string }>({});

export type TimelineProps = Omit<OlHTMLAttributes<HTMLOListElement>, 'children'> & {
  children: ReactNode;
  /** what a screen reader hears for each status (default Completed / Current / Upcoming) */
  labels?: Labels;
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
  'aria-label'?: string;
  /** the id of a heading that names the list (in place of `aria-label`) */
  'aria-labelledby'?: string;
};

const MARK = 24;   /* the marker box; its centre is where the dot sits */

export const Timeline = /* @__PURE__ */ forwardRef<HTMLOListElement, TimelineProps>(function Timeline({ children, labels, locale, className, ...rest }, ref) {
  const list = useRef<HTMLOListElement>(null), bead = useRef<HTMLLIElement>(null);
  const refs = useMemo(() => mergeRefs(ref, list), [ref]);
  /* the step that was current at the last commit (none: null); undefined before the first */
  const last = useRef<HTMLElement | null | undefined>(undefined);

  /* items that came and went: the ones removed stay, folding away, until their row is gone. Before the dot's effect,
     so the dot measures the rows as they are about to be painted: a row that came still closed, one that goes still
     whole */
  const shown = useRows(children, list, 'sg-timeline__item', '.sg-timeline__marker');

  /* the current step moved: the dot travels to it. One spring for the dot, kept across moves: a new step chosen while
     it travels turns it from where it is, at the speed it has. Every step's look follows the dot — done above it,
     upcoming below it, current once the dot has reached it — so quick presses can never leave a stale mark; at rest
     each step takes its own status again (data-status, which only React writes). */
  /* (of a move: `steps` the steps it was worked out on, `to` the one it goes to, `arrived` once the dot is on it,
     `pressed` while the spring is past it; `y` where the dot was last drawn, `zx` and `zy` where that step's mark
     then was; `end` stops it, at rest) */
  type Move = { s: Spring; stop: (() => void) | null; ring: (() => void) | null; end: () => void; steps: HTMLElement[]; to: HTMLElement; arrived: boolean; pressed: boolean; y: number; zx: number; zy: number };
  const dot = useRef<Move | null>(null);
  useIsoLayoutEffect(() => {
    const ol = list.current, b = bead.current;
    if (!ol || !b) return;
    const steps = (Array.from(ol.children) as HTMLElement[]).filter((e) => e.dataset.kind === 'step' && e.dataset.phase !== 'leave');
    const to = steps.findIndex((li) => li.getAttribute('aria-current') === 'step');
    const was = last.current, now = to < 0 ? null : steps[to];
    last.current = now;
    const d = dot.current, moving = !!d?.stop;
    if (was === undefined) return;
    /* (the ring's spring, which runs on a little after the dot has landed, is motion too) */
    const reduced = (moving || !!d?.ring || was !== now) && prefersReducedMotion(ol);
    /* a mark's centre in the list, and the ends of the line under it */
    const place = (li: HTMLElement) => { const m = li.querySelector<HTMLElement>('.sg-timeline__marker')!; return { x: li.offsetLeft + m.offsetLeft + MARK / 2, y: li.offsetTop + m.offsetTop + MARK / 2, top: li.offsetTop + 28, bottom: li.offsetTop + li.offsetHeight - 4 }; };
    const rowsMove = () => !!ol.querySelector(':scope > [data-sg-moving]');
    /* the same step is current: nothing moves. With the dot on its way to it, the move goes on as it is, unless what
       it was worked out on has changed: the steps (some came, went or changed places), or where the step's mark
       stands with no row moving (something else in the list changed places), when it is worked out again from where
       the dot is. (Rows that open or fold carry the dot with them as it is, below.) */
    if (was === now && !reduced) {
      if (!moving) return;
      const z = place(now!);
      if (d!.steps.length === steps.length && steps.every((li, i) => li === d!.steps[i]) && (rowsMove() || (Math.abs(z.x - d!.zx) <= 0.5 && Math.abs(z.y - d!.zy) <= 0.5))) return;
    }
    /* where the step that was current is now: found by its element (React keeps a keyed row's), not by the index it
       had, which a step added or removed above it shifts and which is past the end once the step itself is removed.
       None (-1) when no step was current or that one has gone (removed, and folding away): the dot has nowhere to
       start from, and the marks change in place unless it is already on its way */
    const from = was ? steps.indexOf(was) : -1;
    /* (every step in the list, one folding away too: given back before it is gone, it is the same element, with the
       look the dot left it) */
    const settle = () => {
      ol.dataset.landing = '';
      for (const li of ol.querySelectorAll<HTMLElement>(':scope > [data-kind="step"]')) { li.dataset.look = li.dataset.status!; delete li.dataset.pass; delete li.dataset.arriving; li.style.removeProperty('--_fill'); }
      delete ol.dataset.moving; delete ol.dataset.hold; b.style.display = '';
      requestAnimationFrame(() => requestAnimationFrame(() => { delete ol.dataset.landing; }));
    };
    const measure = () => steps.map(place);
    const pos = to < 0 || reduced || (from < 0 && !moving) ? null : measure();
    /* nowhere to go, or to start from; or the two on one spot (the new current step is a row that came with the
       change, still closed above the old one: its mark comes with its row) */
    if (!pos || (!moving && Math.abs(pos[from].y - pos[to].y) < 0.5)) { d?.stop?.(); if (d) d.stop = null; if (reduced) d?.ring?.(); settle(); return; }

    /* lay the new state out with no transitions (React's new looks would otherwise start fading before the looks the
       dot holds are set); they come back next frame, for the steps the dot passes */
    ol.dataset.hold = '';
    /* The move is worked out on the rows as they stand now (`pos`): where the dot starts, how far it goes. Rows that
       open or fold while it travels (a step added or removed with the change) carry the steps along, so what is drawn
       is read from the rows as they are in each frame (`live`): the dot keeps its place between the two steps it is
       between, starts on the mark it leaves and ends on the one it reaches, wherever the rows have taken them. With
       no row moving the two are the same, and nothing is read again */
    let live = pos, followed = false;
    const sq = motionFor(ol).squash, z = pos[to];
    /* the steps the dot's place is read between: each that stands on a spot of its own in `pos`; of those on one spot
       (a row still closed, and the next), the one nearest the step it goes to, so the dot never steps from one to
       the other */
    const knots: number[] = [];
    for (let i = 0; i < pos.length; i++) {
      const k = knots[knots.length - 1];
      if (k === undefined || pos[i].y - pos[k].y > 1e-6) knots.push(i);
      else if (Math.abs(i - to) < Math.abs(k - to)) knots[knots.length - 1] = i;
    }
    /* a height among `pos` as it is among `live` (past the first or the last step: as far from it) */
    const drawn = (y: number) => {
      if (live === pos) return y;
      let a = 0;
      while (a < knots.length - 2 && pos[knots[a + 1]].y <= y) a++;
      const i = knots[a], j = knots[Math.min(a + 1, knots.length - 1)], t = (y - pos[i].y) / (pos[j].y - pos[i].y || 1);
      return i === j || t <= 0 ? live[i].y + (y - pos[i].y) : t >= 1 ? live[j].y + (y - pos[j].y) : live[i].y + t * (live[j].y - live[i].y);
    };
    let s: Spring;
    /* already on its way: from where it is drawn (rows may have carried it since its move was worked out), at the
       speed it has; pressed flat on the step it had reached, it is at rest there */
    if (moving) { s = d!.s; d!.stop!(); s.value = d!.y; if (d!.pressed) s.velocity = 0; } else { s = new Spring(pos[from].y, 'smooth', ol); }
    s.target = z.y;
    const dir = s.target >= s.value ? 1 : -1;
    /* (turned to where the same step now is after reaching it: it has arrived, and its ring is not knocked again) */
    let arrived = moving && d!.to === now && d!.arrived;
    const run0: Move = dot.current = { s, stop: null, ring: d?.ring ?? null, end: () => { run0.stop?.(); run0.stop = null; run0.ring?.(); settle(); }, steps, to: now!, arrived, pressed: false, y: s.value, zx: z.x, zy: z.y };
    for (const [i, li] of steps.entries()) { if (i < steps.length - 1) li.dataset.pass = ''; if (i === to && !arrived) li.dataset.arriving = ''; else delete li.dataset.arriving; }
    ol.dataset.moving = '';
    b.style.display = 'block';

    /* the ring takes the dot: as it arrives, the ring is pushed in (a velocity, not a jump) and springs back past its
       size on the pop spring — a shrink and a swell that start from where it is */
    const ring = steps[to].querySelector<HTMLElement>('.sg-timeline__marker');
    const knock = () => {
      if (!ring) return;
      run0.ring?.();
      const R = new Spring(1, 'pop', ol); R.velocity = -(2 + sq * 8);
      /* settled in scale units (the spring's own test is for pixels) */
      const off = loop((dt) => {
        R.step(dt); ring.style.transform = `scale(${R.value.toFixed(4)})`;
        if (Math.abs(R.value - 1) > 0.001 || Math.abs(R.velocity) > 0.02) return;
        ring.style.transform = ''; run0.ring = null;
        return false;
      });
      run0.ring = () => { off(); ring.style.transform = ''; run0.ring = null; };
    };
    /* the dot stays on its rail: past the step it is going to, the spring's overshoot presses it flat there instead
       (a switch knob reaching its end); while it travels it stretches the way it goes */
    const paint = () => {
      /* the rows as they are, while one moves and once more when the last has come to rest */
      const rows = rowsMove();
      if (rows || followed) live = measure();
      followed = rows;
      const over = (s.value - z.y) * dir;
      const y = over > 0 ? z.y : s.value, ly = drawn(y);
      const k = Math.min(sq * 3, (Math.abs(s.velocity) / 900) * sq * 4);
      const press = over > 0 ? Math.min(0.45, over / 10) : 0;
      const sy = press ? 1 - press : 1 + k, sx = press ? 1 + press * 0.6 : 1 - k * 0.35;
      b.style.transform = `translate(${live[to].x - 4}px, ${ly - 4}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
      if (!arrived && Math.abs(y - z.y) < 0.5) { arrived = true; delete steps[to].dataset.arriving; knock(); }
      run0.y = ly; run0.pressed = over > 0; run0.arrived = arrived; run0.zx = live[to].x; run0.zy = live[to].y;
      for (const [i, li] of steps.entries()) {
        /* the line it runs along fills in the accent down to the dot (each keeps its gaps by the marks; a row still
           closed has no line to fill: full once the dot is past it) */
        if (i < steps.length - 1) { const len = live[i].bottom - live[i].top; li.style.setProperty('--_fill', (len > 0 ? Math.max(0, Math.min(1, (ly - live[i].top) / len)) : ly > live[i].top ? 1 : 0).toFixed(4)); }
        const look = i === to && arrived ? 'current' : live[i].y < ly - 0.5 ? 'done' : live[i].y > ly + 0.5 ? 'upcoming' : null;
        if (look && li.dataset.look !== look) li.dataset.look = look;
      }
    };
    paint();
    requestAnimationFrame(() => { delete ol.dataset.hold; });
    run0.stop = loop((dt) => {
      s.step(dt); paint();
      /* landed once it is in place to the eye (the spring's sub-pixel tail would hold the ring back) */
      if (!(arrived && Math.abs(s.value - z.y) < 0.5 && Math.abs(s.velocity) < 30)) return;
      s.jump(s.target); paint(); settle();
      run0.stop = null;
      return false;
    });
  });
  /* unmounted, or hidden by Suspense or Activity: a move under way ends at rest, so the list shown again stands as its
     steps say (the effect above finds the same step current, and nothing to do) */
  useIsoLayoutEffect(() => () => { const d = dot.current; if (d?.stop) d.end(); else d?.ring?.(); }, []);

  const own = useMemo(() => ({ labels, locale }), [labels, locale]);
  return (
    <LabelsCtx.Provider value={own}>
      <ol ref={refs} {...rest} className={cx('sg-timeline', className)}>
        {/* the travelling dot: first, and an <li> (an <ol> holds only items), hidden from assistive technology, so the
            last step stays :last-child (no line or gap after it) */}
        <li ref={bead} className="sg-timeline__bead" aria-hidden="true" />
        {shown}
      </ol>
    </LabelsCtx.Provider>
  );
});

type ItemBase = Omit<LiHTMLAttributes<HTMLLIElement>, 'children' | 'title'> & {
  /** (internal: set by Timeline to the item's key; do not set it) */
  itemKey?: string;
  /** (internal: set by Timeline on an item folding away; do not set it) */
  phase?: 'leave';
  /** what happened, or the step's name; a step's status is read out after it */
  title: ReactNode;
  /** more detail under the title */
  description?: ReactNode;
  /** when it happened; a <time dateTime="…"> is best */
  time?: ReactNode;
};
export type TimelineItemProps = ItemBase & (
  /** a step in a sequence */
  | {
      /** makes it a step: done (a tick), current (aria-current="step") or upcoming (an empty ring); not with tone or icon */
      status: TimelineStatus; tone?: never; icon?: never }
  /** an event in a log */
  | {
      status?: never;
      /** an event's colour: its dot, or the disc behind its icon (default neutral) */
      tone?: Tone;
      /** an event's icon, on a soft disc of its tone, in place of the dot (decorative) */
      icon?: ReactNode }
);

export const TimelineItem = /* @__PURE__ */ forwardRef<HTMLLIElement, TimelineItemProps>(function TimelineItem({ title, description, time, status, tone, icon, itemKey, phase, className, ...rest }, ref) {
  const { labels, locale } = useContext(LabelsCtx), words = useMessages(locale).timeline, lang = useWordLang(locale);
  const kind = status ? 'step' : icon ? 'icon' : 'event';
  return (
    <li ref={ref} {...rest} className={cx('sg-timeline__item', className)} data-key={itemKey} data-phase={phase} data-kind={kind} data-status={status ?? kind} data-look={status ?? kind} data-tone={status ? undefined : tone ?? 'neutral'}
      aria-current={status === 'current' ? 'step' : undefined}>
      <span className="sg-timeline__marker" aria-hidden="true">
        {status ? <CheckIcon className="sg-timeline__check" /> : icon}
      </span>
      <div className="sg-timeline__body">
        <div className="sg-timeline__head">
          <span className="sg-timeline__title">
            {title}
            {status && <span className="sg-visually-hidden" lang={lang(labels?.status?.[status], words, status)}>{`, ${labels?.status?.[status] ?? words[status]}`}</span>}
          </span>
          {shownSlot(time) && <span className="sg-timeline__time">{time}</span>}
        </div>
        {description && <div className="sg-timeline__desc">{description}</div>}
      </div>
    </li>
  );
});
