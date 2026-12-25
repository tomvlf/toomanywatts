// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { MemoryRecordingRepository, MemoryThresholdHistoryRepository } from '../../domain/memory';
import {
	activityMinutes,
	localDay,
	periodItems,
	readActivityCalendar,
	type ActivityListItemDto
} from './activity-calendar';

it('lists summaries newest first, undated last, keeping missing values null', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'old', recordedAt: 1_000, durationMinutes: 30, tss: 20, samples: [] },
		{ id: 'undated', sport: 'run', recordedAt: null },
		{ id: 'new', sport: 'run', recordedAt: 5_000, loadMethod: 'rTSS', simulated: true },
		{ id: 'odd', sport: 'rowing', recordedAt: 3_000 }
	]);
	const result = await readActivityCalendar(repo)();
	expect(result.ok && result.value.map((item) => item.id)).toEqual([
		'new',
		'odd',
		'old',
		'undated'
	]);
	expect(result.ok && result.value[0]).toEqual({
		id: 'new',
		name: null,
		sport: 'run',
		sportLabel: 'Run',
		kind: null,
		kindLabel: 'Run',
		recordedAt: 5_000,
		durationMinutes: null,
		tss: null,
		loadMethod: 'rTSS',
		loadGap: null,
		simulated: true,
		distanceM: null,
		movingSeconds: null,
		elevationGainM: null,
		avgSpeedKmh: null,
		avgHr: null,
		avgPower: null,
		workKj: null,
		best5sWatts: null,
		best5sWattsPerKg: null
	});
	expect(result.ok && result.value[1].sportLabel).toBe('rowing');
	expect(result.ok && result.value[2]).toMatchObject({
		sport: 'ride',
		sportLabel: 'Ride',
		tss: 20
	});
	expect(result.ok && 'samples' in result.value[2]).toBe(false);
});

it('reports unreadable storage instead of an empty history', async () => {
	const repo = new MemoryRecordingRepository();
	vi.spyOn(repo, 'list').mockRejectedValue(Error('closed'));
	expect(await readActivityCalendar(repo)()).toEqual({
		ok: false,
		error: 'Cannot read activities: Error: closed'
	});
});

it('dates by the local calendar', () => {
	const time = new Date(2026, 11, 14, 23, 30).getTime();
	expect(localDay(time)).toBe('2026-12-14');
});

it('says why an analyzed activity has no load, and leaves unanalyzed ones pending', async () => {
	const analysis = (thresholdSource: 'session' | 'history' | 'none') => ({
		version: 1,
		analyzedAt: 0,
		thresholdSource,
		thresholdEntryIds: []
	});
	const performance = { tss: null, loadMethod: 'none' as const };
	const repo = new MemoryRecordingRepository([
		{ id: 'scored', recordedAt: 6, tss: 40, performance, analysis: analysis('none') },
		{ id: 'old', recordedAt: 5, tss: null, performance, analysis: analysis('none') },
		{ id: 'gps', recordedAt: 4, tss: null, analysis: analysis('history') },
		{ id: 'no-power', recordedAt: 3, tss: null, performance, analysis: analysis('history') },
		{ id: 'pending', recordedAt: 2, tss: null },
		{ id: 'sim', recordedAt: 1, simulated: true, performance, analysis: analysis('none') },
		{ id: 'rowing', sport: 'rowing', recordedAt: 0, performance, analysis: analysis('none') }
	]);
	const result = await readActivityCalendar(repo)();
	expect(result.ok && result.value.map(({ id, loadGap }) => [id, loadGap])).toEqual([
		['scored', null],
		['old', 'no-threshold'],
		['gps', 'no-samples'],
		['no-power', 'no-match'],
		['pending', null],
		['sim', null],
		['rowing', null]
	]);
});

it('lists the title, the stored measured totals and the best 5 s per kg of that day', async () => {
	const day = Date.parse('2026-05-16T08:00:00Z');
	const summary = {
		distanceM: 346_000,
		movingSeconds: 48_740,
		elevationGainM: 1097,
		avgSpeedKmh: 25.6,
		avgHr: 140,
		avgPower: 128,
		workKj: 6240,
		source: 'track' as const
	};
	const performance = {
		tss: 300,
		loadMethod: 'powerTSS' as const,
		powerCurve: [
			{ seconds: 1, value: 700 },
			{ seconds: 5, value: 666 }
		]
	};
	const repo = new MemoryRecordingRepository([
		{ id: 'long', name: ' Toertje ', kind: 'gravel', recordedAt: day, summary, performance },
		{ id: 'early', name: '  ', recordedAt: Date.parse('2025-01-01'), performance }
	]);
	const thresholds = new MemoryThresholdHistoryRepository([
		{
			id: 'ride:2026-01-01',
			sport: 'ride',
			effectiveFrom: Date.parse('2026-01-01'),
			ftp: 250,
			paceSeconds: null,
			hr: null,
			weightKg: 64.5,
			enteredAt: 0
		}
	]);
	const result = await readActivityCalendar(repo, { thresholds })();
	expect(result.ok && result.value[0]).toMatchObject({
		name: 'Toertje',
		kind: 'gravel',
		kindLabel: 'Gravel ride',
		distanceM: 346_000,
		movingSeconds: 48_740,
		elevationGainM: 1097,
		avgSpeedKmh: 25.6,
		avgHr: 140,
		avgPower: 128,
		workKj: 6240,
		best5sWatts: 666
	});
	expect(result.ok && result.value[0].best5sWattsPerKg).toBeCloseTo(10.33, 2);
	// Before any weighed entry the power stays, its per-kg value is unknown.
	expect(result.ok && result.value[1]).toMatchObject({
		name: null,
		best5sWatts: 666,
		best5sWattsPerKg: null
	});
});

const dto = (extra: Partial<ActivityListItemDto> = {}): ActivityListItemDto => ({
	id: 'x',
	name: null,
	sport: 'ride',
	sportLabel: 'Ride',
	kind: null,
	kindLabel: 'Ride',
	recordedAt: Date.parse('2026-06-15T12:00:00Z'),
	durationMinutes: null,
	tss: null,
	loadMethod: null,
	loadGap: null,
	simulated: false,
	distanceM: null,
	movingSeconds: null,
	elevationGainM: null,
	avgSpeedKmh: null,
	avgHr: null,
	avgPower: null,
	workKj: null,
	best5sWatts: null,
	best5sWattsPerKg: null,
	...extra
});

const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);

it('activityMinutes prefers moving time, falls back to duration, else null', () => {
	expect(activityMinutes(dto({ movingSeconds: 3600, durationMinutes: 90 }))).toBe(60);
	expect(activityMinutes(dto({ movingSeconds: null, durationMinutes: 45 }))).toBe(45);
	expect(activityMinutes(dto({ movingSeconds: null, durationMinutes: null }))).toBeNull();
});

it('periodItems keeps dated activities newest first, drops undated ones', () => {
	const items = [
		dto({ id: 'b', recordedAt: Date.parse('2026-06-14T12:00:00Z'), movingSeconds: 1800 }),
		dto({ id: 'undated', recordedAt: null }),
		dto({ id: 'a', recordedAt: Date.parse('2026-06-15T12:00:00Z'), durationMinutes: 30 }),
		dto({ id: 'c', recordedAt: Date.parse('2026-06-13T12:00:00Z'), simulated: true })
	];
	const result = periodItems(items, dayOf);
	expect(result.map((item) => item.id)).toEqual(['b', 'a', 'c']);
	expect(result[0]).toEqual({
		id: 'b',
		sport: 'ride',
		day: '2026-06-14',
		minutes: 30,
		simulated: false
	});
	expect(result[1].minutes).toBe(30);
	expect(result[2].simulated).toBe(true);
});

it('periodItems handles an activity just before and after local midnight', () => {
	const before = dto({ id: 'before', recordedAt: Date.parse('2026-06-14T23:59:59Z') });
	const after = dto({ id: 'after', recordedAt: Date.parse('2026-06-15T00:00:01Z') });
	const result = periodItems([after, before], dayOf);
	expect(result[0].day).toBe('2026-06-15');
	expect(result[1].day).toBe('2026-06-14');
});
