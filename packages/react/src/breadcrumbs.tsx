/* Breadcrumbs (0.2): where you are in a hierarchy. The current page ends the trail (aria-current, not a link);
   long trails fold their middle into a "…" button that opens a menu of the hidden levels, and so does a trail too
   narrow for its levels (#600).

   In narrow room the levels share the width evenly, each up to its own: a short name stays whole while the long ones
   give way with an ellipsis (the stylesheet). Once the trail is measured, no level gives way past a floor: room for
   about three characters of an ancestor's name, twice that for the current page's, or the level's own width where
   that is less. When the levels shown do not fit at their floors, more of them go into "…", in the order `plan`
   gives, and they come back as the room returns.

   What is measured is a ruler, not the trail: a row after the list, out of sight, 0 tall and inert, with a box for
   each level the count rule shows, as wide as the level is by itself whatever the room, and its floor in it. A
   ResizeObserver reports the list's width (the room) and the ruler's boxes, as the Table's columns and the Heatmap's
   headings are read: nothing reads layout here, at mount or later. Nothing the fold changes is measured where the
   list's width does not come from its levels, which is the stylesheet's layout (the list is as wide as the
   landmark; the ruler keeps the landmark as wide as the whole trail where it is sized by its content, beside other
   things in a row): there the same room and the same names always give the same trail. An app that sizes the list
   itself by its content has taken the room out of the question: nothing is narrower than the list, and nothing
   folds for want of width. The observer's first report comes in the frame the trail mounts in, before it is
   painted, and what it changes (the fold, the floors, the levels marked whole) is rendered there and then
   (flushSync, as the MessageList's window). A font arriving, another language or text size, a name changing: each
   moves a box of the ruler, and is reported.
   The ruler follows the stylesheet's own geometry: the item's padding and gap, a 16 px icon, the text's font and
   spacing as the level inherits them. Padding or spacing an app adds to the trail's parts, or an icon of another
   size, is not in it (Crumb's `label` and `icon` say so).
   The server and the first render show what the count rule gives (maxItems), with no floors: nothing is measured
   there, and levels without floors shrink rather than overflow, down to what cannot shrink (the "…" button, its
   separator and the current page's padding: about 62 px). A server-rendered trail that is too narrow is therefore
   painted unfolded until the page hydrates. */
import { Component, forwardRef, useContext, useRef, useState, type ElementType, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { activeIn, containsDeep, deepActive } from '@satin-glass/core';
import { cx, useIsoLayoutEffect, useLatest, useStableId } from './utils';
import { LinkComponentCtx, useLinkFor, type LinkComponent } from './link-component';
import { INERT } from './inert';
import { ChevronRightIcon } from './icons';
import { Menu, MenuItem } from './overlays';
import { useMessages, useWordLang } from './messages';

/** one level of a Breadcrumbs trail (its `items`) */
export type Crumb = {
  /** the level's name: text, a number, or other content. Content other than text or a number is rendered a second
      time, out of sight and inert, for its width to be measured: keep an `id`, a `ref`, effects and anything that
      renders a portal out of it. A narrow trail is measured with the stylesheet's own padding and spacing around
      the label: what an app's styles add to the trail's parts is not counted */
  label: ReactNode;
  /** where the level links to (a path through the ThemeProvider's `linkComponent`); without it the level is a button (give it `onClick`). The last level is the current
      page, never a link. In the "…" menu when folded, the level is a link item, with a link's own actions (a modifier
      key's new tab, a middle click, the link's context menu), and a `<base target>` applies to it
      (where the browser follows it, not a router). A `javascript:`
      URL is not a link here, in the trail or the menu, even under React 18, which would render it: the level is then
      a button */
  href?: string;
  /** called when a level that is not the last is pressed, or chosen from the "…" menu when folded, with the event
      of that press; the current page takes none. With `href` too, the link is followed afterwards unless this calls
      `preventDefault()`, in the trail and in the menu alike; in the menu the event's `currentTarget` is the menu
      item, and the menu has already been asked to close (calling `preventDefault()` does not keep the menu open) */
  onClick?: (e: MouseEvent) => void;
  /** an icon before the label, 16 px: an `<svg>` is sized to that. Anything else keeps its own size, and what it
      takes beyond 16 px comes out of the label's room in a narrow trail */
  icon?: ReactNode;
  /** a hover hint (the native title) on the level, and on its item in the "…" menu when folded, for the full text of a
      long label that the trail truncates with an ellipsis. Shown whether or not the label is truncated; no title is set
      when omitted. Screen readers already read the whole label; keyboard and touch cannot trigger a title, so keep
      essential text visible on the page as well */
  title?: string;
};
export type BreadcrumbsProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the levels, from the top down; the last is the current page (aria-current, not a link) */
  items: readonly Crumb[];
  /** fold the middle when there are more levels than this. A trail too narrow for the levels it shows folds more of
      them, whatever their number, and gives them back as the room returns; the current page always stays. `Infinity`
      (or any number the trail never reaches) folds for want of room only; 0 never folds, by count or for want of
      room: the levels shrink instead. The room is the list's width: where an app sizes the list by its content
      (`width: max-content` on it, or a wrapper as wide as its content with no upper limit), it is never less than
      the levels ask for, and nothing folds for want of it. It is known in the browser only: a server-rendered trail
      follows the count alone until the page hydrates */
  maxItems?: number;
  /** levels kept before the fold, from the top. In a trail too narrow, they stay until the levels between them and
      those `itemsAfterCollapse` keeps have gone, then go, the nearest to the fold first, before the levels
      `itemsAfterCollapse` keeps */
  itemsBeforeCollapse?: number;
  /** levels kept after the fold, the current page among them (so at least 1, whatever is given). In a trail too
      narrow, they outlast the levels `itemsBeforeCollapse` keeps: they go last, from the fold down, until the
      current page is alone */
  itemsAfterCollapse?: number;
  /** name of the landmark (default "Breadcrumb") */
  'aria-label'?: string;
  /** words of its own: `more`, the accessible name of the "…" button and its menu (default "Show hidden levels") */
  labels?: { more?: string };
  /** deprecated, the old name of `labels.more`, which wins where both are given
      @deprecated use `labels.more` */
  moreLabel?: string;
};

/* The levels a trail of `n` shows: `before` from the top, "…" for those hidden between, and `after` up to the current
   page; `tail` is how many of `after` the app keeps (itemsAfterCollapse) and `made` how many levels have been folded
   for want of width. */
type Plan = { before: number; after: number; tail: number; made: number };
/* What the count rule shows. The counts are made whole numbers first, within the trail: one place is the current
   page's whatever they say (0, a fraction, more than there are levels), and the head has what is left at most. They
   fold the middle of a trail longer than `maxItems` when they leave a middle to fold. */
function counted(n: number, maxItems: number, keepBefore: number, keepAfter: number): Plan {
  if (n < 1) return { before: 0, after: 0, tail: 0, made: 0 };
  const whole = (v: number, lo: number, hi: number) => Math.min(Math.max(Math.trunc(v) || 0, lo), hi);
  const tail = whole(keepAfter, 1, n), head = whole(keepBefore, 0, n - tail);
  const folds = maxItems > 0 && n > maxItems && head + tail < n;
  return { before: head, after: folds ? tail : n - head, tail, made: 0 };
}
/* The level the next cut for want of width folds, or -1 when only the current page is left: first the levels after
   the head, from the top, down to the tail the app keeps; then the head, from the fold upwards; last what is left of
   the tail, the parent last. */
const next = (p: Plan, n: number) => (p.after > p.tail ? n - p.after : p.before > 0 ? p.before - 1 : p.after > 1 ? n - p.after : -1);
const fold = (p: Plan, i: number) => { if (i < p.before) p.before--; else p.after--; p.made++; };
/* the count rule's trail with `cut` more levels folded (as many of them as there are levels for: `made`) */
function plan(n: number, maxItems: number, keepBefore: number, keepAfter: number, cut: number): Plan {
  const p = counted(n, maxItems, keepBefore, keepAfter);
  for (let i = 0; p.made < cut && (i = next(p, n)) >= 0;) fold(p, i);
  return p;
}
/* What the ruler says, as the observer last reported it: the list's width; each level's own width and its floor, by
   level; and the "…" level's width, alone and after a separator (the stylesheet's until it is reported: the button's
   32 px, and 18 px for the separator). */
type Seen = { room: number; own: (number | undefined)[]; floor: (number | undefined)[]; more: [number, number] };
/* `cut`: the levels folded for want of width (plan); `ok`: the levels shown fit at their floors; `whole`: for each
   level, '1' where it is no wider than its floor and keeps its own width instead */
type Fit = { cut: number; ok: boolean; whole: string };
const UNREAD: Fit = { cut: 0, ok: false, whole: '' };
/* the trail as it is drawn: of `n` levels, `before` from the top and `after` to the end, "…" between where some are
   left out */
/* `kinds`: each level a link (a) or a button (b), which are different elements: a level that changes one for the
   other is a new element, which the focus does not follow */
type Drawn = { n: number; before: number; after: number; kinds: string; via: LinkComponent };
/* An address that runs as script when followed, which no level links to. React 19 refuses one in an `href`; React 18,
   which this package supports, renders it. Its scheme is read as the browser reads it (" JaVa\tScript:" is one too):
   without tabs and line breaks, or the spaces and control characters before it. The same on the server and the
   client, so the markup hydrates as it was written */
const scripted = (href: string) => /^javascript:/i.test(href.replace(/[\t\n\r]/g, '').replace(/^[\u0000-\u0020]+/, ''));
/* the level's link, or none (a button) */
const linkOf = (c: Crumb) => (c.href !== undefined && !scripted(c.href) ? c.href : undefined);
/* What a commit is about to replace is read just before it (getSnapshotBeforeUpdate, the one moment React gives
   before it changes the page: as MessageList's Keeper and the Composer's BeforeCommit), not while rendering: a
   render may be committed later than it ran, and the page may have changed between the two. Draws nothing. */
class BeforeCommit extends Component<{ take: () => void }> {
  getSnapshotBeforeUpdate() { this.props.take(); return null; }
  componentDidUpdate() {}
  render() { return null; }
}

/** Where the reader is in a hierarchy: a navigation landmark whose last level is the current page. A trail longer
    than `maxItems` folds its middle into a "…" button, which opens a menu of the hidden levels; a trail too narrow
    for the levels it shows folds more of them, and gives them back as the room returns. The room is measured in the
    browser: the server renders what the count gives, and a trail too narrow for that is folded as the page
    hydrates. */
export const Breadcrumbs = /* @__PURE__ */ forwardRef<HTMLElement, BreadcrumbsProps>(function Breadcrumbs({ items, maxItems = 5, itemsBeforeCollapse = 1, itemsAfterCollapse = 2, 'aria-label': labelProp, labels, moreLabel: moreOld, className, ...rest }, ref) {
  const m = useMessages(), label = labelProp ?? m.breadcrumb, moreProp = labels?.more ?? moreOld, moreLabel = moreProp ?? m.hiddenLevels;
  /* a built-in name in another language than the page's: the trail's and the menu's from an element of their own
     in each, so that the levels keep the page's */
  const wordLang = useWordLang(), nameId = useStableId('sg-crumbs'), moreId = `${nameId}-more`;
  const nameLang = rest['aria-labelledby'] ? undefined : wordLang(labelProp, m, 'breadcrumb'), moreLang = wordLang(moreProp, m, 'hiddenLevels');
  const [open, setOpen] = useState(false);
  const more = useRef<HTMLButtonElement>(null), list = useRef<HTMLOListElement>(null), ruler = useRef<HTMLDivElement>(null), menu = useRef<HTMLDivElement>(null);
  /* an icon is anything React draws (not false, null, undefined or ''): `icon={cond && <Icon />}` may give false */
  const drawn = (n: ReactNode) => n !== undefined && n !== null && typeof n !== 'boolean' && n !== '';
  const n = items.length, last = n - 1, linkFor = useLinkFor(), via = useContext(LinkComponentCtx);
  /* what draws each level: a button, a link, or the app's link component */
  const drawnBy = (c: Crumb): ElementType => (linkOf(c) === undefined ? 'button' : linkFor(linkOf(c)));
  const kinds = items.map((c) => { const by = drawnBy(c); return by === 'button' ? 'b' : by === 'a' ? 'a' : 'r'; }).join('');
  /* by count alone (what the ruler holds), and with the levels folded for want of width, of which there can be
     `most`: none where the app asked for no folding at all (maxItems 0) */
  const byCount = counted(n, maxItems, itemsBeforeCollapse, itemsAfterCollapse);
  const most = maxItems > 0 ? plan(n, maxItems, itemsBeforeCollapse, itemsAfterCollapse, Infinity).made : 0;
  const [fit, setFit] = useState(UNREAD);
  const { before, after, made: cut } = plan(n, maxItems, itemsBeforeCollapse, itemsAfterCollapse, Math.min(fit.cut, most));
  const head = items.slice(0, before), hidden = items.slice(before, n - after), tail = items.slice(n - after);
  const folded = hidden.length > 0;
  const hiddenIcons = hidden.some((c) => drawn(c.icon));

  /* ---- folding by width ---- */
  const seen = useRef<Seen>({ room: 0, own: [], floor: [], more: [32, 50] });
  /* The trail these measurements ask for, or null where there is nothing to go by yet (no layout: hidden, or a test
     DOM; a level not reported yet). For each number of cuts, the width the trail needs at its floors, by a running
     sum: the fewest cuts that fit; where none does (a "…" is wider than a short level it replaces, so folding can
     ask for more), the one that needs the least, the fewest cuts first, and then without floors, so that the levels
     shrink rather than overflow. */
  const decide = (): Fit | null => {
    const s = seen.current;
    if (!(s.room > 0)) return null;
    const p = counted(n, maxItems, itemsBeforeCollapse, itemsAfterCollapse), least: number[] = [];
    let w = 0, whole = '';
    for (let i = 0; i < n; i++) {
      const own = s.own[i], floor = s.floor[i], counts = i < p.before || i >= n - p.after;
      if (counts && (own === undefined || floor === undefined)) return null;
      /* a level no wider than its floor keeps its own width (to half a pixel over: a floor a fraction under the name
         would cut it for nothing), and is charged that, as the stylesheet will hold it to; the others their floor */
      const keeps = counts && own! <= floor! + 0.5;
      least[i] = counts ? (keeps ? own! : floor!) : 0;
      w += least[i];
      whole += keeps ? '1' : '0';
    }
    const needs: number[] = [];
    for (;;) {
      needs.push(w + (p.before + p.after < n ? s.more[p.before > 0 ? 1 : 0] : 0));
      const i = p.made < most ? next(p, n) : -1;
      if (i < 0) break;
      w -= least[i]; fold(p, i);
    }
    /* the one allowance, on the whole trail: it may be half a pixel over its room. Sizes are reported in fractions
       and add up to a fraction more or less than the levels take on the page; the list clips nothing, so a trail
       that is truly over shows as at most half a pixel past its edge */
    const fits = (c: number) => needs[c] <= s.room + 0.5;
    let c = needs.findIndex((_, k) => fits(k));
    if (c < 0) c = needs.indexOf(Math.min(...needs));
    /* an open menu keeps the levels it lists; they may come back once it has closed */
    if (open) c = Math.max(c, cut);
    return { cut: c, ok: fits(c), whole };
  };
  /* Where the focus is in the trail as it is drawn now (`d`): `at` a level, or -1 for "…" (on the button, or in its
     menu, open or on its way out), whose first hidden level is `first`; null when it is not in the trail. Asked of
     the list's own tree (a shadow root's). */
  const focused = (d: Drawn) => {
    const ol = list.current;
    if (!ol) return null;
    const dots = d.before + d.after < d.n;
    let a: Element | null = activeIn(ol);
    if (a && ol.contains(a)) {
      while (a && a.parentElement !== ol) a = a.parentElement;
      const k = a ? Array.prototype.indexOf.call(ol.children, a) : -1;
      if (k < 0) return null;
      return dots && k === d.before ? { at: -1, first: d.before } : { at: k < d.before ? k : d.n - d.after + k - d.before - (dots ? 1 : 0), first: d.before };
    }
    const deep = deepActive(ol.ownerDocument);
    return dots && menu.current && deep && containsDeep(menu.current, deep) ? { at: -1, first: d.before } : null;
  };
  /* Before a commit whose trail is not the one on the page (`drew`: the last one committed), whatever changed it
     (the room, the options or the path), where the focus is, is read: a focused level that goes is removed with no
     blur to hear, and afterwards the focus is nowhere. Read then, and used by the layout effect of that commit. */
  const drew = useRef<Drawn>({ n, before, after, kinds, via });
  const held = useRef<ReturnType<typeof focused>>(null);
  const take = () => { const d = drew.current; held.current = d.n !== n || d.before !== before || d.after !== after || d.kinds !== kinds || d.via !== via ? focused(d) : null; };
  /* `now`: rendered here and now, for a report from the observer (it comes after layout, before the frame is
     painted: left to React's own time, the fold would show a frame late); in a layout effect React does that itself */
  const apply = (f: Fit | null, now: boolean) => {
    if (!f || (f.cut === fit.cut && f.ok === fit.ok && f.whole === fit.whole)) return;
    if (now) flushSync(() => setFit(f)); else setFit(f);
  };
  const report = useLatest((entries: ResizeObserverEntry[], which: Map<Element, (w: number) => void>) => {
    for (const e of entries) {
      if (e.target === list.current) seen.current.room = e.contentRect.width;
      else which.get(e.target)?.(e.borderBoxSize?.[0]?.inlineSize ?? e.contentRect.width);
    }
    apply(decide(), true);
  });
  /* the ruler's boxes are those of the count rule's trail: watched afresh when it has other levels */
  useIsoLayoutEffect(() => {
    const ol = list.current, r = ruler.current;
    if (!ol || !r || typeof ResizeObserver === 'undefined') return;   /* nothing to follow the width with: the count rule alone */
    const s = seen.current, which = new Map<Element, (w: number) => void>();
    s.own = []; s.floor = [];
    for (const el of Array.from(r.children)) {
      const level = el.getAttribute('data-sg-level'), kind = el.getAttribute('data-sg-more');
      if (level !== null) { which.set(el, (w) => { s.own[+level] = w; }); which.set(el.lastElementChild!, (w) => { s.floor[+level] = w; }); }
      else if (kind !== null) which.set(el, (w) => { s.more[+kind] = w; });
    }
    const ro = new ResizeObserver((entries) => report.current(entries, which));
    ro.observe(ol);
    which.forEach((_, el) => ro.observe(el, { box: 'border-box' }));
    return () => ro.disconnect();
  }, [n, byCount.before, byCount.after, report]);
  /* After a trail that differs from the one before it is on the page.
     The menu: without "…" there is none, and it is not left open for a "…" that comes later to open by itself;
     nor does it stay open where the levels it lists are no longer the places it listed (another length of path, or
     count options that give some of them back: for want of width alone it only gains levels while open). A level
     is its place in the path: other items at the same places are the same levels, and the menu shows them.
     The focus does not go with a level that leaves the trail. From a level that is hidden now it goes to "…" (whose
     menu stays closed); from a level that is no longer a control (the path is shorter, or it is the current page
     now) to "…" too, or with none, to the last level that is one; from a "…" that has gone, to the first level it
     gave back; from a level of its menu that is no longer there, to "…". A level that stays is the same element, in
     the head or in the tail, and keeps the focus itself, unless React moved the element past another to put the
     trail in order: a moved element loses the focus, and React gives it back only where it can see what had it (in
     a shadow root it sees the host). Then it is given back here. Without scrolling: the reader did not move. Only
     a focus that is nowhere now is handed on: one that was not in the trail was not read, and one that is on
     something by now (the app's doing) is left. */
  useIsoLayoutEffect(() => {
    const was = drew.current, ol = list.current, h = held.current;
    drew.current = { n, before, after, kinds, via };
    held.current = null;
    if (open && (!folded || n !== was.n || before > was.before || n - after < was.n - was.after)) setOpen(false);
    if (!h || !ol) return;
    const now = deepActive(ol.ownerDocument);
    if (now && now !== now.ownerDocument.body && now !== now.ownerDocument.documentElement) return;
    const item = (i: number) => ol.children[i < before ? i : i - (n - after) + before + (folded ? 1 : 0)]?.querySelector<HTMLElement>(':scope > .sg-crumb__item');   /* (a router's link may put a <link> for its prefetch beside it) */
    /* a level that is shown and is a control (the current page is not one) */
    const control = (i: number) => (i >= 0 && i < n - 1 && (i < before || i >= n - after) ? item(i) : null);
    const to = h.at < 0 ? (folded ? more.current : control(Math.min(h.first, n - 2))) : control(h.at) ?? (folded ? more.current : control(n - 2));
    to?.focus({ preventScroll: true });
  }, [n, before, after, kinds, via]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* other rules, or the menu closed (it kept its levels): decided again from what was last reported; nothing is read */
  useIsoLayoutEffect(() => { apply(decide(), false); }, [n, maxItems, itemsBeforeCollapse, itemsAfterCollapse, open]);   // eslint-disable-line react-hooks/exhaustive-deps

  const crumb = (c: Crumb, i: number) => {
    const current = i === last, By = drawnBy(c);
    const body = <>{c.icon}<span className="sg-crumb__label">{c.label}</span></>;
    return (
      <li key={i} className="sg-crumb" data-sg-icon={drawn(c.icon) ? '' : undefined} data-sg-whole={fit.whole[i] === '1' ? '' : undefined}>
        {i > 0 && <ChevronRightIcon className="sg-crumb__sep" />}
        {current ? <span className="sg-crumb__item" aria-current="page" title={c.title}>{body}</span>
          : linkOf(c) !== undefined ? <By className="sg-crumb__item" href={linkOf(c)} onClick={c.onClick} title={c.title}>{body}</By>
          : <button type="button" className="sg-crumb__item" onClick={c.onClick} title={c.title}>{body}</button>}
      </li>
    );
  };
  /* A level of the ruler: one box as wide as the level is by itself (the stylesheet counts what is around a name
     from the marks here, the icon's the same as the level's own), under a class of its own, so that nothing looking
     for a level, a link or a name in the trail finds it. A name that is text is drawn from an attribute (as the
     Tabs' labels in both weights), which keeps it out of the page's text; other content is rendered here once more
     (as KeyValue's probe). The last child is as wide as the level's floor. */
  const plain = (l: ReactNode): l is string | number | bigint => typeof l === 'string' || typeof l === 'number' || typeof l === 'bigint';
  const probe = (c: Crumb, i: number) => (
    <span key={i} className="sg-crumb__probe" data-sg-level={i} data-sg-current={i === last ? '' : undefined} data-sg-icon={drawn(c.icon) ? '' : undefined} data-label={plain(c.label) ? String(c.label) : undefined}>
      {plain(c.label) ? null : c.label}
      <i className="sg-crumb__floor" />
    </span>
  );
  /* and the "…" level: in the row where the count rule has one, and aside, alone and after a separator, to be
     measured for the trails that have one for want of width */
  const moreProbe = (aside?: 0 | 1) => <span className={cx('sg-crumb__probe sg-crumb__probe--more', aside !== undefined && 'sg-crumb__probe--aside', aside === 0 && 'sg-crumb__probe--alone')} data-sg-more={aside} />;
  /* Chosen from the menu: the menu is asked to close, then the app's handler has the press; a link is then the
     browser's to follow (or not, if the handler prevented it), as the trail's own */
  const chosen = (c: Crumb) => (e: MouseEvent) => { setOpen(false); c.onClick?.(e); };
  /* one list of levels, each under its own key: a level that passes from the tail to the head, or stays while "…"
     comes or goes beside it, is the same element (and keeps the focus) */
  const rows = [
    ...head.map((c, i) => crumb(c, i)),
    folded && (
      <li key="more" className="sg-crumb sg-crumb--more">
        {/* no separator when the fold starts the trail */}
        {before > 0 && <ChevronRightIcon className="sg-crumb__sep" />}
        <button ref={more} type="button" className="sg-crumb__item sg-crumb__more" lang={moreLang} aria-label={moreLabel} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}
          /* ↓ opens it as a click does, rather than scrolling the page; with a modifier it is the browser's */
          onKeyDown={(e) => { if (e.key === 'ArrowDown' && !e.defaultPrevented && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); setOpen(true); } }}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="6" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18" cy="12" r="1.6" /></svg>
        </button>
        <Menu ref={menu} open={open} onClose={() => setOpen(false)} anchor={more.current} placement="bottom-start" aria-label={moreLabel} aria-labelledby={moreLang && moreId}>
          {/* when some hidden levels have an icon, the others keep its room, so every name starts at one line */}
          {hidden.map((c, i) => <MenuItem key={before + i} icon={drawn(c.icon) ? c.icon : (hiddenIcons ? <span className="sg-crumb__icon-room" aria-hidden="true" /> : undefined)} href={linkOf(c)} onClick={chosen(c)} title={c.title}>{c.label}</MenuItem>)}
          {moreLang && <span id={moreId} hidden lang={moreLang}>{moreLabel}</span>}
        </Menu>
      </li>
    ),
    ...tail.map((c, i) => crumb(c, n - after + i)),
  ];
  return (
    <nav ref={ref} {...rest} aria-label={label} aria-labelledby={rest['aria-labelledby'] || (nameLang && nameId)} className={cx('sg-breadcrumbs', className)}>
      {nameLang && <span id={nameId} hidden lang={nameLang}>{label}</span>}
      {/* data-sg-fit: the levels shown fit at their floors, which apply from then on (CSS) */}
      <ol ref={list} data-sg-fit={fit.ok ? '' : undefined}>
        {rows}
      </ol>
      <BeforeCommit take={take} />
      <div ref={ruler} className="sg-breadcrumbs__ruler" aria-hidden="true" inert={INERT}>
        {items.slice(0, byCount.before).map((c, i) => probe(c, i))}
        {byCount.before + byCount.after < n && moreProbe()}
        {items.slice(n - byCount.after).map((c, i) => probe(c, n - byCount.after + i))}
        {moreProbe(0)}
        {moreProbe(1)}
      </div>
    </nav>
  );
});
