// Large-title app bar, breadcrumbs, skeleton and media viewer in a real browser.
// usage: node tests/e2e/display.mjs   (BROWSER=webkit|firefox optional; vite preview on :4173 or E2E_PORT; Q for settings)
// covers: layout, navigation   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
import * as pw from './pw.mjs';
import { motions, springDuration } from '../../packages/core/dist/index.js';
const engine = process.env.BROWSER || 'chromium', Q = process.env.Q || '';
/* how long the personality's smooth spring (the viewer's paging) takes to settle, from the tokens */
const smoothMs = springDuration(motions[/motion=(\w+)/.exec(Q)?.[1] ?? 'lively'].smooth);
const reduced = /rm=1/.test(Q);
/* WebKit's Tab skips buttons unless Alt is held (its default setting) */
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
const b = await pw[engine].launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
const errs = [];
/* every page the suite opens (the touch checks open a second one) */
const listen = (page) => {
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && (m.location()?.url ?? '').includes('localhost')) errs.push(m.text()); });
};
listen(p);
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const go = async (id) => { await p.goto(`${pw.GALLERY}/${Q}#/${id}`); await p.waitForTimeout(700); };
const page = p.locator('.docs__page');
/* record `read` every frame while `act` runs */
const frames = (act, read, ms = 500) => p.evaluate(({ act, read, ms }) => new Promise((res) => {
  const a = new Function(`return (${act})`)(), r = new Function(`return (${read})`)();
  const out = []; const t0 = performance.now(); a();
  const f = () => { out.push(r()); if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(out); };
  requestAnimationFrame(f);
}), { act, read, ms });

await go('display');

/* ---------------------------------------------------------------- large title */
{
  const sc = p.locator('[data-scroll=largetitle]');
  await sc.scrollIntoViewIfNeeded();
  const read = () => sc.evaluate((e) => {
    const h = e.querySelector('.sg-appbar'), small = h.querySelector('.sg-appbar__title'), large = e.querySelector('.sg-appbar__large');
    return { small: +getComputedStyle(small).opacity, rise: new DOMMatrix(getComputedStyle(small).transform).f, large: +getComputedStyle(large).opacity, top: h.hasAttribute('data-at-top'), collapsed: h.hasAttribute('data-collapsed') };
  });
  const steps = [];
  for (const y of [0, 10, 20, 28, 36, 44, 52, 70, 140]) {
    /* the scroll is handled with the next frame (Firefox dispatches scroll events then): read two frames later, not after a
       fixed pause that a loaded machine overruns */
    await sc.evaluate((e, y) => new Promise((res) => { e.scrollTop = y; requestAnimationFrame(() => requestAnimationFrame(res)); }), y);
    steps.push(await read());
  }
  const s0 = steps[0], sN = steps[steps.length - 1];
  const smallUp = steps.every((s, i) => i === 0 || s.small >= steps[i - 1].small - 0.001), largeDown = steps.every((s, i) => i === 0 || s.large <= steps[i - 1].large + 0.001);
  const between = steps.filter((s) => s.small > 0.02 && s.small < 0.98).length;
  ok('large title: at the top the bar shows no title and is see-through', s0.small === 0 && s0.large === 1 && s0.top, JSON.stringify(s0));
  ok('large title: the hand-over follows the scroll — small title rises in step by step, large one fades', smallUp && largeDown && between >= 2, steps.map((s) => s.small.toFixed(2)).join(' '));
  ok('large title: scrolled past, the bar holds the title and the glass', sN.small === 1 && sN.large < 0.05 && !sN.top && sN.collapsed, JSON.stringify(sN));
  const mid = steps.find((s) => s.small > 0.1 && s.small < 0.9);
  ok(reduced ? 'large title (reduced motion): the small title only fades (no rising)' : 'large title: the small title rises into place while it fades in', mid && (reduced ? Math.abs(mid.rise) < 0.01 : mid.rise > 0.3), JSON.stringify(mid));
  await sc.evaluate((e) => new Promise((res) => { e.scrollTop = 0; requestAnimationFrame(() => requestAnimationFrame(res)); }));
  ok('large title: back at the top, it is the large title again', (await read()).small === 0);
  /* one heading, at the demo's level; the large copy is hidden and not a heading (#303) */
  const h1 = await sc.evaluate((e) => [...e.querySelectorAll('h1, h2, h3, h4, h5, h6')].filter((x) => !x.closest('[aria-hidden="true"]')).map((x) => x.tagName + ':' + x.textContent));
  const largeCopy = await sc.evaluate((e) => { const l = e.querySelector('.sg-appbar__large'); return l && [l.tagName, l.getAttribute('aria-hidden')].join(':'); });
  ok('large title: screen readers hear the title once (the large copy is hidden)', h1.length === 1 && largeCopy === 'DIV:true', `${h1.join(', ')} / ${largeCopy}`);
  /* a title too long for the bar ends in an ellipsis between the buttons (it used to draw over them); a short one is
     centred on the bar */
  const fit = await sc.evaluate((e) => {
    const bar = e.querySelector('.sg-appbar__bar'), t = bar.querySelector('.sg-appbar__title'), was = t.textContent;
    const box = (x) => x.getBoundingClientRect(), lead = box(bar.querySelector('.sg-appbar__leading > *')), trail = box(bar.querySelector('.sg-appbar__trailing > *'));
    const b = box(bar), short = box(t), centred = Math.abs((short.left + short.right) / 2 - (b.left + b.right) / 2);
    t.textContent = 'Weekend day trips near Seoul: every walking route we have saved';
    const r = box(t), out = { centred: +centred.toFixed(1), gaps: [+(r.left - lead.right).toFixed(1), +(trail.left - r.right).toFixed(1)], cut: t.scrollWidth > t.clientWidth };
    t.textContent = was;
    return out;
  });
  ok('app bar: a short title is centred; a long one ends in an ellipsis between the buttons', fit.centred < 1 && fit.gaps.every((g) => g >= 0) && fit.cut, JSON.stringify(fit));
}

/* ---------------------------------------------------------------- breadcrumbs */
{
  const nav = p.getByRole('navigation', { name: '긴 경로' });
  await nav.scrollIntoViewIfNeeded();
  ok('breadcrumbs: the current page ends the trail and is not a link', (await nav.locator('[aria-current=page]').textContent()) === '가을 산책 코스 최종본' && (await nav.locator('[aria-current=page]').evaluate((e) => e.tagName)) === 'SPAN');
  const more = nav.getByRole('button', { name: '숨은 단계 보기' });
  await more.click(); await p.waitForTimeout(400);
  const items = await p.getByRole('menu').getByRole('menuitem').allTextContents();
  ok('breadcrumbs: "…" opens a menu of the folded levels', items.join('|') === '문서|2026|여행 계획', items.join('|'));
  /* only the first folded level has an icon: the others keep its room, so the names start on one line */
  const starts = await p.getByRole('menu').locator('.sg-menu__item-label').evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().left)));
  ok('breadcrumbs: in the menu, the folded levels\' names line up, with or without an icon', new Set(starts).size === 1, starts.join(' '));
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(450);
  const toasted = await p.locator('.sg-toast').filter({ hasText: '2026' }).count();
  ok('breadcrumbs: choosing a folded level from the keyboard goes there; focus comes back to "…"', toasted === 1 && await more.evaluate((e) => e === document.activeElement), `toast ${toasted}`);
  const narrow = p.getByRole('navigation', { name: '좁은 경로' });
  const fit = await narrow.evaluate((n) => { const box = n.parentElement.getBoundingClientRect(); return [...n.querySelectorAll('.sg-crumb__item')].every((i) => { const r = i.getBoundingClientRect(); return r.right <= box.right + 0.5 && r.left >= box.left - 0.5; }) && [...n.querySelectorAll('.sg-crumb__label')].some((l) => l.scrollWidth > l.clientWidth); });
  ok('breadcrumbs (narrow): every level stays inside, truncated with an ellipsis', fit);
  const untitled = await narrow.evaluate((n) => [...n.querySelectorAll('.sg-crumb__item')].filter((i) => { const l = i.querySelector('.sg-crumb__label'); return l.scrollWidth > l.clientWidth && i.title !== l.textContent; }).map((i) => i.textContent));
  ok('breadcrumbs (narrow, docs): every level cut short has its full name as its title', untitled.length === 0, untitled.join(' | '));
  await p.keyboard.press('Tab');
}

/* ---------------------------------------------------------------- skeleton */
{
  const btn = page.getByRole('button', { name: '다시 불러오기' });
  await btn.scrollIntoViewIfNeeded(); await btn.click(); await p.waitForTimeout(100);
  const busy = await page.locator('[aria-busy=true]').count();
  /* the light band: position (relative to each element's width) of two skeletons of different widths */
  const sweep = await frames('() => {}', `() => [...document.querySelectorAll('[data-demo=skeleton] .sg-skeleton')].slice(0, 2).map((e) => { const m = new DOMMatrix(getComputedStyle(e, '::after').transform); return m.e / e.offsetWidth; })`, 1700);   /* a whole 1.6 s cycle: the band rests at the end of each pass */
  const xs = sweep.map((v) => v[0]), moving = new Set(xs.map((x) => x.toFixed(2))).size;
  const inStep = sweep.every(([a, c]) => Math.abs(a - c) < 0.02);
  const anim = await page.locator('.sg-skeleton').first().evaluate((e) => getComputedStyle(e).animationName);
  if (reduced) ok('skeleton (reduced motion): no moving band; the placeholders breathe instead', moving <= 1 && anim.includes('breathe'), `band positions ${moving}, animation ${anim}`);
  else ok('skeleton: one band of light sweeps every placeholder in step', moving > 10 && inStep, `positions ${moving}, in step ${inStep}`);
  const hidden = await page.locator('.sg-skeleton, .sg-skeleton-lines').evaluateAll((xs) => xs.every((x) => x.closest('[aria-hidden=true]')));
  ok('skeleton: placeholders are hidden from screen readers; the region is aria-busy', hidden && busy === 1);
  await p.waitForTimeout(2000);
  ok('skeleton: content replaces it when loaded', (await page.locator('[data-demo=skeleton] .sg-avatar').count()) === 3 && (await page.locator('[aria-busy=true]').count()) === 0);
}

/* ---------------------------------------------------------------- media viewer */
{
  const thumb = p.locator('[data-demo=media] button').nth(1);   /* (by role it is hidden while the modal is open, as it should be) */
  await thumb.scrollIntoViewIfNeeded(); await p.waitForTimeout(200);
  const tr = await thumb.boundingBox();
  const dlg = p.getByRole('dialog', { name: '사진 보기' });
  const READ_LAYER = `() => { const l = document.querySelector('.sg-media [data-sg-slide="1"] .sg-media__dismiss'); if (!l) return null; const m = new DOMMatrix(getComputedStyle(l).transform), o = +getComputedStyle(l).opacity; return [m.a, m.e, m.f, o]; }`;
  if (reduced) {
    const got = (await frames(`() => document.querySelectorAll('[data-demo=media] button')[1].click()`, READ_LAYER, 700)).filter(Boolean);
    ok('viewer (reduced motion): opens with a fade, in place (no zoom from the thumbnail)', got.every(([a, e, f]) => Math.abs(a - 1) < 0.001 && Math.abs(e) < 0.5 && Math.abs(f) < 0.5), JSON.stringify(got.slice(0, 2)));
  } else {
    /* the photo's opening is caught as it is made and held at chosen times (on a CI runner's WebKit the first frame
       came with it half grown) */
    const open = await p.evaluate(async ({ SCRUB, READ_LAYER }) => {
      const scrub = new Function(`return ${SCRUB}`)(), read = new Function(`return (${READ_LAYER})`)();
      const made = [], animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const a = animate.apply(this, args);
        if (this.matches?.('.sg-media [data-sg-slide="1"] .sg-media__dismiss') && args[0]?.some?.((k) => k.transform)) { a.pause(); made.push(a); }
        return a;
      };
      try {
        document.querySelectorAll('[data-demo=media] button')[1].click();
        const t0 = performance.now();
        while (!made.length && performance.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 10));
        if (!made.length) return { missed: true };
        return { xs: scrub(made, read, Array.from({ length: 21 }, (_, i) => i / 20)) };
      } finally { Element.prototype.animate = animate; made.forEach((a) => a.playState === 'paused' && a.play()); }
    }, { SCRUB: pw.SCRUB, READ_LAYER });
    const got = (open.xs ?? []).filter(Boolean), first = got[0] ?? [];
    /* below half size, through sizes in between (not held small and then snapped), to full size */
    const grows = got.some(([a]) => a < 0.5) && got.some(([a]) => a > first[0] + 0.1 && a < 0.95) && Math.abs(got.at(-1)[0] - 1) < 0.01;
    ok('viewer: opens out of its thumbnail (starts small, near the thumbnail, grows to full size)',
      !open.missed && grows && first[0] < 0.6 && Math.abs(first[1] - (tr.x + tr.width / 2 - 640)) < 80,
      open.missed ? 'no opening on the photo within 3 s' : `first ${first?.map((x) => x.toFixed(2))}, last ${got.at(-1)?.map((x) => x.toFixed(2))}`);
  }
  await p.waitForTimeout(300);
  ok('viewer: a modal dialog; focus on Close; the page behind cannot scroll; the thumbnail is hidden (the photo has left it)',
    (await dlg.count()) === 1 && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === '닫기'
    && (await p.evaluate(() => getComputedStyle(document.body).overflow)) === 'hidden' && (await thumb.evaluate((e) => getComputedStyle(e).visibility)) === 'hidden');
  /* its controls draw the viewer's own (dark) focus ring, not the page's (#150): the outline is declared again where
     the viewer sets its theme, so its var() reads the viewer's ring */
  {
    const r = await p.evaluate(() => { const s = document.createElement('span'); s.style.cssText = 'outline: var(--sg-focus-outline); color: var(--sg-focus-ring)'; document.activeElement.after(s); const c = getComputedStyle(s), out = [c.outlineColor, c.color, document.querySelector('.sg-media').dataset.sgTheme]; s.remove(); return out; });
    ok('viewer: its focus ring is its own theme\'s ring', r[0] === r[1], JSON.stringify(r));
  }
  ok('viewer: counter and caption', (await dlg.locator('.sg-media__count').textContent()) === '2 / 6' && (await dlg.locator('.sg-media__caption').textContent()).includes('세로'));
  /* the side buttons stand as far from the screen's edges as the top bar's (12 px, a floating bar's inset) */
  {
    const g = await p.evaluate(() => { const r = (s) => document.querySelector(`.sg-media ${s}`).getBoundingClientRect(), w = document.documentElement.clientWidth;
      return { prev: Math.round(r('.sg-media__nav--prev').left), next: Math.round(w - r('.sg-media__nav--next').right), close: Math.round(w - r('.sg-media__actions').right) }; });
    ok('viewer: the side buttons are as far from the edges as the top bar\'s', g.prev === g.close && g.next === g.close, JSON.stringify(g));
  }
  /* a button over the photo with keyboard focus (#286): an opaque plate (the theme's raised ground, no blur or light)
     under a ring drawn 2 px inside its edge, at least 3:1 whatever the photo is */
  {
    /* forward from Close (Shift+Tab would wrap through the focus trap, a scripted focus that WebKit does not show) */
    for (let i = 0; i < 8 && !(await p.evaluate(() => document.activeElement?.classList.contains('sg-media__nav--prev'))); i++) await p.keyboard.press('Tab');
    await p.waitForTimeout(50);
    const f = await p.evaluate(() => {
      const a = document.activeElement, c = getComputedStyle(a), s = document.createElement('span');
      s.style.background = 'var(--sg-bg-elevated)'; a.after(s); const plate = getComputedStyle(s).backgroundColor; s.remove();
      const lum = (x) => { const [r, g, b] = x.match(/[\d.]+/g).slice(0, 3).map((v) => { v = +v / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const [hi, lo] = [lum(c.outlineColor), lum(c.backgroundColor)].sort((m, n) => n - m);
      return { prev: a.classList.contains('sg-media__nav--prev'), fv: a.matches(':focus-visible'), bg: c.backgroundColor, plate, image: c.backgroundImage, blur: c.backdropFilter,
        offset: c.outlineOffset, ring: `${c.outlineStyle} ${c.outlineWidth}`, opacity: c.opacity, light: getComputedStyle(a, '::after').opacity, contrast: +((hi + 0.05) / (lo + 0.05)).toFixed(2) };
    });
    ok('viewer: a side button with keyboard focus is an opaque plate under an inset ring, 3:1 or more over any photo (#286)',
      f.prev && f.fv && f.bg === f.plate && f.image === 'none' && f.blur === 'none' && f.offset === '-4px' && f.ring === 'solid 2px' && f.opacity === '1' && f.light === '0' && f.contrast >= 3, JSON.stringify(f));
    /* with the chrome hidden (a tap on the photo), Tab shows the top bar at once, not fading in under Close's ring */
    await p.evaluate(() => {   /* a touch tap (a mouse click keeps the bars), with focus on the viewer itself */
      document.querySelector('.sg-media').focus();
      const st = document.querySelector('.sg-media__stage'), o = { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: 640, clientY: 400 };
      st.dispatchEvent(new PointerEvent('pointerdown', o)); st.dispatchEvent(new PointerEvent('pointerup', o));
    });
    await p.waitForTimeout(700);
    const hidden = await p.evaluate(() => document.querySelector('.sg-media').dataset.chrome);
    await p.keyboard.press('Tab');
    const bar = await p.evaluate(() => new Promise((res) => requestAnimationFrame(() => res([document.activeElement?.getAttribute('aria-label'), +getComputedStyle(document.querySelector('.sg-media__bar')).opacity]))));
    ok('viewer: from hidden chrome, Tab shows the top bar at once under the focused button\'s ring (#286)', hidden === 'hidden' && bar[0] === '닫기' && bar[1] === 1, JSON.stringify({ hidden, bar }));
  }
  /* paging */
  const trackX = () => p.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.sg-media__track')).transform).e);
  const x0 = await trackX();
  /* one trace from the key until the track has rested on the next photo (three frames within 0.5 px of it; the
     paging spring snaps exactly onto it when it settles), at most 3 s. Its length is taken on the spring's own clock:
     the frame gaps, each at most 50 ms as loop() advances a spring (motion.ts), so a runner that draws slowly does not
     lengthen it, and a spring made slower still does. It may take a quarter longer than the smooth spring's settling
     time in the tokens (644 ms when lively; the JS spring rests within 0.5 px a little after the CSS curve's end).
     With reduced motion the photo is there within two frames */
  const target = x0 - (1280 + 24);
  const paging = await p.evaluate((target) => new Promise((res) => {
    const x = () => new DOMMatrix(getComputedStyle(document.querySelector('.sg-media__track')).transform).e;
    const out = []; let last = performance.now(), clock = 0, near = 0; const t0 = last;
    document.querySelector('.sg-media').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const f = (now) => {
      clock += Math.min(50, now - last); last = now;
      const v = x(); out.push([clock, v]);
      near = Math.abs(v - target) < 0.5 ? near + 1 : 0;
      if (near >= 3 || now - t0 > 3000) res({ out, arrived: near >= 3 ? out[out.length - 3] : null }); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }), target);
  const slide = paging.out.map(([, v]) => v);
  const mids = slide.filter((x) => Math.abs(x - x0) > 2 && Math.abs(x - target) > 2).length;
  const at = paging.arrived ? slide.indexOf(paging.arrived[1]) : -1, took = paging.arrived ? paging.arrived[0] : Infinity;
  ok(reduced ? 'viewer (reduced motion): → shows the next photo without sliding' : 'viewer: → slides to the next photo',
    (await dlg.locator('.sg-media__count').textContent()) === '3 / 6' && !!paging.arrived && (reduced ? mids === 0 && at <= 1 : mids >= 3 && took <= smoothMs * 1.25),
    `in-between frames ${mids}, ${paging.arrived ? `at the next photo after ${took.toFixed(0)} ms of spring time (limit ${(smoothMs * 1.25).toFixed(0)}; frame ${at + 1})` : `not at rest on it after 3 s (${(slide[slide.length - 1] - target).toFixed(1)} px off)`}, counter ${await dlg.locator('.sg-media__count').textContent()}`);
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(600);
  /* swipe with the mouse */
  await p.mouse.move(900, 450); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(900 - i * 50, 452); await p.waitForTimeout(16); }
  await p.mouse.up(); await p.waitForTimeout(700);
  ok('viewer: a swipe left goes to the next photo', (await dlg.locator('.sg-media__count').textContent()) === '3 / 6');
  await p.mouse.move(500, 450); await p.mouse.down();
  for (let i = 1; i <= 6; i++) { await p.mouse.move(500 + i * 25, 450); await p.waitForTimeout(40); }
  await p.waitForTimeout(150); await p.mouse.up(); await p.waitForTimeout(700);
  ok('viewer: a short drag, held and let go, springs back to the same photo', (await dlg.locator('.sg-media__count').textContent()) === '3 / 6' && Math.abs((await trackX()) + 2 * 1304) < 1);
  await p.keyboard.press('End'); await p.waitForTimeout(600);
  await p.mouse.move(800, 450); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(800 - i * 50, 450); await p.waitForTimeout(16); }
  const pulled = await trackX();
  await p.mouse.up(); await p.waitForTimeout(800);
  ok('viewer: past the last photo the strip resists (rubber band) and settles back', (await dlg.locator('.sg-media__count').textContent()) === '6 / 6' && pulled > -5 * 1304 - 400 * 0.5 && pulled < -5 * 1304 && Math.abs((await trackX()) + 5 * 1304) < 1, `pulled ${(pulled + 5 * 1304).toFixed(0)} px`);
  ok('viewer: Next is disabled on the last photo', await dlg.getByRole('button', { name: '다음 사진' }).isDisabled());
  await p.keyboard.press('Home'); await p.waitForTimeout(600);
  /* zoom */
  const zoom = () => p.evaluate(() => { const f = document.querySelector('.sg-media [data-sg-slide="0"] .sg-media__frame'); const m = new DOMMatrix(getComputedStyle(f).transform); return { s: m.a, x: m.e, y: m.f }; });
  await p.mouse.dblclick(800, 400); await p.waitForTimeout(700);
  const z1 = await zoom();
  ok('viewer: double-click zooms in at that point', Math.abs(z1.s - 2.5) < 0.02 && z1.x < -50, JSON.stringify(z1));
  await p.mouse.move(800, 400); await p.mouse.down();
  for (let i = 1; i <= 6; i++) { await p.mouse.move(800 + i * 30, 400 + i * 10); await p.waitForTimeout(16); }
  await p.mouse.up(); await p.waitForTimeout(700);
  const z2 = await zoom();
  ok('viewer: zoomed in, a drag pans the photo (and does not page)', z2.x > z1.x + 60 && (await dlg.locator('.sg-media__count').textContent()) === '1 / 6', `x ${z1.x.toFixed(0)} → ${z2.x.toFixed(0)}`);
  const bounds = await p.evaluate(() => { const f = document.querySelector('.sg-media [data-sg-slide="0"] .sg-media__frame').getBoundingClientRect(); return { l: f.left, r: f.right, t: f.top, b: f.bottom }; });
  ok('viewer: panning stops at the photo\'s edges (no empty space pulled in)', bounds.l <= 0.5 && bounds.r >= 1279.5, JSON.stringify(bounds));
  await p.keyboard.press('0'); await p.waitForTimeout(700);
  ok('viewer: 0 resets the zoom', Math.abs((await zoom()).s - 1) < 0.01);
  await p.keyboard.press('+'); await p.waitForTimeout(700);
  ok('viewer: + zooms in', Math.abs((await zoom()).s - 1.6) < 0.02);
  await p.keyboard.press('0'); await p.waitForTimeout(600);
  await p.mouse.move(640, 450);
  for (let i = 0; i < 6; i++) { await p.keyboard.down('Control'); await p.mouse.wheel(0, -40); await p.keyboard.up('Control'); await p.waitForTimeout(30); }
  await p.waitForTimeout(200);
  ok('viewer: ctrl + wheel (trackpad pinch) zooms', (await zoom()).s > 1.5, (await zoom()).s.toFixed(2));
  await p.keyboard.press('0'); await p.waitForTimeout(600);
  /* Tab stays inside */
  for (let i = 0; i < 6; i++) await p.keyboard.press(engine === 'webkit' ? 'Alt+Tab' : 'Tab');
  ok('viewer: Tab stays inside the viewer', await dlg.evaluate((d) => d.contains(document.activeElement)));
  /* swipe down to dismiss */
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(600);
  await p.mouse.move(640, 300); await p.mouse.down();
  const bd = [];
  for (let i = 1; i <= 10; i++) { await p.mouse.move(645, 300 + i * 30); await p.waitForTimeout(16); if (i === 5) bd.push(await p.evaluate(() => +getComputedStyle(document.querySelector('.sg-media__backdrop')).opacity)); }
  await p.mouse.up(); await p.waitForTimeout(700);
  const t2 = p.locator('[data-demo=media] button').nth(1);   /* Home → 1, then → 2: the second photo */
  ok('viewer: swiping down fades the backdrop with the distance and dismisses it', bd[0] < 0.9 && bd[0] > 0.2 && (await dlg.count()) === 0, `backdrop at 150 px: ${bd[0]?.toFixed(2)}`);
  ok('viewer: after closing — every thumbnail visible again, the page scrolls, focus on the thumbnail of the photo you were on',
    (await p.locator('[data-demo=media] button').evaluateAll((bs) => bs.every((x) => getComputedStyle(x).visibility === 'visible'))) && (await p.evaluate(() => getComputedStyle(document.body).overflow)) !== 'hidden' && await t2.evaluate((e) => e === document.activeElement),
    await p.evaluate(() => document.activeElement?.getAttribute('aria-label')));
  /* Escape */
  await page.getByRole('button', { name: /숲길의 아침/ }).click(); await p.waitForTimeout(700);
  await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  ok('viewer: Escape closes; focus returns to the thumbnail', (await dlg.count()) === 0 && (await p.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '')).includes('숲길'));
  /* rapid open/close */
  for (let i = 0; i < 6; i++) { await page.getByRole('button', { name: /보랏빛/ }).click(); await p.waitForTimeout(40); await p.keyboard.press('Escape'); await p.waitForTimeout(40); }
  await p.waitForTimeout(900);
  const hiddenLeft = await page.locator('[data-demo=media] button').evaluateAll((bs) => bs.filter((x) => getComputedStyle(x).visibility === 'hidden').length);
  ok('viewer: 6 rapid open/close → nothing left open, no thumbnail left hidden, no scroll lock', (await dlg.count()) === 0 && hiddenLeft === 0 && (await p.evaluate(() => getComputedStyle(document.body).overflow)) !== 'hidden', `hidden thumbs ${hiddenLeft}`);
  /* opened again while the photo still folds back into its thumbnail (#105): it turns round from where it is (the
     same element, never back at the thumbnail, not full size at once) and ends open, the backdrop and the bars
     shown, its thumbnail hidden and the focus in the viewer; the old exit, ending meanwhile, leaves them be */
  await page.getByRole('button', { name: /숲길의 아침/ }).click(); await p.waitForTimeout(900);
  /* the close is held where it is read and the reopening's animation caught as it is made and held: read at chosen
     times, not frames. Read by frames, on a CI runner's WebKit the reopening began further down than the close was
     read (#464), likely as WebKit's animation clock runs on within a task (the click's task opened the viewer some
     20 ms of close later), and a late first frame could miss where it began */
  const turn = await p.evaluate(async ([rm, SCRUB]) => {
    const scrub = new Function(`return ${SCRUB}`)();
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const thumb = [...document.querySelectorAll('[data-demo=media] button')].find((b) => (b.getAttribute('aria-label') ?? '').includes('숲길'));
    const layer = () => document.querySelector('.sg-media .sg-media__dismiss[style], .sg-media [data-sg-slide] .sg-media__dismiss');
    const read = (el) => { const cs = getComputedStyle(el); return { a: new DOMMatrix(cs.transform).a, o: +cs.opacity }; };
    const root = document.querySelector('.sg-media'), l = [...document.querySelectorAll('.sg-media [data-sg-slide] .sg-media__dismiss')].find((x) => x.getBoundingClientRect().left >= 0 && x.getBoundingClientRect().left < innerWidth) ?? layer();
    const target = rm ? root : l;   /* reduced motion: the viewer fades; else the photo's layer folds and grows */
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    let at = null, path = null;
    for (let i = 0; i < 60 && !at; i++) { await frame(); const r = read(target); if (rm ? r.o < 0.8 : r.a < 0.85) at = r; }
    if (!at) return { missed: 'close' };
    const closing = root.getAnimations({ subtree: true }).filter((a) => a.id === 'sg-media'), made = [], animate = Element.prototype.animate;
    try {
      /* held where it is now (setting the time settles a pending pause) */
      for (const a of closing) { a.pause(); a.currentTime = a.currentTime; }
      at = read(target);
      Element.prototype.animate = function (...args) { const a = animate.apply(this, args); if (this === target) { a.pause(); made.push(a); } return a; };
      thumb.click();
      const t0 = performance.now();
      while (!made.length && performance.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 10));
      if (!made.length) return { missed: 'reopening', at };
      path = scrub(made, () => read(target), [0, 0.1, 0.2, 0.4, 0.6, 0.8, 1]);
    } finally {
      /* the reopening cancels the close's (idle now); whatever is still held runs on */
      Element.prototype.animate = animate;
      [...closing, ...made].forEach((a) => a.playState === 'paused' && a.play());
    }
    await new Promise((r) => setTimeout(r, 1200));
    const bd = document.querySelector('.sg-media__backdrop'), bar = document.querySelector('.sg-media__bar');
    return { at, path, same: document.querySelector('.sg-media') === root, layer: getComputedStyle(l).transform, backdrop: bd && +getComputedStyle(bd).opacity, bar: bar && +getComputedStyle(bar).opacity,
      root: +getComputedStyle(root).opacity, thumb: getComputedStyle(thumb).visibility, focusIn: root.contains(document.activeElement) };
  }, [reduced, pw.SCRUB]);
  const v = (r) => (reduced ? r.o : r.a);
  /* from where the close was held (never back at the thumbnail, not full size at once), never below it, moving, to 1
     (the spring may pass 1 by a little and settle) */
  const turned = !turn.missed && turn.same && Math.abs(v(turn.path[0]) - v(turn.at)) < 0.01 && Math.min(...turn.path.map(v)) >= v(turn.at) - 0.01
    && v(turn.path[1]) > v(turn.path[0]) + 0.01 && Math.abs(v(turn.path.at(-1)) - 1) < 0.01;
  ok(`viewer${reduced ? ' (reduced motion)' : ''}: opened again as it closes, it turns round and ends open (#105)`,
    turned && turn.layer === 'none' && turn.backdrop === 1 && turn.bar === 1 && turn.root === 1 && turn.thumb === 'hidden' && turn.focusIn,
    JSON.stringify(turn.missed ? turn : { at: +v(turn.at).toFixed(3), path: turn.path.map((r) => +v(r).toFixed(3)), same: turn.same, layer: turn.layer, backdrop: turn.backdrop, bar: turn.bar, root: turn.root, thumb: turn.thumb, focusIn: turn.focusIn }));
  /* closed again: that close gives the thumbnail and the focus back as any close does */
  await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  const back = await p.evaluate(() => { const t = [...document.querySelectorAll('[data-demo=media] button')].find((b) => (b.getAttribute('aria-label') ?? '').includes('숲길')); return { open: !!document.querySelector('.sg-media'), thumb: getComputedStyle(t).visibility, focus: document.activeElement === t }; });
  ok('viewer: closed again after that, the thumbnail shows and has the focus (#105)', !back.open && back.thumb === 'visible' && back.focus, JSON.stringify(back));

  /* swiped away and opened again as it leaves: the swipe's offset is not left on the photo once it is open */
  const thumbs = page.locator('[data-demo=media] button');
  await thumbs.nth(1).click(); await p.waitForTimeout(900);
  await p.mouse.move(640, 300); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(640, 300 + i * 30); await p.waitForTimeout(16); }
  await p.mouse.up();
  await p.evaluate(() => document.querySelectorAll('[data-demo=media] button')[1].click());
  await p.waitForTimeout(1300);
  const swiped = await p.evaluate(() => { const l = document.querySelector('.sg-media [data-sg-slide="1"] .sg-media__dismiss'); return l && { transform: getComputedStyle(l).transform, inline: l.style.transform, backdrop: +getComputedStyle(document.querySelector('.sg-media__backdrop')).opacity }; });
  ok('viewer: swiped away and opened again as it leaves, the photo is at rest (#105)', swiped && swiped.transform === 'none' && !swiped.inline && swiped.backdrop === 1, JSON.stringify(swiped));
  await p.keyboard.press('Escape'); await p.waitForTimeout(900);

  /* opened again on the next photo while the first still folds back: paged back to it, the first is whole */
  await thumbs.nth(1).click(); await p.waitForTimeout(900);
  await p.evaluate(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    for (let i = 0; i < 4; i++) await new Promise((r) => requestAnimationFrame(() => r()));
    document.querySelectorAll('[data-demo=media] button')[2].click();
  });
  await p.waitForTimeout(1200);
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(900);
  const first = await p.evaluate(() => { const l = document.querySelector('.sg-media [data-sg-slide="1"] .sg-media__dismiss'), cs = l && getComputedStyle(l); return cs && { count: document.querySelector('.sg-media__count')?.textContent, transform: cs.transform, clip: cs.clipPath, opacity: +cs.opacity }; });
  ok('viewer: opened again on the next photo as the first folds back, the first is whole when paged back to (#105)',
    first && first.count === '2 / 6' && first.transform === 'none' && first.clip === 'none' && first.opacity === 1, JSON.stringify(first));
  await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  if (!reduced) {
    /* zoomed in, closed, and opened again as the photo eases back to 1: it goes on easing from there, not at once */
    await thumbs.nth(1).click(); await p.waitForTimeout(900);
    await p.keyboard.press('+'); await p.waitForTimeout(700);
    /* the close's and the reopening's animations on the photo are caught as they are made and held: read at chosen
       times, not frames (on a CI runner's WebKit the first frame after the reopening came when the 220 ms ease was
       nearly done) */
    const unzoom = await p.evaluate(async (SCRUB) => {
      const scrub = new Function(`return ${SCRUB}`)();
      const f = document.querySelector('.sg-media [data-sg-slide="1"] .sg-media__frame'), s = () => new DOMMatrix(getComputedStyle(f).transform).a;
      const made = [], held = [], animate = Element.prototype.animate;
      const caught = async (n) => { const t0 = performance.now(); while (made.length < n && performance.now() - t0 < 3000) await new Promise((r) => setTimeout(r, 10)); return made.length >= n; };
      let at, path, kf, closing = true;
      /* the photo's: held for reading. While it closes, the viewer's others too (the exit's end would unmount it) */
      Element.prototype.animate = function (...args) {
        const a = animate.apply(this, args);
        if (this === f || (closing && this.closest?.('.sg-media'))) { a.pause(); held.push(a); if (this === f) made.push(a); }
        return a;
      };
      try {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        if (!(await caught(1))) return { missed: 'close' };
        /* a quarter into the close's ease back to 1 */
        made[0].currentTime = scrub.end([made[0]]) / 4; at = s();
        closing = false;
        document.querySelectorAll('[data-demo=media] button')[1].click();
        if (!(await caught(2))) return { missed: 'reopening', at };
        kf = scrub.describe(made[1]);
        path = scrub([made[1]], s, [0, 0.2, 0.4, 0.6, 0.8, 1]);
      } finally {
        /* the reopening cancels the exit's (idle now); whatever is still held runs on */
        Element.prototype.animate = animate; held.forEach((a) => a.playState === 'paused' && a.play());
      }
      await new Promise((r) => setTimeout(r, 600));
      return { at, path, kf, end: s() };
    }, pw.SCRUB);
    const r3 = (x) => +x.toFixed(3);
    ok('viewer: a zoomed photo opened again as it closes eases back to 1, not at once (#105)',
      /* from where the close was, down through the scales in between (a fifth of the way in it has moved, two fifths
         in it is not yet at 1), to 1 */
      !unzoom.missed && unzoom.at > 1.1 && Math.abs(unzoom.path[0] - unzoom.at) < 0.01 && unzoom.path.every((x, i) => i === 0 || x <= unzoom.path[i - 1] + 0.001)
        && unzoom.path[1] < unzoom.at - 0.02 && unzoom.path[2] > 1.005 && Math.abs(unzoom.end - 1) < 0.01,
      JSON.stringify(unzoom.missed ? unzoom : { at: r3(unzoom.at), path: unzoom.path.map(r3), end: r3(unzoom.end), kf: unzoom.kf }));
    await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  }
}

/* ---------------------------------------------------------------- touch: tap toggles the bars, double tap zooms, pinch (Chromium) */
{
  const t = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: engine !== 'firefox' });
  const q = await t.newPage();
  listen(q);
  await q.goto(`${pw.GALLERY}/${Q}#/display`); await q.waitForTimeout(700);
  const th = q.locator('.docs__page').getByRole('button', { name: /한강 위로/ });
  await th.scrollIntoViewIfNeeded(); await th.tap(); await q.waitForTimeout(800);
  ok('touch: tap a thumbnail opens the viewer', (await q.getByRole('dialog').count()) === 1);
  await q.touchscreen.tap(195, 420); await q.waitForTimeout(500);
  const hidden = await q.locator('.sg-media').getAttribute('data-chrome');
  await q.touchscreen.tap(195, 420); await q.waitForTimeout(500);
  const shown = await q.locator('.sg-media').getAttribute('data-chrome');
  ok('touch: a single tap hides the bars, another shows them', hidden === 'hidden' && shown === 'shown', `${hidden} → ${shown}`);
  await q.touchscreen.tap(195, 420); await q.waitForTimeout(80); await q.touchscreen.tap(195, 420); await q.waitForTimeout(700);
  const zs = await q.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.sg-media [data-sg-slide="0"] .sg-media__frame')).transform).a);
  ok('touch: a double tap zooms', Math.abs(zs - 2.5) < 0.05, zs.toFixed(2));
  await q.keyboard.press('0'); await q.waitForTimeout(600);
  if (engine === 'chromium') {
    const cdp = await t.newCDPSession(q);
    const pt = (id, x, y) => ({ x, y, id, radiusX: 1, radiusY: 1, force: 1 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(0, 160, 420), pt(1, 230, 420)] });
    for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(0, 160 - i * 8, 420), pt(1, 230 + i * 8, 420)] }); await q.waitForTimeout(16); }
    const during = await q.evaluate(() => new DOMMatrix(getComputedStyle(document.querySelector('.sg-media [data-sg-slide="0"] .sg-media__frame')).transform).a);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await q.waitForTimeout(600);
    ok('touch (Chromium): pinching apart zooms with the fingers', during > 1.8 && during < 3.4, `scale ${during.toFixed(2)} (fingers 70 → 230 px)`);
  }
  await q.keyboard.press('0'); await q.waitForTimeout(500);
  /* the side buttons are not drawn on a touch screen (a swipe pages), but a screen reader, whose gestures take the
     place of the swipe, still finds them, and the keyboard reaches them and shows them */
  {
    const next = q.locator('.sg-media').getByRole('button', { name: '다음 사진' });
    const drawn = () => next.evaluate((e) => getComputedStyle(e).display !== 'none' && getComputedStyle(e).clipPath === 'none');
    const rest = await drawn(), named = (await next.count()) === 1;
    let reached = false;
    await q.locator('.sg-media').getByRole('button', { name: '닫기' }).focus();
    for (let i = 0; i < 4 && !reached; i++) { await q.keyboard.press(TAB); reached = await next.evaluate((e) => e === document.activeElement); }
    ok('touch: the side buttons are not drawn, yet stay for screen readers and show when the keyboard reaches them', !rest && named && reached && await drawn(), JSON.stringify({ rest, named, reached }));
  }
  const sw = q.locator('.sg-media__stage');
  await sw.evaluate(() => {});
  await q.touchscreen.tap(10, 10).catch(() => {});
  await t.close();
}

/* ---------------------------------------------------------------- axe on the open viewer */
{
  const { readFileSync } = await import('node:fs');
  const axe = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
  await page.getByRole('button', { name: /한강 위로/ }).click(); await p.waitForTimeout(700);
  await p.addScriptTag({ content: axe });
  const v = await p.evaluate(async () => (await window.axe.run(document.querySelector('.sg-media'), { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id}: ${x.nodes[0]?.target}`));
  ok('axe: the open viewer has no serious or critical violations', v.length === 0, v.join(' | '));
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
}

/* ---------------------------------------------------------------- list rows: hidden rows and separators (#117) */
{
  await go('lists');
  /* rows grouped by their parent (a List's li rows; a ChoiceList's div rows where one is open): a row has a
     separator when the element right before it is a row and an earlier row of its group is shown; a hidden row
     takes no space */
  const groups = () => p.evaluate(() => [...new Set([...document.querySelectorAll('.sg-list-row')].map((r) => r.parentElement))].map((g) => [...g.children].map((r) => ({
    row: r.classList.contains('sg-list-row'), hidden: r.hidden, h: r.getBoundingClientRect().height, off: g.classList.contains('sg-list--no-separators'),
    line: r.classList.contains('sg-list-row') && getComputedStyle(r, '::before').content !== 'none',
  }))));
  const want = (g) => g.map((r, i) => {
    if (!r.row || r.hidden || r.off || i === 0 || !g[i - 1].row) return false;
    return g.slice(0, i).some((q) => q.row && !q.hidden);
  });
  const same = (gs) => gs.every((g) => g.every((r, i) => r.line === want(g)[i]));
  const before = await groups();
  ok('list: each row after another has a separator, the first none', before.flat().filter((r) => r.row).length > 3 && same(before), `${before.length} groups`);
  /* the settings list of the nav stack: Profile (action), Notifications (plain), Appearance (action), Offline maps */
  const settings = (hide) => p.evaluate((hide) => {
    const rows = [...document.querySelector('[data-demo="nav-stack"] .sg-list').children];
    rows.forEach((r, i) => { r.hidden = hide.includes(i); });
    return rows.map((r) => ({ action: !!r.querySelector('.sg-list-item--action'), hidden: r.hidden, h: r.getBoundingClientRect().height, line: getComputedStyle(r, '::before').content !== 'none' }));
  }, hide);
  const lead = await settings([0, 1]);
  ok('list: hidden leading rows (action and plain) take no space; the first row shown has no line, the next one has',
    lead[0].action && !lead[1].action && lead[0].h === 0 && lead[1].h === 0 && !lead[2].line && lead[3].line, JSON.stringify(lead));
  const mid = await settings([2]);
  ok('list: a hidden middle row takes no space; the rows around it keep their lines', mid[2].h === 0 && mid[1].line && mid[3].line && !mid[0].line, JSON.stringify(mid));
  const last = await settings([3]);
  ok('list: a hidden last row takes no space; the rows before it keep their lines', last[3].h === 0 && last[1].line && last[2].line && !last[0].line, JSON.stringify(last));
  await settings([]);
  ok('list: with nothing hidden, the lines are as before', same(await groups()));
}

/* ---------------------------------------------------------------- list: compact rows, no separators, the selected row (#124) */
{
  await go('lists');
  const read = (demo) => p.evaluate((demo) => {
    const list = document.querySelector(`[data-demo="${demo}"] .sg-list`);
    return [...list.children].map((li) => {
      const item = li.querySelector('.sg-list-item') ?? li, check = item.querySelector('.sg-list-item__check');
      const title = item.querySelector('.sg-list-item__title').getBoundingClientRect(), trail = item.querySelector('.sg-list-item__trailing')?.getBoundingClientRect();
      return {
        h: Math.round(li.getBoundingClientRect().height * 100) / 100, line: getComputedStyle(li, '::before').content !== 'none',
        current: item.getAttribute('aria-current'), check: check ? Number(getComputedStyle(check).opacity) : null,
        titleW: Math.round(title.width * 100) / 100, trailX: trail ? Math.round(trail.left * 100) / 100 : null,
        size: getComputedStyle(item.querySelector('.sg-list-item__title')).fontSize,
      };
    });
  }, demo);
  const steps = await read('list-steps');
  /* title and subtitle: 6 + 20 + 18 + 6 */
  ok('list compact: rows with a subtitle are 50 px, the title in the item text role (15 px)', steps.every((r) => r.h === 50 && r.size === '15px'), JSON.stringify(steps.map((r) => [r.h, r.size])));
  ok('list separators={false}: no hairline between the rows', steps.every((r) => !r.line));
  ok('list selected: one row is aria-current="true" and shows its check; the others keep it hidden',
    steps.filter((r) => r.current === 'true').length === 1 && steps.every((r) => (r.current === 'true' ? r.check === 1 : r.check === 0)), JSON.stringify(steps.map((r) => [r.current, r.check])));
  const runs = await read('list-compact');
  ok('list compact: a title-only row is 36 px, and the hairlines stay by default', runs.every((r) => r.h === 36) && runs.slice(1).every((r) => r.line) && !runs[0].line, JSON.stringify(runs.map((r) => r.h)));
  /* pressing another row moves the selection; nothing moves sideways: the check's room is kept on every row */
  const step = page.locator('[data-demo="list-steps"] .sg-list-item');
  await step.nth(3).click(); await p.waitForTimeout(400);
  const after = await read('list-steps');
  ok('list selected: pressing a row makes it the current one, and the shown text follows',
    after[3].current === 'true' && after.filter((r) => r.current).length === 1 && after.every((r) => r.check === (r.current ? 1 : 0))
    && /2\.8/.test(await page.locator('[data-demo="list-steps-shown"]').innerText()), JSON.stringify(after.map((r) => [r.current, r.check])));
  ok('list selected: the titles and trailing details keep their widths and places', after.every((r, i) => r.titleW === steps[i].titleW && r.trailX === steps[i].trailX));
  /* the check grows in and the old one shrinks out over frames (only fades with reduced motion), not at once */
  /* the two checks' transitions are taken in the commit that moves the selection and held at chosen times (on a CI
     runner's WebKit, frames 50 ms and more apart missed the fast fade's middle) */
  const fx = await p.evaluate(async (SCRUB) => {
    const scrub = new Function(`return ${SCRUB}`)();
    const checks = [...document.querySelectorAll('[data-demo="list-steps"] .sg-list-item__check')].filter((_, i) => i === 1 || i === 3);
    const read = () => checks.map((c) => { const s = getComputedStyle(c); return [Number(s.opacity), s.transform]; });
    const got = await new Promise((res) => {
      /* each check's own transitions, once both have them (getAnimations flushes the style, which starts them) */
      const take = () => { const a = checks.map((c) => c.getAnimations()); if (a.every((x) => x.length)) { mo.disconnect(); clearTimeout(cap); a.flat().forEach((x) => x.pause()); res(a.flat()); } };
      const mo = new MutationObserver(take);
      const cap = setTimeout(() => { mo.disconnect(); res(null); }, 3000);
      checks.forEach((c) => mo.observe(c, { attributes: true }));
      document.querySelectorAll('[data-demo="list-steps"] .sg-list-item')[1].click();
    });
    if (!got) return { missed: true, end: read() };
    let seq;
    try { seq = scrub(got, read, Array.from({ length: 21 }, (_, i) => i / 20)); } finally { got.forEach((a) => a.playState === 'paused' && a.play()); }
    await new Promise((r) => setTimeout(r, 600));
    return { seq, end: read(), ms: Math.round(scrub.end(got)) };
  }, pw.SCRUB);
  const seq = fx.seq ?? [];
  const mid = (k) => seq.some((f) => f[k][0] > 0.02 && f[k][0] < 0.98);
  /* a scale between the hidden one (0.5) and whole: the scale moves too, not only the fade */
  const scaled = (k) => seq.some((f) => { const a = f[k][1] === 'none' ? 1 : Number(/^matrix\(([^,]+)/.exec(f[k][1])?.[1]); return a > 0.55 && a < 0.95; });
  ok('list selected: the new check fades in and the old one out over time' + (reduced ? ' (reduced motion: no scale)' : ', each scaling'),
    !fx.missed && mid(0) && mid(1) && (reduced ? !scaled(0) && !scaled(1) : scaled(0) && scaled(1)) && fx.end[0][0] === 1 && fx.end[1][0] === 0,
    fx.missed ? `no transitions on both checks within 3 s; then ${JSON.stringify(fx.end)}` : `over ${fx.ms} ms; at its middle ${JSON.stringify(seq[10])}`);
  await page.locator('[data-demo="list-compact"] .sg-list-item').nth(0).click(); await p.waitForTimeout(400);
  const runs2 = await read('list-compact');
  ok('list selected with a trailing detail: the detail does not move when the selection does, and only the new row shows its check',
    runs2.every((r, i) => r.trailX === runs[i].trailX && r.check === (r.current ? 1 : 0)) && runs2[0].current === 'true' && runs2[1].current === null, JSON.stringify(runs2.map((r) => [r.trailX, r.current, r.check])));
  /* the state on the button (what assistive technology reads), not an announcement: search_docs, by its 0.4 s, the
     row the motion check above pressed last */
  const shownStep = page.locator('[data-demo="list-steps"]').getByRole('button', { name: /0\.4/ });
  ok('list selected: aria-current="true" is on the pressed button itself', await shownStep.getAttribute('aria-current') === 'true');
}

/* ---------------------------------------------------------------- tab bar: a badged tab is named label first, then the count */
{
  await go('navigation');
  const names = await p.evaluate(() => [...document.querySelectorAll('.sg-tabbar [role="tab"]')].filter((t) => t.querySelector('.sg-badge')).map((t) => t.querySelector('.sg-tabbar__label').textContent + '|' + t.querySelector('.sg-badge').textContent));
  const named = [];
  for (const n of names) { const [label, count] = n.split('|'); named.push(await p.getByRole('tab', { name: `${label} ${count}`, exact: true }).count()); }
  ok('tab bar: a tab with a badge is named by its label, then its count, as two words ("저장 3")', names.length > 0 && named.every((c) => c >= 1), JSON.stringify({ names, named }));
}

ok('no page or console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
await b.close();
process.exitCode = failed ? 1 : 0;
