import { Activity, createContext, useContext, useEffect, useId, useRef, useState, type ComponentType, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Accordion, Button, Code, CodeBlock, Menu, MenuItem, Text } from '@satin-glass/react';
import { AppWindow, BookOpenText, ChevronDown, FileCode2, ListTree, SquareTerminal } from 'lucide-react';
import { L, useT } from './i18n';
import { useSite } from './frame';
import { partsOf } from './address';
import { opensElsewhere } from './keys';

/** The onClick of an in-page link of a demo (a footnote, a tag's subject): the docs route by the hash, so it moves the
    focus to the target instead of following the link. A click that opens it elsewhere (a new tab) is the browser's. */
export const jump = (target: string) => (e: MouseEvent) => { if (opensElsewhere(e)) return; e.preventDefault(); const el = document.getElementById(target); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'center' }); };

/* the docs' own headings: a section's h2 (a library component's section, such as a ListSection in a demo, carries an
   sg- class and its heading is the demo's, not the page's) and a reference entry's h3 */
const DOC_HEADS = 'section:not([class*="sg-"]) > h2, .api > h3';

/** A docs page, with a contents list of its sections: a rail at the side on wide screens, a button in the floating
    top bar on narrower ones. In the gallery a hash with a section (#/buttons/icon-buttons) opens the page at that
    demo section; the reference links to its demos that way. `refs` are the exports the page demonstrates above its
    first section (as Section's refs). */
export function Page({ title, intro, refs, children }: { title: string; intro?: ReactNode; refs?: string[]; children: ReactNode }) {
  const body = useRef<HTMLDivElement>(null);
  return (
    <article className={['docs__page', 'docs__page--toc'].join(' ')}>
      <div className="docs__content">
        <header>
          <Text variant="display">{title}</Text>
          {intro && <Text variant="callout" tone="secondary" style={{ marginTop: 8 }}>{intro}</Text>}
          {refs && refs.length > 0 && <Refs names={refs} />}
        </header>
        <div ref={body}>{children}</div>
      </div>
      <Contents root={body} tab="page" />
    </article>
  );
}

/* the open tab's sections: what it holds, where the reader is (the last heading above the upper third of the view),
   and a jump to each. Headings are found in the rendered page, so a page lists nothing by hand. Wide screens list them
   in a rail beside the page; narrower ones get a button in the site's header, so the list is in reach wherever the
   page is scrolled, and the button names the section in view. */
function Contents({ root, tab }: { root: RefObject<HTMLDivElement | null>; tab: string }) {
  const t = useT();
  const [heads, setHeads] = useState<{ id: string; text: string; sub: boolean; href: string }[]>([]);
  const [at, setAt] = useState<string | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [btn, setBtn] = useState<HTMLButtonElement | null>(null);
  /* whether the rail shows (the stylesheet's container query: the main column at least 1240 px wide), read from the
     rail itself, which takes its size as it comes in and goes. Not from the main column: that grows and shrinks with
     whatever a demo does, and a demo's own observer changing its height in a frame (a composer's ledge) left the
     column's notification undelivered, which WebKit reports as a page error */
  const [rail, setRail] = useState(false);
  const toc = useRef<HTMLElement>(null);
  const listed = heads.length >= 2;
  useEffect(() => {
    const el = toc.current;
    /* fewer than two sections: no list, so nothing open either (it would open again with the sections) */
    if (!el) { setRail(false); setOpen(false); return; }
    /* hidden, the rail has no box (display: none); shown, it is 208 px wide */
    const ro = new ResizeObserver(([e]) => setRail(e.contentRect.width > 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, [listed]);
  /* the button goes in the site's header, unless the rail shows: as the rail comes in, a menu open on the button
     closes, and focus on either goes to the same place in the rail (the section in view) */
  useEffect(() => {
    const a = document.activeElement;
    const held = rail && !!a && (a.closest('.docs__contents-btn') || a.closest('.docs__contents-menu'));
    setOpen(false);
    setSlot(rail ? null : document.getElementById('docs-contents-head'));
    if (!held) return;
    const to = () => (document.querySelector<HTMLElement>('.docs__toc a[aria-current]') ?? document.querySelector<HTMLElement>('.docs__toc a'))?.focus();
    /* only while the focus is where it was, or nowhere: not over a move the reader makes in the meantime */
    const lost = () => { const n = document.activeElement; return !n || n === document.body || !!n.closest('.docs__contents-btn, .docs__contents-menu'); };
    let f = requestAnimationFrame(() => { f = requestAnimationFrame(() => { if (lost()) to(); }); });
    const late = setTimeout(() => { if (lost()) to(); }, 400);   /* after the menu has given focus back */
    const stop = () => { cancelAnimationFrame(f); clearTimeout(late); };
    addEventListener('pointerdown', stop, true);
    return () => { stop(); removeEventListener('pointerdown', stop, true); };
  }, [rail]);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => {
      const hs = [...el.querySelectorAll<HTMLElement>(DOC_HEADS)];
      hs.forEach((h, i) => { if (!h.id) h.id = `sec-${tab}-${i}`; });
      /* each link's address is one the document opens at that place: a gallery section's own (#/buttons/icon-buttons),
         else the page's (a reference entry's headings have none); opened in a new tab or copied, #sec-… opened the
         gallery's front page */
      const hrefOf = (h: HTMLElement) => {
        const sec = h.parentElement?.closest<HTMLElement>('section[id^="demo-"]');
        return sec && h.parentElement === sec ? `#/${partsOf(location.hash)?.[0] ?? ''}/${sec.id.slice(5)}` : location.hash || '#/';
      };
      setHeads(hs.map((h) => ({ id: h.id, text: (h.querySelector('code')?.textContent ?? h.textContent ?? '').trim(), sub: h.tagName === 'H3', href: hrefOf(h) })));
    };
    read();
    /* read again only when a heading comes, goes or changes its text: a virtual table or a streaming log on the page
       adds and removes nodes every frame, and reading each time rendered this list and its menu again in every frame
       of a scroll */
    /* a docs section or reference entry, which holds the docs' headings (a component's own section does not) */
    const BOX = 'section:not([class*="sg-"]), .api';
    /* a node added to or taken from `parent` that is, or holds, one of the docs' headings: one taken out is detached,
       so a heading itself is judged by the box it left */
    const touches = (n: Node, parent: Node) => n.nodeType === 1 && (((n as Element).matches('h2, h3') && parent.nodeType === 1 && (parent as Element).matches(BOX)) || (n as Element).querySelector(DOC_HEADS) !== null);
    const mo = new MutationObserver((records) => {
      for (const r of records) {
        /* inside one of the docs' headings (its text, or a node in it) */
        const at = r.target.nodeType === 1 ? r.target as Element : r.target.parentElement;
        if (at?.closest(DOC_HEADS)) return read();
        for (const list of [r.addedNodes, r.removedNodes]) for (let i = 0; i < list.length; i++) if (touches(list[i], r.target)) return read();
      }
    });
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    const onScroll = () => {
      const line = innerHeight / 3;
      let cur: string | null = null;
      for (const h of el.querySelectorAll<HTMLElement>(DOC_HEADS)) if (h.getBoundingClientRect().top < line) cur = h.id;
      setAt(cur);
    };
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    return () => { mo.disconnect(); removeEventListener('scroll', onScroll); };
  }, [root, tab]);
  if (heads.length < 2) return null;
  const go = (hid: string) => {
    const h = document.getElementById(hid);
    if (!h) return;
    /* motion as the reader set it: the docs' own reduce motion (?rm=1), or the system's */
    const still = h.closest('[data-sg-reduce-motion]')?.getAttribute('data-sg-reduce-motion') === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    h.scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
    /* focus goes with it, so the next Tab carries on from that section */
    if (!h.hasAttribute('tabindex')) h.tabIndex = -1;
    h.focus({ preventScroll: true });
  };
  const label = t({ en: 'On this page', ko: '이 페이지에서' });
  const current = heads.find((h) => h.id === at);
  return (
    <>
      <nav ref={toc} className="docs__toc" aria-label={label}>
        <p>{label}</p>
        <ul>
          {heads.map((h) => (
            <li key={h.id}><a href={h.href} aria-current={h.id === at ? 'location' : undefined} data-sub={h.sub || undefined}
              onClick={(e) => { if (opensElsewhere(e)) return; e.preventDefault(); go(h.id); }}>{h.text}</a></li>
          ))}
        </ul>
      </nav>
      {/* a plain button on the header's glass; its menu solid, as reduce transparency draws it: open over a page that
          shows glass of its own it would be one large blurred surface too many (design-language §3, at most six), and
          the sections stay legible over the text passing under it */}
      {slot && createPortal(
        <>
          <Button ref={setBtn} variant="plain" className="docs__contents-btn" startIcon={<ListTree />} endIcon={<ChevronDown />}
            aria-haspopup="menu" aria-expanded={open} aria-label={current ? `${label}: ${current.text}` : label} onClick={() => setOpen((v) => !v)}>
            <span className="docs__contents-cur">{current?.text ?? label}</span>
          </Button>
          <Menu open={open} onClose={() => setOpen(false)} anchor={btn} placement="bottom-start" aria-label={label} className="docs__contents-menu sg-reduce-transparency">
            {heads.map((h) => (
              <MenuItem key={h.id} aria-current={h.id === at ? 'location' : undefined} className={h.sub ? 'docs__contents-sub' : undefined} onSelect={() => go(h.id)}>{h.text}</MenuItem>
            ))}
          </Menu>
        </>, slot)}
    </>
  );
}

/* a section's title, for the usage cards in it to be named by */
const SectionTitle = createContext('');

/** A section of a page. In the gallery, `id` names it in links (#/buttons/icon-buttons; stable, never by position)
    and `refs` are the exports it demonstrates, each linked to its reference entry; scripts/docs-specs.mjs reads both,
    for the reference's links back to the demo. `headingId` gives the heading a stable id where sections come and go
    (the reference's index, filtered), so that the contents list never finds two headings with one id. */
export function Section({ title, intro, id, headingId, refs, children }: { title: string; intro?: ReactNode; id?: string; headingId?: string; refs?: string[]; children: ReactNode }) {
  return (
    <section className="section" id={id ? `demo-${id}` : undefined}>
      <Text variant="title-3" as="h2" id={headingId}>{title}</Text>
      {refs && refs.length > 0 && <Refs names={refs} />}
      {intro && <Text variant="subhead" tone="secondary" as="p">{intro}</Text>}
      <SectionTitle value={title}>{children}</SectionTitle>
    </section>
  );
}

/* the exports a demo section shows, each a link to its entry in the reference */
function Refs({ names }: { names: string[] }) {
  const t = useT(), site = useSite();
  return (
    <p className="section__refs">
      <BookOpenText aria-hidden="true" />
      <span>{t({ en: 'In the reference:', ko: '레퍼런스:' })}</span>
      {names.map((n) => <a key={n} href={site('reference', `#/${n}`)}><code>{n}</code></a>)}
    </p>
  );
}

export function Demo({ children, col, center, media, style, caption, ...rest }: { children: ReactNode; col?: boolean; center?: boolean; media?: boolean; style?: CSSProperties; caption?: ReactNode; [data: `data-${string}`]: string | undefined }) {
  return (
    <div className={['demo', col && 'demo--col', center && 'demo--center', media && 'demo--media'].filter(Boolean).join(' ')} style={style} {...rest}>
      {children}
      {caption && <p className="demo__caption">{caption}</p>}
    </div>
  );
}

/** The end of an example page: a link to its file on GitHub. The file is not shown on the page as an example module is
    (Usage): it is written for this site, in two languages and with hooks for its tests, so it does not run in an app as
    it stands. `file`: its path under apps/docs/src. */
export function PageSource({ file }: { file: string }) {
  const path = `apps/docs/src/${file}`;
  return (
    <div className="page-source">
      <p className="section__refs">
        <FileCode2 aria-hidden="true" />
        <span><L en="This page’s source on GitHub:" ko="이 페이지 소스(GitHub):" /></span>
        <a href={`https://github.com/webispy/satin-glass/blob/main/${path}`}><code>{path}</code></a>
      </p>
      <Text variant="footnote" tone="secondary" as="p"><L
        en={<>The file also holds code that only this site needs: <Code>t()</Code> and <Code>{'<L>'}</Code>, which give the English or the Korean text, and imports from the site’s other files. Replace or remove them when you copy from it.</>}
        ko={<>이 파일에는 영어와 한국어 문구를 골라 주는 <Code>t()</Code>와 <Code>{'<L>'}</Code>, 사이트 내부 파일의 import처럼 문서 사이트에만 필요한 코드도 들어 있습니다. 복사해 쓸 때는 이런 부분을 앱에 맞게 바꾸거나 지우세요.</>} /></Text>
    </div>
  );
}

/* what a code block holds, in words and an icon: a command for the terminal, or a file's kind */
const CODE_KINDS = {
  shell: { icon: SquareTerminal, en: 'Terminal', ko: '터미널' },
  tsx: { icon: FileCode2, en: 'TSX', ko: 'TSX' },
  css: { icon: FileCode2, en: 'CSS', ko: 'CSS' },
  html: { icon: FileCode2, en: 'HTML', ko: 'HTML' },
} as const;

/** A block of code to read and copy: the library's CodeBlock, its head naming what it holds (a terminal command or a
    file's kind). A snippet written as a template literal is trimmed of the blank first and last lines it brings; a
    file's source (`raw`, an example imported with ?raw) is shown and copied as it is. */
export function Snippet({ children, lang = 'tsx', raw }: { children: string; lang?: keyof typeof CODE_KINDS; raw?: boolean }) {
  const t = useT();
  const kind = CODE_KINDS[lang], Icon = kind.icon;
  return <CodeBlock code={raw ? children : children.replace(/^\n|\n\s*$/g, '')} label={t(kind)} icon={<Icon />} />;
}

/** A guide's table: its head, then a row per entry, the first cell the row's own heading. */
export function GuideTable({ label, head, rows, code = true }: { label: string; head: ReactNode[]; rows: [string, ...ReactNode[]][]; /** whether the first cells are code (names), as by default, or text */ code?: boolean }) {
  return (
    <div className="api__scroll" tabIndex={0} role="region" aria-label={label}>
      <table className="api__table guide__wrap">
        <thead><tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map(([name, ...cells]) => (
          <tr key={name}><th scope="row">{code ? <code>{name}</code> : name}</th>{cells.map((c, i) => <td key={i}>{c}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

/** An example's source, to copy, after a note on what it needs besides the library. */
export function ExampleCode({ code }: { code: string }) {
  return (
    <>
      {/* an example's icons come from a package of their own: said here, once, for every example that uses them */}
      {/from 'lucide-react'/.test(code) && <Text variant="footnote" tone="secondary"><L
        en={<>The icons come from <Code>lucide-react</Code>, which the library does not include. Install it with <Code>npm i lucide-react</Code>, or use icons of your own.</>}
        ko={<>아이콘은 <Code>lucide-react</Code>에서 가져옵니다. 이 패키지는 라이브러리에 포함되어 있지 않으므로 <Code>npm i lucide-react</Code>로 설치하거나 앱에서 쓰는 아이콘으로 바꾸세요.</>} /></Text>}
      <Snippet lang="tsx" raw>{code}</Snippet>
    </>
  );
}

/** How to use it: a small example module, run live and shown as the code it is (the same file, imported with ?raw),
    so the code on the page is the code that runs and can be copied whole. */
export function Usage({ title, example: Example, code, pause }: { title?: ReactNode; example: ComponentType; code: string; /** its effects stop while it is closed, for one that runs by itself (its state must do without them) */ pause?: boolean }) {
  const t = useT(), section = useContext(SectionTitle);
  /* named by its section unless given a title, so that no two cards of a page read the same; in English the name goes on
     in small letters ("Usage: app bar") */
  const named = section && t({ en: `Usage: ${section.charAt(0).toLowerCase()}${section.slice(1)}`, ko: `사용법: ${section}` });
  /* the live example mounts when first opened (and stays, so closing shows it folding away): a closed card costs
     nothing, and the page's own demos are the only instances a reader or a test meets until then */
  const [seen, setSeen] = useState(false);
  /* `pause`: once closed and folded away, the example's timers stop; its state stays for the next opening */
  const [open, setOpen] = useState(false), [away, setAway] = useState(false);
  useEffect(() => { if (open || !pause) return; const id = setTimeout(() => setAway(true), 1000); return () => clearTimeout(id); }, [open, pause]);
  return (
    <div className="usage">
      <Accordion onExpandedChange={(now) => { setOpen(now.length > 0); if (now.length) { setSeen(true); setAway(false); } }} items={[{
        value: 'usage', title: title ?? (named || t({ en: 'Usage: example and code', ko: '사용법: 예제와 코드' })),
        content: (
          <div className="usage__body">
            <figure className="usage__preview">
              <figcaption className="usage__preview-head"><AppWindow aria-hidden="true" /><span>{t({ en: 'Preview', ko: '미리보기' })}</span></figcaption>
              {/* an example's placeholder link (href="#") would open the gallery's overview: here it goes nowhere */}
              <div className="usage__live" onClick={(e) => { if ((e.target as Element).closest('a[href="#"]')) e.preventDefault(); }}>{seen && <Activity mode={pause && away ? 'hidden' : 'visible'}><Example /></Activity>}</div>
            </figure>
            <ExampleCode code={code} />
          </div>
        ),
      }]} />
    </div>
  );
}

/* Generated "photos": an SVG landscape per scene (no image files, scales to any box) */
const SCENES = [
  { sky: ['#5b8def', '#b7a6ff', '#ffd0b0'], sun: '#fff4d6', far: '#7c83e0', mid: '#4b4fb3', near: '#272a6e', sx: 0.72, sy: 0.3 },
  { sky: ['#ff8a5c', '#ffc07f', '#ffe3b3'], sun: '#fff8e0', far: '#e2785a', mid: '#b5443d', near: '#5c1d2e', sx: 0.3, sy: 0.42 },
  { sky: ['#3fbfa8', '#9fe6cf', '#e6fff2'], sun: '#ffffff', far: '#5cb49b', mid: '#1f8a6e', near: '#0b4a40', sx: 0.66, sy: 0.24 },
  { sky: ['#15173f', '#4d3a85', '#e9849d'], sun: '#ffd6e0', far: '#3a3d82', mid: '#25275c', near: '#0e0f28', sx: 0.5, sy: 0.6 },
  { sky: ['#8cc8ff', '#d9eeff', '#ffffff'], sun: '#ffffff', far: '#a3bfdc', mid: '#6d8fb6', near: '#3c5576', sx: 0.22, sy: 0.28 },
  { sky: ['#f2b93b', '#ffdb86', '#fff2c4'], sun: '#ffffff', far: '#d99a4e', mid: '#b0662a', near: '#55290f', sx: 0.78, sy: 0.36 },
];
export function Photo({ scene = 0, style, className, children }: { scene?: number; style?: CSSProperties; className?: string; children?: ReactNode }) {
  const t = useT();
  /* the gradients' ids are this drawing's own: the same scene drawn twice on a page would otherwise share them */
  const k = scene % SCENES.length, s = SCENES[k], id = `ph${k}-${useId().replace(/[^\w-]/g, '')}`;
  return (
    <div className={['photo', className].filter(Boolean).join(' ')} style={style}>
      <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" role="img" aria-label={t({ en: 'Landscape photo', ko: '풍경 사진' })} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <defs>
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.sky[0]} /><stop offset="0.6" stopColor={s.sky[1]} /><stop offset="1" stopColor={s.sky[2]} /></linearGradient>
          <radialGradient id={`${id}g`}><stop offset="0" stopColor={s.sun} stopOpacity="0.95" /><stop offset="0.35" stopColor={s.sun} stopOpacity="0.5" /><stop offset="1" stopColor={s.sun} stopOpacity="0" /></radialGradient>
          <linearGradient id={`${id}n`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={s.near} stopOpacity="0.85" /><stop offset="1" stopColor={s.near} /></linearGradient>
        </defs>
        <rect width="400" height="260" fill={`url(#${id}s)`} />
        <circle cx={400 * s.sx} cy={260 * s.sy} r="120" fill={`url(#${id}g)`} />
        <circle cx={400 * s.sx} cy={260 * s.sy} r="16" fill={s.sun} />
        <path d="M0 170 L60 128 L105 150 L170 96 L232 140 L290 112 L350 146 L400 124 L400 260 L0 260Z" fill={s.far} opacity="0.75" />
        <path d="M0 196 L48 170 L118 186 L182 150 L246 184 L318 160 L400 182 L400 260 L0 260Z" fill={s.mid} />
        <path d="M0 226 C70 206 130 214 200 222 C270 230 330 210 400 214 L400 260 L0 260Z" fill={`url(#${id}n)`} />
      </svg>
      {children}
    </div>
  );
}
/** The same landscape as an image address, for components that take an `src` (CardMedia, MediaViewer) */
export function photoSrc(scene = 0) {
  const s = SCENES[scene % SCENES.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260" width="1200" height="780" preserveAspectRatio="xMidYMid slice"><defs>`
    + `<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.sky[0]}"/><stop offset="0.6" stop-color="${s.sky[1]}"/><stop offset="1" stop-color="${s.sky[2]}"/></linearGradient>`
    + `<radialGradient id="g"><stop offset="0" stop-color="${s.sun}" stop-opacity="0.95"/><stop offset="0.35" stop-color="${s.sun}" stop-opacity="0.5"/><stop offset="1" stop-color="${s.sun}" stop-opacity="0"/></radialGradient>`
    + `<linearGradient id="n" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s.near}" stop-opacity="0.85"/><stop offset="1" stop-color="${s.near}"/></linearGradient></defs>`
    + `<rect width="400" height="260" fill="url(#s)"/><circle cx="${400 * s.sx}" cy="${260 * s.sy}" r="120" fill="url(#g)"/><circle cx="${400 * s.sx}" cy="${260 * s.sy}" r="16" fill="${s.sun}"/>`
    + `<path d="M0 170 L60 128 L105 150 L170 96 L232 140 L290 112 L350 146 L400 124 L400 260 L0 260Z" fill="${s.far}" opacity="0.75"/>`
    + `<path d="M0 196 L48 170 L118 186 L182 150 L246 184 L318 160 L400 182 L400 260 L0 260Z" fill="${s.mid}"/>`
    + `<path d="M0 226 C70 206 130 214 200 222 C270 230 330 210 400 214 L400 260 L0 260Z" fill="url(#n)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
export const sceneTint = (scene: number) => ['#6f7be0', '#e07a55', '#3fb39a', '#5b3f8f', '#86aee0', '#e0a53a'][scene % 6];

/** Full screen for an example, as an app's screen: the element fills the visible part of the window. Its box follows
    the visual viewport, so a phone's keyboard pushes its bottom up instead of covering it (iOS lays the keyboard over
    the page without resizing it) and a pinch zoom keeps it in view; the element gets `data-keyboard` while a keyboard
    is up, as the home indicator's inset is not kept above one. The page behind is inert and does not
    scroll, and gets its scroll position back afterwards. The element's stylesheet places it from the CSS variables
    `--{prefix}-vh`, `-vw`, `-vt` and `-vl` (the visual viewport's height, width, top and left) while in full screen. */
export function useFullScreen(ref: RefObject<HTMLElement | null>, prefix: string): [boolean, () => void] {
  const [full, setFull] = useState(false);
  /* where the page was, read on the press: once the element leaves the page's flow, the page can be too short to stay
     scrolled there */
  const backTo = useRef(0);
  const toggleFull = () => { if (!full) backTo.current = window.scrollY; setFull(!full); };
  useEffect(() => {
    const el = ref.current, vv = window.visualViewport, html = document.documentElement;
    if (!full || !el) return;
    const fit = () => {
      if (!vv) return;
      el.style.setProperty(`--${prefix}-vh`, `${vv.height}px`);
      el.style.setProperty(`--${prefix}-vw`, `${vv.width}px`);
      el.style.setProperty(`--${prefix}-vt`, `${vv.offsetTop}px`);
      el.style.setProperty(`--${prefix}-vl`, `${vv.offsetLeft}px`);
      /* zoomed in, the visual viewport is the window over the scale; a keyboard is what takes more than that */
      el.toggleAttribute('data-keyboard', window.innerHeight - vv.height * vv.scale > 80);
    };
    fit();
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    const was = html.style.overflow, y = backTo.current;
    html.style.overflow = 'hidden';
    /* everything around the element, up to the body, out of reach of Tab and screen readers; the status regions
       keep speaking, and overlays (portals) open above it. The mark goes on the children of what is around (on the
       thing itself only when it has none), so it never meets an inert its owner sets and clears, such as the docs'
       navigation drawer's as the window crosses its breakpoint */
    const made: HTMLElement[] = [];
    const skip = '.sg-portal, [aria-live], [role="status"], [role="alert"], script, style, template';
    for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) {
      for (const sib of Array.from(n.parentElement?.children ?? []) as HTMLElement[]) {
        if (sib === n || sib.matches(skip)) continue;
        const kids = Array.from(sib.children) as HTMLElement[];
        for (const x of kids.length ? kids : [sib]) {
          if (x.inert || x.matches(skip)) continue;
          x.inert = true;
          made.push(x);
        }
      }
    }
    return () => {
      vv?.removeEventListener('resize', fit);
      vv?.removeEventListener('scroll', fit);
      for (const sib of made) sib.inert = false;
      html.style.overflow = was;
      window.scrollTo(window.scrollX, y);
      for (const k of [`--${prefix}-vh`, `--${prefix}-vw`, `--${prefix}-vt`, `--${prefix}-vl`]) el.style.removeProperty(k);
      el.removeAttribute('data-keyboard');
    };
  }, [full, prefix]);
  return [full, toggleFull];
}
