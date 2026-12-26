// SPDX-License-Identifier: Apache-2.0
/**
 * @file Passes downloaded files on to the part of the app that imports activities.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { ImportSession } from '$lib/contexts/outdoor/application/dto';
import type { ActivityImporter } from '../../domain/ports';

/**
 * Store downloaded files through Outdoor's activity import, the same path a single FIT file
 * from Settings takes: decoded in its codec worker, checked for duplicates by start and
 * sport, and announced so the background analysis picks the activities up. The files until
 * finish() share one Outdoor import run, opened with the first file: the analysis holds and
 * the FTP is estimated once for the whole history, not once per file.
 */
export const outdoorActivityImporter = (
	openSession: () => Promise<Result<ImportSession>>
): ActivityImporter => {
	let session: Promise<Result<ImportSession>> | null = null;
	return {
		/** Imports one file; the first file opens the import. */
		async importFile(name, bytes, details = {}) {
			session ??= openSession();
			const opened = await session;
			if (!opened.ok) {
				// Nothing was started; the next file tries to open a run again.
				session = null;
				return opened;
			}
			const summary = await opened.value.import({
				file: { name, bytes, ...details }
			});
			if (!summary.ok) return summary;
			const { imported, duplicates, skipped, failed, unsaved, reasons } = summary.value;
			return ok({
				imported,
				duplicates,
				skipped,
				failed,
				unsaved,
				reasons: reasons.map((row) => row.reason)
			});
		},
		/** Closes the import, so the rest of the app hears that it is done. */
		async finish() {
			const current = session;
			session = null;
			if (!current) return;
			const opened = await current;
			if (opened.ok) opened.value.close();
		}
	};
};
