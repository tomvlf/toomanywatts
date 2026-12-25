// SPDX-License-Identifier: Apache-2.0
import { deleteDB } from 'idb';
import { afterEach, expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { withTrainingDB } from '../db';
import {
	morningReadingRepository,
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

it('writes morning readings in one batch and replaces a day', async () => {
	const repo = morningReadingRepository();
	const day = (id: string, hrv: number) => ({
		id,
		source: 'intervals.icu' as const,
		at: 1,
		restingHr: 48,
		hrv,
		sleepSeconds: null,
		sleepScore: null
	});
	expect(await repo.saveAll([day('2026-12-17', 60), day('2026-12-18', 61)])).toEqual(ok(undefined));
	expect(await repo.saveAll([day('2026-12-18', 70)])).toEqual(ok(undefined));
	expect((await repo.list()).map((r) => [r.id, r.hrv])).toEqual([
		['2026-12-17', 60],
		['2026-12-18', 70]
	]);
	expect(await repo.get('2026-12-18')).toEqual(day('2026-12-18', 70));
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

it('rewrites several threshold entries in one transaction, all or none', async () => {
	const thresholds = thresholdHistoryRepository();
	const entry = (day: string, ftp: number) => ({
		id: `ride:${day}`,
		sport: 'ride',
		effectiveFrom: Date.parse(`${day}T00:00:00Z`),
		ftp,
		paceSeconds: null,
		hr: null,
		enteredAt: 1
	});
	const [first, second, third] = [
		entry('2026-04-01', 250),
		entry('2026-04-02', 255),
		entry('2026-04-03', 260)
	];
	await thresholds.save(first);
	await thresholds.save(second);
	const ids = [first.id, second.id, third.id];
	expect(
		await thresholds.update(ids, (stored, id) =>
			id === second.id ? null : { ...(stored ?? third), weightKg: 70 }
		)
	).toEqual(ok(2));
	expect(await thresholds.get(first.id)).toEqual({ ...first, weightKg: 70 });
	expect(await thresholds.get(second.id)).toEqual(second);
	expect(await thresholds.get(third.id)).toEqual({ ...third, weightKg: 70 });
	const failed = await thresholds.update(ids, (stored, id) => {
		if (id === third.id) throw new Error('broken');
		return { ...stored!, weightKg: 99 };
	});
	expect(failed.ok).toBe(false);
	expect((await thresholds.get(first.id))?.weightKg).toBe(70);
	for (const id of ids) await thresholds.remove(id);
});
