// SPDX-License-Identifier: Apache-2.0
/**
 * @file Looks for signs in the heart rate that the athlete is tired or getting fitter.
 */

import { err, ok, type ClockPort, type Result } from '$lib/shared-kernel/types';
import {
	getSport,
	sportId,
	SPORTS,
	type SportId,
	type SportRegistry
} from '$lib/shared-kernel/sports';
import { trainedMinutes } from '../../domain/activity-summary';
import type { RecordingRepository } from '../../domain/ports';
import {
	aerobicSignals,
	type AerobicHistory,
	type AerobicSignals
} from '../../domain/aerobic-signals';
import { fullBetween } from './full-recordings';
import { HR_ESTIMATE_SPAN_DAYS } from '../../domain/hr-estimate';

export type { AerobicSignals, HrOffset } from '../../domain/aerobic-signals';

/**
 * Heart rate at effort against your usual and the newest long session's decoupling, for one
 * heart rate sport, from stored summaries only: power stretches for watts sports, hill-adjusted
 * speed stretches for pace sports. Informational: no planning or guardrail rule reads it.
 */
export const readAerobicSignals =
	(recordings: RecordingRepository, clock: ClockPort, registry: SportRegistry = SPORTS) =>
	async (sport: SportId): Promise<Result<AerobicSignals>> => {
		const descriptor = getSport(sportId(sport), registry);
		if (!descriptor.ok) return descriptor;
		if (!descriptor.value.outdoorSensors.includes('hr'))
			return err(`${descriptor.value.label} does not use heart rate.`);
		const now = clock.now();
		if (!Number.isFinite(now)) return err('The clock returned an invalid time.');
		const { id, unit } = descriptor.value;
		try {
			const items: AerobicHistory[] = (
				await fullBetween(recordings, id, now - HR_ESTIMATE_SPAN_DAYS * 86_400_000, now)
			).flatMap((row) =>
				!row.simulated && sportId(row.sport ?? 'ride') === id && typeof row.recordedAt === 'number'
					? [
							{
								recordingId: row.id,
								at: row.recordedAt,
								durationMinutes: trainedMinutes(row),
								stretches:
									unit === 'watts'
										? (row.performance?.hrPower ?? []).map((p) => ({ value: p.watts, hr: p.hr }))
										: (row.performance?.hrSpeed ?? []).map((p) => ({ value: p.mps, hr: p.hr })),
								decoupling: row.performance?.decoupling ?? null
							}
						]
					: []
			);
			return ok(aerobicSignals(items, now));
		} catch (error) {
			return err(`Cannot read your activities: ${String(error)}`);
		}
	};
