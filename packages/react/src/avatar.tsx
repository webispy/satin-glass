import { cloneElement, forwardRef, useRef, useState, type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { cx, useIsoLayoutEffect } from './utils';
import { useMessages } from './messages';
import { elements } from './elements';

const AVATAR_HUES = ['iris', 'azure', 'teal', 'jade', 'amber', 'coral', 'rose', 'orchid'];
/* the attributes Avatar passes on to its root, as StatusDot does (a private copy, statusdot.tsx): not its content, nor
   the name and role it sets */
type MarkAttributes = Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'dangerouslySetInnerHTML' | 'role' | 'aria-label' | 'aria-labelledby' | 'aria-hidden'>;
export type AvatarProps = MarkAttributes & {
  /** the person's name: the accessible name, the initials (first letters of the first two words) and the colour;
      without one the avatar is decorative, hidden from assistive technology and not a tab stop (a `tabIndex` given is
      ignored) */
  name?: string;
  /** the picture's URL; the initials show when it is missing or fails to load */
  src?: string;
  /** diameter in px */
  size?: number;
  className?: string; style?: CSSProperties;
};
/** A person's picture, or their initials on a colour picked from the name. A picture that fails to load falls back
    to the initials. */
export const Avatar = /* @__PURE__ */ forwardRef<HTMLSpanElement, AvatarProps>(function Avatar({ name = '', src, size = 40, className, style, ...rest }, ref) {
  /* by code point, so an emoji or a letter beyond the BMP is not cut in half; not by grapheme, which a server and a
     browser can cut differently (#429) */
  const initials = name.trim().split(/\s+/).map((w) => Array.from(w)[0] ?? '').slice(0, 2).join('').toUpperCase();
  const hue = AVATAR_HUES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_HUES.length];
  const [broken, setBroken] = useState<string | null>(null);
  const showImg = !!src && broken !== src;
  /* an image that failed before React could hear it (a server-rendered page whose image erred before hydration) sends
     no error event: one the browser has finished with and drew nothing of is checked once mounted. Where decode() is
     there it has the last word (it fails only for a broken image, not for one, such as an SVG, without a size of its
     own) */
  const img = useRef<HTMLImageElement>(null);
  useIsoLayoutEffect(() => {
    const i = img.current;
    if (!src || !i || !i.complete || i.naturalWidth !== 0) return;
    if (typeof i.decode !== 'function') { setBroken(src); return; }
    let live = true;   /* an answer about an image since replaced says nothing of this one */
    i.decode().then(() => {}, () => { if (live) setBroken(src); });
    return () => { live = false; };
  }, [src, showImg]);
  return (
    /* without a name the portrait says nothing, so it is left out rather than read as an unnamed image */
    <span ref={ref} {...rest} className={cx('sg-avatar', className)} role={name ? 'img' : undefined} aria-label={name || undefined} aria-hidden={name ? undefined : true}
      tabIndex={name ? rest.tabIndex : undefined} aria-labelledby={undefined}
      style={{ '--_s': `${size}px`, '--_bg': `var(--sg-${hue}-200)`, '--_fg': `var(--sg-${hue}-800)`, '--_fg-hc': `var(--sg-${hue}-950)`, '--_bg-deep': `var(--sg-${hue}-300)`, ...style } as CSSProperties}>
      {showImg ? <img ref={img} src={src} alt="" onError={() => setBroken(src!)} /> : initials}
    </span>
  );
});

/* AvatarGroup (0.5): overlapping portraits and a "+N" for the rest. Each portrait keeps its name; the group is named
   by the count. +N is text, or a button when there is something to open (a list of everyone in a Popover). The
   portraits are flat and part from each other with a ring in the colour they sit on (--sg-avatar-ring, default the
   surface). Nothing moves: the roster is content. */
/* role="group" is its own; the name comes from aria-label, else `labels.group`, else the built-in words */
export type AvatarGroupProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role'> & {
  /** <Avatar /> elements */
  children: ReactNode;
  /** how many portraits to show before +N (default 4) */
  max?: number;
  /** how many people there are, when that is more than the portraits given (a count from the server) */
  total?: number;
  /** the diameter in px, given to every portrait (default 32) */
  size?: number;
  /** +N becomes a button; anchor a Popover to event.currentTarget */
  onMoreClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  labels?: { group?: (count: number) => string; more?: (hidden: number) => string };
  'aria-label'?: string;
  className?: string; style?: CSSProperties;
};
export const AvatarGroup = /* @__PURE__ */ forwardRef<HTMLDivElement, AvatarGroupProps>(function AvatarGroup({ children, max = 4, total, size = 32, onMoreClick, labels, 'aria-label': ariaLabel, className, style, ...rest }, ref) {
  const portraits = elements(children) as ReactElement<AvatarProps>[];
  const shown = portraits.slice(0, Math.max(0, Math.floor(Number.isFinite(max) ? max : 4)));
  const count = Math.max(Math.floor(Number.isFinite(total) ? total! : 0), portraits.length);
  const hidden = Math.max(0, count - shown.length);
  const m = useMessages();
  const more = labels?.more?.(hidden) ?? m.more(hidden);
  /* the circle holds two digits; the name keeps the real count */
  const shownMore = hidden > 99 ? '99+' : `+${hidden}`;
  return (
    <div ref={ref} {...rest} role="group" aria-label={ariaLabel ?? labels?.group?.(count) ?? m.people(count)}
      className={cx('sg-avatar-group', className)} style={{ '--_s': `${size}px`, ...style } as CSSProperties}>
      {shown.map((a, i) => cloneElement(a, { key: a.key ?? i, size }))}
      {hidden > 0 && (onMoreClick
        /* the name starts with what is shown ("+3", "99+") and goes on with the full count: a name that does not
           contain the visible text fails "label in name" (speech control says what it sees) */
        ? <button type="button" className="sg-avatar-group__more" onClick={onMoreClick}>{shownMore}<span className="sg-visually-hidden">{`, ${more}`}</span></button>
        : <span className="sg-avatar-group__more" role="img" aria-label={more}>{shownMore}</span>)}
    </div>
  );
});
