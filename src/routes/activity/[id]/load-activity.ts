// SPDX-License-Identifier: Apache-2.0
/**
 * @file Reads everything that the page of one activity shows.
 */

import { application } from '$lib/composition';
import type { EarlierWorkoutRides, RideWorkout } from '$lib/activity';
import type { ActivityDetailDto } from '$lib/contexts/analysis/application/queries/activity-detail';
import type {
	ActivityStreams,
	BestSpan,
	LapStats,
	MeasuredSummary,
	RangeSummary,
	TimeSpan,
	Timeline
} from '$lib/contexts/analysis/application/queries/activity-streams';
import {
	distanceSpans,
	placeClimbs,
	type PlaneFrame,
	type PlacedClimb,
	type RoutePlane
} from '$lib/contexts/analysis/application/queries/route-spans';
import type { TrackOnTimeline } from '$lib/contexts/analysis/application/queries/track-timeline';
import { powerLevel, zonesFor, zoneTables } from '$lib/contexts/analysis/application/queries/zones';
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
	repeatRows,
	timeRows,
	timeSpans,
	type SheetRows
} from '$lib/contexts/analysis/ui/activity/sheet-rows';
import {
	covered,
	mainChannel,
	type SheetSeries
} from '$lib/contexts/analysis/ui/activity/sheet-series';
import { paceShownOver } from '$lib/shared-kernel/sports';
import { swimRepeats } from '$lib/shared-kernel/swim';
import type { Result } from '$lib/shared-kernel/types';
import { messages } from '$lib/contexts/analysis/ui/messages';
import type { Track } from '$lib/contexts/outdoor/application/dto';
import { readTrack, routeOf } from '../route-picture';

/** Rows of a list without its own parts: enough to compare, few enough to scan. */
const SPLIT_ROWS = 12;

/** Everything the activity page draws from the samples and the GPS track. */
export type ActivityPicture = Readonly<{
	/** Null for a summary-only import without stored samples. */
	streams: ActivityStreams | null;
	/** The measurements over time. */
	timeline: Timeline | null;
	/** The same measurements, ready to draw. */
	series: SheetSeries | null;
	/** The route on the same moments. */
	joined: TrackOnTimeline | null;
	/** The route as a flat drawing. */
	plane: RoutePlane | null;
	/** Where the plane lies on the Web Mercator world square; null without a route. */
	frame: PlaneFrame | null;
	/** Whether heights were measured along the GPS track; then its road can be ridden indoors. */
	measuredRoad: boolean;
	/** The climbs in this activity, and when they were. */
	climbs: readonly PlacedClimb[];
	/** The list under the map: climbs, intervals or equal pieces. */
	rows: SheetRows | null;
	/** The averages of the whole activity. */
	measured: MeasuredSummary | null;
	/** The time in each zone. */
	zones: readonly ZoneBar[];
	/** Zone of a reading of the leading channel, 1 to 7; null without thresholds. */
	zoneOf: ((value: number) => number) | null;
	/** The best efforts, and when they were. */
	bests: readonly BestSpan[];
	/** The workout the activity followed, its measured laps and its earlier rides. */
	workout: RideWorkout | null;
	/** The averages of each step of the workout. */
	lapStats: readonly (LapStats | null)[] | null;
	/** Earlier rides of the same workout. */
	earlier: EarlierWorkoutRides | null;
	/** What could not be read, in words; the rest of the page still shows. */
	problems: readonly string[];
}>;

/** Keep a value or note why there is none. */
function collector() {
	const problems: string[] = [];
	return {
		problems,
		/**
		 * Gives the value, or notes the problem and gives null, so the rest of the page still shows.
		 */
		take<T>(result: Result<T>, what: string): T | null {
			if (result.ok) return result.value;
			problems.push(`${what}: ${result.error}`);
			return null;
		}
	};
}

/** Water is flat: the heights a watch writes down between the waves are noise. */
const withoutHeights = (track: Track): Track => ({
	...track,
	segments: track.segments.map((segment) => ({
		...segment,
		points: segment.points.map((point) => ({ ...point, elevation: null }))
	}))
});

/**
 * Read one activity's samples, track, workout and climbs once and turn them into what the page
 * shows. Each part fails on its own: an unreadable track costs the map, not the numbers. The
 * riding adapter loads lazily, so the page never pulls in cockpit code up front.
 */
export async function loadActivity(detail: ActivityDetailDto): Promise<ActivityPicture> {
	const { recording, notes, sport } = detail;
	const m = messages();
	const { problems, take } = collector();
	const [app, riding] = await Promise.all([application(), import('$lib/activity')]);
	const [foundWorkout, foundTrack, foundClimbs] = await Promise.all([
		riding.readRideWorkout(recording.id),
		readTrack(recording.trackId),
		recording.trackId
			? app.getRideClimbs(recording.trackId)
			: Promise.resolve({ ok: true as const, value: [] })
	]);
	const workout = take(foundWorkout, m.unread_workout);
	const found = take(foundTrack, m.unread_track);
	const track = found && sport?.level ? withoutHeights(found) : found;
	const measuredRoad = !!track?.segments.some(({ points }) =>
		points.some(({ elevation }) => elevation != null)
	);
	const record = workout?.record;
	const streams = take(
		await app.openActivityStreams(
			recording.id,
			record && { targetWatts: record.targetWatts, ...(record.steps && { steps: record.steps }) }
		),
		m.unread_samples
	);
	// Read apart from this activity's own samples: its worker requests then reload this one.
	const readEarlier = async () =>
		record
			? take(
					await riding.readEarlierWorkoutRides(recording.id, record.workoutId),
					m.unread_earlier_rides
				)
			: null;
	const nothing = {
		streams,
		timeline: null,
		series: null,
		joined: null,
		plane: null,
		frame: null,
		measuredRoad,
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
	const timeline = take(await streams.timeline(), m.undrawn_activity);
	if (!timeline?.x.length) return { ...nothing, earlier: await readEarlier() };
	const measured = take(await streams.measured(ftp), m.unsummarized_samples);
	const { joined, series, frame, plane } = routeOf(timeline, track);
	const climbs =
		plane && track ? placeClimbs(track, timeline, take(foundClimbs, m.unread_climbs) ?? []) : [];
	const bests = detail.curve ? take(await streams.bests(EFFORT_SECONDS), m.unfound_bests) : null;

	const main = mainChannel(series);
	// Only cycling has power levels; another watts sport, such as rowing, shows no zones.
	const leveled = !!sport && zoneTables(sport.id).power;
	const bands = leveled || !sport ? (measured?.zones ?? detail.powerBands) : null;
	let zones: ZoneBar[] = bands ? powerZoneBars(bands, ftp) : [];
	let zoneOf: ActivityPicture['zoneOf'] = null;
	if (ftp && bands && measured?.zones) {
		zoneOf = (watts) => powerLevel(watts, ftp);
	} else if (main !== 'power' && sport && notes?.hr.value) {
		const heart = zonesFor(sport, { hr: notes.hr.value }).heartRate?.zones;
		const seconds = heart && take(await streams.heartZones(heart), m.uncounted_zones);
		if (heart && seconds) {
			zones = heartZoneBars(heart, seconds);
			zoneOf = (beats) =>
				heart.findIndex(({ high }) => high === null || Math.round(beats) <= high) + 1;
		}
	}

	/** The averages of these parts; nothing is asked when there are none. */
	const average = async (spans: readonly TimeSpan[]): Promise<RangeSummary[]> =>
		spans.length ? (take(await streams.ranges(spans), m.uncounted_averages) ?? []) : [];
	let lapStats: readonly (LapStats | null)[] | null = null;
	let earlier: EarlierWorkoutRides | null = null;
	let rows: SheetRows;
	// A swim without a rest has nothing to list; it gets equal pieces, like any other activity.
	const repeats =
		recording.recordedAt == null
			? []
			: swimRepeats(recording.swim?.lengths ?? [], recording.recordedAt);
	if (workout) {
		if (workout.problem) problems.push(workout.problem);
		if (record!.steps)
			lapStats = take(await streams.laps(record!.laps.map((lap) => lap.index)), m.uncounted_laps);
		earlier = await readEarlier();
		const previous = earlier?.previous ?? null;
		if (previous?.error) problems.push(`${m.unread_earlier_ride}: ${previous.error}`);
		rows = intervalRows(
			{ laps: record!.laps, steps: workout.steps, stats: lapStats, ftp: record!.ftp, previous },
			timeline.laps
		);
	} else if (repeats.length > 1) {
		rows = repeatRows(repeats, main === 'speed' ? [] : await average(repeats), main);
	} else if (climbs.length && sport?.unit !== 'pace' && !sport?.level) {
		rows = climbRows(climbs, await average(climbs.map(({ span }) => span)), main);
	} else if (series.route) {
		const spans = distanceSpans(series.route.progress, {
			rows: SPLIT_ROWS,
			...(sport && paceShownOver(sport) !== null && { every: 1 })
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
		measuredRoad,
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
