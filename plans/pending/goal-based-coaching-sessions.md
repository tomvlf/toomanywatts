# Goal-based coaching — sessies-plan

Vervolg op `plans/pending/goal-based-coaching.md`. Elke sessie hieronder is zelfcontained:
een eigen branch, eigen commit, eigen verificatie. Start een sessie door de prompt onder
"Sessie N" te kopiëren naar een nieuwe agent-sessie.

## Voortgang tot nu toe

| Sessie | Branch | Commit | Status |
|--------|--------|--------|--------|
| 0–4 (domain + app) | `vibe/goal-based-coaching-phase0` | `37fb9ba`..`22f17ce` | gemerged op main |
| 4.3 (UI) | `vibe/goal-based-coaching-ui` | `2a365c2` | gepusht, wacht op review |
| 1 (wiring + save shape) | `vibe/goal-coaching-wiring` | `021abd2` | klaar, wacht op review |
| 2 (planning worker) | `vibe/goal-coaching-worker` | `43857ca` | gemerged op main (`9d5ad79`) |
| 3 (workout metadata + catalog ACL) | `vibe/goal-coaching-workouts` | `e5348f6` | gemerged op main (`eeb0da9`) |

**Sessie 3 notities:** workouts dragen nu optionele authored `surface`/`terrain`/`elevationM`-metadata
en `scalableMinutes`-varianten (gevalideerd in `ReadWorkoutCatalog`: bekende waarden, positieve
eindige minuten; malformed rows falen de query). Library-rijen houden alles null — outdoor
specificiteit wordt nooit afgeleid uit indoor %FTP-templates, namen of tags. De nieuwe Coaching-ACL
`infrastructure/acl/goal-workout-catalog-reader.ts` consumeert de publieke Workouts-query en
vervangt de in-memory `MemoryGoalWorkoutCatalog` in composition. De planner rapporteert een
`specificity-gap`-regel wanneer de goal goal-specifiek training vraagt maar geen catalogus-workout
met authored metadata elke gevraagde dimensie eerlijk dekt (dekking hergebruikt de
ranking-vergelijkingen — exacte surface/terrain-match, elevatie binnen de band van de
specificity-score — dus geen nieuwe drempels); regel gedocumenteerd in `docs/coach-evidence.md` en
`GOAL_RULE_IDS`. Sport-matching normaliseert nu legacy spellingen (`Ride`/`Run`) via `sportId`,
zoals de legacy season planner — anders zouden builtins nooit matchen tegen een `ride`-goal.
Owner-beslissingen: alleen plumbing (nog geen template-metadata authored) en scalable varianten
onder dezelfde stable ID. Verificatie: `npm run check:prepush` (lint, 2154 unit tests met
coverage-gate, agentic, build, 12 PWA e2e, container). Let op: main zat zélf onder de coaching
coverage-floor (95,58% < 96%) na sessie 2; deze branch herstelt naar 96,44% door eerder ongeteste
planner-paden (scalable varianten, ranking-tiebreaks, calendar gap) te testen.

**Sessie 2 notities:** `GenerateGoalPlan` én `PreviewGoalPlan` draaien de planner nu via
een optionele `runPlan`-runner; composition bindt `goalPlanInWorker` (nieuwe
`infrastructure/goal-plan-in-worker.ts` + `workers/goal-planner.worker.ts`, worker-rpc
Request/Response). Zonder `Worker` (tests) draait de planner synchroon; bij een
worker-fout valt de adapter terug op dezelfde deterministische planner mét audit rule
`goal-planner-worker-fallback` (rij toegevoegd aan `docs/coach-evidence.md`). De planner
wordt in beide paden dynamic geïmporteerd, zodat de main thread hem niet parse-t zolang
de worker genereert; de build emit de worker als eigen bundle. Determinisme is getest via
de echte worker-modulecode (worker-resultaat == synchroon resultaat). Verificatie:
`npm run check` (lint, 2132 unit tests, agentic boundaries + evidence, static build).

**Sessie 1 notities:** de branch bouwt voort op `vibe/goal-based-coaching-ui` (`755f15c`),
niet op kale main — main heeft alleen de fase-0 stub-UI; de 4.3-dispatcher
(`createGoal`/`previewGoal`-props) staat op de UI-branch. Zodra 4.3 gemerged is,
merget deze branch schoon bovenop. Daarnaast is (na goedkeuring van de owner) de
save shape gefixt: `GenerateGoalPlan` slaat de voorskreven sessies nu op in
`plan.weeks` via de nieuwe `goal-plan-record.ts`-builder, getypeerd tegen
`Plan`/`PlanGeneratedAuditEntry` (geen `as never` meer). `Plan` heeft optionele
goal-velden (`planningMode`, `dateFrame`, `timeZone`, `goalRequirements`,
`goalDays`, `goalAssessment`); afwezig = legacy. Template-matching staat in
`goal-templates.ts` (sport + intent; onbekend → `goal-template-unavailable`).
Verificatie: lint, 2123 unit tests, agentic evidence tests, en een eenmalige
browsersessie die de flow bewees (mode-keuze → echte GoalForm → preview met
echte 56-day history → save met `planningMode: 'goal-directed'` in IndexedDB).
De 3 falende e2e-tests in `coaching.spec.ts` (ride-recording flows) falen
identiek op de basis-commit — bestaand probleem, niet door deze wijziging.

**Bekende beperkingen na sessie 1 (voor vervolgsessies):**
- De workout-catalog is nog de lege `MemoryGoalWorkoutCatalog`; preview en save
  rapporteren eerlijke lege slots tot sessie 3 de echte catalog-ACL landing.
- `demonstratedFromHistory` kiest de eerst gesorteerde sport/methode-entry, niet
  noodzakelijk de goalsport; bij gemengde historie kan de assessment dus een
  andere sport vergelijken. De opgeslagen `evidence` is wél goalsport-specifiek.
- `GenerateGoalPlan` emit nog geen `PlanGenerated`; de automatische legacy-flows
  (refresh/guardrails/replan na reviews) dispatchen nog niet op plan-mode —
  dat is sessie 5. Tot dan kan een legacy guardrail-check een goal-plan raken.
- ~~Goal-plannen draaien nog niet in een worker~~ — opgelost in sessie 2
  (`43857ca`): generatie en preview draaien in `goal-planner.worker.ts`.

**Op main aanwezig:** domain model, ports + fakes, UTC/local kalender (DST-veilig),
Analysis 56-day goal-history query + Coaching ACL, goal assessment, trajectory,
goal slots, session prescription, season planner, use cases (AssessGoal,
PreviewGoalPlan, GenerateGoalPlan), PlanModeSelect, GoalForm, GoalAssessmentView,
guardrail-evaluators, composition seam. 296 coaching tests groen.

---

## Sessie 1 — Composition wiring

**Doel:** De GoalForm echte data laten tonen en plannen laten opslaan.

**Branch:** `vibe/goal-coaching-wiring` (from `main`)

**Wat:**
1. In `src/lib/composition.ts`: instantiëer `AssessGoal`, `PreviewGoalPlan`,
   `GenerateGoalPlan` met de echte ports (`analysisGoalHistoryReader`,
   `MemoryGoalWorkoutCatalog` → later echte catalog ACL, `PlanRepository`).
2. In `src/routes/coach/+page.svelte`: geef `createGoal` en `previewGoal`
   door aan `<CreatePlan>`. De dispatcher rendert dan de echte GoalForm
   in plaats van de "not yet wired" staat.
3. Map `GoalFormInput` → `GenerateGoalPlanInput` + `GoalTemplate`
   (Gran Fondo template uit `goal-templates.ts`; onbekende goals geven
   `goal-template-unavailable`).
4. Registreer de goal modules in `composition/goal-coaching.ts`.

**Bestanden:**
- `src/lib/composition.ts` (wijzigen)
- `src/routes/coach/+page.svelte` (wijzigen)
- `src/lib/composition/goal-coaching.ts` (wijzigen)

**Acceptatie:**
- Athleet kiest "Goal-based coaching" → ziet echte GoalForm
- Preview toont Required/Demonstrated/Projected uit echte 56-day history
- Save slaat een plan op met `planningMode: 'goal-directed'`
- Legacy flow ongewijzigd (bestaande e2e `coaching.spec.ts` slaagt)

**Verificatie:**
```sh
npm run lint
CTX=coaching npx vitest run src/lib/contexts/coaching
npx vitest related src/lib/composition.ts src/routes/coach/+page.svelte --run
```

**Prompt voor nieuwe sessie:**
> Wire the goal-based coaching use cases into the composition root. In
> `src/lib/composition.ts`, instantiate `AssessGoal`, `PreviewGoalPlan` and
> `GenerateGoalPlan` from `src/lib/contexts/coaching/application/use-cases/GoalPlan.ts`
> with the real ports: `analysisGoalHistoryReader` (already in
> `src/lib/contexts/coaching/infrastructure/acl/analysis-goal-history-reader.ts`),
> the plan repository, and a workout catalog. Pass `createGoal` and `previewGoal`
> as props to `<CreatePlan>` in `src/routes/coach/+page.svelte`. Map the
> `GoalFormInput` to `GenerateGoalPlanInput` using the Gran Fondo template from
> `goal-templates.ts`; return `goal-template-unavailable` for unmatched goals.
> Legacy behaviour must remain unchanged. Run `npm run lint` and the coaching
> tests. Commit on branch `vibe/goal-coaching-wiring`.

---

## Sessie 2 — Planning worker

**Doel:** Goal plan generation draait in een Web Worker (50ms main-thread regel).

**Branch:** `vibe/goal-coaching-worker` (from `main`)

**Wat:**
1. Maak `src/lib/contexts/coaching/infrastructure/workers/goal-planner.worker.ts`.
   De worker ontvangt clone-safe domain data (goal, days, dates, timezone,
   demonstrated, required, workouts) en retourneert het `GoalPlanResult`.
2. De worker doet **geen** storage writes en **geen** event publicatie —
   alleen pure domein-berekeningen (`generateGoalPlan`).
3. In `GenerateGoalPlan` (application): roep de worker aan in plaats van
   direct `generateGoalPlan`. Fallback naar synchrone uitvoering als
   `Worker` niet beschikbaar is (test-omgevingen).
4. Gebruik het bestaande `worker-rpc.ts` patroon uit de shared kernel.

**Bestanden:**
- `src/lib/contexts/coaching/infrastructure/workers/goal-planner.worker.ts` (nieuw)
- `src/lib/contexts/coaching/application/use-cases/GoalPlan.ts` (wijzigen)

**Acceptatie:**
- Plan generation draait buiten de main thread
- Zelfde resultaat als synchrone uitvoering (determinisme-test)
- Worker faalt gracieus → fallback met audit rule
- Geen storage/event code in de worker

**Verificatie:**
```sh
npm run lint
CTX=coaching npx vitest run src/lib/contexts/coaching
```

**Prompt:**
> Add a Web Worker for goal plan generation. Create
> `src/lib/contexts/coaching/infrastructure/workers/goal-planner.worker.ts`
> that receives clone-safe inputs and runs `generateGoalPlan` from
> `src/lib/contexts/coaching/domain/services/goal-season-planner.ts`.
> The worker must do no storage writes and no event publication.
> Wire it into `GenerateGoalPlan` in
> `src/lib/contexts/coaching/application/use-cases/GoalPlan.ts` with a
> synchronous fallback when `Worker` is unavailable. Follow the existing
> `worker-rpc.ts` pattern in the shared kernel. Add a test proving the
> worker result equals the synchronous result. Run lint and coaching tests.

---

## Sessie 3 — Workout metadata en catalog ACL (fase 5)

**Doel:** Workouts dragen surface/terrain/elevation metadata zodat de goal
planner goal-specifieke workouts kan matchen.

**Branch:** `vibe/goal-coaching-workouts` (from `main`)

**Wat:**
1. In de Workouts context: voeg optionele `surface`, `terrain`, `elevationM`
   metadata toe aan workout templates. Wijzig source templates, niet
   gegenereerde bestanden.
2. Voeg gevalideerde duration/intensity varianten toe met stable IDs
   (`scalableMinutes` in `GoalWorkoutReference`).
3. Maak `src/lib/contexts/coaching/infrastructure/acl/goal-workout-catalog-reader.ts`
   die de Workouts public query consumeert en `GoalWorkoutReference[]`
   retourneert.
4. Vervang de `MemoryGoalWorkoutCatalog` in composition door de echte ACL.
5. Inferentie-regel: leid outdoor klim-specificiteit NOOIT af uit indoor
   %FTP workouts.

**Bestanden:**
- `src/lib/contexts/workouts/` (templates + query wijzigen)
- `src/lib/contexts/coaching/infrastructure/acl/goal-workout-catalog-reader.ts` (nieuw)
- `src/lib/composition.ts` (wijzigen)

**Acceptatie:**
- Catalog workouts hebben surface/terrain/elevation metadata
- Goal planner matcht op specificiteit (surface/terrain/elevation score)
- `specificity-gap` wordt gerapporteerd wanneer geen eerlijke variant bestaat
- Bestaande workout tests slagen

**Verificatie:**
```sh
npm run lint
CTX=workouts npm run test:unit:ctx
CTX=coaching npm run test:unit:ctx
```

**Prompt:**
> Add goal-specificity metadata to the Workouts context. Add optional
> `surface`, `terrain` and `elevationM` fields to workout templates (edit
> source templates, not generated files). Add scalable duration variants
> with stable IDs. Create a Coaching ACL
> `src/lib/contexts/coaching/infrastructure/acl/goal-workout-catalog-reader.ts`
> that reads the Workouts public query and returns `GoalWorkoutReference[]`
> matching the port in `src/lib/contexts/coaching/domain/goal-ports.ts`.
> Never infer outdoor climbing specificity from indoor %FTP workouts.
> Wire the ACL into composition, replacing the in-memory fake.
> Run workout and coaching test suites plus lint.

---

## Sessie 4 — Warning-only guardrails (fase 6, deel 1)

**Doel:** Goal-based plannen krijgen warning-only guardrails die nooit
muteren, blokkeren of de revisie verhogen.

**Branch:** `vibe/goal-coaching-warnings` (from `main`)

**Wat:**
1. Maak `src/lib/contexts/coaching/domain/services/goal-warnings.ts`:
   hergebruik de pure evaluators uit `guardrail-evaluators.ts`
   (monotony, strain, high-zone, load spike, soreness, Hooper, HRV,
   yesterday-hard, polarization). Geen thresholds dupliceren.
2. Maak `EvaluateGoalWarnings` use case: leest de laatste goal-plan +
   evidence, draait de evaluators, retourneert `GuardrailWarning[]`.
   **Nooit** `saveAdapted` aanroepen, nooit sessies muteren, nooit
   `PlanAdapted` emitten, nooit `plan.revision` verhogen.
3. Maak een idempotente standalone warning-audit methode op de repository
   die de plan-revisie niet verhoogt.
4. Maak `GoalWarnings.svelte`: persistent, non-blocking warning banner.
   Label een plan nooit "safe" of "approved".

**Bestanden:**
- `src/lib/contexts/coaching/domain/services/goal-warnings.ts` (nieuw)
- `src/lib/contexts/coaching/application/use-cases/EvaluateGoalWarnings.ts` (nieuw)
- `src/lib/contexts/coaching/ui/GoalWarnings.svelte` (nieuw)
- `src/lib/contexts/coaching/domain/ports.ts` (warning-audit methode)

**Acceptatie:**
- Tests bewijzen: identieke plan-JSON voor/na evaluation
- Geen revisie-verhoging, geen `PlanAdapted` event
- Breach → `warning`; missing data → `unavailable`
- Evaluator-fout blokkeert opslaan niet
- Legacy guardrails ongewijzigd

**Verificatie:**
```sh
npm run lint
CTX=coaching npx vitest run src/lib/contexts/coaching
```

**Prompt:**
> Implement warning-only guardrails for goal-based plans. Create
> `src/lib/contexts/coaching/domain/services/goal-warnings.ts` that reuses
> the pure evaluators from `guardrail-evaluators.ts` (never duplicate
> thresholds). Create an `EvaluateGoalWarnings` use case that returns
> `GuardrailWarning[]` — it must NEVER call `saveAdapted`, mutate sessions,
> emit `PlanAdapted`, or advance `plan.revision`. Add an idempotent
> standalone warning-audit repository method that does not advance the
> revision. Create `GoalWarnings.svelte`: a persistent, non-blocking
> banner. Tests must prove identical plan JSON before/after evaluation
> and no revision/event change. Legacy guardrails stay unchanged.

---

## Sessie 5 — Goal replanning en AI contract (fase 6, deel 2)

**Doel:** Goal-plannen replan na nieuwe activiteiten; AI kan goal-plannen
aanmaken en beheren via een expliciete `planningMode`.

**Branch:** `vibe/goal-coaching-replan-ai` (from `main`)

**Wat:**
1. Maak `ReplanGoalFutureWeeks` use case: na een activiteit, ververs de
   56-day history, herbereken demonstrated capacity en gaps, herbereken
   toekomstige goal-weken. Behoud historische, completed, missed en
   withheld sessies. Warning evaluation blokkeert de replan nooit.
2. Registreer de replan in de bestaande `CoachingAutomation` queue.
3. AI contract (GB 6.3): voeg `planningMode` toe aan `create_plan`.
   Nooit afleiden uit de goal-naam. Valideer goal requirements en
   weekdays zonder minuten in goal-directed mode. Dispatch generation,
   preview, replanning en warnings op de opgeslagen plan mode.
4. `revise_plan` blijft op stable catalog workout IDs en bestaande
   audit rules.

**Bestanden:**
- `src/lib/contexts/coaching/application/use-cases/ReplanGoalFutureWeeks.ts` (nieuw)
- `src/lib/contexts/coaching/application/use-cases/CoachingAutomation.ts` (wijzigen)
- `src/lib/contexts/ai-chat/` (command contract wijzigen)

**Acceptatie:**
- Replan na activiteit ververst history en herberekent toekomst
- Historische sessies blijven behouden
- AI `create_plan` vereist expliciete `planningMode`
- AI dispatcht op opgeslagen plan mode
- Legacy automation pad ongewijzigd

**Verificatie:**
```sh
npm run lint
CTX=coaching npx vitest run src/lib/contexts/coaching
npm run test:agentic
```

**Prompt:**
> Add goal replanning and AI mode dispatch. Create
> `ReplanGoalFutureWeeks` in the coaching application layer: after an
> activity, refresh the 56-day history, recompute demonstrated capacity
> and gaps, and recalculate future goal weeks while preserving historical,
> completed, missed and withheld sessions. Register it in the existing
> `CoachingAutomation` queue. For the AI chat context: add a required
> `planningMode` parameter to `create_plan` (never infer it from the goal
> name), validate goal requirements and weekdays without minutes in
> goal-directed mode, and dispatch generation/preview/replanning/warnings
> by the saved plan mode. Legacy automation and AI paths stay unchanged.

---

## Sessie 6 — Persistence, E2E en rollout (fase 7)

**Doel:** Goal-velden overleven backup/restore; E2E dekt de flow;
staged rollout met legacy als default.

**Branch:** `vibe/goal-coaching-persistence` (from `main`)

**Wat:**
1. Round-trip alle optionele goal-velden (`planningMode`, `dateFrame`,
   `timeZone`, `goalRequirements`, `goalAssessment`) door backup/restore.
   Oude backups blijven leesbaar. Optionele JSON-velden vereisen geen
   IndexedDB versie-bump (huidige versie: 29). Als een nieuwe store/index
   nodig is: gecoördineerde append-only migratie op versie 30.
2. Maak `e2e/goal-coaching.spec.ts`: mode-keuze, weekdays-only input,
   preview, save, reload, warnings, activity-driven replanning.
3. Verifieer offline PWA gedrag.
4. Werk `CONTEXT.md`, ubiquitous language en evidence docs bij.
5. Staged rollout: legacy blijft default, goal-based is opt-in.
   Oude plannen openen in legacy mode. Mode-switchen maakt een
   replacement plan met `replaces`.

**Bestanden:**
- `src/lib/contexts/persistence/` (backup/restore wijzigen)
- `e2e/goal-coaching.spec.ts` (nieuw)
- `src/lib/contexts/coaching/CONTEXT.md` (wijzigen)
- `docs/ubiquitous-language.md` (wijzigen)

**Acceptatie:**
- Backup/restore round-trip behoudt mode, timezone en goal data
- Oude backups blijven leesbaar
- E2E flow slaagt (HTTPS dev)
- Offline PWA werkt
- `npm run check:prepush` slaagt

**Verificatie:**
```sh
npm run lint
npm run build
npm run test:e2e:pwa   # vereist fresh build
npm run check:prepush
```

**Prompt:**
> Implement persistence and E2E for goal-based coaching. Round-trip all
> optional goal plan fields (`planningMode`, `dateFrame`, `timeZone`,
> `goalRequirements`, `goalAssessment`) through backup/restore; old
> backups must remain readable. Optional JSON fields need no IndexedDB
> version bump (current version 29); if a new store/index is required,
> use a coordinated append-only migration at version 30. Create
> `e2e/goal-coaching.spec.ts` covering: mode choice, weekdays-only input,
> preview, save, reload, warnings, and activity-driven replanning.
> Verify offline PWA behaviour. Update `CONTEXT.md` and ubiquitous
> language docs. Legacy remains the rollout default. Run
> `npm run check:prepush` before committing.

---

## Volgorde en afhankelijkheden

```
Sessie 1 (wiring)          — geen blokkades; maakt de UI werkend
Sessie 2 (worker)          — onafhankelijk; kan parallel met 1
Sessie 3 (workouts)        — na sessie 1 (echte catalog nodig in composition)
Sessie 4 (warnings)        — na sessie 1; evaluators zijn al klaar
Sessie 5 (replan + AI)     — na sessies 1 en 4
Sessie 6 (persistence)     — na alle bovenstaande; laatste gate
```

Sessies 1 en 2 kunnen parallel. Sessie 3 kan parallel met 2. Sessies 4–6
zijn sequentieel na 1.

## Definition of done (hele feature)

1. Athleet kiest expliciet legacy of goal-based coaching.
2. Goal-based creatie vereist weekdagen maar geen minuten.
3. Alleen geselecteerde lokale weekdagen krijgen sessies.
4. Duur en intensiteit zijn deterministisch afgeleid van goal, template
   en 56-day history.
5. Goal gaps zijn zichtbaar vóór save en na replanning.
6. Goal guardrails blokkeren of muteren nooit en verhogen nooit de revisie.
7. Legacy gedrag en oude plannen blijven ongewijzigd.
8. Mode-switchen maakt een replacement plan en behoudt historie.
9. Backup/restore behoudt mode, timezone en goal data.
10. Geen UI suggereert een success probability of garantie.
11. Targeted E2E, offline PWA en `npm run check:prepush` slagen.
