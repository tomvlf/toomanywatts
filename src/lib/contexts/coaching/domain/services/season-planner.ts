// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the plan for an athlete without an event. It works week by week: how much the week may
 * hold, which days get a hard session, and which whole workout fits each day.
 */

import { total } from '$lib/shared-kernel/arrays';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { getSport, sportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type {
	AppliedRule,
	GeneratePlanInput,
	Phase,
	Plan,
	PlannedSession,
	PlanWeek,
	WorkoutReference
} from '../model';
import { chosenByHand, vacatedDays } from './athlete-change';
import { addDays, daysBetween, weekday } from './dates';
import { RAMP_RATE, TAPER_HARD_FREE_DAYS, phaseOnDate, taperDays } from './phase-policy';
import {
	VOLUME_TIERS,
	invalidContinuation,
	invalidSeasonInput,
	weeklyCeiling,
	type Continuation
} from './season-input';
import {
	RESTART_CEILING_MINUTES,
	counts,
	seasonStart,
	type SeasonStart,
	type SportProfile
} from './season-progress';
import { sessionSpikeLimit, sessionSpikeReason } from './session-spike';
import { comparable, evidenceFor, method, plannedLoad, supportedOn } from './sport-load';
import { taperTarget } from './taper-target';
import { WorkoutChoice, compareId } from './workout-choice';

// Every rule and number here has its source and label in docs/coach-evidence.md.

/** Capture the policy ID and the plan-specific reason for the generation audit. */
const rule = (id: string, explanation: string): AppliedRule => ({ id, explanation });
/** Hard sessions among these, with the minutes they take. */
const hardWork = (sessions: readonly PlannedSession[]) => {
	const hard = sessions.filter((session) => session.intensity === 'hard' && counts(session));
	return { count: hard.length, minutes: total(hard.map((session) => session.minutes)) };
};

/** A guardrail changed this week's budget or one of its sessions. */
const guardrailed = (week: PlanWeek) =>
	[...week.appliedRules, ...week.sessions.flatMap((session) => session.appliedRules)].some((item) =>
		item.id.startsWith('guardrail-')
	);

/** What stays the same for the whole season. */
type Season = Readonly<{
	/** What the athlete asked for. */
	input: GeneratePlanInput;
	/** The sports, each with its history. */
	profiles: readonly SportProfile[];
	/** Every sport is calibrated, so hard work and the faster ramp are allowed. */
	supported: boolean;
	/** The workouts to choose from. */
	workouts: readonly WorkoutReference[];
	/** The length of the season in days. */
	days: number;
	/** The most minutes a week may hold. */
	capacity: number;
	/** How much a week may grow, as a share. */
	rampRate: number;
	/** The share of normal training that stays in the taper. */
	taperTarget: number;
	/** How many weeks touch the taper. */
	taperWeekCount: number;
	/** Replanning: the saved plan, its first recalculated day and the hard days kept after it. */
	saved: Plan | null;
	/** The first day to plan again; null for a new plan. */
	from: string | null;
	/** The hard days that stay as they are. */
	revisedHard: readonly string[];
	/** Replanning after the first taper day: what is left of the taper may only shrink. */
	tapering: boolean;
	/** Replanning: the level the plan continues from. */
	start: SeasonStart | null;
}>;

/** What earlier weeks decided for the ones that follow. */
type Progress = {
	/** The weeks so far. */
	weeks: PlanWeek[];
	/** Ramp references: generated weeks only. Kept weeks are prescriptions, not measurements. */
	rampWeeks: PlanWeek[];
	/** The weekly hard count resets, but a week boundary must not reset spacing. */
	lastHard: string | null;
	/** Recovery and taper do not become the baseline for subsequent reductions. */
	normalMinutes: number;
	/** The last normal week. */
	normalWeek: PlanWeek | undefined;
	/** How many taper weeks have passed. */
	taperIndex: number;
	/** Remembers which workouts were used, for variety. */
	choice: WorkoutChoice;
};

/** One sport's load ceiling for a week, spent as sessions are chosen. */
type LoadBudget = SportProfile & { targetTss: number | null; remainingTss: number | null };
/** One day that can get a session. `longest` marks the day the athlete says can be the longest. */
type Slot = Readonly<{ date: string; minutes: number; sport: string; longest?: boolean }>;
/** The dates of one plan week and how much training its phase allows. */
type WeekFrame = Readonly<{
	/** Its first day. */
	startDate: string;
	/** Its last day. */
	endDate: string;
	/** Its days. */
	dates: readonly string[];
	/** The phase of the season. */
	phase: Phase;
	/** Whether it touches the taper. */
	taper: boolean;
	/** Applied to the volume and load envelope. */
	factor: number;
	/** The rules that led to this. */
	rules: readonly AppliedRule[];
}>;

/** The history of every scheduled sport, evaluated at generation time. */
function sportProfiles(
	input: GeneratePlanInput,
	today: string,
	registry?: SportRegistry
): Result<readonly SportProfile[]> {
	const profiles: SportProfile[] = [];
	for (const sport of [...new Set(input.availability.map((day) => sportId(day.sport)))].sort()) {
		const descriptor = getSport(sport, registry);
		if (!descriptor.ok) return descriptor;
		const evidence = evidenceFor(input, sport);
		const calibrated = supportedOn(evidence, today, registry);
		profiles.push({
			sport,
			evidence,
			calibrated,
			loadMethod: calibrated && evidence ? method(evidence) : 'none',
			label: descriptor.value.label
		});
	}
	return ok(profiles);
}

/** The policies the whole plan follows, for its audit. */
function seasonRules(season: Season): AppliedRule[] {
	const restarting = season.start?.restarting ?? [];
	const { input, capacity, rampRate, profiles } = season;
	const tier = input.volumeTier ? VOLUME_TIERS[input.volumeTier] : null;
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
	if (restarting.length)
		rules.push(
			rule(
				'restart-after-break',
				`${restarting.join(' and ')}: no or very low activity in the last four weeks; replanning restarts from ${RESTART_CEILING_MINUTES} min a week, or from the plan's own first week when that was less.`
			)
		);
	if (!season.supported)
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
	if (season.days < 21)
		rules.push(
			rule(
				'short-lead-time',
				'Less than 21 days remain: do not compress hard build work into the available days.'
			)
		);
	const longDay = season.input.availability.find((day) => day.longest);
	if (longDay)
		rules.push(
			rule(
				'longest-day',
				`The athlete marked one training day (weekday ${longDay.weekday}, ${longDay.minutes} min at most) as the day that can be the longest: every week plans it after the other days and gives it the longest whole workout that fits the minutes they leave, within its own availability and the session spike cap. A preference, not a promise: no other day is shortened to make it so.`
			)
		);
	if (season.workouts.some((workout) => workout.emphasis))
		rules.push(
			rule(
				'catalog-emphasis',
				'Calibrated catalog: prefer the phase emphasis (base endurance, build sweet spot/threshold, peak VO2/threshold, recovery and taper easy), alternate hard emphasis and rotate workouts of similar length. Fitness tests are never scheduled automatically.'
			)
		);
	return rules;
}

/** The phase of a week and its share of the envelope. */
function frameWeek(
	season: Season,
	progress: Progress,
	startDate: string,
	endDate: string
): WeekFrame {
	const { input, rampRate, taperWeekCount } = season;
	const dates = Array.from({ length: daysBetween(startDate, endDate) + 1 }, (_, i) =>
		addDays(startDate, i)
	);
	const taperCount = dates.filter((date) => phaseOnDate(input, date) === 'taper').length;
	// A mixed week uses taper limits, but each session still has its own date's phase.
	const phase = taperCount ? 'taper' : phaseOnDate(input, startDate);
	const week = { startDate, endDate, dates, phase, taper: taperCount > 0 };
	if (phase === 'recovery')
		return {
			...week,
			factor: 0.7,
			rules: [
				rule(
					'recovery-week',
					'Every fourth week reduces the prior volume/load envelope to 70%, except immediately before taper.'
				)
			]
		};
	if (taperCount) {
		progress.taperIndex += 1;
		// A geometric progression reaches the individualized target on the final taper week.
		// Give non-taper days full weight and days beyond the horizon no share.
		const taperFactor = season.taperTarget ** (progress.taperIndex / taperWeekCount);
		return {
			...week,
			factor: (dates.length - taperCount + taperCount * taperFactor) / 7,
			rules: [
				rule(
					'taper-integrity',
					`Reduce volume progressively toward ${Math.round(season.taperTarget * 100)}% of the last normal scheduled week (individualized from the acute:chronic load ratio, inside the 41-60% reduction band of Bosquet 2007; the mapping from ratio to target is ours); do not make up missed work or stack a routine recovery week before taper.`
				)
			]
		};
	}
	// Week one starts at the baseline. Only subsequent normal weeks get a growth allowance;
	// a continuation's measured baseline is already past training, so it may grow at once.
	const grows = progress.rampWeeks.length > 0 || season.saved !== null;
	return { ...week, factor: grows ? 1 + rampRate : 1, rules: [] };
}

/** One sport's load ceiling this week, and what the four weeks before it leave of that. */
function loadBudget(
	season: Season,
	progress: Progress,
	frame: WeekFrame,
	savedWeek: PlanWeek | undefined,
	profile: SportProfile
): LoadBudget {
	const { sport, calibrated, evidence } = profile;
	/** The training load of a week in this sport. */
	const loadOf = (week: PlanWeek | undefined) =>
		week?.sportLoads?.find((load) => load.sport === sport);
	const normal = loadOf(progress.normalWeek);
	const priorWeeks = progress.rampWeeks.slice(-4);
	const prior = priorWeeks.flatMap((week) => loadOf(week) ?? []);
	// Taper from scheduled load, not an aspirational target that may never have fitted.
	const reference =
		normal && frame.taper
			? normal.scheduledTss
			: (normal?.targetTss ??
				(season.start ? season.start.tss.get(sport) : evidence?.recentWeeklyTss) ??
				null);
	if (reference === null || !calibrated) return { ...profile, targetTss: null, remainingTss: null };
	const envelope = frame.taper
		? reference
		: Math.max(reference, ...prior.flatMap((load) => load.targetTss ?? []));
	// A taper that has begun keeps at most its saved load target for this sport.
	const savedTss =
		(season.tapering && frame.taper ? loadOf(savedWeek)?.targetTss : null) ?? Infinity;
	const targetTss = Math.min(Math.floor(envelope * frame.factor), savedTss);
	const priorTss = prior.flatMap((load) => load.scheduledTss ?? []);
	// Apply the extra scheduled-load cap only with a complete comparison period, with the
	// same one-step catch-up as minutes.
	if (!priorWeeks.length || priorTss.length !== priorWeeks.length)
		return { ...profile, targetTss, remainingTss: targetTss };
	const steps = season.workouts.flatMap((workout) =>
		sportId(workout.sport) === sport && comparable(profile, workout)
			? (workout.estimatedTss ?? [])
			: []
	);
	const continued = priorWeeks.length < 4 ? season.start?.tss.get(sport) : null;
	const highest = Math.max(continued ?? 0, ...priorTss);
	const fitted = Math.max(
		Math.floor(highest * (1 + season.rampRate)),
		highest + (steps.length ? Math.min(...steps) : 0)
	);
	return { ...profile, targetTss, remainingTss: Math.min(targetTss, fitted) };
}

/**
 * Minutes still open to schedule. Catalog fit can leave target minutes unused, so cap against
 * the highest recent fitted week as well: unused capacity cannot accumulate. One
 * smallest-workout step of catch-up per week keeps a catalog whose sizes are spaced more than
 * the ramp rate apart from deadlocking growth; the target still bounds every week.
 */
function openMinutes(season: Season, progress: Progress, targetMinutes: number): number {
	const priorWeeks = progress.rampWeeks.slice(-4);
	if (!priorWeeks.length) return targetMinutes;
	// A replanned season has no generated weeks before its first one: the level it continues from
	// stands in for them, so starting in a recovery week does not hold back the weeks after it.
	const highest = Math.max(
		...(priorWeeks.length < 4 && season.start ? [season.start.minutes] : []),
		...priorWeeks.map((week) => week.scheduledMinutes)
	);
	const smallest = season.workouts.length
		? Math.min(...season.workouts.map((workout) => workout.minutes))
		: 0;
	return Math.min(
		targetMinutes,
		Math.max(Math.floor(highest * (1 + season.rampRate)), highest + smallest)
	);
}

/** The longest recent session of a sport, which bounds how long the next may be. */
function longestBefore(
	date: string,
	{ sport, evidence }: SportProfile,
	planned: readonly PlannedSession[]
) {
	// Duration is measured, not calibrated: a fresh longest session bounds every sport, whatever
	// the load method. Evidence dated after the slot, or more than 30 days before it, proves
	// nothing about it.
	const recent = (day: string) => {
		const age = daysBetween(day, date);
		return age >= 0 && age <= 30;
	};
	const measured = evidence?.asOf && recent(evidence.asOf) ? evidence.longestSessionMinutes : null;
	// Missing recent exposure uses a 60-minute planning reference, not a fabricated measurement.
	// Known short sessions have a 10-minute floor.
	return {
		measured: measured !== null,
		minutes: Math.max(
			measured === null ? 60 : Math.max(10, measured),
			...planned
				.filter((session) => sportId(session.sport) === sport && recent(session.date))
				.map((session) => session.minutes)
		)
	};
}

/** Whether the phase, the spacing and the week's own count leave room for a hard session. */
function hardAllowed(
	season: Season,
	progress: Progress,
	frame: WeekFrame,
	date: string,
	hardCount: number
): boolean {
	const phase = phaseOnDate(season.input, date);
	return (
		season.supported &&
		season.days >= 21 &&
		(phase === 'build' ||
			phase === 'peak' ||
			(phase === 'taper' && daysBetween(date, season.input.goal.date) > TAPER_HARD_FREE_DAYS)) &&
		hardCount < (frame.taper ? 1 : 2) &&
		(progress.lastHard === null || daysBetween(progress.lastHard, date) >= 2) &&
		season.revisedHard.every((hard) => Math.abs(daysBetween(hard, date)) >= 2)
	);
}

/** Fill the open slots of one week in date order; a slot without a fitting workout stays empty. */
function fillSlots(
	season: Season,
	progress: Progress,
	frame: WeekFrame,
	week: Readonly<{
		/** The days that can get a session. */
		slots: readonly Slot[];
		/** The sessions that stay as they are. */
		kept: readonly PlannedSession[];
		/** How much load each sport may have. */
		budgets: readonly LoadBudget[];
		/** How many minutes are left. */
		minutes: number;
		/** The most hard minutes. */
		hardMinuteCap: number;
	}>
): { sessions: PlannedSession[]; rules: AppliedRule[] } {
	const { input, from, supported } = season;
	const { slots, kept, budgets, hardMinuteCap } = week;
	const sessions: PlannedSession[] = [];
	const rules: AppliedRule[] = [];
	const hard = hardWork(kept);
	let remaining = week.minutes;
	// The day the athlete marked as the one that can be the longest is planned after the others,
	// so it takes the minutes they leave (the last share is everything still open, within its own
	// availability and the session spike cap) and no other day is shortened to fund it.
	const ordered = [...slots].sort((a, b) => Number(!!a.longest) - Number(!!b.longest));
	// The catalog offers the swim test only while the swimmer's threshold is unknown. It takes the
	// first swim with room for it: short first weeks may have none. A missed test comes again.
	const cssTest = frame.taper
		? undefined
		: season.workouts.find((workout) => workout.planningSlot === 'css-test');
	let cssTestUsed =
		!cssTest ||
		[...progress.weeks.flatMap((item) => item.sessions), ...kept].some(
			(session) => counts(session) && session.workoutId === cssTest.id
		);
	// Freeze exposure at week start so a long selection cannot justify a second increase later
	// in the same week. When replanning, only completed past sessions are exposure; an
	// unconfirmed past prescription proves nothing.
	const planned = [...progress.weeks.flatMap((item) => item.sessions), ...kept].filter(
		(session) =>
			counts(session) && (from === null || session.status === 'completed' || session.date >= from)
	);
	for (const [index, slot] of ordered.entries()) {
		const budget = budgets.find((item) => item.sport === slot.sport)!;
		const { remainingTss } = budget;
		const phase = phaseOnDate(input, slot.date);
		const mayBeHard = hardAllowed(season, progress, frame, slot.date, hard.count);
		// Share remaining time across unvisited slots; a later slot can use slack only within
		// its own availability and the session spike cap.
		const longest = longestBefore(slot.date, budget, planned);
		const minutesCap = Math.min(
			slot.minutes,
			Math.floor(remaining / (ordered.length - index)),
			Math.floor(longest.minutes * sessionSpikeLimit(slot.sport))
		);
		// A known load budget requires a comparable estimate even for easy work. With no
		// budget, hard work still needs a compatible method.
		const testNow =
			cssTest &&
			!cssTestUsed &&
			sportId(cssTest.sport) === slot.sport &&
			cssTest.minutes <= minutesCap &&
			(progress.lastHard === null || daysBetween(progress.lastHard, slot.date) >= 2)
				? cssTest
				: undefined;
		const candidates = testNow
			? [testNow]
			: season.workouts.filter(
					(workout) =>
						!workout.planningSlot &&
						sportId(workout.sport) === slot.sport &&
						workout.minutes <= minutesCap &&
						(workout.intensity === 'easy' ||
							(mayBeHard &&
								hard.minutes + workout.minutes <= hardMinuteCap &&
								comparable(budget, workout))) &&
						(remainingTss === null ||
							(comparable(budget, workout) &&
								workout.estimatedTss !== null &&
								workout.estimatedTss <= remainingTss))
				);
		const selected = testNow ?? progress.choice.best(candidates, phase, !!slot.longest);
		if (!selected) {
			rules.push(
				rule(
					'no-fitting-workout',
					`No complete ${budget.label} workout fits ${slot.date}'s ${minutesCap}-minute/load ceiling. Leave the slot empty; do not overbook or invent a workout.`
				)
			);
			continue;
		}
		const appliedRules = [
			rule(
				'whole-workout-fit',
				`Select ${budget.label} workout ${selected.id} unchanged: ${selected.minutes} minutes within availability and the remaining budget.`
			),
			rule('session-spike-cap', sessionSpikeReason(slot.sport, longest.minutes, longest.measured)),
			rule(
				'phase-session',
				`${phase}: ${selected.intensity} session.${!supported ? ' Conservative choice because evidence is incomplete.' : ''}`
			)
		];
		if (selected.planningSlot === 'css-test') {
			cssTestUsed = true;
			const explanation = `No CSS is known: this 400 m + 200 m test establishes it; the ${selected.minutes}-minute slot is a planning choice, not an estimated swim duration.`;
			appliedRules.push(rule('css-test', explanation));
			rules.push(rule('css-test', explanation));
		}
		if (slot.longest)
			appliedRules.push(
				rule(
					'longest-day',
					`${slot.date} is the day the athlete said can be the longest: planned after the other days, it takes the longest whole workout that fits its ${minutesCap}-minute ceiling.`
				)
			);
		progress.choice.used(selected.id);
		if (selected.emphasis)
			appliedRules.push(
				rule(
					'catalog-selection',
					`Filter: ${budget.label}, ${mayBeHard ? 'easy or hard' : 'easy only'}, at most ${minutesCap} minutes${remainingTss === null ? '' : ` and ${Math.max(0, Math.floor(remainingTss))} TSS`}; ${candidates.length} candidate${candidates.length === 1 ? '' : 's'}. Chose ${selected.id} (${selected.emphasis}, ${selected.minutes} min${selected.estimatedTss === null ? '' : `, ${Math.round(selected.estimatedTss)} TSS at threshold`}) for the ${phase} phase emphasis.`
				)
			);
		if (selected.intensity === 'hard') {
			hard.count += 1;
			hard.minutes += selected.minutes;
			progress.lastHard = slot.date;
			progress.choice.usedHard(selected.id);
			appliedRules.push(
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
			phase,
			workoutId: selected.id,
			sport: slot.sport,
			loadMethod: calibrated ? budget.loadMethod : 'none',
			minutes: selected.minutes,
			intensity: selected.intensity,
			estimatedTss: calibrated ? selected.estimatedTss : null,
			appliedRules
		});
		// Spend minutes globally, but only debit the selected sport's load budget.
		remaining -= selected.minutes;
		if (remainingTss !== null && selected.estimatedTss !== null)
			budget.remainingTss = remainingTss - selected.estimatedTss;
	}
	return { sessions, rules };
}

/** Plan one week around the sessions it keeps. */
function planWeek(
	season: Season,
	progress: Progress,
	frame: WeekFrame,
	savedWeek: PlanWeek | undefined,
	kept: readonly PlannedSession[]
): PlanWeek {
	const { input, from, rampRate, profiles } = season;
	const { normalMinutes, normalWeek, rampWeeks } = progress;
	const rules = [...frame.rules];
	const keptDates = new Set([
		...kept.filter((item) => from !== null && item.date >= from).map((item) => item.date),
		...(season.saved ? vacatedDays(season.saved) : [])
	]);
	const slots = frame.dates.flatMap((date) => {
		if ((from !== null && date < from) || keptDates.has(date)) return [];
		const available = input.availability.find((day) => day.weekday === weekday(date));
		return available
			? [
					{
						date,
						minutes: available.minutes,
						sport: sportId(available.sport),
						longest: available.longest
					}
				]
			: [];
	});
	const keptMinutes = total(kept.filter(counts).map((item) => item.minutes));
	const envelope = frame.taper
		? (normalWeek?.scheduledMinutes ?? normalMinutes)
		: Math.max(normalMinutes, ...rampWeeks.slice(-4).map((week) => week.targetMinutes));
	let targetMinutes = Math.floor(
		Math.min(
			season.capacity,
			// Every training day of the week, also those already behind a replan: the target stays
			// the week's own, and the next week grows from it.
			Math.max(
				keptMinutes,
				total(
					frame.dates.map(
						(date) => input.availability.find((day) => day.weekday === weekday(date))?.minutes ?? 0
					)
				)
			),
			envelope * frame.factor
		)
	);
	// Replanning maintains or reduces a taper that has begun; it never adds to it. Before that
	// the taper follows the last normal week, or one low estimate months ahead would keep it low.
	if (savedWeek && season.tapering && frame.taper && savedWeek.targetMinutes < targetMinutes) {
		targetMinutes = savedWeek.targetMinutes;
		rules.push(
			rule(
				'taper-maintained',
				`Replanning keeps this taper week at or below its saved ${savedWeek.targetMinutes} minutes.`
			)
		);
	}
	// Hard minutes may not exceed the Z4+ share of the week's target. Taper maintains intensity
	// while cutting volume, so it keeps its own one-hard-session limit instead.
	const targets = frame.taper ? null : input.polarizationTargets;
	const hardMinuteCap = targets
		? Math.floor((targetMinutes * targets.z4plusPercent) / 100)
		: Infinity;
	if (targets)
		rules.push(
			rule(
				'polarization-cap',
				`Hard work is capped at ${hardMinuteCap} minutes this week (${targets.z4plusPercent}% of the ${targetMinutes}-minute target) to steer the plan toward the declared polarization targets; hard minutes overstate above-threshold time, so the cap is conservative.`
			)
		);
	const open = openMinutes(season, progress, targetMinutes);
	const budgets = profiles.map((profile) =>
		loadBudget(season, progress, frame, savedWeek, profile)
	);
	if (open < targetMinutes || budgets.some((budget) => budget.remainingTss !== budget.targetTss))
		rules.push(
			rule(
				'scheduled-ramp-cap',
				'Whole-workout scheduled volume and known TSS also obey the prior four-week scheduled envelope, not just the target budget.'
			)
		);
	// Kept sessions of a replanned week already spend its time and load.
	for (const budget of budgets)
		if (budget.remainingTss !== null)
			budget.remainingTss = Math.max(
				0,
				budget.remainingTss - (plannedLoad(budget, kept.filter(counts)) ?? 0)
			);
	const filled = fillSlots(season, progress, frame, {
		slots,
		kept,
		budgets,
		minutes: Math.max(0, open - keptMinutes),
		hardMinuteCap
	});
	const sessions = [...kept, ...filled.sessions].sort((a, b) =>
		a.date < b.date ? -1 : a.date > b.date ? 1 : 0
	);
	// Missed and withheld work stays listed but was not, and will not be, done.
	const scheduled = sessions.filter(counts);
	const sportLoads = budgets.map(({ sport, loadMethod, targetTss }) => ({
		sport,
		loadMethod,
		targetTss,
		scheduledTss: plannedLoad({ sport, loadMethod }, scheduled)
	}));
	return {
		id: `${input.id}:week-${progress.weeks.length + 1}`,
		startDate: frame.startDate,
		endDate: frame.endDate,
		phase: frame.phase,
		targetMinutes,
		scheduledMinutes: total(scheduled.map((session) => session.minutes)),
		sportLoads,
		targetTss: sportLoads.length === 1 ? sportLoads[0]!.targetTss : null,
		scheduledTss: sportLoads.length === 1 ? sportLoads[0]!.scheduledTss : null,
		rampRate,
		sessions,
		appliedRules: [...rules, ...filled.rules]
	};
}

/** Plan every week in order; a replanned season keeps what its first day leaves untouched. */
function planWeeks(season: Season, startingMinutes: number): Result<PlanWeek[]> {
	const { input, saved, from, days } = season;
	const progress: Progress = {
		weeks: [],
		rampWeeks: [],
		lastHard: null,
		normalMinutes: Math.min(season.capacity, startingMinutes),
		normalWeek: undefined,
		taperIndex: 0,
		choice: new WorkoutChoice(season.workouts)
	};
	/**
	 * True when the athlete or the AI adviser chose this session, so replanning leaves it as it is.
	 */
	const revised = (session: PlannedSession) => from !== null && isRevisedLater(session, from);
	for (let offset = 0; offset < days; offset += 7) {
		const startDate = addDays(input.startDate, offset);
		const endDate = addDays(input.startDate, Math.min(offset + 6, days - 1));
		const savedWeek = saved?.weeks.find((week) => week.startDate === startDate);
		let kept: readonly PlannedSession[] = [];
		if (from !== null) {
			if (!savedWeek)
				return err(`The saved plan has no week starting ${startDate}; it cannot be replanned.`);
			// Sessions before the replanning date stay exactly as saved, and so does a whole
			// future week a guardrail reduced: replanning never undoes a reduction. Later
			// sessions the advisor revised are kept too, and their days are not planned.
			const whole = endDate < from || guardrailed(savedWeek);
			kept = whole
				? savedWeek.sessions
				: savedWeek.sessions.filter((item) => item.date < from || revised(item));
			for (const session of kept) {
				progress.choice.used(session.workoutId);
				if (session.intensity === 'hard' && counts(session) && !revised(session)) {
					progress.lastHard = session.date;
					progress.choice.usedHard(session.workoutId);
				}
			}
			if (whole) {
				progress.weeks.push(savedWeek);
				if (savedWeek.phase === 'taper') progress.taperIndex += 1;
				continue;
			}
		}
		const frame = frameWeek(season, progress, startDate, endDate);
		const week = planWeek(season, progress, frame, savedWeek, kept);
		progress.weeks.push(week);
		progress.rampWeeks.push(week);
		if (!frame.taper && frame.phase !== 'recovery') {
			progress.normalMinutes = week.targetMinutes;
			progress.normalWeek = week;
		}
	}
	return ok(progress.weeks);
}

/** A session the athlete or the AI advisor chose, which replanning leaves as saved. */
const isRevisedLater = (session: PlannedSession, from: string): boolean =>
	session.date >= from && chosenByHand(session);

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
	const invalid = invalidSeasonInput(input, catalog, generatedAt, !!continuation);
	if (invalid) return err(invalid);
	const today = new Date(generatedAt).toISOString().slice(0, 10);
	const discontinued = continuation && invalidContinuation(input, continuation, today);
	if (discontinued) return err(discontinued);
	const found = sportProfiles(input, today, registry);
	if (!found.ok) return found;
	const profiles = found.value;
	// Minutes and hard-work limits protect the whole schedule. An unsupported sport triggers the
	// conservative start, without discarding other sports' load data.
	const supported = profiles.every((item) => item.calibrated);
	// Replanning needs measured recent volume, calibrated or not: time trained is observed,
	// not estimated. Missing data is not evidence of rest, so without a fresh measurement for
	// every sport the saved plan stays.
	if (
		continuation &&
		!profiles.every(
			({ evidence }) =>
				evidence?.asOf &&
				evidence.recentWeeklyMinutes !== null &&
				daysBetween(evidence.asOf, today) <= 7
		)
	)
		return err(
			'Replanning needs fresh measured weekly minutes (at most seven days old) for every scheduled sport.'
		);
	// Fitness tests are chosen deliberately by the athlete, never slotted automatically, except the
	// swim test that gives a swimmer without a threshold their first one.
	const workouts = catalog
		.filter(
			(workout) =>
				profiles.some(({ sport }) => sport === sportId(workout.sport)) &&
				(workout.emphasis !== 'test' || workout.planningSlot === 'css-test')
		)
		.sort(compareId);
	if (workouts.every((workout) => workout.intensity === 'hard'))
		return err(
			'No easy workout is available. Supply an easy stable workout ID; sessions will not be fabricated.'
		);
	const start = continuation
		? seasonStart(profiles, workouts, continuation.plan, continuation.from)
		: null;
	const startingMinutes =
		start?.minutes ??
		(supported
			? total(profiles.map((item) => item.evidence!.recentWeeklyMinutes!))
			: RESTART_CEILING_MINUTES);
	const days = daysBetween(input.startDate, input.goal.date);
	const taperStart = addDays(input.goal.date, -taperDays(input));
	const beforeTaper = daysBetween(input.startDate, taperStart);
	const from = continuation?.from ?? null;
	const season: Season = {
		input,
		profiles,
		supported,
		workouts,
		days,
		capacity: weeklyCeiling(input),
		// Fixed conservative rates: evidence shows how fresh the history is, not training age.
		rampRate: supported ? RAMP_RATE.supported : RAMP_RATE.limited,
		taperTarget: taperTarget(
			profiles.map((item) => item.evidence),
			today
		),
		// Count every plan-aligned week touched by taper, including partial weeks at either end.
		taperWeekCount: Math.ceil((days - Math.floor(beforeTaper / 7) * 7) / 7),
		saved: continuation?.plan ?? null,
		from,
		start,
		tapering: from !== null && from > taperStart,
		revisedHard:
			continuation?.plan.weeks
				.flatMap((week) => week.sessions)
				.filter(
					(session) =>
						session.intensity === 'hard' &&
						counts(session) &&
						isRevisedLater(session, continuation.from)
				)
				.map((session) => session.date) ?? []
	};
	const planned = planWeeks(season, startingMinutes);
	if (!planned.ok) return planned;
	const weeks = planned.value;
	if (weeks.every((week) => !week.sessions.length))
		return err(
			'No complete easy workout fits the plan. Increase availability or provide a shorter stable workout ID.'
		);
	const rules = seasonRules(season);
	if (input.replaces !== undefined)
		rules.push(
			rule(
				'replaces-plan',
				`Replaces plan ${input.replaces} from ${input.startDate} after a goal or training-day change. The earlier plan and its history stay saved.`
			)
		);
	if (start)
		rules.push(
			rule(
				'replan-start',
				`Sessions before ${from} are kept as saved. Later weeks continue from ${start.minutes} min/week: your measured recent volume, raised towards the last normal week by the ${Math.round(start.followed * 100)}% of asked minutes done in the last 28 days. They stay within the same ramp, session, spacing and taper limits. Missed work is not made up.`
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
