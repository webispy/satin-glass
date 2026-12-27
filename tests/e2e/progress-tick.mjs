// A progress bar fed twice, 110 ms apart: when the second value arrives mid-flight, the fill should keep its
// speed (JS spring) rather than drop to rest and ease out again (a restarted CSS transition).
import * as pw from './pw.mjs';
const b = await pw[process.env.BROWSER || 'chromium'].launch(); const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
await p.goto(`${pw.GALLERY}/#/motion`); await p.waitForTimeout(900);
const r = await p.locator('.grid--3 > *').nth(1).evaluate((col) => new Promise((res) => {
  const btn = [...col.querySelectorAll('button')].find((x) => x.textContent === '+30'); const bar = col.querySelector('.sg-progress__bar');
  const xs = []; let second = 0; const t0 = performance.now();
  btn.click(); setTimeout(() => { second = performance.now(); btn.click(); }, 110);
  const f = () => { const a = bar.getBoundingClientRect(), t = bar.parentElement.getBoundingClientRect(); xs.push([performance.now(), (a.right - t.left) / t.width]); if (performance.now() - t0 < 600) requestAnimationFrame(f); else res({ xs, second }); };
  requestAnimationFrame(f);
}));
const v = r.xs.slice(1).map((x, i) => [x[0], (x[1] - r.xs[i][1]) / ((x[0] - r.xs[i][0]) / 1000)]);
const was = v.filter(([t]) => t < r.second && t > r.second - 40).map(([, s]) => s), after = v.filter(([t]) => t > r.second + 5 && t < r.second + 60).map(([, s]) => s);
const before = Math.max(...was), dip = Math.min(...after);
console.log(`speed just before the 2nd value ${before.toFixed(2)}/s, lowest right after ${dip.toFixed(2)}/s → keeps ${(dip / before * 100).toFixed(0)} %`);
await b.close();
/* a bar that never moved, or a window with no frame in it, has kept nothing */
const read = was.length > 0 && after.length > 0 && Number.isFinite(before) && Number.isFinite(dip) && before > 0.05;
if (!read) console.log(`FAIL no motion read (${was.length} frames before, ${after.length} after)`);
process.exitCode = !read || dip / before < 0.5 ? 1 : 0;
