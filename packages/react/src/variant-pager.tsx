/* VariantPager (#24): moving between versions of an answer after a retry or an edit ("2 / 3"), for a Message's actions.
   Controlled: the app holds the versions and which one is shown; the pager asks for another and shows the one given. */
import { forwardRef, useEffect, useMemo, useRef, useState, type HTMLAttributes, type MouseEvent } from 'react';
import { IconButton } from './controls';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { useMessages } from './messages';
import { cx, mergeRefs, useIsoLayoutEffect } from './utils';

type VariantPagerBase = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onChange'> & {
  /** the version shown, counted from 1 (controlled; use with `onVersionChange`); a value out of range is clamped to 1 or
      `versionCount` */
  version: number;
  /** how many versions there are; with fewer than 2 nothing is rendered */
  versionCount: number;
  /** marks both buttons unavailable while keeping them focusable (for example while a retry is streaming); the
      position stays shown */
  disabled?: boolean;
  /** words of its own, each over the locale's: the buttons' names and the position read by assistive technology
      ("Version 2 of 3") */
  labels?: { previous?: string; next?: string; position?: (version: number, count: number) => string };
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
};
type VariantPagerCalls = {
  /** called with the requested version (counted from 1); the pager shows it once `version` moves to it, and announces
      the new position only when that happens in the renders of the press. Required,
      unless the deprecated `onChange` is given */
  onVersionChange: (version: number) => void;
  /** deprecated, the old name of `onVersionChange`; where both are given, only that one is called
      @deprecated use `onVersionChange` */
  onChange: (version: number) => void;
};
/* one of the two is required. The exported type is the one an app's wrapper may extend or call: it asks for the old name
   until that goes, and for the new one from then on */
type OneOf<A extends keyof VariantPagerCalls, B extends keyof VariantPagerCalls> = Pick<VariantPagerCalls, A> & Partial<Pick<VariantPagerCalls, B>>;
export type VariantPagerProps = VariantPagerBase & OneOf<'onChange', 'onVersionChange'>;

/** Previous and next version buttons with the position between them ("2 / 3", read as "Version 2 of 3"). A button with
    nowhere to go stays focusable and marks itself unavailable; after a press, once the app shows the requested version,
    the new position is announced once. */
export const VariantPager = /* @__PURE__ */ forwardRef<HTMLDivElement, VariantPagerBase & (OneOf<'onVersionChange', 'onChange'> | OneOf<'onChange', 'onVersionChange'>)>(function VariantPager({ version, versionCount, onVersionChange, onChange, disabled = false, labels = {}, locale, className, ...rest }, ref) {
  const words = useMessages(locale).variant;
  const count = Number.isFinite(versionCount) ? Math.floor(versionCount) : 0;
  const cur = Math.min(Math.max(1, Number.isFinite(version) ? Math.floor(version) : 1), Math.max(1, count));
  const position = labels.position ?? words.position;
  /* the version a press asked for, for the renders of that press only: said if the app shows it then; one the app
     declines, or shows later, is the app's own move and not said */
  const asked = useRef<{ to: number } | null>(null);
  const given = Number.isFinite(version) ? Math.floor(version) : NaN;
  const [said, setSaid] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const refs = useMemo(() => mergeRefs(ref, box), [ref]);
  const first = useRef(true);
  useIsoLayoutEffect(() => {
    if (first.current) { first.current = false; return; }
    /* the app showed what the press asked for: the version given is that one (not one clamped to it by a new count) */
    const a = asked.current;
    if (a && count >= 2 && given === a.to) { asked.current = null; setSaid(position(cur, count)); return; }
    /* what was said last no longer stands once the version or the count has moved another way; an ask still open (the
       app may commit in steps within the press) waits for the end of the press */
    setSaid('');
  }, [cur, count, given]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* a press with nowhere to go reaches no one: stopped here, before listeners above (React's and the page's own) */
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const stop = (e: Event) => { if ((e.target as Element).closest?.('[aria-disabled="true"]')) { e.preventDefault(); e.stopPropagation(); } };
    el.addEventListener('click', stop);
    return () => el.removeEventListener('click', stop);
  }, [count < 2]);
  if (count < 2) return null;
  const step = (to: number, can: boolean) => (e: MouseEvent<HTMLButtonElement>) => {
    if (!can) { e.preventDefault(); e.stopPropagation(); return; }
    const ask = { to };
    asked.current = ask;
    (onVersionChange ?? onChange)!(to);
    window.setTimeout(() => { if (asked.current === ask) asked.current = null; });
  };
  const canPrev = !disabled && cur > 1, canNext = !disabled && cur < count;
  return (
    <div ref={refs} {...rest} className={cx('sg-variant-pager', className)}>
      <IconButton size="sm" className="sg-variant-pager__step" label={labels.previous ?? words.previous} icon={<ChevronLeftIcon />}
        aria-disabled={canPrev ? undefined : true} onClick={step(cur - 1, canPrev)} />
      <span className="sg-variant-pager__position">
        {/* the room of the widest position ("count / count"), whatever the font and spacing: the shown one sits over it */}
        <span aria-hidden="true" dir="ltr" className="sg-variant-pager__room">{`${count} / ${count}`}</span>
        <span aria-hidden="true" dir="ltr" className="sg-variant-pager__shown">{`${cur} / ${count}`}</span>
        <span className="sg-visually-hidden">{position(cur, count)}</span>
      </span>
      <IconButton size="sm" className="sg-variant-pager__step" label={labels.next ?? words.next} icon={<ChevronRightIcon />}
        aria-disabled={canNext ? undefined : true} onClick={step(cur + 1, canNext)} />
      <span role="status" className="sg-visually-hidden">{said}</span>
    </div>
  );
});
