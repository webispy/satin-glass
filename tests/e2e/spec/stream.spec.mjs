// Streaming and thinking states (#15) on the docs "Status and feedback" page ("스트리밍과 생각 중 상태"): the caret takes
// no room (adding it at an exact wrap, after a hanging space too, moves no character and adds no height, in
// left-to-right and right-to-left text) and draws a 2 px stroke just after the last character, kept out of selections; Thinking's row is 48 px (a 40 px button 4 px in) with the
// clock between the title and the chevron, outside the button but letting a press through; Enter and Space open and
// close it, the closed panel is inert and has no height; its clock ticks once a second and stops when thinking ends;
// 9:59 → 10:00 moves nothing; details that grow while it opens do not make the height jump at the end; the status
// region says the start and the end once each; Thinking plain (#193) is one line of body text with the clock 8 px
// after the words, no separators, also without subgrid and right to left, and a row after it keeps its separator;
// at 390 px nothing runs out of the card; the four themes and forced colours.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/stream.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/stream -g 'the live demo'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   tests that read painted colours (Thinking's fills, Thinking plain's colour, the themes, forced colours) leave
//   Q's theme and transparency out)
// covers: feedback, foundation, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each direction and theme it went through, and the forced colours block, Chromium only, a
// test that skips in the other engines); the checks are the suite's own lines, with the same names, WebKit's known
// limitation at an exact fit still reported as it was. Each test names its language, as the suite did, whatever
// E2E_LANG says. The page errors of every test are checked together at the end of the run (line-reporter.mjs), in
// place of the suite's own "no page errors" lines. Fixed waits replaced by the condition they covered: 250 ms after
// the pointer is on Thinking's button, until its transitions have ended; 500 ms for the answer to be a few words in,
// until it has three words. Kept, each with its reason: 4.5 s after Stop, past the time the rest of the answer would
// have taken (the span in which nothing more may come); 500 ms after the whole run is said done, the span a second
// announcement would come in.
import { test, check, skip, withQ, engine, pw, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

/* a test that reads painted colours: Q's theme and transparency left out */
const PAINT = ['mode', 'hc', 'rt'];

const open = async (newPage, q = 'rm=1&lang=ko', width = 1280, ctxOpts = {}, before, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...ctxOpts });
  if (before) await before(p);
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/feedback`);
  await p.locator('[data-demo="thinking"] .sg-thinking').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p };
};

/* ---- the caret: no room taken, in either direction, at an exact wrap ---- */
test('the caret: no room taken, in either direction, at an exact wrap', async ({ newPage }) => {
  const { p } = await open(newPage);
  const res = await p.evaluate(() => {
    const host = document.querySelector('[data-demo="stream-caret"]');
    const proto = host.querySelector('.sg-streaming-caret');
    const out = {};
    const cases = {
      /* one line filling its box exactly: the caret comes after the last character, at the very edge */
      'ltr exact': ['ltr', 'The Team plan costs less for five people'],
      'rtl exact': ['rtl', 'תוכנית הצוות זולה יותר לחמישה אנשים'],
      /* several lines, the last one ending at the wrap of a narrower box */
      'ltr lines': ['ltr', 'For a team of five, the Team plan costs less than five Personal plans and adds shared folders.', 180],
      'rtl lines': ['rtl', 'לצוות של חמישה אנשים תוכנית הצוות זולה יותר מחמש תוכניות אישיות ומוסיפה תיקיות משותפות.', 180],
      'korean exact': ['ltr', '다섯 명이라면 팀 요금제가 더 저렴합니다'],
      /* a word streamed with its space: the box is as wide as the words, the space hanging at the end */
      'ltr exact, a space after': ['ltr', 'The Team plan costs less for five ', 0, 'The Team plan costs less for five'],
    };
    /* slack 0: the box exactly as wide as the line; 0.05 px: just wider (WebKit, at a fit exact to its layout unit,
       puts the caret's static position at the start of the next line: nothing moves and no height is added, but the
       caret is drawn there; a fit that exact is rare in practice, so the placement is checked just above it) */
    for (const [name, [dir, text, width, fit]] of Object.entries(cases)) for (const slack of [0, 0.05]) {
      const p = document.createElement('p');
      p.className = 'sg-text sg-text--body';
      p.dir = dir;
      p.style.cssText = 'margin: 0; display: block; width: max-content;';
      p.textContent = text;
      host.append(p);
      const node = p.firstChild;
      const range = document.createRange(); range.selectNodeContents(node);
      if (fit) range.setEnd(node, fit.length);
      p.style.width = width ? `${width}px` : `${range.getBoundingClientRect().width + slack}px`;
      const chars = () => {
        const r = document.createRange(), list = [];
        for (let i = 0; i < text.length; i++) { r.setStart(node, i); r.setEnd(node, i + 1); const x = r.getBoundingClientRect(); list.push([x.left, x.top, x.right, x.bottom]); }
        return list;
      };
      const before = chars(), h0 = p.getBoundingClientRect().height;
      const caret = proto.cloneNode(true);
      p.append(caret);
      const after = chars(), h1 = p.getBoundingClientRect().height;
      const moved = Math.max(...before.map((a, i) => Math.max(...a.map((v, j) => Math.abs(v - after[i][j])))));
      /* where the caret box stands: at the end edge of the last character */
      const last = after[(fit ?? text).length - 1], cr = caret.getBoundingClientRect();
      const edge = dir === 'ltr' ? last[2] : last[0], space = fit ? after[text.length - 1][2] - after[text.length - 1][0] : 0;
      /* the stroke (the box's ::before): just after the edge, on the inline-end side */
      const s = getComputedStyle(caret, '::before'), fs = parseFloat(getComputedStyle(p).fontSize);
      const offset = parseFloat(dir === 'ltr' ? s.left : s.right);
      out[`${name}${slack ? ', 0.05 px over' : ''}`] = { moved: +moved.toFixed(3), dh: +(h1 - h0).toFixed(3), w: cr.width, h: +(cr.height - parseFloat(getComputedStyle(p).lineHeight)).toFixed(2), atEdge: +Math.max(0, Math.abs(cr.left - edge) - space).toFixed(2), sameLine: Math.abs(cr.bottom - last[3]) < fs, offset: +(offset / fs).toFixed(2), stroke: [s.borderInlineStartWidth, parseFloat(s.height) / fs] };
      p.remove();
    }
    return out;
  });
  for (const [name, r] of Object.entries(res)) {
    check(`caret, ${name}: no character moves and the height stays`, r.moved < 0.01 && r.dh === 0 && r.w === 0 && r.h === 0, JSON.stringify(r));
    /* known limitation: WebKit gives the caret's static position to the next line when the text fills its line to the
       layout unit (nothing moves; the caret is drawn at that line's start). Reported, not hidden; if WebKit ever
       places it on the line, the check below runs as in the other engines */
    if (engine === 'webkit' && !name.includes('over') && !name.includes('lines') && !r.sameLine) { console.log(`KNOWN LIMITATION caret, ${name}: WebKit draws it at the next line’s start at an exact fit (nothing moved: ${r.moved}, height +${r.dh})`); continue; }
    /* 1 px for right-to-left text in WebKit: on Linux it gives a right-to-left character's range rect whole-pixel
       edges (the caret box at 344.81, the last letter's rect from 344), so the measure is off by up to a pixel */
    const near = engine === 'webkit' && name.startsWith('rtl') ? 1 : 0.5;
    check(`caret, ${name}: at the last character's end, its stroke just after it, 2 px by 1em`, r.atEdge <= near && r.sameLine && r.offset > 0 && r.offset < 0.3 && r.stroke[0] === '2px' && Math.abs(r.stroke[1] - 1) < 0.01, JSON.stringify(r));
  }
  /* hidden from assistive technology, not selectable, nothing to copy; the demo's lines have their normal height */
  const marks = await p.evaluate(() => {
    const host = document.querySelector('[data-demo="stream-caret"]');
    const c = [...host.querySelectorAll('.sg-streaming-caret')];
    const para = host.querySelector('[data-case="paragraph"]');
    const sel = getSelection(); sel.selectAllChildren(para);
    const copied = sel.toString(); sel.removeAllRanges();
    const empty = host.querySelector('[data-case="empty"]'), lh = parseFloat(getComputedStyle(empty).lineHeight);
    const blink = c.map((x) => getComputedStyle(x, '::before').animationName);
    const er = empty.getBoundingClientRect(), ec = empty.querySelector('.sg-streaming-caret').getBoundingClientRect();
    const onIt = Math.abs(ec.top - er.top) < 0.5 && Math.abs(ec.bottom - er.bottom) < 0.5 && Math.abs(ec.left - er.left) < 0.5;
    return { onIt, n: c.length, hidden: c.every((x) => x.getAttribute('aria-hidden') === 'true' && x.textContent === '' && x.tabIndex < 0), select: c.every((x) => getComputedStyle(x).userSelect === 'none' || getComputedStyle(x).webkitUserSelect === 'none'), copied, text: para.textContent, emptyH: empty.getBoundingClientRect().height, lh, blink };
  });
  check('caret: hidden, unselectable, nothing copied, not blinking', marks.n === 4 && marks.hidden && marks.select && marks.copied === marks.text && marks.blink.every((a) => a === 'none'), JSON.stringify(marks));
  check('caret alone on the pending line the app keeps (min-height 1lh): one line high, the caret on it', Math.abs(marks.emptyH - marks.lh) < 0.5 && marks.onIt, JSON.stringify(marks));
});

/* ---- Thinking: the row, the keyboard, the closed panel ---- */
test('Thinking: the row, the keyboard, the closed panel', async ({ newPage }) => {
  const { p } = await open(newPage, 'rm=1&lang=ko', 1280, {}, undefined, PAINT);
  const demo = p.locator('[data-demo="thinking"]');
  await demo.scrollIntoViewIfNeeded();
  const rows = await demo.evaluate((d) => [...d.querySelectorAll('.sg-thinking')].map((t) => {
    const r = (e) => e?.getBoundingClientRect();
    const head = t.querySelector('.sg-thinking__head'), btn = t.querySelector('button'), clock = t.querySelector('time'), chev = t.querySelector('.sg-thinking__chevron'), title = t.querySelector('.sg-thinking__title');
    return {
      h: Math.round(r(head).height), full: btn ? Math.round(r(btn).width) === Math.round(r(head).width) && Math.round(r(btn).height) === 40 && Math.round(r(btn).top - r(head).top) === 4 : null,
      name: btn?.textContent ?? null, title: title.textContent,
      /* title, then the clock, then the chevron, 12 px apart; nothing overlaps */
      order: clock ? [Math.round(r(clock).left - r(title).right) >= 12, Math.round(r(chev).left - r(clock).right)] : null,
      clockOut: clock ? !btn.contains(clock) && getComputedStyle(clock).pointerEvents === 'none' && getComputedStyle(clock).fontVariantNumeric.includes('tabular-nums') : null,
      chevEnd: chev ? Math.round(r(head).right - r(chev).right) : null,
    };
  }));
  check('Thinking rows: 48 px, the button a 40 px row across it, 4 px in from the separators, its name only the title', rows.length === 4 && rows.every((x) => x.h === 48) && rows.slice(0, 3).every((x) => x.full && x.name === x.title) && rows[3].name === null, JSON.stringify(rows));
  /* under the pointer, the button's fill is a rounded row (the control radius), not a square band */
  {
    const btn = p.locator('[data-demo="thinking"] .sg-thinking__trigger').first();
    /* read once the fill's transition has ended */
    await btn.hover(); await btn.evaluate((b) => Promise.all(b.getAnimations().map((a) => a.finished.catch(() => {}))));
    const look = await btn.evaluate((b) => { const cs = getComputedStyle(b), probe = document.createElement('div'); probe.style.borderRadius = 'var(--sg-radius-md)'; b.parentElement.append(probe); const want = getComputedStyle(probe).borderTopLeftRadius; probe.remove(); return { bg: cs.backgroundColor, radius: cs.borderTopLeftRadius, want }; });
    check('Thinking: under the pointer the button is a filled row with the control radius', !/rgba\(.*,\s*0\)$|transparent/.test(look.bg) && look.radius === look.want && look.want !== '0px', JSON.stringify(look));
    await p.mouse.move(0, 0);
  }
  check('Thinking: the clock between the title and the chevron (12 px), outside the button, letting presses through', rows[0].order?.[0] && rows[0].order[1] === 12 && rows[0].clockOut && rows[0].chevEnd === 12, JSON.stringify(rows[0]));
  check('Thinking: the headers in Korean', JSON.stringify(rows.map((x) => x.title)) === JSON.stringify(['생각 중…', '1분 5초 동안 생각함', '팀 요금제와 개인 요금제를 비교함', '4초 동안 생각함']), JSON.stringify(rows.map((x) => x.title)));

  const item = demo.locator('.sg-thinking').nth(1), btn = item.locator('button');
  const state = () => item.evaluate((t) => { const b = t.querySelector('button'), panel = document.getElementById(b.getAttribute('aria-controls')); return { expanded: b.getAttribute('aria-expanded'), inert: panel.inert, h: Math.round(panel.getBoundingClientRect().height), content: Math.round(panel.firstElementChild.getBoundingClientRect().height) }; });
  const closed = await state();
  check('closed: the panel inert, no height', closed.expanded === 'false' && closed.inert && closed.h === 0 && closed.content > 0, JSON.stringify(closed));
  await btn.focus(); await p.keyboard.press('Enter');
  const opened = await state();
  await p.keyboard.press(' ');
  const shut = await state();
  check('keyboard: Enter opens it (reduced motion: at once), Space closes it', opened.expanded === 'true' && !opened.inert && opened.h === opened.content && shut.expanded === 'false' && shut.inert && shut.h === 0, JSON.stringify({ opened, shut }));
  /* the closed panel is out of the Tab order: a link in it is skipped, and reached once it is open */
  await item.evaluate((t) => { const a = document.createElement('a'); a.href = '#x'; a.id = 'inert-probe'; a.textContent = 'Source'; t.querySelector('.sg-thinking__content').append(a); });
  const tabFrom = async () => { await btn.focus(); await p.keyboard.press(engine === 'webkit' ? 'Alt+Tab' : 'Tab'); return p.evaluate(() => document.activeElement?.id === 'inert-probe'); };
  const closedTab = await tabFrom();
  await btn.press('Enter');
  const openTab = await tabFrom();
  await btn.press('Enter');
  await item.evaluate((t) => t.querySelector('#inert-probe').remove());
  check('closed: Tab skips a link in the details; open: Tab reaches it', !closedTab && openTab, JSON.stringify({ closedTab, openTab }));
  /* a press on the clock is a press on the row */
  const active = demo.locator('.sg-thinking').first();
  /* at the clock's middle (a locator's click would refuse: the button is what takes it, which is the point) */
  const box = await active.locator('time').boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const viaClock = await active.locator('button').getAttribute('aria-expanded');
  await active.locator('button').click();
  check('a press on the clock opens the row', viaClock === 'true', viaClock);
  /* at rest, not hovered: no tint; keyboard focus: the ring on the button */
  await p.mouse.move(0, 0);
  await btn.focus(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
  const ring = await btn.evaluate((x) => { if (document.activeElement !== x) x.focus(); const s = getComputedStyle(x); return [x.matches(':focus-visible'), s.outlineStyle, s.backgroundColor]; });
  check('the focus ring on the whole row; no tint at rest', ring[0] && ring[1] === 'solid' && /rgba\(0, 0, 0, 0\)|transparent/.test(ring[2]), JSON.stringify(ring));

  /* the clock: once a second (real time) */
  const ticks = await active.evaluate((t) => new Promise((done) => {
    const c = t.querySelector('time'), seen = [];
    let last = c.textContent;
    const t0 = performance.now();
    const look = () => {
      if (c.textContent !== last) { last = c.textContent; seen.push([Math.round(performance.now() - t0), last, c.getAttribute('datetime')]); }
      if (performance.now() - t0 < 3400) requestAnimationFrame(look); else done(seen);
    };
    look();
  }));
  const gaps = ticks.slice(1).map((x, i) => x[0] - ticks[i][0]);
  const secs = ticks.map(([, s]) => { const [m, ss] = s.split(':').map(Number); return m * 60 + ss; });
  check('the clock ticks once a second, a second at a time', ticks.length >= 3 && gaps.every((g) => g > 600 && g < 1400) && secs.slice(1).every((s, i) => s === secs[i] + 1) && ticks.every(([, s, d]) => d === `PT${(() => { const [m, x] = s.split(':').map(Number); return m * 60 + x; })()}S`), JSON.stringify(ticks));
});

/* ---- the live demo: thinking, then the answer with the caret, the clock stopping, the status said once each ---- */
test('the live demo: thinking, the answer, the clock stopping, the status said once each', async ({ newPage }) => {
  const { p } = await open(newPage);
  const demo = p.locator('[data-demo="stream"]');
  await demo.scrollIntoViewIfNeeded();
  const status = demo.locator('[role=status]');
  const said = [];
  await p.exposeFunction('__said', (s) => said.push(s));
  await status.evaluate((s) => new MutationObserver(() => s.textContent && window.__said(s.textContent)).observe(s, { childList: true, subtree: true, characterData: true }));
  check('one status region in the demo, atomic and visually hidden', (await demo.locator('[role=status]').count()) === 1 && (await status.getAttribute('aria-atomic')) === 'true' && (await status.evaluate((s) => s.getBoundingClientRect().width <= 1)));
  await hook(demo, 'button', 'ask').click();
  await demo.locator('time').waitFor();
  const during = await demo.evaluate((d) => [d.querySelector('.sg-thinking__title').textContent, d.querySelector('button[aria-expanded]').getAttribute('aria-expanded')]);
  check('asked: "생각 중…", closed while thinking', during[0] === '생각 중…' && during[1] === 'false', JSON.stringify(during));
  /* open while it thinks: it stays open when thinking ends */
  await demo.locator('button[aria-expanded]').click();
  await demo.locator('.sg-streaming-caret').waitFor({ state: 'attached', timeout: 6000 });
  const after = await demo.evaluate((d) => [d.querySelector('time'), d.querySelector('.sg-thinking__title').textContent, d.querySelector('button[aria-expanded]').getAttribute('aria-expanded')]);
  check('thinking over: the clock gone, the header says how long, the panel the reader opened still open', after[0] === null && /^\d+초 동안 생각함$/.test(after[1]) && after[2] === 'true', JSON.stringify(after));
  /* the caret at the end of the arriving text, a few words in (until there are three) */
  await pw.until(p, () => (document.querySelector('[data-demo="stream"] [data-answer]')?.firstChild?.textContent ?? '').trim().split(/\s+/).length >= 3);
  const end = await demo.evaluate((d) => {
    const a = d.querySelector('[data-answer]'), c = a.querySelector('.sg-streaming-caret'), text = a.firstChild;
    const r = document.createRange(); r.setStart(text, text.textContent.trimEnd().length - 1); r.setEnd(text, text.textContent.trimEnd().length);
    return [c === a.lastChild, Math.round(c.getBoundingClientRect().left - r.getBoundingClientRect().right), text.textContent.length > 0];
  });
  check('writing: the caret after the last word', end[0] && end[1] >= 0 && end[1] <= 8 && end[2], JSON.stringify(end));
  const answerText = () => demo.evaluate((d) => d.querySelector('[data-answer]').textContent);
  await hook(demo, 'button', 'stop').click();
  const atStop = await answerText();
  /* past the time the rest of the answer would have taken */
  await p.waitForTimeout(4500);   // fixed: the span in which nothing more may come
  const stopped = await demo.evaluate((d) => [d.querySelector('.sg-streaming-caret'), d.querySelector('[role=status]').textContent]);
  const later = await answerText();
  check('stopped: the caret gone, said, and the answer stays where it stopped', stopped[0] === null && stopped[1] === '답변 작성을 중지했습니다' && later === atStop && atStop.length > 0 && !atStop.trimEnd().endsWith('있습니다.'), JSON.stringify({ stopped, atStop, later }));
  check('the status said the start and the end, once each, and nothing after the stop', JSON.stringify(said) === JSON.stringify(['답변을 작성하고 있습니다', '답변 작성을 중지했습니다']), JSON.stringify(said));
  /* a whole run: asked again, thought, written to the end; done said once */
  await hook(demo, 'button', 'ask').click();
  /* StreamStatus's own word for a finished answer, the page being in Korean */
  await p.waitForFunction((done) => document.querySelector('[data-demo="stream"] [role=status]').textContent === done, words('ko-KR').stream.done, { timeout: 15000 });
  await p.waitForTimeout(500);   // fixed: the span a second announcement would come in
  const whole = await demo.evaluate((d) => [d.querySelector('.sg-streaming-caret'), d.querySelector('[data-answer]').textContent, d.querySelector('time')]);
  check('a whole run: the answer written to its end, the caret gone, no clock', whole[0] === null && whole[1].startsWith('다섯 명이 쓴다면') && whole[1].trimEnd().endsWith('있습니다.') && whole[2] === null, JSON.stringify(whole));
  check('a whole run: started and done said once each', JSON.stringify(said.slice(2)) === JSON.stringify(['답변을 작성하고 있습니다', '답변을 완료했습니다']), JSON.stringify(said));
});

/* ---- 9:59 → 10:00 on a fake clock: nothing in the row moves ---- */
test('9:59 → 10:00 on a fake clock', async ({ newPage }) => {
  const { p } = await open(newPage, 'rm=1&lang=ko', 1280, {}, (pg) => pg.clock.install());
  const row = p.locator('[data-demo="thinking"] .sg-thinking').first();
  await row.scrollIntoViewIfNeeded();
  const read = () => row.evaluate((t) => {
    const r = (e) => e.getBoundingClientRect(), c = t.querySelector('time');
    return { text: c.textContent, clock: [r(c).left, r(c).right], title: r(t.querySelector('.sg-thinking__title')).right, chev: r(t.querySelector('.sg-thinking__chevron')).left };
  });
  const until = async (text) => { for (let i = 0; i < 40; i++) { const x = await read(); if (x.text === text) return x; await p.clock.runFor(100); } return read(); };
  /* the clock runs from the page's load, so on a slow runner the demo's thinking has already run for seconds: pause
     it, then move to 9:57 by what the clock shows (its last tick is at most a second behind) and step from there */
  const now = await p.evaluate(() => Date.now());
  await p.clock.pauseAt(now + 1000);
  const [m0, s0] = (await read()).text.split(':').map(Number);
  await p.clock.setSystemTime(now + 1000 + (597 - (m0 * 60 + s0)) * 1000);
  await p.clock.runFor(1000);
  const a = await until('9:59'), z = await until('10:00');
  check('9:59 → 10:00: the clock’s box, the title and the chevron stay put', a.text === '9:59' && z.text === '10:00' && a.clock[0] === z.clock[0] && a.clock[1] === z.clock[1] && a.title === z.title && a.chev === z.chev, JSON.stringify({ a, z }));
});

/* ---- motion: the accordion's (the chevron turning with the height, the details popping out and folding back);
   details that grow while it opens, or that have margins of their own, do not make it jump when it rests ---- */
test('motion: the accordion', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko');
  const item = p.locator('[data-demo="thinking"] .sg-thinking').nth(2);
  await item.scrollIntoViewIfNeeded();
  /* press, then each frame: the panel's height, the chevron's turn, the details' transform, until it rests */
  const run = (setup) => item.evaluate((t, setup) => new Promise((done) => {
    const panel = t.querySelector('.sg-thinking__panel'), con = panel.firstElementChild, chev = t.querySelector('.sg-thinking__chevron'), list = [];
    let n = 0;
    if (setup === 'margins') { const m = document.createElement('p'); m.className = 'probe'; m.style.cssText = 'margin: 24px 0 20px'; m.textContent = 'A paragraph with margins of its own.'; con.prepend(m); }
    const first = con.getBoundingClientRect().height;
    t.querySelector('button').click();
    const look = () => {
      n++;
      if (setup === 'grow' && n === 4) { const extra = document.createElement('p'); extra.className = 'probe'; extra.textContent = 'Another step of the reasoning, long enough to take a few lines on this page. '.repeat(3); con.append(extra); }
      const deg = /rotate\(([-0-9.]+)deg\)/.exec(chev.style.transform);
      list.push({ h: Math.round(panel.getBoundingClientRect().height * 10) / 10, deg: deg ? +deg[1] : null, con: con.style.transform, rest: panel.style.height === '' });
      if (panel.style.height === '' && n > 2) return done({ list, first, full: Math.round(con.getBoundingClientRect().height * 10) / 10 });
      if (n < 240) requestAnimationFrame(look); else done({ list, first, full: -1 });
    };
    requestAnimationFrame(look);
  }), setup);
  const clean = () => item.evaluate((t) => t.querySelectorAll('.probe').forEach((x) => x.remove()));

  const grow = await run('grow');
  const hs = grow.list.map((f) => f.h), lastAnimated = hs[hs.length - 2], rest = hs[hs.length - 1];
  check('opening while the details grow: it settles at their full height, with no jump at the end', grow.full > grow.first + 40 && Math.abs(rest - grow.full) <= 1 && Math.abs(rest - lastAnimated) <= 2 && hs.length > 6, JSON.stringify({ last: hs.slice(-4), first: grow.first, full: grow.full, frames: hs.length }));
  /* mid-way: the chevron part-turned (it may pass 180° and come back, with the height), the details popping out */
  const opening = grow.list.slice(0, -1);
  const midTurn = opening.some((f) => f.deg !== null && f.deg > 20 && f.deg < 160), popping = opening.filter((f) => /translateY\(-?[0-9.]+px\) scale/.test(f.con) && !/translateY\(0\.00px\) scale\(1\.0000, 1\.0000\)/.test(f.con)).length;
  check('opening: the chevron turns with the height, the details pop out from behind the header', midTurn && popping >= 2, JSON.stringify(opening.slice(0, 6)));
  const chevRest = await item.evaluate((t) => getComputedStyle(t.querySelector('.sg-thinking__chevron')).transform);
  check('open at rest: the chevron turned, its inline turn given back', chevRest === 'matrix(-1, 0, 0, -1, 0, 0)' || /^matrix\(-1, [-0-9.e]+, [-0-9.e]+, -1, 0, 0\)$/.test(chevRest), chevRest);
  const closing = await run('close');
  const folding = closing.list.slice(0, -1);
  check('closing: the chevron turns back, the details fold behind the header, and it lands shut', folding.some((f) => f.deg !== null && f.deg > 20 && f.deg < 160) && folding.some((f) => /translateY\(-[1-9][0-9.]*px\)/.test(f.con)) && closing.list.at(-1).h === 0, JSON.stringify(folding.slice(0, 6)));
  await clean();

  /* details whose first and last children have margins: the height the motion ends on is the height it rests at */
  const margins = await run('margins');
  const mh = margins.list.map((f) => f.h);
  check('details with margins of their own: no jump when it rests', Math.abs(mh.at(-1) - mh.at(-2)) <= 1 && Math.abs(mh.at(-1) - margins.full) <= 1, JSON.stringify({ last: mh.slice(-4), full: margins.full }));
  await item.locator('button').click();
  await clean();
});

/* ---- Thinking plain (#193): a turn's status line in the run of the text, in both directions ---- */
test('Thinking plain', async ({ newPage }) => {
  const { p } = await open(newPage, 'rm=1&lang=ko', 1280, {}, undefined, PAINT);
  const demo = p.locator('[data-demo="thinking-plain"]');
  await demo.scrollIntoViewIfNeeded();
  await p.waitForSelector('[data-demo="thinking-plain"] [data-case="running"] time[datetime]');   /* the plain clock shows once it has a time */
  const look = (dir) => demo.evaluate((d, dir) => {
    d.dir = dir;
    const r = (e) => e.getBoundingClientRect();
    const t = d.querySelector('[data-case="running"] .sg-thinking'), title = t.querySelector('.sg-thinking__title'), clock = t.querySelector('time'), digits = clock.querySelector('bdi');
    const cs = getComputedStyle(t), hs = getComputedStyle(t.querySelector('.sg-thinking__head')), probe = document.createElement('span');
    probe.style.cssText = 'color: var(--sg-label-secondary); font-size: var(--sg-text-body-size)'; d.append(probe);
    const want = getComputedStyle(probe); const out = {
      cls: t.className, button: t.querySelector('button') !== null, chevron: t.querySelector('.sg-thinking__chevron') !== null,
      sep: [cs.borderTopWidth, cs.borderBottomWidth], h: Math.round(r(t).height), line: parseFloat(hs.lineHeight),
      size: [getComputedStyle(title).fontSize, getComputedStyle(clock).fontSize, want.fontSize],
      colour: [getComputedStyle(title).color, getComputedStyle(clock).color, want.color],
      weight: getComputedStyle(title).fontWeight, tabular: getComputedStyle(clock).fontVariantNumeric.includes('tabular-nums'),
      gap: Math.round(dir === 'ltr' ? r(digits).left - r(title).right : r(title).left - r(digits).right),
      sameLine: r(digits).top < r(title).bottom && r(title).top < r(digits).bottom, title: title.textContent, clock: clock.textContent,
    };
    probe.remove(); d.dir = ''; return out;
  }, dir);
  for (const dir of ['ltr', 'rtl']) {
    const x = await look(dir);
    check(`plain, ${dir}: no separators, no button or chevron, one line of body text in the secondary colour`, x.cls.includes('sg-thinking--plain') && !x.button && !x.chevron && x.sep.every((w) => w === '0px') && x.h === Math.round(x.line) && x.size.every((v) => v === x.size[2]) && x.colour.every((c) => c === x.colour[2]) && x.weight !== '600', JSON.stringify(x));
    check(`plain, ${dir}: the clock right after the words, 8 px apart, on their line, tabular`, x.gap === 8 && x.sameLine && x.tabular && /^\d+:\d\d$/.test(x.clock), JSON.stringify(x));
  }
  /* the step changes in place (every 4 s in the demo): the same clock, still 8 px after the new words */
  const before = await look('ltr');
  const clockEl = await demo.locator('[data-case="running"] time').elementHandle();
  await p.waitForFunction((t0) => document.querySelector('[data-demo="thinking-plain"] [data-case="running"] .sg-thinking__title').textContent !== t0, before.title, { timeout: 6000 });
  const after = await look('ltr');
  const same = await clockEl.evaluate((c) => c.isConnected);
  check('plain: a new step changes the words in place, the clock stays and follows them', after.title !== before.title && same && after.gap === 8 && after.sameLine, JSON.stringify({ before: before.title, after: after.title, gap: after.gap, same }));
  /* no room left after the words: the clock goes to the next line whole, at its start */
  const wrap = await demo.evaluate((d) => {
    const t = d.querySelector('[data-case="running"] .sg-thinking'), title = t.querySelector('.sg-thinking__title'), digits = t.querySelector('time bdi');
    t.style.width = `${Math.ceil(title.getBoundingClientRect().width) + 4}px`;
    const tr = title.getBoundingClientRect(), dr = digits.getBoundingClientRect(), lines = digits.getClientRects().length, head = t.getBoundingClientRect();
    const out = { lines, below: dr.top >= tr.bottom - 0.5, start: Math.round(dr.left - head.left), h: Math.round(head.height) };
    t.style.width = ''; return out;
  });
  check('plain: with no room after the words, the clock wraps whole to the next line\'s start', wrap.lines === 1 && wrap.below && wrap.start === 0 && wrap.h === 48, JSON.stringify(wrap));
  /* a clock without a time yet (the server, hydration, no startedAt: no datetime) takes no room */
  const empty = await demo.evaluate((d) => { const c = d.querySelector('[data-case="running"] time'), v = c.getAttribute('datetime'); c.removeAttribute('datetime'); const n = c.getClientRects().length; c.setAttribute('datetime', v); return [n, c.getClientRects().length]; });
  check('plain: a clock with no time yet takes no room', empty[0] === 0 && empty[1] > 0, JSON.stringify(empty));
  /* done: no clock, how long the turn took in the app's words */
  const done = await demo.evaluate((d) => { const t = d.querySelector('[data-case="done"] .sg-thinking'); return [t.querySelector('time'), t.textContent, t.className]; });
  check('plain, done: no clock, "42초 동안 작업함"', done[0] === null && done[1] === '42초 동안 작업함' && done[2].includes('sg-thinking--plain'), JSON.stringify(done));
  /* a row right after a plain line keeps its top separator (two rows in a row still share one) */
  const pair = await demo.evaluate((d) => {
    const plain = d.querySelector('[data-case="running"] .sg-thinking'), row = document.querySelector('[data-demo="thinking"] .sg-thinking:last-child').cloneNode(true);
    plain.after(row); const w = getComputedStyle(row).borderTopWidth; row.remove();
    const rows = document.querySelectorAll('[data-demo="thinking"] .sg-thinking');
    return [w, getComputedStyle(rows[1]).borderTopWidth];
  });
  check('a row after a plain line keeps its top separator; a row after a row shares one', pair[0] === '1px' && pair[1] === '0px', JSON.stringify(pair));
});

/* ---- no subgrid (Chrome and Edge before 117), forced by applying the fallback's rules: title, clock, chevron in
   that order, the clock over the room kept for it, in both directions ---- */
for (const dir of ['ltr', 'rtl']) test(`no subgrid, ${dir}`, async ({ newPage }) => {
  const { p } = await open(newPage, 'rm=1&lang=ko');
  await p.waitForSelector('[data-demo="thinking-plain"] [data-case="running"] time[datetime]');   /* the plain clock shows once it has a time */
  const res = await p.evaluate((dir) => {
    /* the fallback's rules put where the block stands, so the rules after it (the plain line's) still come later */
    const rules = [];
    const walk = (owner) => { const list = owner.cssRules; for (let i = 0; i < list.length; i++) { const r = list[i]; if (r.conditionText && /not\s*\(grid-template-columns:\s*subgrid\)/.test(r.conditionText)) { const inner = [...r.cssRules].map((x) => x.cssText); rules.push(...inner); inner.forEach((x, k) => owner.insertRule(x, i + 1 + k)); i += inner.length; } else if (r.cssRules) walk(r); } };
    for (const sh of document.styleSheets) { try { walk(sh); } catch {} }
    const demo = document.querySelector('[data-demo="thinking"]'); demo.dir = dir;
    const t = demo.querySelector('.sg-thinking'), r = (e) => e.getBoundingClientRect();
    const title = r(t.querySelector('.sg-thinking__title')), clock = r(t.querySelector('time')), chev = r(t.querySelector('.sg-thinking__chevron')), head = r(t.querySelector('.sg-thinking__head'));
    const line = getComputedStyle(t.querySelector('.sg-thinking__line')).display;
    const pl = document.querySelector('[data-demo="thinking-plain"] [data-case="running"] .sg-thinking'); pl.closest('[data-demo]').dir = dir;
    const pt = r(pl.querySelector('.sg-thinking__title')), pc = r(pl.querySelector('time bdi'));
    const plain = { display: getComputedStyle(pl.querySelector('.sg-thinking__line')).display, before: getComputedStyle(pl.querySelector('.sg-thinking__line'), '::before').content, pos: getComputedStyle(pl.querySelector('time')).position,
      gap: Math.round(dir === 'ltr' ? pc.left - pt.right : pt.left - pc.right), sameLine: pc.top < pt.bottom && pt.top < pc.bottom,
      h: Math.round(r(pl).height), lineHeight: Math.round(parseFloat(getComputedStyle(pl.querySelector('.sg-thinking__head')).lineHeight)) };
    return { rules: rules.length, line, h: Math.round(head.height), plain,
      order: dir === 'ltr' ? [title.right <= clock.left + 0.5, clock.right <= chev.left + 0.5] : [title.left >= clock.right - 0.5, clock.left >= chev.right - 0.5],
      gaps: dir === 'ltr' ? [Math.round(chev.left - clock.right), Math.round(head.right - chev.right)] : [Math.round(clock.left - chev.right), Math.round(chev.left - head.left)],
      middle: Math.abs((clock.top + clock.bottom) / 2 - (head.top + head.bottom) / 2) < 1 };
  }, dir);
  check(`no subgrid, ${dir}: the plain line stays a line, its clock 8 px after the words`, res.plain.display === 'block' && res.plain.before === 'none' && res.plain.pos === 'static' && res.plain.gap === 8 && res.plain.sameLine && res.plain.h === res.plain.lineHeight, JSON.stringify(res.plain));
  check(`no subgrid, ${dir}: title, clock, chevron in order, 12 px apart, the chevron at the row's end, the clock centred`, res.rules >= 5 && res.line === 'flex' && res.h === 48 && res.order.every(Boolean) && res.gaps[0] === 12 && res.gaps[1] === 12 && res.middle, JSON.stringify(res));
});

/* ---- 390 px ---- */
test('390 px', async ({ newPage }) => {
  const { p } = await open(newPage, 'rm=1&lang=ko', 390);
  await p.waitForSelector('[data-demo="thinking-plain"] [data-case="running"] time[datetime]');   /* the plain clock shows once it has a time */
  const fit = await p.evaluate(() => ['stream', 'thinking', 'thinking-plain', 'stream-caret'].map((k) => {
    const d = document.querySelector(`[data-demo="${k}"]`), card = d.getBoundingClientRect();
    return [...d.querySelectorAll('.sg-thinking, .sg-thinking__clock, .sg-thinking__chevron, p, li')].every((x) => { const r = x.getBoundingClientRect(); return r.left >= card.left - 0.5 && r.right <= card.right + 0.5; });
  }));
  const row = await p.evaluate(() => { const t = document.querySelector('[data-demo="thinking"] .sg-thinking'), r = (e) => e.getBoundingClientRect(); return [r(t.querySelector('.sg-thinking__title')).right <= r(t.querySelector('time')).left, r(t.querySelector('time')).right <= r(t.querySelector('.sg-thinking__chevron')).left]; });
  check('390 px: everything inside its card, the clock clear of the title and the chevron', fit.every(Boolean) && row.every(Boolean), JSON.stringify({ fit, row }));
  check('390 px: no horizontal page scroll', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
});

/* ---- the four themes: contrast of the header's words, the separators drawn ---- */
for (const [mode, q] of [['light', 'mode=light'], ['dark', 'mode=dark'], ['light hc', 'mode=light&hc=1'], ['dark hc', 'mode=dark&hc=1']]) test(`theme ${mode}: contrast, the separators`, async ({ newPage }) => {
  const { p } = await open(newPage, `rm=1&lang=ko&${q}`, 1280, {}, undefined, PAINT);
  const res = await p.evaluate(() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
    const rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const lum = ([r, gg, bb]) => [r, gg, bb].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgOf = (e) => { for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3] > 0.99) return c; } return [255, 255, 255, 1]; };
    const ratio = (e) => { const f = rgb(getComputedStyle(e).color), bg = bgOf(e); const mix = f.map((v, i) => (i < 3 ? v * f[3] + bg[i] * (1 - f[3]) : 1)); const [a, z] = [lum(mix), lum(bg)].sort((x, y) => y - x); return +((a + 0.05) / (z + 0.05)).toFixed(2); };
    const t = document.querySelector('[data-demo="thinking"] .sg-thinking');
    const s = getComputedStyle(t);
    const pl = document.querySelector('[data-demo="thinking-plain"] [data-case="running"] .sg-thinking');
    return { title: ratio(t.querySelector('.sg-thinking__title')), clock: ratio(t.querySelector('time')), sep: [s.borderTopWidth, s.borderBottomWidth, rgb(s.borderTopColor)[3] > 0],
      plain: [ratio(pl.querySelector('.sg-thinking__title')), ratio(pl.querySelector('time'))] };
  });
  const hc = mode.includes('hc');
  check(`${mode}: the title ${hc ? '7' : '7'}:1, the clock ${hc ? '7' : '4.5'}:1, the separators drawn`, res.title >= 7 && res.clock >= (hc ? 7 : 4.5) && res.sep[0] === '1px' && res.sep[1] === '1px' && res.sep[2], JSON.stringify(res));
  check(`${mode}: the plain line's words and clock ${hc ? '7' : '4.5'}:1`, res.plain.every((v) => v >= (hc ? 7 : 4.5)), JSON.stringify(res.plain));
});

/* ---- forced colours (emulated in Chromium) ---- */
test('forced colours', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours', 'the suite read it in Chromium only');
  const { p } = await open(newPage, 'rm=1&lang=ko', 1280, { forcedColors: 'active' }, undefined, PAINT);
  const fc = await p.evaluate(() => {
    const sys = document.createElement('span'); sys.style.cssText = 'color: CanvasText; forced-color-adjust: none'; document.body.append(sys); const text = getComputedStyle(sys).color; sys.remove();
    const t = document.querySelector('[data-demo="thinking"] .sg-thinking'), c = document.querySelector('[data-demo="stream-caret"] .sg-streaming-caret');
    return { text, sep: getComputedStyle(t).borderTopColor, chev: getComputedStyle(t.querySelector('.sg-thinking__chevron')).color, caret: getComputedStyle(c, '::before').borderInlineStartColor, caretW: getComputedStyle(c, '::before').borderInlineStartWidth };
  });
  check('forced colours: separators, chevron and caret in CanvasText', fc.sep === fc.text && fc.chev === fc.text && fc.caret === fc.text && fc.caretW === '2px', JSON.stringify(fc));
  const btn = p.locator('[data-demo="thinking"] .sg-thinking').nth(1).locator('button');
  await btn.focus(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
  const ring = await btn.evaluate((x) => { if (document.activeElement !== x) x.focus(); const s = getComputedStyle(x); return [x.matches(':focus-visible'), s.outlineStyle, s.outlineWidth]; });
  check('forced colours: the focus ring kept', ring[0] && ring[1] === 'solid' && parseFloat(ring[2]) >= 2, JSON.stringify(ring));
});
