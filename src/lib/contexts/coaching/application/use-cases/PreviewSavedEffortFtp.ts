// SPDX-License-Identifier: Apache-2.0
/**
 * @file Estimates the FTP from a hard effort in a saved ride.
 */

import { err } from '$lib/shared-kernel/types';
import type { SavedPowerEffortsDto } from '../../../analysis/application/dto';
import { estimateFtpFromMean, type SteadyFtpMethod } from '../../domain/services/capacity';

export type { SteadyFtpMethod };

/**
 * Preview an FTP from a saved ride's stored 8- or 20-minute best, read-only: it changes no
 * FTP, target or plan. The athlete chooses the method; it is never guessed.
 */
export function PreviewSavedEffortFtp(efforts: SavedPowerEffortsDto, method: SteadyFtpMethod) {
	if (method !== 'eight-minute' && method !== 'twenty-minute')
		return err('Choose an 8- or 20-minute test effort.');
	return estimateFtpFromMean(
		method,
		method === 'eight-minute' ? efforts.eightMinuteWatts : efforts.twentyMinuteWatts
	);
}
