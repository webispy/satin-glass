/* Where an agent's URLs may go. A URL is resolved once, against the document's base URL (as the browser will), and
   the exact absolute URL the policy approved is the one used. Media and posters pass web_core's sanitiser (http,
   https and data URLs), then the app's policy; `openUrl` passes the app's policy and needs a live user gesture. */
import { sanitizeMediaUrl } from '@a2ui/web_core';

export type UrlUse = 'image' | 'video' | 'audio' | 'poster' | 'open';
/** Return false to refuse a URL an agent asked for. */
export type AllowUrl = (url: URL, use: UrlUse) => boolean;

/* the document's effective origin (window.origin: opaque, 'null', in a sandboxed frame even when its URL is https; a
   srcdoc or about:blank frame's inherited one), never an opaque one, which any data: URL would match */
const pageOrigin = () => (typeof window !== 'undefined' ? window.origin : undefined);
const sameOrigin = (url: URL) => { const o = pageOrigin(); return !!o && o !== 'null' && url.origin === o; };

/** The default policy. Media (images, video, audio, posters) load as soon as they are drawn, with no press, so a URL
    an agent writes could carry what the page holds to any server (#460): by default they come only from the page's
    own origin, or from `data:` images, video and audio. Allow another origin, such as the app's CDN, with
    `allowUrl`. `openUrl`, which needs a press, also allows `https:`, `mailto:` and `tel:`. On a server, with no
    page origin, only `data:` media URLs pass. */
export const defaultAllowUrl: AllowUrl = (url, use) =>
  sameOrigin(url)
  || (use === 'open' && (url.protocol === 'https:' || url.protocol === 'mailto:' || url.protocol === 'tel:'))
  || (use !== 'open' && url.protocol === 'data:' && /^data:(image|video|audio)\//.test(url.href));

const base = () => (typeof document !== 'undefined' ? document.baseURI : typeof location !== 'undefined' ? location.href : undefined);
const resolve = (raw: string) => { try { return new URL(raw, base()); } catch { return undefined; } };

/** the absolute URL to use, or undefined when it is refused */
export function mediaUrl(raw: unknown, use: Exclude<UrlUse, 'open'>, allow: AllowUrl): string | undefined {
  const clean = sanitizeMediaUrl(raw);
  const url = clean ? resolve(clean) : undefined;
  return url && ['http:', 'https:', 'data:'].includes(url.protocol) && allow(url, use) ? url.href : undefined;
}

/* a trusted press of an A2UI button (a script's synthetic click is not one: event.isTrusted is false) lets its own
   action open one URL, and only while that action runs: web_core resolves an action's function call, its nested
   calls included, inside the click, so the trust ends with it. A time window would also let another surface's
   action, or an agent's message handled in that time, open a URL on the strength of this press. Every button's
   action runs in its own scope: a script's click made while another press's action runs (from an app's callback,
   say) gets none of that press's trust, and one click reaching two buttons (bubbling) is one press */
let pressOpens = 0;
const pressed = new WeakSet<object>();
/** @internal runs a button's action for its click: a trusted click's action may open one URL while it runs (the
    first button the click reaches only), any other click's action none */
export function inPress<T>(click: { readonly isTrusted: boolean }, run: () => T): T {
  const was = pressOpens;
  pressOpens = click.isTrusted && !pressed.has(click) ? 1 : 0;
  if (click.isTrusted) pressed.add(click);
  try { return run(); } finally { pressOpens = was; }
}

/** opens the URL in a new tab if the policy allows it, the action runs inside a trusted press of an A2UI button (one
    URL a press), and (where the browser can tell) the user's gesture is still live; whether it did */
export function openUrl(raw: unknown, allow: AllowUrl): boolean {
  if (pressOpens < 1) return false;
  pressOpens = 0;   // one press opens one URL
  const url = typeof raw === 'string' ? resolve(raw.trim()) : undefined;
  if (!url || !['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol) || !allow(url, 'open')) return false;
  /* web_core marks every action call as user-activated, a script's synthetic click included; the browser knows
     whether a real gesture is still live (where it can tell) */
  const activation = typeof navigator !== 'undefined' ? (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation : undefined;
  if (activation && !activation.isActive) return false;
  if (typeof window !== 'undefined') window.open(url.href, '_blank', 'noopener,noreferrer');
  return true;
}
