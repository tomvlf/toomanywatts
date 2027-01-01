// SPDX-License-Identifier: Apache-2.0
/**
 * @file Puts the analysis of activities together: fitness, thresholds, zones and the queue that works
 * through new activities in the background.
 */

import {
	localDay,
	readActivityCalendar
} from '../contexts/analysis/application/queries/activity-calendar';
import {
	readActivityDetail,
	readEarlierRides
} from '../contexts/analysis/application/queries/activity-detail';
import { openActivityStreams } from '../contexts/analysis/application/queries/activity-streams';
import { readAerobicSignals } from '../contexts/analysis/application/queries/aerobic-signals';
import { readDoubles } from '../contexts/analysis/application/queries/doubles';
import { readHeartLimits } from '../contexts/analysis/application/queries/heart-limits';
import {
	readMorningReadings,
	readNewestMorningDay
} from '../contexts/analysis/application/queries/morning';
import {
	readActivity,
	readCombinedForm,
	readCombinedProgress,
	readProgress
} from '../contexts/analysis/application/queries/progress';
import {
	previewThresholdEntry,
	readThresholdOverview
} from '../contexts/analysis/application/queries/threshold-overview';
import {
	readBodyWeight,
	readHrEstimates,
	readPaceEstimates,
	readThresholdHistory,
	readThresholdsInEffect,
	readWeightHistory
} from '../contexts/analysis/application/queries/thresholds';
import { readTimeMachine } from '../contexts/analysis/application/queries/time-machine';
import { readCurrentZones } from '../contexts/analysis/application/queries/zones';
import { HeartRateScoring } from '../contexts/analysis/application/use-cases/performance/RescoreHeartRate';
import {
	RecalculateAnalysis,
	type RecalculationChoice
} from '../contexts/analysis/application/use-cases/jobs/RecalculateAnalysis';
import {
	RunAnalysisQueue,
	type AnalysisQueue
} from '../contexts/analysis/application/use-cases/jobs/RunAnalysisQueue';
import { DeleteActivity } from '../contexts/analysis/application/use-cases/DeleteActivity';
import {
	AddTypedSwim,
	type TypedSwimInput
} from '../contexts/analysis/application/use-cases/AddTypedSwim';
import { DeclareRecordingCoverage } from '../contexts/analysis/application/use-cases/monitoring/DeclareRecordingCoverage';
import { RateSessionEffort } from '../contexts/analysis/application/use-cases/monitoring/RateSessionEffort';
import {
	type MorningReadingInput,
	RecordMorningReadings
} from '../contexts/analysis/application/use-cases/monitoring/RecordMorningReadings';
import {
	RecordWellnessCheckIn,
	type WellnessAnswers
} from '../contexts/analysis/application/use-cases/monitoring/RecordWellnessCheckIn';
import { AnalyzeRecording } from '../contexts/analysis/application/use-cases/performance/AnalyzeRecording';
import {
	NameClimb,
	RemoveClimbName
} from '../contexts/analysis/application/use-cases/terrain/NameClimb';
import { heatmapsPrepared } from '../contexts/analysis/application/use-cases/terrain/RefreshHeatmaps';
import { EditThreshold } from '../contexts/analysis/application/use-cases/thresholds/EditThreshold';
import {
	EstimateFtpHistory,
	RaiseFtpFromRecording,
	waitsForAnalysis
} from '../contexts/analysis/application/use-cases/thresholds/EstimateFtp';
import {
	type EstimatedHrInput,
	RecordEstimatedHr
} from '../contexts/analysis/application/use-cases/thresholds/RecordEstimatedHr';
import {
	type EstimatedPaceInput,
	RecordEstimatedPace
} from '../contexts/analysis/application/use-cases/thresholds/RecordEstimatedPace';
import {
	type PastWeight,
	RecordPastWeights
} from '../contexts/analysis/application/use-cases/thresholds/RecordPastWeights';
import {
	RecordThresholdEntry,
	type ThresholdEntryInput
} from '../contexts/analysis/application/use-cases/thresholds/RecordThresholdEntry';
import { activityStreamsInWorker } from '../contexts/analysis/infrastructure/activity-in-worker';
import { localBodyChoiceStore } from '../contexts/analysis/infrastructure/repositories/body-choice.local';
import { performanceInWorker } from '../contexts/analysis/infrastructure/performance-in-worker';
import { readTrackGrades } from '../contexts/outdoor/application/queries/track-grades';
import { readTrackTotals } from '../contexts/outdoor/application/queries/track-totals';
import { type ID, err, ok } from '../shared-kernel/types';
import { bus, clock, backgroundFailure, reportFailure, whenIdle } from './shared';
import type { Bindings } from './container';
import type { Terrain } from './terrain';

/** Load, fitness and thresholds, the athlete's own inputs, and the queue that analyzes rides. */
export function composeAnalysis(
	bindings: Bindings,
	{
		readTrack,
		analyzeTerrain,
		matchNamed,
		heatmapRefresh,
		clearHeatmaps,
		namedClimbCatalog
	}: Terrain,
	/** Let the coach look again after the athlete added evidence. */
	recheck: (evidenceId: ID, explanation: string) => Promise<void>
) {
	const { terrain } = bindings;
	const { wellness, coverage, effort, typedSwims, thresholds, morning } = bindings.athleteInputs;
	const addTypedSwim = AddTypedSwim({
		writer: typedSwims,
		recordings: bindings.recordingRepository,
		thresholds,
		newId: () => crypto.randomUUID(),
		clock,
		bus
	});
	const recordWellness = RecordWellnessCheckIn(wellness, clock, bus);
	const recordMorning = RecordMorningReadings(morning, clock, bus);
	const declareCoverage = DeclareRecordingCoverage(coverage, clock, bus);
	const rateEffort = RateSessionEffort(bindings.recordingRepository, effort, bus);
	const deleteActivity = DeleteActivity(bindings.recordingRepository, clock, bus);
	const recordThreshold = RecordThresholdEntry(thresholds, clock, bus);
	const recordPastWeights = RecordPastWeights(thresholds, clock, bus);
	const recordEstimatedPace = RecordEstimatedPace(thresholds, clock, bus);
	const recordEstimatedHr = RecordEstimatedHr(thresholds, clock, bus);
	const ftpEstimation = {
		recordings: bindings.recordingRepository,
		thresholds,
		clock,
		bus,
		jobs: bindings.analysisJobs.jobs
	};
	const estimateFtp = EstimateFtpHistory(ftpEstimation);
	const raiseFtp = RaiseFtpFromRecording(ftpEstimation);
	/** Say that an estimate failed, unless it only waits for rides that are being analyzed. */
	const reportEstimate = (estimated: Awaited<ReturnType<typeof estimateFtp>>) => {
		if (!estimated.ok && !waitsForAnalysis(estimated.error))
			backgroundFailure(`Cannot estimate FTP: ${estimated.error}`);
	};
	/** Estimate the FTP history again in the background. */
	const estimateAgain = () =>
		void estimateFtp().then(reportEstimate).catch(reportFailure('Cannot estimate FTP'));
	// Every stored recording and track is analyzed once in the background, one job at a
	// time, and pages only read the results. Jobs persist, so a closed tab resumes later.
	const heartRate = HeartRateScoring({
		recordings: bindings.recordingRepository,
		morning,
		queue: () => analysisQueue
	});
	const analysisQueue: AnalysisQueue = RunAnalysisQueue({
		jobs: bindings.analysisJobs.jobs,
		settled: bindings.analysisJobs.settled,
		recordings: bindings.recordingRepository,
		run: {
			performance: AnalyzeRecording({
				recordings: bindings.recordingRepository,
				samples: bindings.analysisJobs.samples,
				thresholds,
				writer: bindings.analysisJobs.writer,
				compute: performanceInWorker,
				clock,
				heartRange: heartRate.current,
				// Reading and summing a long track are separate tasks, each under the 50 ms budget.
				trackTotals: async (trackId) => {
					try {
						const track = await readTrack(trackId);
						if (!track) return ok(null);
						await new Promise((resolve) => setTimeout(resolve, 0));
						return ok(readTrackTotals(track));
					} catch (error) {
						return err(`Cannot read the saved track: ${String(error)}`);
					}
				},
				trackGrades: async (trackId) => {
					try {
						const track = await readTrack(trackId);
						if (!track) return ok(new Map());
						await new Promise((resolve) => setTimeout(resolve, 0));
						return ok(readTrackGrades(track));
					} catch (error) {
						return err(`Cannot read the saved track: ${String(error)}`);
					}
				}
			}),
			terrain: async (id) => {
				let track;
				try {
					track = await readTrack(id);
				} catch (error) {
					return err(`Cannot read the saved track: ${String(error)}`);
				}
				if (!track) return ok('missing');
				// A track still being recorded is analyzed once it is saved.
				if (track.status !== 'saved') return ok('deferred');
				const analyzed = await analyzeTerrain(id);
				return analyzed.ok ? ok('analyzed') : analyzed;
			},
			named: (id) => matchNamed(id)
		},
		clock,
		bus,
		pauseBetween: () => new Promise((resolve) => whenIdle(resolve, 1000))
	});
	/** Sets the calculation queue going without waiting for it. */
	const kickAnalysis = () => void analysisQueue.kick();
	/** Score activities by heart rate again when resting or maximum heart rate clearly moved. */
	const rescoreHeartRate = () =>
		heartRate
			.rescore()
			.then((queued) => {
				if (!queued.ok) backgroundFailure(`Cannot reanalyze activities: ${queued.error}`);
				else if (queued.value) kickAnalysis();
			})
			.catch(reportFailure('Cannot reanalyze activities'));
	bus.on('MorningReadingsRecorded', () => void rescoreHeartRate());
	// A name of the athlete's own reaches every ride through the named job, rerun for all tracks.
	const requeueNamed = () => analysisQueue.requeueAll(['named']);
	const nameClimb = NameClimb({
		climbs: terrain.climbs,
		athleteClimbs: terrain.athleteClimbs,
		namedAttempts: terrain.namedAttempts,
		clock,
		requeueNamed
	});
	const removeClimbName = RemoveClimbName({
		climbs: terrain.climbs,
		athleteClimbs: terrain.athleteClimbs,
		namedAttempts: terrain.namedAttempts,
		requeueNamed
	});
	const recalculateAnalysis = RecalculateAnalysis({
		queue: analysisQueue,
		heatmap: {
			/** Throws the stored heatmaps away and asks for new ones. */
			async clear() {
				const cleared = await clearHeatmaps();
				// Every sport's map again, not only the one the next visit asks for.
				if (cleared.ok) heatmapRefresh.request();
				return cleared;
			}
		},
		estimateFtp: async () => {
			const estimated = await estimateFtp();
			return estimated.ok
				? { ok: true, value: estimated.value.reduce((sum, sport) => sum + sport.changed, 0) }
				: estimated;
		}
	});
	bus.on('TrackSaved', kickAnalysis);
	// The cockpit analyzed the recording while saving; only its track still needs terrain.
	bus.on('SessionSaved', ({ id }) => {
		void analysisQueue
			.adoptSavedRecording(id)
			.then(async (adopted) => {
				if (!adopted.ok) backgroundFailure(`Background analysis: ${adopted.error}`);
				// A ride beating the FTP in effect raises it before anything else is analyzed.
				const raised = await raiseFtp(id);
				if (!raised.ok) backgroundFailure(`Cannot update the estimated FTP: ${raised.error}`);
				await rescoreHeartRate();
			})
			.catch(reportFailure('Background analysis'))
			.finally(kickAnalysis);
	});
	// Never compete with a ride or an import for the main thread or storage.
	bus.on('RideStarted', () => {
		heatmapRefresh.pause('ride');
		analysisQueue.pause('ride');
	});
	bus.on('RideEnded', () => {
		heatmapRefresh.resume('ride');
		analysisQueue.resume('ride');
	});
	bus.on('ImportStarted', () => {
		heatmapRefresh.pause('import');
		analysisQueue.pause('import');
	});
	// The FTP history is estimated from the import before its rides are analyzed, so each
	// ride is scored once, against the FTP of its own date.
	// Every imported track asked for a refresh; one runs now for all of them.
	bus.on('ImportFinished', () => {
		heatmapRefresh.request();
		heatmapRefresh.resume('import');
	});
	bus.on('ImportFinished', ({ efforts }) => {
		void estimateFtp({
			efforts: efforts.map((effort) => ({
				recordingId: effort.recordingId,
				sport: effort.sport,
				at: effort.startedAt,
				watts: effort.twentyMinuteWatts
			}))
		})
			.then(reportEstimate)
			.catch(reportFailure('Cannot estimate FTP'))
			// Whatever the estimate did, the import is over: never leave the queue held.
			.finally(() => {
				analysisQueue.resume('import');
				kickAnalysis();
			});
	});
	bus.on('ThresholdsChanged', ({ sport, from }) => {
		void analysisQueue
			.requeueAfterThresholds(sport, from)
			.then((requeued) => {
				if (!requeued.ok) backgroundFailure(`Cannot reanalyze activities: ${requeued.error}`);
				else kickAnalysis();
			})
			.catch(reportFailure('Cannot reanalyze activities'));
	});
	bus.on('AnalysisQueueDrained', ({ recordings, remaining, error }) => {
		if (error) backgroundFailure(`Background analysis stopped: ${error}`);
		// Rides analyzed before any FTP applied (an older import, a history without a typed
		// FTP) get their estimate once everything is analyzed. The rebuild is idempotent: an
		// unchanged history announces nothing, so this settles after one rescoring pass.
		if (!recordings || remaining || error) return;
		void rescoreHeartRate();
		estimateAgain();
	});
	// A faulty ride can have caused an FTP; without it the other rides decide again.
	bus.on('ActivityDeleted', estimateAgain);
	// Existing history and anything left from a closed tab start once the app is idle.
	// Once the queue settles, a missing heatmap cache (first run after an update, or after a
	// recalculation dropped it) is prepared in the background instead of on the page.
	const startup = () => {
		void analysisQueue
			.start()
			.then(async () => {
				const maps = await terrain.heatmapOverviews.sports();
				if (maps.ok && !heatmapsPrepared(maps.value)) heatmapRefresh.request();
				// Up to 40 MB of earlier versions that nothing reads any more.
				const emptied = await terrain.oldHeatmaps.clear();
				if (!emptied.ok) backgroundFailure(emptied.error);
			})
			.catch(reportFailure('Cannot prepare the heatmap'));
	};
	whenIdle(startup, 5000);
	return {
		progress: readProgress(bindings.recordingRepository, clock),
		/** Fitness, fatigue and form from every sport's load added up per day, for the Athlete page. */
		combinedProgress: readCombinedProgress(bindings.recordingRepository, clock),
		/** A year of days, bests and thresholds, for the Time machine page. */
		timeMachine: readTimeMachine(bindings.recordingRepository, thresholds, clock),
		/** Latest all-sports fitness, fatigue and form for the Coach summary and Home. */
		combinedForm: readCombinedForm(bindings.recordingRepository, clock),
		/** Resting and highest heart rate, each null on its own, for the Athlete page. */
		readHeartLimits: readHeartLimits(bindings.recordingRepository, morning),
		/**
		 * The chosen figure on this device, for the Athlete page: localStorage, outside backups,
		 * cleared by the local erase.
		 */
		bodyChoice: localBodyChoiceStore(),
		activity: readActivity(bindings.recordingRepository),
		/** One activity with its power bands, calculation notes and neighbours, from summaries only. */
		activityDetail: readActivityDetail(bindings.recordingRepository, thresholds),
		addTypedSwim: async (input: TypedSwimInput) => {
			const saved = await analysisQueue.afterCurrent(() => addTypedSwim(input));
			if (saved.ok && saved.value.planId && saved.value.plannedSessionId)
				bus.emit('SessionSaved', {
					id: saved.value.id,
					planId: saved.value.planId,
					plannedSessionId: saved.value.plannedSessionId
				});
			return saved;
		},
		deleteActivity: async (id: ID) => {
			const deleted = await analysisQueue.afterCurrent(() => deleteActivity(id));
			if (deleted.ok) heatmapRefresh.request();
			return deleted;
		},
		/** Activities that are stored more than once. */
		doubles: readDoubles(bindings.recordingRepository),
		/** Earlier rides of the same workout, among the candidates riding found. */
		earlierRides: readEarlierRides(bindings.recordingRepository),
		/** One activity's samples for its page; laps and later charts compute in a kept worker. */
		openActivityStreams: openActivityStreams(
			bindings.analysisJobs.samples,
			activityStreamsInWorker()
		),
		/** Summaries of every saved activity for the list, week, month and year views. */
		activities: readActivityCalendar(bindings.recordingRepository, { thresholds }),
		/** Pending work and failures of the background analysis, with their reasons. */
		analysisStatus: () => analysisQueue.status(),
		/** Which named-climb catalog this install holds, so Settings can show it. */
		namedClimbCatalog,
		/** One recording's or track's analysis job, or null before the queue has seen it. */
		analysisJob: analysisQueue.job,
		/** Give failed analyses fresh attempts and start them. */
		retryFailedAnalysis: async () => {
			const retried = await analysisQueue.retryFailed();
			if (retried.ok) kickAnalysis();
			return retried;
		},
		/** Recalculate load, climbs or the heatmap from stored activities. */
		recalculateAnalysis: (choice: RecalculationChoice) => recalculateAnalysis(choice),
		/** Name a detected climb's group (or rename it); every ride is matched again. */
		nameClimb,
		/** Forget the athlete's name for a climb's group. */
		removeClimbName,
		/** One sport's dated thresholds from Settings, newest first. */
		readThresholdHistory: readThresholdHistory(thresholds),
		/** Every dated body weight, whichever sport's entry holds it. */
		readWeightHistory: readWeightHistory(thresholds),
		/** The Athlete thresholds in effect for a sport now, for prefilling the cockpit. */
		readCurrentThresholds: (sport: string) =>
			readThresholdsInEffect(thresholds)(sport, clock.now()),
		/** The athlete's body weight in kg now, from the dated threshold entries; null if never entered. */
		readCurrentBodyWeight: () => readBodyWeight(thresholds)(clock.now()),
		/** The body weight in effect at one moment, for dating an imported weighing. */
		readBodyWeightAt: (at: number) => readBodyWeight(thresholds)(at),
		/** Heart rate and pace zones from the thresholds in effect now; display only. */
		readCurrentZones: readCurrentZones(thresholds, clock),
		/** Today's thresholds of a sport, their age and what the last 90 days support. */
		readThresholdOverview: readThresholdOverview(thresholds, bindings.recordingRepository, clock),
		/** Heart rate at effort against your usual and long-session decoupling; information only. */
		readAerobicSignals: readAerobicSignals(bindings.recordingRepository, clock),
		/** What saving an entry would replace, rescore and change in today's zones. */
		previewThresholdEntry: previewThresholdEntry(thresholds, bindings.recordingRepository, clock),
		recordThresholdEntry: (input: ThresholdEntryInput) => recordThreshold(input),
		/** Add weights of earlier days from a connected service; a day with a weight keeps it. */
		recordPastWeights: (weights: readonly PastWeight[]) => recordPastWeights(weights),
		/** Set or clear one value on one date; the date's other values stay. */
		editThreshold: EditThreshold(thresholds, clock, bus),
		/** Threshold pace from critical speed or a chosen 30-minute test; nothing saved. */
		readPaceEstimates: readPaceEstimates(bindings.recordingRepository, clock),
		/** Save the pace estimate the athlete reviewed; a typed pace on that date is kept. */
		recordEstimatedPace: (input: EstimatedPaceInput) => recordEstimatedPace(input),
		/** Threshold heart rate at FTP or from the best 20 minutes; nothing saved. */
		readHrEstimates: readHrEstimates(bindings.recordingRepository, thresholds, clock),
		/** Save the heart rate estimate the athlete reviewed; a typed one on that date is kept. */
		recordEstimatedHr: (input: EstimatedHrInput) => recordEstimatedHr(input),
		/** Today's check-in and the coverage declaration, for prefilling the Coach inputs. */
		readAthleteInputs: async () => {
			try {
				const today = localDay(clock.now());
				const declared = await coverage.get();
				if (!declared.ok) return declared;
				return ok({ wellness: (await wellness.get(today)) ?? null, coverage: declared.value });
			} catch (error) {
				return err(`Cannot read athlete inputs: ${String(error)}`);
			}
		},
		checkInWellness: async (answers: WellnessAnswers) => {
			const saved = await recordWellness(answers);
			if (saved.ok)
				await recheck(
					`wellness:${saved.value.id}:${saved.value.at}`,
					`Coach checked the plan after the wellness check-in for ${saved.value.id}.`
				);
			return saved;
		},
		declareRecordingCoverage: async (since: string | null) => {
			const saved = await declareCoverage(since);
			if (saved.ok)
				await recheck(
					`coverage:${saved.value?.declaredAt ?? clock.now()}`,
					saved.value
						? `Coach checked the plan after you declared complete recording from ${new Date(saved.value.since).toISOString().slice(0, 10)}.`
						: 'Coach checked the plan after you withdrew the complete-recording declaration.'
				);
			return saved;
		},
		/** Store overnight readings from a connected service; changed days announce themselves. */
		recordMorningReadings: (inputs: readonly MorningReadingInput[]) => recordMorning(inputs),
		/** Stored overnight readings, oldest day first. */
		readMorningReadings: readMorningReadings(morning),
		/** The newest day with an overnight reading, where a wellness sync resumes. */
		readNewestMorningDay: readNewestMorningDay(morning),
		rateSessionEffort: async (id: ID, sessionRpe: number | null) => {
			const saved = await rateEffort(id, sessionRpe);
			if (saved.ok)
				await recheck(
					`rpe:${id}:${clock.now()}`,
					`Coach checked the plan after you rated session effort for activity ${id}.`
				);
			return saved;
		}
	};
}
