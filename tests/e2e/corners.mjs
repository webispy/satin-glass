// Nested corners (design-language.md, 9. 모서리). For each visible box that sits in a corner of a larger painted,
// rounded box, measure the two gaps at that corner and apply the rules in order:
//   1. flush (gap 0): the outer must clip it (overflow hidden / clip) or share its curve
//   2. equal gaps (±2 px) under the outer radius R: radius R − g, at least 4 px (±2 px)
//   3. a gap at or over R, or unequal gaps (one side only, centred): its own role radius — not checked here
//   2's exception: a round button inside a field (clear, open) stays round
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
// usage: node tests/e2e/corners.mjs   (BROWSER=webkit|firefox optional; vite preview on :4173 or E2E_PORT)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
import * as pw from './pw.mjs';
import { PAGES, NARROWED } from './pages.mjs';
import { scan, paints, TOL, MIN } from './corners-scan.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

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
    const err = await el.hover({ timeout: 2000 }).then(() => '', (e) => e.message.split('\n').find((l) => /intercepts|not visible|not stable|outside/.test(l)) || e.message.split('\n')[0]);
    await p.waitForTimeout(120);
    const [over, paint] = await el.evaluate((x, paints) => [x.matches(':hover'), new Function(`return (${paints})`)()(getComputedStyle(x))], paints.toString());
    /* under something else (a closed accordion's panel, a tab panel not shown): out of reach, so no hover to check */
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
let hovered = 0;

/* ---------------------------------------------------------------- fixtures: the check must catch what it is for */
{
  const p = await b.newPage({ viewport: { width: 800, height: 600 } });
  await p.goto(`${pw.GALLERY}/?mode=light#/overview`); await p.waitForTimeout(500);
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
  ok('fixture: R − g is accepted (22 − 6 = 16)', right.bad.length === 0 && right.pairs > 0, JSON.stringify(right));
  ok('fixture: a wrong radius is caught (22 in 22 with a 6 px gap)', wrong.bad.length > 0, JSON.stringify(wrong.bad));
  ok('fixture: a flush square box in an unclipped round box is caught', unclipped.bad.length > 0, JSON.stringify(unclipped.bad));
  ok('fixture: the same box clipped by its parent passes', clippedOk.bad.length === 0, JSON.stringify(clippedOk.bad));
  ok('fixture: unequal gaps (sides only) are left to the role radius', offCentre.bad.length === 0, JSON.stringify(offCentre.bad));
  ok('fixture: a % radius is read as drawn (elliptical: the smaller axis)', pct.bad.length > 0 && /r 9\./.test(pct.bad[0] || ''), JSON.stringify(pct.bad));
  /* a control painted only under the pointer: a wrong radius is caught once hovered, a right one passes */
  for (const [r, want, paint] of [[22, false, 'background: #888'], [16, true, 'background: #888'], [22, false, 'border: 1px solid #888']]) {
    await p.evaluate(([r, paint]) => {
      const host = document.createElement('div'); host.className = 'fx-host'; host.style.cssText = 'position:fixed;left:20px;top:20px;z-index:99999';
      host.innerHTML = `<style>.fx-hb { all: unset; position: absolute; top: 6px; right: 6px; width: 40px; height: 40px } .fx-hb:hover { ${paint} }</style><div style="position:relative;width:200px;height:120px;border-radius:22px;background:#ddd"><button class="fx-hb" style="border-radius:${r}px">x</button></div>`;
      document.body.appendChild(host);
    }, [r, paint]);
    const u = await underPointer(p, '.fx-host');
    await p.evaluate(() => document.querySelector('.fx-host').remove());
    ok(`fixture: a control painted only under the pointer (${paint.split(':')[0]}), r ${r} in 22 with a 6 px gap, is ${want ? 'accepted' : 'caught'}`, want ? u.pairs > 0 && u.bad.length === 0 : u.bad.some((x) => /^fx-hb .*want 16/.test(x)), JSON.stringify(u));
  }
  await p.close();
}

/* ---------------------------------------------------------------- every page, two themes, two widths */
let total = 0;

for (const mode of ['light', 'dark']) for (const [w, h] of [[1280, 900], [390, 844]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, colorScheme: mode });
  let seen = 0;
  for (const page of PAGES) {
    await p.goto(`${pw.GALLERY}/?mode=${mode}&rm=1#/${page}`);
    /* the page in main (it loads lazily into an empty placeholder): a scan of the frame alone compares little */
    const mounted = await p.waitForFunction(() => document.querySelector('main .docs__page')?.childElementCount > 0, null, { timeout: 10000 }).then(() => true, () => false);
    if (!mounted) { ok(`concentric corners · ${page} · ${mode} · ${w}: the page mounted in main within 10 s`, false); continue; }
    await p.waitForTimeout(600);
    const { bad, pairs } = await p.evaluate(scan, { TOL, MIN });
    seen += pairs;
    ok(`concentric corners · ${page} · ${mode} · ${w} (${pairs} compared)`, bad.length === 0, bad.slice(0, 5).join(' ;; ') + (bad.length > 5 ? ` … (+${bad.length - 5})` : ''));
    /* in light only: the shapes are the same in dark */
    if (mode === 'light') {
      const u = await underPointer(p); hovered += u.pairs;
      if (u.marked) ok(`concentric corners under the pointer · ${page} · ${w} (${u.marked} controls, ${u.covered} out of reach)`, u.bad.length === 0, u.bad.slice(0, 5).join(' ;; '));
      /* the case this pass was written for: the code examples' head buttons (typography) must be reached and compared */
      if (page === 'type') ok(`a code block's head button is checked under the pointer · ${w}`, u.seen.some((c) => /^head .*sg-codeblock__button/.test(c)), JSON.stringify(u.seen));
    }
  }
  /* the counts over the whole walk hold only when every page is walked: with E2E_PAGES a single page may have no
     nested corners in view, and then the fixtures above (the scan catches what it is for), each page mounting, and
     the open panels below (each must compare some) stand for them */
  if (!NARROWED) ok(`corners were compared · ${mode} · ${w}`, seen > 20, `${seen}`);
  else console.log(`(E2E_PAGES: ${PAGES.join(', ')}) ${seen} pairs compared · ${mode} · ${w}`);
  total += seen;
  await p.close();
}

/* ---------------------------------------------------------------- with panels open */
{
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const open = async (page, name, click, root) => {
    await p.goto(`${pw.GALLERY}/?mode=light&rm=1#/${page}`); await p.waitForTimeout(600);
    await click(); await p.waitForTimeout(500);
    const { bad, pairs } = await p.evaluate(scan, { TOL, MIN, root });
    ok(`concentric corners · ${name} open`, bad.length === 0 && pairs > 0, pairs === 0 ? 'nothing compared' : bad.slice(0, 5).join(' ;; '));
  };
  await open('overlays', 'menu (an item under the pointer)', async () => { await p.getByRole('button', { name: /길찾기/ }).first().click(); await p.waitForTimeout(400); await p.locator('.sg-portal .sg-menu__item').last().hover(); }, '.sg-portal');
  await open('selection', 'select list', () => p.locator('.sg-select').first().click(), '.sg-portal');
  await open('selection', 'time panel', () => p.getByRole('button', { name: /회의 시작/ }).click(), '.sg-portal');
  /* the date panel's month grid: its bottom corner cells sit in the panel's corners (Calendar-1) */
  await open('selection', 'date panel (the month grid)', async () => { await p.getByRole('button', { name: /^생년월일(?! \()/ }).click(); await p.waitForTimeout(600); await p.keyboard.type('1985'); await p.waitForTimeout(400); await p.keyboard.press('Enter'); }, '.sg-portal');
  /* the close button in the drawer's corner, painted only under the pointer: 28 − 10 = 18 */
  await open('overlays', 'drawer (its close button under the pointer)', async () => { await p.locator('[data-demo="drawer"] button', { hasText: '필터 열기' }).click(); await p.waitForTimeout(600); await p.locator('.sg-portal .sg-drawer [data-sg-close]').hover(); }, '.sg-portal');
  await p.keyboard.press('Escape');
  await open('overlays', 'action sheet (an action under the pointer)', async () => { await p.getByRole('button', { name: /공유 옵션/ }).first().click(); await p.waitForTimeout(500); await p.locator('.sg-portal .sg-actionsheet__action').last().hover(); }, '.sg-portal');
  await p.close();
}
if (!NARROWED) ok('pairs were compared across the run', total > 100, `${total}`);
if (!NARROWED) ok('controls were checked under the pointer', hovered > 20, `${hovered}`);

await b.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
process.exit(failed ? 1 : 0);
