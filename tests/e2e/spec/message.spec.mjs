// Message (#13) on the docs "Conversation" page ("대화"): the person's bubble at the inline end (at most 80 % of the
// column, the neutral fill, 16 px corners; an opaque surface with a hairline in high contrast and with reduced
// transparency), an answer across the column, a notice centred; long words kept inside the bubble at 390 px; the
// articles named by who and when; a selected turn's check (beside the actions when there is no author or meta line, in
// room the row keeps for it, so at the row's wrapping width selecting moves nothing; under the content when no action
// renders);
// actions always shown, their first glyph in line with the text, reached by Tab, a pressed one filled also under the
// pointer; Retry sends again; copy says so; right to left; forced colours.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/message.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/message -g 'threshold' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   tests that read a bubble's or a button's paint leave Q's theme and transparency out)
// covers: data, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each setting it went through); the checks are the suite's own lines, with the same names.
// Each test names its language, as the suite did, whatever E2E_LANG says. The suite had no fixed waits: it waits for
// what it reads, or for the button's transitions to finish. The page errors of every test are checked together at the
// end of the run (line-reporter.mjs), in place of the suite's own "no page errors" lines.
import { test, check, withQ, engine, skip, pw, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

/* the tests that find a built-in word pin lang=ko */
const W = words('ko-KR').message;

const PAINT = ['mode', 'hc', 'rt'];

const open = async (newPage, q = '', width = 1280, opts = {}, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...(engine === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}), ...opts });
  await p.goto(`${pw.GALLERY}/${withQ(`rm=1&${q}`, drop)}#/conversation`);
  const demo = p.locator('[data-demo="messages"]');
  await demo.locator('article').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, demo };
};
const tok = (el, name, prop = 'backgroundColor') => { const s = document.createElement('span'); s.style[prop] = `var(${name})`; el.append(s); const v = getComputedStyle(s)[prop]; s.remove(); return v; };

test('Korean page: layout, names, actions, selection, feedback, copy, Retry', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 'lang=ko', 1280, {}, PAINT);
  const lay = await demo.evaluate((d, src) => {
    const tok = new Function(`return (${src})`)();
    const [sys, user, asst, user2] = d.querySelectorAll('article'), r = (e) => e.getBoundingClientRect();
    const col = r(user), bubble = user.querySelector('.sg-message__bubble'), bs = getComputedStyle(bubble);
    const name = (a) => a.getAttribute('aria-labelledby').split(' ').map((id) => document.getElementById(id).textContent).join(', ');
    return {
      end: Math.abs(r(bubble).right - col.right) < 1, maxW: Math.abs(r(user2.querySelector('.sg-message__bubble')).width - Math.min(col.width * 0.8, 35 * 16)) < 1,
      fill: bs.backgroundColor === tok(user, '--sg-fill'), radius: bs.borderTopLeftRadius, type: `${bs.fontSize}/${bs.lineHeight}`,
      answer: Math.abs(r(asst.querySelector('.sg-message__body')).width - r(asst).width) < 1,
      notice: Math.abs((r(sys.querySelector('.sg-message__notice-text')).left + r(sys.querySelector('.sg-message__notice-text')).right) / 2 - (col.left + col.right) / 2) < 2,
      names: [name(sys), name(user), name(asst), name(user2)],
    };
  }, tok.toString());
  check('user: a bubble at the end, the neutral fill, 16 px corners, a long one min(80% of the column, 35rem) wide', lay.end && lay.maxW && lay.fill && lay.radius === '16px', JSON.stringify(lay));
  check('user: the bubble\'s text is callout, 15/22, as the type table gives chat bubbles (#302)', lay.type === '15px/22px', lay.type);
  check('assistant across the column; notice centred', lay.answer && lay.notice, JSON.stringify(lay));
  /* the names as assistive technology computes them */
  const named = await Promise.all(['시스템 오전 10:40', '나 오전 10:41', '어시스턴트 오전 10:42', '나 오전 10:43'].map((n) => demo.getByRole('article', { name: n, exact: true }).count()));
  check('articles named by who and when', named.every((c) => c === 1), JSON.stringify({ named, ids: lay.names }));

  /* actions: shown without hover; an answer's first glyph in line with its text's start, the person's last glyph with
     the bubble's end */
  const act = await demo.evaluate((d) => {
    const [, , a, u] = d.querySelectorAll('article'), g = a.querySelector('[role="group"]'), svg = g.querySelector('svg'), text = a.querySelector('.sg-message__body p');
    const range = document.createRange(); range.selectNodeContents(text); const first = range.getClientRects()[0];
    const usvg = [...u.querySelectorAll('[role="group"] svg')].pop(), bub = u.querySelector('.sg-message__bubble').getBoundingClientRect();
    return [getComputedStyle(g).visibility, getComputedStyle(g).opacity, +(svg.getBoundingClientRect().left - first.left).toFixed(2), +(bub.right - usvg.getBoundingClientRect().right).toFixed(2)];
  });
  check('actions shown without hover, the glyphs in line with the answer\'s text and the bubble\'s end', act[0] === 'visible' && act[1] === '1' && Math.abs(act[2]) <= 0.5 && Math.abs(act[3]) <= 0.5, JSON.stringify(act));
  /* Tab reaches them: from the answer's last link-free text, the copy button is next */
  await demo.locator('article').nth(2).evaluate((a) => { a.tabIndex = -1; a.focus(); });
  /* WebKit moves to buttons with Alt+Tab (its Tab skips them by default) */
  await p.keyboard.press(engine === 'webkit' ? 'Alt+Tab' : 'Tab');
  const tabbed = await p.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  check('Tab reaches the actions', tabbed === '메시지 복사', String(tabbed));
  /* the turn shown in detail: aria-current and a visible check, from the Show calls button, which shows it pressed */
  const calls = hook(demo, 'button', 'show-calls');
  await calls.click();
  const cur = await demo.locator('article').nth(2).evaluate((a) => { const c = a.querySelector('.sg-message__check'); return [a.getAttribute('aria-current'), c && c.getBoundingClientRect().width > 0, a.querySelector('.sg-message__extra')?.textContent]; });
  check('selected: aria-current, a check; meta under the answer', cur[0] === 'true' && cur[1] && cur[2] === '모델 호출 3회 · 12초', JSON.stringify(cur));
  await p.mouse.move(0, 0); await calls.evaluate((x) => Promise.all(x.getAnimations().map((a) => a.finished)));
  const callsLook = await calls.evaluate((x, src) => {
    const tok = new Function(`return (${src})`)(), s = document.createElement('span');
    s.style.boxShadow = 'var(--sg-selection-outline), inset 0 0 0 1px var(--sg-label-tertiary)'; x.append(s); const shadow = getComputedStyle(s).boxShadow; s.remove();
    const c = getComputedStyle(x);
    return [x.getAttribute('aria-pressed'), c.backgroundColor === tok(x, '--sg-fill-strong'), c.color === tok(x, '--sg-label', 'color'), c.boxShadow === shadow];
  }, tok.toString());
  check('Show calls, a text action, is pressed while its turn is shown: the strong fill, the line, label text (#382)', callsLook.every((v, i) => (i === 0 ? v === 'true' : v)), JSON.stringify(callsLook));
  /* with no author, time or meta, the check sits at the end of the actions, centred on the button, not on a line of its
     own; switching it off moves neither the button nor the answer's height (#197) */
  const sel = p.locator('[data-demo="message-selected"]');
  const selLay = () => sel.locator('article').evaluate((a) => {
    const c = a.querySelector('.sg-message__check'), btn = a.querySelector('.sg-message__actions button'), b = btn.getBoundingClientRect(), r = c?.getBoundingClientRect(), ar = a.getBoundingClientRect();
    return { current: a.getAttribute('aria-current'), meta: a.querySelector('.sg-message__meta') !== null, inRow: c?.parentElement?.classList.contains('sg-message__actions-row') ?? null,
      gap: r ? +(r.left - b.right).toFixed(1) : null, mid: r ? +((r.top + r.bottom) / 2 - (b.top + b.bottom) / 2).toFixed(1) : null,
      btn: [+(b.left - ar.left).toFixed(1), +(b.top - ar.top).toFixed(1)], h: +ar.height.toFixed(1) };
  });
  const on = await selLay();
  await sel.getByRole('button').click();
  const off = await selLay();
  check('selected without author or meta: the check at the end of the actions, the button and height unmoved when it goes',
    on.current === 'true' && !on.meta && on.inRow && on.gap >= 0 && on.gap <= 4 && Math.abs(on.mid) <= 0.5
      && off.current === null && !off.meta && off.inRow === null && JSON.stringify(off.btn) === JSON.stringify(on.btn) && off.h === on.h, JSON.stringify({ on, off }));

  /* feedback: pressed is filled, also under the pointer */
  const up = hook(demo, 'button', 'good');
  /* read once the button's colour transitions have ended */
  const settle = () => up.evaluate((x) => Promise.all(x.getAnimations().map((a) => a.finished)));
  await up.click(); await p.mouse.move(0, 0); await settle();
  const pressed = await up.evaluate((x, src) => { const tok = new Function(`return (${src})`)(); return [x.getAttribute('aria-pressed'), getComputedStyle(x).backgroundColor === tok(x, '--sg-fill-strong')]; }, tok.toString());
  await up.hover(); await settle();
  const hovered = await up.evaluate((x, src) => { const tok = new Function(`return (${src})`)(); return getComputedStyle(x).backgroundColor === tok(x, '--sg-fill-strong'); }, tok.toString());
  check('feedback: pressed is filled, also under the pointer', pressed[0] === 'true' && pressed[1] && hovered, JSON.stringify({ pressed, hovered }));

  /* copy (Chromium has the permission) */
  if (engine === 'chromium') {
    await demo.getByRole('button', { name: W.copy, exact: true }).click();
    await p.waitForFunction(() => [...document.querySelectorAll('[data-demo="messages"] [role=status]')].some((s) => s.textContent === '복사했습니다'));
    const clip = await p.evaluate(() => navigator.clipboard.readText());
    check('copy: the given Markdown copied exactly, and said', clip === '리치 텍스트에는 **`Prose`**를 쓰세요. 넓은 표는 래퍼 안에서 스크롤되어 페이지가 넓어지지 않습니다.', clip);
  }

  /* Retry: sending, then sent (the line goes) */
  await demo.getByRole('button', { name: W.retry, exact: true }).click();
  const sending = await demo.locator('article').nth(3).evaluate((a) => [a.dataset.status, a.querySelector('.sg-message__status')?.textContent]);
  await p.waitForFunction(() => !document.querySelectorAll('[data-demo="messages"] article')[3].hasAttribute('data-status'), null, { timeout: 4000 });
  check('Retry: "보내는 중", then sent', sending[0] === 'sending' && sending[1] === '보내는 중', JSON.stringify(sending));
});

/* the check beside the actions, at the wrapping threshold (#197): the edge-case lab's person's message and answer, no
   author or meta line, three buttons; the wrapper narrowed to the row's width (it just fits) and 1 px under it (it
   wraps); selecting moves no button and changes no height, and the check stays inside the message */
test('the check beside the actions, at the wrapping threshold', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('rm=1&lang=ko')}#/lab`);
  await p.locator('[data-lab="message-check-user"] article').waitFor();
  await p.evaluate(() => document.fonts.ready);
  for (const speaker of ['user', 'assistant']) {
    const box = p.locator(`[data-lab="message-check-${speaker}"]`);
    /* the narrowest wrapper the row fits in on one line: the row's own width while the wrapper is wide (it is capped at
       the message's width, which is the wrapper's; its kept 16 px and the group's margins are inside it) */
    const need = await box.evaluate((w) => Math.ceil(w.querySelector('.sg-message__actions-row').getBoundingClientRect().width));
    /* positions within the message, so scrolling the button into view for the click does not count as moving it */
    const read = () => box.evaluate((w) => {
      const a = w.querySelector('article'), ar = a.getBoundingClientRect(), ce = a.querySelector('.sg-message__check'), c = ce?.getBoundingClientRect();
      const bs = [...a.querySelectorAll('.sg-message__actions button')].map((x) => x.getBoundingClientRect());
      const btns = bs.map((r) => [+(r.left - ar.left).toFixed(1), +(r.top - ar.top).toFixed(1)]);
      return { current: a.getAttribute('aria-current'), btns, lines: new Set(btns.map((x) => x[1])).size, h: +ar.height.toFixed(1),
        check: c ? { inside: c.left >= ar.left - 0.5 && c.right <= ar.right + 0.5, inRow: ce.parentElement.classList.contains('sg-message__actions-row'),
          level: Math.abs((c.top + c.bottom) / 2 - (bs[0].top + bs[0].bottom) / 2) <= 0.5 } : null };
    });
    for (const [width, lines] of [[need, 1], [need - 1, 2]]) {
      await box.evaluate((w, px) => { w.style.width = `${px}px`; }, width);
      const off = await read();
      await hook(box, 'button', 'select').click();
      const on = await read();
      await hook(box, 'button', 'select').click();
      check(`${speaker} at ${width === need ? 'the row width' : '1 px under it'}: selecting moves no button nor the height, the check inside the message`,
        off.current === null && !off.check && on.current === 'true' && on.check?.inRow && on.check.inside && on.check.level && off.lines === lines && on.lines === lines
          && JSON.stringify(on.btns) === JSON.stringify(off.btns) && on.h === off.h, JSON.stringify({ width, off, on }));
    }
  }
  /* an action that renders nothing (a copy button with no text yet): no actions group, the check on a line of its own
     under the content */
  const empty = await p.locator('[data-lab="message-check-empty"] article').evaluate((a) => {
    const c = a.querySelector('.sg-message__check'), r = c?.getBoundingClientRect(), body = a.querySelector('.sg-message__body').getBoundingClientRect();
    return [a.getAttribute('aria-current'), getComputedStyle(a.querySelector('.sg-message__actions')).display, c && getComputedStyle(c).position, (r?.width ?? 0) > 0, r ? r.top >= body.bottom - 0.5 : null];
  });
  const groups = await p.locator('[data-lab="message-check-empty"]').getByRole('group').count();
  check('actions that render nothing: no group, the check under the content', JSON.stringify(empty) === JSON.stringify(['true', 'none', 'static', true, true]) && groups === 0, JSON.stringify({ empty, groups }));
});

test('390 px: long words inside the bubble', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 'lang=ko', 390);
  const fit = await demo.evaluate((d) => [...d.querySelectorAll('.sg-message__bubble')].every((x) => { const r = x.getBoundingClientRect(), a = x.closest('article').getBoundingClientRect(); return r.left >= a.left - 0.5 && r.right <= a.right + 0.5 && x.scrollWidth <= x.clientWidth + 1; }));
  check('390 px: a long link stays inside its bubble; no page scroll', fit && await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth), String(fit));
});

/* everything under a person's bubble ends at the bubble's edge: the time, Retry's words (also on a line of their own)
   and the last action's glyph, in both directions (R-108) */
for (const width of [1280, 390, 320]) test(`${width} px: what is under a bubble ends at its edge`, async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko', width);
  const off = await p.evaluate(() => {
    const read = (dir) => [...document.querySelectorAll('[data-demo="messages"], [data-demo="versions"]')].flatMap((d) => {
      d.dir = dir;
      const end = (el) => { const g = document.createRange(); g.selectNodeContents(el); const r = g.getBoundingClientRect(); return dir === 'rtl' ? r.left : r.right; };
      const box = (el) => { const r = el.getBoundingClientRect(); return dir === 'rtl' ? r.left : r.right; };
      const res = [...d.querySelectorAll('.sg-message--user')].flatMap((m) => {
        const edge = box(m.querySelector('.sg-message__bubble')), retry = m.querySelector('.sg-message__retry'), time = m.querySelector('.sg-message__time'), glyph = [...m.querySelectorAll('.sg-message__actions svg')].pop();
        return [retry ? end(retry) : time && end(time), glyph && box(glyph)].filter((x) => x != null).map((x) => +(x - edge).toFixed(2));
      });
      d.removeAttribute('dir');
      return res;
    });
    return { ltr: read('ltr'), rtl: read('rtl') };
  });
  check(`${width} px: the time, Retry and the last action end at the bubble's edge, both directions`, [off.ltr, off.rtl].every((o) => o.length === 4 && o.every((x) => Math.abs(x) <= 0.5)), JSON.stringify(off));
});

/* a toggle at the end of the line shows its box while pressed, so the box, not the glyph, keeps to the edge, pressed or
   not (#611); the user's toggles are made here from the demo's own buttons */
test('a toggle at the edge keeps its box within it', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko', 1280);
  const off = await p.evaluate(() => ['ltr', 'rtl'].flatMap((dir) => ['true', 'false'].flatMap((on) => {
    const d = document.querySelector('[data-demo="messages"]'), one = document.querySelector('[data-demo="message-selected"]');
    d.dir = one.dir = dir;
    const at = (r, side) => (side === 'start') === (dir === 'ltr') ? r.left : r.right;
    const user = [...d.querySelectorAll('.sg-message--user')].find((m) => m.querySelector('.sg-message__actions button')), acts = user.querySelector('.sg-message__actions');
    const bubble = at(user.querySelector('.sg-message__bubble').getBoundingClientRect(), 'end');
    const icon = acts.querySelector('button').cloneNode(true), text = d.querySelector('[data-case="show-calls"]').cloneNode(true);
    const res = [icon, text].map((b) => { b.setAttribute('aria-pressed', on); acts.append(b); const x = at(b.getBoundingClientRect(), 'end') - bubble; b.remove(); return x; });
    const first = one.querySelector('.sg-message__actions button'), was = first.getAttribute('aria-pressed'); first.setAttribute('aria-pressed', on);
    res.push(at(first.getBoundingClientRect(), 'start') - at(first.closest('.sg-message').getBoundingClientRect(), 'start')); first.setAttribute('aria-pressed', was);
    d.removeAttribute('dir'); one.removeAttribute('dir');
    return res.map((x) => +x.toFixed(2));
  })));
  check('a toggle first in an answer\'s actions, or last under a bubble, keeps its box at the edge, both directions', off.length === 12 && off.every((x) => Math.abs(x) <= 0.5), JSON.stringify(off));
});

test('right to left', async ({ newPage }) => {
  const { demo } = await open(newPage, 'lang=ko');
  const rtl = await demo.evaluate((d) => new Promise((done) => {
    d.setAttribute('dir', 'rtl');
    requestAnimationFrame(() => { const u = d.querySelectorAll('article')[1], bub = u.querySelector('.sg-message__bubble'); const res = Math.abs(bub.getBoundingClientRect().left - u.getBoundingClientRect().left) < 1; d.removeAttribute('dir'); done(res); });
  }));
  check('right to left: the bubble at the left end', rtl);
});

/* high contrast and reduced transparency: an opaque surface with a hairline */
for (const q of ['mode=light&hc=1', 'mode=dark&hc=1', 'rt=1']) test(`${q}: an opaque bubble with a hairline`, async ({ newPage }) => {
  const { demo } = await open(newPage, `lang=en&${q}`, 1280, {}, PAINT);
  const c = await demo.evaluate((d, src) => { const tok = new Function(`return (${src})`)(); const x = d.querySelector('.sg-message__bubble'); return [getComputedStyle(x).backgroundColor === tok(x, '--sg-surface'), getComputedStyle(x).boxShadow.includes('inset')]; }, tok.toString());
  check(`${q}: the bubble an opaque surface with a hairline`, c.every(Boolean), JSON.stringify(c));
});

test('forced colours', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours', `${engine} does not emulate forced colours here`);
  const { p, demo } = await open(newPage, 'lang=ko', 1280, { forcedColors: 'active' }, PAINT);
  const fc = await demo.evaluate((d) => getComputedStyle(d.querySelector('.sg-message__bubble')).borderTopStyle);
  check('forced colours: the bubble has a border', fc === 'solid', fc);
  const up = hook(demo, 'button', 'good');
  await up.click(); await p.mouse.move(0, 0); await up.evaluate((x) => Promise.all(x.getAnimations().map((a) => a.finished)));
  const sys = await up.evaluate((x) => { const s = document.createElement('span'); s.style.background = 'Highlight'; s.style.color = 'HighlightText'; s.style.forcedColorAdjust = 'none'; document.body.append(s); const want = [getComputedStyle(s).backgroundColor, getComputedStyle(s).color]; s.remove(); return [x.getAttribute('aria-pressed'), getComputedStyle(x).backgroundColor === want[0], getComputedStyle(x).color === want[1]]; });
  check('forced colours: a pressed feedback button in Highlight and HighlightText', sys[0] === 'true' && sys[1] && sys[2], JSON.stringify(sys));
});
