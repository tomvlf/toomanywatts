// SPDX-License-Identifier: Apache-2.0
/**
 * @file Forgets what was brought in from Intervals.icu, after a backup replaced all data.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import { IMPORT_RULES } from '../../domain/history';
import type { ImportStateStore, RemoteFtpStore, WeightImportStore } from '../../domain/ports';

/**
 * The progress of the import, and the notes that the weights and the FTP are in, stand outside
 * the database, so a backup does not turn them back. Left alone they would say that activities
 * are here which the backup did not hold. The first day stays; everything after it is listed
 * again, and only what is missing is fetched.
 */
export const ForgetImports =
	(deps: {
		/** Remembers how far the import got. */
		state: ImportStateStore;
		/** Remembers that the older weights are in. */
		weightImport: WeightImportStore;
		/** Remembers the last threshold power seen there. */
		remoteFtp: RemoteFtpStore;
	}) =>
	(): Result<void> => {
		const read = deps.state.read();
		if (!read.ok) return read;
		if (read.value) {
			const { athleteId, from } = read.value;
			const written = deps.state.write({
				athleteId,
				from,
				next: from,
				seen: [],
				initial: true,
				rules: IMPORT_RULES
			});
			if (!written.ok) return written;
		}
		const weights = deps.weightImport.write(null);
		if (!weights.ok) return weights;
		const ftp = deps.remoteFtp.write(null);
		return ftp.ok ? ok(undefined) : ftp;
	};
