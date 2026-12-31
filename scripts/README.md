# Scripts

These scripts keep the docs, the tests and the releases in step with the code. They live here and in `tests/e2e/`.
Each script's header comment has the full description. This page says what each one reads, what it writes or decides,
who runs it and what makes it fail. Scripts with tests of their own keep them alongside (`<name>.test.mjs`, run by
`node --test 'scripts/*.test.mjs'` and in CI).

When a script reports a problem that the code does not explain, check its inputs first: a generated file left stale
(regenerate it), or packages not built. If those are current, the fault is in the script: fix it, and add a case to
its tests.

## Generated files

**`components.mjs`** builds the component manifest from the TypeScript sources of `packages/react/src`, the
stylesheets, the docs pages and the e2e suites. For each export it records where it is declared, what it renders or
calls, the contexts it reads, its classes, the stylesheets and pages that show it, and the suites that check it. It
writes the manifest to `scripts/components.json`. `tests/e2e/affected.mjs` builds the same manifest afresh instead of
reading the file, but `docs-specs.mjs` reads the file, so regenerate it after moving code. With `--check` (CI) it
fails when the file is stale, or when `scripts/forwarding.json` misses an export, keeps one that is gone, or names a
fixture that is not there. Building the manifest stops, for this and for `e2e:affected`, on a docs route it cannot
read or a `// components:` line that names no export. A suite that finds a component by role or text rather than by
one of its classes is missed unless it names the component on a `// components:` line. A component written in a form
the script does not recognise shows up as an export with no uses, pages or suites.

**`docs-props.mjs`** builds the reference's option tables. It reads the types and JSDoc of `@satin-glass/react` with
the TypeScript compiler, by category entry (`src/entries/`), and writes `apps/docs/src/generated/props.json`. With
`--check` (CI) it fails when the file is stale, or on an option, field, parameter or return value without a
description, an export it cannot place, an entry file missing from its `CATS` list, or a printed type that names an
unexported helper. Those are usually fixed in the source (write the JSDoc, export the type), not in the script. After
a change to an option or its JSDoc, run it without `--check` and commit the file. It reads the other packages' types
from their builds: in a fresh worktree, run `pnpm build` first, or the types from `@satin-glass/tokens` come out as
`any`.

**`docs-specs.mjs`** builds the reference's spec sheets from `components.json`, `props.json`, the stylesheets (with
PostCSS) and the token values. It writes `apps/docs/src/generated/specs.json`, which is not committed: the docs app
runs the script before it starts, builds or typechecks. It places each CSS rule by its selectors, as a part, a state,
a setting or a variant. A spec that reads wrong usually means a selector the script cannot place: fix the script, not
the stylesheet. It reads each export's code by the line range `components.json` gives: after an edit moves code, a
stale manifest gives the spec another export's roles and keys without a word, or, where the range is now empty, stops
the script with "no source at file:lines". Regenerate the manifest first.

## Checks

**`check-commits.mjs`** checks commit messages against [CONTRIBUTING](../CONTRIBUTING.md#commits): the subject's form
and length, the blank line after it, body lines of at most 72 columns, a `Signed-off-by` from the author, and the form
of `Reviewed-by` and `Co-Authored-By`. The commit-msg hook runs it on one message (`--msg <file>`), and CI runs it on
a pull request's commits. The hook cannot tell how git was told to clean up the message (`--cleanup`, `-m`, `-F`);
CI's check reads the stored message and catches what the hook let through.

**`glossary.mjs`** keeps the docs to the terms in `docs/glossary.json`. Without `--check` it prints the terms as a
table for a prose reviewer. With `--check` (CI) it fails on a malformed glossary, or on a ruled-out variant in the
Korean text of the docs, the built-in Korean words or `docs/design-language.md`. It finds Korean text by pattern (`{
en, ko }` pairs and `<L en ko />`): Korean written in another form is not checked, and a words table it cannot read
fails the check.

**`sizes.mjs`** measures what common imports weigh in an app: bundled from the built packages (`pnpm build` first)
with esbuild and with rolldown, minified and gzipped. It writes `scripts/sizes.json` and `docs/bundle-sizes.md`. With
`--check` (CI) it fails when a size has moved by more than 0.5 kB and 2%, when a measurement is added or gone, or when
the Markdown no longer matches the JSON. If a change is meant to move a size, commit both files and say why in the
commit message.

**`dev-warnings.test.mjs`** (CI, after `pnpm build`) fails when an app's production bundle keeps the words of a
development warning of `@satin-glass/react`, with esbuild or rolldown, when a development bundle lacks them, or when a
warning does not go through `packages/react/src/dev-warning.ts`, which says how to write one. It reads the words from the
sources, from the strings written inside the calls of that file's functions, and counts them (`TEXTS`: change it with the
warnings). It does not see a message kept in a constant outside the call, one with too short a run of plain text, or a
`console.warn` under another name. It also runs the built package where there is no `process`, with
`process.env.NODE_ENV` left as it is: joined into one script by esbuild, not loaded as modules by a browser.

**`pnpm lint`** runs eslint, with the config in `eslint.config.mjs`, over the TypeScript sources of every package and
the docs app, and needs no build. It checks two rules from `eslint-plugin-react-hooks`. Breaking the rules of hooks
fails the run, and so does a disable comment that suppresses nothing. A missing or unneeded effect dependency
(including in `useIsoLayoutEffect`) is only a warning. Where one is left out on purpose, say why after the rule's name
in the disable comment (`-- the grid is read again on each resize`).

**`workflow-scripts.mjs`** checks that every `run:` step in `.github/workflows/` parses as bash, and that every action
is pinned to a full commit SHA. A step whose `${{ … }}` expression changes the script's shape (such as a heredoc's
delimiter) cannot be checked and fails: write it another way.

**`manifests.mjs`** runs at the end of `pnpm build`. It checks that every file named in each package's `package.json`
exists, and that its `main`, `types` and `typesVersions` agree with its `exports`.

**`a2ui-catalogs.mjs`** checks, after the docs build, that each A2UI catalog document the site serves is there and is
the frozen copy of its released version (in `packages/a2ui/test/fixtures/`), byte for byte. The Pages workflow and the
e2e jobs run it. A released catalog is never changed: a new version is added instead, and its pair (the path served,
the frozen copy) is added to the script's list.

## Choosing tests

**`test-changed.mjs`** (`pnpm test:changed`) runs the unit tests, and the scripts' own, for what changed since the
merge base with `main`. A change in one package also runs the tests of every package that depends on it. Before
running those tests, it builds the packages they depend on, unless it saw their last build finish and nothing has
changed since (`--no-build` builds nothing and lists the builds it cannot vouch for). A change to a package's tests
alone runs only that package's tests. `--dry` shows the plan.

**`changed-files.mjs`** gives `e2e:changed` and `e2e:affected` one list of changed files: against the merge base with
`main` on a branch, against `HEAD` on `main`, or against `--base` or `E2E_BASE`. Uncommitted and untracked files
always count.

**`tests/e2e/affected.mjs`** (`pnpm e2e:affected`) picks the e2e suites that CI runs on a pull request. It traces each
changed line of `packages/react/src` through the component manifest to the exports it reaches, then to their suites.
It maps a few other files by rule. `props.json` and `docs-specs.mjs` lead to the suites that open the reference. The
A2UI package's sources lead to the suites that open the pages using it. A change to `run.mjs` that only registers
suites leads to those suites. Anything else falls back to `changed.mjs`, and what every component shares (core,
tokens, the docs frame) runs every suite. So does a change to the selection itself (these scripts, `run.mjs`,
`pw.mjs`, `pages.mjs`, `ci.yml`, `nightly.yml`). It ignores `components.json` (which it builds afresh) and
`docs-props.mjs` (whose output, `props.json`, is traced instead). `--dry` says what it picked and why. A suite that
finds a component by role or text without a `// components:` line is not picked.

**`tests/e2e/changed.mjs`** (`pnpm e2e:changed`) makes the coarser selection, by library category. Each changed file
maps to the categories that export or show it, and a stylesheet pulls in the categories that need it
(`categories.mjs`, from `packages/core/css-needs.json`). Every suite names what it covers on a `// covers:` line. A
file it cannot map runs every suite. `pnpm e2e:changed --dry` still builds first; `node tests/e2e/changed.mjs --dry`
only shows what it picks.

**`suite-registration.mjs`** tells `affected.mjs` whether a change to `tests/e2e/run.mjs` only registers new suites
(their `perEngine` lines). If the change does anything else, the script returns `null` and every
suite runs.

**`ci-plan.mjs`** builds CI's e2e jobs as a GitHub Actions matrix. On a pull request, it runs the suites
`affected.mjs` picks, in Chromium, split into one to eight jobs by their estimated time and limited to the pages they
can reach. On `main` it runs everything, split by engine. With `--inert`, before the install, a pull request that
changes only prose the suites never read skips the e2e jobs. A new kind of prose file goes into the `--inert` pattern
in `ci-plan.mjs` and into the `IGNORE` lists of `affected.mjs` and `changed.mjs`.

**`e2e-times.mjs`** reads how long each suite took from the logs of a CI run (`gh run view <id> --log`) and, with
`--write`, puts the times into `tests/e2e/times.json`, by engine. The runner deals the shares of a run by them, and
`ci-plan.mjs` sizes a pull request's jobs. A new suite needs a line there (its time in `tests/e2e/last-run.log` will
do); `e2e-times.test.mjs` fails without one, and when a suite falls into no share of CI's run or into two. Refresh the
file when the jobs of one engine end minutes apart.

## The e2e runner

**`tests/e2e/run.mjs`** (`pnpm e2e`) serves the docs build with `vite preview` (on `E2E_PORT` if set) and runs every
suite, or those listed in `E2E_FILES`, in the engines listed in `E2E_ENGINES`. A suite that fails runs once more,
alone (`E2E_RETRY=0` turns that off). A pass on that second run is listed in the summary and recorded in
`tests/e2e/flaky.json`, and each failed run's output is kept in `tests/e2e/failures/`; the whole run's output is in
`tests/e2e/last-run.log`. Run by itself (`node tests/e2e/run.mjs`), it serves the build in `dist/` as it is, so
rebuild after an edit (`pnpm build && pnpm --filter docs build`). An unknown engine or suite name, or a filter that
leaves no suites, stops it before anything runs.

**`playwright.config.mjs`**, **`fixtures.mjs`** and **`line-reporter.mjs`** run the specs in `tests/e2e/spec`, which
are Playwright Test files. `run.mjs` starts Playwright on each one and goes by its exit status; the reporter prints
the PASS and FAIL lines that the logs and CI's summaries show. The fixtures give each test the engine, the language, a
guard that keeps every request on this machine, and a record of the page's errors, which the reporter adds up over the
run. Some suites run again in Chromium under other settings (`variants` in `run.mjs`). A test that takes none of a
setting says so with `pins`, and the runs that set nothing else leave it out with a SKIP line. If it takes the setting
after all, it fails in every run that runs it, the one without settings among them (`e2e-settings.test.mjs`); a run
under settings that leaves every test out fails too. If a test throws, times out or does not run, the reporter prints a FAIL line of its own. CI lets the failed
checks of a motion suite in WebKit on Linux pass as warnings (WebKit's motion is checked on macOS each night), but
never a FAIL line of the reporter's own.

**`pw.mjs`**, **`pages.mjs`**, **`words.mjs`**, **`categories.mjs`** and **`corners-scan.mjs`** are shared by the
suites. `pw.mjs` wraps Playwright so that pages open in Korean, unless `E2E_LANG=en` is set. `pages.mjs` lists every
docs page from `apps/docs/src/routes.ts`; `E2E_PAGES` narrows the list, and an unknown page ID fails the run.
`words.mjs` gives the components' built-in words for a locale, `categories.mjs` the category table, and
`corners-scan.mjs` the nested-corners scan.

**`flaky-report.mjs`** runs in CI after `run.mjs` and reports the suites that passed only on their second run, as
warnings. It never fails the job.

**`perf.mjs`** (`pnpm perf`) measures frame pacing on the GPU with the CPU slowed 4×, before a release; its limits are
set on an M1 MacBook Air. Without a GPU it stops; `PERF_RENDER=software` measures in software instead. A case over its
limit is measured twice more and fails only when it is over in two of the three. It is not part of `pnpm e2e` (#253).

## Releases and tools

**`release-notes.mjs`** writes a GitHub release's notes from `CHANGELOG.md`: the install line, then that version's
section, printed to stdout. The publish workflow runs it, so a missing, repeated or empty section, or a heading not in
the form `## X.Y.Z — YYYY-MM-DD`, stops the release.

**`visual-baselines.sh`** makes or compares the visual baselines (`spec/visual.spec.mjs`) in CI's Docker image, from
the worktree as git sees it; it needs Docker, and emulates linux/amd64 on Apple Silicon. Without `--compare` it writes
only the baselines that are missing or that differ, and only from a run that passed; with `--compare` it compares them
without writing, as CI does. A failure's pictures come back into `tests/e2e/failures/`. It does not remove old
baselines: when a case is renamed or removed, delete its old picture, or the spec fails on it. Look at every baseline
it changed before committing it. The image's version is kept in step with `ci.yml` and `package.json` by hand. A local
`pnpm e2e` does not compare pictures unless `E2E_VISUAL=1` is set.

**`tests/e2e/frames.mjs`**, **`strip.mjs`**, **`zoom.mjs`**, **`timing.mjs`** and **`progress-tick.mjs`** are tools
for looking at motion and pixels. `frames.mjs` saves numbered frames of an interaction on a served gallery,
`strip.mjs` joins PNG frames into one picture, and `zoom.mjs` takes a zoomed screenshot of an element (from `URL`, or
the dev server on port 5173); the first comment line of each gives its arguments. `timing.mjs` (arrival times per
motion personality, for information) and `progress-tick.mjs` (a progress bar fed a second value while it moves; it
fails when the bar keeps less than half its speed) also run in `run.mjs`'s timing phase.