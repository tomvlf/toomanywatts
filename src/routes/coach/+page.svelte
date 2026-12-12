<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import ChatPanel from '$lib/contexts/ai-chat/ui/ChatPanel.svelte';
	import type { CoachOverviewDto, GeneratePlanInput } from '$lib/contexts/coaching/application/dto';
	import type {
		AdaptAfterMissedSessionsInput,
		AdaptAfterMissedSessionsResult
	} from '$lib/contexts/coaching/application/use-cases/AdaptAfterMissedSessions';
	import { planningEvidenceFor } from '$lib/contexts/coaching/application/queries/planning-history';
	import type { PlanningEvidence } from '$lib/contexts/coaching/application/dto';
	import CoachToday from '$lib/contexts/coaching/ui/CoachToday.svelte';
	import ConfirmMissedSessions from '$lib/contexts/coaching/ui/ConfirmMissedSessions.svelte';
	import CreatePlan from '$lib/contexts/coaching/ui/CreatePlan.svelte';
	import PlanView from '$lib/contexts/coaching/ui/PlanView.svelte';
	import RampTestPreview from '$lib/contexts/coaching/ui/RampTestPreview.svelte';
	import RecordingCoverage from '$lib/contexts/analysis/ui/RecordingCoverage.svelte';
	import WellnessCheckIn from '$lib/contexts/analysis/ui/WellnessCheckIn.svelte';
	import type {
		RecordingCoverage as Coverage,
		WellnessCheckIn as CheckIn
	} from '$lib/contexts/analysis/application/dto';
	import type { WellnessAnswers } from '$lib/contexts/analysis/application/use-cases/monitoring/RecordWellnessCheckIn';
	import { application, send } from '$lib/composition';
	import { err, ok, type Result } from '$lib/shared-kernel/types';

	// Only a successful lookup without a plan is an empty state. A failed read needs its own message.
	let state: 'loading' | 'empty' | 'ready' | 'error' = 'loading';
	let overview: CoachOverviewDto | null = null;
	let errorMessage = '';
	let launchError = '';
	// Inputs load separately: a failed read hides the forms but never blocks today's decision.
	let inputs: { wellness: CheckIn | null; coverage: Coverage | null } | null = null;
	let inputsError = '';
	// Saved history prefill's the create form's advisory preview; generation re-reads it at submit.
	let history: readonly PlanningEvidence[] | null = null;
	let historyError = '';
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

	/** Load one deterministic overview for the day and plan views, independently of advisory chat. */
	onMount(() => {
		// The local read may finish after navigation; ignore its outcome once this view is gone.
		let active = true;
		void application()
			.then((app) => app.coachOverview())
			.then((result) => {
				if (!active) return;
				if (!result.ok) {
					errorMessage = result.error;
					state = 'error';
				} else if (!result.value) {
					state = 'empty';
				} else {
					overview = result.value;
					state = 'ready';
				}
			})
			.catch((error: unknown) => {
				if (!active) return;
				errorMessage = String(error);
				state = 'error';
			});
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
			overview = refreshed.value;
			state = 'ready';
		} catch (cause) {
			errorMessage = `Your plan was saved. Refresh to see it. ${String(cause)}`;
			state = 'error';
		}
		return ok(undefined);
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

<svelte:head>
	<title>Coach | Too Many Watts</title>
</svelte:head>

<section class="page-heading" aria-labelledby="page-title">
	<h1 id="page-title">Coach</h1>
	<p>Deterministic training guidance, grounded in your saved plan and local evidence.</p>
	<p class="limit">Coaching is not medical advice.</p>
</section>

{#if state === 'loading'}
	<p role="status" aria-live="polite">Loading your saved plan...</p>
{:else if state === 'error'}
	<p role="alert">Could not load coaching data: {errorMessage}</p>
{:else if state === 'empty'}
	<section class="empty" aria-labelledby="empty-heading">
		<h2 id="empty-heading">No saved plan yet</h2>
		{#if historyError}
			<p role="alert">
				Couldn't read your saved riding history: {historyError} The form assumes none until it can be
				read.
			</p>
		{/if}
		<CreatePlan
			create={createPlan}
			history={history ? planningEvidenceFor(history, 'ride', 'powerTSS') : null}
		/>
	</section>
{:else if overview}
	<CoachToday decision={overview.decision} {openSession} {workout} />
	{#if launchError}<p role="alert">{launchError}</p>{/if}
	{#if inputs}
		<WellnessCheckIn current={inputs.wellness} save={saveWellness} />
	{:else if inputsError}
		<p role="alert">Couldn't load your check-in. {inputsError}</p>
	{/if}
	<ConfirmMissedSessions
		plan={overview.plan}
		audit={overview.audit}
		today={overview.decision.date}
		adapt={adaptMissedSessions}
	/>
	{#if inputs}
		<RecordingCoverage
			current={inputs.coverage}
			today={overview.decision.date}
			save={saveCoverage}
		/>
	{/if}
	<PlanView plan={overview.plan} audit={overview.audit} />
{/if}

<RampTestPreview />

<section class="advisor" aria-labelledby="advisor-heading">
	<h2 id="advisor-heading">Optional AI advisor</h2>
	<p>
		The AI advisor is separate from the deterministic coach. It can discuss your question but cannot
		change plans, targets, or workouts.
	</p>
	<ChatPanel {send} />
</section>

<style>
	.page-heading {
		max-width: 62ch;
	}
	.page-heading p {
		margin: 0.4rem 0;
	}
	.limit {
		color: #455777;
		font-size: 0.95rem;
	}
	.empty {
		margin-top: 2rem;
		padding: 1.25rem 0;
		border-block: 1px solid #b7c8dc;
	}
	.empty h2,
	.advisor h2 {
		font-size: clamp(1.35rem, 3.5vw, 1.8rem);
	}
	.advisor p {
		max-width: 65ch;
	}
	.advisor {
		margin-top: 3rem;
		padding-top: 1.25rem;
		border-top: 1px solid #b7c8dc;
	}
</style>
