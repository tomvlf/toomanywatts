// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { ThresholdEntry } from './thresholds';
import { suggestThreshold, thresholdFact, type ThresholdFact } from './threshold-review';

const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const now = Date.parse('2026-12-14T10:00:00Z');
const entry = (
	sport: string,
	date: string,
	values: Partial<Pick<ThresholdEntry, 'ftp' | 'paceSeconds' | 'hr' | 'ftpOrigin' | 'paceOrigin'>>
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

const history = [
	entry('ride', '2026-03-01', { ftp: 240, hr: 168 }),
	entry('ride', '2026-10-01', { ftp: 262, ftpOrigin: 'estimate' }),
	entry('ride', '2026-12-20', { ftp: 300 }),
	entry('run', '2026-11-01', { paceSeconds: 270 })
];

it('resolves each threshold to the entry in effect now, with its age, origin and earlier value', () => {
	expect(thresholdFact(history, 'ride', 'ftp', now)).toEqual({
		field: 'ftp',
		value: 262,
		since: day('2026-10-01'),
		origin: 'estimate',
		ageDays: 74,
		stale: false,
		// 90 days before 14 Dec is 15 Sep, when the March FTP applied.
		earlier: 240
	});
	// The heart rate comes from an older entry; a future entry never applies.
	expect(thresholdFact(history, 'ride', 'hr', now)).toMatchObject({
		value: 168,
		origin: 'typed',
		ageDays: 288,
		stale: true
	});
	expect(thresholdFact(history, 'run', 'paceSeconds', now)).toMatchObject({ earlier: null });
	expect(thresholdFact(history, 'run', 'hr', now)).toBeNull();
});

const fact = (field: ThresholdFact['field'], value: number, since: string): ThresholdFact => ({
	field,
	value,
	since: day(since),
	origin: 'typed',
	ageDays: 0,
	stale: false,
	earlier: null
});

it('compares an estimate in fitness terms, with a 2% band of similar', () => {
	const ftp = fact('ftp', 250, '2026-06-01');
	expect(suggestThreshold(ftp, { value: 260, basisFrom: day('2026-11-02') }, now)?.comparison).toBe(
		'stronger'
	);
	expect(suggestThreshold(ftp, { value: 240, basisFrom: day('2026-11-02') }, now)?.comparison).toBe(
		'weaker'
	);
	expect(suggestThreshold(ftp, { value: 254, basisFrom: day('2026-11-02') }, now)?.comparison).toBe(
		'similar'
	);
	// Fewer seconds per km is a faster, stronger threshold pace.
	const pace = fact('paceSeconds', 270, '2026-06-01');
	expect(
		suggestThreshold(pace, { value: 260, basisFrom: day('2026-11-02') }, now)?.comparison
	).toBe('stronger');
	expect(
		suggestThreshold(pace, { value: 280, basisFrom: day('2026-11-02') }, now)?.comparison
	).toBe('weaker');
});

it('dates a suggestion on its oldest effort only when that is after the current entry', () => {
	const ftp = fact('ftp', 250, '2026-10-01');
	expect(
		suggestThreshold(ftp, { value: 230, basisFrom: Date.parse('2026-11-02T18:00:00Z') }, now)
			?.effectiveFrom
	).toBe(day('2026-11-02'));
	// An effort before the current entry would be overruled by it, so it starts today.
	expect(
		suggestThreshold(ftp, { value: 230, basisFrom: day('2026-09-15') }, now)?.effectiveFrom
	).toBe(day('2026-12-14'));
	// Without a threshold it starts from the effort, never after today.
	expect(suggestThreshold(null, { value: 230, basisFrom: day('2026-09-15') }, now)).toEqual({
		value: 230,
		effectiveFrom: day('2026-09-15'),
		comparison: null
	});
});

it('suggests nothing without a usable estimate', () => {
	expect(suggestThreshold(null, null, now)).toBeNull();
	expect(suggestThreshold(null, { value: Number.NaN, basisFrom: now }, now)).toBeNull();
	expect(suggestThreshold(null, { value: 0, basisFrom: now }, now)).toBeNull();
});
