import { describe, it, expect } from 'vitest';
import { SPRING_NAMES } from '@satin-glass/tokens';
import { motions, reducedMotion, springAt, springDuration, springEasing, springTiming, type SpringParams } from '../src';

/* The curves as they were before a spring could start moving: the seeded ones must give exactly these at zero. */
function legacyAt({ response, damping }: SpringParams, t: number): number {
  const w = (2 * Math.PI) / response;
  if (damping >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const wd = w * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + ((damping * w) / wd) * Math.sin(wd * t));
}
function legacyDuration(s: SpringParams): number {
  let last = 0;
  for (let t = 0; t < 3; t += 0.001) if (Math.abs(1 - legacyAt(s, t)) > 0.001) last = t;
  return Math.ceil((last + 0.001) * 1000);
}
function legacyEasing(s: SpringParams): string {
  const d = legacyDuration(s) / 1000, n = Math.max(16, Math.round(d / 0.012));
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const v = i === n ? 1 : legacyAt(s, (d * i) / n);
    pts.push(String(Math.round(v * 10000) / 10000));
  }
  return `linear(${pts.join(', ')})`;
}

const all: [string, SpringParams][] = [
  ...(['calm', 'lively', 'playful'] as const).flatMap((m) => SPRING_NAMES.map((n) => [`${m} ${n}`, motions[m][n]] as [string, SpringParams])),
  ['reduced', reducedMotion.smooth],
  ['overdamped', { response: 0.3, damping: 1.4 }],
];
const VS = [-12, -3, -0.5, 0.4, 2, 6, 25];

/* linear(): its stops as [input 0..1, output]; stops without an input are spread evenly between their neighbours */
function stops(e: string): [number, number][] {
  const parts = e.slice('linear('.length, -1).split(',').map((s) => s.trim().split(/\s+/));
  const out: [number | null, number][] = parts.map((p, i) => [p[1] ? parseFloat(p[1]) / 100 : i === 0 ? 0 : i === parts.length - 1 ? 1 : null, parseFloat(p[0])]);
  for (let i = 1; i < out.length; i++) if (out[i][0] === null) {
    let j = i; while (out[j][0] === null) j++;
    const a = out[i - 1][0]!, b = out[j][0]!;
    for (let k = i; k < j; k++) out[k][0] = a + ((b - a) * (k - i + 1)) / (j - i + 1);
  }
  return out as [number, number][];
}
const sample = (st: [number, number][], x: number) => {
  for (let i = 1; i < st.length; i++) if (x <= st[i][0]) { const [x0, y0] = st[i - 1], [x1, y1] = st[i]; return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
  return st[st.length - 1][1];
};

describe('springs released already moving (a drag let go)', () => {
  it('at zero velocity: exactly the same values, duration and easing string as before', () => {
    for (const [, s] of all) {
      for (let t = 0; t < 1.5; t += 0.0137) expect(springAt(s, t, 0)).toBe(legacyAt(s, t));
      expect(springDuration(s)).toBe(legacyDuration(s));
      expect(springDuration(s, { initialVelocity: 0 })).toBe(legacyDuration(s));
      expect(springEasing(s)).toBe(legacyEasing(s));
      expect(springEasing(s, { initialVelocity: 0 })).toBe(legacyEasing(s));
    }
  });

  it('p(0) = 0, and the analytic derivative at 0 is the initial velocity (underdamped and critical)', () => {
    for (const [name, s] of all) for (const v of VS) {
      expect(springAt(s, 0, v)).toBeCloseTo(0, 12);
      const h = 1e-6, slope = (springAt(s, h, v) - springAt(s, -h, v)) / (2 * h);
      expect(Math.abs(slope - v), `${name} v0 ${v}: slope ${slope}`).toBeLessThan(1e-4 * Math.max(1, Math.abs(v)));
    }
  });

  it('satisfies the spring equation p″ = ω²(1 − p) − 2ζωp′ along the way', () => {
    for (const [name, s] of all) for (const v of VS) {
      const w = (2 * Math.PI) / s.response, z = Math.min(1, s.damping), h = 1e-4;
      for (const t of [0.01, 0.05, 0.13, 0.3]) {
        const p0 = springAt(s, t - h, v), p1 = springAt(s, t, v), p2 = springAt(s, t + h, v);
        const d1 = (p2 - p0) / (2 * h), d2 = (p2 - 2 * p1 + p0) / (h * h);
        expect(Math.abs(d2 - (w * w * (1 - p1) - 2 * z * w * d1)), `${name} v0 ${v} t ${t}`).toBeLessThan(0.02 * (w * w + Math.abs(v) * w));
      }
    }
  });

  it('settles: after its duration it stays within 0.1 % of the target', () => {
    for (const [name, s] of all) for (const v of VS) {
      const d = springDuration(s, { initialVelocity: v }) / 1000;
      for (let t = d; t < d + 1; t += 0.005) expect(Math.abs(1 - springAt(s, t, v)), `${name} v0 ${v} t ${t}`).toBeLessThanOrEqual(0.001 + 1e-12);
    }
  });

  it('a velocity toward the target arrives sooner; one heading away first carries on past 0 before turning', () => {
    const s = motions.lively.smooth;
    const t90 = (v: number) => { for (let t = 0; t < 3; t += 0.001) if (springAt(s, t, v) >= 0.9) return t; return 3; };
    expect(t90(4)).toBeLessThan(t90(0));
    expect(Math.min(...Array.from({ length: 300 }, (_, i) => springAt(s, i / 1000, -4)))).toBeLessThan(-0.02);
  });

  it('the seeded linear() leaves 0 along the initial tangent, ends at exactly 1 and traces the curve', () => {
    for (const [name, s] of all) for (const v of VS) {
      const e = springEasing(s, { initialVelocity: v }), st = stops(e), d = springDuration(s, { initialVelocity: v }) / 1000;
      expect(e.startsWith('linear(0, ')).toBe(true);
      expect(e.endsWith(' 100%)')).toBe(true);
      expect(st.at(-1)![1]).toBe(1);
      /* the first segment is short (1 ms) and lies on the tangent at 0: its slope, in progress per second, is v0 */
      const [x1, y1] = st[1], slope = y1 / (x1 * d);
      expect(x1 * d).toBeCloseTo(0.001, 6);
      expect(Math.abs(slope - v), `${name} v0 ${v}: first slope ${slope}`).toBeLessThanOrEqual(1e-3 * Math.abs(v) + 1e-5);
      /* the inputs only go forward */
      for (let i = 1; i < st.length; i++) expect(st[i][0]).toBeGreaterThan(st[i - 1][0]);
      /* sampled between its stops, it stays on the analytic curve: under 0.3 % of the distance over the first 100 ms */
      for (let t = 0; t < Math.min(0.1, d); t += 0.0017) expect(Math.abs(sample(st, t / d) - springAt(s, t, v)), `${name} v0 ${v} t ${t}`).toBeLessThan(0.003 * Math.max(1, Math.abs(v) / 4));
    }
  });

  it('a small velocity heading away: the first segment already heads away (a secant over 1 ms pointed back)', () => {
    for (const [name, s] of all) for (const v of [-0.1, -0.02, 0.02]) {
      const st = stops(springEasing(s, { initialVelocity: v }));
      expect(Math.sign(st[1][1]), `${name} v0 ${v}`).toBe(Math.sign(v));
    }
  });

  it('a non-finite velocity counts as 0 everywhere: valid CSS, the resting curve', () => {
    for (const [, s] of all) for (const v of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(springAt(s, 0.1, v)).toBe(springAt(s, 0.1));
      expect(springDuration(s, { initialVelocity: v })).toBe(springDuration(s));
      expect(springEasing(s, { initialVelocity: v })).toBe(springEasing(s));
    }
  });

  it('a slow, lightly damped spring with a velocity is settled at its duration (the search reaches its envelope)', () => {
    for (const [s, v] of [[{ response: 1, damping: 0.05 }, 1], [{ response: 2, damping: 0.05 }, -3], [{ response: 0.5, damping: 1 }, 60]] as [SpringParams, number][]) {
      const d = springDuration(s, { initialVelocity: v }) / 1000;
      for (let t = d; t < d + 3; t += 0.01) expect(Math.abs(1 - springAt(s, t, v)), `t ${t}`).toBeLessThanOrEqual(0.001 + 1e-12);
    }
  });

  it('springEasing(s, { initialVelocity: v0 }) is the whole public signature: the same curve with or without springDuration called first', () => {
    const s = motions.lively.smooth;
    const cold = springEasing(s, { initialVelocity: 3 });
    springDuration(motions.calm.gentle, { initialVelocity: -2 });   /* another spring in between: the remembered duration is not its */
    expect(springEasing(s, { initialVelocity: 3 })).toBe(cold);
    expect(springDuration(s, { initialVelocity: 3 })).toBe(springDuration(s, { initialVelocity: 3 }));
    expect(springEasing(s, { initialVelocity: 3 })).toBe(cold);
    expect(springEasing(s, { initialVelocity: 3 })).toMatch(/ 100%\)$/);
  });

  it('the tangent stop stays strictly inside the curve, however short', () => {
    for (const [s, v] of [[{ response: 0.0005, damping: 1 }, 1], [{ response: 0.002, damping: 1 }, -5], [motions.lively.snappy, 40]] as [SpringParams, number][]) {
      const st = stops(springEasing(s, { initialVelocity: v }));
      expect(st[1][0], `response ${s.response}`).toBeGreaterThan(0);
      expect(st[1][0]).toBeLessThan(1);
      for (let i = 1; i < st.length; i++) expect(st[i][0]).toBeGreaterThan(st[i - 1][0]);
    }
    expect(springDuration({ response: 0.0005, damping: 1 }, { initialVelocity: 1 })).toBeLessThanOrEqual(2);
  });

  it('decided: a spring too slow to settle within 60 s is cut there, and its easing jumps to 1 at the end', () => {
    const s = { response: 5, damping: 0.01 }, v = 1;
    const d = springDuration(s, { initialVelocity: v });
    expect(d).toBeLessThanOrEqual(60_002);   /* the 60 s horizon, the search step and the rounding up */
    expect(d).toBeGreaterThan(59_000);
    expect(Math.abs(1 - springAt(s, d / 1000, v))).toBeGreaterThan(0.001);   /* not settled where it is cut */
    const st = stops(springEasing(s, { initialVelocity: v }));
    expect(st.at(-1)).toEqual([1, 1]);
    expect(Math.abs(1 - st.at(-2)![1])).toBeGreaterThan(0.001);   /* the jump */
  });

  it('a second argument that is not an options object is ignored: map() and forEach() give the resting curves', () => {
    const list = [motions.lively.smooth, motions.calm.snappy, motions.playful.pop];
    expect(list.map(springEasing)).toEqual(list.map((s) => legacyEasing(s)));
    expect(list.map(springDuration)).toEqual(list.map((s) => legacyDuration(s)));
    const s = motions.lively.smooth;
    expect(springEasing(s, 3)).toBe(legacyEasing(s));
    expect(springDuration(s, 1, [s])).toBe(legacyDuration(s));
    expect(springTiming(s, null, 3 as never)).toBe(springTiming(s));
    expect(springEasing(s, {})).toBe(legacyEasing(s));
  });

  it('springTiming: seeded timings are computed for each release (not cached); zero and non-finite give the cached one', () => {
    const s = motions.lively.smooth;
    const rest = springTiming(s);
    expect(springTiming(s, null, { initialVelocity: 0 })).toBe(rest);
    expect(springTiming(s, null, { initialVelocity: Number.NaN })).toBe(rest);
    expect(springTiming(s, null, { initialVelocity: Number.POSITIVE_INFINITY })).toBe(rest);
    const a = springTiming(s, null, { initialVelocity: 3 }), b = springTiming(s, null, { initialVelocity: 3 });
    expect(a).not.toBe(b);
    expect(a).toEqual(b);
    expect(a).toEqual({ duration: springDuration(s, { initialVelocity: 3 }), easing: springEasing(s, { initialVelocity: 3 }) });
    expect(springTiming(s, null, { initialVelocity: 0 })).toBe(rest);
  });
});
