// The library's stylesheets and categories, read from packages/core/css-needs.json, which the package ships as
// css/needs.json and the Getting started guide draws as its table ("CSS to load as well"): one source for the guide,
// the package and the checks. Each sheet names the sheets it needs besides foundation; the data category is made of
// five sheets (charts, graphs, table, code, conversation: those whose `in` is data), which css/data.css combines,
// so its needs are all of theirs combined. spec/css-split.spec.mjs checks each sheet (drawn with only foundation and
// the ones listed for it) and css/data.css; changed.mjs picks suites by category (a
// changed stylesheet also runs the suites of the categories that need it).
import NEEDS from '../../packages/core/css-needs.json' with { type: 'json' };

/** every stylesheet, in the order styles.css has them, foundation first */
export const SHEETS = Object.keys(NEEDS);
/** each sheet but foundation: the sheets it needs besides foundation */
export const SHEET_DEPS = Object.fromEntries(SHEETS.slice(1).map((s) => [s, NEEDS[s].needs]));
/** the category a sheet belongs to: its own name, or `data` for the five data is made of */
export const categoryOf = (sheet) => NEEDS[sheet]?.in ?? (NEEDS[sheet] ? sheet : undefined);
/** the sheets a category's stylesheet (css/<category>.css) is made of */
export const sheetsOf = (category) => SHEETS.filter((s) => categoryOf(s) === category);
/** the categories (a JS entry and a stylesheet each), foundation first */
export const CATS = [...new Set(SHEETS.map(categoryOf))];
/** each category but foundation: the categories whose stylesheets it needs besides foundation */
export const DEPS = Object.fromEntries(CATS.slice(1).map((c) => [c, [...new Set(sheetsOf(c).flatMap((s) => NEEDS[s].needs).map(categoryOf))].filter((x) => x !== c)]));
/** the categories that need `category`'s stylesheet */
export const dependents = (category) => CATS.filter((c) => DEPS[c]?.includes(category));
/** the sheet that styles a component of the data category, from the components each of its sheets lists */
export const sheetOfComponent = (name) => SHEETS.find((s) => NEEDS[s].components?.includes(name));
