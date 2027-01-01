/* How far apart colours look, with full colour vision and as simulated for the three colour-vision deficiencies
   (Machado, Oliveira and Fernandes 2009, severity 1.0, on linear sRGB). The distance is OKLab's, times 100. Used by the
   build, to check that the chart series can be told apart, and by core's tests. */
const M = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
export type Vision = 'normal' | keyof typeof M;
/** The least distance at which two series are told apart, by vision: 15 with full colour vision. Simulated, 8 is
    enough, and 6 for the rare tritan (the same pairs are also 15 apart to everyone else). */
export const APART: Record<Vision, number> = { normal: 15, protan: 8, deutan: 8, tritan: 6 };

const lab = (hex: string, vision: Vision) => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return [NaN, NaN, NaN];
  const c = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const [r, g, b] = vision === 'normal' ? c : M[vision].map((row) => Math.min(1, Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2])));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
/** The distance between two #rrggbb colours; NaN when either is written another way. */
export const distance = (a: string, b: string, vision: Vision) => { const p = lab(a, vision), q = lab(b, vision); return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

/** Every pair of the colours that is too close, in words ("1–5 deutan 2.46 (<8)"); empty when all can be told apart. A
    colour that cannot be read is in the list too: it is not passed by checking nothing. */
export function tooClose(colours: readonly string[]): string[] {
  const out: string[] = [];
  colours.forEach((a, i) => colours.slice(i + 1).forEach((b, k) => {
    for (const v of Object.keys(APART) as Vision[]) { const d = distance(a, b, v); if (!(d >= APART[v])) out.push(`${i + 1}–${i + k + 2} ${v} ${d.toFixed(2)} (<${APART[v]})`); }
  }));
  return out;
}
