// TextField multiline grows with its text (#7), on the docs Inputs page ("텍스트 필드") and in the Edit place sheet.
// Both ways of sizing: the browser's (field-sizing: content) and the fallback for browsers without it (forced here:
// CSS.supports says no and field-sizing is turned off). In each: an empty field is three lines; each new line adds
// exactly one line height, up to maxRows, past which the text scrolls with the caret in view and keeps its width;
// deleting and the clear button shrink it back in the frame; no frame in between collapses or skips a line; typing
// does not move the page's scroll in any frame; the clear button sits on the first line (also with a 32 px line) and
// its room is kept while empty, so the first character does not narrow the text; at 390 px a long Korean sentence
// wraps to whole lines, the same number in both ways; the sheet's field has no limit and grows in whole lines. Server-rendered markup with six lines is six lines tall before any script (native sizing).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/textarea.spec.mjs; or one case by hand, against a served build:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/textarea -g 'fallback' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did)
// covers: controls, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each way of sizing is a test on a page
// of its own (the Inputs page, then the sheet); the 390 px wrapping is one test that types into both ways and compares
// them; server markup is one test. The checks are the suite's own lines, with the same names. Each test names its
// language, as the suite did, whatever E2E_LANG says. The suite had no fixed waits: it reads frame by frame, or waits
// for what it reads (the caret's scroll, up to 2 s). The page errors of every test are checked together at the end of
// the run (line-reporter.mjs), in place of the suite's own "no page errors" lines.
import { createRequire } from 'node:module';
import { test, check, withQ, pw, hook } from '../fixtures.mjs';

const near = (a, c, tol = 0.75) => Math.abs(a - c) <= tol;

/* the fallback, as a browser without field-sizing would take it */
const noFieldSizing = () => {
  const own = CSS.supports.bind(CSS);
  CSS.supports = (...a) => (String(a[0]).includes('field-sizing') ? false : own(...a));
  document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style'); s.textContent = 'textarea { field-sizing: fixed !important; }'; document.head.append(s);
  });
};


const open = async (newPage, mode, width) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  if (mode === 'fallback') await p.addInitScript(noFieldSizing);
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko&rm=1')}#/inputs`);
  const f = p.locator('.docs__page .demo textarea.sg-field__input:not([aria-hidden])').first();
  await f.waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, f };
};

for (const mode of ['native', 'fallback']) test(`${mode}: an empty field, the clear button, growing, scrolling, clearing, the sheet`, async ({ newPage }) => {
  const tag = `${mode} · `;
  const { p, f } = await open(newPage, mode, 1280);
  const twins = await p.locator('textarea[aria-hidden="true"]').count();
  check(`${tag}a twin only where the browser cannot size the field`, mode === 'fallback' ? twins >= 1 : twins === 0, `twins ${twins}`);
  const lh = await f.evaluate((t) => parseFloat(getComputedStyle(t).lineHeight));
  const H = (n) => n * lh + 20;
  const h = () => f.evaluate((t) => t.getBoundingClientRect().height);
  check(`${tag}empty: three lines`, near(await h(), H(3)), `${await h()} vs ${H(3)} (line ${lh})`);

  /* the clear button: its room is kept while empty, it sits on the first line */
  const w0 = await f.evaluate((t) => t.clientWidth);
  await f.click();
  await p.keyboard.type('가');
  const w1 = await f.evaluate((t) => t.clientWidth);
  check(`${tag}the first character does not narrow the text`, w0 === w1, `${w0} → ${w1}`);
  const centre = await f.evaluate((t) => {
    const c = t.parentElement.querySelector('button.sg-field__clear').getBoundingClientRect(), r = t.getBoundingClientRect();
    return [c.top + c.height / 2, r.top + parseFloat(getComputedStyle(t).paddingTop) + parseFloat(getComputedStyle(t).lineHeight) / 2];
  });
  check(`${tag}the clear button sits on the first line`, near(centre[0], centre[1], 1), centre.map(Math.round).join(' vs '));

  /* a line at a time, up to six, then the text scrolls with the caret in view */
  const seen = [];
  const wBelow = await f.evaluate((t) => t.clientWidth);
  for (let k = 2; k <= 8; k++) { await p.keyboard.press('Enter'); await p.keyboard.type(`${k}줄`); seen.push([k, await h()]); }
  const bad = seen.filter(([k, v]) => !near(v, H(Math.min(6, Math.max(3, k)))));
  check(`${tag}grows a line at a time up to maxRows (6)`, bad.length === 0, seen.map(([k, v]) => `${k}:${Math.round(v)}`).join(' '));
  /* Firefox brings the caret into view on a later frame; under load a read straight after typing came first (FLAKES
     2026-11-29): wait for the scroll, up to 2 s, then judge it */
  await f.evaluate((t) => new Promise((r) => {
    /* frames to look in; a timer ends it even if no frame comes */
    const stop = setTimeout(r, 2000);
    const look = () => { if (t.scrollTop + t.clientHeight >= t.scrollHeight - 5) { clearTimeout(stop); r(); } else requestAnimationFrame(look); };
    look();
  }));
  const sc = await f.evaluate((t) => [t.scrollTop, t.clientHeight, t.scrollHeight]);
  /* the browser brings the caret's own box into view (a little shorter than the line); scroll-padding adds most of the
     padding under it: the last line whole, at least half the 10 px padding below */
  check(`${tag}past maxRows it scrolls to the end, the last line and the padding under it in view`, sc[0] > 0 && sc[0] + sc[1] >= sc[2] - 5, sc.join(' '));
  /* a classic scrollbar (Linux, Windows) takes room it already had: the text keeps its width at the cap */
  const wAt = await f.evaluate((t) => t.clientWidth);
  check(`${tag}the text keeps its width at the cap (scrollbar room kept)`, wBelow === wAt, `${wBelow} → ${wAt}`);

  /* deleting back below the cap, frame by frame: no frame collapses or skips a line */
  await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.press('Backspace');
  check(`${tag}deleting shrinks it back to three lines`, near(await h(), H(3)), `${await h()}`);
  await p.keyboard.type('1'); await p.keyboard.press('Enter'); await p.keyboard.type('2'); await p.keyboard.press('Enter'); await p.keyboard.type('3');
  await f.evaluate((t) => { window.__h = []; const tick = () => { window.__h.push(t.getBoundingClientRect().height); if (window.__h.length < 30) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await p.keyboard.press('Enter'); await p.keyboard.type('4');
  await p.waitForFunction(() => window.__h.length >= 30);
  const frames = await p.evaluate(() => window.__h);
  const odd = frames.filter((v) => !near(v, H(3)) && !near(v, H(4)));
  const back = frames.some((v, i) => i > 0 && v < frames[i - 1] - 0.5);
  check(`${tag}a new line: every frame three or four lines, never back`, odd.length === 0 && !back && near(frames.at(-1), H(4)), [...new Set(frames.map(Math.round))].join(' '));

  /* the owner refuses an edit (here: a new line), so React puts the old value back after the event: the height is
     the old value's, measured after React, not the refused one's. The demo is controlled; its change handler is
     swapped for one that drops the edit */
  const refuse = async (on) => f.evaluate((t, on) => {
    const k = Object.keys(t).find((x) => x.startsWith('__reactProps$'));
    /* the props object is frozen in a development build: replaced whole, and put back after */
    if (on) { window.__own = t[k]; t[k] = { ...t[k], onChange: () => {} }; } else t[k] = window.__own;
  }, on);
  await refuse(true);
  await p.keyboard.press('Enter');
  const refused = await f.evaluate((t) => new Promise((r) => requestAnimationFrame(() => r([t.value.split('\n').length, t.getBoundingClientRect().height]))));
  await refuse(false);
  check(`${tag}a refused new line: the value and the height stay four lines`, refused[0] === 4 && near(refused[1], H(4)), refused.map(Math.round).join(' '));

  /* the clear button empties it and it is three lines in the same frame, focus back in the field */
  await p.locator('.docs__page .demo button.sg-field__clear').first().click();
  const after = await f.evaluate((t) => new Promise((r) => requestAnimationFrame(() => r([t.getBoundingClientRect().height, document.activeElement === t, t.value]))));
  check(`${tag}clear: empty, three lines, focus kept`, near(after[0], H(3)) && after[1] && after[2] === '', after.join(' '));

  /* typing does not move the page: every scrolled ancestor stays where it was. The field at the top of the view (below
     the site's header), hundreds of px down the page: at the centre it is a few px or none, by how the text above wraps */
  await f.evaluate((t) => t.scrollIntoView({ block: 'start' }));
  const scrolls = () => f.evaluate((t) => { const out = [document.scrollingElement.scrollTop]; for (let n = t.parentElement; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight) out.push(n.scrollTop); return out.join(','); });
  const s0 = await scrolls();
  /* every frame, not only before and after: a jump that comes back would pass a before-and-after check */
  await f.evaluate((t) => {
    window.__s = new Set(); window.__run = true;
    const read = () => { const out = [document.scrollingElement.scrollTop]; for (let n = t.parentElement; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight) out.push(n.scrollTop); return out.join(','); };
    const tick = () => { window.__s.add(read()); if (window.__run) requestAnimationFrame(tick); };
    return new Promise((r) => requestAnimationFrame(() => { tick(); r(); }));
  });
  for (let k = 0; k < 3; k++) { await p.keyboard.type(`줄 ${k}`); await p.keyboard.press('Enter'); }
  const seenScroll = await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => { window.__run = false; r([...window.__s]); }))));
  check(`${tag}typing keeps the page's scroll, every frame (from a scrolled page)`, +s0.split(',')[0] > 0 && seenScroll.length === 1 && seenScroll[0] === s0, `${s0} → ${seenScroll.join(' | ')}`);

  /* a class on the control that changes the line height keeps the clear button on the first line */
  await f.evaluate((t) => { t.parentElement.style.lineHeight = '32px'; });
  const c32 = await f.evaluate((t) => {
    const c = t.parentElement.querySelector('button.sg-field__clear').getBoundingClientRect(), r = t.getBoundingClientRect(), cs = getComputedStyle(t);
    return [c.top + c.height / 2, r.top + parseFloat(cs.paddingTop) + parseFloat(cs.lineHeight) / 2, parseFloat(cs.lineHeight)];
  });
  check(`${tag}a 32 px line: the clear button still on the first line`, c32[2] === 32 && near(c32[0], c32[1], 1), c32.map(Math.round).join(' '));
  await f.evaluate((t) => { t.parentElement.style.lineHeight = ''; t.parentElement.style.setProperty('--_area-pad', '16px'); });
  const pad16 = await f.evaluate((t) => {
    const c = t.parentElement.querySelector('button.sg-field__clear').getBoundingClientRect(), r = t.getBoundingClientRect(), cs = getComputedStyle(t);
    return [c.top + c.height / 2, r.top + parseFloat(cs.paddingTop) + parseFloat(cs.lineHeight) / 2, parseFloat(cs.paddingTop), parseFloat(cs.scrollPaddingTop)];
  });
  check(`${tag}16 px above the first line: the text, the clear button and the scroll padding follow`, pad16[2] === 16 && pad16[3] === 16 && near(pad16[0], pad16[1], 1), pad16.map(Math.round).join(' '));
  await f.evaluate((t) => { t.parentElement.style.removeProperty('--_area-pad'); });

  /* a field that is hidden while its value changes takes the value's height once shown */
  const hidden = await f.evaluate(async (t) => {
    const box = t.closest('.sg-field'); box.style.display = 'none';
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    set.call(t, 'a\nb\nc\nd\ne'); t.dispatchEvent(new Event('input', { bubbles: true }));
    /* hidden for a couple of frames, as a closed tab panel would be */
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    box.style.display = '';
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return t.getBoundingClientRect().height;
  });
  check(`${tag}hidden while it changed: five lines once shown`, near(hidden, H(5)), `${hidden}`);

  /* the sheet's field has no limit */
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko&rm=1')}#/overlays`);
  await hook(p.locator('[data-demo="dialogs-sheets"]'), 'button', 'edit-place').click();
  const sf = p.getByRole('dialog').locator('textarea.sg-field__input:not([aria-hidden])');
  await sf.waitFor();
  await sf.click(); await p.keyboard.press('ControlOrMeta+End');
  /* in a scrolled dialog, frame by frame: whole lines only, never shorter than the frame before */
  await sf.evaluate((t) => {
    window.__sh = []; window.__run = true;
    const tick = () => { window.__sh.push(t.getBoundingClientRect().height); if (window.__run) requestAnimationFrame(tick); };
    return new Promise((r) => requestAnimationFrame(() => { tick(); r(); }));
  });
  for (let k = 0; k < 9; k++) { await p.keyboard.press('Enter'); await p.keyboard.type(`${k}`); }
  const shf = await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => { window.__run = false; r(window.__sh); }))));
  const slh = await sf.evaluate((t) => parseFloat(getComputedStyle(t).lineHeight));
  const partial = shf.filter((v) => !near((v - 20) / slh, Math.round((v - 20) / slh), 0.05));
  const shrank = shf.some((v, i) => i > 0 && v < shf[i - 1] - 0.5);
  check(`${tag}the sheet's field, every frame: whole lines, never back`, partial.length === 0 && !shrank, [...new Set(shf.map(Math.round))].join(' '));
  const sh = await sf.evaluate((t) => [t.getBoundingClientRect().height, parseFloat(getComputedStyle(t).lineHeight), t.scrollHeight - t.clientHeight]);
  check(`${tag}no limit by default: ten lines, nothing to scroll inside`, near(sh[0], 10 * sh[1] + 20) && sh[2] <= 1, sh.map(Math.round).join(' '));
});

test('390 px: a long sentence wraps to whole lines, the same in both ways of sizing', async ({ newPage }) => {
  const lines = {};
  for (const mode of ['native', 'fallback']) {
    const tag = `${mode} · `;
    /* 390 px: a long sentence wraps to whole lines */
    const n = await open(newPage, mode, 390);
    /* the caller's own padding inside the field: the fallback's copy wraps where the field does */
    await n.f.evaluate((t) => { t.style.paddingInline = '16px'; });
    await n.f.click();
    await n.p.keyboard.type('주차는 입구 왼쪽 공영주차장을 이용하고, 비가 오면 지하 2층 엘리베이터 앞에 세우세요. 정문은 밤 10시에 닫히니 늦게 오시면 후문 옆 초인종을 눌러 주세요. Park left of the entrance.');
    const nh = await n.f.evaluate((t) => [t.getBoundingClientRect().height, parseFloat(getComputedStyle(t).lineHeight)]);
    const count = (nh[0] - 20) / nh[1];
    lines[mode] = count;
    check(`${tag}390 px: wraps past three lines, to whole lines`, near(count, Math.round(count), 0.05) && count >= 5, `${count.toFixed(2)} lines`);
  }
  check('390 px: the same lines in both ways of sizing', lines.native === lines.fallback, `${lines.native} vs ${lines.fallback}`);
});

/* server markup before any script: the CSS alone sizes it (native sizing; the fallback grows once its script runs) */
test('server markup: six lines tall before any script', async ({ newPage }) => {
  /* server markup, from the built package (as an app would render it); rendered here, so a failure stays in this test */
  const req = createRequire(new URL('../../../packages/react/package.json', import.meta.url));
  const { renderToString } = req('react-dom/server');
  const { createElement } = req('react');
  const { TextField } = await import(new URL('../../../packages/react/dist/index.js', import.meta.url).href);
  const ssr = renderToString(createElement(TextField, { label: 'SSR', multiline: true, maxRows: 8, defaultValue: ['1', '2', '3', '4', '5', '6'].join('\n') }));
  const s = await newPage({ viewport: { width: 800, height: 900 } });
  await s.goto(`${pw.GALLERY}/${withQ('lang=ko&rm=1')}#/inputs`);
  await s.locator('.docs__page .demo').first().waitFor();
  await s.evaluate(() => document.fonts.ready);
  const sz = await s.evaluate((html) => {
    const box = document.createElement('div'); box.style.width = '320px'; box.innerHTML = html;
    document.querySelector('.docs__page').prepend(box);
    const t = box.querySelector('textarea');
    return [t.getBoundingClientRect().height, parseFloat(getComputedStyle(t).lineHeight), box.querySelectorAll('textarea').length];
  }, ssr);
  check('server markup: six lines tall before any script', near(sz[0], 6 * sz[1] + 20) && sz[2] === 1, sz.map(Math.round).join(' '));
});
