// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { LatLng } from '$lib/shared-kernel/value-objects';
import { CLIMB_MATCH, createClimbIndex, resampleByDistance, type KnownClimb } from './climbGroups';
import { haversineMetres } from '$lib/shared-kernel/distance';

/** Metres of latitude per degree, close enough for building test paths. */
const DEG = 1 / 111_195;

/** A straight path north from `start`, `lengthM` long, with a point every 10 m. */
function north(start: LatLng, lengthM: number, eastOffsetM = 0): LatLng[] {
	const cos = Math.cos((start.lat * Math.PI) / 180);
	const points: LatLng[] = [];
	for (let d = 0; d <= lengthM; d += 10)
		points.push({ lat: start.lat + d * DEG, lng: start.lng + (eastOffsetM * DEG) / cos });
	return points;
}

const HOME = { lat: 51, lng: 4 };

type Climb = Readonly<{ id: string; polyline: readonly LatLng[]; groupId?: string }>;

/** Group one ride's climbs against stored climbs of other rides, resolved to group IDs. */
function assignClimbGroups(fresh: readonly Climb[], stored: readonly Climb[]): Map<string, string> {
	const index = createClimbIndex();
	for (const climb of stored)
		index.add({ gain: 40, ...climb, trackId: 'stored' } satisfies KnownClimb);
	const { groups: refs } = index.group(
		fresh.map(({ polyline }) => ({ polyline, gain: 40 })),
		'fresh'
	);
	const groups: string[] = [];
	refs.forEach((ref, i) => {
		groups.push(
			ref && 'group' in ref ? ref.group : ref && 'sameAs' in ref ? groups[ref.sameAs] : fresh[i].id
		);
	});
	return new Map(fresh.map((climb, i) => [climb.id, groups[i]]));
}
const ELSEWHERE = { lat: 51.05, lng: 4.05 };

describe('resampleByDistance', () => {
	it('spaces points evenly along an unevenly sampled path', () => {
		const path = [
			HOME,
			{ lat: HOME.lat + 5 * DEG, lng: HOME.lng },
			{ lat: HOME.lat + 100 * DEG, lng: HOME.lng }
		];
		const resampled = resampleByDistance(path, 20);
		expect(resampled).toHaveLength(6);
		for (let i = 1; i < resampled.length; i++)
			expect(haversineMetres(resampled[i - 1], resampled[i])).toBeCloseTo(20, 0);
	});

	it('keeps both ends', () => {
		const path = north(HOME, 95);
		const resampled = resampleByDistance(path, 20);
		expect(resampled[0]).toEqual(path[0]);
		expect(resampled.at(-1)).toEqual(path.at(-1));
	});
});

describe('assignClimbGroups', () => {
	it('puts a later ride up the same hill in the stored climb’s group', () => {
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: north(HOME, 1_000, 8) }],
			[{ id: 'a', polyline: north(HOME, 1_000), groupId: 'g' }]
		);
		expect(groups.get('b')).toBe('g');
	});

	it('merges stored groups when one climb bridges both matching paths', () => {
		const index = createClimbIndex();
		index.add({ id: 'a', trackId: 'ride-a', polyline: north(HOME, 1_000), gain: 40, groupId: 'a' });
		index.add({
			id: 'b',
			trackId: 'ride-b',
			polyline: north(HOME, 1_000, 40),
			gain: 40,
			groupId: 'b'
		});

		expect(index.group([{ polyline: north(HOME, 1_000, 20), gain: 40 }], 'bridge-ride')).toEqual({
			groups: [{ group: 'a' }],
			merges: [{ from: 'b', to: 'a' }]
		});
	});

	it('tolerates the start and finish being trimmed a little differently', () => {
		const shifted = north({ lat: HOME.lat + 80 * DEG, lng: HOME.lng }, 1_000);
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: shifted }],
			[{ id: 'a', polyline: north(HOME, 1_000) }]
		);
		expect(groups.get('b')).toBe('a');
	});

	it('keeps a short climb apart from a longer one that contains it', () => {
		const groups = assignClimbGroups(
			[{ id: 'short', polyline: north(HOME, 600) }],
			[{ id: 'long', polyline: north(HOME, 3_000) }]
		);
		expect(groups.get('short')).toBe('short');
	});

	it('keeps a parallel road 60 m away apart', () => {
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: north(HOME, 1_000, 60) }],
			[{ id: 'a', polyline: north(HOME, 1_000) }]
		);
		expect(groups.get('b')).toBe('b');
	});

	it('does not merge different climbs that lie along one often-ridden road', () => {
		// Regression: climbs once shared the count of a whole ridden route. Three hills one
		// after another on the same road must stay three climbs.
		const first = north(HOME, 800);
		const second = north({ lat: HOME.lat + 2_000 * DEG, lng: HOME.lng }, 800);
		const third = north({ lat: HOME.lat + 4_000 * DEG, lng: HOME.lng }, 800);
		const groups = assignClimbGroups(
			[
				{ id: 'r2-1', polyline: first },
				{ id: 'r2-2', polyline: second },
				{ id: 'r2-3', polyline: third }
			],
			[
				{ id: 'r1-1', polyline: first },
				{ id: 'r1-2', polyline: second },
				{ id: 'r1-3', polyline: third }
			]
		);
		expect([...groups.values()]).toEqual(['r1-1', 'r1-2', 'r1-3']);
	});

	it('groups repeats of one hill within the same ride', () => {
		const hill = north(HOME, 900);
		const groups = assignClimbGroups(
			[
				{ id: 'rep-1', polyline: hill },
				{ id: 'rep-2', polyline: hill },
				{ id: 'other', polyline: north(ELSEWHERE, 900) }
			],
			[]
		);
		expect(groups.get('rep-1')).toBe('rep-1');
		expect(groups.get('rep-2')).toBe('rep-1');
		expect(groups.get('other')).toBe('other');
	});

	it('never matches the re-analyzed track’s own stored climbs', () => {
		const index = createClimbIndex();
		index.add({ id: 'old', trackId: 'same', polyline: north(HOME, 1_000), gain: 40 });
		expect(index.group([{ polyline: north(HOME, 1_000), gain: 40 }], 'same').groups).toEqual([
			null
		]);
		expect(index.group([{ polyline: north(HOME, 1_000), gain: 40 }], 'other').groups).toEqual([
			{ group: 'old' }
		]);
		index.remove('old');
		expect(index.size).toBe(0);
	});

	it('leaves a climb without a usable path in its own group', () => {
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: [HOME] }],
			[{ id: 'a', polyline: north(HOME, 500) }]
		);
		expect(groups.get('b')).toBe('b');
	});

	it('groups a lead-in one detection kept when the paths share the top', () => {
		// The fresh ascent starts 250 m below the stored foot and ends at the same top.
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: north({ lat: HOME.lat - 250 * DEG, lng: HOME.lng }, 1050) }],
			[{ id: 'a', polyline: north(HOME, 800), groupId: 'g' }]
		);
		expect(groups.get('b')).toBe('g');
	});

	it('groups a run-out one detection kept when the paths share the foot', () => {
		// The fresh ascent starts at the same foot and runs 250 m past the stored top.
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: north(HOME, 1050) }],
			[{ id: 'a', polyline: north(HOME, 800), groupId: 'g' }]
		);
		expect(groups.get('b')).toBe('g');
	});

	it('keeps an ascent extended at both ends apart: no shared end, no match', () => {
		// ~73% covered, but the fresh path starts 150 m below the foot and ends 150 m past
		// the top, so neither end is shared.
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: north({ lat: HOME.lat - 150 * DEG, lng: HOME.lng }, 1100) }],
			[{ id: 'a', polyline: north(HOME, 800), groupId: 'g' }]
		);
		expect(groups.get('b')).toBe('b');
	});

	const LEAD_IN = 1_000;
	/** The same 800 m hill, read with a 1 km lead-in: 44% of the longer path. */
	const longLeadIn = north({ lat: HOME.lat - LEAD_IN * DEG, lng: HOME.lng }, 800 + LEAD_IN);

	it('keeps a hill that is less than half of a longer climb apart, even at one top', () => {
		const groups = assignClimbGroups(
			[{ id: 'b', polyline: longLeadIn }],
			[{ id: 'a', polyline: north(HOME, 800), groupId: 'g' }]
		);
		expect(groups.get('b')).toBe('b');
	});

	/** Whether 600 m of a 1 km climb groups with it, by which end they share and their gains. */
	const joins = (
		end: 'top' | 'foot',
		gain: number,
		options: Readonly<{ faint?: boolean; match?: typeof CLIMB_MATCH }> = {}
	) => {
		const index = createClimbIndex(options.match);
		index.add({ id: 'a', trackId: 'stored', groupId: 'g', polyline: north(HOME, 1_000), gain: 50 });
		const from = end === 'top' ? { lat: HOME.lat + 400 * DEG, lng: HOME.lng } : HOME;
		const climb = { polyline: north(from, 600), gain, faint: options.faint };
		return index.group([climb], 'fresh').groups[0] !== null;
	};

	it('groups an ascent joined partway up when it still climbs half the hill', () => {
		expect(joins('top', 30)).toBe(true);
		// The wall was skipped: only its gentle end was ridden.
		expect(joins('top', 20)).toBe(false);
	});

	it('groups at a shared foot only when nearly all the climbing was done', () => {
		// The other ride kept a flat run-out.
		expect(joins('foot', 46)).toBe(true);
		// The rider turned off halfway up.
		expect(joins('foot', 30)).toBe(false);
	});

	it('asks the closer gain of a faint climb at either end', () => {
		expect(joins('top', 30, { faint: true })).toBe(false);
		expect(joins('top', 40, { faint: true })).toBe(true);
	});

	it('groups by the shared end, not by the mutual rule', () => {
		const strict = { ...CLIMB_MATCH, minSharedEndOverlap: CLIMB_MATCH.minOverlap };
		expect(joins('top', 40, { match: strict })).toBe(false);
		expect(joins('top', 40)).toBe(true);
	});
});
