#!/usr/bin/env bash
# scripts/visual-baselines.sh [--compare] — makes the visual baselines (tests/e2e/spec/visual.spec.mjs, #38) where CI
# compares them: Chromium in mcr.microsoft.com/playwright:v1.65.1-noble, linux/amd64 (emulated on Apple Silicon, so
# allow several minutes). Needs Docker.
#
# The worktree goes into the image as git sees it: the tracked files as they are now (uncommitted changes included)
# and new files git does not ignore; nothing is built from the host's node_modules or dist. In the image: an install
# from the lockfile, the build, the docs served, and only the visual spec, with E2E_VISUAL=1:
#   (no option)  --update-snapshots=changed: writes a baseline that is missing or that differs past the tolerance,
#                and leaves the others byte-for-byte unchanged. Only a run that passed comes back: each returned file
#                must be a regular PNG named for one of the spec's cases, and only the baselines that differ from the
#                worktree's are copied into it. A run that failed leaves the worktree's baselines as they were; its
#                pictures come back into tests/e2e/failures/visual-update-<time>/
#   --compare    compares only, as CI does; a failure's expected, actual and diff pictures come back into
#                tests/e2e/failures/visual-compare-<time>/
# Exits as the spec did. Look at every baseline it changed before committing it (git status, git diff --stat).
set -euo pipefail

mode=update
case "${1:-}" in
  '') ;;
  --compare) mode=compare ;;
  *) echo "usage: scripts/visual-baselines.sh [--compare]" >&2; exit 2 ;;
esac

# keep in step with .github/workflows/ci.yml (the e2e job's container) and package.json's playwright
image=mcr.microsoft.com/playwright:v1.65.1-noble
root=$(git rev-parse --show-toplevel)
cd "$root"
pnpm_version=$(node -p "require('./package.json').packageManager.split('@')[1]")
shots=tests/e2e/spec/__screenshots__/linux-chromium
back=$(mktemp -d)
trap 'rm -rf "$back"' EXIT

# the worktree as git sees it, without the files deleted in it (they would stop tar); a link is kept as a link
git ls-files -z -c -o --exclude-standard | while IFS= read -r -d '' f; do if [[ -e "$f" || -L "$f" ]]; then printf '%s\0' "$f"; fi; done |
  COPYFILE_DISABLE=1 tar --null -T - -cf - |
  docker run --rm -i --platform linux/amd64 --ipc=host -e HOME=/root -e E2E_VISUAL=1 -e MODE="$mode" -e PNPM="$pnpm_version" \
    "$image" bash -c '
  set -e
  exec 3>&1 1>&2   # what comes back goes out on stdout (3) as a tar; everything else is the log
  mkdir /w && cd /w && tar -x --warning=no-unknown-keyword
  npm i -g "pnpm@$PNPM" >/dev/null
  pnpm install --frozen-lockfile >/tmp/install.log 2>&1 || { tail -30 /tmp/install.log; exit 3; }
  { pnpm build && pnpm --filter docs build; } >/tmp/build.log 2>&1 || { tail -30 /tmp/build.log; exit 3; }
  # the cases the spec declares, as Playwright lists them here, for the host to check the baselines against
  mkdir -p /tmp/back/baselines /tmp/back/pictures
  PLAYWRIGHT_JSON_OUTPUT_NAME=/tmp/list.json npx playwright test --config tests/e2e/playwright.config.mjs --list --reporter=json "tests/e2e/spec/visual\.spec\.mjs$" >/dev/null
  node -e "const walk = (s) => [...(s.specs || []).map((x) => x.title), ...(s.suites || []).flatMap(walk)]; console.log(walk(require(\"/tmp/list.json\")).filter((t) => !t.startsWith(\"visual baselines\")).join(\"\\n\"))" >/tmp/back/cases.txt
  # the docs served for the spec (run alone here; run.mjs would serve them itself): Vite listens on "localhost", which
  # is one loopback or the other, so the wait tries both
  (cd apps/docs && exec npx vite preview --port 4173 --strictPort >/tmp/preview.log 2>&1) &
  node -e "(async () => { for (let i = 0; i < 300; i++) { for (const h of [\"127.0.0.1\", \"[::1]\"]) { try { if ((await fetch(\"http://\" + h + \":4173/gallery/\")).ok) return; } catch {} } await new Promise((r) => setTimeout(r, 1000)); } process.exit(1); })()" ||
    { echo "the docs did not come up"; cat /tmp/preview.log; exit 3; }
  update=(); [ "$MODE" = update ] && update=(--update-snapshots=changed)
  set +e
  E2E_PORT=4173 E2E_PW_OUT=/tmp/out npx playwright test --config tests/e2e/playwright.config.mjs "tests/e2e/spec/visual\.spec\.mjs$" "${update[@]}"
  status=$?
  set -e
  if [ "$MODE" = update ] && [ $status -eq 0 ]; then cp -p tests/e2e/spec/__screenshots__/linux-chromium/*.png /tmp/back/baselines/; fi
  (cd /tmp/out 2>/dev/null && find . -name "*.png" -exec cp --parents {} /tmp/back/pictures/ \;) || true
  tar -C /tmp/back -cf - . >&3
  exit $status
' >"$back/out.tar" && status=0 || status=$?

if [ ! -s "$back/out.tar" ]; then echo "nothing came back from the image (exit $status)" >&2; exit "$status"; fi
mkdir "$back/x" && tar -C "$back/x" -xf "$back/out.tar"
stamp=$(date -u +%Y-%m-%dT%H-%M-%SZ)
keep_pictures() {   # $1: where; a failure's pictures, if it made any
  if [ -n "$(find "$back/x/pictures" -name '*.png' 2>/dev/null | head -1)" ]; then
    mkdir -p "$1" && cp -R "$back/x/pictures/." "$1/"
    echo "the failure's pictures are in $1" >&2
  fi
}

if [ "$mode" = compare ]; then
  [ "$status" -eq 0 ] || keep_pictures "tests/e2e/failures/visual-compare-$stamp"
  echo "compare: exit $status"
  exit "$status"
fi

if [ "$status" -ne 0 ]; then
  keep_pictures "tests/e2e/failures/visual-update-$stamp"
  echo "update failed (exit $status): the baselines in $shots are as they were" >&2
  exit "$status"
fi

# a run that passed: check what came back before any of it goes into the worktree
cases="$back/x/cases.txt"
[ -s "$cases" ] || { echo "the image listed no cases: nothing copied" >&2; exit 1; }
bad=0
while IFS= read -r -d '' f; do
  name=${f##*/}
  if [[ ! -f "$f" || -L "$f" || "$name" != *.png ]] || ! grep -qxF "${name%.png}" "$cases" ||
     [ "$(head -c 8 "$f" | od -An -tx1 | tr -d ' \n')" != 89504e470d0a1a0a ]; then
    echo "not a baseline of a declared case: $name" >&2; bad=1
  fi
done < <(find "$back/x/baselines" -mindepth 1 -print0)
while IFS= read -r c; do [ -f "$back/x/baselines/$c.png" ] || { echo "no baseline came back for $c" >&2; bad=1; }; done <"$cases"
[ "$bad" -eq 0 ] || { echo "nothing copied: the baselines in $shots are as they were" >&2; exit 1; }

mkdir -p "$shots"
copied=0
while IFS= read -r c; do
  if ! cmp -s "$back/x/baselines/$c.png" "$shots/$c.png"; then cp "$back/x/baselines/$c.png" "$shots/$c.png"; copied=$((copied + 1)); fi
done <"$cases"
echo "$copied baseline(s) copied into $shots, of $(wc -l <"$cases" | tr -d ' ') cases:"
git status --short -- "$shots"
