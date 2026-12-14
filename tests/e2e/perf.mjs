// Frame pacing while each interaction animates, CPU throttled ×4 (Chromium, headless): `pnpm perf`, or
// `node tests/e2e/perf.mjs` with the docs served on E2E_PORT. Not part of `pnpm e2e` (#253): a frame dropped on this
// machine at CPU ×4 is as often the machine (a garbage collection, the scheduler, a long session) as the library, and
// chasing each one cost more than it found. It is run before a release, its summary kept in the release pull request;
// a case that fails is filed as an issue with its numbers, not chased in the middle of other work.
//
// A case over its limit is measured again, up to twice, and fails only when it is over twice in three tries: a
// regression is over every time, a one-off stall is not. A case within its limit the first time passes, so a page with
// nothing over its limit is not measured again, and a quiet run measures each case once. Measured again means the
// page's block again (its cases, in order) on a fresh load, since a case leaves the page changed and a first press is
// first only once; what the other cases of the block measure then is printed, not counted.
import os from 'node:os';
import { chromium, GALLERY } from './pw.mjs';
/* Rendered on the GPU, as in every user's browser: software rendering (SwiftShader, Playwright's default headless) pays
   a large backdrop blur on the CPU compositor, and its frames say more about the test machine than about the library.
   PERF_RENDER=software measures that way (where no GPU is available). The limits are set on an M1 MacBook Air: CPU
   throttling is relative to the host, so a faster machine passes what that one fails. */
const gpu = process.env.PERF_RENDER !== 'software';
const angle = process.platform === 'darwin' ? 'metal' : process.platform === 'win32' ? 'd3d11' : 'vulkan';
const b = await chromium.launch(gpu ? { args: [`--use-angle=${angle}`, '--enable-gpu'] } : {});
/* what the browser actually renders with, not what was asked for: a GPU run that fell back to software would be
   judged against the GPU limits */
const { gpu: info } = await (await b.newBrowserCDPSession()).send('SystemInfo.getInfo');
const compositing = info.featureStatus?.gpu_compositing ?? '?', renderer = info.auxAttributes?.glRenderer ?? info.devices?.[0]?.deviceString ?? '?';
console.log(`host: ${os.cpus()[0]?.model.trim()}, ${os.cpus().length} cores, ${Math.round(os.totalmem() / 2 ** 30)} GB; renderer: ${renderer}; GPU compositing ${compositing}`);
if (gpu && !compositing.startsWith('enabled')) {
  console.log(`no GPU rendering here (asked for ANGLE ${angle}): run with PERF_RENDER=software to measure in software`);
  await b.close();
  process.exit(1);
}
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const cdp = await p.context().newCDPSession(p);
/* the docs font comes in unicode-range pieces: a piece that some page's text asks for arrives whenever it arrives, and the
   relayout it causes (every Pretendard run reshaped, ~100 ms at ×4) lands in whatever is being measured then — a docs-copy change
   was enough to move it into the dashboard tab switch. System fonts keep the frames about the library. */
await p.route(/pretendard/i, (r) => r.abort());
await p.addInitScript(() => {
  window.__long = 0; window.__longAt = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__long++; window.__longAt.push(e.startTime); } }).observe({ type: 'longtask', buffered: true }); } catch {}
});
/* each case's results in order, true where it was within its limit. A case within it the first time passes; one over
   it fails at its second time over, and passes at its second time within. Informational cases are not kept. A press
   that missed is not a matter of timing: it fails the run whenever it happens, and is not measured again */
const tally = new Map(), missed = [];
const verdict = (r) => r[0] ? true : r.filter((x) => !x).length >= 2 ? false : r.filter(Boolean).length >= 2 ? true : undefined;
let block = null, round = 0;
const record = (name, ok) => { if (!tally.has(name)) tally.set(name, []); tally.get(name).push(ok); block?.add(name); };
/* runs `run`, one page's cases, until each of its cases has a verdict (three times at most). From the second time,
   `go` loads the page afresh (by way of a blank page: the gallery's pages share one document, and a hash change alone
   would keep it) and, with `prime`, moves the pointer and waits past the stall that follows the first mouse event
   in a document (#87, below): in the first round every block after the first runs in a document already past it */
async function onPage(name, run, { prime = true } = {}) {
  block = new Set();
  let open = [];
  for (round = 0; round < 3; round++) {
    if (round) console.log(`-- ${name}, measured again (${round + 1} of 3): ${open.join('; ')}`);
    const go = async (path, ms) => {
      if (round) await p.goto('about:blank');
      await p.goto(`${GALLERY}/${path}`); await p.waitForTimeout(ms);
      if (round && prime) { await p.mouse.move(4, 4); await p.waitForTimeout(600); }
    };
    await run(go);
    open = [...block].filter((n) => verdict(tally.get(n)) === undefined);
    if (!open.length) break;
  }
  block = null; round = 0;
}
/* a press at the control's centre, the point found before measuring. Playwright's locator.click() scrolls, checks the
   target and marks it with events inside the page first: work that ran in the measured window at CPU ×4 and counted
   as the library's (a first tab bar tap dropped 1–3 frames that way, and none when pressed at its point, in that
   comparison; the first click below has a stall of its own) */
async function tap(loc) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  return () => p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
}
/* checked after a sample, outside its window: a press that missed would otherwise measure an idle page and pass */
async function expect(what, ok) {
  if (await ok()) return;
  missed.push(what);
  console.log(`FAIL ${what}: the press did not take effect, so the sample before it measured nothing`);
}
const on = (loc, attr = 'aria-selected') => async () => (await loc.getAttribute(attr)) === 'true';
const shown = (loc) => async () => (await loc.count()) > 0;
/* within the limit: at most one frame over 25 ms and no long task. `first`: the first press of its kind on the page,
   judged by the design language's known exception (section 3, the measurements): its first frame may be late once for
   code and styles warming up. So a long task is allowed only if it starts within the first three frames, the one late
   frame only among them and no longer than 100 ms (50–67 ms measured); everything after them is judged as any other
   sample */
async function measure(name, act, ms = 700, page = p, session = cdp, { first = false } = {}) {
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let r;
  try {
    /* the sampler's first frame is the baseline; the input goes in after it, and every interval from there counts, the
       input's own handling included (sent before the first frame, it fell in an interval that was left out) */
    await page.evaluate((ms) => new Promise((ready) => {
      const s = window.__sample = { d: [] }, l0 = window.__long, a0 = window.__longAt.length;
      s.result = new Promise((done) => {
        requestAnimationFrame((t0) => {
          let last = t0;
          const f = (now) => { s.d.push(now - last); last = now; if (now - t0 < ms) requestAnimationFrame(f); else done({ d: s.d, long: window.__long - l0, t0, longAt: window.__longAt.slice(a0) }); };
          requestAnimationFrame(f);
          ready();
        });
      });
    }), ms);
    await act();
    r = await page.evaluate(() => window.__sample.result);
  } finally {
    await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  const d = [...r.d].sort((a, b) => a - b), max = d[d.length - 1], p90 = d[Math.floor(d.length * 0.9)], drops = d.filter((x) => x > 25).length;
  const info = name.includes('informational');
  /* the first three frames of a first press: where its warm-up may land */
  const early = r.t0 + r.d.slice(0, 3).reduce((a, b) => a + b, 0), late = r.d.findIndex((x) => x > 25);
  const warmUp = first && (late < 0 || (late < 3 && r.d[late] <= 100)) && r.longAt.every((t) => t < early);
  const ok = drops <= 1 && (r.long === 0 || warmUp);
  if (!info) record(name, ok);
  console.log(`${info ? 'info' : ok ? 'ok  ' : 'over'} ${name}: ${r.d.length} frames, p90 ${p90.toFixed(1)} ms, max ${max.toFixed(1)} ms, >25ms ${drops}, long tasks ${r.long}${first ? ` (first: late frame ${late < 0 ? 'none' : `no. ${late + 1}`}, long tasks from ${r.longAt.map((t) => Math.round(t - r.t0)).join(', ') || '-'} ms, ${Math.round(early - r.t0)} ms allowed)` : ''}`);
}
await onPage('navigation', async (go) => {
  await go('#/navigation', 800);
  /* the first mouse event on this page is followed, about 200-350 ms later, by one main frame of 35-50 ms in which the
     renderer waits — also at CPU ×1, with no click (traced there: 37.7 ms, 2.3 ms of the thread's CPU, no trace event
     inside). A click in that time drops the frame; one 300 ms or more after the pointer first moved does not, and nor does
     a tap by touch (judged below). On the M1 Air it is the test browser's, not the page's (#87): in Playwright's
     chrome-headless-shell, macOS `sample` (1 ms) put 28 samples of the renderer's main thread in GetCurrentKeyModifiers,
     which was connecting to the window server and checking its permission with tccd, synchronously. Its caller is not
     symbolised; a hover update under the pointer, which reads the keys held, is the likely one. In Google Chrome,
     headed, no BeginMainFrame passed 8 ms after the first click in 4 loads. Recorded, not judged */
  const tabs = p.locator('.sg-tabbar__item');
  await measure('tab bar: first click after load (informational, #87)', await tap(tabs.nth(2)));
  await expect('tab bar: first click', on(tabs.nth(2)));
  await p.waitForTimeout(600);
  await measure('tab bar: tap travel (droplet)', await tap(tabs.nth(3)));
  await expect('tab bar: tap travel', on(tabs.nth(3)));
  await measure('tab bar: tap back', await tap(tabs.nth(0)));
  await expect('tab bar: tap back', on(tabs.nth(0)));
}, { prime: false });
/* the first tap on a tab bar after load, by touch, as a phone takes it: judged like any other (#87). On a page of its
   own, after the mouse samples above, so those keep the conditions they were set on; a new one each time */
await onPage('navigation, by touch', async () => {
  const t = await b.newPage({ viewport: { width: 1280, height: 900 }, hasTouch: true });
  const tc = await t.context().newCDPSession(t);
  await t.route(/pretendard/i, (r) => r.abort());
  await t.addInitScript(() => {
    window.__long = 0; window.__longAt = [];
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__long++; window.__longAt.push(e.startTime); } }).observe({ type: 'longtask', buffered: true }); } catch {}
  });
  await t.goto(`${GALLERY}/#/navigation`); await t.waitForTimeout(800);
  const item = t.locator('.sg-tabbar__item').nth(2);
  await item.scrollIntoViewIfNeeded();
  const bb = await item.boundingBox();
  /* not selected before the tap, so a tap that misses cannot pass on idle frames */
  if ((await item.getAttribute('aria-selected')) !== 'false') { missed.push('tab bar: first tap (touch)'); console.log('FAIL tab bar: first tap (touch): the tab was selected before the tap'); }
  await measure('tab bar: first tap after load (touch)', () => t.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2), 700, t, tc);
  await expect('tab bar: first tap (touch)', on(item));
  await t.close();
});
await onPage('overlays', async (go) => {
  await go('#/overlays', 800);
  /* the page's first overlay runs its code for the first time (compiled as it goes; in a trace the press's task was
     ~12 ms longer than a second open's): one late frame in nearly every run, and a long task when that task crosses
     50 ms, now and then on a quiet machine too. Opened again, no long task in any run (and no late frame in 10 runs
     of each): that open is judged without exception */
  await measure('menu bloom (first on the page)', await tap(p.getByRole('button', { name: '길찾기' })), 700, p, cdp, { first: true });
  await expect('menu bloom (first)', shown(p.getByRole('menu')));
  /* closed and gone before the second open: not reopened mid-exit, nor pressed through a panel left open */
  await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('[role=menu]'), null, { timeout: 5000 }); await p.waitForTimeout(500);
  await measure('menu bloom', await tap(p.getByRole('button', { name: '길찾기' })));
  await expect('menu bloom', shown(p.getByRole('menu')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  /* the dialog's first open likewise (one late frame in 6 of 8 runs, now and then a long task; none opened again) */
  await measure('dialog open (first on the page)', await tap(p.getByRole('button', { name: '장소 삭제…' })), 700, p, cdp, { first: true });
  await expect('dialog open (first)', shown(p.getByRole('alertdialog').or(p.getByRole('dialog'))));
  await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('[role=alertdialog], [role=dialog]'), null, { timeout: 5000 }); await p.waitForTimeout(500);
  await measure('dialog open', await tap(p.getByRole('button', { name: '장소 삭제…' })));
  await expect('dialog open', shown(p.getByRole('alertdialog').or(p.getByRole('dialog'))));
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  /* the very first overlay of a page pays a one-off cost (code paths and styles warm up); measured separately */
  await measure('sheet open (cold, first ever) — informational', await tap(p.getByRole('button', { name: '장소 편집' })), 900).catch(() => {});
  await expect('sheet open (cold)', shown(p.getByRole('dialog')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(700);
  await measure('sheet open', await tap(p.getByRole('button', { name: '장소 편집' })), 900);
  await expect('sheet open', shown(p.getByRole('dialog')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  /* the page's first toast likewise: its press took 27.7 ms at x4 against 10.3 ms for a later one (12.6 ms of it a forced
     style and layout of the first render), and the frame reporters saw one frame dropped there in all three runs (#253) */
  await measure('toast in (first on the page)', await tap(p.getByRole('button', { name: '토스트', exact: true })), 700, p, cdp, { first: true });
  await expect('toast in (first)', shown(p.locator('.sg-toast')));
  /* closed, or gone by itself if its 4 s ran out */
  await p.locator('.sg-toast:not([inert]) .sg-toast__close').first().click({ timeout: 1000 }).catch(() => {});
  await p.waitForFunction(() => !document.querySelector('.sg-toast'), null, { timeout: 8000 }); await p.waitForTimeout(500);
  await measure('toast in', await tap(p.getByRole('button', { name: '토스트', exact: true })));
  await expect('toast in', shown(p.locator('.sg-toast')));
});
await onPage('inputs', async (go) => {
  await go('#/inputs', 800);
  { const sw = p.locator('.docs__page .sg-switch').first(), was = await sw.getAttribute('aria-checked');
    await measure('switch toggle', await tap(sw), 500);
    await expect('switch toggle', async () => (await sw.getAttribute('aria-checked')) !== was); }
  await measure('segmented tap', await tap(p.locator('.docs__page .sg-segmented').first().locator('.sg-segmented__item').nth(3)));
  await expect('segmented tap', on(p.locator('.docs__page .sg-segmented').first().locator('.sg-segmented__item').nth(3), 'aria-checked'));
});
await onPage('motion', async (go) => {
  await go('#/motion', 900);
  {
    const sl = p.locator('.grid--3 > *').nth(2).locator('.sg-slider'), b = await sl.boundingBox();
    await measure('slider drag, playful gel (JS spring)', async () => {
      await p.mouse.move(b.x + 8, b.y + b.height / 2); await p.mouse.down();
      for (let k = 1; k <= 20; k++) await p.mouse.move(b.x + 8 + (b.width - 16) * (k % 10) / 10, b.y + b.height / 2);
      await p.mouse.up();
    }, 900);
    await measure('segmented tap, playful squash', await tap(p.locator('.grid--3 > *').nth(2).locator('.sg-segmented__item').nth(2)));
    await expect('segmented tap, playful squash', on(p.locator('.grid--3 > *').nth(2).locator('.sg-segmented__item').nth(2), 'aria-checked'));
  }
});
await onPage('material', async (go) => {
  await go('#/material', 800);
  await measure('pointer light over 5 glass cards', async () => { for (let i = 0; i < 30; i++) await p.mouse.move(350 + i * 25, 380 + (i % 5) * 20); }, 900);
});
await onPage('showcase', async (go) => {
  await go('#/showcase', 800);
  await measure('showcase scroll under glass bars', async () => { await p.mouse.move(780, 600); for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, 60); } }, 900);
});
await onPage('display', async (go) => {
  await go('#/display', 900);
  {
    const sc = p.locator('[data-scroll=largetitle]'), r = await sc.boundingBox();
    /* informational (#253): during this compositor scroll the rAF interval reads Chromium's main-frame scheduling more
       than the page's work. In a probe of 10 rounds per condition, nearly every round had one or two 33 ms gaps at the
       hand-over whatever was switched off (the app bar's blur transition, its buttons' glass, the list's blur), and with
       the bar removed the gaps grew */
    await measure('large title hand-over while scrolling (informational, #253)', async () => { await p.mouse.move(r.x + r.width / 2, r.y + 300); for (let i = 0; i < 10; i++) await p.mouse.wheel(0, 15); }, 700);
    await sc.evaluate((e) => { e.scrollTop = 0; });
    await p.getByRole('button', { name: '다시 불러오기' }).click(); await p.waitForTimeout(100);
    await measure('skeleton light sweep (11 placeholders)', async () => {}, 900);
    /* the reload above ends after 1.8 s and replaces the placeholders above the thumbnail: wait for it (its button is
       disabled while it loads), so the layout does not move under the press or into the viewer's sample */
    await p.waitForFunction(() => [...document.querySelectorAll('[data-demo=skeleton] button')].some((b) => !b.disabled), null, { timeout: 5000 });
    const th = p.locator('[data-demo=media] button').nth(1); await th.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
    /* the viewer's first open likewise; closed and opened again, judged without exception */
    await measure('media viewer opens out of its thumbnail (first on the page)', await tap(th), 800, p, cdp, { first: true });
    await expect('media viewer opens (first)', shown(p.locator('.sg-media')));
    await p.keyboard.press('Escape'); await p.waitForFunction(() => !document.querySelector('.sg-media'), null, { timeout: 5000 }); await p.waitForTimeout(300);
    await measure('media viewer opens out of its thumbnail', await tap(th), 800);
    await expect('media viewer opens', shown(p.locator('.sg-media')));
    await p.waitForTimeout(300);
    await measure('media viewer: page to the next photo', () => p.keyboard.press('ArrowRight'), 800);
    await measure('media viewer: swipe with the finger (mouse)', async () => { await p.mouse.move(900, 450); await p.mouse.down(); for (let i = 1; i <= 10; i++) await p.mouse.move(900 - i * 40, 452); await p.mouse.up(); }, 900);
    await measure('media viewer: double-click zoom', () => p.mouse.dblclick(700, 420), 700);
    await measure('media viewer: pan while zoomed', async () => { await p.mouse.move(700, 420); await p.mouse.down(); for (let i = 1; i <= 12; i++) await p.mouse.move(700 + i * 15, 420 + i * 5); await p.mouse.up(); }, 900);
    await p.keyboard.press('0'); await p.waitForTimeout(500);
    await measure('media viewer: swipe down to close (back into the thumbnail)', async () => { await p.mouse.move(640, 300); await p.mouse.down(); for (let i = 1; i <= 10; i++) await p.mouse.move(640, 300 + i * 30); await p.mouse.up(); }, 900);
  }
});
await onPage('dashboard', async (go) => {
  await go('#/dashboard', 1500);
  {
    /* the overview: 4 stats, line, bars, donut, sparklines, a table — then the products table and its tab switch */
    const plot = p.locator('.sg-chart__plot').first(), pr = await plot.boundingBox();
    await measure('line chart: crosshair following the pointer', async () => { for (let i = 0; i < 30; i++) await p.mouse.move(pr.x + 40 + i * (pr.width - 80) / 30, pr.y + pr.height / 2); }, 900);
    /* the first time a page lays out this content it pays a one-off cost (text shaping, styles); measured apart */
    await measure('tabs: first switch to products (cold, first ever) — informational', await tap(p.getByRole('tab', { name: '상품' })), 1000);
    await expect('tabs: first switch to products', on(p.getByRole('tab', { name: '상품' })));
    await p.waitForTimeout(1200);
    const t = p.locator('[data-demo=dashboard] .sg-table').first(); await t.scrollIntoViewIfNeeded(); const r = await t.boundingBox();
    await measure('data table (24 rows × 8 columns, groups, pinned, sticky): scroll both ways', async () => { await p.mouse.move(r.x + r.width / 2, r.y + 200); for (let i = 0; i < 10; i++) { await p.mouse.wheel(i % 2 ? 60 : 0, 50); } }, 800);
    await p.getByRole('tab', { name: '개요' }).click(); await p.waitForTimeout(1200);
    await measure('tabs: switch to products (warm)', await tap(p.getByRole('tab', { name: '상품' })), 1000);
    await expect('tabs: switch to products', on(p.getByRole('tab', { name: '상품' })));
    await measure('tabs: back to the overview (4 stats, 3 charts, sparklines, a table mount)', await tap(p.getByRole('tab', { name: '개요' })), 1000);
    await expect('tabs: back to the overview', on(p.getByRole('tab', { name: '개요' })));
  }
});
await onPage('table', async (go) => {
  await go('#/table', 1200);
  {
    const v = p.locator('[data-demo=table-virtual] .sg-table'); await v.scrollIntoViewIfNeeded(); const vr = await v.boundingBox();
    await measure('virtual table, 5,000 rows: fast wheel scrolling', async () => { await p.mouse.move(vr.x + vr.width / 2, vr.y + 200); for (let i = 0; i < 16; i++) await p.mouse.wheel(0, 400); }, 900);
  }
});
/* a log of 100,000 lines with 50 more every frame, the oldest dropped as many (a head trim every frame), the lines 11 to
   about 400 characters: following, paused in the middle, wrapped, with a search open, and with a search that matches
   every line (a few times each); then a log whose lines are all as wide, so its widest line is dropped with every batch
   (#25). The page copies the array once a batch (the cost of an app's) */
const logCases = (q, cases) => onPage(`log${q}`, async (go) => {
  await go(`${q}#/type`, 1200);
  const demo = p.locator('[data-demo=log]'), sc = demo.locator('.sg-logview__scroll');
  await demo.scrollIntoViewIfNeeded();
  const btn = (name) => demo.getByRole('button', { name, exact: true });
  await btn('10만 줄').click(); await p.waitForTimeout(500);
  const stream = (what) => measure(`log, 100,000 lines and 50 more a frame: ${what}`, async () => { await btn('시작').click(); }, 900);
  const stop = async () => { await btn('중지').click(); await p.waitForTimeout(300); };
  /* a move of the reader's (a wheel, then the position) */
  const middle = () => sc.evaluate((el) => { el.dispatchEvent(new WheelEvent('wheel', { deltaY: -1 })); el.scrollTop = (el.scrollHeight - el.clientHeight) / 2; });
  await cases({ demo, sc, btn, stream, stop, middle });
});
await logCases('', async ({ demo, sc, btn, stream, stop, middle }) => {
  await stream('following'); await stop();
  await expect('log: following kept the end', async () => sc.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop <= 1));
  await middle(); await p.waitForTimeout(300);
  await stream('paused in the middle'); await stop();
  await btn('줄바꿈').click(); await p.waitForTimeout(500);
  await stream('wrapped, paused'); await stop();
  await sc.focus(); await p.keyboard.press('End'); await p.waitForTimeout(300);
  await stream('wrapped, following'); await stop();
  await btn('줄바꿈').click(); await p.waitForTimeout(300);
  await btn('로그 검색').click(); await p.keyboard.type('budget'); await p.waitForTimeout(800);
  await stream('a search open (about 2,000 matches)'); await stop();
  await expect('log: the search open', shown(demo.locator('mark[data-active]')));
  await demo.getByRole('searchbox').fill(':'); await p.waitForTimeout(1500);
  await stream('a search matching every line (about 300,000 matches)'); await stop();
  await expect('log: every line matched', async () => (await demo.locator('.sg-logview__line').count()) === (await demo.locator('.sg-logview__line:has(mark)').count()));
});
await logCases('?log=even', async ({ sc, stream, stop, middle }) => {
  await stream('every line as wide, following'); await stop();
  await expect('log (as wide): following kept the end', async () => sc.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop <= 1));
  await middle(); await p.waitForTimeout(300);
  await stream('every line as wide, paused'); await stop();
});
/* a case first measured in a later round may run out of rounds undecided: that is no pass */
const failed = [...tally].filter(([, r]) => verdict(r) !== true).map(([n]) => n);
const again = [...tally].filter(([, r]) => !r[0] && verdict(r)).map(([n, r]) => `${n} (${r.filter((x) => !x).length} of ${r.length} over)`);
if (again.length) console.log(`\nover once, within when measured again: ${again.join('; ')}`);
for (const n of failed) console.log(`FAIL ${n}: over ${tally.get(n).filter((x) => !x).length} times of ${tally.get(n).length}`);
for (const n of missed) console.log(`FAIL ${n}: a press did not take effect`);
const failures = failed.length + missed.length;
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
await b.close();
process.exitCode = failures ? 1 : 0;
