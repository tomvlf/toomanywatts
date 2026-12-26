// SPDX-License-Identifier: Apache-2.0
/**
 * What Home and the calendar both read about today: the coach's day, its note and the
 * daily check of a goal plan. Moved out of Home's page unchanged; both pages use it.
 */
import { application } from '$lib/composition';
import {
	dayNote,
	warningsOfToday,
	type CoachDay
} from '$lib/contexts/coaching/application/queries/coach-day';
import type { GoalWarningsDto } from '$lib/contexts/coaching/application/queries/goal-warnings';
import type { CoachNote } from '$lib/contexts/coaching/application/queries/coach-note';
import { planArt } from '$lib/contexts/coaching/ui/posters/poster';
import type { Result } from '$lib/shared-kernel/types';

/** Everything the app can do for a page. */
export type App = Awaited<ReturnType<typeof application>>;
/** One warning about a goal plan. */
type GuardrailWarning = GoalWarningsDto['warnings'][number];

/** The coach's day and its note; `day` is null without a plan. */
export type TodayPlan = Readonly<{
	/** The coach's day; null without a plan. */
	day: CoachDay | null;
	/** The coach's words; null when there are none. */
	note: CoachNote | null;
	/** The picture that fits the plan. */
	art: ReturnType<typeof planArt>;
}>;

/**
 * The warnings of today for a goal plan. The first page opened on a day runs the coach's check,
 * because Start here skips the coach page; it is recorded once per plan revision and day.
 */
export async function readWarnings(
	app: App,
	overview: CoachDay['overview']
): Promise<Result<readonly GuardrailWarning[]>> {
	const { id, revision, planningMode } = overview.plan;
	if (planningMode !== 'goal-directed') return { ok: true, value: [] };
	const saved = await app.readGoalWarnings(id, revision);
	if (!saved.ok) return saved;
	const known = warningsOfToday(overview, saved.value);
	if (known) return { ok: true, value: known };
	const checked = await app.evaluateGoalWarnings(id);
	return checked.ok ? { ok: true, value: checked.value?.warnings ?? [] } : checked;
}

/** The coach's card with its warnings; a check that cannot be read says so on the tile. */
export async function readPlan(app: App): Promise<Result<TodayPlan>> {
	const overview = await app.coachOverview();
	if (!overview.ok) return overview;
	const art = planArt(
		app.goalTemplates(),
		overview.value?.plan ?? { planningMode: 'goal-directed' }
	);
	if (!overview.value) return { ok: true, value: { day: null, note: null, art } };
	const [day, inputs, warnings] = await Promise.all([
		app.coachRoad(overview.value),
		app.readAthleteInputs(),
		readWarnings(app, overview.value)
	]);
	if (!day.ok) return day;
	const note = dayNote(day.value, {
		checkIn: inputs.ok ? inputs.value.wellness : null,
		goalWarnings: warnings.ok ? warnings.value : [],
		checksFailed: !inputs.ok || !warnings.ok,
		launchError: ''
	});
	return { ok: true, value: { day: day.value, note, art } };
}
