// The library's categories and, for each, the categories whose stylesheets it needs besides foundation, read from
// apps/docs/src/css-needs.json, which the Getting started guide draws as its table ("CSS to load as well"): one source
// for the guide and the two that read it here. spec/css-split.spec.mjs checks it (each category drawn with only
// foundation and the ones listed for it); changed.mjs picks suites by it (a changed stylesheet also runs the suites of
// the categories that need it).
import NEEDS from '../../apps/docs/src/css-needs.json' with { type: 'json' };

export const CATS = Object.keys(NEEDS);
export const DEPS = Object.fromEntries(Object.entries(NEEDS).filter(([c]) => c !== 'foundation'));
/** the categories that need `category`'s stylesheet */
export const dependents = (category) => CATS.filter((c) => DEPS[c]?.includes(category));
