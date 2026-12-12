import { err, ok, type ID } from '$lib/shared-kernel/types';
import type { ReadRecordingForCoaching } from '$lib/contexts/analysis/application/queries/recording-review';
import type { RecordingReader } from '../../domain/ports';

export const analysisRecordingReader = (
	readRecording: ReadRecordingForCoaching
): RecordingReader => ({
	async get(id: ID) {
		const result = await readRecording(id);
		if (!result.ok) return err(`Analysis could not read recording: ${result.error}`);
		return ok(result.value);
	}
});
