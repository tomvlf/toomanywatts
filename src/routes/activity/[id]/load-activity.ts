// SPDX-License-Identifier: Apache-2.0
import { application, outdoor } from '$lib/composition';
import type { EarlierWorkoutRides, RideWorkout } from '$lib/activity';
import type { ActivityDetailDto } from '$lib/contexts/analysis/application/queries/activity-detail';
import type {
	ActivityStreams,
	BestSpan,
	Land,
	LapStats,
	MeasuredSummary,
	RangeSummary,
	TimeSpan,
	Timeline
} from '$lib/contexts/analysis/application/queries/activity-streams';
import {
	distanceSpans,
	landPoints,
	placeClimbs,
	planeFrame,
	routePlane,
	type PlaneFrame,
	type PlacedClimb,
	type RoutePlane
} from '$lib/contexts/analysis/application/queries/route-spans';
import {
	trackOnTimeline,
	type TrackOnTimeline
} from '$lib/contexts/analysis/application/queries/track-timeline';
import { zonesFor } from '$lib/contexts/analysis/application/queries/zones';
import {
	EFFORT_SECONDS,
	heartZoneBars,
	powerZoneBars,
	type ZoneBar
} from '$lib/contexts/analysis/ui/activity/sheet-numbers';
import {
	climbRows,
	distanceRows,
	intervalRows,
	timeRows,
	timeSpans,
	type SheetRows
} from '$lib/contexts/analysis/ui/activity/sheet-rows';
import {
	covered,
	mainChannel,
	sheetSeries,
	type SheetSeries
} from '$lib/contexts/analysis/ui/activity/sheet-series';
import type { Track } from '$lib/contexts/outdoor/application/dto';
import type { Result } from '$lib/shared-kernel/types';

/** Rows of a list without its own parts: enough to compare, few enough to scan. */
const SPLIT_ROWS = 12;

/** Everything the activity page draws from the samples and the GPS track. */
export type ActivityPicture = Readonly<{
	/** Null for a summary-only import without stored samples. */
	streams: ActivityStreams | null;
	timeline: Timeline | null;
	series: SheetSeries | null;
	joined: TrackOnTimeline | null;
	plane: RoutePlane | null;
	/** Where the plane lies on the Web Mercator world square; null without a route. */
	frame: PlaneFrame | null;
	climbs: readonly PlacedClimb[];
	rows: SheetRows | null;
	measured: MeasuredSummary | null;
	zones: readonly ZoneBar[];
	/** Zone of a reading of the leading channel, 1 to 7; null without thresholds. */
	zoneOf: ((value: number) => number) | null;
	bests: readonly BestSpan[];
	/** The workout the activity followed, its measured laps and its earlier rides. */
	workout: RideWorkout | null;
	lapStats: readonly (LapStats | null)[] | null;
	earlier: EarlierWorkoutRides | null;
	/** What could not be read, in words; the rest of the page still shows. */
	problems: readonly string[];
}>;

/** Keep a value or note why there is none. */
function collector() {
	const problems: string[] = [];
	return {
		problems,
		take<T>(result: Result<T>, what: string): T | null {
			if (result.ok) return result.value;
			problems.push(`${what}: ${result.error}`);
			return null;
		}
	};
}

/** The saved GPS track, or why it cannot be shown. */
async function readTrack(trackId: string | undefined): Promise<Result<Track | null>> {
	if (!trackId) return { ok: true, value: null };
	try {
		const track = await (await outdoor()).getTrack(trackId);
		return track ? { ok: true, value: track } : { ok: false, error: 'It is no longer stored.' };
	} catch (error) {
		return { ok: false, error: String(error) };
	}
}

/**
 * Read one activity's samples, track, workout and climbs once and turn them into what the page
 * shows. Each part fails on its own: an unreadable track costs the map, not the numbers. The
 * riding adapter loads lazily, so the page never pulls in cockpit code up front.
 */
export async function loadActivity(detail: ActivityDetailDto): Promise<ActivityPicture> {
	const { recording, notes, sport } = detail;
	const { problems, take } = collector();
	const [app, riding] = await Promise.all([application(), import('$lib/activity')]);
	const [foundWorkout, foundTrack, foundClimbs] = await Promise.all([
		riding.readRideWorkout(recording.id),
		readTrack(recording.trackId),
		recording.trackId
			? app.getRideClimbs(recording.trackId)
			: Promise.resolve({ ok: true as const, value: [] })
	]);
	const workout = take(foundWorkout, 'Couldn’t read the workout');
	const track = take(foundTrack, 'Couldn’t read the GPS track');
	const record = workout?.record;
	const streams = take(
		await app.openActivityStreams(
			recording.id,
			record && { targetWatts: record.targetWatts, ...(record.steps && { steps: record.steps }) }
		),
		'Couldn’t read the samples'
	);
	// Read apart from this activity's own samples: its worker requests then reload this one.
	const readEarlier = async () =>
		record
			? take(
					await riding.readEarlierWorkoutRides(recording.id, record.workoutId),
					'Couldn’t read the earlier rides'
				)
			: null;
	const nothing = {
		streams,
		timeline: null,
		series: null,
		joined: null,
		plane: null,
		frame: null,
		climbs: [],
		rows: null,
		measured: null,
		zones: detail.powerBands ? powerZoneBars(detail.powerBands, notes?.ftp.value ?? null) : [],
		zoneOf: null,
		bests: [],
		workout,
		lapStats: null,
		earlier: null,
		problems
	};
	if (!streams) return { ...nothing, earlier: await readEarlier() };

	const ftp = notes?.ftp.value ?? null;
	const timeline = take(await streams.timeline(), 'Couldn’t draw the activity');
	if (!timeline?.x.length) return { ...nothing, earlier: await readEarlier() };
	const measured = take(await streams.measured(ftp), 'Couldn’t summarize the samples');
	const joined = track && trackOnTimeline(track, timeline);
	const series = sheetSeries(timeline, joined);
	const frame = series.route ? planeFrame(series.route.positions) : null;
	const plane = series.route && frame ? routePlane(series.route.positions, frame) : null;
	const climbs =
		plane && track
			? placeClimbs(track, timeline, take(foundClimbs, 'Couldn’t read the climbs') ?? [])
			: [];
	const bests = detail.curve
		? take(await streams.bests(EFFORT_SECONDS), 'Couldn’t find the best efforts')
		: null;

	const main = mainChannel(series);
	const bands = measured?.zones ?? detail.powerBands;
	let zones: ZoneBar[] = bands ? powerZoneBars(bands, ftp) : [];
	let zoneOf: ActivityPicture['zoneOf'] = null;
	if (ftp && measured?.zones) {
		const tops = measured.zones.bands.map(({ toPercent }) => toPercent ?? Infinity);
		zoneOf = (watts) => tops.findIndex((top) => (watts * 100) / ftp <= top) + 1;
	} else if (main !== 'power' && sport && notes?.hr.value) {
		const heart = zonesFor(sport, { hr: notes.hr.value }).heartRate?.zones;
		const seconds =
			heart && take(await streams.heartZones(heart), 'Couldn’t compute the time in zones');
		if (heart && seconds) {
			zones = heartZoneBars(heart, seconds);
			zoneOf = (beats) =>
				heart.findIndex(({ high }) => high === null || Math.round(beats) <= high) + 1;
		}
	}

	const average = async (spans: readonly TimeSpan[]): Promise<RangeSummary[]> =>
		spans.length ? (take(await streams.ranges(spans), 'Couldn’t compute the averages') ?? []) : [];
	let lapStats: readonly (LapStats | null)[] | null = null;
	let earlier: EarlierWorkoutRides | null = null;
	let rows: SheetRows;
	if (workout) {
		if (workout.problem) problems.push(workout.problem);
		if (record!.steps)
			lapStats = take(
				await streams.laps(record!.laps.map((lap) => lap.index)),
				'Couldn’t compute the laps'
			);
		earlier = await readEarlier();
		const previous = earlier?.previous ?? null;
		if (previous?.error) problems.push(`Couldn’t read the earlier ride: ${previous.error}`);
		rows = intervalRows(
			{ laps: record!.laps, steps: workout.steps, stats: lapStats, ftp: record!.ftp, previous },
			timeline.laps
		);
	} else if (climbs.length && sport?.unit !== 'pace') {
		rows = climbRows(climbs, await average(climbs.map(({ span }) => span)), main);
	} else if (series.route) {
		const spans = distanceSpans(series.route.progress, {
			rows: SPLIT_ROWS,
			...(sport?.unit === 'pace' && { every: 1 })
		});
		rows = distanceRows(
			spans,
			await average(spans),
			spans.map((span) => covered(series, span).climbed),
			main
		);
	} else {
		const spans = timeSpans(timeline.duration, SPLIT_ROWS);
		rows = timeRows(spans, await average(spans), main);
	}
	return {
		streams,
		timeline,
		series,
		joined,
		plane,
		frame,
		climbs,
		rows,
		measured,
		zones,
		zoneOf,
		bests: bests ?? [],
		workout,
		lapStats,
		earlier,
		problems
	};
}

/** The contour land around the route: decoration, so it comes after everything that is read. */
export async function loadLand({ streams, plane, series }: ActivityPicture): Promise<Land | null> {
	if (!streams || !plane || !series) return null;
	const points = landPoints(plane, series.elevation);
	if (points.length < 2) return null;
	const made = await streams.land(points);
	return made.ok ? made.value : null;
}
