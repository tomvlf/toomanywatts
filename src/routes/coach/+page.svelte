<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { phrase } from '$lib/ui/phrases';
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import type { CoachOverviewDto, GeneratePlanInput } from '$lib/contexts/coaching/application/dto';
	import type {
		AdaptAfterMissedSessionsInput,
		AdaptAfterMissedSessionsResult
	} from '$lib/contexts/coaching/application/use-cases/AdaptAfterMissedSessions';
	import type { PlanningEvidence } from '$lib/contexts/coaching/application/dto';
	import type { GoalWarningsDto } from '$lib/contexts/coaching/application/queries/goal-warnings';
	import RoutePicker from '$lib/contexts/outdoor/ui/routes/RoutePicker.svelte';
	import PlanSetup from '$lib/contexts/coaching/ui/PlanSetup.svelte';
	import type { GoalPlanFormInput, GoalTemplate } from '$lib/contexts/coaching/application/dto';
	import { planSportOptions } from '$lib/contexts/coaching/ui/plan-sports';
	import RecordingCoverage from '$lib/contexts/analysis/ui/RecordingCoverage.svelte';
	import WellnessCheckIn from '$lib/contexts/analysis/ui/WellnessCheckIn.svelte';
	import type {
		RecordingCoverage as Coverage,
		WellnessCheckIn as CheckIn
	} from '$lib/contexts/analysis/application/dto';
	import type { WellnessAnswers } from '$lib/contexts/analysis/application/use-cases/monitoring/RecordWellnessCheckIn';
	import { application, bus, selectedSport } from '$lib/composition';
	import { err, ok, type Result } from '$lib/shared-kernel/types';
	import CoachRoad from '$lib/contexts/coaching/ui/road/CoachRoad.svelte';
	import Sheet from '$lib/ui/Sheet.svelte';
	import CoachIcon from '$lib/contexts/coaching/ui/road/CoachIcon.svelte';
	import PlanView from '$lib/contexts/coaching/ui/PlanView.svelte';
	import GoalWarnings from '$lib/contexts/coaching/ui/GoalWarnings.svelte';
	import RoadReport from '$lib/contexts/coaching/ui/RoadReport.svelte';
	import ConfirmMissedSessions from '$lib/contexts/coaching/ui/ConfirmMissedSessions.svelte';
	import ResetPlan from '$lib/contexts/coaching/ui/ResetPlan.svelte';
	import { roadReport } from '$lib/contexts/coaching/application/queries/road-report';
	import {
		dayNote,
		dayReasons,
		type CoachDay
	} from '$lib/contexts/coaching/application/queries/coach-day';
	import AthleteSignals from '$lib/contexts/coaching/ui/AthleteSignals.svelte';
	import FormFacts from '$lib/contexts/coaching/ui/road/FormFacts.svelte';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import { planArt } from '$lib/contexts/coaching/ui/posters/poster';
	import { NO_SIGNALS, readSignals, type PlanSignals } from './signals';
	import { plannedWorkoutReader, workoutTitles } from '$lib/planned-workout';
	import { onNewDay } from '../new-day';
	import { plannedSessionDestination } from '../pool/navigation';
	import { messages } from '$lib/contexts/coaching/ui/messages';

	/** The active locale's words; the layout re-mounts this page on a language switch. */
	const m = messages();

	// Only a successful lookup without a plan is an empty state. A failed read needs its own message.
	let status = $state<'loading' | 'empty' | 'ready' | 'error'>('loading');
	/** The plan with the coach's decision for today; null while it is read. */
	let overview = $state.raw<CoachOverviewDto | null>(null);
	/** Goes up when the plan is replaced; older answers are then ignored. */
	let overviewVersion = 0;
	/** What was removed, in words. */
	let resetMessage = $state('');
	/** Why the plan could not be read, in words. */
	let errorMessage = $state('');
	/** Why the recorder could not be opened, in words. */
	let launchError = $state('');
	// Inputs load separately: a failed read hides the forms but never blocks today's decision.
	let inputs = $state.raw<{ wellness: CheckIn | null; coverage: Coverage | null } | null>(null);
	/** Why the check-in could not be read, in words. */
	let inputsError = $state('');
	// Saved history feeds the setup's preview; generation re-reads it at submit.
	let history = $state.raw<readonly PlanningEvidence[] | null>(null);
	/** Why earlier training could not be read, in words. */
	let historyError = $state('');
	// Undefined until read, so the first plan's setup starts from your usual days.
	let suggestedDays = $state.raw<GeneratePlanInput['availability']>();
	/** Why the usual training days could not be found, in words. */
	let suggestionError = $state('');
	// Form, heart rate and threshold estimates load beside the overview; a failure says so.
	let signals = $state.raw<PlanSignals>(NO_SIGNALS);
	/** The coach's warnings about a goal plan. */
	let goalWarnings = $state.raw<GoalWarningsDto | null>(null);
	/** True while those warnings are being worked out. */
	let goalWarningsChecking = $state(false);
	/** Why the warnings could not be worked out, in words. */
	let goalWarningsError = $state('');
	/** The number of the newest question; older answers are ignored. */
	let goalWarningsRequest = 0;
	/** Owner-approved goal templates; the plan setup shows a poster for each. */
	let goalTemplates = $state.raw<readonly GoalTemplate[]>([]);
	/** The day on the road with the activities behind it; read again for every overview. */
	let day = $state.raw<CoachDay | null>(null);
	/** Why today could not be read, in words. */
	let dayError = $state('');
	/** The number of the newest reading; older answers are ignored. */
	let dayRequest = 0;
	/** Focus the road's heading once it exists after a save (the overview load is async). */
	let focusRoad = $state(false);
	/** Which sheet is open on the Coach page. */
	let coachSheet = $state<'feel' | 'why' | 'plan' | null>(null);
	/** Which row of "Your plan" is open below it; sheets stack, closing one shows the one below. */
	let planSheet = $state<'weeks' | 'checks' | 'heart' | 'coverage' | 'missed' | 'reset' | null>(
		null
	);
	/** The sheet another page asked for, opened once the plan shows; goal plans have none. */
	let asked = page.state.coachSheet;
	/** The route that the Routes page asked to make a goal of; the setup opens with it. */
	let askedRoute = $state.raw(page.state.goalRoute ?? null);
	/** Opens the sheet that another page asked for. */
	function openAsked() {
		if (asked && !goalDirected) {
			coachSheet = 'plan';
			planSheet = asked;
		}
		asked = undefined;
	}
	// The season as a climb; legacy keeps its road report, goal plans get warning-only checks.
	const goalDirected = $derived(overview?.plan.planningMode === 'goal-directed');
	$effect(() => {
		if (overview && day) untrack(openAsked);
	});
	/** How the plan goes, for a plan without an event. */
	const report = $derived(
		overview && !goalDirected ? roadReport(overview.plan, overview.audit) : null
	);
	/** Reads form, heart rate and estimates. */
	async function loadSignals(value: CoachOverviewDto | null) {
		if (!value) return;
		const read = await readSignals(await application(), value.plan);
		if (overview?.plan.id === value.plan.id) signals = read;
	}
	// Everything that follows the plan is read again when the plan is, and only then.
	$effect(() => {
		const value = overview;
		untrack(() => {
			void loadSignals(value).catch(() => {
				// The app did not start; the overview's own read reports that.
			});
			// Evaluate once per plan id, revision and day (the use case de-duplicates);
			// the GoalWarningsEvaluated subscription below re-reads the newest after a check-in.
			void loadGoalWarnings(value);
			void loadDay(value);
		});
	});

	/** Read the road for an overview; a newer overview makes an older read's outcome void. */
	async function loadDay(value: CoachOverviewDto | null) {
		const request = ++dayRequest;
		if (!value) {
			day = null;
			dayError = '';
			return;
		}
		try {
			const read = await (await application()).coachRoad(value);
			if (request !== dayRequest) return;
			if (read.ok) day = read.value;
			dayError = read.ok ? '' : read.error;
		} catch (error) {
			if (request === dayRequest) dayError = String(error);
		}
	}
	// After a save, focus the road's heading once the road and its overview exist.
	$effect(() => {
		if (focusRoad && day && road) untrack(focusSavedRoad);
	});
	/** Gives the road the keyboard after a save. */
	function focusSavedRoad() {
		focusRoad = false;
		road?.focusHeading();
	}

	// Bleed on when the road shows, off while the setup page is open.
	$effect(() => {
		const bleed = status === 'ready' && !!day && !changing;
		untrack(() => setBleed(bleed));
	});

	// Determine the art for the road from the plan's goal template.
	const art = $derived(overview ? planArt(goalTemplates, overview.plan) : 'fitness');

	// An unread refresh leaves the last road in place and says so on the card.
	const note = $derived(
		day &&
			dayNote(day, {
				checkIn: inputs?.wellness ?? null,
				goalWarnings: goalWarnings?.warnings ?? [],
				checksFailed: goalDirected && goalWarningsError !== '',
				launchError: launchError || dayError
			})
	);
	/** The reasons behind today, in words. */
	const whyReasons = $derived(day ? dayReasons(day) : []);

	// Opening a planned workout also stores a library copy, so it can be ridden offline later.
	const readWorkout = plannedWorkoutReader();

	/** Opens the recorder with a planned workout. */
	async function openSession(planId: string, plannedSessionId: string) {
		launchError = '';
		try {
			const destination = plannedSessionDestination(overview?.plan, planId, plannedSessionId);
			const state = { plannedSession: { planId, plannedSessionId } };
			await (destination.kind === 'pool'
				? goto(resolve('/pool/[id]', { id: destination.workoutId }), { state })
				: goto(resolve('/player'), { state }));
		} catch (error) {
			launchError = m.error_recorder(String(error));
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
			if (evaluate) {
				// Ensure an audit exists for this plan, revision and day. A replay
				// returns the original row, so what the page shows always comes from
				// the newest read below, never from the replayed one (plan 4.5).
				const evaluated = await app.evaluateGoalWarnings(value.plan.id, manual);
				if (
					request !== goalWarningsRequest ||
					overview?.plan.id !== value.plan.id ||
					overview.plan.revision !== value.plan.revision
				)
					return;
				if (!evaluated.ok) {
					goalWarningsError = evaluated.error;
					return;
				}
			}
			const result = await app.readGoalWarnings(value.plan.id, value.plan.revision);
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

	/** Works out the warnings again, because the athlete asked. */
	const recheckGoalWarnings = () => {
		// The explicit recheck button always appends a fresh audit; page visits
		// de-duplicate on the plan revision and local day.
		if (overview) void loadGoalWarnings(overview, true, true);
	};

	/** Load one deterministic overview for the day and plan views, independently of advisory chat. */
	onMount(() => {
		// Who is on the road: only for the drawing, so a failed read changes nothing.
		void application()
			.then((app) => app.bodyChoice.read())
			.then((choice) => {
				if (choice.ok && choice.value) who = choice.value;
			})
			.catch(() => {});
		// The local read may finish after navigation; ignore its outcome once this view is gone.
		let active = true;
		// One read at a time; a change during a read asks for one more, so the last read wins.
		let reading = false;
		let again = false;
		/** Reads the plan; a change during the reading makes it read once more. */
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
						status = 'error';
					} else if (!result.value) {
						status = 'empty';
					} else {
						overview = result.value;
						status = 'ready';
					}
				} while (active && again);
			} catch (error: unknown) {
				if (!active) return;
				errorMessage = String(error);
				status = 'error';
			} finally {
				reading = false;
			}
		};
		void readOverview();
		/** Reads the check-in and since when everything was recorded. */
		const readInputs = () =>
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
		// A session saved just before opening Coach is still being reviewed in the background:
		// show the revised plan once that review, its checks or its replan are committed.
		const planChanged = () => {
			if (active && status !== 'error') void readOverview();
		};
		const unsubscribe = [
			onNewDay(() => {
				planChanged();
				readInputs();
			}),
			bus.on('SessionReviewed', planChanged),
			bus.on('PlanAdapted', planChanged),
			bus.on('PlanEvidenceRefreshed', planChanged),
			bus.on('PlanReplanned', planChanged),
			bus.on('PlanRevised', planChanged),
			bus.on('GoalWarningsEvaluated', ({ planId, revision }) => {
				if (active && overview?.plan.id === planId && overview.plan.revision === revision)
					void loadGoalWarnings(overview, false);
			})
		];
		readInputs();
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
		void application()
			.then((app) => {
				if (active) goalTemplates = app.goalTemplates();
			})
			.catch((error: unknown) => {
				if (active) suggestionError = String(error);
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
			setBleed(false);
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
			else launchError = m.error_reload_after_save;
			// The note reads today's check-in from inputs: refresh them or it keeps
			// the pre-save values.
			const inputs2 = await app.readAthleteInputs();
			if (inputs2.ok) inputs = inputs2.value;
			return saved;
		} catch (error) {
			return err(error instanceof Error ? error.message : String(error));
		}
	}
	/** Saves how the athlete feels. */
	const saveWellness = (answers: WellnessAnswers) =>
		saveInput((app) => app.checkInWellness(answers));
	/** Saves since when every session is in the app. */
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
	 * Display the plan that was just saved. If only this refresh fails, show a load error
	 * instead of leaving the setup open for a second try.
	 */
	async function showSavedPlan(): Promise<void> {
		try {
			const refreshed = await (await application()).coachOverview();
			if (!refreshed.ok || !refreshed.value)
				throw new Error(refreshed.ok ? 'The saved plan was not found.' : refreshed.error);
			overviewVersion += 1;
			overview = refreshed.value;
			resetMessage = '';
			changing = false;
			askedRoute = null;
			status = 'ready';
			// The setup is gone, and the focus with it: the effect above brings
			// the new road's heading into view once the road has rendered.
			focusRoad = true;
		} catch (cause) {
			errorMessage = m.error_saved_refresh(String(cause));
			status = 'error';
		}
	}

	/** Create a plan without an event, then show it. */
	async function createPlan(input: GeneratePlanInput): Promise<Result<void>> {
		const created = await (await application()).generatePlan(input);
		if (!created.ok) return err(m.error_create_plan(created.error));
		await showSavedPlan();
		return ok(undefined);
	}

	/** How long one of the athlete's own routes takes them, and what it asks. */
	async function estimateRoute(id: string) {
		return (await application()).estimateGoalRoute(id);
	}

	/** Save the FTP or weight that such an estimate still needs, from today on. */
	async function saveRider(field: 'ftp' | 'weight', value: number) {
		return (await application()).editThreshold({
			sport: 'ride',
			effectiveFrom: new Date(Date.now()).toISOString().slice(0, 10),
			field: field === 'ftp' ? 'ftp' : 'weightKg',
			value
		});
	}

	/** Preview an event's plan: a read-only assessment and the weeks it would save. */
	async function previewGoal(input: GoalPlanFormInput) {
		return (await application()).previewGoalPlan(input);
	}

	/** Create an event's plan, then show it like any other. */
	async function createGoal(input: GoalPlanFormInput): Promise<Result<string>> {
		const created = await (await application()).createGoalPlan(input);
		if (!created.ok) return err(m.error_create_plan(created.error));
		await showSavedPlan();
		return created;
	}

	/** Removes the plan after the athlete typed the confirmation. */
	async function resetPlan(confirmation: string): Promise<Result<number>> {
		try {
			const result = await (await application()).resetCoachingPlan(confirmation);
			if (!result.ok) return result;
			overviewVersion += 1;
			overview = null;
			signals = NO_SIGNALS;
			changing = false;
			launchError = '';
			errorMessage = '';
			resetMessage = m.plans_removed(result.value);
			status = 'empty';
			return result;
		} catch (error) {
			return err(m.error_reset(error instanceof Error ? error.message : String(error)));
		}
	}

	/**
	 * The change setup is open; it closes once a replacement plan is saved. The earlier plan
	 * and its history stay saved; the coach always shows the newest plan.
	 */
	let changing = $state(page.state.goalRoute != null);
	/** The road on the page. */
	let road = $state<CoachRoad>();
	/** Who is on the road, as chosen on the Athlete page. */
	let who = $state<'man' | 'woman'>('man');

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
			if (!adapted.ok) return err(m.error_review(adapted.error));

			const refreshed = await app.coachOverview();
			if (!refreshed.ok) return err(m.error_review_reload(refreshed.error));
			if (!refreshed.value) return err(m.error_review_gone);

			overview = refreshed.value;
			return adapted;
		} catch (error) {
			return err(m.error_adaptation(error instanceof Error ? error.message : String(error)));
		}
	}
</script>

<h1 class="visually-hidden">{m.coach}</h1>

{#snippet routes({
	chosen,
	busy,
	pick
}: {
	chosen: string | null;
	busy: boolean;
	pick: (id: string) => void;
})}
	<RoutePicker {chosen} disabled={busy} onpick={pick} />
{/snippet}

{#if status === 'loading'}
	<p role="status" aria-live="polite">{m.loading}</p>
{:else if status === 'error'}
	<p role="alert">{phrase(errorMessage)}</p>
{:else if status === 'empty'}
	<section class="empty" aria-labelledby="empty-heading">
		<h2 id="empty-heading" class="visually-hidden">{m.new_plan}</h2>
		{#if resetMessage}<p role="status">{resetMessage}</p>{/if}
		{#if historyError}
			<p role="alert">{phrase(historyError)}</p>
		{/if}
		{#if suggestionError}
			<p role="alert">{phrase(suggestionError)}</p>
		{/if}
		{#if suggestedDays && goalTemplates.length}
			<PlanSetup
				create={createPlan}
				preview={previewPlan}
				{createGoal}
				{previewGoal}
				{goalTemplates}
				{estimateRoute}
				{who}
				{saveRider}
				{routes}
				route={askedRoute}
				{history}
				suggested={suggestedDays}
			/>
		{:else}
			<p role="status">{m.loading}</p>
		{/if}
	</section>
{:else if overview && changing}
	<section class="changing" aria-labelledby="changing-heading">
		<h2 id="changing-heading" class="visually-hidden">{m.change_goal_days}</h2>
		<button
			class="row back"
			onclick={() => {
				changing = false;
				askedRoute = null;
			}}
		>
			<CoachIcon name="back" size={20} />
			<b>{m.back}</b>
		</button>
		{#key overview.plan.id}
			<PlanSetup
				create={createPlan}
				preview={previewPlan}
				{createGoal}
				{previewGoal}
				{goalTemplates}
				{estimateRoute}
				{who}
				{saveRider}
				{routes}
				route={askedRoute}
				{history}
				current={overview.plan}
			/>
		{/key}
	</section>
{:else if overview && day}
	{const { card } = $derived(day.road)}
	<CoachRoad
		bind:this={road}
		overview={day.road}
		{art}
		{note}
		{who}
		form={signals.form}
		{readWorkout}
		onStart={() => overview && card.sessionId && openSession(overview.plan.id, card.sessionId)}
		onSeeRide={() => card.recordingId && goto(resolve('/activity/[id]', { id: card.recordingId }))}
		onOpenWorkout={() => card.workoutId && goto(resolve('/workout/[id]', { id: card.workoutId }))}
		onNewGoal={() => (changing = true)}
		onPlan={() => (coachSheet = 'plan')}
		onFeel={() => (coachSheet = 'feel')}
		onWhy={() => (coachSheet = 'why')}
	/>
	{#if coachSheet === 'feel'}
		<Sheet title={m.how_feel} open={coachSheet === 'feel'} onclose={() => (coachSheet = null)}>
			{#if inputs}
				<WellnessCheckIn
					current={inputs.wellness}
					save={saveWellness}
					onsaved={() => (coachSheet = null)}
				/>
			{:else}
				<p role="alert">{phrase(inputsError || m.loading)}</p>
			{/if}
		</Sheet>
	{:else if coachSheet === 'why'}
		<Sheet title={m.why_this_day} open={coachSheet === 'why'} onclose={() => (coachSheet = null)}>
			<ul class="rows">
				{#each whyReasons as reason (reason.text)}
					<li class="row">{reason.text}</li>
				{/each}
			</ul>
		</Sheet>
	{:else if coachSheet === 'plan'}
		<Sheet
			title={m.your_plan}
			open={coachSheet === 'plan'}
			onclose={() => {
				coachSheet = null;
				planSheet = null;
			}}
		>
			{#if signals.formError}
				<p role="alert">{phrase(signals.formError)}</p>
			{:else if signals.form}
				<FormFacts form={signals.form} />
			{/if}
			<div class="rows">
				<button
					class="row"
					onclick={() => {
						coachSheet = null;
						planSheet = null;
						changing = true;
					}}
				>
					<b>{m.change_goal_days}</b>
				</button>
				<button class="row" onclick={() => (planSheet = 'weeks')}>
					<b>{m.all_weeks(overview?.plan.weeks.length ?? 0)}</b>
				</button>
				<button class="row" onclick={() => (planSheet = 'checks')}>
					<b>{m.checks}</b>
				</button>
				<button class="row" onclick={() => (planSheet = 'heart')}>
					<b>{m.heart_rate}</b>
				</button>
				<button class="row" onclick={() => (planSheet = 'coverage')}>
					<b>{m.recording_coverage}</b>
				</button>
				{#if !goalDirected}
					<button class="row" onclick={() => (planSheet = 'missed')}>
						<b>{m.missed_sessions}</b>
					</button>
				{/if}
				<button class="row" onclick={() => (planSheet = 'reset')}>
					<b>{m.reset_plan}</b>
				</button>
			</div>
		</Sheet>
		{#if planSheet === 'weeks' && overview}
			<Sheet
				title={m.all_weeks(overview.plan.weeks.length)}
				open={true}
				onclose={() => (planSheet = null)}
			>
				{const ids = $derived(
					overview.plan.weeks.flatMap(({ sessions }) => sessions.map(({ workoutId }) => workoutId))
				)}
				{#await workoutTitles(ids).catch(() => null)}
					<PlanView plan={overview.plan} audit={overview.audit} />
				{:then titles}
					<PlanView plan={overview.plan} audit={overview.audit} {titles} />
				{/await}
			</Sheet>
		{:else if planSheet === 'checks' && overview}
			<Sheet title={m.checks} open={true} onclose={() => (planSheet = null)}>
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
			</Sheet>
		{:else if planSheet === 'heart'}
			<Sheet title={m.heart_rate} open={true} onclose={() => (planSheet = null)}>
				{#if signals.heartError}<p role="alert">{phrase(signals.heartError)}</p>{/if}
				{#if !signals.heartError || signals.aerobic.length || signals.moved.length}
					<AthleteSignals
						aerobic={signals.aerobic}
						moved={signals.moved}
						onestimate={(sport) => (selectedSport.id = sport)}
					/>
				{/if}
			</Sheet>
		{:else if planSheet === 'coverage' && overview}
			<Sheet title={m.recording_coverage} open={true} onclose={() => (planSheet = null)}>
				{#if inputs}
					<RecordingCoverage
						current={inputs.coverage}
						today={overview.decision.date}
						save={saveCoverage}
					/>
				{:else}
					<p role="alert">{phrase(inputsError || m.loading)}</p>
				{/if}
			</Sheet>
		{:else if planSheet === 'missed' && overview}
			<Sheet title={m.missed_sessions} open={true} onclose={() => (planSheet = null)}>
				<ConfirmMissedSessions
					plan={overview.plan}
					audit={overview.audit}
					today={overview.decision.date}
					adapt={adaptMissedSessions}
				/>
			</Sheet>
		{:else if planSheet === 'reset'}
			<Sheet title={m.reset_plan} open={true} onclose={() => (planSheet = null)}>
				<ResetPlan {resetPlan} />
			</Sheet>
		{/if}
	{/if}
{:else if overview && dayError}
	<p role="alert">{phrase(dayError)}</p>
{:else if overview}
	<p role="status">{m.loading}</p>
{/if}

<style>
	.empty {
		margin-top: 1.25rem;
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.rows {
		display: grid;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		min-height: 56px;
		border-radius: 0;
		border-top: 1px solid var(--color-border);
		background: none;
		color: inherit;
		border-left: 0;
		border-right: 0;
		border-bottom: 0;
		cursor: pointer;
		text-align: left;
		padding: 0;
		list-style: none;
	}
	.row b {
		font-weight: 650;
	}
	.changing {
		margin-top: 1.25rem;
	}
	.back {
		border-top: 0;
		margin-bottom: 0.75rem;
	}
</style>
