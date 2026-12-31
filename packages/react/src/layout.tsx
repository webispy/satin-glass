import { Children, Fragment, cloneElement, forwardRef, isValidElement, useEffect, useRef, useState, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type CSSProperties, type ElementType, type HTMLAttributes, type ReactNode } from 'react';
import { cx, useMergedRefs, plainTone, relFor, useIsoLayoutEffect, useStableId } from './utils';
import { useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { useLinkFor } from './link-component';
import { CheckIcon, ChevronRightIcon } from './icons';
import { BadgeSlotProvider, shownSlot, useSlotHistory } from './badge-slot';
import { useMessages, useWordLang } from './messages';
import { createOverflowStrip, glide, prefersReducedMotion, type OverflowStrip } from '@satin-glass/core';

/* ================================================================================================ List */
export type ListSectionProps = HTMLAttributes<HTMLElement> & {
  /** a heading above the list, at `level` */
  header?: ReactNode;
  /** the header's heading level (default 2, under the page's h1); 3 when nested under an h2 */
  level?: 2 | 3 | 4 | 5 | 6;
  /** a note under the list: what the settings above do */
  footer?: ReactNode;
};
export const ListSection = /* @__PURE__ */ forwardRef<HTMLElement, ListSectionProps>(function ListSection({ header, level = 2, footer, children, className, ...rest }, ref) {
  const H = `h${level}` as 'h2';
  return (
    <section ref={ref} className={cx('sg-list-section', className)} {...rest}>
      {shownSlot(header) && <H className="sg-list-section__header">{header}</H>}
      {children}
      {shownSlot(footer) && <p className="sg-list-section__footer">{footer}</p>}
    </section>
  );
});

export type ListProps = HTMLAttributes<HTMLUListElement> & {
  /** rows without the grouped background, corners and shadow, for a list inside a card or a panel. The rows' text sits
      16 px in from the sides of the content around it; where the card or panel already pads its content, set the CSS
      variable `--sg-list-inset` to `0px` on the list or its container (it inherits) so the text lines up with the rest.
      The list itself then widens by 16 px on each side, so the padding around it should be at least that. It takes a
      length of zero or more in px or rem, with its unit */
  plain?: boolean;
  /** the rows' minimum height: regular (the default; 52 px, a settings row) or compact (36 px, as DataTable's and
      KeyValueList's compact rows), for a dense side panel; a row with a subtitle or a tile grows to fit it */
  density?: 'regular' | 'compact';
  /** hairlines between the rows (default true); false omits them, so only the rows' own height sets them apart */
  separators?: boolean;
  /** the most lines a row's title takes before its ellipsis: 1 (default) or 2, for titles that say more than a narrow
      list has room for (a side panel's steps). With 2, a title that fits stays on one line, and the leading
      icon and the trailing content sit on the title's first line even when the row has a subtitle, which stays on one
      line. For this list's own rows, not those of a list inside it */
  titleLines?: 1 | 2;
};
export const List = /* @__PURE__ */ forwardRef<HTMLUListElement, ListProps>(function List({ plain, density = 'regular', separators = true, titleLines = 1, className, ...rest }, ref) {
  return <ul ref={ref} role="list" className={cx('sg-list', plain && 'sg-list--plain', density === 'compact' && 'sg-list--compact', !separators && 'sg-list--no-separators', titleLines === 2 && 'sg-list--title-2', className)} {...rest} />;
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
      plain */
  tone?: 'neutral' | 'accent' | 'danger';
  /** makes the whole row a button; with `href` the row is a link, and this runs when it is clicked, before the link
      is followed (as on Button and Link). On a button or link row, the `ref`, `className`, `style`, handlers and the
      other attributes (`aria-current`, `aria-label`, `id`, `data-*`) go to that button or link, the element that
      takes focus; `hidden`, `slot`, `aria-posinset`, `aria-setsize` and `aria-level` stay on the list item. An
      `aria-label` replaces the row's text as its name, so start it with the visible title */
  onClick?: () => void;
  /** makes the whole row a link to this URL, a path through the ThemeProvider's `linkComponent` (a link even with `onClick`, which then runs on a click unless the row is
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
  /* an empty address is a link too, to this document, as on SidebarItem, Button and Tag */
  const link = href !== undefined, action = Boolean(onClick) || link;
  /* selected: aria-current says so, keeping the caller's token ("page", "step") but not a false that would contradict
     the check; not selected, the caller's aria-current goes through as it is (#181) */
  const current = own['aria-current'];
  const rest = selected ? { ...own, 'aria-current': current && current !== 'false' ? current : 'true' } : own;
  const linkFor = useLinkFor();
  const Inner = (link ? linkFor(href, target, download) : 'button') as ElementType;
  /* the trailing slot's history, kept while it is empty, so a Badge arriving there pops (see Badge's `appear`) */
  const hasLeading = shownSlot(leading), hasTrailing = shownSlot(trailing);
  const trailingSlot = useSlotHistory(trailing);
  const content = (
    <>
      {hasLeading && <span className={cx('sg-list-item__leading', plainLeading && 'sg-list-item__leading--plain')} style={tileColor ? ({ '--_tile': tileColor, '--_tile-ink': '#fff' } as CSSProperties) : undefined} aria-hidden="true">{leading}</span>}
      <span className="sg-list-item__text">
        <span className="sg-list-item__title">{title}</span>
        {shownSlot(subtitle) && <span className="sg-list-item__subtitle">{subtitle}</span>}
      </span>
      {(hasTrailing || chevron || selected !== undefined) && (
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
    return <li ref={ref as React.Ref<HTMLLIElement>} className={cx('sg-list-row', 'sg-list-item', className)} data-has-leading={hasLeading || undefined} data-tone={plainTone(tone) ? undefined : tone} rel={rel} {...rest}>{content}</li>;
  }
  /* an action row: the caller's attributes go to the control that takes focus (#117), where a screen reader reads
     aria-current and the rest. The li keeps what concerns the row as a list item: whether it is shown, the slot it
     goes in, and its place in the list. The library's own attributes come after the caller's and win */
  const { hidden, slot, 'aria-posinset': posInSet, 'aria-setsize': setSize, 'aria-level': level, ...attrs } = rest;
  const blank = typeof target === 'string' && target.toLowerCase() === '_blank';
  return (
    <li className="sg-list-row" data-has-leading={hasLeading || undefined} hidden={hidden} slot={slot} aria-posinset={posInSet} aria-setsize={setSize} aria-level={level}>
      <Inner
        ref={ref}
        {...attrs}
        className={cx('sg-list-item', 'sg-list-item--action', className)}
        data-has-leading={hasLeading || undefined}
        data-tone={plainTone(tone) ? undefined : tone}
        {...(link
          ? { href, target, rel: blank ? relFor(rel) : rel, download, hrefLang, referrerPolicy, onClick: disabled ? undefined : onClick }
          : { type: 'button', onClick, disabled, rel })}
      >
        {content}
      </Inner>
    </li>
  );
});

/* ================================================================================================ StatusBar */
export type StatusBarProps = HTMLAttributes<HTMLDivElement> & {
  /** the second group, at the end of the bar (quick settings, say); the children are the first, at the start */
  trailing?: ReactNode;
  /** a thin line between neighbouring items in each group (none between the two groups, where the space parts them):
      true draws a short one, 12 px, in the middle of the bar; 'full' spans the bar's height, meeting the hairline on
      top, for bars whose items read as cells. Default false. Drawn, not read out */
  dividers?: boolean | 'full';
};
/* bare text becomes an item, fragments opened (it could not shrink, or take a divider, otherwise); an empty string is
   nothing */
const items = (n: ReactNode): ReactNode => Children.map(n, (c) => (c === '' ? null
  : typeof c === 'string' || typeof c === 'number' || typeof c === 'bigint' ? <StatusItem>{c}</StatusItem>
  : isValidElement<{ children?: ReactNode }>(c) && c.type === Fragment ? items(c.props.children) : c));
/** A bar along the bottom of an app's shell: state and counts at the start (its children), quick settings at the end
    (`trailing`). Always attached: an opaque surface with a hairline on its top edge, no glass, so it never counts
    against the one floating bar a screen has (design language §8.4); where it goes is the app's, the last row of its
    shell. A region, named by `aria-labelledby`, else `aria-label`, else the built-in "Status bar" (which stays as the
    name when the element `aria-labelledby` points to is missing). Not live: counts and states change often, so an item
    to be announced carries `aria-live` itself. Narrow, the items share the room and the longest shrinks first, with an
    ellipsis; past that the bar scrolls sideways (its ends fade where more waits, and it takes the focus itself then,
    for the arrow keys), so every button stays within reach. */
export const StatusBar = /* @__PURE__ */ forwardRef<HTMLDivElement, StatusBarProps>(function StatusBar({ trailing, dividers = false, className, children, 'aria-label': labelProp, 'aria-labelledby': labelledBy, ...rest }, ref) {
  const words = useMessages();
  /* a built-in name in another language than the page's: from an element of its own, so that the items keep the page's */
  const nameId = useStableId('sg-statusbar-name'), named = labelProp?.trim() || labelledBy?.trim(), nameLang = useWordLang()(named || undefined, words, 'statusBar');
  const track = useRef<HTMLDivElement>(null);
  const tail = items(trailing), hasTail = Children.count(tail) > 0;
  /* the ends fade where more items wait (core overflow strip), and an overflowing track is a tab stop of its own, so
     text alone can be scrolled from the keyboard (Firefox makes it one anyway) */
  const strip = useRef<OverflowStrip | null>(null);
  /* a bar narrower than 480 px whose items do not all fit gives up its icon buttons' words first (#610 R-133, by
     navigation.css). Measured with the words shown each time, and settled in the same task, so nothing flickers; not a
     size container, which would collapse in a parent as wide as what it holds */
  const tighten = () => {
    const t = track.current; if (!t) return;
    t.removeAttribute('data-sg-tight');
    if (!t.clientWidth || t.clientWidth >= 480) return;
    const cut = t.scrollWidth > t.clientWidth || [...t.querySelectorAll('.sg-statusbar__item > .sg-statusbar__text')].some((x) => x.scrollWidth > x.clientWidth);
    t.toggleAttribute('data-sg-tight', cut);
  };
  useIsoLayoutEffect(tighten);
  useEffect(() => {
    const t = track.current; if (!t) return;
    /* the ends: the first and last items drawn (one hidden by the app does not mark its end as clipped) */
    const s = strip.current = createOverflowStrip(t, () => [...t.children].filter((c) => !c.classList.contains('sg-statusbar__spacer') && c.getClientRects().length > 0) as HTMLElement[]);
    const over = () => t.scrollWidth - t.clientWidth > 1;
    const fit = () => { if (over()) t.tabIndex = 0; else t.removeAttribute('tabindex'); };
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { tighten(); s.refresh(); fit(); });
    /* the track, each item, and items coming and going (an item of the app's own may change without this rendering) */
    const watch = () => { ro?.disconnect(); ro?.observe(t); [...t.children].forEach((c) => ro?.observe(c)); tighten(); s.refresh(); fit(); };
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(watch);
    mo?.observe(t, { childList: true }); watch();
    /* a control that takes the focus is brought clear of the faded ends, its ring whole: in the next frame, after the
       browser's own scroll into view (WebKit's came after the focus event and undid it) */
    /* (only while it still has the focus and the track overflows: a reveal asked of a strip that fits waits for it to
       overflow, which could scroll to a control long left) */
    let raf = 0;
    const reveal = (el: Element | null) => {
      cancelAnimationFrame(raf);
      if (el === t || !(el instanceof HTMLElement) || !t.contains(el)) return;
      raf = requestAnimationFrame(() => { if (el.ownerDocument.activeElement === el && over()) s.reveal(el.closest<HTMLElement>('.sg-statusbar__track > *') ?? el); });
    };
    const focus = (e: FocusEvent) => reveal(e.target as Element | null);
    const blur = (e: FocusEvent) => { if (!t.contains(e.relatedTarget as Node | null)) cancelAnimationFrame(raf); };
    reveal(t.ownerDocument.activeElement);   /* focused before this ran (autoFocus) */
    /* the track itself, focused: the arrows scroll it, presses adding up (core glide), Home and End go to its ends
       (WebKit scrolls nothing by itself) */
    const keys = (e: KeyboardEvent) => {
      if (e.target !== t || e.altKey || e.ctrlKey || e.metaKey) return;
      const rtl = getComputedStyle(t).direction === 'rtl', g = glide(t), step = 40;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') g.by((e.key === 'ArrowRight') !== rtl ? step : -step);
      else if (e.key === 'Home' || e.key === 'End') { g.stop(); t.scrollTo({ left: e.key === 'Home' ? 0 : (t.scrollWidth - t.clientWidth) * (rtl ? -1 : 1), behavior: prefersReducedMotion(t) ? 'auto' : 'smooth' }); }
      else return;
      e.preventDefault();
    };
    t.addEventListener('focusin', focus); t.addEventListener('focusout', blur); t.addEventListener('keydown', keys);
    return () => { cancelAnimationFrame(raf); t.removeEventListener('focusin', focus); t.removeEventListener('focusout', blur); t.removeEventListener('keydown', keys); mo?.disconnect(); ro?.disconnect(); s.destroy(); strip.current = null; };
  }, []);
  /* a new look (dividers) changes the gaps without any box resizing */
  useEffect(() => { strip.current?.refresh(); const t = track.current; if (t) { const over = t.scrollWidth - t.clientWidth > 1; if (over) t.tabIndex = 0; else t.removeAttribute('tabindex'); } }, [dividers]);
  return (
    <div ref={ref} role="region" aria-label={labelProp?.trim() || words.statusBar} aria-labelledby={labelledBy?.trim() || (nameLang && nameId)} className={cx('sg-statusbar', dividers && 'sg-statusbar--dividers', dividers === 'full' && 'sg-statusbar--dividers-full', className)} {...rest}>
      {/* the items are the track's own flex items, so text in either group shrinks before anything scrolls; the
          spacer keeps the groups apart, 12 px at least */}
      <div ref={track} className="sg-statusbar__track">
        {items(children)}
        {hasTail && <span className="sg-statusbar__spacer" aria-hidden="true" />}
        {tail}
      </div>
      {nameLang && <span id={nameId} hidden lang={nameLang}>{words.statusBar}</span>}
    </div>
  );
});

export type StatusItemProps = HTMLAttributes<HTMLSpanElement> & {
  /** a small mark before the text (a StatusDot, an icon): decorative, so the text says what it means */
  icon?: ReactNode;
};
/** One piece of state in a StatusBar: text, with an optional mark before it. Narrow, a long text shrinks with an
    ellipsis and keeps its first few characters; a short one (four characters or fewer) keeps its size. */
export const StatusItem = /* @__PURE__ */ forwardRef<HTMLSpanElement, StatusItemProps>(function StatusItem({ icon, className, children, ...rest }, ref) {
  const short = (typeof children === 'string' || typeof children === 'number' || typeof children === 'bigint') && [...String(children)].length <= 4;
  return (
    <span ref={ref} className={cx('sg-statusbar__item', short && 'sg-statusbar__item--short', className)} {...rest}>
      {shownSlot(icon) && <span className="sg-statusbar__icon" aria-hidden="true">{icon}</span>}
      {shownSlot(children) && <span className="sg-statusbar__text">{children}</span>}
    </span>
  );
});

export type StatusButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  /** a small mark before the text, or alone with `label`: decorative. In a bar narrower than 480 px whose
      items do not all fit, it stands alone; the text stays the button's name and title */
  icon?: ReactNode;
} & ({
  /** the visible text, which is also the button's name (give either this or `label`) */
  children: string | number;
  label?: never;
} | {
  children?: never;
  /** the name of a button that shows only its icon, read out and shown as its title (give either this or children) */
  label: string;
});
/** A quick setting in a StatusBar: a flat native button (type "button"), 24 px tall and at least as wide, that keeps
    its size (it does not shrink). Named by its text, or by `label` when it shows only its icon. */
export const StatusButton = /* @__PURE__ */ forwardRef<HTMLButtonElement, StatusButtonProps>(function StatusButton({ icon, label, className, children, type = 'button', title, ...rest }, ref) {
  const only = !shownSlot(children);
  /* the words a narrow bar leaves to the icon (navigation.css) are its title, as an icon's own */
  const said = only ? label : shownSlot(icon) ? String(children) : undefined;
  return (
    <button ref={ref} type={type} aria-label={only ? label : undefined} title={title ?? said} className={cx('sg-statusbar__button', only && 'sg-statusbar__button--icon', className)} {...rest}>
      {shownSlot(icon) && <span className="sg-statusbar__icon" aria-hidden="true">{icon}</span>}
      {!only && <span className="sg-statusbar__text">{children}</span>}
    </button>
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

const stopsIn = (e: Element | null) => Array.from(e?.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, summary, [contenteditable]:not([contenteditable="false"]), [tabindex]:not([data-sg-nav-title])') ?? []);
export const AppBar = /* @__PURE__ */ forwardRef<HTMLElement, AppBarProps>(function AppBar({ title, level = 1, leading, trailing, largeTitle, transparentAtTop, scrollTarget, attached, className, children, ...rest }, ref) {
  const lightRef = useGlassLight(!attached);
  const header = useRef<HTMLElement>(null), bar = useRef<HTMLDivElement>(null), large = useRef<HTMLDivElement>(null), heading = useRef<HTMLHeadingElement>(null);
  const H = `h${level}` as 'h1';
  /* a large title only with a title to show (no empty block with its margins) */
  const hasTitle = shownSlot(title), showLarge = !!largeTitle && hasTitle;
  /* Scroll-linked, written straight to the DOM (no React render per scroll event):
     --_p  0 → 1 while the large title slides under the bar: the large title fades out as the small one rises in,
           so the title hands over continuously instead of swapping at a threshold
     data-at-top: the bar's glass fades in once content is under it (transparentAtTop)
     data-large-shown: the large title is the more visible of the two (the CSS fades: 1 − 1.6 p against
           (p − 0.45) / 0.55, equal at p = 1 / 1.88); a focus ring on the title is drawn round that one */
  useIsoLayoutEffect(() => {
    const target: HTMLElement | Window = scrollTarget ?? window;
    const h = header.current, b = bar.current, l = large.current;
    if (!h || !b) return;
    let last = -1, top: boolean | null = null;
    /* a NavigationPage's large copy, or one with a link in it, keeps room round its text for the focus ring (padding, given back by its margins:
       navigation.css); the hand-over is measured on the text without it, so it does not move. The style is live, and
       its lengths are scaled to the drawn box (a transformed ancestor) */
    const ls = l && getComputedStyle(l);
    const room = (drawn: number) => {
      if (!l || !ls || !l.matches(':has(> [data-sg-nav-copy]), [data-sg-stops]')) return [0, 0];
      const k = l.offsetHeight ? drawn / l.offsetHeight : 1;
      return [(parseFloat(ls.paddingTop) || 0) * k, (parseFloat(ls.paddingBottom) || 0) * k];
    };
    const read = () => {
      const y = target instanceof Window ? target.scrollY : target.scrollTop;
      const atTop = y < 4;
      if (atTop !== top) { top = atTop; h.toggleAttribute('data-at-top', atTop); }
      if (!showLarge || !l) return;
      const br = b.getBoundingClientRect(), lr = l.getBoundingClientRect();
      const [pt, pb] = room(lr.height);
      const p = Math.min(1, Math.max(0, (br.bottom - lr.top - pt) / Math.max(1, lr.height - pt - pb)));
      if (Math.abs(p - last) < 0.002) return;
      last = p;
      h.style.setProperty('--_p', p.toFixed(3)); l.style.setProperty('--_p', p.toFixed(3));
      h.toggleAttribute('data-collapsed', p >= 0.999);
      h.toggleAttribute('data-large-shown', p < 1 / 1.88);
    };
    read();
    target.addEventListener('scroll', read, { passive: true });
    addEventListener('resize', read);
    return () => { target.removeEventListener('scroll', read); removeEventListener('resize', read); };
  }, [scrollTarget, showLarge]);
  const ring = (on: Element | null) => {
    if (!large.current) return;
    const at = on?.matches(':focus-visible') ? stopsIn(heading.current).indexOf(on as HTMLElement) : -1;
    stopsIn(large.current).forEach((x, i) => x.toggleAttribute('data-sg-ring', i === at));
  };
  /* what can take the focus in the title (a link to the page above) is in the copy too: Tab stops on the heading's alone,
     a press on the copy's works and leaves the focus on the heading's, and an id both have stays with the heading (one
     from useId differs, and what points at it in the copy needs it). Watched, since a title may draw its link later, in
     a render of its own. While the large title is the one seen, the ring of what has the focus is drawn on the copy's */
  useIsoLayoutEffect(() => {
    const l = large.current;
    if (!l) return;
    const were = new Map<HTMLElement, string | null>();   /* the tabindex each stop had before ours */
    const tidy = () => {
      were.forEach((v, x) => { if (x.getAttribute('tabindex') === '-1') { if (v === null) x.removeAttribute('tabindex'); else x.setAttribute('tabindex', v); } });
      were.clear();
      const own = stopsIn(l), ids = new Set(Array.from(heading.current?.querySelectorAll('[id]') ?? [], (x) => x.id));
      for (const x of own) { were.set(x, x.getAttribute('tabindex')); x.setAttribute('tabindex', '-1'); }
      for (const x of l.querySelectorAll('[id]')) if (ids.has(x.id)) x.removeAttribute('id');
      l.toggleAttribute('data-sg-stops', own.length > 0);
      ring(heading.current?.contains(document.activeElement) ? document.activeElement : null);   /* the copy, or its link, may come after the focus */
    };
    tidy();
    const seen = new MutationObserver(() => { tidy(); seen.takeRecords(); });
    seen.observe(l, { childList: true, subtree: true, attributes: true, attributeFilter: ['id', 'href', 'tabindex', 'contenteditable'] });
    return () => seen.disconnect();
  }, [showLarge]);
  const forwarded = useMergedRefs(ref, header);
  /* one ref for the bar across renders (as the header's and Glass's): a new one each render let the light go and took
     it again at every commit, and each time asked for one more render */
  const barRef = useMergedRefs(bar, lightRef);
  /* the large copy of a NavigationPage's title is not where its focus goes: it holds no second focus target, only the
     mark the CSS draws the ring round while the large title shows (#600) */
  const copy = isValidElement<Record<string, unknown>>(title) && title.props['data-sg-nav-title'] !== undefined
    ? cloneElement(title, { tabIndex: undefined, 'data-sg-nav-title': undefined, 'data-sg-nav-copy': '' })
    : title;
  return (
    <>
      <header ref={forwarded} className={cx('sg-appbar', attached && 'sg-appbar--attached', className)} data-large={showLarge || undefined} data-transparent-top={(transparentAtTop && !attached) || undefined} data-at-top="" data-large-shown={showLarge ? '' : undefined} {...rest}>
        <div ref={barRef} className={cx('sg-appbar__bar', attached ? 'sg-appbar__bar--solid' : glassClass('regular'))}>
          <div className="sg-appbar__leading">{leading}</div>
          {/* one heading, the small title's, through the whole hand-over; with no title an empty cell keeps the grid */}
          {hasTitle ? <H ref={heading} className="sg-appbar__title" onFocus={(e) => ring(e.target)} onBlur={() => ring(null)}>{title}</H> : <div className="sg-appbar__title" />}
          <div className="sg-appbar__trailing">{trailing}</div>
        </div>
        {children}
      </header>
      {/* the large title is the heading's visual copy: hidden from assistive technology, not a heading of its own */}
      {showLarge && <div ref={large} className="sg-appbar__large" aria-hidden="true"
        onFocus={(e) => stopsIn(heading.current)[stopsIn(large.current).indexOf(e.target)]?.focus({ preventScroll: true })}>{copy}</div>}
    </>
  );
});

export type ScrollFadeProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** the edge of the scrolling area it fades from: the top or the bottom */
  edge?: 'top' | 'bottom';
};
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
export const ScrollFade = /* @__PURE__ */ forwardRef<HTMLDivElement, ScrollFadeProps>(function ScrollFade(props, ref) {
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
     resize is picked up on the next scroll, or when focus moves within the list: Firefox can move the list without a
     scroll event (its scrollTop set in the task that changes its direction, as the list is rebuilt), and a row
     reached by keyboard must not be read against an edge that is no longer there */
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
       honours it, and this (a no-op there) where it does not (Firefox); any focus within reads the edges again (above) */
    let focusRaf = 0;
    const onFocus = (e: FocusEvent) => {
      const t = e.target as HTMLElement;
      schedule();
      if (t === n || !t.matches?.(':focus-visible')) return;
      cancelAnimationFrame(focusRaf);
      focusRaf = requestAnimationFrame(() => t.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }));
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
        {shownSlot(header) && <div className="sg-sidebar__header">{header}</div>}
        <nav ref={navRef} className="sg-sidebar__scroll" role={role} aria-label={ariaLabel} aria-labelledby={ariaLabelledBy} aria-describedby={ariaDescribedBy}>{children}</nav>
        {shownSlot(footer) && <div className="sg-sidebar__footer">{footer}</div>}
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
  const named = shownSlot(header);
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
      /** makes the item a link to this URL instead of a button; a path goes through the ThemeProvider's `linkComponent` */
      href: string;
    })
  | (Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof SidebarItemOwn | 'disabled'> & { href?: undefined })
);
export const SidebarItem = /* @__PURE__ */ forwardRef<HTMLElement, SidebarItemProps>(function SidebarItem({ icon, selected, subtitle, count, href, children, className, ...rest }, ref) {
  /* an empty href is a link too (to the current document), as its type says */
  const link = href !== undefined;
  const linkFor = useLinkFor(), { target, download } = rest as AnchorHTMLAttributes<HTMLAnchorElement>;
  const Comp = (link ? linkFor(href, target, download) : 'button') as ElementType;
  const id = useStableId('sg-sidebar-item');
  const hasSub = shownSlot(subtitle);
  /* the count's history, kept while it is empty, so a Badge arriving there pops (see Badge's `appear`) */
  const countSlot = useSlotHistory(count, !shownSlot(count));
  /* the name is the visible label and count, from the content (so a voice command naming what shows finds it); the
     subtitle stays out of it, hidden from the name and read as the description */
  const a11y = hasSub ? { 'aria-describedby': cx(`${id}-sub`, rest['aria-describedby']) } : {};
  return (
    <Comp ref={ref} className={cx('sg-sidebar__item', className)} aria-current={selected ? 'page' : undefined} {...(link ? { href } : { type: 'button' })} {...rest} {...a11y}>
      {shownSlot(icon) && <span className="sg-sidebar__icon">{icon}</span>}
      <span className="sg-sidebar__text">
        <span className="sg-sidebar__label">{children}</span>
        {hasSub && <span id={`${id}-sub`} className="sg-sidebar__subtitle" aria-hidden="true">{subtitle}</span>}
      </span>
      {/* the space keeps the label and count apart in the name; between flex items it takes no room */}
      {shownSlot(count) && <>{' '}<span className="sg-sidebar__count"><BadgeSlotProvider value={countSlot}>{count}</BadgeSlotProvider></span></>}
    </Comp>
  );
});
