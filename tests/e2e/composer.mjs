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
// layout.
// usage: node tests/e2e/composer.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: data, controls, css
// components: MenuItem, MenuRadioGroup, Popover   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const near = (a, c, tol = 0.75) => Math.abs(a - c) <= tol;
/* Command on macOS (WebKit, and Chromium there), Control elsewhere; the composer takes either */
const MOD = engine === 'webkit' || process.platform === 'darwin' ? 'Meta' : 'Control';
const OTHER = MOD === 'Meta' ? 'Control' : 'Meta';
/* WebKit moves to buttons with Alt+Tab (its Tab skips them by default) */
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';

const open = async (q = '', width = 1280, opts = {}, init) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, ...opts });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && (m.location()?.url ?? '').includes('localhost')) errs.push(m.text()); });
  if (init) await p.addInitScript(init);
  await p.goto(`${pw.ORIGIN}/?rm=1&${q}#/conversation`);
  const demo = p.locator('[data-demo="composer"]'), mini = p.locator('[data-demo="composer-minimal"]');
  await demo.locator('.sg-composer').waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, ctx, demo, mini, errs, field: demo.locator('textarea:not([aria-hidden])'), send: demo.locator('.sg-composer__send') };
};
/* the least-set demo's line: what was sent last, and how many sends there were */
const sent = async (mini) => { const l = mini.locator('[data-last]'); return [Number(await l.getAttribute('data-sent')), await l.textContent()]; };
const kindIs = (p, k) => p.waitForFunction((k) => document.querySelector('[data-demo="composer"] .sg-composer__send').dataset.kind === k, k, { timeout: 4000 });

/* ---------------------------------------------------------------- the least set: growth, keys, IME, undo */
{
  const { p, ctx, mini, errs } = await open('lang=ko');
  const f = mini.locator('textarea:not([aria-hidden])');
  const lh = await f.evaluate((t) => parseFloat(getComputedStyle(t).lineHeight));
  const h = () => f.evaluate((t) => t.getBoundingClientRect().height);
  ok('least set: named "메시지", one line when empty', (await p.locator('[data-demo="composer"], [data-demo="composer-minimal"]').getByRole('textbox', { name: '메시지', exact: true }).count()) === 2 && near(await h(), lh + 20), `${await h()} vs ${lh + 20}`);
  await f.click();
  await p.keyboard.type('1줄');
  const seen = [];
  for (let k = 2; k <= 10; k++) { await p.keyboard.press('Shift+Enter'); await p.keyboard.type(`${k}줄`); seen.push([k, await h()]); }
  const bad = seen.filter(([k, v]) => !near(v, Math.min(8, k) * lh + 20));
  ok('Shift+Enter adds a line; it grows a line at a time to eight, then holds', bad.length === 0 && (await sent(mini))[0] === 0, seen.map(([k, v]) => `${k}:${Math.round(v)}`).join(' '));
  await f.evaluate((t) => new Promise((r) => {
    const stop = setTimeout(r, 2000);
    const look = () => { if (t.scrollTop + t.clientHeight >= t.scrollHeight - 5) { clearTimeout(stop); r(); } else requestAnimationFrame(look); };
    look();
  }));
  const sc = await f.evaluate((t) => [t.scrollHeight > t.clientHeight + 5, t.scrollTop + t.clientHeight >= t.scrollHeight - 5]);
  ok('past eight lines the text scrolls, the caret in view', sc.every(Boolean), JSON.stringify(sc));
  await p.keyboard.press('Enter');
  const all = ['1줄', ...Array.from({ length: 9 }, (_, i) => `${i + 2}줄`)].join('\n');
  const s1 = await sent(mini);
  ok('Enter sends the whole draft once, lines included, and empties the field, which shrinks back', s1[0] === 1 && s1[1] === `보낸 메시지: ${all}` && (await f.inputValue()) === '' && near(await h(), lh + 20), JSON.stringify([s1, await h()]));
  ok('the caret stays in the field after a send by key', await f.evaluate((t) => document.activeElement === t));
  await p.keyboard.press('Enter');
  ok('Enter in a blank draft adds no line and sends nothing', (await f.inputValue()) === '' && (await sent(mini))[0] === 1);

  /* a held Enter: one send, no line in the emptied draft, then a fresh press sends again */
  await p.keyboard.type('하나');
  await p.keyboard.down('Enter');
  const s2 = await sent(mini);
  await p.keyboard.down('Enter'); await p.keyboard.down('Enter');
  const s3 = await sent(mini), v3 = await f.inputValue();
  await p.keyboard.up('Enter');
  ok('a held Enter sends once; its repeats send nothing and add no line', s2[0] === 2 && s2[1] === '보낸 메시지: 하나' && s3[0] === 2 && v3 === '', JSON.stringify({ s2, s3, v3 }));
  /* a send is an undo boundary */
  await p.keyboard.type('되돌리기');
  await p.keyboard.press('Enter');
  await p.keyboard.press(`${MOD}+z`);
  ok('Undo after a send does not bring the sent draft back (a send is an undo boundary)', (await f.inputValue()) === '' && (await sent(mini))[0] === 3, JSON.stringify(await f.inputValue()));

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
    ok('Chromium IME: the commit Enter and its repeats neither send nor add a line', mid === '안녕하세요' && during === count && repeated[0] === count && repeated[1] === '안녕하세요', JSON.stringify({ mid, during, repeated }));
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
    ok('composition events: the commit Enter is left to the IME, and neither it nor its repeat sends', !res[0] && !res[1] && res[2] && (await sent(mini))[0] === count && (await f.inputValue()) === '안녕하세요', JSON.stringify(res));
  }
  await p.keyboard.press('Enter');
  const k1 = await sent(mini);
  ok('…then one Enter sends the whole text, once', k1[0] === count + 1 && k1[1] === '보낸 메시지: 안녕하세요' && (await f.inputValue()) === '', JSON.stringify(k1));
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
    await p.waitForTimeout(100);
    const after = await sent(mini);
    ok('Chromium IME: Send pressed mid-syllable sends the committed text once', before[0] === count && after[0] === count + 1 && after[1] === '보낸 메시지: 고마워', JSON.stringify({ before, after }));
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
    await p.waitForTimeout(100);
    const after = await sent(mini);
    ok('composition events: Send pressed mid-syllable waits for the commit and sends the committed text once', before[0] === count && after[0] === count + 1 && after[1] === '보낸 메시지: 고마워', JSON.stringify({ before, after }));
  }
  ok('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- mod+enter, Send → Stop, the fake answer, blocked */
{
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
  const { p, ctx, demo, errs, field, send } = await open('lang=ko', 1280, engine === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}, holdStop);
  const turns = () => demo.locator('[data-turns] article').count();
  const lh = await field.evaluate((t) => parseFloat(getComputedStyle(t).lineHeight));
  ok('the owner\'s layout: two lines when empty', near(await field.evaluate((t) => t.getBoundingClientRect().height), 2 * lh + 20));
  await field.click();
  await p.keyboard.type('요약해 줘');
  await p.keyboard.press('Enter');
  await p.keyboard.type('짧게');
  ok('mod+enter: Enter adds a line, nothing is sent', (await field.inputValue()) === '요약해 줘\n짧게' && (await turns()) === 0);
  await p.keyboard.press(`${OTHER}+Shift+Enter`);
  ok('mod+enter: with another modifier it does not send', (await field.inputValue()) === '요약해 줘\n짧게' && (await turns()) === 0);
  /* the chord, then the modifier let go first with Enter still held: the repeats add nothing */
  await p.keyboard.down(MOD); await p.keyboard.down('Enter');
  await p.keyboard.up(MOD); await p.keyboard.down('Enter'); await p.keyboard.down('Enter');
  await p.keyboard.up('Enter');
  await demo.locator('[data-turns] article').first().waitFor();
  const userText = await demo.locator('[data-turns] article').first().locator('.sg-message__text').textContent();
  ok(`mod+enter: ${MOD}+Enter sends once, as typed; Enter held on after ${MOD} is let go adds no line`, userText === '요약해 줘\n짧게' && (await turns()) === 1 && (await field.inputValue()) === '', JSON.stringify([userText, await field.inputValue()]));
  await kindIs(p, 'stop');
  await send.click();
  await kindIs(p, 'send');
  await field.click();
  await p.keyboard.type('하나 더');
  await p.keyboard.press(`${OTHER}+Enter`);
  await p.waitForFunction(() => document.querySelectorAll('[data-demo="composer"] [data-turns] article').length >= 3, null, { timeout: 3000 }).catch(() => {});
  ok('mod+enter: the other modifier sends as well', (await turns()) === 3 && (await field.inputValue()) === '');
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
  ok('Send by keyboard → "보내는 중" (unavailable) → "답변 중지": one element, its box and the focus kept', s1.name === '보내는 중' && s1.off === 'true' && s1.focused && s1.mark === 'same' && s2.name === '답변 중지' && s2.off === null && s2.focused && s2.glyph === 'square' && s2.mark === 'same' && b0 === b1 && b1 === b2, JSON.stringify({ s1, s2, b0, b1, b2 }));
  await p.waitForTimeout(400);
  ok('the fake answer streams in as a message', (await demo.locator('[data-turns] article').last().evaluate((a) => a.textContent.length)) > growing);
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
  ok('Stop by keyboard → "중지 중": busy and unavailable (the square hidden under the spinner), the same element, box and focus; Enter and Space on it do nothing (one onStop)', look[0] && look[1] && s3.name === '중지 중' && s3.off === 'true' && s3.busy === 'true' && s3.glyph === 'square' && s3.focused && s3.mark === 'same' && b3 === b0 && s3b.name === '중지 중' && s3b.focused && (await turns()) === n3 && stops === 1, JSON.stringify({ look, s3, s3b, b3, stops }));
  await kindIs(p, 'send');
  const s4 = await state(), b4 = await box();
  const answer = await demo.locator('[data-turns] article').last().evaluate((a) => a.textContent);
  await p.waitForTimeout(400);
  ok('the request settles: the answer ends where it is ("중지됨"); the button is Send again (unavailable: the draft was sent), same box, focus kept', s4.name === '보내기' && s4.off === 'true' && s4.busy === null && s4.glyph === 'arrow' && s4.focused && s4.mark === 'same' && b4 === b0 && (await turns()) === n3 && answer.includes('중지됨') && answer === await demo.locator('[data-turns] article').last().evaluate((a) => a.textContent), JSON.stringify({ s4, b4 }));
  /* by pointer: the clicked button keeps the focus as it turns into Stop (WebKit included) */
  await field.click(); await p.keyboard.type('클릭');
  await send.click();
  await kindIs(p, 'stop');
  await p.evaluate(() => { window.__holdWords = true; });
  const ps = await state();
  ok('Send by pointer → Stop: the focus stays on the button', ps.focused && ps.name === '답변 중지', JSON.stringify(ps));
  /* Enter in the field while an answer streams adds a line, and never stops it */
  await field.click(); await p.keyboard.type('질문'); await p.keyboard.press('Enter');
  ok('while streaming: the draft stays editable and Enter adds a line, never stopping', (await field.inputValue()) === '질문\n' && (await send.getAttribute('data-kind')) === 'stop');
  /* Stop by pointer: Stopping, the focus on the button; a press on it then does nothing; the draft stays editable */
  const nStop = await turns();
  await p.evaluate(() => { window.__hold = true; });
  /* where the button and the page are around the press: a press that missed it (twice under load in Firefox, the
     focus off the button after a second press at the same point) says what moved */
  const where = () => send.evaluate((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(scrollY)]; });
  const at0 = await where();
  await send.click();
  const at1 = await where(), st = await state();
  await p.mouse.down(); await p.mouse.up();
  const st2 = await state();
  await field.focus(); await p.keyboard.type('!');
  const typed = await field.inputValue(), kind = await send.getAttribute('data-kind');
  const pstops = await p.evaluate(() => window.__settle());
  await kindIs(p, 'send');
  ok('Stop by pointer → "중지 중": the focus stays; a press on it does nothing (one onStop); the draft stays editable', st.name === '중지 중' && st.focused && st2.name === '중지 중' && st2.focused && typed === '질문\n!' && kind === 'stopping' && pstops === 1 && (await turns()) === nStop, JSON.stringify({ st, st2, typed, kind, pstops, at0, at1 }));
  await field.fill('질문\n');

  /* blocked: Plan first on the Fast model. The reason is visible and read as the button's description; the keyboard
     reaches the button, whose focus ring is at full strength; nothing is sent; another model clears it */
  const n = await turns();
  await demo.getByRole('button', { name: '먼저 계획' }).click();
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
  ok('blocked: the reason is visible on the ledge above the card (its first child, the room kept, the text 18 px in) and is the button\'s description; Tab reaches the button, its ring at full strength; Enter on it and the shortcut send nothing',
    bl.focused && bl.visible && bl.ring >= 2 && bl.style !== 'none' && bl.opacity === 1 && bl.off === 'true' && bl.desc === await reason.textContent() && bl.desc.includes('먼저 계획할 수 없습니다') && rr[0] && rr[1] === 'visible' && rr[2] && rr[3] && rr[4] && rr[5] === 18 && (await turns()) === n && (await field.inputValue()) === '질문\n', JSON.stringify({ bl, rr }));
  /* a pointer pressed on the blocked Send, the block cleared before release: the release sends nothing */
  await send.hover(); await p.mouse.down();
  await demo.getByRole('button', { name: '먼저 계획' }).evaluate((x) => x.click());
  const unblocked = await send.getAttribute('aria-disabled');
  await p.mouse.up();
  await p.waitForTimeout(100);
  ok('a pointer press on a blocked Send released after the block cleared sends nothing', unblocked === null && (await turns()) === n && (await field.inputValue()) === '질문\n', JSON.stringify({ unblocked, turns: await turns() }));
  await demo.getByRole('button', { name: '먼저 계획' }).click();
  await demo.getByRole('button', { name: '빠름' }).click();
  await p.getByRole('menuitemradio', { name: '표준' }).click();
  /* at once: the button can send and the field is no longer described by the reason; the ledge then goes back behind
     the card and leaves the page */
  const cleared = [await send.getAttribute('aria-disabled'), (await field.getAttribute('aria-describedby')).split(' ').some((id) => id.includes('reason'))];
  const gone = await reason.waitFor({ state: 'detached', timeout: 2000 }).then(() => true, () => false);
  ok('blocked: choosing another model clears the reason at once (the button can send, the field undescribed), and the ledge leaves the page', cleared[0] === null && !cleared[1] && gone, JSON.stringify({ cleared, gone }));
  await demo.getByRole('button', { name: '먼저 계획' }).click();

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
    await p.waitForTimeout(200);
    ok('paste of a file and text together: the file becomes a card, the text goes in the field', wrote === true && (await demo.locator('.sg-composer__tray .sg-attachment').count()) === cards + 1 && (await field.inputValue()) === '붙여 넣은 글', JSON.stringify([wrote, await field.inputValue()]));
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
  await p.waitForTimeout(100);
  const titles = await demo.locator('.sg-composer__tray .sg-attachment__main').evaluateAll((xs) => xs.map((x) => x.getAttribute('title')));
  ok('file drag: an outline while over (through children), gone when it leaves and on drop; the file becomes a card', over[0] && over[1] === 'dashed' && over2[0] && left[0] && !out[0] && !dropped[0] && dropped[2] && titles.includes('dropped-notes.txt'), JSON.stringify({ over, over2, left, out, dropped, titles }));
  const radius = await demo.locator('.sg-composer__tray .sg-attachment').first().evaluate((x) => getComputedStyle(x).borderTopLeftRadius);
  ok('a card in the tray takes 26 − 6 = 20 px corners', radius === '20px', radius);

  /* more cards than fit: one row of 240 px cards that scrolls sideways; the card added last is brought into view */
  const tray = demo.locator('.sg-composer__tray');
  for (let i = 0; i < 6; i++) await demo.getByRole('button', { name: '파일 첨부' }).click();
  await p.waitForTimeout(600);
  const t1 = await tray.evaluate((t) => {
    const r = t.getBoundingClientRect(), cards = [...t.querySelectorAll('.sg-attachment')].map((c) => c.getBoundingClientRect()), last = cards[cards.length - 1];
    return { scrolls: t.scrollWidth > t.clientWidth + 1, oneRow: cards.every((c) => Math.abs(c.top - cards[0].top) < 0.5), widths: [...new Set(cards.map((c) => Math.round(c.width)))], heights: [...new Set(cards.map((c) => Math.round(c.height)))],
      height: r.height, lastInView: last.left >= r.left - 1 && last.right <= r.right + 1, start: t.hasAttribute('data-sg-more-start'), end: t.hasAttribute('data-sg-more-end'),
      role: t.getAttribute('role'), tab: t.getAttribute('tabindex'), name: document.getElementById(t.getAttribute('aria-labelledby'))?.textContent };
  });
  ok('many cards: one row of 240 px cards, 52 px tall; the tray scrolls sideways, the added card in view, the start faded', t1.scrolls && t1.oneRow && JSON.stringify(t1.widths) === '[240]' && JSON.stringify(t1.heights) === '[52]' && near(t1.height, 52, 1) && t1.lastInView && t1.start && !t1.end, JSON.stringify(t1));
  ok('a tray that scrolls is a Tab stop named "첨부 파일"', t1.role === 'group' && t1.tab === '0' && t1.name === '첨부 파일', JSON.stringify(t1));
  /* the fade is drawn, not only marked: 24 px at the start, none at the end */
  const fade = await tray.evaluate((t) => [getComputedStyle(t).getPropertyValue('--_fade-s').trim(), getComputedStyle(t).getPropertyValue('--_fade-e').trim(), getComputedStyle(t).maskImage || getComputedStyle(t).webkitMaskImage]);
  ok('the start fades by 24 px (the mask drawn), the end not', fade[0] === '24px' && fade[1] === '0px' && /gradient/.test(fade[2]), JSON.stringify(fade));
  /* a short-named card sized to its content (a message's files) keeps its one-row layout: 52 px, the buttons beside */
  const alone = await tray.evaluate((t) => {
    const c = [...t.querySelectorAll('.sg-attachment')].sort((a, b) => a.querySelector('.sg-attachment__name').textContent.length - b.querySelector('.sg-attachment__name').textContent.length)[0];
    const wrap = document.createElement('div'); wrap.style.cssText = 'display: inline-flex; position: absolute; left: 0; top: 0;';
    const copy = c.cloneNode(true); copy.style.inlineSize = 'auto'; wrap.append(copy); document.body.append(wrap);
    const r = copy.getBoundingClientRect(), out = [Math.round(r.width), Math.round(r.height), copy.querySelector('.sg-attachment__name').textContent]; wrap.remove(); return out;
  });
  ok('a short-named card sized to its content stays one row (52 px)', alone[1] === 52, JSON.stringify(alone));
  /* the wheel: back to the start, a turn down over the tray scrolls it toward the end, not the page */
  await tray.evaluate((t) => { t.scrollLeft = 0; });
  await p.waitForTimeout(150);
  const atStart = await tray.evaluate((t) => [t.hasAttribute('data-sg-more-start'), t.hasAttribute('data-sg-more-end')]);
  const tb = await tray.boundingBox(), y0 = await p.evaluate(() => scrollY);
  await p.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2);
  await p.waitForTimeout(400);   /* a gesture of its own, not the tail of an earlier one */
  await p.mouse.wheel(0, 120);
  await p.waitForFunction((t) => t.scrollLeft !== 0, await tray.elementHandle(), { timeout: 2000 }).catch(() => {});
  const wheeled = await tray.evaluate((t) => Math.abs(t.scrollLeft)), y1 = await p.evaluate(() => scrollY);
  ok('at the start only the end fades; a wheel turn over the tray scrolls it sideways, not the page', !atStart[0] && atStart[1] && wheeled > 0 && y1 === y0, JSON.stringify({ atStart, wheeled, y0, y1 }));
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
  ok('two quick presses of → move the tray two cards', near(two[0], Math.min(3 * pitch, two[1]), 1) && near(pitch, 246, 0.5), JSON.stringify({ two, pitch }));
  await p.keyboard.press('End');
  await p.waitForFunction((t) => Math.abs(t.scrollLeft) >= t.scrollWidth - t.clientWidth - 1, await tray.elementHandle(), { timeout: 2000 }).catch(() => {});
  /* the fades follow an IntersectionObserver, which reports after the scroll has settled */
  await p.waitForFunction((t) => !t.hasAttribute('data-sg-more-end'), await tray.elementHandle(), { timeout: 2000 }).catch(() => {});
  const atEnd = await tray.evaluate((t) => [Math.abs(t.scrollLeft), t.scrollWidth - t.clientWidth, t.hasAttribute('data-sg-more-end')]);
  await p.keyboard.press('Home');
  await p.waitForFunction((t) => t.scrollLeft === 0, await tray.elementHandle(), { timeout: 2000 }).catch(() => {});
  const home = await tray.evaluate((t) => t.scrollLeft);
  ok('the tray reached by Shift+Tab, with a ring; → moves it a card, End to the end, Home back', near(t2.left, pitch, 1) && t2.focused && t2.ring !== 'none' && near(atEnd[0], atEnd[1], 1) && !atEnd[2] && home === 0, JSON.stringify({ t2, atEnd, home }));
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
  ok('the tray across its width by one pixel, both ways: a stop exactly while it scrolls (kept while focused)', JSON.stringify(across.map(([, o, tab, f]) => [o, tab, f])) === JSON.stringify([[0, null, false], [1, '0', false], [0, '0', true], [0, null, false]]), JSON.stringify(across));
  ok('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- narrow: the row scrolls in one line (the default),
   Attach and Send fixed at its ends, every control on Send's centre; 'wrap' would wrap */
for (const [lang, w] of [['ko', 390], ['en', 390], ['ko', 320]]) {
  const { p, ctx, demo, errs } = await open(`lang=${lang}`, w);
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
  ok(`${w} px (${lang}): one row that scrolls (its end faded), Attach 6 px from the start and the button whole (40 × 40) 6 px from the end; every control on the button's centre (≤ 0.5 px); no page scroll`,
    m.overflow === 'scroll' && m.scrolls && m.end && !m.start && m.sw === 40 && m.sh === 40 && near(m.endGap, 6, 0.5) && near(m.attachStart, 6, 0.5) && m.centres.every((x) => Math.abs(x) <= 0.5) && m.beforeSend && m.afterAttach && page, JSON.stringify({ ...m, page }));
  ok(`${w} px (${lang}): no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- the row of controls: Tab order, reveal, the wheel,
   focus rings not clipped, the fades off for the keyboard, a popover whose chip scrolls wholly out closes (the focus
   to the field, the row left where it was) */
{
  const { p, ctx, demo, errs, field } = await open('lang=ko', 320);
  const row = demo.locator('.sg-composer__controls');
  await field.focus();
  const order = [];
  for (let i = 0; i < 5; i++) { await p.keyboard.press(TAB); order.push(await p.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.textContent.trim())); }
  ok('Tab order: the field, Attach, the app\'s controls, Send', JSON.stringify(order) === JSON.stringify(['파일 첨부', '먼저 계획', '빠름', '도구', '보내기']), JSON.stringify(order));
  /* back to 도구 (at the row's end): brought into view, its ring whole inside the row (4 px of room), no fade */
  await p.keyboard.press(`Shift+${TAB}`);
  await p.waitForTimeout(400);
  const tools = await row.evaluate((r) => {
    const a = document.activeElement, ar = a.getBoundingClientRect(), rr = r.getBoundingClientRect(), cs = getComputedStyle(a);
    const ring = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
    return { name: a.textContent.trim(), inView: ar.left - ring >= rr.left - 0.5 && ar.right + ring <= rr.right + 0.5, mask: getComputedStyle(r).maskImage, scrolled: r.scrollLeft, ring };
  });
  ok('a control reached by Shift+Tab at the row\'s end is brought into view with its whole ring, the fades off', tools.name === '도구' && tools.ring > 0 && tools.inView && tools.mask === 'none' && tools.scrolled > 0, JSON.stringify(tools));
  /* the wheel over the row scrolls it, not the page */
  await row.evaluate((r) => { r.scrollLeft = 0; });
  await field.focus();
  const y0 = await p.evaluate(() => scrollY);
  await row.hover(); await p.mouse.wheel(0, 120); await p.waitForTimeout(500);
  const wheeled = await row.evaluate((r) => r.scrollLeft), y1 = await p.evaluate(() => scrollY);
  ok('a wheel turn over the row scrolls it sideways, not the page', wheeled > 0 && y1 === y0, JSON.stringify({ wheeled, y0, y1 }));
  /* 도구's popover opened at the row's end; the row scrolled back to its start takes 도구 wholly out: it closes, the
     focus goes to the field (not to the chip out of sight), and the row stays where it was scrolled */
  await row.evaluate((r) => { r.scrollLeft = r.scrollWidth; });
  await p.waitForTimeout(200);
  await demo.getByRole('button', { name: '도구' }).click();
  await p.getByRole('dialog', { name: '도구' }).waitFor();
  await p.waitForFunction(() => !!document.activeElement?.closest('.sg-portal'));   /* the focus in the popover */
  const gone = await row.evaluate((r) => { r.scrollLeft = 0; return new Promise((done) => setTimeout(() => done({ left: r.scrollLeft, chip: (() => { const c = [...r.querySelectorAll('.sg-chip')].find((x) => x.textContent.includes('도구')).getBoundingClientRect(), b = r.getBoundingClientRect(); return c.left >= b.right - 0.5; })() }), 500)); });
  const after = await p.evaluate(() => ({ open: !!document.querySelector('.sg-portal [role="dialog"]:not([inert])'), focus: document.activeElement?.tagName, expanded: [...document.querySelectorAll('[data-demo="composer"] .sg-chip')].find((x) => x.textContent.includes('도구')).getAttribute('aria-expanded') }));
  ok('a popover whose chip the row scrolls wholly out closes; the focus goes to the field; the row stays scrolled', gone.chip && gone.left === 0 && !after.open && after.expanded === 'false' && after.focus === 'TEXTAREA', JSON.stringify({ gone, after }));
  /* a menu open while its chip stays partly in view follows it: the chip scrolled until part of it is past the row's
     start */
  await demo.getByRole('button', { name: '빠름' }).click();
  await p.getByRole('menu').waitFor();
  const chip = demo.getByRole('button', { name: '빠름' });
  const before = await p.evaluate(() => document.querySelector('.sg-portal .sg-menu').getBoundingClientRect().left);
  const part = await row.evaluate((r) => {
    const c = [...r.querySelectorAll('.sg-chip')].find((x) => x.textContent.includes('빠름')), b = r.getBoundingClientRect();
    r.scrollLeft += c.getBoundingClientRect().left - (b.left + r.clientLeft) + c.getBoundingClientRect().width / 2;
    return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => { const q = c.getBoundingClientRect(); done({ partly: q.left < b.left + r.clientLeft && q.right > b.left + r.clientLeft, moved: q.left }); })));
  });
  await p.waitForTimeout(100);
  const after2 = await p.evaluate(() => document.querySelector('.sg-portal .sg-menu')?.getBoundingClientRect().left ?? null);
  ok('a menu whose chip stays partly in the row stays open and follows it', part.partly && (await p.getByRole('menu').count()) === 1 && after2 !== null && after2 < before - 10, JSON.stringify({ part, before, after2 }));
  void chip;
  await p.keyboard.press('Escape');
  ok('the row: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- the ledge's motion: it comes out from behind the
   card as the room opens (one movement: no frame where the card jumps, the ledge clipped at the card's top edge) and
   goes back the same way; one there when the page loads does not move; reduced motion fades it in place */
for (const reduced of [false, true]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 900 }, ...(reduced ? { reducedMotion: 'reduce' } : {}) });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${pw.ORIGIN}/?lang=ko#/conversation`);
  const demo = p.locator('[data-demo="composer"]');
  await demo.locator('.sg-composer').waitFor();
  await p.evaluate(() => document.fonts.ready);
  /* the offline demo is blocked from the start: nothing of it moves */
  const still = await p.evaluate(() => document.querySelector('[data-demo="composer-blocked"] .sg-composer__ledge').getAnimations().length + document.querySelector('[data-demo="composer-blocked"] .sg-composer').getAnimations().length);
  await demo.getByRole('button', { name: '빠름' }).click();
  await p.getByRole('menuitemradio', { name: '빠름' }).click();
  await p.evaluate(() => { document.documentElement.style.overflowAnchor = 'none'; document.querySelector('[data-demo="composer"] .sg-composer').scrollIntoView({ block: 'center' }); });
  /* every frame while Plan first turns the block on, then off */
  const sample = () => p.evaluate(() => new Promise((done) => {
    const c = document.querySelector('[data-demo="composer"] .sg-composer'), frames = [];
    const t0 = performance.now();
    const tick = (now) => {
      const r = c.querySelector('.sg-composer__ledge'), cr = c.getBoundingClientRect();
      const rr = r?.getBoundingClientRect(), cs = r && getComputedStyle(r);
      const ty = cs && cs.transform !== 'none' ? new DOMMatrix(cs.transform).m42 : 0;
      frames.push({ t: now, top: cr.top, margin: parseFloat(getComputedStyle(c).marginTop), op: cs ? +cs.opacity : null, seam: rr ? +(rr.bottom - ty - cr.top).toFixed(2) : null });
      if (performance.now() - t0 < 1000) requestAnimationFrame(tick); else done(frames);
    };
    requestAnimationFrame(tick);
  }));
  const plan = demo.getByRole('button', { name: '먼저 계획' });
  const inP = sample(); await plan.click(); const appear = await inP;
  const outP = sample(); await plan.click(); const disappear = await outP;
  /* per 60 Hz frame of time passed: an engine that skips a frame (Firefox under load) moves twice as far in one */
  const steps = (f) => f.slice(1).map((x, i) => Math.abs(x.top - f[i].top) / Math.max(1, (x.t - f[i].t) / (1000 / 60)));
  const tag = reduced ? 'reduced motion' : 'motion';
  if (!reduced) {
    ok(`ledge (${tag}): it comes out as the room opens over several frames, the card never jumping (≤ 10 px a frame), the ledge's resting edge on the card's top every frame, and ends at its height`,
      steps(appear).filter((x) => x > 0.01).length >= 8 && Math.max(...steps(appear)) <= 10 && appear.every((f) => f.seam === null || Math.abs(f.seam) <= 0.5) && appear.at(-1).margin > 30 && appear.at(-1).op === 1,
      JSON.stringify({ moving: steps(appear).filter((x) => x > 0.01).length, max: Math.max(...steps(appear)), end: appear.at(-1) }));
    const zero = disappear.findIndex((f) => f.margin === 0);
    /* and over several frames: no one sample covers more than 40 % of the way (a snap across a skipped frame) */
    const travel = Math.abs(disappear.at(-1).top - disappear[0].top), raw = disappear.slice(1).map((x, i) => Math.abs(x.top - disappear[i].top));
    ok(`ledge (${tag}): it goes back as the room closes over several frames (≤ 10 px a frame, no sample over 40 % of the way), then leaves the page; no frame after with room again (no flash)`,
      Math.max(...steps(disappear)) <= 10 && raw.filter((x) => x > 0.01).length >= 4 && Math.max(...raw) <= 0.4 * travel && zero > 2 && disappear.slice(zero).every((f) => f.margin === 0) && disappear.at(-1).op === null,
      JSON.stringify({ zero, max: Math.max(...steps(disappear)), moving: raw.filter((x) => x > 0.01).length, biggest: Math.max(...raw), travel, end: disappear.at(-1) }));
  } else {
    const ops = appear.filter((f) => f.op !== null).map((f) => f.op);
    ok(`ledge (${tag}): no movement (the room at once, the ledge never translated) but a short fade`,
      appear.every((f) => f.seam === null || Math.abs(f.seam) <= 0.5) && ops.some((o) => o > 0 && o < 1) && ops.at(-1) === 1 && disappear.at(-1).op === null, JSON.stringify({ ops: ops.slice(0, 6) }));
  }
  ok(`ledge (${tag}): one shown with the page does not move`, still === 0, String(still));
  ok(`ledge (${tag}): no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- the attachments limit on the ledge (the
   composer's notice area): a meter (not focusable, named, its amount in words) after the app's summary, never in the
   row of controls; its track centred on the amount's line, the ledge's text centred in its visible part and 18 px in
   (≤ 0.5 px), stacked fine and coarse; past the limit (a file added until over 20 MB) the danger colour and, beside
   the app's reason, "한도 초과"; nothing attached, no ledge (the example's one-line floating composer at 1280); in the
   dock, the list's end room includes the ledge */
for (const coarse of [false, true]) {
  const { p, ctx, errs } = await open('lang=ko', 390, coarse ? { hasTouch: true, ...(engine === 'chromium' ? { isMobile: true } : {}) } : {});
  if (coarse && !(await p.evaluate(() => matchMedia('(pointer: coarse)').matches))) { console.log('SKIP limit, coarse: no (pointer: coarse) here'); await ctx.close(); continue; }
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
  ok(`limit (${tag}): on the ledge after the summary, never in the row; a meter named "첨부 파일 한도", "1.73MB / 20MB", said "20MB 중 1.73MB", not focusable; the track centred on the amount, the text on the ledge's line, 18 px in (≤ 0.5 px)`,
    m.role === 'meter' && m.name === '첨부 파일 한도' && m.text === '1.73MB / 20MB' && m.said === '20MB 중 1.73MB' && m.tab < 0 && m.afterSummary && !m.inBody && m.words === null && Math.abs(m.track) <= 0.5 && Math.abs(m.centre) <= 0.5 && near(m.inset, 18, 0.5), JSON.stringify(m));
  /* over: files added until past 20 MB; the app blocks Send with its reason, first on the ledge, and the limit says
     "한도 초과" in the danger colour; the ledge grows to more lines, the facts from the text start */
  for (let i = 0; i < 40 && (await read()).state !== 'over'; i++) await q.getByRole('button', { name: '파일 첨부' }).click();
  await p.waitForTimeout(700);
  const o = await read();
  const reasonText = await q.locator('.sg-composer__reason').textContent();
  ok(`limit (${tag}): past the limit, the app's reason first on the ledge, then "한도 초과" before the amount in the danger colour, said ", 한도 초과"; the track centred (≤ 0.5 px)`,
    o.state === 'over' && o.words === '한도 초과' && o.said.endsWith(', 한도 초과') && o.colour !== m.colour && reasonText.includes('20MB를 넘었습니다') && o.lines >= 2 && Math.abs(o.track) <= 0.5 && near(o.inset, 18, 0.5), JSON.stringify(o));
  ok(`limit (${tag}): no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${pw.ORIGIN}/?rm=1&lang=ko&layout=float-line#/conversation-example`);
  const card = p.locator('.sg-composer-dock__main > .sg-composer');
  await card.waitFor();
  const none = await card.evaluate((c) => [c.dataset.sgLayout, c.querySelector('.sg-composer__ledge'), c.querySelector('.sg-composer__limit'), getComputedStyle(c).marginTop]);
  ok('limit (one line, in the dock): nothing attached, no limit and no ledge (no room above the card)', JSON.stringify(none) === JSON.stringify(['inline', null, null, '0px']), JSON.stringify(none));
  /* offline: the ledge comes out; the list's end room grows by the ledge, the card's top (in the dock) does not move.
     A turn first, so the dock holds a message list (not the empty state) */
  await p.locator('[data-suggestions] .sg-chip').first().click();
  await p.locator('.sg-composer-dock .sg-messagelist').waitFor();
  await p.waitForTimeout(600);
  const read = () => card.evaluate((c) => {
    const dock = c.closest('.sg-composer-dock'), list = dock.querySelector('.sg-messagelist'), r = c.querySelector('.sg-composer__ledge');
    /* from the dock's bottom (a banner the example shows offline moves the dock's top) */
    return { top: +(dock.getBoundingClientRect().bottom - c.getBoundingClientRect().top).toFixed(1), ledge: r ? r.getBoundingClientRect().height : 0, end: parseFloat(getComputedStyle(list).getPropertyValue('--sg-messagelist-end-inset')) || 0 };
  });
  const before = await read();
  await p.locator('[data-sim] [role="radio"], [data-sim] button').nth(2).click();
  await p.waitForTimeout(900);
  const after = await read();
  ok('dock: the ledge comes out above the card (its top unmoved) and the list\'s end room grows by the ledge', Math.abs(after.top - before.top) <= 0.5 && after.ledge > 20 && Math.abs(after.end - before.end - after.ledge) <= 1, JSON.stringify({ before, after }));
  ok('limit in the dock: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- one line (layout="inline"): every button centred on
   the field's text line, one line and grown (|Δ| ≤ 0.5 px), fine and coarse pointers; the text 12 px (fine) or 15 px
   (coarse) after Attach's 18 px glyph; too narrow, stacked, the draft and the focus kept */
for (const coarse of [false, true]) {
  const { p, ctx, errs } = await open('lang=ko', 390, coarse ? { hasTouch: true, ...(engine === 'chromium' ? { isMobile: true } : {}) } : {});
  const isCoarse = await p.evaluate(() => matchMedia('(pointer: coarse)').matches);
  if (coarse && !isCoarse) { console.log('SKIP one line, coarse: this engine does not emulate (pointer: coarse)'); await ctx.close(); continue; }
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
  ok(`one line (${tag}): inline, the field's padding ${pad} px; Attach and Send centred on the text line, empty and typed (≤ 0.5 px); the text ${gap} px after the glyph`,
    [empty, one].every((m) => m.layout === 'inline' && m.lines === 1 && m.pad === pad && m.offs.every((x) => Math.abs(x) <= 0.5) && near(m.gap, gap, 0.5)), JSON.stringify({ empty, one }));
  ok(`one line (${tag}): grown, the buttons centred on the last line (≤ 0.5 px)`, grown.layout === 'inline' && grown.lines >= 3 && grown.offs.every((x) => Math.abs(x) <= 0.5), JSON.stringify(grown));
  /* too narrow: stacked, the same field with its draft and its focus; wide again: one line */
  await f.focus();
  const switched = await il.evaluate((d) => new Promise((done) => {
    const c = d.querySelector('.sg-composer'), ta = c.querySelector('textarea:not([aria-hidden])');
    c.style.width = '200px';
    setTimeout(() => {
      const narrow = [c.dataset.sgLayout, c.querySelector('textarea:not([aria-hidden])') === ta, ta.value.length > 0, document.activeElement === ta];
      c.style.width = '';
      setTimeout(() => done({ narrow, wide: c.dataset.sgLayout }), 300);
    }, 300);
  }));
  ok(`one line (${tag}): narrower than ten characters for the field it is stacked, the field the same element with its draft and focus; wide again, one line`,
    JSON.stringify(switched) === JSON.stringify({ narrow: ['stacked', true, true, true], wide: 'inline' }), JSON.stringify(switched));
  ok(`one line (${tag}): no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- the ledge (offline demo): two lines (a 280 px composer), the
   text centred in its visible part (≤ 0.5 px), 18 px in; nothing above overlapped; right to left mirrored */
for (const dir of ['ltr', 'rtl']) {
  /* wide, so the reason starts on one line and the narrower composer below wraps it again */
  const { p, ctx, errs } = await open('lang=ko', 1280);
  /* with motion (open() reduces it): a rewrap must not move it either way */
  await p.goto(`${pw.ORIGIN}/?lang=ko#/conversation`);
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
  ok(`ledge (${dir}): two lines (a 280 px composer, rewrapped at once, not animated), the text centred in its visible part (≤ 0.5 px), 18 px in, flush with the card, nothing overlapped`,
    m.lines === 2 && m.grew && m.anims === 0 && Math.abs(m.centre) <= 0.5 && near(m.inset, 18, 1) && m.flush && m.top >= 0 && m.prev, JSON.stringify(m));
  ok(`ledge (${dir}): no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}
/* the row: every control one height, the card's corner half of it plus the 6 px inset; the field without a groove,
   the card taking its focus ring (and not a button's) */
{
  const { ctx, demo, errs, field, send } = await open('lang=ko');
  const row = await demo.evaluate((d) => {
    const c = d.querySelector('.sg-composer'), bar = [c.querySelector('.sg-composer__attach'), ...[...c.querySelector('.sg-composer__controls-list').children].filter((e) => !e.hidden), c.querySelector('.sg-composer__send')];
    const ctl = c.querySelector('.sg-field__control'), cs = getComputedStyle(ctl);
    return { heights: bar.map((e) => e.getBoundingClientRect().height), corner: getComputedStyle(c).borderTopLeftRadius, send: getComputedStyle(c.querySelector('.sg-composer__send')).borderTopLeftRadius,
      groove: [cs.backgroundColor, cs.boxShadow] };
  });
  ok('the row: every control 40 px (the app\'s chip too), a 26 px card corner, a round button', row.heights.length >= 3 && row.heights.every((h) => near(h, 40, 0.5)) && row.corner === '26px' && row.send === '20px', JSON.stringify(row));
  ok('the field has no groove of its own', row.groove[0] === 'rgba(0, 0, 0, 0)' && row.groove[1] === 'none', JSON.stringify(row.groove));
  const ringOf = () => demo.evaluate((d) => getComputedStyle(d.querySelector('.sg-composer')).boxShadow);
  const rest = await ringOf();
  await field.focus();
  const focused = await ringOf();
  await send.focus();
  const onSend = await ringOf();
  ok('the field focused: the card takes the focus ring; a button focused: it does not', focused !== rest && focused.includes('1.5px') && onSend === rest, JSON.stringify({ rest, focused, onSend }));
  ok('the row: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* a coarse pointer (a touch screen): every control in the row is 48 px, and the card's corner 30 px */
{
  const { p, ctx, demo, errs } = await open('lang=ko', 390, { hasTouch: true, ...(engine === 'chromium' ? { isMobile: true } : {}) });
  const coarse = await p.evaluate(() => matchMedia('(pointer: coarse)').matches);
  const sizes = await demo.evaluate((d) => ['.sg-composer__send', '.sg-composer__attach'].map((s) => { const r = d.querySelector(s).getBoundingClientRect(); return [r.width, r.height]; }));
  const others = await demo.evaluate((d) => [[...d.querySelector('.sg-composer__controls-list').children].filter((e) => !e.hidden).map((e) => e.getBoundingClientRect().height), getComputedStyle(d.querySelector('.sg-composer')).borderTopLeftRadius]);
  if (coarse) ok('coarse pointer: the button and Attach are 48 × 48, the chip 48 tall, the card\'s corner 30 px', sizes.every(([w, h]) => w === 48 && h === 48) && others[0].every((h) => near(h, 48, 0.5)) && others[1] === '30px', JSON.stringify({ sizes, others }));
  else console.log('SKIP coarse pointer: this engine does not emulate (pointer: coarse)');
  ok('coarse pointer: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- right to left */
{
  const { ctx, demo, errs } = await open('lang=ko');
  const rtl = await demo.evaluate((d) => new Promise((done) => {
    d.setAttribute('dir', 'rtl');
    requestAnimationFrame(() => {
      const c = d.querySelector('.sg-composer'), s = c.querySelector('.sg-composer__send'), first = c.querySelector('.sg-composer__bar > *');
      const res = [Math.abs(s.getBoundingClientRect().left - c.getBoundingClientRect().left - 6) < 0.6, first.getBoundingClientRect().right > s.getBoundingClientRect().right, getComputedStyle(s.querySelector('svg')).transform];
      d.removeAttribute('dir'); done(res);
    });
  }));
  ok('right to left: the button at the left end, the row from the right, the arrow upright', rtl[0] && rtl[1] && rtl[2] === 'none', JSON.stringify(rtl));
  ok('right to left: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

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
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
  const { ctx, demo, errs, field, send } = await open(`lang=en&${q}`);
  /* an available button, its colour transition ended */
  await field.fill('x');
  /* the hairline at rest: while the field has the focus the card wears the focus ring instead */
  await field.blur();
  await send.evaluate((x) => Promise.all(x.getAnimations().map((a) => a.finished)));
  const c = await demo.evaluate(look, [q.includes('hc'), null]);
  ok(`${q}: the card a surface with its hairline (strong in high contrast), the available button the accent, 26 px corners`, c[0] && c[1] && c[2] && c[3] === '26px', JSON.stringify(c));
  /* a theme inside the page's: the nearest one decides */
  const inner = q.includes('hc') ? (q.includes('dark') ? 'dark' : 'light') : (q.includes('dark') ? 'dark-hc' : 'light-hc');
  const ci = await demo.evaluate(look, [!q.includes('hc'), inner]);
  ok(`${q}: inside a ${inner} theme the edge follows that theme`, ci[1], JSON.stringify(ci));
  ok(`${q}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

if (engine === 'chromium') {
  const { p, ctx, demo, errs, field, send } = await open('lang=ko', 1280, { forcedColors: 'active' });
  const fc = await demo.evaluate((d) => { const c = d.querySelector('.sg-composer'); return [getComputedStyle(c).outlineStyle, getComputedStyle(c.querySelector('.sg-composer__send')).outlineStyle]; });
  ok('forced colours: the card and the button outlined', fc.every((s) => s === 'solid'), JSON.stringify(fc));
  /* the row unfaded with the system's scrollbar (a fade would erase controls); the ledge's edge drawn */
  const fr = await p.evaluate(() => {
    const row = document.querySelector('[data-demo="composer"] .sg-composer__controls'), led = document.querySelector('[data-demo="composer-blocked"] .sg-composer__ledge');
    const after = getComputedStyle(led, '::after');
    return [getComputedStyle(row).maskImage, getComputedStyle(row).scrollbarWidth, after.borderTopStyle, after.borderLeftStyle, after.borderBottomStyle];
  });
  ok('forced colours: the row of controls not faded, its scrollbar shown; the ledge outlined on its top and sides', fr[0] === 'none' && fr[1] === 'auto' && fr[2] === 'solid' && fr[3] === 'solid' && fr[4] === 'none', JSON.stringify(fr));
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
  ok('forced colours: an overflowing row keeps Attach, the controls and Send on one centre (≤ 0.5 px)', fcRow.scrolls && fcRow.offs.every((x) => Math.abs(x) <= 0.5), JSON.stringify(fcRow));
  await field.focus();
  const fring = await demo.evaluate((d) => { const cs = getComputedStyle(d.querySelector('.sg-composer')); return [cs.outlineStyle, parseFloat(cs.outlineWidth)]; });
  ok('forced colours: the field focused, the card outlined at 2 px', fring[0] === 'solid' && fring[1] === 2, JSON.stringify(fring));
  await field.blur();
  /* the unavailable button focused from the keyboard: its ring is not GrayText */
  await field.focus();
  for (let i = 0; i < 8 && !(await send.evaluate((x) => document.activeElement === x)); i++) await p.keyboard.press('Tab');
  const ring = await send.evaluate((x) => { const g = document.createElement('span'); g.style.color = 'GrayText'; document.body.append(g); const gray = getComputedStyle(g).color; g.remove(); const cs = getComputedStyle(x); return { off: x.getAttribute('aria-disabled'), focused: document.activeElement === x, width: parseFloat(cs.outlineWidth), color: cs.outlineColor, gray }; });
  ok('forced colours: an unavailable button focused by keyboard keeps a ring that is not GrayText', ring.off === 'true' && ring.focused && ring.width >= 2 && ring.color !== ring.gray, JSON.stringify(ring));
  ok('forced colours: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- where the browser cannot size the field itself */
{
  const noFieldSizing = () => {
    const own = CSS.supports.bind(CSS);
    CSS.supports = (...a) => (String(a[0]).includes('field-sizing') ? false : own(...a));
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'textarea { field-sizing: fixed !important; }'; document.head.append(s); });
    /* count the hidden twins' layout reads */
    window.__twinReads = 0;
    const d = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollHeight');
    Object.defineProperty(Element.prototype, 'scrollHeight', { configurable: true, get() { if (this.getAttribute('aria-hidden') === 'true' && this.tagName === 'TEXTAREA') window.__twinReads++; return d.get.call(this); } });
  };
  const { p, ctx, demo, errs, field, send } = await open('lang=ko', 1280, {}, noFieldSizing);
  const lh = await field.evaluate((t) => parseFloat(getComputedStyle(t).lineHeight));
  const h = () => field.evaluate((t) => t.getBoundingClientRect().height);
  await field.click(); await p.keyboard.type('하나'); await p.keyboard.press('Enter'); await p.keyboard.type('둘'); await p.keyboard.press('Enter'); await p.keyboard.type('셋');
  const grown = await h();
  await p.keyboard.press(`${MOD}+Enter`);
  await kindIs(p, 'stop');
  await p.waitForTimeout(100);
  const shrunk = await h();
  const r0 = await p.evaluate(() => window.__twinReads);
  await p.waitForTimeout(900);
  const words = await demo.locator('[data-turns] article').last().evaluate((a) => a.textContent.split(' ').length);
  const r1 = await p.evaluate(() => window.__twinReads);
  ok('fallback: the field grows with its lines and shrinks back once sent', near(grown, 3 * lh + 20) && near(shrunk, 2 * lh + 20), JSON.stringify({ grown, shrunk, lh }));
  ok('fallback: an answer streaming beside an unchanged draft reads no layout', words > 3 && r1 === r0, JSON.stringify({ words, reads: r1 - r0 }));
  await send.click();
  ok('fallback: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await b.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
