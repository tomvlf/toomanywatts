# Goal-based coaching — sessies-plan

Vervolg op `plans/pending/goal-based-coaching.md`. Elke sessie hieronder is zelfcontained:
een eigen branch, eigen commit, eigen verificatie. Start een sessie door de prompt onder
"Sessie N" te kopiëren naar een nieuwe agent-sessie.

## Voortgang tot nu toe (2026-12-22)

| Sessie | Branch | Blokkeert | Klaar wanneer | Status |
|--------|--------|-----------|---------------|--------|
| 1 — Composition wiring | `vibe/goal-coaching-wiring` | — | GoalForm toont echte data; save werkt | **Done:** gemerged op main (`5d521b5`); open correcties staan bij sessie 5 |
| 2 — Planning worker | `vibe/goal-coaching-worker` | — | Generatie draait buiten de main thread | **Done:** gemerged (`9d5ad79`) en aanwezig op `origin/main` |
| 3 — Workout metadata + ACL | `vibe/goal-coaching-workouts` | na 1 — voldaan | Planner matcht authored surface/terrain/elevation; bestaande workouts blijven bruikbaar | **Done lokaal:** gemerged (`eeb0da9`), nog niet gepusht; geen templatewaarden authored |
| 4 — Warning-only guardrails | `vibe/goal-coaching-warnings` | na 1 — voldaan | Warnings zonder mutatie of revisie-verhoging; legacy-mutatie blijft uit goal-plannen | **Done lokaal:** implementation en targeted checks groen; nog niet gepusht/geïntegreerd |
| 5 — Replanning + AI contract | `vibe/goal-coaching-replan-ai` | na 1 + 4 | Replan na activiteit; AI dispatcht op mode; history, `PlanGenerated` en specificity-matching zijn correct | **Open / volgende:** wacht op integratie van sessie 4 |
| 6 — Persistence + E2E + rollout | `vibe/goal-coaching-persistence` | na alles | Backup round-trip, E2E en `check:prepush` groen | **Open:** wacht op sessie 5 en finale integratie |

Eerder afgerond: de core van fasen 0–4 domain/app via `vibe/goal-based-coaching-phase0`
(`37fb9ba`..`22f17ce`) en de 4.3-UI via PR #24 (`6bf6e92`, feature commit `2a365c2`).

Baseline bij deze planupdate: `npx vitest run src/lib/contexts/coaching src/lib/contexts/workouts`
→ **69 test files, 439 tests passed**. Dit vervangt niet de volledige `check:prepush`-gate uit
sessie 6.

**Sessie 4 notities:** goal-plannen hebben nu een pure warning-evaluator voor de bestaande
negen guardrail-checks en een idempotente standalone `goal-warnings`-audit. Breaches worden
`warning`, ontbrekende data `unavailable`; de use case heeft geen EventBus en roept geen
plan-revisiewrite aan. Composition splitst tijdelijk legacyadaptatie van goal-warnings en de
repository weigert legacy-revisiewrites wanneer het opgeslagen plan goal-directed is. De
persistente banner biedt warning/unavailable-tekst en een keyboard-recheck, zonder safe/approved
label. Unit tests bewijzen identieke plan-JSON, replay zonder nieuwe evidence-read, geen
`PlanAdapted` en ongewijzigd legacy-gedrag; de mocked browserflow omvat ook een echte wellness-save.
Verificatie tijdens implementation: lint, coaching- en persistence-suites, agentic checks en
`npx playwright test e2e/goal-warnings.spec.ts` groen. De volledige `check:prepush` blijft de
commit-gate. Er zijn geen templateconstanten of workout-metadata authored.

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

**Open correcties na sessies 1–3 (verplicht voor de resterende sessies):**
- ~~De workout-catalog is de lege `MemoryGoalWorkoutCatalog`~~ — opgelost in sessie 3:
  composition gebruikt nu de echte `goalWorkoutCatalogReader`-ACL.
- `demonstratedFromHistory` kiest nog de eerst gesorteerde sport/methode-entry, niet
  noodzakelijk de goalsport. Sessie 5 moet Assess/Preview/Generate/Replan filteren op de
  goalsport en een compatibele load method; ontbrekende data blijft null en een andere sport
  mag nooit als bewijs dienen.
- `GenerateGoalPlan` emit nog geen `PlanGenerated` en automatische flows dispatchen nog niet
  op plan-mode. Sessie 4 voegt een tijdelijke guard toe zodat legacy-mutatie goal-plannen
  overslaat; sessie 5 vervangt die door volledige mode-dispatch en emit `PlanGenerated` pas
  na de atomaire save.
- ~~Goal-plannen draaien niet in een worker~~ — opgelost in sessie 2 (`43857ca`).
- `GoalForm.svelte` zet `surface` en `terrain` standaard op `road`/`rolling`. Voor de
  question-driven flow moeten optionele specificity-vragen standaard `null`/“Any” zijn en
  alleen na een expliciete athlete-keuze een waarde krijgen; anders ontstaat een verzonnen
  specificity requirement en een misleidende gap.
- De planner kan nu een unlabelled workout selecteren terwijl hij ook een `specificity-gap`
  rapporteert. Sessie 5 moet algemene en goal-specifieke rollen scheiden: bestaande indoor
  workouts blijven bruikbaar voor algemene training, maar null-metadata telt nooit als een
  eerlijke match voor een specifiek gevraagde surface/terrain/elevation.
- De question-driven coach blijft een front-end op bestaande planners en catalogusgegevens,
  geen nieuw template-authoringproject. Algemene vragen gebruiken de bestaande legacy
  planner of een owner-approved goal template; anders volgt `goal-template-unavailable`.
  Geen runtime-webzoekopdrachten en geen door een LLM gegenereerde workouts, metadata of
  constants. Zie `proposals/question-driven-coach/README.md` voor het onderzoek en de open
  productkeuzes.

**Op main aanwezig:** domain model, ports + fakes, UTC/local kalender (DST-veilig),
Analysis 56-day goal-history query + Coaching ACL, goal assessment, trajectory,
goal slots, session prescription, season planner, use cases (AssessGoal,
PreviewGoalPlan, GenerateGoalPlan), PlanModeSelect, GoalForm, GoalAssessmentView,
guardrail-evaluators, composition seam, planning worker en de echte goal-catalog-ACL.
De actuele verificatie-baseline staat bovenaan; de sessienotities bewaren hun historische
verificatieresultaten.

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

**Doel:** Plumbing voor optionele authored surface/terrain/elevation-metadata en
`scalableMinutes`, zodat de goal planner eerlijke specificity kan matchen zonder dat de
athlete of owner bestaande templates moet authoren. De gemergede scope was **plumbing only**;
bestaande library-templates behouden null-metadata.

**Branch:** `vibe/goal-coaching-workouts` (from `main`)

**Wat:**
1. In de Workouts context: voeg optionele `surface`, `terrain`, `elevationM`
   metadata toe aan het model en de catalog-projectie. Bestaande templates krijgen
   geen waarden; alleen expliciete, owner-approved authoring mag die later vullen.
   Wijzig nooit gegenereerde bestanden rechtstreeks.
2. Voeg validatie en pass-through voor `scalableMinutes` toe onder dezelfde stable ID.
   Verzin geen duration/intensity-varianten voor bestaande templates.
3. Maak `src/lib/contexts/coaching/infrastructure/acl/goal-workout-catalog-reader.ts`
   die de Workouts public query consumeert en `GoalWorkoutReference[]`
   retourneert.
4. Vervang de `MemoryGoalWorkoutCatalog` in composition door de echte ACL.
5. Inferentie-regel: leid outdoor klim-specificiteit NOOIT af uit indoor
   %FTP workouts.

**Bestanden:**
- `src/lib/contexts/workouts/` (model + query wijzigen; geen templatewaarden authoren)
- `src/lib/contexts/coaching/infrastructure/acl/goal-workout-catalog-reader.ts` (nieuw)
- `src/lib/composition.ts` (wijzigen)

**Acceptatie (core sessie 3):**
- De catalog projecteert authored surface/terrain/elevation-metadata en houdt ontbrekende
  waarden null; bestaande indoor workouts blijven bruikbaar voor algemene matching
- De goal planner rankt op authored specificiteit (surface/terrain/elevation)
- `specificity-gap` wordt gerapporteerd wanneer geen eerlijke variant bestaat
- Bestaande workout tests slagen
- Open follow-up voor sessie 5: null-metadata mag nooit een specifiek gevraagde dimensie
  vervullen, ook niet terwijl algemene workouts selecteerbaar blijven

**Verificatie:**
```sh
npm run lint
CTX=workouts npm run test:unit:ctx
CTX=coaching npm run test:unit:ctx
```

**Prompt (aangescherpt naar de uiteindelijke owner-beslissing):**
> Add plumbing for optional authored `surface`, `terrain`, `elevationM` and
> `scalableMinutes` to the Workouts model and public catalog query. Do not author
> values for existing templates and never edit generated files directly. Create the
> Coaching ACL `goal-workout-catalog-reader.ts` over the public query and wire it into
> composition. Preserve null for missing metadata, keep existing indoor workouts eligible
> for general matching, and never infer outdoor specificity from indoor %FTP workouts,
> names, tags or steps. Run workout and coaching test suites plus lint.

---

## Sessie 4 — Warning-only guardrails (fase 6, deel 1)

**Doel:** Goal-based plannen krijgen warning-only guardrails die nooit
muteren, blokkeren of de revisie verhogen.

**Branch:** `vibe/goal-coaching-warnings` (from `main`)

**Status:** implemented lokaal op de branch; targeted checks groen, integratie en push open.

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
5. Tot sessie 5 de volledige mode-dispatch landt: zorg dat bestaande muterende legacy
   automation goal-directed plannen overslaat. Deze tijdelijke guard verandert geen legacy
   gedrag en is geen vervanging voor de definitieve dispatch in sessie 5.

**Bestanden:**
- `src/lib/contexts/coaching/domain/services/goal-warnings.ts` (nieuw)
- `src/lib/contexts/coaching/application/use-cases/EvaluateGoalWarnings.ts` (nieuw)
- `src/lib/contexts/coaching/ui/GoalWarnings.svelte` (nieuw)
- `src/lib/contexts/coaching/domain/ports.ts` (warning-audit methode)
- `src/lib/contexts/coaching/application/use-cases/CoachingAutomation.ts` en
  `src/lib/composition.ts` (tijdelijke mode-guard)

**Acceptatie:**
- Tests bewijzen: identieke plan-JSON voor/na evaluation
- Geen revisie-verhoging, geen `PlanAdapted` event
- Breach → `warning`; missing data → `unavailable`
- Evaluator-fout blokkeert opslaan niet
- Legacy guardrails ongewijzigd; de tijdelijke mode-guard voorkomt dat legacy-mutatie een
  goal-directed plan raakt vóór sessie 5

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
> and no revision/event change. Until session 5 lands full mode dispatch, add a temporary
> guard so mutating legacy automation skips goal-directed plans. Legacy guardrails stay
> unchanged.

---

## Sessie 5 — Goal replanning en AI contract (fase 6, deel 2)

**Doel:** Goal-plannen replan na nieuwe activiteiten; AI kan plannen aanmaken en beheren
via een expliciete `planningMode`. Deze sessie lost ook de open history-, event- en
specificity-correcties uit sessies 1–3 op vóór de question-driven flow wordt uitgerold.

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
5. Filter `demonstratedFromHistory` in Assess/Preview/Generate/Replan op de goalsport en een
   compatibele load method. Een andere sport of methode levert nooit demonstrated capacity;
   ontbrekende waarden blijven null.
6. Emit `PlanGenerated` na de atomaire plan+audit-save en dispatch generation, preview,
   replanning, warnings en automation op de opgeslagen mode. Vervang daarmee de tijdelijke
   guard uit sessie 4; legacy automation blijft op zijn bestaande pad.
7. Maak de question-driven intake eerlijk en template-vrij: optionele surface/terrain-vragen
   staan standaard op `null`/“Any”; algemene vragen gebruiken de legacy planner of een
   owner-approved goal template. Bestaande workouts blijven kandidaten voor algemene rollen;
   null-metadata vervult nooit een specifieke surface/terrain/elevation-rol. Geef bestaande
   catalog-velden zoals emphasis/loadMethod via port en ACL door wanneer de ranking ze nodig
   heeft—zonder nieuwe templatewaarden te authoren.
8. Optionele free-text AI-intake gebruikt structured output voor dezelfde typed input, met
   lokale validatie en expliciete disclosure. Geen runtime-webzoekopdrachten en geen door de
   LLM gegenereerde workout steps, IDs, metadata of coaching constants.

**Bestanden:**
- `src/lib/contexts/coaching/application/use-cases/ReplanGoalFutureWeeks.ts` (nieuw)
- `src/lib/contexts/coaching/application/use-cases/GoalPlan.ts` en `CoachingAutomation.ts`
- `src/lib/contexts/coaching/domain/services/goal-assessment.ts` en `goal-season-planner.ts`
- `src/lib/contexts/coaching/domain/goal-ports.ts` en de goal-catalog-ACL
- `src/lib/contexts/coaching/ui/GoalForm.svelte`
- `src/lib/composition.ts` en `src/lib/composition/goal-coaching.ts`
- `src/lib/contexts/ai-chat/` (command contract wijzigen)

**Acceptatie:**
- Replan na activiteit ververst history en herberekent toekomst
- Historische sessies blijven behouden
- AI `create_plan` vereist expliciete `planningMode`
- AI dispatcht op opgeslagen plan mode
- Legacy automation pad ongewijzigd
- Gemengde history gebruikt alleen de goalsport/compatibele methode; `PlanGenerated` volgt
  pas na de atomaire save
- Optionele specificity-vragen staan standaard op null/“Any”; algemene workouts blijven
  bruikbaar en null-metadata wordt nooit als specifieke match geteld
- Question-driven unit/integratie-tests bewijzen dat geen template-authoring,
  runtime-webzoekopdrachten of door een LLM gegenereerde workouts/metadata/constants nodig is

**Verificatie:**
```sh
npm run lint
CTX=coaching npx vitest run src/lib/contexts/coaching
npm run test:agentic
```

**Prompt:**
> Add goal replanning, correctness fixes and AI mode dispatch. Create
> `ReplanGoalFutureWeeks`: after an activity, refresh the 56-day history,
> recompute demonstrated capacity and gaps, and recalculate future goal weeks while
> preserving historical, completed, missed and withheld sessions. Register it in
> `CoachingAutomation`. Filter demonstrated history by goal sport and compatible load
> method in every goal use case. Emit `PlanGenerated` only after the atomic save and dispatch
> generation/preview/replanning/warnings/automation by saved plan mode, replacing session
> 4's temporary guard. Add required explicit `planningMode` to AI `create_plan`; never infer
> it from the goal name. Default optional specificity questions to null/Any, keep existing
> workouts eligible for general roles, and never count null metadata as a specific match.
> Pass existing catalog fields needed for ranking through the public port/ACL without
> authoring template values. Optional free-text AI intake uses validated structured output
> only; no runtime web search or LLM-generated workouts, metadata or constants. Legacy
> automation and AI paths stay unchanged.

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
2. Maak `e2e/goal-coaching.spec.ts`: mode-keuze, question-driven input met null/“Any”
   specificity-defaults, weekdays-only input, preview, save, reload, warnings en
   activity-driven replanning. Gebruik de echte bestaande catalog zonder template-authoring
   en neem gemengde sport-history plus een eerlijke specificity-gap op.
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
- E2E flow slaagt (HTTPS dev), inclusief question-driven planning met bestaande workouts
  zonder template-authoring en zonder dat null-metadata als specificiteit telt
- Offline PWA werkt met de bestaande catalog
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
> `e2e/goal-coaching.spec.ts` covering: mode choice, question-driven input with null/Any
> specificity defaults, weekdays-only input, preview, save, reload, warnings, and
> activity-driven replanning. Use the real existing catalog without template authoring,
> include mixed-sport history, and prove null metadata never counts as specificity. Verify
> offline PWA behaviour with the existing catalog. Update `CONTEXT.md` and ubiquitous
> language docs. Legacy remains the rollout default. Run `npm run check:prepush` before
> committing.

---

## Volgorde en afhankelijkheden

```
Sessie 1 (wiring)          — done; gemerged op main
Sessie 2 (worker)          — done; gemerged en gepusht
Sessie 3 (workouts)        — done lokaal; mergen naar origin/main staat nog open
Sessie 4 (warnings)        — blokkade na 1 is voldaan; volgende sessie + tijdelijke mode-guard
Sessie 5 (replan + AI)     — wacht op sessie 4; bevat de open correctness-fixes
Sessie 6 (persistence)     — wacht op sessies 4 en 5 en alle eerdere integratie; laatste gate
```

De oorspronkelijke parallelliteit is niet meer actueel: sessies 1–3 zijn afgerond. Sessies
4–6 blijven sequentieel volgens de tabel hierboven.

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
12. Question-driven planning gebruikt bestaande workouts zonder template-authoring of
    runtime-webzoekopdrachten; onbekende goals blijven expliciet unavailable.
13. Optionele specificity-vragen staan standaard op null/“Any”; null-metadata telt nooit als een
    specifieke match en algemene workouts blijven bruikbaar voor algemene rollen.
14. Gemengde history wordt per goalsport en compatibele load method beoordeeld; goal-plannen
    emitten `PlanGenerated` en alle automation dispatcht op de opgeslagen mode.
