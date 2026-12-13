// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	parseUtcDate,
	resolveThresholds,
	thresholdEntryId,
	type ThresholdEntry
} from './thresholds';

const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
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

describe('resolveThresholds', () => {
	const history = [
		entry('ride', '2026-01-01', { ftp: 240, hr: 170 }),
		entry('ride', '2026-03-01', { ftp: 255 }),
		entry('ride', '2026-06-01', { hr: 172 }),
		entry('run', '2026-02-01', { paceSeconds: 270, hr: 178 })
	];

	it('takes each value from the newest entry in effect, falling back past entries that omit it', () => {
		expect(resolveThresholds(history, 'ride', day('2026-07-10'))).toEqual({
			thresholds: { ftp: 255, hr: 172 },
			sources: ['ride:2026-06-01', 'ride:2026-03-01']
		});
		expect(resolveThresholds(history, 'ride', day('2026-04-01'))).toEqual({
			thresholds: { ftp: 255, hr: 170 },
			sources: ['ride:2026-03-01', 'ride:2026-01-01']
		});
	});

	it('applies an entry from the first moment of its UTC date', () => {
		expect(resolveThresholds(history, 'ride', day('2026-03-01')).thresholds.ftp).toBe(255);
		expect(resolveThresholds(history, 'ride', day('2026-03-01') - 1).thresholds.ftp).toBe(240);
	});

	it('never applies a later calibration to an earlier activity', () => {
		expect(resolveThresholds(history, 'ride', day('2025-12-31'))).toEqual({
			thresholds: {},
			sources: []
		});
	});

	it('keeps sports apart and treats legacy sport IDs as the same sport', () => {
		expect(resolveThresholds(history, 'run', day('2026-07-01')).thresholds).toEqual({
			paceSeconds: 270,
			hr: 178
		});
		expect(resolveThresholds(history, 'Ride', day('2026-02-01')).thresholds.ftp).toBe(240);
	});
});

describe('dates', () => {
	it('accepts only real calendar dates', () => {
		expect(parseUtcDate('2026-02-28')).toBe(day('2026-02-28'));
		expect(parseUtcDate('2026-02-30')).toBeNull();
		expect(parseUtcDate('2026-2-3')).toBeNull();
		expect(parseUtcDate('')).toBeNull();
	});

	it('builds one ID per sport and UTC date', () => {
		expect(thresholdEntryId('Ride', day('2026-02-28') + 5_000)).toBe('ride:2026-02-28');
	});
});
