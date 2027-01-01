import { contrast, hexToOklch, hexToRgb, rgba, toHex } from './color';

type Name = 'accent' | 'accent-mark' | 'accent-on-rail' | 'on-accent' | 'accent-hover' | 'accent-pressed' | 'accent-soft' | 'accent-text' | 'accent-on-soft' | 'link-text' | 'focus-ring' | 'glass-selection';
type Family = Record<Name, string>;

const WHITE = '#ffffff', BLACK = '#000000';

/** What the accent lies on in each theme: a card, the page, a grouped page, the firmest neutral fill on them (a slider's
    rail, a pressed plain button, more than any field), a highlighted table row under the pointer, then a removed and an
    added line on a card.
    Written out, so that an app which calls accentTokens does not take the four themes with it;
    packages/core/test/accent-tokens.test.ts holds them to the themes' own values. */
export const ACCENT_GROUNDS = {
  'light': ['#ffffff', '#f6f7f8', '#eceef1', '#dbdee2', '#d6eaf3', '#fde8eb', '#dbf3ea'],
  'dark': ['#1d2126', '#0b0e14', '#06080d', '#3e4249', '#274152', '#463137', '#223f37'],
  'light-hc': ['#ffffff', '#f6f7f8', '#eceef1', '#c9ccd1', '#d4e7f0'],
  'dark-hc': ['#13161c', '#000000', '#000000', '#363a41', '#1f384a'],
};

/* what is seen of a ground under translucent layers of other colours, each with its share of the whole */
const under = (ground: string, ...layers: [hex: string, share: number][]): string => {
  const rest = 1 - layers.reduce((sum, [, share]) => sum + share, 0);
  return '#' + hexToRgb(ground).map((v, i) => Math.round(layers.reduce((sum, [hex, share]) => sum + hexToRgb(hex)[i] * share, v * rest)).toString(16).padStart(2, '0')).join('');
};

function family(brand: string, theme: keyof typeof ACCENT_GROUNDS): Family {
  const { l: own, c, h } = hexToOklch(brand), dark = theme.startsWith('dark'), hc = theme.endsWith('hc');
  const all: string[] = ACCENT_GROUNDS[theme], pages = all.slice(0, 3), card = pages[0], firm = all[3], lines = all.slice(4), way = dark ? 1 : -1;
  /* the brand's hue at another lightness. Towards black and white it is calmer, as the palette's ramps are */
  const calm = (l: number) => Math.min(1, l / 0.45, (1 - l) / 0.24);
  const at = (l: number) => toHex({ l, c: c * Math.min(1, calm(l) / calm(own)), h });
  /* the nearest shade to lightness `from`, going one way, that has the contrast `min` on every ground: checked as it is
     written, in hex */
  const reach = (from: number, min: number, grounds: string[], to: number = way) => {
    for (let l = Math.max(0.01, from); l > 0 && l < 1; l += to * 0.005) { const hex = at(l); if (grounds.every((g) => contrast(hex, g) >= min)) return hex; }
    return to < 0 ? BLACK : WHITE;
  };

  /* the face under text: the brand itself. High contrast has a deep shade under white, as the built-in themes do */
  const accent = hc ? reach(Math.min(own, 0.411), 7, [WHITE], -1) : brand;
  const ink = contrast(WHITE, accent) >= 4.5 ? WHITE : BLACK;
  /* hovered and pressed go away from the ink; near black or white, which leave no room there, towards it */
  const { l } = hexToOklch(accent), away = ink === WHITE ? -1 : 1, last = l + away * 0.155, turn = last > 0.06 && last < 0.99 ? away : -away;
  /* what shows a state or a line with nothing written on the page beside it: 3:1 from the page and, in light, from a rail
     (in dark a flat one, `grooves: 'flat'`, leaves no shade that has it and white ink), and near the built-in accent's 4.89
     under white ink, for the sheen on a chosen day. In high contrast such parts have
     an outline or the text's colour; on black, the lightest shade white is still readable on */
  const seen = (hex: string) => [...pages, ...(dark ? [] : [firm])].every((g) => contrast(hex, g) >= 3.02) && contrast(hex, ink) >= (ink === WHITE ? 4.8 : 4.5);
  const near = () => { for (let d = 0.005; d < 1; d += 0.005) for (const l of [own - d, own + d]) if (l > 0 && l < 1 && seen(at(l))) return at(l); return accent; };
  const mark = hc ? (dark ? reach(0.6, 7, [WHITE], -1) : accent) : seen(accent) ? accent : near();
  /* the tint: of the brand itself, where that is paler than what the built-in tint is made of, but not so pale that it is
     not seen on a card, or in dark high contrast that white on it has less than 7:1 */
  const tint = at(dark ? Math.min(hc ? 0.86 : 1, Math.max(own, 0.74)) : Math.min(0.8, Math.max(own, 0.645))), alpha = dark ? 0.2 : 0.13;
  /* a little over: a browser rounds what it mixes in its own way */
  const min = (hc ? 7 : 4.5) + 0.05;
  /* on the bare page, a pressed plain button's fill and the tint of a chosen tab */
  const chosen = dark ? 0.24 : 0.14, text = reach(dark ? (hc ? 0.9 : 0.83) : Math.min(own, hc ? 0.411 : 0.565), min, [...pages, firm, ...(hc ? [] : pages.map((g) => under(g, [tint, chosen])))]);
  /* the grounds of the text on a tint: the tint, and the firmer one of a button or a chosen chip (foundation.css: some of
     the text's colour in it), at rest and under the pointer, where some of the accent joins it */
  const some = hc ? 0 : dark ? 0.1 : 0.06, rest = alpha * (1 - some);
  const tinted = [...pages, firm].flatMap((g) => [under(g, [tint, alpha]), under(g, [tint, rest], [text, some]), under(g, [tint, rest * 0.92], [text, some * 0.92], [accent, 0.08])]);
  return {
    'accent': accent, 'accent-mark': mark, 'on-accent': ink,
    /* on dark high contrast's rails (rail.ts): the lightest shade a light knob (its darker end) is still seen on, which is
       over 3:1 from the rail as well, a flat one on a card included */
    'accent-on-rail': hc && dark ? reach(0.8, 3.1, ['#f3f4f8'], -1) : mark,
    'accent-hover': at(l + turn * 0.075), 'accent-pressed': at(l + turn * 0.155),
    'accent-soft': rgba(tint, alpha), 'accent-text': text,
    'accent-on-soft': reach(dark ? (hc ? 0.948 : 0.9) : Math.min(own, hc ? 0.33 : 0.48), min + 0.05, tinted),
    'link-text': reach(dark ? (hc ? 0.9 : 0.83) : Math.min(own, hc ? 0.411 : 0.49), min, [...pages, lines[0], under(card, [accent, 0.09])]),
    'focus-ring': hc ? (dark ? WHITE : BLACK) : reach(dark ? 0.74 : 0.6, 3.1, [...pages, ...lines, under(card, [accent, 0.09])]),
    'glass-selection': hc ? 'transparent' : rgba(tint, chosen),
  };
}

/** Internal. The family in each theme, as plain colours */
export const accentFamilies = (brand: string) => ({ 'light': family(brand, 'light'), 'dark': family(brand, 'dark'), 'light-hc': family(brand, 'light-hc'), 'dark-hc': family(brand, 'dark-hc') });

/** Works out the whole accent family from one brand colour, for a theme's `tokens`: buttons at rest, hovered and pressed,
    tints, text in the accent, links, the focus ring, and the marks that show what is chosen or switched on. Each value holds a
    colour for light, dark and the two high-contrast themes, so one result is right in all of them, `mode: 'system'` and
    server rendering included. Text has a contrast of at least 4.5:1 (7:1 in high contrast) on the library's own backgrounds,
    and in light and dark those marks and the focus ring have at least 3:1 on its pages and cards.

    Filled buttons and accent badges keep the colour as given (high contrast takes a deep shade of it), under white or
    black text, whichever is readable. Where that is too close to the background, `accent-mark` is a darker or
    lighter shade of it, as is `accent-on-rail` on the rails of dark high contrast. Chart series, success, warning and danger keep their colours. To change an accent token, spread the
    result and set it after. Call it once, outside the component.
    @param color the brand colour, '#rgb' or '#rrggbb'
    @returns the tokens, by name without `--sg-`, for a theme's `tokens`; an empty object for a colour in
    any other format, so that the built-in accent stays (a console warning says so) */
export function accentTokens(color: string): Record<string, string> {
  const m = /^\s*#(?:([\da-f])([\da-f])([\da-f])|([\da-f]{6}))\s*$/i.exec(color);
  if (!m) { console.warn(`Satin Glass: accentTokens takes a colour written '#rgb' or '#rrggbb', not ${JSON.stringify(color)}. The built-in accent stays.`); return {}; }
  const all = accentFamilies(`#${(m[4] ?? m[1] + m[1] + m[2] + m[2] + m[3] + m[3]).toLowerCase()}`);
  /* the flags are the theme's (tokens.css): of the four, the one of the theme that is drawn gives its value */
  return Object.fromEntries((Object.keys(all.light) as Name[]).map((k) => [k, k === 'accent-on-rail'
    /* only in dark high contrast; invalid elsewhere, so the mark is drawn, one the app sets after this too */
    ? `var(--_hc) var(--_light) ${all['dark-hc'][k]}`
    : `var(--_hc, var(--_light, ${all.light[k]})var(--_dark, ${all.dark[k]}))var(--_std, var(--_light, ${all['light-hc'][k]})var(--_dark, ${all['dark-hc'][k]}))`]));
}
