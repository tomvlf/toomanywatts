// SPDX-License-Identifier: Apache-2.0
import { err } from '$lib/shared-kernel/types';
import type { SavedPowerEffortsDto } from '../../../analysis/application/dto';
import { estimateFtpFromMean, type SteadyFtpMethod } from '../../domain/services/capacity';

export type { SteadyFtpMethod };

export function PreviewSavedEffortFtp(efforts: SavedPowerEffortsDto, method: SteadyFtpMethod) {
	if (method !== 'eight-minute' && method !== 'twenty-minute')
		return err('Choose an 8- or 20-minute test effort.');
	return estimateFtpFromMean(
		method,
		method === 'eight-minute' ? efforts.eightMinuteWatts : efforts.twentyMinuteWatts
	);
}
