// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { ClimbRepository } from '../../domain/ports';
import type { StoredClimb } from '../../domain/terrain/rows';

export type ClimbFilter = Readonly<{ trackId?: ID }>;

/** Read the stored climbs of every analyzed track, optionally narrowed to one track. */
export const readClimbs =
	(climbs: ClimbRepository) =>
	async (filter?: ClimbFilter): Promise<Result<StoredClimb[]>> => {
		try {
			const rows = await climbs.list();
			return ok(filter?.trackId ? rows.filter((row) => row.trackId === filter.trackId) : rows);
		} catch (error) {
			return err(`Cannot read climbs: ${String(error)}`);
		}
	};
