// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import type { TerrainPoint } from './climbs';
import { haversineMetres } from '$lib/shared-kernel/distance';
import { pointToSegmentMetres } from './geo';
import {
	climbsNearRide,
	indexSpanLegs,
	matchNamedClimbs,
	NAMED_CLIMB_MATCH,
	type NamedClimbGeometry
} from './namedClimbs';
import belgianCatalog from '../../data/climbs/be.json';
import belgianRoads from '../../data/climbs/fixtures/be-roads.json';
import luxembourgCatalog from '../../data/climbs/lu.json';
import ardennesTracks from '../../data/climbs/fixtures/ardennes-tracks.json';
import dutchCatalog from '../../data/climbs/nl.json';
import germanCatalog from '../../data/climbs/de.json';
import frenchCatalog from '../../data/climbs/fr.json';
import extraCollectionTracks from '../../data/climbs/fixtures/extra-collection-tracks.json';
import nextCollectionTracks from '../../data/climbs/fixtures/next-collection-tracks.json';

const M_PER_DEGREE = (Math.PI * 6_371_000) / 180;

/**
 * A GPS gap mid-ascent across which the rider reappears more than twice the match
 * radius away: fixes around the middle are dropped until the jump is that wide.
 */
function wideGap(points: readonly (TerrainPoint | null)[]): (TerrainPoint | null)[] {
	const middle = Math.floor(points.length / 2);
	let resume = middle + 1;
	while (
		resume < points.length - 1 &&
		haversineMetres(points[middle] as TerrainPoint, points[resume] as TerrainPoint) <=
			2 * NAMED_CLIMB_MATCH.radiusM
	)
		resume++;
	return [...points.slice(0, middle + 1), null, ...points.slice(resume)];
}

/** A point `north` and `east` metres from the origin at latitude `lat0`. */
function at(north: number, east: number, lat0 = 0): LatLng {
	return {
		lat: lat0 + north / M_PER_DEGREE,
		lng: east / (M_PER_DEGREE * Math.cos((lat0 * Math.PI) / 180))
	};
}

type Waypoint = readonly [north: number, east: number];

/**
 * Fixes every `spacingM` along straight lines between waypoints (in metres), with the
 * altitude given by `elevation` at each fix's own position.
 */
function walk(
	waypoints: readonly Waypoint[],
	options: {
		spacingM?: number;
		lat0?: number;
		elevation?: (north: number, east: number) => number | null;
	} = {}
): TerrainPoint[] {
	const { spacingM = 10, lat0 = 0, elevation = (north) => climbAltitude(north) } = options;
	const fixes: TerrainPoint[] = [];
	for (let w = 1; w < waypoints.length; w++) {
		const [n0, e0] = waypoints[w - 1];
		const [n1, e1] = waypoints[w];
		const length = Math.hypot(n1 - n0, e1 - e0);
		const steps = Math.max(1, Math.round(length / spacingM));
		for (let s = w === 1 ? 0 : 1; s <= steps; s++) {
			const north = n0 + ((n1 - n0) * s) / steps;
			const east = e0 + ((e1 - e0) * s) / steps;
			fixes.push({ ...at(north, east, lat0), elevation: elevation(north, east) });
		}
	}
	return fixes;
}

/** The climb road: due north from 0 m to 1000 m at 8%, flat before and after. */
const climbAltitude = (north: number) => 100 + 0.08 * Math.min(Math.max(north, 0), 1000);

/** The named climb on that road: a checkpoint every 100 m, foot at 0 m, top at 1000 m. */
function road(options: { id?: string; lat0?: number; spacing?: number } = {}): NamedClimbGeometry {
	const { id = 'muur', lat0 = 0, spacing = 100 } = options;
	const checkpoints: LatLng[] = [];
	for (let north = 0; north <= 1000; north += spacing) checkpoints.push(at(north, 0, lat0));
	return { id, checkpoints, lengthM: 1000 };
}

const upTheClimb: Waypoint[] = [
	[-500, 0],
	[1500, 0]
];

/**
 * Public OSM road positions, not an athlete's GPS: Brugstraat, Markt, Vesten,
 * Oudebergstraat, Muur and Kapelmuur, uphill. Independent of the shipped checkpoints
 * so a catalog truncated to the summit section cannot pass as a complete ascent.
 */
const muurRoad: readonly TerrainPoint[] = [
	{ lat: 50.7716283, lng: 3.879787 },
	{ lat: 50.7715335, lng: 3.8809097 },
	{ lat: 50.7714127, lng: 3.8825666 },
	{ lat: 50.7716821, lng: 3.8833725 },
	{ lat: 50.7717921, lng: 3.8846684 },
	{ lat: 50.7725025, lng: 3.8850364 },
	{ lat: 50.7731415, lng: 3.885997 },
	{ lat: 50.7737948, lng: 3.8869216 },
	{ lat: 50.7733833, lng: 3.8876481 },
	{ lat: 50.7726181, lng: 3.8878953 },
	{ lat: 50.7723616, lng: 3.8884052 },
	{ lat: 50.7719338, lng: 3.8881905 },
	{ lat: 50.7716063, lng: 3.8881872 },
	{ lat: 50.7715071, lng: 3.8889517 },
	{ lat: 50.7721404, lng: 3.8895309 },
	{ lat: 50.7720763, lng: 3.8899548 },
	{ lat: 50.7722413, lng: 3.8901465 },
	{ lat: 50.7723703, lng: 3.8907427 },
	{ lat: 50.7725505, lng: 3.8909535 }
];

describe('Muur catalog geometry', () => {
	it('recognizes the full ascent and its separately labelled upper section', () => {
		const attempts = matchNamedClimbs(muurRoad, belgianCatalog);
		expect(attempts.map((attempt) => attempt.namedClimbId)).toEqual([
			'osm:muur-van-geraardsbergen:brugstraat',
			'osm:muur-van-geraardsbergen'
		]);
		expect(attempts[0].distanceM).toBeGreaterThan(1100);
		expect(attempts[1].distanceM).toBeGreaterThan(200);
		expect(attempts[1].distanceM).toBeLessThan(400);
	});

	it('recognizes repeated upper ascents without calling them full ascents', () => {
		const upper = muurRoad.slice(10);
		const attempts = matchNamedClimbs([...upper, null, ...upper], belgianCatalog);
		expect(attempts.map((attempt) => attempt.namedClimbId)).toEqual([
			'osm:muur-van-geraardsbergen',
			'osm:muur-van-geraardsbergen'
		]);
	});

	it('never counts a descent, and bridges a GPS gap near the summit only without a jump', () => {
		expect(matchNamedClimbs([...muurRoad].reverse(), belgianCatalog)).toEqual([]);
		const interrupted: (TerrainPoint | null)[] = [...muurRoad];
		interrupted.splice(17, 0, null);
		const bridged = matchNamedClimbs(interrupted, belgianCatalog);
		expect(bridged.map((attempt) => attempt.namedClimbId)).toEqual([
			'osm:muur-van-geraardsbergen:brugstraat',
			'osm:muur-van-geraardsbergen'
		]);
		// Indexes stay those of the stream with its gap: the top is its last fix.
		expect(bridged[1].endIdx).toBe(interrupted.length - 1);
		const jumped: (TerrainPoint | null)[] = [...muurRoad.slice(0, 15), null, ...muurRoad.slice(17)];
		expect(matchNamedClimbs(jumped, belgianCatalog)).toEqual([]);
	});
});

describe('Belgian catalog uphill road variants', () => {
	it.each(belgianRoads)('recognizes the independent full road trace for $id', ({ id, points }) => {
		const catalog = belgianCatalog.filter((entry) => entry.id === id);
		const attempts = matchNamedClimbs(points, catalog);
		expect(attempts.map((attempt) => attempt.namedClimbId)).toEqual([id]);
		expect(attempts[0].startIdx).toBe(0);
		expect(attempts[0].endIdx).toBe(points.length - 1);
	});

	it.each(belgianRoads)(
		'rejects the reverse road and a mid-ascent GPS gap for $id',
		({ id, points }) => {
			const catalog = belgianCatalog.filter((entry) => entry.id === id);
			expect(matchNamedClimbs([...points].reverse(), catalog)).toEqual([]);
			expect(matchNamedClimbs(wideGap(points), catalog)).toEqual([]);
		}
	);
});

describe('Ardennes GPX catalog references', () => {
	const catalog = [...belgianCatalog, ...luxembourgCatalog];

	it.each(ardennesTracks)(
		'recognizes the full $referenceName reference in its country pack',
		({ id, country, points }) => {
			const pack = catalog.filter((entry) => entry.country === country && entry.id === id);
			const attempts = matchNamedClimbs(points, pack);
			expect(attempts.map((attempt) => attempt.namedClimbId)).toEqual([id]);
			expect(attempts[0].coverage).toBe(1);
			expect(matchNamedClimbs([...points].reverse(), pack)).toEqual([]);
			expect(matchNamedClimbs(wideGap(points), pack)).toEqual([]);
		}
	);

	it.each([
		['osm:mur-de-huy', 'tmw:ardennes:mur-de-huy'],
		['osm:cote-de-la-redoute', 'tmw:ardennes:redoute']
	])('does not call the shorter %s road the longer GPX track', (shortId, fullId) => {
		const reference = belgianRoads.find((road) => road.id === shortId)!;
		const full = belgianCatalog.filter((entry) => entry.id === fullId);
		expect(full).toHaveLength(1);
		expect(matchNamedClimbs(reference.points, full)).toEqual([]);
	});

	it('counts the Garmin 001 copy under one canonical variant and keeps its search alias', () => {
		const reference = ardennesTracks.find((track) => track.referenceName.endsWith(' 001'))!;
		const variants = belgianCatalog.filter((entry) => entry.id.startsWith(reference.id));
		expect(variants).toHaveLength(1);
		expect(variants[0].aliases).toContain(reference.referenceName);
		expect(
			matchNamedClimbs(reference.points, variants).map((attempt) => attempt.namedClimbId)
		).toEqual([reference.id]);
	});
});

describe('Additional GPX climb collections', () => {
	const catalog = [...dutchCatalog, ...germanCatalog, ...frenchCatalog];

	it.each(extraCollectionTracks)(
		'uses one canonical country-pack variant for $referenceName',
		({ id, sourceId, country, completes, points }) => {
			const candidates = catalog.filter(
				(entry) => entry.country === country && (entry.id === id || entry.id === sourceId)
			);
			expect(candidates).toHaveLength(1);
			const attempts = matchNamedClimbs(points, candidates);
			// A reference starting beyond the foot is at most a late join, never a full ascent.
			if (completes) expect(attempts).toMatchObject([{ namedClimbId: id, joinedM: 0 }]);
			else for (const attempt of attempts) expect(attempt.joinedM).toBeGreaterThan(0);
			expect(matchNamedClimbs([...points].reverse(), candidates)).toEqual([]);
		}
	);

	it('keeps the longer Grand Ballon track distinct from the existing upper approach', () => {
		const reference = extraCollectionTracks.find((track) => track.containedAttempt)!;
		const contained = reference.containedAttempt!;
		const full = frenchCatalog.filter((entry) => entry.id === reference.id);
		const upper = frenchCatalog.filter((entry) => entry.id === contained.namedClimbId);
		const upperRoad = reference.points.slice(contained.startIdx, contained.endIdx + 1);
		expect(matchNamedClimbs(upperRoad, upper).map((attempt) => attempt.namedClimbId)).toEqual([
			contained.namedClimbId
		]);
		expect(matchNamedClimbs(upperRoad, full)).toEqual([]);
		expect(
			matchNamedClimbs(reference.points, [...full, ...upper]).map((attempt) => attempt.namedClimbId)
		).toEqual([reference.id, contained.namedClimbId]);
	});
});

describe('Black Forest, Limburg and remaining Veluwe references', () => {
	const catalog = [...dutchCatalog, ...germanCatalog];

	it.each(nextCollectionTracks)(
		'matches $referenceName without adding a copy of the same ascent',
		({ id, sourceId, country, points }) => {
			const candidates = catalog.filter(
				(entry) => entry.country === country && (entry.id === id || entry.id === sourceId)
			);
			expect(candidates).toHaveLength(1);
			expect(matchNamedClimbs(points, candidates).map((attempt) => attempt.namedClimbId)).toEqual([
				id
			]);
			expect(matchNamedClimbs([...points].reverse(), candidates)).toEqual([]);
		}
	);

	it('orients Kakertsweg uphill instead of matching the descending source direction', () => {
		const reference = nextCollectionTracks.find((track) => track.reversedForAscent)!;
		const attempts = matchNamedClimbs(
			reference.points,
			dutchCatalog.filter((entry) => entry.id === reference.id)
		);
		expect(attempts).toHaveLength(1);
		expect(attempts[0].riseM).toBeCloseTo(38.1, 1);
	});
});

describe('matchNamedClimbs', () => {
	it('matches a ride from foot to top with its distance, rise and coverage', () => {
		const attempts = matchNamedClimbs(walk(upTheClimb), [road()]);
		expect(attempts).toHaveLength(1);
		const [attempt] = attempts;
		expect(attempt.namedClimbId).toBe('muur');
		// Fix 50 is the foot (500 m in at 10 m spacing), fix 150 the top.
		expect(attempt.startIdx).toBe(50);
		expect(attempt.endIdx).toBe(150);
		expect(attempt.distanceM).toBeCloseTo(1000, 0);
		expect(attempt.riseM).toBeCloseTo(80, 6);
		expect(attempt.coverage).toBe(1);
	});

	it('never counts a descent', () => {
		expect(matchNamedClimbs(walk([...upTheClimb].reverse()), [road()])).toEqual([]);
	});

	it('accepts drift on the same road and rejects a parallel road beyond the radius', () => {
		const offset = (east: number): Waypoint[] => upTheClimb.map(([north]) => [north, east]);
		expect(matchNamedClimbs(walk(offset(30)), [road()])).toHaveLength(1);
		expect(matchNamedClimbs(walk(offset(80)), [road()])).toEqual([]);
	});

	it('measures north-south offsets in full at 51°N', () => {
		// The climb runs east here, so a parallel road lies north of it.
		const eastward = (lat0: number): NamedClimbGeometry => ({
			id: 'east',
			checkpoints: Array.from({ length: 11 }, (_, i) => at(0, i * 100, lat0)),
			lengthM: 1000
		});
		const ride = (north: number) =>
			walk(
				[
					[north, -500],
					[north, 1500]
				],
				{ lat0: 51, elevation: () => null }
			);
		expect(matchNamedClimbs(ride(40), [eastward(51)])).toHaveLength(1);
		expect(matchNamedClimbs(ride(70), [eastward(51)])).toEqual([]);
	});

	it('rejects a ride that turns off before the top or joins after the foot', () => {
		const turnsOff: Waypoint[] = [
			[-500, 0],
			[600, 0],
			[600, 1000]
		];
		expect(matchNamedClimbs(walk(turnsOff), [road()])).toEqual([]);
		const joinsLate: Waypoint[] = [
			[200, -1000],
			[200, 0],
			[1500, 0]
		];
		expect(matchNamedClimbs(walk(joinsLate), [road()])).toEqual([]);
	});

	it('allows a short detour but not one past the length bound', () => {
		const detour = (metres: number): Waypoint[] => [
			[-500, 0],
			[500, 0],
			[500, metres],
			[500, 0],
			[1500, 0]
		];
		expect(matchNamedClimbs(walk(detour(100)), [road()])).toHaveLength(1);
		// 1000 m of road plus 600 m out and back is beyond 1.25 × 1000 m + 2 × 50 m.
		expect(matchNamedClimbs(walk(detour(300)), [road()])).toEqual([]);
	});

	it('bridges a GPS gap where the rider reappears within the radius, not a wider jump', () => {
		const fixes: (TerrainPoint | null)[] = walk(upTheClimb);
		fixes.splice(100, 0, null, null, null);
		const bridged = matchNamedClimbs(fixes, [road()]);
		expect(bridged).toMatchObject([{ startIdx: 50, endIdx: 153, joinedM: 0 }]);
		expect(bridged[0].distanceM).toBeCloseTo(1000, 0);
		const jumped = [...walk(upTheClimb)];
		expect(
			matchNamedClimbs([...jumped.slice(0, 100), null, ...jumped.slice(106)], [road()])
		).toEqual([]);
	});

	it('lets a ride join within the first 10% of the climb, recording where', () => {
		const joinsAtTenPercent: Waypoint[] = [
			[100, -1000],
			[100, 0],
			[1500, 0]
		];
		const attempts = matchNamedClimbs(walk(joinsAtTenPercent), [road()]);
		expect(attempts).toMatchObject([{ namedClimbId: 'muur' }]);
		expect(attempts[0].joinedM).toBeCloseTo(100, 6);
		expect(attempts[0].distanceM).toBeCloseTo(900, 0);
		// From the foot it is a full ascent, even when a later checkpoint is also nearby.
		expect(matchNamedClimbs(walk(upTheClimb), [road()])).toMatchObject([{ joinedM: 0 }]);
		// The join is capped at 1 km on a long climb.
		const long = { id: 'long', checkpoints: road({ spacing: 100 }).checkpoints, lengthM: 20_000 };
		expect(matchNamedClimbs(walk(joinsAtTenPercent), [long], { maxJoinM: 50 })).toEqual([]);
	});

	it('counts every repeat of a climb in one ride', () => {
		const repeats: Waypoint[] = [
			[-200, 0],
			[1100, 0],
			[-200, 0],
			[1100, 0],
			[-200, 0],
			[1100, 0]
		];
		const attempts = matchNamedClimbs(walk(repeats), [road()]);
		expect(attempts).toHaveLength(3);
		expect(attempts.map((attempt) => attempt.startIdx)).toEqual([20, 280, 540]);
		for (const attempt of attempts) expect(attempt.distanceM).toBeCloseTo(1000, 0);
	});

	it('starts at the last foot pass when the rider rolled back and set off again', () => {
		const restart: Waypoint[] = [
			[-500, 0],
			[40, 0],
			[-200, 0],
			[1500, 0]
		];
		const attempts = matchNamedClimbs(walk(restart), [road()]);
		expect(attempts).toHaveLength(1);
		// 540 m up to 40 m, 240 m back down to -200 m, 200 m up to the foot: fix 98.
		expect(attempts[0].startIdx).toBe(98);
		expect(attempts[0].distanceM).toBeCloseTo(1000, 0);
	});

	it('does not include a warm-up that stays inside the foot radius in the ascent length', () => {
		const warmup = Array.from({ length: 20 }, (_, i) => at(i % 2 ? -20 : 0, 0));
		const ascent = walk([
			[0, 0],
			[1000, 0]
		]);
		const attempts = matchNamedClimbs([...warmup, ...ascent], [road()]);
		expect(attempts).toHaveLength(1);
		expect(attempts[0].startIdx).toBe(warmup.length);
		expect(attempts[0].distanceM).toBeCloseTo(1000, 0);
	});

	it('recognizes the final foot approach even when an earlier warm-up fix was closer', () => {
		const warmup = [at(0, 0), ...Array.from({ length: 20 }, (_, i) => at(i % 2 ? -10 : -30, 0))];
		const ascent = walk([
			[0, 5],
			[1000, 5]
		]);
		const attempts = matchNamedClimbs([...warmup, ...ascent], [road()]);
		expect(attempts).toHaveLength(1);
		expect(attempts[0].startIdx).toBe(warmup.length);
		expect(attempts[0].distanceM).toBeCloseTo(1000, 0);
	});

	it('still matches without altitude and leaves the rise unknown', () => {
		const attempts = matchNamedClimbs(walk(upTheClimb, { elevation: () => null }), [road()]);
		expect(attempts).toHaveLength(1);
		expect(attempts[0].riseM).toBeNull();
	});

	it('tolerates a few missed intermediate checkpoints, never a missed foot or top', () => {
		// A 100 m bypass 80 m east of the road skips the checkpoint at 500 m.
		const bypass: Waypoint[] = [
			[-500, 0],
			[440, 0],
			[460, 80],
			[540, 80],
			[560, 0],
			[1500, 0]
		];
		// 9 intermediate checkpoints: the default 10% allows none, 20% allows one.
		expect(matchNamedClimbs(walk(bypass), [road()])).toEqual([]);
		const attempts = matchNamedClimbs(walk(bypass), [road()], { maxMissedShare: 0.2 });
		expect(attempts).toHaveLength(1);
		expect(attempts[0].coverage).toBeCloseTo(10 / 11, 9);
		const noTop: Waypoint[] = [
			[-500, 0],
			[940, 0],
			[960, 80],
			[1500, 80]
		];
		expect(matchNamedClimbs(walk(noTop), [road()], { maxMissedShare: 1 })).toEqual([]);
	});

	it('matches a two-checkpoint climb from sparse fixes', () => {
		const footAndTop: NamedClimbGeometry = {
			id: 'short',
			checkpoints: [at(0, 0), at(360, 0)],
			lengthM: 360
		};
		const attempts = matchNamedClimbs(walk(upTheClimb, { spacingM: 40 }), [footAndTop]);
		expect(attempts).toHaveLength(1);
		expect(attempts[0].distanceM).toBeCloseTo(360, 0);
	});

	it('reports several climbs in ride order and skips unusable geometry', () => {
		const lower: NamedClimbGeometry = {
			id: 'lower',
			checkpoints: [at(-400, 0), at(-100, 0)],
			lengthM: 300
		};
		const broken: NamedClimbGeometry[] = [
			{ id: 'one-point', checkpoints: [at(0, 0)], lengthM: 1000 },
			{ id: 'no-length', checkpoints: [at(0, 0), at(1000, 0)], lengthM: 0 }
		];
		const attempts = matchNamedClimbs(walk(upTheClimb), [road(), ...broken, lower]);
		expect(attempts.map((attempt) => attempt.namedClimbId)).toEqual(['lower', 'muur']);
	});

	it('leaves a wait at the top or foot out of the ascent, and keeps a stop on the way', () => {
		// 5 s a fix. `restAt` holds the rider there for two minutes, `metres` past an end.
		const ride = (...rests: { north: number; back: number }[]) => {
			let clock = 0;
			return walk(upTheClimb).flatMap((point) => {
				const north = Math.round(point.lat * M_PER_DEGREE);
				const here = { ...point, at: (clock += 5_000) };
				const rest = rests.find((item) => item.north === north);
				if (!rest) return [here];
				// Drift while standing brings one late fix closer to the end than the arrival.
				const drifted = { ...point, ...at(north + rest.back, 0), at: (clock += 120_000) };
				return [here, drifted];
			});
		};
		const secondsOf = (points: TerrainPoint[]) => {
			const attempts = matchNamedClimbs(points, [road()]);
			expect(attempts).toHaveLength(1);
			const { startIdx, endIdx } = attempts[0];
			return ((points[endIdx].at ?? NaN) - (points[startIdx].at ?? NaN)) / 1000;
		};
		// 1 km in 100 steps of 5 s; a wait shifts the end by at most a fix or two.
		expect(secondsOf(ride())).toBe(500);
		expect(secondsOf(ride({ north: 990, back: 9 }))).toBeLessThanOrEqual(505);
		expect(secondsOf(ride({ north: 10, back: -9 }))).toBeLessThanOrEqual(505);
		// Half way up, the rest is part of the ascent.
		expect(secondsOf(ride({ north: 500, back: 0 }))).toBe(620);
	});

	it('offers only the climbs a ride came near', () => {
		const far: NamedClimbGeometry = {
			id: 'far',
			checkpoints: [at(5_000, 5_000), at(6_000, 5_000)],
			lengthM: 1_000
		};
		expect(climbsNearRide([null, ...walk(upTheClimb)], [far, road()])).toEqual([road()]);
		expect(climbsNearRide([null], [road()])).toEqual([]);
	});

	it('ignores climbs far from the ride', () => {
		const elsewhere: NamedClimbGeometry = {
			id: 'ventoux',
			checkpoints: [
				{ lat: 44.1, lng: 5.2 },
				{ lat: 44.17, lng: 5.28 }
			],
			lengthM: 21_000
		};
		expect(matchNamedClimbs(walk(upTheClimb), [elsewhere])).toEqual([]);
		expect(matchNamedClimbs([], [road()])).toEqual([]);
		expect(matchNamedClimbs(walk(upTheClimb), [])).toEqual([]);
	});
});

describe('indexSpanLegs', () => {
	it('finds exactly the legs a scan of every leg finds', () => {
		// A deterministic wiggly ride with uneven spacing and a long jump in the middle.
		let seed = 7;
		const random = () => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) / 2_147_483_648;
		const fixes: TerrainPoint[] = [];
		let north = 0;
		let east = 0;
		for (let i = 0; i < 2000; i++) {
			const step = i === 1000 ? 3000 : 2 + random() * 40;
			const heading = random() * Math.PI * 2;
			north += Math.cos(heading) * step;
			east += Math.sin(heading) * step;
			fixes.push({ ...at(north, east, 50.8), elevation: null });
		}
		const span = { start: 0, end: fixes.length - 1 };
		for (const reach of [30, 50, 120]) {
			const legs = indexSpanLegs(fixes, span, reach);
			for (let q = 0; q < 300; q++) {
				const probe = fixes[Math.floor(random() * fixes.length)];
				const point = at(
					(probe.lat - 50.8) * M_PER_DEGREE + (random() - 0.5) * 300,
					probe.lng * M_PER_DEGREE * Math.cos((50.8 * Math.PI) / 180) + (random() - 0.5) * 300,
					50.8
				);
				const expected: number[] = [];
				for (let j = 1; j < fixes.length; j++)
					if (pointToSegmentMetres(point, fixes[j - 1], fixes[j]) <= reach) expected.push(j);
				expect(legs.within(point).map(({ leg }) => leg)).toEqual(expected);
			}
		}
	});
});
