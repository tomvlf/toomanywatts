// SPDX-License-Identifier: Apache-2.0
/**
 * @file Continues a paused GPS recording.
 */

import { ok, type Result } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import type { LocationGateway } from '../../domain/ports';
import type { SessionCore } from '../dto';
import '../../domain/events';

/**
 * Restart the GPS watch after a pause and keep recording into a fresh segment. A failed
 * restart leaves the session paused instead of pretending to record.
 */
export const ResumeTracking =
	/** Needs the phone's position and the message board. */
	(deps: { gateway: LocationGateway; bus: EventBus }) =>
		async (core: SessionCore): Promise<Result<void>> => {
			const started = deps.gateway.start(core.receive, { highAccuracy: core.highAccuracy });
			if (!started.ok) return started;
			core.head.status = 'recording';
			deps.bus.emit('TrackResumed', { id: core.head.id });
			core.publish();
			return ok(undefined);
		};
