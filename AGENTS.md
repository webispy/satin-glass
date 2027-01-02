# Working on Satin Glass

How changes are made here, for people and for AI coding agents alike. The library's look and behaviour are held to
a written design language and checked by tests; most of the quality comes from the order in which work is done and
checked, which this file records. Setup, commit format, adding a component, tests and releases are in
[CONTRIBUTING.md](CONTRIBUTING.md). "The owner" below is the maintainer. Pull requests from
outside are not accepted for now; issues are.

## Read first

- [`docs/design-language.md`](docs/design-language.md): the principles in priority order and every decided value
  (material, depth and layers, how a choice is shown, corners, motion, performance, accessibility). It is in Korean,
  with an English summary at the top. A change that contradicts it either changes the document in the same commit,
  with the reason, or is wrong.
- [CONTRIBUTING, Commands](CONTRIBUTING.md#commands) for the commands; [`CHANGELOG.md`](CHANGELOG.md) for what changed
  recently.

## Before building

- **Write the public contract down first** for a new component, a new option or a changed default: names (by
  [CONTRIBUTING, Naming options](CONTRIBUTING.md#naming-options); compare the sibling components), what happens when
  an option is left out, precedence (the component's own option, then the nearest `ThemeProvider`, then the package
  default), server rendering and hydration, keyboard, accessible names, the locale and the built-in words
  (`packages/react/src/words.ts`, English and Korean). Write the call an app would make with nothing set, and once it
  is built, run it. A default that suits only one language or one app is a bug.
- **Decisions get independent reviews.** For API and design trade-offs, get two reviews made without seeing each
  other (this project uses the newest Codex `sol` and `astra` models; [CLAUDE.md](CLAUDE.md) has the commands;
  a human reviewer will do), weigh them against the code and the design language, decide, and record why in the
  commit message. Do not hand the owner a multiple-choice question when the design language and the reviews can
  settle it.
- **References are for needs, not shapes.** When another product or site motivates a component, take from it what
  the user is trying to do, then design from the design language. Do not reproduce its layouts, names or data.

## While building

- **Visual work is previewed before it is applied.** Show it in the docs app (`pnpm dev`) or on a preview page,
  next to the alternatives when there are several (A/B studies side by side). Keep it in the tree only after the
  owner has looked. Write tests once a variant is chosen, not for every study.
- **Motion answers a user action.** Its direction, start and end match what the hand did; measure it frame by frame
  for short and long gestures and at the ends. No decorative effects. Follow the springs and personalities in
  [`docs/design-language.md`](docs/design-language.md) §5–7.
- **Edit CSS rule by rule.** Replacing a block deletes the rules inside it you did not mean to touch; review every
  removed line.
- **Parallel work only on disjoint files.** Several agents may edit different files in one working tree, but none
  builds or runs e2e while another is still working in it (they share `dist/` and half-edited sources). Independent
  features go on their own branches or worktrees from the start, so they can land as separate commits. Whoever
  integrates reads every line the others changed, not a sample.

## Before showing it

Check every surface the change touches:

- both languages (`?lang=en`, `?lang=ko`); all four themes (`?mode=light`, `?mode=dark`, each with `&hc=1`);
  reduced motion (`rm=1`) and reduced transparency (`rt=1`);
- each breakpoint the change can affect, just below and at its threshold, resizing both ways, and 390 px phone
  width;
- scrolling, hover, keyboard focus and open states (menus, popovers, sheets), including resizing or hiding the
  anchor while an overlay is open;
- alignment and sizes by measurement (positions, widths before and after scrolling), not by eye.

Bring the numbers and screenshots with the preview. The owner's review is for design judgement, not for finding
defects these checks would have found.

## Docs and words

- Every page reads in English and Korean. Strings sit next to the demo they explain as `t({ en, ko })` or
  `<L en ko />`. English is plain and precise, in British spelling. Korean uses the terms developers already use
  (스크롤, 툴팁, 필터 바, 드로어), not coined words, and no translationese. One term per concept across pages; the
  docs call component props "options". The terms are kept as data in [`docs/glossary.json`](docs/glossary.json):
  `node scripts/glossary.mjs` prints them for a reviewer, and its `--check` (run in CI) fails when the Korean docs
  use a variant the glossary rules out. A new term, or one the docs change, goes into the glossary in the same
  commit.
- Every exported component option has JSDoc, unless the shared descriptions in `scripts/docs-props.mjs` cover it.
  Regenerate the reference's option tables with `node scripts/docs-props.mjs`; CI runs it with `--check` and fails on a missing
  description or a stale `apps/docs/src/generated/props.json`.
- The docs site is three documents: the introduction at the root, the gallery (`gallery/`, the demos) and the
  reference (`reference/`). A component's reference entry is a copyable example (chosen in
  `apps/docs/src/reference/examples.json`), the option table from `props.json` (above; a type's entry has only this),
  for some the component in each of its states (`apps/docs/src/reference/states.tsx`), and its roles and keys, then, folded, the rest of its spec — parts with their tokens, variants, states and motion —
  which, like the roles and keys, `scripts/docs-specs.mjs` generates whenever the docs app is started or built; the spec needs no regenerating by
  hand. If a spec reads wrong, the script usually cannot place one of the rules: fix the script, not the stylesheet.
- A visible label must stay inside the control's accessible name as a word (WCAG 2.5.3): "3 페이지", not "3페이지",
  for a page button showing "3". Check copy suggestions against this before applying them.
- Prose is reviewed separately from code (this project uses Gemini through the `agy` CLI; see
  [CLAUDE.md](CLAUDE.md), or ask a human reviewer). Verify each finding against the code and these rules before
  taking it; reject it with a reason otherwise.
- The e2e suites read the Korean docs (the full run also checks the render matrix and axe in English), but a demo's
  words stay free to change. A suite finds a control by its role within the demo (`[data-demo]`), and where the demo has
  several of that role, by a `data-case` on the control as well (`hook` in `tests/e2e/fixtures.mjs`). It finds by
  position only where the order is what it checks, and reads a component's built-in words from `words()`
  (`tests/e2e/words.mjs`). Otherwise it matches exact text only where the words are what it checks (an accessible name,
  a translation, a message, a format), or for an item its component gives no hook of its own (a choice list's row, a
  column chooser group's checkbox, a chart legend's key), found by its role and name within the hooked part of the demo.
  It gives both languages with `L` (`tests/e2e/fixtures.mjs`) wherever it may run in English; changing such words means
  updating the suites that match them. An item a component renders from data, or a TabBar's `<Tab>`, takes its hook
  through `dataAttributes` (a column's checkbox in a column chooser through `chooserDataAttributes`), and a portalled
  option is found by its hook in the list its hooked trigger opens. The hooks go on the page's demos, never in the
  copyable examples (`apps/docs/src/examples/`), whose source the gallery shows.

## Tests

- While working: `pnpm test:changed` and `pnpm e2e:affected` (the suites of the exports the changed lines reach, in
  Chromium; `--dry` shows what it picked and why, and a change it cannot trace by component falls back to
  `e2e:changed` in Chromium). A suite that finds a component by role or text rather than by one of its classes names
  the component on a `// components:` line; otherwise a change to that component may not pick the suite.
- Before asking to push: `pnpm lint`, `pnpm typecheck`, `node scripts/docs-props.mjs --check`, `node scripts/components.mjs
  --check`, `node scripts/glossary.mjs --check`, `node scripts/sizes.mjs --check` (after `pnpm build`: what usual
  imports weigh; when a change is meant to move a size, run it without `--check`, commit `scripts/sizes.json` and `docs/bundle-sizes.md` and give
  the reason in the commit message), `LC_ALL=en_US.UTF-8 pnpm test` (CI runs under an English locale) and `pnpm e2e:affected` (the same
  suites a pull request's CI picks; the suites of every page wait for `main`). When the change reaches the wheels (`spec/wheel-motion.spec.mjs` in `pnpm
  e2e:affected --dry`, or a fallback to the full run), also run `E2E_ENGINES=webkit E2E_FILES=spec/wheel-motion.spec.mjs node
  tests/e2e/run.mjs` after a build: no CI runner checks the wheel's lens in WebKit until the nightly run (#299).
  WebKit and Firefox are otherwise left to CI: all three engines on every push to `main`, and WebKit on macOS each
  night `main` has changed (`.github/workflows/nightly.yml`), which opens an issue when it fails. The axe scan of
  every reference page, in both languages, runs each night `main` has changed too
  (`.github/workflows/nightly-axe.yml`; a push to `main` scans a few samples). The `changed` and
  `affected` commands compare uncommitted work on `main`, or a branch with its merge base; after committing on
  `main`, pass `--base origin/main`.
- A suite that fails runs once more, alone, and fails the run only when it fails again; a pass on the second run is
  listed in the summary and shown as a warning in CI. Such a suite, when it repeats, goes into
  [`tests/e2e/FLAKES.md`](tests/e2e/FLAKES.md) (its output and conditions are kept in `tests/e2e/failures/`) and
  is fixed at its cause.
- Before a release, the full `pnpm e2e` passes, and `pnpm perf` (frame pacing) and `pnpm soak` (the heap, nodes
  and listeners that many rounds of use leave) are each run with their result kept in the release pull request. The two
  are in no other run: a case that fails there does not hold back the release and is filed as an issue with its numbers,
  not chased in the middle of other work (#253).

## Commits and pushing

- **Code is reviewed before it is pushed, in proportion to its reach.**
  - **Two independent reviews** (as for decisions, see Before building) for a change to shared internals or to the
    public contract: `@satin-glass/core`, a hook or helper several components share (overlays, anchoring, motion,
    layout; also one kept in a component's file, such as the charts' `useMorph`), the stylesheets every component
    reads (tokens, foundation), or an export or type, a public option, default, built-in word or callback.
  - **One review** for a change confined to one component's internals, or to tests, scripts or CI.
  - Prose is still reviewed separately in either case (see Docs and words).
  - If a one-review change widens during review (a component fix that ends up changing a shared hook, for example),
    get a second, independent review.
- Commit locally once a change is verified, and for visual work once the owner has chosen. Before pushing, drop
  studies that were not chosen and fold fix-ups into the feature commit they belong to, so that every pushed commit
  builds and passes.
- Kernel-style messages with `Signed-off-by` (`git commit -s`); the commit-msg hook (`.githooks`, set up by
  `pnpm install`) and CI check the format. Credit reviewers whose findings a commit acts on with `Reviewed-by`.
- Push to `main` only with the owner's agreement: normally a cleaned batch; an urgent fix may go alone, still with
  that agreement.
