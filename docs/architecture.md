# Context relationships

New here, or not a programmer? Read [The code in plain words](code-guide.md) first.

```mermaid
flowchart LR
 app-shell --> workouts
 app-shell --> riding
 app-shell --> ai-chat
 devices -->|implements LocationGateway| outdoor
 riding -->|location| outdoor
 riding -->|SessionSaved| coaching
 riding -->|SessionSaved| analysis
 analysis -->|AnalysisQueueDrained| coaching
 app-shell --> integrations
 integrations -. uploads saved rides .-> riding
 integrations -->|imports history| outdoor
 integrations -->|dated FTP and weight| analysis
 ai-chat -. reads .-> workouts
 ai-chat -. reads .-> analysis
 ai-chat -. reads .-> coaching
 workouts -->|storage port| persistence
```

Arrows describe intended collaborations, not direct imports. The composition root (`src/lib/composition.ts` with one file per context in `src/lib/composition/`, plus the cockpit's bindings re-exported from `src/lib/activity.ts`: `ride-capture.ts`, `ride-facades.ts` and `activity-queries.ts`) binds implementations and is the only code outside a context that imports infrastructure; the shell routes render application results and reach a context only through its `ui`, `application` or `module`. Analysis shares one recording repository across performance and terrain. Only codecs and ACLs touch the formats library. The full-buffer codecs (FIT and ZIP, including the barrel that re-exports them) are restricted to `*.codec.worker.ts` codec workers: they collect the whole input before parsing, so they never run on a ride's main thread. `tests/agentic/boundaries.test.ts` enforces this. See [the scaffold status](../SCAFFOLD.md) for implemented paths.

The IndexedDB version is the highest `version` declared by any migration file; files without one are the v8 baseline (`-001` migrations). During upgrade, sorted filenames are looked up in the migrations store and missing changes applied in the version-change transaction; a file already recorded there is skipped by name, and eligibility is `version > from`. Declared versions must be unique — `tests/agentic/migration-versions.test.ts` enforces it. Never rename or remove existing migrations.
