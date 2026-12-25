// SPDX-License-Identifier: Apache-2.0
import type { AnalysisSettled } from '../../analysis/domain/ports';
import { withTrainingDB } from './db';
import { onStoreWrite } from './store-writes';

const KEY = 'tmw:analysis-settled';
/** What background analysis depends on: a write to any of these may leave work to do. */
const inputs = ['analysis.recordings', 'analysis.jobs', 'outdoor.tracks'] as const;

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
		async holds(version) {
			try {
				const settled = globalThis.localStorage?.getItem(KEY);
				return !!settled && settled === (await withCounts(version));
			} catch {
				return false;
			}
		},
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
