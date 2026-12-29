/* The introduction (the site's root): what Satin Glass is, the two ways in — the gallery, to see each component
   working, and the reference, to look up its options and spec — then how to install it and the six principles.
   Before anything renders, an old link (from when the docs were one app here, #/page) goes on to where the same
   thing is now, keeping its query (?lang=ko&mode=dark). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@satin-glass/react/styles.css';
import '../docs.css';
import { Button, Card, CardBody, Glass, Link, SegmentedControl, Slider, Switch, Text } from '@satin-glass/react';
import { ArrowRight, BookOpenText, PanelsTopLeft } from 'lucide-react';
import { LangProvider, L, useT } from '../i18n';
import { SiteHeader, Themed, useSite } from '../frame';
import { Photo, Snippet } from '../shared';
import { PRINCIPLES } from '../principles';
import { LEGACY_API, LEGACY_GALLERY, LEGACY_GUIDES } from '../legacy';
import { href } from '../site';

/* an old link's hash → where it goes now (null: it stays here) */
function moved(hash: string): string | null {
  /* #/buttons, and #buttons as the old router also took it */
  if (!hash.startsWith('#') || hash.length < 2) return null;
  const [page = '', sub = '', ...rest] = hash.replace(/^#\/?/, '').split('/');
  const q = location.search;
  if (page === '' || page === 'overview') return null;
  if (page === 'spec') return href('reference', sub ? `#/${sub}` : '#/', q);
  if (LEGACY_GUIDES.includes(page)) return href('reference', `#/guide/${page}`, q);
  if (sub === 'api' && Object.prototype.hasOwnProperty.call(LEGACY_API, page)) return href('reference', `#/page/${page}`, q);
  if (LEGACY_GALLERY.includes(page)) return href('gallery', `#/${[page, sub, ...rest].filter(Boolean).join('/')}`, q);
  return null;
}

function Home() {
  const t = useT(), site = useSite();
  return (
    <div className="home">
      <SiteHeader doc="home" />

      <main id="content" tabIndex={-1} className="home__main">
        <section className="home__hero" aria-labelledby="home-title">
          <Text variant="display" as="h1" id="home-title" className="home__title">Satin Glass</Text>
          <Text variant="title-3" as="p" tone="secondary" className="home__lede"><L
            en="A React UI library built on satin glass, which scatters light softly. Every small movement stays with your fingertip, with the same smoothness for everyone."
            ko="빛을 부드럽게 흩뜨리는 새틴 유리 위에 만든 React UI 라이브러리. 작은 움직임 하나까지 손끝에 붙도록, 그리고 누구에게나 같은 매끄러움으로." /></Text>
          <p className="home__meta">React · TypeScript · {__SG_VERSION__} · Apache-2.0</p>
        </section>

        <section className="home__ways" aria-label={t({ en: 'Two ways in', ko: '갤러리와 레퍼런스' })}>
          <article className="home__way" aria-labelledby="way-gallery">
            {/* the gallery's picture is the thing itself: live controls on glass over a photo, to touch before going in */}
            <Photo scene={0} className="home__shot">
              <Glass className="home__try">
                <SegmentedControl size="sm" aria-label={t({ en: 'View', ko: '보기' })} defaultValue="day" options={[{ value: 'day', label: t({ en: 'Day', ko: '일' }) }, { value: 'week', label: t({ en: 'Week', ko: '주' }) }, { value: 'month', label: t({ en: 'Month', ko: '월' }) }]} />
                <div className="home__try-row"><span>{t({ en: 'Sheen', ko: '광택' })}</span><Switch defaultChecked aria-label={t({ en: 'Sheen', ko: '광택' })} /></div>
                <Slider defaultValue={62} aria-label={t({ en: 'Light', ko: '빛' })} />
              </Glass>
            </Photo>
            <div className="home__way-text">
              <Text variant="title-2" as="h2" id="way-gallery"><PanelsTopLeft aria-hidden="true" /> {t({ en: 'Gallery', ko: '갤러리' })}</Text>
              <Text tone="secondary"><L en="Every component working: try it in light and dark, with high contrast, reduced motion or reduced transparency, and copy the code that made it." ko="모든 컴포넌트가 실제로 동작합니다. 라이트와 다크, 고대비, 동작 줄이기, 투명도 줄이기를 바꿔 가며 직접 만져 보고, 그 화면을 만든 코드를 복사하세요." /></Text>
              <Button href={site('gallery')} variant="filled" endIcon={<ArrowRight />}>{t({ en: 'Open the gallery', ko: '갤러리 열기' })}</Button>
            </div>
          </article>

          <article className="home__way" aria-labelledby="way-reference">
            {/* the reference's picture: an entry as it reads there (Button's options and drawn values, as generated) */}
            <div className="home__shot home__shot--ref" aria-hidden="true">
              <div className="home__sheet">
                <p className="home__sheet-name"><code>Button</code><span>@satin-glass/react/controls</span></p>
                <dl>
                  <dt><code>variant</code></dt><dd><code>'tinted'</code></dd>
                  <dt><code>size</code></dt><dd><code>'md'</code></dd>
                  <dt><code>tone</code></dt><dd><code>'accent'</code></dd>
                </dl>
                <p className="home__sheet-tags"><code>radius-md 12px</code><code>spring snappy</code></p>
              </div>
            </div>
            <div className="home__way-text">
              <Text variant="title-2" as="h2" id="way-reference"><BookOpenText aria-hidden="true" /> {t({ en: 'Reference', ko: '레퍼런스' })}</Text>
              <Text tone="secondary"><L en="Every component, type, hook and function, A–Z, plus the guides. Each component lists its options and spec: parts and tokens, states, motion, roles and keys; each type, its fields or definition; each hook and function, its signature." ko="모든 컴포넌트, 타입, 훅, 함수를 A–Z로. 컴포넌트는 옵션과 명세(부위와 토큰, 상태, 모션, 역할과 키)를, 타입은 필드나 정의를, 훅과 함수는 시그니처를 보여 주고, 가이드도 함께 담았습니다." /></Text>
              <Button href={site('reference')} variant="tinted" endIcon={<ArrowRight />}>{t({ en: 'Open the reference', ko: '레퍼런스 열기' })}</Button>
            </div>
          </article>
        </section>

        <section className="home__band" aria-labelledby="home-install">
          <Text variant="title-2" as="h2" id="home-install">{t({ en: 'Install', ko: '설치' })}</Text>
          <div className="home__install">
            <Snippet lang="shell">npm i @satin-glass/react</Snippet>
            <Snippet lang="tsx">{`
import '@satin-glass/react/styles.css';
import { ThemeProvider, createTheme, Button } from '@satin-glass/react';

<ThemeProvider theme={createTheme({ mode: 'system' })}>
  <Button>Save</Button>
</ThemeProvider>`}</Snippet>
          </div>
          <Text tone="secondary"><L en={<><Link href={site('reference', '#/guide/start')}>Getting started</Link> covers setting up a theme and loading one category at a time; <Link href={site('reference', '#/guide/integration')}>Integration</Link> covers server rendering.</>}
            ko={<>테마를 설정하고 카테고리별로 불러오는 방법은 <Link href={site('reference', '#/guide/start')}>시작하기</Link>에, 서버 렌더링은 <Link href={site('reference', '#/guide/integration')}>연동</Link>에 있습니다.</>} /></Text>
        </section>

        <section className="home__band" aria-labelledby="home-principles">
          <Text variant="title-2" as="h2" id="home-principles">{t({ en: 'Principles', ko: '원칙' })}</Text>
          <Text tone="secondary"><L en="Every decision in the library should be explainable by these six. When two conflict, the earlier one wins, but the last is a minimum that always holds."
            ko="라이브러리의 모든 결정은 이 여섯 가지로 설명할 수 있어야 합니다. 둘이 부딪히면 앞의 원칙을 따르되, 마지막 원칙은 언제나 지키는 최소 기준입니다." /></Text>
          <ol className="home__principles">
            {PRINCIPLES.map((p) => (
              <li key={p.title.en}><Card variant="outlined"><CardBody>
                <Text variant="headline" as="h3">{t(p.title)}</Text>
                <Text variant="subhead" tone="secondary" style={{ marginTop: 4 }}>{t(p.body)}</Text>
              </CardBody></Card></li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="home__foot">
        <a href="https://github.com/webispy/satin-glass">GitHub</a>
        <a href="https://www.npmjs.com/package/@satin-glass/react">npm</a>
        <a href="https://github.com/webispy/satin-glass/blob/main/CHANGELOG.md">{t({ en: 'Changelog', ko: '변경 내역' })}</a>
        {/* written by the build (vite.config.ts): a dev server has no such file */}
        <a href="./third-party-licences.txt">{t({ en: 'Third-party licences', ko: '서드파티 라이선스' })}</a>
        <span>{t({ en: 'Font: Pretendard. Icons: Lucide.', ko: '글꼴: Pretendard. 아이콘: Lucide.' })}</span>
      </footer>
    </div>
  );
}

const to = moved(location.hash);
if (to) location.replace(to);
else {
  /* an old link followed from this page itself (only the hash changes) */
  addEventListener('hashchange', () => { const next = moved(location.hash); if (next) location.replace(next); });
  if (['#/', '#/overview', '#overview'].includes(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
  createRoot(document.getElementById('root')!).render(<StrictMode><LangProvider><Themed><Home /></Themed></LangProvider></StrictMode>);
}
