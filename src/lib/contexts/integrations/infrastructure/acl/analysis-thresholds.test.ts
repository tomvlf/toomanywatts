// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { analysisRideThresholds } from './analysis-thresholds';

const stored = {
	id: 'ride:2026-12-01',
	sport: 'ride',
	effectiveFrom: Date.parse('2026-12-01T00:00:00Z'),
	ftp: 250,
	paceSeconds: null,
	hr: 170,
	enteredAt: 0
};

it('reads ride entries as dated thresholds and saves through the Analysis command', async () => {
	const record = vi.fn(async () => ok(stored));
	const readBodyWeight = vi.fn(async () => ok(70));
	const thresholds = analysisRideThresholds({
		readHistory: async (sport) =>
			sport === 'ride' ? ok([stored, { ...stored, weightKg: 71 }]) : ok([]),
		readBodyWeight,
		record
	});
	expect(await thresholds.history()).toEqual(
		ok([
			{ day: '2026-12-01', ftp: 250, paceSeconds: null, hr: 170, weightKg: null },
			{ day: '2026-12-01', ftp: 250, paceSeconds: null, hr: 170, weightKg: 71 }
		])
	);
	expect(await thresholds.weightOn('2026-12-16')).toEqual(ok(70));
	expect(readBodyWeight).toHaveBeenCalledWith(Date.parse('2026-12-16T00:00:00Z'));
	const entry = { day: '2026-12-17', ftp: 265, paceSeconds: null, hr: 170, weightKg: null };
	expect(await thresholds.record(entry)).toEqual(ok(undefined));
	expect(record).toHaveBeenCalledWith({
		sport: 'ride',
		effectiveFrom: '2026-12-17',
		ftp: 265,
		paceSeconds: null,
		hr: 170,
		weightKg: null
	});
});

it('passes Analysis failures through', async () => {
	const thresholds = analysisRideThresholds({
		readHistory: async () => err('io'),
		readBodyWeight: async () => ok(null),
		record: async () => err('FTP must be from 30 to 2500 W.')
	});
	expect(await thresholds.history()).toEqual(err('io'));
	expect(
		await thresholds.record({ day: 'd', ftp: 1, paceSeconds: null, hr: null, weightKg: null })
	).toEqual(err('FTP must be from 30 to 2500 W.'));
});
