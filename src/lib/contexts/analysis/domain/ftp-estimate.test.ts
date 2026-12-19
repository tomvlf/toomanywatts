// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import {
	estimateFtpHistory,
	ftpEstimateChanges,
	raiseFtp,
	suggestFtpHistory,
	type TwentyMinuteEffort
} from './ftp-estimate';
import type { ThresholdEntry } from './thresholds';

const at = (date: string) => Date.parse(`${date}T09:00:00Z`);
const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const effort = (id: string, date: string, watts: number | null): TwentyMinuteEffort => ({
	recordingId: id,
	at: at(date),
	watts
});
const entry = (date: string, ftp: number | null, hr: number | null = null): ThresholdEntry => ({
	id: `ride:${date}`,
	sport: 'ride',
	effectiveFrom: day(date),
	ftp,
	paceSeconds: null,
	hr,
	enteredAt: 0
});

describe('suggestFtpHistory', () => {
	it('dates 95% of the best 20 minutes in the trailing 90 days to each month', () => {
		const suggestions = suggestFtpHistory(
			[
				effort('a', '2024-03-20', 200),
				effort('b', '2024-04-10', 260),
				effort('c', '2024-05-05', 180)
			],
			[]
		);
		expect(suggestions).toEqual([
			{
				effectiveFrom: day('2024-03-01'),
				ftp: 190,
				basis: { recordingId: 'a', at: at('2024-03-20'), watts: 200 }
			},
			{
				effectiveFrom: day('2024-04-01'),
				ftp: 247,
				basis: { recordingId: 'b', at: at('2024-04-10'), watts: 260 }
			}
		]);
	});

	it('lets an old best expire after 90 days and skips changes under 2%', () => {
		const suggestions = suggestFtpHistory(
			[
				effort('peak', '2024-01-15', 300),
				effort('flat', '2024-02-15', 296),
				effort('late', '2024-05-20', 200)
			],
			[]
		);
		// February repeats January within 2%; May no longer sees the January peak.
		expect(suggestions.map(({ effectiveFrom, ftp }) => [effectiveFrom, ftp])).toEqual([
			[day('2024-01-01'), 285],
			[day('2024-05-01'), 190]
		]);
	});

	it('never reaches the first typed FTP, and ignores entries without one', () => {
		const suggestions = suggestFtpHistory(
			[effort('a', '2024-01-10', 250), effort('b', '2024-03-10', 300)],
			[entry('2023-06-01', null, 170), entry('2024-02-15', 280)]
		);
		expect(suggestions).toEqual([
			{
				effectiveFrom: day('2024-01-01'),
				ftp: 238,
				basis: { recordingId: 'a', at: at('2024-01-10'), watts: 250 }
			}
		]);
	});

	it('proposes nothing without a usable 20-minute effort', () => {
		expect(suggestFtpHistory([], [])).toEqual([]);
		expect(suggestFtpHistory([effort('a', '2024-01-10', null)], [])).toEqual([]);
		// 95% of 20 W is under the 30 W floor Settings accepts.
		expect(suggestFtpHistory([effort('a', '2024-01-10', 20)], [])).toEqual([]);
		expect(suggestFtpHistory([effort('a', '2024-01-10', 250)], [entry('2023-01-01', 240)])).toEqual(
			[]
		);
	});
});

const estimated = (date: string, ftp: number | null, hr: number | null = null): ThresholdEntry => ({
	...entry(date, ftp, hr),
	ftpOrigin: 'estimate'
});

describe('raiseFtp', () => {
	it('raises only above the FTP in effect on the ride day', () => {
		const history = [entry('2024-01-01', 250)];
		expect(raiseFtp(effort('a', '2024-02-10', 270), history)).toEqual({
			effectiveFrom: day('2024-02-10'),
			ftp: 257,
			basis: { recordingId: 'a', at: at('2024-02-10'), watts: 270 }
		});
		// 95% of 263 W is 250 W: equal is not higher.
		expect(raiseFtp(effort('b', '2024-02-10', 263), history)).toBeNull();
		expect(raiseFtp(effort('c', '2024-02-10', null), history)).toBeNull();
		// Without any FTP yet, the first estimate is the current one.
		expect(raiseFtp(effort('d', '2024-02-10', 200), [])?.ftp).toBe(190);
	});
});

describe('estimateFtpHistory', () => {
	it('estimates monthly without a typed FTP, so the newest month is the current FTP', () => {
		const history = estimateFtpHistory(
			[effort('a', '2024-01-10', 300), effort('b', '2024-06-10', 260)],
			[]
		);
		expect(history.map(({ effectiveFrom, ftp }) => [effectiveFrom, ftp])).toEqual([
			[day('2024-01-01'), 285],
			[day('2024-06-01'), 247]
		]);
	});

	it('only raises from the first typed FTP on, and never on a typed date', () => {
		const history = estimateFtpHistory(
			[
				effort('before', '2024-01-10', 240),
				effort('easy', '2024-03-05', 200),
				effort('hard', '2024-03-08', 280),
				effort('harder', '2024-03-08', 290),
				effort('typed-day', '2024-05-01', 320),
				effort('below', '2024-06-01', 300)
			],
			// An earlier estimate is replaced, not treated as typed.
			[estimated('2023-12-01', 200), entry('2024-03-01', 250), entry('2024-05-01', 330)]
		);
		expect(history.map(({ effectiveFrom, ftp }) => [effectiveFrom, ftp])).toEqual([
			[day('2024-01-01'), 228],
			[day('2024-03-08'), 276]
		]);
	});
});

describe('ftpEstimateChanges', () => {
	const at = Date.parse('2026-12-14T08:00:00Z');
	const plan = (date: string, ftp: number) => ({
		effectiveFrom: day(date),
		ftp,
		basis: { recordingId: 'r', at: day(date), watts: ftp }
	});

	it('replaces the estimated history, keeping typed values and same-date thresholds', () => {
		const changes = ftpEstimateChanges(
			'ride',
			[plan('2024-01-01', 230), plan('2024-02-01', 240), plan('2024-03-01', 260)],
			[
				estimated('2024-01-01', 230),
				estimated('2023-11-01', 220),
				estimated('2023-12-01', 225, 170),
				entry('2024-02-01', null, 168),
				entry('2024-03-01', 250)
			],
			at,
			'replace'
		);
		expect(changes.remove).toEqual(['ride:2023-11-01']);
		expect(changes.save).toEqual([
			{ ...entry('2023-12-01', null, 170), enteredAt: at },
			{ ...estimated('2024-02-01', 240, 168), enteredAt: at }
		]);
		expect(changes.from).toBe(day('2023-11-01'));
	});

	it('keeps body weight and the other values\' origins when it rewrites an entry', () => {
		const marked = { paceOrigin: 'estimate', hrOrigin: 'estimate', weightKg: 71 } as const;
		const changes = ftpEstimateChanges(
			'ride',
			[plan('2024-02-01', 240)],
			[
				{ ...estimated('2023-12-01', 225, 170), ...marked },
				{ ...estimated('2024-01-01', 230), weightKg: 72 },
				{ ...entry('2024-02-01', null, 168), ...marked }
			],
			at,
			'replace'
		);
		expect(changes.remove).toEqual([]);
		expect(changes.save).toEqual([
			{ ...entry('2023-12-01', null, 170), ...marked, enteredAt: at },
			{ ...entry('2024-01-01', null), weightKg: 72, enteredAt: at },
			{ ...estimated('2024-02-01', 240, 168), ...marked, enteredAt: at }
		]);
	});

	it('only adds in add mode, and reports no change when nothing differs', () => {
		const history = [estimated('2024-01-01', 230)];
		expect(ftpEstimateChanges('ride', [plan('2024-04-02', 260)], history, at, 'add')).toEqual({
			save: [{ ...estimated('2024-04-02', 260), enteredAt: at }],
			remove: [],
			from: day('2024-04-02')
		});
		expect(ftpEstimateChanges('ride', [plan('2024-01-01', 230)], history, at, 'replace')).toEqual({
			save: [],
			remove: [],
			from: null
		});
	});
});
