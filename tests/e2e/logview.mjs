// LogView (#25) on the docs "Typography" page ("로그"): it opens at the last line, named by its title, with only the
// lines around the view drawn; streaming while following keeps the view at the end; a wheel or a key up pauses it,
// the first line in view stays put as lines arrive and the oldest are dropped, and Jump to end (named with the count
// of new lines) goes back and follows, the focus moving to the scroller when it had the button; End follows, Home
// goes to the top. Ctrl/Cmd+F inside the log opens its search: the active match is said with its line and shown
// inside the view on both axes, Enter moves on, Escape gives the focus back to the Search button. Not wrapped, lines
// scroll sideways under a gutter that stays put; wrapping keeps the line in view and fits the width. The four themes
// (the text and the numbers against the surface), 390 px and right to left. Dropping the oldest half under a paused
// view clamps its position without moving the line in view or following; the page's follow option off and Jump to end;
// Escape from the match buttons; a sole match shown again by Enter; forced colours. Not wrapped, the numbers are one
// sticky gutter column (#253), level with the rows and not selected with them.
// usage: node tests/e2e/logview.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: data, css
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

const open = async (q = 'rm=1&lang=ko', width = 1280) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${pw.GALLERY}/?${q}#/type`);
  const demo = p.locator('[data-demo="log"]');
  await demo.locator('.sg-logview__line').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await demo.scrollIntoViewIfNeeded();
  await p.waitForTimeout(200);
  const sc = demo.locator('.sg-logview__scroll');
  return { p, ctx, errs, demo, sc };
};
const state = (sc) => sc.evaluate((el) => {
  const v = el.getBoundingClientRect();
  const rows = [...el.querySelectorAll('.sg-logview__line')];
  const top = v.top + parseFloat(getComputedStyle(el).paddingTop) * 0;
  const firstIn = rows.find((r) => r.getBoundingClientRect().bottom > top + 0.5);
  return {
    top: el.scrollTop, dist: el.scrollHeight - el.clientHeight - el.scrollTop, rows: rows.length, sw: el.scrollWidth, cw: el.clientWidth,
    last: rows.at(-1)?.dataset.line, line: firstIn?.dataset.line, off: firstIn ? Math.round((firstIn.getBoundingClientRect().top - top) * 10) / 10 : null,
    jump: el.parentElement.querySelector('.sg-logview__jump-button')?.textContent ?? null,
  };
});
const frames = (p, n = 3) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
/* a wheel over the middle of the log, in steps a frame or two apart, as a hand's wheel gives them */
const wheelOver = async (p, sc, dy, steps = 1) => {
  const r = await sc.boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  for (let i = 0; i < steps; i++) { await p.mouse.wheel(0, dy); await frames(p, 2); }
};
/* a move of the reader's to a place given as a share of the log: a wheel event first (a change of position is the
   reader's only within a gesture), then the position */
const moveTo = (sc, share, plus = 0) => sc.evaluate((el, [share, plus]) => { el.dispatchEvent(new WheelEvent('wheel', { deltaY: -1 })); el.scrollTop = Math.round((el.scrollHeight - el.clientHeight) * share) + plus; }, [share, plus]);
const press = async (p, name) => { await p.locator('[data-demo="log"]').getByRole('button', { name, exact: true }).click(); };

/* ---- opening, following, pausing, jumping ---- */
{
  const { p, ctx, errs, demo, sc } = await open();
  ok('named by its title', await sc.getAttribute('role') === 'region' && (await p.locator('#' + await sc.getAttribute('aria-labelledby')).textContent()) === '빌드 로그');
  let s = await state(sc);
  ok('opens at the last line, few lines drawn', s.dist <= 1 && s.last === '2000' && s.rows < 120, JSON.stringify(s));
  await press(p, '시작');
  await p.waitForTimeout(600);
  s = await state(sc);
  ok('streaming, following: the view stays at the end', s.dist <= 1 && Number(s.last) > 2000 && s.rows < 120 && s.jump === null, JSON.stringify(s));
  await wheelOver(p, sc, -100, 4);
  await p.waitForTimeout(400);
  const a = await state(sc);
  await p.waitForTimeout(600);
  const c = await state(sc);
  ok('a wheel up pauses: the line in view stays put as lines arrive', a.line === c.line && Math.abs(a.off - c.off) <= 1 && c.dist > 100, `${JSON.stringify(a)} → ${JSON.stringify(c)}`);
  ok('Jump to end shows, with the count of new lines', /^로그 끝으로 이동 · 새 로그 [\d,]+줄$/.test(c.jump ?? ''), c.jump);
  const jb = demo.locator('.sg-logview__jump-button');
  await jb.focus();
  await p.keyboard.press('Enter');
  await p.waitForTimeout(300);
  s = await state(sc);
  const focus = await p.evaluate(() => document.activeElement?.classList.contains('sg-logview__scroll'));
  ok('Jump to end by keyboard: at the end, following, the focus on the scroller', s.dist <= 1 && s.jump === null && focus, JSON.stringify(s));
  await p.waitForTimeout(400);
  s = await state(sc);
  ok('and it follows again', s.dist <= 1, JSON.stringify(s));
  await sc.focus();
  await p.keyboard.press('PageUp');
  await p.waitForTimeout(500);
  s = await state(sc);
  ok('PageUp pauses', s.dist > 1 && s.jump !== null, JSON.stringify(s));
  await p.keyboard.press('End');
  await p.waitForTimeout(300);
  s = await state(sc);
  ok('End follows again', s.dist <= 1 && s.jump === null, JSON.stringify(s));
  await press(p, '중지');
  ok('no page errors', errs.length === 0, errs.join('; '));
  await ctx.close();
}

/* ---- 100,000 lines: Home, the anchor through dropped lines, search ---- */
{
  const { p, ctx, errs, demo, sc } = await open();
  await press(p, '10만 줄');
  await p.waitForTimeout(300);
  let s = await state(sc);
  ok('100,000 lines: at the end, still few drawn', s.dist <= 1 && s.rows < 120, JSON.stringify(s));
  await sc.focus();
  await p.keyboard.press('Home');
  await p.waitForTimeout(400);
  s = await state(sc);
  ok('Home: the top', s.top === 0, JSON.stringify(s));
  /* the middle of the log, far from the lines being dropped (a line dropped from under the view gives its place to
     the first one kept) */
  await moveTo(sc, 0.5);
  await p.waitForTimeout(400);
  const a = await state(sc);
  await press(p, '시작');
  await p.waitForTimeout(700);
  await press(p, '중지');
  await p.waitForTimeout(100);
  const c = await state(sc);
  ok('paused while the oldest lines are dropped: the line in view stays put', a.line === c.line && Math.abs(a.off - c.off) <= 1, `${JSON.stringify(a)} → ${JSON.stringify(c)}`);
  /* sideways: the lines scroll under the gutter, which stays at the start */
  const side = await sc.evaluate((el) => { el.scrollLeft = 300; const v = el.getBoundingClientRect(), num = el.querySelector('.sg-logview__num').getBoundingClientRect(); return { over: el.scrollWidth > el.clientWidth, left: el.scrollLeft, d: Math.round(num.left - v.left) }; });
  ok('not wrapped: lines scroll sideways, the gutter stays at the start', side.over && side.left === 300 && Math.abs(side.d) <= 1, JSON.stringify(side));
  /* one gutter column (#253): each number level with its row and painted over the text scrolled under it; the
     numbers are not selected with the text */
  const gut = await sc.evaluate((el) => {
    const g = el.querySelector('.sg-logview__gutter'), nums = [...g.querySelectorAll('.sg-logview__num')], rows = [...el.querySelectorAll('.sg-logview__line')];
    let worst = 0;
    rows.forEach((r, i) => { worst = Math.max(worst, Math.abs(r.getBoundingClientRect().top - nums[i].getBoundingClientRect().top)); });
    const same = nums.every((x, i) => x.textContent === rows[i].dataset.line);
    const vt = el.getBoundingClientRect().top, inView = nums.find((x) => x.getBoundingClientRect().top > vt + 40), nr = inView.getBoundingClientRect();
    g.style.pointerEvents = 'auto'; const hit = document.elementFromPoint(nr.left + nr.width / 2, nr.top + nr.height / 2); g.style.pointerEvents = '';
    return { sticky: getComputedStyle(g).position, perRow: el.querySelectorAll('.sg-logview__line .sg-logview__num').length, count: nums.length === rows.length, same, worst, over: g.contains(hit), bg: getComputedStyle(g).backgroundColor };
  });
  ok('one sticky gutter, no sticky cell per row: its numbers level with the rows, over the text scrolled under it', gut.sticky === 'sticky' && gut.perRow === 0 && gut.count && gut.same && gut.worst <= 0.5 && gut.over && gut.bg !== 'rgba(0, 0, 0, 0)', JSON.stringify(gut));
  await sc.evaluate((el) => { el.scrollLeft = 0; });
  /* search */
  await sc.focus();
  await p.keyboard.press('ControlOrMeta+f');
  const field = demo.getByRole('searchbox', { name: '로그 검색' });
  ok('Ctrl/Cmd+F in the log opens its search', await field.evaluate((f) => f === document.activeElement));
  await p.keyboard.type('budget');
  await p.waitForTimeout(500);
  const said = await demo.locator('.sg-logview > [role="status"]').first().textContent();
  ok('the active match is said with its line', /^[\d,]+개 중 [\d,]+번째, [\d,]+번째 줄$/.test(said), said);
  const seen = async () => sc.evaluate((el) => {
    const m = el.querySelector('mark[data-active]'); if (!m) return null;
    const v = el.getBoundingClientRect(), r = m.getBoundingClientRect(), gut = el.querySelector('.sg-logview__num').getBoundingClientRect().right;
    return { inY: r.top >= v.top && r.bottom <= v.top + el.clientHeight, inX: r.left >= gut && r.right <= v.left + el.clientWidth, left: el.scrollLeft };
  });
  const m1 = await seen();
  ok('the active match is inside the view on both axes (scrolled sideways to it)', m1?.inY && m1?.inX && m1.left > 0, JSON.stringify(m1));
  const pageY = await p.evaluate(() => scrollY);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(200);
  const said2 = await demo.locator('.sg-logview > [role="status"]').first().textContent();
  const m2 = await seen();
  ok('Enter moves to the next match and shows it; the page stays', said2 !== said && m2?.inY && m2?.inX && (await p.evaluate(() => scrollY)) === pageY, `${said2} ${JSON.stringify(m2)}`);
  /* a sole match, the view moved away from it: Enter shows it again */
  await field.fill('module-50000.ts');
  await p.waitForTimeout(500);
  await moveTo(sc, 0.9);
  await p.waitForTimeout(300);
  await field.press('Enter');
  await p.waitForTimeout(300);
  const again = await seen();
  ok('a sole match, the view moved away: Enter shows it again', again?.inY && (await demo.locator('.sg-logview__count').textContent()) === '1 / 1', JSON.stringify(again));
  await demo.getByRole('button', { name: '다음 결과' }).focus();
  await p.keyboard.press('Escape');
  ok('Escape (from the Next button) closes it and gives the focus back to the Search button', (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === '로그 검색' && await demo.locator('mark').count() === 0);
  /* wrapping keeps the line in view */
  await moveTo(sc, 1 / 3, 7);
  await p.waitForTimeout(300);
  const w0 = await state(sc);
  await press(p, '줄바꿈');
  await p.waitForTimeout(400);
  const w1 = await state(sc);
  ok('wrapping keeps the line in view and fits the width', w0.line === w1.line && Math.abs(w0.off - w1.off) <= 2 && w1.sw <= w1.cw + 1 && w0.top > 10000, `${JSON.stringify(w0)} → ${JSON.stringify(w1)}`);
  await press(p, '줄바꿈');
  await p.waitForTimeout(400);
  const w2 = await state(sc);
  ok('and unwrapping too', w2.line === w1.line && Math.abs(w2.off - w1.off) <= 2, `${JSON.stringify(w1)} → ${JSON.stringify(w2)}`);
  ok('no page errors', errs.length === 0, errs.join('; '));
  await ctx.close();
}

/* ---- dropping lines in bulk while paused near the end: the position is clamped by the browser, not moved by the
   reader; the line in view stays put and following stays off ---- */
{
  const { p, ctx, errs, sc } = await open();
  await press(p, '10만 줄');
  await p.waitForTimeout(300);
  await moveTo(sc, 0.8, 13);
  await p.waitForTimeout(400);
  const a = await state(sc);
  await press(p, '앞쪽 절반 지우기');
  await p.waitForTimeout(400);
  const c = await state(sc);
  const follow = await p.locator('[data-demo="log"]').getByRole('button', { name: '따라가기', exact: true }).getAttribute('aria-pressed');
  ok('the oldest half dropped under a paused view (its position clamped): the line in view stays put, still paused', a.line === c.line && Math.abs(a.off - c.off) <= 1 && c.top < a.top && follow === 'false' && c.jump !== null, `${JSON.stringify(a)} → ${JSON.stringify(c)} follow=${follow}`);
  /* again within the wheel's gesture (dropped at once after a wheel up): still a clamp, not the reader's move */
  await moveTo(sc, 0.8, 13);
  const moved = await p.evaluate(() => performance.now());
  /* the rows of the new place drawn first (a loaded runner may not have drawn them yet) */
  await frames(p, 2);
  const a2 = await state(sc);
  ok('the line in view read before the drop', a2.line != null && a2.off != null, JSON.stringify(a2));
  /* pressed in the page, at once, so the drop lands inside the gesture: the time is checked */
  const dropped = await p.evaluate(() => { [...document.querySelectorAll('[data-demo="log"] button')].find((b) => b.textContent.trim() === '앞쪽 절반 지우기').click(); return performance.now(); });
  ok('the drop came within the 400 ms of the wheel', dropped - moved < 400, `${Math.round(dropped - moved)} ms`);
  await p.waitForTimeout(400);
  const c2 = await state(sc);
  ok('dropped within 400 ms of a wheel up: the line in view stays put', a2.line === c2.line && Math.abs(a2.off - c2.off) <= 1 && c2.top < a2.top, `${JSON.stringify(a2)} → ${JSON.stringify(c2)}`);
  ok('no page errors', errs.length === 0, errs.join('; '));
  await ctx.close();
}

/* ---- the follow option from the page (controlled): turned off, the view stays as lines arrive; Jump to end goes to
   the end, asks to follow, and the page turns it back on ---- */
{
  const { p, ctx, errs, demo, sc } = await open();
  const toggle = demo.getByRole('button', { name: '따라가기', exact: true });
  await press(p, '시작');
  await p.waitForTimeout(300);
  await toggle.click();
  await p.waitForTimeout(200);
  const a = await state(sc);
  await p.waitForTimeout(500);
  const c = await state(sc);
  ok('follow={false} from the page: the view stays, Jump to end shown', a.line === c.line && Math.abs(a.off - c.off) <= 1 && c.dist > 100 && c.jump !== null && (await toggle.getAttribute('aria-pressed')) === 'false', `${JSON.stringify(a)} → ${JSON.stringify(c)}`);
  await demo.locator('.sg-logview__jump-button').click();
  await frames(p, 3);
  const d = await state(sc);
  ok('Jump to end: at the end at once, and the page follows again', d.dist <= 1 && d.jump === null && (await toggle.getAttribute('aria-pressed')) === 'true', JSON.stringify(d));
  await p.waitForTimeout(400);
  ok('and it follows', (await state(sc)).dist <= 1);
  await press(p, '중지');
  ok('no page errors', errs.length === 0, errs.join('; '));
  await ctx.close();
}

/* ---- forced colours (where the engine emulates them): the active match in Highlight with an outline, the others in
   Mark, the jump button with a border ---- */
{
  const { p, ctx, demo, sc } = await open();
  let can = true;
  try { await p.emulateMedia({ forcedColors: 'active' }); } catch { can = false; }
  can = can && await p.evaluate(() => matchMedia('(forced-colors: active)').matches);
  if (!can) console.log('SKIP forced colours: not emulated in this engine');
  else {
    await moveTo(sc, 0.5);
    await p.waitForTimeout(300);
    await sc.focus();
    await p.keyboard.press('ControlOrMeta+f');
    await p.keyboard.type('module');
    await p.waitForTimeout(500);
    const r = await demo.evaluate((d) => {
      const on = d.querySelector('mark[data-active]'), off = d.querySelector('mark:not([data-active])'), jb = d.querySelector('.sg-logview__jump-button');
      const cs = (e) => e && getComputedStyle(e);
      return { onBg: cs(on)?.backgroundColor, onOutline: cs(on)?.outlineStyle, offBg: cs(off)?.backgroundColor, jumpBorder: jb ? cs(jb).borderTopStyle : null };
    });
    const sys = await p.evaluate(() => { const t = document.createElement('div'); document.body.append(t); const v = (c) => { t.style.backgroundColor = c; return getComputedStyle(t).backgroundColor; }; const out = { hl: v('Highlight'), mark: v('Mark') }; t.remove(); return out; });
    ok('forced colours: the active match in Highlight with an outline, the others in Mark, the jump button bordered', r.onBg === sys.hl && r.onOutline === 'solid' && r.offBg === sys.mark && r.jumpBorder === 'solid', `${JSON.stringify(r)} ${JSON.stringify(sys)}`);
  }
  await ctx.close();
}

/* ---- the four themes ---- */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
  const { p, ctx } = await open(`rm=1&lang=ko&${q}`);
  const r = await p.evaluate(() => {
    const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
    const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgOf = (e) => { const layers = []; for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] === 1) break; } } let base = [255, 255, 255]; for (const l of layers.reverse()) base = base.map((v, i) => v * (1 - l[3]) + l[i] * l[3]); return base; };
    const ratio = (e) => { const bg = bgOf(e), f = rgb(getComputedStyle(e).color); const mix = f.map((v, i) => (i < 3 ? v * f[3] + bg[i] * (1 - f[3]) : 1)); const [a, z] = [lum(mix), lum(bg)].sort((x, y) => y - x); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
    const d = document.querySelector('[data-demo="log"]');
    return { text: ratio(d.querySelector('.sg-logview__text')), number: ratio(d.querySelector('.sg-logview__num')), title: ratio(d.querySelector('.sg-logview__title')) };
  });
  const min = q.includes('hc') ? 7 : 4.5;
  ok(`${q}: the text, the numbers and the title at least ${min}:1`, r.text >= min && r.number >= min && r.title >= min, JSON.stringify(r));
  await ctx.close();
}

/* ---- 390 px, right to left ---- */
{
  const { p, ctx, demo, sc } = await open('rm=1&lang=ko', 390);
  await press(p, '줄바꿈');
  await p.waitForTimeout(300);
  const r = await p.evaluate(() => ({ page: document.scrollingElement.scrollWidth, w: innerWidth }));
  const s = await state(sc);
  const head = await demo.locator('.sg-logview__actions').boundingBox();
  const lv = await demo.locator('.sg-logview').boundingBox();
  ok('390 px, wrapped: no sideways scroll, the buttons inside', r.page <= r.w && s.sw <= s.cw + 1 && head.x + head.width <= lv.x + lv.width + 0.5 && s.dist <= 1, `${JSON.stringify(r)} ${JSON.stringify(s)}`);
  await ctx.close();
}
{
  const { p, ctx, demo, sc } = await open('rm=1&lang=en');
  await p.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
  await p.waitForTimeout(200);
  const r = await sc.evaluate((el) => { const v = el.getBoundingClientRect(), num = el.querySelector('.sg-logview__num').getBoundingClientRect(); return { dir: getComputedStyle(el).direction, d: Math.round(num.left - v.left) }; });
  const t = await demo.locator('.sg-logview__title').boundingBox(), a = await demo.locator('.sg-logview__actions').boundingBox();
  ok('right to left: lines left to right with the gutter on the left; the header follows the page', r.dir === 'ltr' && Math.abs(r.d) <= 1 && a.x < t.x, JSON.stringify(r));
  await ctx.close();
}

/* a drag by hand from a line's text down across the gutter, paused in the middle of 100,000 lines (#253) */
{
  const { p, ctx, errs, sc } = await open();
  await press(p, '10만 줄');
  await p.waitForTimeout(300);
  await moveTo(sc, 0.5);
  await p.waitForTimeout(400);
  await sc.evaluate((el) => { el.scrollLeft = 0; });
  const drag = await sc.evaluate((el) => {
    const vt = el.getBoundingClientRect().top, rows = [...el.querySelectorAll('.sg-logview__line')].filter((r) => r.getBoundingClientRect().top > vt + 30);
    const t = rows[0].querySelector('.sg-logview__text').getBoundingClientRect(), g = el.querySelector('.sg-logview__gutter').getBoundingClientRect(), end = rows[4].getBoundingClientRect();
    return { x0: t.left + 40, y0: t.top + t.height / 2, x1: g.left + g.width / 2, y1: end.top + end.height / 2, lines: rows.slice(1, 4).map((r) => r.dataset.line), above: rows[0].previousElementSibling?.dataset.line, last: rows[4].dataset.line };
  });
  await p.evaluate(() => getSelection().removeAllRanges()); /* a press inside a selection would drag it instead */
  await p.mouse.move(drag.x0, drag.y0); await p.mouse.down(); await p.mouse.move(drag.x1, drag.y1, { steps: 8 }); await p.mouse.up();
  const picked = await p.evaluate(() => { const t = getSelection().toString(); getSelection().removeAllRanges(); return t; });
  const texts = await sc.evaluate((el, ls) => ls.map((l) => el.querySelector(`[data-line="${l}"] .sg-logview__text`)?.textContent ?? '?'), [...drag.lines, drag.above, drag.last]);
  const [far, end] = texts.splice(3);
  ok('a drag across the gutter selects the lines\' text to the start of the line under the pointer and none of the numbers', texts.every((x) => picked.includes(x)) && !picked.includes(far) && picked.trimEnd().endsWith(texts[2]) && !picked.includes(end.slice(0, 8)) && !picked.includes(`${drag.lines[0]}\n${drag.lines[1]}`), JSON.stringify({ picked: picked.slice(0, 400), lines: drag.lines, texts }));
  ok('no errors (drag)', errs.length === 0, errs.join(' | '));
  await ctx.close();
}
await b.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
