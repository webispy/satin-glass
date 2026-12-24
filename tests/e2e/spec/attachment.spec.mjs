// AttachmentCard (#17) on the docs "Lists and display" page ("첨부 파일 카드"): one-line-name cards are 52 px high and
// at most 280 px wide, the tile 36 px, 8 px in from the edges with corners of 16 − 8; the name keeps its extension in
// sight and never runs under the buttons, for a long Korean name and a right-to-left one too, at 390 px and in a
// 280 px slot; the upload's fill grows from the inline start (the right, in a right-to-left card) and an upload of
// unknown size travels that way; Retry by keyboard hands the focus to Cancel, the upload runs to the end and is said
// once, then the focus is on Remove; recorded every frame meanwhile, the bar keeps its speed when the next amount
// arrives (a JS spring, not a CSS transition starting again from rest), fills to the end before it fades once the
// upload is done, and nothing moves as it goes; the picture opens the app's viewer; focus rings are inside the card; hover fills
// only an actionable card; in a slot too narrow for the name beside the buttons (or with larger small controls), the
// buttons go to a row of their own; the edges in the four themes, a high-contrast fill that stands apart from its
// track, and forced colours. A queued file (#194) shows "보낼 때 업로드" and its size, Remove alone and no bar; on the
// "Conversation" page, queued cards in a composer (the limit beside Attach, the app's fact at the tray's end) upload when sent, each said
// once when done, and leave with the message.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/attachment.spec.mjs; or by hand against a served docs build,
// one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/attachment -g 'two quick'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   tests that read painted colours (the cards' look and hover, the themes, forced colours) leave Q's theme and
//   transparency out)
// covers: data, foundation, css
// components: MediaViewer   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each theme, language and motion setting it went through, and the forced colours block,
// Chromium only, a test that skips in the other engines); the checks are the suite's own lines, with the same names,
// the Tab steps (not in WebKit) and the bar's speed (Chromium) still read only where the suite read them. Each test
// names its language, as the suite did, whatever E2E_LANG says. The page errors of every test are checked together at
// the end of the run (line-reporter.mjs), in place of the suite's own "no page errors" lines.
// Fixed waits replaced by the condition they covered: 300 ms after the disclosure is pressed and 700 ms after the
// composer is narrowed, 600 and 300 ms after cards are added and the tray scrolled, 300 ms before a removal and
// 400 ms after each, until the page is still (pw.quiet on the demo: no slide, fade or DOM write left); 100 ms after
// content is put above the composer, until two frames have been drawn with it there. Kept, with its reason: 60 ms
// between the two quick removals, the second meant to come while the first's slide still runs (part of the gesture).
import { test, check, skip, withQ, engine, pw, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

/* a test that reads painted colours: Q's theme and transparency left out */
const PAINT = ['mode', 'hc', 'rt'];
const QUEUED = '[data-demo="composer-queued"]';
/* the cards' and the composer's built-in words, for the tests that open their page in Korean: a card's Remove button
   by the end of its name ("<file> 제거") */
const W = words('ko-KR');
const REMOVE = `button[aria-label$="${W.attachment.remove('')}"]`;
/* until the page is still in `root` (no slide, fade, DOM write or scroll for two frames; 3 s at most) */
const still = (p, root) => pw.quiet(p, { root });
const frames = (p, n = 2) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

const open = async (newPage, q = '', width = 1280, { drop = [], ...opts } = {}) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...opts });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/lists`);
  const demo = p.locator('[data-demo="attachment"]');
  await demo.locator('.sg-attachment').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await demo.scrollIntoViewIfNeeded();
  const card = (k) => demo.locator(`[data-card="${k}"]`);
  return { p, demo, card };
};

/* each card's geometry: its box, the tile's place and corners, whether the name's parts stay clear of the buttons and
   inside the card, and whether the extension is shown whole */
const geometry = (c) => {
  const r = (e) => e.getBoundingClientRect(), box = r(c);
  const tile = c.querySelector('.sg-attachment__tile'), t = r(tile);
  const shown = c.querySelector('.sg-attachment__shown'), stem = c.querySelector('.sg-attachment__stem'), ext = c.querySelector('.sg-attachment__ext');
  const btns = [...c.querySelectorAll('.sg-attachment__actions button')].map(r);
  const text = [shown, c.querySelector('.sg-attachment__meta-text')].map(r);
  const rtl = getComputedStyle(c).direction === 'rtl';
  const apart = (a, b) => a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
  const row = c.querySelector('.sg-attachment__actions');
  return {
    w: Math.round(box.width), h: Math.round(box.height),
    tile: [Math.round(t.width), Math.round(t.height), Math.round(rtl ? box.right - t.right : t.left - box.left), Math.round(t.top - box.top), parseFloat(getComputedStyle(tile).borderTopLeftRadius)],
    /* the name and the second line never under a button (beside them, or above their own row) */
    clear: text.every((x) => btns.every((y) => apart(x, y))),
    /* the buttons beside the text (true), in a row of their own under it (false), or none (null) */
    beside: row ? r(row).top < text[1].bottom : null,
    /* the name's visible width */
    nameW: Math.round(r(c.querySelector('.sg-attachment__name')).width),
    ext: ext ? ext.textContent : null,
    inside: [...text, ...btns].every((x) => x.left >= box.left - 0.5 && x.right <= box.right + 0.5 && x.top >= box.top - 0.5 && x.bottom <= box.bottom + 0.5),
    extWhole: !ext || (ext.scrollWidth <= ext.clientWidth + 0.5 && r(ext).width > 0 && r(ext).left >= r(c.querySelector('.sg-attachment__name')).left - 0.5 && r(ext).right <= r(c.querySelector('.sg-attachment__name')).right + 0.5),
    stemCut: stem.scrollWidth > stem.clientWidth + 0.5,
    /* the buttons' middle level with the card's for a one-line name (52 px) */
    level: btns.every((x) => Math.abs((x.top + x.bottom) / 2 - (box.top + 26)) <= 1),
  };
};

test('the cards: geometry, names, the fill, focus, hover, the viewer, Retry and the bar', async ({ newPage }) => {
  /* the queued card's look against a done one's, and the hover fill, are read: Q's theme left out */
  const { p, demo, card } = await open(newPage, 'rm=1&lang=ko', 1280, { drop: PAINT });
  const g = Object.fromEntries(await Promise.all(['pdf', 'photo', 'queued', 'uploading', 'error', 'bare'].map(async (k) => [k, await card(k).evaluate(geometry)])));
  const one = ['pdf', 'photo', 'queued', 'uploading', 'bare'];
  check('one-line cards: 52 px high, at most 280 px wide', one.every((k) => g[k].h === 52 && g[k].w <= 280) && g.error.h >= 52 && g.error.w <= 280, JSON.stringify(Object.fromEntries(Object.entries(g).map(([k, v]) => [k, [v.w, v.h]]))));
  check('tile: 36 px, 8 px in from the start and the top, corners 16 − 8', Object.values(g).every((v) => v.tile.join() === '36,36,8,8,8'), JSON.stringify(Object.values(g).map((v) => v.tile)));
  check('name and second line end before the buttons, all inside the card', Object.values(g).every((v) => v.clear && v.inside), JSON.stringify(Object.values(g).map((v) => [v.clear, v.inside])));
  check('buttons: level with a one-line card’s middle', one.every((k) => g[k].level) && g.error.level, JSON.stringify(Object.values(g).map((v) => v.level)));
  check('a long name: the stem cut, the extension whole', g.photo.stemCut && g.photo.extWhole && Object.values(g).every((v) => v.extWhole), JSON.stringify(g.photo));
  const tail = await card('photo').evaluate((c) => { const [s, t, x] = ['stem', 'tail', 'ext'].map((k) => c.querySelector(`.sg-attachment__${k}`)); return { text: t?.textContent, whole: !!t && t.scrollWidth <= t.clientWidth + 1, gap: t ? [t.getBoundingClientRect().left - s.getBoundingClientRect().right, x.getBoundingClientRect().left - t.getBoundingClientRect().right] : [] }; });
  check('a cut name ends in its last letters and the extension, not four dots (#609 R-248)', tail.text === '여행' && tail.whole && tail.gap.every((v) => Math.abs(v) < 0.6), JSON.stringify(tail));
  const exts = Object.values(g).map((v) => v.ext).join('|');
  check('the extensions shown: .pdf, .jpg, .pdf, .mp4, .xlsx, .pdf', exts === '.pdf|.jpg|.pdf|.mp4|.xlsx|.pdf', exts);
  check('at 280 px the buttons stand beside the text', ['pdf', 'photo', 'queued', 'uploading', 'error'].every((k) => g[k].beside === true) && g.bare.beside === null, JSON.stringify(Object.values(g).map((v) => v.beside)));
  /* the call with nothing set: no tab stop, no buttons, "PDF" below */
  const bare = await card('bare').evaluate((c) => [c.querySelectorAll('a, button, [tabindex]').length, c.querySelector('.sg-attachment__meta').textContent]);
  const named = await demo.getByRole('group', { name: 'report.pdf', exact: true }).getAttribute('data-card');
  check('nothing set: static, "PDF", a group named by the file name', bare[0] === 0 && bare[1] === 'PDF' && named === 'bare', JSON.stringify([...bare, named]));
  /* sizes in the locale (ko-KR writes no space before the unit) */
  const metas = await Promise.all(['pdf', 'photo', 'queued', 'uploading'].map((k) => card(k).locator('.sg-attachment__meta').textContent()));
  check('second lines: type and size, queued with the size, uploading with the percent', metas.join('|') === 'PDF · 482kB|이미지 · 2.4MB|보낼 때 업로드 · 1.24MB|업로드 중 42%', metas.join('|'));
  /* queued: no bar, Remove alone, nothing said, the done card's look (the separator edge, the secondary words, no icon) */
  const queued = await card('queued').evaluate((c) => {
    const done = document.querySelector('[data-card="pdf"]'), cs = (e) => getComputedStyle(e);
    return [c.dataset.status, c.querySelector('.sg-attachment__track'), [...c.querySelectorAll('.sg-attachment__actions button')].map((b) => b.getAttribute('aria-label')).join('|'),
      c.querySelector('[role=status]').textContent, cs(c).boxShadow === cs(done).boxShadow, cs(c.querySelector('.sg-attachment__meta')).color === cs(done.querySelector('.sg-attachment__meta')).color,
      c.querySelector('.sg-attachment__meta svg')];
  });
  check('queued: no bar, Remove alone, nothing said, the edge and the words as a done card’s, no icon',
    JSON.stringify(queued) === JSON.stringify(['queued', null, '평면도.pdf 제거', '', true, true, null]), JSON.stringify(queued));
  /* a long Korean name and a right-to-left one, set in place: the extension whole, clear of the buttons */
  const names = await card('error').evaluate((c, g) => {
    const stem = c.querySelector('.sg-attachment__stem'), was = stem.textContent, out = [];
    for (const s of ['2027년 상반기 지역별 마케팅 예산 및 집행 계획 최종 검토본 수정', 'تقرير الميزانية السنوية النهائي للمراجعة والموافقة']) {
      stem.textContent = s;
      out.push(new Function(`return (${g})`)()(c));
    }
    stem.textContent = was;
    return out;
  }, geometry.toString());
  check('long Korean and right-to-left names: the stem cut, the extension whole, clear of the buttons', names.every((v) => v.stemCut && v.extWhole && v.clear && v.inside && v.ext === '.xlsx'), JSON.stringify(names));
  /* the right-to-left name lays out right to left, its extension at its left */
  const arabic = await card('error').evaluate((c) => {
    const stem = c.querySelector('.sg-attachment__stem'), was = stem.textContent, ext = c.querySelector('.sg-attachment__ext');
    stem.textContent = 'تقرير الميزانية السنوية النهائي للمراجعة والموافقة';
    /* the extension in its own direction: the dot before the letters, left to right (".xlsx", not "xlsx.") */
    const t = ext.firstChild, at = (i) => { const range = document.createRange(); range.setStart(t, i); range.setEnd(t, i + 1); return range.getBoundingClientRect(); };
    /* glyph middles (WebKit's glyph boxes overlap by a pixel) */
    const mid = (i) => { const x = at(i); return (x.left + x.right) / 2; };
    const res = [getComputedStyle(c.querySelector('.sg-attachment__shown')).direction, ext.getBoundingClientRect().right <= stem.getBoundingClientRect().left + 0.5,
      getComputedStyle(ext).direction, ext.textContent, mid(0) < mid(1) && mid(1) < mid(4)];
    stem.textContent = was;
    return res;
  });
  check('a right-to-left name: its own direction, the extension at its end (the left), reading ".xlsx"', arabic[0] === 'rtl' && arabic[1] && arabic[2] === 'ltr' && arabic[3] === '.xlsx' && arabic[4], JSON.stringify(arabic));

  /* the fill grows from the start: left to right, and from the right in a right-to-left card */
  const fill = await card('uploading').evaluate((c) => new Promise((done) => {
    const r = (e) => e.getBoundingClientRect(), track = c.querySelector('.sg-attachment__track'), f = c.querySelector('.sg-attachment__fill');
    const m = () => { const t = r(track), x = r(f); const text = r(c.querySelector('.sg-attachment__text')), card = r(c), rtl = c.getAttribute('dir') === 'rtl';
      return [Math.round(x.left - t.left), Math.round(t.right - x.right), Math.round((x.width / t.width) * 100), Math.round(t.height), Math.round(card.bottom - t.bottom),
        Math.round(rtl ? text.right - t.right : t.left - text.left), Math.round(rtl ? t.left - card.left : card.right - t.right), t.top >= text.bottom - 0.5]; };
    const ltr = m();
    c.setAttribute('dir', 'rtl');
    requestAnimationFrame(() => { const rtl = m(); c.removeAttribute('dir'); done({ ltr, rtl }); });
  }));
  check('fill: 42% from the inline start (left; right to left, the right), on a 3 px track under the text, from its start to 16 px off the card\'s end',
    fill.ltr[0] === 0 && fill.ltr[2] === 42 && fill.rtl[1] === 0 && fill.rtl[2] === 42 && fill.ltr[3] === 3 && fill.ltr[4] === 4
      && [fill.ltr, fill.rtl].every((x) => x[5] === 0 && x[6] === 16 && x[7]), JSON.stringify(fill));
  /* a right-to-left card: the tile at the right, the buttons at the left, the text clear of them */
  const rtlCard = await card('photo').evaluate((c, g) => { c.setAttribute('dir', 'rtl'); const res = new Function(`return (${g})`)()(c); c.removeAttribute('dir'); return res; }, geometry.toString());
  check('a right-to-left card: tile 8 px in from the right, the text clear of the buttons at the left', rtlCard.tile.join() === '36,36,8,8,8' && rtlCard.clear && rtlCard.inside && rtlCard.extWhole, JSON.stringify(rtlCard));

  /* focus: the primary action's ring inside the card (inset); a button's ring inside the card too */
  /* WebKit's Tab skips buttons (a macOS setting): there the focus is moved by script, for the rings alone; Chromium and
     Firefox must reach each one by Tab */
  const tabs = engine !== 'webkit';
  const focused = () => p.evaluate(() => [document.activeElement?.closest('[data-card]')?.getAttribute('data-card'), document.activeElement?.className.includes('sg-attachment__main') ? 'main' : document.activeElement?.getAttribute('aria-label')]);
  await card('pdf').getByRole('button').focus();
  await p.keyboard.press('Tab');
  const toMain = await focused();
  if (tabs) check('Tab: from the card before to the picture’s primary action', toMain[0] === 'photo' && toMain[1] === 'main', JSON.stringify(toMain));
  const ring = await card('photo').evaluate((c) => {
    const main = c.querySelector('.sg-attachment__main'), s = getComputedStyle(main);
    if (document.activeElement !== main) main.focus();
    return [document.activeElement === main, main.matches(':focus-visible'), s.outlineStyle, parseFloat(s.outlineOffset) === -parseFloat(s.outlineWidth), parseFloat(s.outlineWidth) >= 2];
  });
  check('primary action: a visible focus ring, inset', ring.every(Boolean), JSON.stringify(ring));
  await p.keyboard.press('Tab');
  const toButton = await focused();
  if (tabs) check('Tab: then the card’s own button', toButton[0] === 'photo' && toButton[1]?.endsWith(' 제거'), JSON.stringify(toButton));
  const btnRing = await card('photo').evaluate((c, tabs) => {
    const btn = c.querySelector('.sg-attachment__actions button');
    if (!tabs && document.activeElement !== btn) btn.focus();
    const s = getComputedStyle(btn), x = btn.getBoundingClientRect(), box = c.getBoundingClientRect(), out = parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth);
    return [btn.matches(':focus-visible'), s.outlineStyle, x.left - out >= box.left, x.right + out <= box.right, x.top - out >= box.top, x.bottom + out <= box.bottom, btn.getAttribute('aria-label')];
  }, tabs);
  check('card button: after the primary action, its focus ring inside the card', btnRing.slice(0, 6).every((v) => v === true || v === 'solid') && btnRing[6].endsWith(' 제거'), JSON.stringify(btnRing));

  /* hover fills an actionable card under the pointer; a static one stays as it is */
  /* read once the colour's transition is over */
  const bg = (k) => card(k).locator('.sg-attachment__main').evaluate(async (m) => { await Promise.all(m.getAnimations().map((a) => a.finished.catch(() => {}))); return getComputedStyle(m).backgroundColor; });
  const before = [await bg('photo'), await bg('bare')];
  await card('photo').locator('.sg-attachment__name').hover();
  const photoHover = await bg('photo');
  await card('bare').locator('.sg-attachment__name').hover();
  const bareHover = await bg('bare');
  check('hover: the actionable card filled, the static one not', photoHover !== before[0] && bareHover === before[1], JSON.stringify({ before, photoHover, bareHover }));
  await p.mouse.move(0, 0);

  /* the picture opens the app's viewer */
  await card('photo').locator('.sg-attachment__main').click();
  const viewer = hook(p, 'dialog', 'photo-viewer');
  await viewer.waitFor();
  check('the picture opens the app’s viewer', await viewer.isVisible());
  await p.keyboard.press('Escape');
  await viewer.waitFor({ state: 'detached' });

  /* Retry by keyboard: the focus moves on to Cancel, the upload runs to the end, is said once, then the focus is on
     Remove */
  const retry = card('error').getByRole('button', { name: W.attachment.retry('2027 예산안.xlsx') });
  /* every change to the card's status region, from before the press to the end, with the progress at that moment */
  await card('error').evaluate((c) => {
    const region = c.querySelector('[role=status]');
    window.__said = { changes: [], ticks: 0 };
    new MutationObserver(() => window.__said.changes.push([region.textContent, c.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow') ?? null])).observe(region, { childList: true, subtree: true, characterData: true });
    let last = null;
    new MutationObserver(() => { const v = c.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow'); if (v && v !== last) { last = v; window.__said.ticks++; } }).observe(c, { subtree: true, attributes: true, childList: true });
  });
  /* the bar every frame, from the press until it has gone: the fill's drawn amount, the track's opacity, the amount
     aimed at (aria-valuenow, while it is a progressbar), whether it is leaving, and where the card and the card below are */
  await card('error').evaluate((c) => {
    const rec = window.__bar = { frames: [], stop: false, drawn: [], now: null };
    /* every amount the bar is given, not only those a frame shows: the spring's last one and the '1' that fills the bar
       as its fade starts are written in one callback */
    new MutationObserver((rs) => { for (const { target, oldValue } of rs) if (target.matches('.sg-attachment__fill')) {
      const was = /--_p:\s*([\d.]+)/.exec(oldValue ?? '')?.[1]; if (was) rec.drawn.push(was);
      rec.now = target.style.getPropertyValue('--_p').trim();
    } }).observe(c, { subtree: true, attributes: true, attributeFilter: ['style'], attributeOldValue: true });
    const below = c.nextElementSibling;
    const f = () => {
      const track = c.querySelector('.sg-attachment__track'), fill = track?.querySelector('.sg-attachment__fill'), r = c.getBoundingClientRect();
      rec.frames.push({
        t: performance.now(), on: Boolean(track), scale: fill ? new DOMMatrix(getComputedStyle(fill).transform).a : null,
        opacity: track ? parseFloat(getComputedStyle(track).opacity) : null, aim: track?.getAttribute('aria-valuenow') ?? null,
        leaving: track?.getAttribute('data-leaving') ?? null,
        /* an opacity animation on the track has started (a fade too quick for any frame to show part-way still counts) */
        fading: !!track?.getAnimations().some((a) => (a.effect?.getKeyframes?.() ?? []).some((k) => 'opacity' in k)), at: [r.top, r.height, below ? below.getBoundingClientRect().top : 0],
      });
      if (!rec.stop) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  await retry.focus(); await p.keyboard.press('Enter');
  await card('error').locator('[role=progressbar]').waitFor();
  const during = await p.evaluate(() => [document.activeElement?.getAttribute('aria-label'), document.querySelector('[data-card="error"]').getAttribute('data-status')]);
  check('Retry: uploading, the focus handed to Cancel', during[0] === '2027 예산안.xlsx 업로드 취소' && during[1] === 'uploading', JSON.stringify(during));
  await p.waitForFunction(() => document.querySelector('[data-card="error"]').getAttribute('data-status') === 'done', null, { timeout: 5000 });
  const after = await card('error').evaluate((c) => [c.querySelector('[role=status]').textContent, document.activeElement?.getAttribute('aria-label'), c.querySelector('.sg-attachment__meta').textContent]);
  check('upload done: said, the focus on Remove, the type and size below the name', after[0] === '2027 예산안.xlsx 업로드를 완료했습니다' && after[1] === '2027 예산안.xlsx 제거' && after[2] === '스프레드시트 · 86.4kB', JSON.stringify(after));
  const saidLog = await p.evaluate(() => window.__said);
  check('the status region changed once, at the end, and not while the progress moved', saidLog.ticks >= 3 && saidLog.changes.length === 1 && saidLog.changes[0][0] === '2027 예산안.xlsx 업로드를 완료했습니다' && saidLog.changes[0][1] === null, JSON.stringify(saidLog));
  /* the bar's frames: once it has gone, three frames more */
  await p.waitForFunction(() => !document.querySelector('[data-card="error"] .sg-attachment__track'), null, { timeout: 5000 });
  const F = await p.evaluate(() => new Promise((done) => { let n = 0; const f = () => (++n < 3 ? requestAnimationFrame(f) : (window.__bar.stop = true, done(window.__bar.frames))); requestAnimationFrame(f); }));
  /* the speed into each frame (amount per second) while uploading, and the frames where a new amount arrived */
  const up = F.map((x, i) => ({ ...x, v: i && x.aim !== null && F[i - 1].scale !== null ? (x.scale - F[i - 1].scale) / ((x.t - F[i - 1].t) / 1000) : null }));
  const ticks = up.map((x, i) => (i && x.aim !== null && x.aim !== up[i - 1].aim ? i : -1)).filter((i) => i >= 0);
  const last = ticks.findIndex((i) => up[i].aim === '100');
  /* each amount from the third to 100: the slowest frame 5–60 ms after it against the fastest in the 40 ms before (a
     restarted CSS transition dropped to 38 %; Progress's spring keeps 105–118 %, tests/e2e/progress-tick.mjs) */
  /* a tick with no frame measured in either window (a slow runner's long frame) is not judged */
  const gaps = up.slice(1).map((x, i) => x.t - up[i].t).sort((a, b) => a - b), frame = gaps[gaps.length >> 1] || 16.7;
  const keeps = ticks.slice(2, last + 1).map((i) => {
    const at = up[i].t, sp = (a, b) => up.filter((x) => x.v !== null && x.t > at + a && x.t < at + b).map((x) => x.v);
    /* windows of at least two of this machine's frames, so a slow frame rate still leaves a sample in each */
    const pre = sp(-Math.max(40, 2.5 * frame), 0), post = sp(5, Math.max(60, 3.5 * frame));
    return pre.length && post.length ? Math.round((Math.min(...post) / Math.max(...pre)) * 100) : null;
  }).filter((k) => k !== null);
  /* speed between frames is measured in Chromium, as tests/e2e/progress-tick.mjs does: Firefox may run two frame
     callbacks for one drawn frame and its timers drift under load, which reads as stops that are not there */
  if (engine === 'chromium') check('upload: the bar keeps its speed when the next amount arrives (50 % or more of the speed just before)', ticks.length >= 10 && last >= 0 && keeps.length >= 5 && keeps.every((k) => k >= 50), JSON.stringify({ ticks: ticks.length, keeps }));
  /* and never comes near a stop while the amount moves on: no frame from the third amount to 100 under a fifth of the
     usual speed then */
  /* (the slowest tenth set aside: an engine may run two frame callbacks for one drawn frame, Firefox does, and a frame
     that shows no change then is not a stop) */
  const run = up.slice(ticks[2], ticks[last] + 1).map((x) => x.v).filter((v) => v !== null).sort((a, b) => a - b);
  const median = run[run.length >> 1], low = run[Math.floor(run.length / 10)];
  if (engine === 'chromium') check('upload: no frame comes near a stop between amounts', run.length > 10 && low >= median * 0.2, JSON.stringify({ slowest: run[0]?.toFixed(3), tenth: low?.toFixed(3), median: median?.toFixed(3) }));
  /* done: no longer a progressbar, the fill runs on to the end, and only then the track fades and goes. In order: the
     fade starts (the first frame with its opacity animation running, or dimmed) only once the fill is full,
     and the bar is removed after that; how many frames show the fade is the engine's */
  const leaveAt = F.findIndex((x) => x.leaving === 'done');
  const goneAt = F.findIndex((x, i) => i > leaveAt && !x.on);
  const dimAt = F.findIndex((x, i) => i >= leaveAt && x.on && (x.fading || x.opacity < 0.99));
  const fadeAt = dimAt;
  /* the drawn amount from the first frame of the fade on, while the bar is there, and the spring's own amount as it was
     filled (full: 0.998, what the bar itself takes as full). Not the frame before: it is read ahead of the callback that
     fills the bar and starts the fade, and with few frames drawn it is a step short */
  const fromFade = F.slice(Math.max(leaveAt, fadeAt), goneAt).filter((x) => x.on).map((x) => x.scale);
  const drawn = await p.evaluate(() => [...window.__bar.drawn, window.__bar.now]), filledFrom = Number(drawn[drawn.indexOf('1') - 1] ?? 0);
  check('done: the bar fills to the end, then fades out and goes', leaveAt > 0 && goneAt > leaveAt && fadeAt >= leaveAt && fadeAt < goneAt && fromFade.length >= 1 && fromFade.every((v) => v >= 0.998) && filledFrom >= 0.998,
    JSON.stringify({ atDone: F[leaveAt]?.scale, beforeFade: F[fadeAt - 1]?.scale, filledFrom, dimmedFrames: F.filter((x) => x.on && x.opacity < 0.99).length, msToFade: Math.round(F[fadeAt]?.t - F[leaveAt]?.t), msToGo: Math.round(F[goneAt]?.t - F[leaveAt]?.t) }));
  /* nothing moves as it goes: the card's place and height and the card below, from the end of the upload until after it has gone */
  const spread = [0, 1, 2].map((k) => { const xs = F.slice(leaveAt).map((x) => x.at[k]); return Math.max(...xs) - Math.min(...xs); });
  check('done: nothing moves as the bar goes (the card and the card below, within 0.5 px)', leaveAt > 0 && spread.every((d) => d <= 0.5), JSON.stringify(spread));
});

/* an upload of unknown size: a part of the bar travels from the inline start to the end (from the right, right to
   left), sampled at two points of its animation */
test('an upload of unknown size', async ({ newPage }) => {
  const { card } = await open(newPage, 'lang=ko');
  const travel = await card('uploading').evaluate((c) => new Promise((done) => {
    const track = c.querySelector('.sg-attachment__track'), f = c.querySelector('.sg-attachment__fill');
    f.style.transform = '';
    /* a new animation in each direction: the direction set first, then the bar without an amount */
    const at = (dir) => {
      track.removeAttribute('data-indeterminate'); c.setAttribute('dir', dir); f.getBoundingClientRect(); track.setAttribute('data-indeterminate', '');
      const a = f.getAnimations().find((x) => x.animationName === 'sg-attachment-travel'); if (!a) return null;
      a.pause(); const d = a.effect.getComputedTiming().duration, x = [];
      for (const t of [0.2, 0.6]) { a.currentTime = d * t; const r = f.getBoundingClientRect(), tr = track.getBoundingClientRect(); x.push(Math.round(((r.left + r.right) / 2 - tr.left) / tr.width * 100)); }
      return x;
    };
    const ltr = at('ltr'), rtl = at('rtl');
    c.removeAttribute('dir');
    done({ ltr, rtl });
  }));
  check('no amount: travels left to right, and right to left in a right-to-left card', travel.ltr && travel.rtl && travel.ltr[1] > travel.ltr[0] && travel.rtl[1] < travel.rtl[0], JSON.stringify(travel));
});

/* a disclosure (a preview the app shows in place): aria-expanded and aria-controls, a chevron that turns */
test('a disclosure', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 'rm=1&lang=ko');
  const b = demo.locator('[data-card="notes"] .sg-attachment__main--action');
  /* the chevron, the end glyph of a card with no actions, centred where the remove glyph of the next card is (#302) */
  const centres = await demo.evaluate((d) => [null, '48px', '56px'].map((size) => {
    const stack = d.querySelector('.sg-attachment').parentElement;
    if (size) stack.style.setProperty('--sg-size-control-sm', size);
    const out = ['.sg-attachment__chevron', '[data-card="pdf"] .sg-attachment__button svg'].map((sel) => {
      const g = d.querySelector(sel), c = g.closest('.sg-attachment').getBoundingClientRect(), r = g.getBoundingClientRect();
      return [+(c.right - (r.left + r.right) / 2).toFixed(1), +((r.top + r.bottom) / 2 - c.top).toFixed(1)];
    });
    stack.style.removeProperty('--sg-size-control-sm');
    return out;
  }));
  check('disclosure: the chevron centred where a remove glyph is (from the card\'s end and top, ≤ 0.5 px), with small controls of 32, 48 and 56 px',
    centres.every(([a, b]) => Math.abs(a[0] - b[0]) <= 0.5 && Math.abs(a[1] - b[1]) <= 0.5), JSON.stringify(centres));
  const before = await b.evaluate((x) => [x.getAttribute('aria-expanded'), x.getAttribute('aria-controls'), document.getElementById('attachment-preview').hidden]);
  await b.click();
  /* read once the chevron has turned and the preview is in (the page still) */
  await still(p, '[data-demo="attachment"]');
  const after = await b.evaluate((x) => [x.getAttribute('aria-expanded'), document.getElementById('attachment-preview').hidden, getComputedStyle(x.querySelector('.sg-attachment__chevron')).transform !== 'none']);
  check('disclosure: expanded false → true, the preview shown, the chevron turned', JSON.stringify(before) === JSON.stringify(['false', 'attachment-preview', true]) && JSON.stringify(after) === JSON.stringify(['true', false, true]), JSON.stringify({ before, after }));
});

/* 390 px and a 280 px slot: the cards inside, no sideways page scroll, nothing under the buttons */
test('390 px and a 280 px slot', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 'rm=1&lang=ko', 390);
  const at390 = await demo.evaluate((d, g) => { const fn = new Function(`return (${g})`)(), box = d.getBoundingClientRect(); return [...d.querySelectorAll('.sg-attachment')].map((c) => { const r = c.getBoundingClientRect(), v = fn(c); return r.left >= box.left && r.right <= box.right && v.clear && v.inside && v.extWhole; }); }, geometry.toString());
  check('390 px: every card inside the demo, its name clear of the buttons, the extension whole', at390.length === 7 && at390.every(Boolean), JSON.stringify(at390));
  check('390 px: no horizontal page scroll', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
  const slot = await demo.evaluate((d, g) => {
    const fn = new Function(`return (${g})`)(), stack = d.querySelector('.sg-attachment').parentElement, res = {};
    for (const w of [280, 200]) { stack.style.width = `${w}px`; res[w] = [...d.querySelectorAll('.sg-attachment')].map((c) => { const v = fn(c); return [v.w, v.clear && v.inside && v.extWhole]; }); }
    stack.style.width = '';
    return res;
  }, geometry.toString());
  check('a 280 px slot (and 200): the cards as wide as the slot, the names clear of the buttons, the extensions whole',
    slot[280].every(([w, fine]) => w === 280 && fine) && slot[200].every(([w, fine]) => w === 200 && fine), JSON.stringify(slot));
});

/* narrow slots and larger small controls: where the name would get less than its room beside the buttons, the buttons
   go to a row of their own under the text (at the end); the name and its extension stay in sight */
test('narrow slots and larger small controls', async ({ newPage }) => {
  const { demo } = await open(newPage, 'rm=1&lang=ko');
  const combos = [[140, null], [150, null], [160, null], [160, '48px'], [180, '48px'], [160, '56px'], [180, '56px'], [280, '56px'], [230, null], [229, null]];
  const res = await demo.evaluate((d, { g, combos }) => {
    const fn = new Function(`return (${g})`)(), stack = d.querySelector('.sg-attachment').parentElement, out = [];
    for (const [w, size] of combos) {
      stack.style.width = `${w}px`;
      if (size) stack.style.setProperty('--sg-size-control-sm', size); else stack.style.removeProperty('--sg-size-control-sm');
      for (const c of d.querySelectorAll('.sg-attachment')) {
        const v = fn(c), stem = c.querySelector('.sg-attachment__stem').getBoundingClientRect().width;
        /* the upload track clear of the buttons, beside the text or in their own row */
        const track = c.querySelector('.sg-attachment__track')?.getBoundingClientRect();
        const apart = !track || [...c.querySelectorAll('.sg-attachment__actions button')].every((b) => b.getBoundingClientRect().bottom <= track.top + 0.05);
        out.push({ w, size, card: c.dataset.card, beside: v.beside, nameW: v.nameW, stem: Math.round(stem), ext: v.ext, fine: v.clear && v.inside && v.extWhole && v.w === w && apart });
      }
    }
    stack.style.width = ''; stack.style.removeProperty('--sg-size-control-sm');
    return out;
  }, { g: geometry.toString(), combos });
  /* a short stem ("a" before the extension): the extension's cap is a share of the line, not of the short name, so it
     stays whole where the whole name fits */
  const short = await demo.evaluate((d, { g }) => {
    const fn = new Function(`return (${g})`)(), stack = d.querySelector('.sg-attachment').parentElement, out = [];
    for (const c of [...d.querySelectorAll('.sg-attachment')].filter((x) => x.querySelector('.sg-attachment__ext'))) {
      const stem = c.querySelector('.sg-attachment__stem'), was = stem.textContent;
      stem.textContent = 'a';
      for (const w of [140, 280]) { stack.style.width = `${w}px`; const v = fn(c); out.push({ w, card: c.dataset.card, ext: v.ext, extWhole: v.extWhole }); }
      stem.textContent = was;
    }
    stack.style.width = '';
    return out;
  }, { g: geometry.toString() });
  check('a short stem ("a.md"): the extension whole beside it, at 140 and 280 px', short.length > 0 && short.every((x) => x.extWhole), JSON.stringify(short.filter((x) => !x.extWhole)));
  const err = (w, size) => res.find((x) => x.w === w && x.size === size && x.card === 'error');
  check('narrow slots and large controls: every card fine, its name at least 60 px with some of the stem and its extension',
    /* a disclosure's chevron takes 26 px of the line: its name keeps 48 */
    res.every((x) => x.fine && x.nameW >= (x.card === 'notes' ? 48 : 60) && x.stem >= 16 && (x.ext === null || x.ext.startsWith('.'))), JSON.stringify(res.filter((x) => !(x.fine && x.nameW >= (x.card === 'notes' ? 48 : 60) && x.stem >= 16))));
  check('Retry and Remove: a row of their own at 140–160 px, and at 160–180 px with 48–56 px controls; beside the text at 280 px with 56 px ones',
    [[140, null], [150, null], [160, null], [160, '48px'], [180, '48px'], [160, '56px'], [180, '56px']].every(([w, sz]) => err(w, sz).beside === false) && err(280, '56px').beside === true,
    JSON.stringify(res.filter((x) => x.card === 'error').map((x) => [x.w, x.size, x.beside, x.nameW])));
  check('the switch: beside at 230 px (96 px of name), a row of their own at 229', err(230, null).beside === true && err(229, null).beside === false && err(230, null).nameW >= 95, JSON.stringify([err(230, null), err(229, null)]));
});

/* the edge: the separator (the strong one in high contrast), the danger colour for a failure; the tile 16 − 8 */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) test(`theme ${q}: the edges, the fill against the track`, async ({ newPage }) => {
  const { card } = await open(newPage, `rm=1&lang=en&${q}`, 1280, { drop: PAINT });
  const c = await card('pdf').evaluate((el, hc) => {
    const probe = (v) => { const s = document.createElement('span'); s.style.color = `var(${v})`; el.append(s); const c = getComputedStyle(s).color; s.remove(); return c; };
    const err = document.querySelector('[data-card="error"]');
    return [getComputedStyle(el).boxShadow.includes(probe(hc ? '--sg-separator-strong' : '--sg-separator')), getComputedStyle(err).boxShadow.includes(probe('--sg-danger')),
      getComputedStyle(err.querySelector('.sg-attachment__meta')).color === probe('--sg-danger-text'), parseFloat(getComputedStyle(el.querySelector('.sg-attachment__tile')).borderTopLeftRadius) === 8];
  }, q.includes('hc'));
  check(`${q}: the edge in the separator colour, a failure’s in the danger colour, its words too; the tile’s corners 8`, c.every(Boolean), JSON.stringify(c));
  /* the fill against what is left of the track, as drawn (through a canvas, whatever colour space the tokens use) */
  const bar = await card('uploading').evaluate((c) => {
    const ctx2 = document.createElement('canvas').getContext('2d');
    const rgb = (col) => { ctx2.clearRect(0, 0, 1, 1); ctx2.fillStyle = col; ctx2.fillRect(0, 0, 1, 1); return [...ctx2.getImageData(0, 0, 1, 1).data]; };
    const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const track = c.querySelector('.sg-attachment__track'), fill = c.querySelector('.sg-attachment__fill');
    /* a translucent track is seen over the card */
    const over = (top, under) => top.slice(0, 3).map((v, i) => Math.round(v * top[3] / 255 + under[i] * (1 - top[3] / 255)));
    const card = rgb(getComputedStyle(c).backgroundColor), t = over(rgb(getComputedStyle(track).backgroundColor), card), f = over(rgb(getComputedStyle(fill).backgroundColor), t);
    const [a, b] = [lum(f), lum(t)].sort((x, y) => y - x);
    return { ratio: Math.round(((a + 0.05) / (b + 0.05)) * 100) / 100, outlined: getComputedStyle(track).boxShadow !== 'none', f, t };
  });
  if (q.includes('hc')) check(`${q}: the fill stands apart from the track (3:1 or more), the track outlined`, bar.ratio >= 3 && bar.outlined, JSON.stringify(bar));
});

/* files that upload on send, on the "Conversation" page: the queued cards, and on the ledge above the card the app's
   summary then the limit (" · " between them, the summary at the field's text start, one line, not live; a narrow
   composer wraps them, whole, inside the ledge); Send uploads them (queued → uploading, each said once when done,
   nothing said as they start), then the message goes and the tray, the summary and the ledge with it */
for (const lang of ['ko', 'en']) test(`${lang}: files that upload on send`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(`rm=1&lang=${lang}`)}#/conversation`);
  const demo = p.locator('[data-demo="composer-queued"]');
  await demo.locator('.sg-attachment').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await demo.scrollIntoViewIfNeeded();
  const before = await demo.evaluate((d) => {
    const s = d.querySelector('.sg-composer__summary'), tray = d.querySelector('.sg-composer__tray'), l = s.closest('.sg-composer__ledge'), c = d.querySelector('.sg-composer');
    const box = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
    const cs = getComputedStyle(l), lh = parseFloat(cs.lineHeight), lb = l.getBoundingClientRect();
    return {
      summary: s.textContent, facts: s.parentElement.textContent, next: s.nextElementSibling?.className,
      lines: Math.round((lb.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / lh), inset: +(box(s).left - c.getBoundingClientRect().left).toFixed(1),
      centre: +((box(s).top + box(s).bottom) / 2 - (lb.top + parseFloat(cs.paddingTop) + lh / 2)).toFixed(2), live: Boolean(s.closest('[aria-live], [role=status], [role=alert]')),
      cards: [...tray.querySelectorAll('.sg-attachment')].map((c) => [c.dataset.status, c.querySelector('.sg-attachment__meta').textContent]),
    };
  });
  const want = lang === 'ko'
    ? { summary: '컨텍스트의 2% 사용', limit: '1.73MB / 20MB', cards: [['queued', '보낼 때 업로드 · 482kB'], ['queued', '보낼 때 업로드 · 1.25MB']] }
    : { summary: 'Uses 2% of the context', limit: '1.73 MB / 20 MB', cards: [['queued', 'Uploads when sent · 482 kB'], ['queued', 'Uploads when sent · 1.25 MB']] };
  const lim = await demo.evaluate((d) => d.querySelector('.sg-composer__ledge .sg-composer__limit-text')?.textContent);
  check(`${lang}: queued cards in the tray; on the ledge, the app's fact then the limit ("${want.limit}"), one line, at the field's text start, centred in its visible part (≤ 0.5 px), not live`,
    before.summary === want.summary && lim === want.limit && JSON.stringify(before.cards) === JSON.stringify(want.cards) && before.next === 'sg-composer__limit' && before.lines === 1 && Math.abs(before.inset - 18) <= 0.5 && Math.abs(before.centre) <= 0.5 && !before.live, JSON.stringify({ before, lim }));
  /* the size on the state's line with the dot between, or on the next line without it (outside the cut-off edge) */
  const parts = await demo.evaluate((d) => [...d.querySelectorAll('.sg-attachment__meta-text')].map((m) => {
    const [state, size] = m.querySelectorAll('.sg-attachment__part'), dot = m.querySelector('.sg-attachment__dot').getBoundingClientRect(), g = document.createRange(), box = m.getBoundingClientRect();
    g.selectNodeContents(state); const s = g.getBoundingClientRect(); g.setStart(size.lastChild, 0); g.setEnd(size.lastChild, size.lastChild.length); const z = g.getBoundingClientRect();
    return { wrapped: z.top > s.top + 4, clip: getComputedStyle(m).overflowX, state: +(s.left - box.left).toFixed(1), size: +(z.left - box.left).toFixed(1), dot: +(dot.right - box.left).toFixed(1), between: dot.left >= s.right - 0.5 && dot.right <= z.left + 0.5 };
  }));
  check(`${lang}: a queued file's size follows the dot, or starts the next line without it`,
    parts.length === 2 && parts.every((x) => x.clip === 'clip' && Math.abs(x.state) <= 0.5 && x.wrapped === (lang === 'en') && (x.wrapped ? Math.abs(x.size) <= 0.5 && x.dot <= 0.5 : x.between)), JSON.stringify(parts));
  /* a card too narrow for the size: it breaks, and nothing of it is cut off */
  const cut = await demo.evaluate((d) => { const c = d.querySelector('.sg-attachment'); c.style.inlineSize = '110px'; const m = c.querySelector('.sg-attachment__meta-text'), g = document.createRange(), n = m.querySelector('.sg-attachment__part:last-child').lastChild; g.setStart(n, 0); g.setEnd(n, n.length); const r = +(g.getBoundingClientRect().right - m.getBoundingClientRect().right).toFixed(1); c.style.inlineSize = ''; return r; });
  check(`${lang}: in a very narrow card the size is not cut off`, cut <= 0.5, String(cut));
  /* a narrow composer: the facts wrap, whole, inside the ledge (no ellipsis, nothing cut), the ledge's room following */
  /* read once the ledge and its room have followed (the page still) */
  await demo.evaluate((d) => { d.querySelector('.sg-composer').style.width = '160px'; });
  await still(p, QUEUED);
  const narrow = await demo.evaluate((d) => {
    const c = d.querySelector('.sg-composer'), l = d.querySelector('.sg-composer__ledge');
    const lb = l.getBoundingClientRect(), cb = c.getBoundingClientRect(), cs = getComputedStyle(l);
    const inside = [...l.querySelectorAll('.sg-composer__summary, .sg-composer__limit')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= cb.left - 0.5 && r.right <= cb.right + 0.5; });
    const res = [Math.round((lb.height - 16) / parseFloat(cs.lineHeight)), inside, Math.abs(parseFloat(getComputedStyle(c).marginTop) - lb.height) <= 0.5];
    c.style.width = '';
    return res;
  });
  check(`${lang}: a narrow composer: the summary and the limit wrap to two lines or more, whole and inside the card, the room as tall as the ledge`, narrow[0] >= 2 && narrow[1] && narrow[2], JSON.stringify(narrow));
  /* every change to the cards' status regions, and the statuses seen, from Send until the message has gone */
  await demo.evaluate((d) => {
    const log = window.__q = { said: [], seen: new Set(), summaries: new Set() };
    new MutationObserver(() => {
      for (const c of d.querySelectorAll('.sg-attachment')) log.seen.add(c.dataset.status);
      const s = d.querySelector('.sg-composer__summary'); if (s) log.summaries.add(s.textContent);
    }).observe(d, { subtree: true, childList: true, attributes: true, characterData: true });
    for (const r of d.querySelectorAll('.sg-attachment [role=status]')) new MutationObserver(() => { if (r.textContent) log.said.push(r.textContent); }).observe(r, { childList: true, subtree: true, characterData: true });
  });
  await demo.locator('textarea:not([aria-hidden])').fill(lang === 'ko' ? '요약해 주세요' : 'Summarise these');
  await demo.locator('.sg-composer__send').click();
  /* the tray gone, and the ledge after it (it goes back behind the card first) */
  await p.waitForFunction(() => !document.querySelector('[data-demo="composer-queued"] .sg-composer__tray') && !document.querySelector('[data-demo="composer-queued"] .sg-composer__ledge'), null, { timeout: 8000 });
  const after = await demo.evaluate((d) => ({ said: window.__q.said, seen: [...window.__q.seen].sort(), summaries: [...window.__q.summaries], summary: d.querySelector('.sg-composer__summary'), last: d.querySelector('[data-last]').textContent }));
  const done = lang === 'ko' ? ['interview-notes.pdf 업로드를 완료했습니다', 'whiteboard.png 업로드를 완료했습니다'] : ['Uploaded interview-notes.pdf', 'Uploaded whiteboard.png'];
  check(`${lang}: Send uploads the queued files (each done said once, nothing as they start), then the message goes with the tray and the summary (the ledge with them)`,
    JSON.stringify([...after.said].sort()) === JSON.stringify(done) && after.seen.includes('uploading') && after.summaries.length >= 1 && after.summary === null
      && after.last === (lang === 'ko' ? '파일 2개와 함께 보냄: 요약해 주세요' : 'Sent with 2 files: Summarise these'), JSON.stringify(after));
});

test('forced colours', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours', 'the suite read it in Chromium only');
  const { card } = await open(newPage, 'rm=1&lang=ko', 1280, { forcedColors: 'active', drop: PAINT });
  const fc = await card('uploading').evaluate((c) => {
    const sys = document.createElement('span'); sys.style.cssText = 'background: Highlight; forced-color-adjust: none'; document.body.append(sys);
    const hl = getComputedStyle(sys).backgroundColor; sys.remove();
    const err = document.querySelector('[data-card="error"]'), icon = err.querySelector('.sg-attachment__meta svg');
    /* painted: the icon's stroke and the words in a colour that is not see-through and not the card's own */
    const ground = getComputedStyle(err).backgroundColor, text = err.querySelector('.sg-attachment__meta-text');
    const seen = (col) => col && col !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(col) && col !== ground;
    /* every shape of the mark (the failure glyph's circle and its exclamation mark) */
    const shapes = icon ? [...icon.querySelectorAll('path, circle')] : [], strokes = shapes.map((s) => getComputedStyle(s).stroke), stroke = strokes[0];
    return [getComputedStyle(c).outlineStyle, getComputedStyle(c).outlineWidth, getComputedStyle(c.querySelector('.sg-attachment__fill')).backgroundColor === hl,
      Boolean(icon && icon.getBoundingClientRect().width === 14 && shapes.length >= 2 && strokes.every(seen) && getComputedStyle(icon).visibility === 'visible' && +getComputedStyle(icon).opacity === 1),
      text.getBoundingClientRect().width > 0 && seen(getComputedStyle(text).color), { stroke, color: getComputedStyle(text).color, ground },
      (({ borderTopWidth, borderBottomWidth, borderTopStyle }, t) => [borderTopStyle, borderTopWidth, borderBottomWidth, t.clientHeight].join())(getComputedStyle(c.querySelector('.sg-attachment__track')), c.querySelector('.sg-attachment__track'))];
  });
  check('forced colours: the card outlined, the fill in Highlight, the failure’s icon and words painted, the track 3 px in its outline', fc[6] === 'solid,1px,1px,3' && fc[0] === 'solid' && fc[1] === '1px' && fc[2] && fc[3] && fc[4], JSON.stringify(fc));
});

/* a card removed from the composer's tray (#302, #312): the focus on its remove button goes to the next card's, then
   the one before, then the field; the card after it slides from where it was drawn to its new place (no jump, no
   overshoot), the removed one fades where it was and is gone after; under reduced motion the card is at its place at
   once */
for (const rm of [false, true]) test(`tray removal${rm ? ', reduced motion' : ''}`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(`lang=ko${rm ? '&rm=1' : ''}`)}#/conversation`);
  const demo = p.locator('[data-demo="composer-queued"]');
  await demo.locator('.sg-attachment').nth(1).waitFor();
  await demo.scrollIntoViewIfNeeded();
  const was = await demo.evaluate((d) => [...d.querySelectorAll('.sg-composer__tray-list > *')].map((c) => c.getBoundingClientRect().left));
  /* each removed card's box as drawn when its button is activated (the click, in the task that removes it), and each
     copy's box as it is put in the composer */
  await demo.evaluate((d) => {
    const box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((x) => +x.toFixed(1)); };
    window.__drawn = []; window.__ghosts = [];
    document.addEventListener('click', (e) => { const c = e.target.closest?.('.sg-composer__tray-list > *'); if (c) window.__drawn.push(box(c)); }, true);
    new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeType === 1 && n.matches('.sg-attachment')) window.__ghosts.push(box(n)); }).observe(d.querySelector('.sg-composer'), { childList: true });
  });
  const same = (a, b) => !!a && !!b && a.every((x, i) => Math.abs(x - b[i]) <= 0.5);
  await demo.locator(REMOVE).first().focus();
  await p.keyboard.press('Enter');
  const run = await demo.evaluate((d, src) => {
    const scrub = new Function(`return ${src}`)();
    const c = d.querySelector('.sg-composer__tray-list > *'), ghost = d.querySelector('.sg-composer > .sg-attachment');
    const anims = [...c.getAnimations(), ...(ghost ? ghost.getAnimations() : [])];
    const now = { left: c.getBoundingClientRect().left, ghost: Boolean(ghost), ghostInert: ghost ? ghost.hasAttribute('inert') && ghost.getAttribute('aria-hidden') === 'true' : null, slides: c.getAnimations().length };
    const xs = anims.length ? scrub(anims, () => [c.getBoundingClientRect().left, ghost ? +getComputedStyle(ghost).opacity : null]) : [];
    return { ...now, xs };
  }, pw.SCRUB);
  await still(p, QUEUED);
  const after = await demo.evaluate((d) => ({ left: d.querySelector('.sg-composer__tray-list > *').getBoundingClientRect().left, ghosts: d.querySelectorAll('.sg-composer > .sg-attachment').length, focus: document.activeElement.getAttribute('aria-label') }));
  const target = was[0];
  if (!rm) {
    const lefts = run.xs.map((x) => x[0]), op = run.xs.map((x) => x[1]).filter((x) => x !== null);
    check('tray removal: the next card starts where it was drawn and ends at the removed card\'s place, moving one way only (no overshoot)',
      Math.abs(lefts[0] - was[1]) <= 1 && Math.abs(lefts.at(-1) - target) <= 0.5 && lefts.every((x, i) => i === 0 || x <= lefts[i - 1] + 0.5) && lefts.every((x) => x >= target - 0.5), JSON.stringify(lefts.filter((_, i) => i % 8 === 0).map(Math.round)));
    check('tray removal: the removed card fades where it was (inert, hidden from the tree) and is gone after', run.ghost && run.ghostInert && op[0] > 0.9 && op.at(-1) < 0.05 && after.ghosts === 0, JSON.stringify([run.ghost, run.ghostInert, op[0], op.at(-1), after.ghosts]));
  } else check('tray removal, reduced motion: the next card at its place at once, no slide', run.slides === 0 && Math.abs(run.left - target) <= 0.5 && after.ghosts === 0, JSON.stringify(run));
  check(`tray removal${rm ? ', reduced motion' : ''}: the focus on the next card's remove button`, after.focus === 'whiteboard.png 제거', after.focus);
  await p.keyboard.press('Enter');
  await still(p, QUEUED);
  check(`tray removal${rm ? ', reduced motion' : ''}: the last card removed, the focus on the field`, await p.evaluate(() => document.activeElement.matches('[data-demo="composer-queued"] textarea')), await p.evaluate(() => document.activeElement.outerHTML.slice(0, 80)));
  const boxes = await p.evaluate(() => ({ drawn: window.__drawn, ghosts: window.__ghosts, left: document.querySelectorAll('[data-demo="composer-queued"] .sg-composer > .sg-attachment').length }));
  check(`tray removal${rm ? ', reduced motion' : ''}: each removed card's copy drawn where the card was (the last one too, once the tray has gone; ≤ 0.5 px), and gone after`,
    boxes.ghosts.length === 2 && boxes.drawn.length === 2 && boxes.ghosts.every((g, i) => same(g, boxes.drawn[i])) && boxes.left === 0, JSON.stringify(boxes));
});

/* two quick removals at the scrolled end of a tray that scrolls (#302): the second while the first's slide still runs.
   The first copy is drawn where its card was. The second card was moving: what the page drew last is a frame behind
   the moment the copy is placed (WebKit reads styles at the time asked), so its copy is checked against the card
   beside it, read in the same moment: the cards' gap between them kept, no jump between the two. The cards end at
   their places at rest, nothing left behind */
test('two quick removals at a scrolled tray\'s end', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko')}#/conversation`);
  const demo = p.locator('[data-demo="composer-queued"]');
  await demo.locator('.sg-attachment').nth(1).waitFor();
  await demo.scrollIntoViewIfNeeded();
  for (let i = 0; i < 3; i++) await demo.getByRole('button', { name: W.composer.attach }).click();
  await still(p, QUEUED);
  await demo.evaluate((d) => {
    const t = d.querySelector('.sg-composer__tray'); t.scrollLeft = t.scrollWidth;
    const box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((x) => +x.toFixed(1)); };
    window.__drawn = []; window.__ghosts = [];
    document.addEventListener('click', (e) => { const c = e.target.closest?.('.sg-composer__tray-list > *'); if (c) window.__drawn.push(box(c)); }, true);
    window.__gaps = [];
    new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeType === 1 && n.matches('.sg-attachment')) {
      window.__ghosts.push(box(n));
      const prev = d.querySelector('.sg-composer__tray-list').lastElementChild;
      window.__gaps.push(+(n.getBoundingClientRect().left - prev.getBoundingClientRect().right).toFixed(1));
    } }).observe(d.querySelector('.sg-composer'), { childList: true });
  });
  await still(p, QUEUED);
  const scrolls = await demo.evaluate((d) => { const t = d.querySelector('.sg-composer__tray'), [a, b] = d.querySelectorAll('.sg-composer__tray-list > *'); return [t.scrollWidth > t.clientWidth, d.querySelectorAll('.sg-composer__tray-list > *').length, +(b.getBoundingClientRect().left - a.getBoundingClientRect().right).toFixed(1)]; });
  await demo.locator(REMOVE).last().focus();
  await p.keyboard.press('Enter');
  await p.waitForTimeout(60);   // fixed: the second removal comes while the first slide runs
  /* the first removal's slide still running when the second comes (else the case is not the one checked) */
  const midSlide = await demo.evaluate((d) => [...d.querySelectorAll('.sg-composer__tray-list > *')].some((c) => c.getAnimations().some((a) => a.playState === 'running')));
  await p.keyboard.press('Enter');
  /* at rest, as a slow runner draws it later than it is timed: no slide running and no copy left, within 3 s */
  const rested = await demo.evaluate((d) => new Promise((done) => {
    const until = performance.now() + 3000;
    const still = () => !d.querySelector('.sg-composer > .sg-attachment') && [...d.querySelectorAll('.sg-composer__tray-list > *')].every((c) => !c.getAnimations().some((a) => a.playState === 'running' || a.pending));
    const tick = () => (still() ? done(true) : performance.now() > until ? done(false) : requestAnimationFrame(tick));
    tick();
  }));
  const res = await demo.evaluate((d) => ({ drawn: window.__drawn, ghosts: window.__ghosts, gaps: window.__gaps, left: d.querySelectorAll('.sg-composer > .sg-attachment').length, cards: d.querySelectorAll('.sg-composer__tray-list > *').length,
    moving: [...d.querySelectorAll('.sg-composer__tray-list > *')].some((c) => c.getAnimations().length || getComputedStyle(c).transform !== 'none') }));
  const same = (a, b) => !!a && !!b && a.every((x, i) => Math.abs(x - b[i]) <= 0.5);
  check('two quick removals at a scrolled tray\'s end: the first copy where its card was drawn, the second a gap from the card beside it as at rest (≤ 0.5 px), the rest at rest, nothing left',
    scrolls[0] && scrolls[1] === 5 && res.cards === 3 && res.ghosts.length === 2 && same(res.ghosts[0], res.drawn[0]) && res.gaps.every((g) => Math.abs(g - scrolls[2]) <= 0.5)
    && Math.abs(res.ghosts[1][1] - res.drawn[1][1]) <= 0.5 && res.left === 0 && !res.moving && midSlide && rested, JSON.stringify({ scrolls, midSlide, rested, ...res }));
});

/* the page moved under the tray before a card is removed (content put above it, nothing scrolled or resized): the
   copy is still drawn where the card was, its place read just before the removal (#302) */
test('the page moved under the tray before a removal', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko')}#/conversation`);
  const demo = p.locator('[data-demo="composer-queued"]');
  await demo.locator('.sg-attachment').nth(1).waitFor();
  await demo.scrollIntoViewIfNeeded();
  await still(p, QUEUED);
  await demo.evaluate((d) => {
    const box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((x) => +x.toFixed(1)); };
    window.__drawn = []; window.__ghosts = [];
    document.addEventListener('click', (e) => { const c = e.target.closest?.('.sg-composer__tray-list > *'); if (c) window.__drawn.push(box(c)); }, true);
    new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeType === 1 && n.matches('.sg-attachment')) window.__ghosts.push(box(n)); }).observe(d.querySelector('.sg-composer'), { childList: true });
    const top = d.querySelector('.sg-composer').getBoundingClientRect().top;
    const pad = document.createElement('div'); pad.style.height = '80px'; d.querySelector('.sg-composer').before(pad);
    window.__moved = +(d.querySelector('.sg-composer').getBoundingClientRect().top - top).toFixed(1);
  });
  await frames(p);   /* two frames drawn with the content above */
  await demo.locator(REMOVE).first().click();
  await still(p, QUEUED);
  const r = await p.evaluate(() => ({ moved: window.__moved, drawn: window.__drawn, ghosts: window.__ghosts }));
  const same = (a, c) => !!a && !!c && a.every((x, i) => Math.abs(x - c[i]) <= 0.5);
  check('the page moved 80 px or more before a removal: the copy still where its card was drawn (≤ 0.5 px)', r.moved >= 80 && r.ghosts.length === 1 && same(r.ghosts[0], r.drawn[0]), JSON.stringify(r));
  /* again for the last card, the tray going with it */
  await demo.evaluate((d) => { const pad = document.createElement('div'); pad.style.height = '80px'; d.querySelector('.sg-composer').before(pad); });
  await frames(p);   /* two frames drawn with the content above */
  await demo.locator(REMOVE).first().click();
  await still(p, QUEUED);
  const r2 = await p.evaluate(() => ({ drawn: window.__drawn, ghosts: window.__ghosts, tray: !!document.querySelector('[data-demo="composer-queued"] .sg-composer__tray') }));
  check('the page moved again before the last card is removed: its copy still where it was drawn (≤ 0.5 px), the tray gone', !r2.tray && r2.ghosts.length === 2 && same(r2.ghosts[1], r2.drawn[1]), JSON.stringify(r2));
});

/* the last card removed in a floating composer (the conversation example, ?layout=float): the tray goes and the
   composer, which keeps its bottom, comes down; the card's copy is still drawn where the card was (#302) */
test('the last card removed in a floating composer', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko&layout=float')}#/conversation-example`);
  const root = p.locator('.sg-composer-dock').first();
  await root.getByRole('button', { name: W.composer.attach }).click();
  await root.locator(REMOVE).first().waitFor({ timeout: 8000 });
  await still(p, '.sg-composer-dock');
  await p.evaluate(() => {
    const box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((x) => +x.toFixed(1)); };
    window.__drawn = []; window.__ghosts = [];
    document.addEventListener('click', (e) => { const c = e.target.closest?.('.sg-composer__tray-list > *'); if (c) window.__drawn.push(box(c)); }, true);
    new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (n.nodeType === 1 && n.matches('.sg-attachment')) window.__ghosts.push(box(n)); }).observe(document.querySelector('.sg-composer-dock .sg-composer'), { childList: true });
  });
  await root.locator(REMOVE).first().focus();
  await p.keyboard.press('Enter');
  await still(p, '.sg-composer-dock');
  const r = await p.evaluate(() => ({ drawn: window.__drawn, ghosts: window.__ghosts, field: document.activeElement.matches('.sg-composer-dock textarea'), left: document.querySelectorAll('.sg-composer-dock .sg-composer > .sg-attachment').length }));
  const same = (a, b) => !!a && !!b && a.every((x, i) => Math.abs(x - b[i]) <= 0.5);
  check('floating composer, the last card removed: its copy drawn where it was (≤ 0.5 px) as the composer comes down, gone after; the focus on the field', r.ghosts.length === 1 && same(r.ghosts[0], r.drawn[0]) && r.left === 0 && r.field, JSON.stringify(r));
});
