// SPDX-License-Identifier: Apache-2.0
// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		interface PageState {
			plannedSession?: { planId: string; plannedSessionId: string };
			workoutId?: string;
			/** The sport `/player` starts on, when no workout decides it. */
			sport?: import('$lib/shared-kernel/sports').SportId;
			/** `/player` opens on the free ride or run, before today's session. */
			free?: boolean;
			/** The road `/player` opens on, before today's session. */
			course?: import('$lib/activity').CourseSource;
			/** What the Library opens on. */
			library?: import('$lib/contexts/workouts/application/dto').LibraryPreset;
			/** The sheet Coach opens on. */
			coachSheet?: 'missed';
			/** The unique name of the route Coach makes a goal of. */
			goalRoute?: string;
			/** The dialog open on Activities, and the day it shows. */
			activitiesSheet?: 'search' | 'numbers' | 'day';
			activitiesDay?: string;
			/** The sheet open on Climbs, and the climb open on top of it. */
			climbsSheet?: 'all' | 'places';
			climb?: string;
		}
		// interface Platform {}
	}
}

export {};
