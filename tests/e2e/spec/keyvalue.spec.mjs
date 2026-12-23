// KeyValueList (#9) on the docs "Lists and display" page ("키-값 목록"): the labels share one column and every value
// starts at the same x; rows are 44 px (regular) and 36 px (compact) for one line; the label column stays within
// 40%; a copy button copies its row's exact text and says so (or, refused, offers the text selected in a field); a
// cut value opens in place and closes again; below 320 px of list width each label sits above its value, at 320 px
// beside it again, both ways; at 390 px nothing runs out of the card; the copy glyph is in the secondary label colour
// and rows have hairlines in the four themes. The inset (#195): rows sit 16 px inside a list by default; the demo's
// 0px on its plain list wins over 8px set on the card, the labels then starting at the card heading's x, and without
// it the card's 8px reaches the list; in both directions the hairlines run from the text's start to the list's end edge; at 0px the
// list stacks below 288 px of its width (the threshold reads the content box).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/keyvalue.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/keyvalue -g 'the inset, rtl' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   themes' tests leave Q's theme out)
// covers: data, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each direction, motion setting and theme it went through); the checks are the suite's
// own lines, with the same names. Each test names its language, as the suite did, whatever E2E_LANG says. The suite
// had no fixed waits: it reads after two frames or waits for what it reads. The page errors of every test are checked
// together at the end of the run (line-reporter.mjs).
import { test, check, withQ, engine, pw } from '../fixtures.mjs';
import { words } from '../words.mjs';

const THEME = ['mode', 'hc'];
/* the copy button's and field's names and what they say are KeyValueList's own words, around the demo's labels; the
   tests that read them open the page in Korean */
const W = words('ko-KR').copy;

const open = async (newPage, q = '', width = 1280, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...(engine === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}) });
  await p.goto(`${pw.GALLERY}/${withQ(`rm=1&${q}`, drop)}#/lists`);
  const place = p.locator('[data-demo="key-value"] dl'), req = p.locator('[data-demo="key-value-inspector"] dl');
  await req.waitFor();
  await p.evaluate(() => document.fonts.ready);
  await req.scrollIntoViewIfNeeded();
  return { p, place, req };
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

test('regular and compact: one column, row heights, copy, a cut value, the stacking threshold', async ({ newPage }) => {
  const { p, place, req } = await open(newPage, 'lang=ko');
  for (const [name, dl, h] of [['regular', place, 44], ['compact', req, 36]]) {
    const g = await geometry(dl);
    check(`${name}: every value starts at the same x`, g.starts.length === 1, JSON.stringify(g.starts));
    check(`${name}: the label column within 40%`, g.labelShare <= 0.4 + 0.005, g.labelShare.toFixed(3));
    check(`${name}: label beside value`, g.beside);
  }
  /* exact heights of one-line rows, by their hooks, with and without a copy button */
  const heightOf = (dl, id) => dl.locator(`:scope > .sg-kv__row[data-case="${id}"]`).evaluate((row) => row.getBoundingClientRect().height);
  const hs = { address: await heightOf(place, 'address'), phone: await heightOf(place, 'phone'), requestId: await heightOf(req, 'request-id'), region: await heightOf(req, 'region'), error: await heightOf(req, 'error') };
  check('one-line rows: 44 px regular, 36 px compact, with or without a copy button', hs.address === 44 && hs.phone === 44 && (await place.getByRole('button', { name: W.action('주소') }).count()) === 1 && (await place.getByRole('button', { name: W.action('영업 시간') }).count()) === 0 && hs.requestId === 36 && hs.region === 36 && hs.error === 36, JSON.stringify(hs));
  const all = await req.evaluate((d) => [...d.querySelectorAll(':scope > .sg-kv__row')].map((r) => [r.getBoundingClientRect().height, !!r.querySelector('.sg-tag')]));
  check('a row whose value is a tag is as high as the others (#609)', all.some(([, tag]) => tag) && all.every(([h]) => h === 36), JSON.stringify(all));
  /* 'auto': the label column is as wide as the longest label's text */
  const auto = await place.evaluate((d) => {
    const range = document.createRange(), widths = [...d.querySelectorAll('dt')].map((t) => { range.selectNodeContents(t); return range.getBoundingClientRect().width; });
    return [d.querySelector('dt').getBoundingClientRect().width, Math.max(...widths)];
  });
  check("labelWidth 'auto': the column is the longest label's width", Math.abs(auto[0] - auto[1]) <= 1, auto.map((x) => x.toFixed(1)).join(' vs '));

  /* copying: the request ID's exact text; Chromium reads the clipboard back, the others are judged by what is shown */
  /* by keyboard: WebKit does not focus a button that is clicked */
  const btn = req.getByRole('button', { name: W.action('요청 ID') });
  /* what the page's live regions said before the press: the wait is for a new announcement, not one already there */
  const saidBefore = await p.evaluate(() => [...document.querySelectorAll('[role=status]')].map((s) => s.textContent).filter(Boolean).join('|'));
  await btn.focus(); await p.keyboard.press('Enter');
  await p.waitForFunction((was) => { const now = [...document.querySelectorAll('[role=status]')].map((s) => s.textContent).filter(Boolean).join('|'); return now !== '' && now !== was; }, saidBefore);
  const said = await p.evaluate(() => [...document.querySelectorAll('[role=status]')].map((s) => s.textContent).filter(Boolean).join('|'));
  const done = await btn.evaluate((x) => x.querySelector('.sg-copy-glyph').hasAttribute('data-done'));
  const field = p.getByRole('textbox', { name: W.field('요청 ID') });
  if (engine === 'chromium') {
    const got = await p.evaluate(() => navigator.clipboard.readText());
    check('copy: the exact text, a check, and said', got === 'req_4f9c2a7e1b83d605' && done && said === W.done, `${got} · ${done} · ${said}`);
  } else if (said === W.done) {
    check('copy: a check, and said', done);
  } else {
    const f = await field.evaluate((x) => [x.value, document.activeElement === x, x.selectionEnd - x.selectionStart]);
    check('copy refused: said, the text selected in a field', said.startsWith('복사하지 못했습니다') && f[0] === 'req_4f9c2a7e1b83d605' && f[1] && f[2] === f[0].length, JSON.stringify([said, ...f]));
    await p.keyboard.press('Escape');
  }
  check('copy: the button keeps its name and focus', (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === W.action('요청 ID'));
  /* refused: make the clipboard refuse, in every engine */
  await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('denied')) } }); });
  await req.getByRole('button', { name: W.action('리전') }).click();
  const refused = p.getByRole('textbox', { name: W.field('리전') });
  await refused.waitFor();
  /* the field takes the focus and selects its text in an effect after it is drawn: read once it has (or 3 s) */
  await p.waitForFunction(() => { const a = document.activeElement; return a?.tagName === 'INPUT' && a.selectionEnd > a.selectionStart; }, null, { timeout: 3000 }).catch(() => {});
  const rf = await refused.evaluate((x) => [x.value, document.activeElement === x, x.selectionEnd - x.selectionStart, x.getBoundingClientRect().right <= x.closest('dl').getBoundingClientRect().right]);
  check('refused: the exact text, focused and selected, inside the list', rf[0] === 'ap-northeast-2' && rf[1] && rf[2] === 14 && rf[3], JSON.stringify(rf));
  await p.keyboard.press('Escape');
  check('refused: Escape closes the field, focus back on the button', (await refused.count()) === 0 && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === W.action('리전'));

  /* a cut value opens in place and closes again */
  const more = req.locator('.sg-kv__more');
  const before = await more.evaluate((x) => x.getBoundingClientRect().height);
  await more.click();
  const opened = await more.evaluate((x) => [x.getAttribute('aria-expanded'), x.getBoundingClientRect().height]);
  await more.click();
  const closed = await more.evaluate((x) => [x.getAttribute('aria-expanded'), x.getBoundingClientRect().height]);
  check('a cut value opens in place, and closes', opened[0] === 'true' && opened[1] > before && closed[0] === 'false' && closed[1] === before, `${before} → ${opened} → ${closed}`);

  /* 320 px of list width is the threshold, both ways */
  const at = async (w) => { await req.evaluate((d, w) => { d.style.width = `${w}px`; }, w); await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); return geometry(req); };
  const seq = [];
  for (const w of [320, 319, 320, 400, 319]) { const g = await at(w); seq.push(`${w}:${g.stacked ? 'stacked' : g.beside ? 'beside' : '?'}`); }
  check('stacked below 320 px of list width, beside from 320, both ways', seq.join(' ') === '320:beside 319:stacked 320:beside 400:beside 319:stacked', seq.join(' '));
  await req.evaluate((d) => { d.style.width = ''; });
});

/* the inset (#195): 16 px by default; set on the list it wins over the card's (the demo's own 0px, measured as authored
   under 8px on the card, so a demo without it fails: the labels start at the card heading's x), and with the list's
   taken away the card's 8px reaches it. The hairline's two ends are read from its physical insets, so one that grew on
   the wrong side would show in right to left */
for (const dir of ['ltr', 'rtl']) test(`the inset, ${dir}`, async ({ newPage }) => {
  const { p, place } = await open(newPage, 'lang=ko');
  if (dir === 'rtl') await p.evaluate(() => { document.documentElement.dir = 'rtl'; });
  const plain = p.locator('[data-demo="key-value-plain"] dl');
  await plain.scrollIntoViewIfNeeded();
  const measure = () => plain.evaluate((d, rtl) => {
    const r = (e) => e.getBoundingClientRect(), start = (e) => (rtl ? -r(e).right : r(e).left), end = (e) => (rtl ? -r(e).left : r(e).right);
    const round = (x) => Math.round(x * 10) / 10;
    const head = d.parentElement.querySelector('.sg-text'), row = d.querySelectorAll('.sg-kv__row')[1], line = getComputedStyle(row, '::before');
    /* the hairline's logical start and end, from the row's box and its inset on each physical side */
    const lineStart = start(row) + parseFloat(line[rtl ? 'right' : 'left']), lineEnd = end(row) - parseFloat(line[rtl ? 'left' : 'right']);
    return {
      dtFromList: round(start(d.querySelector('dt')) - start(d)),
      listFromHead: round(start(d) - start(head)),
      lineFromText: round(lineStart - start(d.querySelector('dt'))),
      lineToListEnd: round(end(d) - lineEnd),
      lineWidth: round(parseFloat(line.width) - (lineEnd - lineStart)),
      bg: getComputedStyle(d).backgroundColor,
    };
  }, dir === 'rtl');
  const dflt = await place.evaluate((d, rtl) => {
    const r = (e) => e.getBoundingClientRect();
    return Math.round((rtl ? r(d).right - r(d.querySelector('dt')).right : r(d.querySelector('dt')).left - r(d).left) * 10) / 10;
  }, dir === 'rtl');
  check(`${dir}: the default inset is 16 px`, dflt === 16, String(dflt));
  const lineOk = (m) => Math.abs(m.lineFromText) <= 0.5 && Math.abs(m.lineToListEnd) <= 0.5 && Math.abs(m.lineWidth) <= 1;
  /* local: 8px on the card, and the demo's own 0px on the list, as authored, wins over it */
  await plain.evaluate((d) => { d.closest('.sg-card').style.setProperty('--sg-kv-inset', '8px'); });
  const local = await measure();
  check(`${dir}: the demo's 0px on the list over 8px on the card: labels start at the card heading's x, no surface`, local.dtFromList === 0 && local.listFromHead === 0 && local.bg === 'rgba(0, 0, 0, 0)', JSON.stringify(local));
  check(`${dir}: 0px: the hairlines run from the text's start to the list's end edge`, lineOk(local), JSON.stringify(local));
  /* inherited: the list's own value taken away, the card's 8px reaches it */
  await plain.evaluate((d) => { d.style.removeProperty('--sg-kv-inset'); });
  const inherited = await measure();
  check(`${dir}: 8px on the card reaches the plain list: labels 8 px in`, inherited.dtFromList === 8 && inherited.listFromHead === 0, JSON.stringify(inherited));
  check(`${dir}: 8px inherited: the hairlines run from the text's start to the list's end edge`, lineOk(inherited), JSON.stringify(inherited));
  if (dir === 'ltr') {
    await plain.evaluate((d) => { d.style.setProperty('--sg-kv-inset', '0px'); });
    /* inset 0: the label stacks below 288 px of the list's width, both ways */
    const seq = [];
    for (const w of [288, 287, 288, 287]) {
      await plain.evaluate((d, w) => { d.style.width = `${w}px`; }, w);
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const g = await geometry(plain);
      seq.push(`${w}:${g.stacked ? 'stacked' : g.beside ? 'beside' : '?'}`);
    }
    check('inset 0px: stacked below 288 px of list width, beside from 288, both ways', seq.join(' ') === '288:beside 287:stacked 288:beside 287:stacked', seq.join(' '));
  }
});

/* the copy glyph cross-fades with motion (frames part way between), and swaps at once with reduced motion; Chromium,
   where the clipboard can be granted */
if (engine === 'chromium') for (const rm of ['0', '1']) test(`the copy glyph, rm=${rm}`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  await p.goto(`${pw.GALLERY}/${withQ(`rm=${rm}&lang=ko`)}#/lists`);
  const btn = p.locator('[data-demo="key-value-inspector"]').getByRole('button', { name: W.action('요청 ID') });
  await btn.waitFor();
  await btn.scrollIntoViewIfNeeded();
  /* opacity of the copy mark and the check, read before the press and then each frame until the check has been fully
     in for 400 ms (the clipboard write it waits for is asynchronous), 3 s at most */
  const { first, frames } = await btn.evaluate((x) => new Promise((done) => {
    const [mark, check] = ['.sg-copy-glyph__copy', '.sg-copy-glyph__check'].map((s) => x.querySelector(s)), out = [];
    const read = () => [+getComputedStyle(mark).opacity, +getComputedStyle(check).opacity];
    const first = read(), t0 = performance.now();
    let inAt = null;
    x.click();
    const tick = () => {
      const v = read(), now = performance.now(); out.push(v);
      if (v[1] === 1 && inAt === null) inAt = now;
      if ((inAt !== null && now - inAt >= 400) || now - t0 > 3000) done({ first, frames: out }); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  const between = frames.filter(([, c]) => c > 0.05 && c < 0.95).length, last = frames.at(-1);
  check(rm === '1' ? 'reduced motion: the check swaps at once' : 'the check cross-fades in', first[0] === 1 && first[1] === 0 && last[0] === 0 && last[1] === 1 && (rm === '1' ? between === 0 : between >= 2), `before ${first} · ${between} frames between · last ${last}`);
});

if (engine === 'chromium') test('forced colours', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 }, forcedColors: 'active' });
  await p.goto(`${pw.GALLERY}/${withQ('rm=1&lang=ko')}#/lists`);
  const dl = p.locator('[data-demo="key-value-inspector"] dl');
  await dl.waitFor();
  const fc = await dl.evaluate((d) => [getComputedStyle(d).outlineWidth, getComputedStyle(d.querySelectorAll('.sg-kv__row')[1], '::before').backgroundColor, getComputedStyle(d).color, getComputedStyle(document.body).backgroundColor]);
  check('forced colours: the list outlined, hairlines in the text colour', fc[0] === '1px' && fc[1] === fc[2] && fc[1] !== fc[3], JSON.stringify(fc));
});

test('390 px', async ({ newPage }) => {
  const { p, place, req } = await open(newPage, 'lang=ko', 390);
  const fit = await Promise.all([place, req, p.locator('[data-demo="key-value-plain"] dl')].map((dl) => dl.evaluate((d) => {
    const card = d.closest('.demo').getBoundingClientRect(), r = d.getBoundingClientRect();
    return r.left >= card.left - 0.5 && r.right <= card.right + 0.5 && d.scrollWidth <= d.clientWidth + 0.5
      && [...d.querySelectorAll('dd, dt, button')].every((e) => e.getBoundingClientRect().right <= r.right + 0.5);
  })));
  check('390 px: the three lists and everything in them inside the card', fit.every(Boolean), JSON.stringify(fit));
  check('390 px: no horizontal page scroll', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
});

for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) test(`the theme ${q}`, async ({ newPage }) => {
  const { req } = await open(newPage, `lang=en&${q}`, 1280, THEME);
  /* the theme asked for is the one drawn (the page's root), so the four tests are not one theme read four times */
  const theme = await req.evaluate((d) => d.closest('.sg-root')?.dataset.sgTheme);
  const want = `${new URLSearchParams(q).get('mode')}${q.includes('hc=1') ? '-hc' : ''}`;
  const c = await req.evaluate((d) => {
    const btn = d.querySelector('.sg-kv__copy'), probe = document.createElement('span');
    probe.style.color = 'var(--sg-label-secondary)'; d.append(probe);
    const want = getComputedStyle(probe).color; probe.remove();
    const line = getComputedStyle(d.querySelectorAll('.sg-kv__row')[1], '::before');
    return [getComputedStyle(btn).color, want, line.content !== 'none' && line.height === '1px'];
  });
  check(`${q}: the copy glyph in the secondary label colour, hairlines between rows`, theme === want && c[0] === c[1] && c[2], JSON.stringify({ theme, c }));
});
