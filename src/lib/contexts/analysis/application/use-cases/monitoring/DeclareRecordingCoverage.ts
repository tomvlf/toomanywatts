// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves since when every activity is recorded in the app.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { recordingCoverageId, type RecordingCoverage } from '../../../domain/model';
import type { RecordingCoverageRepository } from '../../../domain/ports';

/** One day in milliseconds. */
const dayMs = 86_400_000;

/**
 * Store the athlete's statement that every session since a UTC date is recorded
 * here, or withdraw it with null. Load guardrails trust only covered windows.
 */
export function DeclareRecordingCoverage(
	repo: RecordingCoverageRepository,
	clock: ClockPort,
	bus: EventBus
) {
	return async (since: string | null): Promise<Result<RecordingCoverage | null>> => {
		const at = clock.now();
		if (!Number.isFinite(at)) return err('The clock returned an invalid time.');
		if (since === null) {
			const cleared = await repo.clear();
			if (!cleared.ok) return cleared;
			bus.emit('RecordingCoverageDeclared', { since: null, at });
			return ok(null);
		}
		const start = /^\d{4}-\d{2}-\d{2}$/.test(since) ? Date.parse(`${since}T00:00:00Z`) : NaN;
		if (!Number.isFinite(start) || new Date(start).toISOString().slice(0, 10) !== since)
			return err('Choose a valid start date.');
		if (start > Math.floor(at / dayMs) * dayMs) return err('Choose today or an earlier date.');
		const coverage: RecordingCoverage = { id: recordingCoverageId, since: start, declaredAt: at };
		const saved = await repo.save(coverage);
		if (!saved.ok) return saved;
		bus.emit('RecordingCoverageDeclared', { since: start, at });
		return ok(coverage);
	};
}
