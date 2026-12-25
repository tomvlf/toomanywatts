// SPDX-License-Identifier: Apache-2.0
import { exportClimbsCsv } from '../contexts/analysis/application/queries/export-climbs-csv';
import { AnalyzeTrackTerrain } from '../contexts/analysis/application/use-cases/terrain/AnalyzeTrackTerrain';
import {
	BuildHeatmapOverview,
	GetHeatmapOverview
} from '../contexts/analysis/application/use-cases/terrain/GetHeatmapOverview';
import { FindActivitiesOnRoad } from '../contexts/analysis/application/use-cases/terrain/FindActivitiesOnRoad';
import { MatchNamedClimbs } from '../contexts/analysis/application/use-cases/terrain/MatchNamedClimbs';
import { RefreshHeatmaps } from '../contexts/analysis/application/use-cases/terrain/RefreshHeatmaps';
import { ScheduleHeatmapRefresh } from '../contexts/analysis/application/use-cases/terrain/ScheduleHeatmapRefresh';
import { withAthleteClimbs } from '../contexts/analysis/infrastructure/gateways/athlete-named-catalog';
import { httpClimbAtlas } from '../contexts/analysis/infrastructure/gateways/climb-atlas.http';
import { httpNamedClimbCatalog } from '../contexts/analysis/infrastructure/gateways/named-climb-catalog.http';
import { buildHeatmapOverviewInWorker } from '../contexts/analysis/infrastructure/heatmap-in-worker';
import { namedClimbsInWorker } from '../contexts/analysis/infrastructure/named-climbs-in-worker';
import { roadSearchInWorker } from '../contexts/analysis/infrastructure/roads-in-worker';
import { terrainInWorker } from '../contexts/analysis/infrastructure/terrain-in-worker';
import { GetTrack } from '../contexts/outdoor/application/use-cases/GetTrack';
import {
	trackCensusReader,
	trackLinesReader
} from '../contexts/outdoor/infrastructure/repositories/tracks.idb';
import { recordStore } from '../contexts/persistence/infrastructure/database';
import { trackStartReader } from '../contexts/persistence/infrastructure/repositories/track-starts.idb';
import { type Result, ok } from '../shared-kernel/types';
import { bus, clock, tracks, backgroundFailure, reportFailure } from './shared';
import type { Bindings } from './container';

/** Climbs, segments and the heatmap: detected in workers from the saved tracks, read by pages. */
export function composeTerrain(bindings: Bindings) {
	const terrain = bindings.terrain;
	const readTrack = GetTrack(tracks);
	const analyzeTerrain = AnalyzeTrackTerrain({
		readTrack,
		climbs: terrain.climbs,
		segments: terrain.segments,
		compute: terrainInWorker({ segments: terrain.segments, climbs: terrain.climbs }),
		newId: () => crypto.randomUUID()
	});
	const namedCatalog = withAthleteClimbs(httpNamedClimbCatalog(), terrain.athleteClimbs);
	const matchNamed = MatchNamedClimbs({
		readTrack,
		catalog: namedCatalog,
		attempts: terrain.namedAttempts,
		compute: namedClimbsInWorker()
	});
	const readClimbs = bindings.analysisTerrainQueries.readClimbs(terrain.climbs);
	const getClimbs = bindings.analysisTerrainQueries.getClimbs({
		climbs: terrain.climbs,
		namedAttempts: terrain.namedAttempts,
		athleteClimbs: terrain.athleteClimbs,
		tracks
	});
	const getClimb = bindings.analysisTerrainQueries.getClimb({
		climbs: terrain.climbs,
		namedAttempts: terrain.namedAttempts,
		athleteClimbs: terrain.athleteClimbs,
		tracks
	});
	const getClimbRideProfile = bindings.analysisTerrainQueries.getClimbRideProfile({
		climbs: terrain.climbs,
		namedAttempts: terrain.namedAttempts,
		athleteClimbs: terrain.athleteClimbs,
		tracks
	});
	const getClimbAttempts = bindings.analysisTerrainQueries.getClimbAttempts({
		climbs: terrain.climbs,
		tracks,
		recordings: bindings.recordingRepository,
		samples: bindings.analysisJobs.samples
	});
	// The climbs page reads the climbs once; the tracks only when there is no climb at all.
	const getClimbOverview = bindings.analysisTerrainQueries.getClimbOverview({
		climbs: terrain.climbs,
		namedAttempts: terrain.namedAttempts,
		athleteClimbs: terrain.athleteClimbs,
		census: trackCensusReader(recordStore('outdoor.tracks'))
	});
	// The activity page's climbs; earlier rides are dated from the tracks' index alone.
	const getRideClimbs = bindings.analysisTerrainQueries.getRideClimbs({
		climbs: terrain.climbs,
		namedAttempts: terrain.namedAttempts,
		athleteClimbs: terrain.athleteClimbs,
		trackStarts: trackStartReader()
	});
	/** The climbs page: the catalog and the athlete's own hills as one list, and one climb of it. */
	const atlasDependencies = {
		atlas: httpClimbAtlas(),
		climbs: terrain.climbs,
		namedAttempts: terrain.namedAttempts,
		athleteClimbs: terrain.athleteClimbs,
		trackStarts: trackStartReader(),
		recordings: bindings.recordingRepository,
		tracks
	};
	const climbAtlas = {
		read: bindings.analysisTerrainQueries.getClimbAtlas(atlasDependencies),
		ground: bindings.analysisTerrainQueries.getClimbGround(atlasDependencies.atlas),
		times: bindings.analysisTerrainQueries.getClimbTimes(atlasDependencies),
		heights: bindings.analysisTerrainQueries.getClimbHeights(atlasDependencies)
	};
	const readSegments = bindings.analysisTerrainQueries.readSegments(terrain.segments);
	const readSegmentHistory = bindings.analysisTerrainQueries.readSegmentHistory(terrain.segments);
	// Pass dates come from the tracks' index keys; only an unindexed older track is read whole.
	const namedDependencies = {
		catalog: namedCatalog,
		attempts: terrain.namedAttempts,
		trackStarts: trackStartReader(),
		tracks
	};
	const getNamedClimbs = bindings.analysisTerrainQueries.getNamedClimbs(namedDependencies);
	const getNamedClimb = bindings.analysisTerrainQueries.getNamedClimb({
		...namedDependencies,
		recordings: bindings.recordingRepository
	});
	// The heatmap reads the saved tracks' stored lines through Outdoor's paged reader, builds
	// each sport's overview and street detail in the heatmap worker and keeps them on this
	// device; a changed track set invalidates through the hash.
	const readTrackLines = trackLinesReader(recordStore('outdoor.tracks')).lines;
	const refreshHeatmapCaches = RefreshHeatmaps({
		readTracks: readTrackLines,
		trackStarts: trackStartReader(),
		overviews: terrain.heatmapOverviews,
		computeOverview: buildHeatmapOverviewInWorker,
		clock
	});
	/** One refresh at a time, never during a ride or an import; a page visit waits for it. */
	const heatmapRefresh = ScheduleHeatmapRefresh({
		refresh: refreshHeatmapCaches,
		bus,
		report: backgroundFailure
	});
	/** The page's roads by month: the stored ones at once, never waiting for a refresh. */
	const getHeatmapOverview = GetHeatmapOverview({
		overviews: terrain.heatmapOverviews,
		settled: heatmapRefresh.settled,
		readTracks: readTrackLines,
		trackStarts: trackStartReader(),
		build: BuildHeatmapOverview({
			overviews: terrain.heatmapOverviews,
			compute: buildHeatmapOverviewInWorker,
			clock
		})
	});
	const activitiesOnRoad = FindActivitiesOnRoad({
		readTracks: readTrackLines,
		trackStarts: trackStartReader(),
		recordings: bindings.recordingRepository,
		search: roadSearchInWorker()
	});
	/** Drop everything derived from the tracks for the heatmap, the stores of old versions too. */
	const clearHeatmaps = async (): Promise<Result<void>> => {
		for (const cache of [terrain.oldHeatmaps, terrain.heatmapOverviews]) {
			const cleared = await cache.clear();
			if (!cleared.ok) return cleared;
		}
		return ok(undefined);
	};
	// New tracks: prepare the heatmap now, so its page only reads. It needs the stored
	// tracks only, not their terrain analysis, so it does not wait for the queue.
	bus.on('TrackSaved', heatmapRefresh.request);
	// The restore dropped the heatmaps of the replaced tracks. A refresh that was reading those
	// tracks can still store one afterwards, so wait for it and drop them again before starting.
	bus.on('TrainingDataRestored', () => {
		void heatmapRefresh
			.settled()
			.then(clearHeatmaps)
			.then((cleared) => {
				if (!cleared.ok) backgroundFailure(`Cannot refresh the heatmap: ${cleared.error}`);
				heatmapRefresh.request();
			})
			.catch(reportFailure('Cannot refresh the heatmap'));
	});
	const operations = {
		/** Climbs, recurring segments and their local history, read from stored results. */
		readClimbs,
		getClimbs,
		getClimb,
		/** One of the athlete's own climbs as an indoor course; catalog climbs have no altitude. */
		getClimbRideProfile,
		getClimbAttempts,
		getClimbOverview,
		climbAtlas,
		/** The climbs of one ride, each beside the last ascent on an earlier ride. */
		getRideClimbs,
		readSegments,
		readSegmentHistory,
		getNamedClimbs,
		getNamedClimb,
		exportClimbsCsv: exportClimbsCsv(terrain.climbs, terrain.namedAttempts),
		/** One sport's roads by month, small enough to open the heatmap page with. */
		getHeatmapOverview,
		/** One piece of the street detail that belongs to an overview, for a map zoomed in. */
		getHeatmapDetail: terrain.heatmapOverviews.detail,
		/** The activities that used a road tapped on the map; `close` when the map closes. */
		activitiesOnRoad,
		/** The sports that have such an overview, and so a map of their own; also `ALL_SPORTS`. */
		listHeatmapSports: () => terrain.heatmapOverviews.sports()
	};
	return { operations, readTrack, analyzeTerrain, matchNamed, heatmapRefresh, clearHeatmaps };
}
export type Terrain = ReturnType<typeof composeTerrain>;
