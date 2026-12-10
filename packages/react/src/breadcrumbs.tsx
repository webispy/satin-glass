/* Breadcrumbs (0.2): where you are in a hierarchy. The current page ends the trail (aria-current, not a link);
   long trails fold their middle into a "…" button that opens a menu of the hidden levels. */
import { forwardRef, useRef, useState, type HTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { cx } from './utils';
import { ChevronRightIcon } from './icons';
import { Menu, MenuItem } from './overlays';
import { useMessages } from './messages';

/** one level of a Breadcrumbs trail (its `items`) */
export type Crumb = {
  /** the level's name */
  label: ReactNode;
  /** where the level links to; without it the level is a button (give it `onClick`). The last level is the current
      page, never a link */
  href?: string;
  /** called when the level is pressed, or chosen from the "…" menu when folded */
  onClick?: (e: MouseEvent) => void;
  /** an icon before the label */
  icon?: ReactNode;
  /** a hover hint (the native title) on the level, and on its item in the "…" menu when folded, for the full text of a
      long label that the trail truncates with an ellipsis. Shown whether or not the label is truncated; no title is set
      when omitted. Screen readers already read the whole label; keyboard and touch cannot trigger a title, so keep
      essential text visible on the page as well */
  title?: string;
};
export type BreadcrumbsProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the levels, from the top down; the last is the current page (aria-current, not a link) */
  items: Crumb[];
  /** fold the middle when there are more levels than this (0: never) */
  maxItems?: number;
  /** levels kept before the fold, from the top */
  itemsBeforeCollapse?: number;
  /** levels kept after the fold, the current page among them */
  itemsAfterCollapse?: number;
  /** name of the landmark (default "Breadcrumb") */
  'aria-label'?: string;
  /** label of the "…" button (default "Show hidden levels") */
  moreLabel?: string;
};

export const Breadcrumbs = /* @__PURE__ */ forwardRef<HTMLElement, BreadcrumbsProps>(function Breadcrumbs({ items, maxItems = 5, itemsBeforeCollapse = 1, itemsAfterCollapse = 2, 'aria-label': labelProp, moreLabel: moreProp, className, ...rest }, ref) {
  const m = useMessages(), label = labelProp ?? m.breadcrumb, moreLabel = moreProp ?? m.hiddenLevels;
  const [open, setOpen] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const fold = maxItems > 0 && items.length > maxItems && itemsBeforeCollapse + itemsAfterCollapse < items.length;
  const head = fold ? items.slice(0, itemsBeforeCollapse) : items;
  const hidden = fold ? items.slice(itemsBeforeCollapse, items.length - itemsAfterCollapse) : [];
  const tail = fold ? items.slice(items.length - itemsAfterCollapse) : [];
  /* an icon is anything React draws (not false, null, undefined or ''): `icon={cond && <Icon />}` may give false */
  const drawn = (n: ReactNode) => n !== undefined && n !== null && typeof n !== 'boolean' && n !== '';
  const hiddenIcons = hidden.some((c) => drawn(c.icon));
  const last = items.length - 1;
  const crumb = (c: Crumb, i: number) => {
    const current = i === last;
    const body = <>{c.icon}<span className="sg-crumb__label">{c.label}</span></>;
    return (
      <li key={i} className="sg-crumb">
        {i > 0 && <ChevronRightIcon className="sg-crumb__sep" />}
        {current ? <span className="sg-crumb__item" aria-current="page" title={c.title}>{body}</span>
          : c.href ? <a className="sg-crumb__item" href={c.href} onClick={c.onClick} title={c.title}>{body}</a>
          : <button type="button" className="sg-crumb__item" onClick={c.onClick} title={c.title}>{body}</button>}
      </li>
    );
  };
  const go = (c: Crumb) => () => {
    if (c.onClick) c.onClick({ preventDefault() {}, currentTarget: more.current } as unknown as MouseEvent);
    else if (c.href) location.assign(c.href);
  };
  return (
    <nav ref={ref} {...rest} aria-label={label} className={cx('sg-breadcrumbs', className)}>
      <ol>
        {head.map((c, i) => crumb(c, i))}
        {fold && (
          <li className="sg-crumb sg-crumb--more">
            <ChevronRightIcon className="sg-crumb__sep" />
            <button ref={more} type="button" className="sg-crumb__item sg-crumb__more" aria-label={moreLabel} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="6" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18" cy="12" r="1.6" /></svg>
            </button>
            <Menu open={open} onClose={() => setOpen(false)} anchor={more.current} placement="bottom-start" aria-label={moreLabel}>
              {/* when some hidden levels have an icon, the others keep its room, so every name starts at one line */}
              {hidden.map((c, i) => <MenuItem key={i} icon={drawn(c.icon) ? c.icon : (hiddenIcons ? <span className="sg-crumb__icon-room" aria-hidden="true" /> : undefined)} onSelect={go(c)} title={c.title}>{c.label}</MenuItem>)}
            </Menu>
          </li>
        )}
        {tail.map((c, i) => crumb(c, items.length - itemsAfterCollapse + i))}
      </ol>
    </nav>
  );
});
