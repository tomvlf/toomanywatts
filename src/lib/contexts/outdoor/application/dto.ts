// SPDX-License-Identifier: Apache-2.0
import { err, ok, type ClockPort, type ID, type Result } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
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

/** Live UI snapshot of one running session; nothing here is stored. */
export type LiveTrack = Readonly<{
	/** Raw fixes received, including ones still waiting in the buffer. */
	fixes: number;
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
	head: TrackHead;
	recorder: TrackRecorder;
	/** The session's fix intake, reinstalled by every restart of the watch. */
	receive: (fix: FixResult) => void;
	/** Notify the UI after every processed batch. */
	publish: () => void;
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
	gateway: LocationGateway;
	processor: TrackProcessor;
	tracks: TrackRepository;
	routes: RouteRepository;
	importer: RouteImporter;
	strava: StravaImporter;
	/** Commits imported recordings and tracks atomically; persistence implements it. */
	store: ImportedActivityStore;
	bus: EventBus;
	/** Session start stamps; injected so tests stay deterministic. */
	clock: ClockPort;
	/** Recording and track identities for one imported activity. */
	newId: () => ID;
};

/** One imported activity as stored: its Analysis recording and optional Outdoor track. */
export type ImportedBundle = Readonly<{ recording: Recording; track?: Track }>;

/**
 * Storage behind the import flow: Analysis recordings with their optional Outdoor track.
 * The (startedAt, sport) identity detects duplicates; a save commits every given record in
 * one storage transaction or none.
 */
export interface ImportedActivityStore {
	/** Identity of every stored activity, for duplicate detection before any write. */
	identities(): Promise<Result<readonly { startedAt: number; sport: SportId }[]>>;
	/**
	 * Insert a batch of imported recordings with their tracks in a single transaction:
	 * all of them or, on any failure, none. One bundle is a batch of one.
	 */
	saveAll(bundles: readonly ImportedBundle[]): Promise<Result<void>>;
	/**
	 * Give stored activities without a title the title an import found for the same
	 * (startedAt, sport) identity; titled ones are kept. Resolves to how many were named.
	 */
	nameUntitled(titles: readonly UntitledActivity[]): Promise<Result<number>>;
}

/** The title an import found for an activity already stored. */
export type UntitledActivity = Readonly<{ startedAt: number; sport: SportId; name: string }>;

/** In-memory ImportedActivityStore for tests and offline flows; batches stay all-or-none. */
export function memoryImportedActivityStore(
	existing: readonly { startedAt: number; sport: SportId }[] = []
): ImportedActivityStore & {
	readonly saved: readonly ImportedBundle[];
	/** Titles given to the `existing` activities, which have no stored row to change. */
	readonly named: readonly UntitledActivity[];
} {
	const saved: ImportedBundle[] = [];
	const named: UntitledActivity[] = [];
	const ids = new Set<string>();
	const key = (startedAt: number, sport: SportId) => `${startedAt}:${sportId(sport)}`;
	return {
		saved,
		named,
		async nameUntitled(titles) {
			const found = new Map(titles.map((title) => [key(title.startedAt, title.sport), title]));
			let count = 0;
			saved.forEach((bundle, index) => {
				const { recording } = bundle;
				if (recording.name || typeof recording.recordedAt !== 'number') return;
				const title = found.get(key(recording.recordedAt, recording.sport ?? 'ride'));
				if (!title) return;
				saved[index] = { ...bundle, recording: { ...recording, name: title.name } };
				count++;
			});
			for (const row of existing) {
				const title = found.get(key(row.startedAt, row.sport));
				if (
					!title ||
					named.some((done) => key(done.startedAt, done.sport) === key(row.startedAt, row.sport))
				)
					continue;
				named.push(title);
				count++;
			}
			return ok(count);
		},
		async identities() {
			// An undated recording has no import identity; none is invented for it.
			const stored = saved.flatMap(({ recording: { recordedAt, sport } }) =>
				typeof recordedAt === 'number' ? [{ startedAt: recordedAt, sport: sport ?? 'ride' }] : []
			);
			return ok([...existing, ...stored]);
		},
		async saveAll(bundles) {
			const fresh = bundles.flatMap(({ recording, track }) =>
				track ? [recording.id, track.id] : [recording.id]
			);
			if (new Set(fresh).size !== fresh.length || fresh.some((id) => ids.has(id)))
				return err('Importing activities failed. An ID is already stored.');
			for (const id of fresh) ids.add(id);
			saved.push(...bundles);
			return ok(undefined);
		}
	};
}
