// SPDX-License-Identifier: Apache-2.0
/**
 * @file Validates and saves a swim entered by hand, including its optional plan link and load.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import { err, ok, type ID, type Result } from '$lib/shared-kernel/types';
import type { Recording } from '../../domain/model';
import type { ThresholdHistoryRepository, TypedSwimWriter } from '../../domain/ports';
import { swimDistanceStress } from '../../domain/performance/load';
import { resolveThresholds } from '../../domain/thresholds';
import '../../domain/events';

/** The swimmer's entered date, distance, duration, effort, and optional plan link. */
export type TypedSwimInput = Readonly<{
	recordedAt: number;
	distanceM: number;
	durationSeconds: number;
	sessionRpe: number | null;
	planId?: ID;
	plannedSessionId?: ID;
}>;

/** Build the use case that validates a hand-entered swim and records it locally. */
export function AddTypedSwim(deps: {
	writer: TypedSwimWriter;
	thresholds: ThresholdHistoryRepository;
	newId: () => ID;
	bus: EventBus;
}) {
	return async (input: TypedSwimInput): Promise<Result<Recording>> => {
		if (
			!Number.isFinite(input.recordedAt) ||
			!Number.isFinite(new Date(input.recordedAt).getTime())
		)
			return err('Swim date and time must be valid.');
		if (!Number.isFinite(input.distanceM) || input.distanceM <= 0)
			return err('Swim distance must be greater than zero metres.');
		if (!Number.isFinite(input.durationSeconds) || input.durationSeconds <= 0)
			return err('Swim duration must be greater than zero seconds.');
		if (
			input.sessionRpe !== null &&
			(!Number.isInteger(input.sessionRpe) || input.sessionRpe < 0 || input.sessionRpe > 10)
		)
			return err('Session effort must be a whole number from 0 to 10.');
		if ((input.planId === undefined) !== (input.plannedSessionId === undefined))
			return err('A planned swim must include both planId and plannedSessionId.');
		if (input.planId !== undefined && !input.planId.trim())
			return err('Plan ID must not be empty.');
		if (input.plannedSessionId !== undefined && !input.plannedSessionId.trim())
			return err('Planned session ID must not be empty.');
		const id = deps.newId();
		if (!id.trim()) return err('Recording ID must not be empty.');
		let paceSeconds: number | null;
		try {
			paceSeconds =
				resolveThresholds(await deps.thresholds.list(), 'swim', input.recordedAt).thresholds
					.paceSeconds ?? null;
		} catch (error) {
			return err(`Cannot read the swim threshold history: ${String(error)}`);
		}
		const tss = paceSeconds
			? swimDistanceStress(input.distanceM, input.durationSeconds, 1000 / paceSeconds)
			: null;
		const recording: Recording = {
			id,
			typed: true,
			sport: 'swim',
			recordedAt: input.recordedAt,
			durationMinutes: input.durationSeconds / 60,
			sessionRpe: input.sessionRpe,
			tss,
			loadMethod: tss === null ? 'none' : 'sTSS',
			swim: {
				poolLength: null,
				lengths: [],
				distanceM: input.distanceM,
				durationSeconds: input.durationSeconds
			},
			summary: {
				distanceM: input.distanceM,
				movingSeconds: input.durationSeconds,
				elevationGainM: null,
				avgSpeedKmh: (input.distanceM / input.durationSeconds) * 3.6,
				avgHr: null,
				avgPower: null,
				workKj: null,
				source: 'typed'
			},
			...(input.planId !== undefined && input.plannedSessionId !== undefined
				? { planId: input.planId, plannedSessionId: input.plannedSessionId }
				: {})
		};
		const saved = await deps.writer.save(recording);
		if (!saved.ok) return saved;
		deps.bus.emit('TypedSwimRecorded', {
			id,
			at: input.recordedAt,
			...(recording.planId ? { planId: recording.planId } : {}),
			...(recording.plannedSessionId ? { plannedSessionId: recording.plannedSessionId } : {})
		});
		return ok(recording);
	};
}
