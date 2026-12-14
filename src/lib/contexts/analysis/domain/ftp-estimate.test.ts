// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { suggestFtpHistory, type TwentyMinuteEffort } from './ftp-estimate';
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
