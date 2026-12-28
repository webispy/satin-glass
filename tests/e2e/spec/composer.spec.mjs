// Composer (#16) on the docs "Conversation" page ("대화"): the least-set composer grows from one line to eight, a line at
// a time, then scrolls with the caret in view; Enter sends and Shift+Enter adds a line there (the sends counted after
// every press), a held Enter sends once and adds no line, and Undo does not bring a sent draft back (a send is an undo
// boundary); with sendKey="mod+enter" (the owner's two-row layout) Enter adds a line, Ctrl+Enter or Command+Enter
// sends, and Enter still held after the modifier is let go adds nothing; Korean typed through an IME (Chromium: the
// DevTools protocol's composition; the others: composition events) is never sent by the Enter that commits it nor by
// that Enter's repeats, and the next Enter sends the whole text once; Send pressed while a syllable is open sends the
// committed text, not the provisional one; Send → Sending → Stop answering → Stopping → Send keeps one button, its box
// and its focus, by keyboard and by pointer, with the fake answer appended as a message and Stop ending it, and while
// it is Stopping neither Enter, Space nor a click does anything; a blocked reason (Plan first on the Fast model) is
// visible, read as the button's description, the button reached by keyboard with a full-strength focus ring, and
// choosing another model clears it; files and text pasted together (Chromium): a card and the text in the field; a file
// drag shows an outline that goes on leave and drop, and the dropped file becomes a card; the tray is one row of 240 px
// cards that scrolls sideways past its width: a card added comes into view, the ends fade where more wait, the wheel
// and the arrow keys scroll it, and it is a named Tab stop exactly while it scrolls; the row's controls are one height
// (40 px) with the card's 26 px corner around them, and the field has no groove of its own, the card taking its focus
// ring; at 390 px the row wraps with the button whole at the end and no page scroll, 48 px with a coarse pointer; right
// to left mirrors the row and keeps the arrow upright; the card's edge in the four themes and by the nearest theme
// boundary; forced colours; where the browser cannot size the field itself, an answer streaming beside it reads no
// layout; a press on an empty part of the card (its rim, the gap beside Send) focuses the field with its selection and
// keeps the focus there, by mouse and by touch, while a control's press and a drag leave it alone.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/composer.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/composer -g 'the row of controls' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   themes' tests leave Q's theme out)
// covers: data, controls, css
// components: Chip, MenuItem, MenuRadioGroup, Popover   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (a block that went through several widths, pointers, directions or themes is a test for each);
// the checks are the suite's own lines, with the same names. Each test names its language, as the suite did, whatever
// E2E_LANG says. The suite's fixed waits are now waits for what they waited for: the fake answer grown; a pasted file's
// card and text, a dropped file's card; the cards added, the last in view; a scroll's fades reported; a control
// brought into view, a wheel's scroll begun and at rest; a popover closed with the focus in the field; a menu moved
// with its chip; the limit passed; a turn answered and the offline ledge out; the layout changed at a width; the field
// shrunk and the answer streaming; or the page still (pw.quiet). Left fixed, each with its reason: 100 ms watched
// after a send for a second one that must not come, and after a release on a blocked Send for a send that must not
// come; and 400 ms watched after a stopped answer settles, for words that must not come. The page errors of every
// test are checked together at the end of the run (line-reporter.mjs).
import { test, check, withQ, skip, engine, pw, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

const THEME = ['mode', 'hc'];
/* the Composer's own words, in Korean: the tests that find by them pin lang=ko */
const C = words('ko-KR').composer;
/* until the page has answered (pw.quiet), 3 s at most */
const settle = (p) => pw.quiet(p, { max: 3000 });
/* a step the rest of a test stands on: when it did not happen, the test ends here */
const need = (ok, what) => { if (!ok) throw new Error(what); };
/* until a condition read from the page holds (or the time is up): its last value, for the report */
async function until(read, test, ms = 3000) {
  const end = Date.now() + ms;
  let v = await read();
  while (!test(v) && Date.now() < end) { await new Promise((r) => setTimeout(r, 30)); v = await read(); }
  return v;
}
const near = (a, c, tol = 0.75) => Math.abs(a - c) <= tol;
/* Command on macOS (WebKit, and Chromium there), Control elsewhere; the composer takes either */
const MOD = engine === 'webkit' || process.platform === 'darwin' ? 'Meta' : 'Control';
const OTHER = MOD === 'Meta' ? 'Control' : 'Meta';
/* WebKit moves to buttons with Alt+Tab (its Tab skips them by default) */
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';

const open = async (newPage, q = '', width = 1280, opts = {}, init, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...opts });
  if (init) await p.addInitScript(init);
  await p.goto(`${pw.GALLERY}/${withQ(`rm=1&${q}`, drop)}#/conversation`);
  const demo = p.locator('[data-demo="composer"]'), mini = p.locator('[data-demo="composer-minimal"]');
  await demo.locator('.sg-composer').waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, ctx: p.context(), demo, mini, field: demo.locator('textarea:not([aria-hidden])'), send: demo.locator('.sg-composer__send') };
};
/* the least-set demo's line: what was sent last, and how many sends there were */
const sent = async (mini) => { const l = mini.locator('[data-last]'); return [Number(await l.getAttribute('data-sent')), await l.textContent()]; };
const kindIs = (p, k) => p.waitForFunction((k) => document.querySelector('[data-demo="composer"] .sg-composer__send').dataset.kind === k, k, { timeout: 4000 });

/* ---------------------------------------------------------------- the least set: growth, keys, IME, undo */
test('the least set: growth, keys, IME, undo', async ({ newPage }) => {
  const { p, ctx, mini } = await open(newPage, 'lang=ko');
  const f = mini.locator('textarea:not([aria-hidden])');
  const lh = await f.evaluate((t) => parseFloat(getComputedStyle(t).lineHeight));
  const h = () => f.evaluate((t) => t.getBoundingClientRect().height);
  check('least set: named "메시지", one line when empty', (await p.locator('[data-demo="composer"], [data-demo="composer-minimal"]').getByRole('textbox', { name: '메시지', exact: true }).count()) === 2 && near(await h(), lh + 20), `${await h()} vs ${lh + 20}`);
  await f.click();
  await p.keyboard.type('1줄');
  const seen = [];
  for (let k = 2; k <= 10; k++) { await p.keyboard.press('Shift+Enter'); await p.keyboard.type(`${k}줄`); seen.push([k, await h()]); }
  const bad = seen.filter(([k, v]) => !near(v, Math.min(8, k) * lh + 20));
  check('Shift+Enter adds a line; it grows a line at a time to eight, then holds', bad.length === 0 && (await sent(mini))[0] === 0, seen.map(([k, v]) => `${k}:${Math.round(v)}`).join(' '));
  await f.evaluate((t) => new Promise((r) => {
    const stop = setTimeout(r, 2000);
    const look = () => { if (t.scrollTop + t.clientHeight >= t.scrollHeight - 5) { clearTimeout(stop); r(); } else requestAnimationFrame(look); };
    look();
  }));
  const sc = await f.evaluate((t) => [t.scrollHeight > t.clientHeight + 5, t.scrollTop + t.clientHeight >= t.scrollHeight - 5]);
  check('past eight lines the text scrolls, the caret in view', sc.every(Boolean), JSON.stringify(sc));
  await p.keyboard.press('Enter');
  const all = ['1줄', ...Array.from({ length: 9 }, (_, i) => `${i + 2}줄`)].join('\n');
  const s1 = await sent(mini);
  check('Enter sends the whole draft once, lines included, and empties the field, which shrinks back', s1[0] === 1 && s1[1] === `보낸 메시지: ${all}` && (await f.inputValue()) === '' && near(await h(), lh + 20), JSON.stringify([s1, await h()]));
  check('the caret stays in the field after a send by key', await f.evaluate((t) => document.activeElement === t));
  await p.keyboard.press('Enter');
  check('Enter in a blank draft adds no line and sends nothing', (await f.inputValue()) === '' && (await sent(mini))[0] === 1);

  /* a held Enter: one send, no line in the emptied draft, then a fresh press sends again */
  await p.keyboard.type('하나');
  await p.keyboard.down('Enter');
  const s2 = await sent(mini);
  await p.keyboard.down('Enter'); await p.keyboard.down('Enter');
  const s3 = await sent(mini), v3 = await f.inputValue();
  await p.keyboard.up('Enter');
  check('a held Enter sends once; its repeats send nothing and add no line', s2[0] === 2 && s2[1] === '보낸 메시지: 하나' && s3[0] === 2 && v3 === '', JSON.stringify({ s2, s3, v3 }));
  /* a send is an undo boundary */
  await p.keyboard.type('되돌리기');
  await p.keyboard.press('Enter');
  await p.keyboard.press(`${MOD}+z`);
  check('Undo after a send does not bring the sent draft back (a send is an undo boundary)', (await f.inputValue()) === '' && (await sent(mini))[0] === 3, JSON.stringify(await f.inputValue()));

  /* Korean through an IME: the Enter that commits the syllable does not send, nor do its repeats; the next Enter
     sends the whole text once */
  await f.focus();
  let count = (await sent(mini))[0];
  if (engine === 'chromium') {
    const cdp = await ctx.newCDPSession(p);
    /* the syllables before the last committed, the last one composing (ㅇ → 요) */
    await cdp.send('Input.insertText', { text: '안녕하세' });
    await cdp.send('Input.imeSetComposition', { text: 'ㅇ', selectionStart: 1, selectionEnd: 1 });
    await cdp.send('Input.imeSetComposition', { text: '요', selectionStart: 1, selectionEnd: 1 });
    const mid = await f.inputValue();
    /* the IME's Enter: a keydown it takes (key "Process", code Enter, keyCode 229), then the commit; the key still
       held repeats */
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Process', code: 'Enter', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 });
    const during = (await sent(mini))[0];
    await cdp.send('Input.insertText', { text: '요' });
    for (let i = 0; i < 2; i++) await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, autoRepeat: true });
    const repeated = [(await sent(mini))[0], await f.inputValue()];
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    check('Chromium IME: the commit Enter and its repeats neither send nor add a line', mid === '안녕하세요' && during === count && repeated[0] === count && repeated[1] === '안녕하세요', JSON.stringify({ mid, during, repeated }));
  } else {
    await p.keyboard.type('안녕하세');
    const res = await f.evaluate((t) => {
      t.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
      const k = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 229, isComposing: true, bubbles: true, cancelable: true });
      t.dispatchEvent(k);
      t.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '요' }));
      /* WebKit's order: compositionend, then the Enter that committed it (keyCode 229, isComposing false) */
      const k2 = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 229, bubbles: true, cancelable: true });
      t.dispatchEvent(k2);
      /* the key still held repeats */
      const k3 = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, repeat: true, bubbles: true, cancelable: true });
      t.dispatchEvent(k3);
      t.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }));
      return [k.defaultPrevented, k2.defaultPrevented, k3.defaultPrevented];
    });
    await p.keyboard.type('요');
    check('composition events: the commit Enter is left to the IME, and neither it nor its repeat sends', !res[0] && !res[1] && res[2] && (await sent(mini))[0] === count && (await f.inputValue()) === '안녕하세요', JSON.stringify(res));
  }
  await p.keyboard.press('Enter');
  const k1 = await sent(mini);
  check('…then one Enter sends the whole text, once', k1[0] === count + 1 && k1[1] === '보낸 메시지: 안녕하세요' && (await f.inputValue()) === '', JSON.stringify(k1));
  count = k1[0];

  /* Send pressed while a syllable is open: the commit comes first, and the committed text (not the provisional one)
     is sent, once */
  await f.focus();
  if (engine === 'chromium') {
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Input.insertText', { text: '고마' });
    await cdp.send('Input.imeSetComposition', { text: 'ㅇ', selectionStart: 1, selectionEnd: 1 });
    /* a press that does not move the focus, so the composition stays open */
    await mini.locator('.sg-composer__send').evaluate((x) => x.click());
    const before = await sent(mini);
    await cdp.send('Input.insertText', { text: '워' });
    await p.waitForFunction((n) => Number(document.querySelector('[data-demo="composer-minimal"] [data-last]').dataset.sent) > n, count, { timeout: 2000 }).catch(() => {});
    /* 100 ms watched (fixed: a second send must not come) */
    await p.waitForTimeout(100);
    const after = await sent(mini);
    check('Chromium IME: Send pressed mid-syllable sends the committed text once', before[0] === count && after[0] === count + 1 && after[1] === '보낸 메시지: 고마워', JSON.stringify({ before, after }));
  } else {
    await p.keyboard.type('고마');
    /* the provisional ㅇ, written as an IME does (typing it here would make the engine compose and commit it at once) */
    await f.evaluate((t) => {
      t.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      set.call(t, '고마ㅇ'); t.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'ㅇ', inputType: 'insertCompositionText', isComposing: true }));
    });
    await mini.locator('.sg-composer__send').evaluate((x) => x.click());
    const before = await sent(mini);
    /* the commit replaces the provisional ㅇ with 워 */
    await f.evaluate((t) => {
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      set.call(t, '고마워'); t.dispatchEvent(new InputEvent('input', { bubbles: true, data: '워', inputType: 'insertCompositionText' }));
      t.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '워' }));
    });
    await p.waitForFunction((n) => Number(document.querySelector('[data-demo="composer-minimal"] [data-last]').dataset.sent) > n, count, { timeout: 2000 }).catch(() => {});
    /* 100 ms watched (fixed: a second send must not come) */
    await p.waitForTimeout(100);
    const after = await sent(mini);
    check('composition events: Send pressed mid-syllable waits for the commit and sends the committed text once', before[0] === count && after[0] === count + 1 && after[1] === '보낸 메시지: 고마워', JSON.stringify({ before, after }));
  }
});

/* ---------------------------------------------------------------- mod+enter, Send → Stop, the fake answer, blocked */
test('mod+enter, Send → Stop, the fake answer, blocked, files and the tray', async ({ newPage }) => {
  /* the demo's made-up cancellation settles 500 ms after Stop: while a check reads "Stopping" that timer is held (so a
     slow run cannot reach Send first) and counted (one per onStop call), then let go */
  const holdStop = () => {
    const own = window.setTimeout;
    window.__hold = false; window.__stops = []; window.__holdWords = false; window.__words = [];
    window.setTimeout = function (fn, ms, ...a) {
      if (window.__hold && ms === 500 && typeof fn === 'function') { window.__stops.push(() => fn(...a)); return 0; }
      /* the answer's next word: held too, so it cannot finish (and turn Stop into Send) before Stop is pressed */
      if (window.__holdWords && ms === 110 && typeof fn === 'function') { window.__words.push(() => fn(...a)); return 0; }
      return own.call(this, fn, ms, ...a);
    };
    window.__settle = () => {
      window.__hold = false; const held = window.__stops; window.__stops = []; held.forEach((f) => f());
      /* the held words of the stopped answer do nothing now */
      window.__holdWords = false; const words = window.__words; window.__words = []; words.forEach((f) => f());
      return held.length;
    };
  };
  const { p, demo, field, send } = await open(newPage, 'lang=ko', 1280, engine === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}, holdStop);
  const turns = () => demo.locator('[data-turns] article').count();
  const lh = await field.evaluate((t) => parseFloat(getComputedStyle(t).lineHeight));
  check('the owner\'s layout: two lines when empty', near(await field.evaluate((t) => t.getBoundingClientRect().height), 2 * lh + 20));
  await field.click();
  await p.keyboard.type('요약해 줘');
  await p.keyboard.press('Enter');
  await p.keyboard.type('짧게');
  check('mod+enter: Enter adds a line, nothing is sent', (await field.inputValue()) === '요약해 줘\n짧게' && (await turns()) === 0);
  await p.keyboard.press(`${OTHER}+Shift+Enter`);
  check('mod+enter: with another modifier it does not send', (await field.inputValue()) === '요약해 줘\n짧게' && (await turns()) === 0);
  /* the chord, then the modifier let go first with Enter still held: the repeats add nothing */
  await p.keyboard.down(MOD); await p.keyboard.down('Enter');
  await p.keyboard.up(MOD); await p.keyboard.down('Enter'); await p.keyboard.down('Enter');
  await p.keyboard.up('Enter');
  await demo.locator('[data-turns] article').first().waitFor();
  const userText = await demo.locator('[data-turns] article').first().locator('.sg-message__text').textContent();
  check(`mod+enter: ${MOD}+Enter sends once, as typed; Enter held on after ${MOD} is let go adds no line`, userText === '요약해 줘\n짧게' && (await turns()) === 1 && (await field.inputValue()) === '', JSON.stringify([userText, await field.inputValue()]));
  await kindIs(p, 'stop');
  await send.click();
  await kindIs(p, 'send');
  await field.click();
  await p.keyboard.type('하나 더');
  await p.keyboard.press(`${OTHER}+Enter`);
  await p.waitForFunction(() => document.querySelectorAll('[data-demo="composer"] [data-turns] article').length >= 3, null, { timeout: 3000 }).catch(() => {});
  check('mod+enter: the other modifier sends as well', (await turns()) === 3 && (await field.inputValue()) === '');
  await kindIs(p, 'stop');
  await send.click();
  await kindIs(p, 'send');

  /* the one button by keyboard: Send → Sending → Stop answering → Send, the same element, box and focus */
  await field.click();
  await p.keyboard.type('계속');
  await send.focus();
  /* its box in the card (the page moves as the answer comes in above): from the card's end and bottom, and its size */
  const box = () => send.evaluate((x) => { const r = x.getBoundingClientRect(), c = x.closest('.sg-composer').getBoundingClientRect(); return [c.right - r.right, c.bottom - r.bottom, r.width, r.height].map((v) => Math.round(v * 10) / 10).join(','); });
  const state = () => send.evaluate((x) => ({ name: x.getAttribute('aria-label'), off: x.getAttribute('aria-disabled'), busy: x.getAttribute('aria-busy'), focused: document.activeElement === x, glyph: x.querySelector('svg:not(.sg-spinner) rect') ? 'square' : 'arrow', mark: x.dataset.mark }));
  await send.evaluate((x) => { x.dataset.mark = 'same'; });
  const b0 = await box();
  await p.keyboard.press('Enter');
  const s1 = await state(), b1 = await box();
  await kindIs(p, 'stop');
  const s2 = await state(), b2 = await box();
  const growing = await demo.locator('[data-turns] article').last().evaluate((a) => a.textContent.length);
  check('Send by keyboard → "보내는 중" (unavailable) → "답변 중지": one element, its box and the focus kept', s1.name === '보내는 중' && s1.off === 'true' && s1.focused && s1.mark === 'same' && s2.name === '답변 중지' && s2.off === null && s2.focused && s2.glyph === 'square' && s2.mark === 'same' && b0 === b1 && b1 === b2, JSON.stringify({ s1, s2, b0, b1, b2 }));
  const grown = await until(() => demo.locator('[data-turns] article').last().evaluate((a) => a.textContent.length), (n) => n > growing);
  check('the fake answer streams in as a message', grown > growing, `${growing} → ${grown}`);
  await p.evaluate(() => { window.__hold = true; window.__holdWords = true; });
  await p.keyboard.press('Enter');
  const s3 = await state(), b3 = await box(), n3 = await turns();
  /* the loading look: the stop square hidden under a visible spinner */
  /* (once its fade has run): the stop square's opacity 0, the spinner's 1; the values are kept for the report */
  const look = await p.waitForFunction((x) => {
    const icons = [...x.children].filter((c) => !c.classList.contains('sg-button__spinner')).map((c) => getComputedStyle(c).opacity);
    const sp = x.querySelector('.sg-button__spinner'), spin = sp ? [getComputedStyle(sp).opacity, sp.getBoundingClientRect().width] : null;
    const good = icons.every((o) => o === '0') && !!spin && spin[0] === '1' && spin[1] > 0;
    return good ? [true, true] : (Date.now() - (x.__t ??= Date.now()) > 1500 ? [false, JSON.stringify({ icons, spin })] : false);
  }, await send.elementHandle(), { polling: 50, timeout: 4000 }).then((h) => h.jsonValue(), () => [false, 'timeout']);
  /* while it is stopping, Enter and Space on it do nothing: onStop was called once */
  await p.keyboard.press('Enter'); await p.keyboard.press(' ');
  const s3b = await state();
  const stops = await p.evaluate(() => window.__settle());
  check('Stop by keyboard → "중지 중": busy and unavailable (the square hidden under the spinner), the same element, box and focus; Enter and Space on it do nothing (one onStop)', look[0] && look[1] && s3.name === '중지 중' && s3.off === 'true' && s3.busy === 'true' && s3.glyph === 'square' && s3.focused && s3.mark === 'same' && b3 === b0 && s3b.name === '중지 중' && s3b.focused && (await turns()) === n3 && stops === 1, JSON.stringify({ look, s3, s3b, b3, stops }));
  await kindIs(p, 'send');
  const s4 = await state(), b4 = await box();
  const answer = await demo.locator('[data-turns] article').last().evaluate((a) => a.textContent);
  /* 400 ms watched (fixed: the stopped answer must not grow) */
  await p.waitForTimeout(400);
  check('the request settles: the answer ends where it is ("중지됨"); the button is Send again (unavailable: the draft was sent), same box, focus kept', s4.name === '보내기' && s4.off === 'true' && s4.busy === null && s4.glyph === 'arrow' && s4.focused && s4.mark === 'same' && b4 === b0 && (await turns()) === n3 && answer.includes('중지됨') && answer === await demo.locator('[data-turns] article').last().evaluate((a) => a.textContent), JSON.stringify({ s4, b4 }));
  /* by pointer: the clicked button keeps the focus as it turns into Stop (WebKit included) */
  await field.click(); await p.keyboard.type('클릭');
  await send.click();
  await kindIs(p, 'stop');
  await p.evaluate(() => { window.__holdWords = true; });
  const ps = await state();
  check('Send by pointer → Stop: the focus stays on the button', ps.focused && ps.name === '답변 중지', JSON.stringify(ps));
  /* Enter in the field while an answer streams adds a line, and never stops it */
  await field.click(); await p.keyboard.type('질문'); await p.keyboard.press('Enter');
  check('while streaming: the draft stays editable and Enter adds a line, never stopping', (await field.inputValue()) === '질문\n' && (await send.getAttribute('data-kind')) === 'stop');
  /* Stop by pointer: Stopping, the focus on the button; a press on it then does nothing; the draft stays editable */
  const nStop = await turns();
  await p.evaluate(() => { window.__hold = true; });
  /* where the button and the page are around the press: a press that missed it (twice under load in Firefox, the
     focus off the button after a second press at the same point) says what moved */
  const where = () => send.evaluate((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(scrollY)]; });
  /* until the button has held its place on the screen for three frames (2 s at most, on a timer of its own): in WebKit
     the field took the line Enter added a frame or more late, and the button was still 24 px on its way down when
     pressed. The check says when it never settled */
  const settled = await send.evaluate((x) => new Promise((res) => {
    let last = null, calm = 0; setTimeout(() => res(false), 2000);
    const f = () => { const y = x.getBoundingClientRect().y; calm = last !== null && Math.abs(y - last) < 0.5 ? calm + 1 : 0; last = y; if (calm >= 3) res(true); else requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }));
  /* the presses that reach the button: the second one must, or "does nothing" proves nothing */
  await send.evaluate((x) => { window.__stopPresses = 0; x.addEventListener('pointerdown', () => { window.__stopPresses++; }, { capture: true }); });
  const at0 = await where();
  await send.click();
  const at1 = await where(), st = await state();
  /* the second press on the button where it is now: it moved 24 px between the two presses on a loaded runner
     (y 530 → 554, FLAKES.md), and a press at the first one's point then landed beside it */
  const now = await send.boundingBox();
  await p.mouse.move(now.x + now.width / 2, now.y + now.height / 2); await p.mouse.down(); await p.mouse.up();
  const at2 = await where(), st2 = await state(), presses = await p.evaluate(() => window.__stopPresses);
  await field.focus(); await p.keyboard.type('!');
  const typed = await field.inputValue(), kind = await send.getAttribute('data-kind');
  const pstops = await p.evaluate(() => window.__settle());
  await kindIs(p, 'send');
  check('Stop by pointer → "중지 중": the focus stays; a press on it does nothing (one onStop); the draft stays editable', st.name === '중지 중' && st.focused && st2.name === '중지 중' && st2.focused && typed === '질문\n!' && kind === 'stopping' && pstops === 1 && (await turns()) === nStop && settled && presses === 2, JSON.stringify({ st, st2, typed, kind, pstops, settled, presses, at0, at1, at2 }));
  await field.fill('질문\n');

  /* blocked: Plan first on the Fast model. The reason is visible and read as the button's description; the keyboard
     reaches the button, whose focus ring is at full strength; nothing is sent; another model clears it */
  const n = await turns();
  await hook(demo, 'button', 'plan').click();
  const reason = demo.locator('.sg-composer__reason');
  await field.focus();
  for (let i = 0; i < 8 && !(await send.evaluate((x) => document.activeElement === x)); i++) await p.keyboard.press(TAB);
  const bl = await send.evaluate((x) => {
    let o = 1; for (let e = x; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
    const cs = getComputedStyle(x);
    return { focused: document.activeElement === x, visible: x.matches(':focus-visible'), ring: parseFloat(cs.outlineWidth), style: cs.outlineStyle, opacity: o, off: x.getAttribute('aria-disabled'), desc: (x.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent).join(' ') };
  });
  /* the ledge: the card's first child, above the card's box (its lower edge the card's top), the card's room kept as
     its top margin, the reason first in it, its text 18 px in */
  const rr = await demo.locator('.sg-composer__ledge').evaluate((l) => {
    const b = l.getBoundingClientRect(), c = l.parentElement, cb = c.getBoundingClientRect(), r = l.querySelector('.sg-composer__reason');
    const range = document.createRange(); range.selectNodeContents(r);
    return [b.height > 0, getComputedStyle(l).visibility, c.firstElementChild === l && l.firstElementChild === r, Math.abs(b.bottom - cb.top) < 0.5, Math.abs(parseFloat(getComputedStyle(c).marginTop) - b.height) < 0.5, Math.round(range.getBoundingClientRect().left - cb.left)];
  });
  await p.keyboard.press('Enter');
  await field.focus(); await p.keyboard.press(`${MOD}+Enter`);
  check('blocked: the reason is visible on the ledge above the card (its first child, the room kept, the text 18 px in) and is the button\'s description; Tab reaches the button, its ring at full strength; Enter on it and the shortcut send nothing',
    bl.focused && bl.visible && bl.ring >= 2 && bl.style !== 'none' && bl.opacity === 1 && bl.off === 'true' && bl.desc === await reason.textContent() && bl.desc.includes('먼저 계획할 수 없습니다') && rr[0] && rr[1] === 'visible' && rr[2] && rr[3] && rr[4] && rr[5] === 18 && (await turns()) === n && (await field.inputValue()) === '질문\n', JSON.stringify({ bl, rr }));
  /* a pointer pressed on the blocked Send, the block cleared before release: the release sends nothing */
  await send.hover(); await p.mouse.down();
  await hook(demo, 'button', 'plan').evaluate((x) => x.click());
  const unblocked = await send.getAttribute('aria-disabled');
  await p.mouse.up();
  /* 100 ms watched (fixed: a send must not come) */
  await p.waitForTimeout(100);
  check('a pointer press on a blocked Send released after the block cleared sends nothing', unblocked === null && (await turns()) === n && (await field.inputValue()) === '질문\n', JSON.stringify({ unblocked, turns: await turns() }));
  await hook(demo, 'button', 'plan').click();
  await hook(demo, 'button', 'model').click();
  await hook(p, 'menuitemradio', 'standard').click();
  /* at once: the button can send and the field is no longer described by the reason; the ledge then goes back behind
     the card and leaves the page */
  const cleared = [await send.getAttribute('aria-disabled'), (await field.getAttribute('aria-describedby')).split(' ').some((id) => id.includes('reason'))];
  const gone = await reason.waitFor({ state: 'detached', timeout: 2000 }).then(() => true, () => false);
  check('blocked: choosing another model clears the reason at once (the button can send, the field undescribed), and the ledge leaves the page', cleared[0] === null && !cleared[1] && gone, JSON.stringify({ cleared, gone }));
  await hook(demo, 'button', 'plan').click();

  /* files and text pasted together (Chromium can put both on the clipboard): a card, and the text in the field */
  if (engine === 'chromium') {
    await field.fill('');
    const wrote = await p.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = c.height = 4; const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob, 'text/plain': new Blob(['붙여 넣은 글'], { type: 'text/plain' }) })]);
      return true;
    }).catch((e) => String(e));
    const cards = await demo.locator('.sg-composer__tray .sg-attachment').count();
    await field.focus();
    await p.keyboard.press(`${MOD}+v`);
    await until(async () => (await demo.locator('.sg-composer__tray .sg-attachment').count()) === cards + 1 && (await field.inputValue()) === '붙여 넣은 글', (v) => v);
    check('paste of a file and text together: the file becomes a card, the text goes in the field', wrote === true && (await demo.locator('.sg-composer__tray .sg-attachment').count()) === cards + 1 && (await field.inputValue()) === '붙여 넣은 글', JSON.stringify([wrote, await field.inputValue()]));
  }

  /* a file drag: the outline while over, gone on leave and on drop; the dropped file becomes a card */
  const drag = (type, target = 'textarea') => demo.locator('.sg-composer').evaluate((c, [type, target]) => new Promise((done) => {
    const dt = new DataTransfer(); dt.items.add(new File(['hello'], 'dropped-notes.txt', { type: 'text/plain' }));
    const e = new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true });
    (target === 'root' ? c : c.querySelector(target)).dispatchEvent(e);
    /* read once React has drawn the change */
    requestAnimationFrame(() => requestAnimationFrame(() => done([c.hasAttribute('data-dropping'), getComputedStyle(c).outlineStyle, e.defaultPrevented])));
  }), [type, target]);
  const over = await drag('dragenter', 'root'); const over2 = await drag('dragenter'); await drag('dragover');
  const left = await drag('dragleave');
  const out = await drag('dragleave', 'root');
  await drag('dragenter', 'root');
  const dropped = await drag('drop');
  await until(() => demo.locator('.sg-composer__tray .sg-attachment__main').evaluateAll((xs) => xs.some((x) => x.getAttribute('title') === 'dropped-notes.txt')), (v) => v);
  const titles = await demo.locator('.sg-composer__tray .sg-attachment__main').evaluateAll((xs) => xs.map((x) => x.getAttribute('title')));
  check('file drag: an outline while over (through children), gone when it leaves and on drop; the file becomes a card', over[0] && over[1] === 'dashed' && over2[0] && left[0] && !out[0] && !dropped[0] && dropped[2] && titles.includes('dropped-notes.txt'), JSON.stringify({ over, over2, left, out, dropped, titles }));
  const radius = await demo.locator('.sg-composer__tray .sg-attachment').first().evaluate((x) => getComputedStyle(x).borderTopLeftRadius);
  check('a card in the tray takes 26 − 6 = 20 px corners', radius === '20px', radius);

  /* more cards than fit: one row of 240 px cards that scrolls sideways; the card added last is brought into view */
  const tray = demo.locator('.sg-composer__tray');
  const had = await tray.locator('.sg-attachment').count();
  for (let i = 0; i < 6; i++) await demo.getByRole('button', { name: C.attach }).click();
  /* until the six cards are there and the last added is in view, then still */
  need(await until(() => tray.evaluate((t, n) => { const r = t.getBoundingClientRect(), cards = t.querySelectorAll('.sg-attachment'), last = cards[cards.length - 1]?.getBoundingClientRect(); return cards.length === n && !!last && last.left >= r.left - 1 && last.right <= r.right + 1; }, had + 6), (v) => v), 'the six cards were not added, the last in view');
  need(await settle(p), 'the tray did not come to rest');
  const t1 = await tray.evaluate((t) => {
    const r = t.getBoundingClientRect(), cards = [...t.querySelectorAll('.sg-attachment')].map((c) => c.getBoundingClientRect()), last = cards[cards.length - 1];
    return { scrolls: t.scrollWidth > t.clientWidth + 1, oneRow: cards.every((c) => Math.abs(c.top - cards[0].top) < 0.5), widths: [...new Set(cards.map((c) => Math.round(c.width)))], heights: [...new Set(cards.map((c) => Math.round(c.height)))],
      height: r.height, lastInView: last.left >= r.left - 1 && last.right <= r.right + 1, start: t.hasAttribute('data-sg-more-start'), end: t.hasAttribute('data-sg-more-end'),
      role: t.getAttribute('role'), tab: t.getAttribute('tabindex'), name: document.getElementById(t.getAttribute('aria-labelledby'))?.textContent };
  });
  check('many cards: one row of 240 px cards, 52 px tall; the tray scrolls sideways, the added card in view, the start faded', t1.scrolls && t1.oneRow && JSON.stringify(t1.widths) === '[240]' && JSON.stringify(t1.heights) === '[52]' && near(t1.height, 52, 1) && t1.lastInView && t1.start && !t1.end, JSON.stringify(t1));
  check('a tray that scrolls is a Tab stop named "첨부 파일"', t1.role === 'group' && t1.tab === '0' && t1.name === '첨부 파일', JSON.stringify(t1));
  /* the fade is drawn, not only marked: 24 px at the start, none at the end */
  const fade = await tray.evaluate((t) => [getComputedStyle(t).getPropertyValue('--_fade-s').trim(), getComputedStyle(t).getPropertyValue('--_fade-e').trim(), getComputedStyle(t).maskImage || getComputedStyle(t).webkitMaskImage]);
  check('the start fades by 24 px (the mask drawn), the end not', fade[0] === '24px' && fade[1] === '0px' && /gradient/.test(fade[2]), JSON.stringify(fade));
  /* a short-named card sized to its content (a message's files) keeps its one-row layout: 52 px, the buttons beside */
  const alone = await tray.evaluate((t) => {
    const c = [...t.querySelectorAll('.sg-attachment')].sort((a, b) => a.querySelector('.sg-attachment__name').textContent.length - b.querySelector('.sg-attachment__name').textContent.length)[0];
    const wrap = document.createElement('div'); wrap.style.cssText = 'display: inline-flex; position: absolute; left: 0; top: 0;';
    const copy = c.cloneNode(true); copy.style.inlineSize = 'auto'; wrap.append(copy); document.body.append(wrap);
    const r = copy.getBoundingClientRect(), out = [Math.round(r.width), Math.round(r.height), copy.querySelector('.sg-attachment__name').textContent]; wrap.remove(); return out;
  });
  check('a short-named card sized to its content stays one row (52 px)', alone[1] === 52, JSON.stringify(alone));
  /* the wheel: back to the start, a turn down over the tray scrolls it toward the end, not the page */
  await tray.evaluate((t) => { t.scrollLeft = 0; });
  /* until the fades are reported for the start (an IntersectionObserver) */
  await until(() => tray.evaluate((t) => !t.hasAttribute('data-sg-more-start') && t.hasAttribute('data-sg-more-end')), (v) => v);
  const atStart = await tray.evaluate((t) => [t.hasAttribute('data-sg-more-start'), t.hasAttribute('data-sg-more-end')]);
  const tb = await tray.boundingBox(), y0 = await p.evaluate(() => scrollY);
  await p.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
  await p.mouse.wheel(0, 120);
  await p.waitForFunction((t) => t.scrollLeft !== 0, await tray.elementHandle(), { timeout: 2000 }).catch(() => {});
  const wheeled = await tray.evaluate((t) => Math.abs(t.scrollLeft)), y1 = await p.evaluate(() => scrollY);
  check('at the start only the end fades; a wheel turn over the tray scrolls it sideways, not the page', !atStart[0] && atStart[1] && wheeled > 0 && y1 === y0, JSON.stringify({ atStart, wheeled, y0, y1 }));
  /* reached from the keyboard: back from the field, past the cards' buttons; the arrow keys scroll it */
  await tray.evaluate((t) => { t.scrollLeft = 0; });
  await field.focus();
  for (let i = 0; i < 30 && !(await tray.evaluate((t) => document.activeElement === t)); i++) await p.keyboard.press(engine === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab');
  await tray.evaluate((t) => { t.scrollLeft = 0; });
  /* a card a press (its 240 px and the gap, the composer's 6 px inset: the distance between two cards' starts), End to
     the end, Home back to the start */
  const pitch = await tray.evaluate((t) => { const [a, c] = t.querySelectorAll('.sg-attachment'); return Math.abs(c.getBoundingClientRect().left - a.getBoundingClientRect().left); });
  await p.keyboard.press('ArrowRight');
  await p.waitForFunction(([t, pitch]) => Math.abs(t.scrollLeft) >= pitch - 1, [await tray.elementHandle(), pitch], { timeout: 2000 }).catch(() => {});
  const t2 = await tray.evaluate((t) => ({ left: Math.abs(t.scrollLeft), focused: document.activeElement === t, ring: getComputedStyle(t).outlineStyle }));
  /* two quick presses add up: two cards on */
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
  await p.waitForFunction(([t, pitch]) => Math.abs(t.scrollLeft) >= 3 * pitch - 1 || Math.abs(t.scrollLeft) >= t.scrollWidth - t.clientWidth - 1, [await tray.elementHandle(), pitch], { timeout: 2000 }).catch(() => {});
  const two = await tray.evaluate((t) => [Math.abs(t.scrollLeft), t.scrollWidth - t.clientWidth]);
  check('two quick presses of → move the tray two cards', near(two[0], Math.min(3 * pitch, two[1]), 1) && near(pitch, 246, 0.5), JSON.stringify({ two, pitch }));
  await p.keyboard.press('End');
  await p.waitForFunction((t) => Math.abs(t.scrollLeft) >= t.scrollWidth - t.clientWidth - 1, await tray.elementHandle(), { timeout: 2000 }).catch(() => {});
  /* the fades follow an IntersectionObserver, which reports after the scroll has settled */
  await p.waitForFunction((t) => !t.hasAttribute('data-sg-more-end'), await tray.elementHandle(), { timeout: 2000 }).catch(() => {});
  const atEnd = await tray.evaluate((t) => [Math.abs(t.scrollLeft), t.scrollWidth - t.clientWidth, t.hasAttribute('data-sg-more-end')]);
  await p.keyboard.press('Home');
  await p.waitForFunction((t) => t.scrollLeft === 0, await tray.elementHandle(), { timeout: 2000 }).catch(() => {});
  const home = await tray.evaluate((t) => t.scrollLeft);
  check('the tray reached by Shift+Tab, with a ring; → moves it a card, End to the end, Home back', near(t2.left, pitch, 1) && t2.focused && t2.ring !== 'none' && near(atEnd[0], atEnd[1], 1) && !atEnd[2] && home === 0, JSON.stringify({ t2, atEnd, home }));
  /* across its width by one pixel, both ways: the list held at the tray's width, then one pixel more, then back;
     focused, the stop stays until the focus leaves */
  const across = await tray.evaluate((t) => new Promise((done) => {
    const list = t.querySelector('.sg-composer__tray-list'), cards = [...list.children];
    const out = [];
    const frames = (fn) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(fn, 50)));
    const read = (tag) => out.push([tag, t.scrollWidth - t.clientWidth, t.getAttribute('tabindex'), document.activeElement === t]);
    const w = t.clientWidth;
    for (const c of cards.slice(1)) c.style.display = 'none';
    list.style.width = `${w}px`; list.style.minWidth = '0'; list.style.overflow = 'hidden';
    t.scrollLeft = 0; t.blur();
    frames(() => { read('at the width');
      list.style.width = `${w + 1}px`;
      frames(() => { read('1 px over');
        t.focus();
        list.style.width = `${w}px`;
        frames(() => { read('back, focused');
          t.blur();
          frames(() => { read('back, left');
            for (const c of cards) c.style.display = ''; list.style.width = ''; list.style.minWidth = ''; list.style.overflow = '';
            done(out);
          });
        });
      });
    });
  }));
  check('the tray across its width by one pixel, both ways: a stop exactly while it scrolls (kept while focused)', JSON.stringify(across.map(([, o, tab, f]) => [o, tab, f])) === JSON.stringify([[0, null, false], [1, '0', false], [0, '0', true], [0, null, false]]), JSON.stringify(across));
});

/* ---------------------------------------------------------------- narrow: the row scrolls in one line (the default),
   Attach and Send fixed at its ends, every control on Send's centre; 'wrap' would wrap */
for (const [lang, w] of [['ko', 390], ['en', 390], ['ko', 320]]) test(`narrow: ${w} px (${lang})`, async ({ newPage }) => {
  const { p, demo } = await open(newPage, `lang=${lang}`, w);
  /* the fades come from an IntersectionObserver: wait for its first report */
  await p.waitForFunction(() => document.querySelector('[data-demo="composer"] .sg-composer__controls')?.hasAttribute('data-sg-more-end'), null, { timeout: 3000 }).catch(() => {});
  const m = await demo.evaluate((d) => {
    const c = d.querySelector('.sg-composer'), row = c.querySelector('.sg-composer__controls'), s = c.querySelector('.sg-composer__send'), a = c.querySelector('.sg-composer__attach'), r = (e) => e.getBoundingClientRect();
    const mid = (x) => x.top + x.height / 2;
    const items = [a, ...[...row.querySelector('.sg-composer__controls-list').children].filter((x) => !x.hidden)].map(r);
    return { overflow: c.dataset.sgControls, scrolls: row.scrollWidth > row.clientWidth, end: row.hasAttribute('data-sg-more-end'), start: row.hasAttribute('data-sg-more-start'),
      sw: r(s).width, sh: r(s).height, endGap: +(r(c).right - r(s).right).toFixed(2), attachStart: +(r(a).left - r(c).left).toFixed(2),
      centres: items.map((x) => +(mid(x) - mid(r(s))).toFixed(2)), beforeSend: r(row).right <= r(s).left + 0.5, afterAttach: r(row).left >= r(a).right - 0.5 };
  });
  const page = await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth);
  check(`${w} px (${lang}): one row that scrolls (its end faded), Attach 6 px from the start and the button whole (40 × 40) 6 px from the end; every control on the button's centre (≤ 0.5 px); no page scroll`,
    m.overflow === 'scroll' && m.scrolls && m.end && !m.start && m.sw === 40 && m.sh === 40 && near(m.endGap, 6, 0.5) && near(m.attachStart, 6, 0.5) && m.centres.every((x) => Math.abs(x) <= 0.5) && m.beforeSend && m.afterAttach && page, JSON.stringify({ ...m, page }));
  /* the offline reason: balanced lines, no word left alone on the last (#302) */
  const lines = await p.locator('[data-demo="composer-blocked"] .sg-composer__reason').evaluate((r) => {
    const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT), at = {};
    for (let n; (n = w.nextNode());) for (let i = 0; i < n.length; i++) { const g = document.createRange(); g.setStart(n, i); g.setEnd(n, i + 1); const t = Math.round(g.getBoundingClientRect().top); at[t] = (at[t] ?? '') + n.data[i]; }
    return Object.values(at).map((x) => x.trim());
  });
  check(`${w} px (${lang}): the offline reason's last line at least a third as long as its longest`, lines.length === 1 || lines.at(-1).length * 3 >= Math.max(...lines.map((x) => x.length)), JSON.stringify(lines));
});

/* ---------------------------------------------------------------- the row of controls: Tab order, reveal, the wheel,
   focus rings not clipped, the fades off for the keyboard, a popover whose chip scrolls wholly out closes (the focus
   to the field, the row left where it was) */
test('the row of controls', async ({ newPage }) => {
  const { p, demo, field } = await open(newPage, 'lang=ko', 320);
  const row = demo.locator('.sg-composer__controls');
  await field.focus();
  const order = [];
  for (let i = 0; i < 5; i++) { await p.keyboard.press(TAB); order.push(await p.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent.trim())); }
  check('Tab order: the field, Attach, the app\'s controls, Send', JSON.stringify(order) === JSON.stringify(['파일 첨부', '먼저 계획', '빠름', '도구', '보내기']), JSON.stringify(order));
  /* back to 도구 (at the row's end): brought into view, its ring whole inside the row (4 px of room), no fade */
  await p.keyboard.press(`Shift+${TAB}`);
  /* until the focus is on 도구, then until its reveal has run out */
  await until(() => p.evaluate(() => document.activeElement?.dataset.case), (v) => v === 'tools');
  need(await settle(p), 'the row did not come to rest after Shift+Tab');
  const tools = await row.evaluate((r) => {
    const a = document.activeElement, ar = a.getBoundingClientRect(), rr = r.getBoundingClientRect(), cs = getComputedStyle(a);
    const ring = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
    return { name: a.textContent.trim(), inView: ar.left - ring >= rr.left - 0.5 && ar.right + ring <= rr.right + 0.5, mask: getComputedStyle(r).maskImage, scrolled: r.scrollLeft, ring };
  });
  check('a control reached by Shift+Tab at the row\'s end is brought into view with its whole ring, the fades off', tools.name === '도구' && tools.ring > 0 && tools.inView && tools.mask === 'none' && tools.scrolled > 0, JSON.stringify(tools));
  /* the wheel over the row scrolls it, not the page */
  await row.evaluate((r) => { r.scrollLeft = 0; });
  await field.focus();
  const y0 = await p.evaluate(() => scrollY);
  await row.hover(); await p.mouse.wheel(0, 120);
  /* until the row has moved, then at rest */
  await until(() => row.evaluate((r) => r.scrollLeft > 0), (v) => v);
  await settle(p);
  const wheeled = await row.evaluate((r) => r.scrollLeft), y1 = await p.evaluate(() => scrollY);
  check('a wheel turn over the row scrolls it sideways, not the page', wheeled > 0 && y1 === y0, JSON.stringify({ wheeled, y0, y1 }));
  /* 도구's popover opened at the row's end; the row scrolled back to its start takes 도구 wholly out: it closes, the
     focus goes to the field (not to the chip out of sight), and the row stays where it was scrolled */
  await row.evaluate((r) => { r.scrollLeft = r.scrollWidth; });
  await settle(p);
  await hook(demo, 'button', 'tools').click();
  await hook(p, 'dialog', 'tools-popover').waitFor();
  await p.waitForFunction(() => !!document.activeElement?.closest('.sg-portal'));   /* the focus in the popover */
  await row.evaluate((r) => { r.scrollLeft = 0; });
  /* until the popover has closed with the focus in the field, then still */
  await until(() => p.evaluate(() => !document.querySelector('.sg-portal [role="dialog"]:not([inert])') && document.activeElement?.tagName === 'TEXTAREA'), (v) => v);
  await settle(p);
  const gone = await row.evaluate((r) => ({ left: r.scrollLeft, chip: (() => { const c = r.querySelector('.sg-chip[data-case="tools"]').getBoundingClientRect(), b = r.getBoundingClientRect(); return c.left >= b.right - 0.5; })() }));
  const after = await p.evaluate(() => ({ open: !!document.querySelector('.sg-portal [role="dialog"]:not([inert])'), focus: document.activeElement?.tagName, expanded: document.querySelector('[data-demo="composer"] .sg-chip[data-case="tools"]').getAttribute('aria-expanded') }));
  check('a popover whose chip the row scrolls wholly out closes; the focus goes to the field; the row stays scrolled', gone.chip && gone.left === 0 && !after.open && after.expanded === 'false' && after.focus === 'TEXTAREA', JSON.stringify({ gone, after }));
  /* a menu open while its chip stays partly in view follows it: the chip scrolled until part of it is past the row's
     start */
  await hook(demo, 'button', 'model').click();
  await p.getByRole('menu').waitFor();
  const chip = hook(demo, 'button', 'model');
  const before = await p.evaluate(() => document.querySelector('.sg-portal .sg-menu').getBoundingClientRect().left);
  const part = await row.evaluate((r) => {
    const c = r.querySelector('.sg-chip[data-case="model"]'), b = r.getBoundingClientRect();
    r.scrollLeft += c.getBoundingClientRect().left - (b.left + r.clientLeft) + c.getBoundingClientRect().width / 2;
    return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => { const q = c.getBoundingClientRect(); done({ partly: q.left < b.left + r.clientLeft && q.right > b.left + r.clientLeft, moved: q.left }); })));
  });
  /* until the menu has moved with its chip */
  const after2 = await until(() => p.evaluate(() => document.querySelector('.sg-portal .sg-menu')?.getBoundingClientRect().left ?? null), (v) => v !== null && v < before - 10);
  check('a menu whose chip stays partly in the row stays open and follows it', part.partly && (await p.getByRole('menu').count()) === 1 && after2 !== null && after2 < before - 10, JSON.stringify({ part, before, after2 }));
  void chip;
  await p.keyboard.press('Escape');
});

/* ---------------------------------------------------------------- the attachments limit on the ledge (the
   composer's notice area): a meter (not focusable, named, its amount in words) after the app's summary, never in the
   row of controls; its track centred on the amount's line, the ledge's text centred in its visible part and 18 px in
   (≤ 0.5 px), stacked fine and coarse; past the limit (a file added until over 20 MB) the danger colour and, beside
   the app's reason, "한도 초과"; nothing attached, no ledge (the example's one-line floating composer at 1280); in the
   dock, the list's end room includes the ledge */
for (const coarse of [false, true]) test(`the attachments limit, ${coarse ? 'coarse' : 'fine'}`, async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko', 390, coarse ? { hasTouch: true, ...(engine === 'chromium' ? { isMobile: true } : {}) } : {});
  if (coarse && !(await p.evaluate(() => matchMedia('(pointer: coarse)').matches))) return skip('limit, coarse', 'no (pointer: coarse) here');
  const q = p.locator('[data-demo="composer-queued"]');
  await q.scrollIntoViewIfNeeded();
  const read = () => q.evaluate((d) => {
    const c = d.querySelector('.sg-composer'), l = c.querySelector('.sg-composer__ledge'), lim = l.querySelector('.sg-composer__limit'), m = lim.querySelector('.sg-composer__limit-meter');
    const box = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
    const mid = (r) => r.top + r.height / 2, lb = l.getBoundingClientRect(), cs = getComputedStyle(l), lh = parseFloat(cs.lineHeight);
    const text = box(m.querySelector('.sg-composer__limit-text')), track = m.querySelector('.sg-composer__limit-track').getBoundingClientRect();
    const first = box(l.querySelector('.sg-composer__reason, .sg-composer__summary'));
    return { role: m.getAttribute('role'), name: document.getElementById(m.getAttribute('aria-labelledby'))?.textContent, said: m.getAttribute('aria-valuetext'), tab: m.tabIndex, text: m.querySelector('.sg-composer__limit-text').textContent,
      words: lim.querySelector('.sg-composer__limit-words')?.textContent ?? null, state: lim.dataset.state ?? null, colour: getComputedStyle(lim).color,
      afterSummary: lim.previousElementSibling?.classList.contains('sg-composer__summary') ?? false, inBody: !!c.querySelector('.sg-composer__body .sg-composer__limit'),
      track: +(mid(track) - mid(text)).toFixed(2), centre: +(mid(first) - (lb.top + parseFloat(cs.paddingTop) + lh / 2)).toFixed(2), inset: +(first.left - c.getBoundingClientRect().left).toFixed(1),
      lines: Math.round((lb.height - 16) / lh) };
  });
  const tag = coarse ? 'coarse' : 'fine';
  const m = await read();
  check(`limit (${tag}): on the ledge after the summary, never in the row; a meter named "첨부 파일 한도", "1.73MB / 20MB", said "20MB 중 1.73MB", not focusable; the track centred on the amount, the text on the ledge's line, 18 px in (≤ 0.5 px)`,
    m.role === 'meter' && m.name === '첨부 파일 한도' && m.text === '1.73MB / 20MB' && m.said === '20MB 중 1.73MB' && m.tab < 0 && m.afterSummary && !m.inBody && m.words === null && Math.abs(m.track) <= 0.5 && Math.abs(m.centre) <= 0.5 && near(m.inset, 18, 0.5), JSON.stringify(m));
  /* over: files added until past 20 MB; the app blocks Send with its reason, first on the ledge, and the limit says
     "한도 초과" in the danger colour; the ledge grows to more lines, the facts from the text start */
  for (let i = 0; i < 40 && (await read()).state !== 'over'; i++) await q.getByRole('button', { name: C.attach }).click();
  /* until the app's reason is on the ledge, then still */
  await until(() => q.locator('.sg-composer__reason').count(), (n) => n > 0);
  await settle(p);
  const o = await read();
  const reasonText = await q.locator('.sg-composer__reason').textContent();
  check(`limit (${tag}): past the limit, the app's reason first on the ledge, then "한도 초과" before the amount in the danger colour, said ", 한도 초과"; the track centred (≤ 0.5 px)`,
    o.state === 'over' && o.words === '한도 초과' && o.said.endsWith(', 한도 초과') && o.colour !== m.colour && reasonText.includes('20MB를 넘었습니다') && o.lines >= 2 && Math.abs(o.track) <= 0.5 && near(o.inset, 18, 0.5), JSON.stringify(o));
});
test('the limit in the dock', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('rm=1&lang=ko&layout=float-line')}#/conversation-example`);
  const card = p.locator('.sg-composer-dock__main > .sg-composer');
  await card.waitFor();
  const none = await card.evaluate((c) => [c.dataset.sgLayout, c.querySelector('.sg-composer__ledge'), c.querySelector('.sg-composer__limit'), getComputedStyle(c).marginTop]);
  check('limit (one line, in the dock): nothing attached, no limit and no ledge (no room above the card)', JSON.stringify(none) === JSON.stringify(['inline', null, null, '0px']), JSON.stringify(none));
  /* offline: the ledge comes out; the list's end room grows by the ledge, the card's top (in the dock) does not move.
     A turn first, so the dock holds a message list (not the empty state) */
  await p.locator('[data-suggestions] .sg-chip').first().click();
  await p.locator('.sg-composer-dock .sg-messagelist').waitFor();
  /* until the message is delivered and answered (an assistant's turn there), so going offline cuts an answer off
     rather than failing the send */
  await p.locator('.sg-composer-dock .sg-messagelist .sg-message--assistant').first().waitFor({ timeout: 5000 });
  const read = () => card.evaluate((c) => {
    const dock = c.closest('.sg-composer-dock'), list = dock.querySelector('.sg-messagelist'), r = c.querySelector('.sg-composer__ledge');
    /* from the dock's bottom (a banner the example shows offline moves the dock's top) */
    return { top: +(dock.getBoundingClientRect().bottom - c.getBoundingClientRect().top).toFixed(1), ledge: r ? r.getBoundingClientRect().height : 0, end: parseFloat(getComputedStyle(list).getPropertyValue('--sg-messagelist-end-inset')) || 0 };
  });
  const before = await read();
  await p.locator('[data-sim] [role="radio"], [data-sim] button').nth(2).click();
  /* until the ledge is out and the list's end room has followed it, then still */
  await until(read, (v) => v.ledge > 20 && Math.abs(v.end - before.end - v.ledge) <= 1);
  await settle(p);
  const after = await read();
  check('dock: the ledge comes out above the card (its top unmoved) and the list\'s end room grows by the ledge', Math.abs(after.top - before.top) <= 0.5 && after.ledge > 20 && Math.abs(after.end - before.end - after.ledge) <= 1, JSON.stringify({ before, after }));
});

/* ---------------------------------------------------------------- one line (layout="inline"): every button centred on
   the field's text line, one line and grown (|Δ| ≤ 0.5 px), fine and coarse pointers; the text 12 px (fine) or 15 px
   (coarse) after Attach's 18 px glyph; too narrow, stacked, the draft and the focus kept */
for (const coarse of [false, true]) test(`one line, ${coarse ? 'coarse' : 'fine'}`, async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko', 390, coarse ? { hasTouch: true, ...(engine === 'chromium' ? { isMobile: true } : {}) } : {});
  const isCoarse = await p.evaluate(() => matchMedia('(pointer: coarse)').matches);
  if (coarse && !isCoarse) return skip('one line, coarse', 'this engine does not emulate (pointer: coarse)');
  const il = p.locator('[data-demo="composer-inline"]'), f = il.locator('textarea:not([aria-hidden])');
  await il.scrollIntoViewIfNeeded();
  const centres = () => il.evaluate((d) => {
    const c = d.querySelector('.sg-composer'), ta = c.querySelector('textarea:not([aria-hidden])'), cs = getComputedStyle(ta), tr = ta.getBoundingClientRect(), lh = parseFloat(cs.lineHeight);
    const last = tr.bottom - parseFloat(cs.paddingBottom) - lh / 2, mid = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
    const ctl = ta.closest('.sg-field__control'), glyph = c.querySelector('.sg-composer__attach svg').getBoundingClientRect();
    return { layout: c.dataset.sgLayout, lines: Math.round((tr.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / lh), pad: parseFloat(cs.paddingTop),
      offs: [...c.querySelectorAll('.sg-composer__attach, .sg-composer__send')].map((e) => +(mid(e) - last).toFixed(2)),
      gap: +(ctl.getBoundingClientRect().left + parseFloat(getComputedStyle(ctl).paddingLeft) - glyph.right).toFixed(2), h: c.querySelector('.sg-composer__send').getBoundingClientRect().height };
  });
  const tag = coarse ? 'coarse' : 'fine';
  const empty = await centres();
  await f.fill('메모를 요약해 줘');
  const one = await centres();
  await f.fill('세 가지 주제를 설문 결과와 비교하고, 데이터로 답할 수 없는 것을 알려 줘. 인용은 원문 그대로 두고 출처를 함께 적어 줘.');
  const grown = await centres();
  const pad = coarse ? 12 : 8, gap = coarse ? 15 : 12;
  check(`one line (${tag}): inline, the field's padding ${pad} px; Attach and Send centred on the text line, empty and typed (≤ 0.5 px); the text ${gap} px after the glyph`,
    [empty, one].every((m) => m.layout === 'inline' && m.lines === 1 && m.pad === pad && m.offs.every((x) => Math.abs(x) <= 0.5) && near(m.gap, gap, 0.5)), JSON.stringify({ empty, one }));
  check(`one line (${tag}): grown, the buttons centred on the last line (≤ 0.5 px)`, grown.layout === 'inline' && grown.lines >= 3 && grown.offs.every((x) => Math.abs(x) <= 0.5), JSON.stringify(grown));
  /* too narrow: stacked, the same field with its draft and its focus; wide again: one line */
  await f.focus();
  const switched = await il.evaluate((d) => new Promise((done) => {
    const c = d.querySelector('.sg-composer'), ta = c.querySelector('textarea:not([aria-hidden])');
    /* until the layout is `want` (2 s at most), read a frame later */
    const at = (want, then) => { const t0 = performance.now(); const look = () => (c.dataset.sgLayout === want || performance.now() - t0 > 2000 ? requestAnimationFrame(then) : requestAnimationFrame(look)); look(); };
    c.style.width = '200px';
    at('stacked', () => {
      const narrow = [c.dataset.sgLayout, c.querySelector('textarea:not([aria-hidden])') === ta, ta.value.length > 0, document.activeElement === ta];
      c.style.width = '';
      at('inline', () => done({ narrow, wide: c.dataset.sgLayout }));
    });
  }));
  check(`one line (${tag}): narrower than ten characters for the field it is stacked, the field the same element with its draft and focus; wide again, one line`,
    JSON.stringify(switched) === JSON.stringify({ narrow: ['stacked', true, true, true], wide: 'inline' }), JSON.stringify(switched));
});

/* ---------------------------------------------------------------- the ledge (offline demo): two lines (a 280 px composer), the
   text centred in its visible part (≤ 0.5 px), 18 px in; nothing above overlapped; right to left mirrored */
for (const dir of ['ltr', 'rtl']) test(`the ledge, ${dir}`, async ({ newPage }) => {
  /* wide, so the reason starts on one line and the narrower composer below wraps it again */
  const { p } = await open(newPage, 'lang=ko', 1280);
  /* with motion (open() reduces it): a rewrap must not move it either way */
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko')}#/conversation`);
  const d = p.locator('[data-demo="composer-blocked"]');
  await d.locator('.sg-composer__ledge[data-sg-fit]').waitFor();
  await p.evaluate(() => document.fonts.ready);
  await d.scrollIntoViewIfNeeded();
  /* one line, then narrow enough that the reason takes two lines in any font (a phone's 390 px did not in the CI's) */
  const before = await d.evaluate((el) => el.querySelector('.sg-composer__ledge').offsetHeight);
  await d.evaluate((el, dir) => { el.dir = dir; el.querySelector('.sg-composer').style.maxWidth = '280px'; }, dir);
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const m = await d.evaluate((el, [dir, before]) => {
    const c = el.querySelector('.sg-composer'), r = c.querySelector('.sg-composer__ledge'), pr = r.getBoundingClientRect(), cr = c.getBoundingClientRect();
    const range = document.createRange(); range.selectNodeContents(r.querySelector('.sg-composer__reason')); const tr = range.getBoundingClientRect();
    /* what is above the card in the demo: the demo's stage top (the ledge is inside it, overlapping nothing above) */
    const stage = c.parentElement.getBoundingClientRect();
    return { lines: Math.round((pr.height - 16) / parseFloat(getComputedStyle(r).lineHeight)), centre: +((tr.top + tr.bottom) / 2 - (pr.top + pr.bottom) / 2).toFixed(2),
      inset: dir === 'rtl' ? +(cr.right - tr.right).toFixed(1) : +(tr.left - cr.left).toFixed(1), top: +(pr.top - el.getBoundingClientRect().top).toFixed(1), prev: pr.top >= stage.top - 0.5,
      flush: Math.abs(pr.left - cr.left) < 0.5 && Math.abs(pr.right - cr.right) < 0.5,
      /* rewrapped by the width, not by new words: taken at once, nothing animating */
      anims: c.getAnimations().length + r.getAnimations().length, grew: r.offsetHeight > before + 10 };
  }, [dir, before]);
  check(`ledge (${dir}): two lines (a 280 px composer, rewrapped at once, not animated), the text centred in its visible part (≤ 0.5 px), 18 px in, flush with the card, nothing overlapped`,
    m.lines === 2 && m.grew && m.anims === 0 && Math.abs(m.centre) <= 0.5 && near(m.inset, 18, 1) && m.flush && m.top >= 0 && m.prev, JSON.stringify(m));
});
/* the row: every control one height, the card's corner half of it plus the 6 px inset; the field without a groove,
   the card taking its focus ring (and not a button's) */
test('the row: one height, the card\'s corner, the focus ring', async ({ newPage }) => {
  const { demo, field, send } = await open(newPage, 'lang=ko');
  const row = await demo.evaluate((d) => {
    const c = d.querySelector('.sg-composer'), bar = [c.querySelector('.sg-composer__attach'), ...[...c.querySelector('.sg-composer__controls-list').children].filter((e) => !e.hidden), c.querySelector('.sg-composer__send')];
    const ctl = c.querySelector('.sg-field__control'), cs = getComputedStyle(ctl);
    return { heights: bar.map((e) => e.getBoundingClientRect().height), corner: getComputedStyle(c).borderTopLeftRadius, send: getComputedStyle(c.querySelector('.sg-composer__send')).borderTopLeftRadius,
      groove: [cs.backgroundColor, cs.boxShadow] };
  });
  check('the row: every control 40 px (the app\'s chip too), a 26 px card corner, a round button', row.heights.length >= 3 && row.heights.every((h) => near(h, 40, 0.5)) && row.corner === '26px' && row.send === '20px', JSON.stringify(row));
  check('the field has no groove of its own', row.groove[0] === 'rgba(0, 0, 0, 0)' && row.groove[1] === 'none', JSON.stringify(row.groove));
  const ringOf = () => demo.evaluate((d) => getComputedStyle(d.querySelector('.sg-composer')).boxShadow);
  const rest = await ringOf();
  await field.focus();
  const focused = await ringOf();
  await send.focus();
  const onSend = await ringOf();
  check('the field focused: the card takes the focus ring; a button focused: it does not', focused !== rest && focused.includes('1.5px') && onSend === rest, JSON.stringify({ rest, focused, onSend }));
});

/* ---------------------------------------------------------------- a press on an empty part of the card goes to the field */
for (const width of [1280, 390]) test(`a press on an empty part, ${width} px`, async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko', width);
  for (const name of ['composer', 'composer-minimal', 'composer-inline']) {
    const root = p.locator(`[data-demo="${name}"]`), f = root.locator('textarea:not([aria-hidden])');
    await f.fill('물은 언제 주나요');
    await f.evaluate((t) => { t.setSelectionRange(2, 5); t.addEventListener('blur', () => { t.dataset.blurs = String(Number(t.dataset.blurs) + 1); }); });
    await root.locator('.sg-composer').evaluate((c) => c.scrollIntoView({ block: 'center' }));
    await settle(p);
    /* the rim's middle at the top, and the gap beside Send at the button's middle */
    /* (at 390 px the first one's row is full and scrolls: a control is there) */
    const at = await root.locator('.sg-composer').evaluate((c, full) => {
      const r = c.getBoundingClientRect(), s = c.querySelector('.sg-composer__send').getBoundingClientRect();
      const points = { rim: [r.left + r.width / 2, r.top + 3], ...(full ? {} : { gap: [s.left - 3, s.top + s.height / 2] }) };
      const under = Object.values(points).map(([x, y]) => getComputedStyle(document.elementFromPoint(x, y)).cursor);
      return { points, under, send: getComputedStyle(c.querySelector('.sg-composer__send')).cursor };
    }, width === 390 && name === 'composer');
    check(`${name}: the rim and the gap show the field's pointer, Send its own`, at.under.every((c) => c === 'text') && at.send !== 'text', JSON.stringify(at));
    const read = () => f.evaluate((t) => ({ on: document.activeElement === t, sel: [t.selectionStart, t.selectionEnd].join(), blurs: t.dataset.blurs }));
    for (const [where, xy] of Object.entries(at.points)) {
      await f.evaluate((t) => { t.blur(); t.dataset.blurs = '0'; });
      await p.mouse.click(...xy);
      const first = await read();
      await settle(p);
      await p.mouse.click(...xy);
      const again = await read();
      check(`${name}, ${where}: the field takes the focus with its selection, and keeps both on a second press`, first.on && first.sel === '2,5' && again.on && again.sel === '2,5' && again.blurs === '0', JSON.stringify({ first, again }));
      await settle(p);
    }
  }
});
/* (away from the field and the button: a browser moves a finger's tap to a control close by) */
test('a tap on an empty part, and a swipe from one', async ({ newPage }) => {
  if (engine === 'firefox') return skip('a tap on an empty part', 'no touch context in Firefox');
  const { p, ctx, mini } = await open(newPage, 'lang=ko', 390, { hasTouch: true, isMobile: true });
  const f = mini.locator('textarea:not([aria-hidden])');
  await mini.locator('.sg-composer').evaluate((c) => c.scrollIntoView({ block: 'center' }));
  await settle(p);
  const row = () => mini.locator('.sg-composer').evaluate((c) => { const r = c.getBoundingClientRect(), s = c.querySelector('.sg-composer__send').getBoundingClientRect(); return [(r.left + s.left) / 2, s.top + s.height / 2 + 8]; });
  const on = () => f.evaluate((t) => document.activeElement === t);
  if (engine === 'chromium') {
    const cdp = await ctx.newCDPSession(p), [x, y] = await row(), y0 = await p.evaluate(() => scrollY);
    const touch = (type, dy) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y - dy }] });
    await touch('touchStart', 0);
    for (let d = 10; d <= 120; d += 10) await touch('touchMove', d);
    await touch('touchEnd');
    await settle(p);
    const moved = (await p.evaluate(() => scrollY)) - y0;
    check('a swipe from the empty row scrolls the page and does not focus the field', moved > 40 && !(await on()), String(moved));
  }
  await p.touchscreen.tap(...await row());
  const first = await on();
  await settle(p);
  await f.evaluate((t) => { t.dataset.blurs = '0'; t.addEventListener('blur', () => { t.dataset.blurs = '1'; }); });
  await p.touchscreen.tap(...await row());
  check('a tap there focuses the field; a second one keeps the focus', first && await on() && (await f.getAttribute('data-blurs')) === '0', String(first));
});
/* the field just past the window's lower edge, the card's upper rim in sight: a tap lets the browser bring the field into
   view, which on a phone is what lifts it above the keyboard; a mouse press moves nothing. In view is the line to type
   on, the field's middle: WebKit on Linux scrolls just far enough for that, on a Mac for the whole field. (The tap in WebKit alone:
   Chromium moves a finger's tap this close to the field into the field itself, and Firefox has no touch context) */
test('a press on the rim with the field out of view: a tap brings it in, a click does not', async ({ newPage }) => {
  for (const by of engine === 'webkit' ? ['tap', 'click'] : ['click']) {
    const { p, mini } = await open(newPage, 'lang=ko', 390, by === 'tap' ? { hasTouch: true, isMobile: true } : {});
    const f = mini.locator('textarea:not([aria-hidden])');
    const [x, y] = await mini.locator('.sg-composer').evaluate((c) => { scrollBy({ top: c.getBoundingClientRect().top + 8 - innerHeight, behavior: 'instant' }); const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + 4]; });
    await settle(p);
    const read = () => f.evaluate((t) => { const r = t.getBoundingClientRect(); return { y: Math.round(scrollY), on: document.activeElement === t, inView: r.top >= 0 && (r.top + r.bottom) / 2 <= innerHeight }; });
    const before = await read();
    if (by === 'tap') await p.touchscreen.tap(x, y); else await p.mouse.click(x, y);
    await settle(p);
    const after = await read();
    check(`${by} on the rim, the field out of view: ${by === 'tap' ? 'focused and brought in' : 'focused, and the page holds still'}`, !before.inView && !before.on && after.on && (by === 'tap' ? after.inView && after.y > before.y : after.y === before.y), JSON.stringify({ before, after }));
  }
});
test('what is not a press on an empty part: a control, a drag from one, a drag across', async ({ newPage }) => {
  const { p, mini } = await open(newPage, 'lang=ko');
  const f = mini.locator('textarea:not([aria-hidden])');
  await mini.locator('.sg-composer').evaluate((c) => c.scrollIntoView({ block: 'center' }));
  await settle(p);
  const [card, send] = [await mini.locator('.sg-composer').boundingBox(), await mini.locator('.sg-composer__send').boundingBox()];
  const on = () => f.evaluate((t) => document.activeElement === t);
  const drag = async (a, b) => { await p.mouse.move(...a); await p.mouse.down(); await p.mouse.move(...b, { steps: 4 }); await p.mouse.up(); };
  const onSend = [send.x + send.width / 2, send.y + send.height / 2], rim = [card.x + card.width / 2, card.y + 3];
  await p.mouse.click(...onSend);
  const control = await on();
  await drag(onSend, [send.x - 4, onSend[1]]);
  const from = await on();
  await drag(rim, [rim[0] - 120, rim[1]]);
  const across = await on();
  await p.mouse.move(...rim); await p.mouse.down(); await p.mouse.move(rim[0], rim[1] - 60, { steps: 4 }); await p.mouse.move(...rim, { steps: 4 }); await p.mouse.up();
  const back = await on();
  await p.mouse.click(...rim);
  check('Send, a press from Send let go beside it, and a drag along the rim, or out and back, leave the field alone; a plain press does not', !control && !from && !across && !back && await on(), JSON.stringify({ control, from, across, back }));
});

/* a coarse pointer (a touch screen): every control in the row is 48 px, and the card's corner 30 px */
test('a coarse pointer', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 'lang=ko', 390, { hasTouch: true, ...(engine === 'chromium' ? { isMobile: true } : {}) });
  const coarse = await p.evaluate(() => matchMedia('(pointer: coarse)').matches);
  const sizes = await demo.evaluate((d) => ['.sg-composer__send', '.sg-composer__attach'].map((s) => { const r = d.querySelector(s).getBoundingClientRect(); return [r.width, r.height]; }));
  const others = await demo.evaluate((d) => [[...d.querySelector('.sg-composer__controls-list').children].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect().height), getComputedStyle(d.querySelector('.sg-composer')).borderTopLeftRadius]);
  if (coarse) check('coarse pointer: the button and Attach are 48 × 48, the chip 48 tall, the card\'s corner 30 px', sizes.every(([w, h]) => w === 48 && h === 48) && others[0].every((h) => near(h, 48, 0.5)) && others[1] === '30px', JSON.stringify({ sizes, others }));
  else skip('coarse pointer', 'this engine does not emulate (pointer: coarse)');
});

/* ---------------------------------------------------------------- right to left */
test('right to left', async ({ newPage }) => {
  const { demo } = await open(newPage, 'lang=ko');
  const rtl = await demo.evaluate((d) => new Promise((done) => {
    d.setAttribute('dir', 'rtl');
    requestAnimationFrame(() => {
      const c = d.querySelector('.sg-composer'), s = c.querySelector('.sg-composer__send'), first = c.querySelector('.sg-composer__bar > *');
      const res = [Math.abs(s.getBoundingClientRect().left - c.getBoundingClientRect().left - 6) < 0.6, first.getBoundingClientRect().right > s.getBoundingClientRect().right, getComputedStyle(s.querySelector('svg')).transform];
      d.removeAttribute('dir'); done(res);
    });
  }));
  check('right to left: the button at the left end, the row from the right, the arrow upright', rtl[0] && rtl[1] && rtl[2] === 'none', JSON.stringify(rtl));
});

/* ---------------------------------------------------------------- themes: the card's edge, by the nearest boundary */
const look = (d, [hc, inner]) => {
  const tok = (el, name, prop = 'backgroundColor') => { const s = document.createElement('span'); s.style[prop] = `var(${name})`; el.append(s); const v = getComputedStyle(s)[prop]; s.remove(); return v; };
  if (inner) d.setAttribute('data-sg-theme', inner);
  const card = d.querySelector('.sg-composer'), send = card.querySelector('.sg-composer__send'), cs = getComputedStyle(card);
  const edge = tok(card, hc ? '--sg-separator-strong' : '--sg-separator', 'color');
  const res = [cs.backgroundColor === tok(card, '--sg-surface'), cs.boxShadow.includes(edge) && cs.boxShadow.includes('inset'), getComputedStyle(send).backgroundColor === tok(send, '--sg-accent'), cs.borderTopLeftRadius];
  if (inner) d.removeAttribute('data-sg-theme');
  return res;
};
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) test(`the theme ${q}`, async ({ newPage }) => {
  const { demo, field, send } = await open(newPage, `lang=en&${q}`, 1280, {}, undefined, THEME);
  /* an available button, its colour transition ended */
  await field.fill('x');
  /* the hairline at rest: while the field has the focus the card wears the focus ring instead */
  await field.blur();
  await send.evaluate((x) => Promise.all(x.getAnimations().map((a) => a.finished)));
  const c = await demo.evaluate(look, [q.includes('hc'), null]);
  check(`${q}: the card a surface with its hairline (strong in high contrast), the available button the accent, 26 px corners`, c[0] && c[1] && c[2] && c[3] === '26px', JSON.stringify(c));
  /* a theme inside the page's: the nearest one decides */
  const inner = q.includes('hc') ? (q.includes('dark') ? 'dark' : 'light') : (q.includes('dark') ? 'dark-hc' : 'light-hc');
  const ci = await demo.evaluate(look, [!q.includes('hc'), inner]);
  check(`${q}: inside a ${inner} theme the edge follows that theme`, ci[1], JSON.stringify(ci));
  /* the attachment limit's fill against its track, composited on the card: at least 3:1 (#302: 2:1 in dark high
     contrast with the accent) */
  const lim = await demo.page().locator('[data-demo="composer-queued"] .sg-composer__limit-fill').evaluate((f) => {
    const rgba = (c) => { const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
    const over = (a, b) => a.slice(0, 3).map((x, i) => x * a[3] + b[i] * (1 - a[3]));
    const lum = (c) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const card = rgba(getComputedStyle(f.closest('.sg-composer')).backgroundColor), track = over(rgba(getComputedStyle(f.parentElement).backgroundColor), card), fill = over(rgba(getComputedStyle(f).backgroundColor), track);
    const [a, b] = [lum(fill), lum(track)].sort((x, y) => y - x);
    return +((a + 0.05) / (b + 0.05)).toFixed(2);
  });
  check(`${q}: the attachment limit's fill at least 3:1 against its track`, lim >= 3, String(lim));
});

if (engine === 'chromium') test('forced colours', async ({ newPage }) => {
  const { p, demo, field, send } = await open(newPage, 'lang=ko', 1280, { forcedColors: 'active' });
  const fc = await demo.evaluate((d) => { const c = d.querySelector('.sg-composer'); return [getComputedStyle(c).outlineStyle, getComputedStyle(c.querySelector('.sg-composer__send')).outlineStyle]; });
  check('forced colours: the card and the button outlined', fc.every((s) => s === 'solid'), JSON.stringify(fc));
  /* the row unfaded with the system's scrollbar (a fade would erase controls); the ledge's edge drawn */
  const fr = await p.evaluate(() => {
    const row = document.querySelector('[data-demo="composer"] .sg-composer__controls'), led = document.querySelector('[data-demo="composer-blocked"] .sg-composer__ledge');
    const after = getComputedStyle(led, '::after');
    return [getComputedStyle(row).maskImage, getComputedStyle(row).scrollbarWidth, after.borderTopStyle, after.borderLeftStyle, after.borderBottomStyle];
  });
  check('forced colours: the row of controls not faded, its scrollbar shown; the ledge outlined on its top and sides', fr[0] === 'none' && fr[1] === 'auto' && fr[2] === 'solid' && fr[3] === 'solid' && fr[4] === 'none', JSON.stringify(fr));
  /* an overflowing row (the card narrowed): Attach, the controls and Send keep one centre whether or not the
     scrollbar takes room under them */
  const fcRow = await demo.evaluate((d) => new Promise((done) => {
    const c = d.querySelector('.sg-composer'), row = c.querySelector('.sg-composer__controls');
    c.style.width = '300px';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const mid = (e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
      const items = [c.querySelector('.sg-composer__attach'), ...[...row.querySelector('.sg-composer__controls-list').children].filter((x) => !x.hidden), c.querySelector('.sg-composer__send')];
      const res = { scrolls: row.scrollWidth > row.clientWidth, bar: row.offsetHeight - row.clientHeight, offs: items.map((e) => +(mid(e) - mid(items[0])).toFixed(2)) };
      c.style.width = ''; done(res);
    }));
  }));
  check('forced colours: an overflowing row keeps Attach, the controls and Send on one centre (≤ 0.5 px)', fcRow.scrolls && fcRow.offs.every((x) => Math.abs(x) <= 0.5), JSON.stringify(fcRow));
  await field.focus();
  const fring = await demo.evaluate((d) => { const cs = getComputedStyle(d.querySelector('.sg-composer')); return [cs.outlineStyle, parseFloat(cs.outlineWidth)]; });
  check('forced colours: the field focused, the card outlined at 2 px', fring[0] === 'solid' && fring[1] === 2, JSON.stringify(fring));
  await field.blur();
  /* the unavailable button focused from the keyboard: its ring is not GrayText */
  await field.focus();
  for (let i = 0; i < 8 && !(await send.evaluate((x) => document.activeElement === x)); i++) await p.keyboard.press('Tab');
  const ring = await send.evaluate((x) => { const g = document.createElement('span'); g.style.color = 'GrayText'; document.body.append(g); const gray = getComputedStyle(g).color; g.remove(); const cs = getComputedStyle(x); return { off: x.getAttribute('aria-disabled'), focused: document.activeElement === x, width: parseFloat(cs.outlineWidth), color: cs.outlineColor, gray }; });
  check('forced colours: an unavailable button focused by keyboard keeps a ring that is not GrayText', ring.off === 'true' && ring.focused && ring.width >= 2 && ring.color !== ring.gray, JSON.stringify(ring));
});

/* ---------------------------------------------------------------- where the browser cannot size the field itself */
test('where the browser cannot size the field itself', async ({ newPage }) => {
  const noFieldSizing = () => {
    const own = CSS.supports.bind(CSS);
    CSS.supports = (...a) => (String(a[0]).includes('field-sizing') ? false : own(...a));
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'textarea { field-sizing: fixed !important; }'; document.head.append(s); });
    /* count the hidden twins' layout reads */
    window.__twinReads = 0;
    const d = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight');
    Object.defineProperty(Element.prototype, 'scrollHeight', { configurable: true, get() { if (this.getAttribute('aria-hidden') === 'true' && this.tagName === 'TEXTAREA') window.__twinReads++; return d.get.call(this); } });
  };
  const { p, demo, field, send } = await open(newPage, 'lang=ko', 1280, {}, noFieldSizing);
  const lh = await field.evaluate((t) => parseFloat(getComputedStyle(t).lineHeight));
  const h = () => field.evaluate((t) => t.getBoundingClientRect().height);
  await field.click(); await p.keyboard.type('하나'); await p.keyboard.press('Enter'); await p.keyboard.type('둘'); await p.keyboard.press('Enter'); await p.keyboard.type('셋');
  const grown = await h();
  await p.keyboard.press(`${MOD}+Enter`);
  await kindIs(p, 'stop');
  /* until the field has shrunk back; then until the answer has streamed six more words beside the unchanged draft (a
     word every 110 ms: about the suite's 900 ms) */
  const shrunk = await until(h, (v) => near(v, 2 * lh + 20));
  const wordsOf = () => demo.locator('[data-turns] article').last().evaluate((a) => a.textContent.split(' ').length);
  const r0 = await p.evaluate(() => window.__twinReads), w0 = await wordsOf();
  await until(wordsOf, (n) => n >= w0 + 6);
  const words = await demo.locator('[data-turns] article').last().evaluate((a) => a.textContent.split(' ').length);
  const r1 = await p.evaluate(() => window.__twinReads);
  check('fallback: the field grows with its lines and shrinks back once sent', near(grown, 3 * lh + 20) && near(shrunk, 2 * lh + 20), JSON.stringify({ grown, shrunk, lh }));
  check('fallback: an answer streaming beside an unchanged draft reads no layout', words > 3 && words >= w0 + 6 && r1 === r0, JSON.stringify({ words, more: words - w0, reads: r1 - r0 }));
  await send.click();
});
