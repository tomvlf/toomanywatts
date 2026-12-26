// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads the values that a watch measured at night.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { MorningReading, MorningReadingRepository } from '../../domain/ports';

/** Every stored morning reading, oldest day first. */
export const readMorningReadings =
	(repo: MorningReadingRepository) => async (): Promise<Result<MorningReading[]>> => {
		try {
			return ok((await repo.list()).sort((a, b) => a.id.localeCompare(b.id)));
		} catch (error) {
			return err(`Cannot read your morning readings: ${String(error)}`);
		}
	};

/** The newest local day with a stored morning reading; null before the first. */
export const readNewestMorningDay =
	(repo: MorningReadingRepository) => async (): Promise<Result<string | null>> => {
		const read = await readMorningReadings(repo)();
		return read.ok ? ok(read.value.at(-1)?.id ?? null) : read;
	};
