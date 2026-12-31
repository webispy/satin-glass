/* What the sidebars' searches (the reference's filter, the gallery's search) and the reference's index share: how a
   name is matched, and what is said when nothing does. Apart from the reference's entries, whose data the gallery does
   not load with its first page. */
import { Code, Link } from '@satin-glass/react';
import { L } from './i18n';

/** A text as names are compared: in lower case, without spaces. '' for a search with nothing in it. */
export const searchKey = (text: string) => text.toLowerCase().replace(/\s+/g, '');
/** Whether a name contains the search `k` (a searchKey); every name does when it is empty. */
export const matches = (name: string, k: string) => searchKey(name).includes(k);

/* @satin-glass/a2ui has no entries in the reference (they are generated from @satin-glass/react): what a search may ask
   for by name is pointed to its README instead */
const A2UI = ['@satin-glass/a2ui', 'useA2ui', 'A2uiSurfaces', 'A2uiSurface', 'A2uiProvider', 'satinCatalogs', 'satinCatalogV1'];
export const A2UI_README = 'https://github.com/webispy/satin-glass/blob/main/packages/a2ui/README.md';
/** What a search (`k`, its searchKey) says when it finds nothing. It goes in a `role="status"` element that stays
    mounted, so that a screen reader hears it arrive. */
export function NoMatch({ k }: { k: string }) {
  if (!A2UI.some((n) => matches(n, k))) return <L en="Nothing matches." ko="맞는 항목이 없습니다." />;
  return <L en={<>No entry here. See the <Link href={A2UI_README}>README</Link> of <Code>@satin-glass/a2ui</Code>, a separate package.</>}
    ko={<>여기에는 항목이 없습니다. 별도 패키지인 <Code>@satin-glass/a2ui</Code>의 <Link href={A2UI_README}>README</Link>(영어)를 보세요.</>} />;
}
