// The composer's ledge (its notice area) in motion, on the docs "Conversation" page ("대화"): Plan first on the Fast
// model brings the ledge out from behind the card as the room opens, over several frames, the card never jumping and
// the ledge's resting edge on the card's top every frame, and takes it back the same way when Plan first is turned
// off, with no frame after it with room again; a ledge shown with the page (the offline demo) does not move; with
// reduced motion the room opens at once and the ledge only fades. Floating in a ComposerDock (the conversation example),
// the card's layer that casts the floating shadow keeps its top on the ledge's every frame, so the shadow moves with it. Apart from composer.mjs so that the runner puts it
// in its motion phase: it measures animation frame by frame (on a shared CI runner, WebKit's frames are reported, not
// judged: #113).
// usage: node tests/e2e/composer-motion.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: data, controls, css
// components: Chip, MenuItem, MenuRadioGroup   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
/* ---------------------------------------------------------------- the ledge's motion: it comes out from behind the
   card as the room opens (one movement: no frame where the card jumps, the ledge clipped at the card's top edge) and
   goes back the same way; one there when the page loads does not move; reduced motion fades it in place */
for (const reduced of [false, true]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 900 }, ...(reduced ? { reducedMotion: 'reduce' } : {}) });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${pw.GALLERY}/?lang=ko#/conversation`);
  const demo = p.locator('[data-demo="composer"]');
  await demo.locator('.sg-composer').waitFor();
  await p.evaluate(() => document.fonts.ready);
  /* the offline demo is blocked from the start: nothing of it moves */
  const still = await p.evaluate(() => document.querySelector('[data-demo="composer-blocked"] .sg-composer__ledge').getAnimations().length + document.querySelector('[data-demo="composer-blocked"] .sg-composer').getAnimations().length);
  await demo.getByRole('button', { name: '빠름' }).click();
  await p.getByRole('menuitemradio', { name: '빠름' }).click();
  await p.evaluate(() => { document.documentElement.style.overflowAnchor = 'none'; document.querySelector('[data-demo="composer"] .sg-composer').scrollIntoView({ block: 'center' }); });
  /* every frame while Plan first turns the block on, then off */
  const sample = () => p.evaluate(() => new Promise((done) => {
    const c = document.querySelector('[data-demo="composer"] .sg-composer'), frames = [];
    const t0 = performance.now();
    const tick = (now) => {
      const r = c.querySelector('.sg-composer__ledge'), cr = c.getBoundingClientRect();
      const rr = r?.getBoundingClientRect(), cs = r && getComputedStyle(r);
      const ty = cs && cs.transform !== 'none' ? new DOMMatrix(cs.transform).m42 : 0;
      frames.push({ t: now, top: cr.top, margin: parseFloat(getComputedStyle(c).marginTop), op: cs ? +cs.opacity : null, seam: rr ? +(rr.bottom - ty - cr.top).toFixed(2) : null });
      if (performance.now() - t0 < 1000) requestAnimationFrame(tick); else done(frames);
    };
    requestAnimationFrame(tick);
  }));
  const plan = demo.getByRole('button', { name: '먼저 계획' });
  const inP = sample(); await plan.click(); const appear = await inP;
  const outP = sample(); await plan.click(); const disappear = await outP;
  /* per 60 Hz frame of time passed: an engine that skips a frame (Firefox under load) moves twice as far in one */
  const steps = (f) => f.slice(1).map((x, i) => Math.abs(x.top - f[i].top) / Math.max(1, (x.t - f[i].t) / (1000 / 60)));
  const tag = reduced ? 'reduced motion' : 'full motion';
  if (!reduced) {
    ok(`ledge (${tag}): it comes out as the room opens over several frames, the card never jumping (≤ 10 px a frame), the ledge's resting edge on the card's top every frame, and ends at its height`,
      steps(appear).filter((x) => x > 0.01).length >= 8 && Math.max(...steps(appear)) <= 10 && appear.every((f) => f.seam === null || Math.abs(f.seam) <= 0.5) && appear.at(-1).margin > 30 && appear.at(-1).op === 1,
      JSON.stringify({ moving: steps(appear).filter((x) => x > 0.01).length, max: Math.max(...steps(appear)), end: appear.at(-1) }));
    const zero = disappear.findIndex((f) => f.margin === 0);
    /* and over several frames: no one sample covers more than 40 % of the way (a snap across a skipped frame) */
    const travel = Math.abs(disappear.at(-1).top - disappear[0].top), raw = disappear.slice(1).map((x, i) => Math.abs(x.top - disappear[i].top));
    ok(`ledge (${tag}): it goes back as the room closes over several frames (≤ 10 px a frame, no sample over 40 % of the way), then leaves the page; no frame after with room again (no flash)`,
      Math.max(...steps(disappear)) <= 10 && raw.filter((x) => x > 0.01).length >= 4 && Math.max(...raw) <= 0.4 * travel && zero > 2 && disappear.slice(zero).every((f) => f.margin === 0) && disappear.at(-1).op === null,
      JSON.stringify({ zero, max: Math.max(...steps(disappear)), moving: raw.filter((x) => x > 0.01).length, biggest: Math.max(...raw), travel, end: disappear.at(-1) }));
  } else {
    const ops = appear.filter((f) => f.op !== null).map((f) => f.op);
    ok(`ledge (${tag}): no movement (the room at once, the ledge never translated) but a short fade`,
      appear.every((f) => f.seam === null || Math.abs(f.seam) <= 0.5) && ops.some((o) => o > 0 && o < 1) && ops.at(-1) === 1 && disappear.at(-1).op === null, JSON.stringify({ ops: ops.slice(0, 6) }));
  }
  ok(`ledge (${tag}): one shown with the page does not move`, still === 0, String(still));
  ok(`ledge (${tag}): no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- floating (ComposerDock): the shadow's layer
   follows the ledge. The floating shadow is a layer of the card's (::before) grown up over the room the ledge shows
   (a registered length animated with the card's margin): every frame while a file's limit brings the ledge out and
   the file's removal takes it back (the conversation example, floating), the layer's top is the ledge's visible
   top, so the shadow moves with it, one shape */
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${pw.GALLERY}/?lang=ko&layout=float#/conversation-example`);
  const ex = p.locator('[data-demo="conversation-example"]');
  await ex.locator('.sg-composer-dock .sg-composer').waitFor();
  await p.evaluate(() => document.fonts.ready);
  const sample = () => p.evaluate(() => new Promise((done) => {
    const card = document.querySelector('[data-demo="conversation-example"] .sg-composer-dock__main > .sg-composer'), frames = [];
    const t0 = performance.now();
    const tick = () => {
      const l = card.querySelector('.sg-composer__ledge');
      if (l) frames.push({ main: card.getBoundingClientRect().top + parseFloat(getComputedStyle(card, '::before').top), ledge: l.getBoundingClientRect().top });
      if (performance.now() - t0 < 1200) requestAnimationFrame(tick); else done(frames);
    };
    requestAnimationFrame(tick);
  }));
  const inP = sample(); await ex.getByRole('button', { name: '파일 첨부' }).click(); const comeIn = await inP;
  /* the upload over (the card's remove button named by the file) */
  await ex.locator('.sg-attachment').first().waitFor();
  await p.waitForTimeout(3500);
  const outP = sample(); await ex.locator('.sg-composer__tray .sg-attachment button').last().click(); const goOut = await outP;
  const off = (f) => Math.max(0, ...f.map((x) => Math.abs(x.main - x.ledge)));
  const moved = (f) => f.length > 1 && Math.abs(f.at(-1).ledge - f[0].ledge) > 10;
  ok(`floating: the shadow's layer keeps its top on the ledge's every frame, coming out and going back`,
    moved(comeIn) && moved(goOut) && off(comeIn) <= 0.5 && off(goOut) <= 0.5,
    JSON.stringify({ in: { frames: comeIn.length, off: off(comeIn) }, out: { frames: goOut.length, off: off(goOut) } }));
  ok('floating: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await b.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
