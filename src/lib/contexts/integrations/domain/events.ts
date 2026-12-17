// SPDX-License-Identifier: Apache-2.0
declare module '$lib/shared-kernel/events' {
	interface EventMap {
		/** The athlete saved a key that Intervals.icu accepted for this athlete. */
		IntervalsConnected: { athleteId: string };
		/** The key and connection settings left this browser. Imported history stays. */
		IntervalsDisconnected: Record<string, never>;
	}
}
export {};
