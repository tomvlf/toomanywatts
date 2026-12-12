// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { locationGateway } from './location';

type Fix = { at: number; lat: number; lng: number };

/** Scripted Web Geolocation double recording the options of every registration. */
function fakeGeolocation() {
	const watches: {
		options: PositionOptions | undefined;
		success: (position: GeolocationPosition) => void;
		failure: (error: GeolocationPositionError) => void;
	}[] = [];
	const clears: number[] = [];
	const position = (at: number, lat: number, lng: number) =>
		({
			timestamp: at,
			coords: { latitude: lat, longitude: lng, altitude: 12, accuracy: 5, speed: 3 }
		}) as GeolocationPosition;
	return {
		watches,
		clears,
		stub() {
			vi.stubGlobal('navigator', {
				geolocation: {
					getCurrentPosition: (
						success: (position: GeolocationPosition) => void,
						failure: (error: GeolocationPositionError) => void,
						options?: PositionOptions
					) => {
						watches.push({ options, success, failure });
					},
					watchPosition: (
						success: (position: GeolocationPosition) => void,
						failure: (error: GeolocationPositionError) => void,
						options?: PositionOptions
					) => {
						watches.push({ options, success, failure });
						return watches.length - 1;
					},
					clearWatch: (id: number) => clears.push(id)
				}
			});
		},
		position
	};
}

const error = (message: string) => ({ message }) as GeolocationPositionError;

it('locates once with low power and reports permission denials', async () => {
	const geo = fakeGeolocation();
	geo.stub();
	const located = locationGateway.locate();
	geo.watches[0].success(geo.position(0, 51.1, 3.7));
	expect(await located).toEqual(ok({ lat: 51.1, lng: 3.7 }));
	expect(geo.watches[0].options).toMatchObject({ enableHighAccuracy: false });
	const denied = locationGateway.locate();
	geo.watches[1].failure(error('User denied Geolocation'));
	expect(await denied).toEqual(err('User denied Geolocation'));
});

it('delivers roughly 1 Hz fixes and stops cleanly on demand', () => {
	const geo = fakeGeolocation();
	geo.stub();
	const fixes: Fix[] = [];
	expect(locationGateway.start((fix) => fix.ok && fixes.push(fix.value))).toEqual(ok(undefined));
	expect(geo.watches[0].options).toMatchObject({ enableHighAccuracy: false, maximumAge: 0 });
	geo.watches[0].success(geo.position(0, 51, 3));
	// A burst inside 900 ms is throttled away.
	geo.watches[0].success(geo.position(100, 51.0001, 3));
	geo.watches[0].success(geo.position(1000, 51.0002, 3));
	expect(fixes.map((fix) => fix.lat)).toEqual([51, 51.0002]);
	expect(fixes[1]).toMatchObject({ elevation: 12, accuracy: 5, speedMps: 3 });
	locationGateway.stop();
	expect(geo.clears).toEqual([0]);
	// No callback may run after stop; a late delivery must not resurrect the session.
	geo.watches[0].success(geo.position(2000, 51.0003, 3));
	expect(fixes).toHaveLength(2);
});

it('passes errors through and requests high accuracy only when navigating', () => {
	const geo = fakeGeolocation();
	geo.stub();
	const received: unknown[] = [];
	expect(locationGateway.start((fix) => received.push(fix), { highAccuracy: true })).toEqual(
		ok(undefined)
	);
	expect(geo.watches[0].options).toMatchObject({ enableHighAccuracy: true });
	geo.watches[0].failure(error('Timeout expired'));
	expect(received).toEqual([err('Timeout expired')]);
	// A second watch while one is active is refused instead of leaking the first.
	expect(locationGateway.start(() => {}).ok).toBe(false);
	locationGateway.stop();
	expect(locationGateway.start(() => {}).ok).toBe(true);
	locationGateway.stop();
});

it('reports missing browser geolocation instead of pretending a fix', async () => {
	vi.stubGlobal('navigator', {});
	const fixes: unknown[] = [];
	expect(locationGateway.start((fix) => fixes.push(fix))).toEqual(err('Location unavailable.'));
	expect(await locationGateway.locate()).toEqual(err('Location unavailable.'));
	locationGateway.stop();
});

it('admits a first fix delivered synchronously by the watch registration', () => {
	const fixes: Fix[] = [];
	// A watch may deliver its first fix before watchPosition returns; the id guard
	// must not throw on that delivery.
	vi.stubGlobal('navigator', {
		geolocation: {
			watchPosition: (success: (position: GeolocationPosition) => void) => {
				success({
					timestamp: 0,
					coords: { latitude: 51, longitude: 3, altitude: 12, accuracy: 5, speed: 3 }
				} as GeolocationPosition);
				return 7;
			},
			clearWatch: () => {}
		}
	});
	try {
		expect(locationGateway.start((fix) => fix.ok && fixes.push(fix.value))).toEqual(ok(undefined));
		expect(fixes.map((fix) => fix.lat)).toEqual([51]);
	} finally {
		locationGateway.stop();
		vi.unstubAllGlobals();
	}
});
