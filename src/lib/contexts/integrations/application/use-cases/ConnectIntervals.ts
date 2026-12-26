// SPDX-License-Identifier: Apache-2.0
/**
 * @file Connects the app to the athlete's account at Intervals.icu, and disconnects it.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { keyHint, parseApiKey, type IntervalsConnection } from '../../domain/model';
import type { Clock, ConnectionStore, IntervalsGateway, RideInProgress } from '../../domain/ports';
import '../../domain/events';

/** Strip the key: pages only ever see who is connected. */
export const withoutKey = ({
	athleteId,
	athleteName,
	connectedAt,
	keyHint
}: IntervalsConnection): IntervalsConnection => ({ athleteId, athleteName, connectedAt, keyHint });

/**
 * Check a key with Intervals.icu, then keep it in this browser. Nothing is stored unless
 * Intervals.icu accepted the key and named its athlete, so a typo never looks connected.
 */
export const ConnectIntervals =
	(deps: {
		/** Talks to Intervals.icu. */
		gateway: IntervalsGateway;
		/** Keeps the key on this device. */
		store: ConnectionStore;
		/** Announces that an account was connected. */
		bus: EventBus;
		/** The current time. */
		clock: Clock;
		/** Tells whether a ride is going on; nothing is sent then. */
		riding: RideInProgress;
	}) =>
	async (raw: string): Promise<Result<IntervalsConnection>> => {
		if (deps.riding()) return { ok: false, error: 'Intervals.icu waits until the ride ends.' };
		const key = parseApiKey(raw);
		if (!key.ok) return key;
		const athlete = await deps.gateway.athlete(key.value);
		if (!athlete.ok) return athlete;
		const connection = {
			athleteId: athlete.value.id,
			athleteName: athlete.value.name,
			connectedAt: deps.clock.now(),
			keyHint: keyHint(key.value),
			key: key.value
		};
		const saved = deps.store.write(connection);
		if (!saved.ok) return saved;
		deps.bus.emit('IntervalsConnected', { athleteId: connection.athleteId });
		return ok(withoutKey(connection));
	};

/** Forget the key and link in this browser; uploaded and imported activities stay. */
export const DisconnectIntervals =
	/** Needs the kept key and the message board. */
	(deps: { store: ConnectionStore; bus: EventBus }) => (): Result<void> => {
		const cleared = deps.store.clear();
		if (cleared.ok) deps.bus.emit('IntervalsDisconnected', {});
		return cleared;
	};
