// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { goalRouteReader } from './goal-route-reader';

const points = [
	{ d: 0, alt: 10, grade: 5 },
	{ d: 1000, alt: 60, grade: 5 },
	{ d: 2000, alt: 40, grade: -2 }
];
const sources: Parameters<typeof goalRouteReader>[0] = {
	routeProfile: async (routeId) => ok({ routeId, name: ' Lake ', lengthM: 2000, points }),
	activityProfile: async (activityId) =>
		ok({ activityId, name: 'Secret place', recordedAt: 1, lengthM: 2000, points }),
	longRides: async () =>
		ok([
			{ id: 'a', movingMinutes: 200, ftpWatts: 250, riderKg: 74 },
			{ id: 'b', movingMinutes: 190, ftpWatts: 240, riderKg: null }
		]),
	ftp: async () => ok(250),
	bodyWeight: async () => ok(80),
	bikeWeight: async () => ok(8)
};

it('hands over a road with its climbing, and the athlete of today', async () => {
	const reader = goalRouteReader(sources);
	expect(await reader.road('r')).toEqual(ok({ name: 'Lake', lengthM: 2000, climbedM: 50, points }));
	expect(await reader.rider()).toEqual(ok({ ftpWatts: 250, riderKg: 80, bikeKg: 8 }));
	expect(await reader.ridden('a')).toEqual(ok(points));
});

it("uses today's weight for a ride from before any weight, and leaves it out without one", async () => {
	const weights = async (reader: ReturnType<typeof goalRouteReader>) => {
		const rides = await reader.longRides(180);
		return rides.ok && rides.value.map(({ riderKg }) => riderKg);
	};
	expect(await weights(goalRouteReader(sources))).toEqual([74, 80]);
	expect(await weights(goalRouteReader({ ...sources, bodyWeight: async () => ok(null) }))).toEqual([
		74
	]);
});

it('passes on what went wrong', async () => {
	const failing = goalRouteReader({
		...sources,
		routeProfile: async () => err('This route is no longer stored.'),
		ftp: async () => err('locked')
	});
	expect(await failing.road('r')).toEqual(err('This route is no longer stored.'));
	expect(await failing.rider()).toEqual(err('Cannot read your FTP: locked'));
});
