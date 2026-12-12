// SPDX-License-Identifier: Apache-2.0
import { ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { LocationGateway, TrackRepository } from '../../domain/ports';
import type { SessionCore } from '../dto';
import '../../domain/events';

/**
 * Close the open segment, persist the paused track and stop the GPS watch. The stored
 * track keeps every measured point; pausing never rewrites history.
 */
export const PauseTracking =
	(deps: { gateway: LocationGateway; tracks: TrackRepository; bus: EventBus }) =>
	async (core: SessionCore): Promise<Result<void>> => {
		const flushed = await core.recorder.flush();
		if (!flushed.ok) return flushed;
		core.recorder.closeSegment();
		core.head.status = 'paused';
		const saved = await deps.tracks.save({ ...core.head, segments: core.recorder.segments() });
		if (!saved.ok) return saved;
		deps.gateway.stop();
		deps.bus.emit('TrackSegmentBuffered', { id: core.head.id });
		deps.bus.emit('TrackPaused', { id: core.head.id });
		core.publish();
		return ok(undefined);
	};
