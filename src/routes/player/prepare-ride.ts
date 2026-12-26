// SPDX-License-Identifier: Apache-2.0
/**
 * Read and check everything a start needs before any device or GPS work, for the record the
 * rider chose on the shelf: the planned session, the workout steps, the course and the
 * shifting weight. Moved out of the start form unchanged except that it takes the chosen
 * record. Null stays on the start screen.
 */
import type { CoachDecision } from '$lib/contexts/coaching/application/dto';
import { sportId, type SportDescriptor } from '$lib/shared-kernel/sports';
import type { Result } from '$lib/shared-kernel/types';
import type { RideRequest, RideSession } from '$lib/contexts/riding/ui/ride-session.svelte';
import type { StartChoices } from './start-choices.svelte';
import type { PlannedLink, ShelfRecord } from './shelf';

/** A workout from the plan. */
type PlannedSession = NonNullable<CoachDecision['session']>;
/** Today's recommendation still names this planned session; the session it prescribes. */
export type PlanCheck = (link: PlannedLink) => Promise<Result<PlannedSession>>;

/** What is needed to get a ride ready. */
export type PrepareInput = Readonly<{
	/** The ride. */
	session: RideSession;
	/** What the rider chose. */
	choices: StartChoices;
	/** The record the rider chose. */
	record: ShelfRecord;
	/** The record's sport, for pace and the trainer's controls. */
	descriptor: SportDescriptor;
	/** The threshold field parsed for the record's sport: watts, or pace seconds. */
	value: number;
	/** Checks that the coach still advises this workout. */
	checkPlannedSession: PlanCheck;
	/** Called when the planned workout cannot be used. */
	onPlanError: (message: string) => void;
	/** A start refused over a field of the options sheet: the sheet opens with the message there. */
	onSheetError: (field: 'course' | 'weight', message: string) => void;
	/** Whether to use the simulator instead of real sensors. */
	simulate: boolean;
}>;

/** Checks everything, and tells what to start. */
export async function prepareRide(input: PrepareInput): Promise<RideRequest | null> {
	const { session, choices, record, descriptor, value } = input;
	const pace = descriptor.unit === 'pace';
	const { threshold, hr } = choices;
	const ftp = threshold && !pace ? value : null;
	const plannedSession = record.plannedSession;
	if (plannedSession) {
		const result = await input.checkPlannedSession(plannedSession);
		if (session.disposed) return null;
		if (
			!result.ok ||
			result.value.workoutId !== record.prescription?.workoutId ||
			result.value.minutes !== record.prescription?.minutes ||
			sportId(result.value.sport) !== record.sport
		) {
			input.onPlanError(result.ok ? 'The planned workout has changed.' : result.error);
			return null;
		}
	}
	const { loadCourse, loadWorkoutPlan } = await import('$lib/activity');
	if (session.disposed) return null;
	// Resolve the workout before any device or GPS work. If it cannot be read, the ride
	// still records, as it did before steps ran, and the cockpit says the steps are off.
	// Outdoors there is no trainer to set, so the steps run only indoors.
	const plan =
		record.workoutId && record.mode === 'indoor'
			? await loadWorkoutPlan(record.workoutId, ftp)
			: undefined;
	if (session.disposed) return null;
	// A chosen course must load before any device work; a refused one does not start.
	const profile = record.course ? await loadCourse(record.course) : null;
	if (session.disposed) return null;
	if (profile && !profile.ok) {
		input.onSheetError(
			'course',
			`Cannot ride this course: ${profile.error} Choose another course or ride free.`
		);
		return null;
	}
	// Shifting needs rider plus bike mass before the ride starts; a typed weight is saved first.
	// It belongs to the free and course records: a workout prescribes its own targets.
	const shiftingOffered =
		record.mode === 'indoor' &&
		record.kind !== 'workout' &&
		descriptor.indoorControl.includes('erg');
	let mass: number | null = null;
	if (shiftingOffered && choices.shiftingOn) {
		const { saveBodyWeight, shiftingMass } = await import('$lib/activity');
		if (choices.weightNeeded) {
			const typed = choices.bodyWeight.trim();
			const kg = Number(typed.replace(',', '.'));
			if (!typed || !Number.isFinite(kg)) {
				input.onSheetError(
					'weight',
					'Enter your body weight in kg to shift virtual gears, or turn shifting off.'
				);
				return null;
			}
			const saved = await saveBodyWeight(record.sport, kg);
			if (session.disposed) return null;
			if (!saved.ok) {
				input.onSheetError('weight', `Cannot save your body weight: ${saved.error}`);
				return null;
			}
		}
		const read = await shiftingMass();
		if (session.disposed) return null;
		if (!read.ok || read.value === null) {
			input.onSheetError(
				'weight',
				read.ok
					? 'Enter your body weight in kg to shift virtual gears, or turn shifting off.'
					: `Cannot read your weight: ${read.error}`
			);
			choices.weightNeeded = read.ok;
			return null;
		}
		choices.weightNeeded = false;
		mass = read.value;
	}
	return {
		sport: record.sport,
		mode: record.mode,
		simulate: input.simulate,
		// Omit blank thresholds: the load chain can fall back, but must never infer them.
		thresholds: {
			...(threshold && (pace ? { paceSeconds: value } : { ftp: value })),
			...(hr !== null && { hr })
		},
		ftp,
		plannedSession,
		plan,
		course: profile?.ok ? profile.value : null,
		mass,
		keepAwake: choices.keepAwake,
		resistance: descriptor.indoorControl.includes('resistance')
	};
}
