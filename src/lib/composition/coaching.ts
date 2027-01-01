// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts the coach together: making a plan, keeping it up to date after each activity, and what
 * Coach, Calendar and Home show of it.
 */

import { composeGoalCoaching } from './goal-coaching';
import {
	localDay,
	readActivityCalendar
} from '../contexts/analysis/application/queries/activity-calendar';
import { readGoalHistory } from '../contexts/analysis/application/queries/goal-history';
import { readLongRides } from '../contexts/analysis/application/queries/long-rides';
import {
	readBodyWeight,
	readThresholdsInEffect
} from '../contexts/analysis/application/queries/thresholds';
import type {
	GeneratePlanInput,
	GoalPlanFormInput,
	PlanningEvidence
} from '../contexts/coaching/application/dto';
import { ReadActivityWeek } from '../contexts/coaching/application/queries/activity-week';
import type { ElsewhereItem } from '../contexts/coaching/application/queries/calendar-month';
import { readGoalWarnings as readGoalWarningAudit } from '../contexts/coaching/application/queries/goal-warnings';
import { MoveDays } from '../contexts/coaching/application/queries/move-days';
import { GetPlanCalendar } from '../contexts/coaching/application/queries/plan-calendar';
import { readPlanForSync } from '../contexts/coaching/application/queries/plan-sync';
import { withPlanningEvidence } from '../contexts/coaching/application/queries/planning-history';
import { QuickWorkouts } from '../contexts/coaching/application/queries/quick-workouts';
import { ReadCoachRoad } from '../contexts/coaching/application/queries/read-coach-road';
import { PreviewRevision } from '../contexts/coaching/application/queries/revision-preview';
import { SuggestAvailability } from '../contexts/coaching/application/queries/suggest-availability';
import { AdaptGoalPlan } from '../contexts/coaching/application/use-cases/AdaptGoalPlan';
import {
	ChangePlanByHand,
	type HandChange
} from '../contexts/coaching/application/use-cases/ChangePlanByHand';
import { CoachingAutomation } from '../contexts/coaching/application/use-cases/CoachingAutomation';
import { EstimateRoute } from '../contexts/coaching/application/use-cases/EstimateRoute';
import { InferMissedSessions } from '../contexts/coaching/application/use-cases/InferMissedSessions';
import {
	ImportPlan,
	type ImportPlanInput
} from '../contexts/coaching/application/use-cases/ImportPlan';
import { MatchActivitiesToPlan } from '../contexts/coaching/application/use-cases/MatchActivitiesToPlan';
import { RemoveDeletedActivity } from '../contexts/coaching/application/use-cases/RemoveDeletedActivity';
import {
	RevisePlan,
	type RevisePlanInput,
	type RevisionUndo
} from '../contexts/coaching/application/use-cases/RevisePlan';
import { UndoRevision } from '../contexts/coaching/application/use-cases/UndoRevision';
import { UnlinkSessionMatch } from '../contexts/coaching/application/use-cases/UnlinkSessionMatch';
import { analysisActivityReader } from '../contexts/coaching/infrastructure/acl/analysis-activity-reader';
import { analysisAdaptationEvidenceReader } from '../contexts/coaching/infrastructure/acl/analysis-adaptation-evidence-reader';
import { analysisGoalHistoryReader } from '../contexts/coaching/infrastructure/acl/analysis-goal-history-reader';
import { analysisPlanningHistoryReader } from '../contexts/coaching/infrastructure/acl/analysis-planning-history-reader';
import { analysisRecordingReader } from '../contexts/coaching/infrastructure/acl/analysis-recording-reader';
import { goalRouteReader } from '../contexts/coaching/infrastructure/acl/goal-route-reader';
import { goalWorkoutCatalogReader } from '../contexts/coaching/infrastructure/acl/goal-workout-catalog-reader';
import { workoutsCatalogReader } from '../contexts/coaching/infrastructure/acl/workout-catalog-reader';
import { workoutTitleReader } from '../contexts/coaching/infrastructure/acl/workout-title-reader';
import { goalPlanInWorker } from '../contexts/coaching/infrastructure/goal-plan-in-worker';
import { planInWorker } from '../contexts/coaching/infrastructure/plan-in-worker';
import { readWorkoutCatalog } from '../contexts/workouts/application/queries/workout-catalog';
import type { PaceSecondsReader } from '../contexts/workouts/domain/services/distance';
import { type ID, err, ok } from '../shared-kernel/types';
import { outdoor } from './outdoor';
import { bus, clock, backgroundFailure, tracks, whenIdle } from './shared';
import type { Bindings } from './container';

/** Plans, their automatic upkeep and the reads behind Coach, Calendar and Home. */
export function composeCoaching(bindings: Bindings) {
	// Coaching receives only Analysis and Workouts application query projections.
	const adaptationEvidenceQuery = bindings.analysisRecordingQueries.readCoachingAdaptationEvidence(
		bindings.recordingRepository,
		bindings.athleteInputs
	);
	const adaptationEvidenceReader = analysisAdaptationEvidenceReader(adaptationEvidenceQuery);
	const planningHistory = analysisPlanningHistoryReader(
		bindings.analysisRecordingQueries.readCoachingPlanningHistory(
			bindings.recordingRepository,
			clock,
			undefined,
			// Settings thresholds calibrate pace sports; a cycling FTP never does.
			bindings.athleteInputs.thresholds
		)
	);
	/** Read the swimmer's current CSS as seconds per 100 metres for workout calibration. */
	const readPace: PaceSecondsReader = async () => {
		const result = await readThresholdsInEffect(bindings.athleteInputs.thresholds)(
			'swim',
			clock.now()
		);
		return result.ok ? ok(result.value.thresholds.paceSeconds ?? null) : result;
	};
	const workoutCatalog = workoutsCatalogReader(
		readWorkoutCatalog(bindings.repo, bindings.workoutLibrary, readPace)
	);
	const refreshEvidence = bindings.refreshPlanEvidence(
		bindings.planRepository,
		planningHistory,
		clock,
		bus
	);
	// Recalculation runs in the planning worker, never on the UI thread.
	const replan = bindings.replanFutureWeeks(
		bindings.planRepository,
		planningHistory,
		workoutCatalog,
		clock,
		bus,
		undefined,
		planInWorker
	);
	// The AI advisor's bound write command: same repository, same audit contract, and the
	// same serialized queue as the automatic coaching writes so revisions never race.
	const revise = RevisePlan(bindings.planRepository, workoutCatalog, clock, bus);
	const undoRevision = UndoRevision(bindings.planRepository, clock, bus);
	// One change the athlete makes on the calendar, in the same serialized queue as every
	// other coach write, so a change by hand and a recalculation never race for a revision.
	const changeByHand = ChangePlanByHand(bindings.planRepository, workoutCatalog, clock, bus);
	// The import write shares the serialized queue, so an import can never race a coach write.
	const importPlan = ImportPlan({ plans: bindings.planRepository, clock, bus });
	// Automatic coaching writes share one queue, so an evidence refresh, a
	// guardrail check and a replan never compete for the same plan revision.
	const coaching = CoachingAutomation({
		plans: bindings.planRepository,
		report: backgroundFailure
	});
	const doneActivities = analysisActivityReader(
		readActivityCalendar(bindings.recordingRepository),
		localDay
	);
	const planCalendar = GetPlanCalendar(bindings.planRepository, doneActivities, clock);
	// The calendar's Move sheet and Add sheet reads.
	const moveDaysQuery = MoveDays(bindings.planRepository, doneActivities, clock);
	const quickWorkoutsQuery = QuickWorkouts(workoutCatalog);
	// Imported activities close the planned session of their day and sport.
	const matchActivities = MatchActivitiesToPlan(
		bindings.planRepository,
		doneActivities,
		analysisRecordingReader(
			bindings.analysisRecordingQueries.readRecordingForCoaching(bindings.recordingRepository)
		),
		clock,
		bus
	);
	const unlinkMatch = UnlinkSessionMatch(bindings.planRepository, clock, bus);
	const removeDeletedActivity = RemoveDeletedActivity(bindings.planRepository, clock, bus);
	const adapt = bindings.adaptAfterMissedSessions(
		bindings.planRepository,
		adaptationEvidenceReader,
		workoutCatalog,
		clock,
		bus
	);
	const evaluateGoalWarnings = bindings.evaluateGoalWarnings(
		bindings.planRepository,
		adaptationEvidenceReader,
		clock
	);
	/** Order manual audits even when several evaluations share one clock millisecond. */
	let goalWarningSequence = 0;
	/** Composition owns notification; the warning use case itself stays event-free. */
	const runGoalWarnings = async (input: Parameters<typeof evaluateGoalWarnings>[0]) => {
		const result = await evaluateGoalWarnings(input);
		if (result.ok && result.value?.recorded)
			bus.emit('GoalWarningsEvaluated', {
				planId: result.value.planId,
				revision: result.value.planRevision,
				auditId: result.value.auditId
			});
		return result;
	};
	// Under the coverage statement, a session with no activity by the end of the next day is missed.
	const inferMisses = InferMissedSessions(
		bindings.planRepository,
		adaptationEvidenceReader,
		adapt,
		clock
	);
	/** Looks for planned sessions that were not done, in the newest plan. */
	const inferLatest = () =>
		coaching.onLatest('Missed-session check failed', {
			legacy: (planId) => inferMisses(planId)
		});
	bus.on('RecordingCoverageDeclared', () => void inferLatest());
	// Review follows a committed save. A failed review is surfaced separately, not a failed save.
	bindings.reviewSession(
		bindings.planRepository,
		analysisRecordingReader(
			bindings.analysisRecordingQueries.readRecordingForCoaching(bindings.recordingRepository)
		),
		clock,
		bus,
		(message) => backgroundFailure(`Coaching review failed: ${message}`),
		(review) =>
			coaching.serialize(async () => {
				try {
					const saved = await bindings.planRepository.get(review.planId);
					if (!saved?.ok || !saved.value) return;
					if (saved.value.planningMode === 'goal-directed') {
						// Goal plans replan their remaining weeks and recheck warnings after a
						// review; legacy adaptation and replanning stay legacy-only.
						const adapted = await goalAdapt(
							{ planId: review.planId },
							{
								id: `review:${review.id}`,
								explanation: `Coach replanned the remaining goal weeks after saved session review ${review.id}.`
							}
						);
						if (!adapted.ok) backgroundFailure(`Goal adaptation failed: ${adapted.error}`);
						const warned = await runGoalWarnings({
							planId: review.planId,
							evaluationId: `review:${review.id}`,
							explanation: `Coach rechecked goal guardrails after saved session review ${review.id}.`
						});
						if (!warned.ok) backgroundFailure(`Goal warning check failed: ${warned.error}`);
						return;
					}
					// Reread history first so today's advice does not age out on generation-time evidence.
					const refreshed = await refreshEvidence(review.planId, {
						id: `review:${review.id}`,
						explanation: `Coach reread training history after saved session review ${review.id}.`
					});
					if (!refreshed.ok)
						backgroundFailure(`Coaching evidence refresh failed: ${refreshed.error}`);
					const result = await adapt({ planId: review.planId, missedSessionIds: [] }, review.id);
					if (!result.ok) backgroundFailure(`Automatic coaching check failed: ${result.error}`);
					// Guardrails first: a replan keeps any week they reduced exactly as saved.
					const replanned = await replan(review.planId, {
						id: `review:${review.id}`,
						explanation: `Coach recalculated the weeks after today after saved session review ${review.id}.`
					});
					if (!replanned.ok) backgroundFailure(`Coaching replan failed: ${replanned.error}`);
				} catch (error) {
					backgroundFailure(`Automatic coaching check failed: ${String(error)}`);
				}
			})
	);
	const generate = bindings.generatePlan(
		bindings.planRepository,
		workoutCatalog,
		clock,
		bus,
		undefined,
		planInWorker
	);
	const reset = bindings.resetCoachingPlan(bindings.planRepository, bus);
	// The preview runs the same planner in its worker; it saves nothing and emits nothing.
	const preview = bindings.previewPlan(workoutCatalog, clock, undefined, planInWorker);
	// Goal-based coaching (every plan for an event): real 56-day history through the
	// Analysis ACL and the real Workouts catalog through the goal-catalog ACL, so
	// specificity metadata stays authored-only and unmatched slots stay honestly empty.
	// Generation, preview and adaptation run in the goal planning worker, off the main thread.
	const goalHistory = analysisGoalHistoryReader(
		readGoalHistory(bindings.recordingRepository, clock)
	);
	const goalCatalog = goalWorkoutCatalogReader(
		readWorkoutCatalog(bindings.repo, bindings.workoutLibrary, readPace)
	);
	const goalCoaching = composeGoalCoaching({
		history: goalHistory,
		catalog: goalCatalog,
		plans: bindings.planRepository,
		clock,
		bus,
		newId: () => crypto.randomUUID(),
		runPlan: goalPlanInWorker
	});
	// A road of the athlete's own as a goal. Routes and the ride settings load only when one is chosen.
	const athleteThresholds = bindings.athleteInputs.thresholds;
	const estimateRoute = EstimateRoute(
		goalRouteReader({
			routeProfile: async (id) => (await outdoor()).getRouteProfile(id),
			activityProfile: bindings.analysisTerrainQueries.getActivityRideProfile({
				recordings: bindings.recordingRepository,
				tracks
			}),
			longRides: readLongRides(bindings.recordingRepository, athleteThresholds),
			ftp: async () => {
				const now = await readThresholdsInEffect(athleteThresholds)('ride', clock.now());
				return now.ok ? ok(now.value.thresholds.ftp ?? null) : now;
			},
			bodyWeight: () => readBodyWeight(athleteThresholds)(clock.now()),
			bikeWeight: async () => (await import('../contexts/riding/module')).bikeWeight()()
		})
	);
	// Goal adaptation replans the remaining weeks of a goal-directed plan from the
	// athlete's updated history; past sessions are preserved and every write is audited.
	const goalAdapt = AdaptGoalPlan({
		repo: bindings.planRepository,
		history: goalHistory,
		catalog: goalCatalog,
		evidence: adaptationEvidenceReader,
		clock,
		bus,
		runPlan: goalPlanInWorker
	});
	/**
	 * Recheck the newest plan after the athlete adds evidence. A failed check is
	 * reported separately so the saved input is never presented as lost.
	 */
	const recheck = async (evidenceId: ID, explanation: string) =>
		coaching.onLatest('Automatic coaching check failed', {
			legacy: (planId) => adapt({ planId, missedSessionIds: [] }, { evidenceId, explanation }),
			goal: async (planId) => {
				const adapted = await goalAdapt({ planId }, { id: `evidence:${evidenceId}`, explanation });
				// The new evidence still changes the warnings when the weeks cannot be recalculated.
				if (!adapted.ok) backgroundFailure(`Goal adaptation failed: ${adapted.error}`);
				return runGoalWarnings({ planId, evaluationId: evidenceId, explanation });
			}
		});
	/**
	 * Reread the newest plan's planning evidence from Analysis. Unchanged history
	 * writes nothing; a failure is reported without blocking the trigger.
	 */
	const refreshLatestEvidence = (triggerId: ID, explanation: string) =>
		coaching.onLatest('Coaching evidence refresh failed', {
			legacy: (planId) => refreshEvidence(planId, { id: triggerId, explanation })
		});
	/**
	 * Recalculate the newest plan's weeks after today from current history. A skipped
	 * replan (no fresh measured volume) is not an error; failures never block the trigger.
	 * Goal plans are recalculated by "recheck" instead, before their warnings.
	 */
	const replanLatest = (triggerId: ID, explanation: string) =>
		coaching.onLatest('Coaching replan failed', {
			legacy: (planId) => replan(planId, { id: triggerId, explanation })
		});
	/**
	 * Days pass while the app is closed, so a goal plan's 56-day history has moved on by the
	 * time it opens. The audit ID is the local day: one recalculation a day is enough.
	 */
	const adaptOnOpen = () =>
		coaching.onLatest('Goal adaptation failed', {
			goal: (planId) =>
				goalAdapt(
					{ planId },
					{
						id: `opened:${localDay(clock.now())}`,
						explanation: 'Coach recalculated the weeks after today when the app opened.'
					}
				)
		});
	bus.on('ThresholdsChanged', ({ sport, from }) => {
		void refreshLatestEvidence(
			`thresholds:${sport}:${from}:${clock.now()}`,
			`Coach reread training history after ${sport} thresholds changed.`
		);
	});
	// A new plan picks up what was already done on its first day.
	bus.on('PlanGenerated', ({ id }) => {
		void coaching.serialize(async () => {
			const matched = await matchActivities(id);
			if (!matched.ok) backgroundFailure(`Session matching failed: ${matched.error}`);
		});
	});
	/** Follow the analysis and the calendar. Called last, so analysis hears its own events first. */
	const follow = () => {
		bus.on('TypedSwimRecorded', ({ id, plannedSessionId }) => {
			const triggerId = `typed-swim:${id}:${clock.now()}`;
			if (!plannedSessionId)
				void coaching.onLatest('Session matching failed', {
					legacy: (planId) => matchActivities(planId),
					goal: (planId) => matchActivities(planId)
				});
			void refreshLatestEvidence(
				triggerId,
				`Coach reread training history after typed swim ${id} was saved.`
			);
			void recheck(triggerId, `Coach checked the plan after typed swim ${id} was saved.`);
		});
		bus.on('ActivityDeleted', ({ id, at }) => {
			const triggerId = `activity-deleted:${id}:${at}`;
			const explanation = `Coach reread training history after activity ${id} was deleted.`;
			void coaching.onLatest('Deleted activity removal failed', {
				legacy: (planId) => removeDeletedActivity(planId, id, { id: triggerId, explanation }),
				goal: (planId) => removeDeletedActivity(planId, id, { id: triggerId, explanation })
			});
			void coaching.onLatest('Session matching failed', {
				legacy: (planId) => matchActivities(planId),
				goal: (planId) => matchActivities(planId)
			});
			void inferLatest();
			void refreshLatestEvidence(triggerId, explanation);
			void recheck(triggerId, `Coach checked the plan after activity ${id} was deleted.`);
			void replanLatest(
				triggerId,
				`Coach recalculated the weeks after today after activity ${id} was deleted.`
			);
		});
		// One coaching recheck per finished run, not one per analyzed activity.
		bus.on('AnalysisQueueDrained', ({ recordings }) => {
			if (!recordings) return;
			// Pair new activities with their sessions first, so the checks below see them done.
			void coaching.onLatest('Session matching failed', {
				legacy: (planId) => matchActivities(planId),
				goal: (planId) => matchActivities(planId)
			});
			void inferLatest();
			// Reanalyzed or new activities can change the dated snapshot and the FTP in use.
			const at = clock.now();
			void refreshLatestEvidence(
				`analysis:${at}`,
				`Coach reread training history after ${recordings} newly analyzed ${recordings === 1 ? 'activity' : 'activities'}.`
			);
			void recheck(
				`analysis:${at}`,
				`Coach checked the plan after ${recordings} newly analyzed ${recordings === 1 ? 'activity' : 'activities'}.`
			);
			void replanLatest(
				`analysis:${at}`,
				`Coach recalculated the weeks after today after ${recordings} newly analyzed ${recordings === 1 ? 'activity' : 'activities'}.`
			);
		});
		// New overnight readings can move the HRV check, so the plan is checked again.
		bus.on('MorningReadingsRecorded', ({ days, at }) => {
			void recheck(
				`morning:${days.join(',')}:${at}`,
				`Coach checked the plan after morning readings for ${days.length === 1 ? days[0] : `${days.length} days`}.`
			);
		});
		// Days pass while the app is closed: check for missed sessions once it is idle.
		whenIdle(() => {
			void inferLatest();
			void adaptOnOpen();
		}, 5000);
	};
	const operations = {
		coachOverview: bindings.coachOverview(bindings.planRepository, clock, bus),
		/** Planned sessions and done activities per day and week, shared by Calendar, Coach and Home. */
		planCalendar,
		/** The week one activity belongs to and the planned session it completed. */
		activityWeek: ReadActivityWeek(planCalendar, localDay),
		/** The road, today's card and the activities behind them, for one loaded overview. */
		coachRoad: ReadCoachRoad(
			doneActivities,
			workoutTitleReader(readWorkoutCatalog(bindings.repo, bindings.workoutLibrary, readPace))
		),
		/**
		 * Read the athlete's saved history at submit time, so a stale page can never
		 * plant outdated evidence into a plan. An unreadable history blocks generation
		 * rather than silently planning as if none existed.
		 */
		generatePlan: async (input: GeneratePlanInput) => {
			const history = await planningHistory.get();
			if (!history.ok) return err(`Cannot read your saved training history. ${history.error}`);
			return coaching.serialize(() => generate(withPlanningEvidence(input, history.value)));
		},
		resetCoachingPlan: (confirmation: string) => coaching.serialize(() => reset(confirmation)),
		/**
		 * The AI advisor's revision command, serialized with the automatic coaching writes.
		 * Every revision appends an audit entry naming the model and tool call.
		 */
		revisePlanByAi: (input: RevisePlanInput) => coaching.serialize(() => revise(input)),
		/** What a revision would do to the weeks it touches; the same rules, and nothing saved. */
		previewRevision: PreviewRevision(
			bindings.planRepository,
			workoutCatalog,
			doneActivities,
			clock
		),
		/** Take back one accepted AI revision, only while its sessions still stand as it left them. */
		undoRevision: (undo: RevisionUndo) => coaching.serialize(() => undoRevision(undo)),
		/** One change the athlete makes on the calendar: move, swap, skip, put back, add or remove. */
		changePlanByHand: (planId: ID, change: HandChange) =>
			coaching.serialize(() =>
				changeByHand(
					planId,
					change.kind === 'add'
						? { ...change, sessionId: `${planId}:athlete:${crypto.randomUUID()}` }
						: change
				)
			),
		/** The days a workout can move to, with who it would swap with and the rule it would go past. */
		moveDays: (planId: ID, sessionId: ID, elsewhere: readonly ElsewhereItem[] = []) =>
			moveDaysQuery(planId, sessionId, elsewhere),
		/** The workouts the Add sheet offers. */
		quickWorkouts: () => quickWorkoutsQuery(),
		/**
		 * Preview the season a plan request would generate, with the history the page
		 * already read. Generation rereads it at submit, so a stale preview saves nothing.
		 */
		previewPlan: (input: GeneratePlanInput, history: readonly PlanningEvidence[]) =>
			preview(withPlanningEvidence(input, history)),
		/** Goal-based coaching (opt-in): read-only assessment against 56-day history. */
		assessGoal: goalCoaching.assess,
		/** Every owner-approved goal template the goal form offers, in stable order. */
		goalTemplates: () => goalCoaching.templates,
		/** How long one of the athlete's own routes takes them and what it asks; saves nothing. */
		estimateGoalRoute: (routeId: ID) => estimateRoute(routeId),
		/** Goal-based read-only preview; saves nothing and emits nothing. */
		previewGoalPlan: (input: GoalPlanFormInput) => goalCoaching.previewGoal(input),
		/** Goal-based plan creation, serialized with the other coaching writes. */
		createGoalPlan: (input: GoalPlanFormInput) =>
			coaching.serialize(() => goalCoaching.createGoal(input)),
		/**
		 * Goal-warnings evaluation from the coach page and Home. The automatic recheck on a
		 * page visit is keyed on the plan revision and local day, so an unchanged
		 * plan on an unchanged day appends no new audit row; only the explicit
		 * recheck button passes `manual` and keeps a fresh random audit id.
		 */
		evaluateGoalWarnings: (planId?: ID, manual = false) =>
			coaching.serialize(() =>
				runGoalWarnings(
					manual
						? {
								planId,
								evaluationId: `coach:${String(++goalWarningSequence).padStart(6, '0')}:${crypto.randomUUID()}`,
								explanation: 'Coach rechecked goal guardrails without changing the plan.'
							}
						: {
								planId,
								automatic: true,
								explanation: 'Coach evaluated goal guardrails for the day.'
							}
				)
			),
		readGoalWarnings: (planId: ID, planRevision: number) =>
			readGoalWarningAudit(bindings.planRepository, planId, planRevision),
		readPlanningEvidence: () => planningHistory.get(),
		/** Usual training days from the last eight full weeks, for a first plan's form. */
		suggestAvailability: SuggestAvailability(doneActivities, clock, localDay),
		/** Reopen a session the coach paired with an activity by day; the pair is never made again. */
		unlinkSessionMatch: (planId: ID, plannedSessionId: ID) =>
			coaching.serialize(() => unlinkMatch(planId, plannedSessionId)),
		adaptAfterMissedSessions: (input: Parameters<typeof adapt>[0]) =>
			coaching.serialize(() => adapt(input)),
		readRecordingForCoaching: bindings.analysisRecordingQueries.readRecordingForCoaching(
			bindings.recordingRepository
		),
		readCoachingAdaptationEvidence: adaptationEvidenceQuery,
		/** The newest plan projected for the Intervals.icu push. */
		readPlanForSync: readPlanForSync(bindings.planRepository),
		/** Import a plan from Intervals.icu on a fresh instance; serialized like every coach write. */
		importPlan: (input: ImportPlanInput) => coaching.serialize(() => importPlan(input))
	};
	return { operations, recheck, follow };
}
