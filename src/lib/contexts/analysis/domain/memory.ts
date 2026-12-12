import type { ID } from '$lib/shared-kernel/types';
import type { Recording } from './model';
import type { RecordingRepository } from './ports';

export class MemoryRecordingRepository implements RecordingRepository {
	private recordings: Map<ID, Recording>;

	constructor(recordings: readonly Recording[] = []) {
		this.recordings = new Map(recordings.map((recording) => [recording.id, structuredClone(recording)]));
	}

	async get(id: ID): Promise<Recording | undefined> {
		return structuredClone(this.recordings.get(id));
	}

	async list(): Promise<Recording[]> {
		return structuredClone([...this.recordings.values()]);
	}
}
