// SPDX-License-Identifier: Apache-2.0
/**
 * @file Starts a GPS recording, only after the athlete asked for it.
 */

import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { ClockPort } from '$lib/shared-kernel/types';
import type { EventBus } from '$lib/shared-kernel/events';
import { getSport, sportId, type SportId, type SportRegistry } from '$lib/shared-kernel/sports';
import type { LocationGateway, TrackProcessor, TrackRepository } from '../../domain/ports';
import type { GeoFix, Track, TrackPoint } from '../../domain/model';
import type { LiveTrack, SessionCore, TrackingSession } from '../dto';
import { RecordTrackPoint } from './RecordTrackPoint';
import { PauseTracking } from './PauseTracking';
import { ResumeTracking } from './ResumeTracking';
import { SaveTrack } from './SaveTrack';
import '../../domain/events';

/** Start options: one track per explicit user action; GPS permission is requested here. */
export type StartInput = {
	/** The unique name the track gets. */
	id: string;
	/** The sport. */
	sport: SportId;
	/** The known sports. */
	registry?: SportRegistry;
	/** High accuracy costs battery; pass it only while navigating or recording a ride. */
	highAccuracy?: boolean;
	/** Live UI notification after every processed batch. */
	onChange?: (live: LiveTrack) => void;
	/** Smaller batches trade worker messages for fresher points; the cockpit passes 1. */
	batchSize?: number;
	/** Last chance to enrich each raw fix before it is recorded, e.g. sensor speed. */
	transform?: (fix: GeoFix) => GeoFix;
	/** Delivery of each processed batch's points, e.g. a cockpit's sample buffer. */
	onBatch?: (points: readonly TrackPoint[]) => void;
	/** Delivery of fix failures to the UI; the session itself keeps recording. */
	onError?: (message: string) => void;
	/**
	 * A permission refusal (the gateway's `refused` reason, from the browser's error code)
	 * before the first fix ends the session: the watch is released and the browser's
	 * message arrives here instead of onError (onError when this is omitted).
	 * A refusal after fixes were recorded goes to onError so the track so far can be saved.
	 */
	onRefused?: (message: string) => void;
};

/**
 * Start one outdoor tracking session: validate the sport, open the ~1 Hz watch and feed
 * buffered fixes to the processor. Nothing is persisted until a segment closes, so a
 * discarded session leaves no partial record behind.
 */
export const StartOutdoorTracking =
	(deps: {
		/** Asks the phone where it is. */
		gateway: LocationGateway;
		/** Smooths and measures the positions. */
		processor: TrackProcessor;
		/** Stores the track. */
		tracks: TrackRepository;
		/** The current time. */
		clock: ClockPort;
		/** Announces what happened. */
		bus: EventBus;
	}) =>
	async (input: StartInput): Promise<Result<TrackingSession>> => {
		const sport = getSport(sportId(input.sport), input.registry);
		if (!sport.ok) return sport;
		if (!sport.value.outdoorSensors.includes('gps')) return err('This sport does not support GPS.');
		const baseRecorder = RecordTrackPoint({
			processor: deps.processor,
			sport: sport.value.id,
			...(input.registry && { registry: input.registry }),
			...(input.batchSize && { batchSize: input.batchSize })
		});
		// A flush from pause or save must deliver its points too, or the last buffered
		// fixes of the session would never reach a cockpit's sample buffer.
		const recorder: typeof baseRecorder = {
			...baseRecorder,
			/** Hands over the gathered points and passes them on to be saved. */
			async flush() {
				const batch = await baseRecorder.flush();
				if (batch.ok && batch.value) input.onBatch?.(batch.value.points);
				return batch;
			}
		};
		/** Tells the screen the newest state. */
		const publish = () => input.onChange?.(recorder.live());
		/** Whether any fix arrived; after one, a refusal no longer ends the session. */
		let located = false;
		/** A refusal delivered while the watch is still starting fails the start itself. */
		let starting = true;
		let refusal: string | undefined;
		const core: SessionCore = {
			head: {
				id: input.id,
				sport: sport.value.id,
				startedAt: deps.clock.now(),
				status: 'recording'
			},
			recorder,
			receive: (fix) => {
				if (!fix.ok) {
					if (located || fix.reason !== 'refused') input.onError?.(fix.error);
					else if (starting) refusal = fix.error;
					else {
						// Waiting cannot resolve a refusal: release the watch, nothing was stored.
						deps.gateway.stop();
						(input.onRefused ?? input.onError)?.(fix.error);
					}
					return;
				}
				located = true;
				void recorder.record(input.transform?.(fix.value) ?? fix.value).then((batch) => {
					if (!batch.ok) input.onError?.(batch.error);
					else if (batch.value) input.onBatch?.(batch.value.points);
					publish();
				});
			},
			publish,
			highAccuracy: input.highAccuracy === true
		};
		// Permission is requested by this explicit start; a denial keeps the session unstarted.
		const started = deps.gateway.start(core.receive, { highAccuracy: core.highAccuracy });
		starting = false;
		if (!started.ok) return started;
		if (refusal !== undefined) {
			deps.gateway.stop();
			return err(refusal);
		}
		deps.bus.emit('TrackStarted', { id: core.head.id });
		publish();
		const commands = {
			gateway: deps.gateway,
			tracks: deps.tracks,
			bus: deps.bus
		};
		return ok({
			pause: () => PauseTracking(commands)(core),
			/** A hold stops the watch without storing a paused track first. */
			hold: () => PauseTracking(commands)(core, false),
			resume: () => ResumeTracking(commands)(core),
			save: () => SaveTrack(commands)(core),
			discard: () => deps.gateway.stop(),
			live: () => recorder.live(),
			snapshot: (): Track => ({ ...core.head, segments: recorder.segments() })
		});
	};
