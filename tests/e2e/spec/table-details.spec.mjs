// Rows of a DataTable that open (#31): the detail unfolds under its row and moves no column, turns round from where it is,
// and is at once under reduced motion; it is as wide as the box and stays in it as the columns scroll; the arrow keys
// visit it as one cell and keep the column, F2 or Enter goes in, Escape comes out; focus in it goes to the button when it
// is closed; it goes with its row as the table is sorted; with thousands of rows the page keeps few of them, whatever
// is open, the row at the top stays still, and every detail can be read to its end.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/table-details.spec.mjs
// covers: data
// components: DataTable   (for `pnpm e2e:affected`: an export this suite finds by role or text)
import { test, check, withQ, pw } from '../fixtures.mjs';

const settle = (p) => pw.quiet(p);
const open = async (newPage, demo, { w = 1280, h = 900, q = '', ...ctx } = {}) => {
  const p = await newPage({ viewport: { width: w, height: h }, ...ctx });
  await p.goto(`${pw.GALLERY}/${withQ(`lang=ko${/details=|blocks=/.test(q) ? '' : '&details=1'}${q}`)}#/table`);
  const box = p.locator(`[data-demo="${demo}"] .sg-table`);
  await box.waitFor();
  /* the paged table's rows come from a server the demo plays, some 300 ms later, and push what is under it down */
  if (!await pw.until(p, () => document.querySelectorAll('[data-demo="table-server"] tbody tr:not([aria-hidden]) th').length > 1, null, { max: 10000 })) throw new Error('the paged table has no rows');
  await box.evaluate((e) => e.scrollIntoView({ block: 'center' })); await settle(p);
  return { p, box };
};
const button = (box, i) => box.locator('.sg-table__open').nth(i);
/* the height of the table's first detail at each frame from a press, until it has been still for 20 (or 120 frames) */
const trace = (box, i) => box.evaluate((e, i) => new Promise((res) => {
  const out = []; let still = 0;
  e.querySelectorAll('.sg-table__open')[i].click();
  const f = () => { const d = e.querySelector('.sg-table__detail'), h = d ? d.getBoundingClientRect().height : 0; still = out.length && Math.abs(out.at(-1) - h) < 0.01 ? still + 1 : 0; out.push(h); if (still < 20 && out.length < 120) requestAnimationFrame(f); else res(out); };
  requestAnimationFrame(f);
}), i);
/* scrolled in small steps, up or down: from one frame to the next, a row in sight moves by the step and nothing else */
const drifts = (box, by) => box.evaluate((e, by) => new Promise((res) => {
    let worst = 0, n = 0, last = null; const out = [];
    const f = () => {
      const v = e.getBoundingClientRect(), row = [...e.querySelectorAll('tbody:last-of-type tr[aria-rowindex]:not(.sg-table__detail)')], now = new Map(row.map((r) => [r.querySelector('th').textContent, r.getBoundingClientRect().top - v.top])), s = e.scrollTop;
      if (last) { for (const [k, y] of now) { const was = last.now.get(k); if (was !== undefined && y > 0 && y < e.clientHeight) { const off = Math.abs(y - was + last.step); if (off > worst) { worst = off; out.push([n, k, Math.round(off * 10) / 10]); } } } }
      const step = by < 0 ? -Math.min(-by, s) : by;
      if (!step || n++ > 500) return res({ worst, out: out.slice(-3), n, s: Math.round(s) });
      last = { now, step }; e.scrollTop = s + step; requestAnimationFrame(f);
    };
    f();
  }), by);
const heads = (box) => box.evaluate((e) => [...e.querySelectorAll('thead th[data-c]')].sort((a, z) => a.dataset.c - z.dataset.c).map((x) => Math.round(x.getBoundingClientRect().width * 10) / 10));

for (const demo of ['table-details', 'table-select', 'table-groups', 'table-auto', 'table-virtual']) {
  test(`${demo}: opening unfolds it under its row and moves no column; closing takes it away`, async ({ newPage }) => {
    const { p, box } = await open(newPage, demo);
    const was = await heads(box), t = await trace(box, 1);
    const full = t.at(-1), now = await heads(box);
    const at = await box.evaluate((e) => { const d = e.querySelector('.sg-table__detail'), r = d.previousElementSibling, v = d.querySelector('.sg-table__detail-view'); return { under: Math.round(d.getBoundingClientRect().top - r.getBoundingClientRect().bottom), view: v.offsetWidth, box: e.clientWidth, own: Math.round([...e.querySelectorAll('thead th.sg-table__toggle')][0].getBoundingClientRect().width) }; });
    check(`${demo}: over many frames, past its height and back by a little, no more than 8 %`, new Set(t.map(Math.round)).size > 8 && t[0] < full * 0.6 && Math.max(...t) <= full * 1.08 && full > 40, JSON.stringify(t.map(Math.round)));
    check(`${demo}: right under its row, as wide as the box; the buttons' column 44 px, and no column moved`, at.under === 0 && at.view === at.box && at.own === 44 && now.join() === was.join(), JSON.stringify({ at, was, now }));
    const c = await trace(box, 1);
    check(`${demo}: folds away over frames, and is gone`, new Set(c.map(Math.round)).size > 4 && c.every((h, i) => !i || h <= c[i - 1] + 1) && await box.locator('.sg-table__detail').count() === 0, JSON.stringify(c.map(Math.round)));
  });
}

test('the app opens and closes a row out of sight above: what is in sight stays where it is', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual');
  const app = p.locator('[data-case="by-app"]'), top = () => box.evaluate((e) => { const v = e.getBoundingClientRect(), t = v.top + e.querySelector('thead').offsetHeight, r = [...e.querySelectorAll('tbody:last-of-type tr[aria-rowindex]')].find((x) => x.getBoundingClientRect().bottom > t + 1); return r ? [r.querySelector('th')?.textContent ?? 'a detail', Math.round(r.getBoundingClientRect().top - v.top)] : ['no row', e.scrollTop, e.querySelectorAll('tbody tr').length]; });
  /* (a jump that far shows the fling's placeholder for 120 ms) */
  const far = async () => { await box.evaluate((e) => { e.scrollTop = 6010; }); await settle(p); await pw.until(p, () => !document.querySelector('[data-demo="table-virtual"] .sg-table__fling'), null); await settle(p); };
  await far();
  const s = () => box.evaluate((e) => Math.round(e.scrollTop)), was = await top(), s0 = await s();
  await app.evaluate((b) => b.click()); await settle(p); const opened = await top();
  await app.evaluate((b) => b.click()); await settle(p); const closed = await top();
  check('opened (the first in the table), and closed (the last)', opened[0] === was[0] && Math.abs(opened[1] - was[1]) <= 1 && closed[0] === was[0] && Math.abs(closed[1] - was[1]) <= 1 && Math.abs(await s() - s0) <= 1, JSON.stringify({ was, opened, closed, s0, s: await s() }));
  /* one that is known, scrolled away from and closed */
  await box.evaluate((e) => { e.scrollTop = 0; }); await settle(p); await app.evaluate((b) => b.click()); await settle(p);
  await far(); const a = await top(); await app.evaluate((b) => b.click()); await settle(p); const b = await top();
  check('one with a known height, closed from afar', a[0] === b[0] && Math.abs(a[1] - b[1]) <= 1, JSON.stringify({ a, b }));
});

test('closed by the app from deep in a tall detail: its button has the focus, in sight, and the columns stay', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual', { w: 700 });
  /* the first row whose detail is higher than the box: opened, read to its end, its last control focused */
  const i = await box.evaluate(async (e) => { for (let i = 0; i < 12; i++) { const b = e.querySelectorAll('.sg-table__open')[i]; b.click(); await new Promise((r) => setTimeout(r, 1200)); const h = e.querySelector('.sg-table__detail')?.offsetHeight ?? 0; if (h > e.clientHeight) return i; b.click(); await new Promise((r) => setTimeout(r, 900)); } return -1; });
  await box.evaluate((e) => { e.scrollLeft = 60; e.querySelector('.sg-table__detail button').focus(); e.querySelector('.sg-table__detail button').scrollIntoView({ block: 'nearest', inline: 'nearest' }); e.scrollLeft = 60; }); await settle(p);
  const hidden = await button(box, i).evaluate((b) => b.getBoundingClientRect().bottom < b.closest('.sg-table').getBoundingClientRect().top + b.closest('table').querySelector('thead').offsetHeight + 1);
  await button(box, i).evaluate((b) => b.click()); await settle(p);
  const got = await button(box, i).evaluate((b) => { const v = b.closest('.sg-table'), r = b.getBoundingClientRect(), t = v.getBoundingClientRect(); return { on: document.activeElement === b, top: Math.round(r.top - t.top - v.querySelector('thead').offsetHeight), below: Math.round(t.bottom - r.bottom), x: v.scrollLeft }; });
  check('it was out of sight above', i >= 0 && hidden, String(i));
  check('and is in sight below the header', got.on && got.top >= -1 && got.below >= -1 && got.x === 60, JSON.stringify(got));
});

test('a table that does not scroll itself: Page Down scrolls the page through a detail past its edge, then goes on', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-details', { w: 390, h: 844 });
  await button(box, 1).focus(); await p.keyboard.press('Enter'); await settle(p); await p.setViewportSize({ width: 390, height: 200 }); await p.keyboard.press('ArrowDown'); await settle(p);
  const at = () => box.evaluate((e) => { const d = e.querySelector('.sg-table__detail-cell'), r = d.getBoundingClientRect(); return { on: document.activeElement === d, below: Math.round(r.bottom - innerHeight), y: Math.round(scrollY) }; });
  /* its end out of sight, wherever the arrow key left it */
  await box.evaluate((e) => scrollBy(0, e.querySelector('.sg-table__detail-cell').getBoundingClientRect().top)); await settle(p);
  const a = await at(); await p.keyboard.press('PageDown'); await p.waitForTimeout(600); const b = await at();
  for (let k = 0; k < 4 && (await at()).on; k++) { await p.keyboard.press('PageDown'); await p.waitForTimeout(600); }
  check('the page moves and the focus stays, until its end is in sight', a.on && a.below > 1 && b.on && b.y > a.y && !(await at()).on, JSON.stringify({ a, b, end: await at() }));
  /* the same in a panel that scrolls, in a window with room */
  await p.setViewportSize({ width: 390, height: 844 });
  await box.evaluate((e) => { const d = e.closest('[data-demo]'); d.style.cssText = 'display: block; height: 180px; overflow-y: auto'; d.scrollIntoView({ block: 'center' }); const c = e.querySelector('.sg-table__detail-cell'); c.focus({ preventScroll: true }); d.scrollTop += c.getBoundingClientRect().top - d.getBoundingClientRect().top; }); await settle(p);
  const inPanel = () => box.evaluate((e) => { const d = e.closest('[data-demo]'), c = e.querySelector('.sg-table__detail-cell'); return { on: document.activeElement === c, below: Math.round(c.getBoundingClientRect().bottom - d.getBoundingClientRect().bottom), y: Math.round(d.scrollTop) }; });
  const c = await inPanel(); await p.keyboard.press('PageDown'); await p.waitForTimeout(600); const d = await inPanel();
  check('…and in a panel around the table', c.on && c.below > 1 && d.on && d.y > c.y, JSON.stringify({ c, d }));
});

test('several closed at once by the app, the focus deep in a tall one: its button has it, in sight', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual', { q: '&details=open' });
  /* the first drawn detail higher than the box, its last control focused */
  await box.evaluate((e) => { e.scrollTop = 1500; }); await settle(p);
  const key = await box.evaluate(async (e) => { for (let n = 0; n < 60; n++) { const d = [...e.querySelectorAll('.sg-table__detail')].find((x) => x.offsetHeight > e.clientHeight); if (d) { const b = d.querySelector('button'); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'end' }); return d.previousElementSibling.querySelector('th').textContent; } e.scrollTop += 200; await new Promise((r) => setTimeout(r, 60)); } return null; });
  await settle(p); await p.locator('[data-case="close-all"]').evaluate((b) => b.click()); await settle(p);
  const got = await box.evaluate((e) => { const a = document.activeElement, r = a.getBoundingClientRect(), v = e.getBoundingClientRect(); return { open: a.matches('.sg-table__open'), key: a.closest('tr')?.querySelector('th')?.textContent, top: Math.round(r.top - v.top - e.querySelector('thead').offsetHeight), below: Math.round(v.bottom - r.bottom), left: e.querySelectorAll('.sg-table__detail').length }; });
  check('the button of that row, below the header and above the end', !!key && got.open && got.key === key && got.top >= -1 && got.below >= -1 && got.left === 0, JSON.stringify({ key, got }));
});

test('sorted, then opened: it unfolds as at any other time; and a detail in motion as the rows are sorted is at rest', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-details');
  await box.locator('thead .sg-table__sortbtn').first().click(); await settle(p);
  const t = (await trace(box, 1)).map(Math.round);
  check('over many frames', new Set(t).size > 8 && t[0] < t.at(-1) * 0.6, JSON.stringify(t));
  const h = await box.evaluate((e) => new Promise((res) => { e.querySelectorAll('.sg-table__open')[3].click(); let n = 0; const out = []; const f = () => { const d = [...e.querySelectorAll('.sg-table__detail')]; if (n === 3) e.querySelector('thead .sg-table__sortbtn').click(); if (n > 4) out.push(d.map((x) => Math.round(x.getBoundingClientRect().height)).sort().join()); if (++n < 14) requestAnimationFrame(f); else res(out); }; requestAnimationFrame(f); }));
  check('at rest from the sort on', new Set(h).size === 1 && !h[0].split(',').includes('0'), JSON.stringify(h));
});

test('pressed again midway, it turns round from where it is', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-details');
  /* closed again at half its height, and opened again once it has come down by a quarter of that */
  const t = await box.evaluate((e) => new Promise((res) => {
    const b = e.querySelectorAll('.sg-table__open')[1], out = [], at = []; let n = 0; b.click(); let full = 0;
    const f = () => {
      const d = e.querySelector('.sg-table__detail'); full ||= e.querySelector('.sg-table__detail-content')?.offsetHeight ?? 0;
      const h = d ? d.getBoundingClientRect().height : 0; out.push(Math.round(h));
      if (!at.length && full && h > full / 2) { at.push(h, out.length); b.click(); } else if (at.length === 2 && h < at[0] * 0.75) { at.push(h, out.length); b.click(); }
      if (++n < 150) requestAnimationFrame(f); else res({ full, at, out });
    };
    requestAnimationFrame(f);
  }));
  const low = t.at.length === 4 ? Math.min(...t.out.slice(t.at[1])) : 0, jumps = t.out.slice(1).map((h, i) => Math.abs(h - t.out[i]));
  check('down from there, and up again before it is gone', t.at.length === 4 && low > 0 && low < t.at[0] * 0.8 && Math.abs(t.out.at(-1) - t.full) <= 1 && Math.max(...jumps) < t.full * 0.4, JSON.stringify(t));
});

test('reduced motion: at once, its content fading in', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-details', { q: '&rm=1' });
  const t = await box.evaluate((e) => new Promise((res) => { const out = []; let n = 0; e.querySelectorAll('.sg-table__open')[1].click(); const f = () => { const d = e.querySelector('.sg-table__detail'); out.push([Math.round(d.getBoundingClientRect().height), +getComputedStyle(d.querySelector('.sg-table__detail-content')).opacity, getComputedStyle(d.querySelector('.sg-table__detail-content')).transform]); if (++n < 24) requestAnimationFrame(f); else res(out); }; requestAnimationFrame(f); }));
  check('one height, no scale, opacity from under 1 to 1', new Set(t.map((x) => x[0])).size === 1 && t.every((x) => x[2] === 'none') && t[0][1] < 1 && t.at(-1)[1] === 1, JSON.stringify(t.slice(0, 12)));
});

test('scrolled sideways, the content stays in view, clear of the fade; a detail loaded or sorted moves nothing by itself', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-groups', { w: 390, h: 844 });
  await button(box, 1).click(); await settle(p);
  const at = (x) => box.evaluate((e, x) => { e.scrollLeft = x; const v = e.querySelector('.sg-table__detail-view').getBoundingClientRect(), b = e.getBoundingClientRect(), ends = [...e.querySelectorAll('.sg-table__detail-content p, .sg-table__detail-content dd, .sg-table__detail-content a, .sg-table__detail-content span')].map((n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().right; }); return { l: Math.round(v.left - b.left - e.clientLeft), w: Math.round(v.width - e.clientWidth), clear: Math.round(b.right - Math.max(...ends)) }; }, x);
  const a = await at(0), z = await at(9999);
  check('at both ends of the scroll', a.l === 0 && z.l === 0 && a.w === 0 && a.clear >= 24 && z.clear >= 24, JSON.stringify({ a, z }));
  await at(0);
  const name = () => box.evaluate((e) => e.querySelector('.sg-table__detail').previousElementSibling.querySelector('th').textContent);
  const n0 = await name(); await box.evaluate((e) => { e.scrollTop = 0; });
  const t = await box.evaluate((e) => new Promise((res) => { const out = []; let n = 0; e.querySelector('thead .sg-table__sortbtn').click(); const f = () => { out.push(Math.round(e.querySelector('.sg-table__detail').getBoundingClientRect().height)); if (++n < 12) requestAnimationFrame(f); else res(out); }; requestAnimationFrame(f); }));
  check('sorted: the detail is with its row, at its full height from the first frame', await name() === n0 && new Set(t).size === 1 && t[0] > 40, JSON.stringify({ n0, now: await name(), t }));
});

test('the keyboard: one stop between two rows, the column kept; F2 in, Tab round, Escape out', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual');
  const where = () => p.evaluate(() => { const a = document.activeElement, c = a.closest('td, th'); return `${a.matches('.sg-table__open') ? 'button' : a.matches('.sg-table__detail-cell') ? 'detail' : a === c ? 'cell' : a.localName}@${c?.dataset.r},${c?.dataset.c}`; });
  const press = async (...ks) => { const out = []; for (const k of ks) { await p.keyboard.press(k); await settle(p); out.push(await where()); } return out; };
  await button(box, 1).focus(); await p.keyboard.press('Enter'); await settle(p);
  check('Enter on the button opens the row, and the focus stays', await where() === 'button@1,1' && await button(box, 1).getAttribute('aria-expanded') === 'true', await where());
  const down = await press('ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'Home', 'ArrowDown', 'ArrowUp', 'ArrowUp');
  check('down through the detail and up again, in the column come from', down.join(' ') === 'cell@1,2 cell@1,3 detail@1.5,0 detail@1.5,0 detail@1.5,0 cell@2,3 detail@1.5,0 cell@1,3', down.join(' '));
  const inside = await press('ArrowDown', 'F2', 'Tab', 'Tab', 'Escape', 'Escape');
  check('F2: its link; Tab: its button, and round; Escape: the detail, which it leaves open', inside.join(' ') === 'detail@1.5,0 a@1.5,0 button@1.5,0 a@1.5,0 detail@1.5,0 detail@1.5,0', inside.join(' '));
  check('one tab stop in the grid', await box.locator('[tabindex="0"]').count() === 1, String(await box.locator('[tabindex="0"]').count()));
  /* closed by a press while the focus is in it */
  await press('Enter'); await button(box, 1).evaluate((e) => e.click()); await settle(p);
  check('closed with the focus inside: the button has it', await where() === 'button@1,1' && await box.locator('.sg-table__detail').count() === 0, await where());
  const seen = () => p.evaluate(() => { const a = document.activeElement, b = a.closest('.sg-table'), r = a.getBoundingClientRect(), v = b.getBoundingClientRect(), top = v.top + b.querySelector('thead').offsetHeight; return r.bottom <= v.bottom + 1 && r.top >= top - 1; });
  const end = await press('Control+End'); const s1 = await seen(); const up = await press('PageUp'); const s2 = await seen(); const home = await press('Control+Home'); const s3 = await seen();
  check('to the last row, a page up, and to the first, each in sight', end[0].startsWith('cell@4999') && s1 && +up[0].split('@')[1].split(',')[0] < 4999 && s2 && /@0,0$/.test(home[0]) && s3, JSON.stringify({ end, up, home, s1, s2, s3 }));
});

test('a detail higher than the box: Page Down reads it to its end before it goes on', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual');
  /* the first row whose detail is higher than what the box shows */
  const i = await box.evaluate(async (e) => { for (let i = 0; i < 12; i++) { const b = e.querySelectorAll('.sg-table__open')[i]; b.click(); await new Promise((r) => setTimeout(r, 1200)); const h = e.querySelector('.sg-table__detail')?.offsetHeight ?? 0; if (h > e.clientHeight) return i; b.click(); await new Promise((r) => setTimeout(r, 900)); } return -1; });
  await button(box, i).focus(); await p.keyboard.press('ArrowDown'); await settle(p);
  const read = () => box.evaluate((e) => { const d = e.querySelector('.sg-table__detail'), v = e.getBoundingClientRect(), r = d?.getBoundingClientRect(); return { on: document.activeElement === d?.querySelector('td'), top: r ? Math.round(r.top - v.top - e.querySelector('thead').offsetHeight) : null, below: r ? Math.round(r.bottom - v.bottom) : null }; });
  const start = await read(); const steps = [start]; for (let k = 0; k < 6 && steps.at(-1).on; k++) { await p.keyboard.press('PageDown'); await settle(p); steps.push(await read()); }
  const inIt = steps.filter((s) => s.on);
  check('first its top, then on until its end is in sight, then the next row', i >= 0 && Math.abs(inIt[0].top) <= 2 && inIt.length >= 2 && inIt.at(-1).below <= 1 && !steps.at(-1).on, JSON.stringify({ i, steps }));
  /* and up again: into it from its end, and through it to its top */
  const back = []; for (let k = 0; k < 8; k++) { await p.keyboard.press('PageUp'); await settle(p); back.push(await read()); if (!back.at(-1).on && back.length > 1) break; }
  const up = back.filter((s) => s.on);
  check('Page Up from the row under it: its end, on to its top, then what is above', up.length >= 2 && Math.abs(up[0].below) <= 1 && up.at(-1).top >= -1 && !back.at(-1).on, JSON.stringify(back));
});

test('5,000 rows: few on the page however many are open, and the row at the top stays still as heights become known', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual');
  /* twelve rows opened, far apart, by scrolling to each */
  for (let i = 0; i < 12; i++) {
    await box.evaluate((e, i) => { e.scrollTop = i * 1500; }, i); await settle(p);
    await box.evaluate((e) => { const v = e.getBoundingClientRect(); [...e.querySelectorAll('.sg-table__open[aria-expanded=false]')].find((b) => b.getBoundingClientRect().top > v.top + 100)?.click(); }); await settle(p);
  }
  const count = await box.evaluate((e) => ({ rows: e.querySelectorAll('tbody tr').length, rc: +e.querySelector('table').getAttribute('aria-rowcount') }));
  check('at most 60 rows on the page; the twelve details counted', count.rows <= 60 && count.rc === 5013, JSON.stringify(count));
  const drift = await drifts(box, -60);
  check('scrolled up through them: no row drifts by more than 2 px', drift.worst <= 2 && drift.n > 200, JSON.stringify(drift));
  /* thrown far: rows are drawn there, in line, and no placeholder */
  await box.evaluate((e) => { e.scrollTop = 120000; }); await settle(p);
  const far = await box.evaluate((e) => { const v = e.getBoundingClientRect(), t = v.top + e.querySelector('thead').offsetHeight; const r = [...e.querySelectorAll('tbody:last-of-type tr[aria-rowindex]')].map((x) => x.getBoundingClientRect()).filter((x) => x.bottom > t && x.top < v.bottom); return { n: r.length, covered: r.length && r[0].top <= t + 1 && r.at(-1).bottom >= v.bottom - 1, fling: e.querySelectorAll('.sg-table__fling').length }; });
  check('far down the box is full of rows', far.n > 5 && far.covered && far.fling === 0, JSON.stringify(far));
  await box.evaluate((e) => { e.scrollTop = e.scrollHeight; }); await settle(p);
  const last = await box.evaluate((e) => { const r = [...e.querySelectorAll('tbody:last-of-type tr[aria-rowindex]')].at(-1); return { i: +r.getAttribute('aria-rowindex'), off: Math.round(r.getBoundingClientRect().bottom - e.getBoundingClientRect().top - e.clientTop - e.clientHeight) }; });
  check('the last row is the last thing in it', last.i === 5013 && Math.abs(last.off) <= 1, JSON.stringify(last));
});

test('hundreds open from the start, their heights not known: no row jumps as they come into the window, down or up', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual', { q: '&details=open' });
  const down = await drifts(box, 60);
  await box.evaluate((e) => { e.scrollTop = 150000; }); await settle(p);
  const up = await drifts(box, -60), rows = await box.evaluate((e) => e.querySelectorAll('tbody tr').length);
  check('by no more than 2 px', down.worst <= 2 && up.worst <= 2 && down.n > 300 && up.n > 300 && rows <= 60, JSON.stringify({ down, up, rows }));
  /* a key to a row far off: in sight once there */
  await box.locator('tbody th').first().evaluate((e) => e.focus()); await p.keyboard.press('Control+End'); await settle(p);
  const end = await box.evaluate((e) => { const a = document.activeElement.getBoundingClientRect(), v = e.getBoundingClientRect(); return { r: document.activeElement.dataset.r, off: Math.round(a.bottom - v.bottom) }; });
  check('Ctrl+End: the last row, in sight', end.r === '4999' && end.off <= 1, JSON.stringify(end));
});

test('a key to the far corner of a table wider than its box, the last cell in sight, sideways too', async ({ newPage }) => {
  for (const q of ['&details=open', '&details=1']) {
  const { p, box } = await open(newPage, 'table-virtual', { w: 390, h: 844, q });
  await box.locator('tbody th').first().evaluate((e) => e.focus()); await p.keyboard.press('Control+End'); await settle(p);
  const got = await box.evaluate((e) => { const a = document.activeElement.getBoundingClientRect(), v = e.getBoundingClientRect(); return { r: document.activeElement.dataset.r, right: Math.round(v.right - a.right), left: Math.round(a.left - v.left), below: Math.round(v.bottom - a.bottom) }; });
  check(q === '&details=1' ? 'with no row open' : 'with rows open', got.r === '4999' && got.right >= -1 && got.left >= 0 && got.below >= -1, JSON.stringify(got));
  await p.close();
  }
});

test('names, and rows that cannot open', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual');
  const got = await box.evaluate((e) => { const words = (n) => (n.getAttribute('aria-labelledby') ?? '').split(' ').map((i) => document.getElementById(i)?.textContent).join(' '), rows = [...e.querySelectorAll('tbody:last-of-type tr[aria-rowindex]')]; return { first: words(rows[0].querySelector('.sg-table__open')), id: rows[0].querySelector('th').textContent, without: rows.filter((r) => !r.querySelector('.sg-table__open')).length, head: e.querySelector('thead .sg-table__toggle').textContent }; });
  check('the row and "상세 정보"; one row of the demo has no button', got.first === `${got.id} 상세 정보` && got.head === '상세 정보' && got.without === 1, JSON.stringify(got));
});

test('right to left: the buttons at the right, the chevron to the left and down, the content at the right edge', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-details', { w: 390, h: 844 });
  await box.evaluate((e) => { e.closest('[data-demo]').dir = 'rtl'; }); await settle(p);
  const shut = await button(box, 1).locator('svg').evaluate((e) => getComputedStyle(e).transform);
  await button(box, 1).click(); await settle(p); await box.evaluate((e) => { e.scrollLeft = -80; }); await settle(p);
  const got = await box.evaluate((e) => { const b = e.getBoundingClientRect(), v = e.querySelector('.sg-table__detail-view').getBoundingClientRect(), o = e.querySelectorAll('.sg-table__open')[1].getBoundingClientRect(); return { v: Math.round(b.right - v.right), o: Math.round(b.right - o.right), turned: getComputedStyle(e.querySelectorAll('.sg-table__open')[1].querySelector('svg')).transform }; });
  check('held at the right edge as it scrolls', got.v === 0 && got.o === 0 && shut === 'matrix(-1, 0, 0, 1, 0, 0)' && /^matrix\(-?0, 1, -?1, 0/.test(got.turned.replace(/-?\d\.\d+e-\d+/g, '0')), JSON.stringify({ shut, got }));
});

test('copying: in a detail it is the browser\'s', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-select');
  await button(box, 1).click(); await settle(p);
  const copy = (sel) => box.evaluate((e, sel) => { const d = new DataTransfer(), ev = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: d }); e.querySelector(sel).focus(); e.querySelector(sel).dispatchEvent(ev); return [ev.defaultPrevented, ev.clipboardData?.getData('text/plain') ?? '']; }, sel);
  const cell = await copy('tbody th'), detail = await copy('.sg-table__detail-cell');
  check('from a cell the rows, without the detail; from the detail nothing of the table\'s', cell[0] && !/30일/.test(cell[1]) && !detail[0], JSON.stringify({ cell, detail }));
});

test('resizing a column with a row open: the detail keeps the box\'s width and the edge follows', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-select', { q: '&resizable=1' });
  await button(box, 1).click(); await settle(p);
  const g = box.locator('.sg-table__resize').nth(1), r = await g.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2, was = await heads(box);
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 40, y, { steps: 5 }); const q = await g.boundingBox(); await p.mouse.up(); await settle(p);
  const now = await heads(box), v = await box.evaluate((e) => e.querySelector('.sg-table__detail-view').offsetWidth - e.clientWidth);
  check('that column 40 px wider, the others and the table\'s own as they were', Math.abs(q.x + q.width / 2 - x - 40) <= 1 && v === 0 && now.every((w, i) => Math.abs(w - was[i] - (i === 3 ? 40 : 0)) <= 1) && now[0] === 44 && now[1] === 44, JSON.stringify({ was, now, v }));
});

test('a cell of several blocks is cut to its row, so the rows stay where the scroll counts them, to the last (#733)', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual', { q: '&blocks=1' });
  const look = () => box.evaluate((e) => {
    const rows = [...e.querySelectorAll('tbody:last-of-type tr[aria-rowindex]')], v = e.getBoundingClientRect(), r = rows.map((x) => x.getBoundingClientRect());
    return { tall: [...new Set(r.map((x) => Math.round(x.height * 10) / 10))], last: Math.max(...rows.map((x) => +x.getAttribute('aria-rowindex'))), of: +e.querySelector('table').getAttribute('aria-rowcount'), under: Math.round(v.bottom - Math.max(...r.map((x) => x.bottom))) };
  });
  await box.locator('.sg-table__kids[aria-expanded]').first().click(); await settle(p);
  const top = await look();
  await box.locator('[data-r="0"][data-c="1"]').click(); await p.keyboard.press('ControlOrMeta+End'); await settle(p);
  const end = await look();
  check('every row is 36 px, at the top and at the end', top.tall.join() === '36' && end.tall.join() === '36', JSON.stringify({ top, end }));
  check('Ctrl+End shows the last row, at the bottom of the box', end.last === end.of && end.under >= 0 && end.under < 20, JSON.stringify(end));
  const ring = await box.evaluate((e) => { const a = e.querySelector('a.sg-tag--link'), t = a.getBoundingClientRect(); let m = Infinity; for (let n = a.parentElement; n !== e; n = n.parentElement) if (getComputedStyle(n).overflowY !== 'visible') { const b = n.getBoundingClientRect(); m = Math.min(m, t.top - b.top, b.bottom - t.bottom); } return m; });
  check('a link in one keeps room for its focus ring (4 px)', ring >= 4, String(ring));
});

test('a table of the page\'s own in a detail keeps its own look (#733)', async ({ newPage }) => {
  const { box } = await open(newPage, 'table-virtual', { q: '&blocks=1&details=1', forcedColors: 'active' });
  await box.locator('.sg-table__open').nth(1).click(); await settle(box.page());
  const s = await box.evaluate((e) => { const t = e.querySelector('[data-case="own-table"]'), g = (q) => getComputedStyle(q ? t.querySelector(q) : t); return { layout: g().tableLayout, th: g('th').position, wrap: g('td').whiteSpace, cut: g('td').overflowX, lines: t.querySelector('td').offsetHeight, marked: g('tbody th').borderInlineStartWidth, bg: g('td').backgroundImage }; });
  check('laid out by its content, its header not stuck, its text wrapped and whole, no lines of the grid', s.layout === 'auto' && s.th === 'static' && s.wrap === 'normal' && s.cut === 'visible' && s.lines > 40 && s.bg === 'none' && s.marked === '0px', JSON.stringify(s));
});
