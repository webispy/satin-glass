// Settings decide at the nearest boundary (design-language.md, 4. 접근성 · 8. 깊이와 레이어):
//   · a dark island inside a light page draws dark shadows and dark depth (tokens re-declared on every theme element)
//   · a normal theme inside a high-contrast one gets its normal 1 px glass rim back; high contrast turns depth into
//     outlines; system high contrast without a theme attribute does too
//   · reduced motion: the nearest data-sg-reduce-motion decides for CSS springs (an inner "false" stops an outer
//     "true"), sibling areas do not affect each other, and the JS springs agree
//   · reduce transparency reaches portals: a menu opened with it on is solid, with no backdrop blur
//   · depth by role: floating dense glass vs an overlay, a light handle in every theme, a selection outline in high
//     contrast
//   · a brand colour's tokens (accentTokens) give each theme its own shade, forced or the system's
//   · tokens reach the controls: a control text role and a spacing step changed by a theme change buttons, labels,
//     Stack
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/settings.spec.mjs; or by hand against a served docs build:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/settings -g 'hover, dark-hc'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'. Every test sets its own motion and language, as the suite did. The
//   settings are what this suite checks, so a test on the page the suite opened in light mode, where elements put in
//   the page read the page's own settings, leaves Q's theme and transparency out; so do the system high contrast test
//   (no theme attribute) and the portals' (light, reduced transparency); the type and switch tests leave the theme
//   out. The header, anchored panel and language tests read positions and words, and take Q's theme)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: Button, SegmentedControl   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): the suite ran its first part on one
// page, putting elements into it and reading them; each part (nested themes; the nearest boundary at any depth; the
// hover in each of the four themes; the hover in a nested theme; without backdrop filters; the system's reduced
// transparency and reduced motion; the JS springs; depth by role) is a test on a page of its own, opened as that one
// was. The suite's other blocks are a test each, one for each width of the header. The checks are the suite's own
// lines, with the same names. The system's reduced transparency and high contrast are emulated in Chromium only:
// those tests skip in the other engines, which the suite did not run them in. Fixed waits replaced: after opening a
// page (500 to 900 ms), until its page is there and still (pw.quiet); after a hover or a focus (250, 300 ms), until
// the element is hovered (or focused), the read then waiting out the background's transition as before; after a
// scroll, a click, a resize or the language chosen (150 to 600 ms), until the page is still. None kept. The page errors
// of every test are checked together at the end of the run (line-reporter.mjs).
import { test, check, skip, withQ, engine, pw, hook } from '../fixtures.mjs';
import { accentTokens } from '../../../packages/tokens/dist/index.js';

/* Q's theme and transparency left out where the page's own settings are read (or painted colours), its theme where
   the test names one */
const PAINT = ['mode', 'hc', 'rt'], THEME = ['mode', 'hc'];
/* until the page is still (pw.quiet), `ms` the wait the suite took there, three times it (3 s at least) the most */
const settle = (p, ms = 300) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
/* a docs page, once it is there (its page drawn, 10 s at most) and still */
const go = async (p, url, ms = 700) => {
  await p.goto(url);
  await pw.until(p, () => !!document.querySelector('.docs__page:not(:empty)'), null, { max: 10000 });
  await settle(p, ms);
};
/* until the element `sel` is under the pointer (3 s at most), in the page or in the frame `frame` */
const hovering = (p, sel, frame = null) => pw.until(p, ([sel, frame]) => {
  const d = frame ? document.getElementById(frame)?.contentDocument : document;
  return !!d?.querySelector(sel)?.matches(':hover');
}, [sel, frame]);
/* the blocks after the system's reduced motion ran on the page it left with reduced motion set to 'no-preference' */
const AFTER_RM = { reducedMotion: 'no-preference' };
/* the page the suite's first part ran on, light */
const overview = async (newPage, options = {}) => {
  const p = await newPage({ viewport: { width: 1000, height: 800 }, ...options });
  await go(p, `${pw.GALLERY}/${withQ('mode=light', PAINT)}#/overview`, 700);
  return p;
};

/* ---------------------------------------------------------------- nested themes (CSS only) */
test('nested themes and reduced motion areas', async ({ newPage }) => {
  const p = await overview(newPage);
  const r = await p.evaluate(() => {
    const mk = (html) => { const d = document.createElement('div'); d.innerHTML = html; document.body.appendChild(d); return d; };
    const host = mk(`
      <div data-sg-theme="light" id="L"><div data-sg-theme="dark" id="D"><span id="Dk"></span></div></div>
      <div data-sg-theme="light-hc" id="H"><div data-sg-theme="light" id="N"><div class="sg-glass" id="Ng" style="width:40px;height:20px"></div></div></div>
      <div data-sg-reduce-motion="true" data-sg-motion="lively" id="RT"><div data-sg-reduce-motion="false" data-sg-motion="calm" id="RF"><span id="RFk"></span></div></div>
      <div data-sg-reduce-motion="false" data-sg-motion="calm" id="S1"></div><div data-sg-reduce-motion="true" data-sg-motion="calm" id="S2"></div>`);
    const v = (id, k) => getComputedStyle(document.getElementById(id)).getPropertyValue(k).trim();
    const out = {
      lightShadow: v('L', '--sg-shadow-md'), darkShadow: v('Dk', '--sg-shadow-md'),
      darkDepth: v('Dk', '--sg-depth-raised'), lightDepth: v('L', '--sg-depth-raised'),
      hcDepth: v('H', '--sg-depth-inset'), innerRim: ((c) => `${c.paddingTop} ${c.boxShadow}`)(getComputedStyle(document.getElementById('Ng'), '::before')),
      rtSnappy: v('RT', '--sg-spring-snappy-duration'), rfSnappy: v('RFk', '--sg-spring-snappy-duration'),
      s1: v('S1', '--sg-spring-snappy-duration'), s2: v('S2', '--sg-spring-snappy-duration'),
    };
    host.remove();
    return out;
  });
  check('a dark island draws dark shadows (not the page\'s light ones)', r.darkShadow !== r.lightShadow, `${r.lightShadow.slice(0, 48)}… / ${r.darkShadow.slice(0, 48)}…`);
  check('a dark island draws its own depth', r.darkDepth !== r.lightDepth);
  check('high contrast turns depth into an outline', /inset 0(px)? 0(px)? 0(px)? 1px/.test(r.hcDepth), r.hcDepth);
  check('a normal theme inside high contrast gets its 1 px glass rim back', r.innerRim === '1px none', r.innerRim);
  check('reduced motion: an inner "false" stops an outer "true" (calm springs inside)', r.rfSnappy !== r.rtSnappy, `outer ${r.rtSnappy}, inner ${r.rfSnappy}`);
  check('reduced motion: sibling areas decide for themselves', r.s1 !== r.s2, `${r.s1} / ${r.s2}`);
});

/* the nearest boundary decides at any depth, for the components' rules as for the springs: true → false → true, for
   reduced motion (the pointer sheen is off, a pressed button does not press in) and reduced transparency (solid, no
   blur), the class-only boundary included */
const deep = async (p) => p.evaluate(() => {
  const d = document.createElement('div');
  d.innerHTML = `
    <div data-sg-reduce-motion="true" data-sg-motion="lively"><i class="sg-glass m" id="m1"></i><b class="sg-spinner" id="sp1"></b>
      <div data-sg-reduce-motion="false"><i class="sg-glass m" id="m2"></i><b class="sg-spinner" id="sp2"></b>
        <div data-sg-reduce-motion="true"><i class="sg-glass m" id="m3"></i><b class="sg-spinner" id="sp3"></b></div>
        <div data-sg-reduce-motion="system"><i class="sg-glass m" id="m4"></i></div></div></div>
    <div data-sg-reduce-transparency="true"><i class="sg-glass t" id="t1"></i>
      <div data-sg-reduce-transparency="false"><i class="sg-glass t" id="t2"></i>
        <div class="sg-reduce-transparency"><i class="sg-glass t" id="t3"></i></div>
        <div data-sg-reduce-transparency="system"><i class="sg-glass t" id="t4"></i></div></div></div>
    <div data-sg-theme="light" data-sg-reduce-transparency="true"><i class="sg-glass sg-glass--clear" data-tint style="--sg-tint:#369" id="tc"></i>
      <div class="sg-appbar" data-transparent-top data-at-top><div class="sg-glass sg-appbar__bar" id="bar"></div></div>
      <div class="sg-appbar" data-transparent-top><div class="sg-glass sg-appbar__bar" id="bar2"></div></div></div>
    <i class="sg-glass m t" id="pg"></i>`;
  document.body.appendChild(d);
  const cs = (id, pe) => getComputedStyle(document.getElementById(id), pe);
  const sheen = (id) => cs(id, '::after').display;
  const blur = (id) => { const s = cs(id); return (s.backdropFilter || s.webkitBackdropFilter || 'none') !== 'none'; };
  /* solid: the fill's alpha is 1 */
  const solid = (id) => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#0000'; c.fillStyle = cs(id).backgroundColor; c.fillRect(0, 0, 1, 1); return c.getImageData(0, 0, 1, 1).data[3] === 255; };
  const alpha = (id) => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#0000'; c.fillStyle = cs(id).backgroundColor; c.fillRect(0, 0, 1, 1); return c.getImageData(0, 0, 1, 1).data[3]; };
  /* luma and alpha of the same sample: a transparent background reads as black, so a dark plate needs both */
  const luma = (id) => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = cs(id).backgroundColor; c.fillRect(0, 0, 1, 1); const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data; return { l: Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b), a }; };
  const out = {
    sheen: ['m1', 'm2', 'm3', 'm4', 'pg'].map(sheen),
    spin: ['sp1', 'sp2', 'sp3'].map((id) => cs(id).animationDuration),
    blur: ['t1', 't2', 't3', 't4', 'pg'].map(blur),
    solid: ['t1', 't2', 't3', 't4', 'pg'].map(solid),
    clearTint: luma('tc'), bar: [alpha('bar'), blur('bar'), alpha('bar2'), blur('bar2')],
    /* nothing else painted at the top: the depth layer, the rim and the sheen (#303) */
    barTop: (() => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#0000'; c.fillStyle = cs('bar').getPropertyValue('--sg-bar-depth').trim() || '#0000'; c.fillRect(0, 0, 1, 1); return [c.getImageData(0, 0, 1, 1).data[3], cs('bar', '::before').opacity, cs('bar', '::after').opacity]; })(),
  };
  d.remove(); return out;
});

test('the nearest boundary at any depth', async ({ newPage }) => {
  const p = await overview(newPage);
  const v = await deep(p);
  check('reduced motion at any depth: true → false → true (sheen off, on, off; system and the page follow the system: on)', v.sheen.join() === 'none,block,none,block,block', v.sheen.join());
  check('reduced motion at any depth: the spinner turns slower only where reduced', v.spin.join() === '1.4s,0.8s,1.4s', v.spin.join());
  check('reduced transparency at any depth: true → false → class (no blur, blur, no blur; system and the page: blur)', v.blur.join() === 'false,true,false,true,true', v.blur.join());
  check('reduced transparency at any depth: solid where reduced, see-through elsewhere', v.solid.join() === 'true,false,true,false,false', v.solid.join());
  check('reduced transparency: tinted clear glass keeps its dark plate under white ink (light theme)', v.clearTint.l < 60 && v.clearTint.a === 255, `luma ${v.clearTint.l}, alpha ${v.clearTint.a}`);
  check('reduced transparency: an app bar see-through at the top stays unpainted there, and is solid without blur once content is under it', v.bar.join() === '0,false,255,false' && v.barTop.join() === '0,0,0', `${v.bar.join()} · top ${v.barTop.join()}`);
});

/* a glass button hovered with reduced transparency stays solid: hover shades its solid fill, it does not mix in the
   translucent highlight (#90); without it, hover still lifts toward the highlight */
for (const theme of ['light', 'dark', 'light-hc', 'dark-hc']) {
  test(`hover, ${theme}: glass buttons and glass search fields`, async ({ newPage }) => {
    const p = await overview(newPage);
    const ids = await p.evaluate((theme) => {
      const d = document.createElement('div'); d.id = 'hov'; d.style.cssText = 'position: fixed; left: 20px; top: 20px; z-index: 99999; display: flex; gap: 20px';
      /* a glass button and a glass search field (its control), with reduced transparency and without */
      /* the glass search field as SearchField draws it: the glass on the control itself */
      const field = (id, inner = 'Find', off = false) => `<div class="sg-search sg-search--glass" style="width: 140px"><div class="sg-field"${off ? ' data-disabled="true"' : ''}><div class="sg-field__control sg-glass" id="${id}" style="height: 36px">${inner}</div></div></div>`;
      d.innerHTML = `<div data-sg-theme="${theme}" data-sg-reduce-transparency="true" style="display: flex; gap: 12px"><button class="sg-button sg-button--glass sg-glass" id="gbr">A</button>${field('sfr')}</div>
        <div data-sg-theme="${theme}" data-sg-reduce-transparency="false" style="display: flex; gap: 12px"><button class="sg-button sg-button--glass sg-glass" id="gbn">B</button>${field('sfn')}
          ${field('sff', '<input id="sffi" style="width: 60px" aria-label="find">')}${field('sfd', 'Off', true)}
          <button class="sg-button sg-button--glass sg-glass sg-glass--clear" id="cbn">C</button></div>`;
      document.body.appendChild(d); return ['gbr', 'gbn', 'sfr', 'sfn', 'cbn'];
    }, theme);
    const look = {};
    /* the background's alpha (0-255) and its colour, read through a canvas */
    /* once the background's transition is over: WebKit on a CI runner was still in it 250-300 ms after the hover or
       the focus, and read a colour half way (#113) */
    const read = (el) => el.evaluate(async (e) => {
      await Promise.all(e.getAnimations().map((a) => a.finished.catch(() => {})));
      const bg = getComputedStyle(e).backgroundColor, c = document.createElement('canvas').getContext('2d');
      c.fillStyle = '#0000'; c.fillStyle = bg; c.fillRect(0, 0, 1, 1);
      return { bg, alpha: c.getImageData(0, 0, 1, 1).data[3], image: /gradient/.test(getComputedStyle(e).backgroundImage) };
    });
    for (const id of ids) {
      const el = p.locator(`#${id}`);
      const rest = await read(el);
      await el.hover(); await hovering(p, `#${id}`);
      const hov = await read(el);
      look[id] = { rest: rest.alpha, alpha: hov.alpha, changed: hov.bg !== rest.bg, image: hov.image };
    }
    /* a focused search field keeps its focus surface under the pointer */
    /* a clear glass button hovers with its own highlight (a 35% white, set on clear glass), mixed in at the theme's
       amount: the expected colour, worked out by the browser from the button's own values */
    const clearExpected = await p.locator('#cbn').evaluate((e) => {
      const cs = getComputedStyle(e), probe = document.createElement('i');
      probe.style.backgroundColor = `color-mix(in oklab, ${cs.getPropertyValue('--_fill').trim()}, ${cs.getPropertyValue('--sg-glass-highlight').trim()} 30%)`;
      document.body.appendChild(probe); const v = getComputedStyle(probe).backgroundColor; probe.remove(); return v;
    });
    const same = (a, b) => p.evaluate(([a, b]) => { const px = (c) => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = '#0000'; x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; }; const [p1, p2] = [px(a), px(b)]; return p1.every((v, i) => Math.abs(v - p2[i]) <= 3); }, [a, b]);   /* engines round nested colour mixes a little differently */
    await p.locator('#cbn').hover(); await hovering(p, '#cbn');
    const clearHov = await read(p.locator('#cbn'));
    /* a disabled glass search field does not answer the pointer, as a disabled glass button does not */
    const fd = p.locator('#sfd'); const offBg = await read(fd); await fd.hover(); await hovering(p, '#sfd'); const offHov = await read(fd);
    /* a focused search field (its input focused) keeps its focus surface under the pointer */
    const ff = p.locator('#sff');
    await p.locator('#sffi').focus(); await pw.until(p, () => document.activeElement?.id === 'sffi');
    const focusBg = await read(ff); await ff.hover(); await hovering(p, '#sff'); const focusHov = await read(ff);
    await p.mouse.move(0, 0); await p.evaluate(() => document.getElementById('hov').remove());
    check(`reduced transparency: a hovered glass button stays solid and still shows the hover (${theme})`, look.gbr.alpha === 255 && look.gbr.changed && look.gbn.changed, JSON.stringify({ gbr: look.gbr, gbn: look.gbn }));
    /* in high contrast glass is solid, and its highlight is transparent: hover shades the fill instead of mixing that in,
       which took the fill to 70% (#95). Over working glass in the normal themes, hover lifts toward the highlight (in dark
       themes a faint, see-through white, so the hovered glass is a little clearer, as designed) */
    const hc = theme.endsWith('-hc');
    if (hc) check(`high contrast: a hovered glass button stays as opaque as at rest (${theme}, #95)`, look.gbn.alpha >= look.gbn.rest && look.gbn.changed, JSON.stringify(look.gbn));
    /* the glass search field keeps its glass on hover, as a glass button does, instead of the field's own groove tint
       (#96): solid with reduced transparency, solid in high contrast, and the hover shows */
    check(`a hovered glass search field keeps its glass and its depth, and the hover shows (${theme}, #96)`,
      look.sfr.alpha === 255 && look.sfr.changed && look.sfn.changed && look.sfn.image && (!hc || look.sfn.alpha >= look.sfn.rest) && look.sfn.alpha === look.gbn.alpha, JSON.stringify({ sfr: look.sfr, sfn: look.sfn, gbn: look.gbn }));
    check(`a disabled glass search field does not answer the pointer (${theme})`, offHov.bg === offBg.bg && offHov.image, JSON.stringify({ offBg, offHov }));
    check(`a focused glass search field keeps its focus surface under the pointer (${theme})`, focusHov.bg === focusBg.bg, JSON.stringify({ focusBg, focusHov }));
    if (!hc) check(`a hovered clear glass button mixes in its own highlight (${theme})`, await same(clearHov.bg, clearExpected), `${clearHov.bg} / expected ${clearExpected}`);
  });
}

/* the hover tint is the nearest theme's: a normal theme inside a high-contrast one hovers as a normal theme does */
test('hover in a normal theme inside a high-contrast one', async ({ newPage }) => {
  const p = await overview(newPage);
  await p.evaluate(() => {
    const d = document.createElement('div'); d.id = 'nest'; d.style.cssText = 'position: fixed; left: 20px; top: 20px; z-index: 99999; display: flex; gap: 20px';
    d.innerHTML = `<div data-sg-theme="light" data-sg-reduce-transparency="false"><button class="sg-button sg-button--glass sg-glass" id="nl">L</button></div>
      <div data-sg-theme="light-hc" data-sg-reduce-transparency="false"><div data-sg-theme="light"><button class="sg-button sg-button--glass sg-glass" id="nhl">N</button></div></div>`;
    document.body.appendChild(d);
  });
  const hovered = async (id) => { const el = p.locator(`#${id}`); await el.hover(); await hovering(p, `#${id}`); return el.evaluate(async (e) => { await Promise.all(e.getAnimations().map((a) => a.finished.catch(() => {}))); return getComputedStyle(e).backgroundColor; }); };
  const plain = await hovered('nl'), nested = await hovered('nhl');
  await p.mouse.move(0, 0); await p.evaluate(() => document.getElementById('nest').remove());
  check('a normal theme inside a high-contrast one hovers its glass as a normal theme does (#95)', plain === nested, `${plain} / ${nested}`);
});

/* without backdrop filters (#92): the page's styles again in a frame, the @supports (backdrop-filter) rules left out, as a
   browser without them reads the stylesheet. Glass is solid there; clear glass, standalone or as a button, takes its dark
   plate under its white ink, and a hovered glass button stays solid */
test('without backdrop filters', async ({ newPage }) => {
  const p = await overview(newPage);
  const nb = await p.evaluate(async () => {
    const keep = (r) => !(r instanceof CSSSupportsRule && /backdrop-filter/.test(r.conditionText));
    const css = [...document.styleSheets].map((sh) => { try { return [...sh.cssRules].filter(keep).map((r) => r.cssText).join('\n'); } catch { return ''; } }).join('\n');
    const f = document.createElement('iframe'); f.id = 'nbf'; f.style.cssText = 'position: fixed; left: 0; top: 0; width: 600px; height: 200px; border: 0; z-index: 99999';
    document.body.appendChild(f);
    const d = f.contentDocument; d.open(); d.write(`<!doctype html><style>${css}</style><body>
      ${['light', 'dark'].map((t) => `<div data-sg-theme="${t}" data-sg-reduce-transparency="false" style="display: flex; gap: 12px; padding: 8px">
        <div class="sg-glass sg-glass--clear" id="c-${t}" style="width: 40px; height: 30px">x</div>
        <button class="sg-button sg-button--glass sg-glass sg-glass--clear" id="cb-${t}">Clear</button>
        <button class="sg-button sg-button--glass sg-glass" id="gb-${t}">Glass</button>
        <div class="sg-glass sg-glass--clear" id="cp-${t}" style="padding: 6px"><button class="sg-button sg-button--glass sg-glass" id="nb-${t}">In</button></div>
        <div class="sg-search sg-search--glass" style="width: 120px"><div class="sg-field"><div class="sg-field__control sg-glass" id="sf-${t}" style="height: 34px">Find</div></div></div></div>`).join('')}</body>`); d.close();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return true;
  });
  const read = (id) => p.evaluate(async (id) => {
    const d = document.getElementById('nbf').contentDocument, e = d.getElementById(id);
    await Promise.all(e.getAnimations().map((a) => a.finished.catch(() => {})));   /* a hover's transition over (#113) */
    const cs = getComputedStyle(e);
    const px = (c) => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = '#0000'; x.fillStyle = c; x.fillRect(0, 0, 1, 1); const [r, g, b, a] = x.getImageData(0, 0, 1, 1).data; return { l: Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b), a }; };
    const r = e.getBoundingClientRect(), fr = document.getElementById('nbf').getBoundingClientRect();
    return { bg: px(cs.backgroundColor), ink: px(cs.color), filter: cs.backdropFilter || cs.webkitBackdropFilter || 'none', x: fr.left + r.left + r.width / 2, y: fr.top + r.top + r.height / 2 };
  }, id);
  const out = {};
  for (const t of ['light', 'dark']) {
    const c = await read(`c-${t}`), cb = await read(`cb-${t}`), gb = await read(`gb-${t}`), cp = await read(`cp-${t}`), nbt = await read(`nb-${t}`), sf = await read(`sf-${t}`);
    await p.mouse.move(gb.x, gb.y); await hovering(p, `#gb-${t}`, 'nbf');
    const gh = await read(`gb-${t}`);
    await p.mouse.move(cb.x, cb.y); await hovering(p, `#cb-${t}`, 'nbf');
    const ch = await read(`cb-${t}`);
    await p.mouse.move(sf.x, sf.y); await hovering(p, `#sf-${t}`, 'nbf');
    const sh = await read(`sf-${t}`);
    out[t] = { c, cb, gb, gh, ch, cp, nbt, sf, sh };
  }
  await p.mouse.move(0, 400); await p.evaluate(() => document.getElementById('nbf').remove());
  const plate = (x) => x.bg.a === 255 && x.bg.l < 60 && x.ink.l > 200;
  for (const t of ['light', 'dark']) {
    const o = out[t];
    check(`without backdrop filters, clear glass and a clear glass button sit on the dark plate under white ink (${t}, #92)`, nb && o.c.filter === 'none' && plate(o.c) && plate(o.cb), JSON.stringify({ c: o.c, cb: o.cb }));
    check(`without backdrop filters, glass buttons are solid at rest and hovered, and the hover shows on the plate too (${t}, #92)`,
      o.gb.bg.a === 255 && o.gh.bg.a === 255 && o.ch.bg.a === 255 && o.gh.bg.l !== o.gb.bg.l && Math.abs(o.ch.bg.l - o.cb.bg.l) >= 5, JSON.stringify({ gb: o.gb.bg, gh: o.gh.bg, cb: o.cb.bg, ch: o.ch.bg }));
    check(`without backdrop filters, a glass button inside clear glass stays flat over the plate, under white ink (${t}, #92)`, plate(o.cp) && o.nbt.bg.a === 0 && o.nbt.ink.l > 200, JSON.stringify({ cp: o.cp.bg, nb: o.nbt }));
    check(`without backdrop filters, the glass search field is solid at rest and hovered, and the hover shows (${t}, #92, #96)`, o.sf.bg.a === 255 && o.sh.bg.a === 255 && o.sh.bg.l !== o.sf.bg.l, JSON.stringify({ sf: o.sf.bg, sh: o.sh.bg }));
  }
});

/* the system's reduced transparency (Chromium can emulate it): "system" and the page follow it, an explicit "false" does not */
test('the system\'s reduced transparency', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('system reduced transparency: "system" and the page go solid, an explicit "false" stays glass', `${engine} does not emulate it here`);
  const p = await overview(newPage);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
  const s = await deep(p);
  check('system reduced transparency: "system" and the page go solid, an explicit "false" stays glass', s.solid.join() === 'true,false,true,true,true', s.solid.join());
  await cdp.send('Emulation.setEmulatedMedia', { features: [] });
});
test('the system\'s reduced motion', async ({ newPage }) => {
  const p = await overview(newPage);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  const r = await deep(p);
  check('system reduced motion: an explicit "false" still keeps motion, "system" inside it and the page reduce', r.sheen.join() === 'none,block,none,none,none', r.sheen.join());
});

/* the JS springs read the same nearest setting */
test('the JS springs read the nearest setting', async ({ newPage }) => {
  const p = await overview(newPage, AFTER_RM);
  const js = await p.evaluate(() => {
    const d = document.createElement('div');
    d.innerHTML = '<div data-sg-reduce-motion="true"><div data-sg-reduce-motion="false"><i id="jf"></i></div><i id="jt"></i></div><i id="jn"></i>';
    document.body.appendChild(d);
    const has = (id) => document.getElementById(id).closest('[data-sg-reduce-motion]')?.getAttribute('data-sg-reduce-motion') ?? 'system';
    const res = [has('jf'), has('jt'), has('jn')];
    d.remove(); return res;
  });
  check('JS: the nearest setting decides (inner false, outer true, none → system)', js.join() === 'false,true,system', js.join());
});

/* ---------------------------------------------------------------- system high contrast without a theme attribute */
test('system high contrast without a theme attribute', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('system high contrast without a theme attribute', `${engine} does not emulate it here (the suite read it in Chromium only)`);
  const q = await newPage({ viewport: { width: 800, height: 600 } });
  const cdp = await q.context().newCDPSession(q);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-contrast', value: 'more' }] });
  await go(q, `${pw.GALLERY}/${withQ('', PAINT)}#/overview`, 500);
  const d = await q.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sg-depth-inset').trim());
  check('system high contrast without a theme attribute: depth becomes outlines on :root', /1px/.test(d) && !/rgba/.test(d), d);
  /* a glass button under no theme follows the system's high contrast on hover too: as opaque as at rest (#95) */
  await q.evaluate(() => { const b = document.createElement('button'); b.className = 'sg-button sg-button--glass sg-glass'; b.id = 'sysb'; b.textContent = 'S'; b.style.cssText = 'position: fixed; left: 20px; top: 20px; z-index: 99999'; document.body.appendChild(b); });
  const alpha = () => q.locator('#sysb').evaluate(async (e) => { await Promise.all(e.getAnimations().map((a) => a.finished.catch(() => {}))); const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#0000'; c.fillStyle = getComputedStyle(e).backgroundColor; c.fillRect(0, 0, 1, 1); return c.getImageData(0, 0, 1, 1).data[3]; });
  const bgOf = () => q.locator('#sysb').evaluate((e) => getComputedStyle(e).backgroundColor);
  const rim = await q.evaluate(() => getComputedStyle(document.getElementById('sysb'), '::before').boxShadow);
  check('system high contrast without a theme attribute: glass draws its rim as a solid 1.5 px inner line (#608 R-102)', / 1\.5px inset/.test(rim), rim);
  const rest = await alpha(), restBg = await bgOf(); await q.locator('#sysb').hover(); await hovering(q, '#sysb'); const hov = await alpha(), hovBg = await bgOf();
  check('system high contrast without a theme attribute: a hovered glass button stays as opaque as at rest, and the hover shows (#95)', hov >= rest && hovBg !== restBg, `${rest} → ${hov}; ${restBg} → ${hovBg}`);
});

/* ---------------------------------------------------------------- high contrast at the nearest boundary (#608 R-098, R-217): the parts
   whose look differs in high contrast, in every nesting of a default and a high-contrast theme and under the system's
   setting with no theme, each as under that theme alone */
test('high contrast is decided at the nearest boundary', async ({ newPage }) => {
  const PARTS = ['filled', 'tinted', 'neutral', 'plain', 'glass'].flatMap((v) => ['', 'disabled', 'aria-pressed="true"', 'aria-pressed="true" disabled'].map((a) => `<button class="sg-button sg-button--${v}${v === 'glass' ? ' sg-glass' : ''}" ${a}><span>A</span></button>`)).join('')
    + ['', 'disabled', 'aria-pressed="true"', 'aria-pressed="true" disabled'].map((a) => `<button class="sg-chip" ${a}>A</button>`).join('')
    + ['sg-tag', 'sg-tag sg-tag--link', 'sg-citation__pill', 'sg-attachment', 'sg-attachment__track', 'sg-attachment__fill', 'sg-codeblock', 'sg-logview', 'sg-skeleton', 'sg-tooltip', 'sg-banner', 'sg-statusbar', 'sg-select', 'sg-weekday', 'sg-calendar__cell', 'sg-calendar__chip', 'sg-check__box', 'sg-wheel__scroller', 'sg-tabs__tab', 'sg-segmented__item', 'sg-sidebar--attached', 'sg-glass sg-glass--clear', 'sg-avatar', 'sg-meter', 'sg-slider__thumb'].map((c) => `<span class="${c}">A</span>`).join('')
    + '<button class="sg-tabbar__item">A</button><button class="sg-tabbar__item" aria-selected="true">A</button><button class="sg-tabbar__item" data-hover>A</button><span class="sg-interval" data-tone="accent"><span class="sg-interval__range"></span></span><span class="sg-pagecontrol"><button class="sg-pagecontrol__dot"></button></span><div class="sg-composer-dock__above"><button class="sg-chip" aria-pressed="true">A</button><button class="sg-chip" disabled>A</button><div class="sg-banner">A</div></div><div class="sg-tabs sg-tabs--pill"><div class="sg-tabs__list"><button class="sg-tabs__tab" aria-selected="true">A</button><button class="sg-tabs__tab">B</button></div></div><table class="sg-table"><tbody><tr><td class="sg-table__vline">A</td></tr></tbody></table><span class="sg-barmeter" data-tone="accent"><span class="sg-barmeter__fill"></span></span><span class="sg-meter"><span class="sg-meter__fill"></span></span><div class="sg-splitview" data-variant="panels"><div class="sg-splitview__main">A</div></div><svg><path class="sg-chart__line"/><circle class="sg-scatter__point"/><g data-picking="true"><circle class="sg-scatter__point" style="--_c:teal"/><circle class="sg-scatter__point" data-picked="true" style="--_c:teal"/><circle class="sg-scatter__point" data-active="true" style="--_c:teal"/></g><circle class="sg-donut__track"/><path class="sg-spanchart__sheen"/></svg>';
  const look = (p, themes) => p.evaluate(([html, themes]) => {
    const host = document.createElement('div'); let at = host;
    for (const t of themes.length ? themes : [null]) { const d = document.createElement('div'); d.className = 'sg-root'; if (t) d.dataset.sgTheme = t; at.append(d); at = d; }
    at.innerHTML = html; document.body.append(host);
    const P = ['backgroundColor', 'backgroundImage', 'color', 'opacity', 'boxShadow', 'outlineStyle', 'outlineWidth', 'borderBottomColor', 'borderInlineEndColor', 'display', 'stroke', 'strokeWidth', 'fill', 'r', 'content', 'maskImage', 'paddingTop'];
    const out = [...at.querySelectorAll('*')].map((e) => [e.getAttribute('class') + ' ' + (e.disabled ? 'disabled ' : '') + (e.getAttribute('aria-pressed') ?? ''), ...[null, '::before', '::after'].map((ps) => { const c = getComputedStyle(e, ps); return P.map((k) => c[k]).join(' | '); })]);
    host.remove(); return out;
  }, [PARTS, themes]);
  const unlike = (a, b) => a.flatMap((x, i) => (JSON.stringify(x) === JSON.stringify(b[i]) ? [] : [[x, b[i]]]));
  const p = await newPage(); await go(p, `${pw.GALLERY}/${withQ('rm=1', PAINT)}#/overview`, 500);
  const light = await look(p, ['light']), hc = await look(p, ['light-hc']);
  check('the parts differ between the default and the high-contrast theme (what is compared below)', light.length === hc.length && unlike(light, hc).length > 50, `${unlike(light, hc).length} of ${light.length}`);
  for (const [themes, want] of [[['light-hc', 'light'], light], [['light', 'light-hc'], hc], [['light', 'light-hc', 'light'], light], [['light-hc', 'light', 'light-hc'], hc]]) {
    const d = unlike(want, await look(p, themes));
    check(`${themes.join(' > ')}: every part as under ${themes.at(-1)} alone`, d.length === 0, JSON.stringify(d.slice(0, 2)));
  }
  /* the dark theme's own looks (an avatar's deep disc, #608 R-216; the tint) stop at the next theme too */
  const dark = await look(p, ['dark']), avatar = (r) => r.find(([c]) => c.startsWith('sg-avatar '))[1];
  check('an avatar is pale in light and dark high contrast, deep in dark', avatar(light) !== avatar(dark) && avatar(await look(p, ['dark-hc'])).split(' | ')[0] === avatar(light).split(' | ')[0], `${avatar(light)} / ${avatar(dark)}`);
  for (const [themes, want] of [[['dark', 'light'], light], [['light', 'dark'], dark], [['dark-hc', 'dark'], dark], [['dark', 'light-hc'], hc]]) {
    const d = unlike(want, await look(p, themes));
    check(`${themes.join(' > ')}: every part as under ${themes.at(-1)} alone`, d.length === 0, JSON.stringify(d.slice(0, 2)));
  }
  /* the tint of what is chosen follows accent colours an app sets on a plain wrapper below the theme, in every theme */
  const wrapped = await p.evaluate(() => ['light', 'dark', 'light-hc'].map((t) => { const d = document.createElement('div'); d.innerHTML = `<div class="sg-root" data-sg-theme="${t}"><div style="--sg-accent-soft: rgba(0, 128, 0, 0.2); --sg-accent-text: rgb(0, 128, 0)"><button class="sg-button sg-button--tinted">A</button><button class="sg-chip" aria-pressed="true">A</button></div></div>`; document.body.append(d);
    const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const r = [...d.querySelectorAll('button')].map((e) => { g.clearRect(0, 0, 1, 1); g.fillStyle = getComputedStyle(e).backgroundColor; g.fillRect(0, 0, 1, 1); const [red, green, blue, a] = g.getImageData(0, 0, 1, 1).data; return { red, green, blue, a: +(a / 255).toFixed(2) }; }); d.remove(); return r; }));
  check('a tinted button and a chosen chip take the accent of a wrapper: 25 % in light, 28 % in dark, the soft tint\'s 20 % in high contrast', wrapped.every((r, i) => r.every((c) => c.red < 6 && c.blue < 6 && c.green > 120 && Math.abs(c.a - [0.25, 0.28, 0.2][i]) < 0.011)), JSON.stringify(wrapped));
  /* a tab's inks lean to the label colour, of the colours an app sets below the theme too, and stay plain in high
     contrast (R-493) */
  const tabs = await p.evaluate(() => ['light', 'dark', 'light-hc', 'dark-hc'].map((t) => {
    const d = document.createElement('div');
    d.innerHTML = `<div class="sg-root" data-sg-theme="${t}"><div style="--sg-label: rgb(0, 0, 200); --sg-label-secondary: rgb(0, 200, 0); --sg-accent-text: rgb(200, 0, 0)">
      ${['', 'aria-selected="true"', 'data-hover'].map((a) => `<button class="sg-tabbar__item" ${a}>A<svg></svg></button>`).join('')}
      ${['color-mix(in oklab, var(--sg-label) 80%, var(--sg-label-secondary))', 'color-mix(in oklab, var(--sg-accent-text), var(--sg-label))', 'var(--sg-label-secondary)', 'var(--sg-accent-text)'].map((c) => `<i style="color: ${c}"></i>`).join('')}</div></div>`;
    document.body.append(d);
    const ink = (e) => getComputedStyle(e).color, [mixed, chosen, plain, accent] = [...d.querySelectorAll('i')].map(ink);
    const want = t.endsWith('-hc') ? [plain, accent, accent] : [mixed, chosen, chosen], got = [...d.querySelectorAll('button')].map((e) => [ink(e), ink(e.firstElementChild)]);
    d.remove();
    return { t, got, ok: mixed !== plain && chosen !== accent && got.every((g, i) => g.every((x) => x === want[i])) };
  }));
  check('a tab and its icon: 80 % label at rest, half accent text and half label when chosen or held over, the plain inks in high contrast', tabs.every((x) => x.ok), JSON.stringify(tabs.filter((x) => !x.ok)));
  /* a scatter's marks as drawn: the hollow ones' radius comes from the stylesheet */
  const marks = await p.evaluate(() => ['light', 'light-hc'].map((t) => { const d = document.createElement('div'); d.innerHTML = `<div class="sg-root" data-sg-theme="${t}"><svg width="60" height="20"><g data-picking="true">${['', 'data-picked="true"', 'data-active="true"'].map((a, i) => `<circle class="sg-scatter__point" ${a} cx="${10 + i * 20}" cy="10" r="${i === 1 ? 6.5 : 5}" style="--_c: rgb(0, 128, 128)"/>`).join('')}</g></svg></div>`; document.body.append(d);
    const r = [...d.querySelectorAll('circle')].map((e) => { const c = getComputedStyle(e); return { d: e.getBBox().width, solid: c.fill === 'rgb(0, 128, 128)', own: c.stroke === 'rgb(0, 128, 128)' }; }); d.remove(); return r; }));
  check('scatter: with points picked the others are solid by default, and hollow in their own colour in high contrast, the active one hollow too', JSON.stringify(marks) === JSON.stringify([[{ d: 10, solid: true, own: false }, { d: 13, solid: true, own: false }, { d: 10, solid: true, own: false }], [{ d: 9, solid: false, own: true }, { d: 13, solid: true, own: false }, { d: 9, solid: false, own: false }]]), JSON.stringify(marks));
  /* clear glass that is itself the boundary: as clear glass inside one */
  const own = await p.evaluate(() => ['light', 'light-hc'].map((t) => { const d = document.createElement('div'); d.innerHTML = `<div class="sg-root" data-sg-theme="${t}"><div class="sg-glass sg-glass--clear">A</div></div><div class="sg-root" data-sg-theme="dark"><div class="sg-root sg-glass sg-glass--clear" data-sg-theme="${t}">A</div></div>`; document.body.append(d);
    const r = [...d.querySelectorAll('.sg-glass')].map((e) => [getComputedStyle(e).backgroundImage, ...['backgroundImage', 'boxShadow', 'paddingTop'].map((k) => getComputedStyle(e, '::before')[k]), getComputedStyle(e, '::after').backgroundImage].join(' | ')); d.remove(); return r; }));
  check('clear glass that is itself the theme boundary looks as clear glass inside one', own.every(([a, b]) => a === b && a.includes('gradient')) && own[0][0] !== own[1][0], JSON.stringify(own));
  /* what is not available does not pass its look on: a button that is, in a chip that is not */
  const leak = await p.evaluate(() => { const d = document.createElement('div'); d.className = 'sg-root'; d.dataset.sgTheme = 'light-hc'; d.innerHTML = '<button class="sg-button sg-button--filled"><span>A</span></button><span class="sg-chip sg-chip--removable" data-disabled="true"><button class="sg-button sg-button--filled"><span>A</span></button></span>'; document.body.append(d);
    const r = [...d.querySelectorAll('.sg-button')].map((e) => { const c = getComputedStyle(e); return [c.backgroundColor, c.color, c.boxShadow].join(' | '); }); d.remove(); return r; });
  check('a button in a chip that is not available keeps its own look', leak[0] === leak[1], JSON.stringify(leak));
  await p.close();
  if (engine !== 'chromium') return skip('high contrast by the system setting', `${engine} does not emulate it here (the suite read it in Chromium only)`);
  for (const [scheme, theme] of [['light', 'light-hc'], ['dark', 'dark-hc']]) {
    const q = await newPage(); await q.emulateMedia({ contrast: 'more', colorScheme: scheme }); await go(q, `${pw.GALLERY}/${withQ('rm=1', PAINT)}#/overview`, 500);
    const d = unlike(await look(q, [theme]), await look(q, []));
    check(`the system's high contrast, ${scheme}, with no theme: every part as under ${theme}`, d.length === 0, JSON.stringify(d.slice(0, 2)));
    await q.close();
  }
  /* the system's dark scheme with no theme: the avatar's deep disc, and the firmer tint of what is chosen, as under dark */
  const q = await newPage(); await q.emulateMedia({ colorScheme: 'dark' }); await go(q, `${pw.GALLERY}/${withQ('rm=1', PAINT)}#/overview`, 500);
  const d = unlike(await look(q, ['dark']), await look(q, []));
  check('the system\'s dark scheme with no theme: every part as under dark', d.length === 0, JSON.stringify(d.slice(0, 2)));
  await q.close();
});

/* ---------------------------------------------------------------- one brand colour (accentTokens, #890) */
test('a brand colour is right in every theme, the system\'s included', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 800, height: 600 } });
  await go(p, `${pw.GALLERY}/${withQ('', PAINT)}#/overview`, 500);
  const tokens = accentTokens('#fee500');
  /* the browser's own answer for each value, on an element of the theme */
  const read = (attrs, own = tokens) => p.evaluate(([a, t]) => {
    const d = document.createElement('div'); d.className = 'sg-root';
    for (const [k, v] of Object.entries(a)) d.setAttribute(k, v);
    for (const [k, v] of Object.entries(t)) d.style.setProperty(`--sg-${k}`, v);
    const button = (attr = '') => `<button class="sg-button sg-button--filled" ${attr}>A</button>`, sw = '<button class="sg-switch" aria-checked="true"></button>';
    d.innerHTML = `${button()}${sw}${button('data-tone="danger"')}<div style="--sg-accent: rgb(1, 2, 3)">${button()}${sw}</div><div class="sg-root" data-sg-theme="light">${button()}${sw}</div>`;
    document.body.append(d);
    const face = (e) => getComputedStyle(e).backgroundColor, ink = (e) => getComputedStyle(e).color, on = (e) => getComputedStyle(e, '::after').backgroundColor;
    const [one, danger, wrapped, inner] = d.querySelectorAll('.sg-button'), [mark, wrappedMark, innerMark] = d.querySelectorAll('.sg-switch');
    const r = { face: face(one), ink: ink(one), mark: on(mark), danger: ink(danger), wrapped: face(wrapped), wrappedMark: on(wrappedMark), inner: face(inner), innerMark: on(innerMark), ring: getComputedStyle(d).getPropertyValue('--sg-focus-ring').trim() };
    d.remove(); return r;
  }, [attrs, own]);
  const forced = {};
  for (const t of ['light', 'dark', 'light-hc', 'dark-hc']) forced[t] = await read({ 'data-sg-theme': t });
  const YELLOW = 'rgb(254, 229, 0)', { light, dark } = forced;
  check('light and dark: the filled button is the brand under black; the switch is it on a dark page, a stronger shade on a light one', [light, dark].every((r) => r.face === YELLOW && r.ink === 'rgb(0, 0, 0)') && dark.mark === YELLOW && light.mark !== YELLOW, JSON.stringify([light, dark]));
  check('high contrast: a deep shade under white, a black ring in light and a white one in dark', ['light-hc', 'dark-hc'].every((t) => forced[t].face !== YELLOW && forced[t].ink === 'rgb(255, 255, 255)') && forced['light-hc'].ring === '#000000' && forced['dark-hc'].ring === '#ffffff', JSON.stringify([forced['light-hc'], forced['dark-hc']]));
  /* what fills a rail (R-497): its own shade in dark high contrast alone, the brand's or the built-in one; elsewhere the mark */
  const brandRail = `rgb(${/#(..)(..)(..)$/.exec(tokens['accent-on-rail']).slice(1).map((x) => parseInt(x, 16)).join(', ')})`;
  const fills = await p.evaluate((t) => ['light', 'dark', 'light-hc', 'dark-hc'].flatMap((theme) => [{}, t].map((own) => {
    const d = document.createElement('div'); d.className = 'sg-root'; d.dataset.sgTheme = theme;
    for (const [k, v] of Object.entries(own)) d.style.setProperty(`--sg-${k}`, v);
    d.innerHTML = '<button class="sg-switch" aria-checked="true"></button><div class="sg-progress"><div class="sg-progress__bar"></div></div><div class="sg-slider"><div class="sg-slider__track"><div class="sg-slider__fill"></div></div></div><span class="sg-barmeter" data-tone="warning"><span class="sg-barmeter__fill"></span></span><i style="color: var(--sg-accent-mark, var(--sg-accent))"></i>';
    document.body.append(d);
    const face = (s, e) => getComputedStyle(d.querySelector(s), e).backgroundColor, r = { theme, brand: 'accent' in own, rail: face('.sg-switch', '::after'), bar: face('.sg-progress__bar'), slider: face('.sg-slider__fill'), warning: face('.sg-barmeter__fill'), mark: getComputedStyle(d.querySelector('i')).color };
    d.remove(); return r;
  })), tokens);
  check('what fills a rail: a lighter shade in dark high contrast, the mark elsewhere; the warning fill is deeper in light high contrast alone', fills.every((r) => r.rail === r.bar && r.rail === r.slider && r.rail === (r.theme !== 'dark-hc' ? r.mark : r.brand ? brandRail : 'rgb(109, 126, 255)')
    && r.warning === { 'light': 'rgb(192, 126, 0)', 'light-hc': 'rgb(134, 84, 0)', 'dark': 'rgb(228, 154, 0)', 'dark-hc': 'rgb(228, 154, 0)' }[r.theme]), JSON.stringify(fills));
  const all = Object.values(forced);
  check('a destructive button keeps white text; an accent set below the theme is followed; a theme inside starts with the built-in accent, its marks too', all.every((r) => r.danger === 'rgb(255, 255, 255)' && r.wrapped === 'rgb(1, 2, 3)' && r.inner === r.innerMark && r.inner === 'rgb(85, 95, 241)'), JSON.stringify(all.map((r) => [r.danger, r.wrapped, r.inner, r.innerMark])));
  const plain = await read({ 'data-sg-theme': 'light' }, {});
  check('without a brand, the marks follow an accent set on a part below the theme', plain.wrappedMark === 'rgb(1, 2, 3)' && plain.mark === plain.face, JSON.stringify(plain));
  /* left to the system: the same as the theme it selects */
  const system = [];
  for (const [t, colorScheme, contrast] of [['light', 'light', 'no-preference'], ['dark', 'dark', 'no-preference'], ['light-hc', 'light', 'more'], ['dark-hc', 'dark', 'more']]) {
    await p.emulateMedia({ colorScheme, contrast });
    if (await p.evaluate((q) => matchMedia(q).matches, `(prefers-contrast: ${contrast})`)) system.push([t, JSON.stringify(await read({ 'data-sg-theme': 'system', 'data-sg-mode': 'system', 'data-sg-contrast': 'system' })) === JSON.stringify(forced[t])]);
  }
  check('left to the system, it is what the theme the system selects has', system.length >= 2 && system.every(([, same]) => same), JSON.stringify(system));
});

/* ---------------------------------------------------------------- depth by role (design-language.md 8) */
test('depth by role', async ({ newPage }) => {
  const p = await overview(newPage, AFTER_RM);
  const r = await p.evaluate(() => {
    const mk = (html) => { const d = document.createElement('div'); d.innerHTML = html; document.body.appendChild(d); return d; };
    const host = mk(`<div data-sg-theme="light"><div class="sg-glass sg-glass--strong" id="menu"></div><div class="sg-glass sg-glass--strong sg-glass--overlay" id="sheet"></div>
      <span class="sg-switch__knob" id="knobL" style="position:static;display:block;width:20px;height:20px"></span></div>
      <div data-sg-theme="dark"><span class="sg-switch__knob" id="knobD" style="position:static;display:block;width:20px;height:20px"></span></div>
      <div data-sg-theme="light-hc"><div class="sg-tabbar__indicator" id="ind" style="position:static;display:block;width:20px;height:20px"></div></div>
      <div data-sg-theme="light"><div class="sg-tabbar__indicator" id="ind0" style="position:static;display:block;width:20px;height:20px"></div></div>
      <div data-sg-theme="light-hc"><div class="sg-card" id="cardH" style="width:40px;height:20px"></div><ul class="sg-list" id="listH"></ul><div class="sg-stat" id="statH"></div></div>
      <div data-sg-theme="light"><div class="sg-card" id="cardL" style="width:40px;height:20px"></div></div>`);
    const cs = (id) => getComputedStyle(document.getElementById(id));
    const v = (id, k) => cs(id).getPropertyValue(k).trim();
    const out = { menu: cs('menu').boxShadow, sheet: cs('sheet').boxShadow, md: v('menu', '--sg-shadow-md'), lg: v('menu', '--sg-shadow-lg'),
      knobL: cs('knobL').backgroundImage, knobD: cs('knobD').backgroundImage, ind: cs('ind').boxShadow, ind0: cs('ind0').boxShadow,
      cardH: cs('cardH').boxShadow, listH: cs('listH').boxShadow, statH: cs('statH').boxShadow, cardL: cs('cardL').boxShadow };
    host.remove(); return out;
  });
  check('depth: dense glass that floats (a menu) casts the floating shadow, an overlay (a sheet) the larger one', r.menu !== r.sheet && /48px/.test(r.sheet) && !/48px/.test(r.menu), `${r.menu.slice(0, 50)}… / ${r.sheet.slice(0, 50)}…`);
  check('depth: a handle (switch knob) stays light in dark themes too', r.knobL === r.knobD && /255, 255, 255/.test(r.knobD), r.knobD.slice(0, 60));
  check('depth: surfaces (card, list group, stat) get a 1 px edge in high contrast, and not otherwise', [r.cardH, r.listH, r.statH].every((x) => /inset/.test(x) && /1px/.test(x)) && !/inset 0px 0px 0px 1px/.test(r.cardL), `${r.cardH.slice(-50)} / ${r.cardL.slice(-50)}`);
  check('depth: a flat selection on glass (tab bar) gets an outline in high contrast only', /1\.5px/.test(r.ind) && !/1\.5px/.test(r.ind0), `${r.ind} / ${r.ind0}`);
});

/* ---------------------------------------------------------------- spacing and control text follow their tokens */
test('spacing and control text follow their tokens', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1000, height: 800 }, ...AFTER_RM });
  await go(p, `${pw.GALLERY}/${withQ('mode=light', THEME)}#/material`, 500);
  const r = await p.evaluate(() => {
    const host = document.createElement('div');
    host.style.cssText = '--sg-text-control-size: 19px; --sg-text-label-size: 11px; --sg-space-3: 30px';
    host.innerHTML = '<button class="sg-button sg-button--filled" id="tb">Go</button><span class="sg-field__label" id="tl">L</span>';
    document.querySelector('.sg-root')?.appendChild(host);
    const out = { button: getComputedStyle(document.getElementById('tb')).fontSize, label: getComputedStyle(document.getElementById('tl')).fontSize };
    host.remove(); return out;
  });
  check('type: a theme that changes a control text role changes the controls (button, field label)', r.button === '19px' && r.label === '11px', JSON.stringify(r));
  const gap = await p.evaluate(() => { const st = [...document.querySelectorAll('.sg-stack')].find((e) => e.style.gap.includes('--sg-space-')); return st ? st.style.gap : 'none'; });
  check('space: Stack gaps on the scale read the spacing tokens', gap.startsWith('var(--sg-space-'), gap);
});

/* ---------------------------------------------------------------- reduce transparency reaches portals */
test('reduce transparency reaches portals', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1000, height: 800 }, ...AFTER_RM });
  await go(p, `${pw.GALLERY}/${withQ('mode=light&rt=1', PAINT)}#/overlays`, 700);
  await hook(p.locator('#demo-menu-popover'), 'button', 'directions').click();   /* the menu's button */
  await p.locator('.sg-menu').first().waitFor({ timeout: 5000 }).catch(() => {});
  await settle(p, 500);
  const menu = await p.evaluate(() => {
    const m = document.querySelector('.sg-menu'); if (!m) return null;
    const cs = getComputedStyle(m), bg = cs.backgroundColor, a = bg.startsWith('rgba') ? +bg.split(',')[3].replace(')', '') : 1;
    return { filter: cs.backdropFilter || cs.webkitBackdropFilter || 'none', alpha: a, portalRT: m.closest('.sg-portal')?.getAttribute('data-sg-reduce-transparency') === 'true' };
  });
  check('reduce transparency: an open menu is solid, with no backdrop blur', menu && menu.portalRT && (menu.filter === 'none' || menu.filter === '') && menu.alpha === 1, JSON.stringify(menu));
});

/* the docs' language: the switch in the site's header is a full control (it was once squeezed to nothing),
   the browser's language decides first, a choice is kept across reloads, ?lang= wins, and <html lang> follows */
test('the docs\' language', async ({ newPage }) => {
  const q = await newPage({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  await go(q, `${pw.GALLERY}/${withQ()}#/table`, 900);
  const sw = await q.locator('.docs__lang').evaluate((e) => ({ h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width }));
  check('docs language: the switch in the site header is a full control', sw.h >= 28 && sw.w >= 120, JSON.stringify(sw));
  check('docs language: an English browser opens in English', (await q.evaluate(() => document.documentElement.lang)) === 'en');
  await q.locator('.docs__lang').getByRole('radio').filter({ has: q.locator('[lang="ko"]') }).click(); await settle(q, 400);   /* the choice written in Korean */
  check('docs language: choosing Korean sets ?lang=ko and <html lang="ko">', (await q.evaluate(() => [new URL(location.href).searchParams.get('lang'), document.documentElement.lang].join())) === 'ko,ko');
  await go(q, `${pw.GALLERY}/${withQ()}#/table`, 900);
  check('docs language: the choice is kept without ?lang=', (await q.evaluate(() => document.documentElement.lang)) === 'ko');
  await go(q, `${pw.GALLERY}/${withQ('lang=en')}#/table`, 900);
  check('docs language: ?lang= wins over the saved choice', (await q.evaluate(() => document.documentElement.lang)) === 'en');
});

/* the site's header, fixed at every width: under 901 px it holds the menu, the contents and the settings buttons on one
   line (the menu and the contents 40 px, one middle); from 901 the document links take the menu's place and the
   contents button follows them; from 1516 the contents rail takes its place. Nothing fixed moves while the page
   scrolls, whatever section the contents button names (its width once followed the name). */
for (const [w, locale] of [[390, 'en-US'], [1000, 'ko-KR'], [1515, 'en-US'], [1516, 'ko-KR'], [1800, 'en-US']]) {
  test(`docs header at ${w} px (${locale})`, async ({ newPage }) => {
    const q = await newPage({ viewport: { width: w, height: 800 }, locale });
    await go(q, `${pw.GALLERY}/${withQ()}#/table`, 900);
    const sel = { menu: '.site-head__menu', contents: '.site-head .docs__contents-btn', settingsBtn: '.site-head .docs__settings-btn', rail: '.docs__toc' };
    const snap = () => q.evaluate((sel) => {
      const out = {};
      for (const [k, x] of Object.entries(sel)) {
        const e = document.querySelector(x);
        if (e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0) { const r = e.getBoundingClientRect(); out[k] = [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 2) / 2); }
      }
      out.name = document.querySelector('.docs__contents-cur')?.textContent ?? null;
      return out;
    }, sel);
    const wide = w >= 1516, narrow = w <= 900;
    const want = wide ? 'settingsBtn,rail' : narrow ? 'menu,contents,settingsBtn' : 'contents,settingsBtn';
    /* until what the width shows is there (the contents rail comes with the page's sections, later on a busy CI runner,
       #113) */
    const there = await q.waitForFunction((ss) => ss.every((x) => { const e = document.querySelector(x); return !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0; }), want.split(',').map((k) => sel[k]), { timeout: 5000 }).then(() => true, () => false);
    const first = await snap();
    const shown = ['menu', 'contents', 'settingsBtn', 'rail'].filter((k) => first[k]).join(',');
    check(`docs header at ${w} px: ${want}`, there && shown === want, there ? shown : `${shown} (not all there in 5 s)`);
    const btns = ['menu', 'contents'].filter((k) => first[k]).map((k) => first[k]);
    check(`docs header at ${w} px: the menu and contents buttons, one height and one middle`, btns.every((r) => r[3] === btns[0][3] && r[1] + r[3] / 2 === btns[0][1] + btns[0][3] / 2), JSON.stringify(btns));
    const H = await q.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    let moved = '';
    const names = new Set([first.name]);
    const unsettled = [];   /* scroll positions where the name never became the section in view */
    /* fixed while the page scrolls: the header's buttons */
    const still = ['menu', 'contents', 'settingsBtn'];
    const ref = first;
    for (let k = 1; k <= 6; k++) {
      /* then until the contents button names the section the docs take to be in view here (the last heading above a
         third of the window, as shared.tsx reads it): it follows the scroll a little later, more so on a busy machine.
         Before any heading is above that line, it names the page */
      await q.evaluate((y) => scrollTo(0, y), Math.round((H * k) / 6));
      if (!wide) await q.waitForFunction(() => {
        const line = innerHeight / 3;
        let want = null;
        for (const h of document.querySelectorAll('.docs__page section:not([class*="sg-"]) > h2, .docs__page .api > h3')) if (h.getBoundingClientRect().top < line) want = (h.querySelector('code')?.textContent ?? h.textContent ?? '').trim();
        const cur = document.querySelector('.docs__contents-cur')?.textContent ?? null;
        return cur !== null && (want === null || cur === want);
      }, null, { timeout: 3000 }).catch(() => { unsettled.push(`${k}/6`); });
      else await settle(q, 150);
      const s2 = await snap(); names.add(s2.name);
      for (const key of still) if (JSON.stringify(s2[key]) !== JSON.stringify(ref[key])) moved ||= `${key} at ${k}/6`;
    }
    check(`docs header at ${w} px: nothing moves while the page scrolls`, !moved, moved);
    if (!wide) check(`docs header at ${w} px: the contents button names the section in view`, names.size >= 3 && !unsettled.length, [...names].join(' / ') + (unsettled.length ? ` (not the section in view at ${unsettled.join(', ')})` : ''));
  });
}

/* an anchored panel whose anchor goes away closes (it once jumped to the top left): the contents menu opened from
   its button, then the window widened until the contents rail replaced the button; a select whose anchor stays
   keeps its list open, beside it */
test('an anchored panel and its anchor', async ({ newPage }) => {
  const q = await newPage({ viewport: { width: 1000, height: 800 }, locale: 'ko-KR' });
  const panels = () => q.evaluate(() => [...document.querySelectorAll('.sg-popover, .sg-menu, .sg-listbox')].filter((e) => getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0).length);
  await go(q, `${pw.GALLERY}/${withQ()}#/table`, 900);
  await q.locator('.docs__contents-btn').click(); await settle(q, 500);
  const before = await panels();
  /* until it has closed (its exit, after the resize is seen, can outlast a fixed 700 ms on a busy CI runner, #113) */
  await q.setViewportSize({ width: 1600, height: 800 });
  /* closed: the menu gone from the page and its button no longer expanded (not only hidden) */
  const closed = await q.waitForFunction(() => !document.querySelector('.docs__contents-menu') && document.querySelector('.docs__contents-btn')?.getAttribute('aria-expanded') !== 'true', null, { timeout: 5000 }).then(() => true, () => false);
  check('anchored panel: closes when its anchor is hidden (contents menu, window widened)', before === 1 && closed && (await panels()) === 0, `${before} → ${await panels()}${closed ? '' : ' (still there after 5 s)'}`);
  await q.setViewportSize({ width: 1300, height: 800 }); await settle(q, 400);
  const sel = q.locator('[data-demo="filterbar"] .sg-select'); await sel.scrollIntoViewIfNeeded(); await sel.click(); await settle(q, 500);
  await q.setViewportSize({ width: 1200, height: 800 }); await settle(q, 600);
  const gap = await q.evaluate(() => { const a = document.querySelector('[data-demo="filterbar"] .sg-select').getBoundingClientRect(), l = document.querySelector('.sg-listbox')?.getBoundingClientRect(); return l ? Math.round(l.top - a.bottom) : null; });
  check('anchored panel: stays open beside an anchor that stays (select, window narrowed)', gap !== null && gap >= 0 && gap <= 16, String(gap));
});

/* switches mounted hidden (display: none, as a settings bar a narrow layout swaps for a button once was) and shown
   later: each thumb rests 20 px wide against the end its state says (they kept a sliver measured at 0 × 0). The
   switches of the inputs page mount inside a section hidden from the start, then the section is shown. */
test('switches mounted hidden rest in place once shown', async ({ newPage }) => {
  const q = await newPage({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR' });
  /* in the head once there is one: before the app's code runs, long before the page's own code loads */
  await q.context().addInitScript(() => {
    const add = () => { const st = document.createElement('style'); st.id = 'hide-switches'; st.textContent = '#demo-switch-slider-stepper { display: none !important; }'; document.head.append(st); };
    if (document.head) add(); else document.addEventListener('readystatechange', add, { once: true });
  });
  await q.goto(`${pw.GALLERY}/${withQ('rm=1', THEME)}#/inputs`); await q.waitForSelector('#demo-switch-slider-stepper .sg-switch', { state: 'attached' }); await settle(q, 500);
  await q.evaluate(() => document.getElementById('hide-switches').remove());
  /* they lay out their thumbs once shown (a ResizeObserver of their own): until they rest, at most 2 s */
  const thumbs = () => q.evaluate(() => [...document.querySelectorAll('#demo-switch-slider-stepper .sg-switch')].map((s) => {
    const r = s.getBoundingClientRect(), t = s.querySelector('.sg-switch__thumb').getBoundingClientRect(), on = s.getAttribute('aria-checked') === 'true';
    return { w: Math.round(t.width), gap: Math.round(on ? r.right - t.right : t.left - r.left), on };
  }));
  await q.waitForFunction(() => [...document.querySelectorAll('#demo-switch-slider-stepper .sg-switch')].every((s) => s.querySelector('.sg-switch__thumb').getBoundingClientRect().width >= 16), null, { timeout: 2000 }).catch(() => {});
  const t = await thumbs();
  check('switches mounted hidden rest in place once shown (inputs page, section shown after mounting)', t.length >= 2 && t.some((x) => x.on) && t.some((x) => !x.on) && t.every((x) => x.w >= 16 && x.gap >= 1 && x.gap <= 4), JSON.stringify(t));
});
