// SPDX-License-Identifier: Apache-2.0
/**
 * @file Pauses a GPS recording.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { LocationGateway, TrackRepository } from '../../domain/ports';
import type { SessionCore } from '../dto';
import '../../domain/events';

/**
 * Close the open segment and stop the GPS watch. By default the paused track is
 * persisted for crash recovery; a hold (persist = false) only stops the watch, for
 * riders whose cockpit saves the track atomically with its recording. The stored
 * track keeps every measured point; pausing never rewrites history.
 */
export const PauseTracking =
	/** Needs the phone's position, the stored tracks and the message board. */
	(deps: { gateway: LocationGateway; tracks: TrackRepository; bus: EventBus }) =>
		async (core: SessionCore, persist = true): Promise<Result<void>> => {
			const flushed = await core.recorder.flush();
			if (!flushed.ok) return flushed;
			core.recorder.closeSegment();
			core.head.status = 'paused';
			if (persist) {
				const saved = await deps.tracks.save({ ...core.head, segments: core.recorder.segments() });
				if (!saved.ok) return saved;
				deps.bus.emit('TrackSegmentBuffered', { id: core.head.id });
			}
			deps.gateway.stop();
			deps.bus.emit('TrackPaused', { id: core.head.id });
			core.publish();
			return ok(undefined);
		};
