import type { ResolvedTheme, Theme } from './foundation';

/* what a theme says for sure: a setting given a value is not undefined in the result, as its option's type and not as
   the one value written, so a theme can be replaced by another. One that may be undefined stays so */
type Given<T extends Theme> = { [K in keyof T & keyof Theme as undefined extends T[K] ? never : K]: Exclude<Theme[K], undefined> };
/* a name that is no setting is an error, as it is for a plain object type (a type parameter would take it); what
   useTheme() returns may be spread in, with the names it adds. (`Theme &` in the parameter gives the functions in
   `messages` their arguments' types, which T alone does not). The second part does the same for a word in `messages`
   beside real ones; inside a group of words (`date`) a misspelt one beside a real one still passes */
type Known<T extends Theme> = { [K in Exclude<keyof T, keyof ResolvedTheme>]: never }
  & { messages?: { [K in Exclude<keyof NonNullable<T['messages']>, keyof NonNullable<Theme['messages']>>]: never } };

/** Builds a theme from the settings given, and only those: a ThemeProvider takes each setting left out from the provider
    outside it. When no outer provider sets one, mode, contrast, reduced transparency and reduced motion follow the
    system, the pointer light is on, and the remaining options take their own defaults.
    @param t the settings to apply
    @returns the theme, for a ThemeProvider's `theme`: a copy of what was given; a setting left out is undefined in it */
export function createTheme<T extends Theme>(t: Theme & T & Known<T>): Theme & Given<T>;
/** With settings that may not be there at all, or with none, no setting is sure in the result.
    @param t the settings to apply, if any
    @returns the theme, for a ThemeProvider's `theme` */
export function createTheme(t?: Theme): Theme;
export function createTheme(t?: Theme): Theme {
  return { ...t };
}
