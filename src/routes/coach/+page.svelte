<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { CoachOverviewDto, GeneratePlanInput } from '$lib/contexts/coaching/application/dto';
	import type {
		AdaptAfterMissedSessionsInput,
		AdaptAfterMissedSessionsResult
	} from '$lib/contexts/coaching/application/use-cases/AdaptAfterMissedSessions';
	import type { PlanningEvidence } from '$lib/contexts/coaching/application/dto';
	import CoachToday from '$lib/contexts/coaching/ui/CoachToday.svelte';
	import KilometreStone from '$lib/contexts/coaching/ui/KilometreStone.svelte';
	import RoadReport from '$lib/contexts/coaching/ui/RoadReport.svelte';
	import GoalWarnings from '$lib/contexts/coaching/ui/GoalWarnings.svelte';
	import type { GoalWarningsDto } from '$lib/contexts/coaching/application/queries/goal-warnings';
	import SeasonClimb from '$lib/contexts/coaching/ui/SeasonClimb.svelte';
	import { seasonClimb } from '$lib/contexts/coaching/application/queries/season-climb';
	import { roadReport } from '$lib/contexts/coaching/application/queries/road-report';
	import ConfirmMissedSessions from '$lib/contexts/coaching/ui/ConfirmMissedSessions.svelte';
	import CreatePlan from '$lib/contexts/coaching/ui/CreatePlan.svelte';
	import type { GoalTemplate } from '$lib/contexts/coaching/application/dto';
	import type { GoalFormInput } from '$lib/contexts/coaching/ui/GoalForm.svelte';
	import { planSportOptions } from '$lib/contexts/coaching/ui/plan-sports';
	import PlanView from '$lib/contexts/coaching/ui/PlanView.svelte';
	import ResetPlan from '$lib/contexts/coaching/ui/ResetPlan.svelte';
	import RampTestPreview from '$lib/contexts/coaching/ui/RampTestPreview.svelte';
	import RecordingCoverage from '$lib/contexts/analysis/ui/RecordingCoverage.svelte';
	import WellnessCheckIn from '$lib/contexts/analysis/ui/WellnessCheckIn.svelte';
	import type {
		RecordingCoverage as Coverage,
		WellnessCheckIn as CheckIn
	} from '$lib/contexts/analysis/application/dto';
	import type { WellnessAnswers } from '$lib/contexts/analysis/application/use-cases/monitoring/RecordWellnessCheckIn';
	import FormTiles from '$lib/contexts/analysis/ui/FormTiles.svelte';
	import type { CombinedFormDto } from '$lib/contexts/analysis/application/queries/progress';
	import PlanWeek from '$lib/contexts/coaching/ui/PlanWeek.svelte';
	import type { PlanCalendarWeek } from '$lib/contexts/coaching/application/queries/plan-calendar';
	import {
		coachSentence,
		goalCountdown
	} from '$lib/contexts/coaching/application/queries/coach-summary';
	import { application, bus, selectedSport } from '$lib/composition';
	import { formatPace } from '$lib/shared-kernel/units';
	import { sportId, type SportId } from '$lib/shared-kernel/sports';
	import { sportLabel } from '$lib/contexts/coaching/application/dto';
	import type { AerobicSignals, ThresholdOverview } from '$lib/contexts/analysis/application/dto';
	import { err, ok, type Result } from '$lib/shared-kernel/types';

	// Only a successful lookup without a plan is an empty state. A failed read needs its own message.
	let state: 'loading' | 'empty' | 'ready' | 'error' = 'loading';
	let overview: CoachOverviewDto | null = null;
	let overviewVersion = 0;
	let resetMessage = '';
	let errorMessage = '';
	let launchError = '';
	// Inputs load separately: a failed read hides the forms but never blocks today's decision.
	let inputs: { wellness: CheckIn | null; coverage: Coverage | null } | null = null;
	let inputsError = '';
	// Saved history prefill's the create form's advisory preview; generation re-reads it at submit.
	let history: readonly PlanningEvidence[] | null = null;
	let historyError = '';
	// Undefined until read, so the first plan's form starts from your usual days.
	let suggestedDays: GeneratePlanInput['availability'] | undefined = undefined;
	let suggestionError = '';
	// Form and this week load beside the overview; a failure shows `--`, never blocks the plan.
	// Form adds every sport's load up: fatigue from a ride carries into the next run.
	let form: CombinedFormDto | null = null;
	let week: PlanCalendarWeek | null = null;
	let weekError = '';
	/** Threshold estimates more than 2% away from the saved value, per planned sport. */
	let moved: { sport: SportId; text: string }[] = [];
	/** Heart rate at effort and decoupling per planned sport; shown only, never planned on. */
	let aerobic: { sport: SportId; signals: AerobicSignals }[] = [];
	let goalWarnings: GoalWarningsDto | null = null;
	let goalWarningsChecking = false;
	let goalWarningsError = '';
	let goalWarningsRequest = 0;
	/** Owner-approved goal templates for the goal-based plan form. */
	let goalTemplates: readonly GoalTemplate[] = [];
	const signed = (bpm: number) => `${bpm > 0 ? '+' : bpm < 0 ? '−' : '±'}${Math.abs(bpm)} bpm`;
	const longDuration = (minutes: number) =>
		`${Math.floor(minutes / 60)} h ${String(Math.round(minutes % 60)).padStart(2, '0')}`;
	const estimateText = (view: ThresholdOverview) => {
		const parts: string[] = [];
		const differs = (comparison: string | null | undefined) =>
			!!comparison && comparison !== 'similar';
		if (view.suggestion && differs(view.suggestion.comparison))
			parts.push(
				view.unit === 'pace'
					? `threshold pace ${formatPace(view.suggestion.value)}`
					: `FTP ${view.suggestion.value} W`
			);
		if (view.hrSuggestion && differs(view.hrSuggestion.comparison))
			parts.push(`threshold heart rate ${view.hrSuggestion.value} bpm`);
		return parts.length ? `${sportLabel(view.sport)} ${parts.join(', ')}` : null;
	};
	// The season as a climb; legacy keeps its road report, goal plans get warning-only checks.
	$: climb = overview ? seasonClimb(overview.plan, overview.decision.date) : null;
	$: goalDirected = overview?.plan.planningMode === 'goal-directed';
	$: report = overview && !goalDirected ? roadReport(overview.audit) : null;
	$: void loadGoalWarnings(overview);
	$: here = climb && climb.current !== null ? climb.weeks[climb.current]! : null;
	$: climbHeading = !climb
		? ''
		: here
			? `Week ${here.number} of ${climb.weeks.length}, ${here.phase} phase`
			: climb.daysToStart > 0
				? `The climb starts in ${climb.daysToStart} ${climb.daysToStart === 1 ? 'day' : 'days'}`
				: 'The plan’s weeks are behind you';
	$: stoneRamp = !here
		? null
		: here.easier
			? 'easier'
			: here.rampPercent === null
				? null
				: `${here.rampPercent >= 0 ? '+' : '−'}${Math.abs(here.rampPercent)}%`;
	async function loadSummary(value: CoachOverviewDto | null) {
		if (!value) return;
		try {
			const app = await application();
			const [read, calendar] = await Promise.all([
				app.combinedForm(),
				app.planCalendar(value.decision.date, value.decision.date)
			]);
			if (overview?.plan.id !== value.plan.id) return;
			form = read.ok ? read.value : null;
			if (calendar.ok) week = calendar.value.weeks[0] ?? null;
			else weekError = calendar.error;
			// The plan's sports: its days and its sessions, whichever names them.
			const sports = [
				...new Set([
					...value.plan.availability.map((day) => sportId(day.sport)),
					...value.plan.weeks.flatMap((w) => w.sessions.map((session) => sportId(session.sport)))
				])
			];
			const [views, signals] = await Promise.all([
				Promise.all(sports.map((sport) => app.readThresholdOverview(sport))),
				Promise.all(sports.map((sport) => app.readAerobicSignals(sport)))
			]);
			if (overview?.plan.id !== value.plan.id) return;
			aerobic = signals.flatMap((read, i) =>
				read.ok && (read.value.offsets.length || read.value.decoupling)
					? [{ sport: sports[i], signals: read.value }]
					: []
			);
			moved = views.flatMap((view) => {
				const text = view.ok ? estimateText(view.value) : null;
				return view.ok && text ? [{ sport: view.value.sport, text }] : [];
			});
		} catch (error) {
			if (overview?.plan.id === value.plan.id) weekError = String(error);
		}
	}
	$: void loadSummary(overview);

	// Opening today's workout also stores a library copy, so it can be ridden offline later.
	let workout: { id: string; title: string | null; error: string | null } | null = null;

	async function loadWorkout(id: string | null) {
		if (!id || workout?.id === id) return;
		workout = { id, title: null, error: null };
		try {
			const result = await (await application()).get(id);
			if (workout?.id !== id) return;
			workout = result.ok
				? { id, title: result.value.name, error: null }
				: { id, title: null, error: result.error };
		} catch (error) {
			if (workout?.id === id) workout = { id, title: null, error: String(error) };
		}
	}
	$: void loadWorkout(overview?.decision.session?.workoutId ?? null);

	async function openSession(planId: string, plannedSessionId: string) {
		launchError = '';
		try {
			await goto(resolve('/player'), { state: { plannedSession: { planId, plannedSessionId } } });
		} catch (error) {
			launchError = `Couldn't open the recorder. Try again. ${String(error)}`;
		}
	}

	/** Evaluate a displayed goal plan, or refresh its latest audit after a background notification. */
	async function loadGoalWarnings(value: CoachOverviewDto | null, evaluate = true, manual = false) {
		const request = ++goalWarningsRequest;
		if (!value || value.plan.planningMode !== 'goal-directed') {
			goalWarnings = null;
			goalWarningsChecking = false;
			goalWarningsError = '';
			return;
		}
		if (
			goalWarnings &&
			(goalWarnings.planId !== value.plan.id || goalWarnings.planRevision !== value.plan.revision)
		)
			goalWarnings = null;
		goalWarningsChecking = true;
		goalWarningsError = '';
		try {
			const app = await application();
			const result = evaluate
				? await app.evaluateGoalWarnings(value.plan.id, manual)
				: await app.readGoalWarnings(value.plan.id, value.plan.revision);
			if (
				request !== goalWarningsRequest ||
				overview?.plan.id !== value.plan.id ||
				overview.plan.revision !== value.plan.revision
			)
				return;
			if (!result.ok) {
				goalWarningsError = result.error;
				return;
			}
			const current = result.value;
			goalWarnings = current
				? {
						planId: current.planId,
						planRevision: current.planRevision,
						auditId: current.auditId,
						checkedAt: current.checkedAt,
						warnings: current.warnings
					}
				: null;
		} catch (error) {
			if (request === goalWarningsRequest)
				goalWarningsError = error instanceof Error ? error.message : String(error);
		} finally {
			if (request === goalWarningsRequest) goalWarningsChecking = false;
		}
	}

	const recheckGoalWarnings = () => {
		// The explicit recheck button always appends a fresh audit; page visits
		// de-duplicate on the plan revision and local day.
		if (overview) void loadGoalWarnings(overview, true, true);
	};

	/** Load one deterministic overview for the day and plan views, independently of advisory chat. */
	onMount(() => {
		// The local read may finish after navigation; ignore its outcome once this view is gone.
		let active = true;
		// One read at a time; a change during a read asks for one more, so the last read wins.
		let reading = false;
		let again = false;
		const readOverview = async () => {
			if (reading) {
				again = true;
				return;
			}
			reading = true;
			try {
				do {
					again = false;
					const version = overviewVersion;
					const result = await (await application()).coachOverview();
					if (!active || again || version !== overviewVersion) continue;
					if (!result.ok) {
						errorMessage = result.error;
						state = 'error';
					} else if (!result.value) {
						state = 'empty';
					} else {
						overview = result.value;
						state = 'ready';
					}
				} while (active && again);
			} catch (error: unknown) {
				if (!active || state === 'empty') return;
				errorMessage = String(error);
				state = 'error';
			} finally {
				reading = false;
			}
		};
		void readOverview();
		// A session saved just before opening Coach is still being reviewed in the background:
		// show the revised plan once that review, its checks or its replan are committed.
		const planChanged = () => {
			if (active && state !== 'error') void readOverview();
		};
		const unsubscribe = [
			bus.on('SessionReviewed', planChanged),
			bus.on('PlanAdapted', planChanged),
			bus.on('PlanEvidenceRefreshed', planChanged),
			bus.on('PlanReplanned', planChanged),
			bus.on('GoalWarningsEvaluated', ({ planId, revision }) => {
				if (
					active &&
					overview?.plan.id === planId &&
					overview.plan.revision === revision
				)
					void loadGoalWarnings(overview, false);
			})
		];
		void application()
			.then((app) => app.readAthleteInputs())
			.then((result) => {
				if (!active) return;
				if (result.ok) inputs = result.value;
				else inputsError = result.error;
			})
			.catch((error: unknown) => {
				if (active) inputsError = String(error);
			});
		void application()
			.then((app) => app.suggestAvailability(planSportOptions().map((option) => option.value)))
			.then((result) => {
				if (!active) return;
				suggestedDays = result.ok ? result.value : [];
				if (!result.ok) suggestionError = result.error;
			})
			.catch((error: unknown) => {
				if (!active) return;
				suggestedDays = [];
				suggestionError = String(error);
			});
		void application().then((app) => {
			if (active) goalTemplates = app.goalTemplates();
		});
		void application()
			.then((app) => app.readPlanningEvidence())
			.then((result) => {
				if (!active) return;
				if (result.ok) history = result.value;
				else historyError = result.error;
			})
			.catch((error: unknown) => {
				if (active) historyError = String(error);
			});
		return () => {
			active = false;
			for (const stop of unsubscribe) stop();
		};
	});

	/** Save the input, whose use case rechecks the plan, then show the revised decision. */
	async function saveInput<T>(
		action: (app: Awaited<ReturnType<typeof application>>) => Promise<Result<T>>
	): Promise<Result<T>> {
		try {
			const app = await application();
			const saved = await action(app);
			if (!saved.ok) return saved;
			const refreshed = await app.coachOverview();
			if (refreshed.ok && refreshed.value) overview = refreshed.value;
			else
				launchError = `Your input was saved, but Coach couldn't reload. Refresh to see the result.`;
			return saved;
		} catch (error) {
			return err(error instanceof Error ? error.message : String(error));
		}
	}
	const saveWellness = (answers: WellnessAnswers) =>
		saveInput((app) => app.checkInWellness(answers));
	const saveCoverage = (since: string | null) =>
		saveInput((app) => app.declareRecordingCoverage(since));

	/**
	 * Preview the season these options would generate, with the history this page read; an
	 * unreadable history previews as none, as the form already says.
	 */
	async function previewPlan(input: GeneratePlanInput) {
		return (await application()).previewPlan(input, history ?? []);
	}

	/**
	 * Create the plan and then display its saved overview. If only the refresh
	 * fails, show a load error instead of leaving the create form open for retry.
	 */
	async function createPlan(input: GeneratePlanInput): Promise<Result<void>> {
		const app = await application();
		const created = await app.generatePlan(input);
		if (!created.ok) return err(`Couldn't create a plan. ${created.error}`);
		try {
			const refreshed = await app.coachOverview();
			if (!refreshed.ok || !refreshed.value)
				throw new Error(refreshed.ok ? 'The saved plan was not found.' : refreshed.error);
			overviewVersion += 1;
			overview = refreshed.value;
			resetMessage = '';
			state = 'ready';
		} catch (cause) {
			errorMessage = `Your plan was saved. Refresh to see it. ${String(cause)}`;
			state = 'error';
		}
		return ok(undefined);
	}

	/** Goal-based preview: read-only assessment and proposed sessions from composition. */
	async function previewGoal(input: GoalFormInput) {
		return (await application()).previewGoalPlan(input);
	}

	/**
	 * Create the goal-based plan and then display its saved overview, exactly
	 * like a legacy create; a refresh failure shows a load error, not a retry form.
	 */
	async function createGoal(input: GoalFormInput): Promise<Result<string>> {
		const app = await application();
		const created = await app.createGoalPlan(input);
		if (!created.ok) return err(`Couldn't create a goal plan. ${created.error}`);
		try {
			const refreshed = await app.coachOverview();
			if (!refreshed.ok || !refreshed.value)
				throw new Error(refreshed.ok ? 'The saved plan was not found.' : refreshed.error);
			overviewVersion += 1;
			overview = refreshed.value;
			resetMessage = '';
			state = 'ready';
		} catch (cause) {
			errorMessage = `Your plan was saved. Refresh to see it. ${String(cause)}`;
			state = 'error';
		}
		return created;
	}

	async function resetPlan(confirmation: string): Promise<Result<number>> {
		try {
			const result = await (await application()).resetCoachingPlan(confirmation);
			if (!result.ok) return result;
			overviewVersion += 1;
			overview = null;
			workout = null;
			week = null;
			weekError = '';
			form = null;
			aerobic = [];
			moved = [];
			changing = false;
			launchError = '';
			errorMessage = '';
			resetMessage = `Removed ${result.value} coaching plan${result.value === 1 ? '' : 's'} and the saved history. Activities, thresholds and settings were kept.`;
			state = 'empty';
			return result;
		} catch (error) {
			return err(
				`Couldn't reset the coaching plan. ${error instanceof Error ? error.message : String(error)}`
			);
		}
	}

	/** The change form is open; it closes once a replacement plan is saved. */
	let changing = false;

	/**
	 * Save a plan that replaces the current one from its start date, then show it. The
	 * earlier plan and its history stay saved; the coach always shows the newest plan.
	 */
	async function replacePlan(input: GeneratePlanInput): Promise<Result<void>> {
		const result = await createPlan(input);
		if (result.ok && state === 'ready') changing = false;
		return result;
	}

	/**
	 * Apply the checks with or without confirmed misses, then reload the saved
	 * overview so the revised schedule and its audit become visible together.
	 */
	async function adaptMissedSessions(
		input: AdaptAfterMissedSessionsInput
	): Promise<Result<AdaptAfterMissedSessionsResult>> {
		try {
			const app = await application();
			const adapted = await app.adaptAfterMissedSessions(input);
			if (!adapted.ok)
				return err(`Couldn't complete the plan review. ${adapted.error} Refresh and try again.`);

			const refreshed = await app.coachOverview();
			if (!refreshed.ok)
				return err(
					`The review was saved, but Coach couldn't reload. Refresh to see the result. ${refreshed.error}`
				);
			if (!refreshed.value)
				return err('The review was saved, but the plan is no longer available. Refresh the page.');

			overview = refreshed.value;
			return adapted;
		} catch (error) {
			return err(
				`We couldn't finish the adaptation. Refresh the page and try again. ${
					error instanceof Error ? error.message : String(error)
				}`
			);
		}
	}
</script>

<section class="page-heading" aria-labelledby="page-title">
	<h1 id="page-title">Coach</h1>
	<p>Rule-based · not medical advice</p>
</section>

{#if state === 'loading'}
	<p role="status" aria-live="polite">Loading…</p>
{:else if state === 'error'}
	<p role="alert">{errorMessage}</p>
{:else if state === 'empty'}
	<section class="empty" aria-labelledby="empty-heading">
		<h2 id="empty-heading">New plan</h2>
		{#if resetMessage}<p role="status">{resetMessage}</p>{/if}
		{#if historyError}
			<p role="alert">{historyError}</p>
		{/if}
		{#if suggestionError}
			<p role="alert">{suggestionError}</p>
		{/if}
		{#if suggestedDays}
			<CreatePlan
				create={createPlan}
				preview={previewPlan}
				{history}
				suggested={suggestedDays}
				{createGoal}
				{previewGoal}
				goalTemplates={goalTemplates}
			/>
		{:else}
			<p role="status">Loading…</p>
		{/if}
	</section>
{:else if overview && climb}
	<section class="road-ahead" aria-labelledby="climb-heading">
		<div class="climb-head">
			<div>
				<h2 id="climb-heading">{climbHeading}</h2>
				<p class="goal">
					{goalCountdown(overview.plan.goal, overview.decision.date)} · {overview.plan.goal.date}
				</p>
			</div>
			<KilometreStone
				days={climb.daysToGoal}
				week={here?.number ?? null}
				weeks={climb.weeks.length}
				ramp={stoneRamp}
				cap={`${overview.plan.goal.priority} goal`}
			/>
		</div>
		<SeasonClimb
			weeks={climb.weeks}
			current={climb.current}
			goalLabel={`${overview.plan.goal.name} on ${overview.plan.goal.date}`}
		/>
	</section>
	<CoachToday decision={overview.decision} {openSession} {workout} />
	{#if launchError}<p role="alert">{launchError}</p>{/if}
	{#if goalDirected}
		<GoalWarnings
			view={goalWarnings}
			checking={goalWarningsChecking}
			error={goalWarningsError}
			recheck={recheckGoalWarnings}
		/>
	{:else if report}
		<RoadReport {report} />
	{/if}
	{#if inputs}
		<WellnessCheckIn current={inputs.wellness} save={saveWellness} />
	{:else if inputsError}
		<p role="alert">{inputsError}</p>
	{/if}
	<section aria-labelledby="week-heading">
		<h2 id="week-heading">This week</h2>
		{#if week}
			<PlanWeek {week} heading="Planned and done" />
		{:else if weekError}
			<p role="alert">{weekError}</p>
		{:else}
			<p role="status">Loading…</p>
		{/if}
		<p><a href={resolve('/calendar')}>Calendar</a></p>
	</section>
	<section class="summary" aria-labelledby="summary-heading">
		<h2 id="summary-heading">Where you stand</h2>
		<p class="sentence">{coachSentence(form?.tsb ?? null, overview.decision.session)}</p>
		<FormTiles {form} />
		{#if aerobic.length}
			<dl class="aerobic">
				{#each aerobic as { sport, signals } (sport)}
					{#if signals.offsets.length}
						<div>
							<dt>{sportLabel(sport)} heart rate vs usual</dt>
							<dd class="value">{signed(signals.offsets[0].bpm)}</dd>
							{#if signals.raised}<dd>Last 3 at least 5 bpm above</dd>{/if}
						</div>
					{/if}
					{#if signals.decoupling}
						<div>
							<dt>{sportLabel(sport)} decoupling</dt>
							<dd class="value">{signals.decoupling.percent}%</dd>
							<dd>
								{new Date(signals.decoupling.at).toISOString().slice(0, 10)} · {longDuration(
									signals.decoupling.durationMinutes
								)} · {signals.decoupling.underMark ? 'under 5%' : '5% or more'}
							</dd>
						</div>
					{/if}
				{/each}
			</dl>
		{/if}
		{#each moved as item (item.sport)}
			<p class="estimates">
				<a href={resolve('/athlete')} on:click={() => (selectedSport.id = item.sport)}>
					New estimate: {item.text}
				</a>
			</p>
		{/each}
	</section>
	<h2 class="tools-heading">Plan tools</h2>
	<!-- Built only while open, so the page does not run the planner for a closed form. -->
	<details class="more" bind:open={changing}>
		<summary>Change goal or days</summary>
		{#if changing}
			{#key overview.plan.id}
				<CreatePlan
					create={replacePlan}
					preview={previewPlan}
					{history}
					current={overview.plan}
					{createGoal}
					{previewGoal}
					goalTemplates={goalTemplates}
				/>
			{/key}
		{/if}
	</details>
	<details class="more">
		<summary>{goalDirected ? 'Recording coverage' : 'Missed sessions'}</summary>
		{#if !goalDirected}
			<ConfirmMissedSessions
				plan={overview.plan}
				audit={overview.audit}
				today={overview.decision.date}
				adapt={adaptMissedSessions}
			/>
		{/if}
		{#if inputs}
			<RecordingCoverage
				current={inputs.coverage}
				today={overview.decision.date}
				save={saveCoverage}
			/>
		{/if}
	</details>
	<details class="more">
		<summary>Full plan</summary>
		<PlanView plan={overview.plan} audit={overview.audit} />
	</details>
	<details class="more">
		<summary>Reset coaching plan</summary>
		<ResetPlan {resetPlan} />
	</details>
{/if}

<details class="more">
	<summary>Ramp test</summary>
	<RampTestPreview />
</details>

<p class="advisor"><a href={resolve('/chat')}>AI advisor</a> (read-only)</p>

<style>
	.aerobic {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
		gap: 0.75rem;
		margin: 0.75rem 0 0;
	}
	.aerobic div {
		padding: 0.75rem 1rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 8px;
	}
	.aerobic dt {
		font-weight: 650;
		color: var(--color-muted);
	}
	.aerobic dd {
		margin: 0;
	}
	.aerobic .value {
		font-size: 1.4rem;
		font-weight: 700;
	}
	.page-heading {
		max-width: 62ch;
	}
	.page-heading p {
		margin: 0.3rem 0 0;
		color: var(--color-muted);
		font-size: 0.95rem;
	}
	.empty {
		margin-top: 2rem;
		padding: 1.25rem 0;
		border-block: 1px solid var(--color-rule);
	}
	.empty h2 {
		font-size: clamp(1.35rem, 3.5vw, 1.8rem);
	}
	.road-ahead {
		margin-top: 1.25rem;
		padding: 1rem clamp(0.75rem, 3vw, 1.5rem) 0.75rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 16px;
	}
	.climb-head {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 1rem;
	}
	.climb-head h2 {
		font-size: clamp(1.35rem, 4vw, 1.9rem);
		line-height: 1.1;
		margin: 0.15rem 0 0.35rem;
		max-width: 24ch;
	}
	.goal {
		font-weight: 600;
		margin: 0;
	}
	.sentence {
		font-size: 1.1rem;
		font-weight: 600;
		margin: 0.5rem 0 0.25rem;
	}
	.tools-heading {
		margin: 2rem 0 0;
		font-size: 1.15rem;
	}
	.more {
		margin-top: 0.75rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--color-rule);
	}
	.more summary {
		/* Keep display: list-item so the open/closed marker stays visible. */
		padding-block: 0.6rem;
		font-weight: 600;
		cursor: pointer;
	}
	.advisor {
		margin-top: 1.5rem;
		padding-top: 0.75rem;
		border-top: 1px solid var(--color-rule);
		max-width: 65ch;
	}
</style>
