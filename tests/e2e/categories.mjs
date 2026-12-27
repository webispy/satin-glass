// The library's categories and, for each, the categories whose stylesheets it needs besides foundation: the README's
// table ("CSS to load as well"), kept here once for the two that read it. spec/css-split.spec.mjs checks the table
// (each category drawn with only foundation and the ones listed for it); changed.mjs picks suites by it (a changed
// stylesheet also runs the suites of the categories that need it). Keep it in step with the README's table.
export const CATS = ['foundation', 'controls', 'layout', 'navigation', 'selection', 'overlays', 'feedback', 'data'];
export const DEPS = { controls: [], layout: ['controls', 'overlays'], navigation: ['controls', 'overlays'], selection: ['controls', 'overlays', 'layout', 'navigation'], overlays: ['controls'], feedback: ['controls'], data: ['controls', 'selection', 'overlays', 'layout'] };
/** the categories that need `category`'s stylesheet */
export const dependents = (category) => CATS.filter((c) => DEPS[c]?.includes(category));
