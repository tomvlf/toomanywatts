// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { MemoryRecordingRepository, MemoryThresholdHistoryRepository } from '../../domain/memory';
import { readActivityDetail, readEarlierRides } from './activity-detail';

const day = 86_400_000;
const ftpEntry = {
	id: 'ride:2026-12-01',
	sport: 'ride',
	effectiveFrom: day,
	ftp: 250,
	paceSeconds: null,
	hr: null,
	enteredAt: day
};

function setup() {
	const recordings = new MemoryRecordingRepository([
		{ id: 'older', sport: 'run', recordedAt: day },
		{
			id: 'ride',
			sport: 'ride',
			recordedAt: 2 * day,
			durationMinutes: 61.25,
			tss: 47.83,
			zoneMinutesTotal: 60,
			z1z2Minutes: 30,
			z4plusMinutes: 18,
			z5plusMinutes: 5,
			analysis: {
				version: 21,
				analyzedAt: 3 * day,
				thresholdSource: 'history',
				thresholdEntryIds: [ftpEntry.id]
			}
		},
		{ id: 'newer', sport: 'ride', recordedAt: 4 * day },
		{ id: 'mystery', sport: 'kayak', recordedAt: 5 * day }
	]);
	const thresholds = new MemoryThresholdHistoryRepository([ftpEntry]);
	return { recordings, thresholds, read: readActivityDetail(recordings, thresholds) };
}

it('combines the stored summary, power bands, calculation notes and neighbours', async () => {
	const { read } = setup();
	const result = await read('ride');
	expect(result.ok).toBe(true);
	if (!result.ok) return;
	expect(result.value.sport?.label).toBe('Ride');
	expect(result.value.activeSeconds).toBe(3675);
	expect(result.value.powerBands?.bands.map((band) => band.minutes)).toEqual([30, 12, 13, 5]);
	expect(result.value.notes?.ftp).toEqual({ value: 250, effectiveFrom: day, estimated: false });
	expect(result.value.notesError).toBeNull();
	expect(result.value.older?.id).toBe('older');
	expect(result.value.newer?.id).toBe('newer');
	// IF = sqrt(47.83 / (61.25 / 60 x 100)) = 0.68: endurance, CR-10 3; 5 Z5+ minutes add nothing.
	expect(result.value.rpeGuess).toBe(3);
});

it('guesses at least 7 after ten measured minutes above 105% of threshold, and nothing without load', async () => {
	const recordings = new MemoryRecordingRepository([
		{
			id: 'hard',
			sport: 'run',
			recordedAt: day,
			durationMinutes: 60,
			performance: {
				tss: 49,
				loadMethod: 'rTSS',
				measuredHighZone: { seconds: 600, firstAt: day, lastAt: day + 600_000 }
			}
		},
		{ id: 'unknown', sport: 'run', recordedAt: day, durationMinutes: 60 }
	]);
	const read = readActivityDetail(recordings, new MemoryThresholdHistoryRepository());
	expect(await read('hard')).toMatchObject({ ok: true, value: { rpeGuess: 7 } });
	expect(await read('unknown')).toMatchObject({ ok: true, value: { rpeGuess: null } });
});

it('keeps unknown values null and an unknown sport by its stored ID', async () => {
	const { read } = setup();
	const result = await read('mystery');
	expect(result.ok && result.value).toMatchObject({
		sport: null,
		activeSeconds: null,
		powerBands: null,
		notes: { analysis: null },
		newer: null
	});
});

it('reports a missing activity and unreadable storage apart', async () => {
	const { read, recordings } = setup();
	expect(await read('missing')).toEqual({ ok: false, error: 'Activity not found.' });
	vi.spyOn(recordings, 'get').mockRejectedValue(Error('closed'));
	expect(await read('ride')).toMatchObject({ ok: false, error: expect.stringContaining('closed') });
});

it('still opens the activity when only the threshold history is unreadable', async () => {
	const { read, thresholds } = setup();
	vi.spyOn(thresholds, 'list').mockRejectedValue(Error('blocked'));
	const result = await read('ride');
	expect(result.ok && result.value.notes).toBeNull();
	expect(result.ok && result.value.notesError).toContain('blocked');
	// Session or missing thresholds never need the history.
	expect((await read('newer')).ok && thresholds.list).toHaveBeenCalledTimes(1);
});

it('lists earlier rides of the same workout among the candidates riding found', async () => {
	const { recordings } = setup();
	const read = readEarlierRides(recordings);
	expect(await read('newer', ['ride', 'older', 'mystery'])).toEqual({
		ok: true,
		value: [
			{ id: 'ride', recordedAt: 2 * day, activeSeconds: 3675, tss: 47.83 },
			{ id: 'older', recordedAt: day, activeSeconds: null, tss: null }
		]
	});
	expect(await read('newer', [])).toEqual({ ok: true, value: [] });
	expect(await read('gone', ['ride'])).toEqual({ ok: false, error: 'Activity not found.' });
	vi.spyOn(recordings, 'list').mockRejectedValueOnce(Error('blocked'));
	expect(await read('newer', ['ride'])).toMatchObject({
		ok: false,
		error: expect.stringContaining('blocked')
	});
});
