// The small parts no other suite checks, each on a docs page that shows it:
//   CardMedia (Lists, the place card): an image the card's full width at 16:10, its picture loaded, decorative
//     (alt "") inside a card that is one button.
//   ScrollFade (Navigation): with the list scrolled, a 28 px fade held across each end of the scrolling area over the
//     rows, from the page's background to transparent, hidden from assistive technology and letting presses through;
//     each end's switch removes its fade and brings it back without moving the list; the scrolling area is a named
//     region that takes focus.
//   BadgeAnchor (Lists): the badge straddles the top-right corner of what it marks and does not widen it.
//   CardHeader (Dashboard, the daily chart's card): at 1280 and 390 px, the title is a heading (h3) at the start, the
//     description under it, and the actions (its metric control, shown) at the end, without covering the title or
//     overflowing the header or the card.
//   IntervalPlot (Charts): on the 150 px, 0–5 track the reference tick is at 2 and each point at the mean its row
//     shows, inside its interval, which lies on the track; the demo's plots, unnamed, are hidden from assistive
//     technology.
//   MenuLabel and MenuSeparator (Overlays, the 길찾기 menu): the label ("이동 수단", presentation) comes first and the
//     separator (a thin line across the menu) between the items, neither taking focus; ↓ goes through the items in
//     order and wraps.
//   MenuRadioGroup (the same menu): the three travel modes are menuitemradio in a group named by its label, exactly
//     one checked and showing the check mark, the item after the separator outside it; choosing another (Enter)
//     closes the menu, and opened again, that one is the checked one.
//   The docs app: with ?prefetch=1, every page's code is fetched once the first page is up, and a page opened then
//     draws at once, without the empty page shown while code loads.
//   MotionScope (Motion): each column carries its personality in a wrapper without a box (display: contents), its
//     snappy spring as long as that personality makes it (calm < lively < playful); a menu opened in the playful
//     column is portalled with that personality.
// usage: node tests/e2e/parts.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: foundation, controls, layout, navigation, overlays, data
// components: BadgeAnchor, CardHeader, CardMedia, IntervalPlot, MenuLabel, MenuRadioGroup, MenuSeparator, MotionScope, ScrollFade   (for `pnpm e2e:affected`)
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const errs = [];
const open = async (route, { width = 1280, q = 'rm=1' } = {}) => {
  const p = await b.newPage({ viewport: { width, height: 900 } });
  p.on('pageerror', (e) => errs.push(`${route}: ${e.message}`));
  await p.goto(`${pw.ORIGIN}/?lang=ko&${q}#/${route}`);
  await p.waitForSelector('main .docs__page > *');
  await p.evaluate(() => document.fonts.ready);
  return p;
};

/* ---- CardMedia ---- */
{
  const p = await open('lists');
  const img = p.locator('.docs__page .sg-card').filter({ hasText: '노을 언덕' }).locator('.sg-card__media');
  await img.waitFor();
  await img.evaluate((i) => i.decode?.().catch(() => {}));
  const r = await img.evaluate((i) => {
    const b = i.getBoundingClientRect(), card = i.closest('.sg-card').getBoundingClientRect();
    return { tag: i.tagName, w: b.width, h: b.height, card: card.width, alt: i.getAttribute('alt'), natural: i.naturalWidth, fit: getComputedStyle(i).objectFit, button: i.closest('.sg-card').matches('button, [role=button]') };
  });
  ok('card media: an image', r.tag === 'IMG', r.tag);
  ok('card media: the card\'s full width', Math.abs(r.w - r.card) < 1, `${r.w.toFixed(1)} of ${r.card.toFixed(1)}`);
  ok('card media: 16:10, filled (object-fit: cover)', Math.abs(r.w / r.h - 1.6) < 0.02 && r.fit === 'cover', `${(r.w / r.h).toFixed(3)} ${r.fit}`);
  ok('card media: the picture loaded', r.natural > 0, `${r.natural}`);
  ok('card media: decorative in a card that is one button (alt "")', r.alt === '' && r.button, `alt "${r.alt}", button ${r.button}`);
  await p.close();
}

/* ---- ScrollFade ---- */
{
  const p = await open('navigation');
  const demo = p.locator('[data-demo="scroll-fade"]');
  await demo.scrollIntoViewIfNeeded();
  const screen = demo.locator('[data-scroll="scroll-fade"]');
  await screen.evaluate((e) => { e.scrollTop = 160; });
  await p.waitForFunction(() => document.querySelector('[data-scroll="scroll-fade"]')?.scrollTop >= 150);
  /* each fade: where it sits in the scrolling area, its gradient's ends against the page's background, and a row's
     place (a fade must not move the list) */
  const read = () => screen.evaluate((e) => {
    const sb = e.getBoundingClientRect();
    const probe = document.createElement('span'); probe.style.color = 'var(--sg-bg)'; e.appendChild(probe); const bg = getComputedStyle(probe).color; probe.remove();
    const fade = (edge) => {
      const f = e.querySelector(`.sg-scroll-fade--${edge}`); if (!f) return null;
      const fb = f.getBoundingClientRect(), cs = getComputedStyle(f);
      const stops = cs.backgroundImage.match(/(rgba?|color)\([^)]*\)/g) ?? [];
      const rows = [...e.querySelectorAll('.sg-list-item, li')].filter((r) => { const b = r.getBoundingClientRect(); return b.top < fb.bottom && b.bottom > fb.top; });
      return { off: edge === 'top' ? fb.top - sb.top : sb.bottom - fb.bottom, h: fb.height, w: fb.width - e.clientWidth, first: stops[0], last: stops.at(-1),
        opacity: +cs.opacity, hidden: f.getAttribute('aria-hidden'), events: cs.pointerEvents, over: rows.length > 0 };
    };
    const row = e.querySelector('.sg-list-item, li').getBoundingClientRect().top - sb.top;
    return { top: fade('top'), bottom: fade('bottom'), bg, scroll: e.scrollTop, row };
  });
  const clear = (c) => /rgba\([^)]*,\s*0\)|\/\s*0\)|transparent/.test(c ?? '');
  const on = await read();
  for (const edge of ['top', 'bottom']) {
    const f = on[edge];
    ok(`scroll fade (${edge}): held at that edge of the scrolling area as it scrolls`, f && Math.abs(f.off) < 1, f && `${f.off.toFixed(1)} px`);
    ok(`scroll fade (${edge}): across the area, 28 px tall, over the rows`, f && Math.abs(f.w) < 1 && Math.abs(f.h - 28) < 1 && f.over, f && `w ${f.w.toFixed(1)} h ${f.h} over ${f.over}`);
    ok(`scroll fade (${edge}): from the page's background to clear, shown`, f && f.first === on.bg && clear(f.last) && f.opacity > 0.9, f && `${f.first} → ${f.last} (page ${on.bg}), opacity ${f.opacity}`);
    ok(`scroll fade (${edge}): hidden from assistive technology, letting presses through`, f && f.hidden === 'true' && f.events === 'none', f && `${f.hidden} ${f.events}`);
  }
  ok('scroll fade: the scrolling area takes the focus, named', await screen.evaluate((e) => e.tabIndex === 0 && e.getAttribute('role') === 'region' && !!e.getAttribute('aria-label')));
  /* each switch takes its own edge's fade away and brings it back, the list where it was */
  for (const [edge, name] of [['top', '위쪽 페이드'], ['bottom', '아래쪽 페이드']]) {
    const sw = p.getByRole('switch', { name });
    await sw.click();
    await p.waitForFunction((edge) => !document.querySelector(`[data-scroll="scroll-fade"] .sg-scroll-fade--${edge}`), edge);
    const off = await read();
    ok(`scroll fade (${edge}): its switch takes it away, and only it`, off[edge] === null && off[edge === 'top' ? 'bottom' : 'top'] !== null && (await sw.getAttribute('aria-checked')) === 'false');
    ok(`scroll fade (${edge}): the list does not move without it`, off.scroll === on.scroll && Math.abs(off.row - on.row) < 0.5, `scroll ${on.scroll}→${off.scroll}, row ${on.row.toFixed(1)}→${off.row.toFixed(1)}`);
    await sw.click();
    await p.waitForFunction((edge) => !!document.querySelector(`[data-scroll="scroll-fade"] .sg-scroll-fade--${edge}`), edge);
    const back = await read();
    ok(`scroll fade (${edge}): and brings it back where it was`, back[edge] && Math.abs(back[edge].off) < 1 && Math.abs(back.row - on.row) < 0.5, back[edge] && `${back[edge].off.toFixed(1)} px`);
  }
  await p.close();
}

/* ---- BadgeAnchor ---- */
{
  const p = await open('lists');
  /* the anchors that hold a badge: the live-arrival demo's starts empty */
  const anchors = p.locator('.docs__page .sg-badge-anchor:has(> .sg-badge)');
  await anchors.first().waitFor();
  const r = await anchors.evaluateAll((as) => as.map((a) => {
    const kid = a.firstElementChild.getBoundingClientRect(), badge = a.querySelector('.sg-badge').getBoundingClientRect(), box = a.getBoundingClientRect();
    return { dx: badge.left + badge.width / 2 - kid.right, dy: badge.top + badge.height / 2 - kid.top, bw: badge.width, bh: badge.height, grow: box.width - kid.width,
      out: badge.right > kid.right && badge.top < kid.top };
  }));
  ok('badge anchor: the demo shows two', r.length === 2, `${r.length}`);
  for (const [i, x] of r.entries()) {
    ok(`badge anchor ${i + 1}: the badge is centred near the top-right corner`, Math.abs(x.dx) <= x.bw / 2 + 2 && Math.abs(x.dy) <= x.bh / 2 + 2, `dx ${x.dx.toFixed(1)} dy ${x.dy.toFixed(1)} (badge ${x.bw.toFixed(0)}×${x.bh.toFixed(0)})`);
    ok(`badge anchor ${i + 1}: the badge reaches past the corner (top and right)`, x.out);
    ok(`badge anchor ${i + 1}: the badge does not widen what it marks`, Math.abs(x.grow) < 1, `${x.grow.toFixed(1)} px`);
  }
  await p.close();
}

/* ---- CardHeader ---- */
for (const width of [1280, 390]) {
  const p = await open('dashboard', { width });
  /* the daily chart's card: the one whose actions hold the chart metric control */
  const head = p.locator('.docs__page .sg-card__header').filter({ has: p.getByRole('radiogroup', { name: '차트 지표' }) });
  await head.waitFor();
  const r = await head.evaluate((h) => {
    const rect = (e) => e?.getBoundingClientRect();
    const title = h.querySelector('.sg-card__title'), desc = h.querySelector('.sg-card__desc'), acts = h.querySelector('.sg-card__actions');
    const [hr, tr, dr, ar] = [h, title, desc, acts].map(rect);
    const overlap = ar && !(ar.left >= tr.right || ar.right <= tr.left || ar.top >= tr.bottom || ar.bottom <= tr.top);
    /* the row inside the header's padding */
    const cs = getComputedStyle(h), left = hr.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), right = hr.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
    return { tag: title.tagName, text: title.textContent, below: dr ? dr.top >= tr.bottom - 1 : null, start: tr.left - left, end: ar ? right - ar.right : null,
      overlap, over: h.scrollWidth - h.clientWidth, control: !!acts?.querySelector('[role=radiogroup]') && acts.querySelector('[role=radiogroup]').getBoundingClientRect().width > 0, card: h.closest('.sg-card').scrollWidth - h.closest('.sg-card').clientWidth };
  });
  ok(`card header @${width}: the title is an h3`, r.tag === 'H3', `${r.tag} "${r.text}"`);
  ok(`card header @${width}: the description is under the title`, r.below === true);
  ok(`card header @${width}: the title starts the row`, Math.abs(r.start) < 1, `${r.start.toFixed(1)} px`);
  ok(`card header @${width}: the actions hold the metric control, shown`, r.control);
  ok(`card header @${width}: the actions end it`, r.end !== null && Math.abs(r.end) < 1, `${r.end?.toFixed(1)} px`);
  ok(`card header @${width}: the actions do not cover the title`, !r.overlap);
  ok(`card header @${width}: nothing overflows`, r.over <= 0 && r.card <= 0, `header ${r.over}, card ${r.card}`);
  await p.close();
}

/* ---- IntervalPlot ---- */
{
  const p = await open('charts');
  const plots = p.locator('.docs__page .sg-interval');
  await plots.first().waitFor();
  const r = await plots.evaluateAll((ps) => ps.map((e) => {
    const track = e.querySelector('.sg-interval__track').getBoundingClientRect();
    const mid = (s) => { const x = e.querySelector(s)?.getBoundingClientRect(); return x && (x.left + x.width / 2 - track.left) / track.width; };
    const range = e.querySelector('.sg-interval__range')?.getBoundingClientRect();
    const shown = parseFloat(e.closest('li')?.querySelector('.mini-list__num')?.textContent ?? 'NaN');
    return { shown, ref: mid('.sg-interval__ref'), dot: mid('.sg-interval__dot'), lo: range && (range.left - track.left) / track.width, hi: range && (range.right - track.left) / track.width, hidden: e.getAttribute('aria-hidden'), w: track.width };
  }));
  ok('interval plot: the demo shows several', r.length >= 3, `${r.length}`);
  ok('interval plot: the track is the width asked for (150)', r.every((x) => Math.abs(x.w - 150) < 1), r.map((x) => x.w.toFixed(0)).join(','));
  ok('interval plot: the reference tick is at 2 of 0–5', r.every((x) => Math.abs(x.ref - 0.4) < 0.015), r.map((x) => x.ref?.toFixed(3)).join(','));
  ok('interval plot: the interval lies on the track', r.every((x) => x.lo >= -0.005 && x.hi <= 1.005 && x.hi > x.lo), r.map((x) => `${x.lo?.toFixed(2)}–${x.hi?.toFixed(2)}`).join(' '));
  ok('interval plot: each point is at the mean its row shows', r.every((x) => Math.abs(x.dot - x.shown / 5) < 0.01), r.map((x) => `${x.shown}→${(x.dot * 5).toFixed(2)}`).join(' '));
  ok('interval plot: the point is inside its interval', r.every((x) => x.dot >= x.lo - 0.01 && x.dot <= x.hi + 0.01), r.map((x) => x.dot?.toFixed(2)).join(','));
  ok('interval plot: without a name it is hidden from assistive technology', r.every((x) => x.hidden === 'true'));
  await p.close();
}

/* ---- MenuLabel, MenuSeparator ---- */
{
  const p = await open('overlays');
  const btn = p.getByRole('button', { name: '길찾기' }).first();
  await btn.click();
  const menu = p.getByRole('menu', { name: '길찾기' });
  await menu.waitFor();
  const r = await menu.evaluate((m) => [...m.querySelectorAll('[role]')].filter((e) => ['menuitem', 'menuitemradio', 'menuitemcheckbox', 'separator', 'presentation'].includes(e.getAttribute('role')))
    .map((e) => ({ role: e.getAttribute('role'), text: e.textContent.trim(), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width, mw: m.getBoundingClientRect().width, tab: e.tabIndex })));
  const roles = r.map((x) => (x.role.startsWith('menuitem') ? 'item' : x.role));
  ok('menu: the label first, three items, the separator, one item', roles.join(',') === 'presentation,item,item,item,separator,item', roles.join(','));
  const label = r[0], sep = r.find((x) => x.role === 'separator');
  ok('menu label: it reads "이동 수단" and takes no focus', label?.text === '이동 수단' && label.tab < 0, `"${label?.text}" tabIndex ${label?.tab}`);
  ok('menu separator: it takes no focus', sep && sep.tab < 0, `tabIndex ${sep?.tab}`);
  ok('menu separator: a thin line across the menu', sep && sep.h > 0 && sep.h <= 9 && sep.w >= sep.mw * 0.8, sep && `${sep.w.toFixed(0)}×${sep.h.toFixed(1)} of ${sep.mw.toFixed(0)}`);
  /* the arrow keys: round the four items and back, never on the label or the separator */
  const seen = [];
  for (let i = 0; i < 5; i++) { await p.keyboard.press('ArrowDown'); seen.push(await p.evaluate(() => `${document.activeElement.getAttribute('role')}:${document.activeElement.textContent.trim()}`)); }
  ok('menu: ↓ goes through the items only', seen.every((s) => s.startsWith('menuitem')), seen.join(' | '));
  /* in the menu's order, wrapping from the last to the first */
  const items = r.filter((x) => x.role.startsWith('menuitem')).map((x) => x.text);
  const at = seen.map((s) => items.indexOf(s.slice(s.indexOf(':') + 1)));
  ok('menu: ↓ steps to the next item each time, and wraps', at.every((i, k) => i >= 0 && (k === 0 || i === (at[k - 1] + 1) % items.length)), at.join(','));
  /* MenuRadioGroup: the single choice is read as radios in one named group (#118) */
  const radios = async () => menu.evaluate((m) => {
    const g = m.querySelector('[role="group"]');
    return { name: g && document.getElementById(g.getAttribute('aria-labelledby') ?? '')?.textContent,
      radios: [...m.querySelectorAll('[role="menuitemradio"]')].map((e) => ({ text: e.textContent.trim(), on: e.getAttribute('aria-checked'), mark: !!e.querySelector('.sg-menu__check'), inside: !!g?.contains(e) })),
      outside: [...m.querySelectorAll('[role="menuitem"]')].map((e) => !!g?.contains(e)) };
  });
  const g0 = await radios();
  ok('menu radio group: named by its label "이동 수단"', g0.name === '이동 수단', `${g0.name}`);
  ok('menu radio group: the three modes are menuitemradio inside it, the action after the separator is not', g0.radios.length === 3 && g0.radios.every((x) => x.inside) && g0.outside.length === 1 && !g0.outside[0], JSON.stringify(g0));
  ok('menu radio group: exactly one checked, and only it shows the check mark', g0.radios.filter((x) => x.on === 'true').length === 1 && g0.radios.every((x) => x.mark === (x.on === 'true')) && g0.radios.every((x) => x.on === 'true' || x.on === 'false'), g0.radios.map((x) => `${x.text}:${x.on}${x.mark ? '✓' : ''}`).join(' '));
  const other = g0.radios.find((x) => x.on !== 'true').text;
  await menu.getByRole('menuitemradio', { name: other }).focus();
  await p.keyboard.press('Enter');
  const closed = await menu.waitFor({ state: 'detached', timeout: 2000 }).then(() => true, () => false);
  await btn.click(); await menu.waitFor();
  const g1 = await radios();
  ok('menu radio group: Enter on another mode closes the menu; opened again, that mode is the checked one', closed && g1.radios.filter((x) => x.on === 'true').map((x) => x.text).join() === other, `${other} → ${g1.radios.map((x) => `${x.text}:${x.on}`).join(' ')}`);
  await p.keyboard.press('Escape');
  await p.close();
}

/* ---- MotionScope (motion as the docs set it: no reduce motion) ---- */
{
  const p = await open('motion', { q: '' });
  await p.locator('.docs__page [data-sg-motion]').first().waitFor();
  const r = await p.evaluate(() => [...document.querySelectorAll('.docs__page [data-sg-motion]')].map((e) => ({
    motion: e.getAttribute('data-sg-motion'), display: getComputedStyle(e).display,
    spring: getComputedStyle(e.firstElementChild).getPropertyValue('--sg-spring-snappy-duration').trim(),
  })));
  const cols = ['calm', 'lively', 'playful'].map((m) => r.find((x) => x.motion === m));
  ok('motion scope: a column for each personality', cols.every(Boolean), r.map((x) => x.motion).join(','));
  ok('motion scope: the wrapper takes no box (display: contents)', cols.every((c) => c?.display === 'contents'), cols.map((c) => c?.display).join(','));
  /* calm settles soonest and playful last (packages/tokens: calm is the most damped, playful the least) */
  const secs = cols.map((c) => parseFloat(c?.spring));
  ok('motion scope: each column has its personality\'s springs (calm < lively < playful)', secs[0] < secs[1] && secs[1] < secs[2], cols.map((c) => c?.spring).join(' / '));
  await p.locator('.docs__page [data-sg-motion="playful"]').getByRole('button', { name: '메뉴', exact: true }).click();
  const menu = p.getByRole('menu', { name: 'playful 메뉴' });
  await menu.waitFor();
  const portal = await menu.evaluate((m) => m.closest('.sg-portal')?.getAttribute('data-sg-motion'));
  ok('motion scope: a menu opened inside is portalled with its personality', portal === 'playful', `${portal}`);
  await p.close();
}

/* ---- the docs app: with ?prefetch=1 (a test browser skips prefetching otherwise), once every page's code is in,
   opening another page draws it at once, never the empty page shown while code loads ---- */
{
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  p.on('pageerror', (e) => errs.push(`prefetch: ${e.message}`));
  await p.goto(`${pw.ORIGIN}/?lang=ko&rm=1&prefetch=1#/start`);
  await p.waitForSelector('main .docs__page > *');
  /* the Tables page's own chunk, fetched before anyone opens it (the queue fetches one module at a time, on idle) */
  const tableIn = () => p.evaluate(() => performance.getEntriesByType('resource').some((e) => /\/assets\/table-[\w-]+\.js$/.test(e.name)));
  const t0 = Date.now(); while (!(await tableIn()) && Date.now() - t0 < 20000) await p.waitForTimeout(250);
  const prefetched = await tableIn();
  const r = await p.evaluate(() => new Promise((done) => {
    const before = document.querySelector('main h1')?.textContent, t0 = performance.now();
    let empty = false;
    const mo = new MutationObserver(() => {
      const pg = document.querySelector('main .docs__page');
      if (pg && !pg.childElementCount) empty = true;
      const h = document.querySelector('main h1')?.textContent;
      if (h && h !== before) { mo.disconnect(); done({ empty, ms: performance.now() - t0 }); }
    });
    mo.observe(document.querySelector('main'), { subtree: true, childList: true, characterData: true });
    location.hash = '#/table';
  }));
  ok('docs: pages are prefetched once the first is up (the Tables page, before it is opened)', prefetched, `${Date.now() - t0} ms`);
  ok('docs: a prefetched page opens without the empty page between', !r.empty, `${r.ms.toFixed(0)} ms`);
  await p.close();
}

ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
