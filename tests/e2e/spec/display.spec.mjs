// Large-title app bar, breadcrumbs, skeleton, media viewer, list rows and the tab bar's badges in a real browser.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/display.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/display -g 'media viewer' --trace on
//   (Q for settings, as run.mjs sets it for the variants: Q='?rm=1')
// components: Breadcrumbs, Button, MediaViewer, Menu, TabBar   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: layout, navigation   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own, its steps in the suite's order; the checks are the suite's own lines, with the same names. The
// waits are until the page is still (pw.quiet); until what a step waits for is there (the viewer open or gone from
// the page, its counter on a photo, its strip on a place, its photo at a scale, the bars hidden after a tap's 300 ms
// timer, a menu, a toast, a row selected, the skeleton's content loaded), which quiet alone cannot tell from a page
// that has not begun to answer. Left fixed, each with its reason: the pace of a drag's steps and the still moment
// before a release that tells the viewer there is no fling, the gap between a double tap's taps and between a pinch's
// or a ctrl+wheel's events, and the rapid open/close's own pace. Readings taken during a motion on purpose (the
// skeleton's band over its cycle, the backdrop part way down a swipe, a pinch's scale before the fingers lift) stay
// as they were. The demos' words are the docs page's own (L, from its t({ en, ko })), so the suite reads the docs in
// either language (#39). The page errors of every test are checked together at the end of the run
// (line-reporter.mjs).
import { readFileSync } from 'node:fs';
import { test, check, engine, pw, L } from '../fixtures.mjs';
import { motions, springDuration } from '../../../packages/core/dist/index.js';

test.use({ pageOptions: { viewport: { width: 1280, height: 900 } } });

const Q = process.env.Q || '';
const reduced = /rm=1/.test(Q);
/* how long the personality's smooth spring (the viewer's paging) takes to settle, from the tokens */
const smoothMs = springDuration(motions[/motion=(\w+)/.exec(Q)?.[1] ?? 'lively'].smooth);
/* WebKit's Tab skips buttons unless Alt is held (its default setting) */
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 600) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
const go = async (p, id) => {
  await p.goto(`${pw.GALLERY}/${Q}#/${id}`);
  await pw.until(p, () => !!document.querySelector('.docs__page [data-demo]'), null, { max: 10000 });
  await settle(p, 900);
};
/* the photos' captions (display.tsx, usePhotos), by the words their thumbnails' names hold */
const FOREST = L('Morning on a forest path', '숲길의 아침'), VIOLET = L('Violet evening', '보랏빛 저녁'), HAN = L('Sunset over the Han River', '한강 위로');
const CLOSE = L('Close', '닫기'), NEXT = L('Next photo', '다음 사진');

/* the viewer: open (until it is on the page, then still), and closed (until it has left the page, 3 s at most, then
   still; it says whether it left) */
const opened = async (p) => { await pw.until(p, () => !!document.querySelector('.sg-media'), null); await settle(p, 900); };
const closed = async (p) => {
  const left = await p.locator('.sg-media').waitFor({ state: 'detached', timeout: 3000 }).then(() => true, () => false);
  await settle(p, 300);
  return left;
};
/* until the counter reads `s` ('3 / 6'), then still; it says whether it got there */
const onPhoto = async (p, s) => { const got = await pw.until(p, (s) => document.querySelector('.sg-media__count')?.textContent === s, s); await settle(p, 700); return got; };
/* in the page: the viewer is leaving (its exit runs): one of its own animations (id sg-media) running that fades a
   part out to 0, which only an exit does (a swipe that springs back fades the backdrop back to 1) */
const LEAVING = `(r) => !!r && r.isConnected && r.getAnimations({ subtree: true }).some((a) => a.id === 'sg-media' && a.playState === 'running' && String(a.effect.getKeyframes().at(-1)?.opacity) === '0')`;
/* until the strip rests within 1 px of `x`, then still; it says whether it got there */
const stripAt = async (p, x) => { const got = await pw.until(p, (x) => Math.abs(new DOMMatrix(getComputedStyle(document.querySelector('.sg-media__track')).transform).e - x) < 1, x); await settle(p, 700); return got; };
/* until the photo on slide `slide` is at a scale between `lo` and `hi`, then still; it says whether it got there (a
   gesture checked after a reset needs the reset to have taken: a scale left over would pass it) */
const scaled = async (p, slide, lo, hi) => {
  const got = await pw.until(p, ([sel, lo, hi]) => { const f = document.querySelector(sel); if (!f) return false; const s = new DOMMatrix(getComputedStyle(f).transform).a; return s >= lo && s <= hi; },
    [`.sg-media [data-sg-slide="${slide}"] .sg-media__frame`, lo, hi]);
  await settle(p, 700);
  return got;
};
const unzoomed = (p, slide) => scaled(p, slide, 0.99, 1.01), zoomedIn = (p, slide) => scaled(p, slide, 1.01, Infinity);
/* record `read` every frame while `act` runs */
const frames = (p, act, read, ms = 500) => p.evaluate(({ act, read, ms }) => new Promise((res) => {
  const a = new Function(`return (${act})`)(), r = new Function(`return (${read})`)();
  const out = []; const t0 = performance.now(); a();
  const f = () => { out.push(r()); if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(out); };
  requestAnimationFrame(f);
}), { act, read, ms });

/* ================================================================ large title */
test('large title', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'display');
  const sc = p.locator('[data-scroll=largetitle]');
  await sc.scrollIntoViewIfNeeded(); await settle(p, 300);
  const read = () => sc.evaluate((e) => {
    const h = e.querySelector('.sg-appbar'), small = h.querySelector('.sg-appbar__title'), large = e.querySelector('.sg-appbar__large');
    return { small: +getComputedStyle(small).opacity, rise: new DOMMatrix(getComputedStyle(small).transform).f, large: +getComputedStyle(large).opacity, top: h.hasAttribute('data-at-top'), collapsed: h.hasAttribute('data-collapsed') };
  });
  const steps = [];
  for (const y of [0, 10, 20, 28, 36, 44, 52, 70, 140]) {
    /* the scroll is handled with the next frame (Firefox dispatches scroll events then): read two frames later, not after a
       fixed pause that a loaded machine overruns */
    await sc.evaluate((e, y) => new Promise((res) => { e.scrollTop = y; requestAnimationFrame(() => requestAnimationFrame(res)); }), y);
    steps.push(await read());
  }
  const s0 = steps[0], sN = steps[steps.length - 1];
  const smallUp = steps.every((s, i) => i === 0 || s.small >= steps[i - 1].small - 0.001), largeDown = steps.every((s, i) => i === 0 || s.large <= steps[i - 1].large + 0.001);
  const between = steps.filter((s) => s.small > 0.02 && s.small < 0.98).length;
  check('large title: at the top the bar shows no title and is see-through', s0.small === 0 && s0.large === 1 && s0.top, JSON.stringify(s0));
  check('large title: the hand-over follows the scroll — small title rises in step by step, large one fades', smallUp && largeDown && between >= 2, steps.map((s) => s.small.toFixed(2)).join(' '));
  check('large title: scrolled past, the bar holds the title and the glass', sN.small === 1 && sN.large < 0.05 && !sN.top && sN.collapsed, JSON.stringify(sN));
  const mid = steps.find((s) => s.small > 0.1 && s.small < 0.9);
  check(reduced ? 'large title (reduced motion): the small title only fades (no rising)' : 'large title: the small title rises into place while it fades in', mid && (reduced ? Math.abs(mid.rise) < 0.01 : mid.rise > 0.3), JSON.stringify(mid));
  await sc.evaluate((e) => new Promise((res) => { e.scrollTop = 0; requestAnimationFrame(() => requestAnimationFrame(res)); }));
  check('large title: back at the top, it is the large title again', (await read()).small === 0);
  /* one heading, at the demo's level; the large copy is hidden and not a heading (#303) */
  const h1 = await sc.evaluate((e) => [...e.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter((x) => !x.closest('[aria-hidden="true"]')).map((x) => x.tagName + ':' + x.textContent));
  const largeCopy = await sc.evaluate((e) => { const l = e.querySelector('.sg-appbar__large'); return l && [l.tagName, l.getAttribute('aria-hidden')].join(':'); });
  check('large title: screen readers hear the title once (the large copy is hidden)', h1.length === 1 && largeCopy === 'DIV:true', `${h1.join(', ')} / ${largeCopy}`);
  /* a title too long for the bar ends in an ellipsis between the buttons (it used to draw over them); a short one is
     centred on the bar */
  const fit = await sc.evaluate((e) => {
    const bar = e.querySelector('.sg-appbar__bar'), t = bar.querySelector('.sg-appbar__title'), was = t.textContent;
    const box = (x) => x.getBoundingClientRect(), lead = box(bar.querySelector('.sg-appbar__leading > *')), trail = box(bar.querySelector('.sg-appbar__trailing > *'));
    const b = box(bar), short = box(t), centred = Math.abs((short.left + short.right) / 2 - (b.left + b.right) / 2);
    t.textContent = 'Weekend day trips near Seoul: every walking route we have saved';
    const r = box(t), out = { centred: +centred.toFixed(1), gaps: [+(r.left - lead.right).toFixed(1), +(trail.left - r.right).toFixed(1)], cut: t.scrollWidth > t.clientWidth };
    t.textContent = was;
    return out;
  });
  /* (#609) the large title starts where the rows' tiles do; an attached bar with nothing at its start has its title
     at the content's edge */
  const starts = await p.evaluate(() => {
    const at = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().left; };
    const s = document.querySelector('[data-scroll=largetitle]'), bar = document.querySelector('[data-demo="split-view"] .sg-appbar--attached');
    return [at(s.querySelector('.sg-appbar__large')) - s.querySelector('.sg-list-item__leading').getBoundingClientRect().left,
      at(bar.querySelector('.sg-appbar__title')) - bar.getBoundingClientRect().left, at(bar.nextElementSibling.querySelector('.sg-text')) - bar.getBoundingClientRect().left].map((n) => +n.toFixed(1));
  });
  check('app bar: the large title lines up with the list under it; an attached bar\'s title with the text under it, 16 px in', Math.abs(starts[0]) < 0.6 && starts.slice(1).every((n) => Math.abs(n - 16) < 0.6), JSON.stringify(starts));
  check('app bar: a short title is centred; a long one ends in an ellipsis between the buttons', fit.centred < 1 && fit.gaps.every((g) => g >= 0) && fit.cut, JSON.stringify(fit));
});

/* ================================================================ breadcrumbs */
test('breadcrumbs', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'display');
  const nav = p.getByRole('navigation', { name: L('Long breadcrumb', '긴 경로'), exact: true });
  await nav.scrollIntoViewIfNeeded(); await settle(p, 300);
  const here = nav.locator('[aria-current=page]');
  check('breadcrumbs: the current page ends the trail and is not a link', (await here.textContent()) === L('Autumn walking route, final', '가을 산책 코스 최종본') && (await here.evaluate((e) => e.tagName)) === 'SPAN');
  const more = nav.getByRole('button', { name: L('Show hidden levels', '숨은 단계 보기'), exact: true });
  const menu = p.getByRole('menu');
  await more.click(); await menu.waitFor({ timeout: 3000 }).catch(() => {}); await settle(p, 400);
  const items = await menu.getByRole('menuitem').allTextContents();
  check('breadcrumbs: "…" opens a menu of the folded levels', items.join('|') === L('Documents|2026|Travel plans', '문서|2026|여행 계획'), items.join('|'));
  /* only the first folded level has an icon: the others keep its room, so the names start on one line */
  const starts = await menu.locator('.sg-menu__item-label').evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().left)));
  check('breadcrumbs: in the menu, the folded levels\' names line up, with or without an icon', starts.length === 3 && new Set(starts).size === 1, starts.join(' '));
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
  /* until the toast the demo shows for that level is there and the menu has gone, then still */
  const toast = p.locator('.sg-toast').filter({ hasText: '2026' });
  await toast.first().waitFor({ timeout: 3000 }).catch(() => {});
  await menu.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {}); await settle(p, 450);
  const toasted = await toast.count();
  check('breadcrumbs: choosing a folded level from the keyboard goes there; focus comes back to "…"', toasted === 1 && (await menu.count()) === 0 && await more.evaluate((e) => e === document.activeElement), `toast ${toasted}`);
  const narrow = p.getByRole('navigation', { name: L('Narrow breadcrumb', '좁은 경로'), exact: true });
  const fit = await narrow.evaluate((n) => { const box = n.parentElement.getBoundingClientRect(), its = [...n.querySelectorAll('.sg-crumb__item')]; return its.length > 1 && its.every((i) => { const r = i.getBoundingClientRect(); return r.right <= box.right + 0.5 && r.left >= box.left - 0.5; }) && [...n.querySelectorAll('.sg-crumb__label')].some((l) => l.scrollWidth > l.clientWidth); });
  check('breadcrumbs (narrow): every level stays inside, truncated with an ellipsis', fit);
  const { cut, untitled } = await narrow.evaluate((n) => { const short = [...n.querySelectorAll('.sg-crumb__item')].filter((i) => { const l = i.querySelector('.sg-crumb__label'); return l.scrollWidth > l.clientWidth; });
    return { cut: short.length, untitled: short.filter((i) => i.title !== i.querySelector('.sg-crumb__label').textContent).map((i) => i.textContent) }; });
  check('breadcrumbs (narrow, docs): every level cut short has its full name as its title', cut > 0 && untitled.length === 0, `${cut} cut short; untitled: ${untitled.join(' | ')}`);
});

/* In narrow room (#600): the levels share the width down to a floor, and what does not fit at its floor folds into
   "…" and comes back at the same width. The room is set on the landmark itself (the list is as wide as it), so the
   steps are the same in every language and at every window width. What Breadcrumbs measures is its ruler, a hidden
   row with a box per level: the first check is that a box is as wide as the level it stands for. */
test('breadcrumbs in narrow room', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'display');
  const demo = p.locator('[data-demo="breadcrumbs"]');
  await demo.scrollIntoViewIfNeeded(); await settle(p, 300);
  const trails = () => demo.evaluate((d) => [...d.querySelectorAll('nav.sg-breadcrumbs')].map((nav) => {
    const ol = nav.querySelector('ol'), w = (e) => e.getBoundingClientRect().width;
    const probes = [...nav.querySelectorAll('.sg-breadcrumbs__ruler [data-sg-level]')].map((x) => ({ level: +x.dataset.sgLevel, own: w(x), floor: w(x.lastElementChild) }));
    return { room: w(ol), fit: ol.hasAttribute('data-sg-fit'), ruler: w(nav.querySelector('.sg-breadcrumbs__ruler')) > 0 ? nav.querySelector('.sg-breadcrumbs__ruler').getBoundingClientRect().height : -1, probes,
      levels: [...ol.children].map((li) => ({ more: li.classList.contains('sg-crumb--more'), sep: !!li.querySelector(':scope > .sg-crumb__sep'), w: w(li), right: li.getBoundingClientRect().right - ol.getBoundingClientRect().left,
        cut: [...li.querySelectorAll('.sg-crumb__label')].some((l) => l.scrollWidth > l.clientWidth) })) };
  }));
  const [short, long, narrow, tight] = await trails();
  /* a level shown whole is as wide as its box in the ruler (the short trail's three, and the long one's at each end) */
  const whole = [[short, [0, 1, 2]], [long, [0, 4, 5]]].flatMap(([t, levels]) => t.levels.filter((l) => !l.more).map((l, i) => [l.w, t.probes.find((x) => x.level === levels[i])?.own ?? -1]));
  check('breadcrumbs (narrow room): the ruler\'s boxes are as wide as the levels they stand for, and take no height', whole.length === 6 && whole.every(([a, b]) => Math.abs(a - b) <= 0.6) && [short, long, narrow, tight].every((t) => t.ruler === 0), JSON.stringify(whole.map((x) => x.map((v) => +v.toFixed(1)))));
  /* 260 px for three long names: every one is cut, none below its floor, and the trail ends inside its room */
  const floors = narrow.levels.map((l, i) => [l.w, narrow.probes[i].floor, narrow.probes[i].own]);
  check('breadcrumbs (narrow room): three long names in 260 px share it, each cut short and none below its floor',
    narrow.fit && narrow.levels.length === 3 && narrow.levels.every((l) => l.cut && !l.more) && floors.every(([w, f, own]) => own > f && w >= f - 0.5) && narrow.levels[2].right <= narrow.room + 0.5 && floors[2][1] > floors[1][1],
    JSON.stringify({ room: narrow.room, floors: floors.map((x) => x.map((v) => +v.toFixed(1))) }));
  /* the long trail in 240 px: the head goes into "…" too, which then starts the trail, without a separator */
  const tightNav = p.getByRole('navigation', { name: L('Long breadcrumb in narrow space', '좁은 곳의 긴 경로'), exact: true });
  await tightNav.getByRole('button', { name: L('Show hidden levels', '숨은 단계 보기'), exact: true }).click();
  const menu = p.getByRole('menu');
  await menu.waitFor({ timeout: 3000 }).catch(() => {}); await settle(p, 400);
  const listed = await menu.getByRole('menuitem').allTextContents();
  await p.keyboard.press('Escape'); await menu.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {}); await settle(p, 300);
  check('breadcrumbs (narrow room): a trail too narrow for its head folds it as well; "…" starts the trail with no separator before it',
    tight.levels[0].more && !tight.levels[0].sep && tight.levels.length === 3 && tight.levels[2].right <= tight.room + 0.5 && listed.join('|') === L('Home|Documents|2026|Travel plans', '홈|문서|2026|여행 계획'), `${JSON.stringify(tight.levels.map((l) => [l.more, +l.w.toFixed(1)]))} ${listed.join('|')}`);

  /* the short trail, its room taken away and given back a step at a time: what it shows at each width */
  const nav = p.getByRole('navigation', { name: L('Breadcrumb', '경로'), exact: true });
  const shown = () => nav.evaluate((n) => [...n.querySelectorAll('ol > li')].map((li) => (li.classList.contains('sg-crumb--more') ? '…' : li.textContent)).join(' > '));
  const room = async (w) => { await nav.evaluate((n, w) => { n.style.width = w === null ? '' : `${w}px`; }, w); await settle(p, 200); return shown(); };
  const all = await shown();
  /* focus on the head, which is the first to go */
  await nav.locator('ol > li').first().locator('.sg-crumb__item').focus();
  const y = await p.evaluate(() => scrollY);
  const widths = [260, 220, 200, 180, 160, 140, 120, 100];
  const down = []; for (const w of widths) down.push(await room(w));
  const held = await nav.evaluate((n) => ({ more: document.activeElement === n.querySelector('.sg-crumb__more'), expanded: n.querySelector('.sg-crumb__more')?.getAttribute('aria-expanded'), menus: document.querySelectorAll('[role=menu]').length }));
  const up = []; for (const w of [...widths].reverse().slice(1)) up.push(await room(w));
  const back = await room(null);
  const home = await nav.evaluate((n) => document.activeElement === n.querySelector('ol > li .sg-crumb__item'));
  check('breadcrumbs (narrow room): levels fold as the room goes, the current page last of all, and come back at the same widths',
    down[0] === all && down.at(-1).startsWith('…') && down.every((t) => t.endsWith(all.split(' > ').at(-1))) && new Set(down).size >= 2 && up.join('|') === [...down].reverse().slice(1).join('|') && back === all, `${down.join(' | ')} || ${up.join(' | ')}`);
  check('breadcrumbs (narrow room): focus on a level that folds goes to "…", its menu closed; from a "…" that goes, to the first level it gave back; the page does not scroll',
    held.more && held.expanded === 'false' && held.menus === 0 && home && (await p.evaluate(() => scrollY)) === y, JSON.stringify({ held, home }));

  /* a list the app sizes itself, narrower than its slot: the trail settles (a width written on what is measured once
     folded and unfolded it without end) */
  await p.addStyleTag({ content: '[data-demo="breadcrumbs"] nav.sg-breadcrumbs:first-of-type > ol { width: 130px; }' });
  const frames = await nav.evaluate((n) => new Promise((done) => { const seen = []; const f = () => { seen.push(n.querySelectorAll('ol > li').length); if (seen.length < 40) requestAnimationFrame(f); else done(seen); }; requestAnimationFrame(f); }));
  const sized = await shown();
  check('breadcrumbs (narrow room): a list the app gives a width of its own settles on one trail', new Set(frames.slice(5)).size === 1 && sized.startsWith('…') && sized !== all, `${sized}; levels per frame ${frames.join('')}`);

  /* hidden, given other room, and shown: it is the trail for the room it has now */
  const el = await nav.elementHandle();   /* (a hidden landmark has no role to find it by) */
  await el.evaluate((n) => { n.querySelector('ol').style.width = '100%'; n.style.display = 'none'; n.style.width = '120px'; }); await settle(p, 200);
  await el.evaluate((n) => { n.style.display = ''; }); await settle(p, 300);
  const reshown = await shown();
  await nav.evaluate((n) => { n.style.width = ''; }); await settle(p, 300);
  check('breadcrumbs (narrow room): a trail hidden while its room changed is folded for the room it is shown in', reshown === down[widths.indexOf(120)] && (await shown()) === all, `${reshown} / ${down[widths.indexOf(120)]}`);
});

/* The options or the path changed while the trail is in use (#623; the lab's trail). Its buttons are pressed by a call,
   which leaves the focus, and an open menu, where they are. */
test('breadcrumbs, changed while in use', async ({ newPage }) => {
  const p = await newPage();
  await p.goto(`${pw.GALLERY}/${Q}#/lab`);
  const lab = p.locator('[data-lab="trail"]');
  await lab.waitFor(); await lab.scrollIntoViewIfNeeded(); await settle(p, 900);
  const change = async (name) => { await lab.locator(`[data-case="${name}"]`).evaluate((b) => b.click()); await settle(p, 300); };
  const now = () => lab.evaluate((d) => { const more = d.querySelector('.sg-crumb__more'), a = document.activeElement;
    return { levels: d.querySelectorAll('ol > li').length, here: d.querySelector('[aria-current=page]').textContent, inMenu: !!a.closest('[role=menu]'), focus: a === more ? '…' : d.contains(a) ? a.textContent : a.tagName, open: more?.getAttribute('aria-expanded') ?? null, menus: document.querySelectorAll('[role=menu]').length }; });
  const second = L('Garden', '정원'), leaf = L('Tomatoes', '토마토'), parent = L('North side', '북쪽');
  await lab.getByRole('link', { name: second, exact: true }).focus();
  await change('folds'); const folded = await now();
  await change('folds'); const back = await now();
  check('breadcrumbs (in use): an option folds the level with the focus: it goes to "…", the menu closed; "…" gone, to the first level given back',
    folded.levels === 4 && folded.focus === '…' && folded.open === 'false' && folded.menus === 0 && back.levels === 5 && back.focus === second && back.open === null, JSON.stringify({ folded, back }));

  await change('folds');
  const more = lab.locator('.sg-crumb__more'), menu = p.getByRole('menu');
  /* from the keyboard, so that the focus is in the menu in every engine */
  await more.focus(); await p.keyboard.press('Enter'); await menu.waitFor({ timeout: 3000 }).catch(() => {}); await settle(p, 400);
  const opened = await now();
  /* while the menu holds the folded link and the levels that are buttons: the link is a real one (#623), drawn as the button rows beside it: the same height, label start and colour, no underline */
  const rows = await menu.getByRole('menuitem').evaluateAll((its) => its.map((e) => { const l = e.querySelector('.sg-menu__item-label'), cs = getComputedStyle(e); return { tag: e.tagName, href: e.getAttribute('href'), h: Math.round(e.getBoundingClientRect().height * 10) / 10, x: Math.round((l.getBoundingClientRect().left - e.getBoundingClientRect().left) * 10) / 10, color: cs.color, line: cs.textDecorationLine }; }));
  const [ln, ...btns] = rows, same = (r) => r.h === ln.h && r.x === ln.x && r.color === ln.color;
  check('breadcrumbs (in use): a folded link is a link, drawn as the button rows beside it', ln.tag === 'A' && ln.href === '#/display' && ln.line === 'none' && btns.length > 0 && btns.every((r) => r.tag === 'BUTTON' && same(r)), JSON.stringify(rows));
  await change('short'); await menu.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {}); await settle(p, 300);
  const shorter = await now();
  check('breadcrumbs (in use): an open menu closes when the path gets shorter, and the focus is back on "…"',
    opened.open === 'true' && opened.menus === 1 && opened.inMenu && opened.here === leaf && shorter.here === parent && shorter.levels === 4 && shorter.open === 'false' && shorter.menus === 0 && shorter.focus === '…', JSON.stringify({ opened, shorter }));

  const from = p.url();
  await more.click(); await menu.waitFor({ timeout: 3000 }).catch(() => {}); await settle(p, 400);
  const first = menu.getByRole('menuitem').first(), name = await first.textContent();
  await first.click();
  await pw.until(p, () => location.hash === '#/display', null, { max: 5000 });
  await menu.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  check('breadcrumbs (in use): choosing a folded link follows it', name === second && from.endsWith('#/lab') && p.url() === from.replace(/#.*/, '#/display') && (await menu.count()) === 0, `${from} → ${p.url()}`);
});

/* ================================================================ skeleton */
test('skeleton', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'display');
  const page = p.locator('.docs__page');
  const btn = page.getByRole('button', { name: L('Reload', '다시 불러오기'), exact: true });
  await btn.scrollIntoViewIfNeeded(); await settle(p, 300); await btn.click();
  /* until the region is marked busy (the demo's state after the click) */
  await pw.until(p, () => !!document.querySelector('.docs__page [data-demo=skeleton] [aria-busy=true]'), null);
  const busy = await page.locator('[aria-busy=true]').count();
  /* the loading region's own placeholders, while it loads (the skeletons of the next demo stay) */
  const hidden = await page.locator('[data-demo=skeleton] [aria-busy=true]').locator('.sg-skeleton, .sg-skeleton-lines').evaluateAll((xs) => xs.length >= 6 && xs.every((x) => x.closest('[aria-hidden=true]')));
  /* read before the trace below, which takes nearly all of the 1.8 s the demo loads for */
  const anim = await page.locator('[data-demo=skeleton] [aria-busy=true] .sg-skeleton').first().evaluate((e) => getComputedStyle(e).animationName);
  /* the band's own animation on two placeholders, held at five places of its cycle: where it is there does not depend on
     the frames drawn. A placeholder starts part way in, by a negative delay of up to 8 s, and an animation has no effect
     at a time before 0: held whole cycles further on, past it. `apart`: how far the two are from each other in the cycle
     as they run, in ms: each has the time it mounted at, on a clock that WebKit moves by 1 ms. In 5 ms, at its fastest,
     the band goes 2 % of its placeholder's width, what the frames below allow too */
  const held = await page.locator('[data-demo=skeleton]').evaluate((d) => {
    const run = [...d.querySelectorAll('.sg-skeleton')].slice(0, 2).map((e) => [e, e.getAnimations({ subtree: true }).find((a) => a.effect.pseudoElement === '::after')]).filter(([, a]) => a);
    if (run.length < 2) return { n: run.length };
    const cycle = run.map(([, a]) => a.effect.getComputedTiming().duration), delay = run.map(([, a]) => a.effect.getComputedTiming().delay), was = run.map(([, a]) => a.currentTime), at = was.map((t, i) => (t - delay[i]) % cycle[0]);
    const places = [0.1, 0.25, 0.4, 0.55, 0.7].map((f) => run.map(([e, a], i) => { a.currentTime = delay[i] + cycle[i] * (Math.ceil(-delay[i] / cycle[i]) + f); const m = new DOMMatrix(getComputedStyle(e, '::after').transform); return m.e / e.offsetWidth; }));
    run.forEach(([, a], i) => { a.currentTime = was[i]; });
    const gap = Math.abs(at[0] - at[1]);
    return { n: 2, cycle, apart: Math.min(gap, cycle[0] - gap), alike: places.every(([a, c]) => Math.abs(a - c) < 0.02), places: new Set(places.map(([a]) => a.toFixed(2))).size };
  });
  /* the light band: position (relative to each element's width) of two skeletons of different widths, read every frame
     over a whole 1.6 s cycle on purpose (the band rests at the end of each pass). The demo
     loads for 1.8 s: a frame read after that has none */
  const sweep = (await frames(p, '() => {}', `() => [...document.querySelectorAll('[data-demo=skeleton] .sg-skeleton')].slice(0, 2).map((e) => { const m = new DOMMatrix(getComputedStyle(e, '::after').transform); return m.e / e.offsetWidth; })`, 1700)).filter((v) => v.length === 2);
  const xs = sweep.map((v) => v[0]), moving = new Set(xs.map((x) => x.toFixed(2))).size;
  /* what was drawn, on every frame there is, however few or none; how many a cycle draws is the timing check's */
  const inStep = sweep.every(([a, c]) => Math.abs(a - c) < 0.02), drew = `${moving} places in ${sweep.length} frames`;
  if (reduced) {
    check('skeleton (reduced motion): no moving band; the placeholders breathe instead', held.n === 0 && moving <= 1 && anim.includes('breathe'), `bands animated ${held.n}, ${drew}, animation ${anim}`);
    check('skeleton (reduced motion): …on more than ten frames', sweep.length > 10, drew, { timing: true });
  } else {
    check('skeleton: one band of light sweeps every placeholder in step', held.n === 2 && held.cycle[0] === held.cycle[1] && held.apart < 5 && held.alike && held.places === 5 && inStep, `${JSON.stringify(held)}, in step on ${sweep.length} frames ${inStep}`);
    check('skeleton: …through more than ten places in a cycle', sweep.length > 10 && moving > 10, drew, { timing: true });
  }
  check('skeleton: placeholders are hidden from screen readers; the region is aria-busy', hidden && busy === 1);
  /* the demo loads for 1.8 s (a timer): until its content is there and the region no longer busy, then still */
  await pw.until(p, () => document.querySelectorAll('.docs__page [data-demo=skeleton] .sg-avatar').length === 3 && !document.querySelector('.docs__page [aria-busy=true]'), null, { max: 5000 });
  await settle(p, 300);
  check('skeleton: content replaces it when loaded', (await page.locator('[data-demo=skeleton] .sg-avatar').count()) === 3 && (await page.locator('[aria-busy=true]').count()) === 0);
});

/* ================================================================ media viewer */
test('media viewer', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'display');
  const page = p.locator('.docs__page');
  const thumb = p.locator('[data-demo=media] button').nth(1);   /* (by role it is hidden while the modal is open, as it should be) */
  await thumb.scrollIntoViewIfNeeded(); await settle(p, 200);
  const tr = await thumb.boundingBox();
  const dlg = p.getByRole('dialog', { name: L('Photo viewer', '사진 보기'), exact: true });
  const count = () => dlg.locator('.sg-media__count').textContent();
  const READ_LAYER = `() => { const l = document.querySelector('.sg-media [data-sg-slide="1"] .sg-media__dismiss'); if (!l) return null; const m = new DOMMatrix(getComputedStyle(l).transform), o = +getComputedStyle(l).opacity; return [m.a, m.e, m.f, o]; }`;
  if (reduced) {
    /* the viewer's fade is caught as it is made and held at chosen times, the photo's layer read with it at each (by
       frames, a slow runner can draw the first one with the fade done) */
    const open = await p.evaluate(async ({ SCRUB, READ_LAYER }) => {
      const scrub = new Function(`return ${SCRUB}`)(), layer = new Function(`return (${READ_LAYER})`)();
      const made = [], animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const a = animate.apply(this, args);
        /* the viewer's fade, and with it every animation made in the viewer as it opens (one that moved the photo
           would be held and read with it) */
        if (this.closest?.('.sg-media')) { a.pause(); made.push(a); if (this.matches('.sg-media') && args[0]?.some?.((k) => 'opacity' in k)) fade.push(a); }
        return a;
      };
      const fade = [];
      try {
        document.querySelectorAll('[data-demo=media] button')[1].click();
        const t0 = performance.now();
        while (!fade.length && performance.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 10));
        if (!fade.length) return { missed: true };
        const root = document.querySelector('.sg-media');
        const frame = () => { const f = root.querySelector('[data-sg-slide="1"] .sg-media__frame'); return !!f && new DOMMatrix(getComputedStyle(f).transform).isIdentity; };
        return { xs: scrub(made, () => [+getComputedStyle(root).opacity, layer(), frame()], Array.from({ length: 21 }, (_, i) => i / 20)) };
      } finally { Element.prototype.animate = animate; made.forEach((a) => a.playState === 'paused' && a.play()); }
    }, { SCRUB: pw.SCRUB, READ_LAYER });
    const got = open.xs ?? [], op = got.map(([o]) => o);
    /* from clear, through opacities in between, to opaque; the photo in place (scale 1, not moved) all the way */
    const fades = op.length > 0 && op[0] < 0.05 && op.at(-1) === 1 && op.filter((o) => o > 0.05 && o < 0.95).length >= 3;
    const still = got.length > 0 && got.every(([, l, f]) => l && Math.abs(l[0] - 1) < 0.001 && Math.abs(l[1]) < 0.5 && Math.abs(l[2]) < 0.5 && f === true);
    check('viewer (reduced motion): opens with a fade, in place (no zoom from the thumbnail)', !open.missed && fades && still,
      open.missed ? 'no fade on the viewer within 3 s' : `opacity ${op.map((o) => o.toFixed(2)).join(' ')}; layer first ${JSON.stringify(got[0]?.[1])}, photo unmoved first ${got[0]?.[2]}`);
  } else {
    /* the photo's opening is caught as it is made and held at chosen times (on a CI runner's WebKit the first frame
       came with it half grown) */
    const open = await p.evaluate(async ({ SCRUB, READ_LAYER }) => {
      const scrub = new Function(`return ${SCRUB}`)(), read = new Function(`return (${READ_LAYER})`)();
      const made = [], animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const a = animate.apply(this, args);
        if (this.matches?.('.sg-media [data-sg-slide="1"] .sg-media__dismiss') && args[0]?.some?.((k) => k.transform)) { a.pause(); made.push(a); }
        return a;
      };
      try {
        document.querySelectorAll('[data-demo=media] button')[1].click();
        const t0 = performance.now();
        while (!made.length && performance.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 10));
        if (!made.length) return { missed: true };
        return { xs: scrub(made, read, Array.from({ length: 21 }, (_, i) => i / 20)) };
      } finally { Element.prototype.animate = animate; made.forEach((a) => a.playState === 'paused' && a.play()); }
    }, { SCRUB: pw.SCRUB, READ_LAYER });
    const got = (open.xs ?? []).filter(Boolean), first = got[0] ?? [];
    /* below half size, through sizes in between (not held small and then snapped), to full size */
    const grows = got.some(([a]) => a < 0.5) && got.some(([a]) => a > first[0] + 0.1 && a < 0.95) && Math.abs(got.at(-1)[0] - 1) < 0.01;
    check('viewer: opens out of its thumbnail (starts small, near the thumbnail, grows to full size)',
      !open.missed && grows && first[0] < 0.6 && Math.abs(first[1] - (tr.x + tr.width / 2 - 640)) < 80,
      open.missed ? 'no opening on the photo within 3 s' : `first ${first?.map((x) => x.toFixed(2))}, last ${got.at(-1)?.map((x) => x.toFixed(2))}`);
  }
  await opened(p);
  check('viewer: a modal dialog; focus on Close; the page behind cannot scroll; the thumbnail is hidden (the photo has left it)',
    (await dlg.count()) === 1 && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === CLOSE
    && (await p.evaluate(() => getComputedStyle(document.body).overflow)) === 'hidden' && (await thumb.evaluate((e) => getComputedStyle(e).visibility)) === 'hidden');
  /* its controls draw the viewer's own (dark) focus ring, not the page's (#150): the outline is declared again where
     the viewer sets its theme, so its var() reads the viewer's ring */
  {
    const r = await p.evaluate(() => { const s = document.createElement('span'); s.style.cssText = 'outline: var(--sg-focus-outline); color: var(--sg-focus-ring)'; document.activeElement.after(s); const c = getComputedStyle(s), out = [c.outlineColor, c.color, document.querySelector('.sg-media').dataset.sgTheme]; s.remove(); return out; });
    check('viewer: its focus ring is its own theme\'s ring', !!r[0] && r[0] === r[1], JSON.stringify(r));
  }
  check('viewer: counter and caption', (await count()) === '2 / 6' && (await dlg.locator('.sg-media__caption').textContent()).includes(L('portrait', '세로')));
  /* the bar's sides: Close at the start and the actions at the end, as far in, with the count and without it (one item
     has none; taken out of the layout here), and the other way round from right to left */
  const sides = await p.evaluate(() => {
    const m = document.querySelector('.sg-media'), count = m.querySelector('.sg-media__count');
    const read = () => { const b = m.querySelector('.sg-media__bar').getBoundingClientRect(), x = m.querySelector('.sg-media__bar > :first-child').getBoundingClientRect(), a = m.querySelector('.sg-media__actions').getBoundingClientRect(); return [x.left - b.left, b.right - a.right, a.left - b.left, b.right - x.right].map(Math.round); };
    const many = read(); count.style.display = 'none'; const one = read(); m.dir = 'rtl'; const rtl = read();
    m.removeAttribute('dir'); count.style.display = '';
    return { many, one, rtl };
  });
  check('viewer: the actions are at the end of the bar, as far in as Close, with one item as with many, in either direction',
    sides.many[0] === sides.many[1] && sides.one.join() === sides.many.join() && sides.rtl[2] === sides.many[0] && sides.rtl[3] === sides.many[0], JSON.stringify(sides));
  /* the side buttons stand as far from the screen's edges as the top bar's (12 px, a floating bar's inset) */
  {
    const g = await p.evaluate(() => { const r = (s) => document.querySelector(`.sg-media ${s}`).getBoundingClientRect(), w = document.documentElement.clientWidth;
      return { prev: Math.round(r('.sg-media__nav--prev').left), next: Math.round(w - r('.sg-media__nav--next').right), close: Math.round(w - r('.sg-media__actions').right) }; });
    check('viewer: the side buttons are as far from the edges as the top bar\'s', g.prev === g.close && g.next === g.close, JSON.stringify(g));
  }
  /* a button over the photo with keyboard focus (#286): an opaque plate (the theme's raised ground, no blur or light)
     under a ring drawn 2 px inside its edge, at least 3:1 whatever the photo is */
  {
    /* forward from Close (Shift+Tab would wrap through the focus trap, a scripted focus that WebKit does not show) */
    for (let i = 0; i < 8 && !(await p.evaluate(() => document.activeElement?.classList.contains('sg-media__nav--prev'))); i++) await p.keyboard.press('Tab');
    /* the focused button's plate and ring may come in with a transition: until still */
    await settle(p, 300);
    const f = await p.evaluate(() => {
      const a = document.activeElement, c = getComputedStyle(a), s = document.createElement('span');
      s.style.background = 'var(--sg-bg-elevated)'; a.after(s); const plate = getComputedStyle(s).backgroundColor; s.remove();
      const lum = (x) => { const [r, g, b] = x.match(/[\d.]+/g).slice(0, 3).map((v) => { v = +v / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const [hi, lo] = [lum(c.outlineColor), lum(c.backgroundColor)].sort((m, n) => n - m);
      return { prev: a.classList.contains('sg-media__nav--prev'), fv: a.matches(':focus-visible'), bg: c.backgroundColor, plate, image: c.backgroundImage, blur: c.backdropFilter,
        offset: c.outlineOffset, ring: `${c.outlineStyle} ${c.outlineWidth}`, opacity: c.opacity, light: getComputedStyle(a, '::after').opacity, contrast: +((hi + 0.05) / (lo + 0.05)).toFixed(2) };
    });
    check('viewer: a side button with keyboard focus is an opaque plate under an inset ring, 3:1 or more over any photo (#286)',
      f.prev && f.fv && f.bg === f.plate && f.image === 'none' && f.blur === 'none' && f.offset === '-4px' && f.ring === 'solid 2px' && f.opacity === '1' && f.light === '0' && f.contrast >= 3, JSON.stringify(f));
    /* with the chrome hidden (a tap on the photo), Tab shows the top bar at once, not fading in under Close's ring */
    await p.evaluate(() => {   /* a touch tap (a mouse click keeps the bars), with focus on the viewer itself */
      document.querySelector('.sg-media').focus();
      const st = document.querySelector('.sg-media__stage'), o = { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: 640, clientY: 400 };
      st.dispatchEvent(new PointerEvent('pointerdown', o)); st.dispatchEvent(new PointerEvent('pointerup', o));
    });
    /* a single tap hides the bars after a 300 ms timer (the window for a second tap): until they are hidden, then still */
    await pw.until(p, () => document.querySelector('.sg-media')?.dataset.chrome === 'hidden', null); await settle(p, 700);
    const hidden = await p.evaluate(() => document.querySelector('.sg-media').dataset.chrome);
    await p.keyboard.press('Tab');
    const bar = await p.evaluate(() => new Promise((res) => requestAnimationFrame(() => res([document.activeElement?.getAttribute('aria-label'), +getComputedStyle(document.querySelector('.sg-media__bar')).opacity]))));
    check('viewer: from hidden chrome, Tab shows the top bar at once under the focused button\'s ring (#286)', hidden === 'hidden' && bar[0] === CLOSE && bar[1] === 1, JSON.stringify({ hidden, bar }));
  }
  /* paging */
  const trackX = () => p.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.sg-media__track')).transform).e);
  const x0 = await trackX();
  /* one trace from the key until the track has rested on the next photo (three frames within 0.5 px of it; the
     paging spring snaps exactly onto it when it settles), at most 3 s. Its length is taken on the spring's own clock:
     the frame gaps, each at most 50 ms as loop() advances a spring (motion.ts), so a runner that draws slowly does not
     lengthen it, and a spring made slower still does. It may take a quarter longer than the smooth spring's settling
     time in the tokens (644 ms when lively; the JS spring rests within 0.5 px a little after the CSS curve's end).
     With reduced motion the photo is there within two frames */
  const target = x0 - (1280 + 24);
  const paging = await p.evaluate((target) => new Promise((res) => {
    const x = () => new DOMMatrix(getComputedStyle(document.querySelector('.sg-media__track')).transform).e;
    const out = []; let last = performance.now(), clock = 0, near = 0; const t0 = last;
    document.querySelector('.sg-media').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const f = (now) => {
      clock += Math.min(50, now - last); last = now;
      const v = x(); out.push([clock, v]);
      near = Math.abs(v - target) < 0.5 ? near + 1 : 0;
      if (near >= 3 || now - t0 > 3000) res({ out, arrived: near >= 3 ? out[out.length - 3] : null }); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }), target);
  const slide = paging.out.map(([, v]) => v);
  const mids = slide.filter((x) => Math.abs(x - x0) > 2 && Math.abs(x - target) > 2).length;
  const at = paging.arrived ? slide.indexOf(paging.arrived[1]) : -1, took = paging.arrived ? paging.arrived[0] : Infinity;
  const paged = `in-between frames ${mids}, ${paging.arrived ? `at the next photo after ${took.toFixed(0)} ms of spring time (limit ${(smoothMs * 1.25).toFixed(0)}; frame ${at + 1})` : `not at rest on it after 3 s (${(slide[slide.length - 1] - target).toFixed(1)} px off)`}, counter ${await count()}`;
  check(reduced ? 'viewer (reduced motion): → shows the next photo without sliding' : 'viewer: → goes to the next photo and rests on it',
    (await count()) === '3 / 6' && !!paging.arrived && (!reduced || (mids === 0 && at <= 1)), paged);
  if (!reduced) check('viewer: …sliding there, no slower than its spring', mids >= 3 && took <= smoothMs * 1.25, paged, { timing: true });
  await p.keyboard.press('ArrowLeft'); await onPhoto(p, '2 / 6'); await stripAt(p, -1304);
  /* swipe with the mouse. Fixed: the pace of the hand, 16 ms a step (a quick swipe) */
  await p.mouse.move(900, 450); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(900 - i * 50, 452); await p.waitForTimeout(16); }
  await p.mouse.up(); await onPhoto(p, '3 / 6'); await stripAt(p, -2 * 1304);
  check('viewer: a swipe left goes to the next photo', (await count()) === '3 / 6' && Math.abs((await trackX()) + 2 * 1304) < 1);
  /* fixed: a slow hand, 40 ms a step, and a still moment (150 ms) before the release, which tells the viewer there is
     no fling */
  await p.mouse.move(500, 450); await p.mouse.down();
  for (let i = 1; i <= 6; i++) { await p.mouse.move(500 + i * 25, 450); await p.waitForTimeout(40); }
  await p.waitForTimeout(150);
  const held = await trackX();
  await p.mouse.up(); await stripAt(p, -2 * 1304);
  check('viewer: a short drag, held and let go, springs back to the same photo', (await count()) === '3 / 6' && held > -2 * 1304 + 50 && Math.abs((await trackX()) + 2 * 1304) < 1, `held ${(held + 2 * 1304).toFixed(0)} px off`);
  await p.keyboard.press('End'); await onPhoto(p, '6 / 6'); await stripAt(p, -5 * 1304);
  /* fixed: the pace of the hand, 16 ms a step */
  await p.mouse.move(800, 450); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(800 - i * 50, 450); await p.waitForTimeout(16); }
  const pulled = await trackX();
  await p.mouse.up(); await stripAt(p, -5 * 1304);
  check('viewer: past the last photo the strip resists (rubber band) and settles back', (await count()) === '6 / 6' && pulled > -5 * 1304 - 400 * 0.5 && pulled < -5 * 1304 && Math.abs((await trackX()) + 5 * 1304) < 1, `pulled ${(pulled + 5 * 1304).toFixed(0)} px`);
  check('viewer: Next is disabled on the last photo', await dlg.getByRole('button', { name: NEXT, exact: true }).isDisabled());
  await p.keyboard.press('Home'); await onPhoto(p, '1 / 6'); await stripAt(p, 0);
  /* an item the app draws may hold an image, in a box of its own, that the browser would drag (after a short hold on
     macOS, hence the wait): that drag is refused, and the swipe goes on */
  {
    await p.evaluate((src) => { const i = new Image(200, 200); i.src = src; i.id = 'drawn-image'; const box = document.createElement('div'); box.id = 'drawn'; box.style.cssText = 'position:absolute;right:20px;top:20px;width:200px;height:200px'; box.append(i); document.querySelector('.sg-media [data-sg-slide="0"] .sg-media__frame').append(box); window.__native = []; addEventListener('dragstart', (d) => window.__native.push(d.defaultPrevented), { once: true }); return i.decode(); }, `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="100%" height="100%" fill="teal"/></svg>')}`);
    const r = await p.locator('#drawn-image').boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(400);
    for (let i = 1; i <= 8; i++) { await p.mouse.move(x - i * 50, y); await p.waitForTimeout(16); }
    await p.mouse.up(); const next = await onPhoto(p, '2 / 6');
    const native = await p.evaluate(() => { document.getElementById('drawn')?.remove(); return window.__native; });
    check('viewer: a swipe that begins on an image an item drew goes to the next photo, not the browser\'s drag of the image', next && native.length === 1 && native[0], JSON.stringify({ next, native }));
    await p.keyboard.press('Home'); await onPhoto(p, '1 / 6'); await stripAt(p, 0);
  }
  /* zoom */
  const zoom = () => p.evaluate(() => { const f = document.querySelector('.sg-media [data-sg-slide="0"] .sg-media__frame'); const m = new DOMMatrix(getComputedStyle(f).transform); return { s: m.a, x: m.e, y: m.f }; });
  await p.mouse.dblclick(800, 400); await zoomedIn(p, 0);
  const z1 = await zoom();
  check('viewer: double-click zooms in at that point', Math.abs(z1.s - 2.5) < 0.02 && z1.x < -50, JSON.stringify(z1));
  /* fixed: the pace of the hand, 16 ms a step */
  await p.mouse.move(800, 400); await p.mouse.down();
  for (let i = 1; i <= 6; i++) { await p.mouse.move(800 + i * 30, 400 + i * 10); await p.waitForTimeout(16); }
  await p.mouse.up(); await settle(p, 700);
  const z2 = await zoom();
  check('viewer: zoomed in, a drag pans the photo (and does not page)', z2.x > z1.x + 60 && (await count()) === '1 / 6', `x ${z1.x.toFixed(0)} → ${z2.x.toFixed(0)}`);
  /* then on to the left edge and past it: two long drags to the right, more than the room the zoomed photo has on
     that side. Fixed: the pace of the hand, 16 ms a step */
  for (let k = 0; k < 2; k++) {
    await p.mouse.move(100, 400); await p.mouse.down();
    for (let i = 1; i <= 11; i++) { await p.mouse.move(100 + i * 100, 400); await p.waitForTimeout(16); }
    await p.mouse.up(); await settle(p, 700);
  }
  const bounds = await p.evaluate(() => { const f = document.querySelector('.sg-media [data-sg-slide="0"] .sg-media__frame').getBoundingClientRect(); return { l: f.left, r: f.right, t: f.top, b: f.bottom }; });
  check('viewer: panning stops at the photo\'s edges (no empty space pulled in)', Math.abs(bounds.l) <= 0.5 && bounds.r >= 1279.5, JSON.stringify(bounds));
  await p.keyboard.press('0'); await unzoomed(p, 0);
  check('viewer: 0 resets the zoom', Math.abs((await zoom()).s - 1) < 0.01);
  await p.keyboard.press('+'); await zoomedIn(p, 0);
  check('viewer: + zooms in', Math.abs((await zoom()).s - 1.6) < 0.02);
  await p.keyboard.press('0'); const reset = await unzoomed(p, 0);
  await p.mouse.move(640, 450);
  /* fixed: 30 ms between a trackpad pinch's wheel events */
  for (let i = 0; i < 6; i++) { await p.keyboard.down('Control'); await p.mouse.wheel(0, -40); await p.keyboard.up('Control'); await p.waitForTimeout(30); }
  await zoomedIn(p, 0);
  const zw = (await zoom()).s;
  check('viewer: ctrl + wheel (trackpad pinch) zooms', reset && zw > 1.5, `${zw.toFixed(2)}${reset ? '' : ' (not reset to 1 before)'}`);
  await p.keyboard.press('0'); await unzoomed(p, 0);
  /* Tab stays inside */
  let inside = 0;
  for (let i = 0; i < 6; i++) { await p.keyboard.press(TAB); inside += (await dlg.evaluate((d) => d.contains(document.activeElement) && document.activeElement !== d)) ? 1 : 0; }
  check('viewer: Tab stays inside the viewer', inside === 6, `inside after ${inside} of 6 presses`);
  /* swipe down to dismiss */
  await p.keyboard.press('ArrowRight'); await onPhoto(p, '2 / 6'); await stripAt(p, -1304);
  /* fixed: the pace of the hand, 16 ms a step; the backdrop is read part way down, on purpose */
  await p.mouse.move(640, 300); await p.mouse.down();
  const bd = [];
  for (let i = 1; i <= 10; i++) { await p.mouse.move(645, 300 + i * 30); await p.waitForTimeout(16); if (i === 5) bd.push(await p.evaluate(() => +getComputedStyle(document.querySelector('.sg-media__backdrop')).opacity)); }
  await p.mouse.up();
  const left = await closed(p);
  const t2 = p.locator('[data-demo=media] button').nth(1);   /* Home → 1, then → 2: the second photo */
  check('viewer: swiping down fades the backdrop with the distance and dismisses it', left && bd[0] < 0.9 && bd[0] > 0.2 && (await dlg.count()) === 0, `backdrop at 150 px: ${bd[0]?.toFixed(2)}`);
  check('viewer: after closing — every thumbnail visible again, the page scrolls, focus on the thumbnail of the photo you were on',
    (await p.locator('[data-demo=media] button').evaluateAll((bs) => bs.length === 6 && bs.every((x) => getComputedStyle(x).visibility === 'visible'))) && (await p.evaluate(() => getComputedStyle(document.body).overflow)) !== 'hidden' && await t2.evaluate((e) => e === document.activeElement),
    await p.evaluate(() => document.activeElement?.getAttribute('aria-label')));
  /* Escape */
  await page.getByRole('button', { name: FOREST }).click(); await opened(p);
  const wasOpen = await dlg.count();
  await p.keyboard.press('Escape'); const escaped = await closed(p);
  check('viewer: Escape closes; focus returns to the thumbnail', wasOpen === 1 && escaped && (await dlg.count()) === 0 && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')).includes(FOREST));
  /* rapid open/close. Fixed: 40 ms between the presses, the rapid repeat itself (each comes in the middle of the
     motion the one before started) */
  let opens = 0;
  for (let i = 0; i < 6; i++) {
    await page.getByRole('button', { name: VIOLET }).click(); await p.waitForTimeout(40);
    /* opened: the focus is in the viewer (an opening puts it on Close; a close gives it back at once, while the
       viewer that leaves stays on the page) */
    opens += await p.evaluate(() => (document.activeElement?.closest('.sg-media') ? 1 : 0));
    await p.keyboard.press('Escape'); await p.waitForTimeout(40);
  }
  const gone6 = await closed(p);
  /* the last close's thumbnail shows again when its fold back ends: until every thumbnail is visible, then still */
  await pw.until(p, () => [...document.querySelectorAll('[data-demo=media] button')].every((x) => getComputedStyle(x).visibility === 'visible'), null); await settle(p, 300);
  const [thumbsN, hiddenLeft] = await page.locator('[data-demo=media] button').evaluateAll((bs) => [bs.length, bs.filter((x) => getComputedStyle(x).visibility === 'hidden').length]);
  check('viewer: 6 rapid open/close → nothing left open, no thumbnail left hidden, no scroll lock', opens === 6 && gone6 && thumbsN === 6 && (await dlg.count()) === 0 && hiddenLeft === 0 && (await p.evaluate(() => getComputedStyle(document.body).overflow)) !== 'hidden', `opened ${opens} of 6, hidden thumbs ${hiddenLeft} of ${thumbsN}`);
  /* opened again while the photo still folds back into its thumbnail (#105): it turns round from where it is (the
     same element, never back at the thumbnail, not full size at once) and ends open, the backdrop and the bars
     shown, its thumbnail hidden and the focus in the viewer; the old exit, ending meanwhile, leaves them be */
  await page.getByRole('button', { name: FOREST }).click(); await opened(p);
  /* the close is held where it is read and the reopening's animation caught as it is made and held: read at chosen
     times, not frames. Read by frames, on a CI runner's WebKit the reopening began further down than the close was
     read (#464), likely as WebKit's animation clock runs on within a task (the click's task opened the viewer some
     20 ms of close later), and a late first frame could miss where it began */
  const turning = await p.evaluate(async ([rm, SCRUB, FOREST]) => {
    const scrub = new Function(`return ${SCRUB}`)();
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const thumb = [...document.querySelectorAll('[data-demo=media] button')].find((b) => (b.getAttribute('aria-label') ?? '').includes(FOREST));
    const layer = () => document.querySelector('.sg-media .sg-media__dismiss[style], .sg-media [data-sg-slide] .sg-media__dismiss');
    const read = (el) => { const cs = getComputedStyle(el); return { a: new DOMMatrix(cs.transform).a, o: +cs.opacity }; };
    const root = document.querySelector('.sg-media'), l = [...document.querySelectorAll('.sg-media [data-sg-slide] .sg-media__dismiss')].find((x) => x.getBoundingClientRect().left >= 0 && x.getBoundingClientRect().left < innerWidth) ?? layer();
    const target = rm ? root : l;   /* reduced motion: the viewer fades; else the photo's layer folds and grows */
    /* kept for the reading once the reopening has ended (below) */
    window.__sgTurn = { root, l, thumb };
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    let at = null, path = null;
    for (let i = 0; i < 60 && !at; i++) { await frame(); const r = read(target); if (rm ? r.o < 0.8 : r.a < 0.85) at = r; }
    if (!at) return { missed: 'close' };
    const closing = root.getAnimations({ subtree: true }).filter((a) => a.id === 'sg-media'), made = [], animate = Element.prototype.animate;
    try {
      /* held where it is now (setting the time settles a pending pause) */
      for (const a of closing) { a.pause(); a.currentTime = a.currentTime; }
      at = read(target);
      Element.prototype.animate = function (...args) { const a = animate.apply(this, args); if (this === target) { a.pause(); made.push(a); } return a; };
      thumb.click();
      const t0 = performance.now();
      while (!made.length && performance.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 10));
      if (!made.length) return { missed: 'reopening', at };
      path = scrub(made, () => read(target), [0, 0.1, 0.2, 0.4, 0.6, 0.8, 1]);
    } finally {
      /* the reopening cancels the close's (idle now); whatever is still held runs on */
      Element.prototype.animate = animate;
      [...closing, ...made].forEach((a) => a.playState === 'paused' && a.play());
    }
    return { at, path };
  }, [reduced, pw.SCRUB, FOREST]);
  /* until the reopening has ended (the page still), then how it ended */
  await settle(p, 1200);
  const ended = turning.missed ? {} : await p.evaluate(() => {
    const { root, l, thumb } = window.__sgTurn, bd = document.querySelector('.sg-media__backdrop'), bar = document.querySelector('.sg-media__bar');
    return { same: document.querySelector('.sg-media') === root, layer: getComputedStyle(l).transform, backdrop: bd && +getComputedStyle(bd).opacity, bar: bar && +getComputedStyle(bar).opacity,
      root: +getComputedStyle(root).opacity, thumb: getComputedStyle(thumb).visibility, focusIn: root.contains(document.activeElement) };
  });
  const turn = { ...turning, ...ended };
  const v = (r) => (reduced ? r.o : r.a);
  /* from where the close was held (never back at the thumbnail, not full size at once), never below it, moving, to 1
     (the spring may pass 1 by a little and settle) */
  const turned = !turn.missed && turn.same && Math.abs(v(turn.path[0]) - v(turn.at)) < 0.01 && Math.min(...turn.path.map(v)) >= v(turn.at) - 0.01
    && v(turn.path[1]) > v(turn.path[0]) + 0.01 && Math.abs(v(turn.path.at(-1)) - 1) < 0.01;
  check(`viewer${reduced ? ' (reduced motion)' : ''}: opened again as it closes, it turns round and ends open (#105)`,
    turned && turn.layer === 'none' && turn.backdrop === 1 && turn.bar === 1 && turn.root === 1 && turn.thumb === 'hidden' && turn.focusIn,
    JSON.stringify(turn.missed ? turn : { at: +v(turn.at).toFixed(3), path: turn.path.map((r) => +v(r).toFixed(3)), same: turn.same, layer: turn.layer, backdrop: turn.backdrop, bar: turn.bar, root: turn.root, thumb: turn.thumb, focusIn: turn.focusIn }));
  /* closed again: that close gives the thumbnail and the focus back as any close does */
  await p.keyboard.press('Escape'); await closed(p);
  await pw.until(p, (w) => [...document.querySelectorAll('[data-demo=media] button')].find((b) => (b.getAttribute('aria-label') ?? '').includes(w)) === document.activeElement, FOREST);
  const back = await p.evaluate((w) => { const t = [...document.querySelectorAll('[data-demo=media] button')].find((b) => (b.getAttribute('aria-label') ?? '').includes(w)); return { open: !!document.querySelector('.sg-media'), thumb: getComputedStyle(t).visibility, focus: document.activeElement === t }; }, FOREST);
  check('viewer: closed again after that, the thumbnail shows and has the focus (#105)', !back.open && back.thumb === 'visible' && back.focus, JSON.stringify(back));

  /* swiped away and opened again as it leaves: the swipe's offset is not left on the photo once it is open */
  const thumbs = page.locator('[data-demo=media] button');
  await thumbs.nth(1).click(); await opened(p);
  /* fixed: the pace of the hand, 16 ms a step; the thumbnail is pressed again at once, as the photo leaves */
  await p.mouse.move(640, 300); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(640, 300 + i * 30); await p.waitForTimeout(16); }
  await p.mouse.up();
  /* pressed again while the viewer's exit still runs (its own animations, id sg-media): the check needs it so */
  const leaving = await p.evaluate((LEAVING) => { const on = new Function(`return (${LEAVING})`)()(document.querySelector('.sg-media')); document.querySelectorAll('[data-demo=media] button')[1].click(); return on; }, LEAVING);
  await opened(p);
  const swiped = await p.evaluate(() => { const l = document.querySelector('.sg-media [data-sg-slide="1"] .sg-media__dismiss'); return l && { transform: getComputedStyle(l).transform, inline: l.style.transform, backdrop: +getComputedStyle(document.querySelector('.sg-media__backdrop')).opacity }; });
  check('viewer: swiped away and opened again as it leaves, the photo is at rest (#105)', leaving && swiped && swiped.transform === 'none' && !swiped.inline && swiped.backdrop === 1, JSON.stringify({ leaving, ...swiped }));
  await p.keyboard.press('Escape'); await closed(p);

  /* opened again on the next photo while the first still folds back: paged back to it, the first is whole */
  await thumbs.nth(1).click(); await opened(p);
  const folding = await p.evaluate(async (LEAVING) => {
    const r = document.querySelector('.sg-media');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    /* four frames into the exit, or half its time if that comes first (the reduced-motion fade is 110 ms: a slow
       runner's four frames could outlast it) */
    const half = () => r.getAnimations({ subtree: true }).some((a) => a.id === 'sg-media' && a.currentTime >= a.effect.getComputedTiming().activeDuration / 2);
    for (let i = 0; i < 4 && !half(); i++) await new Promise((r) => requestAnimationFrame(() => r()));
    /* the first still folding back (the exit's own animations running) when the next is pressed: the check needs it so */
    const on = new Function(`return (${LEAVING})`)()(r);
    document.querySelectorAll('[data-demo=media] button')[2].click();
    return on;
  }, LEAVING);
  const onNext = await onPhoto(p, '3 / 6');
  await p.keyboard.press('ArrowLeft'); await onPhoto(p, '2 / 6'); const pagedBack = await stripAt(p, -1304);
  const first = await p.evaluate(() => { const l = document.querySelector('.sg-media [data-sg-slide="1"] .sg-media__dismiss'), cs = l && getComputedStyle(l); return cs && { count: document.querySelector('.sg-media__count')?.textContent, transform: cs.transform, clip: cs.clipPath, opacity: +cs.opacity }; });
  check('viewer: opened again on the next photo as the first folds back, the first is whole when paged back to (#105)',
    folding && onNext && pagedBack && first && first.count === '2 / 6' && first.transform === 'none' && first.clip === 'none' && first.opacity === 1, JSON.stringify({ folding, onNext, pagedBack, ...first }));
  await p.keyboard.press('Escape'); await closed(p);
  if (!reduced) {
    /* zoomed in, closed, and opened again as the photo eases back to 1: it goes on easing from there, not at once */
    await thumbs.nth(1).click(); await opened(p);
    await p.keyboard.press('+'); await zoomedIn(p, 1);
    /* the close's and the reopening's animations on the photo are caught as they are made and held: read at chosen
       times, not frames (on a CI runner's WebKit the first frame after the reopening came when the 220 ms ease was
       nearly done) */
    const unzoom = await p.evaluate(async (SCRUB) => {
      const scrub = new Function(`return ${SCRUB}`)();
      const f = document.querySelector('.sg-media [data-sg-slide="1"] .sg-media__frame'), s = () => new DOMMatrix(getComputedStyle(f).transform).a;
      /* kept for the reading once the reopening has ended (below) */
      window.__sgUnzoom = f;
      const made = [], held = [], animate = Element.prototype.animate;
      const caught = async (n) => { const t0 = performance.now(); while (made.length < n && performance.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 10)); return made.length >= n; };
      let at, path, kf, closing = true;
      /* the photo's: held for reading. While it closes, the viewer's others too (the exit's end would unmount it) */
      Element.prototype.animate = function (...args) {
        const a = animate.apply(this, args);
        if (this === f || (closing && this.closest?.('.sg-media'))) { a.pause(); held.push(a); if (this === f) made.push(a); }
        return a;
      };
      try {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        if (!(await caught(1))) return { missed: 'close' };
        /* a quarter into the close's ease back to 1 */
        made[0].currentTime = scrub.end([made[0]]) / 4; at = s();
        closing = false;
        document.querySelectorAll('[data-demo=media] button')[1].click();
        if (!(await caught(2))) return { missed: 'reopening', at };
        kf = scrub.describe(made[1]);
        path = scrub([made[1]], s, [0, 0.2, 0.4, 0.6, 0.8, 1]);
      } finally {
        /* the reopening cancels the exit's (idle now); whatever is still held runs on */
        Element.prototype.animate = animate; held.forEach((a) => a.playState === 'paused' && a.play());
      }
      return { at, path, kf };
    }, pw.SCRUB);
    /* until the reopening has ended (the page still), then where the photo rests */
    await settle(p, 600);
    /* the photo read must still be the open viewer's (a detached one reads as unscaled) */
    if (!unzoom.missed) unzoom.end = await p.evaluate(() => { const f = window.__sgUnzoom; return f.isConnected && f.closest('.sg-media') === document.querySelector('.sg-media') ? new DOMMatrix(getComputedStyle(f).transform).a : NaN; });
    const r3 = (x) => +x.toFixed(3);
    check('viewer: a zoomed photo opened again as it closes eases back to 1, not at once (#105)',
      /* from where the close was, down through the scales in between (a fifth of the way in it has moved, two fifths
         in it is not yet at 1), to 1 */
      !unzoom.missed && unzoom.at > 1.1 && Math.abs(unzoom.path[0] - unzoom.at) < 0.01 && unzoom.path.every((x, i) => i === 0 || x <= unzoom.path[i - 1] + 0.001)
        && unzoom.path[1] < unzoom.at - 0.02 && unzoom.path[2] > 1.005 && Math.abs(unzoom.end - 1) < 0.01,
      JSON.stringify(unzoom.missed ? unzoom : { at: r3(unzoom.at), path: unzoom.path.map(r3), end: r3(unzoom.end), kf: unzoom.kf }));
  }
});

/* ================================================================ touch: tap toggles the bars, double tap zooms, pinch (Chromium) */
test('media viewer by touch', async ({ newPage }) => {
  const q = await newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: engine !== 'firefox' });
  await go(q, 'display');
  const th = q.locator('.docs__page').getByRole('button', { name: HAN });
  await th.scrollIntoViewIfNeeded(); await settle(q, 300); await th.tap(); await opened(q);
  check('touch: tap a thumbnail opens the viewer', (await q.getByRole('dialog').count()) === 1);
  /* a single tap toggles the bars after a 300 ms timer (the window for a second tap): until they have changed, then
     still. The next tap comes after that window, so it is a tap of its own */
  const chromeIs = async (want) => { await pw.until(q, (want) => document.querySelector('.sg-media')?.dataset.chrome === want, want); await settle(q, 500); };
  await q.touchscreen.tap(195, 420); await chromeIs('hidden');
  const hidden = await q.locator('.sg-media').getAttribute('data-chrome');
  await q.touchscreen.tap(195, 420); await chromeIs('shown');
  const shown = await q.locator('.sg-media').getAttribute('data-chrome');
  check('touch: a single tap hides the bars, another shows them', hidden === 'hidden' && shown === 'shown', `${hidden} → ${shown}`);
  /* fixed: 80 ms between the two taps of a double tap */
  await q.touchscreen.tap(195, 420); await q.waitForTimeout(80); await q.touchscreen.tap(195, 420); await zoomedIn(q, 0);
  const zs = await q.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.sg-media [data-sg-slide="0"] .sg-media__frame')).transform).a);
  check('touch: a double tap zooms', Math.abs(zs - 2.5) < 0.05, zs.toFixed(2));
  await q.keyboard.press('0'); const reset = await unzoomed(q, 0);
  if (engine === 'chromium') {
    const cdp = await q.context().newCDPSession(q);
    const pt = (id, x, y) => ({ x, y, id, radiusX: 1, radiusY: 1, force: 1 });
    /* fixed: the fingers' pace, 16 ms a step; the scale is read before they lift, on purpose */
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(0, 160, 420), pt(1, 230, 420)] });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(0, 160 - i * 8, 420), pt(1, 230 + i * 8, 420)] }); await q.waitForTimeout(16); }
    const during = await q.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.sg-media [data-sg-slide="0"] .sg-media__frame')).transform).a);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settle(q, 600);
    check('touch (Chromium): pinching apart zooms with the fingers', reset && during > 1.8 && during < 3.4, `scale ${during.toFixed(2)} (fingers 70 → 230 px)${reset ? '' : '; not reset to 1 before'}`);
  }
  await q.keyboard.press('0'); await unzoomed(q, 0);
  /* the side buttons are not drawn on a touch screen (a swipe pages), but a screen reader, whose gestures take the
     place of the swipe, still finds them, and the keyboard reaches them and shows them */
  {
    const next = q.locator('.sg-media').getByRole('button', { name: NEXT, exact: true });
    const drawn = () => next.evaluate((e) => getComputedStyle(e).display !== 'none' && getComputedStyle(e).clipPath === 'none');
    const rest = await drawn(), named = (await next.count()) === 1;
    let reached = false;
    await q.locator('.sg-media').getByRole('button', { name: CLOSE, exact: true }).focus();
    for (let i = 0; i < 4 && !reached; i++) { await q.keyboard.press(TAB); reached = await next.evaluate((e) => e === document.activeElement); }
    check('touch: the side buttons are not drawn, yet stay for screen readers and show when the keyboard reaches them', !rest && named && reached && await drawn(), JSON.stringify({ rest, named, reached }));
  }
});

/* ================================================================ axe on the open viewer */
test('axe on the open viewer', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'display');
  const axe = readFileSync(new URL('../../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
  await p.locator('.docs__page').getByRole('button', { name: HAN }).click(); await opened(p);
  await p.addScriptTag({ content: axe });
  const v = await p.evaluate(async () => {
    const root = document.querySelector('.sg-media');
    if (!root) return ['no open viewer'];
    return (await window.axe.run(root, { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes[0]?.target}`);
  });
  check('axe: the open viewer has no serious or critical violations', v.length === 0, v.join(' | '));
});

/* ================================================================ list rows: hidden rows and separators (#117) */
test('list rows: hidden rows and separators', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'lists');
  /* rows grouped by their parent (a List's li rows; a ChoiceList's div rows where one is open): a row has a
     separator when the element right before it is a row and an earlier row of its group is shown; a hidden row
     takes no space */
  const groups = () => p.evaluate(() => [...new Set([...document.querySelectorAll('.sg-list-row')].map((r) => r.parentElement))].map((g) => [...g.children].map((r) => ({
    row: r.classList.contains('sg-list-row'), hidden: r.hidden, h: r.getBoundingClientRect().height, off: g.classList.contains('sg-list--no-separators'),
    line: r.classList.contains('sg-list-row') && getComputedStyle(r, '::before').content !== 'none',
  }))));
  const want = (g) => g.map((r, i) => {
    if (!r.row || r.hidden || r.off || i === 0 || !g[i - 1].row) return false;
    return g.slice(0, i).some((q) => q.row && !q.hidden);
  });
  const same = (gs) => gs.length > 0 && gs.every((g) => g.every((r, i) => r.line === want(g)[i]));
  const before = await groups();
  check('list: each row after another has a separator, the first none', before.flat().filter((r) => r.row).length > 3 && same(before), `${before.length} groups`);
  /* the settings list of the nav stack: Profile (action), Notifications (plain), Appearance (action), Offline maps */
  const settings = (hide) => p.evaluate((hide) => {
    const rows = [...document.querySelector('[data-demo="nav-stack"] .sg-list').children];
    rows.forEach((r, i) => { r.hidden = hide.includes(i); });
    return rows.map((r) => ({ action: !!r.querySelector('.sg-list-item--action'), hidden: r.hidden, h: r.getBoundingClientRect().height, line: getComputedStyle(r, '::before').content !== 'none' }));
  }, hide);
  const lead = await settings([0, 1]);
  check('list: hidden leading rows (action and plain) take no space; the first row shown has no line, the next one has',
    lead[0].action && !lead[1].action && lead[0].h === 0 && lead[1].h === 0 && !lead[2].line && lead[3].line, JSON.stringify(lead));
  const mid = await settings([2]);
  check('list: a hidden middle row takes no space; the rows around it keep their lines', mid[2].h === 0 && mid[1].line && mid[3].line && !mid[0].line, JSON.stringify(mid));
  const last = await settings([3]);
  check('list: a hidden last row takes no space; the rows before it keep their lines', last[3].h === 0 && last[1].line && last[2].line && !last[0].line, JSON.stringify(last));
  await settings([]);
  const after = await groups();
  check('list: with nothing hidden, the lines are as before', after.length === before.length && same(after));
});

/* ================================================================ list: compact rows, no separators, the selected row (#124) */
test('list: compact rows, no separators, the selected row', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'lists');
  const page = p.locator('.docs__page');
  const read = (demo) => p.evaluate((demo) => {
    const list = document.querySelector(`[data-demo="${demo}"] .sg-list`);
    return [...list.children].map((li) => {
      const item = li.querySelector('.sg-list-item') ?? li, check = item.querySelector('.sg-list-item__check');
      const title = item.querySelector('.sg-list-item__title').getBoundingClientRect(), trail = item.querySelector('.sg-list-item__trailing')?.getBoundingClientRect();
      return {
        h: Math.round(li.getBoundingClientRect().height * 100) / 100, line: getComputedStyle(li, '::before').content !== 'none',
        current: item.getAttribute('aria-current'), check: check ? Number(getComputedStyle(check).opacity) : null,
        titleW: Math.round(title.width * 100) / 100, trailX: trail ? Math.round(trail.left * 100) / 100 : null,
        size: getComputedStyle(item.querySelector('.sg-list-item__title')).fontSize,
      };
    });
  }, demo);
  /* until row `i` of a demo is the current one, then still */
  const current = async (demo, i) => { await pw.until(p, ([demo, i]) => document.querySelectorAll(`[data-demo="${demo}"] .sg-list-item`)[i]?.getAttribute('aria-current') === 'true', [demo, i]); await settle(p, 400); };
  const steps = await read('list-steps');
  /* title and subtitle: 6 + 20 + 18 + 6 */
  check('list compact: rows with a subtitle are 50 px, the title in the item text role (15 px)', steps.length > 1 && steps.every((r) => r.h === 50 && r.size === '15px'), JSON.stringify(steps.map((r) => [r.h, r.size])));
  check('list separators={false}: no hairline between the rows', steps.length > 1 && steps.every((r) => !r.line));
  check('list selected: one row is aria-current="true" and shows its check; the others keep it hidden',
    steps.filter((r) => r.current === 'true').length === 1 && steps.every((r) => (r.current === 'true' ? r.check === 1 : r.check === 0)), JSON.stringify(steps.map((r) => [r.current, r.check])));
  /* (#609) --sg-list-inset: 0px in a card: the rows' text starts at the heading, the rows reach the card's sides */
  const inset = await page.locator('[data-demo="list-steps"]').evaluate((d) => {
    const x = (s) => d.querySelector(s).getBoundingClientRect(), row = x('.sg-list-item'), card = x('.sg-card');
    return [x('.sg-list-item__title').left - x('h3').left, row.left - card.left, row.right - card.right].map((n) => +n.toFixed(1));
  });
  check('list plain in a card, --sg-list-inset 0px: the titles line up with the heading, the rows reach the card\'s sides', inset.every((n) => Math.abs(n) < 0.6), JSON.stringify(inset));
  const runs = await read('list-compact');
  check('list compact: a title-only row is 36 px, and the hairlines stay by default', runs.length > 1 && runs.every((r) => r.h === 36) && runs.slice(1).every((r) => r.line) && !runs[0].line, JSON.stringify(runs.map((r) => r.h)));
  /* pressing another row moves the selection; nothing moves sideways: the check's room is kept on every row */
  const step = page.locator('[data-demo="list-steps"] .sg-list-item');
  await step.nth(3).click(); await current('list-steps', 3);
  const after = await read('list-steps');
  check('list selected: pressing a row makes it the current one, and the shown text follows',
    after[3].current === 'true' && after.filter((r) => r.current).length === 1 && after.every((r) => r.check === (r.current ? 1 : 0))
    && /2\.8/.test(await page.locator('[data-demo="list-steps-shown"]').innerText()), JSON.stringify(after.map((r) => [r.current, r.check])));
  check('list selected: the titles and trailing details keep their widths and places', after.length === steps.length && after.every((r, i) => r.titleW === steps[i].titleW && r.trailX === steps[i].trailX));
  /* the check grows in and the old one shrinks out over frames (only fades with reduced motion), not at once */
  /* the two checks' transitions are taken in the commit that moves the selection and held at chosen times (on a CI
     runner's WebKit, frames 50 ms and more apart missed the fast fade's middle) */
  const CHECKS = `() => [...document.querySelectorAll('[data-demo="list-steps"] .sg-list-item__check')].filter((_, i) => i === 1 || i === 3)`;
  const READ_CHECKS = `(checks) => checks.map((c) => { const s = getComputedStyle(c); return [Number(s.opacity), s.transform]; })`;
  const fx = await p.evaluate(async ({ SCRUB, CHECKS, READ_CHECKS }) => {
    const scrub = new Function(`return ${SCRUB}`)();
    const checks = new Function(`return (${CHECKS})`)()(), readOf = new Function(`return (${READ_CHECKS})`)(), read = () => readOf(checks);
    const got = await new Promise((res) => {
      /* each check's own transitions, once both have them (getAnimations flushes the style, which starts them) */
      const take = () => { const a = checks.map((c) => c.getAnimations()); if (a.every((x) => x.length)) { mo.disconnect(); clearTimeout(cap); a.flat().forEach((x) => x.pause()); res(a.flat()); } };
      const mo = new MutationObserver(take);
      const cap = setTimeout(() => { mo.disconnect(); res(null); }, 3000);
      checks.forEach((c) => mo.observe(c, { attributes: true }));
      document.querySelectorAll('[data-demo="list-steps"] .sg-list-item')[1].click();
    });
    if (!got) return { missed: true };
    let seq;
    try { seq = scrub(got, read, Array.from({ length: 21 }, (_, i) => i / 20)); } finally { got.forEach((a) => a.playState === 'paused' && a.play()); }
    return { seq, ms: Math.round(scrub.end(got)) };
  }, { SCRUB: pw.SCRUB, CHECKS, READ_CHECKS });
  /* until the transitions have ended (the page still), then where the checks rest */
  await settle(p, 600);
  fx.end = await p.evaluate(({ CHECKS, READ_CHECKS }) => new Function(`return (${READ_CHECKS})`)()(new Function(`return (${CHECKS})`)()()), { CHECKS, READ_CHECKS });
  const seq = fx.seq ?? [];
  const mid = (k) => seq.some((f) => f[k][0] > 0.02 && f[k][0] < 0.98);
  /* a scale between the hidden one (0.5) and whole: the scale moves too, not only the fade */
  const scaledAt = (k) => seq.some((f) => { const a = f[k][1] === 'none' ? 1 : Number(/^matrix\(([^,]+)/.exec(f[k][1])?.[1]); return a > 0.55 && a < 0.95; });
  check('list selected: the new check fades in and the old one out over time' + (reduced ? ' (reduced motion: no scale)' : ', each scaling'),
    !fx.missed && mid(0) && mid(1) && (reduced ? !scaledAt(0) && !scaledAt(1) : scaledAt(0) && scaledAt(1)) && fx.end[0][0] === 1 && fx.end[1][0] === 0,
    fx.missed ? `no transitions on both checks within 3 s; then ${JSON.stringify(fx.end)}` : `over ${fx.ms} ms; at its middle ${JSON.stringify(seq[10])}`);
  await page.locator('[data-demo="list-compact"] .sg-list-item').nth(0).click(); await current('list-compact', 0);
  const runs2 = await read('list-compact');
  check('list selected with a trailing detail: the detail does not move when the selection does, and only the new row shows its check',
    runs2.length === runs.length && runs2.every((r, i) => r.trailX === runs[i].trailX && r.check === (r.current ? 1 : 0)) && runs2[0].current === 'true' && runs2[1].current === null, JSON.stringify(runs2.map((r) => [r.trailX, r.current, r.check])));
  /* the state on the button (what assistive technology reads), not an announcement: search_docs, by its 0.4 s, the
     row the motion check above pressed last */
  const shownStep = page.locator('[data-demo="list-steps"]').getByRole('button', { name: /0\.4/ });
  check('list selected: aria-current="true" is on the pressed button itself', await shownStep.getAttribute('aria-current') === 'true');
});

/* ================================================================ tab bar: a badged tab is named label first, then the count */
test('tab bar: badged tab names', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'navigation');
  const names = await p.evaluate(() => [...document.querySelectorAll('.sg-tabbar [role="tab"]')].filter((t) => t.querySelector('.sg-badge')).map((t) => t.querySelector('.sg-tabbar__label').textContent + '|' + t.querySelector('.sg-badge').textContent));
  const named = [];
  for (const n of names) { const [label, count] = n.split('|'); named.push(await p.getByRole('tab', { name: `${label} ${count}`, exact: true }).count()); }
  check('tab bar: a tab with a badge is named by its label, then its count, as two words ("저장 3")', names.length > 0 && named.every((c) => c >= 1), JSON.stringify({ names, named }));
});
