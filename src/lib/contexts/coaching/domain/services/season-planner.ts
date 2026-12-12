import { err, ok, type Result } from '$lib/shared-kernel/types';
import type {
	AppliedRule,
	GeneratePlanInput,
	Plan,
	PlannedSession,
	PlanWeek,
	WorkoutReference
} from '../model';
import { addDays, dateTimestamp, daysBetween, weekday } from './dates';
import { PERIODIZATION_TEMPLATES, phaseOnDate, taperDays } from './phase-policy';

const VOLUME_TIERS = { low: [240, 360], medium: [420, 600], high: [660, 900] } as const;
const rule = (id: string, explanation: string): AppliedRule => ({ id, explanation });
const positive = (value: number): boolean => Number.isFinite(value) && value > 0;
const measured = (value: number | null): boolean =>
	value === null || (Number.isFinite(value) && value >= 0);
const compareId = (a: WorkoutReference, b: WorkoutReference): number =>
	a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

function totalTss(sessions: readonly PlannedSession[]): number | null {
	let total = 0;
	for (const session of sessions) {
		if (session.estimatedTss === null) return null;
		total += session.estimatedTss;
	}
	return total;
}

function validate(
	input: GeneratePlanInput,
	catalog: readonly WorkoutReference[],
	at: number
): string | null {
	if (!input.id.trim() || !input.goal.id.trim() || !input.goal.name.trim())
		return 'Plan and goal IDs and goal name are required.';
	if (dateTimestamp(input.startDate) === null || dateTimestamp(input.goal.date) === null)
		return 'Plan dates must be valid YYYY-MM-DD calendar dates.';
	const duration = daysBetween(input.startDate, input.goal.date);
	if (duration < 1 || duration > 366) return 'The goal must be 1 to 366 days after the plan start.';
	if (!Number.isFinite(at) || !Number.isFinite(new Date(at).getTime()))
		return 'The clock must supply a valid timestamp.';
	const today = new Date(at).toISOString().slice(0, 10);
	if (input.startDate < today) return 'A new plan cannot start before the clock date (UTC).';
	if (
		!Object.hasOwn(VOLUME_TIERS, input.volumeTier) ||
		!Object.hasOwn(PERIODIZATION_TEMPLATES, input.periodization) ||
		!['A', 'B', 'C'].includes(input.goal.priority)
	)
		return 'Unknown volume tier, periodization model or goal priority.';
	if (!positive(input.weeklyMinutes)) return 'Weekly minutes must be positive and finite.';
	if (
		!input.availability.length ||
		input.availability.some(
			(day) =>
				!Number.isInteger(day.weekday) ||
				day.weekday < 0 ||
				day.weekday > 6 ||
				!positive(day.minutes)
		) ||
		new Set(input.availability.map((day) => day.weekday)).size !== input.availability.length
	)
		return 'Availability must contain unique weekdays (0-6) with positive, finite minutes.';
	const evidence = input.evidence;
	if (!['supported', 'limited', 'missing'].includes(evidence.sufficiency))
		return 'Evidence must declare its training-history sufficiency.';
	if (
		!measured(evidence.recentWeeklyMinutes) ||
		!measured(evidence.recentWeeklyTss) ||
		!measured(evidence.longestSessionMinutes) ||
		(evidence.ftpWatts !== null && !positive(evidence.ftpWatts))
	)
		return 'Evidence must use null for missing values and finite, non-negative measurements.';
	if (evidence.asOf !== null && (dateTimestamp(evidence.asOf) === null || evidence.asOf > today))
		return 'Evidence date must be valid and cannot be in the future.';
	if (
		catalog.some(
			(workout) =>
				!workout.id.trim() ||
				!positive(workout.minutes) ||
				!['easy', 'hard'].includes(workout.intensity) ||
				!measured(workout.estimatedTss)
		) ||
		new Set(catalog.map((workout) => workout.id)).size !== catalog.length
	)
		return 'Workout references must have unique IDs, positive duration and valid intensity/load.';
	if (
		input.polarizationTargets !== undefined &&
		input.polarizationTargets !== null &&
		(!Number.isFinite(input.polarizationTargets.z1z2Percent) ||
			!Number.isFinite(input.polarizationTargets.z4plusPercent) ||
			input.polarizationTargets.z1z2Percent < 0 ||
			input.polarizationTargets.z4plusPercent < 0 ||
			input.polarizationTargets.z1z2Percent > 100 ||
			input.polarizationTargets.z4plusPercent > 100 ||
			input.polarizationTargets.z1z2Percent + input.polarizationTargets.z4plusPercent > 100)
	)
		return 'Polarization targets must be finite percentages totaling no more than 100%.';
	return null;
}

export function buildSeasonPlan(
	input: GeneratePlanInput,
	catalog: readonly WorkoutReference[],
	generatedAt: number
): Result<Plan> {
	const invalid = validate(input, catalog, generatedAt);
	if (invalid) return err(invalid);
	const { evidence } = input;
	const today = new Date(generatedAt).toISOString().slice(0, 10);
	const fresh = evidence.asOf !== null && daysBetween(evidence.asOf, today) <= 7;
	const recentMinutes = evidence.recentWeeklyMinutes;
	const supported =
		fresh &&
		evidence.sufficiency === 'supported' &&
		evidence.ftpWatts !== null &&
		recentMinutes !== null &&
		recentMinutes > 0;
	const rampRate = supported ? 0.05 : 0.025;
	const total = daysBetween(input.startDate, input.goal.date);
	const tier = VOLUME_TIERS[input.volumeTier];
	const availabilityMinutes = input.availability.reduce((sum, day) => sum + day.minutes, 0);
	const capacity = Math.min(input.weeklyMinutes, tier[1], availabilityMinutes);
	const rules: AppliedRule[] = [
		rule(
			'periodization',
			`${input.periodization} phase template; this is a planning heuristic, not a prediction.`
		),
		rule(
			'volume-cap',
			`Weekly volume is capped at ${capacity} minutes by requested volume, tier and availability.`
		),
		rule(
			'ramp-rate',
			`Projected volume and known TSS may grow at most ${rampRate * 100}% above the prior four-week envelope.`
		),
		rule(
			'hard-spacing',
			'Hard sessions are separated by at least two calendar days, including across weeks.'
		),
		rule(
			'not-medical-advice',
			'Training support, not medical advice or a guarantee of performance or injury prevention.'
		)
	];
	if (capacity < tier[0])
		rules.push(
			rule(
				'volume-feasibility',
				`Available/requested volume is below the ${input.volumeTier} tier minimum (${tier[0]} minutes). The plan does not promise the goal is achievable.`
			)
		);
	if (!supported)
		rules.push(
			rule(
				'missing-evidence',
				'FTP or recent dated training evidence is missing or stale. Use easy sessions, low confidence and a conservative starting ceiling of 90 minutes; missing data does not prove rest.'
			)
		);
	if (total < 21)
		rules.push(
			rule(
				'short-lead-time',
				'Less than 21 days remain: do not compress hard build work into the available days.'
			)
		);
	if (catalog.every((workout) => workout.intensity === 'hard'))
		return err(
			'No easy workout is available. Supply an easy stable workout ID; sessions will not be fabricated.'
		);

	const workouts = [...catalog].sort(compareId);
	const weeks: PlanWeek[] = [];
	let lastHard: string | null = null;
	let normalMinutes = Math.min(capacity, supported && recentMinutes !== null ? recentMinutes : 90);
	let normalTss = supported ? evidence.recentWeeklyTss : null;
	let normalScheduled: number | null = null;
	let normalScheduledTss: number | null = null;
	const taperStart = addDays(input.goal.date, -taperDays(input));
	const taperWeekCount = Math.ceil(
		(total - Math.floor(daysBetween(input.startDate, taperStart) / 7) * 7) / 7
	);
	let taperIndex = 0;

	for (let offset = 0; offset < total; offset += 7) {
		const startDate = addDays(input.startDate, offset);
		const endDate = addDays(input.startDate, Math.min(offset + 6, total - 1));
		const dates = Array.from({ length: daysBetween(startDate, endDate) + 1 }, (_, i) =>
			addDays(startDate, i)
		);
		const taperCount = dates.filter((date) => phaseOnDate(input, date) === 'taper').length;
		const phase = taperCount ? 'taper' : phaseOnDate(input, startDate);
		const weekRules: AppliedRule[] = [];
		const envelope = Math.max(normalMinutes, ...weeks.slice(-4).map((week) => week.targetMinutes));
		const knownLoads = weeks
			.slice(-4)
			.flatMap((week) => (week.targetTss === null ? [] : [week.targetTss]));
		const loadEnvelope = normalTss === null ? null : Math.max(normalTss, ...knownLoads);
		let factor = weeks.length ? 1 + rampRate : 1;
		if (phase === 'recovery') {
			factor = 0.7;
			weekRules.push(
				rule(
					'recovery-week',
					'Every fourth week reduces the prior volume/load envelope to 70%, except immediately before taper.'
				)
			);
		} else if (taperCount) {
			taperIndex += 1;
			const taperFactor = 0.55 ** (taperIndex / taperWeekCount);
			factor = (dates.length - taperCount + taperCount * taperFactor) / 7;
			weekRules.push(
				rule(
					'taper-integrity',
					'Reduce volume progressively toward 55% of the last normal scheduled week; do not make up missed work or stack a routine recovery week before taper.'
				)
			);
		}
		const slots = dates.flatMap((date) => {
			const available = input.availability.find((day) => day.weekday === weekday(date));
			return available ? [{ date, minutes: available.minutes }] : [];
		});
		const targetMinutes = Math.floor(
			Math.min(
				capacity,
				slots.reduce((sum, slot) => sum + slot.minutes, 0),
				(taperCount ? (normalScheduled ?? normalMinutes) : envelope) * factor
			)
		);
		const loadReference = taperCount
			? normalScheduled === null
				? normalTss
				: normalScheduledTss
			: loadEnvelope;
		const targetTss = loadReference === null ? null : Math.floor(loadReference * factor);
		const priorWeeks = weeks.slice(-4);
		const priorMinutes = priorWeeks.map((week) => week.scheduledMinutes);
		const priorTss = priorWeeks.flatMap((week) =>
			week.scheduledTss === null ? [] : [week.scheduledTss]
		);
		let remaining = priorWeeks.length
			? Math.min(targetMinutes, Math.floor(Math.max(...priorMinutes) * (1 + rampRate)))
			: targetMinutes;
		let remainingTss =
			targetTss !== null && priorTss.length === priorWeeks.length && priorWeeks.length
				? Math.min(targetTss, Math.floor(Math.max(...priorTss) * (1 + rampRate)))
				: targetTss;
		if (
			remaining < targetMinutes ||
			(remainingTss !== null && targetTss !== null && remainingTss < targetTss)
		)
			weekRules.push(
				rule(
					'scheduled-ramp-cap',
					'Whole-workout scheduled volume and known TSS also obey the prior four-week scheduled envelope, not just the target budget.'
				)
			);
		let hardCount = 0;
		const sessions: PlannedSession[] = [];
		const recentPlannedSessions = weeks
			.flatMap((week) => week.sessions)
			.filter((session) => daysBetween(session.date, startDate) <= 30);
		const measuredLongest =
			supported && evidence.asOf !== null && daysBetween(evidence.asOf, startDate) <= 30
				? evidence.longestSessionMinutes
				: null;
		const longestReference = Math.max(
			measuredLongest === null ? 60 : Math.max(10, measuredLongest),
			...recentPlannedSessions.map((session) => session.minutes)
		);
		for (const [index, slot] of slots.entries()) {
			const sessionPhase = phaseOnDate(input, slot.date);
			const hardAllowed =
				supported &&
				total >= 21 &&
				sessionPhase !== 'recovery' &&
				(sessionPhase === 'build' ||
					sessionPhase === 'peak' ||
					(sessionPhase === 'taper' && daysBetween(slot.date, input.goal.date) >= 3)) &&
				hardCount < (phase === 'taper' ? 1 : 2) &&
				(lastHard === null || daysBetween(lastHard, slot.date) >= 2);
			const minutesCap = Math.min(
				slot.minutes,
				Math.floor(remaining / (slots.length - index)),
				Math.floor(longestReference * 1.25)
			);
			const candidates = workouts.filter(
				(workout) =>
					workout.minutes <= minutesCap &&
					(workout.intensity === 'easy' || hardAllowed) &&
					(remainingTss === null ||
						(workout.estimatedTss !== null && workout.estimatedTss <= remainingTss))
			);
			candidates.sort(
				(a, b) =>
					Number(b.intensity === 'hard') - Number(a.intensity === 'hard') ||
					b.minutes - a.minutes ||
					compareId(a, b)
			);
			const selected = candidates[0];
			if (!selected) {
				weekRules.push(
					rule(
						'no-fitting-workout',
						`No complete eligible workout fits ${slot.date}'s ${minutesCap}-minute/load ceiling. Leave the slot empty; do not overbook or invent a workout.`
					)
				);
				continue;
			}
			const sessionRules = [
				rule(
					'whole-workout-fit',
					`Select ${selected.id} unchanged: ${selected.minutes} minutes within availability and the remaining budget.`
				),
				rule(
					'session-spike-cap',
					'Session duration is at most 125% of the prior exposure/projection reference; a software heuristic, not a validated injury threshold.'
				),
				rule(
					'phase-session',
					`${sessionPhase}: ${selected.intensity} session.${!supported ? ' Conservative choice because evidence is incomplete.' : ''}`
				)
			];
			if (selected.intensity === 'hard') {
				hardCount += 1;
				lastHard = slot.date;
				sessionRules.push(
					rule(
						'hard-spacing',
						'The two-day hard-session spacing and weekly hard-session ceiling are satisfied.'
					)
				);
			}
			sessions.push({
				id: `${input.id}:${slot.date}`,
				date: slot.date,
				status: 'planned',
				phase: sessionPhase,
				workoutId: selected.id,
				minutes: selected.minutes,
				intensity: selected.intensity,
				estimatedTss: supported ? selected.estimatedTss : null,
				appliedRules: sessionRules
			});
			remaining -= selected.minutes;
			if (remainingTss !== null && selected.estimatedTss !== null)
				remainingTss -= selected.estimatedTss;
		}
		const scheduledMinutes = sessions.reduce((sum, session) => sum + session.minutes, 0);
		const scheduledTss = supported ? totalTss(sessions) : null;
		weeks.push({
			id: `${input.id}:week-${weeks.length + 1}`,
			startDate,
			endDate,
			phase,
			targetMinutes,
			scheduledMinutes,
			targetTss,
			scheduledTss,
			rampRate,
			sessions,
			appliedRules: weekRules
		});
		if (!taperCount && phase !== 'recovery') {
			normalMinutes = targetMinutes;
			normalScheduled = scheduledMinutes;
			normalScheduledTss = scheduledTss;
			normalTss = targetTss;
		}
	}
	if (weeks.every((week) => !week.sessions.length))
		return err(
			'No complete easy workout fits the plan. Increase availability or provide a shorter stable workout ID.'
		);
	return ok({
		id: input.id,
		goal: { ...input.goal },
		startDate: input.startDate,
		generatedAt,
		revision: 1,
		phase: phaseOnDate(input, input.startDate),
		periodization: input.periodization,
		volumeTier: input.volumeTier,
		availability: input.availability.map((day) => ({ ...day })),
		polarizationTargets: input.polarizationTargets ? { ...input.polarizationTargets } : null,
		evidence: { ...evidence },
		confidence: supported ? 'medium' : 'low',
		weeks,
		workoutIds: [
			...new Set(weeks.flatMap((week) => week.sessions.map((session) => session.workoutId)))
		].sort(),
		appliedRules: rules
	});
}
