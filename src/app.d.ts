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
		}
		// interface Platform {}
	}
}

export {};
