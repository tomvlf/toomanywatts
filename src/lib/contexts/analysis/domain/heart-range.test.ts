// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import {
	heartRange,
	highestHeartRate,
	restingHeartRate,
	scoredWithAnotherRange
} from './heart-range';
import type { MorningReading } from './morning';
import type { RecordingSummary } from './recording-summary';

const ride = (id: string, peakHr?: number, extra: Partial<RecordingSummary> = {}) =>
	({
		id,
		sport: 'ride',
		performance: { tss: 50, loadMethod: 'hrTSS', ...(peakHr && { peakHr }) },
		bestFiveSecondWatts: null,
		bestTwentyMinuteWatts: null,
		...extra
	}) as RecordingSummary;
const mornings = (count: number, restingHr: number | null, year = 2026): MorningReading[] =>
	Array.from({ length: count }, (_, index) => ({
		id: `${year}-01-${String(index + 1).padStart(2, '0')}`,
		source: 'intervals.icu',
		at: 0,
		restingHr,
		hrv: null,
		sleepSeconds: null,
		sleepScore: null
	}));

it('reads each heart limit on its own: 6 readings say nothing, 7 give a median', () => {
	expect(restingHeartRate(mornings(6, 48))).toBeNull();
	expect(restingHeartRate(mornings(7, 48))).toBe(48);
	expect(restingHeartRate(mornings(10, null))).toBeNull();
	expect(highestHeartRate([ride('a', 181)])).toBeNull();
	expect(highestHeartRate([ride('a', 181), ride('b', 183)])).toBe(181);
	expect(highestHeartRate([ride('a', 181), ride('b', 183), ride('c', 190)])).toBe(183);
	expect(highestHeartRate([ride('a', 181, { simulated: true }), ride('b', 183)])).toBeNull();
});

it('keeps heartRange null when the two limits contradict each other', () => {
	const rows = [ride('a', 181), ride('b', 183)];
	expect(heartRange(rows, mornings(10, 190))).toBeNull();
	expect(restingHeartRate(mornings(10, 190))).toBe(190);
	expect(highestHeartRate(rows)).toBe(181);
});

it('takes the median resting heart rate and the second highest peak', () => {
	const rows = [ride('a', 181), ride('b', 214), ride('c', 184), ride('d')];
	expect(heartRange(rows, mornings(10, 48))).toEqual({ resting: 48, max: 184 });
});

it('ignores simulations and impossible peaks', () => {
	const rows = [
		ride('a', 181),
		ride('b', 183),
		ride('fault', 236),
		ride('simulated', 199, { simulated: true })
	];
	expect(heartRange(rows, mornings(10, 48))?.max).toBe(181);
});

it('lets new readings replace old ones', () => {
	const rows = [ride('a', 181), ride('b', 183)];
	const old = Array.from({ length: 3 }, (_, i) => mornings(28, 60, 2020 + i)).flat();
	const recent = Array.from({ length: 3 }, (_, i) => mornings(28, 46, 2024 + i)).flat();
	expect(heartRange(rows, [...recent, ...old])?.resting).toBe(46);
});

it('is unknown without enough readings or peaks, never assumed', () => {
	const rows = [ride('a', 181), ride('b', 183)];
	expect(heartRange(rows, mornings(6, 48))).toBeNull();
	expect(heartRange(rows, mornings(10, null))).toBeNull();
	expect(heartRange([ride('a', 181)], mornings(10, 48))).toBeNull();
});

it('asks for a new score only when a heart rate score used a clearly different range', () => {
	const range = { resting: 48, max: 184 };
	const scored = (heartRange?: typeof range, loadMethod: 'hrTSS' | 'powerTSS' = 'hrTSS') =>
		ride('a', 181, {
			loadMethod,
			analysis: {
				version: 6,
				analyzedAt: 0,
				thresholdSource: 'history',
				thresholdEntryIds: [],
				...(heartRange && { heartRange })
			}
		});
	expect(scoredWithAnotherRange(scored(), range)).toBe(true);
	expect(scoredWithAnotherRange(scored({ resting: 53, max: 184 }), range)).toBe(true);
	expect(scoredWithAnotherRange(scored({ resting: 52, max: 188 }), range)).toBe(false);
	expect(scoredWithAnotherRange(scored(range), null)).toBe(true);
	expect(scoredWithAnotherRange(scored(), null)).toBe(false);
	expect(scoredWithAnotherRange(scored(undefined, 'powerTSS'), range)).toBe(false);
	expect(scoredWithAnotherRange(ride('unanalyzed', 181, { loadMethod: 'hrTSS' }), range)).toBe(
		false
	);
});
