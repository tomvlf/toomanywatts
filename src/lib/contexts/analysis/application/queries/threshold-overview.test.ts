// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryRecordingRepository, MemoryThresholdHistoryRepository } from '../../domain/memory';
import type { Recording } from '../../domain/model';
import type { ThresholdEntry } from '../../domain/thresholds';
import { previewThresholdEntry, readThresholdOverview } from './threshold-overview';

const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const now = Date.parse('2026-12-14T10:00:00Z');
const clock = fixedClock(now);

const entry = (
	sport: string,
	date: string,
	values: Partial<Pick<ThresholdEntry, 'ftp' | 'paceSeconds' | 'hr'>>
): ThresholdEntry => ({
	id: `${sport}:${date}`,
	sport,
	effectiveFrom: day(date),
	ftp: null,
	paceSeconds: null,
	hr: null,
	enteredAt: 0,
	...values
});

const ride = (
	id: string,
	at: string,
	twentyMinutes: number | null,
	extra: Partial<Recording> = {}
): Recording => ({
	id,
	sport: 'ride',
	recordedAt: Date.parse(at),
	...(twentyMinutes !== null && {
		performance: {
			tss: null,
			loadMethod: 'powerTSS',
			powerCurve: [{ seconds: 1200, value: twentyMinutes }]
		}
	}),
	...extra
});

it('shows the thresholds in effect and what the last 90 days of rides support', async () => {
	const thresholds = new MemoryThresholdHistoryRepository([
		entry('ride', '2026-06-01', { ftp: 280, hr: 170 })
	]);
	const recordings = new MemoryRecordingRepository([
		ride('a', '2026-11-02T08:00:00Z', 260),
		ride('b', '2026-11-20T08:00:00Z', 250),
		// Older than 90 days, a simulation and an undated ride never count.
		ride('c', '2026-08-01T08:00:00Z', 330),
		ride('d', '2026-12-01T08:00:00Z', 400, { simulated: true }),
		ride('e', '2026-12-01T08:00:00Z', 400, { recordedAt: null })
	]);
	const result = await readThresholdOverview(thresholds, recordings, clock)('ride');
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value).toMatchObject({
		sport: 'ride',
		unit: 'watts',
		usesHr: true,
		primary: { field: 'ftp', value: 280, ageDays: 196, stale: true, earlier: 280 },
		hr: { value: 170 },
		// 95% of 260 W, after the FTP entry, so dated on that ride.
		suggestion: { value: 247, effectiveFrom: day('2026-11-02'), comparison: 'weaker' }
	});
});

it('suggests threshold heart rate from the best 20 minutes and calls it higher or lower', async () => {
	const withHr = (id: string, at: string, bpm: number) =>
		ride(id, at, null, {
			performance: { tss: null, loadMethod: 'hrTSS', hrCurve: [{ seconds: 1200, value: bpm }] }
		});
	const recordings = new MemoryRecordingRepository([withHr('a', '2026-11-10T08:00:00Z', 180)]);
	const read = (hr: number) =>
		readThresholdOverview(
			new MemoryThresholdHistoryRepository([entry('ride', '2026-06-01', { hr })]),
			recordings,
			clock
		)('ride');
	// 95% of 180 bpm is 171: no FTP, so heart rate at FTP cannot be read and the best 20 minutes is used.
	expect(await read(160)).toMatchObject({
		ok: true,
		value: { hrSuggestion: { value: 171, comparison: 'higher' } }
	});
	expect(await read(180)).toMatchObject({
		ok: true,
		value: { hrSuggestion: { comparison: 'lower' } }
	});
	expect(await read(170)).toMatchObject({
		ok: true,
		value: { hrSuggestion: { comparison: 'similar' } }
	});
});

it('has no suggestion without a 20-minute effort and no facts without entries', async () => {
	const result = await readThresholdOverview(
		new MemoryThresholdHistoryRepository(),
		new MemoryRecordingRepository([ride('a', '2026-11-02T08:00:00Z', null)]),
		clock
	)('ride');
	expect(result).toMatchObject({ ok: true, value: { primary: null, hr: null, suggestion: null } });
});

it('rejects an unknown sport', async () => {
	const result = await readThresholdOverview(
		new MemoryThresholdHistoryRepository(),
		new MemoryRecordingRepository(),
		clock
	)('curling');
	expect(result.ok).toBe(false);
});

it('previews a save: the entry it replaces, the newer entry, rescored activities and zones', async () => {
	const thresholds = new MemoryThresholdHistoryRepository([
		entry('ride', '2026-06-01', { ftp: 250, hr: 170 }),
		entry('ride', '2026-11-01', { ftp: 260 }),
		entry('run', '2026-06-01', { paceSeconds: 270 })
	]);
	const recordings = new MemoryRecordingRepository([
		ride('a', '2026-06-10T08:00:00Z', null),
		ride('b', '2026-07-10T08:00:00Z', null),
		ride('c', '2026-07-11T08:00:00Z', null, {
			analysis: { version: 1, analyzedAt: 0, thresholdSource: 'session', thresholdEntryIds: [] }
		}),
		ride('d', '2026-07-12T08:00:00Z', null, { simulated: true }),
		{ id: 'r', sport: 'run', recordedAt: Date.parse('2026-07-10T08:00:00Z') }
	]);
	const preview = previewThresholdEntry(thresholds, recordings, clock);
	const result = await preview({
		sport: 'ride',
		effectiveFrom: '2026-06-01',
		ftp: 240,
		paceSeconds: null,
		hr: null
	});
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value.replaces).toMatchObject({ ftp: 250, hr: 170 });
	expect(result.value.nextFrom).toBe(day('2026-11-01'));
	// Rides a and b; c keeps its cockpit thresholds, d is simulated, r is a run.
	expect(result.value.rescored).toBe(2);
	// Today the newer 260 W entry applies either way; replacing the June entry drops its HR.
	expect(result.value.before.power?.threshold).toBe(260);
	expect(result.value.after.power?.threshold).toBe(260);
	expect(result.value.before.heartRate?.threshold).toBe(170);
	expect(result.value.after.heartRate).toBeNull();

	// A weight in between does not end the FTP.
	await thresholds.save({
		id: 'ride:2026-07-01',
		sport: 'ride',
		effectiveFrom: day('2026-07-01'),
		ftp: null,
		paceSeconds: null,
		hr: null,
		weightKg: 71,
		enteredAt: 0
	});
	const between = await preview({
		sport: 'ride',
		effectiveFrom: '2026-06-01',
		ftp: 240,
		paceSeconds: null,
		hr: null
	});
	expect(between).toMatchObject({ ok: true, value: { nextFrom: day('2026-11-01') } });

	const latest = await preview({
		sport: 'ride',
		effectiveFrom: '2026-12-01',
		ftp: 270,
		paceSeconds: null,
		hr: null
	});
	expect(latest).toMatchObject({
		ok: true,
		value: { replaces: null, nextFrom: null, rescored: 0, after: { power: { threshold: 270 } } }
	});
});

it('previews with the same checks as saving', async () => {
	const preview = previewThresholdEntry(
		new MemoryThresholdHistoryRepository(),
		new MemoryRecordingRepository(),
		clock
	);
	const base = {
		sport: 'ride',
		effectiveFrom: '2026-12-01',
		ftp: 250,
		paceSeconds: null,
		hr: null
	};
	expect(await preview({ ...base, effectiveFrom: '2026-12-15' })).toEqual({
		ok: false,
		error: 'Choose today or an earlier date.'
	});
	expect(await preview({ ...base, ftp: 9000 })).toEqual({
		ok: false,
		error: 'FTP must be from 30 to 2500 W.'
	});
	expect((await preview({ ...base, ftp: null })).ok).toBe(false);
});
