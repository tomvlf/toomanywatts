# Context relationships

```mermaid
flowchart LR
 app-shell --> workouts
 app-shell --> riding
 app-shell --> ai-chat
 devices -->|implements LocationGateway| outdoor
 riding -->|location| outdoor
 riding -->|SessionSaved| coaching
 riding -->|SessionSaved| analysis
 analysis -->|FitnessUpdated| coaching
 ai-chat -. reads .-> workouts
 ai-chat -. reads .-> analysis
 ai-chat -. reads .-> coaching
 workouts -->|storage port| persistence
```

Arrows describe intended collaborations, not direct imports. The composition root binds implementations; the shell routes render application results. Analysis shares one recording repository across performance and terrain. Only codecs and ACLs touch the formats library. The full-buffer codecs (FIT and ZIP, including the barrel that re-exports them) are restricted to `*.codec.worker.ts` codec workers: they collect the whole input before parsing, so they never run on a ride's main thread. `tests/agentic/boundaries.test.ts` enforces this. See [the scaffold status](../SCAFFOLD.md) for implemented paths.

The IndexedDB version is the count of append-only migration files. During upgrade, sorted filenames are looked up in the migrations store and missing changes applied in the version-change transaction. Never rename or remove existing migrations.
