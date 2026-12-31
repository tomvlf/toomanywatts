# Repository cleanup audit

Status: audit and safe cleanup implemented on `vibe/repo-cleanup`. The audit covered the main
checkout at `4d14c6e3`. The separate `tmw-home-try` worktree and its uncommitted experiment were
not inspected or modified.

Implementation on the cleanup branch:

- Pruned completed rows from `TODO.md` and fixed the named-climbs link.
- Preserved the original goal-coaching plan in `plans/archive/` and replaced the pending version
  with a current-state note.
- Marked the December backlog's old findings as historical and refreshed the scaffold's
  remaining-limitations section.
- Removed only the 51 redundant `.gitkeep` files listed above.

## Recommended cleanup

### 1. Remove redundant `.gitkeep` files — low risk

There are 66 tracked `.gitkeep` files. **51 are redundant** because their directory already
contains other tracked files. No script, test, or configuration reference to `.gitkeep` was
found. Remove only those 51 files under `src/lib/contexts/`; do not remove the 15 placeholders
that are the sole tracked file in their directory:

- `src/lib/contexts/ai-chat/domain/services/.gitkeep`
- `src/lib/contexts/ai-chat/infrastructure/workers/.gitkeep`
- `src/lib/contexts/analysis/domain/services/.gitkeep`
- `src/lib/contexts/app-shell/domain/services/.gitkeep`
- `src/lib/contexts/app-shell/infrastructure/acl/.gitkeep`
- `src/lib/contexts/app-shell/infrastructure/workers/.gitkeep`
- `src/lib/contexts/coaching/infrastructure/gateways/.gitkeep`
- `src/lib/contexts/coaching/infrastructure/repositories/.gitkeep`
- `src/lib/contexts/devices/infrastructure/workers/.gitkeep`
- `src/lib/contexts/persistence/application/queries/.gitkeep`
- `src/lib/contexts/persistence/domain/services/.gitkeep`
- `src/lib/contexts/persistence/infrastructure/acl/.gitkeep`
- `src/lib/contexts/persistence/infrastructure/gateways/.gitkeep`
- `src/lib/contexts/riding/domain/services/.gitkeep`
- `src/lib/contexts/workouts/infrastructure/workers/.gitkeep`

### 2. Prune completed history from `TODO.md`

`TODO.md` contains **75 rows marked done**, including the complete “Code review 2026-12-18”
section. The file says it should contain every open task, so completed rows add noise rather
than current value.

- Move completed rows/sections to an archive or remove them, while retaining the open, partial,
  and parked items: DB 1.4, DB 1.6, NC 2.2b, GB 7.1, GB 7.2, and the Scaffold partial/open
  items.
- Fix the current broken link at `TODO.md:7`: it points to the missing
  `plans/pending/named-climbs.md`. The plan now exists at `plans/archive/named-climbs.md`.
  Update the link or remove the link if the named-climbs section is archived too.
- No `TODO`, `FIXME`, `HACK`, or `XXX` markers were found in `src`, `scripts`, `tests`, `e2e`,
  `e2e-pwa`, or `worker`.

### 3. Replace stale session instructions in the goal-coaching plan

`plans/pending/goal-based-coaching.md` has a current-state note at the top, but its older
phase, progress, session, and “Next implementation gate” sections still describe sessions 5–6
as open and contain obsolete local/pushed statuses. The note says the remaining work is GB 7.1
and GB 7.2.

Replace the obsolete execution instructions with a short current-state note pointing to the
verified remaining work. Preserve any still-valid product/architecture decisions in an archive
rather than deleting the whole plan.

### 4. Refresh or archive the December backlog

`plans/pending/december-backlog.md` still presents the backlog as actively executing, while
`TODO.md` marks nearly all DB rows done. Update its status/progress section to reflect the
current state, or archive it if it is no longer an active plan. Retain the genuinely open or
parked DB 1.4 and DB 1.6 items.

### 5. Refresh `SCAFFOLD.md`, rather than deleting it

`SCAFFOLD.md` contains outdated status statements. In particular, its “Deliberately not
implemented” section says there is no training upload, provider endpoint, model call, or chat
persistence, despite the current `integrations` and `ai-chat` feature areas. Other statements
about codecs and storage being limited to early scaffolding also need verification.

Rewrite the status sections against the current code and keep the genuinely remaining next
tasks. This is a documentation correction, not a reason to remove the scaffold document.

## Local-only generated output — optional disk cleanup, not a repo change

These paths are ignored and are not tracked in the repository. They can be removed locally to
free disk space, but they will be regenerated and some are useful for local/offline development:

- `node_modules` (about 487 MB)
- `coverage` (about 19 MB), `.svelte-kit` (about 20 MB), `build` (about 8 MB), and
  `.cloudflare` (about 4.5 MB)
- `static/workouts` and `static/climbs` (generated indexes)
- Android build/Gradle output directories

Do not include these in a source-cleanup commit.

## Keep by default / review before deleting

These are not safe generic cleanup targets:

- `proposals/cloudflare-node-24/*.log`: the README explicitly links the logs as evidence.
- `proposals/full-review-2026-12-25/history-reads-load-run*.log`: the handover documents
  reference the run logs collectively.
- Proposal probes, diagnostic specs, screenshots, and `coach.patch`: several are explicitly
  referenced by their proposal READMEs and are records of investigations.
- `docs/prototypes/**`: referenced by `docs/DESIGN.md` and by source comments for copied art.
- `src/lib/contexts/workouts/data/library/**/*.zwo`: all 4,063 files on disk are referenced by
  basename in `SOURCE.json`, including the `_v2` variants. Do not treat filename duplicates as
  unused data without reviewing the manifest and build behavior.
- `android/app/src/main/assets/public/**`: intentionally committed for offline F-Droid builds.
  The empty `cordova.js` and `cordova_plugins.js` files are read by the vendored Capacitor
  code and should not be deleted as generic empty-file cleanup.
- `plans/archive/**`: historical records. The broken links in the archived 2026-12-18 review
  are explicitly documented as historical references, not accidental missing files.

## Link-check result

A local Markdown link check found four missing targets:

- One actionable link: `TODO.md` → `plans/pending/named-climbs.md`.
- Three references in `plans/archive/code-review-2026-12-18.md` to two deleted 2026-12-15
  review files. Those references are intentionally retained and explained by the removal note
  in that archived document.

## Suggested order

1. Fix the TODO link and prune completed TODO history.
2. Refresh the stale plan/scaffold documentation.
3. Remove only the 51 redundant `.gitkeep` files.
4. Run the impacted checks and commit documentation/cleanup separately from any optional
   proposal-archive pruning.

Any deletion of proposal logs, probes, screenshots, prototypes, workout data, or Android assets
should be a separate, explicitly approved decision.
