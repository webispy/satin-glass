/* Colour arithmetic for the stylesheet tests that work a painted colour out from the tokens: CSS's
   color-mix(in oklab, …) (premultiplied by alpha, as css-color-5 has it), one colour drawn over another, and the WCAG
   contrast of the result. A colour is [r, g, b, alpha] in sRGB, the channels 0–255 and unrounded, alpha 0–1. A mix
   that leaves the sRGB gamut is clipped channel by channel, not mapped as CSS maps it: enough for the mixes these
   tests make, which stay inside it. */
export type Rgba = [number, number, number, number];

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const toOklab = ([r, g, b]: Rgba) => {
  const [R, G, B] = [r, g, b].map((v) => lin(v / 255));
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const fromOklab = ([L, a, b]: number[]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((v) => gam(Math.min(1, Math.max(0, v))) * 255);
};

/** A token's value as a colour: #rrggbb, rgb(r, g, b), rgba(r, g, b, a) or transparent; anything else throws, so a
    token the test cannot read fails it instead of passing as black. */
export function parse(value: string): Rgba {
  const s = value.trim();
  if (s === 'transparent') return [0, 0, 0, 0];
  const hex = /^#([0-9a-f]{6})$/i.exec(s);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)).concat(1) as Rgba;
  const m = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(s);
  if (!m) throw new Error(`not a colour this test reads: ${value}`);
  return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
}
/** color-mix(in oklab, a share, b): `share` of `a` (0–1), the rest of `b`. */
export function mix(a: Rgba, share: number, b: Rgba): Rgba {
  const rest = 1 - share, alpha = a[3] * share + b[3] * rest;
  if (alpha === 0) return [0, 0, 0, 0];
  const la = toOklab(a), lb = toOklab(b);
  return [...fromOklab([0, 1, 2].map((i) => (la[i] * a[3] * share + lb[i] * b[3] * rest) / alpha)), alpha] as Rgba;
}
/** `top` drawn over `under` (source-over, in sRGB as browsers composite). */
export function over(top: Rgba, under: Rgba): Rgba {
  const alpha = top[3] + under[3] * (1 - top[3]);
  if (alpha === 0) return [0, 0, 0, 0];
  return [...[0, 1, 2].map((i) => (top[i] * top[3] + under[i] * under[3] * (1 - top[3])) / alpha), alpha] as Rgba;
}
const luminance = ([r, g, b]: Rgba) => 0.2126 * lin(r / 255) + 0.7152 * lin(g / 255) + 0.0722 * lin(b / 255);
/** WCAG contrast of two opaque colours. */
export function contrast(a: Rgba, b: Rgba): number {
  if (Math.abs(a[3] - 1) > 1e-9 || Math.abs(b[3] - 1) > 1e-9) throw new Error('contrast is of opaque colours: draw them over their ground first');
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
