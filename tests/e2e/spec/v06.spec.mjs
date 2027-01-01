// The 0.6 parts on their docs pages (#1): ColumnChooser, Combobox `multiple`, FilterBar, Tabs `variant="pill"` and
// ScatterChart.
// ColumnChooser: a group's own checkbox is indeterminate while the group is partly shown and shows or hides it whole;
// the sticky column is locked, so hiding everything else leaves it; hiding the sorted column ends the sort; Escape
// gives the focus back; its list keeps off the popover's rounded corners (#245) with the checkboxes where they were,
// a checkbox reached by Tab shows its ring whole, and the thumb's ends are judged whole on macOS. (The last shown
// column that is not sticky cannot be hidden either: no docs table has one, so that is a unit test.) Combobox
// multiple: choosing toggles and keeps the list open; Backspace in the empty field removes the last chip; past
// `maxChips` a count stands in for the chips. FilterBar: a named group; the count and clear appear with the first
// criterion; clear resets them all and puts the focus on the first control. Pill tabs: they wrap, the selected pill is
// the raised one, and the keys are the underline tabs'. ScatterChart: the log/linear switch moves the points and
// brings them back; the highlighted points are labelled apart, inside the plot; the arrow keys go through the points
// from the left, reading each aloud.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/v06.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/v06 -g 'scatter' --trace on
//   (Q for settings: Q='?rm=1')
// components: Button, Checkbox, Chip, DataTable, SearchField, SegmentedControl, Select   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: data, selection, navigation, controls, overlays
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own, its steps in the suite's order; the checks are the suite's own lines, with the same names. Every
// read waits until what it checks holds (at most 3 s, read once a frame), or until the page, or the part of it read,
// is still (pw.quiet), rather than after a fixed pause, so a busy machine slows the suite down instead of failing it;
// the scatter's points are at rest once the chart has written nothing for two frames and they read alike after two
// more. No pause is left fixed. The demos' words are the docs pages' own (L, from their t({ en, ko })) and the
// components' built-in words (words.mjs), so the suite reads the docs in either language (#39). The page errors of
// every test are checked together at the end of the run (line-reporter.mjs).
import { test, check, skip, engine, launchDrawn, watch, pw, L, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

test.use({ pageOptions: { viewport: { width: 1280, height: 900 } } });

/* Q: display settings for the whole run, e.g. Q='?rm=1' */
const Q = process.env.Q || '';
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 600) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
/* a docs page, loaded: until its own content has replaced the Suspense fallback (an empty .docs__page), then still; it
   says whether it came */
const PAGE_IN = () => !!document.querySelector('.docs__page:not(:empty):not([role=alert])');
const go = async (p, route) => {
  await p.goto(`${pw.GALLERY}/${Q}#/${route}`);
  const came = await pw.until(p, PAGE_IN, null, { max: 10000 });
  await settle(p, 900);
  return came;
};
/* the next frame drawn (100 ms at most, for a page that draws none) */
const frame = (p) => p.evaluate(() => new Promise((r) => { requestAnimationFrame(() => r()); setTimeout(r, 100); }));
/* the value of `f` once it is truthy, read once a frame, or its last value after `ms`; a read still waiting then (a
   locator's text, which waits for its element) counts as nothing */
const until = async (p, f, ms = 3000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await Promise.race([f().catch(() => undefined), new Promise((r) => setTimeout(r, Math.max(0, end - Date.now())))]);
    if (v || Date.now() >= end) return v;
    await frame(p);
  }
};
const isFocused = (l) => l.evaluate((e) => e === document.activeElement);
/* whether a computed scrollbar-color's thumb (its first colour) draws nothing: the browsers give `transparent` as
   rgba(0, 0, 0, 0) */
const CLEAR = String.raw`^(transparent|rgba\([^)]*,\s*0\)|[a-z]+\([^)]*/\s*0\))(\s|$)`;
const clearThumb = (c) => new RegExp(CLEAR).test(c ?? '');

/* ================================================================ ColumnChooser */
test('column chooser', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'table');
  const demo = p.locator('[data-demo="table-groups"]');
  await demo.scrollIntoViewIfNeeded();
  const button = demo.locator('.sg-colchooser__button'), panel = p.locator('.sg-colchooser');
  /* a column's box by its hook; a group's own box by its name (a group takes no hook) */
  const box = (id) => hook(panel, 'checkbox', id), groupBox = (name) => panel.getByRole('checkbox', { name, exact: true });
  const heads = () => demo.locator('thead th[scope="col"]').allTextContents().then((l) => l.map((s) => s.trim()));
  const sortedHeads = () => demo.locator('thead th[aria-sort="ascending"], thead th[aria-sort="descending"]').allTextContents();
  const open = async () => { if (!(await panel.isVisible())) { await button.click(); await panel.waitFor(); } };
  const close = async () => { await p.keyboard.press('Escape'); return panel.waitFor({ state: 'hidden', timeout: 3000 }).then(() => true, () => false); };
  const SALES = L('Sales', '판매'), PRODUCT = L('Product', '상품'), RATING = L('Rating', '평점');
  const SALES_COLS = L('Units|Revenue|Returns', '판매량|매출|반품률').split('|'), salesCol = (h) => SALES_COLS.some((c) => h.startsWith(c));

  /* the count is a word of the button's name (not "열8/10"), and what it means is its description */
  const named = await button.evaluate((e) => ({ text: e.textContent, desc: document.getElementById(e.getAttribute('aria-describedby'))?.textContent }));
  check('column chooser: the button is named "열 8/10" and described "10개 중 8개 표시"', await demo.getByRole('button', { name: `${L('Columns', '열')} 8/10`, exact: true }).count() === 1 && named.desc === words().table.columnsShown(8, 10), JSON.stringify(named));
  await open();
  const sales = groupBox(SALES);
  check('column chooser: a partly shown group\'s own checkbox is indeterminate', await until(p, () => sales.evaluate((e) => e.indeterminate && !e.checked)));
  await sales.click();
  /* every column of the group, and nothing else lost */
  check('column chooser: the group\'s checkbox shows the whole group', await until(p, async () => { const l = await heads(); return await sales.evaluate((e) => e.checked && !e.indeterminate) && SALES_COLS.every((c) => l.some((h) => h.startsWith(c))) && l.length === 9; }), (await heads()).join(' | '));
  await sales.click();
  check('column chooser: and hides the whole group', await until(p, async () => { const l = await heads(); return await sales.evaluate((e) => !e.checked && !e.indeterminate) && !l.some(salesCol) && l.length === 6; }), (await heads()).join(' | '));
  check('column chooser: the sticky column is locked', await box('product').isDisabled() && await box('product').isChecked());

  /* hide everything that can be hidden: the sticky column stays */
  for (let guard = 0; guard < 20; guard++) {
    const next = panel.locator('input[type="checkbox"]:checked:not(:disabled)');
    const n = await next.count();
    if (!n) break;
    await next.first().click();
    await until(p, async () => (await next.count()) < n);
  }
  check('column chooser: hiding all the rest leaves the sticky column', await until(p, async () => { const l = await heads(); return l.length === 1 && l[0].startsWith(PRODUCT); }), (await heads()).join(' | '));
  await panel.getByRole('button').click();   /* the panel's one button, Show all */
  check('column chooser: show all brings every column back', await until(p, async () => (await heads()).length === 10), (await heads()).length);

  check('column chooser: Escape closes it and the focus goes back to its button', await close() && await until(p, () => isFocused(button)));

  /* the sorted column hidden: the sort ends, and it is not sorted when it shows again */
  await demo.locator('thead').getByRole('button', { name: new RegExp(RATING) }).click();
  const sorted = await until(p, async () => { const l = await sortedHeads(); return l.length === 1 && l[0].includes(RATING) ? l : null; });
  await open();
  await box('rating').click();
  const ended = await until(p, async () => (await sortedHeads()).length === 0 && !(await heads()).some((h) => h.startsWith(RATING)));
  check('column chooser: hiding the sorted column ends the sort', !!sorted && ended, `sorted ${JSON.stringify(sorted)}`);
  await box('rating').click();
  check('column chooser: shown again, the column is not sorted (the sort ended, it was not only out of sight)',
    await until(p, async () => (await heads()).some((h) => h.startsWith(RATING))) && (await sortedHeads()).length === 0, JSON.stringify(await sortedHeads()));
});

/* The column chooser inside the popover's rounded corners (#245): its list stops short of them (the rim, 4 px from the
   sides and 6 from the ends), so its square corners lie inside the 16 px curve, left to right and right to left; the
   checkboxes where they were (the list's content edge 10 px from the popover's ends and 14 from its sides); and each
   checkbox reached by Tab, and Show all, comes into view with its focus ring whole (the ring is drawn outside the box:
   the list's scroll padding and the 4 px the rim leaves at its ends). Then, with scrollbars in their own gutter
   (Chromium), the thumb scrolled to each end: its rows there as full as at its other end (the curve cut it by 4 px of
   its height before), read from two pictures of the gutter (the thumb shown and made transparent), judged on macOS
   only as composer-dock.spec.mjs and spec/code.spec.mjs do. */
/* the table page in `dir`, the column chooser opened from the keyboard and still */
const chooserAt = async (pg, dir) => {
  await go(pg, 'table');
  await pg.evaluate((d) => { document.documentElement.dir = d; }, dir);
  const btn = pg.locator('[data-demo="table-groups"] .sg-colchooser__button');
  await btn.evaluate((e) => e.scrollIntoView({ block: 'start' })); await pg.evaluate(() => scrollBy(0, -60));
  await btn.focus(); await pg.keyboard.press('Enter');
  await pg.locator('.sg-colchooser').waitFor(); await settle(pg, 700);
};
test.describe('column chooser in the popover\'s corners', () => {
  for (const dir of ['ltr', 'rtl']) test(dir, async ({ newPage }) => {
    const pg = await newPage();
    await chooserAt(pg, dir);
    const g = await pg.evaluate(() => {
      const pn = document.querySelector('.sg-colchooser'), s = pn.querySelector('[data-sg-content]'), pr = pn.getBoundingClientRect(), r = s.getBoundingClientRect(), cs = getComputedStyle(s), pcs = getComputedStyle(pn);
      const one = (rad, dx, dy) => { const R = parseFloat(rad) || 0; return dx >= R || dy >= R ? R : R - Math.hypot(R - dx, R - dy); };
      const room = Math.min(one(pcs.borderTopLeftRadius, r.left - pr.left, r.top - pr.top), one(pcs.borderTopRightRadius, pr.right - r.right, r.top - pr.top),
        one(pcs.borderBottomLeftRadius, r.left - pr.left, pr.bottom - r.bottom), one(pcs.borderBottomRightRadius, pr.right - r.right, pr.bottom - r.bottom));
      const rtl = cs.direction === 'rtl', start = rtl ? pr.right - (r.left + s.clientLeft + s.clientWidth - parseFloat(cs.paddingRight)) : r.left + s.clientLeft + parseFloat(cs.paddingLeft) - pr.left;
      /* the block insets from the rectangles alone (no sideways scrollbar here): clientHeight is a whole pixel, which put
         the bottom 0.1 px off where the list's height was a fraction (a CI runner's Firefox) */
      const top = r.top + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop) - pr.top, bottom = pr.bottom - r.bottom + parseFloat(cs.borderBottomWidth) + parseFloat(cs.paddingBottom);
      return { room: Math.round(room * 100) / 100, raw: [start, top, bottom], edges: [start, top, bottom].map((x) => Math.round(x * 10) / 10), scrolls: s.scrollHeight > s.clientHeight + 1 };
    });
    /* the start inset, right to left, is read past the scrollbar's gutter (clientWidth, a whole pixel): within half a
       pixel; the block insets, from rectangles, within rounding */
    const near = (x, want, by) => Math.abs(x - want) <= by;
    const { raw, ...shown } = g;
    check(`column chooser (${dir}): its list keeps off the popover's rounded corners, the checkboxes where they were`, g.scrolls && g.room > 0 && near(raw[0], 14, 0.5) && near(raw[1], 10, 0.05) && near(raw[2], 10, 0.05), JSON.stringify(shown));
    /* Tab through every control in the list: each one in order, its ring inside what the list shows */
    const cut = [], seen = [];
    const expected = await pg.evaluate(() => [...document.querySelectorAll('.sg-colchooser [data-sg-content] :is(input:not(:disabled), button)')].map((e) => e.closest('label')?.textContent.trim() || e.textContent.trim()));
    /* WebKit tabs to buttons only with Alt; Firefox does not scroll a control it shows whole, so a ring within 4 px of the
       edge may be cut there (design language 9, as in the panels): the control itself must still show */
    const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab', slack = engine === 'firefox' ? -4.5 : -0.5;
    await pg.evaluate(() => document.querySelector('.sg-colchooser [data-sg-content]').querySelector('input:not(:disabled), button').focus());
    for (let i = 0; i < 24; i++) {
      const f = await pg.evaluate(() => {
        const e = document.activeElement, s = document.querySelector('.sg-colchooser [data-sg-content]');
        if (!s || !s.contains(e)) return null;
        const box = e.matches('input') ? e.nextElementSibling : e, r = box.getBoundingClientRect(), sr = s.getBoundingClientRect(), cs = getComputedStyle(box);
        const o = parseFloat(cs.outlineWidth) + parseFloat(cs.outlineOffset), top = sr.top + s.clientTop, bottom = top + s.clientHeight;
        return { name: e.closest('label')?.textContent.trim() || e.textContent.trim(), outline: cs.outlineStyle, room: Math.round(Math.min(r.top - o - top, bottom - (r.bottom + o)) * 10) / 10 };
      });
      if (!f) break;
      seen.push(f.name);
      if (f.outline === 'none' || f.room < slack) cut.push(f);
      /* until the focus has moved on (a focus that stays shows as the same name twice), and the list has scrolled it into view */
      await pg.evaluate(() => { window.__e2eWas = document.activeElement; });
      await pg.keyboard.press(TAB);
      await pw.until(pg, () => document.activeElement !== window.__e2eWas, null);
      await settle(pg, 120);
    }
    check(`column chooser (${dir}): each checkbox and Show all reached by Tab, in order, shows its focus ring whole`, expected.length >= 10 && expected.at(-1) === L('Show all', '모두 보기') && JSON.stringify(seen) === JSON.stringify(expected) && cut.length === 0, `${JSON.stringify(seen)}; cut ${JSON.stringify(cut)}`);
  });
});

test('column chooser thumb, classic scrollbars', async ({ pageErrors }) => {
  if (engine !== 'chromium') skip('column chooser thumb', `the gutter's pictures are taken in Chromium only, where headless shows classic scrollbars (${engine} here)`);
  const sb = await launchDrawn();
  try {
    const ctx = await sb.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
    const pg = watch(await ctx.newPage(), pageErrors);
    await chooserAt(pg, 'ltr');
    const S = '.sg-colchooser > [data-sg-content]';
    /* whether this browser draws classic scrollbars here: a probe of its own, as thin as the panels' (v05.spec.mjs) */
    const probe = await pg.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;width:100px;height:100px;overflow:scroll;scrollbar-width:thin'; document.body.append(d); const w = d.offsetWidth - d.clientWidth; d.remove(); return w; });
    /* the list under the pointer, so its thumb shows */
    const hovered = (S) => document.querySelector(S)?.matches(':hover');
    for (const end of ['start', 'end']) {
      const k = await pg.evaluate(async ({ S, end }) => {
        const s = document.querySelector(S), pr = s.parentElement.getBoundingClientRect(), r = s.getBoundingClientRect(), w = s.offsetWidth - s.clientWidth;
        s.scrollTop = end === 'end' ? s.scrollHeight : 0;
        await new Promise((f) => { requestAnimationFrame(() => requestAnimationFrame(f)); setTimeout(f, 200); });
        return { x: r.right - w, y: pr.top, w, h: pr.height, mid: [r.left + r.width / 2, r.top + r.height / 2], at: s.scrollTop, max: s.scrollHeight - s.clientHeight };
      }, { S, end });
      /* no gutter: overlay scrollbars here (a SKIP), unless the probe has one, where the list has lost its own */
      if (!k.w && !probe) { console.log(`SKIP column chooser thumb, scrolled to the ${end}: no gutter (overlay scrollbars here)`); continue; }
      await pg.mouse.move(k.mid[0], k.mid[1]);
      const over = await pw.until(pg, hovered, S); await settle(pg, 300);
      const clip = { x: Math.floor(k.x) - 2, y: Math.floor(k.y), width: Math.ceil(k.w) + 4, height: Math.floor(k.h) };
      const shown = await pg.screenshot({ clip });
      await pg.evaluate((S) => document.querySelector(S).style.setProperty('scrollbar-color', 'transparent transparent', 'important'), S);
      /* until the thumb is transparent, then drawn so */
      await pw.until(pg, ({ S, CLEAR }) => new RegExp(CLEAR).test(getComputedStyle(document.querySelector(S)).scrollbarColor), { S, CLEAR }); await settle(pg, 150);
      const hidden = await pg.screenshot({ clip });
      await pg.evaluate((S) => document.querySelector(S).style.removeProperty('scrollbar-color'), S);
      const rows = await pg.evaluate(async ([a, c]) => {
        const load = async (b64) => { const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob()); const x = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d'); x.drawImage(bmp, 0, 0); return { w: bmp.width, h: bmp.height, d: x.getImageData(0, 0, bmp.width, bmp.height).data }; };
        const A = await load(a), C = await load(c), out = [];
        for (let y = 0; y < A.h; y++) { let n = 0; for (let x = 0; x < A.w; x++) { const i = (y * A.w + x) * 4; if (Math.max(Math.abs(A.d[i] - C.d[i]), Math.abs(A.d[i + 1] - C.d[i + 1]), Math.abs(A.d[i + 2] - C.d[i + 2])) >= 24) n++; } out.push(n); }
        return out;
      }, [shown.toString('base64'), hidden.toString('base64')]);
      const first = rows.findIndex((n) => n > 0), last = rows.length - 1 - [...rows].reverse().findIndex((n) => n > 0);
      const head = rows.slice(first, first + 12), tail = rows.slice(Math.max(first, last - 11), last + 1).reverse();
      /* at the end asked for (the list scrolls, and was scrolled there), under the pointer */
      const there = k.max > 1 && (end === 'start' ? k.at === 0 : k.at >= k.max - 1);
      const whole = k.w > 0 && there && over && first >= 0 && last - first >= 40 && head.every((n, i) => Math.abs(n - tail[i]) <= 1);
      const detail = JSON.stringify({ first, last, head, tail, bar: k.w, at: `${k.at}/${k.max}`, over });
      if (process.platform !== 'darwin') console.log(`INFO column chooser thumb, scrolled to the ${end}: judged on macOS only (here: ${process.platform}) — ${detail}`);
      else check(`column chooser thumb, scrolled to the ${end}: its two ends alike (the popover's curve cuts neither)`, whole, detail);
    }
    /* the pointer on the rim's strip (above the list, inside the popover): the thumb still shows. The focus on the
       popover itself and the pointer off it first, so neither the list's focus nor its hover shows the thumb: there the
       thumb is hidden (and shown, in high contrast, where it always shows); then until the pointer is on the popover and
       off its list */
    const thumbOf = (S) => getComputedStyle(document.querySelector(S)).scrollbarColor;
    await pg.locator('.sg-colchooser').focus();
    await pg.mouse.move(2, 2);
    const away = await pw.until(pg, (S) => !document.querySelector('.sg-colchooser').matches(':hover') && !document.querySelector(S).matches(':focus-within'), S);
    const before = await pg.evaluate(thumbOf, S), hc = /[?&]hc=1/.test(Q);
    const rimAt = await pg.evaluate(() => { const r = document.querySelector('.sg-colchooser').getBoundingClientRect(); return [r.left + r.width / 2, r.top + 3]; });
    await pg.mouse.move(rimAt[0], rimAt[1]);
    const onRim = await pw.until(pg, (S) => document.querySelector('.sg-colchooser').matches(':hover') && !document.querySelector(S).matches(':hover'), S);
    const thumb = await pg.evaluate(thumbOf, S), gutter = await pg.evaluate((S) => { const s = document.querySelector(S); return s.offsetWidth - s.clientWidth; }, S);
    check('column chooser: the thumb shows with the pointer on the rim', away && (hc ? !clearThumb(before) : clearThumb(before)) && onRim && thumb && !clearThumb(thumb) && (gutter > 0 || !probe),
      `${before} → ${thumb}, gutter ${gutter}${away ? '' : '; the focus or the pointer still on it before'}${onRim ? '' : '; the pointer not on the rim alone'}`);
  } finally {
    await sb.close();
  }
});

/* ================================================================ FilterBar */
test('filter bar', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'table');
  const demo = p.locator('[data-demo="filterbar"]');
  await demo.scrollIntoViewIfNeeded();
  const bar = demo.getByRole('group', { name: L('Product filters', '상품 필터') });
  /* the bar's own Clear, beside its count: in English the search field's clear button has the same name. `anyClear`,
     for where no Clear may show at all */
  const anyClear = bar.getByRole('button', { name: L('Clear', '초기화'), exact: true }), count = bar.locator('.sg-filterbar__count');
  const clear = bar.locator('.sg-filterbar__applied').getByRole('button');   /* the one button beside the count */
  const category = hook(bar, 'combobox', 'category'), search = bar.getByRole('searchbox');
  /* the count's words, or null while it is not there (a read that does not wait for it) */
  const said = async () => ((await count.count()) ? count.textContent() : null);
  const applied = (n) => L(n === 1 ? '1 filter' : `${n} filters`, `필터 ${n}개`);
  check('filter bar: a named group, with no count or clear while nothing applies', await bar.count() === 1 && await anyClear.count() === 0 && await count.count() === 0);
  await hook(bar, 'button', 'in-stock').click();
  check('filter bar: the first criterion shows the count and clear', await until(p, async () => (await said()) === applied(1) && await clear.isVisible()), await said());
  await hook(bar, 'button', 'cheap').click();
  await search.fill('a');
  await category.click();
  await hook(p.locator(`[id="${await category.getAttribute('aria-controls')}"]`), 'option', 'kitchen').click();
  check('filter bar: each criterion counts (chips, search and the filter select)', await until(p, async () => (await said()) === applied(4)), await said());
  await clear.click();
  const shows = () => category.textContent().then((s) => s.replace(/\s+/g, ''));
  check('filter bar: clear resets every criterion and goes away with the count', await until(p, async () => await bar.locator('[aria-pressed="true"]').count() === 0 && await search.inputValue() === ''
    && (await shows()) === L('CategoryAll', '분류전체') && await anyClear.count() === 0 && await count.count() === 0), await shows());
  check('filter bar: and the focus goes to the first control', await until(p, () => isFocused(search)), await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)));
});

/* ================================================================ Combobox multiple */
test('combobox multiple', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const demo = p.locator('[data-demo="combobox-multiple"]');
  await demo.scrollIntoViewIfNeeded();
  const cb = hook(demo, 'combobox', 'cities');
  const field = demo.locator('.sg-combobox').first();
  const chips = () => field.locator('.sg-combobox__chip-text').allTextContents().then((l) => l.join());
  /* the list a field opens (both fields list the same cities), an option in it by its hook; `list`: any list, to see
     them all gone */
  const list = p.getByRole('listbox'), listOf = async (input = cb) => list.and(p.locator(`[id="${await input.getAttribute('aria-controls')}"]`));
  const option = async (id, input = cb) => hook(await listOf(input), 'option', id);
  const opened = async () => await cb.getAttribute('aria-expanded') === 'true' && await (await listOf()).isVisible();
  /* Escape, twice if once did not close it; whether it closed */
  const shut = async (input) => { await p.keyboard.press('Escape'); if (!(await until(p, async () => await input.getAttribute('aria-expanded') === 'false', 800))) await p.keyboard.press('Escape'); return !!(await until(p, async () => await input.getAttribute('aria-expanded') === 'false')); };
  const SEOUL = L('Seoul', '서울'), BUSAN = L('Busan', '부산'), INCHEON = L('Incheon', '인천');
  const cities = (n) => L(`${n} cities`, `도시 ${n}곳`);
  check('combobox multiple: the chosen values are chips', (await chips()) === [SEOUL, BUSAN].join(), await chips());
  await cb.click();
  const isOpen = await until(p, opened);
  check('combobox multiple: the list is multi-selectable', isOpen && await (await listOf()).getAttribute('aria-multiselectable') === 'true');
  await (await option('incheon')).click();
  check('combobox multiple: choosing adds a chip and keeps the list open', await until(p, async () => (await chips()) === [SEOUL, BUSAN, INCHEON].join() && await opened() && await isFocused(cb)), await chips());
  check('combobox multiple: the chosen option is marked', await (await option('incheon')).getAttribute('aria-selected') === 'true');
  await (await option('incheon')).click();
  check('combobox multiple: choosing it again takes it away, and the list stays open', await until(p, async () => (await chips()) === [SEOUL, BUSAN].join() && await opened() && await (await option('incheon')).getAttribute('aria-selected') === 'false'), await chips());
  /* closed first: Backspace removes the chip with the list open too */
  const shut1 = await shut(cb);
  await cb.focus();
  /* and stays closed with the focus in the field, the list gone once its exit has run */
  const closed = shut1 && !!(await until(p, async () => await cb.getAttribute('aria-expanded') === 'false' && await list.count() === 0 && await isFocused(cb) && await cb.inputValue() === ''));
  await p.keyboard.press('Backspace');
  check('combobox multiple: Backspace in the empty field removes the last chip', closed && await until(p, async () => (await chips()) === SEOUL), `${await chips()}${closed ? '' : '; the list did not close before'}`);
  await shut(cb);

  const filter = demo.locator('.sg-combobox').nth(1), fcb = filter.getByRole('combobox');
  const counted = async () => { const c = filter.locator('.sg-combobox__count'); return (await c.count()) ? c.textContent() : null; };
  const fchips = () => filter.locator('.sg-combobox__chip-text').allTextContents().then((l) => l.join());
  check('combobox multiple: past maxChips a count stands in for the chips', await filter.locator('.sg-combobox__chip').count() === 0 && (await counted()) === cities(3), await counted());
  const mid = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
  const off = Math.abs(await mid(filter.locator('.sg-combobox__count')) - await mid(fcb));
  check('combobox multiple: and the count sits on the text\'s line, so the field stays one line high', off < 4, `${off.toFixed(1)} px apart`);
  /* back under the limit the chip returns; over it again, the count */
  await fcb.click();
  await until(p, async () => await fcb.getAttribute('aria-expanded') === 'true' && await (await listOf(fcb)).isVisible());
  await (await option('busan', fcb)).click();
  await until(p, async () => (await counted()) === cities(2));
  await (await option('daegu', fcb)).click();
  check('combobox multiple: down to maxChips, the chip comes back instead of the count', await until(p, async () => (await fchips()) === SEOUL && await filter.locator('.sg-combobox__count').count() === 0), await fchips());
  await (await option('busan', fcb)).click();
  check('combobox multiple: and past it again, the count', await until(p, async () => await filter.locator('.sg-combobox__chip').count() === 0 && (await counted()) === cities(2)), await counted());
});

/* ================================================================ Tabs, pill */
test('pill tabs', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'navigation');
  const demo = p.locator('[data-demo="tabs-pill"]');
  await demo.scrollIntoViewIfNeeded();
  /* the tabs by their place, the order the keys are checked against: the first (all), the second, the one selected at
     first (the third), the one after it, and the one before the last (the last is disabled, so End stops there) */
  const tabs = demo.getByRole('tab'), tab = (i) => tabs.nth(i);
  const ALL = 0, KNOW = 1, REASON = 2, CODE = 3, KOREAN = (await tabs.count()) - 2;
  const lines = await tabs.evaluateAll((l) => new Set(l.map((e) => Math.round(e.getBoundingClientRect().top))).size);
  const listOver = await demo.getByRole('tablist').evaluate((e) => e.scrollWidth - e.clientWidth);
  check('pill tabs: they wrap onto more lines rather than scroll', lines > 1 && listOver <= 0, `${lines} lines, ${listOver} px over`);
  check('pill tabs: no underline', await demo.locator('.sg-tabs__indicator').count() === 0);
  const shadow = (name) => tab(name).evaluate((e) => getComputedStyle(e).boxShadow);
  check('pill tabs: the selected pill is raised (a shadow), the others are not', await until(p, async () => (await shadow(REASON)) !== 'none' && (await shadow(KNOW)) === 'none'), `${await shadow(REASON)} · ${await shadow(KNOW)}`);
  /* the key moved the selection and the focus to the tab named */
  const at = (name) => until(p, async () => await tab(name).getAttribute('aria-selected') === 'true' && await isFocused(tab(name)));
  await tab(REASON).focus();
  await p.keyboard.press('ArrowRight');
  check('pill tabs: → selects the next', await at(CODE));
  await p.keyboard.press('End');
  check('pill tabs: End skips the disabled last one', await at(KOREAN));
  await p.keyboard.press('ArrowRight');
  check('pill tabs: → at the end wraps to the first', await at(ALL));
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
  const further = await at(REASON);
  await p.keyboard.press('Home');
  check('pill tabs: Home from further along goes back to the first', further && await at(ALL), `two → reached ${REASON}: ${further}`);
  check('pill tabs: the shadow follows the selection, and the pill left behind loses it',
    await until(p, async () => (await shadow(ALL)) !== 'none' && (await shadow(REASON)) === 'none'), `left behind: ${await shadow(REASON)}`);
});

/* ================================================================ ScatterChart */
const SCATTER = '[data-demo="scatter"]';
/* page side: whether a label is drawn: visible, filled, and neither it nor anything round it up to the chart hidden or
   at opacity 0 (rebuilt in the page with new Function) */
const SHOWN = String((e) => {
  const cs = getComputedStyle(e);
  if (cs.visibility !== 'visible' || cs.fill === 'none') return false;
  for (let x = e; x && !x.classList?.contains('sg-scatter'); x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || +c.opacity === 0) return false; }
  return true;
});
/* a point's centre in the SVG's own coordinates, whatever its shape: a circle's is written on it, a triangle's (three
   corners) lies 6.6 of its 11.2 units from the tip (chart-marks.tsx), any other's in the middle of its corners */
const CENTRE = String((e) => {
  if (e.tagName === 'circle') return { cx: +e.getAttribute('cx'), cy: +e.getAttribute('cy') };
  const at = [...e.getAttribute('d').matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]), xs = at.map((c) => c[0]), ys = at.map((c) => c[1]);
  const mid = (l) => (Math.min(...l) + Math.max(...l)) / 2;
  return { cx: mid(xs), cy: at.length === 3 ? ys[0] + ((ys[1] - ys[0]) * 6.6) / 11.2 : mid(ys) };
});
const centresOf = (p) => p.evaluate(({ S, CENTRE }) => { const at = new Function(`return ${CENTRE}`)(); return [...document.querySelectorAll(`${S} .sg-scatter__point`)].map((c) => at(c).cx); }, { S: SCATTER, CENTRE });
/* the chart drawn: its width comes from a ResizeObserver and its drawing as a transition after it, and a page that has
   not drawn it yet is still too (pw.quiet), so until its points are there; then until they are at rest */
const drawn = async (p) => (await pw.until(p, (S) => document.querySelectorAll(`${S} .sg-scatter__point`).length > 5, SCATTER, { max: 10000 })) && pw.quiet(p, { root: SCATTER, max: 5000 });
/* each highlighted point's name, as the tooltip gives it with the pointer on the point (until that point is the active
   one and the tooltip names something, so a tooltip left from the last does not count), with where the point is; then
   the pointer away, until no point is active and the chart is still (`left`) */
const pickedNames = async (p, plot) => {
  const named = [];
  for (const c of await plot.locator('.sg-scatter__point[data-picked]').all()) {
    const r = await c.boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    const on = await pw.until(p, (e) => e.hasAttribute('data-active') && !!e.closest('.sg-scatter').querySelector('.sg-chart__tip-title')?.textContent.trim(), await c.elementHandle());
    named.push({ name: on ? (await plot.locator('.sg-chart__tip-title').textContent())?.trim() : null, x: r.x + r.width / 2, y: r.y + r.height / 2, cx: (await c.evaluate((e, C) => new Function(`return ${C}`)()(e), CENTRE)).cx });
  }
  await p.mouse.move(2, 2);
  const left = await pw.until(p, (S) => !document.querySelector(`${S} .sg-scatter__point[data-active]`), SCATTER) && await pw.quiet(p, { root: SCATTER });
  return { named, left };
};
test('scatter chart', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'charts');
  const demo = p.locator(SCATTER);
  await demo.scrollIntoViewIfNeeded();
  const plot = demo.locator('.sg-scatter');
  const points = () => centresOf(p);
  /* the price axis's ticks shown (a move mounts every tick it can draw, and hides those it does not) */
  const ticks = () => plot.locator('g[data-grid^="x"]:not([display="none"]) .sg-chart__tick').allTextContents();
  /* the points move on springs, which write each frame: at rest once the chart has written nothing for two frames, and
     read alike after two more; null if not within 5 s */
  const settled = async () => {
    const end = Date.now() + 5000;
    while (Date.now() < end) {
      if (!(await pw.quiet(p, { root: SCATTER, max: Math.max(100, end - Date.now()) }))) continue;
      const a = await points();
      if (!(await pw.quiet(p, { root: SCATTER, max: Math.max(100, end - Date.now()) }))) continue;
      const b = await points();
      if (a.length && a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 0.05)) return b;
    }
    return null;
  };
  await drawn(p);
  const log = await settled(), logTicks = await ticks();
  check('scatter: the points come to rest', !!log && log.length > 5, `${log?.length} points`);
  /* the price scale (data-case="scale"), its options by their hooks */
  const scale = (id) => hook(hook(demo, 'radiogroup', 'scale'), 'radio', id);
  await scale('linear').click();
  /* away from where they were before resting there, so a reading taken before the move started does not count */
  await pw.until(p, ({ S, log, CENTRE }) => { const at = new Function(`return ${CENTRE}`)(); return [...document.querySelectorAll(`${S} .sg-scatter__point`)].some((c, i) => Math.abs(at(c).cx - log[i]) > 2); }, { S: SCATTER, log, CENTRE });
  const lin = await settled(), linTicks = await ticks();
  const moved = lin?.length === log.length ? lin.filter((x, i) => Math.abs(x - log[i]) > 2).length : 0;
  /* every point still there, and an axis on either scale */
  check('scatter: the linear scale moves the points and the axis', moved > log.length / 2 && logTicks.length > 0 && linTicks.length > 0 && linTicks.join() !== logTicks.join(), `${moved}/${log.length} moved; ticks ${logTicks.length} → ${linTicks.length}`);
  await scale('log').click();
  /* back: every point reaches where it was (not merely stops) */
  const back = await pw.until(p, ({ S, log, CENTRE }) => { const at = new Function(`return ${CENTRE}`)(), now = [...document.querySelectorAll(`${S} .sg-scatter__point`)].map((c) => at(c).cx); return now.length === log.length && now.every((x, i) => Math.abs(x - log[i]) < 0.5); }, { S: SCATTER, log, CENTRE }, { max: 5000 });
  /* the labels follow their points: read once the chart is still. And the points are still where they were then (not
     passing through on their way elsewhere) */
  const still = await pw.quiet(p, { root: SCATTER, max: 5000 });
  const rest = await points(), stays = rest.length === log.length && rest.every((x, i) => Math.abs(x - log[i]) < 0.5);
  check('scatter: back on the log scale, every point is where it was', back && still && stays, JSON.stringify(rest.map((x, i) => +(x - log[i]).toFixed(1)).filter((d) => d)));

  /* the labels: one beside each highlighted (picked) point, apart, inside the plot area (the grid). Apart: two labels
     sharing some width have their lines at least a font size apart, measured from the line's middle and the font
     size, not the text's box, whose height is the font's whole line box in Firefox and the glyphs' in Chromium */
  const geo = await plot.evaluate((root, { SHOWN, CENTRE }) => {
    const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
    const drawn = new Function(`return ${SHOWN}`)();
    const labels = [...root.querySelectorAll('.sg-scatter__label')].map((e) => ({ ...box(e), shown: drawn(e), y: (box(e).t + box(e).b) / 2, fs: parseFloat(getComputedStyle(e).fontSize), text: e.textContent,
      ax: +e.getAttribute('x'), ay: +e.getAttribute('y'), end: e.getAttribute('text-anchor') === 'end', mid: e.getAttribute('text-anchor') === 'middle' }));
    const picked = [...root.querySelectorAll('.sg-scatter__point[data-picked]')].map(new Function(`return ${CENTRE}`)());
    const grid = [...root.querySelectorAll('.sg-chart__grid')].map(box);
    const area = { l: Math.min(...grid.map((g) => g.l)), r: Math.max(...grid.map((g) => g.r)), t: Math.min(...grid.map((g) => g.t)), b: Math.max(...grid.map((g) => g.b)) };
    return { labels, picked, area, grid: grid.length };
  }, { SHOWN, CENTRE });
  const { labels, picked, area, grid } = geo;
  /* which point is which: its name from the tooltip */
  const { named, left } = await pickedNames(p, plot);
  const overlap = labels.some((a, i) => labels.some((c, j) => j > i && a.l < c.r && c.l < a.r && Math.abs(a.y - c.y) < Math.max(a.fs, c.fs)));
  /* inside a plot area that is there (no grid gives an endless one) */
  const inside = grid > 0 && labels.every((a) => a.l >= area.l - 0.5 && a.r <= area.r + 0.5 && a.y >= area.t - 0.5 && a.y <= area.b + 0.5);
  /* each label is anchored 10 px from a picked point's centre: after it, or before it (text-anchor end) near the right
     edge or another picked point, on the point's line or, when nothing else is free, whole lines (15 px) below it; or
     centred over or under it when neither side is free. Read from the SVG's own coordinates: engines measure a text's
     box from different side bearings */
  const lines = (dy) => dy > -0.5 && Math.abs(dy / 15 - Math.round(dy / 15)) < 0.05;
  const anchored = (a, { cx, cy }) => Math.abs(a.ax - (a.mid ? cx : a.end ? cx - 10 : cx + 10)) < 0.5 && (a.mid ? Math.abs(Math.abs(a.ay - cy) - 16) < 0.5 : lines(a.ay - cy));
  /* each to a point of its own: the label naming a point beside that point, the two names apart */
  const own = (a) => { const n = named.find((x) => x.name === a.text); return n && picked.find((q) => Math.abs(q.cx - n.cx) < 0.01); };
  const beside = labels.length === 2 && picked.length === 2 && named.length === 2 && new Set(labels.map((a) => a.text)).size === 2 && labels.every((a) => { const q = own(a); return a.shown && q && anchored(a, q); });
  check('scatter: the two highlighted points are labelled, each beside its point', still && left && picked.length === 2 && labels.length === 2 && beside, JSON.stringify({ labels: labels.map((a) => [a.text, a.ax, a.end]), picked, named: named.map((n) => [n.name, n.cx]), still, left }));
  check('scatter: the labels sit apart and inside the plot area', still && labels.length === 2 && labels.every((a) => a.shown) && !overlap && inside, JSON.stringify({ labels: labels.map((a) => [Math.round(a.l), Math.round(a.r), Math.round(a.y)]), area, still }));

  /* the arrow keys: from the left, one point at a time, each read aloud by its name, the one the tooltip shows */
  await plot.focus();
  const sortedX = [...log].sort((a, c) => a - c);
  /* the active point at `x`, the tooltip naming it and the live region saying that name: what it read, or null */
  const read = () => p.evaluate(({ S, CENTRE }) => {
    const d = document.querySelector(S), c = d.querySelector('.sg-scatter .sg-scatter__point[data-active]'), lives = d.querySelectorAll('[aria-live="polite"]');
    return c ? { x: new Function(`return ${CENTRE}`)()(c).cx, name: d.querySelector('.sg-scatter .sg-chart__tip-title')?.textContent.trim(), said: lives[lives.length - 1]?.textContent.trim() } : null;
  }, { S: SCATTER, CENTRE });
  const steps = [];
  for (let i = 0; i < 6; i++) {
    await p.keyboard.press('ArrowRight');
    steps.push(await until(p, async () => { const s = await read(); return s && Math.abs(s.x - sortedX[i]) < 0.5 && s.name && s.said?.startsWith(s.name) ? s : null; }));
  }
  check('scatter: → goes through the points from the left, reading each aloud by its name', steps.every(Boolean) && new Set(steps.map((s) => s.name)).size === 6,
    steps.map((s) => (s ? `${s.x.toFixed(0)} ${s.name}` : '—')).join(' / '));
  await p.keyboard.press('ArrowLeft');
  check('scatter: ← steps back', await until(p, async () => Math.abs((await read())?.x - sortedX[4]) < 0.5));
  /* with points highlighted, the others are dimmed; the one the keys (or a pointer) picked shows whole. Waited for:
     the opacity eases over the fast duration */
  const act = () => plot.evaluate((root) => {
    const c = root.querySelector('.sg-scatter__point[data-active]'), others = [...root.querySelectorAll('.sg-scatter__point:not([data-picked]):not([data-active])')].map((o) => +getComputedStyle(o).opacity);
    return { picked: c.hasAttribute('data-picked'), opacity: +getComputedStyle(c).opacity, dimmed: others.length > 0 && others.every((o) => o < 1) };
  });
  check('scatter: the point the keys picked is not dimmed among the highlighted ones', await until(p, async () => { const a = await act(); return !a.picked && a.opacity === 1 && a.dimmed; }), JSON.stringify(await act()));
});

/* a chart's tooltip can be reached (WCAG 1.4.13, #605): from several places in each chart, the pointer goes to the
   middle of the tooltip that place opened, and the tooltip names the same point all the way and at rest there; Escape
   then puts it away, and the point under it does not open its own. A sweep along the chart still reads one point after
   another */
test('chart tooltips under the pointer', async ({ newPage }) => {
  const p = await newPage(); watch(p, 'chart tooltips');
  await go(p, 'charts');
  for (const [name, down] of [['line'], ['bar'], ['bar-horizontal', true], ['scatter'], ['span-chart']]) {
    const plot = p.locator(`[data-demo="${name}"] :is(.sg-chart__plot, .sg-spanchart__plot)`).first();
    await plot.evaluate((e) => e.scrollIntoView({ block: 'center' })); await settle(p, 300);
    const r = await plot.boundingBox();
    const tip = () => plot.evaluate((e) => { const t = e.querySelector('.sg-chart__tip'), q = t?.getBoundingClientRect(); return q ? { title: t.firstElementChild.textContent, x: q.x + q.width / 2, y: q.y + q.height / 2 } : null; });
    const to = async (x, y) => { await p.mouse.move(x, y); await frame(p); await frame(p); return tip(); };
    let tried = 0; const lost = [], back = [];
    for (const gy of [0.15, 0.3, 0.5, 0.7, 0.85]) for (const gx of [0.15, 0.42, 0.58, 0.85]) {
      const x = r.x + r.width * gx, y = r.y + r.height * gy;
      await to(2, 2);
      const at = await to(x, y);
      if (!at) continue;
      tried++;
      for (let i = 1; i <= 8; i++) { const now = await to(x + (at.x - x) * i / 8, y + (at.y - y) * i / 8); if (now?.title !== at.title) { lost.push([gx, gy, i, at.title, now?.title ?? null]); break; } }
      await p.keyboard.press('Escape'); await frame(p); await frame(p);
      const after = (await tip()) ?? await to(at.x + 2, at.y + 2); if (after) back.push([gx, gy, after.title]);
    }
    check(`${name}: the tooltip holds while the pointer goes to it and rests on it`, tried > 2 && lost.length === 0, JSON.stringify({ tried, lost }));
    check(`${name}: Escape there keeps every tooltip away`, tried > 2 && back.length === 0, JSON.stringify(back));
    if (name === 'scatter' || name === 'span-chart') continue;
    await to(2, 2);
    const read = new Set();
    for (let i = 0; i <= 48; i++) { const f = 0.12 + 0.76 * i / 48, d = 3 * Math.sin(i); const t = await (down ? to(r.x + r.width * 0.45 + d, r.y + r.height * f) : to(r.x + r.width * f, r.y + r.height * 0.45 + d)); if (t) read.add(t.title); }
    const need = name === 'line' ? 20 : down ? 7 : 5;
    check(`${name}: a sweep that drifts a little reads every point it passes`, read.size >= need, `${read.size} of ${need}`);
  }
});
/* on a phone, close points: each name stays nearer its own point than any other highlighted one (a name moved down a
   line used to sit right under the next point and read as its name) */
test('scatter chart at 390 px', async ({ newPage }) => {
  const pg = await newPage({ viewport: { width: 390, height: 844 } });
  await go(pg, 'charts');
  const plot = pg.locator(`${SCATTER} .sg-scatter`);
  await plot.scrollIntoViewIfNeeded();
  /* the points drawn and at rest (they pop in as the chart comes into view) */
  const ready = await drawn(pg);
  const { named, left } = await pickedNames(pg, plot);
  const labels = await plot.locator('.sg-scatter__label').evaluateAll((ls, SHOWN) => { const drawn = new Function(`return ${SHOWN}`)(); return ls.map((e) => { const r = e.getBoundingClientRect(); return { text: e.textContent, l: r.left, r: r.right, t: r.top, b: r.bottom, shown: drawn(e) }; }); }, SHOWN);
  const dist = (a, q) => Math.hypot(Math.max(a.l - q.x, 0, q.x - a.r), Math.max(a.t - q.y, 0, q.y - a.b));
  const near = labels.map((a) => { const own = named.find((n) => n.name === a.text); return { text: a.text, own: own ? dist(a, own) : Infinity, other: Math.min(...named.filter((n) => n !== own).map((n) => dist(a, n))) }; });
  /* two names, each the name of one of the two points */
  const apart = named.length === 2 && named.every((n) => n.name) && new Set(named.map((n) => n.name)).size === 2 && new Set(labels.map((a) => a.text)).size === 2 && labels.every((a) => a.shown);
  check('scatter (390 px): each name is nearer its own point than any other highlighted point', ready && left && apart && near.length === 2 && near.every((x) => x.own < x.other),
    `${near.map((x) => `${x.text} ${x.own.toFixed(1)} / ${x.other.toFixed(1)}`).join(' | ')}${ready && left ? '' : `; drawn ${ready}, pointer gone ${left}`}`);
});

/* a screen narrower than the panel's 220 px and its two 12 px margins (#303): the panel takes the width inside the
   margins, in both directions, and its rows still fit (no sideways scroll) */
test.describe('column chooser at 236 px', () => {
  for (const dir of ['ltr', 'rtl']) test(dir, async ({ newPage }) => {
    const pg = await newPage({ viewport: { width: 236, height: 700 } });
    await chooserAt(pg, dir);
    const g = await pg.evaluate(() => {
      const r = document.querySelector('.sg-colchooser').getBoundingClientRect(), s = document.querySelector('.sg-colchooser [data-sg-content]');
      return { left: +r.left.toFixed(1), right: +r.right.toFixed(1), width: +r.width.toFixed(1), view: document.documentElement.clientWidth, sideways: s.scrollWidth - s.clientWidth };
    });
    check(`column chooser at 236 px (${dir}): within the 12 px margins on both sides, its rows fitting`, g.left >= 11.5 && g.right <= g.view - 11.5 && g.width <= 220 && g.sideways <= 1, JSON.stringify(g));
  });
});
