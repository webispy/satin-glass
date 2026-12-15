// TaskList (#21) on the docs "Conversation" page ("작업 목록"): an ordered list of steps; rows 36 px with the status
// mark 14 px from the start and the time 32 px from the end (the check's room kept on every selectable row), in both
// directions and without subgrid; a neutral line joins each mark to the next, 3 px clear of both, and the last step
// has none; each row is a button named by its title and described by its state, its time in words and its
// description, the selected one aria-current="true" with the check; Tab stops on each step, focus alone selects
// nothing, Enter and Space select; the running step's clock ticks and, once it is done, the time taken replaces it
// and the next one waits with its own clock; a step added opens over several frames, one removed folds away first,
// and one given back while it folds opens again from its height; without the check, the times end 8 px from the end;
// what a step did (its tool calls) sits under the row, their marks under the step's title; at 390 px nothing runs out
// of the card; titles wrap (#380), the mark, the time or clock and the check on the first line, the joining line 3 px
// clear of both marks, in both directions, without subgrid and in a narrow container, and with wrap={false} a long
// title ends in an ellipsis; the four themes (contrast of the title, a pending title, the time and the description)
// and forced colours. A plan from a record (#376): stopped and unknown steps, still and with no clock. Versions (#412,
// #413): a step's change and its status before, after its title (on one line too) and read in its description; a
// removed step struck through and still; the pager shows another version at once.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/tasklist.spec.mjs; or by hand on a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/tasklist -g 'versions' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, the
//   themes' and forced colours' tests leave Q's theme and transparency out, and the wrap test that names its theme
//   leaves Q's theme out)
// covers: data, controls, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (a block that went through several directions, widths, layouts, versions or themes is a test for
// each); the checks are the suite's own lines, with the same names. Each test names its language, as the suite did,
// whatever E2E_LANG says. Forced colours, emulated in Chromium only, skips in the other engines. One fixed wait is
// kept: the running step's clock is read five times 450 ms apart, the time between reads being what is watched (the
// clock counts up), within the demo's 3 s run, which a wait for each tick would outlast. The page errors of every test
// are checked together at the end of the run (line-reporter.mjs), in place of the suite's own "no page errors" lines.
import { test, check, skip, withQ, engine, pw } from '../fixtures.mjs';

const THEME = ['mode', 'hc'], PAINT = ['mode', 'hc', 'rt'];
/* WebKit on macOS moves Tab through text fields only; Alt+Tab goes through every control, as Safari's option does */
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';

const open = async (newPage, q = 'rm=1&lang=ko', width = 1280, ctxOpts = {}, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...ctxOpts });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/conversation`);
  await p.locator('[data-demo="task-list"] .sg-tasklist__item').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.locator('[data-demo="task-list"]').scrollIntoViewIfNeeded();
  return { p, demo: p.locator('[data-demo="task-list"]') };
};

/* the steps: row height, the mark's centre from the row's start edge, where the time ends from its end edge */
const rowsOf = (demo, dir = 'ltr') => demo.evaluate((d, dir) => [...d.querySelectorAll('.sg-tasklist > .sg-tasklist__item')].map((li) => {
  const h = li.querySelector(':scope > .sg-tasklist__head'), hr = h.getBoundingClientRect();
  const dot = h.querySelector('.sg-statusdot').getBoundingClientRect(), tm = h.querySelector(':scope > .sg-tasklist__time, :scope > .sg-tasklist__line > .sg-tasklist__time')?.getBoundingClientRect();
  const mid = dot.left + dot.width / 2;
  return { h: Math.round(hr.height), dot: Math.round((dir === 'ltr' ? mid - hr.left : hr.right - mid) * 10) / 10, end: tm ? Math.round(dir === 'ltr' ? hr.right - tm.right : tm.left - hr.left) : null, status: li.dataset.status };
}), dir);

/* ---- rows, the line, names and descriptions, selection ---- */
test('rows, the line, names and descriptions, selection', async ({ newPage }) => {
  const { p, demo } = await open(newPage);
  /* the demo's run ends 3 s after it starts, which a slow page load can use up: start it again, then read at once */
  await demo.getByRole('button', { name: '다시 실행' }).click();
  const rows = await rowsOf(demo);
  check('rows: 36 px, the mark 14 px from the start, the time 32 px from the end on every row that has one',
    rows.length === 5 && rows.every((r) => r.h === 36 && r.dot === 14) && rows.filter((r) => r.end !== null).length === 2 && rows.filter((r) => r.end !== null).every((r) => r.end === 32), JSON.stringify(rows));
  check('rows: an ordered list named 계획', await demo.evaluate((d) => { const ol = d.querySelector('.sg-tasklist'); return ol.tagName === 'OL' && ol.getAttribute('aria-label') === '계획'; }));
  /* the line: from 3 px under each mark to 3 px over the next; none after the last */
  const line = await demo.evaluate((d) => {
    const items = [...d.querySelectorAll('.sg-tasklist > .sg-tasklist__item')], dots = items.map((li) => li.querySelector(':scope > .sg-tasklist__head .sg-statusdot').getBoundingClientRect());
    return items.map((li, i) => {
      const s = getComputedStyle(li, '::before');
      if (s.display === 'none') return null;
      const r = li.getBoundingClientRect(), top = r.top + parseFloat(s.top), bottom = r.bottom - parseFloat(s.bottom), x = r.left + parseFloat(s.insetInlineStart ?? s.left) + parseFloat(s.borderInlineStartWidth) / 2;
      return [Math.round((top - dots[i].bottom) * 10) / 10, dots[i + 1] ? Math.round((dots[i + 1].top - bottom) * 10) / 10 : 'none', Math.round((x - (dots[i].left + dots[i].width / 2)) * 10) / 10, s.borderInlineStartStyle];
    });
  });
  check('the line: 3 px clear of each mark, through the mark\'s centre, solid; none after the last step',
    line.slice(0, -1).every((l) => l && l[0] === 3 && l[1] === 3 && Math.abs(l[2]) <= 0.25 && l[3] === 'solid') && line.at(-1) === null, JSON.stringify(line));
  const names = await demo.evaluate((d) => [...d.querySelectorAll('.sg-tasklist > .sg-tasklist__item')].map((li) => {
    const said = (e) => { const c = e.cloneNode(true); c.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
    const btn = li.querySelector(':scope > .sg-tasklist__head > button');
    return [said(btn), btn.getAttribute('aria-describedby').split(' ').map((id) => document.getElementById(id)?.textContent).join(' | '), btn.getAttribute('aria-current')];
  }));
  check('names: the titles; descriptions: the state, the time in words, the description; the selected step current',
    JSON.stringify(names[0]) === JSON.stringify(['저장소 읽기', '완료, 12초', null]) && names[1][0] === '수정 코드 작성' && names[1][1] === '실행 중 | 파일 5개 중 2개' && names[1][2] === 'true'
      && names[2][1] === '시작 전' && names[3][1] === '시작 전' && names[4][1] === '실행 안 함 | 이번 변경에는 포함되지 않음', JSON.stringify(names));
  const checks = await demo.evaluate((d) => [...d.querySelectorAll('.sg-tasklist > .sg-tasklist__item > .sg-tasklist__head .sg-tasklist__check')].map((c) => [c.hasAttribute('data-on'), Math.round(c.getBoundingClientRect().width), getComputedStyle(c).opacity]));
  check('the check: its room on every step, shown on the selected one only', checks.length === 5 && checks.every((c, i) => c[1] === 16 && c[0] === (i === 1) && (c[2] === '1') === (i === 1)), JSON.stringify(checks));
  /* the clock outside the button, a timer; the time taken in the row, hidden */
  const times = await demo.evaluate((d) => { const items = d.querySelectorAll('.sg-tasklist > .sg-tasklist__item'); const tk = items[0].querySelector('.sg-tasklist__time'), ck = items[1].querySelector(':scope > .sg-tasklist__head > .sg-tasklist__time'); return [tk.getAttribute('aria-hidden'), tk.closest('button') !== null, ck.getAttribute('role'), ck.closest('button') === null]; });
  check('times: the time taken hidden inside the button, the clock a timer outside it', JSON.stringify(times) === JSON.stringify(['true', true, 'timer', true]), JSON.stringify(times));
  /* keyboard: a stop on every step; focus selects nothing; Enter and Space select */
  const shown = () => demo.getByText(/^선택한 단계:/).textContent();
  const btns = demo.locator('.sg-tasklist > .sg-tasklist__item > .sg-tasklist__head > button');
  await btns.nth(0).focus();
  const stops = [];
  for (let i = 0; i < 7; i++) { stops.push(await p.evaluate(() => { const a = document.activeElement; return a?.closest('.sg-toolcall') ? `tool:${a.querySelector('.sg-toolcall__name')?.textContent}` : a?.querySelector('.sg-tasklist__name')?.textContent ?? a?.textContent?.trim(); })); await p.keyboard.press(TAB); }
  check('keyboard: Tab stops on each step in turn, and on the tool call with details between them',
    JSON.stringify(stops.slice(0, 6)) === JSON.stringify(['저장소 읽기', 'tool:read_file', '수정 코드 작성', 'push 전에 묻기', '테스트 실행', '배포']) && stops[6] === '다시 실행', JSON.stringify(stops));
  await btns.nth(3).focus();
  const before = await shown();
  await p.keyboard.press('Enter');
  const afterEnter = await shown();
  await btns.nth(4).focus(); await p.keyboard.press('Space');
  const afterSpace = await shown();
  const cur = await btns.evaluateAll((bs) => bs.map((x) => x.getAttribute('aria-current')));
  check('keyboard: focus alone selects nothing, Enter and Space select', before === '선택한 단계: 수정 코드 작성' && afterEnter === '선택한 단계: 테스트 실행' && afterSpace === '선택한 단계: 배포' && JSON.stringify(cur) === JSON.stringify([null, null, null, null, 'true']), JSON.stringify({ before, afterEnter, afterSpace, cur }));
  const ring = await btns.nth(4).evaluate((x) => { const s = getComputedStyle(x); return [x.matches(':focus-visible'), s.outlineStyle, parseFloat(s.outlineOffset) <= 0]; });
  check('the focus ring inside the row', ring[0] && ring[1] === 'solid' && ring[2], JSON.stringify(ring));
  /* what a step did: the tool calls under its row, their marks under the step's title */
  const kids = await demo.evaluate((d) => { const li = d.querySelector('.sg-tasklist > .sg-tasklist__item'); const title = li.querySelector('.sg-tasklist__name').getBoundingClientRect(); return [...li.querySelectorAll(':scope > .sg-tasklist__children > .sg-toolcall > .sg-toolcall__head .sg-statusdot')].map((x) => Math.round(x.getBoundingClientRect().left - title.left)); });
  check('what a step did: its tool calls\' marks start under the step\'s title', kids.length === 2 && kids.every((x) => x === 0), JSON.stringify(kids));
});

/* ---- the running step, then the waiting one ---- */
test('the running step, then the waiting one', async ({ newPage }) => {
  const { p, demo } = await open(newPage);
  await demo.getByRole('button', { name: '다시 실행' }).click();
  const run = demo.locator('.sg-tasklist > .sg-tasklist__item').nth(1);
  const ticks = [];
  for (let i = 0; i < 5; i++) { ticks.push(await run.locator(':scope > .sg-tasklist__head > .sg-tasklist__time').textContent()); await p.waitForTimeout(450); }   // fixed: the clock watched over time
  check('running: a m:ss clock that counts up', ticks.every((t) => /^\d+:\d\d$/.test(t)) && ticks.at(-1) > ticks[0], JSON.stringify(ticks));
  await p.waitForFunction(() => document.querySelectorAll('[data-demo="task-list"] .sg-tasklist > .sg-tasklist__item')[1].dataset.status === 'done', null, { timeout: 6000 });
  const after = await demo.evaluate((d) => { const items = d.querySelectorAll('.sg-tasklist > .sg-tasklist__item'); const t1 = items[1].querySelector('.sg-tasklist__time'), t2 = items[2].querySelector('.sg-tasklist__time'); return [t1?.tagName, t1?.textContent, items[2].dataset.status, t2?.getAttribute('role'), /^\d+:\d\d$/.test(t2?.textContent ?? '')]; });
  check('done: the time taken replaces the clock; the next step waits with its own clock', JSON.stringify(after) === JSON.stringify(['SPAN', '3초', 'waiting', 'timer', true]), JSON.stringify(after));
});

/* ---- a step added opens, one removed folds away (motion on) ---- */
test('a step added opens, one removed folds away (motion on)', async ({ newPage }) => {
  const { demo } = await open(newPage, 'lang=ko');
  const watch = (label) => demo.evaluate((d, label) => new Promise((res) => {
    const ol = d.querySelector('.sg-tasklist'), out = [], t0 = performance.now();
    [...d.querySelectorAll('button')].find((x) => x.textContent === label).click();
    const f = () => {
      const li = ol.querySelector(':scope > [data-key$="notes"]');   /* the key as Children.toArray gives it (".$notes") */
      out.push(li ? Math.round(li.getBoundingClientRect().height * 10) / 10 : null);
      if (performance.now() - t0 < 3000 && (li === null ? out.length < 3 : li.hasAttribute('data-sg-moving') || out.length < 3)) requestAnimationFrame(f);
      else res({ out, rest: li ? Math.round(li.getBoundingClientRect().height) : null, kept: li ? (li.hasAttribute('data-sg-moving') ? 'moving' : '') : null });
    };
    requestAnimationFrame(f);
  }), label);
  const add = await watch('단계 추가');
  const mid = add.out.filter((v) => v !== null && v > 0 && v < 39.5);
  check('added: the row opens over several frames and rests whole', mid.length >= 3 && add.out.slice(0, 4).every((v, i, a) => i === 0 || v >= a[i - 1]) && add.rest === 40 && add.kept === '', JSON.stringify(add));
  /* the smooth spring's own overshoot (about 3 %) and no more, settling with no jump: a target taken from a line drawn
     past the row (#387) made it open to 50 px and snap back to 40 */
  const steps = add.out.filter((v) => v !== null);
  check('added: the row opens no more than 5 % past its resting height and settles without a jump', Math.max(...steps) <= add.rest * 1.05 && Math.abs(steps.at(-1) - steps.at(-2)) <= 1.5, JSON.stringify({ max: Math.max(...steps), out: add.out }));
  const drop = await watch('단계 빼기');
  const folding = drop.out.filter((v) => v !== null && v > 0 && v < 39.5);
  check('removed: the row folds over several frames, then goes', folding.length >= 3 && drop.out.at(-1) === null, JSON.stringify(drop));
  /* given back while it folds: it opens again from where it is and rests whole */
  const back = await demo.evaluate((d) => new Promise((res, rej) => {
    const btn = (t) => { const x = [...d.querySelectorAll('button')].find((b) => b.textContent === t); if (!x) throw new Error(`no button ${t}`); return x; };
    const row = () => d.querySelector('.sg-tasklist > [data-key$="notes"]');
    /* frame by frame, not by timers (a slow runner missed the fold): added, at rest; taken away; given back once it is
       partly folded (8 to 32 px), in the same frame it is read; the same node all along (opened again, not remounted).
       Each step has 4 s of its own (a runner on one CPU is slow); a watchdog outside the frames ends it if frames stop */
    let t0 = performance.now(), step = 'add', mid = null, node = null, same = true, done = false;
    const out = [];
    const end = (r) => { if (!done) { done = true; clearTimeout(dog); res(r); } };
    const dog = setTimeout(() => end({ mid, out, rest: null, step, timeout: true }), 15000);
    const f = () => {
      if (done) return;
      try {
        const x = row(), h = x ? x.getBoundingClientRect().height : null;
        if (performance.now() - t0 > 4000) { end({ mid, first: out[0] ?? null, out, rest: null, phase: x?.dataset.phase ?? null, inert: x?.inert, kept: x ? (x.hasAttribute('data-sg-moving') ? 'moving' : '') : undefined, step }); return; }
        if (step === 'add' && x && !x.hasAttribute('data-sg-moving') && !x.dataset.phase) { step = 'drop'; t0 = performance.now(); btn('단계 빼기').click(); }
        else if (step === 'drop' && x?.dataset.phase === 'leave' && h > 8 && h < 32) { step = 'back'; t0 = performance.now(); mid = Math.round(h); node = x; btn('단계 추가').click(); }
        else if (step === 'back') {
          out.push(x ? Math.round(h) : null);
          if (x !== node) same = false;
          if (!x || !x.hasAttribute('data-sg-moving')) { end({ mid, first: out[0], out, rest: out.at(-1), phase: x?.dataset.phase ?? null, inert: x?.inert, kept: x ? '' : undefined, same }); return; }
        }
        requestAnimationFrame(f);
      } catch (e) { done = true; clearTimeout(dog); rej(e); }
    };
    try { btn('단계 추가').click(); } catch (e) { clearTimeout(dog); rej(e); return; }
    requestAnimationFrame(f);
  }));
  /* opened again from where it was (within 6 px either way), growing through frames in between, to rest whole */
  const growing = (back.out ?? []).filter((v) => v !== null && v > back.mid + 1 && v < 39);
  check('given back while it folds: the same row opens again from its height, through frames in between, and rests whole, not inert', back.mid > 0 && back.mid < 40 && back.first !== null && Math.abs(back.first - back.mid) <= 6 && growing.length >= 2 && back.same && back.rest === 40 && back.phase === null && back.inert === false && back.kept === '', JSON.stringify({ ...back, out: back.out?.slice(0, 12) }));
});

/* whether every step's line in a demo is the no-subgrid fallback's flex line (the fallback really in use) */
const flexLines = (loc) => loc.evaluate((d) => { const ls = [...d.querySelectorAll('.sg-tasklist__line')]; return ls.length > 0 && ls.every((l) => getComputedStyle(l).display === 'flex'); });

/* ---- right to left, and no subgrid (Chrome and Edge before 117, forced by applying the fallback's rules) ---- */
for (const [dir, fallback] of [['rtl', false], ['ltr', true], ['rtl', true]]) test(`${dir}${fallback ? ', no subgrid' : ''}`, async ({ newPage }) => {
  const { demo } = await open(newPage);
  await demo.getByRole('button', { name: '다시 실행' }).click();
  await demo.evaluate((d, [dir, fallback]) => {
    d.dir = dir;
    if (!fallback) return;
    const walk = (owner) => { const list = owner.cssRules; for (let i = 0; i < list.length; i++) { const r = list[i]; if (r.conditionText && /not\s*\(grid-template-columns:\s*subgrid\)/.test(r.conditionText)) { const inner = [...r.cssRules].map((x) => x.cssText); inner.forEach((x, k) => owner.insertRule(x, i + 1 + k)); i += inner.length; } else if (r.cssRules) walk(r); } };
    for (const sh of document.styleSheets) { try { walk(sh); } catch {} }
  }, [dir, fallback]);
  const rows = await rowsOf(demo, dir);
  const clear = await demo.evaluate((d, dir) => [...d.querySelectorAll('.sg-tasklist > .sg-tasklist__item > .sg-tasklist__head')].every((h) => {
    const tm = h.querySelector('.sg-tasklist__time'), ti = h.querySelector('.sg-tasklist__name'), ch = h.querySelector('.sg-tasklist__check');
    if (!tm) return true;
    const a = tm.getBoundingClientRect(), t = ti.getBoundingClientRect(), c = ch.getBoundingClientRect();
    return dir === 'ltr' ? t.right <= a.left + 0.5 && a.right <= c.left + 0.5 : t.left >= a.right - 0.5 && a.left >= c.right - 0.5;
  }), dir);
  const name = `${dir}${fallback ? ', no subgrid' : ''}`;
  if (fallback) check(`${name}: the fallback's flex line is in use`, await flexLines(demo));
  check(`${name}: rows 36 px, the mark 14 px from the start, the time 32 px from the end, clear of the title and the check`,
    rows.every((r) => r.h === 36 && r.dot === 14) && rows.filter((r) => r.end !== null).length === 2 && rows.filter((r) => r.end !== null).every((r) => r.end === 32) && clear, JSON.stringify({ rows, clear }));
});

/* ---- steps that cannot be selected (no check): the clock and the time taken end 8 px from the end ---- */
for (const fallback of [false, true]) test(`no check${fallback ? ', no subgrid' : ''}`, async ({ newPage }) => {
  const { demo } = await open(newPage);
  await demo.getByRole('button', { name: '다시 실행' }).click();
  const ends = await demo.evaluate((d, fallback) => {
    if (fallback) { const walk = (owner) => { const list = owner.cssRules; for (let i = 0; i < list.length; i++) { const r = list[i]; if (r.conditionText && /not\s*\(grid-template-columns:\s*subgrid\)/.test(r.conditionText)) { const inner = [...r.cssRules].map((x) => x.cssText); inner.forEach((x, k) => owner.insertRule(x, i + 1 + k)); i += inner.length; } else if (r.cssRules) walk(r); } }; for (const sh of document.styleSheets) { try { walk(sh); } catch {} } }
    /* as a list rendered without `selected`: no check, no room for it */
    for (const li of d.querySelectorAll('.sg-tasklist > .sg-tasklist__item')) { li.removeAttribute('data-selectable'); li.querySelector(':scope > .sg-tasklist__head .sg-tasklist__check')?.remove(); }
    return [...d.querySelectorAll('.sg-tasklist > .sg-tasklist__item > .sg-tasklist__head')].map((h) => { const t = h.querySelector('.sg-tasklist__time'); return t ? Math.round(h.getBoundingClientRect().right - t.getBoundingClientRect().right) : null; }).filter((x) => x !== null);
  }, fallback);
  if (fallback) check('no check, no subgrid: the fallback\'s flex line is in use', await flexLines(demo));
  check(`no check${fallback ? ', no subgrid' : ''}: the clock and the time taken end 8 px from the end`, ends.length === 2 && ends.every((x) => x === 8), JSON.stringify(ends));
});

/* ---- a plan from a record (#376): stopped and unknown, still, with no clock; the time taken of a stopped step ---- */
test('a plan from a record', async ({ newPage }) => {
  const { p } = await open(newPage, 'rm=0&lang=ko');
  const rec = p.locator('[data-demo="task-list-record"]');
  await rec.scrollIntoViewIfNeeded();
  const rows = await rec.evaluate((d) => [...d.querySelectorAll('.sg-tasklist > .sg-tasklist__item')].map((li) => {
    const dot = li.querySelector('.sg-statusdot'), line = li.querySelector('.sg-tasklist__line');
    const said = (e) => { const c = e.cloneNode(true); c.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
    return { said: said(line), dot: [dot.dataset.status, dot.getAnimations({ subtree: true }).length], timer: !!li.querySelector('[role="timer"]'), h: Math.round(li.querySelector('.sg-tasklist__head').getBoundingClientRect().height) };
  }));
  check('record: each step says its state after its title, the stopped one its time', JSON.stringify(rows.map((r) => r.said)) === JSON.stringify(['저장소 읽기, 완료, 12초', '수정 코드 작성, 중지됨, 41초', '테스트 실행, 상태를 알 수 없음', '배포, 시작 전']), JSON.stringify(rows.map((r) => r.said)));
  check('record: stopped and unknown hold still, with no clock; rows 36 px', JSON.stringify(rows.map((r) => r.dot)) === JSON.stringify([['done', 0], ['stopped', 0], ['unknown', 0], ['pending', 0]].map(([s, n]) => [s === 'pending' ? 'idle' : s, n])) && rows.every((r) => !r.timer && r.h === 36), JSON.stringify(rows));
});

/* ---- 390 px: a long title wraps by default, and ends in an ellipsis on one line with wrap={false} (#380) ---- */
test('390 px: a long title wraps, or ends in an ellipsis with wrap={false}', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 'rm=1&lang=ko', 390);
  const fit = await demo.evaluate((d) => { const card = d.getBoundingClientRect(); return [...d.querySelectorAll('.sg-tasklist__head, .sg-tasklist__time, .sg-tasklist__check, .sg-tasklist__desc, .sg-toolcall__head')].every((x) => { const r = x.getBoundingClientRect(); return r.width === 0 || (r.left >= card.left - 0.5 && r.right <= card.right + 0.5); }); });
  const long = '저장소의 모든 파일과 그 기록을 읽고 바꿀 곳을 정리해 계획을 세우기, 그리고 더 길게';
  const wrapped = await demo.evaluate((d, long) => {
    /* under an ancestor that keeps its text on one line (a table cell): the title wraps all the same */
    d.querySelector('.sg-tasklist').parentElement.style.whiteSpace = 'nowrap';
    const n = d.querySelector('.sg-tasklist__name'); n.textContent = long;
    /* the title runs in the step's text block (inline, so a change can follow its last word): the block is measured */
    const w = n.closest('.sg-tasklist__text');
    return [w.scrollWidth > w.clientWidth, Math.round(w.getBoundingClientRect().height), Math.round(n.closest('.sg-tasklist__head').getBoundingClientRect().height)];
  }, long);
  const compact = p.locator('[data-demo="task-list-wrap"] .sg-tasklist').nth(1);
  await compact.scrollIntoViewIfNeeded();
  const cut = await compact.evaluate((l, long) => {
    const n = l.querySelector('.sg-tasklist__name'); n.textContent = long;
    const st = getComputedStyle(n); return [n.closest('li').hasAttribute('data-truncate'), n.scrollWidth > n.clientWidth, st.textOverflow, Math.round(n.closest('.sg-tasklist__head').getBoundingClientRect().height)];
  }, long);
  check('390 px: everything inside its card', fit);
  check('390 px: a long title wraps by default, under a nowrap ancestor too, whole, the row growing by 20 px a line', !wrapped[0] && wrapped[1] >= 40 && wrapped[2] === wrapped[1] + 16, JSON.stringify(wrapped));
  check('390 px: with wrap={false} a long title ends in an ellipsis on one line', cut[0] && cut[1] && cut[2] === 'ellipsis' && cut[3] === 36, JSON.stringify(cut));
  check('390 px: no horizontal page scroll', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
});

/* ---- titles that wrap (#380): the mark, the time (or the clock) and the check centred on the first line, 18 px down;
   the next lines under the title's start; the joining line 3 px clear of both marks; at 390 px and in a narrower
   container, in both directions, without subgrid, and in forced colours with reduced transparency ---- */
/* the fallback's rules applied as if subgrid were missing */
const forceFallback = (p) => p.evaluate(() => {
  const walk = (owner) => { const list = owner.cssRules; for (let i = 0; i < list.length; i++) { const r = list[i]; if (r.conditionText && /not\s*\(grid-template-columns:\s*subgrid\)/.test(r.conditionText)) { const inner = [...r.cssRules].map((x) => x.cssText); inner.forEach((x, k) => owner.insertRule(x, i + 1 + k)); i += inner.length; } else if (r.cssRules) walk(r); } };
  for (const sh of document.styleSheets) { try { walk(sh); } catch {} }
});
const wrapRows = (list, dir) => list.evaluate((l, dir) => [...l.querySelectorAll(':scope > .sg-tasklist__item')].map((li, i, all) => {
  const h = li.querySelector(':scope > .sg-tasklist__head'), hr = h.getBoundingClientRect();
  const mid = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return Math.round((r.top + r.height / 2 - hr.top) * 10) / 10; };
  const name = h.querySelector('.sg-tasklist__name'), nr = name.getBoundingClientRect(), title = h.querySelector('.sg-tasklist__title').getBoundingClientRect();
  /* where each line of the title's text starts, from its fragments (a text-indent or a line out of place shows) */
  const range = document.createRange(); range.selectNodeContents(name);
  const byLine = new Map();
  for (const f of range.getClientRects()) { if (!f.width) continue; const y = Math.round(f.top); const e = dir === 'ltr' ? f.left : f.right; const was = byLine.get(y); byLine.set(y, was === undefined ? e : dir === 'ltr' ? Math.min(was, e) : Math.max(was, e)); }
  const starts = [...byLine.values()].map((e) => Math.round(dir === 'ltr' ? e - title.left : title.right - e));
  const time = h.querySelector('.sg-tasklist__time'), check = h.querySelector('.sg-tasklist__check'), dot = h.querySelector('.sg-statusdot').getBoundingClientRect();
  const line = getComputedStyle(li, '::before'), lr = li.getBoundingClientRect();
  const next = all[i + 1]?.querySelector('.sg-statusdot').getBoundingClientRect();
  const tr = time?.getBoundingClientRect();
  return {
    h: Math.round(hr.height), lines: Math.round(nr.height / 20), marks: [mid(h.querySelector('.sg-statusdot')), mid(time), mid(check)],
    start: Math.round(dir === 'ltr' ? nr.left - title.left : title.right - nr.right), starts,
    clear: !tr || (dir === 'ltr' ? nr.right <= tr.left + 0.5 : nr.left >= tr.right - 0.5),
    lineShown: line.display !== 'none',
    gaps: !next ? null : [Math.round((lr.top + parseFloat(line.top) - dot.bottom) * 10) / 10, Math.round((next.top - (lr.bottom - parseFloat(line.bottom))) * 10) / 10],
  };
}), dir);
for (const [dir, fallback, width, q, forced] of [['ltr', false, 390, 'rm=1&lang=ko', false], ['ltr', false, 1280, 'rm=1&lang=en', false], ['rtl', false, 390, 'rm=1&lang=en', false], ['ltr', true, 390, 'rm=1&lang=ko', false], ['rtl', true, 1280, 'rm=1&lang=ko', false], ['ltr', false, 390, 'rm=1&rt=1&lang=en&mode=dark&hc=1', true]]) test(`wrap, ${dir}${fallback ? ', no subgrid' : ''}, ${width > 390 ? '240 px container' : '390 px'}${forced ? ', forced colours, reduced transparency' : ''}`, async ({ newPage }) => {
  const { p } = await open(newPage, q, width, forced ? { forcedColors: 'active' } : {}, forced ? THEME : []);
  const wd = p.locator('[data-demo="task-list-wrap"]'), list = wd.locator('.sg-tasklist').first();
  await wd.scrollIntoViewIfNeeded();
  if (fallback) { await forceFallback(p); check(`wrap, ${dir}, no subgrid: the fallback's flex line is in use`, await flexLines(list)); }
  /* at 1280 px the demo's own 360 px; narrower still in a 240 px container */
  await wd.evaluate((d, [dir, width]) => { d.dir = dir; if (width > 390) d.querySelector('.sg-tasklist').parentElement.style.maxWidth = '240px'; }, [dir, width]);
  const rows = await wrapRows(list, dir);
  const name = `wrap, ${dir}${fallback ? ', no subgrid' : ''}, ${width > 390 ? '240 px container' : '390 px'}${forced ? ', forced colours, reduced transparency' : ''}`;
  check(`${name}: the long titles wrap, the short one on one line, each line 20 px`, rows[0].lines >= 2 && rows[1].lines >= 2 && rows[2].lines === 1 && rows.every((r) => r.h === 16 + 20 * r.lines), JSON.stringify(rows.map((r) => [r.h, r.lines])));
  /* the done step has its time, the running one its clock, the last none; every step its mark and its check */
  const want = [[true, true, true], [true, true, true], [true, false, true]];
  check(`${name}: the mark, the time or clock and the check on the first line, 18 px down`, rows.length === 3 && rows.every((r, i) => r.marks.every((m, j) => want[i][j] ? m !== null && Math.abs(m - 18) <= 0.5 : m === null)), JSON.stringify(rows.map((r) => r.marks)));
  check(`${name}: every line of a title starts under its first, 20 px in, the title clear of the time`, rows.every((r) => r.start === 20 && r.starts.length === r.lines && r.starts.every((x) => Math.abs(x - 20) <= 1) && r.clear), JSON.stringify(rows.map((r) => [r.start, r.starts, r.clear])));
  check(`${name}: the joining line 3 px clear of both marks, none after the last`, rows.slice(0, -1).every((r) => r.lineShown && r.gaps && r.gaps.every((g) => Math.abs(g - 3) <= 0.5)) && !rows.at(-1).lineShown, JSON.stringify(rows.map((r) => [r.lineShown, r.gaps])));
});

/* ---- wrapping (#380): resized across the wrap point both ways; the focus ring around a wrapped button; the clock's
   room without subgrid fits 100:00 ---- */
test('wrapping: resized both ways, the focus ring, the clock\'s room without subgrid', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 'rm=1&lang=en', 1280);
  const box = demo.locator('.sg-tasklist').first();
  const heights = [];
  for (const w of [560, 200, 560]) {
    await box.evaluate((l, w) => { l.parentElement.style.maxWidth = `${w}px`; }, w);
    heights.push(await box.evaluate((l) => Math.round(l.querySelector('.sg-tasklist__head').getBoundingClientRect().height)));
  }
  check('wrap: resized narrower the first title wraps, wider again it is one line', heights[0] === 36 && heights[1] >= 56 && heights[2] === 36, JSON.stringify(heights));
  await box.evaluate((l) => { l.parentElement.style.maxWidth = '200px'; });
  await p.keyboard.press(TAB);
  await demo.locator('.sg-tasklist__trigger').first().focus();
  const ring = await demo.locator('.sg-tasklist__trigger').first().evaluate((b) => {
    const r = b.getBoundingClientRect(), n = b.querySelector('.sg-tasklist__name').getBoundingClientRect(), st = getComputedStyle(b);
    return [b.matches(':focus-visible'), st.outlineStyle !== 'none', r.top <= n.top && r.bottom >= n.bottom && r.left <= n.left && r.right >= n.right, Math.round(r.height)];
  });
  check('wrap: the focused button covers every line of its title, its ring around them', ring[0] && ring[1] && ring[2] && ring[3] >= 56, JSON.stringify(ring));
  /* a path with no place to break, wider than the title's room, breaks anywhere and stays clear of the time */
  const path = await demo.evaluate((d) => {
    const li = d.querySelector('.sg-tasklist__item'), n = li.querySelector('.sg-tasklist__name'), t = li.querySelector('.sg-tasklist__time').getBoundingClientRect();
    n.textContent = 'reports/2026-q4/quarterly-costs-by-team-and-region-compared-with-last-quarter.xlsx';
    const box = n.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(n);
    const frags = [...r.getClientRects()].filter((f) => f.width);
    return [Math.round(box.height / 20), frags.every((f) => f.left >= box.left - 0.5 && f.right <= box.right + 0.5), box.right <= t.left + 0.5];
  });
  check('wrap: a long path breaks anywhere, inside its box and clear of the time', path[0] >= 3 && path[1] && path[2], JSON.stringify(path));
  await demo.getByRole('button', { name: 'Run again' }).click();
  await forceFallback(p);
  check('no subgrid: the fallback\'s flex line is in use', await flexLines(demo));
  const room = await demo.evaluate((d) => {
    const li = d.querySelector('.sg-tasklist__item[data-clock]'), clock = li.querySelector(':scope > .sg-tasklist__head > .sg-tasklist__time');
    clock.firstChild ? clock.replaceChildren('100:00') : clock.append('100:00');
    const kept = getComputedStyle(li.querySelector('.sg-tasklist__line'), '::before').width;
    const c = clock.getBoundingClientRect(), n = li.querySelector('.sg-tasklist__name').getBoundingClientRect(), ch = li.querySelector('.sg-tasklist__check').getBoundingClientRect();
    return [Math.round(c.width * 10) / 10, parseFloat(kept), n.right <= c.left + 0.5, c.right <= ch.left + 0.5];
  });
  check('no subgrid: the clock\'s room fits 100:00, clear of the title and the check', room[0] <= room[1] + 0.5 && room[2] && room[3], JSON.stringify(room));
});

/* ---- a wrapped step (motion on), added at the end: it comes to rest at its full height, right under the step before
   it; taken away and given back while it folds, the same row opens again from
   its height through frames in between ---- */
test('a wrapped step added and given back (motion on)', async ({ newPage }) => {
  const { demo } = await open(newPage, 'rm=0&lang=ko', 1280);
  const KEY = '.sg-tasklist > .sg-tasklist__item[data-key$="notes"]';
  const setWidth = (w) => demo.locator('.sg-tasklist').first().evaluate((l, w) => { l.parentElement.style.maxWidth = `${w}px`; }, w);
  /* adds the step (or takes it away and gives it back once partly folded), all in the page, and samples every frame
     until it rests: [height, inline height set] per frame, with a deadline from the first click, and a watchdog outside
     the frames in case they stop */
  const run = (mode) => demo.evaluate((d, [KEY, mode]) => new Promise((resolve, rej) => {
    let ended = false;
    const go = (r) => { if (!ended) { ended = true; clearTimeout(dog); resolve(r); } };
    const dog = setTimeout(() => go({ out, at, done: false, timeout: true }), 10000);
    const btn = (t) => [...d.querySelectorAll('button')].find((b) => b.textContent === t);
    const out = [], t0 = performance.now();
    let node = null, flipped = mode !== 'back', at = null;
    if (mode === 'back') { node = d.querySelector(KEY); btn('단계 빼기').click(); } else btn('단계 추가').click();
    const f = () => { if (ended) return; try { frame(); } catch (e) { ended = true; clearTimeout(dog); rej(e); } };
    const frame = () => {
      const li = d.querySelector(KEY), h = li ? Math.round(li.getBoundingClientRect().height * 10) / 10 : null, moving = !!li && li.hasAttribute('data-sg-moving');
      out.push([h, moving]);
      if (!flipped && li?.dataset.phase === 'leave' && h > 8 && h < 32) { flipped = true; at = h; btn('단계 추가').click(); }
      const done = flipped && li && !moving && !li.dataset.phase && out.length > 3;
      if (done || performance.now() - t0 > 4000) {
        go({ out, at, done: !!done, same: mode === 'back' ? li === node : null, rest: li ? Math.round(li.getBoundingClientRect().height) : null,
          head: li ? Math.round(li.querySelector('.sg-tasklist__head').getBoundingClientRect().height) : null,
          lines: li ? Math.round(li.querySelector('.sg-tasklist__name').getBoundingClientRect().height / 20) : null });
        return;
      }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }), [KEY, mode]);
  /* how many frames moved between two heights */
  const between = (r, lo, hi) => r.out.filter(([h, m]) => m && h > lo + 1 && h < hi - 1).length;

  await setWidth(150);
  const add = await run('add');
  check('wrap, motion: a wrapped step added at the end comes to rest at its full height', add.done && add.lines >= 2 && add.rest === add.head + 4 && between(add, 0, add.rest) >= 3, JSON.stringify({ ...add, out: add.out.length }));
  const back = await run('back');
  const after = back.out.slice(back.out.findIndex(([h]) => h === back.at) + 1);
  check('wrap, motion: given back while it folds, the same row opens again from its height through frames in between', back.done && back.same && back.at !== null && after.length > 0 && after[0][0] >= back.at - 8 && after.filter(([h, m]) => m && h > back.at + 1 && h < add.rest - 1).length >= 2 && back.rest === add.rest, JSON.stringify({ at: back.at, same: back.same, after: after.slice(0, 8), rest: back.rest }));
  /* once at rest: right under the step before it, with no height of its own left */
  const prev = await demo.evaluate((d, KEY) => { const li = d.querySelector(KEY), pv = li.previousElementSibling; return [pv?.dataset.key?.endsWith('deploy'), Math.round(li.getBoundingClientRect().top - pv.getBoundingClientRect().bottom), li.style.height]; }, KEY);
  check('wrap, motion: the row rests right under the step before it, with no height of its own left', prev[0] && prev[1] === 0 && prev[2] === '', JSON.stringify(prev));
});

/* ---- a step whose content changes height while it opens (#387): the list narrows or widens a few frames after it is
   added (its title wraps onto more lines, or fewer), or sits under a scaled ancestor; the row follows its content and
   comes to rest where its last frame was, with no jump. Heights are read as laid out (computed), so a scale does not
   change them ---- */
test('a step whose content changes height while it opens', async ({ newPage }) => {
  const { demo } = await open(newPage, 'rm=0&lang=ko', 1280);
  const KEY = '.sg-tasklist > .sg-tasklist__item[data-key$="notes"]';
  /* sets the list's width (and a scale on the box around it), adds the step, and after `after` frames sets the
     width to `then`; every frame until it rests: [laid-out height, moving]. Takes the step away first if it
     is there, and waits for it to go */
  const run = (w, then, after, scale = 1) => demo.evaluate((d, [KEY, w, then, after, scale]) => new Promise((resolve, rej) => {
    const box = d.querySelector('.sg-tasklist').parentElement;
    const btn = (t) => [...d.querySelectorAll('button')].find((b) => b.textContent === t);
    const laid = (li) => Math.round(parseFloat(getComputedStyle(li).height) * 10) / 10;
    const out = [];
    let ended = false, n = 0, t0 = performance.now();
    const go = (r) => { if (!ended) { ended = true; clearTimeout(dog); resolve(r); } };
    const dog = setTimeout(() => go({ out, done: false, timeout: true }), 12000);
    const start = () => { box.style.maxWidth = `${w}px`; box.style.transform = scale === 1 ? '' : `scale(${scale})`; box.style.transformOrigin = '0 0'; t0 = performance.now(); btn('단계 추가').click(); requestAnimationFrame(f); };
    const f = () => {
      if (ended) return;
      try {
        const li = d.querySelector(KEY);
        if (li) {
          const moving = li.hasAttribute('data-sg-moving');
          out.push([laid(li), moving]);
          if (++n === after) box.style.maxWidth = `${then}px`;
          if (!moving && out.length > after + 1) {
            const cs = getComputedStyle(li);
            go({ out, done: true, rest: laid(li), natural: li.querySelector('.sg-tasklist__head').offsetHeight + parseFloat(cs.paddingBottom), pad: cs.paddingBottom });
            return;
          }
        }
        if (performance.now() - t0 > 5000) { go({ out, done: false }); return; }
        requestAnimationFrame(f);
      } catch (e) { ended = true; clearTimeout(dog); rej(e); }
    };
    /* take the step away first if it is there, then start once it has gone */
    if (d.querySelector(KEY)) {
      btn('단계 빼기').click();
      const gone = () => { if (!d.querySelector(KEY)) start(); else if (performance.now() - t0 < 5000) requestAnimationFrame(gone); else go({ out, done: false, stuck: true }); };
      requestAnimationFrame(gone);
    } else start();
  }), [KEY, w, then, after, scale]);
  /* the last moving frame against the height at rest, and frames moving towards it after the width changed */
  const settles = (label, r) => {
    const moving = r.out.filter(([, m]) => m).map(([h]) => h);
    const last = moving.at(-1);
    check(`content changes while opening: ${label}, comes to rest at its height with no jump`,
      r.done && Math.abs(r.rest - r.natural) <= 0.5 && last !== undefined && Math.abs(last - r.rest) <= 1.5 && moving.length >= 4,
      JSON.stringify({ rest: r.rest, natural: r.natural, last, out: r.out.slice(0, 40) }));
  };
  settles('narrowed (560 → 150 px, the title wraps)', await run(560, 150, 3));
  settles('widened (150 → 560 px, the title unwraps)', await run(150, 560, 3));
  settles('under a scaled ancestor (0.5)', await run(560, 560, 3, 0.5));
});

/* ---- versions of a list (#412, #413), motion on: the pager shows another version at once (no row folds or opens,
   the pager keeps the focus); a step's change and its status before follow its title on the same line or after its
   last word, the rows keeping 36 and 56 px; they are read in the description, not the name; a removed step is struck
   through, dimmed and still; the words in Korean; and in both directions ---- */
for (const [q, dir, width] of [['lang=en', 'ltr', 390], ['lang=en', 'ltr', 340], ['lang=ko', 'ltr', 1280], ['lang=en', 'rtl', 390]]) test(`versions (${q}, ${dir}, ${width} px)`, async ({ newPage }) => {
  const { p } = await open(newPage, q, width);
  const v = p.locator('[data-demo="task-list-versions"]');
  await v.scrollIntoViewIfNeeded();
  await v.evaluate((d, dir) => { d.dir = dir; }, dir);
  const name = `versions (${q}, ${dir}, ${width} px)`;
  const read = () => v.evaluate((d) => [...d.querySelectorAll('.sg-tasklist__item')].map((li) => {
    const nm = li.querySelector('.sg-tasklist__name'), rg = document.createRange(); rg.selectNodeContents(nm);
    const lines = [...rg.getClientRects()], last = lines[lines.length - 1], first = lines[0];
    const meta = li.querySelector('.sg-tasklist__meta'), mid = (r) => r.top + r.height / 2;
    /* the first line of each mark's text (a range over it: the box of a phrase on two lines would be centred between) */
    const frags = (e) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()].filter((x) => x.width > 0); };
    const parts = meta ? [...meta.children].map((e) => frags(e)[0]) : [];
    /* the status before whole on one line when it fits a line of the row's text (its fragments share a line) */
    const was = li.querySelector('.sg-tasklist__was'), wf = was ? frags(was) : [];
    const textW = li.querySelector('.sg-tasklist__text').getBoundingClientRect().width;
    const wasWhole = !was || was.scrollWidth > textW || wf.every((x) => Math.abs(mid(x) - mid(wf[0])) <= 1.5);
    return { key: li.dataset.key, change: li.dataset.change ?? null, phase: li.dataset.phase ?? null, h: Math.round(li.querySelector('.sg-tasklist__line').getBoundingClientRect().height),
      /* every mark starting on the title's last line or a line after it, centred on that 20 px line (where the line
         breaks depends on the fonts' widths) */
      onLine: parts.every((r) => { const d = mid(r) - mid(last); return d > -1.5 && Math.abs(d - Math.round(d / 20) * 20) <= 1.5; }),
      metaHidden: !meta || meta.getAttribute('aria-hidden') === 'true', wasWhole,
      strike: getComputedStyle(nm).textDecorationLine, dot: +getComputedStyle(li.querySelector('.sg-statusdot')).opacity,
      timer: !!li.querySelector('[role="timer"]'), lines: lines.length, firstMid: Math.round(mid(first)) };
  }));
  const v3 = await read();
  check(`${name}: version 3 — the marks on the title's lines, the rows 16 px plus 20 a line, hidden from the name`,
    v3.length === 5 && v3.every((r) => r.onLine && r.wasWhole && r.metaHidden && r.h >= 36 && (r.h - 16) % 20 === 0), JSON.stringify(v3));
  const rm = v3.find((r) => r.change === 'removed');
  check(`${name}: the removed step struck through, its mark dimmed, no clock`, rm && rm.strike === 'line-through' && rm.dot < 0.9 && !rm.timer, JSON.stringify(rm));
  /* a removed step whose status is running (a running mark from the page's other list put in by hand: the rules read
     only the row's attributes): still, while the one it was copied from breathes */
  const still = await v.evaluate((d) => {
    const src = document.querySelector('.sg-statusdot[data-status="running"]'), ring = src?.querySelector('.sg-statusdot__ring');
    if (!ring) return 'no running mark on the page';
    const dot = d.querySelector('.sg-tasklist__item[data-change="removed"] .sg-statusdot'), copy = src.cloneNode(true); dot.replaceWith(copy);
    const r = [getComputedStyle(ring).animationName, getComputedStyle(copy.querySelector('.sg-statusdot__ring')).animationName];
    copy.replaceWith(dot); return r;
  });
  check(`${name}: a removed running step's mark does not pulse`, Array.isArray(still) && still[0] !== 'none' && still[1] === 'none', JSON.stringify(still));
  /* on one line (wrap={false}, set by hand): the marks 20 px, not clipped, inside the row; the title cut */
  const one = await v.evaluate((d) => [...d.querySelectorAll('.sg-tasklist__item[data-change]')].map((li) => {
    li.setAttribute('data-truncate', '');
    const m = li.querySelector('.sg-tasklist__meta'), mr = m.getBoundingClientRect(), c = li.querySelector('.sg-tasklist__change').getBoundingClientRect();
    const row = li.querySelector('.sg-tasklist__line').getBoundingClientRect();
    /* the status before, when it does not fit, ends in an ellipsis rather than being cut off */
    const w = li.querySelector('.sg-tasklist__was'), cut = !!w && w.scrollWidth > w.clientWidth + 1;
    const r = { h: Math.round(row.height), meta: Math.round(mr.height), clip: c.top < mr.top - 0.5 || c.bottom > mr.bottom + 0.5, inside: mr.left >= row.left - 0.5 && mr.right <= row.right + 0.5,
      was: !w ? 'none' : cut ? getComputedStyle(w).textOverflow : 'whole' };
    li.removeAttribute('data-truncate'); return r;
  }));
  check(`${name}: on one line, the marks 20 px, whole, inside the 36 px row, the status before whole or ending in an ellipsis`, one.every((r) => r.h === 36 && r.meta === 20 && !r.clip && r.inside && r.was !== 'clip'), JSON.stringify(one));
  if (dir === 'ltr') {
    const ko = q === 'lang=ko';
    const btns = await v.evaluate((d) => [...d.querySelectorAll('.sg-tasklist__item')].map((li) => li.querySelector('.sg-tasklist__line').textContent));
    const want = ko ? ['수정됨, 실행 중, 이전: 시작 전', '삭제됨, 시작 전'] : ['Edited, Running, Previous: Not started', 'Removed, Not started'];
    check(`${name}: the description words after the title (change first, the status before after the state)`, want.every((w) => btns.some((t) => t.endsWith(w))), JSON.stringify(btns));
  }
  /* back a version, by key (WebKit on macOS gives a clicked button no focus): the other list at once, the focus
     staying on the pager */
  await v.locator('.sg-variant-pager button').first().focus();
  await p.keyboard.press('Enter');
  const at = await v.evaluate((d) => ({ keys: [...d.querySelectorAll('.sg-tasklist__item')].map((li) => li.dataset.key.replace(/^\.\$/, '')).join(), phases: [...d.querySelectorAll('.sg-tasklist__item[data-phase]')].length, focus: !!document.activeElement?.closest('.sg-variant-pager') }));
  check(`${name}: back to version 2 at once — its steps, none folding or opening, the focus on the pager`, at.keys === 'read,search,fix,review' && at.phases === 0 && at.focus, JSON.stringify(at));
  const v2 = await read();
  const was2 = await v.evaluate((d) => [...d.querySelectorAll('.sg-tasklist__item')].map((li) => li.querySelector('.sg-tasklist__was')?.textContent ?? ''));
  const ko2 = q === 'lang=ko';
  check(`${name}: version 2 — the status before on the two steps that moved, nothing on the others`, v2.every((r) => r.change === null && r.onLine)
    && JSON.stringify(was2) === JSON.stringify(ko2 ? ['이전: 시작 전', '이전: 시작 전', '', ''] : ['Previous: Not started', 'Previous: Not started', '', '']), JSON.stringify(was2));
});

/* ---- the four themes: contrast of a title, a pending title, the time and a description ---- */
for (const [mode, q] of [['light', 'mode=light'], ['dark', 'mode=dark'], ['light hc', 'mode=light&hc=1'], ['dark hc', 'mode=dark&hc=1']]) test(`the theme ${mode}`, async ({ newPage }) => {
  const { demo } = await open(newPage, `rm=1&lang=ko&${q}`, 1280, {}, PAINT);
  const res = await demo.evaluate((d) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
    const rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const x = g.getImageData(0, 0, 1, 1).data; return [x[0], x[1], x[2], x[3] / 255]; };
    const lum = ([r, gg, bb]) => [r, gg, bb].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgOf = (e) => { for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c[3] > 0.99) return c; } return [255, 255, 255, 1]; };
    const ratio = (e) => { const f = rgb(getComputedStyle(e).color), bg = bgOf(e); const mix = f.map((v, i) => (i < 3 ? v * f[3] + bg[i] * (1 - f[3]) : 1)); const [a, z] = [lum(mix), lum(bg)].sort((x, y) => y - x); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
    const items = d.querySelectorAll('.sg-tasklist > .sg-tasklist__item');
    return [ratio(items[0].querySelector('.sg-tasklist__name')), ratio(items[3].querySelector('.sg-tasklist__name')), ratio(items[0].querySelector('.sg-tasklist__time')), ratio(d.querySelector('.sg-tasklist__desc'))];
  });
  const hc = mode.includes('hc');
  check(`${mode}: a title 7:1; a pending title, the time and a description ${hc ? '7' : '4.5'}:1`, res[0] >= 7 && res.slice(1).every((r) => r >= (hc ? 7 : 4.5)), JSON.stringify(res));
});

/* ---- forced colours (emulated in Chromium) ---- */
test('forced colours', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours: the line in GrayText, the check in CanvasText', `${engine} does not emulate forced colours here`);
  const { demo } = await open(newPage, 'rm=1&lang=ko', 1280, { forcedColors: 'active' }, PAINT);
  const fc = await demo.evaluate((d) => {
    const sys = document.createElement('span'); sys.style.cssText = 'color: GrayText; forced-color-adjust: none'; document.body.append(sys); const gray = getComputedStyle(sys).color;
    sys.style.color = 'CanvasText'; const text = getComputedStyle(sys).color; sys.remove();
    const li = d.querySelector('.sg-tasklist > .sg-tasklist__item');
    return { gray, text, line: getComputedStyle(li, '::before').borderInlineStartColor, check: getComputedStyle(d.querySelector('.sg-tasklist__check[data-on]')).color };
  });
  check('forced colours: the line in GrayText, the check in CanvasText', fc.line === fc.gray && fc.check === fc.text, JSON.stringify(fc));
});

