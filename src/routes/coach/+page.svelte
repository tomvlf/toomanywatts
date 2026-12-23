<!-- SPDX-License-Identifier: Apache-2.0 -->
<script lang="ts">
	import { onMount, tick } from 'svelte';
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
	import PlanSetup from '$lib/contexts/coaching/ui/PlanSetup.svelte';
	import type { GoalPlanFormInput, GoalTemplate } from '$lib/contexts/coaching/application/dto';
	import { planSportOptions } from '$lib/contexts/coaching/ui/plan-sports';
	import PlanView from '$lib/contexts/coaching/ui/PlanView.svelte';
	import ResetPlan from '$lib/contexts/coaching/ui/ResetPlan.svelte';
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
	import { shiftDay } from '$lib/contexts/coaching/application/queries/plan-calendar';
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
	import CoachRoad from '$lib/contexts/coaching/ui/road/CoachRoad.svelte';
	import CoachSheet from '$lib/contexts/coaching/ui/road/CoachSheet.svelte';
	import { buildRoadOverview, type RoadOverview } from '$lib/contexts/coaching/application/queries/coach-road';
	import { coachNote, whyThisDay } from '$lib/contexts/coaching/application/queries/coach-note';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	import type { DoneActivity } from '$lib/contexts/coaching/domain/model';
	import type { PosterId } from '$lib/contexts/coaching/ui/posters/poster';
	import { posterFor, posterGoals } from '$lib/contexts/coaching/ui/posters/poster';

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
	// Saved history feeds the setup's preview; generation re-reads it at submit.
	let history: readonly PlanningEvidence[] | null = null;
	let historyError = '';
	// Undefined until read, so the first plan's setup starts from your usual days.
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
	/** Owner-approved goal templates; the plan setup shows a poster for each. */
	let goalTemplates: readonly GoalTemplate[] = [];
	/** The road overview for the Coach page; built when the plan calendar is loaded. */
	let roadOverview: RoadOverview | null = null;
	let roadOverviewError = '';
	/** All activities in the plan's date range, for the road's ridden times. */
	let allActivities: readonly DoneActivity[] = [];
	/** Which sheet is open on the Coach page. */
	let coachSheet: 'feel' | 'why' | 'plan' | null = null;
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

	/** Load the full plan calendar and build the road overview for the Coach page. */
	async function loadRoadOverview(value: CoachOverviewDto | null) {
		if (!value) {
			roadOverview = null;
			allActivities = [];
			return;
		}
		try {
			const app = await application();
			const plan = value.plan;
			const today = value.decision.date;
			// Read the calendar from the earlier of plan start and 30 days before today,
			// to the last week's end date. Split if longer than 400 days.
			const from = plan.startDate < shiftDay(today, -30) ? plan.startDate : shiftDay(today, -30);
			const lastWeek = plan.weeks[plan.weeks.length - 1];
			const to = lastWeek?.endDate ?? plan.goal.date;
			const days = Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);
			let activities: DoneActivity[] = [];
			if (days <= 400) {
				const calendar = await app.planCalendar(from, to);
				if (calendar.ok) {
					activities = calendar.value.weeks.flatMap((w) => w.days.flatMap((d) => d.activities));
				} else {
					roadOverviewError = calendar.error;
				}
			} else {
				// Split into two reads.
				const mid = shiftDay(from, 200);
				const [c1, c2] = await Promise.all([app.planCalendar(from, mid), app.planCalendar(shiftDay(mid, 1), to)]);
				if (c1.ok && c2.ok) {
					activities = [
						...c1.value.weeks.flatMap((w) => w.days.flatMap((d) => d.activities)),
						...c2.value.weeks.flatMap((w) => w.days.flatMap((d) => d.activities))
					];
				} else if (!c1.ok) {
					roadOverviewError = c1.error;
				} else if (!c2.ok) {
					roadOverviewError = c2.error;
				}
			}
			if (overview?.plan.id !== value.plan.id) return;
			allActivities = activities;

			// Build ridden-by-date map.
			const riddenByDate = new Map<string, number | null>();
			for (const activity of activities) {
				if (activity.simulated) continue;
				const existing = riddenByDate.get(activity.day);
				if (activity.durationMinutes != null) {
					riddenByDate.set(activity.day, (existing ?? 0) + activity.durationMinutes);
				} else if (existing === undefined) {
					riddenByDate.set(activity.day, null);
				}
			}

			// Build titles map from the workout catalog.
			const titles = new Map<string, string | null>();
			const workoutIds = new Set(plan.workoutIds);
			for (const week of plan.weeks) {
				for (const session of week.sessions) workoutIds.add(session.workoutId);
			}
			for (const id of workoutIds) {
				try {
					const result = await app.get(id);
					titles.set(id, result.ok ? result.value.name : null);
				} catch {
					titles.set(id, null);
				}
			}

			const overview_ = buildRoadOverview({
				plan,
				decision: value.decision,
				activities,
				riddenByDate,
				titles,
				sportLabel
			});
			roadOverview = overview_;
			roadOverviewError = '';
		} catch (error) {
			if (overview?.plan.id === value.plan.id) roadOverviewError = String(error);
		}
	}
	$: void loadRoadOverview(overview);

	// Bleed on when the road shows.
	$: setBleed(state === 'ready' && !!roadOverview);

	// Determine the art for the road from the plan's goal template.
	$: art = (() => {
		if (!overview) return 'fitness' as PosterId;
		const goals = posterGoals(goalTemplates);
		const found = posterFor(goals, overview.plan.goalTemplateId ?? '');
		return found?.art ?? (overview.plan.planningMode === 'goal-directed' ? ('gran-fondo' as PosterId) : ('fitness' as PosterId));
	})();

	// The note under today's card.
	$: note = (() => {
		if (!roadOverview || !overview) return null;
		const card = roadOverview.card;
		const stateMap: Record<string, 'ride' | 'done' | 'rest' | 'held' | 'not-started' | 'goal-day' | 'over'> = {
			'ride': 'ride',
			'done': 'done',
			'rest': 'rest',
			'held': 'held',
			'not-started': 'not-started',
			'goal-day': 'goal-day',
			'over': 'over'
		};
		return coachNote({
			state: stateMap[card.state] ?? 'rest',
			launchError: launchError || undefined,
			warnings: goalWarnings?.warnings ?? [],
			checkin: inputs?.wellness ? { soreness: inputs.wellness.soreness, wellness: null } : null,
			checkedInToday: false
		});
	})();

	// The reasons in "Why this day".
	$: whyReasons = (() => {
		if (!roadOverview || !overview) return [];
		const card = roadOverview.card;
		const currentWeek = roadOverview.current;
		const week = currentWeek !== null ? roadOverview.weeks[currentWeek] : null;
		const today = overview.decision.date;
		const todayDay = week?.days.find((d) => d.today);
		const session = todayDay?.session;
		const hardRidesInWeek = week?.days.filter((d) => d.session?.kind === 'hard').length ?? 0;
		return whyThisDay({
			state: card.state as 'ride' | 'done' | 'rest' | 'held' | 'not-started' | 'goal-day' | 'over',
			weekNumber: (currentWeek ?? 0) + 1,
			hardRidesInWeek,
			isHardSession: session?.kind === 'hard',
			isLongSession: session?.kind === 'long',
			plannedMinutes: session?.minutes ?? null,
			riddenMinutes: session?.done ?? null,
			todayWeekday: todayDay ? new Date(todayDay.date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }) : undefined,
			today
		});
	})();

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
				if (!active) return;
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
				if (active && overview?.plan.id === planId && overview.plan.revision === revision)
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
			state = 'ready';
			// The setup is gone, and the focus with it: bring the new plan into view.
			await tick();
			climbTitle?.focus({ preventScroll: true });
			climbTitle?.closest('section')?.scrollIntoView({ block: 'center' });
		} catch (cause) {
			errorMessage = `Your plan was saved. Refresh to see it. ${String(cause)}`;
			state = 'error';
		}
	}

	/** Create a plan without an event, then show it. */
	async function createPlan(input: GeneratePlanInput): Promise<Result<void>> {
		const created = await (await application()).generatePlan(input);
		if (!created.ok) return err(`Couldn't create a plan. ${created.error}`);
		await showSavedPlan();
		return ok(undefined);
	}

	/** Preview an event's plan: a read-only assessment and the weeks it would save. */
	async function previewGoal(input: GoalPlanFormInput) {
		return (await application()).previewGoalPlan(input);
	}

	/** Create an event's plan, then show it like any other. */
	async function createGoal(input: GoalPlanFormInput): Promise<Result<string>> {
		const created = await (await application()).createGoalPlan(input);
		if (!created.ok) return err(`Couldn't create a plan. ${created.error}`);
		await showSavedPlan();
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

	/**
	 * The change setup is open; it closes once a replacement plan is saved. The earlier plan
	 * and its history stay saved; the coach always shows the newest plan.
	 */
	let changing = false;
	let climbTitle: HTMLHeadingElement | undefined;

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
</section>

{#if state === 'loading'}
	<p role="status" aria-live="polite">Loading…</p>
{:else if state === 'error'}
	<p role="alert">{errorMessage}</p>
{:else if state === 'empty'}
	<section class="empty" aria-labelledby="empty-heading">
		<h2 id="empty-heading" class="visually-hidden">New plan</h2>
		{#if resetMessage}<p role="status">{resetMessage}</p>{/if}
		{#if historyError}
			<p role="alert">{historyError}</p>
		{/if}
		{#if suggestionError}
			<p role="alert">{suggestionError}</p>
		{/if}
		{#if suggestedDays && goalTemplates.length}
			<PlanSetup
				create={createPlan}
				preview={previewPlan}
				{createGoal}
				{previewGoal}
				{goalTemplates}
				{history}
				suggested={suggestedDays}
			/>
		{:else}
			<p role="status">Loading…</p>
		{/if}
	</section>
{:else if overview && roadOverview}
	<CoachRoad
		overview={roadOverview}
		{art}
		{goalTemplates}
		{note}
		onStart={() => overview && openSession(overview.plan.id, overview.decision.session?.id ?? '')}
		onSeeRide={() => {
			if (!overview) return;
			const session = overview.decision.session;
			if (session?.completedBy?.recordingId) {
				goto(resolve('/activity/[id]', { id: session.completedBy.recordingId }));
			}
		}}
		onOpenWorkout={() => {
			if (!overview) return;
			const session = overview.decision.session;
			if (session?.workoutId) {
				goto(resolve('/workout/[id]', { id: session.workoutId }));
			}
		}}
		onNewGoal={() => (changing = true)}
		onPlan={() => (coachSheet = 'plan')}
		onFeel={() => (coachSheet = 'feel')}
		onWhy={() => (coachSheet = 'why')}
	/>
	{#if coachSheet === 'feel'}
		<CoachSheet
			title="How do you feel?"
			open={coachSheet === 'feel'}
			onclose={() => (coachSheet = null)}
		>
			{#if inputs}
				<WellnessCheckIn current={inputs.wellness} save={saveWellness} />
			{:else}
				<p role="alert">{inputsError || 'Loading…'}</p>
			{/if}
		</CoachSheet>
	{:else if coachSheet === 'why'}
		<CoachSheet
			title="Why this day"
			open={coachSheet === 'why'}
			onclose={() => (coachSheet = null)}
		>
			{#if roadOverview && overview}
				<ul class="rows">
					{#each whyReasons as reason (reason.text)}
						<li class="row">{reason.text}</li>
					{/each}
				</ul>
			{/if}
		</CoachSheet>
	{:else if coachSheet === 'plan'}
		<CoachSheet
			title="Your plan"
			open={coachSheet === 'plan'}
			onclose={() => (coachSheet = null)}
		>
			<div class="rows">
				<button class="row" onclick={() => { coachSheet = null; changing = true; }}>
					<b>Change goal or days</b>
				</button>
				<button class="row" onclick={() => { coachSheet = null; }}>
					<b>All {overview?.plan.weeks.length ?? 0} weeks</b>
				</button>
				<button class="row" onclick={() => { coachSheet = null; }}>
					<b>Checks</b>
				</button>
				<button class="row" onclick={() => { coachSheet = null; }}>
					<b>Heart rate</b>
				</button>
				<button class="row" onclick={() => { coachSheet = null; }}>
					<b>Recording coverage</b>
				</button>
				<button class="row" onclick={() => { coachSheet = null; }}>
					<b>Reset plan</b>
				</button>
			</div>
		</CoachSheet>
	{/if}
{:else if overview && climb}
	<section class="road-ahead" aria-labelledby="climb-heading">
		<div class="climb-head">
			<div>
				<h2 id="climb-heading" tabindex="-1" bind:this={climbTitle}>{climbHeading}</h2>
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
				<a href={resolve('/athlete')} onclick={() => (selectedSport.id = item.sport)}>
					New estimate: {item.text}
				</a>
			</p>
		{/each}
	</section>
	<h2 class="tools-heading">Plan tools</h2>
	<!-- Built only while open, so the page does not run the planner for a closed setup. -->
	<details class="more" bind:open={changing}>
		<summary>Change goal or days</summary>
		{#if changing}
			{#key overview.plan.id}
				<PlanSetup
					create={createPlan}
					preview={previewPlan}
					{createGoal}
					{previewGoal}
					{goalTemplates}
					{history}
					current={overview.plan}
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
	.rows {
		display: grid;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		width: 100%;
		min-height: 56px;
		border-top: 1px solid var(--color-border);
		background: none;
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
</style>
