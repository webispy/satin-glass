// ApprovalRequest and QuestionRequest (#20) on the docs "Conversation" page ("승인 요청과 질문"): an outlined card
// (radius 16, a 1 px separator) named by its arrival word and title, the waiting mark at the start of its head and how
// long it has waited at the end; Allow once, Always allow with its scope, Deny; the card takes no focus when it
// arrives, and the page's announcer says a new request once; a press sends (0.8 s in the demo): the pressed button
// spins and keeps the focus, no button acts; then the card folds to a 36 px record over several frames (what is under
// it moving up with it), the focus on the record, an "always" record naming its scope; with reduced motion, or the
// window resized while it folds, the record at once; a failed send shows its reason under the buttons, read with them,
// and a retry works; a question answers from a suggestion, from Enter (Shift+Enter adds a line, kept in the record) or
// Skip, and its record reads "question → answer" (the arrow turned in RTL, not read); the same requests asked again are
// said again; at 390 px nothing runs out of the card and a long "always" button wraps; the four themes (contrast of
// the title, the time, the description and a record) and forced colours.
// usage: node tests/e2e/requests.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: data, controls, css
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
/* WebKit on macOS moves Tab through text fields only; Alt+Tab goes through every control, as Safari's option does */
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

const open = async (q = 'rm=1&lang=ko', width = 1280, ctxOpts = {}) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, ...ctxOpts });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${pw.GALLERY}/?${q}#/conversation`);
  await p.locator('[data-demo="requests"] .sg-request').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.locator('[data-demo="requests"]').scrollIntoViewIfNeeded();
  const demo = p.locator('[data-demo="requests"]');
  return { p, ctx, errs, demo, approval: demo.locator('.sg-request').nth(0), question: demo.locator('.sg-request').nth(1) };
};
const named = (loc) => loc.evaluate((el) => el.getAttribute('aria-labelledby').split(' ').map((id) => document.getElementById(id).textContent).join(' '));

/* ---- the cards: shape, head, buttons, names; no focus taken; the announcer ---- */
{
  const { p, ctx, errs, demo, approval, question } = await open();
  const shape = await approval.evaluate((c) => {
    const st = getComputedStyle(c), r = c.getBoundingClientRect(), head = c.querySelector('.sg-request__head');
    const dot = head.querySelector('.sg-statusdot').getBoundingClientRect(), time = head.querySelector('.sg-request__time').getBoundingClientRect();
    return { radius: st.borderTopLeftRadius, ring: /inset/.test(st.boxShadow) && /1px/.test(st.boxShadow), dot: Math.round(dot.left - r.left), timeEnd: Math.round(r.right - time.right), status: head.querySelector('.sg-statusdot').dataset.status, timer: head.querySelector('.sg-request__time').getAttribute('role') };
  });
  ok('card: radius 16, a 1 px inset ring; the waiting mark 16 px in, the clock ending 16 px from the end, a timer',
    shape.radius === '16px' && shape.ring && shape.dot === 16 && shape.timeEnd === 16 && shape.status === 'waiting' && shape.timer === 'timer', JSON.stringify(shape));
  ok('card: groups named by their arrival word and title', (await named(approval)) === '승인 필요: main에 push' && (await named(question)) === '응답 필요: 어느 브랜치에 push할까요?', `${await named(approval)} | ${await named(question)}`);
  const buttons = await approval.locator('.sg-request__actions button').allTextContents();
  ok('approval: Allow once, Always allow with its scope, Deny', JSON.stringify(buttons) === JSON.stringify(['한 번 허용', '이 저장소의 git push 항상 허용', '거부']), JSON.stringify(buttons));
  const q = await question.evaluate((c) => ({ sugg: [...c.querySelectorAll('.sg-request__suggestions button')].map((x) => x.textContent), field: c.querySelector('textarea').labels[0]?.textContent, send: c.querySelector('.sg-request__actions button').disabled }));
  ok('question: suggestions, a labelled field, Send off while blank', JSON.stringify(q) === JSON.stringify({ sugg: ['main', 'release/1.2'], field: '답변', send: true }), JSON.stringify(q));
  /* new requests: no focus taken, the page's announcer says them once */
  await demo.getByRole('button', { name: '다시 묻기' }).click();
  await p.waitForTimeout(100);
  /* (a click focuses the button in Chromium and Firefox; not in WebKit, where the focus stays on the page) */
  const after = await p.evaluate(() => ({ inCard: !!document.activeElement?.closest('.sg-request'), said: document.querySelector('[data-demo="requests"] [data-announcer]').textContent }));
  ok('asked again: no card takes the focus, the announcer says both requests', !after.inCard && after.said === '승인 필요: main에 push. 응답 필요: 어느 브랜치에 push할까요?', JSON.stringify(after));
  /* asked again with the same words: the announcer is emptied first, so they are said again */
  const texts = await demo.evaluate((d) => new Promise((res) => { const live = d.querySelector('[data-announcer]'), seen = []; const mo = new MutationObserver(() => seen.push(live.textContent)); mo.observe(live, { childList: true, characterData: true, subtree: true }); [...d.querySelectorAll('button')].find((x) => x.textContent === '다시 묻기').click(); setTimeout(() => { mo.disconnect(); res(seen); }, 400); }));
  ok('asked again with the same words: said again', texts.length >= 2 && texts[0] === '' && texts.at(-1).startsWith('승인 필요'), JSON.stringify(texts));
  ok('cards: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---- keyboard: a decision sent, the focus kept, then the record has it ---- */
{
  const { p, ctx, errs, approval } = await open();
  await approval.locator('.sg-request__actions button').first().focus();
  await p.keyboard.press(TAB);
  const second = await p.evaluate(() => document.activeElement?.textContent);
  await p.keyboard.press('Enter');
  await p.waitForTimeout(150);
  const sending = await approval.evaluate((c) => [...c.querySelectorAll('.sg-request__actions button')].map((x) => [x.getAttribute('aria-busy'), x.getAttribute('aria-disabled'), x === document.activeElement]));
  ok('sending: the pressed button spins and keeps the focus, the others held', JSON.stringify(sending) === JSON.stringify([[null, 'true', false], ['true', 'true', true], [null, 'true', false]]) && second === '이 저장소의 git push 항상 허용', JSON.stringify({ second, sending }));
  const y0 = await p.evaluate(() => scrollY);
  await p.keyboard.press('Enter');
  await approval.locator('.sg-request__verdict').waitFor();
  const rec = await approval.evaluate((c) => ({ text: c.textContent, focused: c === document.activeElement, visible: c.matches(':focus-visible'), h: Math.round(c.getBoundingClientRect().height), role: c.getAttribute('role'), name: c.getAttribute('aria-labelledby').split(' ').map((id) => document.getElementById(id).textContent).join(' ') }));
  ok('decided: a 36 px record naming the scope, with the focus (shown), a group named by its parts', JSON.stringify(rec) === JSON.stringify({ text: '항상 허용함: 이 저장소의 git push, ·main에 push', focused: true, visible: true, h: 36, role: 'group', name: '항상 허용함: 이 저장소의 git push main에 push' }), JSON.stringify(rec));
  ok('decided: the page did not scroll to the record', (await p.evaluate(() => scrollY)) === y0);
  ok('decided: a second Enter while sending did not decide twice', (await approval.locator('.sg-request__verdict').textContent()) === '항상 허용함: 이 저장소의 git push');
  ok('keyboard: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---- the fold: from the card's height to the record's over several frames, what is under it moving with it; with
   reduced motion at once ---- */
for (const rm of [false, true]) {
  const { p, ctx, errs, approval } = await open(rm ? 'rm=1&lang=ko' : 'lang=ko');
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
  if (rm) ok('reduced motion: the record at once', fold.steps.length === 1 && fold.end === 36, JSON.stringify(fold));
  else ok('fold: the card folds to the record over several frames, never past it, the card under it moving up with it',
    fold.h0 > 150 && fold.steps.length >= 4 && down && fold.end === 36 && Math.min(...fold.steps) >= 35.5 && fold.moved.length >= 4 && fold.moved.at(-1) === 36 - fold.h0 && fold.style === '', JSON.stringify(fold));
  ok(`fold${rm ? ', reduced motion' : ''}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---- resized while it sends: the fold starts from the height the card has then; reduced motion turned on while it
   folds: the record at once ---- */
{
  const { p, ctx, errs, demo, approval } = await open('lang=ko');
  await approval.getByRole('button', { name: '거부' }).click();
  await p.setViewportSize({ width: 390, height: 900 });
  const start = await approval.evaluate((c) => new Promise((res) => {
    const h = c.getBoundingClientRect().height;
    const mo = new MutationObserver(() => { if (c.style.height) { mo.disconnect(); res({ card: Math.round(h), first: Math.round(parseFloat(c.style.height)) }); } });
    mo.observe(c, { attributes: true, attributeFilter: ['style'] });
  }));
  ok('resized while sending: the fold starts at the height the card has now', Math.abs(start.first - start.card) <= 1, JSON.stringify(start));
  await p.waitForTimeout(800);
  await demo.getByRole('button', { name: '다시 묻기' }).click();
  await approval.getByRole('button', { name: '거부' }).click();
  await approval.locator('.sg-request__verdict').waitFor();
  await p.waitForTimeout(40);
  const mid = await approval.evaluate((c) => !!c.style.height);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  /* within the next two frames (frames are slow on one CPU: counted, not timed) */
  const st = await approval.evaluate((c) => new Promise((res) => { let n = 0; const f = () => { n++; if (c.getAttribute('style') && n < 3) requestAnimationFrame(f); else res({ frames: n, h: Math.round(c.getBoundingClientRect().height), style: c.getAttribute('style') ?? '' }); }; requestAnimationFrame(f); }));
  ok('reduced motion turned on while folding: the record within two frames, no styles left', mid && st.h === 36 && st.style === '' && st.frames <= 2, JSON.stringify({ mid, ...st }));
  ok('sending and folding: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---- the window resized while it folds: the record at once, where it now is ---- */
{
  const { p, ctx, errs, approval } = await open('lang=ko');
  await approval.locator('.sg-request__actions .sg-button--plain').click();
  await approval.locator('.sg-request__verdict').waitFor();
  await p.waitForTimeout(60);
  await p.setViewportSize({ width: 1000, height: 900 });
  await p.waitForTimeout(80);
  const st = await approval.evaluate((c) => ({ h: Math.round(c.getBoundingClientRect().height), style: c.getAttribute('style') ?? '' }));
  ok('resized while folding: the record at once, no styles left', st.h === 36 && st.style === '', JSON.stringify(st));
  ok('resized: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---- a failed send: the reason under the buttons, read with them; a retry works ---- */
{
  const { p, ctx, errs, demo, approval } = await open();
  await demo.getByRole('switch').click();
  await approval.getByRole('button', { name: '거부' }).click();
  await approval.locator('.sg-request__error').waitFor();
  const err = await approval.evaluate((c) => { const e = c.querySelector('.sg-request__error'); return { text: e.textContent, read: [...c.querySelectorAll('.sg-request__actions button')].every((x) => x.getAttribute('aria-describedby') === e.id), held: [...c.querySelectorAll('.sg-request__actions button')].some((x) => x.getAttribute('aria-disabled') === 'true') }; });
  ok('failed: the reason under the buttons, read with each, the buttons working', err.text === '에이전트에 연결하지 못했습니다. 다시 시도하세요.' && err.read && !err.held, JSON.stringify(err));
  await approval.getByRole('button', { name: '한 번 허용' }).click();
  await approval.locator('.sg-request__verdict').waitFor();
  ok('failed: a retry decides', (await approval.textContent()) === '한 번 허용함, ·main에 push');
  ok('failed: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---- a question: Shift+Enter adds a line, Enter sends; Skip; a suggestion ---- */
{
  const { p, ctx, errs, demo, question } = await open();
  const field = question.locator('textarea');
  await field.click();
  await p.keyboard.type('feature');
  await p.keyboard.press('Shift+Enter');
  await p.keyboard.type('requests');
  const twoLines = await field.inputValue();
  await p.keyboard.press('Enter');
  await question.locator('.sg-request__answer').waitFor();
  const rec = await question.evaluate((c) => ({ text: c.textContent, focused: c === document.activeElement, arrow: c.querySelector('.sg-request__sep').getAttribute('aria-hidden'), h: Math.round(c.getBoundingClientRect().height) }));
  ok('question: Shift+Enter adds a line, Enter sends it; the record "question → answer" keeps its lines, the arrow not read, the focus on it',
    twoLines === 'feature\nrequests' && rec.text === '어느 브랜치에 push할까요?, →feature\nrequests' && rec.focused && rec.arrow === 'true' && rec.h === 54, JSON.stringify({ twoLines, rec }));
  /* right to left: the arrow points the other way */
  const rtl = await demo.evaluate((d) => { d.dir = 'rtl'; return getComputedStyle(d.querySelectorAll('.sg-request')[1].querySelector('.sg-request__sep')).transform; });
  ok('question: in RTL the arrow points the reading way (turned)', /^matrix\(-1, 0, 0, 1/.test(rtl), rtl);
  await demo.evaluate((d) => { d.dir = ''; });
  await demo.getByRole('button', { name: '다시 묻기' }).click();
  await question.getByRole('button', { name: '건너뛰기' }).click();
  await question.locator('.sg-request__answer').waitFor();
  ok('question: Skip leaves "→ 건너뜀" with the not-run mark', (await question.textContent()) === '어느 브랜치에 push할까요?, →건너뜀' && (await question.locator('.sg-statusdot').getAttribute('data-status')) === 'skipped');
  await demo.getByRole('button', { name: '다시 묻기' }).click();
  await question.getByRole('button', { name: 'release/1.2' }).click();
  await question.locator('.sg-request__answer').waitFor();
  ok('question: a suggestion answers at once', (await question.textContent()) === '어느 브랜치에 push할까요?, →release/1.2');
  ok('question: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---- 390 px ---- */
{
  const { p, ctx, errs, demo } = await open('rm=1&lang=ko', 390);
  const fit = await demo.evaluate((d) => [...d.querySelectorAll('.sg-request')].every((c) => { const r = c.getBoundingClientRect(); return [...c.querySelectorAll('*')].every((x) => { const q = x.getBoundingClientRect(); return q.width === 0 || x.matches('.sg-visually-hidden, .sg-visually-hidden *') || (q.left >= r.left - 0.5 && q.right <= r.right + 0.5); }); }));
  const long = await demo.evaluate((d) => { const t = d.querySelector('.sg-request__title'); t.lastChild.textContent = '저장소의 main 브랜치에 지금까지의 모든 변경을 한꺼번에 push하고 태그도 함께 올리기'; const c = t.closest('.sg-request'), r = c.getBoundingClientRect(), tm = c.querySelector('.sg-request__time').getBoundingClientRect(), tr = t.getBoundingClientRect(); return { wraps: tr.height > 30, clockInside: tm.right <= r.right - 15.5, apart: tm.left >= tr.right }; });
  ok('390 px: everything inside its card', fit);
  ok('390 px: a long title wraps beside the clock', long.wraps && long.clockInside && long.apart, JSON.stringify(long));
  /* a long scope: the button grows and shows all of it (the Korean verb at its end too), inside the card */
  const scope = await demo.evaluate((d) => { const b = d.querySelectorAll('.sg-request__actions button')[1], sp = b.querySelector('span'); sp.textContent = '이 조직의 모든 저장소와 보호된 릴리스 브랜치에 대한 git push 항상 허용'; const r = b.getBoundingClientRect(), c = b.closest('.sg-request').getBoundingClientRect(); return { h: Math.round(r.height), clipped: sp.scrollWidth > sp.clientWidth + 1, inside: r.right <= c.right - 15.5, end: sp.getClientRects().length }; });
  ok('390 px: a long "always" button wraps, all of it shown, inside the card', scope.h > 44 && !scope.clipped && scope.inside, JSON.stringify(scope));
  ok('390 px: no horizontal page scroll', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
  ok('390 px: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---- the four themes: contrast of the title, the time, the description and a record's words ---- */
for (const [mode, q] of [['light', 'mode=light'], ['dark', 'mode=dark'], ['light hc', 'mode=light&hc=1'], ['dark hc', 'mode=dark&hc=1']]) {
  const { ctx, errs, demo, approval } = await open(`rm=1&lang=ko&${q}`);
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
  await approval.getByRole('button', { name: '거부' }).click();
  await approval.locator('.sg-request__subject').waitFor();
  const rec = (await ratios())[3];
  const hc = mode.includes('hc'), min = hc ? 7 : 4.5;
  ok(`${mode}: a title 7:1; the time, a description and a record's subject ${min}:1`, card[0] >= 7 && card[1] >= min && card[2] >= min && rec >= min, JSON.stringify({ card, rec }));
  ok(`${mode}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---- forced colours (emulated in Chromium): the card keeps its edge ---- */
if (engine === 'chromium') {
  const { ctx, approval } = await open('rm=1&lang=ko', 1280, { forcedColors: 'active' });
  const fc = await approval.evaluate((c) => { const st = getComputedStyle(c); return { style: st.outlineStyle, width: st.outlineWidth }; });
  ok('forced colours: the card outlined', fc.style === 'solid' && fc.width === '1px', JSON.stringify(fc));
  await ctx.close();
}

await b.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
