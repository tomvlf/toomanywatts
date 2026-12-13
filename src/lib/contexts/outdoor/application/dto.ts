// SPDX-License-Identifier: Apache-2.0
import type { ClockPort, ID, Result } from '$lib/shared-kernel/types';
import type { SportId } from '$lib/shared-kernel/sports';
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
export type { ImportSource, ImportSummary } from './use-cases/ImportStravaArchive';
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

/**
 * Storage behind the import flow: Analysis recordings with their optional Outdoor track.
 * The (startedAt, sport) identity detects duplicates; a save commits both records in one
 * storage transaction or neither.
 */
export interface ImportedActivityStore {
	/** Identity of every stored activity, for duplicate detection before any write. */
	identities(): Promise<Result<readonly { startedAt: number; sport: SportId }[]>>;
	/** Insert one imported recording and its optional track in a single transaction. */
	save(recording: Recording, track?: Track): Promise<Result<void>>;
}
