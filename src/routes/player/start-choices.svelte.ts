// SPDX-License-Identifier: Apache-2.0
/**
 * @file The choices on the start screen of a ride that the app remembers, such as keeping the screen on.
 */

import { application } from '$lib/composition';
import type { CourseOption } from '$lib/activity';
import type { SportDescriptor } from '$lib/shared-kernel/sports';
import type { Result } from '$lib/shared-kernel/types';
import { messages } from '$lib/contexts/riding/ui/messages';
import type { RideSession } from '$lib/contexts/riding/ui/ride-session.svelte';
import { countdownBeep, keepScreenOn } from '$lib/contexts/riding/module';

/** A remembered checkbox: a storage failure keeps it off, and the checkbox still works. */
const isOn = (read: Result<boolean>) => read.ok && read.value;

/**
 * What the rider chose on the start form, and the reads that fill it. It lives as long as the
 * page, so a discarded ride returns to the same choices.
 */
export class StartChoices {
	/** The threshold as typed: watts, or a pace. */
	threshold = $state('');
	/** The simulator instead of real sensors; a planned session cannot be simulated. */
	simulate = $state(false);
	// An emptied number field binds null, so null is "blank" for both fields.
	hr = $state<number | null>(null);
	/** True when the fields hold the Athlete thresholds in effect today. */
	prefilled = $state(false);
	/** The stored routes and own climbs on offer, and the choice: '' rides free, else `kind:id`. */
	courses = $state.raw<CourseOption[]>([]);
	/** Why the roads could not be read, in words. */
	coursesError = $state('');
	/** The chosen road; empty for a free ride. */
	courseChoice = $state('');
	/** Whether to ride with virtual gears. */
	shiftingOn = $state(false);
	/** Shown only when shifting is on and no body weight was ever entered. */
	weightNeeded = $state(false);
	/** The body weight as typed, in kilograms. */
	bodyWeight = $state('');
	/** Countdown beeps are opt-in; the page creates the sound from the Start tap so it may play. */
	beep = $state(isOn(countdownBeep()()));
	/** A lit screen costs battery, so the wake lock is opt-in and remembered on this device. */
	keepAwake = $state(isOn(keepScreenOn()()));

	/** The ride. */
	#session: RideSession;
	/** The sport the fields were filled for. */
	#sport = '';
	/** Whether the roads were read before. */
	#coursesRead = false;

	constructor(session: RideSession) {
		this.#session = session;
	}

	/**
	 * Fill the fields from the Athlete thresholds in effect today for this sport; edits apply to
	 * this session only. A failed read leaves them blank and says why.
	 */
	prefill(descriptor: SportDescriptor) {
		this.#sport = descriptor.id;
		this.threshold = '';
		this.hr = null;
		this.prefilled = false;
		void application()
			.then((app) => app.readCurrentThresholds(descriptor.id))
			.then((current) => {
				// A later sport change or typed value wins over a slow read.
				if (this.#sport !== descriptor.id || this.threshold || this.hr !== null) return;
				if (!current.ok) {
					if (!this.#session.disposed) this.#session.error = current.error;
					return;
				}
				const { ftp, paceSeconds, hr: heart } = current.value.thresholds;
				const primary = descriptor.unit === 'pace' ? paceSeconds : ftp;
				if (primary !== undefined) {
					// Round before splitting so 269.6 s reads 4:30, never 4:60.
					const whole = Math.round(primary);
					this.threshold =
						descriptor.unit === 'pace'
							? `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
							: String(primary);
				}
				if (heart !== undefined && descriptor.outdoorSensors.includes('hr')) this.hr = heart;
				this.prefilled = primary !== undefined || this.hr !== null;
			})
			.catch((cause: unknown) => {
				// The fields stay blank and editable; say why they were not filled in.
				if (!this.#session.disposed)
					this.#session.error = messages().cannot_read_thresholds(String(cause));
			});
	}

	/** Read the stored courses the first time they can be offered; nothing else needs them. */
	readCourses() {
		if (this.#coursesRead) return;
		this.#coursesRead = true;
		void this.refreshCourses();
	}

	/** Read the routes and own climbs a course ride can follow; a failure is said, not hidden. */
	async refreshCourses(select?: string) {
		const { listCourses } = await import('$lib/activity');
		const listed = await listCourses();
		if (this.#session.disposed) return;
		if (!listed.ok) {
			this.coursesError = messages().cannot_list_courses_with(listed.error);
			return;
		}
		this.coursesError = '';
		this.courses = listed.value;
		if (select) this.courseChoice = select;
	}

	/** Ask for a body weight up front when shifting is chosen and none was ever entered. */
	async checkWeight() {
		this.weightNeeded = false;
		if (!this.shiftingOn) return;
		const { shiftingMass } = await import('$lib/activity');
		const mass = await shiftingMass();
		if (this.#session.disposed) return;
		if (!mass.ok) this.#session.error = messages().cannot_read_weight(mass.error);
		else this.weightNeeded = mass.value === null;
	}
}
