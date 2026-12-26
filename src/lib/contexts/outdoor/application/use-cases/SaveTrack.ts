// SPDX-License-Identifier: Apache-2.0
/**
 * @file Finishes a GPS recording and stores it.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { LocationGateway, TrackRepository } from '../../domain/ports';
import type { Track } from '../../domain/model';
import type { SessionCore } from '../dto';
import '../../domain/events';

/**
 * Close the open segment, persist the finished track in one batched write and stop the
 * watch. A track without a single fix is refused: saving is never simulated success.
 * The cockpit's own save stays atomic with its recording through the persistence rules.
 */
export const SaveTrack =
	/** Needs the phone's position, the stored tracks and the message board. */
	(deps: { gateway: LocationGateway; tracks: TrackRepository; bus: EventBus }) =>
		async (core: SessionCore): Promise<Result<Track>> => {
			const flushed = await core.recorder.flush();
			if (!flushed.ok) return flushed;
			if (!core.recorder.live().fixes)
				return err('No GPS fixes recorded. Check location permission.');
			core.recorder.closeSegment();
			core.head.status = 'saved';
			const track: Track = { ...core.head, segments: core.recorder.segments() };
			const saved = await deps.tracks.save(track);
			if (!saved.ok) return saved;
			deps.gateway.stop();
			deps.bus.emit('TrackSegmentBuffered', { id: track.id });
			deps.bus.emit('TrackSaved', { id: track.id });
			core.publish();
			return ok(track);
		};
