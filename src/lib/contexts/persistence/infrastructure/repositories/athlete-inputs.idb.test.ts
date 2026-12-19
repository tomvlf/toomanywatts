// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { withTrainingDB } from '../db';
import {
	recordingCoverageRepository,
	sessionEffortWriter,
	thresholdHistoryRepository,
	wellnessRepository
} from './athlete-inputs.idb';

afterEach(async () => deleteDB('tmw'));

it('replaces a same-day wellness check-in and keeps one coverage declaration until withdrawn', async () => {
	const wellness = wellnessRepository();
	const first = { id: '2026-01-08', at: 1, sleep: 3, fatigue: 3, stress: 3, soreness: 3 };
	expect(await wellness.save(first)).toEqual(ok(undefined));
	expect(await wellness.save({ ...first, at: 2, soreness: 6 })).toEqual(ok(undefined));
	expect(await wellness.list()).toEqual([{ ...first, at: 2, soreness: 6 }]);

	const coverage = recordingCoverageRepository();
	expect(await coverage.get()).toEqual(ok(null));
	const declared = { id: 'recording-coverage' as const, since: 10, declaredAt: 20 };
	await coverage.save(declared);
	expect(await coverage.get()).toEqual(ok(declared));
	await coverage.clear();
	expect(await coverage.get()).toEqual(ok(null));
});

it('rates only an existing recording and preserves its other fields', async () => {
	await withTrainingDB((db) =>
		db.put('analysis.recordings', { id: 'ride', sport: 'ride', tss: 50 })
	);
	const writer = sessionEffortWriter();
	expect(await writer.rate('ride', 7)).toEqual(ok(true));
	expect(await writer.rate('missing', 7)).toEqual(ok(false));
	expect(await withTrainingDB((db) => db.get('analysis.recordings', 'ride'))).toEqual({
		id: 'ride',
		sport: 'ride',
		tss: 50,
		sessionRpe: 7
	});
	expect(await withTrainingDB((db) => db.getKey('analysis.recordings', 'missing'))).toBeUndefined();
});

it('replaces a same-date threshold entry and removes only an existing one', async () => {
	const thresholds = thresholdHistoryRepository();
	const entry = {
		id: 'ride:2026-03-01',
		sport: 'ride',
		effectiveFrom: Date.parse('2026-03-01T00:00:00Z'),
		ftp: 250,
		paceSeconds: null,
		hr: 170,
		enteredAt: 1
	};
	expect(await thresholds.save(entry)).toEqual(ok(undefined));
	expect(await thresholds.save({ ...entry, ftp: 255, enteredAt: 2 })).toEqual(ok(undefined));
	expect(await thresholds.list()).toEqual([{ ...entry, ftp: 255, enteredAt: 2 }]);
	expect(await thresholds.remove(entry.id)).toEqual(ok(true));
	expect(await thresholds.remove(entry.id)).toEqual(ok(false));
	expect(await thresholds.get(entry.id)).toBeUndefined();
});
