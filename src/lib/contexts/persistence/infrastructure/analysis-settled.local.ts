// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers that every activity has been analysed, so the next start of the app is faster.
 */

import type { AnalysisSettled } from '../../analysis/domain/ports';
import { withTrainingDB } from './db';
import { onStoreWrite } from './store-writes';

/** Where it is remembered in the browser's storage. */
const KEY = 'tmw:analysis-settled';
/** What background analysis depends on: a write to any of these may leave work to do. */
const inputs = ['analysis.recordings', 'analysis.jobs', 'outdoor.tracks'] as const;

/**
 * How often something was written since the app started; tells whether data changed during a check.
 */
let writes = 0;
// Any write, also a restore or one from a page that never starts the queue, ends the state
// before it happens. So a tab closed halfway always checks again.
onStoreWrite((stores) => {
	if (stores && !stores.some((store) => (inputs as readonly string[]).includes(store))) return;
	writes++;
	try {
		globalThis.localStorage?.removeItem(KEY);
	} catch {
		// Without local storage nothing was remembered either.
	}
});

/** Row counts catch a writer that announces nothing, such as a tab still on an older version. */
const withCounts = async (version: string) =>
	[
		version,
		...(await withTrainingDB((db) => Promise.all(inputs.map((store) => db.count(store)))))
	].join(':');

/** Remember in local storage that background analysis had nothing left to do. */
export function analysisSettled(): AnalysisSettled {
	return {
		/** True when everything was already worked out with this version and nothing changed since. */
		async holds(version) {
			try {
				const settled = globalThis.localStorage?.getItem(KEY);
				return !!settled && settled === (await withCounts(version));
			} catch {
				return false;
			}
		},
		/**
		 * Starts watching; the function it gives back notes "all done", unless something changed
		 * meanwhile.
		 */
		watch() {
			const before = writes;
			return async (version) => {
				try {
					const settled = await withCounts(version);
					if (writes === before) globalThis.localStorage?.setItem(KEY, settled);
				} catch {
					// Not remembered: the next start checks everything, as it would anyway.
				}
			};
		}
	};
}
