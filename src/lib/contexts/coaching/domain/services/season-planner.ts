// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { getSport, sportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type {
	AppliedRule,
	GeneratePlanInput,
	Plan,
	PlannedSession,
	Phase,
	PlanWeek,
	PlanningEvidence,
	TrainingEmphasis,
	WorkoutReference
} from '../model';
import { addDays, dateTimestamp, daysBetween, weekday } from './dates';
import { PERIODIZATION_TEMPLATES, phaseOnDate, taperDays } from './phase-policy';
import { comparable, evidenceFor, method, plannedLoad, supportedOn } from './sport-load';

// Every rule and number here has its source and label in docs/coach-evidence.md.

// Weekly minutes: falling below the first value calls for an explanation;
// the second is a ceiling even if the calendar could hold more.
/** Weekly minute ranges per tier; both ends are ceilings and floors for honesty notes, not quotas. */
export const VOLUME_TIERS = { low: [240, 360], medium: [420, 600], high: [660, 900] } as const;
/**
 * Taper volume reduction band from the Bosquet 2007 meta-analysis (41-60%): the
 * individualized target always stays inside it. The mapping from estimated fatigue
 * to a point inside the band is this app's product choice, not a published formula.
 */
export const TAPER_REDUCTION_BAND = { min: 0.41, max: 0.6 } as const;
/** Acute:chronic load ratio at or below which the taper uses the band's smallest reduction. */
export const TAPER_FATIGUE_FRESH = 0.8;
/** Acute:chronic load ratio at or above which the taper uses the band's largest reduction. */
export const TAPER_FATIGUE_FATIGUED = 1.6;
/** Taper target when no sport has a usable load history: a 45% reduction, inside the band. */
export const TAPER_TARGET_DEFAULT = 0.55;

/** Capture the policy ID and the plan-specific reason for the generation audit. */
const rule = (id: string, explanation: string): AppliedRule => ({ id, explanation });
/** Require usable durations and FTP values wherever the caller supplies them. */
const positive = (value: number): boolean => Number.isFinite(value) && value > 0;
/** Distinguish absent history or estimated load from invalid or negative numbers. */
const measured = (value: number | null): boolean =>
	value === null || (Number.isFinite(value) && value >= 0);
/** Make equal workout choices reproducible regardless of catalog order or browser locale. */
const compareId = (a: WorkoutReference, b: WorkoutReference): number =>
	a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/**
 * Check calendar, history and catalog invariants before allocating weeks.
 * Return the first input error or null. Unknown measurements are permitted;
 * the scheduling pass separately decides whether each sport has enough history.
 */
function validate(
	input: GeneratePlanInput,
	catalog: readonly WorkoutReference[],
	at: number,
	continuing = false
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
	if (input.startDate < today && !continuing)
		return 'A new plan cannot start before the clock date (UTC).';
	if (
		(input.volumeTier !== undefined && !Object.hasOwn(VOLUME_TIERS, input.volumeTier)) ||
		!Object.hasOwn(PERIODIZATION_TEMPLATES, input.periodization) ||
		!['A', 'B', 'C'].includes(input.goal.priority)
	)
		return 'Unknown volume tier, periodization model or goal priority.';
	if (input.weeklyMinutes !== undefined && !positive(input.weeklyMinutes))
		return 'Weekly minutes must be positive and finite.';
	if (input.replaces !== undefined && (!input.replaces.trim() || input.replaces === input.id))
		return 'A replacement plan needs the ID of a different plan.';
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
	// Legacy aliases and current sport IDs must not supply two competing baselines.
	const histories = [input.evidence, ...(input.sportEvidence ?? [])];
	if (new Set(histories.map((item) => sportId(item.sport))).size !== histories.length)
		return 'Provide one training history per sport.';
	for (const evidence of histories) {
		if (!['supported', 'limited', 'missing'].includes(evidence.sufficiency))
			return 'Evidence must declare its training-history sufficiency.';
		if (
			!measured(evidence.recentWeeklyMinutes) ||
			!measured(evidence.recentWeeklyTss) ||
			!measured(evidence.longestSessionMinutes) ||
			!measured(evidence.acuteTss ?? null) ||
			!measured(evidence.chronicTss ?? null) ||
			(evidence.ftpWatts !== null && !positive(evidence.ftpWatts))
		)
			return 'Evidence must use null for missing values and finite, non-negative measurements.';
		if (evidence.asOf !== null && (dateTimestamp(evidence.asOf) === null || evidence.asOf > today))
			return 'Evidence date must be valid and cannot be in the future.';
	}
	if (
		catalog.some(
			(workout) =>
				!workout.id.trim() ||
				!positive(workout.minutes) ||
				!['easy', 'hard'].includes(workout.intensity) ||
				!measured(workout.estimatedTss) ||
				(workout.emphasis != null && !EMPHASES.includes(workout.emphasis))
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

/**
 * The weekly minute ceiling: the summed daily availability, each day's minutes being a
 * maximum. A legacy plan's requested limit and tier maximum can only lower it. A ceiling,
 * not a quota.
 */
export function weeklyCeiling(
	input: Pick<GeneratePlanInput, 'weeklyMinutes' | 'volumeTier' | 'availability'>
): number {
	const available = input.availability.reduce((sum, day) => sum + day.minutes, 0);
	return Math.min(
		input.weeklyMinutes ?? Infinity,
		input.volumeTier ? VOLUME_TIERS[input.volumeTier][1] : Infinity,
		available
	);
}

/**
 * Per-sport session spike limits: at most this much longer than the reference session.
 * Running has direct evidence [Frandsen 2025]. Other sports default to the same 1.1
 * conservative limit since evidence for higher limits is lacking.
 */
export const SESSION_SPIKE_LIMITS: Readonly<Record<string, number>> = {
	run: 1.1, // Direct evidence: 10% longer associated with overuse injuries
	default: 1.1 // Conservative default for all other sports (same as running)
};

/** Get the session spike limit for a sport, falling back to the conservative default. */
export function sessionSpikeLimit(sport: string): number {
	return SESSION_SPIKE_LIMITS[sport] ?? SESSION_SPIKE_LIMITS.default!;
}

/** Explain the per-session cap honestly: minutes proxy distance, and the evidence is from running. */
export function sessionSpikeReason(sport: string, reference: number, measured: boolean): string {
	const limit = sessionSpikeLimit(sport);
	const totalPct = Math.round(limit * 100);
	const source = measured
		? `the longest ${sport === 'run' ? 'run' : 'session in this sport'} of the prior 30 days or a planned session (${reference} min)`
		: `a ${reference}-minute planning reference, because no recent session duration is measured`;
	const evidence =
		sport === 'run'
			? 'In runners, single sessions more than 10% longer than the 30-day longest run were associated with more overuse injuries (Frandsen et al. 2025); minutes stand in for distance'
			: 'No direct evidence for this sport; applies the running finding as a conservative heuristic based on [Frandsen 2025]';
	return `Session duration is at most ${totalPct}% of ${source}. ${evidence}. A guardrail, not an injury prediction.`;
}

const EMPHASES: readonly TrainingEmphasis[] = [
	'recovery',
	'endurance',
	'tempo',
	'sweetspot',
	'threshold',
	'vo2',
	'anaerobic',
	'test'
];
/** Ordered emphasis groups per phase; earlier groups are preferred, unlisted emphasis last. */
const PHASE_EMPHASIS: Record<Phase, readonly (readonly TrainingEmphasis[])[]> = {
	base: [['endurance'], ['recovery'], ['tempo'], ['sweetspot']],
	build: [['endurance'], ['sweetspot', 'threshold'], ['vo2', 'tempo'], ['recovery']],
	peak: [['endurance'], ['vo2', 'threshold'], ['anaerobic'], ['recovery']],
	taper: [
		['recovery', 'endurance'],
		['vo2', 'threshold']
	],
	recovery: [['recovery'], ['endurance']]
};
function emphasisRank(phase: Phase, emphasis: TrainingEmphasis) {
	const groups = PHASE_EMPHASIS[phase];
	const index = groups.findIndex((group) => group.includes(emphasis));
	return index === -1 ? groups.length : index;
}

/**
 * Recalculate a saved plan starting on a UTC date after the clock date. Weeks
 * and sessions before it stay exactly as saved; the input must repeat the plan's
 * own goal, start, availability and choices, with current evidence.
 */
export type Continuation = Readonly<{ plan: Plan; from: string }>;

/** A guardrail changed this week's budget or one of its sessions. */
const guardrailed = (week: PlanWeek) =>
	[...week.appliedRules, ...week.sessions.flatMap((session) => session.appliedRules)].some((item) =>
		item.id.startsWith('guardrail-')
	);

/** Sessions that happened or may still happen; missed and withheld work never counts. */
const counts = (session: PlannedSession) =>
	session.status !== 'missed' && session.status !== 'withheld';

/**
 * Construct the first revision for GeneratePlan from fixed inputs, without
 * saving it. Fit whole catalog workouts in date order up to, but not on,
 * the event date. Individual slots may stay empty; reject an unsupported
 * sport, a catalog without an eligible sport's easy option, or an empty season.
 *
 * With a continuation, build the next revision instead: keep everything before
 * the continuation date, then plan the remaining days on the athlete's measured
 * recent volume rather than from the saved targets, so missed work lowers and
 * extra training raises what follows, both within the same ramp and session
 * limits. Saved taper weeks can only shrink.
 */
export function buildSeasonPlan(
	input: GeneratePlanInput,
	catalog: readonly WorkoutReference[],
	generatedAt: number,
	registry?: SportRegistry,
	continuation?: Continuation
): Result<Plan> {
	const invalid = validate(input, catalog, generatedAt, !!continuation);
	if (invalid) return err(invalid);
	const today = new Date(generatedAt).toISOString().slice(0, 10);
	const from = continuation?.from;
	if (from !== undefined) {
		const saved = continuation!.plan;
		if (dateTimestamp(from) === null || from <= today)
			return err('Replanning must start after the clock date (UTC).');
		if (
			saved.id !== input.id ||
			saved.startDate !== input.startDate ||
			saved.goal.date !== input.goal.date
		)
			return err('Replanning must keep the saved plan ID, start date and goal date.');
		if (from >= input.goal.date) return err('No days remain to replan before the goal.');
	}
	const sports = [...new Set(input.availability.map((day) => sportId(day.sport)))].sort();
	// Availability determines which sports need evidence. Evaluate the snapshot
	// at generation time; the daily recommendation checks freshness again.
	const profiles = [];
	for (const sport of sports) {
		const descriptor = getSport(sport, registry);
		if (!descriptor.ok) return descriptor;
		const evidence = evidenceFor(input, sport);
		const calibrated = supportedOn(evidence, today, registry);
		profiles.push({
			sport,
			evidence,
			calibrated,
			loadMethod: calibrated && evidence ? method(evidence) : ('none' as const),
			label: descriptor.value.label
		});
	}
	// Minutes and hard-work limits protect the whole schedule. An unsupported
	// sport triggers the conservative start, without discarding other sports' load data.
	const supported = profiles.every((item) => item.calibrated);
	// Replanning starts from measured recent volume whenever every sport has a fresh
	// measurement, calibrated or not: time trained is observed, not estimated.
	const allFresh = profiles.every(
		(item) =>
			item.evidence?.asOf &&
			item.evidence.recentWeeklyMinutes !== null &&
			daysBetween(item.evidence.asOf, today) <= 7
	);
	// Missing data is not evidence of rest: without a fresh measurement for every
	// scheduled sport, keep the saved plan rather than replan from a guess.
	if (continuation && !allFresh)
		return err(
			'Replanning needs fresh measured weekly minutes (at most seven days old) for every scheduled sport.'
		);
	/**
	 * Minimum weekly minutes a sport starts from when replanning. A ramp from zero or
	 * near-zero never reaches useful volume in reasonable time, so each sport has a
	 * floor. A sport at or below this floor after a break restarts from the conservative
	 * ceiling instead of ramping from a trivially small base.
	 */
	const MIN_STARTING_MINUTES = 30;
	const RESTART_CEILING_MINUTES = 90;
	// Per-sport starting minutes: each sport independently gets a floor, so one sport's
	// break does not mask another sport's active training (and vice versa).
	const perSportMinutes = profiles.map((item) => {
		const measured = item.evidence?.recentWeeklyMinutes ?? 0;
		if (!continuation) return { sport: item.sport, minutes: measured, restarting: false };
		if (measured <= 0) {
			// Four weeks without any activity: restart from the conservative ceiling.
			return { sport: item.sport, minutes: RESTART_CEILING_MINUTES, restarting: true };
		}
		if (measured < MIN_STARTING_MINUTES) {
			// Very low but non-zero: floor at the minimum to avoid unusably slow ramps.
			return { sport: item.sport, minutes: MIN_STARTING_MINUTES, restarting: true };
		}
		return { sport: item.sport, minutes: measured, restarting: false };
	});
	const restartingSports = perSportMinutes.filter((p) => p.restarting).map((p) => p.sport);
	const restart = continuation !== undefined && restartingSports.length > 0;
	const startingMinutes = continuation
		? perSportMinutes.reduce((sum, p) => sum + p.minutes, 0)
		: supported
			? profiles.reduce((sum, item) => sum + item.evidence!.recentWeeklyMinutes!, 0)
			: 90;
	// Ramp rate: fixed conservative values. Dynamic rates based on training age
	// would require history span data not available in the evidence snapshot.
	// The evidence.asOf date reflects snapshot freshness, not athlete experience.
	const rampRate = supported ? 0.05 : 0.025;
	const total = daysBetween(input.startDate, input.goal.date);
	const tier = input.volumeTier ? VOLUME_TIERS[input.volumeTier] : null;
	const capacity = weeklyCeiling(input);
	const capBy = [
		...(input.weeklyMinutes !== undefined ? ['requested volume'] : []),
		...(tier ? ['tier'] : []),
		'the minutes per training day'
	];
	const rules: AppliedRule[] = [
		rule(
			'periodization',
			`${input.periodization} phase template; this is a planning heuristic, not a prediction.`
		),
		rule(
			'volume-cap',
			`Weekly volume is capped at ${capacity} minutes by ${capBy.length > 1 ? `${capBy.slice(0, -1).join(', ')} and ${capBy.at(-1)}` : capBy[0]}.`
		),
		rule(
			'ramp-rate',
			`Projected volume and known TSS may grow at most ${rampRate * 100}% above the prior four-week envelope. A progression limit, not an injury threshold: weekly increase rules such as the 10% rule are weakly supported.`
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
	if (tier && capacity < tier[0])
		rules.push(
			rule(
				'volume-feasibility',
				`Available/requested volume is below the ${input.volumeTier} tier minimum (${tier[0]} minutes). The plan does not promise the goal is achievable.`
			)
		);
	if (restart)
		rules.push(
			rule(
				'restart-after-break',
				`${restartingSports.join(' and ')}: no or very low activity in the last four weeks; replanning restarts from a conservative floor (${RESTART_CEILING_MINUTES} min for zero activity, ${MIN_STARTING_MINUTES} min minimum for very low volume).`
			)
		);
	if (!supported)
		rules.push(
			rule(
				'missing-evidence',
				'Sport-specific calibration or recent dated training evidence is missing or stale. Use easy sessions, low confidence and a conservative starting ceiling of 90 minutes; missing data does not prove rest.'
			)
		);
	for (const profile of profiles)
		if (profile.calibrated && profile.evidence?.thresholdPaceSource === 'estimated')
			rules.push(
				rule(
					'estimated-threshold',
					`${profile.label} threshold pace is an estimate the athlete reviewed (critical speed or a 30-minute test), not a lab test; confidence stays medium at most.`
				)
			);
	if (total < 21)
		rules.push(
			rule(
				'short-lead-time',
				'Less than 21 days remain: do not compress hard build work into the available days.'
			)
		);
	// Fitness tests are chosen deliberately by the athlete, never slotted automatically.
	const workouts = catalog
		.filter((workout) => sports.includes(sportId(workout.sport)) && workout.emphasis !== 'test')
		.sort(compareId);
	if (workouts.some((workout) => workout.emphasis))
		rules.push(
			rule(
				'catalog-emphasis',
				'Calibrated catalog: prefer the phase emphasis (base endurance, build sweet spot/threshold, peak VO2/threshold, recovery and taper easy), alternate hard emphasis and rotate workouts of similar length. Fitness tests are never scheduled automatically.'
			)
		);
	// Stable variety bookkeeping across the whole plan; ordering stays deterministic.
	const uses = new Map<string, number>();
	let lastHardEmphasis: TrainingEmphasis | null = null;
	if (workouts.every((workout) => workout.intensity === 'hard'))
		return err(
			'No easy workout is available. Supply an easy stable workout ID; sessions will not be fabricated.'
		);

	const weeks: PlanWeek[] = [];
	// Ramp and envelope references: generated weeks only. Kept weeks are prescriptions,
	// not measurements, so a continuation ramps from measured volume instead.
	const rampWeeks: PlanWeek[] = [];
	const emphasisOf = new Map(workouts.map((workout) => [workout.id, workout.emphasis ?? null]));
	// The weekly hard count resets, but a boundary must not reset spacing.
	let lastHard: string | null = null;
	// Recovery and taper do not become the baseline for subsequent reductions.
	let normalMinutes = Math.min(capacity, startingMinutes);
	let normalWeek: PlanWeek | undefined;
	const taperStart = addDays(input.goal.date, -taperDays(input));
	// Count every plan-aligned week touched by taper, including partial weeks at either end.
	const taperWeekCount = Math.ceil(
		(total - Math.floor(daysBetween(input.startDate, taperStart) / 7) * 7) / 7
	);
	let taperIndex = 0;

	// Individualized taper target from estimated pre-taper fatigue: each sport's acute
	// (7-day) load against its chronic (42-day) load — the performance-management
	// chart's fatigue/fitness pair. The ratio is dimensionless and computed within one
	// load method, so sports never mix load systems, and a sport with missing or stale
	// data is left out instead of counting as fresh. The most fatigued sport sets the
	// target (the conservative direction); with no usable ratio the fixed default applies.
	const fatigueRatio = (item: { evidence: PlanningEvidence | undefined }): number | null => {
		const evidence = item.evidence;
		if (!evidence?.asOf || dateTimestamp(evidence.asOf) === null) return null;
		const age = daysBetween(evidence.asOf, today);
		if (age < 0 || age > 7) return null;
		const acute = evidence.acuteTss;
		const chronic = evidence.chronicTss;
		if (acute == null || chronic == null || chronic <= 0 || acute < 0) return null;
		return acute / chronic;
	};
	const ratios = profiles.map(fatigueRatio).filter((ratio): ratio is number => ratio !== null);
	const fatigueNorm = ratios.length
		? Math.min(
				1,
				Math.max(
					0,
					(Math.max(...ratios) - TAPER_FATIGUE_FRESH) /
						(TAPER_FATIGUE_FATIGUED - TAPER_FATIGUE_FRESH)
				)
			)
		: null;
	const taperTarget =
		fatigueNorm === null
			? TAPER_TARGET_DEFAULT
			: 1 -
				(TAPER_REDUCTION_BAND.min +
					fatigueNorm * (TAPER_REDUCTION_BAND.max - TAPER_REDUCTION_BAND.min));

	for (let offset = 0; offset < total; offset += 7) {
		const startDate = addDays(input.startDate, offset);
		const endDate = addDays(input.startDate, Math.min(offset + 6, total - 1));
		const savedWeek = continuation?.plan.weeks.find((week) => week.startDate === startDate);
		if (from !== undefined && !savedWeek)
			return err(`The saved plan has no week starting ${startDate}; it cannot be replanned.`);
		// Sessions before the replanning date stay exactly as saved, and so does a
		// whole future week a guardrail reduced: replanning never undoes a reduction.
		const guarded = from !== undefined && savedWeek!.endDate >= from && guardrailed(savedWeek!);
		const kept =
			from === undefined
				? []
				: guarded
					? savedWeek!.sessions
					: savedWeek!.sessions.filter((item) => item.date < from);
		for (const session of kept) {
			uses.set(session.workoutId, (uses.get(session.workoutId) ?? 0) + 1);
			if (session.intensity === 'hard' && counts(session)) {
				lastHard = session.date;
				lastHardEmphasis = emphasisOf.get(session.workoutId) ?? null;
			}
		}
		if (from !== undefined && (endDate < from || guarded)) {
			weeks.push(savedWeek!);
			continue;
		}
		const dates = Array.from({ length: daysBetween(startDate, endDate) + 1 }, (_, i) =>
			addDays(startDate, i)
		);
		const taperCount = dates.filter((date) => phaseOnDate(input, date) === 'taper').length;
		// A mixed week uses taper limits, but each session still has its own date's phase.
		const phase = taperCount ? 'taper' : phaseOnDate(input, startDate);
		const weekRules: AppliedRule[] = [];
		const envelope = Math.max(
			normalMinutes,
			...rampWeeks.slice(-4).map((week) => week.targetMinutes)
		);
		// Week one starts at the baseline. Only subsequent normal weeks get a growth allowance;
		// a continuation's measured baseline is already past training, so it may grow at once.
		let factor = rampWeeks.length || continuation ? 1 + rampRate : 1;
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
			// A geometric progression reaches the individualized target on the final
			// taper week. Give non-taper days full weight and days beyond the horizon
			// no share. Target ranges from 40% (most fatigued) to 59% (freshest),
			// always inside the 41-60% reduction band.
			const taperFactor = taperTarget ** (taperIndex / taperWeekCount);
			factor = (dates.length - taperCount + taperCount * taperFactor) / 7;
			weekRules.push(
				rule(
					'taper-integrity',
					`Reduce volume progressively toward ${Math.round(taperTarget * 100)}% of the last normal scheduled week (individualized from the acute:chronic load ratio, inside the 41-60% reduction band of Bosquet 2007; the mapping from ratio to target is ours); do not make up missed work or stack a routine recovery week before taper.`
				)
			);
		}
		const slots = dates.flatMap((date) => {
			if (from !== undefined && date < from) return [];
			const available = input.availability.find((day) => day.weekday === weekday(date));
			return available
				? [{ date, minutes: available.minutes, sport: sportId(available.sport) }]
				: [];
		});
		const keptMinutes = kept.filter(counts).reduce((sum, item) => sum + item.minutes, 0);
		let targetMinutes = Math.floor(
			Math.min(
				capacity,
				keptMinutes + slots.reduce((sum, slot) => sum + slot.minutes, 0),
				(taperCount ? (normalWeek?.scheduledMinutes ?? normalMinutes) : envelope) * factor
			)
		);
		// Replanning maintains or reduces a saved taper; it never adds to it.
		if (savedWeek && taperCount && savedWeek.targetMinutes < targetMinutes) {
			targetMinutes = savedWeek.targetMinutes;
			weekRules.push(
				rule(
					'taper-maintained',
					`Replanning keeps this taper week at or below its saved ${savedWeek.targetMinutes} minutes.`
				)
			);
		}
		// Hard work is capped toward the declared polarization targets: hard minutes may
		// not exceed the z4+ share of the week's target. Hard minutes overstate
		// above-threshold time (warm-up and recoveries count), so the cap is
		// conservative. Taper keeps its own one-hard-session limit instead: taper
		// maintains intensity while cutting volume, so the distribution target does
		// not apply there.
		const hardMinuteCap =
			input.polarizationTargets && !taperCount
				? Math.floor((targetMinutes * input.polarizationTargets.z4plusPercent) / 100)
				: Infinity;
		if (hardMinuteCap !== Infinity)
			weekRules.push(
				rule(
					'polarization-cap',
					`Hard work is capped at ${hardMinuteCap} minutes this week (${input.polarizationTargets!.z4plusPercent}% of the ${targetMinutes}-minute target) to steer the plan toward the declared polarization targets; hard minutes overstate above-threshold time, so the cap is conservative.`
				)
			);
		// Catalog fit can leave target minutes unused. Cap scheduling against the
		// highest recent fitted week as well, so unused capacity cannot accumulate —
		// but allow one smallest-workout step of catch-up per week, so a catalog whose
		// sizes are spaced more than the ramp rate apart cannot deadlock growth (the
		// target envelope still bounds every week).
		const priorWeeks = rampWeeks.slice(-4);
		const priorMinutes = priorWeeks.map((week) => week.scheduledMinutes);
		const priorMaxMinutes = priorWeeks.length ? Math.max(...priorMinutes) : 0;
		const minWorkoutMinutes = workouts.length
			? Math.min(...workouts.map((workout) => workout.minutes))
			: 0;
		let remaining = priorWeeks.length
			? Math.min(
					targetMinutes,
					Math.max(
						Math.floor(priorMaxMinutes * (1 + rampRate)),
						priorMaxMinutes + minWorkoutMinutes
					)
				)
			: targetMinutes;
		// Mirror the target and fitted ceilings independently for each load system.
		const budgets = profiles.map((profile) => {
			const { sport, calibrated, evidence } = profile;
			const normal = normalWeek?.sportLoads?.find((load) => load.sport === sport);
			const prior = priorWeeks.flatMap(
				(week) => week.sportLoads?.filter((load) => load.sport === sport) ?? []
			);
			// Taper from scheduled load, not an aspirational target that may never have fitted.
			const reference =
				normal && taperCount
					? normal.scheduledTss
					: (normal?.targetTss ?? evidence?.recentWeeklyTss ?? null);
			const envelope =
				reference === null || !calibrated
					? null
					: taperCount
						? reference
						: Math.max(
								reference,
								...prior.flatMap((load) => (load.targetTss === null ? [] : [load.targetTss]))
							);
			let targetTss = envelope === null ? null : Math.floor(envelope * factor);
			// A replanned taper week keeps at most its saved load target for this sport.
			const savedTss = taperCount
				? savedWeek?.sportLoads?.find((load) => load.sport === sport)?.targetTss
				: null;
			if (targetTss !== null && savedTss != null) targetTss = Math.min(targetTss, savedTss);
			const priorTss = prior.flatMap((load) =>
				load.scheduledTss === null ? [] : [load.scheduledTss]
			);
			// Apply the extra scheduled-load cap only with a complete comparison period,
			// with the same one-step catch-up as minutes so coarse TSS steps cannot
			// deadlock load growth either.
			const comparableSteps = workouts
				.filter(
					(workout) =>
						sportId(workout.sport) === sport &&
						comparable(profile, workout) &&
						workout.estimatedTss !== null
				)
				.map((workout) => workout.estimatedTss!);
			const minTssStep = comparableSteps.length ? Math.min(...comparableSteps) : 0;
			const priorMaxTss = priorTss.length ? Math.max(...priorTss) : 0;
			const remainingTss =
				targetTss !== null && priorTss.length === priorWeeks.length && priorWeeks.length
					? Math.min(
							targetTss,
							Math.max(
								Math.floor(priorMaxTss * (1 + rampRate)),
								priorMaxTss + minTssStep
							)
						)
					: targetTss;
			return { ...profile, targetTss, remainingTss };
		});
		if (
			remaining < targetMinutes ||
			budgets.some((budget) => budget.remainingTss !== budget.targetTss)
		)
			weekRules.push(
				rule(
					'scheduled-ramp-cap',
					'Whole-workout scheduled volume and known TSS also obey the prior four-week scheduled envelope, not just the target budget.'
				)
			);
		// Kept sessions earlier in a replanned week already spend its time and load.
		remaining = Math.max(0, remaining - keptMinutes);
		for (const budget of budgets) {
			const keptTss = plannedLoad(budget, kept.filter(counts));
			if (budget.remainingTss !== null)
				budget.remainingTss = Math.max(0, budget.remainingTss - (keptTss ?? 0));
		}
		let hardCount = kept.filter((item) => item.intensity === 'hard' && counts(item)).length;
		let hardMinutes = kept
			.filter((item) => item.intensity === 'hard' && counts(item))
			.reduce((sum, item) => sum + item.minutes, 0);
		const sessions: PlannedSession[] = [...kept];
		// Freeze exposure at week start so a long selection cannot justify a
		// second increase later in the same week. Missed and withheld work never
		// counts as exposure. When replanning, only completed past sessions are
		// exposure; an unconfirmed past prescription proves nothing. The 30-day
		// window itself is judged per slot below, against the slot's own date.
		const recentPlannedSessions = [...weeks.flatMap((week) => week.sessions), ...kept].filter(
			(session) =>
				counts(session) &&
				(from === undefined || session.status === 'completed' || session.date >= from)
		);
		for (const [index, slot] of slots.entries()) {
			const budget = budgets.find((item) => item.sport === slot.sport)!;
			const { evidence, remainingTss } = budget;
			// Duration is measured, not calibrated: a fresh longest session bounds every sport,
			// whatever the load method's sufficiency. Staleness is judged against the slot's
			// own date on both sides: evidence dated after the slot, or more than 30 days
			// before it, proves nothing about it.
			const evidenceAge = evidence?.asOf ? daysBetween(evidence.asOf, slot.date) : null;
			const measuredLongest =
				evidenceAge !== null && evidenceAge >= 0 && evidenceAge <= 30
					? evidence!.longestSessionMinutes
					: null;
			// Missing recent exposure uses a 60-minute planning reference, not a
			// fabricated measurement. Known short sessions have a 10-minute floor.
			// The reference counts measured sessions and planned sessions of prior
			// weeks — the plan's own progression vehicle, named as such in the audit
			// text — within 30 days before this slot, never missed or withheld work.
			const longestReference = Math.max(
				measuredLongest === null ? 60 : Math.max(10, measuredLongest),
				...recentPlannedSessions
					.filter((session) => {
						const age = daysBetween(session.date, slot.date);
						return sportId(session.sport) === slot.sport && age >= 0 && age <= 30;
					})
					.map((session) => session.minutes)
			);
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
			// Share remaining time across unvisited slots; a later slot can use
			// slack only within its own availability and the session spike cap.
			const spikeCap = Math.floor(longestReference * sessionSpikeLimit(slot.sport));
			const minutesCap = Math.min(
				slot.minutes,
				Math.floor(remaining / (slots.length - index)),
				spikeCap
			);
			// A known load budget requires a comparable estimate even for easy
			// work. With no budget, hard work still needs a compatible method.
			const candidates = workouts.filter(
				(workout) =>
					sportId(workout.sport) === slot.sport &&
					workout.minutes <= minutesCap &&
					(workout.intensity === 'easy' ||
						(hardAllowed &&
							hardMinutes + workout.minutes <= hardMinuteCap &&
							comparable(budget, workout))) &&
					(remainingTss === null ||
						(comparable(budget, workout) &&
							workout.estimatedTss !== null &&
							workout.estimatedTss <= remainingTss))
			);
			// Prefer permitted intensity, then duration, then the stable workout ID. Calibrated
			// rows within 85% of the longest fitting option of their intensity count as an equal
			// fit, so phase emphasis and variety decide; uncalibrated rows keep longest-first.
			const longest = (intensity: WorkoutReference['intensity']) =>
				Math.max(
					0,
					...candidates.filter((item) => item.intensity === intensity).map((item) => item.minutes)
				);
			const fit = { easy: longest('easy'), hard: longest('hard') };
			const rank = (workout: WorkoutReference) =>
				workout.emphasis ? emphasisRank(sessionPhase, workout.emphasis) : 0;
			const bucket = (workout: WorkoutReference) =>
				workout.emphasis && workout.minutes >= fit[workout.intensity] * 0.85
					? fit[workout.intensity]
					: workout.minutes;
			const repeatsHard = (workout: WorkoutReference) =>
				Number(
					workout.intensity === 'hard' &&
						!!workout.emphasis &&
						workout.emphasis === lastHardEmphasis
				);
			candidates.sort(
				(a, b) =>
					Number(b.intensity === 'hard') - Number(a.intensity === 'hard') ||
					bucket(b) - bucket(a) ||
					rank(a) - rank(b) ||
					repeatsHard(a) - repeatsHard(b) ||
					(uses.get(a.id) ?? 0) - (uses.get(b.id) ?? 0) ||
					b.minutes - a.minutes ||
					compareId(a, b)
			);
			const selected = candidates[0];
			if (!selected) {
				weekRules.push(
					rule(
						'no-fitting-workout',
						`No complete ${budget.label} workout fits ${slot.date}'s ${minutesCap}-minute/load ceiling. Leave the slot empty; do not overbook or invent a workout.`
					)
				);
				continue;
			}
			const sessionRules = [
				rule(
					'whole-workout-fit',
					`Select ${budget.label} workout ${selected.id} unchanged: ${selected.minutes} minutes within availability and the remaining budget.`
				),
				rule(
					'session-spike-cap',
					sessionSpikeReason(slot.sport, longestReference, measuredLongest !== null)
				),
				rule(
					'phase-session',
					`${sessionPhase}: ${selected.intensity} session.${!supported ? ' Conservative choice because evidence is incomplete.' : ''}`
				)
			];
			uses.set(selected.id, (uses.get(selected.id) ?? 0) + 1);
			if (selected.emphasis)
				sessionRules.push(
					rule(
						'catalog-selection',
						`Filter: ${budget.label}, ${hardAllowed ? 'easy or hard' : 'easy only'}, at most ${minutesCap} minutes${remainingTss === null ? '' : ` and ${Math.max(0, Math.floor(remainingTss))} TSS`}; ${candidates.length} candidate${candidates.length === 1 ? '' : 's'}. Chose ${selected.id} (${selected.emphasis}, ${selected.minutes} min${selected.estimatedTss === null ? '' : `, ${Math.round(selected.estimatedTss)} TSS at threshold`}) for the ${sessionPhase} phase emphasis.`
					)
				);
			if (selected.intensity === 'hard') {
				hardCount += 1;
				hardMinutes += selected.minutes;
				lastHard = slot.date;
				lastHardEmphasis = selected.emphasis ?? null;
				sessionRules.push(
					rule(
						'hard-spacing',
						'The two-day hard-session spacing and weekly hard-session ceiling are satisfied.'
					)
				);
			}
			// A catalog estimate alone cannot establish sport-specific calibration.
			const calibrated = comparable(budget, selected);
			sessions.push({
				id: `${input.id}:${slot.date}`,
				date: slot.date,
				status: 'planned',
				phase: sessionPhase,
				workoutId: selected.id,
				sport: slot.sport,
				loadMethod: calibrated ? budget.loadMethod : 'none',
				minutes: selected.minutes,
				intensity: selected.intensity,
				estimatedTss: calibrated ? selected.estimatedTss : null,
				appliedRules: sessionRules
			});
			// Spend minutes globally, but only debit the selected sport's load budget.
			remaining -= selected.minutes;
			if (remainingTss !== null && selected.estimatedTss !== null)
				budget.remainingTss = remainingTss - selected.estimatedTss;
		}
		const scheduledMinutes = sessions.reduce((sum, session) => sum + session.minutes, 0);
		const sportLoads = budgets.map(({ sport, loadMethod, targetTss }) => ({
			sport,
			loadMethod,
			targetTss,
			scheduledTss: plannedLoad({ sport, loadMethod }, sessions)
		}));
		const scheduledWeek: PlanWeek = {
			id: `${input.id}:week-${weeks.length + 1}`,
			startDate,
			endDate,
			phase,
			targetMinutes,
			scheduledMinutes,
			sportLoads,
			targetTss: sportLoads.length === 1 ? sportLoads[0].targetTss : null,
			scheduledTss: sportLoads.length === 1 ? sportLoads[0].scheduledTss : null,
			rampRate,
			sessions,
			appliedRules: weekRules
		};
		weeks.push(scheduledWeek);
		rampWeeks.push(scheduledWeek);
		if (!taperCount && phase !== 'recovery') {
			normalMinutes = targetMinutes;
			normalWeek = weeks.at(-1);
		}
	}
	if (weeks.every((week) => !week.sessions.length))
		return err(
			'No complete easy workout fits the plan. Increase availability or provide a shorter stable workout ID.'
		);
	if (input.replaces !== undefined)
		rules.push(
			rule(
				'replaces-plan',
				`Replaces plan ${input.replaces} from ${input.startDate} after a goal or training-day change. The earlier plan and its history stay saved.`
			)
		);
	if (from !== undefined)
		rules.push(
			rule(
				'replan-start',
				`Sessions before ${from} are kept as saved. Later weeks are recalculated from measured recent volume (${startingMinutes} min/week), within the same ramp, session, spacing and taper limits. Missed work is not made up.`
			)
		);
	return ok({
		id: input.id,
		goal: { ...input.goal },
		startDate: input.startDate,
		generatedAt: continuation?.plan.generatedAt ?? generatedAt,
		revision: continuation ? continuation.plan.revision + 1 : 1,
		phase: phaseOnDate(input, input.startDate),
		...(input.weeklyMinutes !== undefined && { weeklyMinutes: input.weeklyMinutes }),
		periodization: input.periodization,
		...(input.volumeTier !== undefined && { volumeTier: input.volumeTier }),
		...(input.replaces !== undefined && { replaces: input.replaces }),
		availability: input.availability.map((day) => ({ ...day })),
		polarizationTargets: input.polarizationTargets ? { ...input.polarizationTargets } : null,
		evidence: { ...input.evidence },
		...(input.sportEvidence && { sportEvidence: input.sportEvidence.map((item) => ({ ...item })) }),
		confidence: supported ? 'medium' : 'low',
		weeks,
		workoutIds: [
			...new Set(weeks.flatMap((week) => week.sessions.map((session) => session.workoutId)))
		].sort(),
		appliedRules: rules
	});
}
