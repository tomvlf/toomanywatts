// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { calculationNotes, neighbours, powerBands } from './activity-detail';
import type { ThresholdEntry } from './thresholds';

const day = 86_400_000;

describe('powerBands', () => {
	it('splits the cumulative stored minutes into four disjoint bands', () => {
		const bands = powerBands({
			zoneMinutesTotal: 60,
			z1z2Minutes: 30,
			z4plusMinutes: 18,
			z5plusMinutes: 5
		});
		expect(bands?.totalMinutes).toBe(60);
		expect(bands?.bands.map((band) => [band.zone, band.minutes])).toEqual([
			['Z1-Z2', 30],
			['Z3', 12],
			['Z4', 13],
			['Z5+', 5]
		]);
		expect(bands?.bands.reduce((sum, band) => sum + band.minutes, 0)).toBe(60);
	});

	it('has no bands without a stored total or with a missing band, never zeros', () => {
		expect(powerBands({})).toBeNull();
		expect(powerBands({ zoneMinutesTotal: null, z1z2Minutes: null })).toBeNull();
		expect(
			powerBands({ zoneMinutesTotal: 10, z1z2Minutes: 10, z4plusMinutes: null, z5plusMinutes: 0 })
		).toBeNull();
	});

	it('keeps measured zero minutes and clamps rounding noise below zero', () => {
		const bands = powerBands({
			zoneMinutesTotal: 0.3,
			z1z2Minutes: 0.1,
			z4plusMinutes: 0.2,
			z5plusMinutes: 0.2
		});
		expect(bands?.bands.map((band) => band.minutes)).toEqual([0.1, 0, 0, 0.2]);
	});
});

describe('calculationNotes', () => {
	const entry = (overrides: Partial<ThresholdEntry>): ThresholdEntry => ({
		id: 'ride:2026-12-01',
		sport: 'ride',
		effectiveFrom: 10 * day,
		ftp: null,
		paceSeconds: null,
		hr: null,
		enteredAt: 10 * day,
		...overrides
	});
	const marker = (
		thresholdSource: 'session' | 'history' | 'none',
		thresholdEntryIds: string[] = []
	) => ({ version: 21, analyzedAt: 20 * day, thresholdSource, thresholdEntryIds });

	it('has no analysis and no thresholds before the background analysis ran', () => {
		const notes = calculationNotes({ sport: 'ride', recordedAt: 0 }, []);
		expect(notes.analysis).toBeNull();
		expect(notes.ftp.value).toBeNull();
	});

	it('reports session thresholds from the recording itself', () => {
		const notes = calculationNotes(
			{ sport: 'ride', recordedAt: 0, thresholds: { ftp: 250 }, analysis: marker('session') },
			[]
		);
		expect(notes.ftp).toEqual({ value: 250, effectiveFrom: null, estimated: false });
		expect(notes.hr.value).toBeNull();
	});

	it('resolves history thresholds from only the entries the marker names', () => {
		const history = [
			entry({ id: 'ride:a', effectiveFrom: 10 * day, ftp: 240, hr: 170, ftpOrigin: 'estimate' }),
			entry({ id: 'ride:b', effectiveFrom: 12 * day, ftp: 260 }),
			// A later calibration the analysis could not have used.
			entry({ id: 'ride:later', effectiveFrom: 30 * day, ftp: 300 })
		];
		const notes = calculationNotes(
			{ sport: 'ride', recordedAt: 15 * day, analysis: marker('history', ['ride:b', 'ride:a']) },
			history
		);
		expect(notes.ftp).toEqual({ value: 260, effectiveFrom: 12 * day, estimated: false });
		expect(notes.hr).toEqual({ value: 170, effectiveFrom: 10 * day, estimated: false });
		expect(notes.paceSeconds.value).toBeNull();
		expect(notes.missingEntries).toBe(0);
	});

	it('marks an estimated FTP and counts entries removed since the analysis', () => {
		const notes = calculationNotes(
			{ sport: 'ride', recordedAt: 15 * day, analysis: marker('history', ['ride:a', 'ride:gone']) },
			[entry({ id: 'ride:a', ftp: 240, ftpOrigin: 'estimate' })]
		);
		expect(notes.ftp.estimated).toBe(true);
		expect(notes.missingEntries).toBe(1);
	});

	it('uses no thresholds for an analysis that had none', () => {
		const notes = calculationNotes(
			{ sport: 'ride', recordedAt: 15 * day, thresholds: { ftp: 1 }, analysis: marker('none') },
			[entry({ ftp: 240 })]
		);
		expect(notes.ftp.value).toBeNull();
		expect(notes.analysis?.thresholdSource).toBe('none');
	});
});

describe('neighbours', () => {
	const rows = [
		{ id: 'b', recordedAt: 2 * day, sport: 'run' },
		{ id: 'a', recordedAt: day },
		{ id: 'undated', recordedAt: null },
		{ id: 'c', recordedAt: 3 * day },
		{ id: 'c2', recordedAt: 3 * day }
	];

	it('walks every sport by start time, ties by ID', () => {
		expect(neighbours(rows, 'b')).toEqual({
			older: { id: 'a', recordedAt: day, sport: 'ride' },
			newer: { id: 'c', recordedAt: 3 * day, sport: 'ride' }
		});
		expect(neighbours(rows, 'c').newer?.id).toBe('c2');
		expect(neighbours(rows, 'a').older).toBeNull();
		expect(neighbours(rows, 'c2').newer).toBeNull();
	});

	it('gives an undated or unknown activity no neighbours', () => {
		expect(neighbours(rows, 'undated')).toEqual({ older: null, newer: null });
		expect(neighbours(rows, 'missing')).toEqual({ older: null, newer: null });
	});
});
