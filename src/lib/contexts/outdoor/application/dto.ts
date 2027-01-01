// SPDX-License-Identifier: Apache-2.0
/**
 * @file What pages may know about GPS tracks, routes and imports.
 */

import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { ActivityKind } from '$lib/shared-kernel/activity-kind';
import type { EventBus } from '$lib/shared-kernel/events';
import type {
	FixResult,
	GeoFix,
	Track,
	TrackPoint,
	TrackSegment,
	TrackStatus
} from '../domain/model';
import type { TrackBatch } from '../domain/tracking';
import type { SegmentRollup } from '../domain/services/rollup';
import type {
	LocationGateway,
	RouteImporter,
	RouteRepository,
	StravaImporter,
	TrackProcessor,
	TrackRepository
} from '../domain/ports';
import type { Recording } from '../../analysis/application/dto';
import { isTypedSwimReplacement } from '$lib/shared-kernel/typed-swim';

export type {
	GeoFix,
	ImportedActivity,
	ImportEntry,
	ImportedSample,
	Route,
	RouteDraft,
	RoutePoint,
	RouteRow,
	Track,
	TrackPoint,
	TrackRow,
	TrackSegment,
	TrackStatus
} from '../domain/model';
export type { GpxImport } from '../domain/ports';
export type { ImportSession, ImportSource, ImportSummary } from './use-cases/ImportStravaArchive';
export type { TrackBatch, TrackRequest } from '../domain/tracking';
export type { SegmentRollup } from '../domain/services/rollup';
export { hasHeights, type ProfilePoint, type RouteProfile } from '../domain/services/route-profile';
export {
	climbedAlong,
	climbedBetween,
	type RouteShape,
	type RouteSummary
} from '../domain/services/route-shape';

/** Live UI snapshot of one running session; nothing here is stored. */
export type LiveTrack = Readonly<{
	/** Raw fixes received, including ones still waiting in the buffer. */
	fixes: number;
	/** Fixes dropped because their batch failed permanently (invalid data or a dead worker). */
	dropped?: number;
	/** The worker's auto-pause decision for the newest processed point. */
	paused: boolean;
	/** Newest raw fix; null until the first delivery arrives. */
	position: GeoFix | null;
	/** Cumulative totals of the worker's current segment. */
	rollup: SegmentRollup;
}>;

/** The stored part of a running track; the session mutates only the status. */
export type TrackHead = { id: ID; sport: SportId; startedAt: number; status: TrackStatus };

/** Buffered fix intake owned by one tracking session. */
export interface TrackRecorder {
	/** Buffer one fix and process a batch once the cap is reached. */
	record(fix: GeoFix): Promise<Result<TrackBatch | null>>;
	/** Process the buffered fixes now; used before a segment closes. */
	flush(): Promise<Result<TrackBatch | null>>;
	/** End the open segment; the next processed point starts a new one. */
	closeSegment(): void;
	/** Closed and open segments, in order; the open one is the last entry. */
	segments(): readonly TrackSegment[];
	/** Latest processed points of the open segment. */
	points(): readonly TrackPoint[];
	/** UI snapshot without touching storage. */
	live(): LiveTrack;
}

/** State shared by the session commands pause, resume and save. */
export interface SessionCore {
	/** The recording so far, without its points. */
	head: TrackHead;
	/** Collects the positions. */
	recorder: TrackRecorder;
	/** The session's fix intake, reinstalled by every restart of the watch. */
	receive: (fix: FixResult) => void;
	/** Notify the UI after every processed batch. */
	publish: () => void;
	/** Whether the phone is asked for its most precise position, which uses more battery. */
	highAccuracy: boolean;
}

/** One running outdoor recording, from explicit start to pause, resume, save or discard. */
export interface TrackingSession {
	/** Stop the GPS watch, close the segment and persist the paused track. */
	pause(): Promise<Result<void>>;
	/** Stop the GPS watch and close the segment without persisting a paused track. */
	hold(): Promise<Result<void>>;
	/** Restart the watch and open a fresh segment. */
	resume(): Promise<Result<void>>;
	/** Close the open segment, persist the saved track and stop the watch. */
	save(): Promise<Result<Track>>;
	/** Release the watch without persisting anything new. */
	discard(): void;
	/** UI snapshot; a live session, never a substitute for the stored track. */
	live(): LiveTrack;
	/** The track as it would be stored right now. */
	snapshot(): Track;
}

/** Wiring surface for the composition root; pages consume these, not the gateways. */
export type OutdoorDeps = {
	/** Asks the phone where it is. */
	gateway: LocationGateway;
	/** Smooths and measures the positions. */
	processor: TrackProcessor;
	/** Stores GPS tracks. */
	tracks: TrackRepository;
	/** Stores planned routes. */
	routes: RouteRepository;
	/** Reads route files. */
	importer: RouteImporter;
	/** Reads activity files. */
	strava: StravaImporter;
	/** Commits imported recordings and tracks atomically; persistence implements it. */
	store: ImportedActivityStore;
	/** Announces what happened. */
	bus: EventBus;
	/** Session start stamps; injected so tests stay deterministic. */
	clock: ClockPort;
	/** Recording and track identities for one imported activity. */
	newId: () => ID;
};

/** One imported activity as stored: its Analysis recording and optional Outdoor track. */
export type ImportedBundle = Readonly<{ recording: Recording; track?: Track }>;

/** A start and sport, which together name one activity. */
export type ActivityStart = Readonly<{ startedAt: number; sport: SportId }>;

/**
 * Storage behind the import flow: Analysis recordings with their optional Outdoor track.
 * The (startedAt, sport) identity detects duplicates; a save commits every given record in
 * one storage transaction or none.
 */
export interface ImportedActivityStore {
	/** Identity of every stored activity, for duplicate detection before any write. */
	identities(): Promise<Result<readonly ActivityStart[]>>;
	/** Activities the athlete deleted, which a background import leaves alone. */
	deleted(): Promise<Result<readonly ActivityStart[]>>;
	/**
	 * Insert a batch of imported recordings with their tracks in a single transaction:
	 * all of them or, on any failure, none. One bundle is a batch of one. When activities were
	 * stored since `identities()` by somebody else, it looks again and leaves out what is here by
	 * now; the answer names those recordings. A stored activity no longer counts as deleted.
	 */
	saveAll(bundles: readonly ImportedBundle[]): Promise<Result<readonly ID[]>>;
	/**
	 * Give stored activities the title and kind an import found for the same (startedAt,
	 * sport) identity, where they have none; stored values are kept. Resolves to how many
	 * activities changed.
	 */
	completeEarlier(details: readonly EarlierDetails[]): Promise<Result<number>>;
}

/** The title and kind an import found for an activity already stored. */
export type EarlierDetails = Readonly<{
	/** When the activity began, in Unix milliseconds. */
	startedAt: number;
	sport: SportId;
	/** The athlete's title. */
	name?: string;
	/** What kind of ride or run it was. */
	kind?: ActivityKind;
}>;

/** In-memory ImportedActivityStore for tests and offline flows; batches stay all-or-none. */
export function memoryImportedActivityStore(
	/** The activities that are already there. */
	existing: readonly ActivityStart[] = [],
	/** The activities the athlete deleted. */
	gone: readonly ActivityStart[] = []
): ImportedActivityStore & {
	/** Everything stored so far, for a test to check. */
	readonly saved: readonly ImportedBundle[];
	/** Details given to the `existing` activities, which have no stored row to change. */
	readonly completed: readonly EarlierDetails[];
} {
	const saved: ImportedBundle[] = [];
	const completed: EarlierDetails[] = [];
	const ids = new Set<string>();
	/** Start time and sport together; two activities with the same key are the same one. */
	const key = (startedAt: number, sport: SportId) => `${startedAt}:${sportId(sport)}`;
	return {
		saved,
		completed,
		/** Fills in details that were missing when an activity was imported earlier. */
		async completeEarlier(details) {
			const found = new Map(details.map((entry) => [key(entry.startedAt, entry.sport), entry]));
			let count = 0;
			saved.forEach((bundle, index) => {
				const { recording } = bundle;
				if (typeof recording.recordedAt !== 'number') return;
				const entry = found.get(key(recording.recordedAt, recording.sport ?? 'ride'));
				const name = recording.name ?? entry?.name;
				const kind = recording.kind ?? entry?.kind;
				if (name === recording.name && kind === recording.kind) return;
				saved[index] = {
					...bundle,
					recording: { ...recording, ...(name && { name }), ...(kind && { kind }) }
				};
				count++;
			});
			for (const row of existing) {
				const entry = found.get(key(row.startedAt, row.sport));
				/** True when this activity was already filled in. */
				const done = (other: EarlierDetails) =>
					key(other.startedAt, other.sport) === key(row.startedAt, row.sport);
				if (!entry || completed.some(done)) continue;
				completed.push(entry);
				count++;
			}
			return ok(count);
		},
		/** The start and sport of every stored activity, to spot duplicates. */
		async identities() {
			// An undated recording has no import identity; none is invented for it.
			const stored = saved.flatMap(({ recording }) =>
				!recording.typed && typeof recording.recordedAt === 'number'
					? [{ startedAt: recording.recordedAt, sport: recording.sport ?? 'ride' }]
					: []
			);
			return ok([...existing, ...stored]);
		},
		deleted: async () => ok(gone),
		/** Stores a group of activities: all of them or none. */
		async saveAll(bundles) {
			const replacements = bundles.map((bundle) =>
				saved.filter(({ recording }) => isTypedSwimReplacement(recording, bundle.recording))
			);
			const removed = new Set(replacements.flat().map(({ recording }) => recording.id));
			const fresh = bundles.flatMap(({ recording, track }) =>
				track ? [recording.id, track.id] : [recording.id]
			);
			if (
				new Set(fresh).size !== fresh.length ||
				fresh.some((id) => ids.has(id) && !removed.has(id))
			)
				return err('Importing activities failed. An ID is already stored.');
			for (let index = saved.length - 1; index >= 0; index--)
				if (removed.has(saved[index].recording.id)) saved.splice(index, 1);
			for (const id of removed) ids.delete(id);
			bundles.forEach((bundle, index) => {
				const linked = replacements[index].find(({ recording }) => recording.plannedSessionId);
				const recording: Recording = replacements[index].length
					? {
							...bundle.recording,
							...(bundle.recording.planId == null && linked?.recording.planId
								? { planId: linked.recording.planId }
								: {}),
							...(bundle.recording.plannedSessionId == null && linked?.recording.plannedSessionId
								? { plannedSessionId: linked.recording.plannedSessionId }
								: {}),
							...(bundle.recording.sessionRpe == null && linked?.recording.sessionRpe != null
								? { sessionRpe: linked.recording.sessionRpe }
								: {})
						}
					: bundle.recording;
				saved.push({ ...bundle, recording });
			});
			for (const id of fresh) ids.add(id);
			return ok([]);
		}
	};
}
