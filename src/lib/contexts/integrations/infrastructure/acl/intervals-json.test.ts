// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { parseAthlete, parseUploadReceipt, parseWellness } from './intervals-json';

it('reads the athlete and treats a blank name as missing', () => {
	expect(parseAthlete({ id: 'i42', name: ' Tom ' })).toEqual(ok({ id: 'i42', name: 'Tom' }));
	expect(parseAthlete({ id: 42, name: '' })).toEqual(ok({ id: '42', name: null }));
	expect(parseAthlete({ name: 'x' }).ok).toBe(false);
	expect(parseAthlete([]).ok).toBe(false);
	expect(parseAthlete({ id: 1.5 }).ok).toBe(false);
});

it('reads the created activity ID and whether it was new', () => {
	expect(parseUploadReceipt(201, { id: 'u', activities: [{ id: 'a7' }] })).toEqual(
		ok({ remoteId: 'a7', created: true })
	);
	expect(parseUploadReceipt(200, { id: 'u1' })).toEqual(ok({ remoteId: 'u1', created: false }));
	expect(parseUploadReceipt(200, { activities: [] })).toEqual(
		ok({ remoteId: null, created: false })
	);
	expect(parseUploadReceipt(201, null).ok).toBe(false);
});

it('keeps listed activities with an ID and a start, and nulls what is missing', async () => {
	const { parseActivities } = await import('./intervals-json');
	expect(
		parseActivities([
			{
				id: 'i5',
				start_date_local: '2026-12-01T08:00:00',
				type: 'Ride',
				name: 'Loop',
				external_id: 'garmin:1',
				source: 'GARMIN_CONNECT',
				file_type: 'fit'
			},
			{ id: '9', source: 'STRAVA', start_date_local: '2026-12-02T08:00:00', name: ' ' },
			{ id: 'no-start' },
			7
		])
	).toEqual(
		ok([
			{
				id: 'i5',
				startLocal: '2026-12-01T08:00:00',
				type: 'Ride',
				name: 'Loop',
				externalId: 'garmin:1',
				source: 'GARMIN_CONNECT',
				fileType: 'fit'
			},
			{
				id: '9',
				startLocal: '2026-12-02T08:00:00',
				type: null,
				name: null,
				externalId: null,
				source: 'STRAVA',
				fileType: null
			}
		])
	);
	expect(parseActivities({}).ok).toBe(false);
});

it('reads planned workouts, nulling missing numbers and dropping undated rows', async () => {
	const { parsePlannedWorkouts } = await import('./intervals-json');
	expect(
		parsePlannedWorkouts([
			{
				id: 812,
				start_date_local: '2026-12-18T00:00:00',
				name: 'VO2 5x4',
				type: 'Ride',
				moving_time: 3600,
				icu_training_load: 82,
				external_id: 'toomanywatts:plan:p1:session:s1',
				description: 'coach session'
			},
			{ id: 9, start_date_local: '2026-12-19T00:00:00', moving_time: -1 },
			{ id: 10, start_date_local: 'soon' },
			{ name: 'no id' }
		])
	).toEqual(
		ok([
			{
				id: '812',
				day: '2026-12-18',
				name: 'VO2 5x4',
				type: 'Ride',
				movingSeconds: 3600,
				load: 82,
				externalId: 'toomanywatts:plan:p1:session:s1',
				description: 'coach session'
			},
			{
				id: '9',
				day: '2026-12-19',
				name: 'Workout',
				type: null,
				movingSeconds: null,
				load: null,
				externalId: null,
				description: null
			}
		])
	);
	expect(parsePlannedWorkouts({}).ok).toBe(false);
});

it('reads the Ride FTP and the newest weighing', async () => {
	const { parseRideFtp, parseLatestWeight } = await import('./intervals-json');
	expect(
		parseRideFtp([
			{ types: ['Run'], ftp: 300 },
			{ types: ['Ride', 'VirtualRide'], ftp: 265 }
		])
	).toEqual(ok(265));
	expect(parseRideFtp([{ types: ['Ride'], ftp: 0 }])).toEqual(ok(null));
	expect(parseRideFtp([null, { types: 'Ride' }])).toEqual(ok(null));
	expect(parseRideFtp({}).ok).toBe(false);
	expect(
		parseLatestWeight([
			{ id: '2026-12-10', weight: 71 },
			{ id: '2026-12-16', weight: 70.5 },
			{ id: '2026-12-17', weight: null },
			{ id: '2026-12-12', weight: 72 },
			{ id: 'x', weight: 1 }
		])
	).toEqual(ok({ day: '2026-12-16', kg: 70.5 }));
	expect(parseLatestWeight([])).toEqual(ok(null));
	expect(parseLatestWeight(null).ok).toBe(false);
});

it('reads every weighing and drops rows without a day or a weight', async () => {
	const { parseWeights } = await import('./intervals-json');
	expect(
		parseWeights([
			{ id: '2026-12-10', weight: 71 },
			{ id: '2026-12-11', weight: null },
			{ id: '2026-12-12', weight: 0 },
			{ id: '2026-12-13', weight: '70' },
			{ id: 'x', weight: 70 },
			null,
			{ id: '2025-01-02', weight: 74.25 }
		])
	).toEqual(
		ok([
			{ day: '2026-12-10', kg: 71 },
			{ day: '2025-01-02', kg: 74.25 }
		])
	);
	expect(parseWeights({}).ok).toBe(false);
});

describe('parseWellness', () => {
	it('keeps the objective overnight numbers per day and never a subjective field', () => {
		expect(
			parseWellness([
				{
					id: '2026-12-19',
					restingHR: 48,
					hrv: 62.4,
					sleepSecs: 27000,
					sleepScore: 81,
					soreness: 3,
					fatigue: 2
				},
				{ id: '2026-12-18', restingHR: '50', hrv: null },
				{ id: 'not-a-day', restingHR: 50 },
				{ id: '2026-12-17', restingHR: 51 },
				'noise'
			])
		).toEqual(
			ok([
				{ day: '2026-12-19', restingHr: 48, hrv: 62.4, sleepSeconds: 27000, sleepScore: 81 },
				{ day: '2026-12-17', restingHr: 51, hrv: null, sleepSeconds: null, sleepScore: null }
			])
		);
		expect(parseWellness({}).ok).toBe(false);
	});
});
