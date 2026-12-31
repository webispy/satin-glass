// The accessibility scan spec/axe.spec.mjs (pages at rest, and one overlay of each kind) and spec/axe-open.spec.mjs
// (every popup and expander) share: axe-core over the page as it stands, but for the rules EXEMPT passes over.
import { readFileSync } from 'node:fs';

/* read on first use, inside a test: a missing axe-core fails the scan, not the collection */
let axeSource;
const axe = () => (axeSource ??= readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8'));
/* Rules passed over, each with where (`node`: a selector the node axe reports, and every node it relates to the
   finding, must match) and why; anything else axe finds, of any impact (minor and moderate too), fails the scan */
export const EXEMPT = [
  /* an open menu or listbox is portalled to the end of <body>, outside the page's landmarks, so that no clip or
     stacking context of the page cuts it; it is reached from the control that opened it (the focus moves into it,
     or aria-activedescendant points there), which is inside a landmark. Axe reports the portal, or the listbox
     inside the panel of a Select or a Combobox. These only: other content outside a landmark still fails */
  { rule: 'region', node: '.sg-portal:has(> [role="menu"], > .sg-listbox > [role="listbox"]), .sg-portal .sg-listbox [role="listbox"]', why: 'an open menu or listbox is portalled outside the landmarks' },
  /* a combobox's list scrolls without taking the focus, which stays in the field: the arrow keys move the active
     option (aria-activedescendant) and scroll it into view. A tab stop on the list would take the focus out of the
     field the keys are typed in */
  { rule: 'scrollable-region-focusable', node: '.sg-combobox__panel > [data-sg-content]', why: 'the combobox field scrolls its list with the arrow keys' },
];
/* every violation axe finds in the page, except the exempt nodes, by rule: `{ id, impact, n, ex, nodes }`. `nodes` has
   every element, not an example: `at` (axe's selector), `el` (its tag and classes), `related` (the elements axe relates
   to it, as selectors). With `rest`, the page as it stands is taken as its state at rest: each element's `rest` then says whether
   it had that rule's violation there, with no element related to it now that was not then: by the elements themselves, as
   axe may name one by another selector once the page changes.
   `known` is a list of elements to look for, `{ rule, in: 'opener' or 'panel', el, i }`: the i-th (0 when left out) that
   `el` matches in the control marked data-e2e-opener="now" (':scope' for itself) or in the panel marked
   data-e2e-panel="now"; each element's `known` is its places in that list, and `kin` its related elements, each by its
   tag and classes: whether they are the ones known too is for the caller to say */
export const scan = async (p, { rest = false, known = [] } = {}) => {
  await p.addScriptTag({ content: axe() });
  return p.evaluate(async ([exempt, rest, known]) => {
    const r = await window.axe.run(document, { resultTypes: ['violations'], rules: { 'color-contrast': { enabled: true } } });
    const is = (target, sel) => target.length === 1 && !!document.querySelector(target[0])?.matches(sel);
    const related = (n) => [...n.any, ...n.all, ...n.none].flatMap((c) => c.relatedNodes ?? []);
    const passed = (id, n) => exempt.some((x) => x.rule === id && is(n.target, x.node) && related(n).every((m) => is(m.target, x.node)));
    if (rest) window.__axeRest = {};
    const at = window.__axeRest ?? {}, found = (m) => (m.target.length === 1 ? document.querySelector(m.target[0]) : null);
    const named = (e) => (e ? `${e.tagName.toLowerCase()}${[...e.classList].map((c) => `.${c}`).join('')}${e.hasAttribute('data-sg-content') ? '[data-sg-content]' : ''}` : '?');
    const wanted = known.map((k) => { const root = document.querySelector(`[data-e2e-${k.in}="now"]`); return k.el === ':scope' ? root : root?.querySelectorAll(k.el)[k.i ?? 0]; });
    return r.violations.map((x) => ({ x, nodes: x.nodes.filter((n) => !passed(x.id, n)) })).filter((v) => v.nodes.length)
      .map(({ x, nodes }) => ({ id: x.id, impact: x.impact, n: nodes.length, ex: nodes[0].target.join(' '), nodes: nodes.map((n) => {
        const e = found(n), others = related(n).map(found);
        if (rest && e) (at[x.id] ??= new WeakMap()).set(e, new Set(others));
        const was = e && at[x.id]?.get(e);
        return { at: n.target.join(' '), rest: !!was && others.every((o) => o && was.has(o)), known: known.flatMap((k, i) => (k.rule === x.id && e && wanted[i] === e ? [i] : [])), el: named(e), kin: others.map(named), related: related(n).map((m) => m.target.join(' ')) };
      }) }));
  }, [EXEMPT.map(({ rule, node }) => ({ rule, node })), rest, known.map(({ rule, in: where, el, i }) => ({ rule, in: where, el, i }))]);
};
/* let entrance animations (fades) finish first — half-faded text would read as low contrast; endless ones
   (spinners, shimmer) are left running */
export const still = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 3000))]));
