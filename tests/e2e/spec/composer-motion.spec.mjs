// The composer's ledge (its notice area) in motion, on the docs "Conversation" page ("대화"): Plan first on the Fast
// model brings the ledge out from behind the card as the room opens, over several frames, the card never jumping and
// the ledge's resting edge on the card's top every frame, and takes it back the same way when Plan first is turned
// off, with no frame after it with room again; a ledge shown with the page (the offline demo) does not move; with
// reduced motion the room opens at once and the ledge only fades. Floating in a ComposerDock (the conversation example),
// the card's layer that casts the floating shadow keeps its top on the ledge's every frame, so the shadow moves with it.
// Apart from composer.spec.mjs so that the runner puts it in its motion phase: it measures animation frame by frame (on
// a shared CI runner, WebKit's frames are reported, not judged: #113).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/composer-motion.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/composer-motion -g 'floating' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; its motion is left out, as each test sets its own)
// covers: data, controls, css
// components: Chip, MenuItem, MenuRadioGroup   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (the ledge at full and at reduced motion a test each); the checks are the suite's own lines, with
// the same names. Each test names its language (Korean), as the suite did, whatever E2E_LANG says. The movements are
// read as the suite read them: frame by frame from a press, and held at chosen times by pw.SCRUB. Its one fixed wait,
// 3.5 s for the floating example's upload, is now until the upload is over (no progress bar left in the tray) and the
// page still. The page errors of every test are checked together at the end of the run (line-reporter.mjs).
import { test, check, pw } from '../fixtures.mjs';

/* Q: display settings for the whole run, e.g. Q='?mode=dark&hc=1&rt=1', less its motion (each test sets its own) and
   its language (each names its own) */
const withQ = (own) => { const q = new URLSearchParams(process.env.Q || ''); for (const k of ['lang', 'rm', 'motion']) q.delete(k); for (const [k, v] of new URLSearchParams(own)) q.set(k, v); return `?${q}`; };
/* ---------------------------------------------------------------- the ledge's motion: it comes out from behind the
   card as the room opens (one movement: no frame where the card jumps, the ledge clipped at the card's top edge) and
   goes back the same way; one there when the page loads does not move; reduced motion fades it in place */
for (const reduced of [false, true]) test(`the ledge's motion, ${reduced ? 'reduced' : 'full'}`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 390, height: 900 }, ...(reduced ? { reducedMotion: 'reduce' } : {}) });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko')}#/conversation`);
  const demo = p.locator('[data-demo="composer"]');
  await demo.locator('.sg-composer').waitFor();
  await p.evaluate(() => document.fonts.ready);
  /* the offline demo is blocked from the start: nothing of it moves */
  const still = await p.evaluate(() => document.querySelector('[data-demo="composer-blocked"] .sg-composer__ledge').getAnimations().length + document.querySelector('[data-demo="composer-blocked"] .sg-composer').getAnimations().length);
  await demo.getByRole('button', { name: '빠름' }).click();
  await p.getByRole('menuitemradio', { name: '빠름' }).click();
  await p.evaluate(() => { document.documentElement.style.overflowAnchor = 'none'; document.querySelector('[data-demo="composer"] .sg-composer').scrollIntoView({ block: 'center' }); });
  /* every frame from the press on Plan first (turning the block on, then off) to 1.2 s after it, and the last one
     before it: timed from the press, not from the call, as the press itself can take most of a second on a slow
     runner (Playwright waits for the button to hold still over two frames). The movement itself is judged on its
     animations (the card's and the ledge's, found right after the press commits, or on a later frame), held at
     chosen times by pw.SCRUB, all at the same moment: on a slow runner (WebKit on one CPU, #299) frames come 50-500
     ms apart, too few to show a movement of 160-650 ms */
  const sample = () => p.evaluate((src) => new Promise((done) => {
    const scrub = new Function(`return ${src}`)();
    const c = document.querySelector('[data-demo="composer"] .sg-composer'), frames = [];
    const now = () => {
      const r = c.querySelector('.sg-composer__ledge'), cr = c.getBoundingClientRect();
      const rr = r?.getBoundingClientRect(), cs = r && getComputedStyle(r);
      const m = cs && cs.transform !== 'none' ? new DOMMatrix(cs.transform) : new DOMMatrix(), ty = m.m42;
      /* the clip (ledgeClip in composer.tsx: its straight edge at y, its corners' ends at y + the card's radius; the
         path's 15th and 17th numbers, and its 6th, 8th, 24th and 26th): how far it is off the card's top edge as the
         ledge stands (h - ty down its box), the most of any of those six; and anything but a vertical slide (any other
         entry of the transform, or the individual scale, translate and rotate properties) */
      const n = cs && cs.clipPath !== 'none' ? (cs.clipPath.match(/-?[\d.]+/g) ?? []).map(Number) : null, rad = parseFloat(getComputedStyle(c).borderTopLeftRadius) || 0;
      const clip = n ? Math.max(...[14, 16].map((i) => Math.abs(n[i] - (r.offsetHeight - ty))), ...[5, 7, 23, 25].map((i) => Math.abs(n[i] - (r.offsetHeight - ty) - rad))) : null;
      const id = new DOMMatrix().toFloat64Array(), other = !!cs && ([...m.toFloat64Array()].some((v, i) => i !== 13 && Math.abs(v - id[i]) > 1e-3)
        || !['none', ''].includes(cs.scale) || !['none', ''].includes(cs.translate) || !['none', ''].includes(cs.rotate));
      return { top: cr.top, margin: parseFloat(getComputedStyle(c).marginTop), op: cs ? +cs.opacity : null, ty, clip, other, seam: rr ? +(rr.bottom - ty - cr.top).toFixed(2) : null };
    };
    let t0 = null, before = null, held = null;
    const waited = performance.now();
    /* the card's and the ledge's animations; held and read once, the first time the ledge has one (of its opacity: a
       slide and a fade both run it) */
    const hold = () => {
      if (held) return;
      const l = c.querySelector('.sg-composer__ledge'), anims = [c, l].flatMap((e) => (e ? e.getAnimations() : []));
      if (l?.getAnimations().some((a) => 'opacity' in (a.effect.getKeyframes()[0] ?? {}))) held = { anims: anims.map(scrub.describe), ms: Math.round(scrub.end(anims)), at: scrub(anims, now) };
    };
    /* after the page's own click handling (a listener on the window runs after React's on its root), and after the
       commit that it queues as a microtask */
    addEventListener('click', () => { t0 = performance.now(); queueMicrotask(hold); }, { once: true });
    const tick = (t) => {
      if (t0 === null) before = now(); else { hold(); frames.push({ t, ...now() }); }
      if (t0 === null ? performance.now() - waited < 10000 : performance.now() - t0 < 1200) requestAnimationFrame(tick); else done({ before, frames, held });
    };
    requestAnimationFrame(tick);
  }), pw.SCRUB);
  const plan = demo.getByRole('button', { name: '먼저 계획' });
  const inP = sample(); await plan.click(); const appear = await inP;
  const outP = sample(); await plan.click(); const disappear = await outP;
  /* the properties the animations run, and the readings held along them */
  const propsOf = (m) => [...new Set((m.held?.anims ?? []).flatMap((a) => Object.keys(a.props)))].sort().join();
  const at = (m) => m.held?.at ?? [];
  const between = (xs, a, b) => xs.filter((x) => x > Math.min(a, b) + 0.5 && x < Math.max(a, b) - 0.5).length;
  /* the largest share of the way between two consecutive held readings */
  const leap = (xs) => { const way = Math.abs(xs.at(-1) - xs[0]) || 1; return Math.max(...xs.slice(1).map((x, i) => Math.abs(x - xs[i]) / way)); };
  /* the two in step: at every held moment the ledge is as far down behind the card as the room is short of its
     height `h` (out of step, it would stand above its room or leave a gap under it), clipped at the card's top edge,
     and moved by nothing else */
  const inStep = (rs, h) => rs.every((r) => Math.abs(r.ty - (h - r.margin)) <= 0.5 && r.clip !== null && r.clip <= 0.5 && !r.other);
  const detail = (m) => JSON.stringify({ anims: m.held?.anims, ms: m.held?.ms, t90: m.held && pw.t90(m.held.at.map((r) => r.margin), m.held.ms), at: at(m).map((r) => [+r.top.toFixed(1), +r.margin.toFixed(1), r.op === null ? null : +r.op.toFixed(2), r.seam]), before: m.before && +m.before.top.toFixed(1), frames: m.frames.length, end: m.frames.at(-1) });
  const tag = reduced ? 'reduced motion' : 'full motion';
  if (!reduced) {
    /* coming out: the room (the card's top margin) and the ledge's slide and fade, and nothing else; held along the
       way, the card starts where it was before the press, the room opens through values in between with no leap over
       35 % of the way, and the ledge's resting edge stays on the card's top with the ledge as far down as the room
       is short of it: the two move as one */
    const a = at(appear), m = a.map((r) => r.margin);
    check(`ledge (${tag}): it comes out as the room opens, one movement (no jump at its start, through values in between, the ledge as far down as the room is short and its resting edge on the card's top all the way), and ends at its height`,
      propsOf(appear) === 'clipPath,marginTop,opacity,transform' && a.length && Math.abs(a[0].top - appear.before.top) <= 0.5 && m[0] === 0 && m.at(-1) > 30 && between(m, m[0], m.at(-1)) >= 4 && leap(m) <= 0.35 && pw.t90(m, appear.held.ms) >= 80 && inStep(a, m.at(-1))
      && a.every((r) => r.seam === null || Math.abs(r.seam) <= 0.5) && appear.frames.every((f) => f.seam === null || Math.abs(f.seam) <= 0.5) && appear.frames.at(-1).margin > 30 && appear.frames.at(-1).op === 1,
      detail(appear));
    /* going back: the same, reversed, then off the page with no frame after with room again (no flash) */
    const d = at(disappear), n = d.map((r) => r.margin), zero = disappear.frames.findIndex((f) => f.margin === 0);
    check(`ledge (${tag}): it goes back as the room closes, one movement (through values in between, in step with the room as it comes out), then leaves the page; no frame after with room again (no flash)`,
      propsOf(disappear) === 'clipPath,marginTop,opacity,transform' && d.length && Math.abs(d[0].top - disappear.before.top) <= 0.5 && n[0] > 30 && n.at(-1) === 0 && between(n, n[0], 0) >= 4 && leap(n) <= 0.35 && pw.t90(n, disappear.held.ms) >= 80 && inStep(d, n[0])
      && d.every((r) => r.seam === null || Math.abs(r.seam) <= 0.5) && zero >= 0 && disappear.frames.slice(zero).every((f) => f.margin === 0) && disappear.frames.at(-1).op === null,
      detail(disappear));
  } else {
    /* no room animation and the ledge never moved: an opacity animation alone fades it in place, in and out */
    const fades = (m, from, to) => { const a = at(m), o = a.map((r) => r.op); return propsOf(m) === 'opacity' && a.length && Math.abs(o[0] - from) < 0.01 && Math.abs(o.at(-1) - to) < 0.01 && o.filter((x) => x > 0.02 && x < 0.98).length >= 3 && pw.t90(o, m.held.ms) >= 50 && a.every((r) => r.ty === 0 && !r.other && r.margin === a[0].margin); };
    check(`ledge (${tag}): no movement (the room at once, the ledge never translated) but a short fade, in and out`,
      fades(appear, 0, 1) && fades(disappear, 1, 0) && appear.frames.every((f) => f.seam === null || Math.abs(f.seam) <= 0.5) && appear.frames.at(-1).op === 1 && disappear.frames.at(-1).op === null,
      JSON.stringify({ in: detail(appear), out: detail(disappear) }));
  }
  check(`ledge (${tag}): one shown with the page does not move`, still === 0, String(still));
});

/* ---------------------------------------------------------------- floating (ComposerDock): the shadow's layer
   follows the ledge. The floating shadow is a layer of the card's (::before) grown up over the room the ledge shows
   (a registered length animated with the card's margin): while a file's limit brings the ledge out and the file's
   removal takes it back (the conversation example, floating), the layer's top is the ledge's visible top, so the
   shadow moves with it, one shape. Judged on their animations (the card's, its layer's and the ledge's), held at
   chosen times by pw.SCRUB, all at the same moment, where the three agree within half a pixel: read frame by frame
   instead, the ledge's transform, which WebKit runs on the compositor, reads ahead of the card's margin and the
   layer's room (about a millisecond on a Mac, and on a CI runner drawing few frames, #299, up to 0.94 px at the first
   frame the ledge is there). Held at one time, movements that run apart (begun later, or at another rate) would read
   together: they must run alike as well. The frames read live are reported */
test('floating: the shadow\'s layer follows the ledge', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko&layout=float')}#/conversation-example`);
  const ex = p.locator('[data-demo="conversation-example"]');
  await ex.locator('.sg-composer-dock .sg-composer').waitFor();
  await p.evaluate(() => document.fonts.ready);
  /* every frame for 1.2 s from the press, and the movement held: the card's and the ledge's animations (the layer's
     among the card's), held and read once, the first time the ledge has one of its transform (after the page's own
     click handling and the commit it queues, or on a later frame: the ledge comes once the file's upload has begun) */
  const sample = () => p.evaluate((src) => new Promise((done) => {
    const scrub = new Function(`return ${src}`)();
    const card = document.querySelector('[data-demo="conversation-example"] .sg-composer-dock__main > .sg-composer'), frames = [];
    const now = () => { const l = card.querySelector('.sg-composer__ledge'); return l ? { main: card.getBoundingClientRect().top + parseFloat(getComputedStyle(card, '::before').top), ledge: l.getBoundingClientRect().top } : null; };
    let t0 = null, held = null, trio = null, error = null, ended = false;
    /* at the end, the motion over: where the layer's top and the ledge's stand at rest (the ledge there or gone) */
    const end = () => { if (!ended) { ended = true; done({ frames, held, error, rest: now() }); } };
    /* the three movements, once all are there: the card's margin, its layer's room (the card's ::before) and the
       ledge's slide; each as it runs at that moment (its delay, length, rate and how far in it is, before anything is
       held), so that movements that read together when held at one time are seen to run together too */
    const hold = () => {
      if (held) return;
      const l = card.querySelector('.sg-composer__ledge');
      if (!l) return;
      const key = (a) => Object.keys(a.effect.getKeyframes()[0] ?? {});
      const of = (target, pseudo, prop) => document.getAnimations().find((a) => a.effect?.target === target && (a.effect.pseudoElement ?? null) === pseudo && key(a).includes(prop));
      const found = [of(card, null, 'marginTop'), of(card, '::before', '--_sg-composer-room'), of(l, null, 'transform')];
      if (found.some((a) => !a)) return;
      trio = found;
      const timing = trio.map((a) => { const t = a.effect.getTiming(); return { delay: t.delay || 0, length: a.effect.getComputedTiming().activeDuration, rate: a.playbackRate, now: a.currentTime ?? 0, state: a.playState }; });
      held = { later: null, anims: trio.map((a, i) => ({ on: ['card', '::before', 'ledge'][i], ...scrub.describe(a) })), timing, ms: Math.round(scrub.end(trio)), at: scrub(trio, now) };
    };
    addEventListener('click', () => { t0 = performance.now(); setTimeout(end, 1200); queueMicrotask(() => { try { hold(); } catch (e) { error = String(e); } }); }, { once: true });
    setTimeout(() => { if (t0 === null) end(); }, 10000);
    const tick = (t) => {
      if (ended) return;
      try {
        if (t0 !== null) {
          /* a frame after the capture, once any pending play has begun: their rates as they play, and none paused */
          if (held && !held.later) held.later = trio.map((a) => ({ rate: a.playbackRate, state: a.playState }));
          hold(); const n = now(); if (n) frames.push({ t, ...n });
        }
      } catch (e) { error = String(e); }
      if (error) end(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), pw.SCRUB);
  const inP = sample(); await ex.getByRole('button', { name: '파일 첨부' }).click(); const comeIn = await inP;
  /* the upload over: until the file is in the tray with no progress bar left (its last button then removes it, named
     by the file), then still */
  await ex.locator('.sg-attachment').first().waitFor();
  await ex.locator('.sg-composer__tray [role="progressbar"]').first().waitFor({ state: 'detached', timeout: 10000 });
  await pw.quiet(p);
  const outP = sample(); await ex.locator('.sg-composer__tray .sg-attachment button').last().click(); const goOut = await outP;
  /* held: the three movements caught, running (not paused, also a frame later at the same rate) and alike (the same delay, length and rate, and as far in
     as each other, within 2 ms), and at every held time the ledge there, the layer's top within half a pixel of the ledge's, the
     ledge moving more than 10 px along them; and at rest after, the layer's top on the ledge's (or the ledge gone). The
     frames read live are reported, not judged */
  const at = (m) => m.held?.at ?? [];
  const alike = (m) => { const t = m.held?.timing; if (!t || t.length !== 3) return false; const span = (k) => Math.max(...t.map((x) => x[k])) - Math.min(...t.map((x) => x[k])); return Number.isFinite(t[0].length) && t[0].length > 0 && span('delay') <= 2 && span('length') <= 2 && span('rate') === 0 && span('now') <= 2 && t.every((x) => x.state === 'running')
    && (m.held.later ?? []).length === 3 && m.held.later.every((x) => x.rate === t[0].rate && x.state !== 'paused' && x.state !== 'idle'); };
  const keeps = (m) => { const a = at(m); return !m.error && alike(m) && a.length === 41 && a.every((r) => r && Math.abs(r.main - r.ledge) <= 0.5) && Math.abs(a.at(-1).ledge - a[0].ledge) > 10; };
  /* at rest after the motion: out, the layer's top on the ledge's; back, the ledge gone */
  const rests = (m, there) => (there ? !!m.rest && Math.abs(m.rest.main - m.rest.ledge) <= 0.5 : m.rest === null);
  const report = (m) => { const a = at(m).filter(Boolean); return { error: m.error ?? undefined, held: a.length, off: +Math.max(0, ...a.map((r) => Math.abs(r.main - r.ledge))).toFixed(2), travel: a.length ? +Math.abs(a.at(-1).ledge - a[0].ledge).toFixed(1) : null, timing: m.held?.timing.map((x) => [x.delay, Math.round(x.length), x.rate, Math.round(x.now), x.state].join('/')), anims: m.held?.anims.map((x) => `${x.on} ${Object.keys(x.props).join('+')}`), frames: m.frames.length, framesOff: +Math.max(0, ...m.frames.map((x) => Math.abs(x.main - x.ledge))).toFixed(2) }; };
  check(`floating: the shadow's layer keeps its top on the ledge's every frame, coming out and going back`,
    keeps(comeIn) && keeps(goOut) && rests(comeIn, true) && rests(goOut, false), JSON.stringify({ in: report(comeIn), out: report(goOut), rest: [comeIn.rest, goOut.rest] }));
});
