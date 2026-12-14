// The Satin catalog's agent components (#408) on the A2UI page ("Satin 카탈로그", the research turn): an agent's wire
// messages, replayed, draw a Plan, a Log, a CitedText and its Sources, in Korean and in English. The plan's rows stay
// the same nodes as their status changes; the request log streams; the citations are chips numbered by the sources'
// order, a literal "[1]" in the basic Text stays text, and every link opens in a new tab at its approved address.
// The browser cases the contract lists: a link with the focus keeps it across a reorder of the sources (the same node,
// renumbered); the app's policy withdrawn while a card is open with the focus on its link, after a source list of the
// wrong shape (the link becomes text, the focus goes to the card, each refusal and the wrong shape reported once);
// the turn's own seven-line log trimmed (lines 4 to 7 kept, their text and numbers as sent, and Copy gives exactly
// them); a trim of the oldest half in one replacement while the reader is scrolled up with the search open (the line
// in view stays, the search stays open, the numbers kept); 10,000 lines taken and the 10,001st refused (reported
// once, the last good frame kept), with the times measured near the cap. The four themes (the contrast of every text in the
// demo), reduced motion and reduced transparency (no backdrop filter in the demo or the open card), and at 320 and
// 390 px no sideways scroll of the page and, by keyboard, every stop in view with a visible focus.
// usage: node tests/e2e/a2ui-agent.mjs   (BROWSER=webkit|firefox optional; E2E_PORT (default 4173))
// covers: data
// components: TaskList, TaskItem, SourceList, Citation, HoverCard, LogView, SegmentedControl   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
async function until(read, test, ms = 5000) {
  const end = Date.now() + ms;
  let v = await read();
  while (!test(v) && Date.now() < end) { await new Promise((r) => setTimeout(r, 50)); v = await read(); }
  return v;
}
const same = (a, b2) => JSON.stringify(a) === JSON.stringify(b2);
const frames = (p, n = 3) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

const W = {
  ko: {
    plan: '계획', steps: ['리스본 기후 자료 검색', '출처 세 곳 읽기', '여름철 월별 비교', '답변 작성'], done: '완료', requests: '요청 로그', sources: '출처', chip: (n, t) => `출처 ${n}: ${t}`,
    titles: ['리스본 월별 기후', '1991~2020년 기후 평년값: 리스본', '2025년 리스본 월별 방문객'], intro: '출처 세 곳을 읽었습니다. 아래에 [1]부터 [3]까지 번호를 붙였습니다.',
    replay: '다시 재생', reorder: '출처 순서 바꾸기', wrong: '형식이 틀린 출처 보내기', links: '앱이 허용하는 링크', allowed: 'https 허용', refused: '모두 거부',
    fill: '로그 10,000줄 보내기', more: '한 줄 추가', trim: '앞쪽 절반 잘라 내기', search: '로그 검색', copy: '로그 복사', reported: '조사 응답: 앱에 보고된 내용',
  },
  en: {
    plan: 'Plan', steps: ['Search for Lisbon\'s climate', 'Read three sources', 'Compare the summer months', 'Write the answer'], done: 'Done', requests: 'Request log', sources: 'Sources', chip: (n, t) => `Source ${n}: ${t}`,
    titles: ['Lisbon climate by month', 'Climate normals 1991–2020: Lisbon', 'Visitors to Lisbon by month, 2025'], intro: 'I read three sources, numbered [1] to [3] below.',
    replay: 'Replay', reorder: 'Reorder the sources', wrong: 'Send sources of the wrong shape', links: 'Links the app allows', allowed: 'https allowed', refused: 'All refused',
    fill: 'Send 10,000 log lines', more: 'Add a line', trim: 'Trim the first half', search: 'Search log', copy: 'Copy log', reported: 'Research turn: Reported to the app',
  },
};
/* the turn's request log, as the agent sends it (apps/docs/src/a2ui/agent.tsx) */
const REQUESTS = [
  'GET https://example.com/search?q=lisbon+climate+by+month 200 (184 ms)',
  'GET https://example.com/lisbon/climate 200 (412 ms)',
  'GET https://example.org/normals/lisbon 200 (388 ms)',
  'GET https://example.net/tourism/2025/lisbon 200 (1.2 s)',
  'parse normals: 12 months, 1991–2020',
  'parse visitors: 12 months, 2025',
  'compare: Jul 27.9 °C, Aug 28.3 °C, Sep 26.5 °C',
];
const URLS = ['https://example.com/lisbon/climate', 'https://example.org/normals/lisbon', 'https://example.net/tourism/2025/lisbon'];

async function open({ lang = 'ko', width = 1280, query = '' } = {}) {
  const ctx = await b.newContext({ viewport: { width, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${pw.GALLERY}/?lang=${lang}${query ? `&${query}` : ''}#/a2ui`);
  const demo = p.locator('[data-demo="a2ui-agent"]');
  await demo.waitFor();
  await p.evaluate(() => document.fonts.ready);
  await demo.scrollIntoViewIfNeeded();
  return { p, ctx, demo, errs, w: W[lang] };
}
const reports = async (p) => { const t = (await p.locator('[data-a2ui-agent-reports]').textContent()) ?? ''; return t === '—' ? [] : t.split('\n'); };
/* a press that leaves the focus where it is: the agent (or the app) acting while the reader is elsewhere */
const pressAside = (demo, name) => demo.getByRole('button', { name, exact: true }).evaluate((el) => el.click());
const chooseAside = (demo, group, name) => demo.getByRole('radiogroup', { name: group }).getByRole('radio', { name }).evaluate((el) => el.click());
/* a list's accessible name, from what labels it. Lists are found by their class, not by role and name: in Firefox,
   the plan's list found by role and name, then the sources' list the same way and its links evaluated, crashed the
   page every time (locator.evaluateAll: Page crashed); found by class, the same reads do not, and the page alone
   never did */
const nameOf = (loc) => loc.evaluate((el) => el.getAttribute('aria-label') ?? (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim());
const stepsOf = (demo) => demo.evaluate((d) => [...d.querySelectorAll('.sg-tasklist__item')].filter((li) => li.dataset.phase !== 'leave').map((li) => [li.querySelector('.sg-tasklist__name').textContent, li.dataset.status, li.dataset.e2e ?? '']));
/* the time from a press to the first frame after `done(demo)` holds, measured in the page; given up after `ms`, with
   the press named and the last state seen (the log's lines drawn, the reports) */
const timed = (demo, name, done, ms = 10000) => demo.getByRole('button', { name, exact: true }).evaluate((btn, [done, name, ms]) => new Promise((resolve, reject) => {
  const test = new Function('d', `return (${done})(d)`), d = btn.closest('[data-demo]');
  const seen = () => {
    const rows = [...d.querySelectorAll('.sg-logview__line')].map((r) => r.dataset.line), sc = d.querySelector('.sg-logview__scroll');
    return JSON.stringify({ lines: `${rows[0]}…${rows.at(-1)} (${rows.length})`, top: sc && Math.round(sc.scrollTop), reports: d.querySelector('[data-a2ui-agent-reports]')?.textContent.slice(-200) });
  };
  const t0 = performance.now();
  btn.click();
  const look = () => {
    if (test(d)) requestAnimationFrame(() => resolve(Math.round(performance.now() - t0)));
    else if (performance.now() - t0 > ms) reject(new Error(`"${name}": not done in ${ms} ms; last seen ${seen()}`));
    else requestAnimationFrame(look);
  };
  look();
}), [done.toString(), name, ms]);
const logState = (sc) => sc.evaluate((el) => {
  const v = el.getBoundingClientRect();
  const rows = [...el.querySelectorAll('.sg-logview__line')];
  const firstIn = rows.find((r) => r.getBoundingClientRect().bottom > v.top + 0.5);
  return {
    top: Math.round(el.scrollTop), dist: Math.round(el.scrollHeight - el.clientHeight - el.scrollTop), rows: rows.length, first: rows[0]?.dataset.line, last: rows.at(-1)?.dataset.line,
    line: firstIn?.dataset.line, off: firstIn ? Math.round((firstIn.getBoundingClientRect().top - v.top) * 10) / 10 : null,
  };
});

/* ---------------------------------------------------------------- the turn, replayed, in both languages */
for (const lang of ['ko', 'en']) {
  const { p, ctx, demo, errs, w } = await open({ lang });
  /* the page opens on the finished turn: read as soon as the four rows are there (a turn played on load would show its
     first step running then, and no sources) */
  const opened = await until(() => stepsOf(demo), (v) => v.length === 4, 5000);
  ok(`${lang}: the page opens on the turn as it ended (four steps done, the sources listed), streamed only on a press`,
    opened.length === 4 && opened.every((s) => s[1] === 'done') && (await demo.locator('.sg-sources__row').count()) === 3, JSON.stringify(opened));
  await demo.getByRole('button', { name: w.replay, exact: true }).click();
  await p.locator('[data-a2ui-agent="replaying"]').waitFor({ timeout: 5000 });
  /* while it streams, each step's row is marked as it first appears: a status change keeps that node */
  const marked = await until(() => demo.evaluate((d) => { const li = [...d.querySelectorAll('.sg-tasklist__item')]; li.forEach((x, i) => { x.dataset.e2e ??= `n${i}`; }); return li.map((x) => x.dataset.status); }), (v) => v.length === 4, 5000);
  await p.locator('[data-a2ui-agent="done"]').waitFor({ timeout: 10000 });
  const steps = await stepsOf(demo);
  ok(`${lang}: the plan, named by its heading, streams its four steps to done; each row the same node from its first status (${marked.join(' ')})`,
    (await nameOf(demo.locator('ol.sg-tasklist'))) === w.plan && same(steps.map((s) => s[0]), w.steps) && steps.every((s, i) => s[1] === 'done' && s[2] === `n${i}`) && marked[0] === 'running', JSON.stringify(steps));
  const log = demo.getByRole('region', { name: w.requests });
  const lines = await log.evaluate((el) => [...el.querySelectorAll('.sg-logview__line')].map((r) => r.dataset.line));
  ok(`${lang}: the request log, a region named by its label, holds the seven lines streamed`, same(lines, ['1', '2', '3', '4', '5', '6', '7']), JSON.stringify(lines));
  const chips = await demo.locator('.sg-citation').evaluateAll((cs) => cs.map((c) => [c.textContent, c.getAttribute('aria-label')]));
  ok(`${lang}: three citations, chips named by number and title, numbered by the sources' order`, same(chips, [['1', w.chip(1, w.titles[0])], ['2', w.chip(2, w.titles[1])], ['3', w.chip(3, w.titles[2])]]), JSON.stringify(chips));
  const list = demo.locator('.sg-sources__list');
  const listName = await nameOf(list);
  const links = await list.locator('a').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')]));
  ok(`${lang}: the sources, named by the session's heading; each link at its approved address, opening in a new tab without an opener or a referrer`,
    listName === w.sources && links.length === 3 && links.every((l, i) => l[0] === URLS[i] && l[1] === '_blank' && /noopener/.test(l[2]) && /noreferrer/.test(l[2])), JSON.stringify({ listName, links }));
  const intro = await demo.getByText(w.intro).evaluate((el) => ({ inner: el.querySelectorAll('button, a').length, text: el.textContent }));
  ok(`${lang}: a literal "[1]" in the basic Text stays text`, intro.inner === 0 && intro.text === w.intro, JSON.stringify(intro));
  ok(`${lang}: nothing reported from the turn`, (await reports(p)).length === 0, JSON.stringify(await reports(p)));

  /* the focus across a reorder: on the second source's link in the list, the agent reorders */
  const second = list.locator('a').nth(1);
  await second.focus();
  await second.evaluate((a) => { a.dataset.e2eLink = 'kept'; });
  await pressAside(demo, w.reorder);
  const after = await until(() => p.evaluate(() => { const a = document.activeElement; return { kept: a?.dataset.e2eLink ?? null, n: a?.closest('li')?.querySelector('.sg-sources__number')?.textContent }; }), (v) => v.n === '1');
  const renumbered = await demo.locator('.sg-citation').evaluateAll((cs) => cs.map((c) => c.textContent));
  ok(`${lang}: a reorder of the sources keeps the focused link node, now number 1; the citations renumbered (${renumbered.join(' ')})`, after.kept === 'kept' && after.n === '1' && same(renumbered, ['3', '1', '2']), JSON.stringify(after));

  /* a link withdrawn while its card holds the focus on it, after a list of the wrong shape */
  const chip = demo.locator('.sg-citation').first();
  await chip.click();
  const card = p.locator('.sg-hovercard[role="dialog"]:not([inert])');
  await card.waitFor();
  const onLink = await until(() => p.evaluate(() => document.activeElement?.closest('.sg-hovercard') && document.activeElement.tagName), (v) => v === 'A', 2000);
  await pressAside(demo, w.wrong);
  await until(() => reports(p), (v) => v.length >= 2, 2000);
  const linkedBefore = await card.locator('a').count();
  await chooseAside(demo, w.links, w.refused);
  const withdrawn = await until(() => p.evaluate(() => {
    const c = document.querySelector('.sg-hovercard[role="dialog"]:not([inert])');
    return { open: !!c, links: c?.querySelectorAll('a').length ?? -1, focus: document.activeElement === c ? 'card' : document.activeElement?.tagName, title: c?.querySelector('.sg-source__title')?.textContent };
  }), (v) => v.links === 0 && v.focus === 'card', 3000);
  ok(`${lang}: the policy withdrawn with the card open and the focus on its link (the latest list of the wrong shape): the link becomes text, the card stays, the focus goes to it`,
    onLink === 'A' && linkedBefore === 1 && withdrawn.open && withdrawn.links === 0 && withdrawn.focus === 'card' && withdrawn.title === w.titles[0], JSON.stringify({ onLink, linkedBefore, withdrawn }));
  const listLinks = await list.locator('a').count();
  const said = await reports(p);
  const count = (re) => said.filter((l) => re.test(l)).length;
  ok(`${lang}: the list's links are text too; the wrong shape reported once by each of the two components, each source's refusal once`,
    listLinks === 0 && count(/^invalid-data · .*two sources have the id "atlas"/) === 2 && count(/^refused-url · The URL of source '(atlas|normals|visits)' was refused: the app's URL policy refused it/) === 3 && said.length === 5, JSON.stringify(said));
  /* approved again: the links come back */
  await chooseAside(demo, w.links, w.allowed);
  const back = await until(() => list.locator('a').count(), (n) => n === 3);
  ok(`${lang}: approved again, the links come back`, back === 3, String(back));
  await p.keyboard.press('Escape');

  ok(`${lang}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- the log at the cap, and an atomic trim */
{
  const { p, ctx, demo, errs, w } = await open({ lang: 'ko' });
  await p.locator('[data-a2ui-agent="done"]').waitFor({ timeout: 10000 });
  const log = demo.locator('.sg-logview');
  const sc = demo.getByRole('region', { name: w.requests });
  /* the turn's seven lines trimmed: the agent's own lines 4 to 7 stay, under their numbers, and Copy gives exactly them */
  await timed(demo, w.trim, (d) => d.querySelector('.sg-logview__line')?.dataset.line === '4');
  const turnKept = await sc.evaluate((el) => [...el.querySelectorAll('.sg-logview__line')].map((r) => `${r.dataset.line}:${r.querySelector('.sg-logview__text').textContent}`));
  ok('the turn\'s log trimmed: lines 4 to 7 kept, their text and their numbers as sent', same(turnKept, REQUESTS.slice(3).map((l, i) => `${i + 4}:${l}`)), JSON.stringify(turnKept));
  await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: (t) => { window.__copied = t; return Promise.resolve(); } } }); });
  await log.getByRole('button', { name: w.copy }).click();
  const copied = await until(() => p.evaluate(() => window.__copied ?? null), (v) => v !== null, 3000);
  ok('Copy gives the whole frame kept, as sent', copied === REQUESTS.slice(3).join('\n'), JSON.stringify(copied));
  /* 10,000 lines in one frame: the time from the press to the next frame after the last line is drawn */
  const fillMs = await timed(demo, w.fill, (d) => d.querySelector('.sg-logview__line[data-line="10000"]'));
  const full = await logState(sc);
  ok(`10,000 lines taken in one frame, following at the end, drawn in ${fillMs} ms with ${full.rows} rows mounted`, full.last === '10000' && full.dist <= 1 && full.rows < 200 && (await reports(p)).length === 0, JSON.stringify({ full, reports: await reports(p) }));
  /* the 10,001st line: refused, reported once, the last good frame kept */
  const moreMs = await timed(demo, w.more, (d) => d.querySelector('[data-a2ui-agent-reports]')?.textContent.startsWith('invalid-data'));
  const said = await reports(p);
  await frames(p, 4);
  const kept = await logState(sc);
  ok('the 10,001st line is refused: reported once, the log keeps its 10,000 lines', said.length === 1 && /^invalid-data · .*its log holds 10,001 lines, more than the 10,000 a Log takes/.test(said[0]) && kept.last === '10000', JSON.stringify({ said, kept }));

  /* scrolled up by the wheel, the search open with a query: then the agent trims the oldest half in one frame */
  const r = await sc.boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -4000); await frames(p, 2); }
  await sc.evaluate((el) => { el.dispatchEvent(new WheelEvent('wheel', { deltaY: -1 })); el.scrollTop = Math.round((el.scrollHeight - el.clientHeight) * 0.8); });
  await frames(p, 4);
  const up = await logState(sc);
  const ts = Date.now();
  await log.getByRole('button', { name: w.search }).click();
  const field = log.getByRole('searchbox').or(log.getByRole('textbox')).first();
  await field.fill('404');
  const count = await until(() => log.locator('.sg-logview__count').textContent(), (t) => /\d+ \/ \d+/.test(t ?? ''), 5000);
  const searchMs = Date.now() - ts;
  /* the search moves the view to its first match: read the line in view again before the trim */
  await frames(p, 4);
  const before = await logState(sc);
  /* done when the scroller's position has dropped by the lines trimmed (the same line stays in view) */
  await sc.evaluate((el) => { el.closest('[data-demo]').dataset.e2eTop = String(el.scrollTop); });
  const trimMs = await timed(demo, w.trim, (d) => d.querySelector('.sg-logview__scroll').scrollTop < Number(d.dataset.e2eTop) - 1000);
  await frames(p, 4);
  const after = await logState(sc);
  const searchOpen = await log.locator('.sg-logview__search').count();
  const focus = await p.evaluate(() => document.activeElement?.closest('.sg-logview__search') ? 'search' : document.activeElement?.tagName);
  const count2 = await log.locator('.sg-logview__count').textContent();
  ok(`a trim of the oldest half while scrolled up with the search open: the line in view stays (${before.line} at ${before.off} px → ${after.line} at ${after.off} px), the search stays open with the focus`,
    up.dist > 1000 && Number(before.line) > 5000 && after.line === before.line && Math.abs(after.off - before.off) <= 1 && after.top < before.top - 1000 && searchOpen === 1 && focus === 'search' && after.dist > 0,
    JSON.stringify({ up, before, after, searchOpen, focus, count, count2 }));
  ok('the matches are counted again over the lines kept', /\d+ \/ \d+/.test(count2 ?? '') && Number(count2.split('/')[1]) < Number(count.split('/')[1]), `${count} → ${count2}`);
  /* the reader goes to the top: the first line kept is 5,001 (the agent held 10,001 lines, the last one refused, and
     dropped the older 5,000) */
  await sc.evaluate((el) => { el.dispatchEvent(new WheelEvent('wheel', { deltaY: -1 })); el.scrollTop = 0; });
  const top = await until(() => logState(sc), (s) => s.first === '5001', 2000);
  ok('at the top, the first line kept is numbered 5,001', top.first === '5001', JSON.stringify(top));
  ok('the trim reported nothing new', (await reports(p)).length === 1, JSON.stringify(await reports(p)));
  console.log(`MEASURE 10,000 lines drawn in ${fillMs} ms; the 10,001st refused in ${moreMs} ms; "404" searched over them in ${searchMs} ms (${count}); the trim to the newer 5,001 lines (the refused 10,001st is the agent's) drawn in ${trimMs} ms`);
  ok('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- the themes, reduced motion, reduced transparency */
const contrasts = (demo) => demo.evaluate((d) => {
  const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = '#000'; cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const [r, g, b2, a] = cv.getImageData(0, 0, 1, 1).data; return [r, g, b2, a / 255]; };
  const over = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3])).concat(1);
  const behind = (el) => { const chain = []; for (let e = el; e; e = e.parentElement) chain.push(rgba(getComputedStyle(e).backgroundColor)); return chain.reverse().reduce((acc, c) => over(c, acc), [255, 255, 255, 1]); };
  const lum = (c) => { const [r, g, b2] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b2; };
  const ratio = (el) => { const bg = behind(el), fg = over(rgba(getComputedStyle(el).color), bg); const [x, y] = [lum(fg), lum(bg)].sort((a, b2) => b2 - a); return (x + 0.05) / (y + 0.05); };
  const walk = document.createTreeWalker(d, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() && !n.parentElement.closest('.sg-visually-hidden, [aria-hidden="true"]') && getComputedStyle(n.parentElement).visibility === 'visible' && n.parentElement.getBoundingClientRect().width > 1 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
  const out = [];
  for (let n = walk.nextNode(); n; n = walk.nextNode()) out.push({ text: n.textContent.trim().replace(/\s+/g, ' ').slice(0, 24), ratio: Math.round(ratio(n.parentElement) * 100) / 100 });
  return out;
});
for (const [name, query] of [['light', 'mode=light'], ['dark', 'mode=dark'], ['light + hc', 'mode=light&hc=1'], ['dark + hc', 'mode=dark&hc=1'], ['rm=1', 'rm=1'], ['rt=1', 'rt=1']]) {
  const { p, ctx, demo, errs, w } = await open({ query });
  await p.locator('[data-a2ui-agent="done"]').waitFor({ timeout: 10000 });
  await frames(p, 6);
  const c = await contrasts(demo);
  const least = c.reduce((m, x) => (x.ratio < m.ratio ? x : m), { ratio: Infinity });
  const want = /hc/.test(name) ? 7 : 4.5;
  ok(`${name}: every text in the demo (${c.length}) at least ${want}:1 over what is behind it`, c.length > 40 && least.ratio >= want, `least ${least.ratio} (“${least.text}”) · below: ${JSON.stringify(c.filter((x) => x.ratio < want).slice(0, 6))}`);
  if (name === 'rt=1') {
    await demo.locator('.sg-citation').first().click();
    await p.locator('.sg-hovercard[role="dialog"]:not([inert])').waitFor();
    await frames(p, 6);
    const blurred = await p.evaluate(() => [...document.querySelectorAll('[data-demo="a2ui-agent"] *, .sg-hovercard, .sg-hovercard *')].filter((e) => { const s = getComputedStyle(e); return (s.backdropFilter && s.backdropFilter !== 'none') || (s.webkitBackdropFilter && s.webkitBackdropFilter !== 'none'); }).length);
    ok(`${name}: no backdrop filter in the demo or the open card`, blurred === 0, String(blurred));
  }
  if (name === 'rm=1') {
    /* reduced motion: a step that ends lands at once; a replay's rows open without a fold that runs on */
    await demo.getByRole('button', { name: w.replay, exact: true }).click();
    await p.locator('[data-a2ui-agent="replaying"]').waitFor({ timeout: 5000 });
    await p.locator('[data-a2ui-agent="done"]').waitFor({ timeout: 10000 });
    const t = await p.evaluate(() => [...document.querySelectorAll('[data-demo="a2ui-agent"] *')].flatMap((e) => e.getAnimations?.() ?? []).filter((a) => a.playState === 'running').map((a) => Number(a.effect?.getTiming().duration) || 0));
    ok(`${name}: no animation still running once the turn has landed`, t.every((ms) => ms <= 300), JSON.stringify(t));
  }
  ok(`${name}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- 320 and 390 px, the keyboard */
for (const [lang, width] of [['ko', 390], ['en', 390], ['ko', 320]]) {
  const { p, ctx, demo, errs, w } = await open({ lang, width });
  await p.locator('[data-a2ui-agent="done"]').waitFor({ timeout: 10000 });
  const pageScroll = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(`${lang} ${width}: the page does not scroll sideways`, (await pageScroll()) === 0, `${await pageScroll()} px`);
  /* the Tab walk through the demo, from the button before it. The walk starts with that button in the middle of the
     view: open() scrolls to the demo before its turn has landed, and focus() brings a button above the view to the
     view's top edge, under the docs header, and leaves one under the header where it is; where open() leaves the
     button is not what this measures (on a WebKit runner it was under the header in about 1 run in 4) */
  const replay = demo.getByRole('button', { name: w.replay, exact: true });
  await replay.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await frames(p, 2);
  await replay.focus();
  const header = await p.evaluate(() => Math.max(0, ...[...document.querySelectorAll('header, .site-head')].filter((h) => /sticky|fixed/.test(getComputedStyle(h).position)).map((h) => h.getBoundingClientRect().bottom)));
  const stops = [];
  for (let i = 0; i < 40; i++) {
    const s = await p.evaluate(([header]) => {
      const a = document.activeElement;
      /* a citation's card is portalled: its link is a stop of the demo's too */
      if (!a || !(a.closest('[data-demo="a2ui-agent"]') || a.closest('.sg-hovercard'))) return { out: true };
      const r = a.getBoundingClientRect();
      let inside = true;
      for (let e = a.parentElement; e && e !== document.body; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (/hidden|clip|auto|scroll/.test(cs.overflowX + cs.overflowY)) { const q = e.getBoundingClientRect(); if (r.left < q.left - 1 || r.right > q.right + 1 || r.top < q.top - 1 || r.bottom > q.bottom + 1) { inside = false; break; } }
      }
      const name = a.getAttribute('aria-label') || a.textContent.trim().slice(0, 30);
      return { name, fv: a.matches(':focus-visible'), below: r.top >= header - 0.5, across: r.left >= -0.5 && r.right <= innerWidth + 0.5, inside };
    }, [header]);
    if (s.out) break;
    stops.push(s);
    await p.keyboard.press(TAB);
    await frames(p, 2);
  }
  const names = stops.map((s) => s.name);
  ok(`${lang} ${width}: Tab reaches the controls, the log, each citation then its card's link, the three links of the list and the reports (${stops.length} stops)`,
    names.includes(w.reorder) && names.filter((n) => /^(출처|Source) \d:/.test(n)).length === 3 && stops.length === 21, names.join(' → '));
  ok(`${lang} ${width}: every stop shows its focus, below the docs header, across the width, inside the boxes that clip it`, stops.every((s) => s.fv && s.below && s.across && s.inside),
    JSON.stringify(stops.filter((s) => !(s.fv && s.below && s.across && s.inside))));
  ok(`${lang} ${width}: after the walk the page still does not scroll sideways`, (await pageScroll()) === 0, `${await pageScroll()} px`);
  ok(`${lang} ${width}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await b.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
