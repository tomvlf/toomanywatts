// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { findDoubles } from './doubles';
import { summarizeRecording } from './recording-summary';
import type { Recording } from './model';

const MINUTE = 60_000;
const at = (id: string, minute: number, length: number | null, extra: Partial<Recording> = {}) =>
	summarizeRecording({
		id,
		sport: 'ride',
		recordedAt: 1e12 + minute * MINUTE,
		durationMinutes: length,
		...extra
	});
const ids = (rows: Parameters<typeof findDoubles>[0]) =>
	findDoubles(rows).map((group) => group.map((row) => row.id));

it('finds the same start and sport, newest pair first, also a second apart or of unknown length', () => {
	expect(
		ids([
			at('b', 0, 60),
			at('a', 0, 60),
			at('d', 500, null),
			at('c', 500 + 1 / 60, null),
			at('alone', 900, 60)
		])
	).toEqual([
		['d', 'c'],
		['b', 'a']
	]);
});
it('finds one ride recorded by two devices, and keeps three copies together', () => {
	expect(ids([at('computer', 0, 120), at('phone', 5, 118), at('watch', 7, 110)])).toEqual([
		['computer', 'phone', 'watch']
	]);
});
it('leaves apart what follows, overlaps a little, is another sport, simulated or undated', () => {
	expect(
		ids([
			at('first', 0, 60),
			at('next', 50, 60),
			at('run', 0, 60, { sport: 'run' }),
			at('simulated', 0, 60, { simulated: true }),
			at('undated', 0, 60, { recordedAt: null })
		])
	).toEqual([]);
});
