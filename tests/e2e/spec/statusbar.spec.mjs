// StatusBar (#27) on the docs' navigation page: a 32 px opaque bar with a hairline on its top edge, a region named
// "상태 표시줄" that is not live; the children at the start and the trailing group at the end, a 24 px target for each
// button; dividers in the middle of the gaps inside each group and none between the groups, 12 px or the bar's whole
// height (a strong line in high contrast); at phone width the short items keep their text while the longest gives way, and the bar scrolls nothing;
// squeezed further, the bar scrolls sideways, its track a tab stop that the arrows scroll, and a button reached by Tab
// is scrolled into view clear of the faded ends; the model menu
// opens above its button and Escape takes the focus back to it; right to left mirrors the groups.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/statusbar.spec.mjs; or by hand against a served docs build, a case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/statusbar -g 'phone width, en'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own language, as the suite did, and a test that
//   reads the bar's colours or names a theme leaves Q's theme and transparency out)
// covers: navigation   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: StatusBar, StatusItem, StatusButton   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each language it went through at phone width); the checks are the suite's own lines,
// with the same names. Each test names its language, as the suite did, whatever E2E_LANG says. The suite's fixed
// waits are all removed: after opening (300 ms), a choice in the demo (100), the menu opening or closing (400, 300),
// a change of direction (100), the track's arrow scroll and its reset (600, 200) and a Tab that scrolls a button into
// view (500), the page is read once it is quiet (pw.quiet: no motion, write or scroll for two frames); the arrow
// keys' glide, which keeps fractional positions, once the track has come as far as the check asks (3 s at most) and
// then quiet. The browser is launched as the suite launched it (in Firefox, the docs' port let through), one per
// worker. The page errors of every test are checked together at the end of the run (line-reporter.mjs).
import { test as base, check, withQ, engine, launch, pw, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

/* the browser as the suite launched it: in Firefox the docs' port let through, whatever port it is served on */
const test = base.extend({
  browser: [async ({}, use) => {
    const b = await launch(engine === 'firefox' ? { firefoxUserPrefs: { 'network.security.ports.banned.override': pw.PORT } } : {});
    await use(b);
    await b.close();
  }, { scope: 'worker', timeout: 0 }],
});

/* a test that reads the bar's colours or names its theme: Q's theme and transparency left out */
const PAINT = ['mode', 'hc', 'rt'];
const DEMO = '[data-demo="status-bar"]';
const open = async (newPage, q = 'lang=ko', opts = {}, drop = []) => {
  const p = await newPage({ viewport: { width: 1280, height: 1000 }, ...opts });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/navigation/status-bar`);
  await p.locator(DEMO).waitFor();
  await p.locator(DEMO).scrollIntoViewIfNeeded();
  await pw.quiet(p);
  return p;
};
/* the bar's geometry: its box, each child's box and text as drawn, the dividers before them */
const geo = (p) => p.evaluate((sel) => {
  const bar = document.querySelector(`${sel} .sg-statusbar`), track = bar.querySelector('.sg-statusbar__track'), br = bar.getBoundingClientRect(), cs = getComputedStyle(bar);
  return {
    h: br.height, left: br.left, right: br.right, sw: track.scrollWidth - track.clientWidth, sh: track.scrollHeight - track.clientHeight, fade: [track.hasAttribute('data-sg-more-start'), track.hasAttribute('data-sg-more-end')], tab: track.getAttribute('tabindex'), line: cs.boxShadow, bg: cs.backgroundColor,
    name: bar.getAttribute('aria-label'), role: bar.getAttribute('role'), live: bar.getAttribute('aria-live'),
    top: br.top, bottom: br.bottom,
    kids: [...track.children].map((c) => {
      const r = c.getBoundingClientRect(), t = c.querySelector('.sg-statusbar__text'), d = getComputedStyle(c, '::before');
      return { cls: c.className, l: r.left, r: r.right, w: r.width, h: r.height, cut: t ? t.scrollWidth > t.clientWidth : false, tw: t ? t.clientWidth : 0,
        div: d.content !== 'none' && d.content !== 'normal' ? { x: r.left + parseFloat(d.insetInlineStart || d.left), c: d.backgroundColor, h: parseFloat(d.height), top: r.top + parseFloat(d.top) + parseFloat(d.marginTop) } : null };
    }),
  };
}, DEMO);
/* Tab as a keyboard user presses it (WebKit on macOS reaches buttons by Option+Tab), until the button with that
   data-case has the focus; an overflowing track is a stop of its own on the way */
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
const tabTo = async (p, id, most = 5) => {
  for (let i = 0; i < most; i++) { await p.keyboard.press(TAB); if (await p.evaluate((n) => document.activeElement?.getAttribute('data-case') === n, id)) return true; }
  return false;
};
const between = (k, i) => (k[i - 1].r + k[i].l) / 2;

/* ---- the bar, its name, its groups and its buttons */
test('the bar, its name, its groups and its buttons', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko', {}, PAINT);
  const g = await geo(p);
  check('a 32 px bar, opaque, with a hairline on its top edge', g.h === 32 && /^rgb\(/.test(g.bg) && /inset/.test(g.line) && / 1px/.test(g.line), `${g.h} ${g.bg} ${g.line}`);
  check('wide: nothing scrolls, no end fades, the track is no tab stop', g.sw === 0 && !g.fade[0] && !g.fade[1] && g.tab === null, JSON.stringify([g.sw, g.fade, g.tab]));
  check('a region named “상태 표시줄”, not live', g.role === 'region' && g.name === words('ko-KR').statusBar && g.live === null, `${g.role} ${g.name} ${g.live}`);
  const btns = g.kids.filter((k) => k.cls.includes('button'));
  check('the trailing group sits at the end of the bar, 8 px in', Math.abs(g.right - 8 - g.kids.at(-1).r) < 1, `${g.right} ${g.kids.at(-1).r}`);
  check('each button is at least 24 × 24', btns.length === 2 && btns.every((k) => k.w >= 24 && k.h >= 24), btns.map((k) => `${k.w}x${k.h}`).join(' '));
  const sp = g.kids.findIndex((k) => k.cls.includes('spacer'));
  const divs = g.kids.map((k, i) => [i, k.div]).filter(([, d]) => d);
  check('dividers: one in the middle of each gap inside a group, none at a group’s start',
    divs.length === g.kids.length - 3 && divs.every(([i, d]) => i !== sp && i !== sp + 1 && i > 0 && Math.abs(d.x - between(g.kids, i)) <= 1),
    JSON.stringify(divs.map(([i, d]) => [i, Math.round(d.x - between(g.kids, i))])));
  check('short dividers: 12 px, in the middle of the bar', divs.every(([, d]) => d.h === 12 && Math.abs(d.top + 6 - (g.top + g.bottom) / 2) <= 0.5), JSON.stringify(divs.map(([, d]) => [d.h, d.top])));
  /* full height: from edge to edge of the bar (it clips the rest) */
  await hook(p.locator(DEMO), 'radio', 'full').click(); await pw.quiet(p);
  const full = await geo(p), fd = full.kids.map((k) => k.div).filter(Boolean);
  check('full-height dividers: they reach both edges of the bar, in the same places, and add no scroll range', full.sh === 0 && fd.length === divs.length && fd.every((d) => Math.abs(d.top - full.top) <= 0.5 && Math.abs(d.top + d.h - full.bottom) <= 0.5),
    JSON.stringify(fd.map((d) => [d.top, d.h])));
  /* none takes them away */
  await hook(p.locator(DEMO), 'radio', 'none').click(); await pw.quiet(p);
  const off = await geo(p);
  check('dividers off: no lines', off.kids.every((k) => !k.div));
  /* Tab order: the two buttons, start to end; the menu opens above its button; Escape gives the focus back */
  const model = hook(p.locator(DEMO), 'button', 'model');
  await model.focus(); await p.keyboard.press('Enter'); await pw.quiet(p);
  const m = await p.evaluate(() => { const menu = document.querySelector('[role="menu"]'); return menu && menu.getBoundingClientRect().bottom; });
  const mb = await model.boundingBox();
  check('the model menu opens above its button', m !== null && m <= mb.y, `${m} ${mb.y}`);
  await p.keyboard.press('Escape'); await pw.quiet(p);
  check('Escape gives the focus back to the button', await model.evaluate((e) => e === document.activeElement));
  await p.keyboard.press(TAB);
  check('Tab goes on to the next button', await p.evaluate(() => document.activeElement?.getAttribute('data-case')) === 'notifications');
});

/* ---- right to left: the groups mirror */
test('right to left', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko');
  await p.evaluate((sel) => { document.querySelector(`${sel} .sg-statusbar`).dir = 'rtl'; }, DEMO); await pw.quiet(p);
  const g = await geo(p);
  check('right to left: the children start at the right, the trailing group at the left', Math.abs(g.right - 8 - g.kids[0].r) < 1 && Math.abs(g.left + 8 - g.kids.at(-1).l) < 1, `${g.kids[0].r} ${g.kids.at(-1).l}`);
});

/* ---- phone width: the short items keep their text, the longest gives way; nothing scrolls */
for (const lang of ['ko', 'en']) {
  test(`phone width, ${lang}`, async ({ newPage }) => {
    const p = await open(newPage, `lang=${lang}`, { viewport: { width: 390, height: 844 } });
    const g = await geo(p);
    const items = g.kids.filter((k) => k.cls.startsWith('sg-statusbar__item'));
    check(`${lang} at 390 px: the bar fits (no sideways scroll)`, g.sw === 0, `${g.sw}`);
    /* the text itself: three characters' room (two Korean syllables and the ellipsis), at the caption's 12 px */
    check(`${lang} at 390 px: a shrunk text keeps three characters' room`, items.every((k) => !k.cut || k.tw >= (lang === 'ko' ? 35 : 29)), items.map((k) => `${Math.round(k.tw)}${k.cut ? '…' : ''}`).join(' '));
    /* #610 R-133 */
    const m = await hook(p.locator(DEMO), 'button', 'model').evaluate((b) => { const i = b.querySelector('.sg-statusbar__icon').getBoundingClientRect(), r = b.getBoundingClientRect(); return { w: r.width, off: Math.abs(i.left + i.right - r.left - r.right) / 2, words: b.querySelector('.sg-statusbar__text').clientWidth, title: b.title, text: b.textContent }; });
    const named = await p.locator(DEMO).getByRole('button', { name: m.text, exact: true }).count();
    check(`${lang} at 390 px: a setting with an icon shows it alone, centred, still named and titled by its words`, m.w === 24 && m.off < 0.6 && m.words <= 1 && m.text.length > 1 && m.title === m.text && named === 1, JSON.stringify({ ...m, named }));
    if (lang === 'ko') check('ko at 390 px: “연결됨” keeps all of its text while the long item gives way', !items[0].cut && items[1].cut, items.map((k) => k.cut).join(' '));
  });
}

/* ---- squeezed further: the bar scrolls sideways, a button reached by Tab comes fully into view */
test('squeezed further: the bar scrolls sideways', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko', { viewport: { width: 260, height: 700 } });
  const g = await geo(p);
  check('at 260 px the bar scrolls sideways rather than cutting a button off; the end fades, the track takes the focus', g.sw > 0 && g.fade[1] && !g.fade[0] && g.tab === '0', JSON.stringify([g.sw, g.fade, g.tab]));
  /* the text-only part scrolls from the keyboard: the track is a tab stop, and an arrow moves it */
  await p.locator(DEMO).getByRole('radio', { checked: true }).focus();
  let atTrack = false;
  for (let i = 0; i < 3 && !atTrack; i++) { await p.keyboard.press(TAB); atTrack = await p.evaluate(() => document.activeElement?.classList.contains('sg-statusbar__track')); }
  /* two presses at once add up (40 px each), as far as the end allows */
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
  /* the glide at its end (3 s at most: it keeps fractional positions, so a still rounded scrollLeft is no end), then
     the page still */
  await pw.until(p, (sel) => { const t = document.querySelector(`${sel} .sg-statusbar__track`); return t.scrollLeft >= Math.min(80, t.scrollWidth - t.clientWidth) - 1; }, DEMO); await pw.quiet(p);
  const [sl, max] = await p.evaluate((sel) => { const t = document.querySelector(`${sel} .sg-statusbar__track`); return [t.scrollLeft, t.scrollWidth - t.clientWidth]; }, DEMO);
  check('the overflowing track takes the focus by Tab and scrolls by the arrow keys, presses adding up', atTrack && sl >= Math.min(80, max) - 1, `${atTrack} ${sl} of ${max}`);
  await p.evaluate((sel) => { document.querySelector(`${sel} .sg-statusbar__track`).scrollLeft = 0; }, DEMO); await pw.quiet(p);
  /* a button in the middle, reached by Tab, is brought clear of the faded ends */
  /* the reveal waits a frame after the focus and then glides, which a still page two frames on can miss on a slow
     runner (it read the button where Tab left it): wait for the named button to be inside the track and clear of a
     faded end, 3 s at most (how soon is not what is checked here), then for the page to be still, and read it again */
  const clear = ([sel, name, asking]) => { const t = document.querySelector(`${sel} .sg-statusbar__track`), tr = t.getBoundingClientRect(), f = document.activeElement, a = f.getBoundingClientRect();
    const m = { name: f.getAttribute('data-case'), a: [a.left, a.right], t: [tr.left, tr.right], s: t.hasAttribute('data-sg-more-start'), e: t.hasAttribute('data-sg-more-end'), sl: t.scrollLeft };
    const ok = m.name === name && m.a[0] >= m.t[0] - 1 && m.a[1] <= m.t[1] + 1 && (!m.s || m.a[0] >= m.t[0] + 24 - 1) && (!m.e || m.a[1] <= m.t[1] - 24 + 1);
    return asking ? ok : { ...m, ok }; };
  await tabTo(p, 'model');
  const came = await pw.until(p, clear, [DEMO, 'model', true]); await pw.quiet(p);
  const m = await p.evaluate(clear, [DEMO, 'model', false]);
  check('a button reached by Tab sits clear of a faded end', came && m.ok, JSON.stringify(m));
  /* the last button: the same wait, for it to be inside the bar */
  const inBar = ([sel, name]) => { const bar = document.querySelector(`${sel} .sg-statusbar`).getBoundingClientRect(), f = document.activeElement, a = f.getBoundingClientRect(); return { a: [a.left, a.right], bar: [bar.left, bar.right], name: f.getAttribute('data-case') }; };
  await tabTo(p, 'notifications');
  const came2 = await pw.until(p, (x) => { const bar = document.querySelector(`${x[0]} .sg-statusbar`).getBoundingClientRect(), f = document.activeElement, a = f.getBoundingClientRect(); return f.getAttribute('data-case') === x[1] && a.left >= bar.left && a.right <= bar.right; }, [DEMO, 'notifications']); await pw.quiet(p);
  const r = await p.evaluate(inBar, [DEMO, 'notifications']);
  check('the last button, reached by Tab, is fully in view', came2 && r.name === 'notifications' && r.a[0] >= r.bar[0] && r.a[1] <= r.bar[1], JSON.stringify(r));
});

/* ---- high contrast: the strong line, top and dividers */
test('high contrast: the strong line', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko&mode=dark&hc=1', {}, PAINT);
  /* the strong separator as the bar's own theme resolves it */
  const [line, probe] = await p.evaluate((sel) => { const bar = document.querySelector(`${sel} .sg-statusbar`), e = document.createElement('i');
    e.style.color = 'var(--sg-separator-strong)'; bar.append(e); const c = getComputedStyle(e).color; e.remove(); return [getComputedStyle(bar).boxShadow, c]; }, DEMO);
  const g = await geo(p);
  const div = g.kids.find((k) => k.div).div.c;
  check('high contrast: the top line and the dividers are the strong separator', line.includes(probe) && div === probe, `${line} / ${div} / ${probe}`);
});

/* ---- forced colours: the bar keeps an edge, a button its border */
test('forced colours: the bar\'s edge, the buttons, the dividers', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko', { forcedColors: 'active' }, PAINT);
  const [top, btn] = await p.evaluate((sel) => [getComputedStyle(document.querySelector(`${sel} .sg-statusbar`)).borderTopWidth, getComputedStyle(document.querySelector(`${sel} .sg-statusbar button`)).borderTopWidth], DEMO);
  check('forced colours: the bar’s top edge and the buttons are drawn', top === '1px' && btn === '1px', `${top} ${btn}`);
  /* high contrast under forced colours: the dividers keep the system colour */
  const q = await open(newPage, 'lang=ko&mode=dark&hc=1', { forcedColors: 'active' }, PAINT);
  const [div, text] = await q.evaluate((sel) => { const k = document.querySelector(`${sel} .sg-statusbar__track`).children[1], e = document.createElement('i');
    e.style.color = 'CanvasText'; k.append(e); const c = getComputedStyle(e).color; e.remove(); return [getComputedStyle(k, '::before').backgroundColor, c]; }, DEMO);
  check('forced colours with high contrast: the dividers are drawn in CanvasText', div === text, `${div} ${text}`);
});
