// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { aerobicSignals, type AerobicHistory } from './aerobic-signals';

const day = 86_400_000;
const now = Date.parse('2026-12-19T12:00:00Z');
// Usual heart rate = 60 + 0.4 x watts.
const steady = (offset: number, watts = [150, 180, 210, 240]) =>
	watts.map((w) => ({ value: w, hr: 60 + 0.4 * w + offset }));
const activity = (
	id: string,
	daysAgo: number,
	offset: number,
	over: Partial<AerobicHistory> = {}
): AerobicHistory => ({
	recordingId: id,
	at: now - daysAgo * day,
	durationMinutes: 60,
	stretches: steady(offset),
	decoupling: null,
	...over
});

it('measures each activity against the line through the others and flags three raised in a row', () => {
	const signals = aerobicSignals(
		[
			activity('base-1', 40, 0),
			activity('base-2', 30, 0),
			activity('base-3', 20, 0),
			activity('hot-1', 3, 6),
			activity('hot-2', 2, 7),
			activity('hot-3', 1, 6)
		],
		now
	);
	expect(signals.offsets.map((o) => o.recordingId)).toEqual(['hot-3', 'hot-2', 'hot-1']);
	expect(signals.offsets.map((o) => o.bpm)).toEqual([6, 7, 6]);
	expect(signals.raised).toBe(true);
});

it('does not flag two raised activities, skips thin or out-of-range ones and old history', () => {
	const signals = aerobicSignals(
		[
			activity('base-1', 40, 0),
			activity('base-2', 30, 0),
			activity('base-3', 20, 0),
			activity('normal', 3, 0),
			activity('hot-1', 2, 8),
			activity('hot-2', 1, 8),
			// Two stretches, or efforts beyond the others' range, cannot be compared.
			activity('thin', 0.5, 9, { stretches: steady(9, [150, 180]) }),
			activity('beyond', 0.2, 9, { stretches: steady(9, [300, 320, 340]) }),
			activity('old', 120, 20)
		],
		now
	);
	const ids = signals.offsets.map((o) => o.recordingId);
	expect(ids).not.toContain('thin');
	expect(ids).not.toContain('beyond');
	expect(ids).not.toContain('old');
	expect(signals.raised).toBe(false);
	expect(aerobicSignals([activity('alone', 1, 0)], now).offsets).toEqual([]);
});

it('shows the decoupling of the newest long session against the 5% mark', () => {
	const signals = aerobicSignals(
		[
			activity('long-old', 10, 0, { durationMinutes: 150, decoupling: 7.04 }),
			activity('long-new', 4, 0, { durationMinutes: 95, decoupling: 3.26 }),
			activity('short', 1, 0, { durationMinutes: 45, decoupling: 1 }),
			activity('unknown', 2, 0, { durationMinutes: 120, decoupling: null })
		],
		now
	);
	expect(signals.decoupling).toEqual({
		recordingId: 'long-new',
		at: now - 4 * day,
		durationMinutes: 95,
		percent: 3.3,
		underMark: true
	});
	expect(aerobicSignals([], now)).toEqual({ offsets: [], raised: false, decoupling: null });
});
