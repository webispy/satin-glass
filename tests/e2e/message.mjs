// Message (#13) on the docs "Conversation" page ("대화"): the person's bubble at the inline end (at most 80 % of the
// column, the neutral fill, 16 px corners; an opaque surface with a hairline in high contrast and with reduced
// transparency), an answer across the column, a notice centred; long words kept inside the bubble at 390 px; the
// articles named by who and when; actions always shown, their first glyph in line with the text, reached by Tab, a
// pressed one filled also under the pointer; Retry sends again; copy says so; right to left; forced colours.
// usage: node tests/e2e/message.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: data, css
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

const open = async (q = '', width = 1280, opts = {}) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, ...(engine === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}), ...opts });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && (m.location()?.url ?? '').includes('localhost')) errs.push(m.text()); });
  await p.goto(`${pw.ORIGIN}/?rm=1&${q}#/conversation`);
  const demo = p.locator('[data-demo="messages"]');
  await demo.locator('article').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, ctx, demo, errs };
};
const tok = (el, name, prop = 'backgroundColor') => { const s = document.createElement('span'); s.style[prop] = `var(${name})`; el.append(s); const v = getComputedStyle(s)[prop]; s.remove(); return v; };

{
  const { p, ctx, demo, errs } = await open('lang=ko');
  const lay = await demo.evaluate((d, src) => {
    const tok = new Function(`return (${src})`)();
    const [sys, user, asst, user2] = d.querySelectorAll('article'), r = (e) => e.getBoundingClientRect();
    const col = r(user), bubble = user.querySelector('.sg-message__bubble'), bs = getComputedStyle(bubble);
    const name = (a) => a.getAttribute('aria-labelledby').split(' ').map((id) => document.getElementById(id).textContent).join(', ');
    return {
      end: Math.abs(r(bubble).right - col.right) < 1, maxW: Math.abs(r(user2.querySelector('.sg-message__bubble')).width - Math.min(col.width * 0.8, 35 * 16)) < 1,
      fill: bs.backgroundColor === tok(user, '--sg-fill'), radius: bs.borderTopLeftRadius,
      answer: Math.abs(r(asst.querySelector('.sg-message__body')).width - r(asst).width) < 1,
      notice: Math.abs((r(sys.querySelector('.sg-message__notice-text')).left + r(sys.querySelector('.sg-message__notice-text')).right) / 2 - (col.left + col.right) / 2) < 2,
      names: [name(sys), name(user), name(asst), name(user2)],
    };
  }, tok.toString());
  ok('user: a bubble at the end, the neutral fill, 16 px corners, a long one min(80% of the column, 35rem) wide', lay.end && lay.maxW && lay.fill && lay.radius === '16px', JSON.stringify(lay));
  ok('assistant across the column; notice centred', lay.answer && lay.notice, JSON.stringify(lay));
  /* the names as assistive technology computes them */
  const named = await Promise.all(['시스템 오전 10:40', '나 오전 10:41', '어시스턴트 오전 10:42', '나 오전 10:43'].map((n) => demo.getByRole('article', { name: n, exact: true }).count()));
  ok('articles named by who and when', named.every((c) => c === 1), JSON.stringify({ named, ids: lay.names }));

  /* actions: shown without hover; an answer's first glyph in line with its text's start, the person's last glyph with
     the bubble's text end (14 px inside it) */
  const act = await demo.evaluate((d) => {
    const [, , a, u] = d.querySelectorAll('article'), g = a.querySelector('[role="group"]'), svg = g.querySelector('svg'), text = a.querySelector('.sg-message__body p');
    const range = document.createRange(); range.selectNodeContents(text); const first = range.getClientRects()[0];
    const usvg = [...u.querySelectorAll('[role="group"] svg')].pop(), bub = u.querySelector('.sg-message__bubble').getBoundingClientRect();
    return [getComputedStyle(g).visibility, getComputedStyle(g).opacity, +(svg.getBoundingClientRect().left - first.left).toFixed(2), +(bub.right - 14 - usvg.getBoundingClientRect().right).toFixed(2)];
  });
  ok('actions shown without hover, the glyphs in line with the text edges', act[0] === 'visible' && act[1] === '1' && Math.abs(act[2]) <= 0.5 && Math.abs(act[3]) <= 0.5, JSON.stringify(act));
  /* Tab reaches them: from the answer's last link-free text, the copy button is next */
  await demo.locator('article').nth(2).evaluate((a) => { a.tabIndex = -1; a.focus(); });
  /* WebKit moves to buttons with Alt+Tab (its Tab skips them by default) */
  await p.keyboard.press(engine === 'webkit' ? 'Alt+Tab' : 'Tab');
  const tabbed = await p.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  ok('Tab reaches the actions', tabbed === '호출 보기', String(tabbed));
  /* the turn shown in detail: aria-current and a visible check, from the Show calls button */
  await demo.getByRole('button', { name: '호출 보기' }).click();
  const cur = await demo.locator('article').nth(2).evaluate((a) => { const c = a.querySelector('.sg-message__check'); return [a.getAttribute('aria-current'), c && c.getBoundingClientRect().width > 0, a.querySelector('.sg-message__extra')?.textContent]; });
  ok('selected: aria-current, a check; meta under the answer', cur[0] === 'true' && cur[1] && cur[2] === '모델 호출 3회 · 12초', JSON.stringify(cur));

  /* feedback: pressed is filled, also under the pointer */
  const up = demo.getByRole('button', { name: '좋은 답변' });
  /* read once the button's colour transitions have ended */
  const settle = () => up.evaluate((x) => Promise.all(x.getAnimations().map((a) => a.finished)));
  await up.click(); await p.mouse.move(0, 0); await settle();
  const pressed = await up.evaluate((x, src) => { const tok = new Function(`return (${src})`)(); return [x.getAttribute('aria-pressed'), getComputedStyle(x).backgroundColor === tok(x, '--sg-fill-strong')]; }, tok.toString());
  await up.hover(); await settle();
  const hovered = await up.evaluate((x, src) => { const tok = new Function(`return (${src})`)(); return getComputedStyle(x).backgroundColor === tok(x, '--sg-fill-strong'); }, tok.toString());
  ok('feedback: pressed is filled, also under the pointer', pressed[0] === 'true' && pressed[1] && hovered, JSON.stringify({ pressed, hovered }));

  /* copy (Chromium has the permission) */
  if (engine === 'chromium') {
    await demo.getByRole('button', { name: '메시지 복사' }).click();
    await p.waitForFunction(() => [...document.querySelectorAll('[data-demo="messages"] [role=status]')].some((s) => s.textContent === '복사했습니다'));
    const clip = await p.evaluate(() => navigator.clipboard.readText());
    ok('copy: the given Markdown copied exactly, and said', clip === '리치 텍스트에는 **`Prose`**를 쓰세요. 넓은 표는 래퍼 안에서 스크롤되어 페이지가 넓어지지 않습니다.', clip);
  }

  /* Retry: sending, then sent (the line goes) */
  await demo.getByRole('button', { name: '다시 시도' }).click();
  const sending = await demo.locator('article').nth(3).evaluate((a) => [a.dataset.status, a.querySelector('.sg-message__status')?.textContent]);
  await p.waitForFunction(() => !document.querySelectorAll('[data-demo="messages"] article')[3].hasAttribute('data-status'), null, { timeout: 4000 });
  ok('Retry: "보내는 중", then sent', sending[0] === 'sending' && sending[1] === '보내는 중', JSON.stringify(sending));
  ok('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

{
  const { p, ctx, demo, errs } = await open('lang=ko', 390);
  const fit = await demo.evaluate((d) => [...d.querySelectorAll('.sg-message__bubble')].every((x) => { const r = x.getBoundingClientRect(), a = x.closest('article').getBoundingClientRect(); return r.left >= a.left - 0.5 && r.right <= a.right + 0.5 && x.scrollWidth <= x.clientWidth + 1; }));
  ok('390 px: a long link stays inside its bubble; no page scroll', fit && await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), String(fit));
  ok('390 px: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

{
  const { ctx, demo, errs } = await open('lang=ko');
  const rtl = await demo.evaluate((d) => new Promise((done) => {
    d.setAttribute('dir', 'rtl');
    requestAnimationFrame(() => { const u = d.querySelectorAll('article')[1], bub = u.querySelector('.sg-message__bubble'); const res = Math.abs(bub.getBoundingClientRect().left - u.getBoundingClientRect().left) < 1; d.removeAttribute('dir'); done(res); });
  }));
  ok('right to left: the bubble at the left end', rtl);
  ok('right to left: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* high contrast and reduced transparency: an opaque surface with a hairline */
for (const q of ['mode=light&hc=1', 'mode=dark&hc=1', 'rt=1']) {
  const { ctx, demo, errs } = await open(`lang=en&${q}`);
  const c = await demo.evaluate((d, src) => { const tok = new Function(`return (${src})`)(); const x = d.querySelector('.sg-message__bubble'); return [getComputedStyle(x).backgroundColor === tok(x, '--sg-surface'), getComputedStyle(x).boxShadow.includes('inset')]; }, tok.toString());
  ok(`${q}: the bubble an opaque surface with a hairline`, c.every(Boolean), JSON.stringify(c));
  ok(`${q}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

if (engine === 'chromium') {
  const { p, ctx, demo, errs } = await open('lang=ko', 1280, { forcedColors: 'active' });
  const fc = await demo.evaluate((d) => getComputedStyle(d.querySelector('.sg-message__bubble')).borderTopStyle);
  ok('forced colours: the bubble has a border', fc === 'solid', fc);
  const up = demo.getByRole('button', { name: '좋은 답변' });
  await up.click(); await p.mouse.move(0, 0); await up.evaluate((x) => Promise.all(x.getAnimations().map((a) => a.finished)));
  const sys = await up.evaluate((x) => { const s = document.createElement('span'); s.style.background = 'Highlight'; s.style.color = 'HighlightText'; s.style.forcedColorAdjust = 'none'; document.body.append(s); const want = [getComputedStyle(s).backgroundColor, getComputedStyle(s).color]; s.remove(); return [x.getAttribute('aria-pressed'), getComputedStyle(x).backgroundColor === want[0], getComputedStyle(x).color === want[1]]; });
  ok('forced colours: a pressed feedback button in Highlight and HighlightText', sys[0] === 'true' && sys[1] && sys[2], JSON.stringify(sys));
  ok('forced colours: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await b.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
