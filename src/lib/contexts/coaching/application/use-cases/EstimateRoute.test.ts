// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { ProfilePoint } from '$lib/shared-kernel/elevation-profile';
import { MemoryGoalRouteReader } from '../../domain/goal-memory';
import { routeMinutes, routeRequirement } from '../../domain/services/route-goal';
import { EstimateRoute } from './EstimateRoute';

/** A road that climbs evenly at this many percent. */
const roadOf = (km: number, grade: number): ProfilePoint[] =>
	Array.from({ length: km * 10 + 1 }, (_, i) => ({ d: i * 100, alt: i * grade, grade }));
const rider = { ftpWatts: 220, riderKg: 75, bikeKg: 9 };
const minutesOf = (points: ProfilePoint[]) => {
	const minutes = routeMinutes(points, rider);
	if (!minutes.ok) throw new Error(minutes.error);
	return minutes.value;
};
const hills = roadOf(120, 1);
const flat = roadOf(100, 0);
const stored = {
	name: 'Round the lake',
	lengthM: 120_000,
	climbedM: 1200,
	points: hills
};
/** A past ride that took this many times the plain estimate; null for one without heights. */
const past = (id: string, times: number | null) => ({
	id,
	ftpWatts: 220,
	riderKg: 75,
	movingMinutes: minutesOf(flat) * (times ?? 1),
	...(times !== null && { points: flat })
});
const setup = (
	rides: ReturnType<typeof past>[] = [],
	today: { ftpWatts: number | null; riderKg: number | null; bikeKg: number } = rider
) => {
	const reader = new MemoryGoalRouteReader({ roads: { lake: stored }, rider: today, rides });
	const estimate = EstimateRoute(reader);
	const minutes = async () => {
		const result = await estimate('lake');
		if (!result.ok) throw new Error(result.error);
		return result.value.goal?.estimatedMinutes;
	};
	return { reader, estimate, minutes };
};

describe('EstimateRoute', () => {
	it('gives the time and what to train for, without any place', async () => {
		const result = await setup().estimate('lake');
		const estimatedMinutes = Math.round(minutesOf(hills));
		expect(result).toEqual({
			ok: true,
			value: {
				road: { name: 'Round the lake', lengthM: 120_000, climbedM: 1200 },
				missing: [],
				goal: {
					routeId: 'lake',
					name: 'Round the lake',
					lengthM: 120_000,
					climbedM: 1200,
					estimatedMinutes,
					required: routeRequirement(estimatedMinutes)
				}
			}
		});
	});

	it('corrects the time with how long the last long rides really took', async () => {
		const plain = minutesOf(hills);
		expect(await setup([past('a', 1.2), past('b', 1.3), past('c', 1.1)]).minutes()).toBe(
			Math.round(plain * 1.2)
		);
		// Two rides say too little.
		expect(await setup([past('a', 1.2), past('b', 1.3)]).minutes()).toBe(Math.round(plain));
	});

	it('looks at the ten newest rides with heights only', async () => {
		const rides = [
			past('flat-file', null),
			...Array.from({ length: 10 }, (_, i) => past(`new-${i}`, 1.2)),
			...Array.from({ length: 10 }, (_, i) => past(`old-${i}`, 2))
		];
		const { reader, minutes } = setup(rides);
		expect(await minutes()).toBe(Math.round(minutesOf(hills) * 1.2));
		expect(reader.reads).toBe(11);
	});

	it('opens no more than twenty rides, and none twice', async () => {
		const { reader, minutes } = setup(Array.from({ length: 40 }, (_, i) => past(`r-${i}`, null)));
		await minutes();
		await minutes();
		expect(reader.reads).toBe(20);
	});

	it('makes no estimate without a weight or an FTP, and says which is missing', async () => {
		const missing = async (today: Parameters<typeof setup>[1]) => {
			const result = await setup([], today).estimate('lake');
			return result.ok && [result.value.goal, result.value.missing];
		};
		expect(await missing({ ...rider, ftpWatts: null })).toEqual([null, ['ftp']]);
		expect(await missing({ ...rider, riderKg: null })).toEqual([null, ['weight']]);
		expect(await missing({ ...rider, ftpWatts: null, riderKg: null })).toEqual([
			null,
			['ftp', 'weight']
		]);
	});

	it('says so when the route is gone', async () => {
		expect(await setup().estimate('gone')).toEqual({
			ok: false,
			error: 'This route is no longer stored.'
		});
	});
});
