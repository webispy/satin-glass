/* Internal (not exported): the opening a Portal belongs to, for the order of layers (#104). */
import { createContext } from './context';
import type { LayerOrder } from '@satin-glass/core';

/** the opening of the portal around: a portal rendered inside another's content is an overlay opened inside it */
export const PortalOrder = /* @__PURE__ */ createContext<LayerOrder | null>(null);
/** an opening a Portal takes instead of making its own, so that two portals are one overlay's (a context menu's
    scrim and lifted item, beside its menu): the one holding none of its layers is kept just under the other. Not passed
    on to the portals inside. */
export const SharedPortalOrder = /* @__PURE__ */ createContext<LayerOrder | null>(null);
