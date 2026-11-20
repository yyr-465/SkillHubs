# Verification (S-VERIFY-01)

Date: 2026-11-20 (Phase 3.9)
Scope: how to verify this repository from a plain clone, without the container.

## Prerequisites

| Tool | Minimum | Needed for |
|---|---|---|
| Node.js | 22.18+ (24.x verified) | all frontend checks |
| pnpm | 11.x (`pnpm-lock.yaml` is authoritative) | install and scripts |
| Git | any modern | `git diff --check`, catalogue guard |
| Rust / cargo | 1.97 verified | `full` profile only (`src-tauri`) |
| Edge | current | manual/browser acceptance only; not part of `verify` |

## Commands

```powershell
pnpm install --frozen-lockfile
pnpm verify           # fast: 9 steps
pnpm verify:full      # fast + build:web + cargo test + cargo build + catalogue guard
```

Both call `harness/verify.ps1`. Evidence is written to
`.local/harness/evidence/<timestamp>/` (gitignored): one log per step plus
`verification.json` with status, exit codes and durations.

## Steps

Fast profile:

1. `lint` — oxlint
2. `test:readme`
3. `test:catalog`
4. `test:worker`
5. `typecheck:worker`
6. `test:inventory`
7. `typecheck:inventory`
8. `web-regressions` — `node --test tests/web-regressions.test.ts tests/theme.test.ts`
9. `git diff --check`

Full profile adds `build:web`, `cargo test`, `cargo build`, and fails if
`build:web` changes `public/catalog`.

## Line endings

`.gitattributes` sets `* text=auto eol=lf`. The catalogue generator writes LF,
so a checkout that produced CRLF used to make `build:web` dirty nine tracked
files. With the attribute in place the working tree stays clean even when
`core.autocrlf=true`.

If you have an existing clone with CRLF files, renormalise once:

```powershell
git add --renormalize .
git status            # expect whitespace-only changes
```

## Container compatibility

`skillhubs/harness/verify.ps1` is now a thin wrapper that calls this script, so
older habits keep working. The repository is the single implementation.

## What this does not cover

- Browser acceptance (Edge) — run `qa/m2/edge.mjs` in the M2 branch or the M1
  Edge harness separately.
- Publishing — `pages.yml` and `release.yml` remain the CI entry points.
- Windows-native directory dialog — a manual, historical check.
