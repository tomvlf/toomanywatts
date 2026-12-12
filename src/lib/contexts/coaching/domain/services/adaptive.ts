import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import { sportId } from '$lib/shared-kernel/sports';
import type {
	AdaptationEvidence,
	AdaptationRecording,
	AppliedRule,
	Plan,
	PlanWeek,
	PlannedSession,
	WorkoutReference
} from '../model';
import { addDays, dateTimestamp } from './dates';
import { comparable, loadSpikes, plannedLoad, weekLoads } from './sport-load';

export type AdaptivePlanInput = Readonly<{
	plan: Plan;
	at: number;
	confirmedMissedSessionIds: readonly ID[];
	evidence: AdaptationEvidence;
	workouts: readonly WorkoutReference[];
}>;

export type AdaptivePlanResult = Readonly<{
	plan: Plan;
	appliedRules: readonly AppliedRule[];
	unavailableRules: readonly AppliedRule[];
	missedSessionIds: readonly ID[];
	changedSessionIds: readonly ID[];
}>;

const DAY = 86_400_000;
const rule = (id: string, explanation: string): AppliedRule => ({ id, explanation });
const total = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0);
const within = (value: number | null): boolean =>
	value === null || (Number.isFinite(value) && value >= 0);
const onDate = (timestamp: number, date: string): boolean =>
	new Date(timestamp).toISOString().slice(0, 10) === date;

function validate(input: AdaptivePlanInput): string | null {
	if (!Number.isFinite(input.at) || !Number.isFinite(new Date(input.at).getTime()))
		return 'Adaptation requires a valid clock timestamp.';
	if (
		!Array.isArray(input.evidence.recordings) ||
		!Array.isArray(input.evidence.wellness) ||
		typeof input.evidence.recordingsComplete !== 'boolean' ||
		typeof input.evidence.wellnessComplete !== 'boolean'
	)
		return 'Adaptation evidence must include recording and wellness arrays with explicit coverage.';
	const recordings = input.evidence.recordings;
	for (const recording of recordings) {
		if (
			!recording ||
			typeof recording.id !== 'string' ||
			!recording.id.trim() ||
			(recording.plannedSessionId !== null &&
				(typeof recording.plannedSessionId !== 'string' || !recording.plannedSessionId.trim())) ||
			!Number.isFinite(recording.recordedAt) ||
			!Number.isFinite(new Date(recording.recordedAt).getTime()) ||
			recording.recordedAt > input.at ||
			[
				recording.durationMinutes,
				recording.tss,
				recording.zoneMinutesTotal,
				recording.z1z2Minutes,
				recording.z4plusMinutes,
				recording.z5plusMinutes,
				recording.sessionRpe
			].some((value) => !within(value)) ||
			(recording.sessionRpe !== null && recording.sessionRpe > 10) ||
			(recording.zoneMinutesTotal !== null &&
				((recording.z1z2Minutes !== null && recording.z1z2Minutes > recording.zoneMinutesTotal) ||
					(recording.z4plusMinutes !== null &&
						recording.z4plusMinutes > recording.zoneMinutesTotal) ||
					(recording.z5plusMinutes !== null &&
						recording.z4plusMinutes !== null &&
						recording.z5plusMinutes > recording.z4plusMinutes)))
		)
			return `Adaptation recording ${recording.id} contains invalid or future measurements.`;
	}
	for (const checkIn of input.evidence.wellness) {
		if (
			!checkIn ||
			!Number.isFinite(checkIn.at) ||
			!Number.isFinite(new Date(checkIn.at).getTime()) ||
			checkIn.at > input.at ||
			[checkIn.sleep, checkIn.fatigue, checkIn.stress, checkIn.soreness].some(
				(value) => value !== null && (!Number.isInteger(value) || value < 1 || value > 7)
			)
		)
			return 'Adaptation wellness evidence contains invalid or future measurements.';
	}
	if (new Set(input.confirmedMissedSessionIds).size !== input.confirmedMissedSessionIds.length)
		return 'Confirmed missed session IDs must be unique.';
	if (
		new Set(input.workouts.map((workout) => workout.id)).size !== input.workouts.length ||
		input.workouts.some(
			(workout) =>
				!workout ||
				typeof workout.id !== 'string' ||
				!workout.id.trim() ||
				!Number.isFinite(workout.minutes) ||
				workout.minutes <= 0 ||
				!['easy', 'hard'].includes(workout.intensity) ||
				!within(workout.estimatedTss)
		)
	)
		return 'Adaptation workout references must have unique IDs and valid prescription metadata.';
	return null;
}

function sumRecordings(
	recordings: readonly AdaptationRecording[],
	from: number,
	through: number,
	select: (recording: AdaptationRecording) => number | null
): number | null {
	const selected = recordings.filter(
		(recording) => recording.recordedAt >= from && recording.recordedAt <= through
	);
	if (selected.some((recording) => select(recording) === null)) return null;
	return total(selected.map((recording) => select(recording)!));
}

function recalculateWeek(week: PlanWeek, sessions: readonly PlannedSession[]): PlanWeek {
	const scheduled = sessions.filter(
		(session) => session.status === 'planned' || session.status === 'completed'
	);
	const sportLoads = weekLoads(week).map((source) => ({
		...source,
		scheduledTss: plannedLoad(source, scheduled)
	}));
	return {
		...week,
		sessions,
		scheduledMinutes: total(scheduled.map((session) => session.minutes)),
		...(week.sportLoads && { sportLoads }),
		scheduledTss: sportLoads.length === 1 ? sportLoads[0].scheduledTss : null
	};
}

export function adaptPlan(input: AdaptivePlanInput): Result<AdaptivePlanResult> {
	const invalid = validate(input);
	if (invalid) return err(invalid);
	const { plan, evidence, at, workouts } = input;
	const today = new Date(at).toISOString().slice(0, 10);
	const todayStart = dateTimestamp(today)!;
	const unavailableRules: AppliedRule[] = [];
	const appliedRules: AppliedRule[] = [];
	const missedSessionIds = [...input.confirmedMissedSessionIds].sort();
	const knownSessions = new Map(
		plan.weeks.flatMap((week) => week.sessions.map((session) => [session.id, session] as const))
	);
	for (const recording of evidence.recordings) {
		const linked = recording.plannedSessionId && knownSessions.get(recording.plannedSessionId);
		if (linked && sportId(recording.sport) !== sportId(linked.sport))
			return err(
				`Recording ${recording.id} and planned session ${linked.id} have different sports.`
			);
	}
	for (const id of missedSessionIds) {
		const session = knownSessions.get(id);
		if (!session) return err(`Confirmed missed session ${id} is not in plan ${plan.id}.`);
		if (session.date > today) return err(`Future session ${id} cannot be marked missed.`);
		if (session.status === 'completed' || session.status === 'withheld')
			return err(`Session ${id} is not an outstanding planned session.`);
		if (evidence.recordings.some((recording) => recording.plannedSessionId === id))
			return err(`Session ${id} cannot be both recorded and confirmed missed.`);
	}
	const markedMissed = new Set(missedSessionIds);
	const changed = new Set<ID>();
	let weeks = plan.weeks.map((week) =>
		recalculateWeek(
			week,
			week.sessions.map((session) => {
				const matched = evidence.recordings.some(
					(recording) => recording.plannedSessionId === session.id
				);
				if (markedMissed.has(session.id) && session.status !== 'missed') {
					changed.add(session.id);
					return { ...session, status: 'missed' };
				}
				if (matched && session.status === 'planned') {
					changed.add(session.id);
					return { ...session, status: 'completed' };
				}
				return session;
			})
		)
	);

	if (changed.size) {
		appliedRules.push(
			rule(
				'session-reconciliation',
				'Recorded linked sessions are marked completed; only explicitly confirmed missed sessions are marked missed. Absence of a recording is never treated as proof of a missed workout.'
			)
		);
	}
	for (const session of plan.weeks.flatMap((week) => week.sessions)) {
		const recording = evidence.recordings.find(
			(item) => item.plannedSessionId === session.id && session.status === 'planned'
		);
		if (!recording || recording.durationMinutes === null) continue;
		if (recording.durationMinutes < session.minutes) {
			appliedRules.push(
				rule(
					'session-short',
					`Recorded duration for ${session.id} was shorter than planned; do not add make-up duration.`
				)
			);
		} else if (recording.durationMinutes > session.minutes) {
			appliedRules.push(
				rule(
					'session-over',
					`Recorded duration for ${session.id} exceeded planned duration; preserve recovery and evaluate measured load before adding any work.`
				)
			);
		}
	}
	for (const id of missedSessionIds) {
		if (changed.has(id))
			appliedRules.push(
				rule(
					'missed-session-no-make-up',
					`Confirmed missed session ${id} is retained as missed; its load is not moved or added to another day.`
				)
			);
	}

	const flatSessions = (): PlannedSession[] => weeks.flatMap((week) => week.sessions);
	const replaceHardSession = (sessionId: ID, ruleId: string, explanation: string): boolean => {
		let found = false;
		weeks = weeks.map((week) =>
			recalculateWeek(
				week,
				week.sessions.map((session) => {
					if (
						session.id !== sessionId ||
						session.status !== 'planned' ||
						session.intensity !== 'hard'
					)
						return session;
					found = true;
					const easyWorkouts = workouts
						.filter(
							(workout) =>
								workout.intensity === 'easy' &&
								sportId(workout.sport) === sportId(session.sport) &&
								workout.minutes <= session.minutes &&
								(session.estimatedTss === null ||
									(comparable(workout, session) &&
										workout.estimatedTss !== null &&
										workout.estimatedTss <= session.estimatedTss))
						)
						.sort((a, b) => b.minutes - a.minutes || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
					const replacement = easyWorkouts[0];
					changed.add(session.id);
					if (!replacement)
						return {
							...session,
							status: 'withheld',
							appliedRules: [...session.appliedRules, rule(ruleId, explanation)]
						};
					return {
						...session,
						workoutId: replacement.id,
						loadMethod: comparable(session, replacement) ? session.loadMethod : 'none',
						minutes: replacement.minutes,
						intensity: 'easy',
						estimatedTss: session.estimatedTss === null ? null : replacement.estimatedTss,
						appliedRules: [...session.appliedRules, rule(ruleId, explanation)]
					};
				})
			)
		);
		if (found) appliedRules.push(rule(ruleId, explanation));
		return found;
	};
	const reduceSessions = (
		sessions: readonly PlannedSession[],
		maximum: number,
		ruleId: string,
		explanation: string
	): number => {
		let reduced = 0;
		for (const session of sessions) {
			if (reduced >= maximum) break;
			if (session.status === 'planned' && session.intensity === 'hard') {
				if (replaceHardSession(session.id, ruleId, explanation)) reduced += 1;
			}
		}
		if (!reduced)
			appliedRules.push(
				rule(ruleId, `${explanation} No eligible hard session remained to change.`)
			);
		return reduced;
	};
	const keepTodayEasy = (ruleId: string, explanation: string): void => {
		const todayHard = flatSessions().find(
			(session) =>
				session.date === today && session.status === 'planned' && session.intensity === 'hard'
		);
		if (todayHard) replaceHardSession(todayHard.id, ruleId, explanation);
		else appliedRules.push(rule(ruleId, `${explanation} No hard session is scheduled today.`));
	};
	const unavailable = (id: string, explanation: string): void => {
		unavailableRules.push(rule(id, explanation));
	};
	const recordingWindow = (from: number, through: number) =>
		evidence.recordings.filter(
			(recording) => recording.recordedAt >= from && recording.recordedAt <= through
		);
	const yesterday = addDays(today, -1);
	const yesterdayStart = dateTimestamp(yesterday)!;
	const yesterdayWeek = plan.weeks.find(
		(week) => week.startDate <= yesterday && yesterday <= week.endDate
	);
	const daily = loadSpikes(
		yesterdayWeek,
		recordingWindow(yesterdayStart, todayStart - 1),
		yesterday
	);
	if (!evidence.recordingsComplete || daily.incomplete) {
		unavailable(
			'guardrail-yesterday-hard-unavailable',
			'Yesterday’s comparison needs complete recording coverage and compatible measured and planned load for each sport.'
		);
	}
	if (evidence.recordingsComplete && daily.breaches.length) {
		keepTodayEasy(
			'guardrail-yesterday-hard',
			`Yesterday’s ${daily.breaches.join(', ')} exceeded 1.5 times the greater of planned daily load and the phase daily average; keep today easy.`
		);
	}

	const last48Start = at - 48 * 60 * 60 * 1000;
	const z5Plus = evidence.recordingsComplete
		? sumRecordings(evidence.recordings, last48Start, at, (item) => item.z5plusMinutes)
		: null;
	if (!evidence.recordingsComplete || z5Plus === null) {
		unavailable(
			'guardrail-high-zone-time-unavailable',
			'Complete 48-hour recording coverage and Z5-Z7 minutes are required; missing zone time is not treated as zero.'
		);
	} else if (z5Plus >= 25) {
		keepTodayEasy(
			'guardrail-high-zone-time',
			`Recorded Z5-Z7 time in the rolling 48-hour period is ${z5Plus} minutes (at least 25); keep today's planned session easy.`
		);
	}
	const sevenDayStart = todayStart - 7 * DAY;
	const sevenDayThrough = todayStart - 1;
	const recent = recordingWindow(sevenDayStart, sevenDayThrough);
	const targets = plan.polarizationTargets;
	const zoneTotals =
		evidence.recordingsComplete &&
		recent.every(
			(item) =>
				item.zoneMinutesTotal !== null && item.z1z2Minutes !== null && item.z4plusMinutes !== null
		)
			? {
					total: total(recent.map((item) => item.zoneMinutesTotal!)),
					z1z2: total(recent.map((item) => item.z1z2Minutes!)),
					z4plus: total(recent.map((item) => item.z4plusMinutes!))
				}
			: null;
	if (!targets || !evidence.recordingsComplete || !zoneTotals || zoneTotals.total === 0) {
		unavailable(
			'guardrail-polarization-unavailable',
			'Polarization comparison requires explicit plan targets, complete recording coverage and measured zone totals.'
		);
	} else {
		const z1z2Percent = (zoneTotals.z1z2 / zoneTotals.total) * 100;
		const z4plusPercent = (zoneTotals.z4plus / zoneTotals.total) * 100;
		if (z4plusPercent > targets.z4plusPercent + 8 || z1z2Percent < targets.z1z2Percent - 10) {
			reduceSessions(
				flatSessions().filter((session) => session.date >= today),
				2,
				'guardrail-polarization-breach',
				'Recent measured zone distribution breached the explicitly declared plan target; lower up to the next two hard sessions by using an existing easy workout or withholding the session.'
			);
		}
	}

	const lastPlanWeek = [...plan.weeks]
		.filter((week) => week.endDate < today)
		.sort((a, b) => b.endDate.localeCompare(a.endDate))[0];
	const lastWeekStart = lastPlanWeek ? dateTimestamp(lastPlanWeek.startDate) : null;
	const lastWeekEnd = lastPlanWeek ? dateTimestamp(addDays(lastPlanWeek.endDate, 1))! - 1 : null;
	const weekly =
		lastWeekStart !== null && lastWeekEnd !== null
			? loadSpikes(lastPlanWeek, recordingWindow(lastWeekStart, lastWeekEnd))
			: null;
	const weeklyScaleReasons: AppliedRule[] = [];
	if (!evidence.recordingsComplete || !weekly || weekly.incomplete) {
		unavailable(
			'guardrail-weekly-load-spike-unavailable',
			'Previous-plan-week comparison requires complete coverage and compatible measured and positive planned load for each sport.'
		);
	}
	if (evidence.recordingsComplete && weekly?.breaches.length) {
		weeklyScaleReasons.push(
			rule(
				'guardrail-weekly-load-spike',
				`Previous-plan-week ${weekly.breaches.join(', ')} exceeded 1.5 times planned load.`
			)
		);
	}

	const fourteenDayStart = todayStart - 14 * DAY;
	const history = recordingWindow(fourteenDayStart, todayStart - 1);
	const sports = [...new Set(history.map((recording) => sportId(recording.sport)))].sort();
	if (!evidence.recordingsComplete || !sports.length)
		unavailable(
			'guardrail-training-monotony-unavailable',
			'Training monotony requires fourteen complete days and positive measured load.'
		);
	for (const sport of sports) {
		if (!evidence.recordingsComplete) break;
		const records = history.filter((item) => sportId(item.sport) === sport);
		const dailyLoads = Array.from({ length: 14 }, (_, day) =>
			sumRecordings(
				records,
				fourteenDayStart + day * DAY,
				fourteenDayStart + (day + 1) * DAY - 1,
				(recording) => (comparable(records[0], recording) ? recording.tss : null)
			)
		);
		const measuredDailyLoads = dailyLoads.filter((load): load is number => load !== null);
		if (measuredDailyLoads.length !== 14) {
			unavailable(
				'guardrail-training-monotony-unavailable',
				`Fourteen complete calendar days of compatible ${sport} load are required to evaluate training monotony.`
			);
		} else {
			const meanDailyTss = total(measuredDailyLoads) / measuredDailyLoads.length;
			const standardDeviation = Math.sqrt(
				total(measuredDailyLoads.map((load) => (load - meanDailyTss) ** 2)) /
					measuredDailyLoads.length
			);
			if (meanDailyTss === 0) {
				unavailable(
					'guardrail-training-monotony-unavailable',
					'Training monotony is undefined when measured load is zero for the full period.'
				);
			} else if (standardDeviation === 0 || meanDailyTss / standardDeviation > 2) {
				weeklyScaleReasons.push(
					rule(
						'guardrail-training-monotony',
						`Foster daily-load monotony for ${sport} over the prior fourteen days exceeded 2.0.`
					)
				);
			}
		}
	}

	if (weeklyScaleReasons.length) {
		const nextWeek = weeks.find(
			(week) =>
				week.startDate > today && week.sessions.some((session) => session.status === 'planned')
		);
		const reasonText = weeklyScaleReasons.map((item) => item.explanation).join(' ');
		appliedRules.push(...weeklyScaleReasons);
		if (nextWeek && weekLoads(nextWeek).some((item) => item.targetTss !== null)) {
			const sportLoads = weekLoads(nextWeek).map((item) => ({
				...item,
				targetTss: item.targetTss === null ? null : Math.floor(item.targetTss * 0.85)
			}));
			const targetTss = sportLoads.length === 1 ? sportLoads[0].targetTss : null;
			weeks = weeks.map((week) =>
				week.id === nextWeek.id ? { ...week, targetTss, sportLoads } : week
			);
			const upcomingHard = flatSessions().filter(
				(session) =>
					session.date >= nextWeek.startDate &&
					session.date <= nextWeek.endDate &&
					session.status === 'planned' &&
					session.intensity === 'hard'
			);
			reduceSessions(
				upcomingHard.slice(0, 1),
				1,
				'guardrail-weekly-load-reduction',
				`${reasonText} Reduce next-microcycle TSS budget by 15% and remove one hard session.`
			);
			for (const budget of sportLoads) {
				let updatedWeek = weeks.find((week) => week.id === nextWeek.id)!;
				while (
					weekLoads(updatedWeek).some(
						(load) =>
							load.sport === budget.sport &&
							load.targetTss !== null &&
							load.scheduledTss !== null &&
							load.scheduledTss > load.targetTss
					)
				) {
					const nextHard = updatedWeek.sessions.find(
						(session) =>
							session.status === 'planned' &&
							session.intensity === 'hard' &&
							comparable(session, budget)
					);
					if (nextHard) {
						replaceHardSession(
							nextHard.id,
							'guardrail-weekly-load-reduction',
							'Reduce scheduled load to the lower next-microcycle TSS budget; do not move removed load to another day.'
						);
					} else {
						const highestLoad = [...updatedWeek.sessions]
							.filter((session) => session.status === 'planned' && comparable(session, budget))
							.sort(
								(a, b) =>
									(b.estimatedTss ?? 0) - (a.estimatedTss ?? 0) ||
									(a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
							)[0];
						if (!highestLoad) break;
						changed.add(highestLoad.id);
						weeks = weeks.map((week) =>
							week.id === updatedWeek.id
								? recalculateWeek(
										week,
										week.sessions.map((session) =>
											session.id === highestLoad.id
												? {
														...session,
														status: 'withheld',
														appliedRules: [
															...session.appliedRules,
															rule(
																'guardrail-weekly-load-reduction',
																'Withhold the next highest-load session to meet the reduced weekly TSS budget; do not move it to another day.'
															)
														]
													}
												: session
										)
									)
								: week
						);
					}
					updatedWeek = weeks.find((week) => week.id === nextWeek.id)!;
				}
			}
		} else {
			appliedRules.push(
				rule(
					'guardrail-weekly-load-reduction-unavailable',
					`${reasonText} No upcoming microcycle with a known TSS budget is available to reduce.`
				)
			);
		}
	}

	const todayCheckIn = evidence.wellness
		.filter((item) => onDate(item.at, today))
		.sort((a, b) => b.at - a.at)[0];
	if (!evidence.wellnessComplete || !todayCheckIn || todayCheckIn.soreness === null) {
		unavailable(
			'guardrail-soreness-unavailable',
			'A same-day measured soreness value and complete wellness coverage are required.'
		);
	} else if (todayCheckIn.soreness >= 6) {
		reduceSessions(
			flatSessions().filter((session) => session.date === today),
			1,
			'guardrail-soreness',
			'Reported soreness is at least 6 on the source scale; withhold hard work today in favor of an existing easy session.'
		);
	}
	if (
		!evidence.wellnessComplete ||
		!todayCheckIn ||
		[todayCheckIn.sleep, todayCheckIn.fatigue, todayCheckIn.stress, todayCheckIn.soreness].some(
			(value) => value === null
		)
	) {
		unavailable(
			'guardrail-hooper-unavailable',
			'The same-day sleep, fatigue, stress and soreness values plus complete wellness coverage are required.'
		);
	} else if (
		todayCheckIn.sleep! + todayCheckIn.fatigue! + todayCheckIn.stress! + todayCheckIn.soreness! >=
		18
	) {
		reduceSessions(
			flatSessions().filter((session) => session.date === today),
			1,
			'guardrail-hooper-load',
			'The measured sleep, fatigue, stress and soreness score totals at least 18; avoid hard work today.'
		);
	}

	const threeDayStart = todayStart - 2 * DAY;
	const threeDayRecordings = recordingWindow(threeDayStart, at);
	if (
		!evidence.recordingsComplete ||
		!threeDayRecordings.length ||
		threeDayRecordings.some((item) => item.sessionRpe === null)
	) {
		unavailable(
			'guardrail-session-rpe-unavailable',
			'Three-day mean session-RPE requires complete recording coverage and a measured RPE for every recording in the period.'
		);
	} else {
		const meanRpe =
			total(threeDayRecordings.map((item) => item.sessionRpe!)) / threeDayRecordings.length;
		const todayHard = flatSessions().find(
			(session) =>
				session.date === today && session.status === 'planned' && session.intensity === 'hard'
		);
		if (meanRpe >= 7 && todayHard)
			replaceHardSession(
				todayHard.id,
				'guardrail-high-session-rpe',
				`Three-day mean session-RPE is ${meanRpe.toFixed(1)} (at least 7); use an existing easy workout today.`
			);
		else if (meanRpe >= 7)
			appliedRules.push(
				rule(
					'guardrail-high-session-rpe',
					`Three-day mean session-RPE is ${meanRpe.toFixed(1)} (at least 7); no hard session is scheduled today.`
				)
			);
	}

	const futureHard = flatSessions()
		.filter(
			(session) =>
				session.date >= today && session.status === 'planned' && session.intensity === 'hard'
		)
		.sort((a, b) => a.date.localeCompare(b.date));
	for (let index = 1; index < futureHard.length; index += 1) {
		const prior = futureHard[index - 1]!;
		const current = futureHard[index]!;
		if (dateTimestamp(current.date)! - dateTimestamp(prior.date)! < 2 * DAY) {
			replaceHardSession(
				current.id,
				'guardrail-hard-spacing',
				'Preserve at least two calendar days between remaining planned hard sessions.'
			);
		}
	}
	if (plan.weeks.some((week) => week.phase === 'taper' && week.endDate >= today))
		appliedRules.push(
			rule(
				'taper-integrity',
				'Adaptation does not add or move sessions during taper; any guardrail action only maintains or reduces the existing taper load.'
			)
		);
	appliedRules.push(
		rule(
			'ramp-rate',
			'Adaptation adds no sessions or training load; missed work is not redistributed and all changes preserve the existing ramp ceiling.'
		)
	);

	const normalizedWeeks = weeks.map((week) => recalculateWeek(week, week.sessions));
	const wasChanged =
		changed.size > 0 ||
		normalizedWeeks.some((week, index) => {
			const original = plan.weeks[index];
			return (
				week.sportLoads?.some(
					(load, i) =>
						load.targetTss !== original?.sportLoads?.[i]?.targetTss ||
						load.scheduledTss !== original?.sportLoads?.[i]?.scheduledTss
				) ||
				week.targetTss !== original?.targetTss ||
				week.scheduledMinutes !== original?.scheduledMinutes ||
				week.scheduledTss !== original?.scheduledTss
			);
		});
	const nextPlan: Plan = {
		...plan,
		revision: wasChanged ? plan.revision + 1 : plan.revision,
		weeks: normalizedWeeks,
		workoutIds: [
			...new Set(
				normalizedWeeks.flatMap((week) => week.sessions.map((session) => session.workoutId))
			)
		].sort()
	};
	return ok({
		plan: nextPlan,
		appliedRules,
		unavailableRules,
		missedSessionIds,
		changedSessionIds: [...changed].sort()
	});
}
