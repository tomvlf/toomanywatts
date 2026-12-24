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
	import type { GoalWarningsDto } from '$lib/contexts/coaching/application/queries/goal-warnings';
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
	import type { CombinedFormDto } from '$lib/contexts/analysis/application/queries/progress';
	import { shiftDay, type PlanCalendarDay } from '$lib/contexts/coaching/application/queries/plan-calendar';
	import { application, bus, selectedSport } from '$lib/composition';
	import { formatPace } from '$lib/shared-kernel/units';
	import { sportId, type SportId } from '$lib/shared-kernel/sports';
	import { sportLabel } from '$lib/contexts/coaching/application/dto';
	import type { AerobicSignals, ThresholdOverview } from '$lib/contexts/analysis/application/dto';
	import { err, ok, type Result } from '$lib/shared-kernel/types';
	import CoachRoad from '$lib/contexts/coaching/ui/road/CoachRoad.svelte';
	import CoachSheet from '$lib/contexts/coaching/ui/road/CoachSheet.svelte';
	import CoachIcon from '$lib/contexts/coaching/ui/road/CoachIcon.svelte';
	import PlanView from '$lib/contexts/coaching/ui/PlanView.svelte';
	import GoalWarnings from '$lib/contexts/coaching/ui/GoalWarnings.svelte';
	import RoadReport from '$lib/contexts/coaching/ui/RoadReport.svelte';
	import ConfirmMissedSessions from '$lib/contexts/coaching/ui/ConfirmMissedSessions.svelte';
	import ResetPlan from '$lib/contexts/coaching/ui/ResetPlan.svelte';
	import { roadReport } from '$lib/contexts/coaching/application/queries/road-report';
	import { workoutProfile } from '$lib/contexts/workouts/module';
	import { tileGeometry } from '$lib/contexts/workouts/ui/viz/tile';
	import { buildRoadOverview, type RoadOverview } from '$lib/contexts/coaching/application/queries/coach-road';
	import { coachNote, whyThisDay } from '$lib/contexts/coaching/application/queries/coach-note';
	import { daysUntil } from '$lib/contexts/coaching/application/queries/coach-summary';
	import { setBleed } from '$lib/contexts/app-shell/ui/bleed.svelte';
	/** A saved activity on the calendar, read through the plan calendar query (never domain). */
	type DoneActivity = PlanCalendarDay['activities'][number];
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
	/** Focus the road's heading once it exists after a save (the overview load is async). */
	let focusRoad = false;
	/** All activities in the plan's date range, for the road's ridden times. */
	let allActivities: readonly DoneActivity[] = [];
	/** Which sheet is open on the Coach page. */
	let coachSheet: 'feel' | 'why' | 'plan' | null = null;
	/** Which row of "Your plan" is open below it; sheets stack, closing one shows the one below. */
	let planSheet: 'weeks' | 'checks' | 'heart' | 'coverage' | 'missed' | 'reset' | null = null;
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
	$: goalDirected = overview?.plan.planningMode === 'goal-directed';
	$: report = overview && !goalDirected ? roadReport(overview.audit) : null;
	async function loadSummary(value: CoachOverviewDto | null) {
		if (!value) return;
		try {
			const app = await application();
			const read = await app.combinedForm();
			if (overview?.plan.id !== value.plan.id) return;
			form = read.ok ? read.value : null;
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
		} catch {
			// A side read failed: that part shows `--`, the rest still shows.
		}
	}
	$: void loadSummary(overview);
	// Evaluate once per plan id, revision and day (the use case de-duplicates);
	// the GoalWarningsEvaluated subscription below re-reads the newest after a check-in.
	$: void loadGoalWarnings(overview);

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
	// After a save, focus the road's heading once the road and its overview exist.
	$: if (focusRoad && roadOverview && road) focusSavedRoad();
	function focusSavedRoad() {
		focusRoad = false;
		road?.focusHeading();
	}

	// Bleed on when the road shows, off while the setup page is open.
	$: setBleed(state === 'ready' && !!roadOverview && !changing);

	// Determine the art for the road from the plan's goal template.
	$: art = (() => {
		if (!overview) return 'fitness' as PosterId;
		const goals = posterGoals(goalTemplates);
		const found = posterFor(goals, overview.plan.goalTemplateId ?? '');
		return found?.art ?? (overview.plan.planningMode === 'goal-directed' ? ('gran-fondo' as PosterId) : ('fitness' as PosterId));
	})();

	// The note under today's card (plan 4.4): first match wins, missing values never fabricated.
	$: note = (() => {
		if (!roadOverview || !overview) return null;
		const card = roadOverview.card;
		const today = overview.decision.date;
		const sport = sportId(overview.decision.session?.sport ?? 'ride');
		const rides = allActivities.filter((a) => !a.simulated && a.sport === sport);
		const lastRide = rides.reduce<string | null>(
			(latest, a) => (a.day < today && (latest === null || a.day > latest) ? a.day : latest),
			null
		);
		const wellness = inputs?.wellness ?? null;
		const checkedInToday = !!wellness && wellness.id === today;
		const hooper =
			wellness &&
			wellness.sleep !== null &&
			wellness.fatigue !== null &&
			wellness.stress !== null &&
			wellness.soreness !== null
				? wellness.sleep + wellness.fatigue + wellness.stress + wellness.soreness
				: null;
		const withheld = [
			...overview.decision.appliedRules,
			...(overview.decision.session?.appliedRules ?? [])
		].some((rule) => rule.id === 'missing-or-limited-evidence');
		// Plan 4.5: goal plans show GoalWarningsDto warnings; legacy plans show the
		// road report's fired checks, mapped to the warning shape the note reads.
		const plan = overview.plan;
		const firedWarnings = goalDirected
			? (goalWarnings?.warnings ?? [])
			: (report?.checks.flatMap((check) =>
					check.state === 'fired' && check.rule
						? [
								{
									id: check.id,
									ruleId: check.rule.id,
									status: 'warning' as const,
									explanation: check.rule.explanation,
									planId: plan.id,
									planRevision: plan.revision
								}
							]
						: []
				) ?? []);
		return coachNote({
			state: card.state,
			launchError: launchError || undefined,
			withheldRule: withheld ? 'missing-or-limited-evidence' : undefined,
			daysSinceLastRide: lastRide ? daysUntil(today, lastRide) : null,
			hasAnyRide: rides.length > 0,
			warnings: firedWarnings,
			checkin: checkedInToday && wellness ? { soreness: wellness.soreness, wellness: hooper } : null,
			checksFailed: goalDirected && goalWarningsError !== '',
			checkedInToday
		});
	})();

	// The reasons in "Why this day".
	$: whyReasons = (() => {
		if (!roadOverview || !overview) return [];
		const card = roadOverview.card;
		const currentWeek = roadOverview.current;
		const week = currentWeek !== null ? roadOverview.weeks[currentWeek] : null;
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
			todayWeekday: todayDay ? new Date(todayDay.date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' }) : undefined
		});
	})();

	// Opening today's workout also stores a library copy, so it can be ridden offline later.
	let workout: { id: string; title: string | null; error: string | null } | null = null;

	/**
	 * Title and effort blocks of a planned workout, read once per workout by stable ID
	 * (plan 4.2). Percent targets draw at their percent (floored at 27); watts and pace
	 * draw at the tile's height times 100, full strength from zone 3; a block without
	 * any target draws at 27, half strength. No profile: no blocks, the numbers stay.
	 */
	const workoutBlocks: Record<
		string,
		Promise<{
			title: string | null;
			blocks: { minutes: number; from: number; to: number }[] | null;
		}>
	> = {};
	function readWorkout(id: string) {
		const cached = workoutBlocks[id];
		if (cached) return cached;
		const read = (async () => {
			const [app, profile] = await Promise.all([application(), workoutProfile(id)]);
			const found = await app.get(id);
			const title = found.ok ? found.value.name : null;
			if (!profile.ok) return { title, blocks: null };
			const p = profile.value;
			const tiles = tileGeometry(p, 300, 100);
			const blocks = p.segments.map((segment, i) => {
				const minutes = (segment.end - segment.start) / 60;
				if (segment.from.percent !== null || segment.to.percent !== null) {
					const from = Math.max(27, segment.from.percent ?? segment.to.percent ?? 27);
					const to = Math.max(27, segment.to.percent ?? from);
					return { minutes, from, to };
				}
				if (segment.fromValue === null && segment.toValue === null) {
					return { minutes, from: 27, to: 27 };
				}
				const tile = tiles[i];
				let from = Math.max(27, 100 - tile.points[1][1]);
				let to = Math.max(27, 100 - tile.points[2][1]);
				if (segment.zone !== null && segment.zone >= 3) {
					from = Math.max(from, 80);
					to = Math.max(to, 80);
				}
				return { minutes, from, to };
			});
			return { title, blocks };
		})().catch(() => ({ title: null, blocks: null }));
		workoutBlocks[id] = read;
		return read;
	}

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
			else
				launchError = `Your input was saved, but Coach couldn't reload. Refresh to see the result.`;
			// The note reads today's check-in from inputs: refresh them or it keeps
			// the pre-save values.
			const inputs2 = await app.readAthleteInputs();
			if (inputs2.ok) inputs = inputs2.value;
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
			// The setup is gone, and the focus with it: the reactive block below brings
			// the new road's heading into view once the road has rendered.
			focusRoad = true;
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
	let road: CoachRoad | undefined;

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
{:else if overview && changing}
	<section class="changing" aria-labelledby="changing-heading">
		<h2 id="changing-heading" class="visually-hidden">Change goal or days</h2>
		<button class="row back" onclick={() => (changing = false)}>
			<CoachIcon name="back" size={20} />
			<b>Back</b>
		</button>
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
	</section>
{:else if overview && roadOverview}
	<CoachRoad
		bind:this={road}
		overview={roadOverview}
		{art}
		{note}
		form={form}
		{readWorkout}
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
				<WellnessCheckIn
					current={inputs.wellness}
					save={saveWellness}
					onsaved={() => (coachSheet = null)}
				/>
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
			onclose={() => {
				coachSheet = null;
				planSheet = null;
			}}
		>
			{#if form}
				<dl class="facts">
					<div><dt>Fitness</dt><dd>{form.ctl !== null ? Math.round(form.ctl) : '--'}</dd></div>
					<div><dt>Fatigue</dt><dd>{form.atl !== null ? Math.round(form.atl) : '--'}</dd></div>
					<div>
						<dt>Form</dt>
						<dd>
							{form.tsb === null
								? '--'
								: form.tsb < 0
									? `−${Math.abs(Math.round(form.tsb))}`
									: Math.round(form.tsb)}
						</dd>
					</div>
				</dl>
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
					<b>Change goal or days</b>
				</button>
				<button class="row" onclick={() => (planSheet = 'weeks')}>
					<b>All {overview?.plan.weeks.length ?? 0} weeks</b>
				</button>
				<button class="row" onclick={() => (planSheet = 'checks')}>
					<b>Checks</b>
				</button>
				<button class="row" onclick={() => (planSheet = 'heart')}>
					<b>Heart rate</b>
				</button>
				<button class="row" onclick={() => (planSheet = 'coverage')}>
					<b>Recording coverage</b>
				</button>
				{#if !goalDirected}
					<button class="row" onclick={() => (planSheet = 'missed')}>
						<b>Missed sessions</b>
					</button>
				{/if}
				<button class="row" onclick={() => (planSheet = 'reset')}>
					<b>Reset plan</b>
				</button>
			</div>
		</CoachSheet>
		{#if planSheet === 'weeks' && overview}
			<CoachSheet
				title="All {overview.plan.weeks.length} weeks"
				open={true}
				onclose={() => (planSheet = null)}
			>
				<PlanView plan={overview.plan} audit={overview.audit} />
			</CoachSheet>
		{:else if planSheet === 'checks' && overview}
			<CoachSheet title="Checks" open={true} onclose={() => (planSheet = null)}>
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
			</CoachSheet>
		{:else if planSheet === 'heart'}
			<CoachSheet title="Heart rate" open={true} onclose={() => (planSheet = null)}>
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
				{:else if !moved.length}
					<p class="muted">--</p>
				{/if}
				{#each moved as item (item.sport)}
					<p class="estimates">
						<a href={resolve('/athlete')} onclick={() => (selectedSport.id = item.sport)}>
							New estimate: {item.text}
						</a>
					</p>
				{/each}
			</CoachSheet>
		{:else if planSheet === 'coverage' && overview}
			<CoachSheet title="Recording coverage" open={true} onclose={() => (planSheet = null)}>
				{#if inputs}
					<RecordingCoverage
						current={inputs.coverage}
						today={overview.decision.date}
						save={saveCoverage}
					/>
				{:else}
					<p role="alert">{inputsError || 'Loading…'}</p>
				{/if}
			</CoachSheet>
		{:else if planSheet === 'missed' && overview}
			<CoachSheet title="Missed sessions" open={true} onclose={() => (planSheet = null)}>
				<ConfirmMissedSessions
					plan={overview.plan}
					audit={overview.audit}
					today={overview.decision.date}
					adapt={adaptMissedSessions}
				/>
			</CoachSheet>
		{:else if planSheet === 'reset'}
			<CoachSheet title="Reset plan" open={true} onclose={() => (planSheet = null)}>
				<ResetPlan {resetPlan} />
			</CoachSheet>
		{/if}
	{/if}
{:else if overview && roadOverviewError}
	<p role="alert">{roadOverviewError}</p>
{:else if overview}
	<p role="status">Loading…</p>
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
	.facts {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.75rem;
		margin: 0 0 0.75rem;
	}
	.facts dt {
		color: var(--color-muted);
		font-size: 0.9375rem;
	}
	.facts dd {
		margin: 0;
		font-size: 1.375rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.muted {
		color: var(--color-muted);
	}
	.estimates {
		margin: 0.5rem 0 0;
	}
	.changing {
		margin-top: 1.25rem;
	}
	.back {
		border-top: 0;
		margin-bottom: 0.75rem;
	}
</style>
