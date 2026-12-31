// Text spacing (WCAG 1.4.12): with the line height at 1.5, letters 0.12 em and words 0.16 em further apart and 2 em
// after a paragraph, as a reader's own style sheet may set them, no text on any gallery page is cut or runs out of the
// box it is drawn in, at 1280 and 390 px. (Text alone made larger is another matter: the library's sizes are in px and
// follow the browser's zoom, which spec/edge.spec.mjs checks at 320 px.)
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/text-spacing.spec.mjs; or by hand against a served docs build:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/text-spacing -g 'charts, 390 px'
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Each piece of text in a demo is measured (its glyphs' boxes) before and after the spacing is applied to the same
// page, and each field's value and placeholder (which a page can only measure in a copy drawn with the field's own
// type). What was already so before counts only when the spacing makes it worse: by more than 2 px, or in another way.
// Five things fail:
//   cut          more than 2 px past the edge of an ancestor that clips (overflow hidden or clip) with no ellipsis to say so
//   spilt        more than 2 px past the box it is drawn in, the nearest ancestor with a fill, an edge or a fixed place in
//                a grid (a gutter's cell)
//   unreachable  ended by an ellipsis, with no way to read the rest: neither a title with the whole text, nor a tooltip
//                that comes when that very text is pointed at, nor a button of its own that, once pressed, shows it
//                whole. The browser puts the ellipsis in as soon as the text is wider than the inside of its box, by a
//                hair too, and takes whole letters away for it (0.03 px over made "36,900" into "36,9…"), so here there is
//                no allowance but the rounding of a layout unit
//   gone         shown before, and not at all after: in a box that clips and has shrunk to nothing, or with no size left
//   field        a placeholder, or the value of a field that cannot be moved through (disabled), longer than its box, or
//                either taller than it. A longer value in a field that can be is reached with the caret, as any is
// One engine is enough: this is arithmetic of sizes.
import { test, check, pw } from '../fixtures.mjs';
import { ALL_PAGES, PAGES } from '../pages.mjs';

const SPACING = '*, *::before, *::after { line-height: 1.5 !important; letter-spacing: .12em !important; word-spacing: .16em !important } p { margin-bottom: 2em !important }';
/* findings with an issue of their own (#858), passed over until it is closed: remove the entry with the fix (one that
   matches nothing on its page is printed). By page and window width, each is one text, whole, in one element of one demo
   of the Korean page: how far past it goes, in px, on macOS and in CI's Linux image, whose letters are of other widths
   (null: not there on that one), how many times (1), and the kind (unreachable). It may go SLACK over the larger of the
   two. Any other text, in the next row of the same list too, fails. SPACING_LIST=1 prints what each page has, as the entries hold it.
   What they are: a one-line title, label or cell that ends in an ellipsis with no title, tooltip or button that gives the
   rest; the numbers of a table's meter column, a last digit or two of them gone. The lab's are texts made too long on purpose,
   cut before the spacing and more so by it, and stay: among them a row's trailing text, which keeps its width and so
   runs past the list's side on a phone (`cut`) */
const SLACK = 2, LONG = '아주 긴 이름을 가진 장소 — Very long place name that keeps going past any sensible width';
const KNOWN = [
  ['navigation', 1280, [
    ['sidebar-attached', 'span.sg-sidebar__label', '결제 시스템을 새 대행사로 이전', 16.6, 18.2],
  ]],
  ['conversation', 1280, [
    ['task-list-wrap', 'span.sg-tasklist__name', '에이전트 라우팅에 관한 최근 조사 논문 세 편을 찾아 각각 일을 어떻게 나누는지 요약하기', 372.5, 379.1],
    ['task-list-wrap', 'span.sg-tasklist__name', 'reports/2026-q4/costs.xlsx의 비용을 지난 분기와 비교하기', 210.7, 219],
  ]],
  ['display', 1280, [
    ['breadcrumbs', 'span.sg-crumb__label', '가을 산책 코스 최종본', 25.3, 23.3],
  ]],
  ['table', 1280, [
    ['table-meter', 'bdi.sg-table__meter-val', '52,400', 1.3, 2.1, 2], ['table-meter', 'bdi.sg-table__meter-val', '41,200', 1.3, 2.1],
    ['table-meter', 'bdi.sg-table__meter-val', '36,900', 0.03, 0.1], ['table-meter', 'bdi.sg-table__meter-val', '71,500', 1.2, 3.1],
    ['table-meter', 'bdi.sg-table__meter-val', '98,700', 0.6, 2.1],
    ...'17:56 17:48 17:40 17:35 17:29 17:24 17:12 17:08 17:02 16:56 16:47 16:40 16:31 16:24 16:20 16:10 16:02 15:56 15:48'.split(' ').map((at) => ['table-virtual', 'td.', `11/18 ${at}`, 5.4, 3.7]),
  ]],
  ['charts', 1280, [
    ['transition-graph', 'span.sg-transitiongraph__label', '고객 지원', 8.4, 8.6],
    ['transition-graph', 'span.sg-transitiongraph__desc', '팀 대신 검색', 11.7, 11.9],
  ]],
  ['workspace', 1280, [
    ['workspace', 'span.sg-toolcall__summary', 'src/recipes/model.ts', 63.0, 56.0],
  ]],
  ['lab', 1280, [
    ['long-buttons', 'span.', LONG, 615.2, 639.8], ['long-buttons', 'span.', '아주 긴 이름을 가진', 21.4, 23],
    ['long-tabs', 'span.sg-tabbar__label', LONG, 500.2, 538.9, 2], ['long-seg', 'span.sg-segmented__label', LONG, 565.0, 591.9, 2],
    ['long-list', 'span.sg-list-item__title', LONG, 810.6, 829.1, 2], ['long-list', 'span.sg-list-item__subtitle', LONG, 656.3, 660.4],
    ['long-choice', 'span.sg-list-item__title', `A · ${LONG}`, 651.7, 665.9], ['long-choice', 'span.sg-list-item__subtitle', LONG, 462.0, 462.4],
    ['long-choice', 'span.sg-list-item__title', `B · ${LONG}`, 650.5, 666.5], ['long-choice', 'span.sg-list-item__title', `C · ${LONG}`, 627.4, 643.1],
    ['long-chips', 'span.sg-chip__label', LONG, 391.2, 412.9], ['long-tags', 'span.sg-tag__label', 'run 20261125-052849-1ff2 · #3', 137.3, 147.5],
    ['long-tags', 'span.sg-tag__label', LONG, 559.6, 582.0, 2], ['many-seg-full', 'span.sg-segmented__label', '분류되지 않은 나머지 항목 전부', 40.3, 37.5],
    ['many-seg-360', 'span.sg-segmented__label', '분류되지 않은 나머지 항목 전부', 40.3, 37.5],
    ['many-seg-disabled', 'span.sg-segmented__label', '분류되지 않은 나머지 항목 전부', 40.3, 37.5],
    ['many-seg-refused', 'span.sg-segmented__label', '분류되지 않은 나머지 항목 전부', 40.3, 37.5],
    ['many-tabs-360-action', 'span.sg-tabbar__label', '저장한 장소 목록', 27.2, 31.4],
    ['many-tabs-360-action', 'span.sg-tabbar__label', '내 정보와 계정 관리', 43.7, 48.8], ['many-tabs-360', 'span.sg-tabbar__label', '저장한 장소 목록', 27.2, 31.4],
    ['many-tabs-360', 'span.sg-tabbar__label', '내 정보와 계정 관리', 43.7, 48.8], ['many-tabs-300-action', 'span.sg-tabbar__label', '저장한 장소 목록', 27.2, 31.4],
    ['mixed-scripts', 'td.', 'https://example.com/orders/2048?from=email&lang=ar', 175.1, 182.3],
    ['mixed-scripts', 'td.', 'https://example.com/orders/2049', 5.9, 9.4],
  ]],
  ['selection', 390, [
    ['demo-select', 'span.sg-list-item__title', '지도 다운로드', 10.1, 6.7],
  ]],
  ['navigation', 390, [
    ['status-bar', 'span.sg-statusbar__text', '에이전트 3개 실행 중', 49.4, 47.3],
  ]],
  ['conversation', 390, [
    ['sources', 'span.sg-sources__site', 'en.wikipedia.org', 19.4, 20.4], ['tool-call-record', 'span.sg-toolcall__label', '폴더 목록 보기', 0.1, 0.03],
    ['tool-call-record', 'span.sg-toolcall__name-text', 'list_files', 46.9, 32.3],
    ['tool-call-record', 'span.sg-toolcall__summary', 'logs/build.log', 97.1, 87.0],
    ['tool-call-record', 'span.sg-toolcall__summary', 'useOverlayLifecycle', 154.1, 155.3],
    ['tool-call-record', 'span.sg-toolcall__summary', 'pnpm test', 48.0, 34.2], ['task-list', 'span.sg-toolcall__summary', 'README.md', 41.7, 30.5, 2],
    /* no width at all on macOS, before the spacing too */
    ['tool-call-record', 'span.sg-toolcall__summary', 'src/components', null, 0, 1, 'gone'],
    ['task-list', 'span.sg-toolcall__summary', 'package.json', 51.4, 42.5],
    ['task-list-wrap', 'span.sg-tasklist__name', '에이전트 라우팅에 관한 최근 조사 논문 세 편을 찾아 각각 일을 어떻게 나누는지 요약하기', 430.5, 437.1],
    ['task-list-wrap', 'span.sg-tasklist__name', 'reports/2026-q4/costs.xlsx의 비용을 지난 분기와 비교하기', 268.7, 277],
  ]],
  ['display', 390, [
    ['breadcrumbs', 'span.sg-crumb__label', '가을 산책 코스 최종본', 29.1, 26.9, 2], ['split-view', 'h3.sg-appbar__title', '텃밭 어시스턴트', 1.1, 2.0],
  ]],
  ['table', 390, [
    ['table-basic', 'th.', '유리 밀폐 용기 세트', 20.3, 18.2], ['table-select', 'th.', '코튼 반팔 티셔츠', 19.1, 17.6], ['table-select', 'th.', '울 니트 카디건', 5.4, 3.9],
    ['table-select', 'th.', '데님 와이드 팬츠', 19.1, 17.6], ['table-select', 'th.', '중목 양말 3켤레', 15.8, 14.6],
    ['table-select', 'th.', '세라믹 머그 2개', 15.8, 13.6], ['table-select', 'th.', '유리 밀폐 용기 세트', 40.3, 38.2],
    ['table-details', 'th.', '유리 밀폐 용기 세트', 20.3, 18.2], ['table-row-groups', 'th.', '유리 밀폐 용기 세트', 20.3, 18.2],
    ['table-cells', 'th.', '유리 밀폐 용기 세트', 20.3, 18.2], ['table-meter', 'bdi.sg-table__meter-val', '52,400', 1.3, 2.1, 2],
    ['table-meter', 'bdi.sg-table__meter-val', '41,200', 1.3, 2.1], ['table-meter', 'bdi.sg-table__meter-val', '36,900', 0.03, 0.1],
    ['table-meter', 'bdi.sg-table__meter-val', '71,500', 1.2, 3.1], ['table-meter', 'bdi.sg-table__meter-val', '98,700', 0.6, 2.1],
    ...'17:56 17:48 17:40 17:35 17:29 17:24 17:12 17:08 17:02 16:56 16:47 16:40 16:31 16:24 16:20 16:10 16:02 15:56 15:48'.split(' ').map((at) => ['table-virtual', 'td.', `11/18 ${at}`, 7.0, 5.2]),
    ...'17:56 17:48 17:40 17:35 17:29 17:24 17:12 17:08 17:02 16:56 16:47 16:40 16:31 16:24 16:20 16:10 16:02 15:56 15:48 15:45'.split(' ').map((at) => ['table-server', 'td.', `11/18 ${at}`, null, 5.2]),
  ]],
  ['charts', 390, [
    ['transition-graph', 'span.sg-transitiongraph__label', '고객 지원', 7.0, 7.5],
    ['transition-graph', 'span.sg-transitiongraph__desc', '팀 대신 검색', 9.8, 12.0],
  ]],
  ['dashboard', 390, [
    ...'17:56 17:48 17:40 17:35 17:29 17:24'.split(' ').map((at) => ['dashboard', 'td.', `11/18 ${at}`, 14.9, 13.2]),
  ]],
  ['evaluation', 390, [
    ['evaluation', 'button.dash__link', 'Nimbus 2 Flash', 3.0, 4.3], ['evaluation', 'button.dash__link', 'Nimbus 2 Ultra', null, 0.3],
  ]],
  ['workspace', 390, [
    ['workspace', 'h2.sg-appbar__title', '미터법과 미국식 단위', 10.1, 12.9], ['workspace', 'span.sg-toolcall__summary', 'src/recipes/model.ts', 45.0, 38.0],
  ]],
  ['lab', 390, [
    ['long-buttons', 'span.', LONG, 615.2, 639.8], ['long-buttons', 'span.', '아주 긴 이름을 가진', 79.4, 81],
    ['long-tabs', 'span.sg-tabbar__label', LONG, 513.4, 552.1, 2], ['long-seg', 'span.sg-segmented__label', LONG, 565.0, 591.9, 2],
    ['long-list', 'ul.sg-list', '아주 긴 이름을 가진 장소 — Ver', 7.5, 10.4, 1, 'cut'], ['long-list', 'span.sg-list-item__title', LONG, 615.1, 630.7],
    /* a row whose trailing text takes all but 5 px of it already: the spacing takes the rest */
    ['long-list', 'span.sg-list-item__title', LONG, 0, 0, 1, 'gone'], ['long-list', 'span.sg-list-item__subtitle', LONG, 0, 0, 1, 'gone'],
    ['long-choice', 'span.sg-list-item__title', `A · ${LONG}`, 709.7, 723.9], ['long-choice', 'span.sg-list-item__subtitle', LONG, 520.0, 520.4],
    ['long-choice', 'span.sg-list-item__title', `B · ${LONG}`, 708.5, 724.5], ['long-choice', 'span.sg-list-item__title', `C · ${LONG}`, 685.4, 701.1],
    ['long-chips', 'span.sg-chip__label', LONG, 449.2, 470.9], ['long-tags', 'span.sg-tag__label', 'run 20261125-052849-1ff2 · #3', 137.3, 147.5],
    ['long-tags', 'span.sg-tag__label', LONG, 559.6, 582.0, 2], ['many-seg-full', 'span.sg-segmented__label', '분류되지 않은 나머지 항목 전부', 40.3, 37.5],
    ['many-seg-360', 'span.sg-segmented__label', '분류되지 않은 나머지 항목 전부', 40.3, 37.5],
    ['many-seg-disabled', 'span.sg-segmented__label', '분류되지 않은 나머지 항목 전부', 40.3, 37.5],
    ['many-seg-refused', 'span.sg-segmented__label', '분류되지 않은 나머지 항목 전부', 40.3, 37.5],
    ['many-tabs-360-action', 'span.sg-tabbar__label', '저장한 장소 목록', 27.2, 31.4],
    ['many-tabs-360-action', 'span.sg-tabbar__label', '내 정보와 계정 관리', 43.7, 48.8], ['many-tabs-360', 'span.sg-tabbar__label', '저장한 장소 목록', 27.2, 31.4],
    ['many-tabs-360', 'span.sg-tabbar__label', '내 정보와 계정 관리', 43.7, 48.8], ['many-tabs-300-action', 'span.sg-tabbar__label', '저장한 장소 목록', 27.2, 31.4],
    ['table-cells', 'td.', '삭제', 3.1, 2.8, 2], ['mixed-scripts', 'a.sg-link.sg-source__title', 'Billing API: negative balances', 95.0, 99.3],
    ['mixed-scripts', 'td.', 'https://example.com/orders/2048?from=email&lang=ar', 270.7, 278],
    ['mixed-scripts', 'td.', 'https://example.com/orders/2049', 101.5, 105.1],
  ]],
  ['a2ui', 390, [
    ['a2ui-agent', 'span.sg-sources__site', 'Weather Atlas', 6.7, 8.0],
    ['a2ui-agent', 'a.sg-link.sg-source__title', '1991~2020년 기후 평년값: 리스본', 72.9, 69.1],
    ['a2ui-agent', 'a.sg-link.sg-source__title', '2025년 리스본 월별 방문객', 37.9, 36.8],
  ]],
].flatMap(([page, width, list]) => list.map(([demo, at, text, mac, linux, n = 1, state = 'unreachable']) => (
  { state, page, width, demo, at, text, n, by: Math.max(mac ?? 0, linux ?? 0) + SLACK, here: (process.platform === 'darwin' ? mac : linux) !== null, lang: 'ko', issue: '#858' })));
/* WIDTH=<n>: that width alone, as run.mjs runs the two side by side (each text that ends in an ellipsis is tried by hand) */
for (const id of PAGES.length ? PAGES : ALL_PAGES) for (const width of [1280, 390].filter((w) => !process.env.WIDTH || w === Number(process.env.WIDTH))) test(`text spacing, ${id}, ${width} px`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/?lang=${pw.LANG}&rm=1#/${id}`);
  await p.locator(`.docs__nav a[aria-current="page"][href="#/${id}"]`).waitFor({ state: 'attached' });
  await p.locator('main .docs__page > *').first().waitFor();
  await pw.quiet(p, { max: 8000 });
  await p.evaluate(() => {
    const skip = (e) => e.closest('.sg-visually-hidden, [hidden], script, style, svg, input, textarea, select');
    window.__spaced = {
      seen: new WeakMap(),
      /* one piece of text as it stands: which of the kinds above it is (`ellipsis` for the third, '' for none), by how
         many px, and the box that does it; null when none of it is shown */
      clip(n) {
        const r = document.createRange(); r.selectNodeContents(n);
        const rects = [...r.getClientRects()].filter((q) => q.width > 0.5 && q.height > 0.5);
        if (!rects.length) return null;
        const t = { l: Math.min(...rects.map((q) => q.left)), r: Math.max(...rects.map((q) => q.right)), t: Math.min(...rects.map((q) => q.top)), b: Math.max(...rects.map((q) => q.bottom)) };
        const past = (b, x = true, y = true) => Math.max(x ? b.left - t.l : 0, x ? t.r - b.right : 0, y ? b.top - t.t : 0, y ? t.b - b.bottom : 0);
        const hides = (v) => v === 'hidden' || v === 'clip';
        /* a panel folded shut, or words for a screen reader alone: not text anyone sees, whatever a box inside does to it */
        for (let a = n.parentElement; a && a !== document.body; a = a.parentElement) {
          const s = getComputedStyle(a), b = a.getBoundingClientRect();
          if (!['contents', 'inline'].includes(s.display) && (hides(s.overflowX) || hides(s.overflowY)) && (b.width <= 1 || b.height <= 1)) return null;
        }
        let boxed = false;
        for (let a = n.parentElement; a && a !== document.body; a = a.parentElement) {
          const s = getComputedStyle(a), b = a.getBoundingClientRect(), scrolls = (v) => v === 'auto' || v === 'scroll';
          if (s.display === 'contents' || s.display === 'inline') continue;
          const more = hides(s.overflowX) && (s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none');
          if (more && s.webkitLineClamp === 'none') {
            const px = (k) => parseFloat(s[k]), over = past({ left: b.left + px('borderLeftWidth') + px('paddingLeft'), right: b.right - px('borderRightWidth') - px('paddingRight') }, true, false);
            if (over > 0.02) return { state: 'ellipsis', by: over, box: a };
          }
          /* 2 px: the glyphs' boxes stand a little past their ink */
          const cut = past(b, hides(s.overflowX), hides(s.overflowY));
          if (cut > 2) return { state: more ? 'ellipsis' : 'cut', by: cut, box: a };
          /* (the ledge over a composer has its fill on its ::before) */
          if (!boxed && (!/^(transparent|rgba\(.*, 0\))$/.test(s.backgroundColor) || parseFloat(s.borderTopWidth) > 0 || a.matches('.sg-composer__ledge') || a.parentElement && /grid/.test(getComputedStyle(a.parentElement).display) && a.className.includes?.('sg-'))) {
            boxed = true;
            const out = past(b, !scrolls(s.overflowX), !scrolls(s.overflowY));
            if (out > 2) return { state: 'spilt', by: out, box: a };
          }
          if (scrolls(s.overflowX) || scrolls(s.overflowY)) break;   /* what is out of a scroller's view can be scrolled to */
        }
        return { state: '', by: 0, box: null };
      },
      said: (t) => (t ?? '').trim().replace(/\s+/g, ' '),
      /* `text` drawn whole somewhere in `root`: every piece of the smallest element that holds it, none of them cut */
      whole(root, text) {
        const holds = [root, ...root.querySelectorAll('*')].filter((e) => this.said(e.textContent).includes(text) && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('.sg-visually-hidden'));
        return holds.filter((e) => !holds.some((x) => x !== e && e.contains(x))).some((e) => {
          const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), parts = [];
          for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.data.trim()) parts.push(this.clip(n));
          return parts.length > 0 && parts.every((c) => c && c.state === '');
        });
      },
      /* newly so, or worse than it was */
      worse(key, now) { const was = this.seen.get(key); this.seen.set(key, now); return !!now.state && (!was || was.state !== now.state || now.by > was.by + 2); },
      read() {
        for (const e of document.querySelectorAll('main *')) for (const k of e.getAttributeNames()) if (/^data-e2e-(spaced|text)-/.test(k)) e.removeAttribute(k);
        const out = [], walk = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          const el = n.parentElement;
          /* a separator alone (the “·” clipped at the end of a wrapped line on purpose) says nothing */
          if (!/[\p{L}\p{N}]/u.test(n.data) || skip(el) || !el.closest('.demo, [data-demo], [data-lab]') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          /* text that was shown and is not any more, by the spacing alone */
          const now = this.clip(n) ?? (this.seen.has(n) ? { state: 'gone', by: 0, box: el } : null);
          if (!now || !this.worse(n, now)) continue;
          now.box.setAttribute(`data-e2e-spaced-${out.length}`, ''); el.setAttribute(`data-e2e-text-${out.length}`, '');
          out.push({ state: now.state, i: out.length, by: +now.by.toFixed(2), text: this.said(n.data), at: `${now.box.tagName.toLowerCase()}.${[...now.box.classList].join('.')}`, demo: el.closest('[data-demo]')?.dataset.demo ?? el.closest('[data-lab]')?.dataset.lab ?? el.closest('section')?.id ?? '-' });
        }
        for (const f of document.querySelectorAll('main :is(input, textarea)')) {
          if (!/^(text|search|email|url|tel|password|number|textarea)$/.test(f.type) || !f.closest('.demo, [data-demo], [data-lab]') || !f.checkVisibility()) continue;
          const s = getComputedStyle(f), what = f.value ? 'value' : 'placeholder', text = f.value || f.placeholder, area = f.type === 'textarea';
          if (!text) continue;
          const room = { w: f.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), h: f.clientHeight - (area ? parseFloat(s.paddingTop) + parseFloat(s.paddingBottom) : 0) };
          const copy = document.createElement('div');
          copy.textContent = text;
          Object.assign(copy.style, { position: 'fixed', visibility: 'hidden', whiteSpace: area ? 'pre-wrap' : 'pre', overflowWrap: 'break-word', width: area ? `${room.w}px` : 'max-content', direction: s.direction });
          /* one by one: the `font` shorthand reads empty where a part of it cannot be written so */
          for (const k of ['font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant-numeric', 'font-feature-settings', 'line-height', 'letter-spacing', 'word-spacing']) copy.style.setProperty(k, s.getPropertyValue(k), 'important');
          document.body.append(copy);
          /* one line of a one-line field: its glyphs' height, not its line's, which the field centres */
          const glyphs = document.createRange(); glyphs.selectNodeContents(copy);
          const need = { w: glyphs.getBoundingClientRect().width, h: area ? copy.getBoundingClientRect().height : glyphs.getClientRects()[0]?.height ?? 0 };
          copy.remove();
          const fixed = what === 'placeholder' || f.disabled, by = Math.max(fixed && !area ? need.w - room.w : 0, area && !fixed ? 0 : need.h - room.h), state = by > 2 ? 'field' : '';
          if (this.worse(f, { state, by })) out.push({ state, i: out.length, by: +by.toFixed(2), text: `${what}: ${text}`, at: `${f.tagName.toLowerCase()}.${[...f.classList].join('.')}`, demo: f.closest('[data-demo]')?.dataset.demo ?? f.closest('[data-lab]')?.dataset.lab ?? f.closest('section')?.id ?? '-' });
        }
        return out;
      },
    };
    window.__spaced.read();
  });
  await p.addStyleTag({ content: SPACING });
  await pw.quiet(p, { max: 8000 });
  /* all four took, on every element that holds text and every field: a more specific `!important` rule of the page would
     keep its own */
  const applied = await p.evaluate(() => {
    const near = (a, b) => Math.abs(parseFloat(a) - b) < 0.02, bad = {};
    const holds = [...document.querySelectorAll('main *')].filter((e) => !e.closest('svg, script, style') && e.checkVisibility() && (e.matches('input, textarea') || [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())));
    for (const e of holds) {
      const s = getComputedStyle(e), size = parseFloat(s.fontSize);
      for (const [k, ok] of [['line-height', near(s.lineHeight, size * 1.5)], ['letter-spacing', near(s.letterSpacing, size * 0.12)], ['word-spacing', near(s.wordSpacing, size * 0.16)], ['paragraph', e.tagName !== 'P' || near(s.marginBottom, size * 2)]]) if (!ok) bad[k] ??= `${e.tagName.toLowerCase()}.${[...e.classList].join('.')} ${k === 'paragraph' ? s.marginBottom : s.getPropertyValue(k)} at ${size}px`;
    }
    return { n: holds.length, paragraphs: holds.filter((e) => e.tagName === 'P').length, bad };
  });
  const took = applied.n > 5 && applied.paragraphs > 0 && !Object.keys(applied.bad).length;
  const all = await p.evaluate(() => window.__spaced.read());
  /* text ended by an ellipsis: is the whole of it to be had, from this very text? Each one is tried by itself */
  const ends = all.filter((x) => x.state === 'ellipsis');
  for (const f of ends) {
    const box = p.locator(`[data-e2e-spaced-${f.i}]`);
    /* the title a hand resting on it would see: the nearest one */
    let ok = await p.locator(`[data-e2e-text-${f.i}]`).evaluate((e, t) => window.__spaced.said(e.closest('[title]')?.title).includes(t), f.text);
    if (!ok) {
      /* a tooltip that was not there before the pointer came, one described as this text's where it says whose it is */
      const tips = '[role="tooltip"], .sg-tooltip, .sg-chart__tip';
      await p.mouse.move(0, 0);
      await pw.until(p, (tips) => ![...document.querySelectorAll(tips)].some((t) => t.checkVisibility({ opacityProperty: true, visibilityProperty: true })), tips);
      await box.evaluate((e, tips) => { window.__tips = new Set([...document.querySelectorAll(tips)].filter((t) => t.checkVisibility({ opacityProperty: true, visibilityProperty: true }))); }, tips);
      /* one that cannot be brought under the pointer has no tooltip to give */
      await box.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'nearest' })); await pw.quiet(p);   /* a scroll puts a tooltip off */
      await box.hover({ force: true, timeout: 4000 }).catch(() => {});
      ok = await pw.until(p, ([i, t, tips]) => {
        const box = document.querySelector(`[data-e2e-spaced-${i}]`), mine = (tip) => tip.getAttribute('role') !== 'tooltip' || !!(tip.id && box.closest(`[aria-describedby~="${tip.id}"]`));
        return [...document.querySelectorAll(tips)].some((tip) => !window.__tips.has(tip) && mine(tip) && window.__spaced.whole(tip, t));
      }, [f.i, f.text, tips], { max: 1500 });
      await p.mouse.move(0, 0);
    }
    if (!ok) {
      /* a button round it that opens something: pressed, then the text read, in its own place or in the panel it opens */
      const button = box.locator('xpath=ancestor-or-self::*[self::button or @role="button"][@aria-expanded][1]');
      if (await button.count()) {
        const shown = () => p.evaluate(([i, t]) => {
          const box = document.querySelector(`[data-e2e-spaced-${i}]`), b = box?.closest('button[aria-expanded], [role="button"][aria-expanded]'), panel = document.getElementById(b?.getAttribute('aria-controls') ?? '');
          return b?.getAttribute('aria-expanded') === 'true' && (window.__spaced.whole(b, t) || !!panel && window.__spaced.whole(panel, t));
        }, [f.i, f.text]);
        const closed = await button.getAttribute('aria-expanded') === 'false';
        if (closed) { await button.click(); await pw.quiet(p); }
        ok = await shown();
        if (closed) { await button.click(); await pw.quiet(p); }
      }
    }
    if (!ok) f.state = 'unreachable';
  }
  /* the same text in the same kind of box is one finding, with its count and the worst of it: each row stands by itself */
  const by = new Map();
  for (const f of all.filter((x) => x.state !== 'ellipsis')) { const k = `${f.state} ${f.at} (${f.demo}) “${f.text}”`, o = by.get(k); if (!o) by.set(k, { ...f, n: 1 }); else { o.n++; if (f.by > o.by) o.by = f.by; } }
  /* a known finding is one kind of failure of one text in one demo, as often and by no more than it is now */
  const mine = KNOWN.filter((x) => x.page === id && x.width === width && x.lang === pw.LANG), known = [], found = [], used = new Set();
  for (const [k, f] of by) {
    if (process.env.SPACING_LIST) console.log(`  ${id} ${width}: ${JSON.stringify([f.demo, f.at, f.text, f.by, f.n, f.state])}`);
    const x = mine.find((x) => x.state === f.state && x.demo === f.demo && x.at === f.at && f.text === x.text && f.n <= x.n && f.by <= x.by);
    if (x) used.add(x);
    (x ? known : found).push(`${k}: ${f.n}×, by ${f.by} px${x ? `, ${x.issue}` : ''}`);
  }
  if (known.length) console.log(`  known: ${known.join(' | ')}`);
  for (const x of mine) if (x.here && !used.has(x)) console.log(`  known (${x.issue}, ${x.state} ${x.at} “${x.text}”) but not seen at ${width} px: remove its entry`);
  const read = ends.filter((x) => x.state === 'ellipsis').length;
  check(`text spacing, ${id}, ${width} px: the spacing took, and no text is newly cut, out of its box or out of reach`, took && found.length === 0, `${took ? '' : `the spacing did not take: ${JSON.stringify(applied)}; `}${found.join(' | ')}${read ? `; ${read} more ended by an ellipsis, the whole within reach` : ''}`);
});
