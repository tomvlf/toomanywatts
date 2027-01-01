// SPDX-License-Identifier: Apache-2.0
/**
 * @file Validates and saves a swim entered by hand, including its optional plan link and load.
 */

import type { EventBus } from '$lib/shared-kernel/events';
import { SPORTS } from '$lib/shared-kernel/sports';
import {
	isTypedSwimReplacement,
	sameLocalDay,
	TYPED_SWIM_PREFIX
} from '$lib/shared-kernel/typed-swim';
import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import type { Recording } from '../../domain/model';
import type {
	RecordingRepository,
	ThresholdHistoryRepository,
	TypedSwimWriter
} from '../../domain/ports';
import { resolveThresholds } from '../../domain/thresholds';
import { typedLoad } from './performance/AnalyzeRecording';
import '../../domain/events';

/** The swimmer's entered date, distance, duration, effort, and optional plan link. */
export type TypedSwimInput = Readonly<{
	/** When it was, in Unix milliseconds. */
	recordedAt: number;
	/** How far, in metres. */
	distanceM: number;
	/** How long, in seconds. */
	durationSeconds: number;
	/** How hard it felt, from 0 to 10; null when not told. */
	sessionRpe: number | null;
	/** The plan it belongs to, together with the planned session. */
	planId?: ID;
	/** The planned session it belongs to. */
	plannedSessionId?: ID;
}>;

/**
 * Build the use case that validates a hand-entered swim and records it locally. A swim that
 * already arrived from a watch is refused, so one swim never counts twice.
 */
export function AddTypedSwim(deps: {
	/** Saves the swim. */
	writer: TypedSwimWriter;
	/** The activities that are already here. */
	recordings: Pick<RecordingRepository, 'summaries'>;
	/** Where the thresholds are kept. */
	thresholds: ThresholdHistoryRepository;
	/** Makes a unique name. */
	newId: () => ID;
	/** The current time. */
	clock: ClockPort;
	/** Tells the rest of the app. */
	bus: EventBus;
}) {
	return async (input: TypedSwimInput): Promise<Result<Recording>> => {
		if (
			!Number.isFinite(input.recordedAt) ||
			!Number.isFinite(new Date(input.recordedAt).getTime())
		)
			return err('Swim date and time must be valid.');
		const now = deps.clock.now();
		if (input.recordedAt > now && !sameLocalDay(input.recordedAt, now))
			return err('A swim cannot be in the future.');
		if (!Number.isFinite(input.distanceM) || input.distanceM <= 0)
			return err('Swim distance must be greater than zero metres.');
		if (!Number.isFinite(input.durationSeconds) || input.durationSeconds <= 0)
			return err('Swim duration must be greater than zero seconds.');
		if (input.distanceM / input.durationSeconds > SPORTS.swim!.topSpeed!)
			return err('Nobody swims that fast. Check the distance and the time.');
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
		const swim: Recording = {
			id: `${TYPED_SWIM_PREFIX}${deps.newId()}`,
			typed: true,
			sport: 'swim',
			recordedAt: input.recordedAt,
			durationMinutes: input.durationSeconds / 60,
			sessionRpe: input.sessionRpe,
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
		let recording: Recording;
		try {
			const here = await deps.recordings.summaries();
			if (here.some((row) => isTypedSwimReplacement(swim, row)))
				return err('This swim already came in from your watch.');
			const { thresholds } = resolveThresholds(
				await deps.thresholds.list(),
				'swim',
				input.recordedAt
			);
			recording = { ...swim, ...typedLoad(swim, thresholds) };
		} catch (error) {
			return err(`Cannot read your activities: ${String(error)}`);
		}
		const saved = await deps.writer.save(recording);
		if (!saved.ok) return saved;
		deps.bus.emit('TypedSwimRecorded', {
			id: recording.id,
			at: input.recordedAt,
			...(recording.planId ? { planId: recording.planId } : {}),
			...(recording.plannedSessionId ? { plannedSessionId: recording.plannedSessionId } : {})
		});
		return ok(recording);
	};
}
