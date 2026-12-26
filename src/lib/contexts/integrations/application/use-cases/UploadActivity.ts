// SPDX-License-Identifier: Apache-2.0
/**
 * @file Sends one activity to Intervals.icu.
 */

import { err, ok, type ID } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { externalId, type UploadRecord } from '../../domain/model';
import { toFitActivity, uploadName } from '../../domain/upload';
import type {
	Clock,
	ConnectionStore,
	FitEncoder,
	IntervalsGateway,
	ItemResult,
	RideInProgress,
	UploadLedger,
	UploadSourceReader
} from '../../domain/ports';
import '../../domain/events';

/** What the page reports after an upload: new on Intervals.icu, or a file it already had. */
export type UploadOutcome = UploadRecord & Readonly<{ created: boolean }>;

/**
 * Upload one stored activity the athlete chose, as a FIT file with its stable external ID.
 * Intervals.icu recognises a file it already has, so a second upload of the same activity
 * does not duplicate it. The upload is recorded only after Intervals.icu confirmed it.
 */
export const UploadActivity =
	(deps: {
		/** Keeps the key. */
		store: ConnectionStore;
		/** Reads the activity from this device. */
		sources: UploadSourceReader;
		/** Turns it into a FIT file. */
		encoder: FitEncoder;
		/** Talks to Intervals.icu. */
		gateway: IntervalsGateway;
		/** Remembers what was sent. */
		ledger: UploadLedger;
		/** Announces that it was sent. */
		bus: EventBus;
		/** The current time. */
		clock: Clock;
		/** Tells whether a ride is going on; nothing is sent then. */
		riding: RideInProgress;
	}) =>
	async (activityId: ID): Promise<ItemResult<UploadOutcome>> => {
		if (deps.riding()) return err('Uploads wait until the ride ends.');
		const connection = deps.store.read();
		if (!connection.ok) return connection;
		if (!connection.value) return err('Connect Intervals.icu in Settings first.');
		const source = await deps.sources.get(activityId);
		if (!source.ok) return source;
		if (!source.value)
			return {
				ok: false,
				error: 'This activity is no longer stored on this device.',
				scope: 'activity'
			};
		const activity = toFitActivity(source.value, deps.encoder.sports);
		if (!activity.ok) return { ...activity, scope: 'activity' };
		const bytes = await deps.encoder.encode(activity.value);
		if (!bytes.ok) return { ...bytes, scope: 'activity' };
		const receipt = await deps.gateway.upload(connection.value, {
			filename: `${activityId}.fit`,
			bytes: bytes.value,
			name: uploadName(source.value.sport),
			externalId: externalId(activityId)
		});
		if (!receipt.ok) return receipt;
		const record: UploadRecord = {
			activityId,
			athleteId: connection.value.athleteId,
			remoteId: receipt.value.remoteId,
			uploadedAt: deps.clock.now()
		};
		const kept = deps.ledger.record(record);
		if (!kept.ok)
			return err(
				`Intervals.icu has the activity, but this device could not note it: ${kept.error}`
			);
		deps.bus.emit('IntervalsActivityUploaded', { activityId, remoteId: record.remoteId });
		return ok({ ...record, created: receipt.value.created });
	};
