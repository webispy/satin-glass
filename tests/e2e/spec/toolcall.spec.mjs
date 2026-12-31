// ToolCall (#19) on the docs "Conversation" page ("도구 호출"): rows are 36 px with no separators; a row with details
// is a button whose name is what it shows (name, ×n, summary) and whose description is its state, calls and time; a
// row without details is no tab stop and says its state after its name; the time is outside the button and ends at
// the same x on every top-level row (with or without a chevron), in both directions and without subgrid; Enter and
// Space open and close a row, the closed panel is inert and has no height (Tab skips its buttons); the running call's
// clock ticks and, once it is done, the time taken replaces it and the details the reader opened stay open; at 390 px
// nothing runs out of the card and a long summary ends in an ellipsis; the four themes (contrast of the name, summary
// and time) and forced colours. Calls from a record (#376, #377): a title before the name, an icon, stopped and
// unknown, and the order in which the parts give way as the row narrows: the summary to a second line (#858), or away
// with wrap={false}. A narrow panel (#414, #415, #417): the three values of wrap,
// a badge after the counts and a failure count, read in the description.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/toolcall.spec.mjs; or by hand against a served docs build,
// one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/toolcall -g 'narrow panel, rtl'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   tests that read painted colours (the themes, forced colours) leave Q's theme and transparency out)
// covers: data, controls, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each direction, layout fallback and theme it went through, and the forced colours block,
// Chromium only, a test that skips in the other engines); the checks are the suite's own lines, with the same names.
// Each test names its language, as the suite did, whatever E2E_LANG says. The page errors of every test are checked
// together at the end of the run (line-reporter.mjs), in place of the suite's own "no page errors" lines. Fixed waits
// replaced by the condition they covered: 400 ms after a record's row is opened (with motion) and 100 ms after the
// narrow panel's switch, until the demo is still (pw.quiet). Kept, with its reason: the five reads of the running
// clock 450 ms apart, the times it is read at.
import { test, check, skip, withQ, engine, pw, hook } from '../fixtures.mjs';

/* a test that reads painted colours: Q's theme and transparency left out */
const PAINT = ['mode', 'hc', 'rt'];

const open = async (newPage, q = 'rm=1&lang=ko', width = 1280, ctxOpts = {}, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...ctxOpts });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/conversation`);
  await p.locator('[data-demo="tool-call"] .sg-toolcall').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.locator('[data-demo="tool-call"]').scrollIntoViewIfNeeded();
  return { p, demo: p.locator('[data-demo="tool-call"]') };
};

/* the top-level rows: height, where the time ends from the row's end edge, and whether a button holds the row */
const rowsOf = (demo, dir = 'ltr') => demo.evaluate((d, dir) => [...d.querySelectorAll(':scope > div > .sg-toolcall')].map((t) => {
  const h = t.querySelector(':scope > .sg-toolcall__head'), hr = h.getBoundingClientRect(), tm = h.querySelector(':scope > .sg-toolcall__time, :scope > .sg-toolcall__line > .sg-toolcall__time')?.getBoundingClientRect();
  return { h: Math.round(hr.height), end: tm ? Math.round(dir === 'ltr' ? hr.right - tm.right : tm.left - hr.left) : null, button: !!h.querySelector(':scope > button'), status: t.dataset.status };
}), dir);

/* ---- rows, names and descriptions ---- */
test('rows, names and descriptions', async ({ newPage }) => {
  const { p, demo } = await open(newPage);
  /* the demo's run ends 3 s after it starts, which a slow page load can use up: start it again, then read at once */
  await hook(demo, 'button', 'run-again').click();
  const rows = await rowsOf(demo);
  check('rows: 36 px, the time 32 px from the end on every row that has one', rows.length === 5 && rows.filter((r) => r.end !== null).length === 4 && rows.every((r) => r.h === 36) && rows.filter((r) => r.end !== null).every((r) => r.end === 32), JSON.stringify(rows));
  check('rows: a button only where there are details', JSON.stringify(rows.map((r) => r.button)) === JSON.stringify([true, true, true, false, false]), JSON.stringify(rows));
  const sep = await demo.evaluate((d) => { const t = d.querySelectorAll(':scope > div > .sg-toolcall'); const s = getComputedStyle(t[1]); return [s.borderTopWidth, s.borderBottomWidth, Math.round(t[1].getBoundingClientRect().top - t[0].getBoundingClientRect().bottom)]; });
  check('rows: no separators, no gap', sep[0] === '0px' && sep[1] === '0px' && sep[2] === 0, JSON.stringify(sep));
  const names = await demo.evaluate((d) => [...d.querySelectorAll(':scope > div > .sg-toolcall')].map((t) => {
    /* the text a screen reader is given: without the parts hidden from it, spaces collapsed */
    const said = (e) => { const c = e.cloneNode(true); c.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
    const b = t.querySelector(':scope > .sg-toolcall__head > button');
    const desc = b?.getAttribute('aria-describedby')?.split(' ').map((id) => document.getElementById(id)?.textContent).join(' | ');
    const tm = t.querySelector(':scope > .sg-toolcall__head .sg-toolcall__time');
    return b ? [said(b), desc, tm?.getAttribute('role') === 'timer' ? !b.contains(tm) : tm?.getAttribute('aria-hidden') === 'true'] : [said(t.querySelector('.sg-toolcall__line'))];
  }));
  check('names: what the row shows; descriptions: the state, the calls, the time in words; the clock outside the button, the time taken hidden',
    JSON.stringify(names.slice(0, 2)) === JSON.stringify([['read_file src/app.ts', '완료, 380밀리초', true], ['search ×2 도구 호출', '완료, 2회 호출, 1.2초', true]])
      && names[2][0] === 'run_tests pnpm test' && names[2][1].startsWith('실행 중') && names[2][2] === true, JSON.stringify(names));
  check('a row without details: its state after its name, the error under it', names[3][0] === 'git_push origin main, 실패, 2.4초' && names[4][0] === 'deploy 실행 전에 중지됨, 실행 안 함'
    && await demo.locator('.sg-toolcall__error').first().textContent() === '거부됨: 브랜치가 앞서 있습니다. 먼저 pull 하세요.', JSON.stringify(names.slice(3)));
  const dots = await demo.evaluate((d) => [...d.querySelectorAll(':scope > div > .sg-toolcall > .sg-toolcall__head .sg-statusdot')].map((x) => [x.dataset.status, x.getAttribute('aria-hidden')]));
  check('the status dots: hidden from screen readers, one per row in its state', JSON.stringify(dots) === JSON.stringify([['done', 'true'], ['done', 'true'], ['running', 'true'], ['failed', 'true'], ['skipped', 'true']]), JSON.stringify(dots));
  /* the group's calls: their times end where the group's does */
  await demo.locator(':scope > div > .sg-toolcall').nth(1).locator('> .sg-toolcall__head > button').click();
  const nest = await demo.evaluate((d) => { const g = d.querySelectorAll(':scope > div > .sg-toolcall')[1], r = (e) => e.querySelector(':scope > .sg-toolcall__head .sg-toolcall__time').getBoundingClientRect().right; return [r(g), ...[...g.querySelectorAll('.sg-toolcall__content > .sg-toolcall')].map(r)].map(Math.round); });
  check('a group\'s calls: their times end at the group\'s', nest.length === 3 && nest.every((x) => x === nest[0]), JSON.stringify(nest));
  /* a long tool name with a count: cut with an ellipsis, clear of the time, the summary under it */
  const long = await demo.evaluate((d) => { const g = d.querySelectorAll(':scope > div > .sg-toolcall')[1]; const n = g.querySelector('.sg-toolcall__name'); const was = n.textContent; n.textContent = 'mcp__workspace_tools__search_everything_in_the_repository_and_its_history_and_more'; const c = g.querySelector('.sg-toolcall__count').getBoundingClientRect(), tm = g.querySelector('.sg-toolcall__time').getBoundingClientRect(); const out = [n.scrollWidth > n.clientWidth, c.right <= tm.left + 0.5, Math.round(g.querySelector('.sg-toolcall__head').getBoundingClientRect().height)]; n.textContent = was; return out; });
  check('a long name: an ellipsis, the count still clear of the time, the summary on a second line', long[0] && long[1] && long[2] === 56, JSON.stringify(long));
});

/* ---- keyboard, the panel, the running call ---- */
test('keyboard, the panel, the running call', async ({ newPage }) => {
  const { p, demo } = await open(newPage);
  const first = demo.locator('.sg-toolcall').first(), btn = first.locator('> .sg-toolcall__head > button');
  const state = () => first.evaluate((t) => { const pn = t.querySelector(':scope > .sg-toolcall__panel'); return { expanded: t.querySelector('button').getAttribute('aria-expanded'), inert: pn.inert, h: Math.round(pn.getBoundingClientRect().height), content: Math.round(pn.firstElementChild.getBoundingClientRect().height) }; });
  const closed = await state();
  check('closed: the panel inert, no height', closed.expanded === 'false' && closed.inert && closed.h === 0 && closed.content > 0, JSON.stringify(closed));
  await btn.focus(); await p.keyboard.press('Tab');
  const skipped = await p.evaluate(() => !!document.activeElement?.closest('.sg-toolcall__panel'));
  await btn.focus(); await p.keyboard.press('Enter');
  const opened = await state();
  await p.keyboard.press('Tab');
  const reached = await p.evaluate(() => !!document.activeElement?.closest('.sg-toolcall__panel'));
  await btn.focus(); await p.keyboard.press('Space');
  const shut = await state();
  check('keyboard: Enter opens (reduced motion: at once), Space closes', opened.expanded === 'true' && !opened.inert && opened.h === opened.content && shut.expanded === 'false' && shut.inert, JSON.stringify({ opened, shut }));
  check('closed: Tab skips the details\' copy buttons; open: Tab reaches them', !skipped && reached, JSON.stringify({ skipped, reached }));
  const ring = await btn.evaluate((x) => { const s = getComputedStyle(x); return [x.matches(':focus-visible'), s.outlineStyle, parseFloat(s.outlineOffset) <= 0]; });
  check('the focus ring inside the row (rows stack with no gap)', ring[0] && ring[1] === 'solid' && ring[2], JSON.stringify(ring));

  /* the running call: open it, watch the clock, then the time taken; the details stay open */
  const run = demo.locator('.sg-toolcall[data-status="running"]');
  await hook(demo, 'button', 'run-again').click();
  await run.locator('> .sg-toolcall__head > button').click();
  const ticks = [];
  for (let i = 0; i < 5; i++) { ticks.push(await run.locator('.sg-toolcall__time').textContent()); await p.waitForTimeout(450); }   // fixed: the times the clock is read at
  check('running: a m:ss clock that counts up', ticks.every((t) => /^\d+:\d\d$/.test(t)) && ticks.at(-1) > ticks[0], JSON.stringify(ticks));
  const done = demo.locator(':scope > div > .sg-toolcall').nth(2);
  await p.waitForFunction(() => document.querySelectorAll('[data-demo="tool-call"] > div > .sg-toolcall')[2].dataset.status === 'done', null, { timeout: 6000 });
  const after = await done.evaluate((t) => [t.querySelector('.sg-toolcall__time')?.tagName, t.querySelector('.sg-toolcall__time')?.textContent, t.querySelector('button').getAttribute('aria-expanded')]);
  check('done: the time taken replaces the clock, the details stay open', after[0] === 'SPAN' && after[1] === '3초' && after[2] === 'true', JSON.stringify(after));
});

/* ---- the opening motion: the panel grows on the spring to its content's height, over a few frames ---- */
test('the opening motion', async ({ newPage }) => {
  const { demo } = await open(newPage, 'lang=ko');
  const hs = await demo.evaluate((d) => new Promise((res) => {
    const t = d.querySelector('.sg-toolcall'), pn = t.querySelector('.sg-toolcall__panel'), out = [];
    t.querySelector('button').click();
    const t0 = performance.now();
    /* until the motion has handed the height back to the stylesheet (at rest), however slow the machine */
    const f = () => { out.push(pn.getBoundingClientRect().height); if (pn.style.height !== '' && performance.now() - t0 < 5000) requestAnimationFrame(f); else res({ out, full: pn.firstElementChild.getBoundingClientRect().height, rested: pn.style.height === '' }); };
    requestAnimationFrame(f);
  }));
  const rising = hs.out.slice(0, 4).every((v, i, a) => i === 0 || v > a[i - 1]);
  check('motion: the panel grows over several frames and rests at its content\'s height', rising && hs.out.filter((v) => v > 0 && v < hs.full - 1).length >= 3 && hs.rested && Math.abs(hs.out.at(-1) - hs.full) < 0.5, JSON.stringify({ first: hs.out.slice(0, 6).map(Math.round), last: Math.round(hs.out.at(-1)), full: Math.round(hs.full), rested: hs.rested, frames: hs.out.length }));
});

/* ---- right to left, and no subgrid (Chrome and Edge before 117, forced by applying the fallback's rules) ---- */
for (const [dir, fallback] of [['rtl', false], ['ltr', true], ['rtl', true]]) test(`${dir}${fallback ? ', no subgrid' : ''}: the rows`, async ({ newPage }) => {
  const { demo } = await open(newPage);
  await demo.evaluate((d, [dir, fallback]) => {
    d.dir = dir;
    if (!fallback) return;
    const walk = (owner) => { const list = owner.cssRules; for (let i = 0; i < list.length; i++) { const r = list[i]; if (r.conditionText && /not\s*\(grid-template-columns:\s*subgrid\)/.test(r.conditionText)) { const inner = [...r.cssRules].map((x) => x.cssText); inner.forEach((x, k) => owner.insertRule(x, i + 1 + k)); i += inner.length; } else if (r.cssRules) walk(r); } };
    for (const sh of document.styleSheets) { try { walk(sh); } catch {} }
  }, [dir, fallback]);
  const rows = await rowsOf(demo, dir);
  const clear = await demo.evaluate((d, dir) => [...d.querySelectorAll(':scope > div > .sg-toolcall > .sg-toolcall__head')].every((h) => {
    const tm = h.querySelector('.sg-toolcall__time'), words = h.querySelectorAll('.sg-toolcall__text > :last-child, .sg-toolcall__summary'), ch = h.querySelector('.sg-toolcall__chevron');
    if (!tm) return true;
    const a = tm.getBoundingClientRect(), ts = [...words].map((e) => e.getBoundingClientRect()), c = ch?.getBoundingClientRect();
    return dir === 'ltr' ? ts.every((t) => t.right <= a.left + 0.5) && (!c || a.right <= c.left + 0.5) : ts.every((t) => t.left >= a.right - 0.5) && (!c || a.left >= c.right - 0.5);
  }), dir);
  const name = `${dir}${fallback ? ', no subgrid' : ''}`;
  check(`${name}: rows 36 px, the time 32 px from the end edge on every row, clear of the words and the chevron`, rows.every((r) => r.h === 36) && rows.filter((r) => r.end !== null).length === 4 && rows.filter((r) => r.end !== null).every((r) => r.end === 32) && clear, JSON.stringify({ rows, clear }));
});

/* ---- 390 px ---- */
test('390 px', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 'rm=1&lang=ko', 390);
  const fit = await demo.evaluate((d) => { const card = d.getBoundingClientRect(); return [...d.querySelectorAll('.sg-toolcall__head, .sg-toolcall__time, .sg-toolcall__chevron, .sg-toolcall__error')].every((x) => { const r = x.getBoundingClientRect(); return r.width === 0 || (r.left >= card.left - 0.5 && r.right <= card.right + 0.5); }); });
  const cut = await demo.evaluate((d) => {
    const s = d.querySelector('.sg-toolcall__summary'); s.textContent = 'src/components/conversation/very/long/path/to/a/file/that/does/not/fit.tsx';
    const st = getComputedStyle(s); return [s.scrollWidth > s.clientWidth, st.textOverflow, Math.round(s.closest('.sg-toolcall__head').getBoundingClientRect().height)];
  });
  check('390 px: everything inside its card', fit);
  check('390 px: a long summary ends in an ellipsis on one line', cut[0] && cut[1] === 'ellipsis' && cut[2] === 36, JSON.stringify(cut));
  /* a running row keeps the clock's room: no reading of it, up to 99:59, moves the summary between the lines */
  const ticks = await demo.evaluate(async (d) => {
    const box = d.querySelector(':scope > div'), t = box.querySelectorAll(':scope > .sg-toolcall')[2].cloneNode(true); t.dataset.status = 'running'; box.append(t);
    const head = t.querySelector('.sg-toolcall__head'), s = t.querySelector('.sg-toolcall__summary'); s.textContent = 'pnpm test --filter react';
    head.querySelectorAll('.sg-toolcall__time').forEach((e) => e.remove());
    const clock = document.createElement('time'); clock.className = 'sg-toolcall__time'; head.append(clock);
    const out = []; let two = 0;
    for (let w = 200; w <= 340; w += 1) { t.style.width = `${w}px`; const hs = ['0:01', '9:59', '10:00', '99:59'].map((x) => { clock.textContent = x; return Math.round(head.getBoundingClientRect().height); }); if (new Set(hs).size > 1) out.push([w, hs]); if (hs[0] === 56) two++; }
    t.remove(); return { out, two };
  });
  check('390 px: a tick of the clock never moves the summary to another line, at any width', ticks.out.length === 0 && ticks.two > 0 && ticks.two < 141, JSON.stringify(ticks));
  check('390 px: no horizontal page scroll', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
});

/* ---- calls from a record (#376, #377): a title first, the name after it, an icon; stopped and unknown ---- */
test('calls from a record', async ({ newPage }) => {
  const { p } = await open(newPage, 'rm=0&lang=ko');
  const rec = p.locator('[data-demo="tool-call-record"]');
  await rec.scrollIntoViewIfNeeded();
  const rows = await rec.evaluate((d) => [...d.querySelectorAll(':scope > div > .sg-toolcall')].map((t) => {
    const said = (e) => { const c = e.cloneNode(true); c.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
    const b = t.querySelector(':scope > .sg-toolcall__head > button');
    const l = t.querySelector('.sg-toolcall__label').getBoundingClientRect(), n = t.querySelector('.sg-toolcall__name').getBoundingClientRect(), i = t.querySelector('.sg-toolcall__icon');
    const dot = t.querySelector('.sg-statusdot');
    return { said: b ? said(b) : said(t.querySelector('.sg-toolcall__line')), desc: b?.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id).textContent).join(' | ') ?? null,
      order: l.right <= n.left, icon: [i.getAttribute('aria-hidden'), Math.round(i.getBoundingClientRect().width), [i, ...i.querySelectorAll('*')].every((e) => e.tabIndex < 0 || (e.tagName.toLowerCase() === 'svg' && !e.hasAttribute('tabindex')))],
      h: Math.round(t.querySelector('.sg-toolcall__head').getBoundingClientRect().height), dot: [dot.dataset.status, dot.getAnimations({ subtree: true }).length], timer: !!t.querySelector('[role="timer"]') };
  }));
  check('record: names are what the rows show, the title first; descriptions the state and the time', JSON.stringify(rows.map((r) => [r.said, r.desc])) === JSON.stringify([
    ['폴더 목록 보기 list_files src/components, 완료, 420밀리초', null], ['파일 읽기 read_file logs/build.log', '중지됨, 3.2초'], ['파일 내용 찾기 rg ×12 useOverlayLifecycle, 완료, 12회 호출, 1.9초', null],
    ['테스트 실행 run_tests pnpm test, 상태를 알 수 없음', null]]), JSON.stringify(rows.map((r) => [r.said, r.desc])));
  check('record: the title before the name; the icon 16 px, hidden, nothing in it focusable; rows 36 px', rows.every((r) => r.order && r.icon[0] === 'true' && r.icon[1] === 16 && r.icon[2] && r.h === 36), JSON.stringify(rows.map((r) => [r.order, r.icon, r.h])));
  check('record: stopped and unknown hold still, with no clock', JSON.stringify(rows.map((r) => r.dot)) === JSON.stringify([['done', 0], ['stopped', 0], ['done', 0], ['unknown', 0]]) && rows.every((r) => !r.timer), JSON.stringify(rows.map((r) => [r.dot, r.timer])));
  /* the unknown mark's eight dashes: 2.4 on, 1.6 off of a 32-unit ring */
  const dash = await rec.evaluate((d) => getComputedStyle(d.querySelector('[data-status="unknown"] .sg-statusdot__ring')).strokeDasharray.replace(/px/g, '').replace(/\s+/g, ''));
  check('record: the unknown ring dashed 2.4 on, 1.6 off', dash === '2.4,1.6', dash);
  /* opened, the stopped call's details start under its title (after the mark and the icon), in both directions */
  await rec.getByRole('button').click();
  await pw.quiet(p, { root: '[data-demo="tool-call-record"]' });
  const inset = await rec.evaluate((d) => ['ltr', 'rtl'].map((dir) => {
    const box = d.querySelector(':scope > div'); box.dir = dir;
    const t = box.querySelectorAll(':scope > .sg-toolcall')[1], l = t.querySelector('.sg-toolcall__label').getBoundingClientRect(), c = t.querySelector('.sg-toolcall__content > *').getBoundingClientRect();
    const r = dir === 'ltr' ? Math.round(c.left - l.left) : Math.round(l.right - c.right); box.dir = ''; return r;
  }));
  check('record: with an icon, the details start under the title, in both directions', inset.every((x) => Math.abs(x) <= 1), JSON.stringify(inset));
  /* narrowing the rows (#858): the summary goes to a line of its own, at the text's edge, when less than 72 px (or its
     own width) is left for it, and is never away; the first line stays where it was, the name gives way only there */
  const lines = await rec.evaluate(async (d) => {
    const box = d.querySelector(':scope > div'), out = [];
    for (const dir of ['ltr', 'rtl']) for (let w = 560; w >= 220; w -= 4) {
      box.dir = dir; box.style.width = `${w}px`; await new Promise(requestAnimationFrame);
      for (const t of box.querySelectorAll(':scope > .sg-toolcall')) {
        const head = t.querySelector('.sg-toolcall__head'), top = head.getBoundingClientRect().top, r = (c) => t.querySelector(c).getBoundingClientRect(), mid = (q) => q.top + q.height / 2 - top;
        const s = r('.sg-toolcall__summary'), x = r('.sg-toolcall__text'), rg = document.createRange(); rg.selectNodeContents(t.querySelector('.sg-toolcall__summary'));
        const nm = t.querySelector('.sg-toolcall__name-text');
        /* the room beside the rest, worked out from the text's own width (a copy's, not shrunk): under the least, and only
           then, two lines */
        const copy = t.querySelector('.sg-toolcall__text').cloneNode(true); copy.style.cssText = 'position: absolute; width: max-content; max-width: none'; t.querySelector('.sg-toolcall__lines').append(copy);
        const whole = copy.getBoundingClientRect().width; copy.remove();
        const left = r('.sg-toolcall__lines').width - whole - 8 - Math.min(72, rg.getBoundingClientRect().width);
        out.push({ dir, w, left: Math.round(left * 10) / 10, two: s.top > x.top + 10, h: Math.round(head.getBoundingClientRect().height), room: s.width >= Math.min(72, rg.getBoundingClientRect().width) - 1,
          start: Math.abs(dir === 'ltr' ? s.left - x.left : s.right - x.right) <= 0.5, first: ['.sg-statusdot', '.sg-toolcall__icon', '.sg-toolcall__label'].every((c) => Math.abs(mid(r(c)) - 18) <= 1), name: nm.scrollWidth <= nm.clientWidth });
      }
    }
    box.dir = ''; box.style.width = ''; return out;
  });
  const off = lines.filter((r) => !(r.h === (r.two ? 56 : 36) && r.room && r.first && (r.two ? r.start && r.left < 0.5 : r.name && r.left > -0.5)));
  check('narrowing: the summary keeps 72 px or its own width, on a second line (56 px) from the text\'s edge where the first has no room; the first line stays in place; both directions',
    off.length === 0 && lines.filter((r) => r.w === 560).every((r) => !r.two) && lines.filter((r) => r.w === 220).some((r) => r.two), JSON.stringify(off.length ? off.slice(0, 6) : lines.filter((r) => r.two).length));
  /* one line always (wrap={false}, its attribute set here): the summary gives way first, then the name (keeping a few
     characters), the title last */
  await rec.evaluate((d) => d.querySelectorAll('.sg-toolcall').forEach((t) => t.setAttribute('data-nowrap', 'true')));
  const narrow = await rec.evaluate(async (d) => {
    const box = d.querySelector(':scope > div'), out = {};
    for (const w of [560, 358, 278, 220]) {
      box.style.width = `${w}px`; await new Promise(requestAnimationFrame);
      out[w] = [...box.querySelectorAll(':scope > .sg-toolcall')].map((t) => { const g = (c) => t.querySelector(c); const lab = g('.sg-toolcall__label'), nm = g('.sg-toolcall__name');
        const txt = nm.querySelector('.sg-toolcall__name-text'), cnt = g('.sg-toolcall__count');
        return { label: lab.scrollWidth <= lab.clientWidth, labelW: Math.round(lab.getBoundingClientRect().width), name: Math.round(nm.getBoundingClientRect().width), nameFull: txt.scrollWidth <= txt.clientWidth, short: Array.from(txt.textContent).length <= 4,
          count: !cnt || cnt.scrollWidth <= Math.ceil(cnt.getBoundingClientRect().width), summary: Math.round(g('.sg-toolcall__summary').getBoundingClientRect().width), h: Math.round(g('.sg-toolcall__head').getBoundingClientRect().height) }; });
    }
    box.style.width = ''; return out;
  });
  const n = narrow;
  const all = Object.values(n).flat();
  check('narrowing, one line: the summary goes before the name, the name before the title; a short name and a wide count stay whole; the name keeps 30 px; one line',
    all.every((r) => (r.nameFull || r.summary <= 2) && (r.label || (!r.nameFull || r.short) && r.summary <= 2) && r.name >= (r.short ? 10 : 30) && r.h === 36)
      && Object.values(n).every((rs) => rs[2].nameFull && rs[2].count) && [560, 358].every((w) => n[w].every((r) => r.label))
      && n[560].every((r) => r.nameFull && r.summary > 0) && n[220].some((r) => !r.label), JSON.stringify(n));
  await rec.evaluate((d) => d.querySelectorAll('.sg-toolcall').forEach((t) => t.removeAttribute('data-nowrap')));
  /* a group with a wide count where the parts' least widths do not fit: they are cut at the column, never under the
     time, in both directions */
  const crowd = await rec.evaluate(async (d) => {
    const box = d.querySelector(':scope > div'), t = box.querySelectorAll(':scope > .sg-toolcall')[2], cnt = t.querySelector('.sg-toolcall__count'), was = cnt.textContent;
    cnt.textContent = '×123456'; const out = [];
    for (const dir of ['ltr', 'rtl']) for (const w of [200, 170, 260]) {
      box.dir = dir; box.style.width = `${w}px`; await new Promise(requestAnimationFrame);
      const title = t.querySelector('.sg-toolcall__title').getBoundingClientRect(), time = t.querySelector('.sg-toolcall__time').getBoundingClientRect();
      const ink = [...t.querySelectorAll('.sg-toolcall__title > *')].map((e) => e.getBoundingClientRect()).map((r) => ({ l: Math.max(r.left, title.left), r: Math.min(r.right, title.right) }));
      out.push({ dir, w, apart: dir === 'ltr' ? title.right <= time.left + 0.5 : title.left >= time.right - 0.5, inside: ink.every((r) => r.r <= title.right + 0.5 && r.l >= title.left - 0.5), clip: getComputedStyle(t.querySelector('.sg-toolcall__title')).overflowX });
    }
    cnt.textContent = was; box.dir = ''; box.style.width = ''; return out;
  });
  check('crowded: what does not fit is cut at the title column, clear of the time, in both directions', crowd.every((x) => x.apart && x.clip === 'clip'), JSON.stringify(crowd));
});

/* ---- the four themes: contrast of the name, the summary and the time ---- */
for (const [mode, q] of [['light', 'mode=light'], ['dark', 'mode=dark'], ['light hc', 'mode=light&hc=1'], ['dark hc', 'mode=dark&hc=1']]) test(`theme ${mode}: contrast`, async ({ newPage }) => {
  const { demo } = await open(newPage, `rm=1&lang=ko&${q}`, 1280, {}, PAINT);
  const res = await demo.evaluate((d) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
    const rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const x = g.getImageData(0, 0, 1, 1).data; return [x[0], x[1], x[2], x[3] / 255]; };
    const lum = ([r, gg, bb]) => [r, gg, bb].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgOf = (e) => { for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3] > 0.99) return c; } return [255, 255, 255, 1]; };
    const ratio = (e) => { const f = rgb(getComputedStyle(e).color), bg = bgOf(e); const mix = f.map((v, i) => (i < 3 ? v * f[3] + bg[i] * (1 - f[3]) : 1)); const [a, z] = [lum(mix), lum(bg)].sort((x, y) => y - x); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
    const t = d.querySelector('.sg-toolcall'), r = document.querySelector('[data-demo="tool-call-record"] .sg-toolcall');
    return [ratio(t.querySelector('.sg-toolcall__name')), ratio(t.querySelector('.sg-toolcall__summary')), ratio(t.querySelector('.sg-toolcall__time')), ratio(d.querySelector('.sg-toolcall__error')),
      ratio(r.querySelector('.sg-toolcall__label')), ratio(r.querySelector('.sg-toolcall__name')), ratio(r.querySelector('.sg-toolcall__icon'))];
  });
  const hc = mode.includes('hc');
  check(`${mode}: the name, a title and the error 7:1; the summary, the time, a titled row's name and its icon ${hc ? '7' : '4.5'}:1`, res[0] >= 7 && res[3] >= 7 && res[4] >= 7 && [1, 2, 5, 6].every((i) => res[i] >= (hc ? 7 : 4.5)), JSON.stringify(res));
});

/* ---- a narrow panel (#414, #415, #417): with wrap, the text runs onto more lines and the mark, the time and the
   chevron stay centred on its first line, in both directions and without subgrid; without it, each row is one 36 px
   line and the badge keeps its own width; the badge and the failure count are read in the description, not the
   name; a long failure count breaks rather than run under the time ---- */
for (const [dir, fallback] of [['ltr', false], ['rtl', false], ['ltr', true]]) test(`narrow panel, ${dir}${fallback ? ', no subgrid' : ''}`, async ({ newPage }) => {
  const { p } = await open(newPage, 'rm=1&lang=en', 390);
  const narrow = p.locator('[data-demo="tool-call-narrow"]');
  await narrow.scrollIntoViewIfNeeded();
  await p.evaluate(([dir, fallback]) => {
    document.querySelector('[data-demo="tool-call-narrow"]').dir = dir;
    if (!fallback) return;
    const walk = (owner) => { const list = owner.cssRules; for (let i = 0; i < list.length; i++) { const r = list[i]; if (r.conditionText && /not\s*\(grid-template-columns:\s*subgrid\)/.test(r.conditionText)) { const inner = [...r.cssRules].map((x) => x.cssText); inner.forEach((x, k) => owner.insertRule(x, i + 1 + k)); i += inner.length; } else if (r.cssRules) walk(r); } };
    for (const sh of document.styleSheets) { try { walk(sh); } catch {} }
  }, [dir, fallback]);
  const name = `narrow panel, ${dir}${fallback ? ', no subgrid' : ''}`;
  const on = (r, k) => r[k] === undefined || r[k] === null || Math.abs(r[k] - r.line) <= 1;
  const measure = () => narrow.evaluate((d, dir) => [...d.querySelectorAll(':scope > div > .sg-toolcall')].map((t) => {
    const head = t.querySelector(':scope > .sg-toolcall__head'), box = (s) => head.querySelector(s)?.getBoundingClientRect();
    const firstText = head.querySelector('.sg-toolcall__text > *'), rg = document.createRange(); rg.selectNodeContents(firstText);
    const line = rg.getClientRects()[0], mid = (r) => r && Math.round((r.top + r.height / 2) * 10) / 10;
    const text = [...head.querySelectorAll('.sg-toolcall__text > *, .sg-toolcall__lines > .sg-toolcall__summary')].flatMap((e) => [...e.getClientRects()]);
    const tm = box('.sg-toolcall__time'), ch = box('.sg-toolcall__chevron');
    /* the text stays on its side of the time and the chevron */
    const fence = [tm, ch].filter(Boolean).map((r) => (dir === 'ltr' ? r.left : r.right));
    const clear = fence.every((x) => text.every((r) => (dir === 'ltr' ? r.right <= x + 0.5 : r.left >= x - 0.5) || r.bottom <= (tm ?? ch).top + 0.5 || r.top >= (tm ?? ch).bottom - 0.5));
    const tr = box('.sg-toolcall__trailing'), tag = head.querySelector('.sg-toolcall__trailing .sg-tag__label');
    return { h: Math.round(box('.sg-toolcall__line').height), line: mid(line), dot: mid(box('.sg-statusdot')), time: mid(tm), chev: mid(ch), clear,
      trailing: tr ? Math.round(tr.width) : null, tagFull: tag ? tag.scrollWidth <= tag.clientWidth : true };
  }), dir);
  const choose = async (value) => { await hook(narrow, 'radio', value).click(); await pw.quiet(p, { root: '[data-demo="tool-call-narrow"]' }); };
  await choose('auto');
  const auto = await measure();
  check(`${name}: the default — rows of one line or two, the mark, the time and the chevron on the first line's centre, the badge its own width, the text clear of them`,
    auto.every((r) => (r.h === 36 || r.h === 56) && on(r, 'dot') && on(r, 'time') && on(r, 'chev') && r.clear) && auto.some((r) => r.h === 56)
      && auto.every((r) => r.tagFull), JSON.stringify(auto));
  await choose('all');
  const wrapped = await measure();
  check(`${name}: wrap — rows run onto more lines; the mark, the time and the chevron on the first line's centre; the text clear of them`,
    wrapped[0].h > 36 && wrapped.every((r) => on(r, 'dot') && on(r, 'time') && on(r, 'chev') && r.clear), JSON.stringify(wrapped));
  await choose('one');
  const one = await measure();
  check(`${name}: one line — every row 36 px, the badge its own width (not cut), the text clear of the time`,
    one.every((r) => r.h === 36 && r.clear) && one.every((r) => r.tagFull), JSON.stringify(one));
  /* a badge after a short name on a wide row: whole, its cap (160 px) not half of the name's width and its own; and in a box
     as wide as its content, the row is as wide as its parts */
  const badge = async () => narrow.evaluate(async (d) => {
    const t = d.querySelectorAll(':scope > div > .sg-toolcall')[2], tag = t.querySelector('.sg-tag__label'), name = t.querySelector('.sg-toolcall__name-text'), was = name.textContent;
    t.style.width = '320px'; t.querySelector('.sg-toolcall__label').style.display = 'none'; name.textContent = 'rg'; await new Promise(requestAnimationFrame);
    const out = [tag.clientWidth > 0, tag.scrollWidth <= tag.clientWidth];
    t.style.width = 'max-content'; const full = t.querySelector('.sg-toolcall__name-text'); out.push(full.clientWidth > 0, full.scrollWidth <= full.clientWidth, tag.scrollWidth <= tag.clientWidth, t.querySelector('.sg-toolcall__summary').getBoundingClientRect().width > 20);
    t.style.width = ''; t.querySelector('.sg-toolcall__label').style.display = ''; name.textContent = was; return out;
  });
  const badges = [await badge()]; await choose('auto'); badges.push(await badge()); await choose('one');
  check(`${name}: a badge after a short name is whole, on one line and by default, also in a box as wide as its content`, badges.flat().every(Boolean), JSON.stringify(badges));
  if (dir === 'ltr' && !fallback) {
    /* the badge and the failure count: in the description, not the name */
    const handoff = narrow.locator('.sg-toolcall').first().locator(':scope > .sg-toolcall__head button');
    const search = narrow.locator(':scope > div > .sg-toolcall').nth(1).locator(':scope > .sg-toolcall__head button');
    const said = (bt) => bt.evaluate((e) => ({ desc: e.getAttribute('aria-describedby').split(' ').map((i) => document.getElementById(i).textContent).join(' | '), shown: e.textContent }));
    const [h, s] = [await said(handoff), await said(search)];
    const named = await handoff.evaluate((e) => e.querySelector('.sg-toolcall__trailing').getAttribute('aria-hidden'));
    check(`${name}: "Set by code" hidden in the button and read in its description; "1 failed" after ×3 and after the number of calls`,
      named === 'true' && h.desc.endsWith('| Set by code') && /×3\s*1 failed/.test(s.shown) && s.desc.startsWith('Running, 3 calls, 1 failed'), JSON.stringify({ h, s }));
  }
});

/* ---- forced colours (emulated in Chromium) ---- */
test('forced colours', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours', 'the suite read it in Chromium only');
  const { demo } = await open(newPage, 'rm=1&lang=ko', 1280, { forcedColors: 'active' }, PAINT);
  const fc = await demo.evaluate((d) => {
    const sys = document.createElement('span'); sys.style.cssText = 'color: CanvasText; forced-color-adjust: none'; document.body.append(sys); const text = getComputedStyle(sys).color; sys.remove();
    const sk = d.querySelector('.sg-toolcall[data-status="skipped"]');
    return { text, chev: getComputedStyle(d.querySelector('.sg-toolcall__chevron')).color, ring: getComputedStyle(sk.querySelector('.sg-statusdot__ring')).stroke, mark: getComputedStyle(sk.querySelector('.sg-statusdot__mark')).stroke };
  });
  check('forced colours: the chevron and the skipped mark in CanvasText', fc.chev === fc.text && fc.ring === fc.text && fc.mark === fc.text, JSON.stringify(fc));
});

/* wrapped (R-117): the parts of one line are set apart by more than a word space, whichever way the row runs, and a
   part that starts a line starts at the text's edge */
test('wrapped: room between the parts, in both directions', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('rm=1&lang=en')}#/conversation`);
  const demo = p.locator('[data-demo="tool-call-narrow"]');
  await demo.locator('.sg-toolcall[data-wrap]').first().waitFor();
  const out = await demo.evaluate((d) => ['ltr', 'rtl'].map((dir) => {
    d.dir = dir;
    const gaps = [], starts = [];
    for (const t of d.querySelectorAll('.sg-toolcall[data-wrap] .sg-toolcall__text')) {
      const box = t.getBoundingClientRect(), edge = (r) => (dir === 'rtl' ? box.right - r.right : r.left - box.left), end = (r) => (dir === 'rtl' ? box.right - r.left : r.right - box.left);
      /* each part's lines: mixed directions break a part of one line into pieces, joined here */
      const parts = [...t.children].map((e) => [...e.getClientRects()].filter((q) => q.width > 0).sort((m, n) => m.top - n.top).reduce((ls, q) => {
        const l = ls.at(-1);
        if (l && Math.abs((l.top + l.bottom) / 2 - (q.top + q.bottom) / 2) < 8) { l.left = Math.min(l.left, q.left); l.right = Math.max(l.right, q.right); } else ls.push({ left: q.left, right: q.right, top: q.top, bottom: q.bottom });
        return ls;
      }, []));
      for (let i = 1; i < parts.length; i++) {
        const a = parts[i - 1].at(-1), b = parts[i][0];
        if (Math.abs((a.top + a.bottom) / 2 - (b.top + b.bottom) / 2) < 8) gaps.push(+(edge(b) - end(a)).toFixed(1)); else starts.push(+edge(b).toFixed(1));
      }
    }
    d.removeAttribute('dir');
    return { gaps, starts };
  }));
  check('wrapped: at least 6 px between parts on a line, none before one that starts a line, both directions',
    out.every((o) => o.gaps.length >= 3 && o.gaps.every((g) => g >= 6 && g <= 10) && o.starts.every((s) => Math.abs(s) <= 0.5)), JSON.stringify(out));
});
