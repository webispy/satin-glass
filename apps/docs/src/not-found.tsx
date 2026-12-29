/* What the gallery and the reference show for an address that names none of their pages (a mistyped or an old link). */
import { useLayoutEffect, useRef } from 'react';
import { Button, Text } from '@satin-glass/react';
import { L } from './i18n';
import type { Doc } from './site';

/* the name as it was written, decoded where it can be */
const written = (hash: string) => { const h = hash.replace(/^#\/?/, ''); try { return decodeURIComponent(h); } catch { return h; } };

/** An alert, as the page that failed to load is (boundary.tsx): the reader who followed a link here hears why the page
    is not the one they asked for. */
export function NotFound({ doc, hash }: { doc: Exclude<Doc, 'home'>; hash: string }) {
  /* its link goes away with it: the focus goes to the page the link opens, unless that page takes it itself (the
     reference's index, to its title) */
  const own = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = own.current;
    return () => {
      if (!el?.contains(document.activeElement)) return;
      requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body) document.getElementById('content')?.focus({ preventScroll: true }); });
    };
  }, []);
  const name = <code className="docs__asked">{written(hash)}</code>;
  return (
    <div ref={own} className="docs__page docs__page--none" role="alert">
      <header>
        <Text variant="display"><L en={doc === 'gallery' ? 'Page not found' : 'Entry not found'} ko={doc === 'gallery' ? '페이지를 찾을 수 없습니다' : '항목을 찾을 수 없습니다'} /></Text>
        <Text variant="callout" tone="secondary" as="p" style={{ marginTop: 8 }}>{doc === 'gallery'
          ? <L en={<>The gallery has no page at {name}. The address may be mistyped, or the page may have moved.</>} ko={<>갤러리에 {name} 페이지가 없습니다. 주소에 오타가 있거나 페이지가 이동했을 수 있습니다.</>} />
          : <L en={<>The reference has no entry at {name}. Names are case-sensitive, and an entry may have been renamed or removed.</>} ko={<>레퍼런스에 {name} 항목이 없습니다. 이름은 대소문자를 구분하며, 이름이 바뀌었거나 삭제되었을 수 있습니다.</>} />}</Text>
      </header>
      <Button href="#/" variant="tinted">{doc === 'gallery' ? <L en="See all pages" ko="전체 페이지 보기" /> : <L en="See all entries" ko="전체 항목 보기" />}</Button>
    </div>
  );
}
