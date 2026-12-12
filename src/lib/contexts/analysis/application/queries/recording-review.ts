import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { RecordingRepository } from '../../domain/ports';
import type { RecordingReviewDto } from '../dto';

export type ReadRecordingForCoaching = (id: ID) => Promise<Result<RecordingReviewDto | null>>;

export const readRecordingForCoaching =
	(repository: RecordingRepository): ReadRecordingForCoaching =>
	async (id) => {
		try {
			const recording = await repository.get(id);
			if (!recording) return ok(null);
			if (recording.id !== id)
				return err(`Analysis returned recording ${recording.id} when ${id} was requested.`);
			return ok({
				id,
				...(recording.sport !== undefined && { sport: recording.sport }),
				...(recording.loadMethod && { loadMethod: recording.loadMethod }),
				durationMinutes: recording.durationMinutes ?? null,
				tss: recording.tss ?? null
			});
		} catch (error) {
			return err(`Cannot read analysis recording ${id}: ${describeError(error)}`);
		}
	};

function describeError(error: unknown): string {
	return error instanceof Error && error.message ? error.message : String(error);
}
