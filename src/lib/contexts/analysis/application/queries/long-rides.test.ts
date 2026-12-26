// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { RecordingSummary } from '../../domain/recording-summary';
import type { ThresholdEntry } from '../../domain/thresholds';
import { readLongRides } from './long-rides';

const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const entry = (date: string, values: Partial<ThresholdEntry>): ThresholdEntry => ({
	id: `ride:${date}`,
	sport: 'ride',
	effectiveFrom: day(date),
	ftp: null,
	paceSeconds: null,
	hr: null,
	enteredAt: 0,
	...values
});
const ride = (id: string, date: string, more: Partial<RecordingSummary> = {}) =>
	({
		id,
		sport: 'ride',
		recordedAt: day(date),
		trackId: `track-${id}`,
		durationMinutes: 300,
		summary: { movingSeconds: 240 * 60 },
		...more
	}) as RecordingSummary;
const query = (rows: RecordingSummary[], entries: ThresholdEntry[]) =>
	readLongRides({ summaries: async () => rows }, { list: async () => entries })(180);
const entries = [
	entry('2026-01-01', { ftp: 200 }),
	entry('2026-06-01', { ftp: 250, weightKg: 74 })
];

it('lists long outside rides, newest first, with the FTP and weight of their day', async () => {
	const result = await query([ride('spring', '2026-03-01'), ride('summer', '2026-07-01')], entries);
	expect(result).toEqual({
		ok: true,
		value: [
			{ id: 'summer', movingMinutes: 240, ftpWatts: 250, riderKg: 74 },
			{ id: 'spring', movingMinutes: 240, ftpWatts: 200, riderKg: null }
		]
	});
});

it('leaves out every ride that does not show how fast this athlete rides a road', async () => {
	const at = '2026-07-01';
	const result = await query(
		[
			ride('short', at, { summary: { movingSeconds: 179 * 60 } as RecordingSummary['summary'] }),
			ride('indoor', at, { kind: 'indoor' }),
			ride('motor', at, { kind: 'ebike' }),
			ride('simulated', at, { simulated: true }),
			ride('no-gps', at, { trackId: undefined }),
			ride('run', at, { sport: 'run' }),
			ride('undated', at, { recordedAt: undefined }),
			ride('before-ftp', '2025-07-01')
		],
		entries
	);
	expect(result).toEqual({ ok: true, value: [] });
});

it('reports a history that cannot be read', async () => {
	const failing = readLongRides(
		{ summaries: () => Promise.reject(new Error('locked')) },
		{ list: async () => [] }
	);
	expect(await failing(180)).toMatchObject({ ok: false });
});
