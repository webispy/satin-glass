// The conversation example (#18) on the docs page "대화 예제" (#/conversation-example): it renders in Korean and English
// with no page or console error; on a wide page the usage panel sits beside the conversation, and at 390 and 320 px
// nothing scrolls the page sideways (empty, and with an answer and its file open) and the panel opens in a sheet from
// its button (and closes with Done); widening past the threshold with the sheet open closes it and puts the focus on
// the panel that replaced it. A suggestion chip sends its question, the answer thinks (Thorough model, chosen from the
// composer's chip menu), streams with a caret and the composer's one button is Stop, and Stop ends it ("Stopped", the
// button back to Send, the caret gone); the status region says "answering" and "ready" or "stopped" once each; a
// finished answer has a copy button and follow-up suggestions, and the watering answer's file opens its preview; a
// suggestion leaves the draft and the tray alone; usage counts the tokens; a long conversation scrolls inside the box,
// which keeps its height. Offline shows a warning banner, the reason on the ledge above the composer (the send button's
// description), sends nothing on Enter or Send, offers no suggestion, and coming back says so in a toast (the
// suggestions back); the usage limit likewise, with the time until it resets and the meter full; "send fails" marks
// the message "not sent" with Retry and says so once, and Retry sends it and the answer comes; offline in the middle
// of an answer cuts it off ("could not finish" said once) and Try again brings it whole, in its place. Grips on the
// conversation set its width and height (dragged and by keys, wider and narrower, right to left too), and loading on a
// phone moves no focus. In full screen, the Column widths popover sets the messages' and the composer's widths (by the
// keyboard, and reset), in Korean and English; not offered at 390 px.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/conversation-example.spec.mjs; or by hand against a served docs
// build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/conversation-example -g 'ko 320'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion, language and layout, as the suite
//   did; none reads a theme's paint, so Q's theme and transparency apply)
// covers: data, controls, overlays, feedback
// components: MenuItem, MenuRadioGroup, Popover, SegmentedControl, Slider   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each language and width, direction or language it went through); the checks are the
// suite's own lines, with the same names. Each test names its language, as the suite did, whatever E2E_LANG says. The
// pinch zoom in full screen stays a step of its test in Chromium alone, as it was. The page errors of every test are
// checked together at the end of the run (line-reporter.mjs), in place of the suite's own "no page errors" lines.
// Fixed waits replaced by the condition they covered: after a layout, a sheet or popover opening or closing, a
// direction switched, a window resized, full screen entered, the keys on a slider and a grip dragged or reset, until
// the page is still (pw.quiet); the threshold's resizes, until the example has crossed it and the focus has moved; the
// wheel that scrolls the page again, until it has; 200 ms after a suggestion before waiting for Send, until the answer
// has begun (the button is Stop). Kept, each with its reason: 300 ms after Stop and after the cut answer, the span a
// second announcement would come in ("said once"); 700, 300 and 600 ms after an Enter or a Send that must send
// nothing, and 200 ms after a wheel that must not scroll the page, the span a wrong effect would come in; 500 ms
// after a phone page loads, the span the first measurement could move the focus in.
import { test, check, withQ, engine, pw, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

/* the example's layout (flow or floating) is each test's own: Q's left out */
const LAYOUT = ['layout'];
/* the Composer's and the Message's own words, in Korean: the tests that find by them pin lang=ko */
const W = words('ko-KR');
/* the simulation's options, by value: a SegmentedControl's options take no hook of their own, so each is found by its
   name within the group (the tests that use them pin lang=ko) */
const SIM = { normal: '정상', limited: '한도 도달', offline: '오프라인', error: '전송 실패' };
/* the answer's last words, to tell a whole answer from a cut one */
const END = { shade: '2주 안에 알 수 있습니다.' };

const open = async (newPage, q = '', width = 1280) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  /* the layout is the test's own (a floating composer only where it asks for one) */
  await p.goto(`${pw.GALLERY}/${withQ(q, LAYOUT)}#/conversation-example`);
  const ex = p.locator('[data-demo="conversation-example"]');
  await ex.locator('.sg-composer').waitFor();
  await p.evaluate(() => document.fonts.ready);
  /* everything the example's two status regions say, in order (each message is a new node in them) */
  await p.evaluate(() => {
    window.__said = [];
    for (const r of document.querySelectorAll('[data-demo="conversation-example"] > [role="status"]')) {
      new MutationObserver((rs) => { for (const m of rs) for (const nd of m.addedNodes) if (nd.textContent) window.__said.push(nd.textContent); }).observe(r, { childList: true, subtree: true });
    }
  });
  const field = ex.locator('.sg-composer textarea:not([aria-hidden])'), send = ex.locator('.sg-composer__send');
  const sim = (value) => p.locator('[data-sim]').getByRole('radio', { name: SIM[value], exact: true }).click();
  const kindIs = (k) => p.waitForFunction((k) => document.querySelector('[data-demo="conversation-example"] .sg-composer__send')?.dataset.kind === k, k, { timeout: 8000 }).then(() => true, () => false);
  /* a phase that must be reached before the next step: a missed one fails here, not later */
  const reach = (sel, state = 'attached') => ex.locator(sel).first().waitFor({ state, timeout: 8000 }).then(() => true, () => false);
  const said = () => p.evaluate(() => window.__said);
  return { p, ex, field, send, sim, kindIs, reach, said };
};
const count = (xs, text) => xs.filter((x) => x === text).length;
/* until the page is still: no motion, DOM write or scroll for two frames (3 s at most) */
const still = (p) => pw.quiet(p);

/* ---------------------------------------------------------------- Korean, wide: a full answer, then Stop */
test('ko, wide: a full answer, then Stop', async ({ newPage }) => {
  const { p, ex, field, send, kindIs, reach, said } = await open(newPage, 'lang=ko&rm=1');
  check('opening the page moves no focus and scrolls nowhere', await p.evaluate(() => (document.activeElement === document.body || document.activeElement === null) && scrollY === 0));
  check('ko: the page title and three suggestions', (await p.getByRole('heading', { level: 1, name: '대화 예제', exact: true }).isVisible()) && (await ex.locator('[data-suggestions=""] .sg-chip').count()) === 3);
  const panel = ex.locator('[data-usage]');
  const [chatBox, panelBox] = [await ex.locator('.cx__chat').boundingBox(), await panel.boundingBox()];
  check('wide: the usage panel beside the conversation, no usage button', panelBox && chatBox && panelBox.x >= chatBox.x + chatBox.width && Math.abs(panelBox.y - chatBox.y) < 2 && (await ex.locator('[data-usage-button]').count()) === 0, JSON.stringify([chatBox, panelBox]));

  /* a suggestion sends its question; the answer streams with a caret; it ends with a copy button and follow-ups */
  await ex.locator('[data-suggestions=""] .sg-chip').first().click();
  const user = ex.locator('.sg-message--user').first();
  check('a suggestion sends its question', (await user.textContent())?.includes('그늘진 베란다에서 무엇을 키울 수 있을까요?'));
  check('the focus goes to the field after a suggestion is sent', await field.evaluate((t) => document.activeElement === t));
  check('while answering, the one button is Stop', await kindIs('stop'));
  check('the answer streams with a caret at its end', (await reach('.sg-message--assistant .sg-streaming-caret')) && (await ex.locator('.sg-streaming-caret').count()) === 1);
  check('the answer ends, the button back to Send', await kindIs('send'));
  check('…whole, with no caret, a copy button and two follow-up suggestions', (await ex.locator('.sg-message--assistant').textContent())?.includes(END.shade) && (await ex.locator('.sg-streaming-caret').count()) === 0 && (await ex.locator('.sg-message--assistant .sg-message-copy').count()) === 1 && (await ex.locator('[data-suggestions="next"] .sg-chip').count()) === 2);
  check('…and the thinking took its time ("1초 동안 생각함")', /\d+초 동안 생각함/.test(await ex.locator('.sg-thinking__title').first().textContent()), await ex.locator('.sg-thinking__title').first().textContent());
  let s = await said();
  check('the status region said "answering" once, then "ready" once', count(s, '답변을 작성하고 있습니다') === 1 && count(s, '답변을 완료했습니다') === 1 && s.indexOf('답변을 작성하고 있습니다') < s.indexOf('답변을 완료했습니다'), JSON.stringify(s));
  const out = await panel.locator('.sg-kv__row').nth(2).textContent(), inp = await panel.locator('.sg-kv__row').nth(1).textContent();
  check('usage counts the request (instructions and question) and the answer\'s tokens', /출력 토큰\s*[1-9]/.test(out ?? '') && Number((inp ?? '').replace(/\D/g, '')) > 600, `${inp} / ${out}`);

  /* a suggestion is a message of its own: the draft and a finished file stay */
  await field.fill('초안');
  await ex.getByRole('button', { name: W.composer.attach }).click();
  const uploaded = await p.waitForFunction(() => { const c = document.querySelectorAll('.sg-composer__tray .sg-attachment'); return c.length === 1 && c[0].dataset.status === 'done'; }, null, { timeout: 5000 }).then(() => true, () => false);
  check('Attach adds a file that finishes uploading', uploaded);
  await ex.locator('[data-suggestions="next"] .sg-chip').first().click();
  check('a follow-up suggestion sends its question, leaving the draft and the file in place', (await ex.locator('.sg-message--user').last().textContent())?.includes('이 중에서 가장 빨리 자라는 건 뭔가요?') && (await field.inputValue()) === '초안' && (await ex.locator('.sg-composer__tray .sg-attachment').count()) === 1);
  await kindIs('stop'); await kindIs('send');

  /* the Thorough model, from the chip menu: a system line says so; then Stop while it thinks */
  await ex.locator('.sg-composer .sg-chip').click();
  await hook(p, 'menuitemradio', 'thorough').click();
  check('choosing a model mid-conversation adds a system line', await ex.locator('.sg-message--system').filter({ hasText: '꼼꼼함 모델로 바꿨습니다' }).isVisible());
  await field.fill('물은 얼마나 자주 줘야 하나요?');
  await p.keyboard.press('Enter');
  check('Enter sends with the file; the button becomes Stop', (await kindIs('stop')) && (await ex.locator('.sg-message--user').last().locator('.sg-attachment').count()) === 1 && (await ex.locator('.sg-composer__tray .sg-attachment').count()) === 0);
  check('the Thorough model thinks first, closed', (await reach('.sg-thinking[data-active]')) && (await ex.locator('.sg-thinking[data-open]').count()) === 0);
  await send.click();
  check('Stop ends the answer: "중지됨", the button back to Send, no caret', (await kindIs('send')) && (await ex.locator('.sg-message--assistant').last().textContent())?.includes('중지됨') && (await ex.locator('.sg-streaming-caret').count()) === 0);
  await p.waitForTimeout(300);   // fixed: the span a second announcement would come in
  s = await said();
  check('…and it is said once that it stopped', count(s, '답변 작성을 중지했습니다') === 1, JSON.stringify(s));

  /* the list scrolls inside the box, which keeps its height */
  const h0 = (await ex.locator('.cx__chat').boundingBox()).height;
  for (const q of ['하나', '둘']) { await field.fill(q); await p.keyboard.press('Enter'); await kindIs('stop'); await kindIs('send'); }
  await still(p);
  const list = await ex.locator('.cx__list').evaluate((l) => [l.scrollHeight > l.clientHeight, Math.abs(l.scrollTop + l.clientHeight - l.scrollHeight) <= 2]);
  check('a long conversation scrolls in the list, at its end; the box keeps its height', list[0] && list[1] && Math.abs((await ex.locator('.cx__chat').boundingBox()).height - h0) < 1, JSON.stringify([list, h0]));
});

/* ---------------------------------------------------------------- the answer's file, with its preview */
test('the answer\'s file, with its preview', async ({ newPage }) => {
  const { p, ex, kindIs } = await open(newPage, 'lang=ko');
  await ex.locator('[data-suggestions=""] .sg-chip').nth(1).click();
  await kindIs('stop'); await kindIs('send');
  const card = ex.locator('.sg-message--assistant .sg-attachment');
  check('the watering answer comes with its file', (await card.count()) === 1 && (await card.textContent())?.includes('물 주기 계획.csv'));
  const trigger = card.locator('[aria-expanded]');
  await trigger.click();
  const id = await trigger.getAttribute('aria-controls');
  check('pressing the file opens its preview in place (aria-expanded, aria-controls)', (await trigger.getAttribute('aria-expanded')) === 'true' && await p.locator(`[id="${id}"] .sg-kv`).isVisible());
});

/* ---------------------------------------------------------------- English */
test('English', async ({ newPage }) => {
  const { p, ex } = await open(newPage, 'lang=en');
  check('en: the page title, suggestions and usage in English', (await p.getByRole('heading', { level: 1, name: 'Conversation example', exact: true }).isVisible())
    && (await ex.locator('[data-suggestions=""] .sg-chip').first().textContent()) === 'What can I grow on a shady balcony?'
    && await ex.locator('[data-usage]').getByText('Context used').isVisible());
});

/* ---------------------------------------------------------------- phone widths: no sideways scroll, usage in a sheet */
for (const [lang, width] of [['ko', 390], ['en', 390], ['ko', 320]]) test(`phone, ${lang} ${width} px: no sideways scroll, usage in a sheet`, async ({ newPage }) => {
  const { p, ex, kindIs } = await open(newPage, `lang=${lang}`, width);
  const tag = `${lang} ${width} px`;
  const wide = async () => {
    const [sw, cw] = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    const over = await ex.evaluate((root) => [...root.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 0.5 || r.left < -0.5); }).map((e) => String(e.className)).slice(0, 5));
    return [sw <= cw && over.length === 0, `${sw} / ${cw} ${JSON.stringify(over)}`];
  };
  let [fits, detail] = await wide();
  check(`${tag}: nothing reaches past the screen, nothing scrolls the page sideways`, fits, detail);
  /* the watering answer: thinking, streaming, then its file with the preview open */
  await ex.locator('[data-suggestions=""] .sg-chip').nth(1).click();
  await kindIs('stop'); await kindIs('send');
  await ex.locator('.sg-message--assistant .sg-attachment [aria-expanded]').click();
  [fits, detail] = await wide();
  check(`${tag}: still none with an answer and its file open`, fits, detail);
  check(`${tag}: the usage panel is not inline`, (await ex.locator('[data-usage]').count()) === 0);
  await ex.locator('[data-usage-button]').click();
  const sheet = p.getByRole('dialog').filter({ has: p.locator('.cx__sheet') });
  await sheet.waitFor();
  await still(p);
  const sb = await sheet.boundingBox();
  check(`${tag}: the usage button opens the panel in a sheet, inside the screen`, (await sheet.locator('[data-usage] .sg-meter').count()) === 2 && (await sheet.locator('.sg-kv').count()) === 1 && sb.x >= -0.5 && sb.x + sb.width <= width + 0.5, JSON.stringify(sb));
  await hook(sheet, 'button', 'done').click();
  await sheet.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  check(`${tag}: Done closes it`, (await p.getByRole('dialog').count()) === 0);
});

/* ---------------------------------------------------------------- a short phone: a full tray and a tall draft */
test('a short phone: a full tray and a tall draft', async ({ newPage }) => {
  const { p, ex, field, sim } = await open(newPage, 'lang=ko', 390);
  await p.setViewportSize({ width: 390, height: 667 });
  for (let i = 0; i < 3; i++) await ex.getByRole('button', { name: W.composer.attach }).click();
  await p.waitForFunction(() => [...document.querySelectorAll('.sg-composer__tray .sg-attachment')].every((c) => c.dataset.status === 'done'), null, { timeout: 6000 }).catch(() => {});
  await sim('offline');
  await field.fill(Array.from({ length: 10 }, (_, i) => `${i + 1}줄`).join('\n'));
  await still(p);
  const m = await ex.evaluate((root) => {
    const r = (s) => root.querySelector(s).getBoundingClientRect();
    const chat = r('.cx__chat'), foot = r('.cx__foot'), ledge = r('.sg-composer__ledge'), send = r('.sg-composer__send');
    const l = root.querySelector('.sg-composer__ledge');
    return { chat: [chat.top, chat.bottom], footBottom: foot.bottom, ledge: [ledge.top, ledge.bottom], sendBottom: send.bottom, empty: r('.cx__empty').height,
      notice: [!!l.querySelector('.sg-composer__reason'), !!l.querySelector('.sg-composer__limit-meter')] };
  });
  check('short phone: the box grows instead of cutting the composer off (the button, and the ledge with the reason and the limit, inside it)', m.sendBottom <= m.chat[1] && m.ledge[0] >= m.chat[0] - 0.5 && m.ledge[1] <= m.chat[1] && m.footBottom <= m.chat[1] + 0.5 && m.notice.every(Boolean), JSON.stringify(m));
});

/* ---------------------------------------------------------------- full screen: the composer pinned to the bottom,
   growing upwards while the list gives up the room; the page behind inert and still */
test('full screen at 390 px', async ({ newPage }) => {
  const { p, ex, field, send, kindIs } = await open(newPage, 'lang=ko&rm=1', 390);
  await p.setViewportSize({ width: 390, height: 844 });
  const button = ex.getByRole('button').and(ex.locator('[data-full-button]'));
  /* the page scrolled to the conversation's header first: full screen keeps that place for afterwards; outside the
     conversation, what was inert before it (the closed navigation drawer) is all that is inert after */
  await p.evaluate(() => scrollTo(0, document.querySelector('.cx__head').getBoundingClientRect().top + scrollY - 8));
  const y0 = await p.evaluate(() => scrollY), inert0 = await p.evaluate(() => [...document.querySelectorAll('[inert]')].filter((e) => !e.closest('.cx__chat')).length);
  await button.click();
  const m = () => ex.evaluate((root) => {
    const r = (s) => { const e = [...root.querySelectorAll(s)].pop(); if (!e) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, height: b.height }; };
    const l = root.querySelector('.cx__list');
    return { chat: r('.cx__chat'), composer: r('.sg-composer'), list: r('.cx__list'), last: r('.cx__list .sg-messagelist__row'), over: !!l && l.scrollHeight > l.clientHeight, w: innerWidth, h: innerHeight, html: document.documentElement.style.overflow, pos: getComputedStyle(root.querySelector('.cx__chat')).position, y: scrollY };
  });
  const a = await m();
  check('full screen: pressed, the conversation fills the window, the page behind does not scroll', (await button.getAttribute('aria-pressed')) === 'true' && a.chat.top === 0 && a.chat.left === 0 && Math.abs(a.chat.bottom - a.h) < 0.5 && Math.abs(a.chat.right - a.w) < 0.5 && a.html === 'hidden', JSON.stringify(a));
  /* the page behind: inert (the simulation's controls, the docs' navigation), the status regions not; Shift+Tab from
     the first control in the conversation does not reach it */
  const behind = await p.evaluate(() => ({ sim: !!document.querySelector('[data-sim]')?.closest('[inert]'), status: [...document.querySelectorAll('[data-demo="conversation-example"] > [role="status"]')].every((x) => !x.closest('[inert]')) }));
  await ex.locator('[data-usage-button]').focus(); await p.keyboard.press('Shift+Tab');
  const left = await p.evaluate(() => { const at = document.activeElement; return !!at && at !== document.body && !at.closest('.cx__chat'); });
  check('full screen: the page behind is inert, its status regions are not; Shift+Tab stays out of it', behind.sim && behind.status && !left, JSON.stringify({ ...behind, left }));
  await p.mouse.move(200, 30); await p.mouse.wheel(0, 400); await p.waitForTimeout(200);   // fixed: the span a wrong scroll would come in
  check('full screen: a wheel over the header leaves the page where it was', (await p.evaluate(() => scrollY)) === a.y, `${a.y} → ${await p.evaluate(() => scrollY)}`);
  /* three answers: more than the list can show, so it is scrolled to its end */
  let phases = true;
  for (const q of ['토마토 잎이 노래져요', '물은 얼마나 자주 줘야 하나요?', '바질도 같이 키워도 되나요?']) { await field.fill(q); await send.click(); phases = (await kindIs('stop')) && (await kindIs('send')) && phases; }
  const b0 = await m();
  await field.fill(Array.from({ length: 6 }, (_, i) => `${i + 1}줄`).join('\n'));
  /* until the composer has grown and the list has followed, then one more frame */
  await p.waitForFunction((top) => document.querySelector('[data-demo="conversation-example"] .sg-composer').getBoundingClientRect().top < top - 80, b0.composer.top, { timeout: 3000 }).catch(() => {});
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const b1 = await m();
  const grew = b0.composer.top - b1.composer.top, gave = b0.list.height - b1.list.height;
  check('full screen: six lines grow the composer upwards, its bottom where it was, 16 px above the window\'s', phases && grew > 80 && Math.abs(b1.composer.bottom - b0.composer.bottom) < 0.5 && Math.abs(a.h - 16 - b1.composer.bottom) < 0.5, JSON.stringify({ phases, grew, b0: b0.composer, b1: b1.composer }));
  check('full screen: the list gives up the same room and keeps the latest message in view', Math.abs(grew - gave) < 1 && b0.over && b1.last && b1.last.bottom <= b1.list.bottom + 1 && b1.last.bottom > b1.list.bottom - 48, JSON.stringify({ grew, gave, over: b0.over, list: b1.list, last: b1.last }));
  /* the visual viewport (Chromium: a pinch zoom of 2), the draft sent away: the conversation takes its box, the
     composer inside it */
  await field.fill('');
  if (engine === 'chromium') {
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
    await p.waitForFunction(() => visualViewport.scale > 1.5, null, { timeout: 3000 }).catch(() => {});
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const z = await ex.evaluate((root) => { const c = root.querySelector('.cx__chat').getBoundingClientRect(), s = root.querySelector('.sg-composer').getBoundingClientRect(), v = visualViewport; return { c: [c.left, c.top, c.width, c.height], s: s.bottom, v: [v.offsetLeft, v.offsetTop, v.width, v.height, v.scale], keyboard: root.querySelector('.cx__chat').hasAttribute('data-keyboard') }; });
    const near = (x, y) => Math.abs(x - y) < 1;
    check('full screen, zoomed in: the conversation takes the visual viewport\'s box, the composer inside it, no keyboard read', z.v[4] > 1.5 && near(z.c[0], z.v[0]) && near(z.c[1], z.v[1]) && near(z.c[2], z.v[2]) && near(z.c[3], z.v[3]) && z.s <= z.v[1] + z.v[3] + 0.5 && !z.keyboard, JSON.stringify(z));
    /* zoomed in three times (130 px wide): the header's buttons wrap, the exit button stays inside */
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 3 });
    await p.waitForFunction(() => visualViewport.scale > 2.5, null, { timeout: 3000 }).catch(() => {});
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const z3 = await ex.evaluate((root) => { const c = root.querySelector('.cx__chat').getBoundingClientRect(), x = root.querySelector('[data-full-button]').getBoundingClientRect(); return { c: [c.left, c.right], x: [x.left, x.right], w: visualViewport.width }; });
    check('full screen, zoomed in three times: the exit button stays inside the screen', z3.x[0] >= z3.c[0] - 0.5 && z3.x[1] <= z3.c[1] + 0.5 && Math.abs(z3.c[1] - z3.c[0] - z3.w) < 1, JSON.stringify(z3));
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
    await p.waitForFunction(() => visualViewport.scale < 1.01, null, { timeout: 3000 }).catch(() => {});
  }
  await button.click();
  const c = await m();
  check('full screen off: back in the page where it was, the page scrolls again', (await button.getAttribute('aria-pressed')) === 'false' && c.pos !== 'fixed' && c.html === '' && y0 > 100 && Math.abs(c.y - y0) < 1 && (await p.evaluate(() => [...document.querySelectorAll('[inert]')].filter((e) => !e.closest('.cx__chat')).length)) === inert0, JSON.stringify({ pos: c.pos, html: c.html, y0, y: c.y, inert0 }));
  /* upwards (the page can end just below the conversation), in its margin beside the conversation (whose list would
     take the wheel); until the page has scrolled */
  await p.mouse.move(6, 400); await p.mouse.wheel(0, -300);
  await pw.until(p, (y0) => scrollY < y0 - 50, y0);
  check('full screen off: a wheel scrolls the page again', (await p.evaluate(() => scrollY)) < y0 - 50, `${y0} → ${await p.evaluate(() => scrollY)}`);
});

/* ---------------------------------------------------------------- the threshold, crossed both ways with the sheet open */
test('the threshold, crossed both ways with the sheet open', async ({ newPage }) => {
  const { p, ex } = await open(newPage, 'lang=ko', 1280);
  const isWide = () => ex.evaluate((e) => e.hasAttribute('data-wide'));
  const w0 = await isWide();
  await p.setViewportSize({ width: 1000, height: 900 });
  await pw.until(p, () => !document.querySelector('[data-demo="conversation-example"]').hasAttribute('data-wide'));
  const narrow = !(await isWide());
  await ex.locator('[data-usage-button]').click();
  await p.getByRole('dialog').waitFor();
  await still(p);
  await p.setViewportSize({ width: 1280, height: 900 });
  /* until it is wide again, the sheet gone and the focus moved */
  await pw.until(p, () => document.querySelector('[data-demo="conversation-example"]').hasAttribute('data-wide') && !document.querySelector('[role="dialog"]') && document.activeElement?.id === 'cx-usage-title');
  check('narrowing moves the panel behind a button; widening with the sheet open closes it, the focus on the panel', w0 && narrow && (await isWide()) && (await p.getByRole('dialog').count()) === 0
    && await p.evaluate(() => document.activeElement?.id === 'cx-usage-title'), await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)));
  /* and back: the heading that held the focus goes, the Usage button takes it; widening again, the heading */
  await p.setViewportSize({ width: 1000, height: 900 });
  await pw.until(p, () => document.activeElement?.hasAttribute('data-usage-button'));
  const onButton = await p.evaluate(() => document.activeElement?.hasAttribute('data-usage-button'));
  await p.setViewportSize({ width: 1280, height: 900 });
  await pw.until(p, () => document.activeElement?.id === 'cx-usage-title');
  check('…narrowing again puts it on the Usage button, widening on the heading', onButton && await p.evaluate(() => document.activeElement?.id === 'cx-usage-title'));
});

/* ---------------------------------------------------------------- offline, the limit, a failed send */
test('offline, the limit, a failed send', async ({ newPage }) => {
  const { p, ex, field, send, sim, kindIs, said } = await open(newPage, 'lang=ko');
  await sim('offline');
  const banner = ex.locator('.sg-banner').filter({ hasText: '오프라인 상태입니다' });
  check('offline: a banner says so', await banner.isVisible());
  const reason = ex.locator('.sg-composer__reason');
  const desc = await send.getAttribute('aria-describedby');
  check('offline: the reason on the ledge above the composer, the send button\'s description', (await reason.textContent())?.includes('오프라인 상태입니다') && desc === await reason.getAttribute('id'), desc);
  await field.fill('지금 보내 볼게요');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(700);   // fixed: the span a wrong send would come in
  /* Enter that cannot send adds a line to a draft with text (the composer's rule) */
  check('offline: Enter sends nothing, the draft kept', (await ex.locator('.sg-message').count()) === 0 && (await field.inputValue()).startsWith('지금 보내 볼게요'), JSON.stringify(await field.inputValue()));
  /* the button is aria-disabled (it keeps the focus), so the click is forced */
  await send.click({ force: true });
  await p.waitForTimeout(300);   // fixed: the span a wrong send would come in
  check('offline: Send sends nothing either', (await ex.locator('.sg-message').count()) === 0);
  check('offline: no suggestion is offered while nothing can be sent', (await ex.locator('[data-suggestions] .sg-chip').count()) === 0);
  await sim('normal');
  const toast = p.locator('.sg-toast').filter({ hasText: '다시 연결되었습니다' });
  await toast.waitFor({ timeout: 3000 }).catch(() => {});
  /* the reason's ledge goes back behind the card before it leaves the page (a short exit) */
  const reasonGone = await reason.waitFor({ state: 'detached', timeout: 2000 }).then(() => true, () => false);
  check('back online: a toast says so, the banner and reason go, the suggestions come back', (await toast.count()) === 1 && (await banner.count()) === 0 && reasonGone && (await ex.locator('[data-suggestions] .sg-chip').count()) === 3);

  await sim('limited');
  const limit = ex.locator('.sg-banner').filter({ hasText: '시간당 메시지 한도에 도달했습니다' });
  check('limit: a banner with the time until it resets', await limit.isVisible() && /12분 후/.test(await limit.textContent()), await limit.textContent());
  check('limit: the reason on the ledge above the composer says when sending comes back', /12분 후.*다시 보낼 수 있습니다/.test(await reason.textContent() ?? ''), await reason.textContent());
  await field.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(600);   // fixed: the span a wrong send would come in
  check('limit: Enter sends nothing', (await ex.locator('.sg-message').count()) === 0);
  check('limit: the hourly meter is full', (await ex.locator('[data-usage] .sg-meter').nth(1).textContent())?.includes('40 / 40'));

  await sim('error');
  check('send fails: nothing blocks sending', await reason.waitFor({ state: 'detached', timeout: 2000 }).then(() => true, () => false));
  await field.fill('보내 볼게요');
  await p.keyboard.press('Enter');
  const msg = ex.locator('.sg-message--user').first();
  await msg.filter({ hasText: W.message.notSent }).waitFor({ timeout: 4000 }).catch(() => {});
  const retry = msg.getByRole('button', { name: W.message.retry, exact: true });
  check('send fails: the message is marked not sent, with Retry', (await msg.getAttribute('data-status')) === 'failed' && await retry.isVisible());
  check('send fails: it is said once', count(await said(), '메시지를 보내지 못했습니다') === 1, JSON.stringify(await said()));
  check('send fails: no answer, the button back to Send', (await ex.locator('.sg-message--assistant').count()) === 0 && await kindIs('send'));
  await retry.click();
  check('Retry sends it: the answer comes', (await kindIs('stop')) && (await kindIs('send')) && (await msg.getAttribute('data-status')) === null && (await ex.locator('.sg-message--assistant').count()) === 1);
});

/* ---------------------------------------------------------------- the connection lost mid-answer */
test('the connection lost mid-answer', async ({ newPage }) => {
  const { p, ex, field, sim, kindIs, reach, said } = await open(newPage, 'lang=ko');
  await ex.locator('[data-suggestions=""] .sg-chip').first().click();
  check('mid-answer: streaming has begun', (await kindIs('stop')) && (await reach('.sg-streaming-caret')));
  await sim('offline');
  const cut = ex.locator('.sg-message--assistant').first();
  check('offline mid-answer: the answer ends "연결이 끊겨 중단됨", cut short, the button back to Send, no caret', (await kindIs('send')) && (await cut.textContent())?.includes('연결이 끊겨 중단됨') && !(await cut.textContent())?.includes(END.shade) && (await ex.locator('.sg-streaming-caret').count()) === 0);
  await p.waitForTimeout(300);   // fixed: the span a second announcement would come in
  check('…and it is said once that the answer could not be finished', count(await said(), '답변을 완료하지 못했습니다') === 1, JSON.stringify(await said()));
  check('…Try again is not offered while offline', (await hook(cut, 'button', 'try-again').count()) === 0);
  await sim('normal');
  /* a newer exchange after the cut answer; then Try again on the cut one */
  await field.fill('하나 더');
  await p.keyboard.press('Enter');
  check('…nor while another answer is coming', (await kindIs('stop')) && (await hook(cut, 'button', 'try-again').count()) === 0);
  await kindIs('send');
  /* the newer answer's "ready" is said a moment after the button turns back; count from after it */
  await p.waitForFunction(() => window.__said.at(-1) === '답변을 완료했습니다', null, { timeout: 4000 }).catch(() => {});
  const before = (await said()).length;
  await hook(cut, 'button', 'try-again').click();
  const answers = ex.locator('.sg-message--assistant');
  check('Try again asks for the answer again, in its place, and it comes whole', (await kindIs('stop')) && (await kindIs('send')) && (await answers.count()) === 2
    && (await answers.first().textContent())?.includes(END.shade) && !(await answers.first().textContent())?.includes('중단됨')
    && await ex.locator('.sg-messagelist__list > li').last().evaluate((li) => li.querySelector('.sg-message--assistant') !== null), await answers.first().textContent());
  const after = (await said()).slice(before);
  check('…the status region follows the new attempt: "answering", then "ready", once each', JSON.stringify(after) === JSON.stringify(['답변을 작성하고 있습니다', '답변을 완료했습니다']), JSON.stringify(after));
  check('…and the focus is in the field, not lost with the button', await field.evaluate((t) => document.activeElement === t));
});

/* ---------------------------------------------------------------- the size grips (a docs tool), and loading on a phone
   Grips set the conversation's width and height, to see the parts follow. The width grip is on the conversation's own
   inline edge, centred on it, and moves with it (it used to sit at the end of the usage panel, where the example was
   already as wide as it could be: it could not be widened). Separators with their values from the start
   (axe asks for them), dragged (the pointer, 1:1, stopping at the bounds) and by keys (8 px, Shift 64, Home and End):
   narrower, the panel stays beside it; wider, back past where it started, and to the page's width, where the panel no
   longer fits and folds into its button, the floating composer centred; the height grip stays on the bottom edge,
   whether a taller panel sits beside it or not; in right to left the width grip is on the left edge and dragging it
   left widens the conversation; Reset
   size restores both and keeps the focus; full screen has none; nothing scrolls the page sideways. On a phone, opening
   the page moves no focus (the first measurement of the width is not a crossing of 840 px: it once put the focus on
   the Usage button) */
test('the size grips', async ({ newPage }) => {
  const { p, ex } = await open(newPage, 'lang=ko&rm=1&layout=float');
  const gw = p.getByRole('separator', { name: '대화 폭' }), gh = p.getByRole('separator', { name: '대화 높이' });
  const chatW = () => ex.locator('.cx__chat').evaluate((c) => Math.round(c.getBoundingClientRect().width));
  const chatH = () => ex.locator('.cx__chat').evaluate((c) => Math.round(c.getBoundingClientRect().height));
  /* the widest it goes: the docs' main area less the page's padding (no contents rail at 1280 px), which in the page's
     frame is a little more than the example's column (the column stops at 928 px; the rest is the rail's place) */
  const exW = await p.evaluate(() => {
    const m = document.querySelector('.docs__main').getBoundingClientRect(), ps = getComputedStyle(document.querySelector('.docs__page'));
    return Math.floor(m.width - parseFloat(ps.paddingLeft) - parseFloat(ps.paddingRight));
  }), w0 = await chatW();
  const vals = async (g) => [await g.getAttribute('aria-valuenow'), await g.getAttribute('aria-valuemin'), await g.getAttribute('aria-valuemax')];
  const [vw, vh] = [await vals(gw), await vals(gh)];
  check('grips: the conversation\'s width and height grips, named separators, vertical and horizontal, their values there from the start',
    (await gw.getAttribute('aria-orientation')) === 'vertical' && (await gh.getAttribute('aria-orientation')) === 'horizontal'
    && vw[0] === String(w0) && vw[1] === '280' && vw[2] === String(exW) && vh[1] === '320' && vh[2] === '1200', JSON.stringify({ vw, vh, w0, exW }));
  /* where the width grip is: on the conversation's inline edge (in the gap before the panel), centred on it */
  const at = () => ex.evaluate((r) => {
    const c = r.querySelector('.cx__chat').getBoundingClientRect(), g = r.querySelector('.cx__grip--w').getBoundingClientRect(), rtl = getComputedStyle(r).direction === 'rtl';
    const k = r.querySelector('.sg-composer').getBoundingClientRect();
    return { edge: Math.round(rtl ? c.left - g.right : g.left - c.right), mid: Math.round(g.top + g.height / 2 - (c.top + c.height / 2)),
      beside: r.hasAttribute('data-wide') && !!r.querySelector('.cx__usage'), button: !!r.querySelector('[data-usage-button]'),
      card: [Math.round(k.left - c.left), Math.round(c.right - k.right)], hscroll: document.documentElement.scrollWidth > innerWidth };
  });
  const a0 = await at();
  check('the width grip on the conversation\'s right edge, centred on it, the usage panel beside', a0.edge === 0 && Math.abs(a0.mid) <= 1 && a0.beside, JSON.stringify(a0));
  /* within the window: a pointer taken past its edge sends no pointerup in Firefox under Playwright; read once the
     page is still */
  const drag = async (loc, dx, dy) => { const r = await loc.boundingBox(); const x = r.x + r.width / 2, y = r.y + r.height / 2; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx, y + dy, { steps: 6 }); await p.mouse.up(); await still(p); };
  /* read once the page has laid out the change and the example has measured it (a frame or two) */
  const settle = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await drag(gw, -300, 0);
  const n = { w: await chatW(), now: await gw.getAttribute('aria-valuenow'), ...(await at()) };
  /* the floating composer 12 px inside the list's view: 18 from the box, the list's 6 px rim in its rounded corners */
  check('dragged 300 px left: the conversation 300 px narrower (its grip says so, and went with its edge), the panel still beside, the floating composer 18 px from both sides',
    n.w === w0 - 300 && n.now === String(w0 - 300) && n.edge === 0 && n.beside && n.card[0] === 18 && n.card[1] === 18 && !n.hscroll, JSON.stringify(n));
  await drag(gw, 360, 0);
  check('dragged 360 px right: wider than it started (it widens, not only narrows)', await chatW() === w0 + 60, JSON.stringify([w0, await chatW()]));
  await gw.focus(); await p.keyboard.press('End'); await settle();
  const e = { w: await chatW(), ...(await at()) };
  check('End: the page\'s width; the usage panel no longer fits and folds into its button; the floating composer centred; no page scroll',
    e.w === exW && !e.beside && e.button && e.card[0] === e.card[1] && e.edge === 0 && !e.hscroll, JSON.stringify(e));
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Shift+ArrowLeft'); await settle();
  check('the arrow keys: 8 px, and 64 with Shift', await chatW() === exW - 72, String(await chatW()));
  await drag(gw, -1000, 0);
  check('dragged past the narrow end: it stops at 280 px', await chatW() === 280, String(await chatW()));
  const h0 = await chatH();
  await gh.focus(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Shift+ArrowDown'); await settle();
  check('the height grip: down by 8 and 64', await chatH() === h0 + 72, JSON.stringify([h0, await chatH()]));
  await p.keyboard.press('Home'); await settle();
  const low = { h: await chatH(), now: await gh.getAttribute('aria-valuenow'), min: await ex.locator('.cx__chat').evaluate((c) => getComputedStyle(c).minHeight) };
  check('Home: the least height, 320 px (the box still holds its header, list and composer), and the grip says what it is', low.min === '320px' && low.h >= 320 && low.now === String(low.h), JSON.stringify(low));
  /* the usage panel beside is taller now: the grip is still on the conversation's edge */
  const edge = await ex.evaluate((r) => { const c = r.querySelector('.cx__chat').getBoundingClientRect(), g = r.querySelector('.cx__grip--h').getBoundingClientRect(), u = r.querySelector('.cx__usage')?.getBoundingClientRect(); return { chat: Math.round(c.bottom), grip: Math.round(g.top + g.height / 2), usage: u && Math.round(u.bottom) }; });
  check('the height grip on the conversation\'s bottom edge while the usage panel beside is taller', edge.usage > edge.chat && Math.abs(edge.grip - edge.chat - 10) <= 2, JSON.stringify(edge));
  await drag(gh, 0, 80);
  check('the height grip follows the pointer down', await chatH() === low.h + 80, JSON.stringify([low.h, await chatH()]));
  /* by keyboard, from the page's width (the panel folded): the focus stays on the button (not moved to the panel that
     comes back) */
  await gw.focus(); await p.keyboard.press('End'); await settle();
  await p.getByRole('button').and(p.locator('[data-size-reset]')).focus(); await p.keyboard.press('Enter'); await settle(); await still(p);
  check('Reset size: the column\'s width and the box\'s own height, the panel beside again, the focus kept on the button',
    await chatW() === w0 && await chatH() === h0 && (await at()).beside && await p.evaluate(() => document.activeElement?.hasAttribute('data-size-reset')),
    JSON.stringify([await chatW(), w0, await chatH(), h0, await p.evaluate(() => document.activeElement?.className)]));
  await ex.locator('[data-full-button]').click();
  check('full screen: no grips', await gw.count() === 0 && await gh.count() === 0);
  await ex.locator('[data-full-button]').click();
  /* right to left: the width grip on the conversation's left edge; dragging it left (outward) widens the conversation */
  await p.evaluate(() => { document.documentElement.dir = 'rtl'; });
  await still(p);
  const r0 = await at();
  await drag(gw, -100, 0);
  check('right to left: the width grip on the conversation\'s left edge, and dragged left the conversation is 100 px wider', r0.edge === 0 && await chatW() === w0 + 100, JSON.stringify({ r0, w: await chatW(), w0 }));
});

/* a wide screen: the conversation widens past the page's column of text into the main area's room (the owner found
   it stopped at the column with room left on both sides), centred on the column: at its widest its edges are the
   room's (the main area less the page's padding; no contents rail on this page), LTR and RTL, no page scroll. Dragged,
   its edge follows the pointer 1:1 past the column too (it grows on both sides there). Switching direction when wide,
   and narrowing the window to 390 px, keep it inside the room (the width set is laid out within what there is) */
const wideAt = (p) => p.evaluate(() => {
  const r = (e) => e.getBoundingClientRect(), main = r(document.querySelector('.docs__main')), ps = getComputedStyle(document.querySelector('.docs__page'));
  const col = document.querySelector('[data-demo="conversation-example"]').parentElement, cs = getComputedStyle(col), cr = r(col), c = r(document.querySelector('.cx__chat'));
  const g = document.querySelector('.cx__grip--w');
  return { chat: [c.left, c.right].map(Math.round), inner: [main.left + parseFloat(ps.paddingLeft), main.right - parseFloat(ps.paddingRight)].map(Math.round),
    text: [cr.left + parseFloat(cs.paddingLeft), cr.right - parseFloat(cs.paddingRight)].map(Math.round), grip: Math.round(r(g).left + r(g).width / 2),
    now: +g.getAttribute('aria-valuenow'), max: +g.getAttribute('aria-valuemax'), hscroll: document.documentElement.scrollWidth > innerWidth };
});
for (const dir of ['ltr', 'rtl']) test(`1600 px, ${dir}: the conversation past the text column`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1600, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko&rm=1&layout=float', LAYOUT)}#/conversation-example`);
  const ex = p.locator('[data-demo="conversation-example"]');
  await ex.locator('.sg-composer').waitFor();
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  await still(p);
  const gw = ex.getByRole('separator').and(ex.locator('.cx__grip--w'));
  const settle = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const out = dir === 'rtl' ? -1 : 1;
  /* twice: the second End reads the room again with the example already wide (it once fell back to the column) */
  await gw.focus(); await p.keyboard.press('End'); await settle(); await p.keyboard.press('End'); await settle();
  const g = await wideAt(p);
  check(`1600 ${dir}: at its widest the conversation's edges are the main area's room (less the page's padding), past the text column, no page scroll`,
    Math.abs(g.chat[0] - g.inner[0]) <= 1 && Math.abs(g.chat[1] - g.inner[1]) <= 1 && g.chat[1] - g.chat[0] > g.text[1] - g.text[0] + 100 && g.now === g.max && !g.hscroll, JSON.stringify(g));
  /* dragged from there, inward 120 px and back out 50, still past the column (where it narrows and grows on both sides):
     the grip stays under the pointer */
  for (const dx of [-120 * out, 50 * out]) {
    const b0 = await gw.boundingBox(), x0 = b0.x + b0.width / 2, y0 = b0.y + b0.height / 2;
    await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x0 + dx, y0, { steps: 10 }); await p.mouse.up(); await settle();
    const d = await wideAt(p);
    check(`1600 ${dir}: dragged ${Math.abs(dx)} px ${dx * out < 0 ? 'inward' : 'outward'} past the column, the grip stays under the pointer`, Math.abs(d.grip - (x0 + dx)) <= 2 && d.chat[1] - d.chat[0] > d.text[1] - d.text[0], JSON.stringify({ ...d, pointer: Math.round(x0 + dx) }));
  }
  /* the other direction, wide: measured again, still inside the room */
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir === 'rtl' ? 'ltr' : 'rtl');
  await settle(); await still(p);
  const f = await wideAt(p);
  check(`1600 ${dir} → other direction, wide: inside the room, no page scroll`, f.chat[0] >= f.inner[0] - 1 && f.chat[1] <= f.inner[1] + 1 && !f.hscroll, JSON.stringify(f));
  /* the window narrowed to 390 px: the width laid out within the room, the grip's value within its bounds */
  await p.setViewportSize({ width: 390, height: 900 }); await settle(); await still(p);
  const n = await wideAt(p);
  check(`1600 ${dir}, wide, the window narrowed to 390: the conversation inside the room, its grip's value within bounds, no page scroll`,
    n.chat[0] >= n.inner[0] - 1 && n.chat[1] <= n.inner[1] + 1 && n.now <= n.max && !n.hscroll, JSON.stringify(n));
});

/* ---------------------------------------------------------------- full screen: the column widths (a docs tool)
   The owner asked to try the messages' and the composer's widths in full screen: a button in the header (in full
   screen only) opens a popover with a slider for each (320 px to the window, 768 by default) and a reset. Measured:
   the messages' text column and the floating card at the values set by the keyboard, and back at 768 after the reset;
   none at 390 px, where there is no room to choose */
for (const lang of ['ko', 'en']) test(`full screen, ${lang}: the column widths`, async ({ newPage }) => {
  const { p, ex, kindIs } = await open(newPage, `lang=${lang}&rm=1&layout=float`, 1600);
  /* a turn, so the messages' column is there: until it has begun, then ended */
  await ex.locator('[data-suggestions] .sg-chip').first().click();
  await kindIs('stop');
  await kindIs('send');
  check(`${lang}: the Column widths button only in full screen`, await ex.getByRole('button').and(ex.locator('[data-widths-button]')).count() === 0);
  await ex.locator('[data-full-button]').click();
  await still(p);
  const widths = ex.getByRole('button').and(ex.locator('[data-widths-button]'));
  await widths.click();
  const dialog = p.getByRole('dialog').filter({ has: p.locator('[data-widths]') });
  await dialog.waitFor();
  const measure = () => ex.evaluate((root) => {
    const ol = root.querySelector('.sg-messagelist__list'), os = getComputedStyle(ol);
    return { text: Math.round(ol.getBoundingClientRect().width - parseFloat(os.paddingLeft) - parseFloat(os.paddingRight)), card: Math.round(root.querySelector('.sg-composer').getBoundingClientRect().width) };
  });
  const d0 = await measure();
  check(`${lang}: by default both 768 px wide`, d0.text === 768 && d0.card === 768, JSON.stringify(d0));
  /* by the keyboard: from 320 (Home), 90 steps of 8 (messages, 1040) and 30 (composer, 560) */
  for (const [key, steps] of [['msg', 90], ['input', 30]]) {
    const s = dialog.getByRole('slider').and(dialog.locator(`[data-width="${key}"]`));
    await s.focus(); await p.keyboard.press('Home');
    for (let i = 0; i < steps; i++) await p.keyboard.press('ArrowRight');
  }
  await still(p);
  const d1 = await measure();
  /* read from the DOM: Playwright's role locator, evaluated over the sliders here, crashed Firefox's page (headless,
     every run; read directly, nothing crashes and every check passes) */
  const values = await p.evaluate(() => [...document.querySelectorAll('[data-widths] [role="slider"]')].map((x) => x.getAttribute('aria-valuenow')));
  check(`${lang}: messages 1040 px and the composer 560 px, set by the keyboard`, d1.text === 1040 && d1.card === 560 && values.join() === '1040,560', JSON.stringify([d1, values]));
  await dialog.getByRole('button').and(dialog.locator('[data-widths-reset]')).click();
  await still(p);
  const d2 = await measure();
  check(`${lang}: the reset puts both back at 768 px`, d2.text === 768 && d2.card === 768, JSON.stringify(d2));
  await p.keyboard.press('Escape');
  await still(p);
  check(`${lang}: Escape closes it, the focus back on its button`, await dialog.count() === 0 && await widths.evaluate((x) => x === document.activeElement));
});

/* the window narrowed below the tool's threshold with the focus in its popover: the tool goes, the focus to the Full
   screen button (the page's other controls are inert in full screen) */
test('full screen: narrowed with the focus in the Column widths popover', async ({ newPage }) => {
  const { p, ex, kindIs } = await open(newPage, 'lang=ko&rm=1&layout=float', 1280);
  await ex.locator('[data-suggestions] .sg-chip').first().click();
  await kindIs('stop');
  await kindIs('send');
  await ex.locator('[data-full-button]').click();
  await still(p);
  await ex.getByRole('button').and(ex.locator('[data-widths-button]')).click();
  await p.locator('[data-widths] [role="slider"]').first().focus();
  await p.setViewportSize({ width: 480, height: 900 });
  await still(p);
  check('the window narrowed with the focus in the Column widths popover: the tool gone, the focus on the Full screen button',
    await ex.getByRole('button').and(ex.locator('[data-widths-button]')).count() === 0 && await p.evaluate(() => document.activeElement?.hasAttribute('data-full-button')),
    await p.evaluate(() => `${document.activeElement?.tagName}.${document.activeElement?.className}`));
});

test('390 px, full screen: no Column widths button', async ({ newPage }) => {
  const { p, ex } = await open(newPage, 'lang=ko&rm=1', 390);
  await ex.locator('[data-full-button]').click();
  await still(p);
  check('390 px, full screen: no Column widths button (no room to choose)', await ex.getByRole('button').and(ex.locator('[data-widths-button]')).count() === 0);
});

test('390 px: opening the page moves no focus', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko', 390);
  await p.waitForTimeout(500);   // fixed: the span the first measurement of the width could move the focus in
  check('390 px: opening the page moves no focus (the Usage button is not focused as the width is first measured)', await p.evaluate(() => document.activeElement === document.body || document.activeElement === null),
    await p.evaluate(() => `${document.activeElement?.tagName}.${document.activeElement?.className}`));
});
