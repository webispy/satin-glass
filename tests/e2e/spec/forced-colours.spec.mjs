// Forced colours (#59; design-language.md, 8.5): with the system's colours in force, fills, grooves and shadows
// are dropped, and a control drawn only by them disappears. On every gallery page, in light and dark:
//   · every control that is only its shape (a switch, a slider, a box, a field, a trigger, a group, a chip, a filled
//     button, a card, a banner, a tag, a progress bar, the wheels, a weekday, a pill tab) keeps an edge around that
//     shape: a border on all four sides or an outline, in a colour other than the page's (Canvas), or a fill the
//     system leaves alone (forced-color-adjust: none) that is not Canvas, on itself, a visible pseudo-element or a
//     part at least 80% of its length (a knob alone is not an edge);
//   · what is on or chosen is filled with the system's Highlight (the slider's and progress bar's fill, a checked box,
//     the current page, a pressed chip, a chosen day), and a drop that glides on its own time (the segmented
//     control's, the tab bar's, the wheels' lens) is ringed in it; either one visible, not a zero-size box;
//   · any other chosen thing (selected, checked, pressed, current) is painted unlike its unchosen sibling: its own
//     background, text colour or edge, not its weight, and not a difference somewhere inside it.
// Then the states the pages do not hold still: built from the library's classes on a page, an empty radio group (no
// box filled), disabled chosen controls (GrayText, not Highlight), a switch dragged against its value (its rail and
// knob), a held tab bar in a high-contrast theme, a range's band; keyboard focus on a filled button, an unchosen and
// a chosen chip and a chosen day (a ring that differs from the resting edge, in a system colour that shows); and a
// real drag of a segmented control's drop (a ring while it moves, every label in the text colour).
// Fixtures first: a control drawn only by its fill, and a chosen item that differs only by its fill, must be caught.
// A page that does not mount, or shows the gallery's error page, fails. Chromium only: it is the engine that
// emulates forced colours.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/forced-colours.spec.mjs (the run has it in Chromium only); or by
//   hand against a served docs build, one case:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/forced-colours -g 'every page, dark'
//   (every test reads the docs in Korean and with reduced motion, as the suite did, and reads the system's colours, so
//   Q's theme, contrast and reduced transparency are left out too)
// covers: css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): the fixtures, the states, the drag
// and each theme's walk of every page, which the suite ran each on a page of its own, are tests; in another engine
// each skips, as the suite launched Chromium whatever BROWSER said. The checks are the suite's own lines, with the
// same names; each walk's count over its pages stays in its test. A walk's time limit is set from the pages (20 s
// each, 5 minutes at least). One fixed wait went: the 400 ms after a page mounted and its fonts loaded is now a wait
// for what it covered (A2UI's replayed form, a table's rows from its pretend server) and for the page to be still
// (pw.quiet, 3 s at most, as edge.spec.mjs's settle). Kept: the 16 ms between the steps of
// the segmented control's drag, the gesture's rhythm. The page errors of every test are checked together at the end of
// the run (line-reporter.mjs), in place of the suite's own "no page errors" line.
import { test, check, skip, withQ, engine, pw } from '../fixtures.mjs';
import { PAGES, NARROWED } from '../pages.mjs';
/* A2UI's replay adds its form 250 ms after the page mounts (apps/docs/src/a2ui/fixtures.ts), which the suite's fixed
   wait covered: its controls are waited for, 5 s at most (a page without the replay passes at once) */
const replayed = (p) => p.waitForFunction(() => { const r = document.querySelector('.a2ui-replay'); return !r || !!r.querySelector('.a2ui-replay__surface :is(input, button, textarea)'); }, null, { timeout: 5000 }).then(() => {}, () => {});
/* a table that loads its first rows from a pretend server (the table page's, 450 ms after it mounts) shows them before
   it is read, as the suite's fixed wait let it (20 controls with an edge on that page): no table still loading, 5 s at
   most */
const served = (p) => p.waitForFunction(() => !document.querySelector('main .sg-table--loading'), null, { timeout: 5000 }).then(() => {}, () => {});

const PAINT = ['mode', 'hc', 'rt'];

/* the controls drawn by nothing but their shape; the frame of the wheels is on the group, a composer's on the
   composer (its field is the box's inside), a spinner is its strokes */
const CONTROLS = '[role="switch"], [role="slider"], .sg-check__box, .sg-field__control:not(.sg-composer__field *), .sg-composer, .sg-select, .sg-stepper, .sg-segmented, .sg-chip:not(.sg-chip--static), .sg-combobox__chip, .sg-calendar__chip, .sg-button--filled, .sg-button--tinted, .sg-button--neutral, .sg-card, .sg-banner, .sg-tag, .sg-progress, .sg-wheels, .sg-wheel:not(.sg-wheels > .sg-wheel), .sg-weekday, .sg-tabs--pill .sg-tabs__tab, [data-fx="control"]';
/* what is on or chosen, filled with Highlight (design A) */
const FILLED = '.sg-tabs__list:not(:has(> [aria-selected="true"]:disabled)) > .sg-tabs__indicator, .sg-slider:not([aria-disabled="true"]) .sg-slider__fill, .sg-progress__bar, .sg-check__input:checked:enabled + .sg-check__box, .sg-pagination__page[aria-current="page"], .sg-chip:is([aria-pressed="true"], [aria-checked="true"]):not(:disabled, [aria-disabled="true"]), .sg-tabs--pill .sg-tabs__tab[aria-selected="true"]:enabled, .sg-day[aria-pressed="true"]:not([aria-disabled="true"], [aria-multiselectable] *), .sg-day:not([aria-disabled="true"]) > .sg-day__face, .sg-weekday[aria-pressed="true"]:enabled::before';
/* of those, the ones that carry their own words: in HighlightText */
const FILLED_TEXT = '.sg-pagination__page, .sg-chip, .sg-tabs__tab, .sg-day';
/* the drops that glide on their own time: a ring, so no label is coloured for a fill it is not on */
const RINGED = '.sg-segmented__indicator, .sg-tabbar__indicator, .sg-wheels__lens';
const CHOSEN = '[aria-selected="true"], [aria-checked="true"], [aria-pressed="true"], [aria-current="page"], [aria-current="true"], [aria-current="date"], [data-fx="chosen"]';
/* chosen things whose look is elsewhere: a span chart's hit area is a transparent button over the bar, whose chosen
   row band is drawn on its own (data.css) */
const CHOSEN_SKIP = '.sg-spanchart__hit';

/* the system's colours as this engine resolves them */
const SYSTEM = () => {
  const d = document.createElement('div');
  d.style.cssText = 'position:absolute;forced-color-adjust:none';
  document.body.append(d);
  const of = (c) => { d.style.color = c; return getComputedStyle(d).color; };
  const r = { Canvas: of('Canvas'), CanvasText: of('CanvasText'), Highlight: of('Highlight'), HighlightText: of('HighlightText'), GrayText: of('GrayText') };
  d.remove();
  return r;
};

const scan = (page) => page.evaluate(({ CONTROLS, FILLED, FILLED_TEXT, RINGED, CHOSEN, CHOSEN_SKIP, SYSTEM }) => {
  const sys = eval(`(${SYSTEM})`)();
  const clear = (v) => /rgba\(\d+, \d+, \d+, 0\)|transparent/.test(v);
  const seen = (c, k) => !['none', 'hidden'].includes(c[k + 'Style']) && parseFloat(c[k + 'Width']) > 0 && !clear(c[k + 'Color']) && c[k + 'Color'] !== sys.Canvas;
  const painted = (c) => c.forcedColorAdjust === 'none' && !clear(c.backgroundColor) && c.backgroundColor !== sys.Canvas;
  const visible = (c) => c.display !== 'none' && parseFloat(c.opacity) > 0 && c.visibility !== 'hidden';
  const lined = (c) => ['borderTop', 'borderRight', 'borderBottom', 'borderLeft'].every((k) => seen(c, k)) || seen(c, 'outline');
  /* the edge must outline the control's shape, along its long side (a slider's track is thinner than its hit area, a
     switch's knob is half its length): a line or a fill on itself; a line or a fill on a pseudo-element nearly its
     length; a line on a part nearly its length (a part's fill may be translated or clipped: a progress bar's) */
  const deep = (e) => {
    const r = e.getBoundingClientRect(), long = r.width >= r.height;
    const c = getComputedStyle(e);
    if (lined(c) || painted(c)) return true;
    for (const ps of ['::before', '::after']) {
      const q = getComputedStyle(e, ps);
      if (q.content === 'none' || !visible(q)) continue;
      if ((long ? parseFloat(q.width) >= r.width * 0.8 : parseFloat(q.height) >= r.height * 0.8) && (lined(q) || painted(q))) return true;
    }
    return [...e.querySelectorAll('*')].slice(0, 40).some((k) => {
      const q = k.getBoundingClientRect(), kc = getComputedStyle(k);
      return (long ? q.width >= r.width * 0.8 : q.height >= r.height * 0.8) && visible(kc) && lined(kc);
    });
  };
  const name = (e) => (typeof e.className === 'string' && e.className.split(' ').filter((c) => c.startsWith('sg-')).slice(0, 2).join('.')) || e.dataset.fx || `${e.tagName.toLowerCase()}[${e.getAttribute('role')}]`;
  /* a part may be aria-hidden itself (the drawn box, an indicator); one inside a hidden clone or a code sample is not shown */
  const shown = (e) => e.getClientRects().length && !e.closest('.docs__code, pre, [inert]') && !e.parentElement?.closest('[aria-hidden="true"]');
  const controls = [...document.querySelectorAll(`main :is(${CONTROLS})`)].filter(shown);
  const bare = controls.filter((e) => !deep(e)).map(name);
  /* filled with Highlight */
  const fills = [];
  let filled = 0;
  for (const sel of FILLED.split(/, (?![^(]*\))/)) {
    const [base, ps] = sel.split('::');
    for (const e of document.querySelectorAll(`main ${base}`)) {
      if (!shown(e)) continue;
      const c = getComputedStyle(e, ps ? `::${ps}` : null), q = e.getBoundingClientRect();
      let w = ps ? parseFloat(c.width) : q.width, h = ps ? parseFloat(c.height) : q.height;
      /* a fill inside a track shows as much of the track as the value is of its range (a progress bar is translated
         and clipped): within 8% of the track, and nothing at the least value */
      const host = e.closest('[role="slider"], [role="progressbar"]'), track = e.parentElement;
      let share = true;
      if (host && track && !host.classList.contains('sg-progress--indeterminate')) {
        const t = track.getBoundingClientRect(), shown = Math.max(0, Math.min(q.right, t.right) - Math.max(q.left, t.left));
        const lo = +(host.getAttribute('aria-valuemin') ?? 0), hi = +(host.getAttribute('aria-valuemax') ?? 100), now = +(host.getAttribute('aria-valuenow') ?? lo);
        /* a fill still easing to a new value (a live demo) is measured where it is going: skip it while it moves */
        share = e.getAnimations().length > 0 || Math.abs(shown / t.width - Math.min(1, Math.max(0, (now - lo) / (hi - lo)))) <= 0.08;   /* a value past either end fills to that end */
        w = h = 2;
      }
      filled++;
      const words = !ps && e.matches(FILLED_TEXT) && c.color !== sys.HighlightText;
      if (!(c.forcedColorAdjust === 'none' && c.backgroundColor === sys.Highlight && visible(c) && w > 1 && h > 1 && share) || words) fills.push(`${name(e)}${ps ? '::' + ps : ''} ${c.backgroundColor} on ${c.color} ${c.opacity} ${Math.round(w)}x${Math.round(h)}`);
    }
  }
  for (const e of document.querySelectorAll(`main :is(${RINGED})`)) {
    if (!shown(e)) continue;
    const c = getComputedStyle(e), q = e.getBoundingClientRect();
    filled++;
    if (!(c.outlineColor === sys.Highlight && c.outlineStyle === 'solid' && parseFloat(c.outlineWidth) >= 2 && !painted(c) && c.backgroundColor !== sys.Highlight && visible(c) && q.width > 1 && q.height > 1)) fills.push(`${name(e)} ring ${c.outlineStyle} ${c.outlineColor} on ${c.backgroundColor} ${Math.round(q.width)}x${Math.round(q.height)}`);
  }
  /* chosen against an unchosen sibling of its kind: painted differently, not only bolder, in itself or in a part
     both have (a row's look may sit in its row part or its box); a part only one has (an icon) is no difference */
  const on = (s) => ['true', 'page', 'date'].includes(s.getAttribute('aria-selected') ?? s.getAttribute('aria-checked') ?? s.getAttribute('aria-pressed') ?? s.getAttribute('aria-current') ?? (s.dataset.fx === 'chosen' ? 'true' : ''));
  const paint = (y) => [null, '::before', '::after'].map((ps) => {
    const c = getComputedStyle(y, ps);
    if ((ps && c.content === 'none') || parseFloat(c.opacity) === 0 || c.visibility === 'hidden') return '';
    /* a background the system recolours is Canvas, on Canvas, whatever its alpha: only one it leaves alone shows */
    return [painted(c) ? c.backgroundColor : '', c.forcedColorAdjust === 'none' ? c.opacity : '', c.color, seen(c, 'borderTop') ? c.borderTopColor + c.borderTopWidth : '', seen(c, 'outline') ? c.outlineColor + c.outlineWidth : '', c.stroke, c.fill].join();
  }).join('/');
  const parts = (x) => {
    const m = new Map(), n = {};
    for (const y of [x, ...x.querySelectorAll('*')].slice(0, 24)) {
      /* a part clipped away or too small to see (a visually hidden name) is no difference */
      const q = y.getBoundingClientRect();
      if (y !== x && (q.width <= 1 || q.height <= 1 || getComputedStyle(y).clipPath !== 'none' || getComputedStyle(y).clip !== 'auto')) continue;
      const k = y === x ? ':self' : `${y.tagName}.${typeof y.className === 'string' ? y.className : ''}`;
      n[k] = (n[k] ?? 0) + 1;
      m.set(`${k}#${n[k]}`, paint(y));
    }
    return m;
  };
  const differ = (a, b) => { const pa = parts(a), pb = parts(b); return [...pa].some(([k, v]) => pb.has(k) && pb.get(k) !== v); };
  let compared = 0;
  const alike = [];
  for (const e of document.querySelectorAll(`main :is(${CHOSEN})`)) {
    if (!shown(e) || e.matches(CHOSEN_SKIP) || e.matches(FILLED)) continue;
    const list = e.parentElement;
    if (list?.querySelector(':scope > [class*="indicator"]') || list?.parentElement?.querySelector(':scope > [class*="indicator"], :scope > * > [class*="indicator"]')) continue;
    const sib = [...(list?.children ?? [])].find((s) => s !== e && s.tagName === e.tagName && s.getAttribute('role') === e.getAttribute('role') && !on(s) && shown(s));
    if (!sib) continue;
    compared++;
    if (!differ(e, sib)) alike.push(name(e));
  }
  return { controls: controls.length, bare: [...new Set(bare)], filled, fills: [...new Set(fills)], compared, alike: [...new Set(alike)] };
}, { CONTROLS, FILLED, FILLED_TEXT, RINGED, CHOSEN, CHOSEN_SKIP, SYSTEM: SYSTEM.toString() });

/* a gallery page, mounted: a fresh document each time, so nothing of the last page is scanned, and not the
   gallery's error page (a failed import renders .docs__page[role="alert"]) */
const open = async (p, url) => {
  await p.goto('about:blank');
  await p.goto(url);
  const ready = await p.waitForFunction(() => (document.querySelector('main .docs__page:not([role="alert"])')?.childElementCount > 0 || document.querySelector('main .docs__page[role="alert"]')) && document.fonts.status === 'loaded', null, { timeout: 15000 })
    .then(() => true, () => false);
  /* still before it is read (pw.quiet, 3 s at most), where the suite waited 400 ms */
  if (ready) { await replayed(p); await served(p); await pw.quiet(p, { max: 3000 }); }
  return ready && !(await p.$('main .docs__page[role="alert"]'));
};

/* ---- fixtures: what the scan must catch, on a page of the docs */
test('fixtures', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours · fixtures', `${engine} does not emulate forced colours; the suite ran in Chromium only`);
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.emulateMedia({ forcedColors: 'active' });
  check('fixtures: the buttons page mounts', await open(p, `${pw.GALLERY}/${withQ('lang=ko&rm=1', PAINT)}#/buttons`));
  const before = await scan(p);
  await p.evaluate(() => {
    const m = document.querySelector('main');
    m.insertAdjacentHTML('afterbegin', '<div data-fx="control" style="width:40px;height:24px;border-radius:12px;background:#335"></div>'
      + '<div role="tablist"><span role="tab" data-fx="chosen" aria-selected="true" style="background:#335;font-weight:800;padding:4px">a</span><span role="tab" aria-selected="false" style="padding:4px">b</span></div>');
  });
  const fx = await scan(p);
  check('fixtures: a control drawn only by its fill is caught', fx.bare.includes('control'), JSON.stringify(fx.bare));
  check('fixtures: a chosen item that differs only by its fill and weight is caught', fx.alike.includes('chosen'), JSON.stringify(fx.alike));
  check('fixtures: the page itself, before them, has controls and none bare', before.controls > 5 && before.bare.length === 0, JSON.stringify(before));
});

/* ---- the states the pages do not hold still, built from the library's classes */
test('states', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours · states', `${engine} does not emulate forced colours; the suite ran in Chromium only`);
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.emulateMedia({ forcedColors: 'active' });
  check('states: the selection page mounts', await open(p, `${pw.GALLERY}/${withQ('lang=ko&rm=1', PAINT)}#/selection`));
  await p.evaluate(() => document.querySelector('main').insertAdjacentHTML('afterbegin', `<div id="fx" style="display:flex;flex-wrap:wrap;gap:16px;padding:16px">
    <label class="sg-check"><input type="radio" name="fx-r" class="sg-check__input"><span class="sg-check__box" id="fx-r1"><span class="sg-check__dot"></span></span>a</label>
    <label class="sg-check"><input type="radio" name="fx-r" class="sg-check__input"><span class="sg-check__box" id="fx-r2"><span class="sg-check__dot"></span></span>b</label>
    <button class="sg-chip" id="fx-chip" aria-pressed="true" disabled>chip</button>
    <button class="sg-chip" id="fx-chip-on" aria-pressed="true">on</button>
    <button class="sg-chip" id="fx-chip-off">off</button>
    <button class="sg-button sg-button--filled" id="fx-btn">button</button>
    <fieldset disabled style="border:0;margin:0;padding:0;display:flex;gap:8px"><label class="sg-check"><input type="checkbox" class="sg-check__input" checked><span class="sg-check__box" id="fx-cb-dis"><svg class="sg-check__mark" viewBox="0 0 16 16"><path class="sg-check__tick" d="M3.5 8.5l3 3 6-7"/></svg></span>c</label></fieldset>
    <button class="sg-weekday" id="fx-wd-dis" aria-pressed="true" disabled style="width:40px">월</button>
    <button class="sg-switch" role="switch" id="fx-sw-off" aria-checked="true" data-drag="off"><span class="sg-switch__thumb"><span class="sg-switch__knob"></span></span></button>
    <button class="sg-switch" role="switch" id="fx-sw-on" aria-checked="false" data-drag="on"><span class="sg-switch__thumb"><span class="sg-switch__knob"></span></span></button>
    <div data-sg-theme="light-hc"><div class="sg-tabbar__track" data-sg-pressing style="position:relative;width:200px;height:40px"><span class="sg-tabbar__indicator" id="fx-tb-ind" style="width:100px;height:40px"></span><button class="sg-tabbar__item" aria-selected="true" role="tab">a</button><button class="sg-tabbar__item" aria-selected="false" role="tab">b</button></div></div>
    <div class="sg-calendar__view" style="width:200px;height:40px"><div class="sg-calendar__bands"><span class="sg-calendar__seg" id="fx-band" style="display:block;width:120px"></span><span class="sg-calendar__seg" id="fx-faint" data-kind="faint" style="display:block;width:60px"></span></div></div>
    <button class="sg-day" id="fx-day" aria-pressed="true">5</button>
    <button class="sg-day" id="fx-day-gone" aria-pressed="true" aria-disabled="true">6</button>
    <table class="sg-calendar__grid" aria-multiselectable="true"><tbody><tr><td><button class="sg-day" id="fx-end" aria-pressed="true"><span class="sg-day__face" id="fx-face"></span>7</button></td></tr></tbody></table>
    <div class="sg-field"><div class="sg-field__control" id="fx-field" style="width:160px"><input class="sg-field__input" id="fx-input"></div></div>
    <span class="sg-interval" style="width:80px"><span class="sg-interval__track" id="fx-iv-track"></span><span class="sg-interval__ref" id="fx-iv-ref" style="left:20%"></span><span class="sg-interval__range" id="fx-iv-range" style="left:30%;width:40%"></span><span class="sg-interval__dot" id="fx-iv-dot" style="left:50%"></span></span>
    <span class="sg-barmeter" id="fx-bm" style="width:40px"><span class="sg-barmeter__fill" id="fx-bm-fill" style="width:50%"></span></span>
    <svg width="60" height="20"><g data-picking="true"><circle class="sg-scatter__point" id="fx-sc" cx="10" cy="10" r="5" style="--_c:rgb(0, 128, 128)"/><circle class="sg-scatter__point" id="fx-sc-on" data-picked="true" cx="30" cy="10" r="6.5" style="--_c:rgb(0, 128, 128)"/><circle class="sg-scatter__point" id="fx-sc-at" data-active="true" cx="50" cy="10" r="5" style="--_c:rgb(0, 128, 128)"/></g></svg>
  </div>`));
  const sys = await p.evaluate(`(${SYSTEM})()`);
  const st = (id, ps = null) => p.evaluate(([id, ps]) => { const c = getComputedStyle(document.getElementById(id), ps); return { bg: c.backgroundColor, color: c.color, outline: c.outlineColor, outlineStyle: c.outlineStyle, fca: c.forcedColorAdjust }; }, [id, ps]);
  const r1 = await st('fx-r1'), r2 = await st('fx-r2');
  check('states: an empty radio group fills no box', r1.bg !== sys.Highlight && r2.bg !== sys.Highlight, JSON.stringify([r1, r2]));
  const chip = await st('fx-chip');
  check('states: a disabled chosen chip is GrayText on Canvas, not Highlight', chip.color === sys.GrayText && chip.bg !== sys.Highlight, JSON.stringify(chip));
  const cbDis = await st('fx-cb-dis'), wdDis = await st('fx-wd-dis'), wdDisFill = await st('fx-wd-dis', '::before');
  check('states: a checked box disabled by its fieldset, and a disabled chosen weekday, are GrayText, not Highlight', cbDis.bg === sys.GrayText && cbDis.outline === sys.GrayText && wdDisFill.bg === sys.GrayText && wdDis.outline === sys.GrayText, JSON.stringify({ cbDis, wdDis, wdDisFill }));
  const sw = await p.evaluate(() => ['fx-sw-off', 'fx-sw-on'].map((id) => { const e = document.getElementById(id), k = getComputedStyle(e.querySelector('.sg-switch__knob')); return { on: getComputedStyle(e, '::after').opacity, onFill: getComputedStyle(e, '::after').backgroundColor, off: getComputedStyle(e, '::before').opacity, knob: k.backgroundColor, ring: k.outlineColor, ringStyle: k.outlineStyle }; }));
  check('states: a switch dragged against its value shows the dragged side\'s rail (the on rail filled with Highlight); its knob is ringed in CanvasText on Canvas, the same on either rail', sw[0].on === '0' && sw[0].off === '1' && sw[1].on === '1' && sw[1].off === '0' && sw[1].onFill === sys.Highlight && sw.every((x) => x.knob === sys.Canvas && x.ring === sys.CanvasText && x.ringStyle === 'solid'), JSON.stringify(sw));
  const tbInd = await st('fx-tb-ind');
  check('states: a held tab bar in a high-contrast theme keeps its Highlight ring, unfilled', tbInd.outline === sys.Highlight && tbInd.outlineStyle === 'solid' && tbInd.bg !== sys.Highlight && !(tbInd.fca === 'none' && !/rgba\(\d+, \d+, \d+, 0\)/.test(tbInd.bg)), JSON.stringify(tbInd));
  const gone = await st('fx-day-gone'), end = await st('fx-end'), face = await st('fx-face');
  check('states: a chosen day that became unavailable is GrayText, not Highlight', gone.bg === sys.GrayText && gone.color === sys.Canvas, JSON.stringify(gone));
  check('states: a range end is filled by its face, the day itself unfilled', face.bg === sys.Highlight && face.fca === 'none' && end.bg !== sys.Highlight && end.color === sys.HighlightText, JSON.stringify({ end, face }));
  const band = await st('fx-band'), faint = await st('fx-faint');
  check('states: a range\'s band is edged in Highlight, the faint one dashed', band.outline === sys.Highlight && band.outlineStyle === 'solid' && faint.outlineStyle === 'dashed', JSON.stringify({ band, faint }));
  const iv = {}; for (const k of ['track', 'ref', 'dot', 'range']) iv[k] = await st(`fx-iv-${k}`);
  const ivEdge = await p.evaluate(() => getComputedStyle(document.getElementById('fx-iv-range')).boxShadow), bm = await st('fx-bm'), bmFill = await st('fx-bm-fill');
  check('states: an interval keeps its line, tick and point in CanvasText and its range as a hollow bar; a bar meter its edge and its fill in Highlight (#608 R-099)',
    ['track', 'ref', 'dot'].every((k) => iv[k].bg === sys.CanvasText) && iv.range.bg === sys.Canvas && ivEdge.includes('inset') && bm.outline === sys.CanvasText && bm.outlineStyle === 'solid' && bmFill.bg === sys.Highlight, JSON.stringify({ iv, ivEdge, bm, bmFill }));
  const sc = await p.evaluate(() => ['fx-sc', 'fx-sc-on', 'fx-sc-at'].map((id) => { const c = getComputedStyle(document.getElementById(id)); return [c.fill, c.stroke, c.opacity]; }));
  check('states: a scatter\'s points that are not picked are hollow in their own colour, the picked one solid, the active one ringed in CanvasText (#608 R-104)',
    sc[0].join() === [sys.Canvas, 'rgb(0, 128, 128)', '1'].join() && sc[1][0] === 'rgb(0, 128, 128)' && sc[2].join() === [sys.Canvas, sys.CanvasText, '1'].join(), JSON.stringify(sc));
  const day = await st('fx-day');
  check('states: a chosen day is filled with Highlight, its number in HighlightText', day.bg === sys.Highlight && day.color === sys.HighlightText, JSON.stringify(day));
  /* keyboard focus: a ring unlike the resting edge (wider or outside it), in a system colour that shows on Canvas */
  await p.keyboard.press('Shift');
  const ringOf = (id) => p.evaluate((id) => { const c = getComputedStyle(document.getElementById(id)); return { color: c.outlineColor, style: c.outlineStyle, width: parseFloat(c.outlineWidth), offset: parseFloat(c.outlineOffset), shadow: c.boxShadow }; }, id);
  /* a field's input takes the focus: the field's resting edge gives way to its focus ring (wider, outside) */
  {
    const rest = await ringOf('fx-field');
    await p.evaluate(() => document.getElementById('fx-input').focus());
    const f = await ringOf('fx-field');
    check('states: a field whose input has focus draws a ring unlike its resting edge', f.style !== 'none' && (f.width > rest.width || f.offset > rest.offset) && f.color !== sys.Canvas, JSON.stringify({ rest, f }));
    await p.evaluate(() => document.activeElement.blur());
  }
  for (const id of ['fx-btn', 'fx-chip-off', 'fx-chip-on', 'fx-day', 'fx-end']) {
    const rest = await ringOf(id);
    const fv = await p.evaluate((id) => { const e = document.getElementById(id); e.focus(); return document.activeElement === e && e.matches(':focus-visible'); }, id);
    check(`states: ${id} takes keyboard focus (:focus-visible)`, fv);
    const f = await ringOf(id);
    check(`states: keyboard focus on ${id} shows a ring unlike its resting edge, in CanvasText or Highlight, with no theme-coloured shadow`, f.style !== 'none' && [sys.CanvasText, sys.Highlight].includes(f.color) && (f.width > rest.width || f.offset > rest.offset || rest.style === 'none') && f.shadow === 'none', JSON.stringify({ rest, f }));
  }
});

/* ---- a real drag of a segmented control's drop: a ring while it moves, every label in the text colour */
test('drag', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours · drag', `${engine} does not emulate forced colours; the suite ran in Chromium only`);
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.emulateMedia({ forcedColors: 'active' });
  check('drag: the inputs page mounts', await open(p, `${pw.GALLERY}/${withQ('lang=ko&rm=1', PAINT)}#/inputs`));
  const seg = p.locator('main .sg-segmented:not([data-sg-more-start]):not([data-sg-more-end])').first();
  await seg.scrollIntoViewIfNeeded();
  const pts = await seg.evaluate((s) => { const items = [...s.querySelectorAll(':scope > .sg-segmented__item')]; const i = items.findIndex((x) => x.getAttribute('aria-checked') === 'true' || x.getAttribute('aria-selected') === 'true'); const j = i === items.length - 1 ? i - 1 : i + 1; const c = (x) => { const r = x.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }; return [c(items[i]), c(items[j])]; });
  const x0 = await seg.evaluate((s) => s.querySelector('.sg-segmented__indicator').getBoundingClientRect().x);
  await p.mouse.move(...pts[0]); await p.mouse.down();
  for (let k = 1; k <= 12; k++) { await p.mouse.move(pts[0][0] + (pts[1][0] - pts[0][0]) * k / 12, pts[0][1]); await p.waitForTimeout(16); }   // fixed: the drag's rhythm, part of the gesture
  const sys = await p.evaluate(`(${SYSTEM})()`);
  const mid = await seg.evaluate((s) => { const ind = s.querySelector('.sg-segmented__indicator'), c = getComputedStyle(ind), r = ind.getBoundingClientRect(); return { visible: c.display !== 'none' && c.visibility !== 'hidden' && parseFloat(c.opacity) > 0, dragging: s.hasAttribute('data-sg-dragging'), ring: c.outlineColor, style: c.outlineStyle, bg: c.backgroundColor, fca: c.forcedColorAdjust, w: r.width, x: r.x, labels: [...s.querySelectorAll(':scope > .sg-segmented__item')].map((x) => getComputedStyle(x).color) }; });
  await p.mouse.up();
  check('drag: while a segmented control\'s drop is dragged it moves as a visible, unfilled Highlight ring, and every label stays CanvasText', mid.visible && mid.dragging && Math.abs(mid.x - x0) > 4 && mid.ring === sys.Highlight && mid.style === 'solid' && mid.w > 10 && mid.bg !== sys.Highlight && !(mid.fca === 'none' && !/rgba\(\d+, \d+, \d+, 0\)/.test(mid.bg)) && mid.labels.every((c) => c === sys.CanvasText), JSON.stringify({ x0, ...mid }));
});

/* ---- every page, light and dark */
const pages = PAGES;
for (const mode of ['light', 'dark']) test(`every page, ${mode}`, async ({ newPage }) => {
  if (engine !== 'chromium') return skip(`forced colours · ${mode}`, `${engine} does not emulate forced colours; the suite ran in Chromium only`);
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  test.setTimeout(Math.max(5 * 60_000, pages.length * 20_000));
  await p.emulateMedia({ forcedColors: 'active', colorScheme: mode });
  let controls = 0, filled = 0, compared = 0;
  for (const pg of pages) {
    if (!(await open(p, `${pw.GALLERY}/${withQ(`lang=ko&rm=1&mode=${mode}`, PAINT)}#/${pg}`))) { check(`${mode} · ${pg}: mounts`, false); continue; }
    const r = await scan(p);
    controls += r.controls; filled += r.filled; compared += r.compared;
    if (r.bare.length || r.fills.length || r.alike.length) check(`${mode} · ${pg}: every control keeps an edge, every chosen thing looks chosen`, false, JSON.stringify(r));
  }
  /* the totals prove the scan saw something: a narrowed run (E2E_PAGES) may hold no gallery page at all */
  if (pages.length) check(`${mode}: ${pages.length} pages, ${controls} controls with an edge, ${filled} parts filled with Highlight, ${compared} chosen things unlike their siblings`, NARROWED || (controls > 200 && filled > 30 && compared > 10), `${controls} / ${filled} / ${compared}`);
});
