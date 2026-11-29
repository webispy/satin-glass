// KeyValueList (#9) on the docs "Lists and display" page ("키-값 목록"): the labels share one column and every value
// starts at the same x; rows are 44 px (regular) and 36 px (compact) for one line; the label column stays within
// 40%; a copy button copies its row's exact text and says so (or, refused, offers the text selected in a field); a
// cut value opens in place and closes again; below 320 px of list width each label sits above its value, at 320 px
// beside it again, both ways; at 390 px nothing runs out of the card; the copy glyph is in the secondary label colour
// and rows have hairlines in the four themes.
// usage: node tests/e2e/keyvalue.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: data, css
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

const open = async (q = '', width = 1280) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, ...(engine === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}) });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${pw.ORIGIN}/?rm=1&${q}#/lists`);
  const place = p.locator('[data-demo="key-value"] dl'), req = p.locator('[data-demo="key-value-inspector"] dl');
  await req.waitFor();
  await p.evaluate(() => document.fonts.ready);
  await req.scrollIntoViewIfNeeded();
  return { p, ctx, place, req, errs };
};
/* per list: each row's height, the x where its value starts, and the label column's width against the list's */
const geometry = (dl) => dl.evaluate((d) => {
  const rows = [...d.querySelectorAll(':scope > .sg-kv__row')], box = d.getBoundingClientRect();
  const r = (e) => e.getBoundingClientRect();
  return {
    heights: rows.map((row) => Math.round(r(row).height * 10) / 10),
    lines: rows.map((row) => Math.round(r(row.querySelector('.sg-kv__value')).height / parseFloat(getComputedStyle(d).lineHeight))),
    starts: [...new Set(rows.map((row) => Math.round(r(row.querySelector('dd')).left)))],
    labelShare: Math.max(...rows.map((row) => r(row.querySelector('dt')).width)) / (box.width - 32),
    stacked: rows.every((row) => r(row.querySelector('dd')).top >= r(row.querySelector('dt')).bottom - 0.5),
    beside: rows.every((row) => Math.abs(r(row.querySelector('dd')).top - r(row.querySelector('dt')).top) < 0.5),
  };
});

{
  const { p, ctx, place, req, errs } = await open('lang=ko');
  for (const [name, dl, h] of [['regular', place, 44], ['compact', req, 36]]) {
    const g = await geometry(dl);
    ok(`${name}: every value starts at the same x`, g.starts.length === 1, JSON.stringify(g.starts));
    ok(`${name}: the label column within 40%`, g.labelShare <= 0.4 + 0.005, g.labelShare.toFixed(3));
    ok(`${name}: label beside value`, g.beside);
  }
  /* exact heights of named one-line rows, with and without a copy button */
  const heightOf = (dl, label) => dl.evaluate((d, label) => [...d.querySelectorAll('dt')].find((t) => t.textContent === label).parentElement.getBoundingClientRect().height, label);
  const hs = { 주소: await heightOf(place, '주소'), 전화: await heightOf(place, '전화'), '요청 ID': await heightOf(req, '요청 ID'), 리전: await heightOf(req, '리전'), 오류: await heightOf(req, '오류') };
  ok('one-line rows: 44 px regular, 36 px compact, with or without a copy button', hs.주소 === 44 && hs.전화 === 44 && (await place.getByRole('button', { name: '주소 복사' }).count()) === 1 && (await place.getByRole('button', { name: '영업 시간 복사' }).count()) === 0 && hs['요청 ID'] === 36 && hs.리전 === 36 && hs.오류 === 36, JSON.stringify(hs));
  /* 'auto': the label column is as wide as the longest label's text */
  const auto = await place.evaluate((d) => {
    const range = document.createRange(), widths = [...d.querySelectorAll('dt')].map((t) => { range.selectNodeContents(t); return range.getBoundingClientRect().width; });
    return [d.querySelector('dt').getBoundingClientRect().width, Math.max(...widths)];
  });
  ok("labelWidth 'auto': the column is the longest label's width", Math.abs(auto[0] - auto[1]) <= 1, auto.map((x) => x.toFixed(1)).join(' vs '));

  /* copying: the request ID's exact text; Chromium reads the clipboard back, the others are judged by what is shown */
  /* by keyboard: WebKit does not focus a button that is clicked */
  const btn = p.getByRole('button', { name: '요청 ID 복사' });
  await btn.focus(); await p.keyboard.press('Enter');
  await p.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some((s) => s.textContent));
  const said = await p.evaluate(() => [...document.querySelectorAll('[role=status]')].map((s) => s.textContent).filter(Boolean).join('|'));
  const done = await btn.evaluate((x) => x.querySelector('.sg-copy-glyph').hasAttribute('data-done'));
  const field = p.getByRole('textbox', { name: '복사할 요청 ID' });
  if (engine === 'chromium') {
    const got = await p.evaluate(() => navigator.clipboard.readText());
    ok('copy: the exact text, a check, and said', got === 'req_4f9c2a7e1b83d605' && done && said === '복사했습니다', `${got} · ${done} · ${said}`);
  } else if (said === '복사했습니다') {
    ok('copy: a check, and said', done);
  } else {
    const f = await field.evaluate((x) => [x.value, document.activeElement === x, x.selectionEnd - x.selectionStart]);
    ok('copy refused: said, the text selected in a field', said.startsWith('복사하지 못했습니다') && f[0] === 'req_4f9c2a7e1b83d605' && f[1] && f[2] === f[0].length, JSON.stringify([said, ...f]));
    await p.keyboard.press('Escape');
  }
  ok('copy: the button keeps its name and focus', (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === '요청 ID 복사');
  /* refused: make the clipboard refuse, in every engine */
  await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('denied')) } }); });
  await p.getByRole('button', { name: '리전 복사' }).click();
  const refused = p.getByRole('textbox', { name: '복사할 리전' });
  await refused.waitFor();
  const rf = await refused.evaluate((x) => [x.value, document.activeElement === x, x.selectionEnd - x.selectionStart, x.getBoundingClientRect().right <= x.closest('dl').getBoundingClientRect().right]);
  ok('refused: the exact text, focused and selected, inside the list', rf[0] === 'ap-northeast-2' && rf[1] && rf[2] === 14 && rf[3], JSON.stringify(rf));
  await p.keyboard.press('Escape');
  ok('refused: Escape closes the field, focus back on the button', (await refused.count()) === 0 && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === '리전 복사');

  /* a cut value opens in place and closes again */
  const more = req.locator('.sg-kv__more');
  const before = await more.evaluate((x) => x.getBoundingClientRect().height);
  await more.click();
  const opened = await more.evaluate((x) => [x.getAttribute('aria-expanded'), x.getBoundingClientRect().height]);
  await more.click();
  const closed = await more.evaluate((x) => [x.getAttribute('aria-expanded'), x.getBoundingClientRect().height]);
  ok('a cut value opens in place, and closes', opened[0] === 'true' && opened[1] > before && closed[0] === 'false' && closed[1] === before, `${before} → ${opened} → ${closed}`);

  /* 320 px of list width is the threshold, both ways */
  const at = async (w) => { await req.evaluate((d, w) => { d.style.width = `${w}px`; }, w); await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); return geometry(req); };
  const seq = [];
  for (const w of [320, 319, 320, 400, 319]) { const g = await at(w); seq.push(`${w}:${g.stacked ? 'stacked' : g.beside ? 'beside' : '?'}`); }
  ok('stacked below 320 px of list width, beside from 320, both ways', seq.join(' ') === '320:beside 319:stacked 320:beside 400:beside 319:stacked', seq.join(' '));
  await req.evaluate((d) => { d.style.width = ''; });
  ok('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* the copy glyph cross-fades with motion (frames part way between), and swaps at once with reduced motion; Chromium,
   where the clipboard can be granted */
if (engine === 'chromium') for (const rm of ['0', '1']) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  await p.goto(`${pw.ORIGIN}/?rm=${rm}&lang=ko#/lists`);
  const btn = p.getByRole('button', { name: '요청 ID 복사' });
  await btn.waitFor();
  await btn.scrollIntoViewIfNeeded();
  /* opacity of the copy mark and the check, sampled each frame from the press for 400 ms */
  const frames = await btn.evaluate((x) => new Promise((done) => {
    const [mark, check] = ['.sg-copy-glyph__copy', '.sg-copy-glyph__check'].map((s) => x.querySelector(s)), out = [], t0 = performance.now();
    x.click();
    const tick = () => { out.push([+getComputedStyle(mark).opacity, +getComputedStyle(check).opacity]); if (performance.now() - t0 < 400) requestAnimationFrame(tick); else done(out); };
    requestAnimationFrame(tick);
  }));
  const between = frames.filter(([, c]) => c > 0.05 && c < 0.95).length, last = frames.at(-1);
  ok(rm === '1' ? 'reduced motion: the check swaps at once' : 'the check cross-fades in', last[0] === 0 && last[1] === 1 && (rm === '1' ? between === 0 : between >= 2), `${between} frames between · last ${last}`);
  await ctx.close();
}

if (engine === 'chromium') {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, forcedColors: 'active' });
  const p = await ctx.newPage();
  await p.goto(`${pw.ORIGIN}/?rm=1&lang=ko#/lists`);
  const dl = p.locator('[data-demo="key-value-inspector"] dl');
  await dl.waitFor();
  const fc = await dl.evaluate((d) => [getComputedStyle(d).outlineWidth, getComputedStyle(d.querySelectorAll('.sg-kv__row')[1], '::before').backgroundColor, getComputedStyle(d).color, getComputedStyle(document.body).backgroundColor]);
  ok('forced colours: the list outlined, hairlines in the text colour', fc[0] === '1px' && fc[1] === fc[2] && fc[1] !== fc[3], JSON.stringify(fc));
  await ctx.close();
}

{
  const { p, ctx, place, req, errs } = await open('lang=ko', 390);
  const fit = await Promise.all([place, req].map((dl) => dl.evaluate((d) => {
    const card = d.closest('.demo').getBoundingClientRect(), r = d.getBoundingClientRect();
    return r.left >= card.left - 0.5 && r.right <= card.right + 0.5 && d.scrollWidth <= d.clientWidth + 0.5
      && [...d.querySelectorAll('dd, dt, button')].every((e) => e.getBoundingClientRect().right <= r.right + 0.5);
  })));
  ok('390 px: both lists and everything in them inside the card', fit.every(Boolean), JSON.stringify(fit));
  ok('390 px: no horizontal page scroll', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
  ok('390 px: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
  const { ctx, req, errs } = await open(`lang=en&${q}`);
  const c = await req.evaluate((d) => {
    const btn = d.querySelector('.sg-kv__copy'), probe = document.createElement('span');
    probe.style.color = 'var(--sg-label-secondary)'; d.append(probe);
    const want = getComputedStyle(probe).color; probe.remove();
    const line = getComputedStyle(d.querySelectorAll('.sg-kv__row')[1], '::before');
    return [getComputedStyle(btn).color, want, line.content !== 'none' && line.height === '1px'];
  });
  ok(`${q}: the copy glyph in the secondary label colour, hairlines between rows`, c[0] === c[1] && c[2], JSON.stringify(c));
  ok(`${q}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await b.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
