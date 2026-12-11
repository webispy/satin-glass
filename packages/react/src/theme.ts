import type { Theme } from './foundation';

/** Builds a complete Theme from the settings given: required settings left out follow the system ('system' for mode,
    contrast, reduced transparency and reduced motion), with the pointer light on. Optional settings left unset
    (`motion`, `grooves`, `locale`…) stay unset, so a ThemeProvider inherits them from an outer one.
    @param t the settings to apply; any left out take the defaults above
    @returns the theme, for a ThemeProvider's `theme` */
export function createTheme(t: Partial<Theme> = {}): Theme {
  return { mode: 'system', contrast: 'system', reduceTransparency: 'system', reduceMotion: 'system', light: true, ...t };
}
