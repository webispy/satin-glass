// VariantPager (#24) on the docs "Conversation" page ("버전"): previous, the position and next, centred on one line in
// a message's actions, at the start of an answer's and the end of a user message's; the buttons are named "이전 버전" and
// "다음 버전", the position is said between them ("3개 중 2번째 버전") and its visible "2 / 3" is hidden from screen
// readers. A press moves the version, keeps the focus on the button, and says the new position once; at an end the
// button stays focusable, says it is unavailable and asks for nothing; Retry adds a version, which is shown without
// being said, and both buttons are unavailable while it is written. The position keeps its width as it changes. The
// four themes (the position against what is behind it), right to left (the chevrons mirror, the numbers stay in
// order) and 390 px.
// usage: node tests/e2e/versions.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: data, css
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

const open = async (q = 'rm=1&lang=ko', width = 1280) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${pw.GALLERY}/?${q}#/conversation`);
  const demo = p.locator('[data-demo="versions"]');
  await demo.locator('.sg-variant-pager').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await demo.scrollIntoViewIfNeeded();
  return { p, ctx, errs, demo };
};
const shape = (demo) => demo.evaluate((d) => [...d.querySelectorAll('.sg-variant-pager')].map((v) => {
  const c = (e) => { const r = e.getBoundingClientRect(); return Math.round((r.top + r.height / 2) * 10) / 10; };
  const bs = [...v.querySelectorAll('button')], pos = v.querySelector('.sg-variant-pager__position'), actions = v.closest('.sg-message__actions');
  return { centres: [c(bs[0]), c(pos), c(bs[1])], first: actions.firstElementChild === v, last: actions.lastElementChild === v,
    order: bs.map((x) => x.getBoundingClientRect().left), flip: getComputedStyle(bs[0].querySelector('svg')).transform, shown: pos.querySelector('.sg-variant-pager__shown').textContent, w: pos.getBoundingClientRect().width };
}));

/* ---- names, layout, keyboard and what is said ---- */
{
  const { p, ctx, errs, demo } = await open();
  const pagers = demo.locator('.sg-variant-pager');
  const names = await pagers.nth(1).locator('button').evaluateAll((bs) => bs.map((x) => x.getAttribute('aria-label')));
  ok('the buttons are named 이전 버전 and 다음 버전', JSON.stringify(names) === '["이전 버전","다음 버전"]', JSON.stringify(names));
  const pos = await pagers.nth(1).locator('.sg-variant-pager__position').evaluate((e) => ({ hidden: [...e.querySelectorAll('.sg-variant-pager__room, .sg-variant-pager__shown')].every((x) => x.getAttribute('aria-hidden') === 'true'), said: e.lastElementChild.textContent }));
  ok('the position is said between the buttons; the visible one is hidden', pos.hidden && pos.said === '3개 중 2번째 버전', JSON.stringify(pos));
  const s = await shape(demo);
  ok('buttons and position share one centre line', s.every((x) => Math.max(...x.centres) - Math.min(...x.centres) <= 0.5), JSON.stringify(s.map((x) => x.centres)));
  ok('last in the user message\'s actions, first in the answer\'s', s[0].last && s[1].first);
  /* the outer glyph on the text's edge: the user message's last under its bubble text's end, the answer's first at its start */
  const edges = await demo.evaluate((d) => ['.sg-message--user', '.sg-message--assistant'].map((sel) => {
    const m = d.querySelector(sel), r = document.createRange();
    r.selectNodeContents(m.querySelector('.sg-message__text'));
    const rs = [...r.getClientRects()], icons = [...m.querySelectorAll('.sg-message__actions svg')];
    return sel.includes('user') ? [icons.at(-1).getBoundingClientRect().right, Math.max(...rs.map((x) => x.right))] : [icons[0].getBoundingClientRect().left, Math.min(...rs.map((x) => x.left))];
  }));
  ok('the outer chevron on the edge of the text (user: end, answer: start)', edges.every(([g, t]) => Math.abs(g - t) <= 1), JSON.stringify(edges));
  const status = pagers.nth(1).locator('[role="status"]');
  ok('nothing said on load', (await status.textContent()) === '');
  const next = pagers.nth(1).getByRole('button', { name: '다음 버전' }), prev = pagers.nth(1).getByRole('button', { name: '이전 버전' });
  const w0 = s[1].w;
  await next.focus();
  await p.keyboard.press('Enter');
  await p.waitForTimeout(80);
  const after = { shown: await pagers.nth(1).locator('.sg-variant-pager__shown').textContent(), said: await status.textContent(), focus: await p.evaluate(() => document.activeElement?.getAttribute('aria-label')), end: await next.getAttribute('aria-disabled') };
  ok('Enter moves to 3 / 3, says it once, keeps the focus on the button', after.shown === '3 / 3' && after.said === '3개 중 3번째 버전' && after.focus === '다음 버전', JSON.stringify(after));
  ok('at the last version next stays focusable and is unavailable', after.end === 'true' && await next.evaluate((e) => !e.disabled));
  const text = await demo.locator('.sg-message').nth(1).locator('.sg-message__text').first().textContent();
  await p.keyboard.press('Enter'); await p.keyboard.press('Space');
  await p.waitForTimeout(80);
  ok('a press at the end asks for nothing', (await pagers.nth(1).locator('.sg-variant-pager__shown').textContent()) === '3 / 3' && (await demo.locator('.sg-message').nth(1).locator('.sg-message__text').first().textContent()) === text);
  await prev.click();
  await p.waitForTimeout(80);
  ok('a click on previous moves back and says it', (await status.textContent()) === '3개 중 2번째 버전');
  /* Retry: a version the app adds, shown and not said; both unavailable while written */
  await demo.getByRole('button', { name: '다시 시도' }).click();
  await p.waitForTimeout(100);
  const writing = { shown: await pagers.nth(1).locator('.sg-variant-pager__shown').textContent(), said: await status.textContent(), dis: await pagers.nth(1).locator('button').evaluateAll((bs) => bs.map((x) => x.getAttribute('aria-disabled'))) };
  ok('Retry shows 4 / 4 without saying it, both buttons unavailable', writing.shown === '4 / 4' && writing.said === '' && writing.dis.every((d) => d === 'true'), JSON.stringify(writing));
  await prev.click({ force: true, timeout: 1000 });   /* Playwright otherwise waits for an aria-disabled button */
  await p.waitForTimeout(80);
  { const t = await pagers.nth(1).locator('.sg-variant-pager__shown').textContent(); ok('previous asks for nothing while the version is written', t === '4 / 4', t); }
  await p.waitForTimeout(1300);
  ok('when written, previous is available again', (await prev.getAttribute('aria-disabled')) === null);
  const w1 = await pagers.nth(1).locator('.sg-variant-pager__position').evaluate((e) => e.getBoundingClientRect().width);
  ok('the position keeps its width as it changes', Math.abs(w1 - w0) < 0.5, `${w0} → ${w1}`);
  /* two-digit counts, and wide word spacing: the room is that of "count / count", so 9 / 10 and 10 / 10 take the same */
  const wide = await pagers.nth(1).locator('.sg-variant-pager__position').evaluate((e) => {
    e.querySelector('.sg-variant-pager__room').textContent = '10 / 10';
    const t = e.querySelector('.sg-variant-pager__shown'), out = [];
    for (const ws of ['normal', '0.5em']) { e.style.wordSpacing = ws; for (const x of ['9 / 10', '10 / 10']) { t.textContent = x; out.push(Math.round(e.getBoundingClientRect().width * 10) / 10); } }
    return out;
  });
  ok('9 / 10 and 10 / 10 take the same width, also with wide word spacing', wide[0] === wide[1] && wide[2] === wide[3], JSON.stringify(wide));
  ok('no page errors', errs.length === 0, errs.join('; '));
  await ctx.close();
}

/* ---- the four themes ---- */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
  const { ctx, p } = await open(`rm=1&lang=ko&${q}`);
  const r = await p.evaluate(() => {
    const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
    const lum = ([r, gg, bb]) => [r, gg, bb].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgOf = (e) => { const layers = []; for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] === 1) break; } } let base = [255, 255, 255]; for (const l of layers.reverse()) base = base.map((v, i) => v * (1 - l[3]) + l[i] * l[3]); return base; };
    const ratio = (e, bg = bgOf(e)) => { const f = rgb(getComputedStyle(e).color); const mix = f.map((v, i) => (i < 3 ? v * f[3] + bg[i] * (1 - f[3]) : 1)); const [a, z] = [lum(mix), lum(bg)].sort((x, y) => y - x); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
    return [...document.querySelectorAll('[data-demo="versions"] .sg-variant-pager__shown')].map((e) => ratio(e));
  });
  const min = q.includes('hc') ? 7 : 4.5;
  ok(`${q}: the position at least ${min}:1 (in the bubble and in the open)`, r.every((x) => x >= min), JSON.stringify(r));
  await ctx.close();
}

/* ---- right to left and 390 px ---- */
{
  const { ctx, p, demo } = await open('rm=1&lang=en');
  await p.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
  await p.waitForTimeout(100);
  const s = await shape(demo);
  ok('right to left: previous on the right, chevrons mirrored, numbers in order', s.every((x) => x.order[0] > x.order[1] && x.flip.startsWith('matrix(-1') && /^\d+ \/ \d+$/.test(x.shown)), JSON.stringify(s));
  await ctx.close();
}
{
  const { ctx, demo } = await open('rm=1&lang=ko', 390);
  const s = await shape(demo);
  const inside = await demo.evaluate((d) => [...d.querySelectorAll('.sg-variant-pager')].every((v) => { const r = v.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
  ok('390 px: on one line and inside the screen', inside && s.every((x) => Math.max(...x.centres) - Math.min(...x.centres) <= 0.5), JSON.stringify(s.map((x) => x.centres)));
  await ctx.close();
}

await b.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
