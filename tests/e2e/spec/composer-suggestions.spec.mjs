// ComposerSuggestions (#23) on the docs "Conversation" page: "@" opens a list 8 px above the card, at the character, and
// on a phone as wide as the card, following a resize over that limit; the keys move in it and Enter picks without
// sending; a pick is sent with its id; Backspace removes it whole; Undo and Redo give the id back with the text; Escape
// closes the list and leaves the draft; a slow list says so and shows only the last query's rows; Korean typed through an
// IME searches and is never picked by the Enter that commits it; the marks lie under the field's own text (the copy
// wraps, sizes and scrolls as it does, in both directions, at fractional widths); marks that touch stay apart; in forced colours each mark has an edge.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/composer-suggestions.spec.mjs
// components: ComposerSuggestions, Composer   (for `pnpm e2e:affected`: exports this suite finds by role or text)
// covers: data, controls, css
import { test, check, pw, L, engine, withQ } from '../fixtures.mjs';

const DEMO = '[data-demo="composer-suggestions"]', MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const open = async (newPage, width = 1100, own = 'rm=1', o = {}) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...o });
  await p.goto(`${pw.GALLERY}/${withQ(own)}#/conversation`);
  await p.locator(`${DEMO} .sg-composer__token`).first().waitFor();
  /* room for the list above the card */
  await p.locator(DEMO).evaluate((d) => { const b = d.getBoundingClientRect(); window.scrollBy(0, b.top - 480); });
  await pw.quiet(p, { max: 3000 });
  return p;
};
const field = (p) => p.locator(`${DEMO} textarea`), rows = (p) => p.getByRole('option');
const empty = async (p) => { await field(p).focus(); await p.keyboard.press(`${MOD}+a`); await p.keyboard.press('Backspace'); };
const marks = (p) => p.locator(`${DEMO} .sg-composer__token`).allTextContents();
const sent = async (p) => JSON.parse(await p.locator(`${DEMO} [data-sent]`).getAttribute('data-sent') || 'null');
const active = (p) => p.evaluate((d) => document.getElementById(document.querySelector(`${d} textarea`).getAttribute('aria-activedescendant'))?.querySelector('.sg-option__label').textContent ?? null, DEMO);
const say = (o) => JSON.stringify(o);
const DANA = L('Dana Kim', '김다나'), JUN = L('Jun Park', '박이준');

test('the list opens at the character, above the card; on a narrow card it is as wide, and follows a resize', async ({ newPage }) => {
  const p = await open(newPage);
  await field(p).focus();
  await p.keyboard.press(`${MOD}+a`); await p.keyboard.press('ArrowRight'); await p.keyboard.type(' @');
  for (const w of [1100, 390, 1100]) {
    await p.setViewportSize({ width: w, height: 900 });
    await rows(p).first().waitFor();
    await pw.quiet(p, { max: 1500 });
    const r = await p.evaluate((d) => {
      const c = document.querySelector(`${d} .sg-composer`).getBoundingClientRect(), a = document.querySelector(`${d} [data-sg-at]`).getBoundingClientRect(), l = document.querySelector('.sg-composer__suggestions').getBoundingClientRect();
      return { gap: c.top - l.bottom, at: l.left - a.left, left: l.left - c.left, over: l.width - c.width, wide: c.width > 480, page: document.documentElement.scrollWidth - innerWidth };
    }, DEMO);
    check(`${w}: 8 px above the card`, Math.abs(r.gap - 8) < 1, say(r));
    check(`${w}: ${r.wide ? 'at the character' : 'as wide as the card'}`, r.wide ? Math.abs(r.at) < 1.5 : Math.abs(r.left) < 1 && Math.abs(r.over) < 1, say(r));
    check(`${w}: the page does not scroll sideways`, r.page <= 0, say(r));
  }
});

test('pick with the keys, send with the id, remove whole, and Undo', async ({ newPage }) => {
  const p = await open(newPage);
  await empty(p);
  await p.keyboard.type('@');
  await rows(p).first().waitFor();
  check('nothing is active at the bare character', (await active(p)) === null);
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
  check('the arrows move', (await active(p)) === JUN, String(await active(p)));
  await p.keyboard.press('Enter');
  check('Enter picks and does not send', (await field(p).inputValue()) === `@${JUN} ` && (await sent(p)) === null, await field(p).inputValue());
  await p.keyboard.type('x');
  await p.keyboard.press(`${MOD}+z`);
  /* WebKit takes the typing and the pick back as one step; what comes back has its id either way */
  const back = await field(p).inputValue();
  check('Undo: the text and its mark agree', say(await marks(p)) === say([`@${JUN}`, `@${DANA}`, '@release-notes.md'].filter((x) => back.includes(x))), say([back, await marks(p)]));
  await p.keyboard.press(`${MOD}+Shift+z`);
  check('Redo gives the mark back', (await field(p).inputValue()) === `@${JUN} x` && say(await marks(p)) === say([`@${JUN}`]), say([await field(p).inputValue(), await marks(p)]));
  await p.keyboard.press('Enter');
  const s = await sent(p);
  check('sent with its id and place', s?.text === `@${JUN} x` && s.tokens.length === 1 && s.tokens[0].id === 'jun' && s.text.slice(s.tokens[0].start, s.tokens[0].end) === `@${JUN}`, say(s));
  check('the draft and its marks are gone', (await field(p).inputValue()) === '' && (await marks(p)).length === 0);
  await p.keyboard.type(`@${DANA.slice(0, 2)}`); await rows(p).first().waitFor(); await p.keyboard.press('Enter');
  await p.keyboard.press('Backspace');
  check('one Backspace takes the space', (await field(p).inputValue()) === `@${DANA}`);
  await p.keyboard.press('Backspace');
  check('the next takes the name whole', (await field(p).inputValue()) === '');
});

test('Escape closes and keeps the draft; a click picks; a disabled row is passed over', async ({ newPage }) => {
  const p = await open(newPage);
  await empty(p);
  await p.keyboard.type('@');
  await rows(p).first().waitFor();
  await p.keyboard.press('Escape');
  await rows(p).first().waitFor({ state: 'detached' });
  check('Escape: the text and the focus stay', (await field(p).inputValue()) === '@' && (await field(p).evaluate((e) => document.activeElement === e)));
  await p.keyboard.press('Backspace'); await p.keyboard.type('@');
  await rows(p).first().waitFor();
  for (let i = 0; i < 9; i++) await p.keyboard.press('ArrowDown');
  check('the last row that can be picked, not the disabled one', (await active(p)) === 'release-notes.md', String(await active(p)));
  await rows(p).filter({ hasText: DANA }).click();
  check('a click picks and the focus stays', (await field(p).inputValue()) === `@${DANA} ` && (await field(p).evaluate((e) => document.activeElement === e)));
});

test('a slow list: it says so, and only the last query\'s rows can be picked', async ({ newPage }) => {
  const p = await open(newPage);
  await empty(p);
  await p.keyboard.type('/');
  const status = p.locator('.sg-composer__suggestions [role="status"]');
  check('it says it is loading', (await status.textContent()) === L('Loading…', '불러오는 중…'), await status.textContent());
  await rows(p).first().waitFor();
  check('both commands', (await rows(p).count()) === 2);
  await p.keyboard.type(L('t', '번'));
  check('the rows of the last query go at once', (await rows(p).count()) === 0);
  await rows(p).first().waitFor();
  await p.keyboard.press('Enter');
  check('the row of this one is picked', (await field(p).inputValue()) === `/${L('translate', '번역')} `, await field(p).inputValue());
  await rows(p).first().waitFor({ state: 'detached' });
  await p.keyboard.type('/');
  await pw.quiet(p, { max: 1000 });
  check('not in the middle of a draft', (await rows(p).count()) === 0 && (await field(p).getAttribute('aria-controls')) === null);
});

test('Korean through an IME: it searches, and the Enter that commits it does not pick', async ({ newPage }) => {
  const p = await open(newPage, 1100, 'rm=1&lang=ko');
  if (engine !== 'chromium') return;   /* the DevTools protocol's composition */
  await empty(p);
  await p.keyboard.type('@');
  const c = await p.context().newCDPSession(p);
  for (const text of ['ㅇ', '이']) await c.send('Input.imeSetComposition', { text, selectionStart: 1, selectionEnd: 1 });
  check('searched as it composes', (await active(p)) === '이서연', String(await active(p)));
  await c.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Process', code: 'Enter', windowsVirtualKeyCode: 229 });
  check('the IME\'s Enter picks nothing', (await field(p).inputValue()) === '@이');
  await c.send('Input.insertText', { text: '이' });
  await p.keyboard.press('Enter');
  check('the next one picks', (await field(p).inputValue()) === '@이서연 ' && say(await marks(p)) === say(['@이서연']), await field(p).inputValue());
});

test('the marks lie under the field\'s own text: long, scrolled, narrow and right to left', async ({ newPage }) => {
  const p = await open(newPage);
  const fits = () => p.locator(DEMO).evaluate((d) => {
    const t = d.querySelector('textarea'), m = d.querySelector('.sg-composer__marks'), a = t.getBoundingClientRect(), b = m.getBoundingClientRect(), s = getComputedStyle(t), c = getComputedStyle(m);
    return { tall: t.scrollHeight - m.scrollHeight, top: t.scrollTop - m.scrollTop, x: a.left + t.clientLeft - b.left - parseFloat(c.paddingLeft) + parseFloat(s.paddingLeft), y: a.top + t.clientTop - b.top, w: (t.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) - (m.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)), font: s.font === c.font && s.letterSpacing === c.letterSpacing && s.direction === c.direction, scrolls: t.scrollHeight > t.clientHeight };
  });
  /* clientLeft: right to left, a classic scrollbar's gutter is at the left, and the text starts after it */
  const same = (r) => Math.abs(r.tall) <= 1 && Math.abs(r.top) <= 1 && Math.abs(r.x) < 0.6 && Math.abs(r.y) < 0.6 && r.w === 0 && r.font;
  await field(p).focus(); await p.keyboard.press(`${MOD}+a`); await p.keyboard.press('ArrowRight');
  let r = await fits(); check('as it starts', same(r), say(r));
  await p.evaluate(() => document.execCommand('insertText', false, ' lorem ipsum dolor sit amet'.repeat(50)));
  await p.keyboard.type('.');
  await pw.quiet(p, { max: 1500 });
  r = await fits(); check('long and scrolled to the end', same(r) && r.scrolls && (await field(p).evaluate((e) => e.scrollTop)) > 0, say(r));
  await p.setViewportSize({ width: 390, height: 900 }); await pw.quiet(p, { max: 1500 });
  r = await fits(); check('at 390 px', same(r), say(r));
  await empty(p); await p.keyboard.type(`שלום @${DANA.slice(0, 2)}`); await rows(p).first().waitFor(); await p.keyboard.press('Enter'); await p.keyboard.type('תודה רבה לכולם');
  await pw.quiet(p, { max: 1500 });
  r = await fits(); check('right to left', same(r) && say(await marks(p)) === say([`@${DANA}`]) && (await field(p).evaluate((e) => getComputedStyle(e).direction)) === 'rtl', say(r));
});

test('the copy breaks its lines where the field does at fractional widths, and does not wrap with wrap="off"', async ({ newPage }) => {
  const p = await open(newPage);
  await empty(p); await p.keyboard.type(`@${DANA.slice(0, 2)}`); await rows(p).first().waitFor(); await p.keyboard.press('Enter');
  await p.keyboard.type('alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega');
  const r = await p.locator(DEMO).evaluate(async (d) => {
    const copied = () => { const g = document.createRange(); g.selectNodeContents(d.querySelector('.sg-composer__marks')); return new Set([...g.getClientRects()].filter((b) => b.width > 0).map((b) => Math.round(b.bottom / 6))).size; }, box = d.querySelector('.sg-composer'), t = d.querySelector('textarea'), wait = () => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)));
    const off = [], breaks = [], at = async (w) => { box.style.width = `${w}px`; await wait(); return Math.round((t.scrollHeight - 20) / 24); };
    /* the lines are counted: the copy is as tall as the field, whatever is in it. A rounded width is wrong only within half a pixel of a break: find the field's own breaks, and look around each */
    for (let hi = 330, k = 0; k < 4; k++) {
      let lo = hi - 1; const h = await at(hi);
      while (lo > 200 && await at(lo) === h) lo -= 12;
      if (lo <= 200) break;
      let a = lo, b = Math.min(hi, lo + 12);
      while (b - a > 0.05) { const c = (a + b) / 2; if (await at(c) === h) b = c; else a = c; }
      breaks.push(b);
      for (const d of [-0.45, -0.3, -0.15, -0.05, 0.02, 0.1, 0.25, 0.4]) {
        const f = await at(b + d), m = copied();
        if (f !== m) off.push([+(b + d).toFixed(2), f, m]);
      }
      hi = a - 1;
    }
    t.setAttribute('wrap', 'off'); box.style.width = '240px'; await wait(); t.scrollLeft = 60; t.dispatchEvent(new Event('scroll')); await wait();
    const m = d.querySelector('.sg-composer__marks');
    return { off, breaks, line: getComputedStyle(m).whiteSpace === getComputedStyle(t).whiteSpace, left: [t.scrollLeft, m.scrollLeft] };
  });
  check('as many lines at every width', r.off.length === 0 && r.breaks.length > 1, say(r));
  check('wrap="off": one line, scrolled sideways with it', r.line && r.left[0] > 0 && Math.abs(r.left[0] - r.left[1]) <= 1, say(r));
});

test('two marks that touch keep a gap, or an edge each in high contrast', async ({ newPage }) => {
  for (const hc of [false, true]) {
    const p = await open(newPage, 1100, `rm=1${hc ? '&mode=light&hc=1' : ''}`);
    await empty(p);
    for (const q of [DANA, JUN]) { await p.keyboard.type(`@${q.slice(0, 2)}`); await rows(p).first().waitFor(); await p.keyboard.press('Enter'); }
    await field(p).evaluate((e, n) => e.setSelectionRange(n, n), DANA.length + 2);
    await p.keyboard.press('Backspace');
    const r = await p.locator(`${DEMO} .sg-composer__token`).evaluateAll((k) => k.map((e) => { const c = getComputedStyle(e); return [c.clipPath, c.boxShadow]; }));
    check(hc ? 'high contrast: whole edges, inside' : 'half a pixel off each', r.length === 2 && r.every(([clip, edge]) => (hc ? clip === 'none' && /1px inset/.test(edge) : clip.includes('0.5px') && edge === 'none')), say(r));
  }
});

test('in forced colours a mark has an edge and the field shows it', async ({ newPage }) => {
  const p = await open(newPage, 1100, 'rm=1', { forcedColors: 'active' });
  const r = await p.locator(DEMO).evaluate((d) => ({ edge: getComputedStyle(d.querySelector('.sg-composer__token')).boxShadow, field: getComputedStyle(d.querySelector('textarea')).backgroundColor }));
  check('an edge, and nothing over it', / 1px(,|$)/.test(r.edge) && /, 0\)$|transparent/.test(r.field), say(r));
});

test('a press on an empty part of the card closes the list and keeps the focus and the caret', async ({ newPage }) => {
  const p = await open(newPage);
  await empty(p);
  await p.keyboard.type('@');
  await rows(p).first().waitFor();
  const card = await p.locator(`${DEMO} .sg-composer`).boundingBox();
  await p.mouse.click(card.x + card.width / 2, card.y + card.height - 3);
  await rows(p).first().waitFor({ state: 'detached' });
  const at = await field(p).evaluate((t) => ({ on: document.activeElement === t, caret: t.selectionStart, value: t.value }));
  check('closed, the field focused, the draft and the caret as they were', at.on && at.caret === 1 && at.value === '@', say(at));
});
