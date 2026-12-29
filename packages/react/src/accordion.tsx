/* Accordion (0.3; its motion settled in 0.5): sections that open in place. Buttons with aria-expanded control their
   regions. One press, one movement, the menus' bloom applied to a section: the region opens on the personality's
   smooth spring while its content unfolds from the heading on the pop spring — held at its top edge, from flat (by the
   personality's squash), settling with the pop's overshoot (calm: none) — and the chevron turns with the region.
   Closing folds the content back against the heading as the region shuts; it lands as soon as it
   reaches none. A press mid-way turns back from where it is, keeping its speed. Reduced motion: the height changes at
   once and the content fades in. */
import { forwardRef, useMemo, useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { deepActive, loop, motionFor, prefersReducedMotion, Spring } from '@satin-glass/core';
import { cx, drawnInside, focusLost, mergeRefs, useControllable, type UseList, useIsoLayoutEffect, useStableId } from './utils';
import { ChevronDownIcon } from './icons';
import { INERT } from './inert';
import { shownSlot } from './badge-slot';

/** one section of an Accordion (its `items`) */
export type AccordionItem = {
  /** the key that `expanded` and `onExpandedChange` list while this section is open; unique in the accordion */
  value: string;
  /** the heading, which opens and closes the section */
  title: ReactNode;
  /** quiet text at the end of the heading (a count, a date) */
  meta?: ReactNode;
  /** what the section shows when open */
  content: ReactNode;
  /** the heading cannot be pressed: the section stays as it is */
  disabled?: boolean;
};
export type AccordionProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onChange' | 'defaultValue'> & {
  /** the sections, top to bottom; each `value` is the key that `expanded` lists while it is open, and `meta`
      is quiet text at the end of the heading */
  items: readonly AccordionItem[];
  /** several open at once (default) or one at a time. One at a time, only the last of the open values that names a
      section is shown open (the one opened last), and no `onExpandedChange` is called for the others */
  multiple?: boolean;
  /** the keys of the open sections (controlled; use with `onExpandedChange`) */
  expanded?: readonly string[];
  /** the keys of the sections open at first, when uncontrolled (default none) */
  defaultExpanded?: readonly string[];
  /** called with the keys of the open sections when one is opened or closed */
  onExpandedChange?: (keys: string[]) => void;
  /** deprecated, the old name of `expanded`, which wins where both are given
      @deprecated use `expanded` */
  value?: readonly string[];
  /** deprecated, the old name of `defaultExpanded`, which wins where both are given
      @deprecated use `defaultExpanded` */
  defaultValue?: readonly string[];
  /** deprecated, the old name of `onExpandedChange`; where both are given, only that one is called
      @deprecated use `onExpandedChange` */
  onChange?: (open: string[]) => void;
  /** heading level of the titles (default 3) */
  level?: 2 | 3 | 4 | 5 | 6;
  /** where a heading's hover and press tint meets the separators: 'flush' (default) fills the space between them, as
      list and table rows do; 'inset' stops 4 px short of each, rounded with the control radius, as a Thinking row
      does. The heading is at least 48 px tall either way and its title stays in place, even when it wraps, so
      switching variants shifts nothing */
  variant?: 'flush' | 'inset';
  className?: string; style?: CSSProperties;
};

/* one section's motion. While it moves, `stop` cancels its frames and `atRest` gives the styles they painted back to
   the stylesheet; both are null at rest */
type Run = { s: Spring; P: Spring; stop: (() => void) | null; atRest: (() => void) | null; open: boolean };

const inRegion = (item: Element) => drawnInside(item.querySelector(':scope > .sg-accordion__region')!, deepActive(item.ownerDocument) as Element | null);

export const Accordion = /* @__PURE__ */ forwardRef<HTMLDivElement, AccordionProps>(function Accordion({ items, multiple = true, expanded, defaultExpanded, onExpandedChange, value, defaultValue, onChange, level = 3, variant = 'flush', className, ...rest }, ref) {
  const [listed, setOpen] = (useControllable as UseList)<string>(expanded ?? value, defaultExpanded ?? defaultValue ?? [], onExpandedChange ?? onChange);
  const id = useStableId('sg-acc');
  const root = useRef<HTMLDivElement>(null);
  const refs = useMemo(() => mergeRefs(ref, root), [ref]);
  const runs = useRef(new Map<string, Run>());
  const H = `h${level}` as 'h3';
  const open = multiple ? listed : listed.filter((v) => items.some((i) => i.value === v)).slice(-1);
  /* the section that held the focus, open, when this render closes it: read before the commit, which may remove what had
     the focus as well */
  const held = useRef<string | null>(null);
  held.current = null;
  if (root.current) for (const item of root.current.querySelectorAll<HTMLElement>(':scope > .sg-accordion__item[data-open]')) {
    if (!open.includes(item.dataset.value!) && inRegion(item)) held.current = item.dataset.value!;
  }
  const toggle = (v: string) => setOpen(open.includes(v) ? open.filter((x) => x !== v) : multiple ? [...open, v] : [v]);

  /* a section that opened or closed: its height runs on the spring from where it is now */
  useIsoLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    /* a section no longer among the items is forgotten (its motion stopped): one that comes back starts from how it is
       drawn then, not from how it was when it left, and an accordion whose items keep changing keeps no more runs
       than it has sections */
    const here = new Set<string>();
    for (const item of Array.from(el.querySelectorAll<HTMLElement>(':scope > .sg-accordion__item'))) here.add(item.dataset.value!);
    for (const [key, run] of runs.current) if (!here.has(key)) { run.stop?.(); run.atRest?.(); runs.current.delete(key); }
    for (const item of Array.from(el.querySelectorAll<HTMLElement>(':scope > .sg-accordion__item'))) {
      const key = item.dataset.value!, on = item.hasAttribute('data-open');
      const run = runs.current.get(key);
      if (!run) { runs.current.set(key, { s: new Spring(0, 'smooth', item), P: new Spring(on ? 1 : 0, 'pop', item), stop: null, atRest: null, open: on }); continue; }
      /* reduced motion turned on while it moved, its state unchanged: it is there at once (#610 R-249) */
      if (run.stop && prefersReducedMotion(item)) { run.stop(); run.atRest?.(); run.stop = run.atRest = null; }
      if (run.open === on) continue;
      run.open = on;
      /* closed with the focus in it: to its heading, unless the app has put it elsewhere */
      if (!on && held.current === key) {
        if (focusLost(item) || inRegion(item)) item.querySelector<HTMLElement>(':scope > .sg-accordion__heading > button:not(:disabled)')?.focus();
      }
      const region = item.querySelector<HTMLElement>('.sg-accordion__region')!, chev = item.querySelector<HTMLElement>('.sg-accordion__chevron');
      const con = item.querySelector<HTMLElement>('.sg-accordion__content');
      let full = (con?.offsetHeight ?? 0) || 1;
      /* where the content blooms from: flat against the heading, more so the livelier the personality */
      const sq = motionFor(item).squash;
      const sx0 = 0.98 - sq * 0.15, sy0 = 0.92 - sq * 2.6;
      if (prefersReducedMotion(item)) continue;   /* the stylesheet shows it, at once */
      /* where it starts: mid-way, wherever the spring is; at rest, the height it had (the stylesheet already shows the
         new state, so the DOM cannot say) */
      if (!run.stop) { run.s.set('smooth', item); run.s.jump(on ? 0 : full); run.P.set('pop', item); run.P.jump(on ? 0 : 1); }
      run.s.target = on ? full : 0;
      run.P.target = on ? 1 : 0;
      /* at rest the stylesheet holds it: auto height when open (content may change), none when closed */
      const atRest = () => { region.style.height = ''; if (chev) chev.style.transform = ''; if (con) { con.style.transform = ''; con.style.transformOrigin = ''; } };
      run.atRest = atRest;
      const paint = () => {
        const h = Math.max(0, run.s.value);
        region.style.height = `${h.toFixed(2)}px`;
        if (chev) chev.style.transform = `rotate(${((run.s.value / full) * 180).toFixed(2)}deg)`;
        if (!con) return;
        /* the content unfolds from the heading, as a menu from its anchor: held at its top edge, so the first line is
           the first to show (coming down from behind the heading, its end was: #610 R-252) */
        const q = 1 - run.P.value;
        con.style.transformOrigin = '50% 0';
        con.style.transform = `scale(${(1 - q * (1 - sx0)).toFixed(4)}, ${(1 - q * (1 - sy0)).toFixed(4)})`;
      };
      paint();
      run.stop ??= loop((dt) => {
        /* the system's setting changes with no render */
        if (prefersReducedMotion(item)) { run.atRest?.(); run.stop = run.atRest = null; return false; }
        /* content that grows as it opens (an answer still arriving) is followed to its new end */
        if (run.s.target !== 0) { const h = con?.offsetHeight ?? 0; if (h > 0 && h !== full) { full = h; run.s.target = h; } }
        run.s.step(dt); run.P.step(dt);
        /* closing ends at the end it reaches: a height cannot go below none, so it lands at once instead of ringing
           there (and the chevron with it) */
        const shut = run.s.target === 0 && run.s.value <= 0.5;
        if (shut) run.s.jump(0);
        paint();
        if (!shut && !(run.s.settled && run.P.settled)) return;
        run.s.jump(run.s.target); run.P.jump(run.P.target);
        atRest();
        run.stop = run.atRest = null;
        return false;
      });
    }
  });
  /* hidden (Suspense, Activity) or removed mid-way: a section still moving stops and is at rest, as the stylesheet
     shows it, so it is whole when shown again and its next press starts a new run. Cancelling the frames alone left
     the height it had reached, and a run that looked alive: no press moved the section again */
  useIsoLayoutEffect(() => () => {
    for (const r of runs.current.values()) if (r.stop) { r.stop(); r.atRest?.(); r.stop = r.atRest = null; }
  }, []);

  return (
    <div ref={refs} {...rest} className={cx('sg-accordion', variant === 'inset' && 'sg-accordion--inset', className)}>
      {items.map((it, i) => {
        const on = open.includes(it.value);
        return (
          <div key={it.value} className="sg-accordion__item" data-value={it.value} data-open={on || undefined}>
            <H className="sg-accordion__heading">
              <button type="button" id={`${id}-b${i}`} className="sg-accordion__trigger" aria-expanded={on} aria-controls={`${id}-r${i}`} disabled={it.disabled} onClick={() => toggle(it.value)}>
                <span className="sg-accordion__title">{it.title}</span>
                {shownSlot(it.meta) && <span className="sg-accordion__meta">{it.meta}</span>}
                <ChevronDownIcon className="sg-accordion__chevron" />
              </button>
            </H>
            <div id={`${id}-r${i}`} role="region" aria-labelledby={`${id}-b${i}`} className="sg-accordion__region" inert={on ? undefined : INERT}>
              <div className="sg-accordion__content">{it.content}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
});
