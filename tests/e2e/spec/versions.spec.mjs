// VariantPager (#24) on the docs "Conversation" page ("버전"): previous, the position and next, centred on one line in
// a message's actions, at the start of an answer's and the end of a user message's; the buttons are named "이전 버전" and
// "다음 버전", the position is said between them ("3개 중 2번째 버전") and its visible "2 / 3" is hidden from screen
// readers. A press moves the version, keeps the focus on the button, and says the new position once; at an end the
// button stays focusable, says it is unavailable and asks for nothing; Retry adds a version, which is shown without
// being said, and both buttons are unavailable while it is written. The position keeps its width as it changes. The
// four themes (the position against what is behind it), right to left (the chevrons mirror, the numbers stay in
// order) and 390 px.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/versions.spec.mjs; or by hand against a served docs build:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/versions -g 'mode=dark&hc=1'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   themes' tests, which read the position's colour against what is behind it, leave Q's theme and transparency out)
// covers: data, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each theme it went through); the checks are the suite's own lines, with the same names.
// Each test names its language, as the suite did, whatever E2E_LANG says. Fixed waits: after a press, 80 ms became a
// wait until the position (and what is said) has changed to what the press asks for; after Retry, 100 ms until the
// new version shows; 1.3 s until previous is available again (the version written, 5 s at most); after the direction
// is set, 100 ms until the page is still (pw.quiet). Kept: 80 ms after each of the two presses that must ask for
// nothing (at the end; while a version is written), the window a move would show in: nothing to wait for. The page
// errors of every test are checked together at the end of the run (line-reporter.mjs).
import { test, check, withQ, pw, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

/* the themes' tests read painted colours: Q's theme and transparency left out */
const PAINT = ['mode', 'hc', 'rt'];

const open = async (newPage, q = 'rm=1&lang=ko', width = 1280, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/conversation`);
  const demo = p.locator('[data-demo="versions"]');
  await demo.locator('.sg-variant-pager').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await demo.scrollIntoViewIfNeeded();
  return { p, demo };
};
const shape = (demo) => demo.evaluate((d) => [...d.querySelectorAll('.sg-variant-pager')].map((v) => {
  const c = (e) => { const r = e.getBoundingClientRect(); return Math.round((r.top + r.height / 2) * 10) / 10; };
  const bs = [...v.querySelectorAll('button')], pos = v.querySelector('.sg-variant-pager__position'), actions = v.closest('.sg-message__actions');
  return { centres: [c(bs[0]), c(pos), c(bs[1])], first: actions.firstElementChild === v, last: actions.lastElementChild === v,
    order: bs.map((x) => x.getBoundingClientRect().left), flip: getComputedStyle(bs[0].querySelector('svg')).transform, shown: pos.querySelector('.sg-variant-pager__shown').textContent, w: pos.getBoundingClientRect().width };
}));
/* the second pager (the answer's): until its position shows `shown` and what it says is not `was` (3 s at most) */
const moved = (p, shown, was) => pw.until(p, ([shown, was]) => {
  const v = document.querySelectorAll('[data-demo="versions"] .sg-variant-pager')[1];
  return v?.querySelector('.sg-variant-pager__shown')?.textContent === shown && (was === null || v.querySelector('[role="status"]')?.textContent !== was);
}, [shown, was]);

/* ---- names, layout, keyboard and what is said ---- */
test('names, layout, keyboard and what is said', async ({ newPage }) => {
  const { p, demo } = await open(newPage);
  const pagers = demo.locator('.sg-variant-pager');
  const names = await pagers.nth(1).locator('button').evaluateAll((bs) => bs.map((x) => x.getAttribute('aria-label')));
  check('the buttons are named 이전 버전 and 다음 버전', JSON.stringify(names) === '["이전 버전","다음 버전"]', JSON.stringify(names));
  const pos = await pagers.nth(1).locator('.sg-variant-pager__position').evaluate((e) => ({ hidden: [...e.querySelectorAll('.sg-variant-pager__room, .sg-variant-pager__shown')].every((x) => x.getAttribute('aria-hidden') === 'true'), said: e.lastElementChild.textContent }));
  check('the position is said between the buttons; the visible one is hidden', pos.hidden && pos.said === '3개 중 2번째 버전', JSON.stringify(pos));
  const s = await shape(demo);
  check('buttons and position share one centre line', s.every((x) => Math.max(...x.centres) - Math.min(...x.centres) <= 0.5), JSON.stringify(s.map((x) => x.centres)));
  check('last in the user message\'s actions, first in the answer\'s', s[0].last && s[1].first);
  /* the outer glyph on the edge: the user message's last under its bubble's end, the answer's first at its text's start */
  const edges = await demo.evaluate((d) => ['.sg-message--user', '.sg-message--assistant'].map((sel) => {
    const m = d.querySelector(sel), r = document.createRange();
    r.selectNodeContents(m.querySelector('.sg-message__text'));
    const rs = [...r.getClientRects()], icons = [...m.querySelectorAll('.sg-message__actions svg')];
    return sel.includes('user') ? [icons.at(-1).getBoundingClientRect().right, m.querySelector('.sg-message__bubble').getBoundingClientRect().right] : [icons[0].getBoundingClientRect().left, Math.min(...rs.map((x) => x.left))];
  }));
  check('the outer chevron on the edge (user: the bubble\'s end, answer: the text\'s start)', edges.every(([g, t]) => Math.abs(g - t) <= 1), JSON.stringify(edges));
  const status = pagers.nth(1).locator('[role="status"]');
  check('nothing said on load', (await status.textContent()) === '');
  const V = words('ko-KR').variant, next = pagers.nth(1).getByRole('button', { name: V.next }), prev = pagers.nth(1).getByRole('button', { name: V.previous });
  const w0 = s[1].w;
  await next.focus();
  await p.keyboard.press('Enter');
  await moved(p, '3 / 3', '');
  const after = { shown: await pagers.nth(1).locator('.sg-variant-pager__shown').textContent(), said: await status.textContent(), focus: await p.evaluate(() => document.activeElement?.getAttribute('aria-label')), end: await next.getAttribute('aria-disabled') };
  check('Enter moves to 3 / 3, says it once, keeps the focus on the button', after.shown === '3 / 3' && after.said === '3개 중 3번째 버전' && after.focus === '다음 버전', JSON.stringify(after));
  check('at the last version next stays focusable and is unavailable', after.end === 'true' && await next.evaluate((e) => !e.disabled));
  const text = await demo.locator('.sg-message').nth(1).locator('.sg-message__text').first().textContent();
  await p.keyboard.press('Enter'); await p.keyboard.press('Space');
  await p.waitForTimeout(80);   // fixed: the window a move that must not come would show in
  check('a press at the end asks for nothing', (await pagers.nth(1).locator('.sg-variant-pager__shown').textContent()) === '3 / 3' && (await demo.locator('.sg-message').nth(1).locator('.sg-message__text').first().textContent()) === text);
  const said = await status.textContent();
  await prev.click();
  await moved(p, '2 / 3', said);
  check('a click on previous moves back and says it', (await status.textContent()) === '3개 중 2번째 버전');
  /* Retry: a version the app adds, shown and not said; both unavailable while written */
  await hook(demo, 'button', 'retry').click();
  await moved(p, '4 / 4', null);
  const writing = { shown: await pagers.nth(1).locator('.sg-variant-pager__shown').textContent(), said: await status.textContent(), dis: await pagers.nth(1).locator('button').evaluateAll((bs) => bs.map((x) => x.getAttribute('aria-disabled'))) };
  check('Retry shows 4 / 4 without saying it, both buttons unavailable', writing.shown === '4 / 4' && writing.said === '' && writing.dis.every((d) => d === 'true'), JSON.stringify(writing));
  await prev.click({ force: true, timeout: 1000 });   /* Playwright otherwise waits for an aria-disabled button */
  await p.waitForTimeout(80);   // fixed: the window a move that must not come would show in
  { const t = await pagers.nth(1).locator('.sg-variant-pager__shown').textContent(); check('previous asks for nothing while the version is written', t === '4 / 4', t); }
  /* until the version is written (it took about 1.3 s), 5 s at most */
  await pw.until(p, () => document.querySelectorAll('[data-demo="versions"] .sg-variant-pager')[1]?.querySelector('button')?.getAttribute('aria-disabled') === null, null, { max: 5000 });
  check('when written, previous is available again', (await prev.getAttribute('aria-disabled')) === null);
  const w1 = await pagers.nth(1).locator('.sg-variant-pager__position').evaluate((e) => e.getBoundingClientRect().width);
  check('the position keeps its width as it changes', Math.abs(w1 - w0) < 0.5, `${w0} → ${w1}`);
  /* two-digit counts, and wide word spacing: the room is that of "count / count", so 9 / 10 and 10 / 10 take the same */
  const wide = await pagers.nth(1).locator('.sg-variant-pager__position').evaluate((e) => {
    e.querySelector('.sg-variant-pager__room').textContent = '10 / 10';
    const t = e.querySelector('.sg-variant-pager__shown'), out = [];
    for (const ws of ['normal', '0.5em']) { e.style.wordSpacing = ws; for (const x of ['9 / 10', '10 / 10']) { t.textContent = x; out.push(Math.round(e.getBoundingClientRect().width * 10) / 10); } }
    return out;
  });
  check('9 / 10 and 10 / 10 take the same width, also with wide word spacing', wide[0] === wide[1] && wide[2] === wide[3], JSON.stringify(wide));
});

/* ---- the four themes ---- */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
  test(`theme ${q}: the position's contrast`, async ({ newPage }) => {
    const { p } = await open(newPage, `rm=1&lang=ko&${q}`, 1280, PAINT);
    const r = await p.evaluate(() => {
      const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
      const lum = ([r, gg, bb]) => [r, gg, bb].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
      const bgOf = (e) => { const layers = []; for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] === 1) break; } } let base = [255, 255, 255]; for (const l of layers.reverse()) base = base.map((v, i) => v * (1 - l[3]) + l[i] * l[3]); return base; };
      const ratio = (e, bg = bgOf(e)) => { const f = rgb(getComputedStyle(e).color); const mix = f.map((v, i) => (i < 3 ? v * f[3] + bg[i] * (1 - f[3]) : 1)); const [a, z] = [lum(mix), lum(bg)].sort((x, y) => y - x); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
      return [...document.querySelectorAll('[data-demo="versions"] .sg-variant-pager__shown')].map((e) => ratio(e));
    });
    const min = q.includes('hc') ? 7 : 4.5;
    check(`${q}: the position at least ${min}:1 (in the bubble and in the open)`, r.every((x) => x >= min), JSON.stringify(r));
  });
}

/* ---- right to left and 390 px ---- */
test('right to left', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 'rm=1&lang=en');
  await p.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
  await pw.quiet(p);
  const s = await shape(demo);
  check('right to left: previous on the right, chevrons mirrored, numbers in order', s.every((x) => x.order[0] > x.order[1] && x.flip.startsWith('matrix(-1') && /^\d+ \/ \d+$/.test(x.shown)), JSON.stringify(s));
});
test('390 px', async ({ newPage }) => {
  const { demo } = await open(newPage, 'rm=1&lang=ko', 390);
  const s = await shape(demo);
  const inside = await demo.evaluate((d) => [...d.querySelectorAll('.sg-variant-pager')].every((v) => { const r = v.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
  check('390 px: on one line and inside the screen', inside && s.every((x) => Math.max(...x.centres) - Math.min(...x.centres) <= 0.5), JSON.stringify(s.map((x) => x.centres)));
});
