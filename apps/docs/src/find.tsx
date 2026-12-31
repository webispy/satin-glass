/* The gallery's search by name: where each component is shown working, and the pages by their names. */
import type { MouseEvent } from 'react';
import { Link, SidebarItem, SidebarSection } from '@satin-glass/react';
import places from './generated/places.json';
import { GROUPS, ROUTES } from './routes';
import { useSite } from './frame';
import { L, useT, type Pair } from './i18n';
import { NoMatch, matches, searchKey } from './search';

/* each component and its main demo, the first of those its reference entry links to ("See it working"): [page, section
   or null], or null for one the gallery names in no section. Written by scripts/docs-specs.mjs beside the specs, from
   the same reading of the pages, so the two cannot disagree */
const PLACES = Object.entries(places as unknown as Record<string, [string, string | null] | null>)
  .sort(([a], [b]) => (searchKey(a) < searchKey(b) ? -1 : 1));   /* A to Z whatever the case: Timeline before TimePicker */
const LABEL = Object.fromEntries(ROUTES.map((r) => [r.id, r.label]));

const matching = (k: string, t: (p: Pair) => string) => ({
  /* A to Z, those shown working before those with only an entry in the reference (the icons, mostly) */
  components: [...PLACES.filter(([name, at]) => at && matches(name, k)), ...PLACES.filter(([name, at]) => !at && matches(name, k))],
  pages: ROUTES.filter((r) => matches(t(r.label), k)),
});

/** What takes the place of the sidebar's pages while the search `k` (a searchKey, not empty) has text: the components,
    A to Z, each with the page that shows it, then the pages. `choose` hears a row pressed, with its address. */
export function Matches({ k, current, choose }: { k: string; current: string | undefined; choose: (e: MouseEvent<HTMLElement>, to: string) => void }) {
  const t = useT(), site = useSite();
  const { components, pages } = matching(k, t);
  return (
    <>
      {components.length > 0 && (
        <SidebarSection header={t(GROUPS.components)}>
          {components.map(([name, at]) => {
            /* with no demo to go to, its entry in the reference, and the row says so */
            const to = at ? `#/${at[0]}${at[1] ? `/${at[1]}` : ''}` : site('reference', `#/${name}`);
            return <SidebarItem key={name} href={to} onClick={(e: MouseEvent<HTMLElement>) => choose(e, to)}
              subtitle={at ? t(LABEL[at[0]]) : t({ en: 'No demo · Reference', ko: '데모 없음 · 레퍼런스' })}><code className="ref__name">{name}</code></SidebarItem>;
          })}
        </SidebarSection>
      )}
      {pages.length > 0 && (
        <SidebarSection header={t({ en: 'Pages', ko: '페이지' })}>
          {pages.map((p) => <SidebarItem key={p.id} href={`#/${p.id}`} icon={<p.icon />} selected={p.id === current} onClick={(e: MouseEvent<HTMLElement>) => choose(e, `#/${p.id}`)}>{t(p.label)}</SidebarItem>)}
        </SidebarSection>
      )}
    </>
  );
}

/** What the search says when nothing matches. It goes in a `role="status"` element that stays mounted (NoMatch). */
export function MatchStatus({ k }: { k: string }) {
  const t = useT(), site = useSite();
  const { components, pages } = matching(k, t);
  if (components.length || pages.length) return null;
  return (
    <p className="ref__none"><NoMatch k={k} />{' '}<L
      en={<>Types, hooks and functions are in the <Link href={site('reference', '#/')}>reference</Link>.</>}
      ko={<>타입, 훅, 함수는 <Link href={site('reference', '#/')}>레퍼런스</Link>에서 찾을 수 있습니다.</>} /></p>
  );
}
