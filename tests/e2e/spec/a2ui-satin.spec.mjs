// The Satin catalog v1 (#407) on the A2UI page ("Satin 카탈로그"): an agent's wire messages draw a Table, Facts and Stat
// beside the basic catalog, in Korean and in English, and again after a real switch of the page's language. The figures
// (the returns' change in percentage points), the rows in the agent's order and the facts; the device's time zone (one
// whose December offset is neither UTC's nor Lisbon's), New York and back moving the order times in the table and in
// the facts, while the delivery start keeps the zone its format names; a header sorting by pointer (ascending,
// descending, the agent's order) and by keyboard (Enter, Space), Replay bringing back the agent's order; every report
// counted as the callback gave it: a row of the wrong shape reported once however often it comes, and again after
// Replay, and a misdeclared catalog reported once with `refused-catalog`; the catalogs the agent is told of. A datetime
// column is as wide as its own text: no cell cut, in either language, with the root font size raised and with the
// table's text made larger, each order time's text and its header inside the cell's content box and no header on two
// lines, and again after the text is made larger or spaced out on the grid already drawn (what the hidden sizer holds,
// for a datetime in the first column and a table with no rows, is unit-tested: test/satin-widths.test.tsx). The
// acceptance fixture: the four themes (light and dark, each with hc=1) by the contrast of every text in the demo,
// reduced motion (the sort arrow's transitions, read as they start) and reduced transparency, and at 390 px with the
// keyboard only: the Tab order through both demos, a focus style that differs from the same element at rest at every
// stop, every stop below the docs header and inside the boxes that clip it, no cell cut and every column reachable by
// scrolling the table, and no horizontal scroll of the page.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/a2ui-satin.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/a2ui-satin -g 'keyboard' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; the tests named for a theme, for motion or for transparency leave Q's
//   of that out)
// covers: data
// components: DataTable, KeyValueList, Stat, SegmentedControl   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own, its steps in the suite's order (a block that went through several languages, styles, widths or
// settings is a test for each); the checks are the suite's own lines, with the same names. The sort arrow's
// transitions with motion reduced, compared with those at full motion, are one test that opens both pages (the suite
// read them in two of its settings' blocks). The waits are until what a step changed is read back (the six rows
// drawn, a zone's times, a sort, a report, Replay's drawing, a column's width, a Tab stop's scroll); a wait that runs
// out fails its check, or throws where the steps after it stand on it (the rows drawn, the page's language
// switched). Left fixed, with its reason: 600 ms watched for a second report of a row that must be reported once.
// The suite reads the docs in both languages whatever E2E_LANG says: each test names its own (?lang=), as the suite
// did. The page errors of every test are checked together at the end of the run (line-reporter.mjs).
import { test, check, MOTION, engine, pw } from '../fixtures.mjs';

/* Q: display settings for the whole run, e.g. Q='?mode=dark&hc=1&rt=1'. A test that names its theme, its motion or
   its transparency (`drop`: the settings it decides) leaves Q's of those out, so its own name holds; each test names
   its language */
const Q = process.env.Q || '';
const withQ = (own = '', drop = []) => { const q = new URLSearchParams(Q); for (const k of [...drop, 'lang']) q.delete(k); for (const [k, v] of new URLSearchParams(own)) q.set(k, v); return `?${q}`; };
const THEME = ['mode', 'hc'], TRANSPARENCY = ['rt'];
/* a step the rest of a test stands on: when it did not happen, the test ends here */
const need = (ok, what) => { if (!ok) throw new Error(what); };
/* WebKit on macOS moves Tab between fields only; Alt+Tab reaches every control, as Option+Tab does in Safari */
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
/* until a condition read from the page holds (or the time is up): its last value, for the report */
async function until(read, test, ms = 5000) {
  const end = Date.now() + ms;
  let v = await read();
  while (!test(v) && Date.now() < end) { await new Promise((r) => setTimeout(r, 50)); v = await read(); }
  return v;
}
const same = (a, b2) => JSON.stringify(a) === JSON.stringify(b2);

const SATIN = 'https://webispy.github.io/satin-glass/a2ui/catalogs/satin/v1/catalog.json';
const BASIC = { '1.0': 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json', 'v0.9.1': 'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json' };
/* the page's words, per language */
const W = {
  ko: {
    locale: 'ko-KR', lang: '한국어', late: '지연된 주문', detail: '주문 A-10511', total: '합계', items: '품목 수', placed: '주문 시각', slot: '배송 시작 시각(리스본)', device: '이 기기', newYork: '뉴욕', zone: '세션 시간대',
    wrong: '형식이 틀린 행 보내기', replay: '다시 재생', stats: ['주문 수', '반품률'], points: '%p(지난주 대비)', order: '주문', told: '에이전트에 알리는 카탈로그', reported: '앱에 보고된 내용', misdeclared: '잘못 선언된 카탈로그:',
    facts: ['상태', '주문 시각', '출고지', '약속한 배송일', '배송 시작 시각(리스본)', '합계'], copy: (l) => `${l} 복사`,
  },
  en: {
    locale: 'en-US', lang: 'English', late: 'Late orders', detail: 'Order A-10511', total: 'Total', items: 'Items', placed: 'Placed', slot: 'Delivery slot opens (Lisbon)', device: 'This device', newYork: 'New York', zone: 'Session time zone',
    wrong: 'Send a row of the wrong shape', replay: 'Replay', stats: ['Orders', 'Returns'], points: 'percentage points vs last week', order: 'Order', told: 'Catalogs the agent is told of', reported: 'Reported to the app', misdeclared: 'Misdeclared catalog:',
    facts: ['Status', 'Placed', 'Ships from', 'Promised by', 'Delivery slot opens (Lisbon)', 'Total'], copy: (l) => `Copy ${l}`,
  },
};
const IDS = ['A-10482', 'A-10497', 'A-10511', 'A-10526', 'A-10533', 'A-10540'];
const BY_TOTAL = ['A-10540', 'A-10497', 'A-10526', 'A-10482', 'A-10533', 'A-10511'];
/* by Items, ascending: A-10497 and A-10540 tie, and keep the agent's order (by Total, A-10540 comes first) */
const BY_ITEMS = ['A-10497', 'A-10540', 'A-10526', 'A-10482', 'A-10533', 'A-10511'];
/* the device's zone: in December neither UTC (−8 h) nor Lisbon's offset, so a format that ignored it would show */
const DEVICE = 'America/Los_Angeles';

/* the table's body, as the ids in the first column, and one column's texts */
const ids = (grid) => grid.evaluate((g) => [...g.querySelectorAll('tbody tr')].map((tr) => tr.children[0].textContent.trim()).filter(Boolean));
const column = (grid, i) => grid.evaluate((g, i) => [...g.querySelectorAll('tbody tr')].map((tr) => tr.children[i]?.textContent.trim()).filter(Boolean), i);
const sortOf = (grid) => grid.evaluate((g) => [...g.querySelectorAll('thead th')].map((th) => th.getAttribute('aria-sort') ?? '-').join(' '));
/* cells whose text is cut: wider than the cell, whatever the table's scroll */
const cut = (grid) => grid.evaluate((g) => [...g.querySelectorAll('th, td')].filter((c) => c.scrollWidth > c.clientWidth).map((c) => `${c.textContent.trim()} (${c.scrollWidth} > ${c.clientWidth})`));
const lines = async (loc) => { const t = (await loc.textContent()) ?? ''; return t === '—' ? [] : t.split('\n'); };
/* what Intl writes for an instant, in the page */
const instant = (p, iso, locale, timeZone) => p.evaluate(([iso, locale, timeZone]) => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', ...(timeZone ? { timeZone } : {}) }).format(new Date(iso)), [iso, locale, timeZone]);
const factOf = (facts, label) => facts.evaluate((f, l) => [...f.querySelectorAll('dt')].find((dt) => dt.textContent.trim() === l)?.nextElementSibling?.textContent.trim(), label);

/* the A2UI page in `lang` at `width`, in the device's zone, with `query` and Q (less `drop`), and `css` in force from
   the first render (so the table measures its columns in it): until the agent's six rows are drawn */
async function open(newPage, { lang = 'ko', width = 1280, query = '', drop = [], css = '' } = {}) {
  const p = await newPage({ viewport: { width, height: 900 }, timezoneId: DEVICE });
  if (css) await p.addInitScript((css) => { const add = () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }; if (document.head) add(); else document.addEventListener('DOMContentLoaded', add); }, css);
  await p.goto(`${pw.GALLERY}/${withQ(`lang=${lang}${query ? `&${query}` : ''}`, drop)}#/a2ui`);
  const demo = p.locator('[data-demo="a2ui-satin"]');
  await demo.getByRole('grid').waitFor();
  await p.evaluate(() => document.fonts.ready);
  await demo.scrollIntoViewIfNeeded();
  need((await until(() => ids(demo.getByRole('grid')), (v) => v.length === 6)).length === 6, 'the agent\'s six rows were not drawn');
  return { p, demo, w: W[lang] };
}

/* ---------------------------------------------------------------- drawn from the wire, both languages */
async function wire(p, demo, w, tag) {
  const grid = demo.getByRole('grid', { name: w.late });
  const refusedLog = p.locator('[data-a2ui-refused]'), reports = p.locator('[data-a2ui-reports]');
  check(`${tag}: the Table draws the agent's six late orders in its order, five columns`, same(await ids(grid), IDS) && (await grid.locator('thead th').count()) === 5, JSON.stringify(await ids(grid)));
  const stats = await demo.evaluate((d) => [...d.querySelectorAll('.sg-stat')].map((s) => [s.querySelector('.sg-stat__label')?.textContent.trim(), s.querySelector('.sg-stat__value')?.textContent.trim(), s.querySelector('.sg-stat__delta')?.textContent.trim(), s.querySelector('.sg-stat__hint')?.textContent.trim()]));
  check(`${tag}: two Stats in the session's locale; the returns' change in percentage points`, stats.length === 2 && stats[0][0] === w.stats[0] && stats[0][1] === '1,284' && /\+76/.test(stats[0][2])
    && stats[1][0] === w.stats[1] && stats[1][1] === '3.1%' && /[-−]0\.4$/.test(stats[1][2]) && stats[1][3] === w.points, JSON.stringify(stats));
  const facts = demo.getByRole('group', { name: w.detail });
  const rows = await facts.evaluate((f) => [...f.querySelectorAll('dt')].map((dt) => dt.textContent.trim()));
  check(`${tag}: Facts, a group named by its label, six facts with a copy button each`, same(rows, w.facts) && (await facts.getByRole('button').count()) === 6, JSON.stringify(rows));
  check(`${tag}: no cell of the table is cut at 1280 px`, (await cut(grid)).length === 0, JSON.stringify(await cut(grid)));
  check(`${tag}: the misdeclared catalog is reported once`, (await lines(refusedLog)).length === 1 && (await lines(refusedLog))[0].startsWith(`refused-catalog · The catalog ${SATIN} was left out`), JSON.stringify(await lines(refusedLog)));
  check(`${tag}: nothing reported from the agent's turn`, (await lines(reports)).length === 0, JSON.stringify(await lines(reports)));
  return { grid, facts, refusedLog, reports };
}

for (const lang of ['ko', 'en']) test(`${lang}: drawn from the wire; the time zone, sorting, reports and catalogs${lang === 'ko' ? '; the page switched to English' : ''}`, async ({ newPage }) => {
  const { p, demo, w } = await open(newPage, { lang });
  const { grid, facts, refusedLog, reports } = await wire(p, demo, w, lang);

  /* the time zone: the device's, New York, the device's again; the delivery start keeps Lisbon */
  const at = { row: '2026-12-07T09:14:00Z', fact: '2026-12-08T11:37:00Z', slot: '2026-12-13T09:00:00Z' };
  const want = async (zone) => [await instant(p, at.row, w.locale, zone), await instant(p, at.fact, w.locale, zone), await instant(p, at.slot, w.locale, 'Europe/Lisbon')];
  const shown = async () => [(await column(grid, 1))[0], await factOf(facts, w.placed), await factOf(facts, w.slot)];
  const zones = demo.getByRole('radiogroup', { name: w.zone });
  const device = await want(undefined), ny = await want('America/New_York');
  const z1 = await shown();
  await zones.getByRole('radio', { name: w.newYork }).click();
  const z2 = await until(shown, (v) => same(v, ny));
  await zones.getByRole('radio', { name: w.device }).click();
  const z3 = await until(shown, (v) => same(v, device));
  check(`${lang}: the order times in the table and the facts follow the device (${DEVICE}), then New York, then the device again; the delivery start stays in Lisbon`,
    same(z1, device) && same(z2, ny) && same(z3, device) && device[0] !== ny[0] && device[2] === ny[2], JSON.stringify({ z1, z2, z3, device, ny }));

  /* sorting by pointer: ascending, descending, the agent's order again */
  const totalBtn = grid.getByRole('button', { name: new RegExp(w.total) });
  const sorted = async () => [await ids(grid), await sortOf(grid)];
  await totalBtn.click();
  const asc = await until(sorted, (v) => /ascending$/.test(v[1]));
  await totalBtn.click();
  const desc = await until(sorted, (v) => /descending$/.test(v[1]));
  await totalBtn.click();
  const none = await until(sorted, (v) => v[1] === 'none none none none none');
  check(`${lang}: a header press sorts by the raw totals ascending, descending, then the agent's order`, same(asc[0], BY_TOTAL) && same(desc[0], [...BY_TOTAL].reverse()) && same(none[0], IDS)
    && asc[1] === 'none none none none ascending' && desc[1] === 'none none none none descending' && none[1] === 'none none none none none', JSON.stringify({ asc, desc, none }));

  /* by keyboard: into the grid, up to the header, Home, along to Items, Enter then Space */
  await grid.locator('[tabindex="0"]').focus();
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('Home');
  for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight');
  const on = await p.evaluate(() => document.activeElement?.textContent?.trim());
  await p.keyboard.press('Enter');
  const kAsc = await until(sorted, (v) => v[1] === 'none none none ascending none');
  const items = (await column(grid, 3)).map(Number), byItems = await ids(grid);
  await p.keyboard.press(' ');
  const kDesc = await until(sorted, (v) => v[1] === 'none none none descending none');
  const itemsDown = (await column(grid, 3)).map(Number);
  check(`${lang}: by keyboard, the header's sort button takes the focus; Enter sorts ascending, Space descending`, on?.startsWith(w.items) && kAsc[1] === 'none none none ascending none' && same(byItems, BY_ITEMS) && items.length === 6 && itemsDown.length === 6 && [...items, ...itemsDown].every(Number.isFinite) && items.every((n, i, a) => !i || a[i - 1] <= n)
    && kDesc[1] === 'none none none descending none' && itemsDown.every((n, i, a) => !i || a[i - 1] >= n), JSON.stringify({ on, items, byItems, kAsc: kAsc[1], itemsDown, kDesc: kDesc[1] }));
  check(`${lang}: sorting reports nothing`, (await lines(reports)).length === 0, JSON.stringify(await lines(reports)));
  /* Replay, with the table sorted: the agent's order again, no header sorted */
  await demo.getByRole('button', { name: w.replay }).click();
  const replayed = await until(sorted, (v) => same(v[0], IDS) && v[1] === 'none none none none none');
  check(`${lang}: Replay after a sort brings back the agent's order`, same(replayed[0], IDS) && replayed[1] === 'none none none none none', JSON.stringify(replayed));

  /* a row of the wrong shape: every callback is logged; it comes once per shape, then again after Replay; right after
     each bad update the whole grid is still the last good drawing. A second report, which must not come, is watched
     for 600 ms (fixed: a wait for something that does not happen) */
  const wrong = demo.getByRole('button', { name: w.wrong });
  const said = /^invalid-data · .*row 7, column "total": a currency value must be a finite number, not "61\.20 EUR"\. Its last good drawing stays\.$/;
  const whole = () => grid.evaluate((g) => [...g.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim()).join('|')));
  const good = await whole();
  const kept = [];
  await wrong.click();
  const n1 = await until(() => lines(reports), (v) => v.length >= 1);
  kept.push(same(await whole(), good));
  await wrong.click();
  const n2 = await until(() => lines(reports), (v) => v.length > 1, 600);
  kept.push(same(await whole(), good));
  await demo.getByRole('button', { name: w.replay }).click();
  const n3 = await until(() => lines(reports), (v) => v.length === 0);
  const back = same(await until(whole, (v) => same(v, good)), good);
  await wrong.click();
  const n4 = await until(() => lines(reports), (v) => v.length >= 1);
  kept.push(same(await whole(), good));
  const n4b = await until(() => lines(reports), (v) => v.length > 1, 600);
  check(`${lang}: the wrong row is reported once after the first send, still once after the second, none after Replay, once after another send; after each, the whole grid is the last good drawing`,
    n1.length === 1 && said.test(n1[0]) && n2.length === 1 && n3.length === 0 && n4.length === 1 && n4b.length === 1 && said.test(n4[0]) && back && kept.join() === 'true,true,true', JSON.stringify({ n1, n2, n3, n4b, back, kept }));
  check(`${lang}: the misdeclared catalog is still reported once after all that`, (await lines(refusedLog)).length === 1, JSON.stringify(await lines(refusedLog)));

  /* what the agent is told, and what the misdeclared catalog leaves */
  const caps = JSON.parse(await p.locator('[data-a2ui-capabilities]').textContent());
  check(`${lang}: the agent is told of the Satin catalog under 1.0 only`, same(caps['1.0'].supportedCatalogIds, [BASIC['1.0'], SATIN]) && same(caps['v0.9.1'].supportedCatalogIds, [BASIC['v0.9.1']]), JSON.stringify(caps));
  const refusedCaps = JSON.parse(await p.locator('[data-demo="a2ui-satin-refused"] pre').nth(0).textContent());
  check(`${lang}: the misdeclared catalog is offered under no version`, !JSON.stringify(refusedCaps).includes(SATIN), JSON.stringify(refusedCaps));

  /* a real switch of the page's language: the page mounts again, the agent's words are the other language's */
  if (lang === 'ko') {
    await p.locator('.site-head .docs__lang').getByRole('radio', { name: W.en.lang }).click();
    const en = p.locator('[data-demo="a2ui-satin"]');
    await en.getByRole('grid', { name: W.en.late }).waitFor({ timeout: 5000 });
    need((await until(() => ids(en.getByRole('grid')), (v) => v.length === 6)).length === 6, 'the English page\'s six rows were not drawn');
    await wire(p, en, W.en, 'ko → en, switched on the page');
  }
});

/* ---------------------------------------------------------------- a datetime column is as wide as its text */
/* at 390 px the table is wider than its box, so each column is at its own width (the measured one for the order
   times): each datetime cell's text, as a Range's boxes, lies inside the cell's content box, so does its header's
   title with the sort arrow, and no header's title runs onto a second line (the order time's alone with `only`) */
const fits = (grid, only = false) => grid.evaluate((g, only) => {
  const range = document.createRange();
  const boxOf = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el), n = (v) => parseFloat(v) || 0; return { left: r.left + n(s.paddingLeft) + n(s.borderLeftWidth), right: r.right - n(s.paddingRight) - n(s.borderRightWidth) }; };
  const outside = (rects, c) => rects.length > 0 && (Math.min(...rects.map((r) => r.left)) < c.left - 0.5 || Math.max(...rects.map((r) => r.right)) > c.right + 0.5);
  const out = [...g.querySelectorAll('tbody tr')].map((tr) => tr.children[1]).filter(Boolean).filter((cell) => {
    range.selectNodeContents(cell);
    return outside([...range.getClientRects()], boxOf(cell));
  }).map((cell) => cell.textContent.trim());
  const th = g.querySelectorAll('thead th')[1], line = th.querySelector('.sg-table__titleline') ?? th.querySelector('.sg-table__title');
  const head = outside([line.getBoundingClientRect()], boxOf(th));
  const titles = only ? [th.querySelector('.sg-table__title')] : [...g.querySelectorAll('thead .sg-table__title')];
  const wrapped = titles.filter((t) => { range.selectNodeContents(t); return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1; }).map((t) => t.textContent.trim());
  return { out, head, wrapped, w: Math.round(th.getBoundingClientRect().width), font: getComputedStyle(g.querySelector('tbody td')).fontSize };
}, only);
const fitting = (f) => f.out.length === 0 && !f.head && f.wrapped.length === 0;
for (const [name, css] of [['as drawn', ''], ['root font size 20 px', 'html { font-size: 20px !important; }'], ['table text 18 px', '.sg-table table { font-size: 18px !important; }']]) {
  for (const lang of ['ko', 'en']) for (const width of [1280, 390]) test(`the order time column fits: ${name}, ${lang}, ${width} px`, async ({ newPage }) => {
    const { demo, w } = await open(newPage, { lang, width, css });
    const grid = demo.getByRole('grid', { name: w.late });
    const f = await fits(grid), c = await cut(grid);
    check(`${name}, ${lang}, ${width} px: every order time and its header inside the cell's content box, no header on two lines, no cell cut; the column ${f.w} px at ${f.font}`,
      fitting(f) && c.length === 0 && (!/18 px/.test(name) || f.w > 184), JSON.stringify({ f, c }));
  });
}
/* the typography changed on the grid already drawn, as a media query or an app's setting would: the column follows.
   The table's text to 18 px; then the titles spaced out, so the header is the widest, then the cells' text, so the
   values are: letter-spacing, which only the header and cells laid out in the page account for (from then on only
   the order time's header is checked for one line: the other columns keep DataTable's width, where a title wraps) */
const restyle = (p, css) => p.evaluate((css) => { const s = document.createElement('style'); s.textContent = css; document.head.append(s); }, css);
for (const lang of ['ko', 'en']) test(`${lang} 390: the typography changed after the table was drawn`, async ({ newPage }) => {
  const { p, demo, w } = await open(newPage, { lang, width: 390 });
  const grid = demo.getByRole('grid', { name: w.late });
  const before = await fits(grid);
  await restyle(p, '.sg-table table { font-size: 18px !important; }');
  const larger = await until(() => fits(grid), (f) => f.w > before.w && fitting(f));
  check(`${lang} 390: the table's text made 18 px after it was drawn: the order time column grows (${before.w} -> ${larger.w} px) and every order time and its header fit`,
    larger.w > before.w && larger.font === '18px' && fitting(larger) && (await cut(grid)).length === 0, JSON.stringify({ before, larger, cut: await cut(grid) }));
  /* the header now the widest: its title spaced out by 40 px a letter */
  await restyle(p, '.sg-table__title { letter-spacing: 40px; }');
  const titled = await until(() => fits(grid, true), (f) => f.w > larger.w && fitting(f));
  check(`${lang} 390: titles spaced 40 px after it was drawn: the column grows to its header (${larger.w} -> ${titled.w} px), the header on one line and inside the cell with its arrow`,
    titled.w > larger.w && fitting(titled), JSON.stringify({ larger, titled }));
  /* then the cells the widest: their text spaced out by 8 px a letter (the other columns, at DataTable's width, are
     cut now: what is checked is the order time column) */
  await restyle(p, '.sg-table tbody td { letter-spacing: 8px; }');
  const spaced = await until(() => fits(grid, true), (f) => f.w > titled.w && fitting(f));
  check(`${lang} 390: cells spaced 8 px after that: the column grows to its values (${titled.w} -> ${spaced.w} px), every order time inside its cell`,
    spaced.w > titled.w && fitting(spaced), JSON.stringify({ titled, spaced }));
});

/* ---------------------------------------------------------------- the themes, reduced motion, reduced transparency */
/* the contrast of every text in the demo over what is behind it: the backgrounds of its ancestors, blended from the
   page up (any colour syntax, read back through a canvas); a visually hidden text is left out */
const contrasts = (demo) => demo.evaluate((d) => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const [r, g, b2, a] = cv.getImageData(0, 0, 1, 1).data; return [r, g, b2, a / 255]; };
  const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3])).concat(1);
  const behind = (el) => { const chain = []; for (let e = el; e; e = e.parentElement) chain.push(rgba(getComputedStyle(e).backgroundColor)); return chain.reverse().reduce((acc, c) => over(c, acc), [255, 255, 255, 1]); };
  const lum = (c) => { const [r, g, b2] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
  const ratio = (el) => { const bg = behind(el), fg = over(rgba(getComputedStyle(el).color), bg); const [x, y] = [lum(fg), lum(bg)].sort((a, b2) => b2 - a); return (x + 0.05) / (y + 0.05); };
  const walk = document.createTreeWalker(d, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() && !n.parentElement.closest('.sg-visually-hidden') && getComputedStyle(n.parentElement).visibility === 'visible' && n.parentElement.getBoundingClientRect().width > 1 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const out = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push({ text: n.textContent.trim().replace(/\s+/g, " ").slice(0, 24), ratio: Math.round(ratio(n.parentElement) * 100) / 100 });
  return out;
});
/* each setting with the settings of Q it does not decide */
const SETTINGS = [['light', 'mode=light', THEME], ['dark', 'mode=dark', THEME], ['light + hc', 'mode=light&hc=1', THEME], ['dark + hc', 'mode=dark&hc=1', THEME], ['rm=1', 'rm=1', MOTION], ['rt=1', 'rt=1', TRANSPARENCY]];
for (const [name, query, drop] of SETTINGS) test(`the demo in ${name}`, async ({ newPage }) => {
  const { p, demo, w } = await open(newPage, { query, drop });
  const grid = demo.getByRole('grid', { name: w.late });
  const drawn = [(await ids(grid)).length, await demo.locator('.sg-stat').count(), await demo.locator('dt').count()];
  const c = await contrasts(demo);
  const least = c.reduce((m, x) => (x.ratio < m.ratio ? x : m), { ratio: Infinity });
  /* text 4.5:1 (WCAG 1.4.3); with more contrast asked for (by the setting, or by Q), 7:1 (1.4.6) */
  const asked = new URLSearchParams(withQ(query, drop)), want = asked.get('hc') === '1' ? 7 : 4.5;
  /* the demo drawn in what was asked for: the theme (its scheme and contrast), reduced motion and
     transparency, as the root that holds it says */
  /* a theme with either left to the system says "system", and what was asked in two more attributes; else its name says both; contrast left to the system is what the system asks */
  const root = await demo.evaluate((d) => { const { sgTheme: theme, sgMode, sgContrast, sgReduceMotion: rm, sgReduceTransparency: rt } = d.closest('.sg-root')?.dataset ?? {}, sys = theme === 'system'; return { theme, mode: sys ? sgMode : theme?.replace(/-hc$/, ''), contrast: sys ? (sgContrast === 'system' ? (matchMedia('(prefers-contrast: more)').matches ? 'more' : 'standard') : sgContrast) : theme && (theme.endsWith('-hc') ? 'more' : 'standard'), rm, rt }; });
  const as = (!/^(light|dark)$/.test(asked.get('mode') ?? '') || root.mode === asked.get('mode'))   /* 'system', or none: either scheme */
    && root.contrast === (asked.get('hc') === '1' ? 'more' : 'standard')
    && (asked.get('rm') !== '1' || root.rm === 'true') && (asked.get('rt') !== '1' || root.rt === 'true');
  check(`${name}: all three drawn; every text in the demo (${c.length}) at least ${want}:1 over what is behind it`, as && drawn.join() === '6,2,6' && c.length > 60 && least.ratio >= want,
    `drawn as ${JSON.stringify(root)} · least ${least.ratio} (“${least.text}”) · below: ${JSON.stringify(c.filter((x) => x.ratio < want).slice(0, 6))}`);
  if (name === 'rt=1') {
    /* reduced transparency: no blur, and the cards the components sit on are opaque (the demo has no glass, so this
       holds without the setting too) */
    const rt = await demo.evaluate((d) => {
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const alpha = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return cv.getImageData(0, 0, 1, 1).data[3] / 255; };
      const blurred = [d, ...d.querySelectorAll('*')].filter((e) => { const s = getComputedStyle(e); return (s.backdropFilter && s.backdropFilter !== 'none') || (s.webkitBackdropFilter && s.webkitBackdropFilter !== 'none'); }).length;
      const grounds = [...d.querySelectorAll('.sg-card, .sg-stat')].map((e) => alpha(getComputedStyle(e).backgroundColor));
      return { blurred, grounds };
    });
    check(`${name}: no backdrop filter in the demo; the card and the two stat cards are opaque`, rt.blurred === 0 && rt.grounds.length === 3 && rt.grounds.every((a) => a === 1), JSON.stringify(rt));
  }
});
/* reduced motion (design-language.md §7): a sort's arrow is a small state change, so it keeps the reduced spring (no
   overshoot, shorter) and its fade; nothing longer starts. Its transitions, recorded as each starts (property and
   duration), on a press of the Total header, with motion reduced and at full motion, in Q's theme */
const arrowRuns = async (newPage, query) => {
  const { p, demo, w } = await open(newPage, { query, drop: MOTION });
  await p.evaluate(() => {
    window.__runs = [];
    document.addEventListener('transitionrun', (e) => {
      const a = e.target.getAnimations?.().find((x) => x.transitionProperty === e.propertyName);
      window.__runs.push({ cls: String(e.target.className?.baseVal ?? e.target.className), prop: e.propertyName, ms: a ? Math.round(Number(a.effect.getTiming().duration)) : null });
    }, true);
  });
  await demo.getByRole('grid', { name: w.late }).getByRole('button', { name: new RegExp(w.total) }).click();
  return until(() => p.evaluate(() => window.__runs.filter((r) => /sg-table__sort/.test(r.cls))), (v) => v.length >= 4, 2000);
};
test('the sort arrow with motion reduced', async ({ newPage }) => {
  const longest = (list, prop) => Math.max(0, ...(list ?? []).filter((a) => a.prop === prop).map((a) => a.ms ?? 0));
  const full = await arrowRuns(newPage, ''), rm = await arrowRuns(newPage, 'rm=1');
  /* both arrows' springs and both fades, with motion reduced and without */
  const whole = (list) => list.length >= 4 && ['transform', 'opacity'].every((prop) => list.filter((a) => a.prop === prop && a.ms > 0).length >= 2);
  check('rm=1: the sort arrow\'s transitions as they start: the reduced spring (shorter than without) and fades of at most 140 ms, nothing else', whole(rm) && whole(full) && rm.every((a) => (a.prop === 'transform' || a.prop === 'opacity') && a.ms !== null)
    && longest(rm, 'transform') > 0 && longest(rm, 'transform') < longest(full, 'transform') && longest(rm, 'transform') <= 300 && longest(rm, 'opacity') <= 140, JSON.stringify({ rm, full }));
});

/* ---------------------------------------------------------------- 390 px, the keyboard only */
for (const lang of ['ko', 'en']) test(`${lang} 390: the keyboard only`, async ({ newPage }) => {
  const { p, demo, w } = await open(newPage, { lang, width: 390 });
  const grid = demo.getByRole('grid', { name: w.late });
  const pageScroll = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  /* nothing cut outside the table: an element of the demos that clips (overflow hidden or clip) holds no more than it
     shows (a visually hidden text is clipped to 1 px on purpose) */
  const clipped = () => p.evaluate(() => [...document.querySelectorAll('[data-demo^="a2ui-satin"] *')].filter((e) => {
    const s = getComputedStyle(e);
    return /hidden|clip/.test(s.overflowX) && !e.closest('.sg-table') && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 1 && !e.closest('[aria-hidden="true"]');
  }).map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].join('.')}:${e.textContent.trim().slice(0, 24)}`));
  check(`${lang} 390: the page does not scroll sideways`, (await pageScroll()) === 0, `${await pageScroll()} px`);
  check(`${lang} 390: nothing in the demos outside the table is cut`, (await clipped()).length === 0, JSON.stringify(await clipped()));
  /* the table: no cell's text is cut, and each column can be scrolled fully into the table's view */
  check(`${lang} 390: no cell of the table is cut`, (await cut(grid)).length === 0, JSON.stringify(await cut(grid)));
  const reach = await grid.evaluate((g) => {
    const box = g.closest('.sg-table'), q = box.getBoundingClientRect();
    const out = [...g.querySelectorAll('thead th')].map((th) => {
      th.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = th.getBoundingClientRect();
      return { c: th.textContent.trim(), within: r.left >= q.left - 1 && r.right <= q.right + 1 };
    });
    box.scrollLeft = 0;
    return { out, room: box.scrollWidth - box.clientWidth };
  });
  check(`${lang} 390: the table scrolls sideways (${reach.room} px), and every column comes fully into its view`, reach.room > 0 && reach.out.every((x) => x.within), JSON.stringify(reach));
  const stacked = await demo.evaluate((d) => { const s = [...d.querySelectorAll('.sg-stat')].map((x) => x.getBoundingClientRect()); return s.length === 2 && s[1].top >= s[0].bottom; });
  check(`${lang} 390: the two figures stack`, stacked);

  /* the Tab walk: from the catalog's link just before the demo, every stop until the focus leaves the two demos. Each
     stop's look is read as it has the focus, and again at rest once the walk is over */
  await p.locator('.guide a[href$="catalog.json"]').focus();
  const header = await p.evaluate(() => Math.max(0, ...[...document.querySelectorAll('header, .site-head')].filter((h) => /sticky|fixed/.test(getComputedStyle(h).position)).map((h) => h.getBoundingClientRect().bottom)));
  const LOOK = (e) => { const s = getComputedStyle(e); return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.backgroundColor, s.borderColor].join('|'); };
  const stops = [];
  let left = false;
  const missed = [];   /* Tabs after which no stop was read within 3 s (the focus on the body, or a read that timed out) */
  for (let i = 0; i < 40; i++) {
    await p.keyboard.press(TAB);
    const s = await p.waitForFunction(([header, i, LOOK, WEBKIT]) => {
      const a = document.activeElement;
      if (!a || a === document.body) return null;
      if (!a.closest('[data-demo^="a2ui-satin"]')) return { out: true };
      /* WebKit scrolls a newly focused element into view at a later rendering update, not in focus() (Chromium and
         Firefox do it at once): read from the second animation frame after the focus arrived; in WebKit, while the
         stop is less than half in view, up to the twelfth (on a loaded machine a stop was read 0 % in view at the
         second, as a scroll held back in the page reproduces; one that never comes still fails) */
      if (window.__e2eFocus !== a) { window.__e2eFocus = a; window.__e2eFrames = 0; return null; }
      if (++window.__e2eFrames < 2) return null;
      const r0 = a.getBoundingClientRect();
      if (WEBKIT && window.__e2eFrames < 12 && Math.max(0, Math.min(r0.bottom, innerHeight) - Math.max(r0.top, header)) / r0.height < 0.5) return null;
      const look = new Function('e', `return (${LOOK})(e)`);
      a.dataset.e2eStop = String(i);
      const r = a.getBoundingClientRect();
      let inside = true;
      for (let e = a.parentElement; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (/hidden|clip|auto|scroll/.test(cs.overflowX + cs.overflowY)) { const q = e.getBoundingClientRect(); if (r.left < q.left - 1 || r.right > q.right + 1 || r.top < q.top - 1 || r.bottom > q.bottom + 1) { inside = false; break; } }
      }
      const name = a.getAttribute('aria-label') || a.closest('[role="radiogroup"]')?.getAttribute('aria-label') || (a.getAttribute('aria-labelledby') && a.getAttribute('aria-labelledby').split(' ').map((id) => document.getElementById(id)?.textContent.trim()).join(' ')) || a.textContent.trim();
      const chain = [a, a.parentElement, a.parentElement?.parentElement].filter(Boolean);
      return { i, role: a.getAttribute('role') || a.tagName.toLowerCase(), name, fv: a.matches(':focus-visible'), focused: chain.map(look), below: r.top >= header - 0.5, across: r.left >= -0.5 && r.right <= innerWidth + 0.5, shown: Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, header)) / r.height, inside, frames: window.__e2eFrames };
    }, [header, i, LOOK.toString(), engine === 'webkit'], { timeout: 3000 }).then((h) => h.jsonValue()).catch(() => null);
    if (!s) { missed.push(i); continue; }
    if (s.out) { if (stops.length) { left = true; break; } continue; }
    stops.push(s);
  }
  /* at rest: the focus taken away, each stop's look read again */
  await p.evaluate(() => document.activeElement?.blur());
  const rest = await p.evaluate((LOOK) => {
    const look = new Function('e', `return (${LOOK})(e)`);
    return Object.fromEntries([...document.querySelectorAll('[data-e2e-stop]')].map((a) => [a.dataset.e2eStop, [a, a.parentElement, a.parentElement?.parentElement].filter(Boolean).map(look)]));
  }, LOOK.toString());
  for (const s of stops) s.changes = s.fv && s.focused.some((f, k) => f !== rest[s.i]?.[k]);
  const order = stops.map((s) => `${s.role}:${s.name}`);
  const want = [`radio:${w.zone}`, `button:${w.wrong}`, `button:${w.replay}`, `button:${w.order}`, ...w.facts.map((l) => `button:${w.copy(l)}`), `region:${w.told}`, `region:${w.reported}`, `region:${w.misdeclared} ${w.told}`, `region:${w.misdeclared} ${w.reported}`];
  /* Firefox makes the segmented control's strip, a scroll container, a Tab stop of its own: at most one, just before
     the chosen radio */
  const strip = engine === 'firefox' && order[0] === `radiogroup:${w.zone}` ? 1 : 0;
  check(`${lang} 390: Tab goes through the time zones (one stop${strip ? ', and the strip in Firefox' : ''}), the two buttons, the grid (one stop, its first header), the six copy buttons, then the four logs`,
    left && same(order.slice(strip), want), `${stops.length} stops${left ? ', then out of the demos' : ', the focus never seen to leave the demos'}${missed.length ? `, nothing read after Tab ${missed.join(', ')}` : ''}: ${order.join(' → ')}`);
  check(`${lang} 390: every stop, the strip included, matches :focus-visible and looks different from the same element at rest`, stops.every((s) => s.changes), JSON.stringify(stops.filter((s) => !s.changes).map((s) => ({ name: s.name, focused: s.focused, rest: rest[s.i] }))));
  /* not covered by the docs header (WCAG 2.4.11), across the width, and at least half in view (Firefox scrolls a
     focused element only when it is wholly out of view, so the lower edge of a tall one can stay below the window) */
  const least = Math.min(...stops.map((x) => x.shown));
  check(`${lang} 390: every stop is below the docs header, across the width, at least half in view, inside the boxes that clip it`, stops.every((x) => x.below && x.across && x.shown >= 0.5 && x.inside),
    `header ${header.toFixed(0)} px · least in view ${(least * 100).toFixed(0)}% · fully in view ${stops.filter((x) => x.shown >= 0.999).length}/${stops.length} · read at frame ${Math.max(...stops.map((x) => x.frames))} at most · ${JSON.stringify(stops.filter((x) => !x.below || !x.across || x.shown < 0.5 || !x.inside))}`);

  /* in the grid: End reaches the last column, scrolled into the table's view */
  await grid.locator('[tabindex="0"]').focus();
  await p.keyboard.press('End');
  const last = await until(() => p.evaluate(() => { const a = document.activeElement, cell = a.closest('[data-c]'), box = a.closest('.sg-table'); const r = cell.getBoundingClientRect(), q = box.getBoundingClientRect(); return { c: +cell.dataset.c, text: cell.textContent.trim(), within: r.left >= q.left - 1 && r.right <= q.right + 1, scrolled: box.scrollLeft, room: box.scrollWidth - box.clientWidth }; }), (v) => v.c === 4 && v.within);
  check(`${lang} 390: End in the grid reaches the total column, scrolled fully into the table's view`, last.c === 4 && last.within && last.scrolled > 0, JSON.stringify(last));
  check(`${lang} 390: after the walk the page still does not scroll sideways`, (await pageScroll()) === 0, `${await pageScroll()} px`);
});
