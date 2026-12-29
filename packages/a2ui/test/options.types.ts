/* The types of the options (#812), checked by `tsc` (pnpm typecheck), never run: the protocol versions may be a list
   written `as const`, and each component's options have a name. */
import type { ComponentProps } from 'react';
import { A2uiProvider, A2uiSurface, A2uiSurfaces, satinCatalogs, useA2ui, type A2uiProviderProps, type A2uiSurfaceProps, type A2uiSurfacesProps } from '../src';

const versions = ['1.0'] as const;
export const typed = [() => useA2ui({ versions }), () => satinCatalogs({ versions })];
export type Named = [
  A2uiProviderProps extends ComponentProps<typeof A2uiProvider> ? true : never,
  A2uiSurfaceProps extends ComponentProps<typeof A2uiSurface> ? true : never,
  A2uiSurfacesProps extends ComponentProps<typeof A2uiSurfaces> ? true : never,
];
export const named: Named = [true, true, true];
