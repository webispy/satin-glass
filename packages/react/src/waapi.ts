/* Web Animations, called only where the page supports them. jsdom, where an app's unit tests render the components,
   has neither element.animate nor element.getAnimations (#818): there, an animation finishes as soon as it starts, and
   an element has no animations running. Not exported from the package; @satin-glass/core keeps the same
   helpers (packages/core/src/waapi.ts). */

export function play(el: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes, options?: number | KeyframeAnimationOptions): Animation {
  if (typeof el.animate === 'function') return el.animate(keyframes, options);
  return ended(typeof options === 'object' ? options.id : undefined);
}

export const animationsOf = (el: Element): Animation[] => (typeof el.getAnimations === 'function' ? el.getAnimations() : []);

/* an animation that has already finished: `finished` and `ready` resolve, and every method does nothing */
function ended(id = ''): Animation {
  const none = () => {};
  const a = {
    id, playState: 'finished', pending: false, replaceState: 'active', effect: null, timeline: null, startTime: null,
    currentTime: null, playbackRate: 1, onfinish: null, oncancel: null, onremove: null,
    cancel: none, finish: none, play: none, pause: none, reverse: none, persist: none, commitStyles: none,
    updatePlaybackRate: none, addEventListener: none, removeEventListener: none, dispatchEvent: () => false,
  } as unknown as { -readonly [K in keyof Animation]: Animation[K] };
  a.finished = a.ready = Promise.resolve(a as Animation);
  return a as Animation;
}
