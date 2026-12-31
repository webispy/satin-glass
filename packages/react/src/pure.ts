/* The package's plain functions, and what they need: no React, no DOM. The build makes these files one module
   without 'use client' (dist/pure.js), so a server component can call createTheme, tableToCSV and the rest; every
   import of one of these files in the client build becomes an import of that module, so there is one copy
   (tsup.config.ts). Apart from type-only imports, a file listed here may import only other files listed here
   and the token package, which is plain too (scripts/build-entries.mjs). */
export * from './words';
export * from './theme';
export * from './accent-tokens';
export * from './ticks';
export * from './page-window';
export * from './iso-date';
export * from './time-string';
export * from './datetime-string';
export * from './meter-tone';
export * from './tool-call-status';
export * from './weekday-words';
export * from './table-text';
export * from './diff-lines';
