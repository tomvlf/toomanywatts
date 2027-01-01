// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, memoryReader, ok, type Result } from '$lib/shared-kernel/types';
import type { Observation } from '$lib/contexts/analysis/domain/model';
import { uploadSourceReader } from './upload-source';

const observation = { at: 1_000, power: 210, speedMps: 7, grade: 0.01, hr: 150, cadence: 88 };
const point = (at: number, elevation: number | null) => ({
	at,
	lat: 51,
	lng: 4,
	elevation,
	accuracy: 5,
	speedMps: 7,
	paused: false,
	grade: null
});
const track = {
	id: 't1',
	sport: 'ride',
	startedAt: 1_000,
	status: 'saved' as const,
	segments: [{ points: [point(1_000, 10), point(2_000, null)] }]
};

function reader(
	recordings: object[],
	samples: Result<readonly Observation[] | null> = ok([observation])
) {
	return uploadSourceReader({
		recordings: memoryReader(recordings as never[]),
		samples: { get: async () => samples },
		tracks: memoryReader([track])
	});
}

it('joins the recording, its samples and its track', async () => {
	const result = await reader([{ id: 'a', sport: 'ride', recordedAt: 1_000, trackId: 't1' }]).get(
		'a'
	);
	expect(result).toEqual(
		ok({
			id: 'a',
			sport: 'ride',
			startedAt: 1_000,
			simulated: false,
			typed: false,
			samples: [{ at: 1_000, power: 210, hr: 150, cadence: 88, speedMps: 7 }],
			positions: [
				{ at: 1_000, lat: 51, lng: 4, elevation: 10 },
				{ at: 2_000, lat: 51, lng: 4, elevation: null }
			]
		})
	);
});

it('uploads without positions when the track is gone, and marks simulated rides', async () => {
	const result = await reader([{ id: 'a', recordedAt: 5, trackId: 'gone', simulated: true }]).get(
		'a'
	);
	expect(result).toMatchObject({
		ok: true,
		value: { sport: 'ride', simulated: true, positions: [] }
	});
	const none = await reader([{ id: 'a', recordedAt: 5 }], ok(null)).get('a');
	expect(none).toMatchObject({ ok: true, value: { samples: [] } });
});

it('reports missing activities, start times and storage failures', async () => {
	expect(await reader([]).get('a')).toEqual(ok(null));
	expect(await reader([{ id: 'a', recordedAt: 1, typed: true }]).get('a')).toEqual(
		err('Typed activities are not uploaded.')
	);
	expect((await reader([{ id: 'a', recordedAt: null }]).get('a')).ok).toBe(false);
	expect(await reader([{ id: 'a', recordedAt: 1 }], err('io')).get('a')).toEqual(err('io'));
	const broken = uploadSourceReader({
		recordings: { get: () => Promise.reject(new Error('closed')) },
		samples: { get: async () => ok(null) },
		tracks: memoryReader([])
	});
	expect((await broken.get('a')).ok).toBe(false);
});
