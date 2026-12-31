// ApprovalRequest and QuestionRequest (#20) on the docs "Conversation" page ("승인 요청과 질문"): an outlined card
// (radius 16, a 1 px separator) named by its arrival word and title, the waiting mark at the start of its head and
// how long it has waited at the end; Allow once, Always allow with its scope, Deny; the card takes no focus when it
// arrives, and the page's announcer says a new request once; a press sends (0.8 s in the demo): the pressed button
// spins and keeps the focus, no button acts; then the card folds to a 36 px record over several frames (what is under
// it moving up with it), the focus on the record, an "always" record naming its scope; with reduced motion, or the
// window resized while it folds, the record at once; a failed send shows its reason under the buttons, read with
// them, and a retry works; a question answers from a suggestion, from Enter (Shift+Enter adds a line, kept in the
// record) or Skip, and its record reads "question → answer" (the arrow turned in RTL, not read); the same requests
// asked again are said again; at 390 px nothing runs out of the card and a long "always" button wraps; the four
// themes (contrast of the title, the time, the description and a record) and forced colours.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/requests.spec.mjs; or by hand on a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/requests -g 'the fold' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   themes' and forced colours' tests leave Q's theme and transparency out)
// covers: data, controls, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each motion setting and theme it went through); the checks are the suite's own lines,
// with the same names. Each test names its language, as the suite did, whatever E2E_LANG says. Forced colours,
// emulated in Chromium only, skips in the other engines. Fixed waits now waits for what they covered: 100 ms after
// Ask again, for the announcer to say something (it is emptied, then filled on a 100 ms timer); 150 ms after Enter,
// for the pressed button to be busy; 800 ms after the fold began, for the record with the fold over. Kept, each read
// during a motion on purpose: 40 ms and 60 ms into a fold (read, or resized, while it runs), and 80 ms after the
// resize, the bound for "the record at once"; and the 400 ms in the page over which the announcer's changes are
// recorded, so that a second announcement would show. The page errors of every test are checked together at the end
// of the run (line-reporter.mjs), in place of the suite's own "no page errors" lines.
import { test, check, skip, withQ, engine, pw, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

const PAINT = ['mode', 'hc', 'rt'];
/* the cards' own buttons, in Korean: every test pins lang=ko */
const A = words('ko-KR').agent;
/* WebKit on macOS moves Tab through text fields only; Alt+Tab goes through every control, as Safari's option does */
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';

const open = async (newPage, q = 'rm=1&lang=ko', width = 1280, ctxOpts = {}, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...ctxOpts });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/conversation`);
  await p.locator('[data-demo="requests"] .sg-request').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.locator('[data-demo="requests"]').scrollIntoViewIfNeeded();
  const demo = p.locator('[data-demo="requests"]');
  return { p, demo, approval: demo.locator('.sg-request').nth(0), question: demo.locator('.sg-request').nth(1) };
};
const named = (loc) => loc.evaluate((el) => el.getAttribute('aria-labelledby').split(' ').map((id) => document.getElementById(id).textContent).join(' '));

/* ---- the cards: shape, head, buttons, names; no focus taken; the announcer ---- */
test('the cards: shape, head, buttons, names; no focus taken; the announcer', async ({ newPage }) => {
  const { p, demo, approval, question } = await open(newPage);
  const shape = await approval.evaluate((c) => {
    const st = getComputedStyle(c), r = c.getBoundingClientRect(), head = c.querySelector('.sg-request__head');
    const dot = head.querySelector('.sg-statusdot').getBoundingClientRect(), time = head.querySelector('.sg-request__time').getBoundingClientRect();
    return { radius: st.borderTopLeftRadius, ring: /inset/.test(st.boxShadow) && /1px/.test(st.boxShadow), dot: Math.round(dot.left - r.left), timeEnd: Math.round(r.right - time.right), status: head.querySelector('.sg-statusdot').dataset.status, timer: head.querySelector('.sg-request__time').getAttribute('role') };
  });
  check('card: radius 16, a 1 px inset ring; the waiting mark 16 px in, the clock ending 16 px from the end, a timer',
    shape.radius === '16px' && shape.ring && shape.dot === 16 && shape.timeEnd === 16 && shape.status === 'waiting' && shape.timer === 'timer', JSON.stringify(shape));
  check('card: groups named by their arrival word and title', (await named(approval)) === '승인 필요: main에 push' && (await named(question)) === '응답 필요: 릴리스 노트는 어느 버전으로 쓸까요?', `${await named(approval)} | ${await named(question)}`);
  const buttons = await approval.locator('.sg-request__actions button').allTextContents();
  check('approval: Allow once, Always allow with its scope, Deny', JSON.stringify(buttons) === JSON.stringify(['한 번 허용', '이 저장소의 git push 항상 허용', '거부']), JSON.stringify(buttons));
  const q = await question.evaluate((c) => ({ sugg: [...c.querySelectorAll('.sg-request__suggestions button')].map((x) => x.textContent), field: c.querySelector('textarea').labels[0]?.textContent, send: c.querySelector('.sg-request__actions button').disabled }));
  check('question: suggestions, a labelled field, Send off while blank', JSON.stringify(q) === JSON.stringify({ sugg: ['1.2.1', '1.3.0'], field: '답변', send: true }), JSON.stringify(q));
  /* new requests: no focus taken, the page's announcer says them once */
  await hook(demo, 'button', 'ask-again').click();
  await pw.until(p, () => document.querySelector('[data-demo="requests"] [data-announcer]').textContent !== '');
  /* (a click focuses the button in Chromium and Firefox; not in WebKit, where the focus stays on the page) */
  const after = await p.evaluate(() => ({ inCard: !!document.activeElement?.closest('.sg-request'), said: document.querySelector('[data-demo="requests"] [data-announcer]').textContent }));
  check('asked again: no card takes the focus, the announcer says both requests', !after.inCard && after.said === '승인 필요: main에 push. 응답 필요: 릴리스 노트는 어느 버전으로 쓸까요?', JSON.stringify(after));
  /* asked again with the same words: the announcer is emptied first, so they are said again */
  const texts = await demo.evaluate((d) => new Promise((res) => { const live = d.querySelector('[data-announcer]'), seen = []; const mo = new MutationObserver(() => seen.push(live.textContent)); mo.observe(live, { childList: true, characterData: true, subtree: true }); d.querySelector('button[data-case="ask-again"]').click(); setTimeout(() => { mo.disconnect(); res(seen); }, 400); }));
  check('asked again with the same words: said again', texts.length >= 2 && texts[0] === '' && texts.at(-1).startsWith('승인 필요'), JSON.stringify(texts));
});

/* ---- keyboard: a decision sent, the focus kept, then the record has it ---- */
test('keyboard: a decision sent, the focus kept, then the record has it', async ({ newPage }) => {
  const { p, approval } = await open(newPage);
  await approval.locator('.sg-request__actions button').first().focus();
  await p.keyboard.press(TAB);
  const second = await p.evaluate(() => document.activeElement?.textContent);
  await p.keyboard.press('Enter');
  await pw.until(p, () => !!document.querySelector('[data-demo="requests"] .sg-request .sg-request__actions button[aria-busy="true"]'));
  const sending = await approval.evaluate((c) => [...c.querySelectorAll('.sg-request__actions button')].map((x) => [x.getAttribute('aria-busy'), x.getAttribute('aria-disabled'), x === document.activeElement]));
  check('sending: the pressed button spins and keeps the focus, the others held', JSON.stringify(sending) === JSON.stringify([[null, 'true', false], ['true', 'true', true], [null, 'true', false]]) && second === '이 저장소의 git push 항상 허용', JSON.stringify({ second, sending }));
  const y0 = await p.evaluate(() => scrollY);
  await p.keyboard.press('Enter');
  await approval.locator('.sg-request__verdict').waitFor();
  const rec = await approval.evaluate((c) => ({ text: c.textContent, focused: c === document.activeElement, visible: c.matches(':focus-visible'), h: Math.round(c.getBoundingClientRect().height), role: c.getAttribute('role'), name: c.getAttribute('aria-labelledby').split(' ').map((id) => document.getElementById(id).textContent).join(' ') }));
  check('decided: a 36 px record naming the scope, with the focus (shown), a group named by its parts', JSON.stringify(rec) === JSON.stringify({ text: '항상 허용함: 이 저장소의 git push, ·main에 push', focused: true, visible: true, h: 36, role: 'group', name: '항상 허용함: 이 저장소의 git push main에 push' }), JSON.stringify(rec));
  check('decided: the page did not scroll to the record', (await p.evaluate(() => scrollY)) === y0);
  check('decided: a second Enter while sending did not decide twice', (await approval.locator('.sg-request__verdict').textContent()) === '항상 허용함: 이 저장소의 git push');
});

/* ---- the fold: from the card's height to the record's over several frames, what is under it moving with it; with
   reduced motion at once ---- */
for (const rm of [false, true]) test(`the fold${rm ? ', reduced motion' : ''}`, async ({ newPage }) => {
  const { approval } = await open(newPage, rm ? 'rm=1&lang=ko' : 'lang=ko');
  const fold = await approval.evaluate((card) => new Promise((res) => {
    const next = card.parentElement.children[1], y0 = next.getBoundingClientRect().top, h0 = card.getBoundingClientRect().height;
    card.querySelector('.sg-request__actions .sg-button--plain').click();
    const hs = [], ys = [], t0 = performance.now();
    const f = () => {
      hs.push(Math.round(card.getBoundingClientRect().height * 10) / 10); ys.push(Math.round(next.getBoundingClientRect().top - y0));
      /* until it rests (a slow machine takes longer: one CPU, WebKit on Linux) */
      if (performance.now() - t0 < 10_000 && (!card.classList.contains('sg-request--record') || card.getAttribute('style') || performance.now() - t0 < 600)) requestAnimationFrame(f);
      else { const i = hs.findIndex((h) => h < h0 - 0.5); res({ h0: Math.round(h0), steps: hs.slice(i, i + 40).filter((h, k, a) => k === 0 || h !== a[k - 1]), moved: ys.slice(i, i + 40).filter((y, k, a) => k === 0 || y !== a[k - 1]), end: hs.at(-1), style: card.getAttribute('style') ?? '' }); }
    };
    requestAnimationFrame(f);
  }));
  /* down all the way to the record's height (the smooth spring may then settle a fraction of a pixel round it) */
  const land = fold.steps.findIndex((h) => h <= 36.5);
  const down = land > 0 && fold.steps.slice(0, land + 1).every((h, k, a) => k === 0 || h <= a[k - 1]);
  if (rm) check('reduced motion: the record at once', fold.steps.length === 1 && fold.end === 36, JSON.stringify(fold));
  else check('fold: the card folds to the record over several frames, never past it, the card under it moving up with it',
    fold.h0 > 150 && fold.steps.length >= 4 && down && fold.end === 36 && Math.min(...fold.steps) >= 35.5 && fold.moved.length >= 4 && fold.moved.at(-1) === 36 - fold.h0 && fold.style === '', JSON.stringify(fold));
});

/* ---- resized while it sends: the fold starts from the height the card has then; reduced motion turned on while it
   folds: the record at once ---- */
test('resized while it sends; reduced motion turned on while it folds', async ({ newPage }) => {
  const { p, demo, approval } = await open(newPage, 'lang=ko');
  /* the card's height in every frame until the fold writes its own, from before the answer is sent: the last one is
     what the fold must start from. (One reading right after the resize could come before the page had the new width.) */
  await approval.evaluate((c) => {
    const SEND = 800;   /* ms, pages/conversation.tsx */
    /* the demo's send (a timer) held until the card has been drawn at the new width, however long that takes */
    const timer = window.setTimeout;
    window.setTimeout = (f, ms, ...a) => { if (ms !== SEND) return timer(f, ms, ...a); window.setTimeout = timer; window.__send = () => f(...a); return 0; };
    const seen = []; window.__fold = null; window.__seen = seen;
    const add = () => { const h = +c.getBoundingClientRect().height.toFixed(1), l = seen.at(-1); if (l?.w === innerWidth && l.h === h) l.frames++; else seen.push({ w: innerWidth, h, frames: 1 }); };
    const mo = new MutationObserver(() => { if (c.style.height) { mo.disconnect(); window.__fold = { first: parseFloat(c.style.height), seen }; } });
    mo.observe(c, { attributes: true, attributeFilter: ['style'] });
    const f = () => { if (window.__fold) return; add(); requestAnimationFrame(f); }; add(); requestAnimationFrame(f);
  });
  await approval.getByRole('button', { name: A.approval.deny }).click();
  await p.setViewportSize({ width: 390, height: 900 });
  await pw.until(p, () => { const l = window.__seen.at(-1); return l.w === 390 && l.frames >= 3; }, undefined, { max: 5000 });
  await p.evaluate(() => window.__send());
  await pw.until(p, () => !!window.__fold, undefined, { max: 5000 });
  const start = await p.evaluate(() => window.__fold), last = start?.seen.at(-1);
  check('resized while sending: the fold starts at the height the card has now', last?.w === 390 && Math.abs(last.h - start.seen[0].h) > 1 && Math.abs(start.first - last.h) <= 1, JSON.stringify(start));
  /* the decision sent and its fold over before the requests are asked again */
  await pw.until(p, () => { const c = document.querySelector('[data-demo="requests"] .sg-request'); return !!c.querySelector('.sg-request__verdict') && !c.getAttribute('style'); }, undefined, { max: 5000 });
  await hook(demo, 'button', 'ask-again').click();
  await approval.getByRole('button', { name: A.approval.deny }).click();
  await approval.locator('.sg-request__verdict').waitFor();
  await p.waitForTimeout(40);   // fixed: a moment into the fold, read while it runs
  const mid = await approval.evaluate((c) => !!c.style.height);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  /* within the next two frames (frames are slow on one CPU: counted, not timed) */
  const st = await approval.evaluate((c) => new Promise((res) => { let n = 0; const f = () => { n++; if (c.getAttribute('style') && n < 3) requestAnimationFrame(f); else res({ frames: n, h: Math.round(c.getBoundingClientRect().height), style: c.getAttribute('style') ?? '' }); }; requestAnimationFrame(f); }));
  check('reduced motion turned on while folding: the record within two frames, no styles left', mid && st.h === 36 && st.style === '' && st.frames <= 2, JSON.stringify({ mid, ...st }));
});

/* ---- the window resized while it folds: the record at once, where it now is ---- */
test('the window resized while it folds', async ({ newPage }) => {
  const { p, approval } = await open(newPage, 'lang=ko');
  await approval.locator('.sg-request__actions .sg-button--plain').click();
  await approval.locator('.sg-request__verdict').waitFor();
  await p.waitForTimeout(60);   // fixed: a moment into the fold, resized while it runs
  await p.setViewportSize({ width: 1000, height: 900 });
  await p.waitForTimeout(80);   // fixed: the record "at once": read this soon after the resize, not when the fold ends
  const st = await approval.evaluate((c) => ({ h: Math.round(c.getBoundingClientRect().height), style: c.getAttribute('style') ?? '' }));
  check('resized while folding: the record at once, no styles left', st.h === 36 && st.style === '', JSON.stringify(st));
});

/* ---- a failed send: the reason under the buttons, read with them; a retry works ---- */
test('a failed send: the reason under the buttons, a retry', async ({ newPage }) => {
  const { demo, approval } = await open(newPage);
  await demo.getByRole('switch').click();
  await approval.getByRole('button', { name: A.approval.deny }).click();
  await approval.locator('.sg-request__error').waitFor();
  const err = await approval.evaluate((c) => { const e = c.querySelector('.sg-request__error'); return { text: e.textContent, read: [...c.querySelectorAll('.sg-request__actions button')].every((x) => x.getAttribute('aria-describedby') === e.id), held: [...c.querySelectorAll('.sg-request__actions button')].some((x) => x.getAttribute('aria-disabled') === 'true') }; });
  check('failed: the reason under the buttons, read with each, the buttons working', err.text === '에이전트에 연결하지 못했습니다. 다시 시도하세요.' && err.read && !err.held, JSON.stringify(err));
  await approval.getByRole('button', { name: A.approval.once }).click();
  await approval.locator('.sg-request__verdict').waitFor();
  check('failed: a retry decides', (await approval.textContent()) === '한 번 허용함, ·main에 push');
});

/* ---- a question: Shift+Enter adds a line, Enter sends; Skip; a suggestion ---- */
test('a question: Shift+Enter, Enter, Skip, a suggestion', async ({ newPage }) => {
  const { p, demo, question } = await open(newPage);
  const field = question.locator('textarea');
  await field.click();
  await p.keyboard.type('feature');
  await p.keyboard.press('Shift+Enter');
  await p.keyboard.type('requests');
  const twoLines = await field.inputValue();
  await p.keyboard.press('Enter');
  await question.locator('.sg-request__answer').waitFor();
  const rec = await question.evaluate((c) => ({ text: c.textContent, focused: c === document.activeElement, arrow: c.querySelector('.sg-request__sep').getAttribute('aria-hidden'), h: Math.round(c.getBoundingClientRect().height) }));
  check('question: Shift+Enter adds a line, Enter sends it; the record "question → answer" keeps its lines, the arrow not read, the focus on it',
    twoLines === 'feature\nrequests' && rec.text === '릴리스 노트는 어느 버전으로 쓸까요?, →feature\nrequests' && rec.focused && rec.arrow === 'true' && rec.h === 54, JSON.stringify({ twoLines, rec }));
  /* right to left: the arrow points the other way */
  const rtl = await demo.evaluate((d) => { d.dir = 'rtl'; return getComputedStyle(d.querySelectorAll('.sg-request')[1].querySelector('.sg-request__sep')).transform; });
  check('question: in RTL the arrow points the reading way (turned)', /^matrix\(-1, 0, 0, 1/.test(rtl), rtl);
  await demo.evaluate((d) => { d.dir = ''; });
  await hook(demo, 'button', 'ask-again').click();
  await question.getByRole('button', { name: A.question.skip }).click();
  await question.locator('.sg-request__answer').waitFor();
  check('question: Skip leaves "→ 건너뜀" with the not-run mark', (await question.textContent()) === '릴리스 노트는 어느 버전으로 쓸까요?, →건너뜀' && (await question.locator('.sg-statusdot').getAttribute('data-status')) === 'skipped');
  await hook(demo, 'button', 'ask-again').click();
  await question.getByRole('button', { name: '1.3.0' }).click();
  await question.locator('.sg-request__answer').waitFor();
  check('question: a suggestion answers at once', (await question.textContent()) === '릴리스 노트는 어느 버전으로 쓸까요?, →1.3.0');
});

/* ---- 390 px ---- */
test('390 px', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 'rm=1&lang=ko', 390);
  const fit = await demo.evaluate((d) => [...d.querySelectorAll('.sg-request')].every((c) => { const r = c.getBoundingClientRect(); return [...c.querySelectorAll('*')].every((x) => { const q = x.getBoundingClientRect(); return q.width === 0 || x.matches('.sg-visually-hidden, .sg-visually-hidden *') || (q.left >= r.left - 0.5 && q.right <= r.right + 0.5); }); }));
  const long = await demo.evaluate((d) => { const t = d.querySelector('.sg-request__title'); t.lastChild.textContent = '저장소의 main 브랜치에 지금까지의 모든 변경을 한꺼번에 push하고 태그도 함께 올리기'; const c = t.closest('.sg-request'), r = c.getBoundingClientRect(), tm = c.querySelector('.sg-request__time').getBoundingClientRect(), tr = t.getBoundingClientRect(); return { wraps: tr.height > 30, clockInside: tm.right <= r.right - 15.5, apart: tm.left >= tr.right }; });
  check('390 px: everything inside its card', fit);
  check('390 px: a long title wraps beside the clock', long.wraps && long.clockInside && long.apart, JSON.stringify(long));
  /* a long scope: the button grows and shows all of it (the Korean verb at its end too), inside the card */
  const scope = await demo.evaluate((d) => { const b = d.querySelectorAll('.sg-request__actions button')[1], sp = b.querySelector('span'); sp.textContent = '이 조직의 모든 저장소와 보호된 릴리스 브랜치에 대한 git push 항상 허용'; const r = b.getBoundingClientRect(), c = b.closest('.sg-request').getBoundingClientRect(); return { h: Math.round(r.height), clipped: sp.scrollWidth > sp.clientWidth + 1, inside: r.right <= c.right - 15.5, end: sp.getClientRects().length }; });
  check('390 px: a long "always" button wraps, all of it shown, inside the card', scope.h > 44 && !scope.clipped && scope.inside, JSON.stringify(scope));
  check('390 px: no horizontal page scroll', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
});

/* ---- the four themes: contrast of the title, the time, the description and a record's words ---- */
for (const [mode, q] of [['light', 'mode=light'], ['dark', 'mode=dark'], ['light hc', 'mode=light&hc=1'], ['dark hc', 'mode=dark&hc=1']]) test(`the theme ${mode}`, async ({ newPage }) => {
  const { demo, approval } = await open(newPage, `rm=1&lang=ko&${q}`, 1280, {}, PAINT);
  const ratios = async () => demo.evaluate((d) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
    const rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const x = g.getImageData(0, 0, 1, 1).data; return [x[0], x[1], x[2], x[3] / 255]; };
    const lum = ([r, gg, bb]) => [r, gg, bb].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgOf = (e) => { for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3] > 0.99) return c; } return [255, 255, 255, 1]; };
    const ratio = (e) => { const f = rgb(getComputedStyle(e).color), bg = bgOf(e); const mix = f.map((v, i) => (i < 3 ? v * f[3] + bg[i] * (1 - f[3]) : 1)); const [a, z] = [lum(mix), lum(bg)].sort((x, y) => y - x); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
    const pick = (s) => d.querySelector(s);
    return [pick('.sg-request__title'), pick('.sg-request__time'), pick('.sg-request__desc'), pick('.sg-request__subject')].map((e) => (e ? ratio(e) : null));
  });
  const card = await ratios();
  await approval.getByRole('button', { name: A.approval.deny }).click();
  await approval.locator('.sg-request__subject').waitFor();
  const rec = (await ratios())[3];
  const hc = mode.includes('hc'), min = hc ? 7 : 4.5;
  check(`${mode}: a title 7:1; the time, a description and a record's subject ${min}:1`, card[0] >= 7 && card[1] >= min && card[2] >= min && rec >= min, JSON.stringify({ card, rec }));
});

/* ---- forced colours (emulated in Chromium): the card keeps its edge ---- */
test('forced colours', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours: the card outlined', `${engine} does not emulate forced colours here`);
  const { approval } = await open(newPage, 'rm=1&lang=ko', 1280, { forcedColors: 'active' }, PAINT);
  const fc = await approval.evaluate((c) => { const st = getComputedStyle(c); return { style: st.outlineStyle, width: st.outlineWidth }; });
  check('forced colours: the card outlined', fc.style === 'solid' && fc.width === '1px', JSON.stringify(fc));
});

