// Rows under rows of a DataTable (#715): they unfold from under their row and push what follows down with them, turn round
// from where they are, and are at once under reduced motion; levels are 20 px apart and the title starts with the first; a
// narrow column keeps every button in reach; with thousands of rows the page keeps few of them, and what is in sight
// stays still as rows open and close out of sight; the focus goes to the row above when its row is closed away.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/table-children.spec.mjs
// covers: data
// components: DataTable   (for `pnpm e2e:affected`: an export this suite finds by role or text)
import { test, check, withQ, pw } from '../fixtures.mjs';

const settle = (p) => pw.quiet(p);
const open = async (newPage, table, { w = 1280, h = 900, q = '', ...ctx } = {}) => {
  const p = await newPage({ viewport: { width: w, height: h }, ...ctx });
  await p.goto(`${pw.GALLERY}/${withQ(`lang=ko&tree=1${q}`)}#/table`);
  const box = table ? p.locator('[data-demo="table-tree"] .sg-table').nth(table - 1) : p.locator('[data-demo="table-children"] .sg-table');
  await box.waitFor();
  /* the paged table's rows come some 300 ms later, and push what is under it down */
  if (!await pw.until(p, () => document.querySelectorAll('[data-demo="table-server"] tbody tr:not([aria-hidden]) th').length > 1, null, { max: 10000 })) throw new Error('the paged table has no rows');
  await box.evaluate((e) => e.scrollIntoView({ block: 'center' })); await settle(p);
  return { p, box };
};
/* the button of the row at the top level `n`, and per frame from its press (and again once that row is `again` px down): where the row
   after its own next at that level is, below its own bottom edge; the box's height; and the farthest any row under it reaches
   past that next row's top (what is drawn of it, by its clip) */
const trace = (box, n, again = 0) => box.evaluate((e, [n, again]) => new Promise((res) => {
  const top = () => [...e.querySelectorAll('tbody tr[aria-level="1"]')], me = top()[n], next = top()[n + 1], out = []; let still = 0, turned = null;
  const btn = () => me.querySelector('.sg-table__kids');
  btn().click();
  const f = () => {
    const y = me.getBoundingClientRect().bottom, under = []; for (let r = me.nextElementSibling; r && r !== next; r = r.nextElementSibling) under.push(r);
    const at = next.getBoundingClientRect().top - y;
    const past = Math.max(0, ...under.map((r) => { const b = r.getBoundingClientRect(), cut = /inset\(\S+ \S+ ([\d.]+)px/.exec(r.style.clipPath)?.[1] ?? 0; return +cut >= r.offsetHeight ? 0 : b.bottom - cut * (b.height / r.offsetHeight) - y - at; }));
    const now = { at: Math.round(at * 10) / 10, box: Math.round(e.getBoundingClientRect().height * 10) / 10, past: Math.round(past * 10) / 10 };
    still = out.length && out.at(-1).at === now.at ? still + 1 : 0; out.push(now);
    if (again && turned === null && now.at >= again) { turned = out.length - 1; btn().click(); }
    if (still < 20 && out.length < 160) requestAnimationFrame(f); else res(again ? { out, turned } : out);
  };
  requestAnimationFrame(f);
}), [n, again]);
const left = (box) => box.evaluate((e) => e.querySelectorAll('tbody [style*="transform"], tbody [style*="clip-path"]').length + (e.querySelector('table').style.marginBottom ? 1 : 0) + (e.style.overflowY ? 1 : 0));

test('opening pushes the rows below down over frames, past and back by a little; closing brings them back', async ({ newPage }) => {
  const { p, box } = await open(newPage, 0);
  const h0 = await box.evaluate((e) => e.getBoundingClientRect().height), t = await trace(box, 1), at = t.map((x) => x.at), full = at.at(-1);
  check('from its row to two rows on, over many frames, no more than 8 % past', full === 88 && at[0] < 40 && new Set(at.map(Math.round)).size > 8 && Math.max(...at) > 88.5 && Math.max(...at) <= 95, JSON.stringify(at));
  check('the box grows with them: nothing below the table jumps', t.every((x) => Math.abs(x.box - h0 - x.at) <= 1), JSON.stringify(t.map((x) => [x.at, x.box - h0])));
  check('what is not in place yet is not drawn over the rows below', t.every((x) => x.past <= 1), JSON.stringify(t.map((x) => x.past)));
  check('and nothing of the motion is left', await left(box) === 0, String(await left(box)));
  const c = (await trace(box, 1)).map((x) => x.at);
  check('folds away over frames and is gone', c.at(-1) === 0 && new Set(c.map(Math.round)).size > 4 && c.every((x, i) => !i || x <= c[i - 1] + 1) && await box.locator('.sg-table__gone').count() === 0 && await left(box) === 0, JSON.stringify(c));
  const back = await trace(box, 1, 15), r = back.out.map((x) => x.at), turn = r.slice(back.turned);
  /* (a slow runner's frame is worth 30 px of the way; one that jumped to either end would be 70 or more) */
  check('pressed again on the way, it turns round from where it is', back.turned !== null && r.at(-1) === 0 && Math.max(...r) < 88 && new Set(turn.filter((x) => x > 0)).size >= 3 && turn.every((x, i) => !i || Math.abs(x - turn[i - 1]) < 45), JSON.stringify(r));
  await p.close();
});

test('reduced motion: at once', async ({ newPage }) => {
  const { box } = await open(newPage, 0, { q: '&rm=1' });
  const o = (await trace(box, 1)).map((x) => x.at), c = (await trace(box, 1)).map((x) => x.at);
  check('open and closed on the first frame', o.every((x) => x === 88) && c.every((x) => x === 0), JSON.stringify([o.slice(0, 4), c.slice(0, 4)]));
});

test('scrolled on while a long branch opens: no row jumps', async ({ newPage }) => {
  const { p, box } = await open(newPage, 2, { h: 420 });
  await box.evaluate((e) => { e.querySelector('.sg-table__kids').click(); }); await settle(p);
  await box.evaluate((e) => scrollBy(0, e.querySelector('tbody tr').getBoundingClientRect().bottom - 260)); await settle(p);
  const got = await box.evaluate((e) => new Promise((res) => {
    const me = e.querySelector('tbody tr'), foot = e.parentElement; e.querySelector('.sg-table__kids').click();
    let last = null, worst = 0, n = 0, saw = 0;
    const f = () => { scrollBy(0, 12); const y = foot.getBoundingClientRect().bottom - me.getBoundingClientRect().bottom; const seen = foot.getBoundingClientRect().bottom < innerHeight; if (seen) saw++; if (last !== null && seen) worst = Math.max(worst, Math.abs(y - last)); last = y; if (n++ < 70) requestAnimationFrame(f); else res({ worst: Math.round(worst), saw }); };
    requestAnimationFrame(f);
  }));
  check('what follows the table moves by the motion\'s own steps', got.saw > 5 && got.worst < 100, JSON.stringify(got));
});

test('levels, the title, and a narrow column', async ({ newPage }) => {
  const { box } = await open(newPage, 0);
  const at = await box.evaluate((e) => { const x = (n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().left; }, t = x(e.querySelector('thead [data-tree] .sg-table__title')); return [...e.querySelectorAll('tbody tr')].map((r) => [+r.getAttribute('aria-level'), Math.round((x(r.querySelector('.sg-table__branch-text')) - t) * 10) / 10]); });
  check('20 px a level, the first under the title, with a button or without', at.every(([l, x]) => Math.abs(x - (l - 1) * 20) <= 0.5) && at.some(([l]) => l === 2), JSON.stringify(at));
  const { p, box: deep } = await open(newPage, 2, { w: 390 });
  const rows = await deep.evaluate((e) => [...e.querySelectorAll('tbody tr')].map((r) => { const c = r.querySelector('th').getBoundingClientRect(), k = r.querySelector('button')?.getBoundingClientRect(), x = r.querySelector('.sg-table__branch-text').getBoundingClientRect(); return { h: r.offsetHeight, room: Math.round(c.right - x.left), hit: !k || document.elementFromPoint(k.left + k.width / 2, k.top + k.height / 2)?.closest('button') === r.querySelector('button') }; }));
  check('ten levels in 128 px: every button in reach, some of every name, and lines of one height', rows.length === 10 && rows.every((r) => r.hit && r.room >= 54 && r.h === rows[0].h), JSON.stringify(rows));
  await p.close();
});

test('a phone: the frozen column lets the others by', async ({ newPage }) => {
  const { box } = await open(newPage, 0, { w: 390 });
  const at = await box.evaluate(async (e) => { e.scrollLeft = 9999; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); const v = e.getBoundingClientRect(), last = [...e.querySelectorAll('thead th')].at(-1).getBoundingClientRect(), first = e.querySelector('thead [data-tree]').getBoundingClientRect(); return { last: Math.round(v.right - last.right), first: Math.round(first.right - v.left), w: Math.round(v.width) }; });
  check('scrolled to the end, the last column is in sight and the names are not over it', at.last >= -1 && at.first < at.w / 2, JSON.stringify(at));
});

test('thousands of rows: few on the page, and what is in sight stays where it is as others open and close', async ({ newPage }) => {
  const { p, box } = await open(newPage, 1);
  const top = () => box.evaluate((e) => { const v = e.getBoundingClientRect(), t = v.top + e.querySelector('thead').offsetHeight, r = [...e.querySelectorAll('tbody tr[aria-rowindex]')].find((x) => x.getBoundingClientRect().bottom > t + 1); return [r?.querySelector('th').textContent, Math.round(r?.getBoundingClientRect().top - v.top), e.querySelectorAll('tbody tr').length]; });
  const press = async (c) => { await p.locator(`[data-case="${c}"]`).evaluate((b) => b.click()); await settle(p); };
  await box.evaluate((e) => { e.scrollTop = 3000; }); await settle(p);
  await pw.until(p, () => !document.querySelector('[data-demo="table-tree"] .sg-table__fling'), null); await settle(p);
  const was = await top(), out = [];
  for (const c of ['flip-0', 'all', 'none']) { await press(c); out.push([c, ...await top()]); }
  check('one above opened, every one opened, every one closed', out.every(([, k, y, n]) => k === was[0] && Math.abs(y - was[1]) <= 1 && n < 60), JSON.stringify({ was, out }));
});

for (const row of [0, 6]) test(`a branch longer than the box opens with no gap (row ${row}): the rows after it are there until it has pushed them out`, async ({ newPage }) => {
  const { p, box } = await open(newPage, 1);
  /* row 6 has 25: as many as reach the end of the rows drawn, or nearly */
  await box.evaluate((e, row) => { e.scrollTop = row * 44; }, row); await settle(p);
  await pw.until(p, () => !document.querySelector('[data-demo="table-tree"] .sg-table__fling'), null); await settle(p);
  const gaps = await box.evaluate((e, row) => new Promise((res) => {
    const out = []; let n = 0; [...e.querySelectorAll('tbody tr')].find((r) => r.querySelector('th')?.textContent === `Row ${row}`).querySelector('.sg-table__kids').click();
    const f = () => {
      const v = e.getBoundingClientRect(), y0 = v.top + e.querySelector('thead').offsetHeight; let bare = 0;
      for (let y = y0 + 22; y < v.bottom - 4; y += 11) if (!document.elementFromPoint(v.left + 150, y)?.closest('tr[aria-rowindex]')) bare++;
      out.push(bare); if (n++ < 60) requestAnimationFrame(f); else res({ out, rows: e.querySelectorAll('tbody tr').length });
    };
    requestAnimationFrame(f);
  }), row);
  check('a row at every height of the box, on every frame', gaps.out.every((x) => x <= 1) && gaps.rows < 70, JSON.stringify(gaps));
});

test('opened by the app in the middle of a fling: the rows come to rest where they were', async ({ newPage }) => {
  const { p, box } = await open(newPage, 1);
  const got = await box.evaluate(async (e) => {
    const frame = () => new Promise((r) => requestAnimationFrame(r)), at = () => { const t = e.getBoundingClientRect().top + e.querySelector('thead').offsetHeight, r = [...e.querySelectorAll('tbody tr[aria-rowindex]')].find((x) => x.getBoundingClientRect().bottom > t + 1); return r?.querySelector('th').textContent; };
    /* pressed as the placeholder comes, not a frame later: on a slow runner it can be gone by then (it stands for 120 ms) */
    let flung = false;
    const mo = new MutationObserver(() => { if (flung || !e.querySelector('.sg-table__fling')) return; flung = true; document.querySelector('[data-case="flip-0"]').click(); });
    mo.observe(e, { childList: true, subtree: true });
    e.scrollTop = 44 * 100 + 10; for (let i = 0; i < 120 && !flung; i++) await frame();
    mo.disconnect();
    for (let i = 0; i < 40; i++) await frame();
    return { flung, at: at() };
  });
  check('row 100, with 60 more above it', got.flung && got.at === 'Row 100', JSON.stringify(got));
});

test('keyboard: Enter opens, arrows go through the rows under it; closed by the app, the row above has the focus', async ({ newPage }) => {
  const { p, box } = await open(newPage, 1);
  await box.evaluate((e) => { e.scrollTop = 0; }); await settle(p);
  const at = () => box.evaluate((e) => { const a = document.activeElement; return e.contains(a) ? `${a.closest('tr').querySelector('th').textContent} ${a.tagName}` : 'out'; });
  await box.locator('.sg-table__kids').first().focus(); await p.keyboard.press('Enter'); await settle(p);
  await p.keyboard.press('ArrowDown'); const one = await at(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowRight'); const two = await at();
  check('through the rows under it, and on to the next column', one === 'Row 0.0 BUTTON' && two === 'Row 0.1 TD', JSON.stringify([one, two]));
  await p.locator('[data-case="flip-0"]').evaluate((b) => b.click()); await settle(p);
  check('closed away, its row above has it', await at() === 'Row 0 BUTTON', await at());
});
