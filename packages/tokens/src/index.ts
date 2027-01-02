import { palette, HUES, STEPS, type Hue, type Step } from './palette';
import { rgba, toHex, contrast } from './color';

export { palette, HUES, STEPS, contrast, rgba };
export { accentTokens } from './accent';
export type { Hue, Step };

const p = palette;
const ink = (l: number) => toHex({ l, c: 0.012, h: 262 });

/* Heatmap scales (#34): five classes, each a fill with the ink its value is written in. Sequential: one hue (teal; the
   accent stays for emphasis, 8.6), lightness moving away from the surface. Diverging: coral below the centre, azure
   above (orange and blue stay apart for common colour-vision deficiencies), slate in the middle. The ink is the
   light or dark label colour (slate-950 or slate-50) where it reaches the target (4.5:1, 7:1 in high contrast), else black or white; the
   build checks every pair. High contrast skips the middle steps: 7:1 needs a fill light enough for black (luminance
   0.30 and up) or dark enough for white (0.10 and below). */
type Five = [string, string, string, string, string];
type Scale<N extends string> = Record<`chart-${N}-${1 | 2 | 3 | 4 | 5}` | `chart-${N}-${1 | 2 | 3 | 4 | 5}-ink`, string>;
function scale<N extends 'seq' | 'div'>(name: N, fills: Five, inks: Five): Scale<N> {
  const o: Record<string, string> = {};
  fills.forEach((f, i) => { o[`chart-${name}-${i + 1}`] = f; o[`chart-${name}-${i + 1}-ink`] = inks[i]; });
  return o as Scale<N>;
}

/* ------------------------------------------------------------------------------------------------
   Semantic colours. Four themes: light, dark, light-hc, dark-hc (increased contrast).
   Glass is "light-following glass": a lit rim on the side facing the light, a shaded rim opposite,
   a soft depth gradient inside and a highlight that follows the pointer.
   ------------------------------------------------------------------------------------------------ */
export type ThemeName = 'light' | 'dark' | 'light-hc' | 'dark-hc';

/* each theme is built inside a function whose call is marked pure, so a bundle that uses no theme leaves them out
   (#819) */
const light = /* @__PURE__ */ (() => ({
  'bg': p.slate[50],
  'bg-elevated': '#ffffff',
  'bg-grouped': p.slate[100],
  'surface': '#ffffff',
  'label': p.slate[950],
  'label-secondary': p.slate[700],
  'label-tertiary': ink(0.525),   /* still readable small text: ≥ 4.5:1 on bg and surface */
  'label-disabled': p.slate[400],
  'separator': rgba(p.slate[900], 0.12),
  'separator-strong': rgba(p.slate[900], 0.22),
  'fill': rgba(p.slate[500], 0.1),
  'fill-strong': rgba(p.slate[500], 0.17),
  'fill-hover': rgba(p.slate[500], 0.14),
  /* a groove's own ground (rails; fields, segmented and stepper troughs): the fills in light themes; on a dark page a
     groove is darker than what it is cut into, so it reads as cut in, not as a lighter raised plate */
  'groove': rgba(p.slate[500], 0.17),
  'groove-soft': rgba(p.slate[500], 0.1),
  'groove-hover': rgba(p.slate[500], 0.14),
  'accent': p.iris[600],
  'accent-hover': p.iris[700],
  'accent-pressed': p.iris[800],
  'accent-soft': rgba(p.iris[500], 0.13),
  /* accent and danger text, one step darker than the fills of the same name: 4.5:1 on the page, a grouped page and a
     card, and on a control's hover and press fill over each (iris-600 was 4.44 hovered on a card, 3.62 pressed on a
     grouped page) */
  'accent-text': p.iris[700],
  /* text on the soft (tinted) accent fills: a little darker than iris-700, so that a tinted button hovered in a neutral
     Banner on a grouped page, the darkest ground it has, keeps 4.5:1 (foundation.css mixes its firmer tint) */
  'accent-on-soft': '#3c42bc',
  /* a text link (Link, .sg-link): the colour of accent-text here, and a token of its own, as an app may set the two
     apart; 4.5:1 on every ground a link sits on in running text, a selected table row too */
  'link-text': p.iris[700],
  'on-accent': '#ffffff',
  'success': p.jade[600], 'success-soft': rgba(p.jade[500], 0.14), 'success-text': p.jade[700],
  'warning': p.amber[500], 'warning-soft': rgba(p.amber[400], 0.2), 'warning-text': p.amber[800],
  'danger': p.ruby[600], 'danger-soft': rgba(p.ruby[500], 0.12), 'danger-text': p.ruby[700], 'danger-on-soft': p.ruby[700],
  /* filled danger surfaces with white text (badges, destructive filled buttons) */
  'danger-fill': p.ruby[600],
  'badge-fill': p.ruby[600],   /* a count on an icon */
  /* the badge's 1 px inner edge: where the fill alone is under 3:1 against the card or page it sits on, a lighter
     red draws the shape (dark themes, #303); elsewhere none, so a fill an app sets has no red edge */
  'badge-rim': 'transparent',
  'info': p.azure[600], 'info-soft': rgba(p.azure[500], 0.13), 'info-text': p.azure[700],
  /* between iris-500 (L 0.645) and 600 (0.565), at L 0.60 (#150): 3:1 or more on the page, a grouped page, a card, a
     raised panel and a selected table row, the grouped page the lowest (3.62; iris-500 was 2.97 there), and lighter
     than the accent, so it is not the colour of a chosen or filled control (it is drawn 2 px off it, on the ground) */
  'focus-ring': toHex({ l: 0.6, c: HUES.iris.c, h: HUES.iris.h }),
  'scrim': rgba(p.slate[950], 0.3),
  'glass-fill': 'rgba(255, 255, 255, 0.6)',
  'glass-fill-strong': 'rgba(255, 255, 255, 0.78)',
  'glass-fill-subtle': 'rgba(255, 255, 255, 0.42)',
  'glass-fill-clear': 'rgba(24, 26, 44, 0.6)',   /* over media: white text keeps 4.5:1 even on a white photo */
  'glass-rim-lit': 'rgba(255, 255, 255, 0.95)',
  'glass-rim-shade': rgba(p.slate[900], 0.12),
  'glass-depth': 'rgba(255, 255, 255, 0.45)',
  'glass-highlight': 'rgba(255, 255, 255, 0.7)',
  /* a hovered glass control mixes its fill with a tint: its own highlight (the share of its ink in the tint: none), by
     this much. Shares, not colours, so the control's own highlight and ink are used where it is */
  'glass-hover-ink': '0%', 'glass-hover-amount': '30%',
  'glass-ink': p.slate[950],
  'glass-rim-width': '1px',
  'glass-rim-mid': 'rgba(255, 255, 255, 0)',   /* the rim fades out along the sides; high contrast keeps it solid */
  /* satin: a fine etched grain over the glass fill — felt as texture, never as tint (stronger specks turned white glass
     grey); dark specks on light glass, light ones on dark, none in high contrast */
  'glass-grain': `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='7' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0.035 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
  'glass-selection': rgba(p.iris[500], 0.14),
  'shadow-color': '18, 20, 44',
  'shadow-strength': '1',
  /* data series, in order: six hues, each at a step chosen for it, so that any two can be told apart with
     full colour vision and with each of the three colour-vision deficiencies, and every one is ≥ 3:1 on the surface
     (4.5:1 in high contrast). The build checks all fifteen pairs in every theme (#791, R-494) */
  'chart-1': p.iris[600], 'chart-2': p.teal[800], 'chart-3': p.lime[600], 'chart-4': p.coral[800], 'chart-5': p.rose[500], 'chart-6': p.orchid[700],
  'chart-grid': rgba(p.slate[900], 0.08),
  ...scale('seq', [p.teal[200], p.teal[400], p.teal[600], p.teal[800], p.teal[950]], [p.slate[950], p.slate[950], '#000000', p.slate[50], p.slate[50]]),
  ...scale('div', [p.coral[700], p.coral[400], p.slate[100], p.azure[400], p.azure[700]], [p.slate[50], p.slate[950], p.slate[950], p.slate[950], p.slate[50]]),
}))();
type Semantic = typeof light;

const dark: Semantic = /* @__PURE__ */ (() => ({
  'bg': ink(0.165),
  /* a surface stands a clear step above the page: shadows hardly show on a dark page, so height is told by light */
  'bg-elevated': ink(0.245),
  'bg-grouped': ink(0.135),
  'surface': ink(0.245),
  'label': p.slate[50],
  'label-secondary': p.slate[300],
  'label-tertiary': p.slate[400],
  'label-disabled': p.slate[600],
  'separator': 'rgba(255, 255, 255, 0.12)',
  'separator-strong': 'rgba(255, 255, 255, 0.22)',
  'fill': rgba(p.slate[400], 0.14),
  'fill-strong': rgba(p.slate[400], 0.24),
  'fill-hover': rgba(p.slate[400], 0.19),
  'groove': 'rgba(0, 0, 0, 0.32)',
  'groove-soft': 'rgba(0, 0, 0, 0.24)',
  'groove-hover': 'rgba(0, 0, 0, 0.16)',
  'accent': p.iris[600],
  'accent-hover': p.iris[700],     /* hover and press darken: white text keeps 4.5:1 (a lighter hover fell to 3.45) */
  'accent-pressed': p.iris[800],
  'accent-soft': rgba(p.iris[400], 0.2),
  'accent-text': p.iris[300],
  'accent-on-soft': p.iris[200],
  'link-text': p.iris[300],
  'on-accent': '#ffffff',
  'success': p.jade[500], 'success-soft': rgba(p.jade[400], 0.18), 'success-text': p.jade[300],
  'warning': p.amber[400], 'warning-soft': rgba(p.amber[400], 0.18), 'warning-text': p.amber[300],
  'danger': p.ruby[500], 'danger-soft': rgba(p.ruby[400], 0.18), 'danger-text': p.ruby[300], 'danger-on-soft': p.ruby[200],
  'danger-fill': p.ruby[600],
  'badge-fill': p.ruby[700],   /* a step calmer on a dark bar: the light theme's red glared there */
  'badge-rim': p.ruby[400],   /* ruby-700 is 2.33:1 on a dark card: the rim is 6.5:1 (#303) */
  'info': p.azure[500], 'info-soft': rgba(p.azure[400], 0.18), 'info-text': p.azure[300],
  'focus-ring': p.iris[400],
  'scrim': 'rgba(0, 0, 0, 0.5)',
  /* glass sits higher than surfaces, so it is lighter than them too (dark glass on a dimmed page did not lift). The
     regular fill alone, without the pointer's sheen, keeps a bar's title at 4.5:1 over a white photo; subtle shows more
     of what is behind and does not (R-493) */
  'glass-fill': 'rgba(44, 47, 64, 0.7)',
  'glass-fill-strong': 'rgba(48, 51, 68, 0.8)',
  'glass-fill-subtle': 'rgba(40, 42, 58, 0.54)',
  'glass-fill-clear': 'rgba(24, 26, 44, 0.6)',   /* over media: white text keeps 4.5:1 even on a white photo */
  'glass-rim-lit': 'rgba(255, 255, 255, 0.24)',
  'glass-rim-shade': 'rgba(0, 0, 0, 0.36)',
  'glass-depth': 'rgba(255, 255, 255, 0.07)',
  'glass-highlight': 'rgba(255, 255, 255, 0.13)',
  'glass-hover-ink': '0%', 'glass-hover-amount': '30%',
  'glass-ink': p.slate[50],
  'glass-rim-width': '1px',
  'glass-rim-mid': 'rgba(255, 255, 255, 0)',
  'glass-grain': `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='7' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.03 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`,
  'glass-selection': rgba(p.iris[400], 0.24),
  'shadow-color': '0, 0, 0',
  'shadow-strength': '2.2',
  'chart-1': p.iris[400], 'chart-2': p.teal[500], 'chart-3': p.lime[300], 'chart-4': p.coral[500], 'chart-5': p.rose[300], 'chart-6': p.orchid[500],
  'chart-grid': 'rgba(255, 255, 255, 0.08)',
  ...scale('seq', [p.teal[900], p.teal[700], p.teal[500], p.teal[300], p.teal[100]], [p.slate[50], p.slate[50], p.slate[950], p.slate[950], p.slate[950]]),
  ...scale('div', [p.coral[200], p.coral[500], p.slate[800], p.azure[500], p.azure[200]], [p.slate[950], '#000000', p.slate[50], p.slate[950], p.slate[950]]),
}))();

const lightHc: Semantic = /* @__PURE__ */ (() => ({
  ...light,
  'label': '#000000',
  'label-secondary': p.slate[900],   /* 7:1 even inside a field's fill */
  'label-tertiary': p.slate[900],
  'label-disabled': p.slate[500],
  'separator': p.slate[600],
  'separator-strong': p.slate[800],
  'fill': rgba(p.slate[700], 0.14),
  'fill-strong': rgba(p.slate[700], 0.24),
  'groove': rgba(p.slate[700], 0.24), 'groove-soft': rgba(p.slate[700], 0.14),
  'accent': p.iris[800], 'accent-hover': p.iris[900], 'accent-pressed': p.iris[950], 'accent-text': p.iris[900], 'accent-on-soft': p.iris[900], 'link-text': p.iris[800],
  'danger-fill': p.ruby[800], 'danger-on-soft': p.ruby[900], 'badge-fill': p.ruby[800],
  'danger-text': p.ruby[900], 'success-text': p.jade[800], 'info-text': p.azure[800], 'warning-text': p.amber[900],
  'focus-ring': '#000000',
  'glass-fill': '#ffffff', 'glass-fill-strong': '#ffffff', 'glass-fill-subtle': '#ffffff', 'glass-fill-clear': 'rgba(0, 0, 0, 0.72)',
  'glass-rim-lit': '#000000', 'glass-rim-shade': '#000000', 'glass-rim-mid': '#000000', 'glass-rim-width': '1.5px', 'glass-grain': 'none', 'glass-depth': 'rgba(255, 255, 255, 0)', 'glass-highlight': 'rgba(255, 255, 255, 0)',
  'glass-selection': 'transparent',   /* high contrast: the selection outline replaces the tint (8.2) */
  /* no highlight here (it is transparent): hover shades the solid fill toward the control's ink, so it stays opaque */
  'glass-hover-ink': '100%', 'glass-hover-amount': '6%',
  'chart-1': p.iris[600], 'chart-2': p.teal[900], 'chart-3': p.lime[700], 'chart-4': p.coral[900], 'chart-5': p.rose[600], 'chart-6': p.orchid[800],
  'chart-grid': rgba(p.slate[900], 0.22),
  ...scale('seq', [p.teal[200], p.teal[300], p.teal[400], p.teal[800], p.teal[950]], ['#000000', '#000000', '#000000', '#ffffff', '#ffffff']),
  ...scale('div', [p.coral[800], p.coral[400], p.slate[50], p.azure[400], p.azure[800]], ['#ffffff', '#000000', '#000000', '#000000', '#ffffff']),
}))();

const darkHc: Semantic = /* @__PURE__ */ (() => ({
  ...dark,
  'bg': '#000000', 'bg-grouped': '#000000', 'bg-elevated': ink(0.2), 'surface': ink(0.2),
  'label': '#ffffff',
  'label-secondary': p.slate[200],
  'label-tertiary': p.slate[300],
  'label-disabled': p.slate[500],
  'separator': p.slate[400],
  'separator-strong': p.slate[200],
  'accent': p.iris[800], 'accent-hover': p.iris[900], 'accent-pressed': p.iris[950], 'accent-text': p.iris[200], 'accent-on-soft': p.iris[100], 'link-text': p.iris[200],
  'danger-fill': p.ruby[800], 'danger-on-soft': p.ruby[100], 'badge-fill': p.ruby[800],
  'danger-text': p.ruby[200], 'success-text': p.jade[200], 'info-text': p.azure[200], 'warning-text': p.amber[200],
  'focus-ring': '#ffffff',
  'glass-fill': '#000000', 'glass-fill-strong': '#000000', 'glass-fill-subtle': '#000000', 'glass-fill-clear': 'rgba(0, 0, 0, 0.78)',
  'glass-rim-lit': '#ffffff', 'glass-rim-shade': '#ffffff', 'glass-rim-mid': '#ffffff', 'glass-rim-width': '1.5px', 'glass-grain': 'none', 'glass-depth': 'rgba(255, 255, 255, 0)', 'glass-highlight': 'rgba(255, 255, 255, 0)',
  'glass-selection': 'transparent',   /* high contrast: the selection outline replaces the tint (8.2) */
  /* no highlight here (it is transparent): hover shades the solid fill toward the control's ink, so it stays opaque */
  'glass-hover-ink': '100%', 'glass-hover-amount': '6%',
  'chart-1': p.iris[400], 'chart-2': p.teal[500], 'chart-3': p.lime[200], 'chart-4': p.coral[500], 'chart-5': p.rose[300], 'chart-6': p.orchid[500],
  'chart-grid': 'rgba(255, 255, 255, 0.24)',
  ...scale('seq', [p.teal[900], p.teal[800], p.teal[400], p.teal[200], p.teal[50]], ['#ffffff', '#ffffff', '#000000', '#000000', '#000000']),
  ...scale('div', [p.coral[100], p.coral[400], p.slate[900], p.azure[400], p.azure[100]], ['#000000', '#000000', '#ffffff', '#000000', '#000000']),
}))();

export const themes: Record<ThemeName, Semantic> = { light, dark, 'light-hc': lightHc, 'dark-hc': darkHc };
export type SemanticToken = keyof Semantic;

/* ------------------------------------------------------------------------------------------------
   Scales
   ------------------------------------------------------------------------------------------------ */
export const space = { 0: '0px', 0.5: '2px', 1: '4px', 1.5: '6px', 2: '8px', 2.5: '10px', 3: '12px', 4: '16px', 5: '20px', 6: '24px', 8: '32px', 10: '40px', 12: '48px', 16: '64px' } as const;

/* Fixed radii (not capsules everywhere): controls 12, bars/panels 22, sheets 28; "full" only for chips, toggles, badges. */
/* mark: legend swatches and other marks under 12 px */
export const radius = { mark: '3px', xs: '6px', sm: '9px', md: '12px', lg: '16px', xl: '22px', '2xl': '28px', full: '9999px' } as const;

export const font = {
  sans: '"Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, system-ui, "Segoe UI", Roboto, "Noto Sans KR", "Helvetica Neue", Arial, sans-serif',
  mono: 'ui-monospace, "JetBrains Mono", "SF Mono", Menlo, Consolas, monospace',
} as const;

/* size / line-height / weight / tracking. 16 px body (web-native), tighter tracking as size grows. */
export const typography = {
  'display': [40, 48, 700, -0.025],
  'title-1': [30, 38, 700, -0.02],
  'title-2': [24, 32, 650, -0.015],
  'title-3': [20, 28, 650, -0.01],
  'headline': [17, 24, 620, -0.005],
  'body': [16, 24, 450, -0.003],
  'callout': [15, 22, 450, 0],
  'subhead': [14, 20, 500, 0],
  'footnote': [13, 18, 450, 0.002],
  'caption': [12, 16, 500, 0.004],
  'caption-2': [11, 14, 550, 0.01],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type TextStyle = keyof typeof typography;
/** What the controls write their text with (not Text variants): the label on a button, a chip or a segment, a
    field's label, an item in a menu or a list box. Same shape as typography: [size, line height, weight, tracking].
    Emitted as --sg-text-<role>-size / -line / -weight / -tracking; theme overrides reach every control. */
export const controlText = {
  'control-lg': [16, 22, 620, -0.005],
  'control': [15, 20, 620, -0.005],
  'control-sm': [14, 18, 560, 0],
  'label': [13, 18, 620, 0],
  'item': [15, 20, 450, 0],
} as const satisfies Record<string, readonly [number, number, number, number]>;
export type ControlTextRole = keyof typeof controlText;

export const size = {
  'control-sm': '32px', 'control-md': '40px', 'control-lg': '48px', 'touch': '44px',
  'bar': '56px', 'tab-bar': '60px', 'row': '52px', 'bar-inset': '12px',
} as const;
/** The control heights for a finger (#913), one step up from `size`: what a theme's `touchSizes` puts in place of them. */
export const touchSize = { 'control-sm': '40px', 'control-md': '44px', 'control-lg': '52px' } as const;

/* Blur budget (design-language.md 3): no blurring glass inside blurring glass, at most three stacked over any point
   (bars, one panel, one sheet), at most six large ones on a screen; e2e blur-budget measures it. */
export const material = {
  'blur': '18px', 'blur-strong': '28px', 'blur-subtle': '10px', 'saturate': '1.7',
} as const;

export const z = { base: 0, bar: 20, dropdown: 40, sheet: 60, dialog: 70, toast: 80 } as const;

/* ------------------------------------------------------------------------------------------------
   Motion: named springs. CSS gets them as linear() easings (runs on the compositor, no JS per frame);
   JS gets the parameters for interactive (finger-driven) motion.
   ------------------------------------------------------------------------------------------------ */
export type SpringParams = { response: number; damping: number };
export type SpringName = 'snappy' | 'smooth' | 'bouncy' | 'gentle' | 'pop';

/* Motion personalities. Same five named springs, three characters:
   · calm    — settles without visible overshoot; for dense, work-focused UIs
   · lively  — (default) a clear, single overshoot on everything that moves; feels alive without wobbling
   · playful — rubbery: bigger overshoot, more squash & stretch
   `squash` (0–1): how much a travelling selection flattens while it stretches (segmented, tab bar).
   `gel` (0–1): how much a dragged knob stretches with speed, and `lag` (s): how far it trails the finger. */
export type MotionName = 'calm' | 'lively' | 'playful';
export type Motion = Record<SpringName, SpringParams> & { squash: number; gel: number; lag: number };
export const motions: Record<MotionName, Motion> = {
  calm: {
    snappy: { response: 0.26, damping: 0.86 }, smooth: { response: 0.36, damping: 1 }, bouncy: { response: 0.42, damping: 0.9 },
    gentle: { response: 0.5, damping: 1 }, pop: { response: 0.26, damping: 0.9 }, squash: 0, gel: 0, lag: 0,
  },
  lively: {
    snappy: { response: 0.28, damping: 0.7 }, smooth: { response: 0.4, damping: 0.72 }, bouncy: { response: 0.44, damping: 0.62 },
    gentle: { response: 0.5, damping: 0.85 }, pop: { response: 0.3, damping: 0.58 }, squash: 0.14, gel: 0.14, lag: 0.09,
  },
  playful: {
    snappy: { response: 0.3, damping: 0.6 }, smooth: { response: 0.4, damping: 0.68 }, bouncy: { response: 0.46, damping: 0.56 },
    gentle: { response: 0.52, damping: 0.78 }, pop: { response: 0.34, damping: 0.46 }, squash: 0.22, gel: 0.2, lag: 0.12,
  },
};
export const defaultMotion: MotionName = 'lively';
/* Reduced motion (system setting or theme.reduceMotion): small state changes still move, briefly and without
   overshoot (critically damped, ~110 ms to 90 %); squash, stretch, gel and lag are off. Large movements
   (sheets, blooming menus, sliding toasts) are replaced by fades in the components. */
const calmest = { response: 0.18, damping: 1 };
export const reducedMotion: Motion = { snappy: calmest, smooth: calmest, bouncy: calmest, gentle: calmest, pop: calmest, squash: 0, gel: 0, lag: 0 };
/** The default personality's springs (kept for direct use). */
export const springs: Record<SpringName, SpringParams> = {
  snappy: motions.lively.snappy, smooth: motions.lively.smooth, bouncy: motions.lively.bouncy, gentle: motions.lively.gentle, pop: motions.lively.pop,
};
export const SPRING_NAMES: SpringName[] = ['snappy', 'smooth', 'bouncy', 'gentle', 'pop'];

/* an initial velocity as given, or 0 for a non-finite one (NaN, ±Infinity) */
const finite = (v: number) => (Number.isFinite(v) ? v : 0);
/** Options for a spring that starts already moving: springDuration, springEasing (and core's springTiming). */
export type SpringStart = {
  /** how fast it is already moving at t = 0, in signed progress per second (see springAt); non-finite counts as 0 */
  initialVelocity?: number;
};
/* the initial velocity in a SpringStart; anything that is not one (a number, an array: what map() and forEach()
   pass second and third) counts as at rest, so springs.map(springEasing) gives the resting curves it always gave */
const velocityOf = (o: unknown): number =>
  o !== null && typeof o === 'object' && !Array.isArray(o) ? finite(Number((o as SpringStart).initialVelocity ?? 0)) : 0;

/** Position of a unit spring released from 0 toward 1 at time t (s). `initialVelocity`: how fast it is already
    moving at t = 0, in signed progress per second (the distance to the target is 1): a drag's release speed divided
    by what is left to go, negative while still heading away; a non-finite one counts as 0. p(0) = 0,
    p′(0) = initialVelocity, and it settles at 1. */
export function springAt({ response, damping }: SpringParams, t: number, initialVelocity = 0): number {
  const v0 = finite(initialVelocity), w = (2 * Math.PI) / response;
  if (damping >= 1) return 1 - Math.exp(-w * t) * (1 + (w - v0) * t);
  const wd = w * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + ((damping * w - v0) / wd) * Math.sin(wd * t));
}

/* a time (s) after which the spring's decay envelope keeps it within 0.1 % of the target: past it nothing can go
   outside, so the settling time is searched for up to there. Underdamped: |1 − p| ≤ A·e^(−ζωt), A = √(1 + B²);
   critical (and over, which springAt draws as critical): |1 − p| ≤ e^(−ωt)·(1 + |ω − v0|·t), falling after 1/ω.
   At most 60 s: a spring slower than that to settle is not one a release would ride */
function horizon({ response, damping }: SpringParams, v0: number): number {
  const w = (2 * Math.PI) / response;
  if (damping < 1) {
    const wd = w * Math.sqrt(1 - damping * damping), B = (damping * w - v0) / wd;
    return Math.min(60, Math.log(1000 * Math.sqrt(1 + B * B)) / (damping * w));
  }
  const c = Math.abs(w - v0);
  let t = 1 / w;
  while (t < 60 && Math.exp(-w * t) * (1 + c * t) >= 0.001) t *= 1.1;
  return Math.min(60, t);
}

/* the last seeded settling time worked out, so springEasing does not search for it again right after springDuration
   (what core's springTiming does, once per release); a single entry, keyed by the spring and the velocity */
let lastSeeded: { response: number; damping: number; v0: number; ms: number } | null = null;
const seededDuration = (s: SpringParams, v0: number): number => {
  const m = lastSeeded;
  if (m && m.response === s.response && m.damping === s.damping && m.v0 === v0) return m.ms;
  let last = 0;
  const end = horizon(s, v0) + 0.001;
  for (let t = 0; t < end; t += 0.001) if (Math.abs(1 - springAt(s, t, v0)) > 0.001) last = t;
  const ms = Math.ceil((last + 0.001) * 1000);
  lastSeeded = { response: s.response, damping: s.damping, v0, ms };
  return ms;
};

/** As called by map() or forEach(): the index and the array are ignored (the resting duration). */
export function springDuration(s: SpringParams, index: number, array?: readonly SpringParams[]): number;
/* (the options form is declared last, so Parameters<typeof springDuration> and ReturnType read it) */
/** Settling time (ms): after this the curve stays within 0.1 % of the target. At rest the search runs to 3 s, as it
    always has. With `{ initialVelocity }` (non-finite counts as 0; a second argument that is not an object is
    ignored, so `.map(springDuration)` keeps giving resting durations) the spring can swing further before it settles, so
    the search runs to where its decay envelope rules out anything further, but never past 60 s: a custom spring that
    takes longer than that (very slow, barely damped) is cut there, and its easing jumps to 1 at the end. */
export function springDuration(s: SpringParams, options?: SpringStart): number;
export function springDuration(s: SpringParams, options: unknown = {}): number {
  const v0 = velocityOf(options);
  if (v0) return seededDuration(s, v0);
  let last = 0;
  for (let t = 0; t < 3; t += 0.001) if (Math.abs(1 - springAt(s, t)) > 0.001) last = t;
  return Math.ceil((last + 0.001) * 1000);
}

/** As called by map() or forEach(): the index and the array are ignored (the resting curve). */
export function springEasing(s: SpringParams, index: number, array?: readonly SpringParams[]): string;
/* (the options form is declared last, so Parameters<typeof springEasing> and ReturnType read it) */
/** CSS linear() easing that traces the spring (points every ~12 ms, deduplicated near the tail), over its
    springDuration. With `{ initialVelocity }` (a drag's release, computed once for it and not cached; non-finite
    counts as 0; a second argument that is not an object is ignored, so `.map(springEasing)` keeps giving the resting
    curves), every point has its place given: the first, 1 ms in (sooner on a shorter curve,
    always strictly inside it), on the curve's tangent at 0 (v0·t, so the curve leaves 0 in the direction and at the
    speed it was given), then the curve every 4 ms for the first 100 ms, where it bends most, then every ~12 ms;
    values may go below 0 or past 1 (it can carry on away before turning back). Past the 60 s cap of springDuration the
    curve is cut and jumps to 1 at its end. */
export function springEasing(s: SpringParams, options?: SpringStart): string;
export function springEasing(s: SpringParams, options: unknown = {}): string {
  const v0 = velocityOf(options);
  if (v0) return seededEasing(s, v0, seededDuration(s, v0) / 1000);
  const d = springDuration(s) / 1000, n = Math.max(16, Math.round(d / 0.012));
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const v = i === n ? 1 : springAt(s, (d * i) / n);
    pts.push(String(Math.round(v * 10000) / 10000));
  }
  return `linear(${pts.join(', ')})`;
}
/* a number for CSS with up to `n` decimals, no exponent */
const num = (v: number, n: number) => { const f = v.toFixed(n).replace(/\.?0+$/, ''); return f === '-0' ? '0' : f; };
function seededEasing(s: SpringParams, v0: number, d: number): string {
  const ts = [0, Math.min(0.001, d / 4)];
  for (let t = 0.004; t < Math.min(0.1, d); t += 0.004) ts.push(t);
  const from = ts[ts.length - 1], n = Math.max(1, Math.round((d - from) / 0.012));
  for (let i = 1; i < n; i++) ts.push(from + ((d - from) * i) / n);
  ts.push(d);
  const pts = ts.map((t, i) => {
    if (i === 0) return '0';
    const v = i === 1 ? num(v0 * t, 9) : i === ts.length - 1 ? '1' : num(springAt(s, t, v0), 6);
    return `${v} ${i === ts.length - 1 ? '100' : num((t / d) * 100, 6)}%`;
  });
  return `linear(${pts.join(', ')})`;
}

export const duration = { instant: 90, fast: 140, base: 200, slow: 320 } as const;
export const easing = {
  out: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  in: 'cubic-bezier(0.4, 0, 1, 1)',
  inOut: 'cubic-bezier(0.45, 0, 0.2, 1)',
} as const;
