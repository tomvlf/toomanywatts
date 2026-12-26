// SPDX-License-Identifier: Apache-2.0
/**
 * @file Estimates what the athlete can do now.
 */

import { ok } from '$lib/shared-kernel/types';
import type { AppliedRule } from '../../domain/model';
import {
	assessWeeklyVolume,
	buildRampProtocol,
	estimateFtp,
	type PowerEffort,
	type RampProtocolInput,
	type WeeklyVolumeInput
} from '../../domain/services/capacity';

/**
 * What to estimate: an FTP from an effort, a ramp preview, and the weekly volume check.
 * Each part is optional; a missing part gives no estimate.
 */
export type EstimateCapacityInput = Readonly<{
	/** A hard effort to estimate from; null without one. */
	effort: PowerEffort | null;
	/** A step test to work out; null without one. */
	ramp: RampProtocolInput | null;
	/** The hours per week to compare. */
	volume: WeeklyVolumeInput;
}>;

/**
 * Combine three read-only assessments, returning the first validation error.
 * A missing effort or ramp reference still permits a volume comparison. The
 * preview uses the caller's FTP, never the estimate computed alongside it.
 */
export function EstimateCapacity(input: EstimateCapacityInput) {
	const ftp = estimateFtp(input.effort);
	if (!ftp.ok) return ftp;
	const ramp = buildRampProtocol(input.ramp);
	if (!ramp.ok) return ramp;
	const volume = assessWeeklyVolume(input.volume);
	if (!volume.ok) return volume;

	const appliedRules: AppliedRule[] = [...volume.value.appliedRules];
	appliedRules.push(
		ftp.value
			? {
					id: 'ftp-estimate',
					explanation: `Estimated FTP is ${ftp.value.watts} W (${ftp.value.factor * 100}% of the best continuous ${ftp.value.seconds}-second mean). This is a heuristic, not a measured threshold.`
				}
			: {
					id: 'ftp-unavailable',
					explanation: 'No usable continuous power effort is available; FTP was not estimated.'
				}
	);
	// An omitted preview is intentional; only a requested but unavailable one needs a reason.
	if (input.ramp && ramp.value === null)
		appliedRules.push({
			id: 'ramp-reference-unavailable',
			explanation: 'A known reference FTP is required to calculate ramp targets.'
		});
	return ok({
		ftp: ftp.value,
		ramp: ramp.value,
		volume: {
			calendarGapMinutes: volume.value.calendarGapMinutes,
			recentVolumeGapMinutes: volume.value.recentVolumeGapMinutes
		},
		appliedRules
	});
}
