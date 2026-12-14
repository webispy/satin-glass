@AGENTS.md

## Claude Code

- Sub-agents follow AGENTS.md, While building: give each one a disjoint set of files and name the files that are
  not theirs. Read everything they changed before reporting.
- Show work in the docs app: `pnpm dev` (http://localhost:5173), or a build served by `pnpm --filter docs preview`
  (http://localhost:4173; `pnpm e2e` then serves its own build on the next free port, or on `E2E_PORT`). Report the
  page path, what was checked and how.
- Reviews, each read-only, with each model's newest release (replace `<version>` in each command with that model's
  own newest version; they need not match):
  - API and design decisions, and code that changes shared internals or the public contract (AGENTS.md, Commits and
    pushing): `codex exec -m gpt-<version>-sol -s read-only` and, separately,
    `codex exec -m gpt-<version>-astra -s read-only`, with the prompt on stdin;
  - a change confined to one component's internals, or to tests, scripts or CI:
    `codex exec -m gpt-<version>-sol -s read-only` alone;
  - prose: `agy --model gemini-<version>-neon-high -p "<prompt>"`, the prompt saying to read files only and change
    none (check `git status` afterwards); paste the glossary table (`node scripts/glossary.mjs`) into the prompt,
    for the reviewer to check the terms against.
  Put the review's conclusion and what was rejected, with reasons, in the report to the owner and in the commit
  message, each `Reviewed-by` trailer naming the model version used.
