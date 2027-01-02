# Contributing

**Issues are welcome; pull requests are not accepted for now.** The library is in alpha and its design and API
still change quickly, so the maintainer makes all code changes. Pull requests from outside will be closed without
review. Open an [issue](https://github.com/webispy/satin-glass/issues) for a bug, an idea or a question, in English or
Korean, and describe the fix there if you have one. Report a security problem [privately](SECURITY.md), not in an
issue. The [code of conduct](CODE_OF_CONDUCT.md) applies to issues too. The licence does not cover the name "Satin Glass"
([LICENSE](LICENSE), section 6).

The rest of this file is for whoever works on the code. How work is planned, checked and shown before it lands is in
[AGENTS.md](AGENTS.md); this file covers setup, commits, adding a component, tests and releases.

## Setup

Node 24 (`.nvmrc`) and pnpm (the version in `package.json`). Run `pnpm install`, which also points git at
`.githooks` (its `commit-msg` hook checks messages against the rules below), then `pnpm build` once: the docs app
and the tests use the packages' build output. The e2e suites need Playwright's browsers once:
`pnpm exec playwright install chromium webkit firefox`.

## Commands

```bash
pnpm build           # tokens, core, react, a2ui
pnpm dev             # the docs app, at http://localhost:5173
pnpm test            # unit tests (Vitest)
pnpm test:changed    # only the unit and script tests of what changed
pnpm lint            # the rules of hooks in the sources of every package and the docs app; needs no build
pnpm e2e:affected    # only the e2e suites of what changed, in Chromium, as a pull request's CI picks them
pnpm e2e:changed     # the e2e suites of the changed categories, in three engines
pnpm e2e:changed:quick   # the same in Chromium only, without the setting variants
pnpm e2e             # build, then every e2e suite; before a release
pnpm perf            # build, then frame pacing with the CPU slowed 4×; before a release
pnpm soak            # build, then many rounds of use, and what they leave in memory (about 6 min); before a release
```

`--dry` on the `changed` and `affected` commands lists what would run, and `--base <ref>` compares with something other
than the default: the merge base with `main` on a branch, the uncommitted changes on `main`. See
[Tests while working](#tests-while-working) for how they choose.
[`scripts/README.md`](scripts/README.md) says what each script behind these commands and CI's checks reads,
writes and fails on.

To try a local build in another project, pack it with `pnpm pack` in the package's folder rather than `npm pack`, which
leaves the `workspace:` ranges unresolved in `package.json`. For the latest published build of `main`, install the
`nightly` dist-tag.

The docs app takes its display settings from the URL (`?mode=dark&hc=1&rt=1&rm=1&motion=calm`), then from the choices
saved in the browser, and the gallery's `#/lab` page collects edge cases. The docs app and the tests run on React 19; CI also runs React's unit tests on 18.

## Commits

Commit messages follow the Linux kernel style
([submitting-patches](https://www.kernel.org/doc/html/latest/process/submitting-patches.html#describe-your-changes)),
in English.

```
react/wheel: stop the drum bending at the list ends

A hard fling on a trackpad overscrolls the year wheel past its last
row, and the elastic bounce stretches the whole drum with it.

Turn overscroll off on the scroller and clamp the centre row used to
lay out the drum, so a bounce Safari still reports (scrollTop past the
end) cannot bend the end rows.

Signed-off-by: Your Name <you@example.com>
```

- **Subject**: `<area>: <summary>`, at most 72 characters (aim for 50–60), imperative mood ("add", "fix",
  "stop"), no capital after the colon, no full stop.
- **Area**: the part of the tree the change is about, from the table below. Use the narrowest one that applies;
  `<area>/<component>` when a change is about one component. A change spread evenly over the whole tree is
  `treewide`.
- **Body**: wrapped at 72 columns, after one blank line. Say why first: what was wrong or missing, as the user or
  the next maintainer would see it. Then say what the change does about it, at the level of decisions, not a list
  of edited files. Mention what was verified and how when it is not obvious (engines, e2e suites, measurements).
- **Trailers**: `Signed-off-by:` (`git commit -s`) on every commit, certifying the
  [Developer Certificate of Origin](https://developercertificate.org/); `Co-Authored-By:` for co-authors;
  `Reviewed-by:` for each reviewer whose findings the change acts on, people or AI agents (name the model and its
  version, for example: `Reviewed-by: Codex gpt-6.2-sol <noreply@openai.com>`,
  `Reviewed-by: Gemini gemini-4-neon-high <noreply@google.com>`);
  `Fixes: <12-char SHA> ("subject")` when fixing an earlier commit; `Link:` for an issue or discussion.
- **One logical change per commit**, and every commit builds and passes its tests, so `git bisect` works. No
  "WIP" or "fix typo in previous commit" commits on the main branch: fold them in before merging.
- Call out breaking API or CSS changes in the body, in a paragraph starting with `Breaking:`, so they are easy to find
  when writing the changelog.
- `scripts/check-commits.mjs` checks the mechanical part: the subject's shape and length, the blank line, body
  lines within 72 columns (indented lines and URLs excepted), a `Signed-off-by` from the author, and `Name
  <address>` on every person trailer. The `commit-msg` hook runs it on each commit; CI runs it on every commit a
  push or pull request brings and also refuses `fixup!`, `squash!`, `amend!` and `wip` subjects. Choosing the area
  and saying why is up to you.

| Area | Scope |
|---|---|
| `tokens` | `packages/tokens`: palette, themes, tokens, contrast checks |
| `core` | `packages/core`: springs, the pointer sheen (`light`), the stretch-and-stick selection (`bridge`), gestures, overlays, and the CSS sources |
| `react` | `packages/react`; `react/<component>` for one component (`react/wheel`, `react/tabbar`) |
| `docs` | `apps/docs`, `docs/` and the root documents (README, CONTRIBUTING, AGENTS) |
| `e2e` | `tests/e2e` |
| `github` | `.github`: issue and pull request templates, workflows |
| `build` | package layout, bundling, workspace and tooling (`scripts/`, `.githooks/`) |
| `release` | version bumps and the changelog entry that goes with them (`release: 0.4.0`) |
| `treewide` | mechanical changes across everything (renames) |

## Adding a component

1. Write its public contract first ([AGENTS.md, Before building](AGENTS.md#before-building)), with the names in
   [Naming options](#naming-options), and get it reviewed.
2. Build it in `packages/react/src`, in a file of its own, and put its styles in the category stylesheet under
   `packages/core/styles`. Only a component and its parts or close variants share a file (Card with CardBody, TextField
   with SearchField), and a helper that more than one file needs goes in a shared module. When a component function
   passes about 400 lines, move a self-contained feature (column sizing, virtual rows, selection) into a hook in a
   file beside the component's.
   Export it from `packages/react/src/index.ts` and from its category entry in `packages/react/src/entries/` (the
   entry is how `e2e:changed` and `scripts/docs-props.mjs` find it).
3. Put the words it writes itself (labels, accessible names, announcements) in `packages/react/src/words.ts`, in
   English and Korean; the component reads them with `useMessages` (`messages.ts`). Give every option JSDoc.
4. Show it in the docs: a section on its category page of the gallery in both languages, with its name in the
   section's `refs` (the section then links to its reference entry, and the entry back to the section), and a usage
   example in `apps/docs/src/examples/`, named for the component in `apps/docs/src/reference/examples.json` (`null` for
   one without). Run `node scripts/docs-props.mjs`; the rest of its reference entry is generated.
   The category table in the Getting started guide is drawn from what that script writes, so it needs no edit.
5. Add unit tests for its behaviour. Once the design is chosen, add e2e for interaction and motion (see below).
   The suites that walk every page (`corners`, `target-size`, `blur-budget`, `focus`, `edge` with 320 px reflow, `axe`,
   `matrix`, `sweep`, `css-split`, `i18n`) pick it up by themselves.

A pull request does not edit `CHANGELOG.md`: every open pull request would change the same lines and conflict with
the others. Its commit messages and description are the record; the changelog is written from them for the release.

## Dependencies

`tokens`, `core` and `react` have no third-party runtime dependencies; React itself is a peer dependency. Only `a2ui` has
other peer dependencies: A2UI's own packages and zod. Placement, focus, scroll locking, dates, chart scales,
gestures and springs are therefore written here. An app gets one set of behaviour and motion that fits together, and
installing `react` adds no third-party code to reconcile or audit beyond React itself.

The price is that the bugs of each part are ours too, above all the ones only one browser has, and there is one
maintainer. So:

- Use what the browser has before writing it by hand, once every supported version has it.
- Write a part here when its behaviour or motion belongs to the design language, or when what is needed is small.
- Leave to the app what is large and has good libraries of its own: rendering Markdown and highlighting syntax, for example.
- Propose a runtime dependency when a part goes on producing defects that a maintained library has already solved. Weigh
  its size, its own dependencies, its licence, server rendering and whether it can follow the design language's
  motion. It is a decision about the public contract, with two reviews ([AGENTS.md, Before building](AGENTS.md#before-building)).

DataTable, LogView and MessageList each have their own virtual scrolling, and the three implementations are not to be
merged just to share code. A virtualised table has rows of one height, with details of any height open among them. A log
places a line by its number, so that the app can drop lines from the start without moving the rest. A list of messages
measures heights it cannot know in advance, and keeps the view where it is when the app adds earlier messages above. A
defect found in one is checked for in the other two.

## Naming options

A developer who knows one component guesses the next, so a new option takes the name its sibling components use. The
names are below. Where a component differs and no reason is given here, it is an exception, not a pattern to copy.
Changing a public name is a breaking change, and the owner decides on it.

**State.** State that a component can hold itself has three options: the state, a `default…` option for where it
starts, and a callback. While the first is left out (`undefined`), the component holds the state. State that the app
must hold has the first and the callback.

| The state | Options | For example |
|---|---|---|
| The value of a control: what is picked, typed or set, tabs included | `value`, `defaultValue`, `onChange(value)` | Select, Slider, DatePicker, Tabs |
| On or off, for a form control | `checked`, `defaultChecked`, `onChange(checked)` | Switch, Checkbox |
| Which of the items shown are selected, where showing them is the main purpose | `selected`, `defaultSelected`, `onSelectedChange(selected)` | DataTable, SpanChart |
| Whether a part that the component opens and closes itself is open | `open`, `defaultOpen`, `onOpenChange(open)` | ToolCall, HoverCard |
| Which of several parts are open | `expanded` (keys), `defaultExpanded`, `onExpandedChange(keys)` | TreeView, DataTable |
| Whether a layer that the app opens is open | `open`, `onClose(reason)` | Dialog, Sheet, Menu |
| Any other state, named for what it is (`x`) | `x`, `defaultX`, `onXChange(x)` | `sort`, `wrap`, `follow`, `index` |

- Where a component supports multiple selection, `selected` is always a list of keys, even in a mode that allows only
  one (TreeView). Otherwise it is a single key or `null`.
- A single item takes a boolean (`selected` on ListItem, `checked` on MenuItem) and reports the press; the app or the
  list around it holds the state.
- Further states of the same kind are named for their parts: in DataTable, `expanded` opens a row's details,
  `openRows` opens its child rows and `collapsedGroups` closes groups.
- The app must hold a state that is of no use to it otherwise (Pagination's `page`: the app fetches that page;
  ColumnChooser's `hidden`: the table reads it), and whether a layer that it opens is open.
- A starting point that the app has no need to follow may be a `default…` option alone (`defaultMonth`), and something
  only the component can know may be a callback alone (`onNarrowChange`).
- TextField, SearchField and Composer wrap a native text field: their `onChange` is the element's own and receives the
  event.

**Callbacks.** An option named `on…` is always a function. One that reports a change of state is `onXChange` (or
`onChange`, for `value` and `checked`) and receives the new value first; anything else an app may need (the item, a
reason) follows. Any other is named for what the user did or asks for (`onSend`, `onRetry`, `onDismiss`), and its
description says when it runs and what the component has done itself by then. A native handler that is passed on keeps
its own arguments.

**Booleans.** A boolean says what is so when it is `true` (`disabled`, `loading`, `dismissible`), never what is not
(`hideLabel`, `noBorder`). One that shows or hides a part is named for the part (`legend`, `lineNumbers`), or `show…`
where the bare name could be taken for the part's content (`showValue`). Its description gives the default.

**Collections.** `options` are for a control whose purpose is to choose among them (Select, SegmentedControl). `items`
are the entries of a list, a tree or a set of tabs, even where one of them can be selected (TreeView, Tabs). `data` is
the rows of a general chart; a chart or table whose parts have names of their own uses those (`rows`, `nodes`,
`lifelines`). `children` are parts that an app writes out one by one (TabBar, Menu).

**Words.** Text that belongs to the app has an option of its own (`label`, `title`, `placeholder`, `helperText`,
`requiredMessage`), even where the library has a fallback for it. The words of the component's own buttons, states and
announcements are replaced through `labels={{ … }}`, one object for each component, and for a whole app through the
theme's `messages`.

**Elements.** `as` is the element or component a container renders (`section`, `li`). `component` is what a link or a
button renders in place of its native element, usually the app's router link. Like every option, it overrides what a
provider sets.

## Tests while working

`pnpm test:changed` and `pnpm e2e:affected` run only what covers the change: uncommitted work on `main`, or a branch
against its merge base (or against `--base <ref>`).
`pnpm e2e:changed` is the broader run, by category and in all three engines.
A new e2e suite needs two things to run at all: an entry in the phase lists of `tests/e2e/run.mjs`, and a
`// covers: <categories>` line near its top (category names, `*` for any, `css` for any stylesheet) so that
`e2e:changed` picks it. Its time goes into `tests/e2e/times.json`, which CI's jobs are dealt by
(`node scripts/e2e-times.mjs --write tests/e2e/last-run.log` after a run of it).

`e2e:changed` maps each changed file to categories: a component by its category entry and imports, a stylesheet by its
name, a docs page by the category it shows or the components it imports, and the docs stylesheet by the pages that use
the classes on its changed lines. It runs the suites that cover those categories. A change to something every category
relies on (tokens, core, foundation), or a file it cannot map, runs everything. The render matrix, edge cases, axe and
reduced motion run once, in Chromium. `packages/core/css-needs.json` says which stylesheets each stylesheet needs
besides foundation, and which five make up `data.css`: the package ships it as `css/needs.json`, the guide
shows it, and the selection reads it. The `css-split` suite checks it on every gallery page: a stylesheet's own
elements have the same computed styles with only those files as with the single file, and so does the whole page with
the files loaded in reverse.

A run writes each suite's full output to `tests/e2e/last-run.log` and names the failed suites last. It serves the docs
build on port 4173, or on the next free one up to 4189 when another run or a preview holds it (`E2E_PORT` sets it, also
for a suite run by hand), and says when another e2e run shares the machine.

`test:changed` compares with the commit where the branch left `main` (or `--base`), as Vitest's `--changed` does. It
lets Vitest pick within a package whose `src/` or `test/` changed, runs the whole suite of one whose configuration or
stylesheets changed, and the whole suite of every package after a changed one (tokens, core, react, a2ui). A package's
tests import the build of the packages before it, not their sources, so each package before the last one tested is
built first unless the command can vouch for its build: it saw that build finish, and nothing is newer than that in
`dist`, in the package's own files, in those of the packages before it or in the root configuration. A build made by
`pnpm build`, or left by a build that failed, is therefore made again. `--no-build` leaves every `dist` alone and
names those builds instead (for when a docs server or an e2e run is reading this tree's `dist`). A test that reads a
changed or deleted file from disk instead of importing it runs as well, found by the relative paths its source quotes
(react's exports audit for `src/`, core's stylesheet rules for `apps/docs/src/docs.css`). A change to the root
configuration (the lockfile, `tsconfig.base.json`) runs every package's tests and the scripts' own
(`scripts/*.test.mjs`). One to `scripts/`, `tests/e2e/`, the workflows, the commit hook or a file those tests read
(`CHANGELOG.md`, `docs/glossary.json`, the built-in words) runs the scripts' tests alone;
`packages/react/src/entries/` runs React's tests that read it as well (`packages/core/css-needs.json`, in core, runs
every package's tests); a workflow or `scripts/workflow-scripts.mjs` also runs the check that the workflows' steps
parse. `--dry` lists what would run, and why.

The suites are moving to Playwright Test one at a time (#60). A suite that has moved lives in `tests/e2e/spec/` as
`<name>.spec.mjs`, and `run.mjs` and suite selection name it by its path under `tests/e2e/`
(`E2E_FILES=spec/edge.spec.mjs`). Each of its tests opens a page of its own (steps that build on one another share
one), so you can run a single case against a served docs build. Build it with `pnpm --filter docs build` (after `pnpm
build`, and again whenever the docs or a package changes), start `pnpm --filter docs preview` (port 4173; set
`E2E_PORT` when you serve it on another), then run `BROWSER=webkit pnpm exec playwright test --config
tests/e2e/playwright.config.mjs -g 'dialog' --trace on`. `-g` picks the tests whose titles match, `BROWSER` the engine
(Chromium when unset), and `--trace on` records a trace of each, which `pnpm exec playwright show-trace` opens from
`tests/e2e/test-results/`. The output reads as it did before the move: a line for each check, then the page-error
check and `ALL PASSED` or `N FAILED`.

`tests/e2e/spec/visual.spec.mjs` compares the docs header, the display settings and the overlays with baselines kept in
`tests/e2e/spec/__screenshots__/linux-chromium/`. Text and glass draw a little differently on each system, so there is
one set, made in the Linux image CI runs in, and the spec compares only when `E2E_VISUAL=1` marks that environment (as
in CI's e2e job); elsewhere it prints one `SKIP` and passes. A run never writes a baseline: a missing baseline or a
mismatch fails, and the expected, actual and diff pictures are kept in `tests/e2e/failures/`, which CI uploads.
When a change is meant to alter what these surfaces look like, run `scripts/visual-baselines.sh` (it needs Docker and
works on Apple Silicon, slowly): it takes the worktree into that image, builds and serves the docs, and writes the
baselines that are missing or no longer match, into the worktree only once the whole run has passed. Check each
updated baseline before committing it with your change. `scripts/visual-baselines.sh --compare` checks the baselines
as CI does.

`pnpm e2e:affected` narrows `e2e:changed` from categories to components: it traces each changed line of
`packages/react/src` to the declarations on it and the exports that reach them (an unexported helper leads to every
export using it), adds the exports that render or call those or read a context they provide, and runs their suites
in Chromium, every-page ones among them when the manifest links them to an export (they hold checks of it). A docs
page or example picks the suites that open the pages showing it, and the check of both languages; a changed suite
runs itself, a changed helper every suite that imports it; an A2UI fixture, the gallery. The relations come from
`scripts/components.mjs`, which builds the component manifest from the sources (the exports, what each uses, its
classes, stylesheets, docs pages and suites, and the pages each suite opens); `node scripts/components.mjs` writes it
to `scripts/components.json` for people to read, and CI checks that file is current. A suite counts for a component
when it looks for one of the component's classes on a page that shows the component, or names the component on a
`// components:` line; give a suite that line when it finds a component by role or text alone. An export no suite is
known to look at takes the suites of its category. A file it cannot trace by component (a stylesheet, tokens, core,
the docs frame) takes `e2e:changed`'s pick for it, joined with the rest; the selection itself, the runner, CI, or a
suite gone runs everything. `scripts/selection.test.mjs` checks these picks in CI. The other every-page suites wait
for `main` unless `--broad` is given.

The suites that walk every page (those that import `PAGES` from `tests/e2e/pages.mjs`) walk only the pages a change
reaches when everything picked was traced to pages: the routes that show a changed docs page or example (and every
route of a page file that imports it), the pages that draw a changed A2UI fixture, and the pages each export reached
is shown on (the manifest's `pages`). They walk every page when an export is on every page
(the docs frame) or on none, when a file falls back to categories or to everything, with `--broad`, and when such a
suite was picked for itself (it changed, or a helper it imports did). The runner takes the pages as
`E2E_PAGES=charts,lab` (unset or empty: every page), and you can set it by hand too; a page the router does not have
ends the run. Narrowed, the sweep and the stylesheet split run in no more shares than there are pages, `focus` walks
the pages of its own list that are asked for (all of them when none is), and the checks that count over the whole
walk (corners compared) are left out, since one page may have none, and so are the introduction and the
reference's pages, which those suites open only on a full walk; the corner fixtures and open panels, and
each page mounting, stand for them.

Every suite of the checks and motion phases that fails runs once more, alone, once both phases have ended
(a timing suite runs again straight away, as before; `E2E_RETRY=0` turns both off), and fails the run only when
it fails again: a check thrown by a loaded machine passes alone, while a regression fails both times. A pass on the second run is listed at the end of the summary, its first run kept in `tests/e2e/failures/`,
and CI shows it as a warning on the run and in the job's summary (`tests/e2e/flaky.json`, read by
`tests/e2e/flaky-report.mjs`); one that keeps coming back belongs in `tests/e2e/FLAKES.md`.

CI runs the e2e suites without the timing phase. On a pull request it runs, in Chromium, only the suites
`e2e:affected` picks for the pull request's changes (`scripts/ci-plan.mjs`): those of the components its changed lines
reach, and for a docs page or example the suites that open the pages showing it and the check of both languages (the
suites find things by their Korean words, so a changed sentence can break one). What it cannot trace (a stylesheet,
core, the docs frame, the build or CI itself) falls back to `e2e:changed`'s categories, or to every suite. Three
changes are traced although they are not components: the reference's option tables (`generated/props.json`) pick the
suites that open the reference, `@satin-glass/a2ui` the pages that draw it, and `run.mjs` changed only to register
new suites those suites. A pull request that changes nothing the suites look at (Markdown, the CHANGELOG, the
workflows that run no suite) runs no e2e jobs; the others run in one to eight jobs by the suites' estimated time. The suites of every page (render matrix, axe, edge cases, the sweep) wait
for `main` unless the pull request's changes pick them; when what it changes reaches only some pages (a docs page,
an export not in the docs frame), they walk only those (`E2E_PAGES`, set from the plan's `pages`), and the estimate
that sizes the jobs counts the pages. On `main` it runs the full run, split by engine into jobs that run side by side: Chromium
with the setting variants and English in six, WebKit and Firefox in five each (they draw slower on a shared runner:
WebKit runs one suite at a time, Firefox two suites of checks at a time and its motion suites one). WebKit's jobs leave out the wheel lens's frame-by-frame suite (`wheel-motion`): on the
runner WebKit stops drawing for 60–200 ms as each turn starts, so it runs in WebKit on macOS only (#113). On the
runner, WebKit still misses a timing check now and then. A check whose verdict depends on how soon or how often the
machine draws says so (`check(…, { timing: true })`, `tests/e2e/fixtures.mjs`), and when nothing else failed in a
suite of the motion phase, its failed timing checks are reported as warnings on the run and in the job's summary
without turning the job or the commit red (`tests/e2e/webkit-report.mjs`). A WebKit warning on `main` is a lead to
check on macOS, not a broken build. Any other WebKit failure turns the job red: a check of what a component did (even
in a motion suite), a suite that crashed or stopped part way, a page or console error, or a setup or build step. WebKit's
timing checks count in the nightly run instead (`.github/workflows/nightly.yml`): each night `main` has changed since
the last night that passed, it runs WebKit's part of the full run on a macOS runner, `wheel-motion` included, and any
failed check fails the job. So an engine-only failure shows after the merge: on the push to `main`, or in the next night's
run. A push to `main` scans the reference's index and a few of its entries and guides with axe;
`.github/workflows/nightly-axe.yml` scans every reference page each night `main` has changed, in Korean and in English
(`E2E_REFERENCE=all`), and reports a failure the same way. A failure there does not hold back a release or a nightly
package.

A scheduled night that does not pass opens an issue, or comments on the one still open, with the commits since the last
night that passed (`scripts/nightly-report.mjs`). A night with a failed check and a night that did not finish (no
runner came, or a job ran out of its time) have an issue each: the first is about the commits, the second about the
workflow or its runners. The target is that `main` is green and the last night passed. A red `main`, or a night with a
failed check, is fixed or reverted before the next change lands, or its flake recorded in `tests/e2e/FLAKES.md`. The
third scheduled night in a row without a pass, whatever ended it, stops the line, and the issue's title says so: until a
scheduled night passes, only changes meant to make it pass land on `main`. A run of the workflow by hand checks a fix, but
only a scheduled night resets the count. A night passed when each of its jobs ran the suites to a pass; a green run with a
job missing is not one, and neither is a night with nothing to run, which the count passes over. Close the issue once one
has passed.

The report is a workflow of its own (`.github/workflows/nightly-report.yml`), which GitHub starts when a nightly run has
completed, however it ended. It therefore also reports a night that was cancelled, or that ended green with a job missing
or cancelled, and posts no more than once for each attempt of a run. It finds its open issue by a label
(`nightly-webkit: failed`, `nightly-webkit: unfinished`, and the same for `nightly-axe`), which it makes itself:
keep the label on the issue, whatever its title. It is still best-effort: nothing reports a night GitHub never started,
or a report that itself failed (a red run of Nightly report; running it again posts what is missing).

## Releases

The four packages are versioned together. A release is one commit, `release: X.Y.Z`: the version in every
`packages/*/package.json`, the new section of `CHANGELOG.md` (headed `## X.Y.Z — YYYY-MM-DD`, the day of the release
commit in UTC), and fresh sizes from
`pnpm build && node scripts/sizes.mjs` (`scripts/sizes.json`, `docs/bundle-sizes.md`). The changelog section is written then, from the commits and merged pull requests since the last tag
(`git log <last-tag>..main`, `gh pr list --state merged`), as release notes: `Breaking changes` first, each with
its package or packages in front (`[react]`), what to do instead and, where an API changed shape, the code before and
after; then `Added`, `Changed` and `Fixed` — one line per entry, with its issue or pull request number, in what an app
sees, not how it was built; the docs site's changes briefly; tests, CI and tooling in a line or two.
Before the release commit is pushed, `pnpm typecheck`, `pnpm test`, `node scripts/docs-props.mjs --check` and the
full `pnpm e2e` pass: every suite in all three engines, plus the Chromium runs (each theme, motion personality and
reduced setting; the render matrix and the axe scan with the docs in English). `pnpm perf` (frame pacing with the CPU
slowed 4×) and `pnpm soak` (what many rounds of use leave in memory) are run then too, on the reference machine (an M1
MacBook Air), and their results go in the release pull request. Neither holds back the release: a case that fails there
is filed as an issue with its numbers (#253).
A suite that passed only on its second run in the full run gets a row in `tests/e2e/FLAKES.md` in the release commit.
The release's rows in [`docs/release-figures.md`](docs/release-figures.md) (suites, failures under watch, perf, soak
and sizes) go in the same commit, so that a trend across releases can be seen.
The release pull request's description is the [release checklist](docs/release-checklist.md), copied and ticked,
together with what is in the release, the checks, the `pnpm perf` summary, the `pnpm soak` result and the sizes against the last release.
Every pull request merged and issue closed since the last tag carries the release's milestone, which is closed once the
release is out.
The release workflow itself runs only at a release, so CI checks its scripts beforehand: on every pull request and
push to `main`, `node scripts/workflow-scripts.mjs` runs `bash -n` on each `run:` step of every workflow (#428). It
also fails when a workflow's `uses:` names another repository's action or reusable workflow by anything but a full
commit SHA (a tag or a branch, for example), or a container image without its `sha256` digest; `./…` in this
repository needs neither. That keeps every workflow running the code that was reviewed, above all a job that can
publish. By convention the version is written in a comment beside the SHA; to move to a newer version, change both.

Once that commit is `main`'s head, run `.github/workflows/publish-release.yml` from the Actions tab (Publish release →
Run workflow, on `main`) with the version, `X.Y.Z`. Nothing is published from a terminal. The workflow checks that the
head commit is `release: X.Y.Z`, that all four packages are at that version, that `CHANGELOG.md` has its section, that
the tag `vX.Y.Z` is not on another commit and the version on npm is not from another commit, that npm's `latest` is not
newer, that CI on the commit's push passed (it waits for CI), and that the Nightly WebKit run on macOS has not failed on
the commit (it does not wait for that run, as a macOS runner may never come). If no Nightly WebKit run has finished on
the commit, the release run says so in its summary: run Nightly by hand on `main` and wait for it before approving, or
approve without it. The release run then builds, tests and packs, and waits for the owner to approve the
`npm-release` environment; that approval takes the place of the 2FA prompt of a publish from a terminal. It publishes
the packages under `latest` through npm trusted publishing (no token, with provenance), then creates the
annotated tag `vX.Y.Z` on the commit and the GitHub release, titled `X.Y.Z`, whose notes are an install line followed by
the changelog section. Tick `dry_run` to check and pack only: nothing is published, tagged or released. If a run stops
part way, "Re-run failed jobs" on that run, or a new run of the same version on the same commit, finishes it. What is
already on npm is skipped when it is the tarball just packed, or one an earlier attempt on that commit packed and tested
(each attempt's manifest of integrities is kept for 30 days as an artifact; where no kept manifest matches a package,
npm's provenance confirms the tarball when it verifies as signed by this workflow from that commit on `main`). Anything
else stops the run before any package is published, whatever commit npm names for it, and the way forward is a new patch
version. Provenance that is present but cannot be read or verified also stops the run; run it again if a service could
not be reached. A partial release whose manifests have expired, and for which npm has no provenance, stops the run in
the same way, unless the run packs the very same tarballs. A complete release in that state is reported as done, with a
warning, on the strength of the commit npm names and the tag alone. An existing tag or release on that commit is kept.

Set up once, right before the first release through the workflow: in GitHub, an environment `npm-release` that only
`main` may deploy to, with the owner as required reviewer; on npmjs.com, for each package, a second
trusted publisher next to the nightly one (Settings → Trusted publishing → GitHub Actions) with owner `webispy`,
repository `satin-glass`, workflow `publish-release.yml` and environment `npm-release`, with "Allow npm publish" on.
As with the nightly binding below, a new binding lapses unless a publish through it succeeds within two days, and a
dry run does not exercise it.

Between releases, `.github/workflows/publish-nightly.yml` publishes the packages under the `nightly` dist-tag
from `main`'s head once it has passed both CI on its push and the Nightly WebKit run on macOS. It runs as each Nightly
run on `main` ends rather than on its own schedule, since GitHub can start scheduled runs hours late. It publishes
no older commit than `main`'s head, since npm's provenance names the commit the workflow runs at. If `main` moved on
while a scheduled Nightly run that passed was testing, it starts Nightly once more on `main` and waits for that
run; after a Nightly run by hand that `main` moved past, nothing goes out. The version is the next patch's
prerelease (`0.7.0` gives `0.7.1-nightly.<day>.g<commit>`), installed with `npm i @satin-glass/react@nightly`. The
workflow never moves `latest`. It publishes through npm trusted publishing (no token). Set up once: in GitHub,
an environment `npm-nightly` that only `main` may deploy to (no required reviewers: they would hold every publish);
on npmjs.com, for each package, Settings → Trusted publishing → GitHub Actions with owner `webispy`, repository
`satin-glass`, workflow `publish-nightly.yml` and environment `npm-nightly`, with "Allow npm publish" on. A new
binding lapses unless a publish through it succeeds within two days, and a dry run does not exercise it. Run the
workflow by hand from the Actions tab to publish the current `main` straight away, to try the latest code: it waits
for CI on the commit's push to pass, but not for the Nightly WebKit run (a WebKit run that failed on that commit still
blocks it). Tick `dry_run` to check and pack only. If a publish stops part way, "Re-run failed jobs" on that run
sends the same tarballs while `main` is still on that commit (within the 14-day artifact retention); versions already
out are skipped. A nightly is a preview, not a release: the full `pnpm e2e` above is still what a release needs.

A new package is published once by hand before its trusted publishers can be added, since they are set on the
package's own npm settings page. Run the nightly workflow by hand (not a dry run): it publishes the packages before the
new one in order, then fails at the new one. Download that run's artifact and, from a terminal (with 2FA), run `npm
publish satin-glass-<package>-<version>.tgz --tag nightly --access public`; the versions it depends on are on npm by
then. That one version has no provenance. Then add the package's nightly trusted publisher as above once `main` has a
commit the next run will publish (the binding lapses unless a publish through it succeeds within two days, and a run
that finds its version already on npm does not use it). Add its release trusted publisher right before the next
release. A first publish may also point `latest` at that nightly (a
package always has a `latest`); the release moves it.

### A bad release

A release that breaks apps is not unpublished: npm allows that only in narrow cases, and a lockfile that names the
version would stop installing. Instead, from your own terminal (these commands change npm's records and publish
nothing; npm asks for 2FA in the browser):

1. Point `latest` back for each of the four packages: `npm dist-tag add @satin-glass/<package>@<last good version>
   latest`.
2. Deprecate the bad version for each: `npm deprecate @satin-glass/<package>@X.Y.Z "<what is wrong>; use <last good
   version> instead"`.
3. Say so at the top of its GitHub release and in an issue, kept open until the fix is out. The tag stays.
4. Fix it in the next patch release, through the workflow as usual, with a changelog section that says what was wrong
   with `X.Y.Z`. It moves `latest` forward again: the workflow refuses only a `latest` newer than the release.
