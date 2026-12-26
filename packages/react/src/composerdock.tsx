/* ComposerDock (#16): an opt-in layout for a conversation. The content (a MessageList, or an empty state in its
   place) fills the area, and the composer floats over its bottom as its own opaque card with the floating shadow, the
   app's content above it (follow-up chips) and under it (a notice). The column is placed by CSS alone, the same on
   the server and in the browser; the dock measures it (a layout effect, then a ResizeObserver) into variables on its
   root, imperatively (no render per keystroke as the draft grows), and the stylesheet turns them into the room the
   list keeps at its end (--sg-messagelist-end-inset), which MessageList follows. The content takes the whole area,
   the composer's card casts the floating shadow (with a ledge above it, a layer under the card casts one shadow
   around both), and the glow behind the card is the list's (its scroller's last box, in the stylesheet, placed where
   the dock measures the column), so it stays off the list's scrollbar and inside a frame around the dock. The in-flow layout, the composer under the list, stays the
   default: nothing changes for an app that does not use this. */
import { forwardRef, useEffect, useMemo, useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { cx, mergeRefs, useIsoLayoutEffect } from './utils';

export type ComposerDockProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** the conversation behind the floating composer: a MessageList, or what stands in for it (an empty state). It
      fills the area, in a flex column (a MessageList placed directly takes the room left); one MessageList at most.
      The room from the area's bottom to the column's top is the CSS variable
      `--sg-messagelist-end-inset`, which the list keeps at its end; behind the card, a glow of the background colour
      fades out the messages passing near it. An empty state gets no glow, so pad it by the same variable to keep it
      clear of the column */
  children?: ReactNode;
  /** what floats: a Composer (it keeps its own card, hairline and corner, and gains the floating shadow) */
  composer: ReactNode;
  /** the app's content 12 px above the card (follow-up suggestions). While the list is scrolled up and shows Jump to
      latest, this content is hidden and the button takes its place, unless the focus is inside it, a menu it
      opened is open, or `keepAbove` is set. A Chip in it gets an opaque fill, a hairline and a shadow, as it floats over the messages. Its
      room stays at the list's end while it is hidden */
  above?: ReactNode;
  /** keeps `above` visible while the list shows Jump to latest (default false): for an alert the reader must see
      wherever they are in the list, such as a message that failed to send. Jump to latest then sits 12 px above the
      floating column (`above`, the card and `below`), as it does while focus is in `above`. Set `keepAbove` from the
      same state that puts the alert in `above`. The alert is in the accessibility tree at once, except during a press
      on Jump to latest, which keeps the button in its place: then it appears as the pointer is released. Whether a
      live region (a `Banner` with `live`) is announced when it appears depends on the browser and the screen reader:
      if the alert must be heard, announce it from the app's own live region outside the dock, mounted before the
      failure, and leave `live` off the `Banner`, so it is not announced twice */
  keepAbove?: boolean;
  /** the app's content 8 px under the card, always shown (a one-line notice: "Answers can be wrong.") */
  below?: ReactNode;
  /** the room under the floating content, from the area's bottom edge: a number of pixels, or a CSS length (in a
      full-screen chat, `"max(12px, env(safe-area-inset-bottom))"`, which the app drops while an on-screen keyboard
      is up).
      Default: the CSS variable `--sg-composer-dock-bottom-inset` from the dock or around it, else 12 px */
  bottomInset?: number | string;
  /** the widest the floating content gets on a wide area (it is always at least 12 px inside each side): a number
      of pixels, or a CSS length or percentage of the area. Default: the CSS variable `--sg-composer-dock-max-width`
      from the dock or around it, else 768 px */
  maxWidth?: number | string;
};

/* a number is pixels (at least 0); a bare zero written as text is 0px (CSS takes it as a number, not a length, in the
   calc() that adds the inset where @property is missing); a blank string or a number that is not finite is no value */
const length = (v: number | string | undefined) => (typeof v === 'number'
  ? (Number.isFinite(v) ? `${Math.max(0, v)}px` : undefined)
  : !v?.trim() ? undefined : /^\s*[-+]?(?:0+(?:\.0+)?|\.0+)\s*$/.test(v) ? '0px' : v);
/* a slot is shown when it has something to show (as React renders nothing for these) */
const present = (n: ReactNode) => n !== undefined && n !== null && n !== false && n !== true && n !== '';
const MEASURED = ['--_dock-h', '--_dock-card'] as const;

/** A conversation's layout with the composer floating over the bottom of the messages: the content (a MessageList)
    fills the area, and the column (the composer's card, with the app's content
    above and under it) sits 12 px from the bottom and 12 px inside the list's content area (clear of its scrollbar
    and, in a rounded frame, its rim), at most 768 px wide; the list keeps room at its end for
    all of it, fades out the messages passing near the card with a glow of the background colour behind it (never
    its scrollbar, nor the edge of a frame with a card's 16 px corner around the dock; the list ends 1 px over the area's bottom at least) and follows its end as the composer
    grows. In a frame with rounded corners, set their radius as the CSS variable `--sg-messagelist-frame-radius` on
    the frame, so the list keeps off the corners it meets and they never cut its scrollbar (at the bottom as at the
    top, so its scrollbar ends as far from the bottom as it starts from the top). Give the dock a bounded height, as a
    MessageList needs; as a flex child, keep its default min-block-size, so a column taller than the room grows the
    dock instead of being cut off. Where the dock is at the bottom of the window, keep the Toaster at its default
    `position="top"`: toasts at the bottom can cover the composer. If they must be at the bottom, set
    `--sg-toaster-inset` in the Toaster's `style` to the distance from the window's bottom edge to the top of what
    floats there (the column, and Jump to latest above it while it shows), plus 8 px, and update it as that changes. */
export const ComposerDock = /* @__PURE__ */ forwardRef<HTMLDivElement, ComposerDockProps>(function ComposerDock(
  { children, composer, above, keepAbove = false, below, bottomInset, maxWidth, className, style, ...rest }, ref,
) {
  const root = useRef<HTMLDivElement | null>(null);
  const column = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null);
  const merged = useMemo(() => mergeRefs(root, ref), [ref]);
  const hasAbove = present(above), hasBelow = present(below);
  /* marks a focused Jump to latest held when an alert is kept (the press effect's, run as keepAbove turns on) */
  const keepRef = useRef<(() => void) | null>(null);

  /* the column's height, and from its bottom to the card's top (its ledge's, with one), in layout pixels (offsets: a transform
     around the dock, a sheet scaling in, does not change them); written only when they change */
  useIsoLayoutEffect(() => {
    const el = root.current, col = column.current, main = card.current;
    if (!el || !col || !main) return;
    let last = '';
    const fit = () => {
      const h = col.offsetHeight, top = main.offsetTop - col.offsetTop;
      const values = [h, h - top];
      const key = values.join(' ');
      if (key === last) return;
      last = key;
      MEASURED.forEach((k, i) => el.style.setProperty(k, `${Math.max(0, values[i])}px`));
    };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    /* the column, and each slot: a card that moves inside a column of the same height (the chips grow as the notice
       shrinks) */
    const ro = new ResizeObserver(fit);
    ro.observe(col);
    for (const x of Array.from(col.children)) ro.observe(x);
    return () => ro.disconnect();
  }, [hasAbove, hasBelow]);
  /* the column's sides: 12 px in from the list's view, not the dock's edge. A list keeps off a rounded frame's corners
     by a rim, and a classic scrollbar takes a gutter (15 to 17 px on Windows) at one side, so 12 px from the dock's edge
     put the card over the scrollbar. Measured as the distance from the content area's sides (the column's grid area)
     to the list's inner area (inside its border and scrollbar), the wider side, so the column stays centred: whenever
     the dock or the list resizes (a scrollbar coming or going resizes the list's content box) or a list is put in or
     taken out, and written as --_dock-side. With no list, or none laid out, nothing is written and the stylesheet's
     estimate stands (the rim alone), as on the server, so the width does not change as the page hydrates */
  useIsoLayoutEffect(() => {
    const el = root.current, box = content.current;
    if (!el || !box) return;
    let last = '', list: HTMLElement | null = null;
    const GLOW = ['--_dock-gx', '--_dock-gw', '--_dock-ge'] as const;
    const side = () => {
      let v: number | null = null, g: number[] | null = null;
      /* a list with no box (hidden, display: none) is not measured: its rectangle is all zeroes */
      if (list?.isConnected && list.getClientRects().length > 0) {
        /* in layout pixels: a transform around the dock (a sheet scaling in) scales the rectangles, not the offsets; one
           scaled to nothing (or not laid out) is measured again once it has a size */
        const r = box.getBoundingClientRect(), l = list.getBoundingClientRect(), k = box.offsetWidth ? r.width / box.offsetWidth : 0;
        if (k > 0) {
          const start = (l.left - r.left) / k + list.clientLeft, end = (r.right - l.right) / k + (list.offsetWidth - list.clientLeft - list.clientWidth);
          if (Number.isFinite(start) && Number.isFinite(end)) v = Math.max(0, Math.round(Math.max(start, end) * 10) / 10);
          /* the glow behind the card: the column's place in the list's content box (inside its border, scrollbar and
             padding), the room to its left and to its right, and its width, for the list's last box (the stylesheet) */
          const m = card.current, lk = list.offsetWidth ? l.width / list.offsetWidth : 0;
          if (m && lk > 0 && m.getClientRects().length > 0) {
            const cs = getComputedStyle(list), pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
            const c = m.getBoundingClientRect(), w = c.width / lk, x = (c.left - l.left) / lk - list.clientLeft - pl;
            const r1 = (n: number) => Math.round(n * 10) / 10;
            if (Number.isFinite(w) && Number.isFinite(x)) g = [r1(x), r1(w), r1(list.clientWidth - pl - pr - x - w)];
          }
        }
      }
      const key = `${v} ${g}`;
      if (key === last) return;
      last = key;
      if (v === null) el.style.removeProperty('--_dock-side'); else el.style.setProperty('--_dock-side', `${v}px`);
      GLOW.forEach((k, i) => { if (g) el.style.setProperty(k, `${g[i]}px`); else el.style.removeProperty(k); });
    };
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(side);
    /* the dock's own list: the first with no other list between it and this dock's content (a list in a message is the
       message's; a dock that is itself in a message finds its own) */
    const find = () => {
      const l = Array.from(box.querySelectorAll<HTMLElement>('.sg-messagelist')).find((x) => { const up = x.parentElement?.closest('.sg-messagelist'); return !up || !box.contains(up); }) ?? null;
      if (l === list) return;
      if (list) ro?.unobserve(list);
      list = l;
      if (l) ro?.observe(l);
    };
    find(); side();
    ro?.observe(el);
    ro?.observe(box);
    /* the column's own width (an app's maxWidth) */
    if (card.current) ro?.observe(card.current);
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver((ms) => {
      /* only a change that adds or takes away a list (rows come and go all the time) */
      const lists = (n: Node) => n instanceof Element && (n.matches('.sg-messagelist') || !!n.querySelector('.sg-messagelist'));
      if (ms.some((m) => Array.from(m.addedNodes).some(lists) || Array.from(m.removedNodes).some(lists))) { find(); side(); }
    });
    mo?.observe(box, { childList: true, subtree: true });
    /* a change of direction moves a classic scrollbar's gutter to the other side (and the column with it) with no
       size changing: measured again on any dir attribute in the document */
    const dir = typeof MutationObserver === 'undefined' ? null : new MutationObserver(side);
    dir?.observe(el.ownerDocument.documentElement, { attributes: true, attributeFilter: ['dir'], subtree: true });
    return () => { ro?.disconnect(); mo?.disconnect(); dir?.disconnect(); ['--_dock-side', ...GLOW].forEach((k) => el.style.removeProperty(k)); };
  }, []);
  /* the values stay while a slot comes or goes (measured again at once): taken away between, the room at the list's
     end would drop to the inset alone for a layout, and the browser would pull the list's position up to it, which
     the list would take for the reader leaving its end. Gone only with the dock */
  useIsoLayoutEffect(() => {
    const el = root.current;
    return () => { for (const k of MEASURED) el?.style.removeProperty(k); };
  }, []);

  /* the content above held through a press (data-sg-above-held) that starts while it is held by CSS (the focus in it,
     a menu it opened still open, or keepAbove) and would end that: pressing Jump to latest moves the focus to it (or
     closes the menu, or the app clears its notice), and the button, above the whole column while the content is held,
     would drop to the card under the pointer and miss the click. The other way round, pressing Jump to latest while
     it sits in the content's place keeps `above` hidden until the press ends (data-sg-above-yield), so an alert kept
     as it appears does not push the button out from under the pointer; it is shown when the press ends (a long press
     delays it by its length). A press on Jump to latest also pins where the button sits and how it comes in
     (--_sg-ml-jump-at and --_sg-ml-jump-in, their values as it starts, on the button), so nothing that changes during
     it moves or hides the button: content above put in or taken out (the entrance's wait would start again), the
     column resized, a mark changed. The press is tracked whether or not there is content above. Only the press is the dock's to track: the focus and the menu are read
     by CSS (:focus-within, [aria-expanded]), so a menu closed by a press outside the dock leaves nothing behind */
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const active = () => (el.getRootNode() as Document | ShadowRoot).activeElement;
    const held = () => {
      const slot = el.querySelector(':scope > .sg-composer-dock__float > .sg-composer-dock__above');
      return !!slot && (el.hasAttribute('data-sg-above-kept') || slot.contains(active()) || !!slot.querySelector('[aria-expanded="true"]'));
    };
    /* the button is this dock's: not one of a dock or a list inside a message (its list has no list or dock between it
       and this dock) */
    const own = (t: EventTarget | null) => {
      const j = (t as Element | null)?.closest?.('.sg-messagelist__jump-button');
      if (!j) return null;
      const list = j.closest('.sg-messagelist');
      return (list ? list.parentElement?.closest('.sg-messagelist, .sg-composer-dock') : j.closest('.sg-composer-dock')) === el ? j : null;
    };
    /* the values as the button reads them (its list may set the room at its end itself), put on the button alone (a
       list inside a message does not take them) */
    let pinned: HTMLElement | null = null;
    const pin = (j: Element) => {
      unpin();
      const cs = getComputedStyle(j);
      pinned = j as HTMLElement;
      pinned.style.setProperty('--_sg-ml-jump-at', cs.getPropertyValue('--_sg-ml-jump-at').trim() || cs.getPropertyValue('--sg-messagelist-end-inset').trim() || 'initial');
      pinned.style.setProperty('--_sg-ml-jump-in', cs.getPropertyValue('--_sg-ml-jump-in').trim() || 'initial');
    };
    function unpin() { pinned?.style.removeProperty('--_sg-ml-jump-at'); pinned?.style.removeProperty('--_sg-ml-jump-in'); pinned = null; }
    /* with an alert kept, a focused Jump to latest is held (below) */
    const keepFocus = () => {
      const j = own(active());
      if (j && el.hasAttribute('data-sg-above-kept') && !el.hasAttribute('data-sg-above-yield')) j.setAttribute('data-sg-kept', '');
    };
    const win = el.ownerDocument.defaultView;
    /* the press's own pointer (a second finger lifting is not its end), heard as the event starts (a control that
       stops the event's propagation cannot hide it); let go once its click has run */
    let id: number | null = null, onJumpPress = false;
    const clear = () => { el.removeAttribute('data-sg-above-held'); el.removeAttribute('data-sg-above-yield'); };
    /* the press over: marks and pins go, and a Jump to latest the press left focused (released off it, cancelled)
       is held if an alert is kept, as one focused by the keyboard, or if letting go of its entrance would start the
       entrance's wait again (the content above changed under the press): a focused button is never hidden */
    const done = () => {
      const was = pinned?.style.getPropertyValue('--_sg-ml-jump-in') ?? '';
      clear(); unpin(); keepFocus();
      const j = own(active());
      if (j && was && !j.hasAttribute('data-sg-kept') && getComputedStyle(j).getPropertyValue('--_sg-ml-jump-in').trim() !== (was === 'initial' ? '' : was)) j.setAttribute('data-sg-kept', '');
    };
    const stop = () => {
      id = null; onJumpPress = false;
      win?.removeEventListener('pointerup', up, true);
      win?.removeEventListener('pointercancel', up, true);
      win?.removeEventListener('blur', lost);
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      stop();
      clearTimeout(timer);
      timer = setTimeout(done, 0);
    };
    /* the window losing the focus mid-press may never hear its release: let go at once */
    const lost = () => { stop(); clearTimeout(timer); done(); };
    const down = (e: PointerEvent) => {
      const jump = own(e.target), onJump = !!jump;
      /* a second pointer pressing Jump to latest during a press elsewhere: that press is the one whose end matters; a
         press already on it keeps it (another pointer's cancel does not let go of its pin) */
      if (id !== null) { if (jump && !onJumpPress) { id = e.pointerId; onJumpPress = true; pin(jump); } return; }
      const hold = held();
      if (!hold && !onJump) return;
      id = e.pointerId;
      /* pinned first, from the marks as they stand (a mark left by the last press, its clean-up not yet run, still
         placing the button), then the marks of this press */
      clearTimeout(timer);
      if (jump) pin(jump); else unpin();
      onJumpPress = onJump;
      clear();
      el.setAttribute(hold ? 'data-sg-above-held' : 'data-sg-above-yield', '');
      win?.addEventListener('pointerup', up, true);
      win?.addEventListener('pointercancel', up, true);
      win?.addEventListener('blur', lost);
    };
    el.addEventListener('pointerdown', down);
    /* the same for the keyboard: the focus moved from the content above to Jump to latest (Shift+Tab) holds it for as
       long as that button has the focus, so it keeps its place and stays drawn. The mark is on the button
       (data-sg-kept, set before the focus lands, so the button is still drawn to take it) and goes when it loses the
       focus: a button that goes takes it with it, and leaves nothing held */
    const out = (e: FocusEvent) => {
      const slot = el.querySelector(':scope > .sg-composer-dock__float > .sg-composer-dock__above'), jump = own(e.relatedTarget);
      if (slot && jump && slot.contains(e.target as Node)) {
        jump.setAttribute('data-sg-kept', '');
        /* a focus move that did not land (the button refused it) leaves nothing marked */
        setTimeout(() => { if ((jump.getRootNode() as Document | ShadowRoot).activeElement !== jump) jump.removeAttribute('data-sg-kept'); }, 0);
      }
      else if ((e.target as Element).matches?.('.sg-messagelist__jump-button[data-sg-kept]')) (e.target as Element).removeAttribute('data-sg-kept');
    };
    el.addEventListener('focusout', out);
    /* with an alert kept, Jump to latest taking the focus (Tab from the list) is held the same way: the alert cleared,
       the button keeps its place above the column and stays drawn while it has the focus, rather than dropping to the
       card and waiting, hidden, for the content above to fade. Not while a press on it yields the content above (the
       press focuses it): that press keeps the button in its place until it ends */
    el.addEventListener('focusin', keepFocus);
    keepRef.current = keepFocus;
    return () => {
      clearTimeout(timer);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('focusout', out);
      el.removeEventListener('focusin', keepFocus);
      keepRef.current = null;
      stop();
      clear();
      unpin();
    };
  }, []);
  /* an alert kept while Jump to latest already has the focus: held from then on, as above */
  const kept = keepAbove && hasAbove;
  useIsoLayoutEffect(() => { if (kept) keepRef.current?.(); }, [kept]);

  /* the options over the same variables in `style`, which win over the cascade around the dock */
  const vars = { ...style } as CSSProperties & Record<string, string | undefined>;
  const inset = length(bottomInset), width = length(maxWidth);
  if (inset !== undefined) vars['--sg-composer-dock-bottom-inset'] = inset;
  if (width !== undefined) vars['--sg-composer-dock-max-width'] = width;
  return (
    <div ref={merged} className={cx('sg-composer-dock', className)} style={vars} data-sg-above-kept={kept || undefined} {...rest}>
      <div ref={content} className="sg-composer-dock__content">{children}</div>
      <div ref={column} className="sg-composer-dock__float">
        {hasAbove && <div className="sg-composer-dock__above">{above}</div>}
        <div ref={card} className="sg-composer-dock__main">{composer}</div>
        {hasBelow && <div className="sg-composer-dock__below">{below}</div>}
      </div>
    </div>
  );
});
