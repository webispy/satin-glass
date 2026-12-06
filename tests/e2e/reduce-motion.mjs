// Reduced motion (the in-app toggle, e.g. for VDI / remote desktop, and the system setting).
// The rule is NOT "everything instant" — a control stepping through several states in a few frames reads as
// stutter. Small state changes slide briefly in one direction with no overshoot and no stretch; anything that
// travels, grows or bounces becomes a fade; the pointer light is off; progress indicators keep moving gently.
// usage: node tests/e2e/reduce-motion.mjs   (BROWSER=webkit|firefox optional; vite preview on :4173 or E2E_PORT)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
import * as pw from './pw.mjs';
const b = await pw[process.env.BROWSER || 'chromium'].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

/* trace a reading every frame for `ms` after `act` runs in the page → [[t, value], …] */
/* 700 ms: long enough to see a calm move come to rest on a slow runner */
const trace = (p, act, read, ms = 700) => p.evaluate(({ act, read, ms }) => new Promise((res) => {
  const a = new Function(`return (${act})`)(), r = new Function(`return (${read})`)();
  const out = []; const t0 = performance.now(); a();
  const f = () => { out.push([performance.now() - t0, r()]); if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(out); };
  requestAnimationFrame(f);
}), { act, read, ms });
/* a calm move: one direction only, never past the end, done within `limit` ms of starting to move (timed from the
   last still frame, not from the click: how soon the first frame comes is the machine's, not the motion's), and at
   rest when the recording ends (its last three frames still), so the last frame is where it went, not where it was.
   A stall in the move (a frame held more than three usual frames: WebKit on a shared CI runner stops drawing for
   60-200 ms around an interaction, #113) hides when the move started or arrived: `stall` says so, and the caller may
   record the move again; the time is judged all the same (a stall never passes a slow move) */
function calm(tr, limit = 300) {
  const v = tr.map(([, x]) => x), end = v[v.length - 1], start = v[0], dir = Math.sign(end - start);
  /* onset: the first frame that moved, which must come within three frames of the action (a late start is not calm,
     it is slow); the travel is then timed from the frame before it */
  const first = v.findIndex((x) => Math.abs(x - start) > 0.5), from = first > 0 ? tr[first - 1][0] : 0;
  let back = 0, past = 0;
  for (let i = 1; i < v.length; i++) { if ((v[i] - v[i - 1]) * dir < -0.3) back++; if ((v[i] - end) * dir > 0.5) past++; }
  const tol = Math.max(0.5, Math.abs(end - start) * 0.01);   /* "arrived" = within 1 % of the distance */
  const at = tr.findIndex(([, x]) => Math.abs(x - end) < tol);
  const done = (at < 0 ? Infinity : tr[at][0]) - from;
  /* the usual frame, from a trace long enough to know it (8 frame intervals or more) */
  const gaps = tr.slice(1).map(([t], i) => t - tr[i][0]), sorted = [...gaps].sort((a, c) => a - c);
  const usual = sorted.length >= 8 ? sorted[Math.floor(sorted.length / 2)] : Infinity;
  const stall = first > 0 && at > 0 && gaps.slice(first - 1, at).some((g) => g > 3 * usual);
  const moved = v.filter((x) => Math.abs(x - start) > 0.5 && Math.abs(x - end) > 0.5).length;
  const rest = v.length >= 3 && Math.abs(v[v.length - 1] - v[v.length - 3]) < 0.3;
  const onset = first < 0 ? Infinity : first;
  return { ok: rest && onset <= 3 && back === 0 && past === 0 && done <= limit, back, past, done: Math.round(done), stall, moved, rest, onset };
}

async function check(label, setup) {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const go = await setup(p);

  await go('navigation');
  /* recorded again (from the first tab) while a stall hides its timing, up to three times; the last is judged as it is */
  let tab, tl, ct;
  for (let tries = 0; tries < 3; tries++) {
    if (tries) { await p.evaluate(() => document.querySelectorAll('.sg-tabbar__bar .sg-tabbar__item')[0].click()); await p.waitForTimeout(500); }
    tab = await trace(p, `() => document.querySelectorAll('.sg-tabbar__bar .sg-tabbar__item')[3].click()`,
      `() => { const i = document.querySelector('.sg-tabbar__indicator'), r = i.getBoundingClientRect(); return [r.left, r.width, new DOMMatrix(getComputedStyle(i).transform).d]; }`);
    tl = tab.map(([t, v]) => [t, v[0]]); ct = calm(tl);
    if (!ct.stall) break;
  }
  const tw = tab.map(([, v]) => v[1]), tsq = tab.map(([, v]) => 1 - v[2]);
  ok(`${label}: tab selection slides briefly, rigid (no stretch, no squash, no overshoot)`, ct.ok && ct.moved >= 2 && Math.max(...tw) - Math.min(...tw) <= 1 && Math.max(...tsq) < 0.001, JSON.stringify({ ...ct, widthRange: +(Math.max(...tw) - Math.min(...tw)).toFixed(2) }));

  await go('inputs');
  /* a real tap: press, release */
  /* pressed where it is drawn: brought into view first, as the page above it may grow */
  const sw = p.locator('.docs__page .sg-switch').first();
  await sw.scrollIntoViewIfNeeded();
  const r = await sw.boundingBox();
  await sw.evaluate((s) => { window.__t = []; const th = s.querySelector('.sg-switch__thumb'), t0 = performance.now(); window.__rec = true;
    const f = () => { const q = th.getBoundingClientRect(); window.__t.push([performance.now() - t0, q.left, q.width]); if (window.__rec) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const t0 = await p.evaluate(() => performance.now());
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(70); await p.mouse.up(); await p.waitForTimeout(500);
  const swt = await p.evaluate(() => { window.__rec = false; return window.__t; });
  void t0;
  const widths = swt.map((f) => f[2]), cs = calm(swt.map(([t, x]) => [t, x]), 600);
  ok(`${label}: switch tap slides once — no widening on press, no back-and-forth`, cs.back === 0 && cs.past === 0 && cs.moved >= 2 && Math.max(...widths) - Math.min(...widths) <= 0.6, JSON.stringify({ ...cs, widthRange: +(Math.max(...widths) - Math.min(...widths)).toFixed(2) }));

  const sl = await trace(p, `() => { const s = document.querySelector('.docs__page .sg-slider'); s.focus(); s.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true })); }`, `() => document.querySelector('.docs__page .sg-slider__thumb').getBoundingClientRect().left`);
  const csl = calm(sl);
  ok(`${label}: slider glides briefly without overshoot`, csl.ok && csl.moved >= 2, JSON.stringify(csl));

  const st = await trace(p, `() => document.querySelector('.docs__page [aria-label$="늘리기"]').click()`, `() => { const s = document.querySelector('.docs__page .sg-stepper__value [data-roll]'); return s ? new DOMMatrix(getComputedStyle(s).transform).f : 0; }`, 250);
  ok(`${label}: stepper number fades (no rolling)`, st.every(([, y]) => Math.abs(y) < 0.5), `max offset ${Math.max(...st.map(([, y]) => Math.abs(y))).toFixed(1)}`);

  await go('overlays');
  const menu = await trace(p, `() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '길찾기').click()`, `() => { const m = document.querySelector('.sg-menu'); return m ? new DOMMatrix(getComputedStyle(m).transform).a * 1000 + Math.round(+getComputedStyle(m).opacity * 100) / 100 : -1; }`, 250);
  const scales = menu.filter(([, v]) => v >= 0).map(([, v]) => Math.floor(v) / 1000), ops = menu.filter(([, v]) => v >= 0).map(([, v]) => v % 1);
  ok(`${label}: menu fades in place (no growing)`, scales.every((s) => Math.abs(s - 1) < 0.005) && ops.some((o) => o > 0.05 && o < 0.95), `scales ${[...new Set(scales)].join(',')}, fading frames ${ops.filter((o) => o > 0.05 && o < 0.95).length}`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  /* sheet: slides up on narrow screens and blooms on wide ones — either way, reduced motion means neither */
  const sheet = await p.evaluate(() => new Promise((res) => {
    let scale = 0, move = 0; const t0 = performance.now();
    [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '장소 편집').click();
    const f = () => { const s = document.querySelector('.sg-sheet'); if (s) { const m = new DOMMatrix(getComputedStyle(s).transform); scale = Math.max(scale, Math.abs(m.a - 1)); move = Math.max(move, Math.abs(m.f)); } if (performance.now() - t0 < 300) requestAnimationFrame(f); else res({ scale: +scale.toFixed(3), move: +move.toFixed(1) }); };
    requestAnimationFrame(f);
  }));
  ok(`${label}: sheet appears in place (no sliding up, no zoom)`, sheet.scale < 0.005 && sheet.move < 0.5, JSON.stringify(sheet));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  /* ---- sweep: while each interaction plays, no element grows, shrinks or travels (except the brief slides above) ---- */
  /* watches the transforms of everything matching `sel` every frame; returns the largest scale deviation and travel */
  const watch = (act, sel, ms = 350) => p.evaluate(({ act, sel, ms }) => new Promise((res) => {
    const a = new Function(`return (${act})`)();
    let scale = 0, move = 0, both = 0; const t0 = performance.now(); a();
    const f = () => {
      for (const e of document.querySelectorAll(sel)) {
        const m = new DOMMatrix(getComputedStyle(e).transform);
        const sc = getComputedStyle(e).scale; const extra = sc && sc !== 'none' ? Math.max(...sc.split(' ').map((x) => Math.abs(+x - 1))) : 0;
        scale = Math.max(scale, Math.abs(m.a - 1), Math.abs(m.d - 1), extra); move = Math.max(move, Math.abs(m.e), Math.abs(m.f));
      }
      both = Math.max(both, document.querySelectorAll('.sg-stepper__value > span:not([style*="display: none"])').length);
      if (performance.now() - t0 < ms) requestAnimationFrame(f); else res({ scale: +scale.toFixed(3), move: +move.toFixed(1), both });
    };
    requestAnimationFrame(f);
  }), { act, sel, ms });
  const still = (r) => r.scale < 0.005 && r.move < 0.5;

  await go('inputs');
  const stp = await watch(`() => document.querySelector('.docs__page [aria-label$="늘리기"]').click()`, '.docs__page .sg-stepper__value > span');
  const visibleNums = await p.locator('.docs__page .sg-stepper__value').first().evaluate((v) => [...v.children].filter((c) => getComputedStyle(c).display !== 'none').length);
  ok(`${label}: stepper — the number just changes (one number, no roll, no cross-fade)`, still(stp) && visibleNums === 1, JSON.stringify({ ...stp, visibleNums }));
  const field = p.locator('.docs__page input.sg-field__input').first();
  await field.fill('');
  const clr = await watch(`() => { const i = document.querySelector('.docs__page input.sg-field__input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, '헤론'); i.dispatchEvent(new Event('input', { bubbles: true })); }`, '.docs__page .sg-field__clear');
  ok(`${label}: text field — the clear button appears without popping`, still(clr), JSON.stringify(clr));
  const can = await watch(`() => document.querySelector('.docs__page .sg-search input').focus()`, '.docs__page .sg-search__cancel');
  ok(`${label}: search field — Cancel appears without sliding`, can.move < 0.5, JSON.stringify(can));
  await p.locator('.docs__page .sg-search input').blur();
  await p.locator('.docs__page .sg-chip').first().scrollIntoViewIfNeeded();
  const chipBox = await p.locator('.docs__page .sg-chip').first().boundingBox();
  await p.mouse.move(chipBox.x + 10, chipBox.y + 10); await p.mouse.down(); await p.waitForTimeout(120);
  const chipS = await p.locator('.docs__page .sg-chip').first().evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
  await p.mouse.up();
  ok(`${label}: chip — no press-in`, Math.abs(chipS - 1) < 0.005, `scale ${chipS}`);
  const thumb = p.locator('.docs__page .sg-slider').first(); await thumb.scrollIntoViewIfNeeded(); const tb2 = await thumb.boundingBox();
  await p.mouse.move(tb2.x + tb2.width / 2, tb2.y + tb2.height / 2); await p.mouse.down(); await p.waitForTimeout(250);
  const held = await thumb.evaluate((s) => ({ scale: getComputedStyle(s.querySelector('.sg-slider__thumb')).scale, bubble: new DOMMatrix(getComputedStyle(s.querySelector('.sg-slider__bubble')).transform).f }));
  await p.mouse.up();
  ok(`${label}: slider — held thumb does not swell, bubble does not rise`, (held.scale === 'none' || Math.abs(parseFloat(held.scale) - 1) < 0.005) && Math.abs(held.bubble) < 0.5, JSON.stringify(held));

  await go('buttons');
  const btn = p.locator('.docs__page .sg-button--filled').first(); await btn.scrollIntoViewIfNeeded(); const bb = await btn.boundingBox();
  await p.mouse.move(bb.x + 10, bb.y + 10); await p.mouse.down(); await p.waitForTimeout(150);
  const bs = await btn.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
  await p.mouse.up();
  ok(`${label}: button — no press-in`, Math.abs(bs - 1) < 0.005, `scale ${bs}`);
  const ld = await watch(`() => [...document.querySelectorAll('.docs__page button')].find((x) => x.textContent.includes('다운로드')).click()`, '.docs__page .sg-button__spinner');
  ok(`${label}: button loading — the spinner fades in (no zoom)`, still(ld), JSON.stringify(ld));

  await go('lists');
  const card = p.locator('.docs__page .sg-card--interactive').first(); await card.scrollIntoViewIfNeeded(); const cb = await card.boundingBox();
  await p.mouse.move(cb.x + 20, cb.y + 20); await p.mouse.down(); await p.waitForTimeout(150);
  const cs2 = await card.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
  await p.mouse.up();
  ok(`${label}: card — no press-in`, Math.abs(cs2 - 1) < 0.005, `scale ${cs2}`);

  await go('navigation');
  const dots = await trace(p, `() => document.querySelectorAll('.docs__page .sg-pagecontrol__dot')[4].click()`, `() => document.querySelectorAll('.docs__page .sg-pagecontrol__dot')[4].getBoundingClientRect().width`);
  const cd = calm(dots);
  ok(`${label}: page control — the dot widens briefly, no overshoot`, cd.ok, JSON.stringify(cd));
  const tabIcon = p.locator('.sg-tabbar__item').nth(1); await tabIcon.scrollIntoViewIfNeeded(); const ti = await tabIcon.boundingBox();
  await p.mouse.move(ti.x + ti.width / 2, ti.y + ti.height / 2); await p.mouse.down(); await p.waitForTimeout(150);
  const tis = await tabIcon.locator('.sg-tabbar__icon').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
  await p.mouse.up();
  ok(`${label}: tab bar — the icon does not press in`, Math.abs(tis - 1) < 0.005, `scale ${tis}`);

  await go('motion');
  /* the demo's count starts at 0, with no badge: the first press brings the badge (a fade, no pop), the second changes
     it (at once). Every frame for 350 ms: whether the badge is there, its text, the lowest and last opacity, and any
     scale or offset; a sampler that finds no badge must fail, not pass as "still". The fade is also read from the
     badge's animations right after the press (React renders a click's update, and runs its layout effects, in a
     microtask after click() returns), not from the sampled frames: on a slow runner the first frame can come after
     most of the 140 ms fade, so a sampled middle is not there to see (tests/e2e/FLAKES.md) */
  const badgeFrames = () => p.evaluate(async () => {
    const col = document.querySelector('.grid--3 > *:nth-child(2)');
    col.querySelector('[aria-label$="개수"] [aria-label$="늘리기"]').click();
    await Promise.resolve();
    const b0 = col.querySelector('.sg-badge');
    /* each animation as its properties' values, keyframe by keyframe ("opacity 0 → opacity 1"), and its delay and
       duration: a fade that starts late, or skips most of its way with a negative delay, is not one to see; a scale,
       translate or transform beside the opacity is a pop */
    const anims = (b0 ? b0.getAnimations() : []).map((a) => {
      const t = a.effect.getTiming();
      const kf = a.effect.getKeyframes().map((k) => Object.entries(k).filter(([n]) => !['offset', 'computedOffset', 'easing', 'composite'].includes(n))
        .map(([n, v]) => `${n} ${v}`).join(', ')).join(' → ');
      return `${kf} (${t.delay} + ${t.duration} ms)`;
    });
    return new Promise((res) => {
    let frames = 0, found = 0, min = 1, last = null, text = null, scale = 0, move = 0; const t0 = performance.now();
    const f = () => {
      frames++;
      const e = col.querySelector('.sg-badge');
      if (e) {
        found++; text = e.textContent;
        const cs = getComputedStyle(e), m = new DOMMatrix(cs.transform);
        last = +cs.opacity; min = Math.min(min, last);
        const sc = cs.scale && cs.scale !== 'none' ? cs.scale.split(' ').map(Number) : [1];
        scale = Math.max(scale, Math.abs(m.a - 1), Math.abs(m.d - 1), ...sc.map((v) => Math.abs(v - 1)));
        const tr = cs.translate && cs.translate !== 'none' ? cs.translate.split(' ').map(parseFloat) : [0];
        move = Math.max(move, Math.abs(m.e), Math.abs(m.f), ...tr.map(Math.abs));
      }
      if (performance.now() - t0 < 350) requestAnimationFrame(f); else res({ anims, frames, found, text, min: +min.toFixed(2), last, scale: +scale.toFixed(3), move: +move.toFixed(1) });
    };
    requestAnimationFrame(f);
    });
  });
  const arr = await badgeFrames();
  ok(`${label}: badge — it arrives with a fade (0 → 1), no pop`, arr.found === arr.frames && arr.text === '1' && /^opacity 0 → opacity 1 \(0 \+ (\d+) ms\)$/.test(arr.anims.join()) && +arr.anims[0].match(/(\d+) ms/)[1] >= 100 && arr.last === 1 && arr.scale < 0.005 && arr.move < 0.5, JSON.stringify(arr));
  const bdg = await badgeFrames();
  ok(`${label}: badge — the count changes at once, without a bump or a fade`, bdg.found === bdg.frames && bdg.text === '2' && bdg.anims.length === 0 && bdg.min === 1 && bdg.scale < 0.005 && bdg.move < 0.5, JSON.stringify(bdg));

  await go('overlays');
  const dlg = await watch(`() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '장소 삭제…').click()`, '.sg-dialog', 300);
  ok(`${label}: dialog — fades in place (no zoom)`, still(dlg), JSON.stringify(dlg));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const as = await watch(`() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '공유 옵션…').click()`, '.sg-actionsheet', 300);
  ok(`${label}: action sheet — fades in place (no rising)`, still(as), JSON.stringify(as));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const ts = await watch(`() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '토스트').click()`, '.sg-toast', 300);
  ok(`${label}: toast — fades in place (no drop, no zoom)`, still(ts), JSON.stringify(ts));
  const ph = p.getByRole('button', { name: '노을 사진' }); await ph.scrollIntoViewIfNeeded(); const pb = await ph.boundingBox();
  await p.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2); await p.mouse.down(); await p.waitForTimeout(470);
  const lift = await watch(`() => {}`, '.sg-lift', 250);
  await p.mouse.up(); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok(`${label}: context menu — the item does not lift (no zoom)`, still(lift), JSON.stringify(lift));

  await go('selection');
  const sel = await watch(`() => document.querySelectorAll('[role=combobox]')[0].click()`, '.sg-listbox', 300);
  ok(`${label}: select — the list fades in place (no blooming)`, still(sel), JSON.stringify(sel));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const tickDraw = await trace(p, `() => document.querySelectorAll('.sg-check__input')[6].click()`, `() => parseFloat(getComputedStyle(document.querySelectorAll('.sg-check__tick')[6]).strokeDashoffset)`, 300);
  ok(`${label}: checkbox — the tick appears without drawing`, tickDraw.every(([, x]) => x === 0), `dashoffsets ${[...new Set(tickDraw.map(([, x]) => x))].slice(0, 4)}`);
  const dot = await watch(`() => document.querySelectorAll('.sg-check--radio .sg-check__input')[1].click()`, '.sg-check--radio .sg-check__dot', 300);
  ok(`${label}: radio — the dot appears without growing`, dot.scale < 0.005, JSON.stringify(dot));
  await p.getByRole('button', { name: /방문 날짜/ }).click(); await p.waitForTimeout(400);
  const cal = await watch(`() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }))`, '.sg-datepicker-panel .sg-calendar__body', 350);
  ok(`${label}: calendar — the next month fades in (no sliding)`, still(cal), JSON.stringify(cal));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  await go('display');
  const th = p.locator('[data-demo=media] button').nth(0); await th.scrollIntoViewIfNeeded();
  const mv = await watch(`() => document.querySelectorAll('[data-demo=media] button')[0].click()`, '.sg-media [data-sg-slide="0"] .sg-media__dismiss', 300);
  ok(`${label}: media viewer — opens with a fade, in place (no zoom from the thumbnail)`, still(mv), JSON.stringify(mv));
  const pg = await trace(p, `() => document.querySelector('.sg-media').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))`, `() => new DOMMatrix(getComputedStyle(document.querySelector('.sg-media__track')).transform).e`, 300);
  const pv = [...new Set(pg.map(([, x]) => Math.round(x)))];
  ok(`${label}: media viewer — the next photo appears without sliding`, pv.length <= 2, `track positions ${pv.join(', ')}`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  const skAnim = await p.evaluate(() => { const e = document.querySelector('.sg-skeleton'); return e ? [getComputedStyle(e).animationName, getComputedStyle(e, '::after').animationName] : null; });
  ok(`${label}: skeleton — breathes instead of a moving band`, !skAnim || (skAnim[0].includes('breathe') && skAnim[1] === 'none'), JSON.stringify(skAnim));

  await go('dashboard');
  const tp = await watch(`() => [...document.querySelectorAll('[data-demo=dashboard] [role=tab]')].find((t) => t.textContent.includes('상품')).click()`, '.sg-tabs__panel', 300);
  ok(`${label}: tabs — the new panel fades in place (no slide)`, still(tp), JSON.stringify(tp));
  await go('charts');
  const draw = await trace(p, `() => {}`, `() => [...document.querySelectorAll('.sg-chart__line[data-draw]')].map((l) => parseFloat(getComputedStyle(l).strokeDashoffset) || 0).reduce((a, b) => Math.max(a, b), 0)`, 200);
  const bars = await watch(`() => {}`, '.sg-chart__bar', 200);
  const ring = await watch(`() => {}`, '.sg-donut g[data-rings]', 200);
  ok(`${label}: charts — lines are simply there (no drawing in), bars do not rise, the donut does not turn`, draw.every(([, v]) => v === 0) && still(bars) && still(ring), JSON.stringify({ draw: Math.max(...draw.map(([, v]) => v)), bars, ring }));
  await go('display');
  await p.locator('[data-demo=accordion]').scrollIntoViewIfNeeded();
  const acc = await trace(p, `() => document.querySelectorAll('[data-demo=accordion] .sg-accordion__trigger')[1].click()`, `() => Math.round(document.querySelectorAll('[data-demo=accordion] .sg-accordion__region')[1].getBoundingClientRect().height)`, 300);
  const hs = [...new Set(acc.map(([, h]) => h))];
  ok(`${label}: accordion — the section opens at once (no unfolding)`, hs.length <= 2, `heights ${hs.join(' → ')}`);

  await go('material');
  for (let i = 0; i < 8; i++) { await p.mouse.move(400 + i * 30, 400); await p.waitForTimeout(16); }
  const hk = await p.locator('.docs__page .sg-glass').first().evaluate((e) => ({ k: getComputedStyle(e).getPropertyValue('--sg-hk') || '0', shown: getComputedStyle(e, '::after').display }));
  ok(`${label}: no pointer light`, +hk.k === 0 || hk.shown === 'none', JSON.stringify(hk));

  await go('lists');
  const sp = await p.locator('.sg-spinner').first().evaluate((e) => ({ dur: getComputedStyle(e).animationDuration, iter: getComputedStyle(e).animationIterationCount }));
  ok(`${label}: spinner keeps turning, slowly`, parseFloat(sp.dur) >= 1 && sp.iter === 'infinite', JSON.stringify(sp));
  await p.close();
}

/* SANITY=1: run the same checks with motion NOT reduced — most should fail, proving the checks see motion */
if (process.env.SANITY) {
  await check('not reduced (sanity: expect FAILs)', async (p) => async (id) => { await p.goto(`${pw.GALLERY}/#/${id}`); await p.waitForTimeout(600); });
  await b.close(); process.exit(0);
}
await check('in-app toggle', async (p) => {
  await p.goto(`${pw.GALLERY}/#/overview`); await p.waitForTimeout(500);
  /* the settings sit behind their button in the site's header: the switch in its popover */
  await p.locator('.docs__settings-btn').click(); await p.waitForTimeout(400);
  await p.locator('.sg-popover').getByRole('switch', { name: '동작 줄이기' }).click();
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  /* the docs keep this in React state: navigate inside the app */
  return async (id) => { await p.evaluate((h) => { location.hash = h; }, `#/${id}`); await p.waitForTimeout(600); };
});
await check('system setting', async (p) => {
  await p.emulateMedia({ reducedMotion: 'reduce' });
  return async (id) => { await p.goto(`${pw.GALLERY}/#/${id}`); await p.waitForTimeout(600); };
});

/* control: without reduced motion the same tab tap stretches (so the rigidity check above means something) */
{
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/#/navigation`); await p.waitForTimeout(700);
  const w = await trace(p, `() => document.querySelectorAll('.sg-tabbar__bar .sg-tabbar__item')[3].click()`, `() => document.querySelector('.sg-tabbar__indicator').getBoundingClientRect().width`);
  ok('control: without reduced motion the tab drop stretches', Math.max(...w.map(([, x]) => x)) - w[0][1] > 15, `stretch ${(Math.max(...w.map(([, x]) => x)) - w[0][1]).toFixed(0)} px`);
  await p.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
await b.close();
process.exitCode = failed ? 1 : 0;
