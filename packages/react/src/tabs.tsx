/* Tabs (0.3): sections of one page. The underline is the droplet bridge of the tab bar and segmented control (core
   bridge), so selection travels the same way everywhere, and too many tabs scroll sideways like those do (core
   overflow strip: faded ends, the selected tab kept in view). WAI-ARIA tabs: arrow keys move (and select, unless
   activation="manual"), Home/End; each tab controls its panel. Panels slide in from the side you moved towards,
   and each tab's content mounts afresh (its own subtree, so contents with the same shape never share state).
   A row of filter choices is not tabs: use chips (or a segmented control for two to five options).
   variant="pill" (0.6): the tabs wrap onto as many lines as they need instead of scrolling — every section stays in
   sight on a phone (benchmark families, report sections). A drop cannot travel between lines, so the chosen pill
   wears the raised face itself (the chosen value is raised, 8.1) and the change is a short paint, with the press. */
import { forwardRef, useDeferredValue, useRef, type HTMLAttributes, type KeyboardEvent, type ReactElement, type ReactNode, type Ref, type RefObject } from 'react';
import { animate, fade, prefersReducedMotion, timing, activeIn } from '@satin-glass/core';
import { cx, dataAttrs, focusLost, type DataAttributes, tabStop, useControllable, useIsoLayoutEffect, useStableId } from './utils';
import { Badge } from './controls';
import { BadgeSlot } from './badge-slot';
import { useBridge } from './use-bridge';
import { play } from './waapi';

/** one tab of Tabs (its `items`) */
export type TabItem<T extends string = string> = {
  /** `data-*` attributes for the item's tab (its button), such as a test's hook; not for its panel */
  dataAttributes?: DataAttributes;
  /** the value this tab stands for: what `value` and `onChange` carry when it is selected; unique, and kept for as long
      as the tab exists */
  value: T;
  /** the tab's text */
  label: ReactNode;
  /** an icon before the label */
  icon?: ReactNode;
  /** after the label: a number or string becomes a neutral Badge; any other node is shown as it is */
  badge?: ReactNode;
  /** the tab cannot be selected; the arrow keys pass it by */
  disabled?: boolean;
  /** what the panel below shows while this tab is selected */
  content?: ReactNode;
};
export type TabsProps<T extends string = string> = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onChange' | 'defaultValue'> & {
  /** the tabs, in order, each `value` unique and kept for as long as its tab exists; a selected item's `content`
      shows in the panel below (without any, render the panel yourself); a number or string `badge` becomes a
      neutral Badge. By default, when the panel shows another tab, that tab's `content` mounts afresh: typed text,
      scroll positions and component state inside the previous tab do not carry over, and are not kept for a return
      to it; to keep typed text and state, set `keepMounted`, or hold the state in the app, above `Tabs`. If the
      focus was inside the content that went, the panel takes it unless something else has. */
  items: readonly TabItem<T>[];
  value?: T; defaultValue?: T; onChange?: (value: T) => void;
  /** 'underline' (default): one line, scrolls when it overflows; 'pill': wraps onto more lines */
  variant?: 'underline' | 'pill';
  /** 'auto': arrow keys move focus and select; 'manual': arrow keys move focus, and Enter or Space selects */
  activation?: 'auto' | 'manual';
  /** names the tab list */
  'aria-label'?: string;
  /** names the tab list by another element's id */
  'aria-labelledby'?: string;
  /** class for the panel (when items carry content); with `keepMounted`, for each panel */
  panelClassName?: string;
  /** keeps each tab's content mounted once it has been shown, hidden while another tab is selected, so typed text
      and component state are there on a return to it; scroll positions inside it start again, as hiding resets them
      (default false: the content mounts afresh each time its tab is shown). Every tab with content has its panel from the first render; its content mounts the
      first time it is shown, and unmounts when the tab leaves `items` (or `keepMounted` is turned off). Hidden
      content keeps running: its effects, timers and subscriptions go on, its form fields are still submitted, and an
      overlay it opened stays open unless the app closes it */
  keepMounted?: boolean;
};

export const Tabs = /* @__PURE__ */ forwardRef(function Tabs<T extends string = string>({ items, value, defaultValue, onChange, variant = 'underline', activation = 'auto', 'aria-label': label, 'aria-labelledby': labelledBy, className, panelClassName, keepMounted = false, ...rest }: TabsProps<T>, ref: Ref<HTMLDivElement>) {
  const [v, setV] = useControllable<T>(value, defaultValue ?? items.find((i) => !i.disabled)?.value ?? items[0]?.value, onChange);
  /* no tab holds the value (the items came after the first render, the selected tab was removed, the value names
     none): the first enabled tab, or the first when all are disabled, as the default above. The value itself is
     kept, and no onChange is called: nobody chose, and a tab that comes back is selected again */
  const held = items.findIndex((i) => i.value === v);
  const index = held >= 0 ? held : Math.max(0, items.findIndex((i) => !i.disabled));
  const target = items[index]?.value;
  const stop = tabStop(index, items.length, (i) => !!items[i].disabled);
  const list = useRef<HTMLDivElement>(null), ind = useRef<HTMLSpanElement>(null), panel = useRef<HTMLDivElement>(null);
  const id = useStableId('sg-tabs');
  /* the tab itself answers at once; the panel's content (charts, tables…) renders as a transition, in slices,
     so a heavy panel never blocks the frame the tap lands in. The value is deferred, not the position, so reordering
     or removing items meanwhile never gives the panel another tab's content (or label); the selected tab's value, not
     the value given, so the press that leaves a tab chosen for want of one is deferred as any other */
  const shownValue = useDeferredValue(target);
  const found = items.findIndex((i) => i.value === shownValue);
  const shown = found >= 0 ? found : index;
  const cur = items[shown];
  const key = cur?.value;
  const prev = useRef({ value: key, index: shown });
  /* the value of the tab whose content went while holding the focus */
  const left = useRef<T | undefined>(undefined);
  const hasPanels = items.some((i) => i.content !== undefined);
  /* keepMounted: the tabs whose content has been shown, recorded once a render showing it has committed (a deferred
     render that is dropped, a tab skipped while it suspended, records nothing), less those no longer in items */
  const kept = useRef(new Set<T>());
  /* keepMounted: the panel shown after the last commit, and whether it held the focus when the selection changed
     (read in the render that changes it, from the panel's own root, before any commit changes the DOM): so a focus
     taken before hydration counts, one that left the panel earlier does not, and one in a field the same update
     removes does. It holds until the panel shown changes, which may be a deferred render later */
  const shownPanel = useRef<HTMLDivElement | null>(null);
  const heldFocus = useRef(false);
  const lastTarget = useRef(target);
  if (keepMounted && target !== lastTarget.current) {
    lastTarget.current = target;
    const p = shownPanel.current, a = p && (p.getRootNode() as Document | ShadowRoot).activeElement;
    heldFocus.current = !!(p && a && p.contains(a));
  }
  /* the underline travels as a droplet (not draggable: tabs are pressed, not slid); pills have no indicator, so no
     bridge or overflow strip either */
  /* the tab that has the focus as this render begins: it may be gone, or disabled, once it is committed */
  const focused = useRef<HTMLButtonElement | null>(null);
  const has = list.current && activeIn(list.current);
  focused.current = has && has.parentElement === list.current ? has as HTMLButtonElement : null;
  useBridge(list, ind, index, () => {}, false);
  useIsoLayoutEffect(() => {
    const p = panel.current, before = prev.current;
    /* where the panel's own root (a document or a shadow root) has the focus now, and whether it is lost: nowhere, or
       in a panel just hidden (browsers move it out a moment later) */
    const root = p?.getRootNode() as Document | ShadowRoot | undefined, a = root?.activeElement;
    const nowhere = !a && (!p || p.ownerDocument.activeElement === p.ownerDocument.body);
    const lost = nowhere || a === p?.ownerDocument.body || !!a?.closest('.sg-tabs__panel[hidden]');
    /* kept panels are hidden or removed, not unmounted with their content: the one shown before held the focus */
    const old = keepMounted ? shownPanel.current : null;
    const gone = !keepMounted ? left.current : old && old !== p && heldFocus.current ? before.value : undefined;
    heldFocus.current = false;
    left.current = undefined;
    /* the focus went with the content it was in (a button in the panel that switched tabs, a value set by the
       app): it moves to the panel, which is named by the new tab, unless something else has taken it */
    if (p && gone !== undefined && gone !== key && lost) p.focus({ preventScroll: true });
    /* the new panel slides in from the side moved towards, measured from where the previous tab sits (or last
       sat, if removed); right to left, a later tab is to the left */
    const from = items.findIndex((i) => i.value === before.value);
    const dir = Math.sign(shown - (from >= 0 ? from : before.index));
    if (!p || !dir) return;
    /* the first tabs to arrive with none of them holding the value: no panel was shown and nobody moved, so the one
       chosen does not slide in (it did not when that was always the first) */
    if (before.value === undefined && held < 0) return;
    if (prefersReducedMotion(p)) { fade(p, 0, 1, timing.appear); return; }
    const side = list.current && getComputedStyle(list.current).direction === 'rtl' ? -dir : dir;
    /* as a popup blooms: there at once (70 ms), its slide on the spring. On one spring with the slide, the fade left the
       panel's place empty for a frame or two (#610 R-254) */
    play(p, [{ opacity: 0 }, { opacity: 1 }], { duration: 70, easing: 'linear', fill: 'backwards' });
    animate(p, [{ transform: `translateX(${side * 12}px)` }, { transform: 'none' }], 'snappy');
  }, [key]);
  /* which tab is shown and where it sits, after every commit, so a reorder before it is removed does not send
     the next slide the wrong way */
  useIsoLayoutEffect(() => {
    prev.current = { value: key, index: shown };
    shownPanel.current = panel.current;
    if (!keepMounted) { kept.current.clear(); return; }
    const here = new Set(items.map((i) => i.value));
    for (const k of kept.current) if (!here.has(k)) kept.current.delete(k);
    if (key !== undefined) kept.current.add(key);
  });
  /* the focused tab was removed or disabled: the focus goes to the tab stop, unless something else has taken it */
  useIsoLayoutEffect(() => {
    const was = focused.current, c = list.current;
    focused.current = null;
    if (!was || !c || (c.contains(was) && !was.disabled)) return;
    if (activeIn(c) === was || focusLost(c)) c.querySelectorAll<HTMLElement>(':scope > [data-sg-item]')[stop]?.focus();
  });
  const enabled = items.map((it, i) => (it.disabled ? -1 : i)).filter((i) => i >= 0);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    /* with Alt, Ctrl or Meta the keys are the browser's (Alt+Left is Back on Windows and Linux), as StatusBar leaves them */
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(':scope > [data-sg-item]'));
    const at = tabs.indexOf(activeIn(e.currentTarget) as HTMLElement);   /* its own root: in a shadow root, document.activeElement is the host */
    const k = e.key;
    let next = -1;
    /* right to left, the next tab is to the left (#62) */
    if (k === 'ArrowRight' || k === 'ArrowLeft') { const pos = enabled.indexOf(at < 0 ? index : at), ahead = (k === 'ArrowRight') === (getComputedStyle(e.currentTarget).direction !== 'rtl'); next = enabled[(pos + (ahead ? 1 : -1) + enabled.length) % enabled.length]; }
    else if (k === 'Home') next = enabled[0];
    else if (k === 'End') next = enabled[enabled.length - 1];
    else if ((k === 'Enter' || k === ' ') && at >= 0 && activation === 'manual') { e.preventDefault(); setV(items[at].value); return; }
    if (next === undefined || next < 0) return;
    e.preventDefault();
    tabs[next]?.focus();
    if (activation === 'auto') setV(items[next].value);
  };
  return (
    <div ref={ref} {...rest} className={cx('sg-tabs', variant === 'pill' && 'sg-tabs--pill', className)}>
      <div ref={list} role="tablist" aria-label={label} aria-labelledby={labelledBy} className="sg-tabs__list" onKeyDown={onKey}>
        {variant !== 'pill' && <span ref={ind} className="sg-tabs__indicator" aria-hidden="true" />}
        {items.map((it, i) => (
          <button {...dataAttrs(it.dataAttributes)} key={it.value} type="button" role="tab" id={`${id}-t${i}`} data-sg-item aria-selected={i === index}
            aria-controls={keepMounted ? (it.content !== undefined ? `${id}-p${i}` : undefined) : hasPanels ? `${id}-p` : undefined} tabIndex={i === stop ? 0 : -1} disabled={it.disabled}
            className="sg-tabs__tab" onClick={() => setV(it.value)}>
            {it.icon}<span className="sg-tabs__label" data-label={typeof it.label === 'string' ? it.label : undefined}>{it.label}</span>
            {/* a count or a word becomes the library's neutral Badge (it pops in when it arrives on a tab that had none,
                and bumps on change, as in TabBar); any other node is used as given. The slot stays while empty: its history */}
            <BadgeSlot content={it.badge}>{typeof it.badge === 'number' || typeof it.badge === 'string' ? <Badge tone="neutral" className="sg-tabs__badge">{it.badge}</Badge> : it.badge}</BadgeSlot>
          </button>
        ))}
      </div>
      {/* one panel per tab with content; each mounts its content once shown and keeps it, hidden while not selected */}
      {hasPanels && keepMounted && items.map((it, i) => it.content === undefined ? null : (
        <div key={it.value} ref={i === shown ? panel : undefined} role="tabpanel" id={`${id}-p${i}`} aria-labelledby={`${id}-t${i}`}
          hidden={i !== shown} aria-busy={(i === shown && shown !== index) || undefined} tabIndex={0} className={cx('sg-tabs__panel', panelClassName)}
>
          {(i === shown || kept.current.has(it.value)) && it.content}
        </div>
      ))}
      {hasPanels && !keepMounted && (
        <div ref={panel} role="tabpanel" id={`${id}-p`} aria-labelledby={`${id}-t${shown}`} aria-busy={shown !== index || undefined} tabIndex={0} className={cx('sg-tabs__panel', panelClassName)}>
          {/* keyed by the tab: two tabs whose contents have the same shape must not share instances, DOM or state */}
          {cur && <Pane key={cur.value} value={cur.value} panel={panel} left={left}>{cur.content}</Pane>}
        </div>
      )}
    </div>
  );
}) as <T extends string = string>(p: TabsProps<T> & { ref?: Ref<HTMLDivElement> }) => ReactElement;

/* one tab's content, as its own subtree. Its layout cleanup runs before its DOM is removed, so it can still see
   whether the focus is inside it, and tell the panel to take the focus over */
function Pane<T>({ value, panel, left, children }: { value: T; panel: RefObject<HTMLDivElement | null>; left: RefObject<T | undefined>; children: ReactNode }) {
  useIsoLayoutEffect(() => {
    /* a cleanup and setup replayed in development (StrictMode) leave no mark */
    if (left.current === value) left.current = undefined;
    return () => {
      /* the focus as the panel's own root sees it (a shadow root, or an iframe's document) */
      const p = panel.current, a = p && (p.getRootNode() as Document | ShadowRoot).activeElement;
      left.current = p && a && a !== p && p.contains(a) ? value : undefined;
    };
  }, [value, panel, left]);
  return <>{children}</>;
}
