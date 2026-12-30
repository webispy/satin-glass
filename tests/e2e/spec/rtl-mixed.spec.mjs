// Right to left with other scripts in it: Arabic with URLs, order numbers, negative amounts and code between the words,
// in a conversation, its sources, attachments, a table and a text field (the lab page, `mixed-scripts`; #817).
// spec/rtl.spec.mjs mirrors the English docs, which tests where things stand; this one reads the text itself: the order
// its parts are drawn in, what is cut off and at which end, what is copied, and where the caret goes.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/rtl-mixed.spec.mjs; or by hand against a served docs build:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/rtl-mixed -g 'caret'
// covers: controls, data, foundation, feedback   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: Message, MessageCopyButton, Prose, Code, CodeBlock, Citation, SourceList, AttachmentCard, DataTable, TextField, ThemeProvider   (for `pnpm e2e:affected`: exports this suite finds by role or text rather than by their classes)
//
// The order on screen is read from each character's box (a Range of one character): a run read left to right has its
// characters' left edges going up. Where a run wraps, only characters of one line are compared.
import { test, check, engine, L, pw } from '../fixtures.mjs';

const open = async (newPage, options = {}) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 }, ...options });
  await p.goto(`${pw.GALLERY}/?lang=${pw.LANG}&rm=1#/lab`);
  const box = p.locator('[data-demo="mixed-scripts"]');
  await box.waitFor();
  /* the letters measured are the ones that stay: whatever fonts the page asks for, for the Arabic and the code too, are in */
  await p.evaluate(async () => { await Promise.all([...document.querySelectorAll('[data-demo="mixed-scripts"], [data-demo="mixed-scripts"] *')].map((e) => getComputedStyle(e).font).filter((f, i, all) => f && all.indexOf(f) === i).map((f) => document.fonts.load(f, 'افتح A1'))); await document.fonts.ready; });
  await pw.quiet(p);
  await box.evaluate((e) => e.scrollIntoView({ block: 'start' }));
  await pw.quiet(p);
  return { p, box };
};
/* how `run`, the first time it stands in the element's text, is drawn: whether each character is to the right of the one
   before it (on the same line), and its first and last character's left and right edges */
const drawn = (loc, run) => loc.evaluate((el, run) => {
  const chars = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) for (let i = 0; i < n.data.length; i++) chars.push([n, i]);
  const at = chars.map(([n, i]) => n.data[i]).join('').indexOf(run);
  if (at < 0) return { missing: run, text: el.textContent };
  const boxes = chars.slice(at, at + run.length).map(([n, i]) => { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); const b = r.getBoundingClientRect(); return { c: n.data[i], x: +b.left.toFixed(1), r: +b.right.toFixed(1), y: Math.round(b.top) }; }).filter((b) => b.r > b.x);
  const bad = boxes.slice(1).filter((b, i) => Math.abs(b.y - boxes[i].y) < 4 && b.x < boxes[i].x - 0.5).map((b) => b.c);
  return { ltr: bad.length === 0, bad: bad.join(''), left: Math.min(...boxes.map((b) => b.x)), right: Math.max(...boxes.map((b) => b.r)), y: boxes[0].y, first: boxes[0].x, last: boxes.at(-1).r };
}, run);

test('order: each URL, number and command reads left to right within the Arabic', async ({ newPage }) => {
  const { box } = await open(newPage);
  const ask = box.locator('[data-case="ask"]'), answer = box.locator('[data-case="answer"]');
  const dir = await ask.locator('.sg-message__text').evaluate((e) => getComputedStyle(e).direction);
  check('the message is right to left by its own words', dir === 'rtl', dir);
  for (const [where, loc, run] of [
    ['a URL in the question', ask, 'https://example.com/docs/setup?v=2'], ['an order number in the question', ask, 'ORD-2048'],
    ['a negative amount with its currency', answer, '-12.50 USD'], ['a command in the answer', answer, 'pnpm run build --force'], ['a link in the answer', answer, 'https://example.com/logs'],
    ['the code block', answer.locator('.sg-codeblock'), 'curl -s https://example.com/api/orders/2048 | jq .balance'],
    ['a source’s own title in English', answer.locator('.sg-sourcelist, .sg-sources').first(), 'Billing API: negative balances'],
  ]) { const d = await drawn(loc, run); check(`${where}: “${run}” left to right`, !!d.ltr, JSON.stringify(d)); }
  /* and the Arabic goes on round them: the word before the URL is to its right, the word after to its left */
  const before = await drawn(ask, 'افتح'), url = await drawn(ask, 'https://example.com/docs/setup?v=2'), after = await drawn(ask, 'أخبرني');
  const line = [before, after].every((d) => Math.abs(d.y - url.y) <= 6);
  check('the sentence itself runs right to left: on one line, the word before the URL at its right and the one after at its left', line && before.left >= url.right - 1 && after.right <= url.left + 1, JSON.stringify({ before, url, after }));
});

test('order: a table’s negative number keeps its sign on the left, and its columns run from the right', async ({ newPage }) => {
  const { box } = await open(newPage);
  const row = box.locator('tbody tr').filter({ hasText: 'ORD-2048' }), cell = row.locator('td, th').filter({ hasText: '12.50' });
  const minus = (await cell.textContent()).replace(/[^\d.,\-\u2212]/g, ''), sign = await drawn(cell, minus[0]), digits = await drawn(cell, minus.slice(1));
  check('the minus stands at the left of the digits', /^[-\u2212]12\.50$/.test(minus) && sign.right <= digits.left + 1.5 && digits.ltr, JSON.stringify({ minus, sign, digits }));
  for (const run of ['ORD-2048', 'K380', 'https://example.com']) { const d = await drawn(row, run); check(`“${run}” in the row left to right`, !!d.ltr, JSON.stringify(d)); }
  const xs = await box.locator('thead th').evaluateAll((e) => e.filter((x) => x.getClientRects().length).map((x) => Math.round(x.getBoundingClientRect().left)));
  check('the first column at the right', xs.length === 4 && xs.every((x, i) => !i || x < xs[i - 1]), JSON.stringify(xs));
});

test('truncation: a name that does not fit loses its end, in either direction, and keeps its extension', async ({ newPage }) => {
  const { box } = await open(newPage);
  const cards = box.locator('.sg-attachment');
  check('two attachments', await cards.count() === 2, String(await cards.count()));
  for (const [i, start, dir] of [[0, 'تقرير', 'rtl'], [1, 'quarterly', 'ltr']]) {
    const card = cards.nth(i);
    /* the shown name's cut part: does it overflow, which way, and is its first word inside the box? */
    const cut = await card.locator('.sg-attachment__shown').evaluate((e) => { const s = [e, ...e.querySelectorAll('*')].find((x) => getComputedStyle(x).textOverflow === 'ellipsis' && x.scrollWidth > x.clientWidth + 1); const b = s?.getBoundingClientRect(); return s ? { dir: getComputedStyle(s).direction, left: b.left, right: b.right } : null; });
    const first = await drawn(card.locator('.sg-attachment__shown'), start), ext = await drawn(card.locator('.sg-attachment__shown'), 'xlsx'), box0 = await card.boundingBox();
    check(`${start}…: cut, in its own direction`, cut?.dir === dir, JSON.stringify(cut));
    check(`${start}…: its first word is shown whole, at its start`, !!cut && first.left >= cut.left - 1 && first.right <= cut.right + 1 && (dir === 'rtl' ? cut.right - first.right : first.left - cut.left) < 2, JSON.stringify({ cut, first }));
    check(`${start}…: the extension is shown whole and reads left to right`, ext.ltr && ext.left >= box0.x && ext.right <= box0.x + box0.width, JSON.stringify(ext));
  }
});

test('copying: a selection and the copy button give the text in the order it is read', async ({ newPage }) => {
  const { p, box } = await open(newPage, engine === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {});
  const picked = await box.locator('[data-case="ask"] .sg-message__text').evaluate((e) => { const s = getSelection(); s.removeAllRanges(); s.selectAllChildren(e); return s.toString().trim(); });
  check('the question selected: its characters in reading order', picked === 'افتح https://example.com/docs/setup?v=2 ثم أخبرني لماذا فشل الطلب ORD-2048 اليوم.', picked);
  /* what the button hands the clipboard, read at the call: no engine but Chromium lets a test read the clipboard */
  await p.evaluate(() => { window.__copied = []; navigator.clipboard.writeText = (t) => { window.__copied.push(t); return Promise.resolve(); }; navigator.clipboard.write = async (items) => { for (const i of items) window.__copied.push(await (await i.getType('text/plain')).text()); }; });
  await box.locator('[data-case="answer"]').hover();
  await box.locator('[data-case="copy"]').getByRole('button').click();   /* the hook is on the button's wrapper */
  await pw.until(p, () => window.__copied.length > 0);
  const copied = await p.evaluate(() => window.__copied[0]);
  check('the answer’s copy button: the Markdown as the app gave it, its amount marked left to right', copied === 'فشل الطلب ORD-2048 لأن الرصيد \u200e-12.50 USD. شغّل `pnpm run build --force` ثم افتح https://example.com/logs.', JSON.stringify(copied));
});

test('caret: it goes through the field in reading order, and typing goes in where it stands', async ({ newPage }) => {
  const { p, box } = await open(newPage);
  const field = box.getByRole('textbox', { name: L('Note in Arabic', '아랍어 메모') });
  const at = () => field.evaluate((e) => e.selectionStart), text = await field.inputValue(), n = text.length;
  check('the field is right to left', await field.evaluate((e) => getComputedStyle(e).direction) === 'rtl');
  await field.focus();
  const ends = [];
  /* the ends of the text, not of the line's sides: macOS's Home scrolls, so they are set as a script would */
  for (const i of [0, n]) { await field.evaluate((e, i) => e.setSelectionRange(i, i), i); ends.push(await at()); }
  check('it can stand at both ends', ends[0] === 0 && ends[1] === n, JSON.stringify(ends));
  /* from the start, ← goes on through the Arabic, a character each time: "الطلب" and the space */
  await field.evaluate((e) => e.setSelectionRange(0, 0));
  const steps = [];
  for (let i = 0; i < 5; i++) { await p.keyboard.press('ArrowLeft'); steps.push(await at()); }
  check('← in the Arabic goes on in the text', JSON.stringify(steps) === '[1,2,3,4,5]', JSON.stringify(steps));
  await p.keyboard.press('ArrowRight');
  check('→ goes back', await at() === 4, String(await at()));
  /* through the whole field and out at the end: engines differ in how they cross the number (by place or by order), not in
     that they come through it */
  await field.evaluate((e) => e.setSelectionRange(0, 0));
  const seen = new Set([0]);
  for (let i = 0; i < n + 6; i++) { await p.keyboard.press('ArrowLeft'); seen.add(await at()); }
  check('← crosses the order number and reaches the end', await at() === n && seen.size >= n - 2, `at ${await at()} of ${n}, ${seen.size} places`);
  /* typing inside the number, and Backspace, by the text's order */
  const mid = text.indexOf('2048') + 2;
  await field.evaluate((e, i) => e.setSelectionRange(i, i), mid);
  await p.keyboard.type('9');
  check('a digit typed inside the number goes in there', await field.inputValue() === text.replace('2048', '20948'), await field.inputValue());
  await p.keyboard.press('Backspace');
  check('Backspace takes it out again', await field.inputValue() === text && await at() === mid, await field.inputValue());
});
