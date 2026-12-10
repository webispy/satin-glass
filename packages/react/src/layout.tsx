import { forwardRef, useEffect, useRef, useState, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type CSSProperties, type ElementType, type HTMLAttributes, type ReactNode } from 'react';
import { cx, mergeRefs, useMergedRefs, plainTone, relFor, useIsoLayoutEffect, useStableId } from './utils';
import { useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { CheckIcon, ChevronRightIcon } from './icons';
import { BadgeSlotProvider, useSlotHistory } from './badge-slot';

/** content worth a slot or a line: 0 is content; null, undefined, booleans and '' are not (React draws nothing for them) */
const shown = (n: ReactNode) => n !== undefined && n !== null && typeof n !== 'boolean' && n !== '';

/* ================================================================================================ List */
export const ListSection = /* @__PURE__ */ forwardRef<HTMLElement, HTMLAttributes<HTMLElement> & {
  /** a heading above the list, at `level` */
  header?: ReactNode;
  /** the header's heading level (default 2, under the page's h1); 3 when nested under an h2 */
  level?: 2 | 3 | 4 | 5 | 6;
  /** a note under the list: what the settings above do */
  footer?: ReactNode;
}>(function ListSection({ header, level = 2, footer, children, className, ...rest }, ref) {
  const H = `h${level}` as 'h2';
  return (
    <section ref={ref} className={cx('sg-list-section', className)} {...rest}>
      {shown(header) && <H className="sg-list-section__header">{header}</H>}
      {children}
      {footer && <p className="sg-list-section__footer">{footer}</p>}
    </section>
  );
});

export const List = /* @__PURE__ */ forwardRef<HTMLUListElement, HTMLAttributes<HTMLUListElement> & {
  /** rows without the grouped background, corners and shadow, for a list inside a card or a panel */
  plain?: boolean;
  /** the rows' minimum height: regular (the default; 52 px, a settings row) or compact (36 px, as DataTable's and
      KeyValueList's compact rows), for a dense side panel; a row with a subtitle or a tile grows to fit it */
  density?: 'regular' | 'compact';
  /** hairlines between the rows (default true); false omits them, so only the rows' own height sets them apart */
  separators?: boolean;
}>(function List({ plain, density = 'regular', separators = true, className, ...rest }, ref) {
  return <ul ref={ref} role="list" className={cx('sg-list', plain && 'sg-list--plain', density === 'compact' && 'sg-list--compact', !separators && 'sg-list--no-separators', className)} {...rest} />;
});

export type ListItemProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  /** the row's main text (not the HTML `title` attribute) */
  title: ReactNode;
  /** a second, smaller line under the title */
  subtitle?: ReactNode;
  /** an icon in a coloured tile (tileColor) or plain. It is 18 px in a 30 px box unless the CSS variable
      `--sg-list-leading-icon-size` is set on the List or around it (it inherits; a length above zero in px or rem); an
      icon larger than 30 px grows the box and moves the separator with it. The tile is the box and adds no padding of
      its own (from 30 px the icon fills it), so an icon larger than 18 px reads best without one (`plainLeading`). Set
      on one row, the variable reaches the separator only on a row without `onClick` or `href`, whose `style` is on the
      list item. An SVG is sized when it is the icon itself or the one SVG in a span; a composed icon (a span holding
      several SVGs) keeps its layers' own sizes, and an Avatar its own */
  leading?: ReactNode;
  /** the tile's colour, any CSS colour (default: the accent) */
  tileColor?: string;
  /** the leading icon without a tile, in the accent colour */
  plainLeading?: boolean;
  /** detail text, a Badge, or a Switch on a plain row; on a row with `onClick` or `href` it sits inside the button
      or link, so it must not contain a control */
  trailing?: ReactNode;
  /** a chevron at the end: the row leads to another page */
  chevron?: boolean;
  /** colours the title: 'accent' for an action row, 'danger' for a destructive one; 'neutral' (the default) leaves it
      plain. 'default' (deprecated) was the name before 0.9: it is the same as 'neutral' and will be removed from the
      type in 0.10 */
  tone?: 'neutral' | 'accent' | 'danger' | 'default';
  /** makes the whole row a button; with `href` the row is a link, and this runs when it is clicked, before the link
      is followed (as on Button and Link). On a button or link row, the `ref`, `className`, `style`, handlers and the
      other attributes (`aria-current`, `aria-label`, `id`, `data-*`) go to that button or link, the element that
      takes focus; `hidden`, `slot`, `aria-posinset`, `aria-setsize` and `aria-level` stay on the list item. An
      `aria-label` replaces the row's text as its name, so start it with the visible title */
  onClick?: () => void;
  /** makes the whole row a link to this URL (a link even with `onClick`, which then runs on a click unless the row is
      `disabled`); attributes go to the link as described under `onClick` */
  href?: string;
  /** with `href`: where the link opens; "_blank" (a new tab or window) also adds `noopener` to `rel` and drops `opener` */
  target?: AnchorHTMLAttributes<HTMLAnchorElement>['target'];
  /** with `href`: how the linked page relates to this one, e.g. "nofollow" (on another row it goes where the other
      attributes go) */
  rel?: string;
  /** with `href`: download the linked file instead of opening it (a string is the name to save it under) */
  download?: boolean | string;
  /** with `href`: the language of the linked page */
  hrefLang?: string;
  /** with `href`: how much of this page's address the request sends as its referrer */
  referrerPolicy?: AnchorHTMLAttributes<HTMLAnchorElement>['referrerPolicy'];
  /** with `onClick`: cannot be pressed, and says so to assistive technology. A link row (`href`) cannot be disabled
      and is still followed, but its `onClick` does not run */
  disabled?: boolean;
  /** the row the app shows now (its details in a panel, say): a check at the end and `aria-current="true"` on the
      element that takes focus (the button or link; the list item on a plain row). Set it on every row that can be
      selected (true on the current row, false on the others): each keeps room for the check, so nothing shifts when the
      selection changes; a row without it keeps no such room. When selected, a row's own `aria-current` token ("page",
      "step") is kept and a false gives way to "true"; when not, the row's own `aria-current` goes through as it is */
  selected?: boolean;
};

/* the ref is the li on a plain row and the button or link on an action row: the element that takes focus (as on
   Card when interactive) */
export const ListItem = /* @__PURE__ */ forwardRef<HTMLElement, ListItemProps>(function ListItem({ title, subtitle, leading, tileColor, plainLeading, trailing, chevron, tone = 'neutral', onClick, href, disabled, selected, className, target, rel, download, hrefLang, referrerPolicy, ...own }, ref) {
  const action = Boolean(onClick || href);
  /* selected: aria-current says so, keeping the caller's token ("page", "step") but not a false that would contradict
     the check; not selected, the caller's aria-current goes through as it is (#181) */
  const current = own['aria-current'];
  const rest = selected ? { ...own, 'aria-current': current && current !== 'false' ? current : 'true' } : own;
  const Inner = (href ? 'a' : 'button') as ElementType;
  /* the trailing slot's history, kept while it is empty, so a Badge arriving there pops (see Badge's `appear`) */
  const trailingSlot = useSlotHistory(trailing);
  const content = (
    <>
      {leading && <span className={cx('sg-list-item__leading', plainLeading && 'sg-list-item__leading--plain')} style={tileColor ? ({ '--_tile': tileColor } as CSSProperties) : undefined} aria-hidden="true">{leading}</span>}
      <span className="sg-list-item__text">
        <span className="sg-list-item__title">{title}</span>
        {subtitle && <span className="sg-list-item__subtitle">{subtitle}</span>}
      </span>
      {(trailing || chevron || selected !== undefined) && (
        <span className="sg-list-item__trailing">
          <BadgeSlotProvider value={trailingSlot}>{trailing}</BadgeSlotProvider>
          {/* the check's room is kept on every row that can be selected; it shows on the selected one */}
          {selected !== undefined && <CheckIcon className="sg-list-item__check" data-on={selected || undefined} />}
          {chevron && <ChevronRightIcon className="sg-list-item__chevron" />}
        </span>
      )}
    </>
  );
  if (!action) {
    return <li ref={ref as React.Ref<HTMLLIElement>} className={cx('sg-list-row', 'sg-list-item', className)} data-has-leading={leading ? true : undefined} data-tone={plainTone(tone) ? undefined : tone} rel={rel} {...rest}>{content}</li>;
  }
  /* an action row: the caller's attributes go to the control that takes focus (#117), where a screen reader reads
     aria-current and the rest. The li keeps what concerns the row as a list item: whether it is shown, the slot it
     goes in, and its place in the list. The library's own attributes come after the caller's and win */
  const { hidden, slot, 'aria-posinset': posInSet, 'aria-setsize': setSize, 'aria-level': level, ...attrs } = rest;
  const blank = typeof target === 'string' && target.toLowerCase() === '_blank';
  return (
    <li className="sg-list-row" data-has-leading={leading ? true : undefined} hidden={hidden} slot={slot} aria-posinset={posInSet} aria-setsize={setSize} aria-level={level}>
      <Inner
        ref={ref}
        {...attrs}
        className={cx('sg-list-item', 'sg-list-item--action', className)}
        data-has-leading={leading ? true : undefined}
        data-tone={plainTone(tone) ? undefined : tone}
        {...(href
          ? { href, target, rel: blank ? relFor(rel) : rel, download, hrefLang, referrerPolicy, onClick: disabled ? undefined : onClick }
          : { type: 'button', onClick, disabled, rel })}
      >
        {content}
      </Inner>
    </li>
  );
});

/* ================================================================================================ AppBar */
export type AppBarProps = Omit<HTMLAttributes<HTMLElement>, 'title'> & {
  /** the page's title, in the bar as its heading (at `level`); left out, the bar has no heading */
  title?: ReactNode;
  /** the title's heading level (default 1); 2 or deeper when the bar heads part of a page, such as a pane or a page in
      a NavigationStack under an app's own h1 */
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  /** buttons at the start of the bar: back, a menu */
  leading?: ReactNode;
  /** buttons at the end of the bar: actions on the page */
  trailing?: ReactNode;
  /** a large title below the bar that hands over to the small one when scrolled away */
  largeTitle?: boolean;
  /** the bar is see-through until content scrolls under it */
  transparentAtTop?: boolean;
  /** scroll container to watch (defaults to window) */
  scrollTarget?: HTMLElement | null;
  /** flush with the top edge as an opaque surface (no glass): for dense web screens, or when another glass bar
      already floats on the screen (one floating bar per screen reads best) */
  attached?: boolean;
};

export const AppBar = /* @__PURE__ */ forwardRef<HTMLElement, AppBarProps>(function AppBar({ title, level = 1, leading, trailing, largeTitle, transparentAtTop, scrollTarget, attached, className, children, ...rest }, ref) {
  const lightRef = useGlassLight(!attached);
  const header = useRef<HTMLElement>(null), bar = useRef<HTMLDivElement>(null), large = useRef<HTMLDivElement>(null);
  const H = `h${level}` as 'h1';
  /* a large title only with a title to show (no empty block with its margins) */
  const hasTitle = shown(title), showLarge = !!largeTitle && hasTitle;
  /* Scroll-linked, written straight to the DOM (no React render per scroll event):
     --_p  0 → 1 while the large title slides under the bar: the large title fades out as the small one rises in,
           so the title hands over continuously instead of swapping at a threshold
     data-at-top: the bar's glass fades in once content is under it (transparentAtTop) */
  useIsoLayoutEffect(() => {
    const target: HTMLElement | Window = scrollTarget ?? window;
    const h = header.current, b = bar.current, l = large.current;
    if (!h || !b) return;
    let last = -1, top: boolean | null = null;
    const read = () => {
      const y = target instanceof Window ? target.scrollY : target.scrollTop;
      const atTop = y < 4;
      if (atTop !== top) { top = atTop; h.toggleAttribute('data-at-top', atTop); }
      if (!showLarge || !l) return;
      const br = b.getBoundingClientRect(), lr = l.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (br.bottom - lr.top) / Math.max(1, lr.height)));
      if (Math.abs(p - last) < 0.002) return;
      last = p;
      h.style.setProperty('--_p', p.toFixed(3)); l.style.setProperty('--_p', p.toFixed(3));
      h.toggleAttribute('data-collapsed', p >= 0.999);
    };
    read();
    target.addEventListener('scroll', read, { passive: true });
    addEventListener('resize', read);
    return () => { target.removeEventListener('scroll', read); removeEventListener('resize', read); };
  }, [scrollTarget, showLarge]);
  const forwarded = useMergedRefs(ref, header);
  return (
    <>
      <header ref={forwarded} className={cx('sg-appbar', attached && 'sg-appbar--attached', className)} data-large={showLarge || undefined} data-transparent-top={(transparentAtTop && !attached) || undefined} data-at-top="" {...rest}>
        <div ref={mergeRefs(bar, lightRef)} className={cx('sg-appbar__bar', attached ? 'sg-appbar__bar--solid' : glassClass('regular'))}>
          <div className="sg-appbar__leading">{leading}</div>
          {/* one heading, the small title's, through the whole hand-over; with no title an empty cell keeps the grid */}
          {hasTitle ? <H className="sg-appbar__title">{title}</H> : <div className="sg-appbar__title" />}
          <div className="sg-appbar__trailing">{trailing}</div>
        </div>
        {children}
      </header>
      {/* the large title is the heading's visual copy: hidden from assistive technology, not a heading of its own */}
      {showLarge && <div ref={large} className="sg-appbar__large" aria-hidden="true">{title}</div>}
    </>
  );
});

/** A colour fade at an edge of a scrolling area, or behind a floating bar (cheap: no blur). Put it first in the
    scrolling area for the top edge, or last for the bottom, as a direct child. It is 28 px tall unless the CSS
    variable `--sg-scroll-fade-size` is set on it or around it (inherited; a length, and below 0 counts as 0). Under a
    floating bar, set the variable to the sum of the bar's distance from the edge, its height and about 40 px, so the
    fade reaches past the bar, and pad the content on that side by at least as much, so the first or last row clears
    the fade when scrolled to that end (and a short list does not end under it). The fade runs from the page's
    background at the edge to transparent; the CSS variable `--sg-scroll-fade-solid` (inherited; a length, 0 unless
    set, clamped between 0 and the fade's size) keeps the background solid that far from the edge before it fades.
    Set it to the bar's distance from the edge plus its height to hide the content behind the bar; left at 0, the
    content shows faintly through a translucent bar. */
export const ScrollFade = /* @__PURE__ */ forwardRef<HTMLDivElement, Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** the edge of the scrolling area it fades from: the top or the bottom */
  edge?: 'top' | 'bottom';
}>(function ScrollFade(props, ref) {
  /* a decoration: nothing goes inside it, even from a caller the type does not check */
  const { edge = 'top', className, children: _children, ...rest } = props as typeof props & { children?: ReactNode };
  return <div ref={ref} {...rest} aria-hidden="true" className={cx('sg-scroll-fade', `sg-scroll-fade--${edge}`, className)} />;
});

/* ================================================================================================ Sidebar */
export type SidebarProps = HTMLAttributes<HTMLElement> & {
  /** a floating glass panel; false puts the items straight on the page's background. Ignored when `attached` is set */
  glass?: boolean;
  /** flush with the screen's start edge as an opaque surface with a line on its inner edge (no glass, rounded
      corners or shadow): for dense web screens, as `AppBar attached` is */
  attached?: boolean;
  /** pinned above the list, outside the navigation landmark: a brand, a search field */
  header?: ReactNode;
  /** pinned below the list under a separator line, outside the navigation landmark: an account, a "new" button or a form */
  footer?: ReactNode;
};
export const Sidebar = /* @__PURE__ */ forwardRef<HTMLElement, SidebarProps>(function Sidebar({ glass = true, attached, header, footer, className, children, role, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledBy, 'aria-describedby': ariaDescribedBy, ...rest }, ref) {
  const isGlass = glass && !attached;
  const lightRef = useGlassLight(isGlass);
  const navRef = useRef<HTMLElement>(null);
  /* the list fades at an edge with more behind it (CSS): this marks which edges, the writing direction (which moves
     the scrollbar's clear strip to the left in right-to-left layouts) and whether the frame scrolls as a whole, read
     once a frame on scroll and whenever the frame, the list or their children are added, removed or resized; never
     during render or in this effect (the observer's first call runs after layout). A direction changed without a
     resize is picked up on the next scroll */
  useEffect(() => {
    const n = navRef.current, f = n?.parentElement;
    if (!n || !f || typeof ResizeObserver === 'undefined') return;
    let raf = 0, bar = -1;
    const read = () => {
      raf = 0;
      /* the frame scrolls as a whole only when the slots leave the list less than its minimum; while it does, the
         frame (not the list) keeps off the glass's rounded corners (CSS, #244). The paddings give its rim back in
         full, so marking it does not change whether it scrolls */
      f.toggleAttribute('data-sg-scrolls', f.scrollHeight > f.clientHeight + 0.5);
      /* clamped: Safari's rubber band past the top (a negative scrollTop) is not progress */
      const max = n.scrollHeight - n.clientHeight, y = Math.min(Math.max(n.scrollTop, 0), max);
      n.toggleAttribute('data-sg-more-start', y > 0.5);
      n.toggleAttribute('data-sg-more-end', y < max - 0.5);
      n.toggleAttribute('data-sg-rtl', getComputedStyle(n).direction === 'rtl');
      /* a scrollbar shown in its own gutter is as wide as the platform draws it: the strip kept clear of the fade takes
         at least that width (an overlay scrollbar takes none and stays within the padding) */
      const w = n.offsetWidth - n.clientWidth;
      if (w !== bar) { bar = w; n.style.setProperty('--_bar', `${w}px`); }
    };
    const schedule = () => { if (!raf) raf = requestAnimationFrame(read); };
    const ro = new ResizeObserver(schedule);
    /* the frame and its slots too: a header or footer that grows can make the frame scroll with the list unchanged */
    const watch = () => { ro.disconnect(); ro.observe(f); for (const c of [...Array.from(f.children), ...Array.from(n.children)]) ro.observe(c); };
    const mo = new MutationObserver(() => { watch(); schedule(); });
    watch();
    mo.observe(n, { childList: true });
    mo.observe(f, { childList: true });
    n.addEventListener('scroll', schedule, { passive: true });
    /* a row reached by keyboard keeps clear of the fades: scroll-padding does that where the browser's focus scrolling
       honours it, and this (a no-op there) where it does not (Firefox) */
    let focusRaf = 0;
    const onFocus = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      if (t === n || !t.matches?.(':focus-visible')) return;
      cancelAnimationFrame(focusRaf);
      focusRaf = requestAnimationFrame(() => t.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    };
    n.addEventListener('focusin', onFocus);
    return () => {
      cancelAnimationFrame(raf); cancelAnimationFrame(focusRaf); ro.disconnect(); mo.disconnect();
      n.removeEventListener('scroll', schedule); n.removeEventListener('focusin', onFocus);
      for (const a of ['data-sg-more-start', 'data-sg-more-end', 'data-sg-rtl']) n.removeAttribute(a);
      f.removeAttribute('data-sg-scrolls');
      n.style.removeProperty('--_bar');
    };
  }, []);
  /* the panel holds the slots and the landmark; its frame scrolls as a whole only when the slots leave the list less
     than its minimum height (a short window, large text), so every row and control stays reachable. What names,
     describes or gives a role to the landmark goes to the <nav> (a role on the panel would make a second landmark);
     the ref, id, class, style and the rest stay on the panel */
  const forwarded = useMergedRefs(ref, lightRef);
  return (
    <div ref={forwarded} className={cx('sg-sidebar', attached && 'sg-sidebar--attached', isGlass && glassClass('regular'), className)} {...rest}>
      <div className="sg-sidebar__frame">
        {shown(header) && <div className="sg-sidebar__header">{header}</div>}
        <nav ref={navRef} className="sg-sidebar__scroll" role={role} aria-label={ariaLabel} aria-labelledby={ariaLabelledBy} aria-describedby={ariaDescribedBy}>{children}</nav>
        {shown(footer) && <div className="sg-sidebar__footer">{footer}</div>}
      </div>
    </div>
  );
});

export type SidebarSectionProps = HTMLAttributes<HTMLDivElement> & {
  /** the small heading over the section's items; it names the group for assistive technology. Items that need no
      heading go straight into the Sidebar */
  header: ReactNode;
  /** the section's items */
  children?: ReactNode;
};
/** A group of items under a small heading. */
export const SidebarSection = /* @__PURE__ */ forwardRef<HTMLDivElement, SidebarSectionProps>(function SidebarSection({ header, children, className, ...rest }, ref) {
  const id = useStableId('sg-sidebar-section');
  const named = shown(header);
  return (
    <div ref={ref} role="group" aria-labelledby={named ? id : undefined} className={cx('sg-sidebar__section', className)} {...rest}>
      {named && <div id={id} className="sg-sidebar__section-header">{header}</div>}
      {children}
    </div>
  );
});

type SidebarItemOwn = {
  /** an icon before the text. Icon sets hide their glyphs from assistive technology; an icon with a name of its own
      (an img with alt) adds it to the item's name, as before */
  icon?: ReactNode;
  /** the current page: highlighted, and aria-current="page" */
  selected?: boolean;
  /** a second, smaller line under the label; read as the item's description, not as part of its name */
  subtitle?: ReactNode;
  /** a number at the end of the row, e.g. unread items; read after the label, as it shows */
  count?: ReactNode;
};
/* a link's attributes (target, rel, download) with href, a button's without it. Not disabled: a destination an app
   cannot offer is left out of the sidebar */
export type SidebarItemProps = SidebarItemOwn & (
  | (Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof SidebarItemOwn | 'href'> & {
      /** makes the item a link to this URL instead of a button */
      href: string;
    })
  | (Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof SidebarItemOwn | 'disabled'> & { href?: undefined })
);
export const SidebarItem = /* @__PURE__ */ forwardRef<HTMLElement, SidebarItemProps>(function SidebarItem({ icon, selected, subtitle, count, href, children, className, ...rest }, ref) {
  /* an empty href is a link too (to the current document), as its type says */
  const link = href !== undefined;
  const Comp = (link ? 'a' : 'button') as ElementType;
  const id = useStableId('sg-sidebar-item');
  const hasSub = shown(subtitle);
  /* the count's history, kept while it is empty, so a Badge arriving there pops (see Badge's `appear`) */
  const countSlot = useSlotHistory(count, !shown(count));
  /* the name is the visible label and count, from the content (so a voice command naming what shows finds it); the
     subtitle stays out of it, hidden from the name and read as the description */
  const a11y = hasSub ? { 'aria-describedby': cx(`${id}-sub`, rest['aria-describedby']) } : {};
  return (
    <Comp ref={ref} className={cx('sg-sidebar__item', className)} aria-current={selected ? 'page' : undefined} {...(link ? { href } : { type: 'button' })} {...rest} {...a11y}>
      {shown(icon) && <span className="sg-sidebar__icon">{icon}</span>}
      <span className="sg-sidebar__text">
        <span className="sg-sidebar__label">{children}</span>
        {hasSub && <span id={`${id}-sub`} className="sg-sidebar__subtitle" aria-hidden="true">{subtitle}</span>}
      </span>
      {/* the space keeps the label and count apart in the name; between flex items it takes no room */}
      {shown(count) && <>{' '}<span className="sg-sidebar__count"><BadgeSlotProvider value={countSlot}>{count}</BadgeSlotProvider></span></>}
    </Comp>
  );
});
