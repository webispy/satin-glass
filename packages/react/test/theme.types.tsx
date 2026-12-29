/* createTheme's types (#807), checked by `tsc` (pnpm typecheck), never run; an @ts-expect-error line must stay an error.
   Under exactOptionalPropertyTypes: theme-types.test.ts, which reads this file too. */
import { ThemeProvider, createTheme, useTheme, type Theme, type ThemeMode } from '../src';

export function TypeFixtures({ dark, given }: { dark: boolean; given: Theme }) {
  /* a setting given a value has it in the result, by its option's type */
  const mode: ThemeMode = createTheme({ mode: 'dark' }).mode;
  const light: boolean = createTheme({ light: false, messages: { cancel: 'No' } }).light;
  let kept = createTheme({ mode: 'dark' });
  kept = createTheme({ mode: 'light', contrast: 'more' });
  /* one left out, or that may be undefined, may be undefined */
  const none: boolean | undefined = createTheme().light, whole: Theme = createTheme(given);
  const maybe = createTheme({ mode: dark ? 'dark' : undefined, light: true }), on: boolean = maybe.light;
  // @ts-expect-error left out: undefined, where the default was filled in before
  const filled: boolean = createTheme({ mode: 'dark' }).light;
  // @ts-expect-error it may be undefined
  const sure: ThemeMode = maybe.mode;
  // @ts-expect-error the same from a value typed Theme
  const partial: ThemeMode = createTheme(given).mode;
  /* functions in messages take their arguments' types; tokens take any name */
  createTheme({ locale: 'ja-JP', messages: { date: { days: (n) => `${n.toFixed()}日` } }, tokens: { accent: '#0a7a5c', 'on-accent': '#fff' } });
  const outer = useTheme(), other = createTheme({ ...outer, mode: 'light' });
  // @ts-expect-error a name that is no setting
  createTheme({ mode: 'dark', contrst: 'more' });
  // @ts-expect-error a word that is none
  createTheme({ messages: { cancle: 'No' } });
  // @ts-expect-error a misspelt word beside a real one
  createTheme({ messages: { cancel: 'OK', cancle: 'No' } });
  /* settings that may not be there at all: none is sure, and none is claimed where nothing was given */
  const perhaps = createTheme(dark ? { mode: 'dark' } : undefined), nothing: Theme = createTheme(undefined);
  // @ts-expect-error
  const claimed: ThemeMode = perhaps.mode;
  // @ts-expect-error no setting is claimed for a call that gives none
  createTheme<{ mode: 'dark' }>();
  void [claimed, nothing];
  // @ts-expect-error a value the setting does not take
  createTheme({ mode: 'drk' });
  void [mode, light, none, whole, on, filled, sure, partial];
  return <><ThemeProvider theme={kept} /><ThemeProvider theme={other} /><ThemeProvider theme={{ mode: undefined, contrast: undefined, reduceTransparency: undefined, reduceMotion: undefined, light: undefined }} /></>;
}
