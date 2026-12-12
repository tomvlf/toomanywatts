// SPDX-License-Identifier: Apache-2.0
import type { ID } from '$lib/shared-kernel/types';
import type { Recording } from './model';
import type { RecordingRepository } from './ports';

export class MemoryRecordingRepository implements RecordingRepository {
	private recordings: Map<ID, Recording>;

	/** Snapshot fixtures on entry so later test edits cannot mutate the simulated database. */
	constructor(recordings: readonly Recording[] = []) {
		this.recordings = new Map(recordings.map((recording) => [recording.id, structuredClone(recording)]));
	}

	/** Match IndexedDB's detached reads and missing-key behavior for review queries. */
	async get(id: ID): Promise<Recording | undefined> {
		return structuredClone(this.recordings.get(id));
	}

	/** Give progress and adaptation queries independent snapshots of the same history. */
	async list(): Promise<Recording[]> {
		return structuredClone([...this.recordings.values()]);
	}
}
