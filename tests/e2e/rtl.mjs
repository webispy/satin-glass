// Right to left by the nearest dir attribute, through the docs' production build (whose CSS minifier would rewrite a
// :dir() selector into a list of right-to-left languages): the data table's column line and a meter's growth move to
// the inline start and end, an LTR section inside an RTL page stays left to right, a navigation stack's edge shadow
// follows the direction its motion uses, and its back arrow turns round; grouped list rows, breadcrumbs and pagination
// mirror (alignment, separators, arrows that point along the line); the drawer's header pads its start, and its body's
// classic scrollbar stays at the inline end, with its room given back on that side (#242); a checkbox's real input stays
// over its drawn box.
// usage: node tests/e2e/rtl.mjs   (BROWSER=webkit|firefox optional; vite preview on :4173 or E2E_PORT)
// covers: data, navigation, overlays, layout, foundation, selection   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch(engine === 'firefox' ? { firefoxUserPrefs: { 'network.security.ports.banned.override': pw.PORT } } : {});
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const U = (id) => `${pw.GALLERY}/?lang=en#/${id}`;
const errors = [];
const page = async (id) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(U(id)); await p.waitForSelector('.docs__page'); await p.waitForTimeout(800);
  return p;
};

{
  const p = await page('table');
  const t = await p.evaluate(() => {
    /* a cell with a column line drawn (the demo's columnLines="groups"): its line's layer, the second background */
    const td = document.querySelector('.sg-table td.sg-table__vline'), table = td.closest('.sg-table'), host = table.parentElement;
    const line = (el) => getComputedStyle(el).backgroundPosition.split(',')[1].trim();
    const drawn = getComputedStyle(td).backgroundImage.split('linear-gradient').length > 2 && !/rgba\(0, 0, 0, 0\)\)$/.test(getComputedStyle(td).backgroundImage);
    /* a fling placeholder row, as the table draws one on a fast scroll: the bar's place and the line's */
    const tr = document.createElement('tr'); tr.className = 'sg-table__fling';
    for (const bar of [null, '', 'end', 'center']) { const c = document.createElement('td'); if (bar !== null) c.dataset.bar = bar; tr.append(c); }
    td.closest('tbody').append(tr);
    const fling = () => [...tr.children].map((c) => getComputedStyle(c).backgroundPosition.replace(/\s+/g, ' '));
    const ltr = { line: line(td), fling: fling() };
    document.documentElement.dir = 'rtl';
    const rtl = { line: line(td), fling: fling() };
    td.setAttribute('dir', 'ltr'); const ownDir = line(td); td.removeAttribute('dir');   /* a cell with its own dir keeps the table's side */
    host.setAttribute('dir', 'ltr'); const nested = line(td); host.removeAttribute('dir');
    document.documentElement.dir = ''; tr.remove();
    return { drawn, ltr, rtl, ownDir, nested };
  });
  ok('table: the column line is drawn at the inline end (right, then left right to left)', t.drawn && t.ltr.line.startsWith('100%') && t.rtl.line.startsWith('0%'), JSON.stringify({ drawn: t.drawn, ltr: t.ltr.line, rtl: t.rtl.line }));
  ok('table: a cell with its own dir keeps the line on the table\'s side', t.ownDir === t.rtl.line, JSON.stringify(t.ownDir));
  ok('table: an LTR section inside an RTL page stays left to right', t.nested === t.ltr.line, JSON.stringify(t.nested));
  /* fling cells: [plain, bar at start, bar at end, centred bar]; the bar layer leads where there is one */
  const startOf = (pos) => pos.split(',')[0].trim();
  /* 12 px in from the start (left 12px) is `12px` left to right and `calc(100% - 12px)` right to left, and the reverse
     for a bar at the end; the line (the layer after the bar) is at 100 % or 0 % */
  const IN = '12px', FAR = 'calc(100% - 12px)', lineOf = (pos) => pos.split(',').at(-2).trim();
  ok('table: fling placeholders mirror (the bar at the start or end, the line at the end)',
    startOf(t.ltr.fling[1]).startsWith(IN) && startOf(t.rtl.fling[1]).startsWith(FAR) && startOf(t.ltr.fling[2]).startsWith(FAR) && startOf(t.rtl.fling[2]).startsWith(IN)
    && t.ltr.fling.every((f) => lineOf(f).startsWith('100%')) && t.rtl.fling.every((f) => lineOf(f).startsWith('0%')), JSON.stringify({ ltr: t.ltr.fling, rtl: t.rtl.fling }));
  await p.context().close();
}
{
  const p = await page('charts');
  /* a part-full fill: its start edge on the track's inline start, its end short of the other */
  const m = await p.evaluate(() => ['.sg-meter__fill', '.sg-barmeter__fill'].map((sel) => [...document.querySelectorAll(sel)].find((f) => f.offsetWidth > 0 && f.offsetWidth < f.parentElement.clientWidth - 1)).filter(Boolean).map((f) => {
    const gaps = () => { const a = f.getBoundingClientRect(), b = f.parentElement.getBoundingClientRect(); return [Math.round(a.left - b.left), Math.round(b.right - a.right)]; };
    const ltr = gaps(); document.documentElement.dir = 'rtl'; const rtl = gaps(); document.documentElement.dir = '';
    return { kind: f.className, ltr, rtl };
  }));
  ok('meter and bar meter: the fill grows from the inline start', m.some((x) => /barmeter/.test(x.kind)) && m.some((x) => !/barmeter/.test(x.kind)) && m.every((x) => x.ltr[0] === 0 && x.ltr[1] > 0 && x.rtl[1] === 0 && x.rtl[0] > 0), JSON.stringify(m));
  await p.context().close();
}
for (const dir of ['ltr', 'rtl']) {
  const p = await page('lists');
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  await p.locator('[data-demo="nav-stack"] .sg-list-item', { hasText: 'Profile' }).first().click(); await p.waitForTimeout(900);
  const n = await p.evaluate(() => { const s = document.querySelector('[data-demo="nav-stack"] .sg-nav'), pg = s.querySelector('.sg-nav__page:not([data-depth="0"])');
    const x = parseFloat(getComputedStyle(pg).boxShadow.replace(/rgba?\([^)]*\)/, '').trim()); return { mark: s.hasAttribute('data-sg-rtl'), x }; });
  ok(`navigation stack (${dir}): the pushed page's edge shadow is on its start side`, dir === 'rtl' ? n.mark && n.x > 0 : !n.mark && n.x < 0, JSON.stringify(n));
  /* the back arrow points to the page below (right, right to left); the page's background reaches on past its end
     edge (where an overshooting push would show the page below) */
  const back = await p.evaluate(() => { const s = document.querySelector('[data-demo="nav-stack"] .sg-nav'), pg = s.querySelector('.sg-nav__page:not([data-depth="0"])'), a = getComputedStyle(pg, '::after');
    return { arrow: new DOMMatrix(getComputedStyle(pg.querySelector('.sg-nav__back > svg')).transform).a, after: [a.left, a.right].map((v) => Math.round(parseFloat(v) / pg.offsetWidth * 100)) }; });
  ok(`navigation stack (${dir}): the back arrow points to the page below; the page reaches on past its end edge`,
    back.arrow === (dir === 'rtl' ? -1 : 1) && (dir === 'rtl' ? back.after[1] === 100 : back.after[0] === 100), JSON.stringify(back));
  await p.context().close();
}
/* grouped list rows (the stack's first page), breadcrumbs and pagination mirror: rows' text and separators start at the
   inline start, chevrons that point along the line turn round; icons that do not point (a row's leading tile, a
   breadcrumb's home) stay as they are */
for (const dir of ['ltr', 'rtl']) {
  const p = await page('lists');
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  const l = await p.evaluate(() => {
    const s = document.querySelector('[data-demo="nav-stack"] .sg-nav'), row = s.querySelector('.sg-list-row + .sg-list-row:has(> button.sg-list-item)');
    const btn = row.querySelector(':scope > button'), r = row.getBoundingClientRect(), sep = getComputedStyle(row, '::before');
    const sx = (el) => new DOMMatrix(getComputedStyle(el).transform).a;
    return { align: getComputedStyle(btn).textAlign, sepStart: Math.round(parseFloat(sep.left)), sepEnd: Math.round(parseFloat(sep.right)), w: Math.round(r.width),
      chevron: sx(s.querySelector('.sg-list-item__chevron')), tile: sx(s.querySelector('.sg-list-item__leading svg')) };
  });
  const sepOk = dir === 'rtl' ? l.sepStart === 0 && l.sepEnd > 16 : l.sepEnd === 0 && l.sepStart > 16;
  ok(`grouped list (${dir}): button rows align to the start, separators start under the text, the chevron points inward; the tile stays`,
    l.align === 'start' && sepOk && l.chevron === (dir === 'rtl' ? -1 : 1) && l.tile === 1, JSON.stringify(l));
  await p.context().close();
  const q = await page('display');
  await q.evaluate((d) => { document.documentElement.dir = d; }, dir);
  const c = await q.evaluate(() => { const n = document.querySelector('[data-demo="breadcrumbs"] .sg-breadcrumbs'), sx = (el) => new DOMMatrix(getComputedStyle(el).transform).a;
    return { sep: [...n.querySelectorAll('.sg-crumb__sep')].map(sx), home: sx(n.querySelector('.sg-crumb__item > svg')) }; });
  ok(`breadcrumbs (${dir}): the separators point down the trail; the home icon stays`, c.sep.length > 0 && c.sep.every((x) => x === (dir === 'rtl' ? -1 : 1)) && c.home === 1, JSON.stringify(c));
  await q.context().close();
  const g = await page('navigation');
  await g.evaluate((d) => { document.documentElement.dir = d; }, dir);
  const pg = await g.evaluate(() => { const n = document.querySelector('.docs__page .sg-pagination'), steps = [...n.querySelectorAll('.sg-pagination__step')];
    return steps.map((b) => ({ x: Math.round(b.getBoundingClientRect().left), flip: new DOMMatrix(getComputedStyle(b.querySelector('svg')).transform).a })); });
  /* previous is at the start (right, right to left) and points there */
  ok(`pagination (${dir}): previous sits at the start and points to it, next at the end`, pg.every((s) => s.flip === (dir === 'rtl' ? -1 : 1)) && (dir === 'rtl' ? pg[0].x > pg[1].x : pg[0].x < pg[1].x), JSON.stringify(pg));
  await g.context().close();
}
for (const dir of ['ltr', 'rtl']) {
  const p = await page('overlays');
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  await p.getByRole('button', { name: 'Open filters' }).click(); await p.waitForTimeout(700);
  const d = await p.evaluate(() => { const cs = getComputedStyle(document.querySelector('.sg-drawer__header')); return [parseFloat(cs.paddingLeft), parseFloat(cs.paddingRight)]; });
  ok(`drawer (${dir}): the header pads its start 20 px and its end 10 px`, dir === 'rtl' ? d[0] === 10 && d[1] === 20 : d[0] === 20 && d[1] === 10, JSON.stringify(d));
  await p.context().close();
}

/* the drawer's body with a classic scrollbar (#242): right to left, both before and after the body overflows, the bar
   is on the left (the inline end), the padding gives its room back on that side (20 px from the start and
   max(20, 8 + gutter) from the end, from the panel's inner edges), and the scroller stays inside the rounded corners.
   Geometry only (an element screenshot would switch Chromium to overlay scrollbars); a probe of its own tells whether
   the engine draws classic scrollbars here */
{
  const cb = await pw[engine].launch(engine === 'chromium' ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : engine === 'firefox' ? { firefoxUserPrefs: { 'network.security.ports.banned.override': pw.PORT } } : {});
  for (const dir of ['ltr', 'rtl']) {
    const ctx = await cb.newContext({ viewport: { width: 1280, height: 900 } });
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(U('overlays')); await p.waitForSelector('.docs__page'); await p.waitForTimeout(800);
    await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
    /* the panels' bar: thin, the system's own in forced colours */
    const classic = await p.evaluate(() => { const d = document.createElement('div'); d.style.cssText = `position:absolute;width:100px;height:100px;overflow:scroll;scrollbar-width:${matchMedia('(forced-colors: active)').matches ? 'auto' : 'thin'}`; document.body.append(d); const w = d.offsetWidth - d.clientWidth; d.remove(); return w; });
    if (!classic) { console.log(`SKIP drawer scrollbar (${dir}): ${engine} headless draws overlay scrollbars here`); await ctx.close(); continue; }
    await p.getByRole('button', { name: 'Open filters' }).click(); await p.waitForTimeout(800);
    const read = () => p.evaluate(() => {
      const b = document.querySelector('.sg-drawer__body'), pa = b.parentElement, pc = getComputedStyle(pa), pr = pa.getBoundingClientRect(), r = b.getBoundingClientRect(), t = b.firstElementChild.getBoundingClientRect();
      const R = parseFloat(pc.borderBottomLeftRadius), room = (dx, dy) => R - Math.hypot(R - dx, R - dy), rtl = getComputedStyle(b).direction === 'rtl';
      const left = t.left - pr.left - parseFloat(pc.borderLeftWidth), right = pr.right - t.right - parseFloat(pc.borderRightWidth);
      return { gutter: b.offsetWidth - b.clientWidth, barLeft: b.clientLeft > 0, width: t.width, start: rtl ? right : left, end: rtl ? left : right, overflow: b.scrollHeight > b.clientHeight,
        room: Math.min(room(r.left - pr.left, pr.bottom - r.bottom), room(pr.right - r.right, pr.bottom - r.bottom)) };
    });
    const a = await read();
    await p.evaluate(() => { const d = document.createElement('div'); d.style.height = '2000px'; document.querySelector('.sg-drawer__body').append(d); });
    await p.waitForTimeout(200);
    const z = await read();
    const gaps = (x) => Math.abs(x.start - 20) < 0.5 && Math.abs(x.end - Math.max(20, 8 + classic)) < 0.5;
    ok(`drawer scrollbar (${dir}): the ${classic} px bar is on the ${dir === 'rtl' ? 'left' : 'right'} before and after the body overflows, the text keeps its width and its gaps, and the scroller stays inside the corners`,
      !a.overflow && z.overflow && a.gutter === classic && z.gutter === classic && a.barLeft === (dir === 'rtl') && z.barLeft === (dir === 'rtl') && gaps(a) && gaps(z) && Math.abs(z.width - a.width) < 0.5 && z.room > 0,
      JSON.stringify({ before: a, after: z }));
    await ctx.close();
  }
  await cb.close();
}

{
  /* a checkbox and a radio: the real input lies over the drawn box, at the start of the line either way (Checkbox-3);
     right to left the box is on the right, and the input with it, not left over the end of the text */
  const p = await page('selection');
  const c = await p.evaluate(() => ['.sg-check:not(.sg-check--radio)', '.sg-check--radio'].map((sel) => {
    const el = document.querySelector(`[data-demo] ${sel}, .demo ${sel}`), box = el.querySelector('.sg-check__box'), input = el.querySelector('.sg-check__input');
    const off = () => Math.round(input.getBoundingClientRect().left - box.getBoundingClientRect().left);
    const ltr = off(); el.dir = 'rtl'; const rtl = off(); el.removeAttribute('dir');
    return { sel, ltr, rtl };
  }));
  ok('checkbox and radio: the real input lies over the drawn box, left to right and right to left', c.every((x) => x.ltr === 0 && x.rtl === 0), JSON.stringify(c));
  await p.context().close();
}

ok('no page errors during the whole run', errors.length === 0, [...new Set(errors)].slice(0, 3).join(' | '));
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
await b.close();
process.exitCode = failed ? 1 : 0;
