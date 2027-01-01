// SPDX-License-Identifier: Apache-2.0

import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import type { Recording } from '../../../analysis/application/dto';
import { withTrainingDB } from '../db';
import { typedSwimWriter } from './typed-swim.idb';

afterEach(async () => deleteDB('tmw'));

const recording: Recording = {
	id: 'typed-swim-1',
	typed: true,
	sport: 'swim',
	recordedAt: Date.parse('2027-01-01T10:00:00Z'),
	durationMinutes: 30,
	tss: null,
	loadMethod: 'none',
	sessionRpe: 6,
	summary: {
		distanceM: 2000,
		movingSeconds: 1800,
		elevationGainM: null,
		avgSpeedKmh: 4,
		avgHr: null,
		avgPower: null,
		workKj: null,
		source: 'typed'
	}
};

it('stores a typed swim with the imported recordings and its list summary', async () => {
	expect(await typedSwimWriter().save(recording)).toEqual(ok(undefined));
	expect(await withTrainingDB((db) => db.get('analysis.recordings', 'typed-swim-1'))).toEqual(
		recording
	);
	const summaries = await withTrainingDB((db) => db.getAll('analysis.digests'));
	expect(summaries).toMatchObject([
		{
			id: 'recordings:2027-01',
			rows: [{ id: 'typed-swim-1', typed: true, tss: null, sessionRpe: 6 }]
		}
	]);
	expect((await typedSwimWriter().save(recording)).ok).toBe(false);
});

it('refuses to write another kind of recording through the typed-swim port', async () => {
	expect(
		await typedSwimWriter().save({ ...recording, typed: undefined, sport: 'ride' })
	).toMatchObject({
		ok: false
	});
	expect((await typedSwimWriter().save({ ...recording, id: 'another' })).ok).toBe(false);
	expect(await withTrainingDB((db) => db.count('analysis.recordings'))).toBe(0);
});
