// SPDX-License-Identifier: Apache-2.0
/**
 * @file Adds up and compares training load. Load from power, heart rate and pace are different measures,
 * so they are never mixed.
 */

import {
	defaultSport,
	getSport,
	sportId,
	type LoadStrategy,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import type {
	AdaptationRecording,
	LoadSource,
	PlannedSession,
	PlanningEvidence,
	PlanWeek,
	SportLoad
} from '../model';
import { dateTimestamp, daysBetween } from './dates';
import { WEEKLY_LOAD_SPIKE_RATIO, YESTERDAY_HARD_FRACTION } from './guardrail-evaluators';

/** Only legacy cycling data had a known load method without a method tag. */
export function method(source: LoadSource): LoadStrategy {
	return source.loadMethod ?? (sportId(source.sport) === defaultSport ? 'powerTSS' : 'none');
}

/** Gate all load arithmetic on the same sport and a shared, known method; two unknowns never match. */
export function comparable(a: LoadSource, b: LoadSource): boolean {
	return sportId(a.sport) === sportId(b.sport) && method(a) !== 'none' && method(a) === method(b);
}

/** Find a normalized sport's own history for generation or daily advice, never another sport's FTP. */
export function evidenceFor(
	/** The plan's facts: one set for its main sport, and one for each other sport. */
	plan: { evidence: PlanningEvidence; sportEvidence?: readonly PlanningEvidence[] },
	sport: SportId
): PlanningEvidence | undefined {
	return [plan.evidence, ...(plan.sportEvidence ?? [])].find(
		(item) => sportId(item.sport) === sport
	);
}

/**
 * Check whether history supports intensity and projected load on the supplied
 * UTC date. Generation and daily advice can give different answers as a
 * snapshot ages; even a supported history needs positive recent volume.
 */
export function supportedOn(
	evidence: PlanningEvidence | undefined,
	date: string,
	registry?: SportRegistry
): boolean {
	if (
		!evidence ||
		evidence.sufficiency !== 'supported' ||
		!evidence.asOf ||
		dateTimestamp(evidence.asOf) === null
	)
		return false;
	const age = daysBetween(evidence.asOf, date);
	if (
		age < 0 ||
		age > 7 ||
		evidence.recentWeeklyMinutes === null ||
		evidence.recentWeeklyMinutes <= 0
	)
		return false;
	const descriptor = getSport(sportId(evidence.sport), registry);
	const load = method(evidence);
	if (!descriptor.ok || descriptor.value.load === 'none' || load === 'none') return false;
	// Only hrTSS may substitute for the registry method. Non-power methods need
	// their own calibration confirmation, not merely a known cycling FTP.
	if (load !== descriptor.value.load && load !== 'hrTSS') return false;
	return load === 'powerTSS'
		? evidence.ftpWatts !== null && evidence.ftpWatts > 0
		: evidence.calibrated === true;
}

/** A scalar target on a legacy week applies only to its single original sport. */
export function weekLoads(week: PlanWeek): readonly SportLoad[] {
	if (week.sportLoads) return week.sportLoads;
	const sources = new Map(
		week.sessions.map((session) => [sportId(session.sport), method(session)])
	);
	// Older empty weeks carry no session tags from which to recover the cycling default.
	if (!sources.size) sources.set(defaultSport, method({}));
	return [...sources].map(([sport, loadMethod]) => ({
		sport,
		loadMethod,
		targetTss: sources.size === 1 ? week.targetTss : null,
		scheduledTss: sources.size === 1 ? week.scheduledTss : null
	}));
}

/**
 * Sum the caller's selected prescriptions for one source. A known method and
 * no sessions in that sport give zero; one incompatible or missing estimate
 * makes the whole sport total unavailable instead of understating it.
 */
export function plannedLoad(
	source: LoadSource,
	sessions: readonly PlannedSession[]
): number | null {
	if (method(source) === 'none') return null;
	let total = 0;
	for (const session of sessions) {
		if (sportId(session.sport) !== sportId(source.sport)) continue;
		if (!comparable(session, source) || session.estimatedTss === null) return null;
		total += session.estimatedTss;
	}
	return total;
}

/** Compare within each sport; one breach protects the whole athlete. */
export function loadSpikes(
	week: PlanWeek | undefined,
	recordings: readonly AdaptationRecording[],
	day?: string
) {
	const sources = week ? weekLoads(week) : [];
	// Weekly comparisons retain the original commitment for missed sessions.
	// A daily comparison excludes misses; neither comparison counts withheld work.
	const planned =
		week?.sessions.filter(
			(session) =>
				session.status !== 'withheld' &&
				(!day || (session.date === day && session.status !== 'missed'))
		) ?? [];
	// A gap in one sport need not erase a measurable breach in a different sport.
	let incomplete =
		!week || recordings.some((item) => !sources.some((source) => comparable(source, item)));
	const breaches: string[] = [];
	for (const source of sources) {
		const actual = recordings.filter((item) => sportId(item.sport) === source.sport);
		const estimate = plannedLoad(source, planned);
		// Protect low-volume days from a tiny denominator: at least a seventh of the weekly
		// target, or of the week's scheduled load when, as in a goal plan, it has no target.
		// The weekly check uses fitted workouts alone.
		const weekly = source.targetTss ?? source.scheduledTss;
		const reference = day && estimate !== null ? Math.max(estimate, (weekly ?? 0) / 7) : estimate;
		if (
			reference === null ||
			reference <= 0 ||
			actual.some((item) => !comparable(source, item) || item.tss === null)
		) {
			incomplete = true;
			continue;
		}
		const limit = day ? YESTERDAY_HARD_FRACTION : WEEKLY_LOAD_SPIKE_RATIO;
		if (actual.reduce((sum, item) => sum + item.tss!, 0) / reference > limit)
			breaches.push(`${source.sport} ${source.loadMethod}`);
	}
	return { incomplete, breaches };
}
