// SPDX-License-Identifier: Apache-2.0
import { ok, type Result } from '$lib/shared-kernel/types';
import type { ImportSource, ImportSummary } from '$lib/contexts/outdoor/application/dto';
import type { ActivityImporter } from '../../domain/ports';

/**
 * Store downloaded files through Outdoor's activity import, the same path a single FIT file
 * from Settings takes: decoded in its codec worker, checked for duplicates by start and
 * sport, and announced so the background analysis picks the activities up.
 */
export const outdoorActivityImporter = (
	importActivities: (source: ImportSource) => Promise<Result<ImportSummary>>
): ActivityImporter => ({
	async importFile(name, bytes) {
		const summary = await importActivities({ file: { name, bytes } });
		if (!summary.ok) return summary;
		const { imported, duplicates, skipped, failed, reasons } = summary.value;
		return ok({
			imported,
			duplicates,
			skipped,
			failed,
			reasons: reasons.map((row) => row.reason)
		});
	}
});
