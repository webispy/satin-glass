// A long run that nothing is left of (Chromium, headless): `pnpm soak`, before a release, or
// `node tests/e2e/soak.mjs` alone with the docs served on E2E_PORT. In no other run, as the performance suite (#253):
// it takes over five minutes, and what it looks for, memory that grows with use, is not seen in the few rounds of a suite that
// checks behaviour (#817; spec/edge.spec.mjs has 24 open/close cycles that must leave no overlay on the page).
//
// Each case is a round of ordinary use, repeated: first ROUNDS/4 times, for what is made once and kept (caches,
// styles, a chunk's code), then ROUNDS times, with the garbage collected and the page read before and after. The page
// is read back on the same plain page each time, so what it holds then should not depend on how often the round ran:
//   nodes, listeners   what the page's DOM and its scripts keep (Performance.getMetrics)
//   detached           trees out of the document that a script still holds (DOM.getDetachedDomNodes)
//   heap               the script heap in use after a collection (Performance.getMetrics)
// A leak of one node or listener a round is ROUNDS of them, so the limits for those stay well under that; a page over them
// is read again after another round, twice at most: what a page still had to finish goes down, and a leak does not. The heap's is coarse, 1 MB and 16 kB a round: with nothing leaked it goes up by some
// 50 kB a round at first and less and less later (the engine's own records of the code it runs); it is there for data
// kept without a node, such as a list's items.
// A reading of the detached nodes holds on to every node it reports for as long as its session lives, so each is made in
// a session of its own, closed after it. The limit is half a node a round: one detached node kept each round is over it.
// The first checks see to that, on purpose, and that an idle page stays under every limit: the readings could otherwise
// be of nothing, or of the page's own noise.
// Each step of a round is seen to have happened (`must`), or its case fails there: rounds that did nothing leave nothing.
// SOAK_ROUNDS=<n> for another length, SOAK_ONLY=<words of a case's name> for one case.
import { chromium, GALLERY, quiet, until } from './pw.mjs';

const ROUNDS = Math.max(8, Number(process.env.SOAK_ROUNDS) || 80);
const LIMIT = { nodes: ROUNDS / 4, listeners: ROUNDS / 4, detached: Math.ceil(ROUNDS / 2), heap: 1048576 + ROUNDS * 16384 };
const b = await chromium.launch();
const failed = [];
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} — ${detail}`); if (!ok) failed.push(name); };

async function open(page) {
  /* reduced motion: a round is what opens and closes, not the time its springs take */
  const p = await b.newPage({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR' }), errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  try { await p.goto(`${GALLERY}/?lang=ko&rm=1#/${page}`); await p.locator('main .docs__page > *').first().waitFor(); } catch (e) { await p.context().close(); throw e; }
  await quiet(p);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Performance.enable');
  const read = async () => {
    await quiet(p);
    /* twice: what the first collection frees (a finalizer, a weak reference) can free more */
    for (let i = 0; i < 2; i++) { await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(100); }
    const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
    const own = await p.context().newCDPSession(p), size = (n) => 1 + (n.children ?? []).reduce((a, c) => a + size(c), 0);
    await own.send('DOM.enable');
    const detached = (await own.send('DOM.getDetachedDomNodes')).detachedNodes.reduce((a, d) => a + size(d.treeNode), 0);
    await own.send('DOM.disable'); await own.detach();
    return { nodes: m.Nodes, listeners: m.JSEventListeners, detached, heap: m.JSHeapUsedSize };
  };
  return { p, read, errors };
}
const grown = (a, z) => Object.fromEntries(Object.keys(a).map((k) => [k, z[k] - a[k]]));
const over = (d) => Object.keys(d).filter((k) => d[k] > LIMIT[k]);
const said = (d) => `${ROUNDS} rounds: nodes ${d.nodes}, listeners ${d.listeners}, detached ${d.detached} (limits ${LIMIT.nodes}, ${LIMIT.listeners}, ${LIMIT.detached}), heap ${(d.heap / 1024).toFixed(0)} kB (limit ${LIMIT.heap / 1024})`;

let ran = 0;
async function soak(name, page, round) {
  if (process.env.SOAK_ONLY && !name.includes(process.env.SOAK_ONLY)) return;
  ran++;
  /* a step that did not happen fails its case; the others still run */
  await rounds(name, page, round).catch((e) => check(`${name}: every round did its steps`, false, e.message.split('\n')[0]));
}
/* the page is read on a plain one, with nothing of its own to vary (a virtual table does not always draw the same rows);
   by way of two others: React may hold the last tree it took down until the next, and how large the round's was depends on
   when it was left */
const away = async (p) => { for (const id of ['colors', 'motion', 'colors']) await go(p, id); await quiet(p); };
async function rounds(name, page, round) {
  const t = Date.now(), { p, read, errors } = await open(page);
  try {
    const count = async () => { await away(p); const m = await read(); await go(p, page); return m; };
    for (let i = 0; i < ROUNDS / 4; i++) await round(p, i);
    const a = await count();
    for (let i = 0; i < ROUNDS; i++) await round(p, i);
    let z = await count();
    for (let i = 0; i < 2 && over(grown(a, z)).length; i++) { await round(p, i); z = await count(); }
    const d = grown(a, z);
    check(`${name}: nothing is left of its rounds`, !over(d).length && !errors.length, `${said(d)}, ${Math.round((Date.now() - t) / 1000)} s${errors.length ? `; page errors: ${errors.slice(0, 3).join(' | ')}` : ''}`);
  } finally { await p.context().close(); }   /* of a case that failed as well: the next is read in a browser with nothing else in it */
}
const demo = (p, id) => p.locator(`[data-demo="${id}"]`), hooked = (p, id, c) => demo(p, id).locator(`[data-case="${c}"]`);
const gone = (p, sel) => p.locator(sel).first().waitFor({ state: 'detached' });
/* another page and back, by the address: the components of the first are taken down whole */
const go = async (p, id) => { await p.evaluate((id) => { location.hash = `#/${id}`; }, id); await p.locator(`.docs__nav a[aria-current="page"][href="#/${id}"]`).waitFor({ state: 'attached' }); await p.locator('main .docs__page > *').first().waitFor(); };

/* the meter, both ways: a page left idle for as many readings stays under every limit; and one detached node kept each
   round is over the one for detached nodes, as a listener, a node and half as much again as the heap's share each round are over theirs */
{
  const { p, read } = await open('colors');
  const kept = (n, big) => p.evaluate(([n, big, words]) => { (window.__kept ??= []).push(...Array.from({ length: n }, () => { const e = document.createElement('div'); document.body.append(e); e.remove(); if (big) e.addEventListener('click', () => e); return big ? [e, new Array(words).fill(n + Math.random())] : e; })); }, [n, big, Math.ceil(LIMIT.heap * 1.5 / ROUNDS / 8)]);
  await read();
  const i0 = await read(); await read();
  const a = await read(), still = grown(i0, a);
  check('idle: a page left alone is under every limit', !over(still).length, said(still));
  await kept(ROUNDS, false);
  const mid = await read(), small = grown(a, mid);
  check('one detached node a round is seen', over(small).includes('detached'), said(small));
  await kept(ROUNDS, true);
  const big = grown(mid, await read());
  check('a listener, a node and data a round are seen', ['nodes', 'listeners', 'heap'].every((k) => over(big).includes(k)), said(big));
  await p.context().close();
}

await soak('overlays (menu, popover, dialog, sheet, drawer, toast)', 'overlays', async (p) => {
  for (const [id, c, sel] of [['menu-popover', 'directions', '.sg-menu'], ['dialogs-sheets', 'delete-place', '[role="alertdialog"]'], ['dialogs-sheets', 'edit-place', '.sg-sheet'], ['dialogs-sheets', 'share-options', '.sg-actionsheet'], ['drawer', 'open-filters', '.sg-drawer']]) {
    await hooked(p, id, c).click(); await p.locator(sel).first().waitFor(); await p.keyboard.press('Escape'); await gone(p, sel);
  }
  await demo(p, 'menu-popover').locator('button[aria-haspopup="dialog"]').first().click(); await p.locator('.sg-popover').waitFor(); await p.keyboard.press('Escape'); await gone(p, '.sg-popover');
  await hooked(p, 'context-menu-toast', 'toast').click(); await p.locator('.sg-toast__close').first().click(); await gone(p, '.sg-toast');
});
/* each step of a round is seen to have happened before the next: rounds that did nothing would leave nothing either */
const must = async (p, what, fn, arg) => { if (!(await until(p, fn, arg, { max: 8000 }))) throw new Error(`the round did not do what it is for: ${what}`); };
/* turns the wheel over a demo's own scroller, and it is that one that moves, the way it was asked */
const wheel = async (p, id, dy, times) => {
  const box = demo(p, id);
  const found = await until(p, (id) => {
    for (const x of document.querySelectorAll('[data-soak]')) x.removeAttribute('data-soak');
    const e = [...document.querySelectorAll(`[data-demo="${id}"] *`)].find((x) => /auto|scroll/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight + 40 && !x.matches('textarea'));
    e?.setAttribute('data-soak', ''); return !!e;
  }, id);
  if (!found) throw new Error(`the round did not do what it is for: ${id} has nothing to scroll`);
  const mine = box.locator('[data-soak]'), was = await mine.evaluate((e) => e.scrollTop);
  await mine.hover();
  for (let i = 0; i < times; i++) await p.mouse.wheel(0, dy);
  await must(p, `the wheel over ${id} moves its scroller from ${was}`, ([was, dy]) => { const y = document.querySelector('[data-soak]').scrollTop; return dy < 0 ? y < was - 30 : y > was + 30; }, [was, dy]);
};
await soak('MessageList: opened, scrolled up through its history, written to, left', 'conversation', async (p, i) => {
  const list = demo(p, 'messagelist'), field = list.getByRole('textbox'), words = `soak ${i}`;
  await list.scrollIntoViewIfNeeded();
  await wheel(p, 'messagelist', -900, 6);
  await field.fill(words); await field.press('Enter');
  await must(p, 'the message sent is in the list, and out of the field', (w) => { const d = document.querySelector('[data-demo="messagelist"]'); return [...d.querySelectorAll('.sg-message')].some((e) => e.textContent.includes(w)) && !d.querySelector('textarea, input[type="text"]').value; }, words);
  await go(p, 'colors'); await go(p, 'conversation');
});
await soak('LogView: 2,000 lines, 100,000, streaming, scrolled, cleared, left', 'type', async (p) => {
  /* the last line drawn, by its number: the log follows its end */
  const last = () => demo(p, 'log').locator('.sg-logview__line').last().getAttribute('data-line').then(Number);
  const more = (what, n) => must(p, what, (n) => +([...document.querySelectorAll('[data-demo="log"] .sg-logview__line')].at(-1)?.dataset.line ?? 0) > n, n);
  await hooked(p, 'log', 'fill').click(); await more('100,000 lines are there, at their end', 100_000);
  const n = await last();
  await hooked(p, 'log', 'start').click(); await more('lines arrive', n); await hooked(p, 'log', 'stop').click();
  await wheel(p, 'log', -4000, 4);
  await hooked(p, 'log', 'clear').click(); await must(p, 'the log is empty', () => !document.querySelector('[data-demo="log"] .sg-logview__line'));
  await go(p, 'colors'); await go(p, 'type');
});
await soak('DataTable: 5,000 rows scrolled, sorted, all chosen and let go, left', 'table', async (p) => {
  const box = demo(p, 'table-virtual'), all = box.locator('thead input[type="checkbox"]');
  /* the rows drawn: how many, and how many of them are chosen */
  const chosen = (what, on) => must(p, what, (on) => { const c = [...document.querySelectorAll('[data-demo="table-virtual"] tbody input[type="checkbox"]')]; return c.length > 5 && c.every((x) => x.checked === on) && document.querySelector('[data-demo="table-virtual"] thead input').checked === on; }, on);
  /* the demo above gets its rows 450 ms after the page: until then it is lower by 504 px, and a press as they come is let
     go over another part of this table than it began on, and is no click */
  await must(p, 'the server demo has its rows', () => !!document.querySelector('[data-demo="table-server"] tbody tr') && !document.querySelector('[data-demo="table-server"] [aria-busy]'));
  await box.scrollIntoViewIfNeeded();
  await wheel(p, 'table-virtual', 3000, 6);
  /* by the order number, smallest first: the rows drawn stand in that order, and did not before */
  const rising = (want) => { const r = [...document.querySelectorAll('[data-demo="table-virtual"] tbody input[type="checkbox"]')].map((x) => Number(x.getAttribute('aria-label').match(/\d+/)[0])); return r.length > 5 && r.every((x, i) => !i || r[i - 1] < x) === want; };
  await must(p, 'the rows are in another order at first', rising, false);
  await box.locator('th button').first().click();
  await must(p, 'the rows are drawn by their number', rising, true);
  /* the demo's own count of what is chosen, of all 5,000 and not of the rows drawn alone */
  const count = (words) => must(p, `the count reads “${words}”`, (w) => [...document.querySelectorAll('[data-demo="table-virtual"] .sg-text')].some((e) => e.textContent.trim() === w), words);
  await all.press('Space'); await chosen('every row is chosen', true); await count('5,000건 선택됨');
  await all.press('Space'); await chosen('every row is let go', false); await count('5,000건');
  /* left at its top, so that what it draws last does not depend on where the wheel had got to */
  await box.locator('[data-soak]').evaluate((e) => { e.scrollTop = 0; }); await quiet(p);
  await go(p, 'colors'); await go(p, 'table');
});

if (process.env.SOAK_ONLY && !ran) check(`SOAK_ONLY=${process.env.SOAK_ONLY} names a case`, false, 'no case has it in its name');
await b.close();
console.log(failed.length ? `${failed.length} FAILED` : 'ALL PASSED');
process.exitCode = failed.length ? 1 : 0;
