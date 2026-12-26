// SPDX-License-Identifier: Apache-2.0
/**
 * @file Gives the coach the best 8 and 20 minutes of a ride, to estimate the FTP.
 */

import { defaultSport, sportId } from '$lib/shared-kernel/sports';
import type { Recording, SavedPowerEffortsDto } from '../dto';

/** Project saved worker results without rescanning the recording's samples. */
export function readSavedPowerEfforts(record: Recording): SavedPowerEffortsDto | null {
	if (record.simulated || sportId(record.sport) !== defaultSport) return null;
	const power = record.performance?.powerCurve;
	return {
		eightMinuteWatts: power?.find(({ seconds }) => seconds === 480)?.value ?? null,
		twentyMinuteWatts: power?.find(({ seconds }) => seconds === 1200)?.value ?? null
	};
}
