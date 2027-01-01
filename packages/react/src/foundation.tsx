import {
  forwardRef, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore,
  type CSSProperties, type ElementType, type HTMLAttributes, type ReactNode, type ComponentPropsWithoutRef,
} from 'react';
import { createContext } from './context';
import { LinkComponentCtx, type LinkComponent } from './link-component';
import { createPortal } from 'react-dom';
import { attachLight, createLayerOrder, setLayerOrder, type MotionName } from '@satin-glass/core';
import { PortalOrder, SharedPortalOrder } from './portal-order';
import type { TextStyle } from '@satin-glass/tokens';
import { glassClass } from './glass-class';
import { cx, DirCtx, LangCtx, MessagesCtx, ProvidedCtx, mergeRefs, useMergedRefs, plainTone, themeAttrs, useClient, space } from './utils';
import { createTheme } from './theme';
import { addMessages, mergeMessages, messagesFor, wordsScope, type Messages, type MessagesOverride } from './words';
export { accentTokens } from './accent-tokens';
export { createTheme, type Messages, type MessagesOverride };

/* ================================================================================================ Theme */
/** light or dark colours, or 'system' to follow the device (prefers-color-scheme) */
export type ThemeMode = 'light' | 'dark' | 'system';
/** standard or more contrast (the high-contrast themes), or 'system' to follow the device (prefers-contrast: more) */
export type ThemeContrast = 'standard' | 'more' | 'system';
/** how level −1 parts (rails, fields, troughs) are drawn: cut in ('inset'), or a flat tint ('flat') */
export type GrooveStyle = 'inset' | 'flat';
/** larger controls for a finger: never, on a touch screen, or always (Theme `touchSizes`) */
export type TouchSizes = 'off' | 'auto' | 'on';
/** the settings a ThemeProvider takes as its `theme`. One left out inherits from the provider outside, then takes its
    default; 'system' follows the device again inside a provider that does not. For `mode`, `contrast`, `light`,
    `reduceMotion` and `reduceTransparency`, undefined is the same as left out (under exactOptionalPropertyTypes too) */
export type Theme = {
  /** light or dark colours, or 'system' (default) to follow the device. Unset inherits from the outer theme */
  mode?: ThemeMode | undefined;
  /** standard or more contrast, or 'system' (default) to follow the device. Unset inherits from the outer theme */
  contrast?: ThemeContrast | undefined;
  /** solid surfaces instead of glass: true, false, or 'system' (default) to follow prefers-reduced-transparency. Unset
      inherits from the outer theme. The `sg-reduce-transparency` class on a ThemeProvider counts as true, for panels in
      portals and for providers inside that leave this unset too. On any other element it reaches its descendants up to
      the next ThemeProvider, which decides for itself; panels in portals take their provider's setting, so they follow
      such a class only where no ThemeProvider is above them (from html or body). The library does not detect software
      rendering: an app can set this to true to avoid slow background blur where there is no GPU acceleration, as in
      some remote desktop sessions and virtual machines */
  reduceTransparency?: boolean | 'system' | undefined;
  /** the sheen on glass that follows a mouse or pen and, on pressable glass, gathers where you press with it
      (default true). Unset inherits from the outer theme */
  light?: boolean | undefined;
  /** CSS variable overrides, by token name without `--sg-`: { 'radius-md': '10px' } sets --sg-radius-md. For a brand
      colour, accentTokens('#03c75a') gives every accent token */
  tokens?: Record<string, string>;
  /** motion personality: 'calm' | 'lively' (default) | 'playful'. Unset inherits from the MotionScope or theme outside */
  motion?: MotionName;
  /** reduce motion: true = always (e.g. a remote desktop / VDI session), false = never, 'system' (default) = follow
      prefers-reduced-motion. Unset inherits from the outer theme */
  reduceMotion?: boolean | 'system' | undefined;
  /** grooves (rails, fields, segmented and stepper troughs): 'inset' (default) cuts them in; 'flat' draws the same
      parts as a flat tint. Only level −1 changes: handles, glass and shadows stay. Unset inherits from the outer theme */
  grooves?: GrooveStyle;
  /** larger controls for a finger: 'off' (default) changes nothing; 'on' makes buttons, segmented controls, steppers,
      search fields, chips, filters, pill tabs and page buttons one step taller (sm 32 → 40, md 40 → 44, lg 48 → 52 px);
      'auto' does so where the main pointer is a finger (`pointer: coarse`), in CSS alone. Rows with `density="compact"` and the Composer
      keep their control sizes, and a checkbox, switch or calendar day is drawn as before: it is not a promise of 44 px
      everywhere. Inside an outer theme with touch sizes, 'off' goes back to 32, 40 and 48. This theme's `tokens` win over
      it. Unset inherits from the outer theme */
  touchSizes?: TouchSizes;
  /** the language, a BCP 47 tag ('ko-KR', 'en-US', 'ja-JP'): how dates, times and numbers are written, how text sorts,
      and the words components write themselves. Formats follow any locale; built-in words exist in English and Korean
      (other languages get English). Set it once for the app; a component's own `locale` prop wins, and unset inherits
      from the outer theme, then 'en-US'. The element gets it as `lang`, and so do its portals */
  locale?: string;
  /** the words components write themselves (visible text, accessible names, announcements), for a language the
      built-in English and Korean do not cover, or to reword some: any part of the table, word by word. Put over the
      outer theme's messages while the language and script stay the same, else over the built-in words of the
      theme's language; a word that is blank or of the wrong kind is left out. A built-in word left in English under
      another language is marked as English with `lang`; one shown because a function returned a blank word is not.
      Use the type Messages to check that a translation has every word. A component's own `labels` win; one whose own `locale` is in another language or script uses that
      language's built-in words. Words that are functions
      (built from a number or a name) cannot come from a server component: make such a theme in a client module */
  messages?: MessagesOverride;
  /** the Composer's row of controls (stacked) when they do not fit on one line: 'scroll' (default) keeps one line
      that scrolls sideways, its ends faded where more wait; 'wrap' wraps them onto further lines. A Composer's own
      `controlsOverflow` wins; unset inherits from the outer theme */
  composerControlsOverflow?: 'scroll' | 'wrap';
};
/* the settings every theme has once what was left out is inherited, with what applies when no provider sets them */
type Settled = Pick<ResolvedTheme, 'mode' | 'contrast' | 'reduceTransparency' | 'reduceMotion' | 'light'>;
const DEFAULTS: Settled = { mode: 'system', contrast: 'system', reduceTransparency: 'system', reduceMotion: 'system', light: true };
/** the theme in effect, as its element and its portals show it. What this theme leaves out comes from the theme outside,
    then from the defaults. `scheme`, `name`, `reducedTransparency` and `reducedMotion` are what is shown once every
    'system' setting is resolved */
export type ResolvedTheme = Theme & {
  /** light or dark, or 'system' where the device decides: this theme's `mode`, else an outer one's, else 'system'.
      `scheme` says which is shown */
  mode: ThemeMode;
  /** the contrast asked for: this theme's, else an outer one's, else 'system'. `name` says which is shown */
  contrast: ThemeContrast;
  /** the setting that applies, which may be 'system': this theme's (true with the `sg-reduce-transparency` class on its
      provider), else an outer one's, else 'system'. `reducedTransparency` says whether surfaces are solid */
  reduceTransparency: boolean | 'system';
  /** the setting that applies, which may be 'system': this theme's, else an outer one's, else 'system'.
      `reducedMotion` says whether motion is reduced */
  reduceMotion: boolean | 'system';
  /** whether glass takes the pointer light: this theme's `light`, else an outer one's, else true */
  light: boolean;
  /** the colours shown: `mode` with 'system' resolved */
  scheme: 'light' | 'dark';
  /** the theme drawn: the scheme, with '-hc' under more contrast */
  name: 'light' | 'dark' | 'light-hc' | 'dark-hc';
  /** whether surfaces are solid instead of glass: `reduceTransparency` with 'system' resolved (or the
      `sg-reduce-transparency` class on the provider) */
  reducedTransparency: boolean;
  /** whether motion is reduced: `reduceMotion` with 'system' resolved */
  reducedMotion: boolean;
  /** the groove style in effect: this theme's `grooves`, else an outer ThemeProvider's, else 'inset' */
  grooves: GrooveStyle;
  /** the setting that applies, which may be 'auto': this theme's `touchSizes`, else an outer ThemeProvider's, else 'off' */
  touchSizes: TouchSizes;
  /** the language in effect: this theme's `locale`, else an outer ThemeProvider's, else 'en-US' */
  locale: string;
  /** the words in effect: this theme's `messages` over those of outer ThemeProviders with the same language and
      script, with words that are blank or of the wrong kind left out. Pass it to describeWeekdays with the locale, so it says what a component would */
  messages?: MessagesOverride;
};

const ThemeCtx = /* @__PURE__ */ createContext<ResolvedTheme>({ ...DEFAULTS, scheme: 'light', name: 'light', reducedTransparency: false, reducedMotion: false, grooves: 'inset', touchSizes: 'off', locale: 'en-US' });
/* whether a theme around here put the ordinary control heights back inside one with touch sizes: its portals do too */
const TouchResetCtx = /* @__PURE__ */ createContext(false);
const touchAttr = (v: TouchSizes, reset: boolean) => (v === 'on' ? 'on' : reset ? `${v} reset` : v === 'off' ? undefined : v);
/** The theme in effect: the nearest ThemeProvider's, with its 'system' settings resolved. Outside any ThemeProvider,
    it returns a light, standard-contrast theme with the pointer light on, nothing reduced and the locale 'en-US'.
    @returns the resolved theme; it changes, and the component renders again, when the provider's theme or a system
    preference it follows changes */
export const useTheme = () => useContext(ThemeCtx);
/** The locale in effect: the innermost ThemeProvider above that sets a `locale`, else 'en-US'. Components with a
    `locale` option prefer their own. Not read from the browser: the server and the client must render the same text
    and formats
    @returns a BCP 47 tag, such as 'ko-KR' */
export const useLocale = (): string => useContext(ThemeCtx).locale;

/* the motion personality in effect (overlays rendered in a portal read it from here) */
const MotionCtx = /* @__PURE__ */ createContext<MotionName | undefined>(undefined);
/** The motion personality in effect: the innermost MotionScope or ThemeProvider above that sets one (a MotionScope's
    `motion`, a ThemeProvider's `theme.motion`).
    @returns 'calm', 'lively' or 'playful'; undefined when nothing above sets one (components then move as 'lively') */
export const useMotion = () => useContext(MotionCtx);

export type MotionScopeProps = {
  /** the personality inside: 'calm', 'lively' or 'playful'; unset inherits the one outside */
  motion?: MotionName;
  children?: ReactNode;
};
/** Sets the motion personality for everything inside: CSS springs via [data-sg-motion], JS springs and portals via
    context. This is the one way to give part of an app, or a single component, its own personality; components take
    no motion prop. The wrapper is display: contents but still a DOM parent, so put it around a whole group (a
    ButtonGroup, a TabBar), not around one of its children. Without `motion` it inherits, keeping the same element so
    toggling the override never remounts what is inside. */
export function MotionScope({ motion, children }: MotionScopeProps) {
  const outer = useContext(MotionCtx);
  return (
    <MotionCtx.Provider value={motion ?? outer}>
      <div data-sg-motion={motion} style={{ display: 'contents' }}>{children}</div>
    </MotionCtx.Provider>
  );
}

/* A system preference, for the 'system' settings. A browser rendering on its own reads it in the first render (no
   frame of the light theme in a dark-mode app). The server cannot know it and answers false: light, standard
   contrast, motion and transparency on. While the browser hydrates the server's HTML it uses that same answer, so the
   two match (useSyncExternalStore's server snapshot), and React renders again with the system's own right after the
   hydration commit. Only what script reads (useTheme) waits for that: the colours follow the system in CSS from the
   first paint, by attributes that say "system" (themeAttrs). */
const noMedia = { matches: false, addEventListener() {}, removeEventListener() {} };
function useMedia(q: string): boolean {
  const mq = useMemo(() => (typeof matchMedia === 'function' ? matchMedia(q) : noMedia), [q]);
  const subscribe = useCallback((on: () => void) => { mq.addEventListener('change', on); return () => mq.removeEventListener('change', on); }, [mq]);
  return useSyncExternalStore(subscribe, () => mq.matches, () => false);
}

/* A theme switch changes every colour at once: in the commit that switches it, the provider's element (and each portal
   of it, which takes the same theme) also says data-sg-theme-switching, so no transition runs in the frame that draws
   the switch (foundation.css) and the controls that ease their colours (a chip, a send button) do not trail the page by
   a transition's length. Only there: the rest of the page, another provider beside it, keeps its transitions. Taken off
   two frames later, once that frame is drawn (a callback of the next frame runs before it is drawn). Rendered, not
   written on the element, so it is in the same commit as the new theme (a layout effect between them could read
   styles and start the transitions) and needs no ref. Not on the first render, nor when hydration replaces the server's
   guess of the system's scheme (`known` turns true): CSS drew the system's from the start. When the system itself
   changes, CSS follows by itself and may start transitions; the hold comes with React's commit on the media query's
   event and ends them, in the same frame in WebKit and Firefox and one frame later in Chromium (measured, #807) */
function useSwitchHold(name: string, known: boolean): boolean {
  const [shown, setShown] = useState(name), [sure, setSure] = useState(known);
  const [held, setHeld] = useState(false);
  if (sure !== known) setSure(known);
  if (shown !== name) { setShown(name); if (sure) setHeld(true); }
  useEffect(() => {
    if (!held || typeof requestAnimationFrame !== 'function') return;
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => setHeld(false)); });
    return () => cancelAnimationFrame(id);
  }, [held, shown]);
  return held;
}

const tokenStyle = (tokens?: Record<string, string>): CSSProperties | undefined =>
  tokens ? (Object.fromEntries(Object.entries(tokens).map(([k, v]) => [`--sg-${k}`, v])) as CSSProperties) : undefined;

export type { LinkComponent, LinkComponentAttributes } from './link-component';
export type ThemeProviderProps = HTMLAttributes<HTMLDivElement> & {
  /** the settings, made with createTheme; 'system' ones follow the user's OS preferences, and one left out inherits
      from the provider outside (`messages` add to its, `tokens` are this element's own). It may be written in place:
      a new object with the same settings as the last (`tokens` and `messages` compared as given, not their contents)
      is the same theme: what the provider hands down does not change, so a memoised component under it does not render
      again for it. Left out, every setting inherits */
  theme?: Theme;
  /** draws the app's own links, so that a client-side router follows them without a full page load: every link the
      library makes from an `href` that is a path (it starts with one `/`), in Link, Button, IconButton, Card, Tag,
      ListItem, SidebarItem, MenuItem and the levels of Breadcrumbs, those in portals too. Give a router's link that
      takes an `href` (`next/link`), or a component of your own that passes the `href` on as the router's `to`. It is
      given the ref, `className`, children, events and attributes of an `<a>` (LinkComponentAttributes) and must forward
      them all, so that it renders an `<a>` with an `href` (use `forwardRef` for React 18). Write paths as the router expects,
      without any base path. Define the component outside any other: a new one at each render is a new element. Any
      other link is a native `<a>`: another site, `mailto:`, "#part", "?q=1", "./x", one with a `target` other than
      "_self" or a `download`, or one without an address while its button is disabled or loading. So are the files of
      AttachmentCard and the sources of SourceList and Citation. A component's own `component` comes first ('a' there
      keeps one link native). Left out, the outer provider's is used; 'a' (the default) goes back to native links */
  linkComponent?: LinkComponent;
  children?: ReactNode;
};

/* the theme a provider given none uses: one object, so it does not change at each render */
const NO_THEME: Theme = {};
/* two themes with the same settings (`tokens` and `messages` compared as given, not their contents) */
const sameTheme = (a: Theme, b: Theme) => {
  const ka = Object.keys(a) as (keyof Theme)[], kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && Object.is(a[k], b[k]));
};

/** Sets the theme on its own element (themes nest: a dark island inside a light page works). */
export const ThemeProvider = /* @__PURE__ */ forwardRef<HTMLDivElement, ThemeProviderProps>(function ThemeProvider({ theme: asked, linkComponent, className, style, children, ...rest }, ref) {
  /* a theme written in place (`theme={createTheme({ mode: 'system' })}`, as the README shows) is a new object at each
     render of the provider's parent: one with the same settings as the last is taken as the same theme, so what the
     provider hands down stays the same object and its readers, memoised ones included, do not render again for it */
  const given = asked ?? NO_THEME;
  const [kept, keep] = useState(given);
  const theme = kept === given || sameTheme(kept, given) ? kept : given;
  if (theme !== kept) keep(theme);
  const sysDark = useMedia('(prefers-color-scheme: dark)');
  const sysMore = useMedia('(prefers-contrast: more)');
  const sysRT = useMedia('(prefers-reduced-transparency: reduce)');
  const sysRM = useMedia('(prefers-reduced-motion: reduce)');
  const outerMotion = useContext(MotionCtx);
  /* each setting left out is the outer theme's, whose own were settled the same way; ThemeCtx's default ends the line.
     Settled before anything is resolved, so the server and the client agree */
  const outer = useContext(ThemeCtx);
  const mode = theme.mode ?? outer.mode, contrast = theme.contrast ?? outer.contrast, light = theme.light ?? outer.light;
  const reduceMotion = theme.reduceMotion ?? outer.reduceMotion;
  const grooves = theme.grooves ?? outer.grooves, composerControlsOverflow = theme.composerControlsOverflow ?? outer.composerControlsOverflow;
  /* written on the element only where the setting changes, so that an app's own --sg-size-control-* (on :root, or an
     outer theme's tokens) are left alone where nothing was asked. Inside a theme that has touch sizes, 'auto' and 'off'
     first put the ordinary heights back */
  const touchSizes = theme.touchSizes ?? outer.touchSizes, outerReset = useContext(TouchResetCtx);
  const touchChanged = touchSizes !== outer.touchSizes;
  const touchReset = touchChanged ? touchSizes !== 'on' && (outer.touchSizes !== 'off' || outerReset) : outerReset;
  const outerLink = useContext(LinkComponentCtx);
  const outerLang = useContext(LangCtx), outerDir = useContext(DirCtx);
  const dir = rest.dir === 'rtl' || rest.dir === 'ltr' ? rest.dir : rest.dir === 'auto' ? undefined : outerDir;   /* ("auto" is for the browser to say: its portals take the page's) */
  const lang = theme.locale ?? outerLang;
  const outerWords = useContext(MessagesCtx);
  const words = useMemo(() => {
    const loc = lang ?? 'en-US', scope = wordsScope(loc);
    const over = addMessages(scope === outerWords.scope ? outerWords.over : undefined, theme.messages);
    return { scope, over, table: mergeMessages(messagesFor(loc), over) };
  }, [lang, outerWords, theme.messages]);
  /* the class on the provider counts as reduced transparency, as it does in CSS (where it wins over the attribute the
     provider writes): resolved here too, so panels in portals, which leave the provider's DOM, follow it (#91) */
  const classRT = typeof className === 'string' && className.split(/[ \t\n\f\r]+/).includes('sg-reduce-transparency');   /* HTML's class tokens: split on ASCII whitespace only */
  const reduceTransparency = classRT || (theme.reduceTransparency ?? outer.reduceTransparency);
  /* resolved before the memo, which depends on the results: a system setting this theme does not follow changes nothing
     in what it hands down, so its readers do not render for it */
  const scheme = mode === 'system' ? (sysDark ? 'dark' : 'light') : mode;
  const name: ResolvedTheme['name'] = (contrast === 'system' ? sysMore : contrast === 'more') ? `${scheme}-hc` : scheme;
  const reducedTransparency = reduceTransparency === 'system' ? sysRT : reduceTransparency;
  const reducedMotion = reduceMotion === 'system' ? sysRM : reduceMotion;
  /* the personality likewise: an outer theme's or MotionScope's where this one names none */
  const motion = theme.motion ?? outerMotion;
  const resolved = useMemo<ResolvedTheme>(() => ({
    ...theme, motion, mode, contrast, reduceTransparency, reduceMotion, light, grooves, touchSizes, composerControlsOverflow, scheme, name, reducedTransparency, reducedMotion,
    locale: lang ?? 'en-US', messages: words.over,
  }), [theme, motion, mode, contrast, reduceTransparency, reduceMotion, light, grooves, touchSizes, composerControlsOverflow, scheme, name, reducedTransparency, reducedMotion, lang, words.over]);
  /* every setting is written on the element, so the nearest provider decides for CSS, JS and portals alike: the colours
     as asked (themeAttrs), the others resolved. Reduced motion that follows the system is not known on the server, nor
     while hydrating: it is written "system" then, which neither forces motion on nor off, so the CSS follows the media
     query and prefersReducedMotion() asks matchMedia (a chart's entrance in the hydration commit stays still in a reduced-motion browser). Reduced
     transparency likewise: "system" until known, so the CSS follows its media query, and an explicit "false" stops an
     outer "true" (the class stays for stylesheets that look for it) */
  const known = useClient();
  const saysRM = reduceMotion === 'system' && !known ? 'system' : String(reducedMotion);
  const saysRT = reduceTransparency === 'system' && !known ? 'system' : String(reducedTransparency);
  const switching = useSwitchHold(name, known);
  return (
    <ThemeCtx.Provider value={resolved}>
     <ProvidedCtx.Provider value={true}>
     <MotionCtx.Provider value={motion}>
     <LangCtx.Provider value={lang}>
     <DirCtx.Provider value={dir}>
     <MessagesCtx.Provider value={words}>
     <LinkComponentCtx.Provider value={linkComponent ?? outerLink}>
     <TouchResetCtx.Provider value={touchReset}>
      <div ref={ref} lang={theme.locale} {...themeAttrs(mode, contrast)} data-sg-theme-switching={switching ? '' : undefined} data-sg-motion={motion ?? 'lively'} data-sg-reduce-motion={saysRM} data-sg-reduce-transparency={saysRT} data-sg-grooves={grooves} data-sg-touch-sizes={touchChanged ? touchAttr(touchSizes, touchReset) : undefined} className={cx('sg-root', saysRT === 'true' && 'sg-reduce-transparency', className)} style={{ ...tokenStyle(theme.tokens), ...style }} {...rest}>
        {children}
      </div>
     </TouchResetCtx.Provider>
     </LinkComponentCtx.Provider>
     </MessagesCtx.Provider>
     </DirCtx.Provider>
     </LangCtx.Provider>
     </MotionCtx.Provider>
     </ProvidedCtx.Provider>
    </ThemeCtx.Provider>
  );
});

/** Renders its children into document.body, for a panel that must not be clipped or covered by the page around it.
    Inside a ThemeProvider it keeps the surrounding theme: scheme, contrast, motion personality, reduced transparency,
    reduced motion, groove style, touch sizes, language and direction (a provider's `dir`), and the nearest ThemeProvider's own `theme.tokens` (not an outer
    one's). Renders nothing on the server or during hydration; mounts right after. Its ref and other attributes go to
    the portal's own div; the theme's attributes on it (data-sg-*, lang, dir) stay the portal's. */
export type PortalProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & { children: ReactNode };
export const Portal = /* @__PURE__ */ forwardRef<HTMLDivElement, PortalProps>(function Portal({ children, className, style, ...rest }, ref) {
  /* one per opening: an overlay renders its portal while it is shown (and through its exit), so the next opening is a
     new portal; Activity hiding it keeps it, so the opening keeps its place */
  const parent = useContext(PortalOrder), shared = useContext(SharedPortalOrder);
  const [mine] = useState(() => createLayerOrder(parent));
  const order = shared ?? mine;
  /* the portal's place among the layers, and in <body>, follows its opening (core places it as its layers come) */
  const own = useCallback((el: HTMLDivElement | null) => { if (el) setLayerOrder(el, order); }, [order]);
  /* the app's ref too (the portal's div), kept the same across renders so the layer order is set once */
  const hostRef = useMemo(() => mergeRefs(ref, own), [ref, own]);
  const t = useTheme();
  const motion = useMotion();
  const provided = useContext(ProvidedCtx), touchReset = useContext(TouchResetCtx);
  const lang = useContext(LangCtx), dir = useContext(DirCtx);
  /* synchronous host so the panel exists in the same commit (enter animations measure it in a layout effect). The
     server writes no portal, so while hydrating there is none either; it follows right after (useClient) */
  const client = useClient();
  const switching = useSwitchHold(t.name, client);
  if (!client) return null;
  const host = document.body;
  return createPortal(
    provided
      ? <div {...rest} ref={hostRef} className={cx('sg-root sg-portal', t.reducedTransparency && 'sg-reduce-transparency', className)} {...themeAttrs(t.mode, t.contrast)} data-sg-theme-switching={switching ? '' : undefined} data-sg-motion={motion ?? 'lively'} data-sg-reduce-motion={String(t.reducedMotion)} data-sg-reduce-transparency={String(t.reducedTransparency)} data-sg-grooves={t.grooves} data-sg-touch-sizes={touchAttr(t.touchSizes, touchReset)} lang={lang} dir={rest.dir ?? dir} style={style ? { ...tokenStyle(t.tokens), ...style } : tokenStyle(t.tokens)}><PortalOrder.Provider value={order}><SharedPortalOrder.Provider value={null}>{children}</SharedPortalOrder.Provider></PortalOrder.Provider></div>
      /* no theme above: the page's own settings and the system's apply (a default light, motion-on value would
         override prefers-color-scheme and prefers-reduced-motion) */
      : <div {...rest} ref={hostRef} className={cx('sg-root sg-portal', className)} data-sg-motion={motion} style={style}><PortalOrder.Provider value={order}><SharedPortalOrder.Provider value={null}>{children}</SharedPortalOrder.Provider></PortalOrder.Provider></div>,
    host,
  );
});

/* ================================================================================================ Glass */
/* P (which declares `as`, each component in its own words) and the props of the element or component rendered */
type PolyProps<E extends ElementType, P> = P & Omit<ComponentPropsWithoutRef<E>, keyof P | 'as'>;

/** how dense glass is: regular, strong (panels to read from), subtle (shows the most of what is behind: not for small
    text over photos), clear (over photos) */
export type GlassVariant = 'regular' | 'strong' | 'subtle' | 'clear';
/** how high the glass sits: floating (level 3: bars, menus, panels, toasts) or an overlay over a scrim (level 4:
    sheets, dialogs). Density is set separately by GlassVariant */
export type GlassLevel = 'float' | 'overlay';
export type GlassOwnProps = {
  /** how dense the glass is: regular, strong (panels to read from), subtle (shows the most of what is behind: not for small
      text over photos), clear (over photos) */
  variant?: GlassVariant;
  /** how high it sits: 'float' (default: bars, menus, panels) or 'overlay' over a scrim (sheets, dialogs), with a deeper shadow */
  level?: GlassLevel;
  /** the sheen that follows a mouse or pen and, on pressable glass, gathers where you press with it; touch shows no
      sheen (default: theme.light) */
  light?: boolean;
  /** colour that seeps into the fill (e.g. from useImageTint) */
  tint?: string;
  /** corner radius, a step of the radius scale (default 'xl') */
  radius?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
  /** shrinks a little while pressed, with a pointer cursor; for glass that acts as a button (render it `as="button"`,
      or give it a role and keyboard handling) */
  pressable?: boolean;
};

/** Registers an element with the pointer light. `enabled` says whether the element takes the light at all
    (e.g. a control that is glass only in one variant); `own` is the element's own option, which wins over the nearest
    theme's `light` (the usual precedence: the component, then the ThemeProvider).
    @param enabled whether the element takes the light at all
    @param own the element's own setting (a component's `light` option); unset, the theme's `light` decides
    @returns a callback ref: pass it as the element's `ref` */
export function useGlassLight(enabled = true, own?: boolean) {
  const t = useTheme();
  const [el, setEl] = useState<HTMLElement | null>(null);
  const on = enabled && (own ?? t.light);
  useEffect(() => (el && on ? attachLight(el) : undefined), [el, on]);
  return setEl;
}

/* the options with the element's own attributes; GlassOwnProps is the options alone */
export type GlassProps<E extends ElementType = 'div'> = PolyProps<E, GlassOwnProps & {
  /** the element or component to render, e.g. 'section' or 'button', whose attributes or options it then takes (default: a
      div) */
  as?: E;
}>;

/** A glass surface. It clips its content and does not scroll: to scroll, make the glass a flex column and scroll an
    element inside it (`flex: 1; min-height: 0; overflow: auto`), as Sidebar, Dialog and Menu do. Glass given
    `overflow: auto` moves its edge light and highlight away with the content, and the highlight can make the scroll
    area larger. */
export const Glass = /* @__PURE__ */ forwardRef(function Glass<E extends ElementType = 'div'>(
  { as, variant = 'regular', level = 'float', light, tint, radius, pressable, className, style, ...rest }: GlassProps<E>,
  ref: React.Ref<HTMLElement>,
) {
  const Comp = (as ?? 'div') as ElementType;
  const lightRef = useGlassLight(true, light);
  const forwarded = useMergedRefs(ref, lightRef);
  return (
    <Comp
      ref={forwarded}
      className={cx(glassClass(variant, pressable, level), className)}
      data-tint={tint ? '' : undefined}
      style={{ ...(tint ? { '--sg-tint': tint } : null), ...(radius ? { '--_radius': `var(--sg-radius-${radius})` } : null), ...style } as CSSProperties}
      {...rest}
    />
  );
}) as <E extends ElementType = 'div'>(p: GlassProps<E> & { ref?: React.Ref<HTMLElement> }) => React.ReactElement | null;

/* ================================================================================================ Text, Stack, Divider */
export type TextProps<E extends ElementType = 'p'> = PolyProps<E, {
  /** the element or component to render, whose attributes or options it then takes (default: the one `variant`
      picks) */
  as?: E;
  /** the type style (default 'body'); also picks the element: display and title-1 render h1, title-2 h2, title-3 h3,
      headline h4, the rest p */
  variant?: TextStyle;
  /** the colour: 'secondary' and 'tertiary' for less important text, or a status colour; 'neutral' (the default) uses
      the surrounding colour */
  tone?: 'neutral' | 'secondary' | 'tertiary' | 'accent' | 'danger' | 'success';
  /** one line, cut off with an ellipsis when it does not fit */
  truncate?: boolean;
  /** tabular figures: digits line up in columns and do not shift as a number changes */
  tabular?: boolean;
}>;
const defaultTag: Partial<Record<TextStyle, ElementType>> = { display: 'h1', 'title-1': 'h1', 'title-2': 'h2', 'title-3': 'h3', headline: 'h4' };

export const Text = /* @__PURE__ */ forwardRef(function Text<E extends ElementType = 'p'>(
  { as, variant = 'body', tone = 'neutral', truncate, tabular, className, ...rest }: TextProps<E>, ref: React.Ref<HTMLElement>,
) {
  const Comp = (as ?? defaultTag[variant] ?? 'p') as ElementType;
  return <Comp ref={ref} className={cx('sg-text', `sg-text--${variant}`, !plainTone(tone) && `sg-text--${tone}`, truncate && 'sg-text--truncate', tabular && 'sg-text--tabular', className)} {...rest} />;
}) as <E extends ElementType = 'p'>(p: TextProps<E> & { ref?: React.Ref<HTMLElement> }) => React.ReactElement | null;


export type StackProps = HTMLAttributes<HTMLDivElement> & {
  /** lays the children out in a column (default) or a row */
  direction?: 'row' | 'column';
  /** gap in 4 px units, or any CSS length */
  gap?: number | string;
  /** where the children sit across the direction (CSS `align-items`) */
  align?: CSSProperties['alignItems'];
  /** how the children are spread along the direction (CSS `justify-content`) */
  justify?: CSSProperties['justifyContent'];
  /** lets the children wrap onto more lines */
  wrap?: boolean;
  /** padding in 4 px units, or any CSS length */
  padding?: number | string;
  /** the element to render (default 'div') */
  as?: ElementType;
};
export const Stack = /* @__PURE__ */ forwardRef<HTMLDivElement, StackProps>(function Stack({ direction = 'column', gap, align, justify, wrap, padding, as, className, style, ...rest }, ref) {
  const Comp = (as ?? 'div') as ElementType;
  return <Comp ref={ref} className={cx('sg-stack', direction === 'row' && 'sg-stack--row', className)} style={{ gap: space(gap), alignItems: align, justifyContent: justify, flexWrap: wrap ? 'wrap' : undefined, padding: space(padding), ...style }} {...rest} />;
});

export type DividerProps = HTMLAttributes<HTMLHRElement> & {
  /** a vertical line between items in a row (aria-orientation vertical): a flex or grid row stretches it to the row's
      height; it is never shorter than the font size (1em), which is its height anywhere else */
  vertical?: boolean;
};
export const Divider = /* @__PURE__ */ forwardRef<HTMLHRElement, DividerProps>(function Divider({ vertical, className, ...rest }, ref) {
  return <hr ref={ref} className={cx('sg-divider', vertical && 'sg-divider--vertical', className)} aria-orientation={vertical ? 'vertical' : undefined} {...rest} />;
});

export type VisuallyHiddenProps = HTMLAttributes<HTMLSpanElement>;
/** Text for assistive technology only. An app's className is added to its own, which hides it. */
export const VisuallyHidden = /* @__PURE__ */ forwardRef<HTMLSpanElement, VisuallyHiddenProps>(function VisuallyHidden({ className, ...rest }, ref) {
  return <span ref={ref} className={cx('sg-visually-hidden', className)} {...rest} />;
});
