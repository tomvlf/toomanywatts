// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { thresholdUpdates, type DatedThreshold } from './thresholds';

const entry = (day: string, values: Partial<DatedThreshold>): DatedThreshold => ({
	day,
	ftp: null,
	paceSeconds: null,
	hr: null,
	weightKg: null,
	...values
});
const today = '2026-12-17';

describe('thresholdUpdates', () => {
	it('saves a new FTP from today and a weight from its own day', () => {
		const plan = thresholdUpdates(
			[entry('2026-06-01', { ftp: 250 })],
			72,
			{ ftp: 262.4, weight: { day: '2026-12-15', kg: 70.04 } },
			today
		);
		expect(plan.writes).toEqual([
			entry(today, { ftp: 262 }),
			entry('2026-12-15', { weightKg: 70 })
		]);
		expect(plan.ftp).toEqual({ kind: 'saved', value: 262, day: today });
		expect(plan.weight).toEqual({ kind: 'saved', value: 70, day: '2026-12-15' });
	});

	it('saves nothing when both values are already in effect', () => {
		const plan = thresholdUpdates(
			[entry('2026-06-01', { ftp: 262 }), entry('2026-12-20', { ftp: 300 })],
			70.04,
			{ ftp: 262, weight: { day: '2026-12-15', kg: 70 } },
			today
		);
		expect(plan).toEqual({
			writes: [],
			ftp: { kind: 'unchanged', value: 262 },
			weight: { kind: 'unchanged', value: 70 }
		});
	});

	it('keeps the athlete’s other values on that day and combines both into one entry', () => {
		const plan = thresholdUpdates(
			[entry(today, { hr: 172, ftp: 240 })],
			null,
			{ ftp: 255, weight: { day: today, kg: 68.5 } },
			today
		);
		expect(plan.writes).toEqual([entry(today, { hr: 172, ftp: 255, weightKg: 68.5 })]);
	});

	it('reports missing values and ignores a weighing after today', () => {
		expect(thresholdUpdates([], null, { ftp: null, weight: null }, today)).toEqual({
			writes: [],
			ftp: { kind: 'missing' },
			weight: { kind: 'missing' }
		});
		const late = thresholdUpdates(
			[],
			null,
			{ ftp: null, weight: { day: '2026-12-18', kg: 70 } },
			today
		);
		expect(late.writes).toEqual([]);
	});
});
