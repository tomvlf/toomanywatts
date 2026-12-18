// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { withTrainingDB } from '../db';
import { trackStartReader } from './track-starts.idb';

afterEach(async () => deleteDB('tmw'));

it('reads each track start from the identity index, skipping rows it never indexed', async () => {
	await withTrainingDB(async (db) => {
		await db.put('outdoor.tracks', {
			id: 'dated',
			sport: 'ride',
			startedAt: 50_000,
			status: 'saved',
			segments: [{ poly: '!!!', at: [0], paused: [0] }]
		});
		// An older row without a start time or sport has no identity, so it is not in the index.
		await db.put('outdoor.tracks', { id: 'legacy', points: [] });
		// A zero start is no date at all.
		await db.put('outdoor.tracks', {
			id: 'undated',
			sport: 'ride',
			startedAt: 0,
			status: 'saved',
			segments: []
		});
	});
	expect(await trackStartReader().starts()).toEqual(ok(new Map([['dated', 50_000]])));
});

it('reads an empty store as no start times', async () => {
	expect(await trackStartReader().starts()).toEqual(ok(new Map()));
});
