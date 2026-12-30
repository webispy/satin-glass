// Nested corners (design-language.md, 9. 모서리). For each visible box that sits in a corner of a larger painted,
// rounded box, measure the two gaps at that corner and apply the rules in order:
//   1. flush (gap 0): the outer must clip it (overflow hidden / clip) or share its curve
//   2. equal gaps (±2 px) under the outer radius R: radius R − g, at least 4 px (±2 px)
//   3. a gap at or over R, or unequal gaps (one side only, centred): its own role radius — not checked here
//   2's exceptions: a round button inside a field (clear, open) stays round; a mark in a run of text (a mention in the
//   composer) keeps its own radius
// Controls with no background at rest (plain icon buttons) in a corner are hovered one by one and checked under the
// pointer (light only; the shapes do not change with the theme).
// Radii are read as the browser draws them: % and elliptical values resolved, and scaled down when adjacent radii
// overlap (CSS Backgrounds 3, corner overlap). Not checked: table cells (content, edge to edge), the docs'
// deliberately wrong examples and the A2UI gallery's scaled-down pictures ([data-corners-skip]: at 0.58 the gaps and
// radii round apart). Nothing is measured against the docs' stages (demo frames, the phone mock, the scroll fade
// demo's frame) or screen-like components (navigation stack, media viewer): they stand for a screen, whose corners
// the library cannot know.
// Runs on every docs page the router knows (read from apps/docs/src/routes.ts), in light and dark, at desktop and
// phone width; then with a menu, a select list, a time panel, the date panel's month grid, a drawer and an action
// sheet open. Fixtures first: a wrong radius and an unclipped flush box must be caught, a right one and an off-centre one
// must pass, and a page pass (a theme at a width) or an open panel that compares nothing fails — a check that sees
// nothing proves nothing (a single page may have no nested corners in view). Animations are stopped at rest first.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/corners.spec.mjs (the run has it in Chromium only); or by hand
//   against a served docs build, one case:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/corners -g 'dark @390'
//   (the panels are found by their Korean names, as the suite found them: E2E_LANG=ko, which the run sets. Q is not
//   applied but for keys the suite does not set: every test names its theme, and what is painted decides what is
//   compared, so Q's theme, contrast and reduced transparency are left out, as are its motion and language)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): the fixtures are a test; each theme
// and width the suite walked every page in, on a page of its own, is a test, with a time limit set from the pages (20 s
// each, 5 minutes at least); each open panel is a test. The checks are the suite's own lines, with the same names. The
// two counts over the whole run (pairs compared, controls under the pointer) are a last test: each walk leaves its
// counts in the run's output folder, which Playwright empties as it starts, and a walk that left none is named
// there. Every fixed wait went, each for the state it gave time to: 500 ms after the fixtures' page loaded, and 600 ms
// after a page or a panel's page mounted, are now a wait for the page to be drawn and still (pw.quiet, 3 s at most,
// as edge.spec.mjs's settle); 120 ms after a control is hovered is now a wait for the transitions its hover starts on
// it to end (3 s at most); 500 ms after a panel opened, and 400–600 ms after a menu, a drawer or an action sheet
// opened before an item in it is hovered, are a wait for the page to be still; in the date panel, 600 ms for it to
// open is a wait for the focus to be in it, then for it to be still, and 400 ms after the year is typed a wait for the
// focus to be on 1985. The page errors of every test are checked together at the end of the run (line-reporter.mjs).
import { test, check, withQ, pw, hook } from '../fixtures.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PAGES, NARROWED } from '../pages.mjs';
import { scan, paints, TOL, MIN } from '../corners-scan.mjs';
/* A2UI's replay adds its form 250 ms after the page mounts (apps/docs/src/a2ui/fixtures.ts), which the suite's fixed
   wait covered: its controls are waited for, 5 s at most (a page without the replay passes at once) */
const replayed = (p) => p.waitForFunction(() => { const r = document.querySelector('.a2ui-replay'); return !r || !!r.querySelector('.a2ui-replay__surface :is(input, button, textarea)'); }, null, { timeout: 5000 }).then(() => {}, () => {});

const PAINT = ['mode', 'hc', 'rt'];
/* until the page has answered (pw.quiet), where the suite waited a fixed time: 3 s at most */
const settle = (p) => pw.quiet(p, { max: 3000 });
const WALKS = [];
for (const mode of ['light', 'dark']) for (const [w, h] of [[1280, 900], [390, 844]]) WALKS.push([mode, w, h]);
/* the counts each walk leaves for the last test: in the run's output folder (one per run, emptied as it starts) */
const tally = () => join(test.info().project.outputDir, 'corners-tally');

/* whether a control lies under something else for certain (a closed accordion's panel, a tab panel not shown), so that
   a hover of it could only run out its time (2 s each; 182 of them took 371 s of the suite's 486): on the settled page,
   the middle of what shows of each of its boxes (one a line, for a control in running text: Playwright's own hover goes
   to the first that shows) hits another part of the docs page, where it stands and at each place that hover would
   scroll it to (its bottom, middle and top; then it tries them again). Anything less certain is left to a real hover:
   no box on the screen, one box in reach, or something drawn over the page (a tooltip still open, the header) */
const buried = async (p, el) => {
  const under = async (x, places) => {
    const covered = () => {
      const shown = [...x.getClientRects()].map((r) => {
        const l = Math.max(0, r.left), t = Math.max(0, r.top);
        return { l, t, w: Math.max(0, Math.min(innerWidth, r.right) - l), h: Math.max(0, Math.min(innerHeight, r.bottom) - t) };
      }).filter((r) => r.w * r.h > 0.99);   /* as Playwright counts a box as showing */
      return shown.length > 0 && !x.matches(':hover') && shown.every((r) => {
        const at = document.elementFromPoint(r.l + r.w / 2, r.t + r.h / 2);
        return !!at?.closest('.docs__page') && !x.contains(at);
      });
    };
    for (const block of places) {
      if (block) { x.scrollIntoView({ block, inline: block, behavior: 'instant' }); await new Promise((r) => requestAnimationFrame(r)); }
      if (!covered()) return false;
    }
    return true;
  };
  if (!(await el.evaluate(under, [null]))) return false;
  await settle(p);
  return el.evaluate(under, [null, 'end', 'center', 'start']);
};
/* the controls unpainted at rest in a corner (marked by the scan), each hovered and checked alone: it must take the
   pointer (:hover) and compare its corner, or the check proved nothing */
const underPointer = async (p, root) => {
  const { marked } = await p.evaluate(scan, { TOL, MIN, mark: true, root });
  const bad = []; let pairs = 0, covered = 0;
  const seen = [];
  for (let i = 0; i < marked; i++) {
    const sel = `[data-corners-hover="${i}"]`, el = p.locator(sel);
    if (!(await el.isVisible())) continue;
    await el.scrollIntoViewIfNeeded();
    /* under something else: out of reach, so no hover to check */
    if (await buried(p, el)) { covered++; continue; }
    const err = await el.hover({ timeout: 2000 }).then(() => '', (e) => e.message.split('\n').find((l) => /intercepts|not visible|not stable|outside/.test(l)) || e.message.split('\n')[0]);
    /* its hover drawn: the transitions it starts on the control itself ended (3 s at most), where the suite waited 120 ms */
    await el.evaluate((x) => new Promise((r) => requestAnimationFrame(r)).then(() => Promise.race([Promise.all(x.getAnimations().filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime)).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 3000))])));
    const [over, paint] = await el.evaluate((x, paints) => [x.matches(':hover'), new Function(`return (${paints})`)()(getComputedStyle(x))], paints.toString());
    /* the same, found by the hover itself */
    if (!over && /intercepts pointer events/.test(err)) { covered++; continue; }
    if (!over) { bad.push(`${sel} (${await el.getAttribute('class')}) did not take the pointer${err ? ': ' + err.trim().slice(0, 120) : ''}`); continue; }
    if (!paint) continue;   /* no background under the pointer either (a segment, a tab): no box in the corner */
    const r = await p.evaluate(scan, { TOL, MIN, only: sel });
    if (!r.pairs) bad.push(`${sel} (${await el.getAttribute('class')}) painted under the pointer, yet compared nothing`);
    pairs += r.pairs; bad.push(...r.bad); if (r.pairs) seen.push(await el.evaluate((x) => (x.closest('.sg-codeblock--head') ? 'head ' : '') + x.className));
  }
  await p.mouse.move(0, 0);
  return { bad, pairs, marked, covered, seen };
};
/* ---------------------------------------------------------------- fixtures: the check must catch what it is for */
test('fixtures', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 800, height: 600 } });
  await p.goto(`${pw.GALLERY}/${withQ('mode=light', PAINT)}#/overview`);
  await p.waitForSelector('main .docs__page > *'); await settle(p);
  const fx = async (html) => p.evaluate(({ html, TOL, MIN, scan }) => {
    const host = document.createElement('div'); host.className = 'fx-host'; host.style.cssText = 'position:fixed;left:20px;top:20px;z-index:99999';
    host.innerHTML = html; document.body.appendChild(host);
    const res = new Function(`return (${scan})`)()({ TOL, MIN, root: '.fx-host' });
    host.remove(); return res;
  }, { html, TOL, MIN, scan: scan.toString() });
  const box = (r, pad, inner, extra = '', size = 'height:100%') => `<div class="fx-outer" style="width:200px;height:120px;padding:${pad};border-radius:${r}px;background:#ddd;${extra}"><div class="fx-inner" style="${size};border-radius:${inner};background:#888"></div></div>`;
  const right = await fx(box(22, '6px', '16px')), wrong = await fx(box(22, '6px', '22px')), unclipped = await fx(box(22, '0', '0', '', 'width:60%;height:60%')), clippedOk = await fx(box(22, '0', '0', 'overflow:hidden', 'width:60%;height:60%'));
  const offCentre = await fx(box(22, '0 6px', '0'));   /* 6 px at the sides only: not concentric, not checked */
  const pct = await fx(box(22, '6px', '8%'));          /* 8 % of 188 px wide = 15 px across, 9 px down: drawn as 9 */
  check('fixture: R − g is accepted (22 − 6 = 16)', right.bad.length === 0 && right.pairs > 0, JSON.stringify(right));
  check('fixture: a wrong radius is caught (22 in 22 with a 6 px gap)', wrong.bad.length > 0, JSON.stringify(wrong.bad));
  check('fixture: a flush square box in an unclipped round box is caught', unclipped.bad.length > 0, JSON.stringify(unclipped.bad));
  check('fixture: the same box clipped by its parent passes', clippedOk.bad.length === 0, JSON.stringify(clippedOk.bad));
  check('fixture: unequal gaps (sides only) are left to the role radius', offCentre.bad.length === 0, JSON.stringify(offCentre.bad));
  check('fixture: a % radius is read as drawn (elliptical: the smaller axis)', pct.bad.length > 0 && /r 9\./.test(pct.bad[0] || ''), JSON.stringify(pct.bad));
  /* a control painted only under the pointer: a wrong radius is caught once hovered, a right one passes */
  for (const [r, want, paint] of [[22, false, 'background: #888'], [16, true, 'background: #888'], [22, false, 'border: 1px solid #888']]) {
    await p.evaluate(([r, paint]) => {
      const host = document.createElement('div'); host.className = 'fx-host'; host.style.cssText = 'position:fixed;left:20px;top:20px;z-index:99999';
      host.innerHTML = `<style>.fx-hb { all: unset; position: absolute; top: 6px; right: 6px; width: 40px; height: 40px } .fx-hb:hover { ${paint} }</style><div style="position:relative;width:200px;height:120px;border-radius:22px;background:#ddd"><button class="fx-hb" style="border-radius:${r}px">x</button></div>`;
      document.body.appendChild(host);
    }, [r, paint]);
    const u = await underPointer(p, '.fx-host');
    await p.evaluate(() => document.querySelector('.fx-host').remove());
    check(`fixture: a control painted only under the pointer (${paint.split(':')[0]}), r ${r} in 22 with a 6 px gap, is ${want ? 'accepted' : 'caught'}`, want ? u.pairs > 0 && u.bad.length === 0 : u.bad.some((x) => /^fx-hb .*want 16/.test(x)), JSON.stringify(u));
  }
  /* one under another part of the page is out of reach; one only under a stuck row, which a scroll brings clear of it, is hovered */
  await p.evaluate(() => {
    const host = document.createElement('div'); host.className = 'fx-host';
    const box = (r, more = '') => `<div style="position:relative;width:200px;height:120px;border-radius:22px;background:#ddd"><button class="fx-hb" style="border-radius:${r}px">x</button>${more}</div>`;
    host.innerHTML = `<style>.fx-hb { all: unset; position: absolute; top: 6px; right: 6px; width: 40px; height: 40px } .fx-hb:hover { background: #888 }</style>${box(22, '<div style="position:absolute;inset:0"></div>')}
      <div class="fx-scroll" style="height:200px;overflow:auto"><div style="position:sticky;top:0;height:60px;z-index:1;background:#fff"></div>${box(22)}<div style="height:600px"></div></div>`;
    document.querySelector('.docs__page').prepend(host); host.querySelector('.fx-scroll').scrollTop = 60;
  });
  const u = await underPointer(p, '.fx-host');
  await p.evaluate(() => document.querySelector('.fx-host').remove());
  check('fixture: a control under another part is out of reach, one under a stuck row is scrolled clear and caught', u.marked === 2 && u.covered === 1 && u.pairs === 1 && u.bad.length === 1 && /^fx-hb .*want 16/.test(u.bad[0]), JSON.stringify(u));
  /* one in running text, over two lines, its second line and the middle of its box covered: the first is in reach */
  await p.evaluate(() => {
    const host = document.createElement('div'); host.className = 'fx-host';
    host.innerHTML = `<style>.fx-hb:hover { background: #888 }</style><div style="position:relative;box-sizing:border-box;width:212px;padding:6px;border-radius:22px;background:#ddd;font:16px/18px monospace">
      <span style="display:inline-block;width:120px"></span><span class="fx-hb" role="button" style="border-radius:4px">first second</span><div style="position:absolute;inset:0 auto 0 0;width:122px"></div></div>`;
    document.querySelector('.docs__page').prepend(host);
  });
  const lines = await p.evaluate(() => document.querySelector('.fx-hb').getClientRects().length), l = await underPointer(p, '.fx-host');
  await p.evaluate(() => document.querySelector('.fx-host').remove());
  check('fixture: a control over two lines, only the first of them clear, is hovered there and caught', lines === 2 && l.marked === 1 && l.covered === 0 && l.pairs > 0 && l.bad.length > 0 && l.bad.every((x) => /^fx-hb .*want 1[5-7]/.test(x)), JSON.stringify({ lines, ...l }));
});

/* ---------------------------------------------------------------- every page, two themes, two widths */
for (const [mode, w, h] of WALKS) test(`every page, ${mode} @${w}`, async ({ newPage }) => {
  test.setTimeout(Math.max(5 * 60_000, PAGES.length * 20_000));
  let hovered = 0;
  const p = await newPage({ viewport: { width: w, height: h }, colorScheme: mode });
  let seen = 0;
  for (const page of PAGES) {
    await p.goto('about:blank'); await p.goto(`${pw.GALLERY}/${withQ(`mode=${mode}&rm=1`, PAINT)}#/${page}`);
    /* the page in main (it loads lazily into an empty placeholder): a scan of the frame alone compares little */
    const mounted = await p.waitForFunction(() => document.querySelector('main .docs__page:not([role="alert"])')?.childElementCount > 0, null, { timeout: 10000 }).then(() => true, () => false);
    if (!mounted) { check(`concentric corners · ${page} · ${mode} · ${w}: the page mounted in main within 10 s`, false); continue; }
    await replayed(p); await settle(p);
    const { bad, pairs } = await p.evaluate(scan, { TOL, MIN });
    seen += pairs;
    check(`concentric corners · ${page} · ${mode} · ${w} (${pairs} compared)`, bad.length === 0, bad.slice(0, 5).join(' ;; ') + (bad.length > 5 ? ` … (+${bad.length - 5})` : ''));
    /* in light only: the shapes are the same in dark */
    if (mode === 'light') {
      const u = await underPointer(p); hovered += u.pairs;
      if (u.marked) check(`concentric corners under the pointer · ${page} · ${w} (${u.marked} controls, ${u.covered} out of reach)`, u.bad.length === 0, u.bad.slice(0, 5).join(' ;; '));
      /* the case this pass was written for: the code examples' head buttons (typography) must be reached and compared */
      if (page === 'type') check(`a code block's head button is checked under the pointer · ${w}`, u.seen.some((c) => /^head .*sg-codeblock__button/.test(c)), JSON.stringify(u.seen));
    }
  }
  /* the counts over the whole walk hold only when every page is walked: with E2E_PAGES a single page may have no
     nested corners in view, and then the fixtures above (the scan catches what it is for), each page mounting, and
     the open panels below (each must compare some) stand for them */
  if (!NARROWED) check(`corners were compared · ${mode} · ${w}`, seen > 20, `${seen}`);
  else console.log(`(E2E_PAGES: ${PAGES.join(', ')}) ${seen} pairs compared · ${mode} · ${w}`);
  mkdirSync(tally(), { recursive: true });
  writeFileSync(join(tally(), `${mode}-${w}.json`), JSON.stringify({ seen, hovered }));
});

/* ---------------------------------------------------------------- with panels open */
/* a demo on the page, to find its openers in by role and hook (#39) */
const demo = (p, id) => p.locator(`[data-demo="${id}"]`);
const open = async (newPage, page, name, click, root) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('mode=light&rm=1', PAINT)}#/${page}`);
  await p.waitForSelector('main .docs__page > *'); await settle(p);
  await click(p); await settle(p);
  const { bad, pairs } = await p.evaluate(scan, { TOL, MIN, root });
  check(`concentric corners · ${name} open`, bad.length === 0 && pairs > 0, pairs === 0 ? 'nothing compared' : bad.slice(0, 5).join(' ;; '));
};
test('menu open', ({ newPage }) => open(newPage, 'overlays', 'menu (an item under the pointer)', async (p) => { await hook(demo(p, 'menu-popover'), 'button', 'directions').click(); await settle(p); await p.locator('.sg-portal .sg-menu__item').last().hover(); }, '.sg-portal'));
test('select list open', ({ newPage }) => open(newPage, 'selection', 'select list', (p) => p.locator('.sg-select').first().click(), '.sg-portal'));
test('time panel open', ({ newPage }) => open(newPage, 'selection', 'time panel', (p) => hook(demo(p, 'time'), 'button', 'meet').click(), '.sg-portal'));
/* the date panel's month grid: its bottom corner cells sit in the panel's corners (Calendar-1) */
test('date panel open', ({ newPage }) => open(newPage, 'selection', 'date panel (the month grid)', async (p) => {
  await hook(demo(p, 'date'), 'button', 'birth').click();
  /* open, with the focus in it (the year typed goes there), and still */
  await pw.until(p, () => !!document.activeElement?.closest('.sg-portal'), null, { max: 3000 }); await settle(p);
  await p.keyboard.type('1985');
  /* the type-ahead has moved the focus to the year */
  await pw.until(p, () => !!document.activeElement?.textContent?.includes('1985'), null, { max: 3000 });
  await p.keyboard.press('Enter');
}, '.sg-portal'));
/* the close button in the drawer's corner, painted only under the pointer: 28 − 10 = 18 */
test('drawer open', ({ newPage }) => open(newPage, 'overlays', 'drawer (its close button under the pointer)', async (p) => { await hook(demo(p, 'drawer'), 'button', 'open-filters').click(); await settle(p); await p.locator('.sg-portal .sg-drawer [data-sg-close]').hover(); }, '.sg-portal'));
test('action sheet open', ({ newPage }) => open(newPage, 'overlays', 'action sheet (an action under the pointer)', async (p) => { await hook(demo(p, 'dialogs-sheets'), 'button', 'share-options').click(); await settle(p); await p.locator('.sg-portal .sg-actionsheet__action').last().hover(); }, '.sg-portal'));

/* the counts over the whole walk hold only when every page is walked (E2E_PAGES: see the walks) */
if (!NARROWED) test('the counts over the run', () => {
  let total = 0, hovered = 0;
  const missing = [];
  for (const [mode, w] of WALKS) {
    try { const t = JSON.parse(readFileSync(join(tally(), `${mode}-${w}.json`), 'utf8')); total += t.seen; hovered += t.hovered; } catch { missing.push(`${mode} @${w}`); }
  }
  /* a walk that left no counts fails both: partial totals prove nothing about the run */
  const gap = missing.length ? ` (no counts from the walks ${missing.join(', ')}: they did not end)` : '';
  check('pairs were compared across the run', total > 100 && !missing.length, `${total}${gap}`);
  check('controls were checked under the pointer', hovered > 20 && !missing.length, `${hovered}${gap}`);
});
