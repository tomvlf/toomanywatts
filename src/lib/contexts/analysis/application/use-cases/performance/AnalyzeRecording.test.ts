// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, fixedClock, ok } from '$lib/shared-kernel/types';
import {
	MemoryAnalysisJobRepository,
	MemoryRecordingRepository,
	MemoryThresholdHistoryRepository,
	memoryRecordingAnalysisWriter,
	memoryRecordingSamples
} from '../../../domain/memory';
import { computePerformance } from '../../../domain/performance/compute';
import type { Observation, Recording } from '../../../domain/model';
import type { ThresholdEntry } from '../../../domain/thresholds';
import { PERFORMANCE_VERSION } from '../../../domain/jobs';
import {
	AnalyzeRecording,
	type PerformanceCompute,
	type TrackGradesReader,
	type TrackTotalsReader
} from './AnalyzeRecording';

const now = Date.parse('2026-12-13T10:00:00Z');
const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const samples: Observation[] = Array.from({ length: 1800 }, (_, i) => ({
	at: i * 1000,
	power: 200,
	speedMps: null,
	grade: null,
	hr: 140,
	cadence: 90
}));
const imported: Recording = {
	id: 'imported',
	sport: 'ride',
	recordedAt: day('2026-06-10') + 8 * 3_600_000,
	durationMinutes: 30,
	samples
};
const entry: ThresholdEntry = {
	id: 'ride:2026-06-01',
	sport: 'ride',
	effectiveFrom: day('2026-06-01'),
	ftp: 250,
	paceSeconds: null,
	hr: null,
	enteredAt: 0
};

function setup(
	recordings: Recording[],
	entries: ThresholdEntry[] = [entry],
	trackTotals?: TrackTotalsReader,
	trackGrades?: TrackGradesReader
) {
	const repo = new MemoryRecordingRepository(recordings);
	const jobs = new MemoryAnalysisJobRepository();
	const compute = vi.fn<PerformanceCompute>(async (input) => computePerformance(input));
	const analyze = AnalyzeRecording({
		recordings: repo,
		samples: memoryRecordingSamples(repo),
		thresholds: new MemoryThresholdHistoryRepository(entries),
		writer: memoryRecordingAnalysisWriter(repo, jobs),
		compute,
		clock: fixedClock(now),
		trackTotals,
		trackGrades
	});
	return { repo, jobs, compute, analyze };
}

it('analyzes an imported ride with the FTP in effect on its date and records where it came from', async () => {
	const { repo, jobs, analyze } = setup([imported]);
	expect(await analyze('imported')).toEqual({ ok: true, value: 'analyzed' });
	const stored = await repo.get('imported');
	// 30 minutes at 80% FTP: 0.5 h x 0.8^2 x 100.
	expect(stored?.tss).toBeCloseTo(32, 5);
	expect(stored).toMatchObject({
		loadMethod: 'powerTSS',
		zoneMinutesTotal: 30,
		z4plusMinutes: 0,
		performance: { eddington: 30 },
		analysis: {
			version: PERFORMANCE_VERSION,
			analyzedAt: now,
			thresholdSource: 'history',
			thresholdEntryIds: ['ride:2026-06-01']
		}
	});
	expect(jobs.rows()).toEqual([
		expect.objectContaining({
			id: 'performance:imported',
			state: 'done',
			sport: 'ride',
			recordedAt: imported.recordedAt,
			thresholdSource: 'history'
		})
	]);
});

it('keeps curves but no load for a ride older than every threshold entry', async () => {
	const { repo, analyze } = setup([{ ...imported, recordedAt: day('2026-05-31') }]);
	await analyze('imported');
	const stored = await repo.get('imported');
	expect(stored).toMatchObject({
		tss: null,
		zoneMinutesTotal: null,
		analysis: { thresholdSource: 'none', thresholdEntryIds: [] }
	});
	expect(stored?.performance?.powerCurve?.length).toBeGreaterThan(0);
});

it('keeps thresholds typed for the session instead of the history', async () => {
	const { compute, repo, analyze } = setup([{ ...imported, thresholds: { ftp: 200 } }]);
	await analyze('imported');
	expect(compute).toHaveBeenCalledWith(expect.objectContaining({ thresholds: { ftp: 200 } }));
	expect((await repo.get('imported'))?.analysis?.thresholdSource).toBe('session');
});

it('marks a recording without samples analyzed without replacing its stored summary', async () => {
	const summary: Recording = { id: 'old', sport: 'ride', recordedAt: day('2026-06-10'), tss: 55 };
	const { compute, repo, analyze } = setup([summary]);
	expect(await analyze('old')).toEqual({ ok: true, value: 'unchanged' });
	expect(compute).not.toHaveBeenCalled();
	expect(await repo.get('old')).toMatchObject({
		tss: 55,
		analysis: { version: PERFORMANCE_VERSION }
	});
});

it('reports a recording that no longer exists without failing', async () => {
	const { analyze } = setup([]);
	expect(await analyze('gone')).toEqual({ ok: true, value: 'missing' });
});

it('stores nothing when the worker fails', async () => {
	const { compute, repo, jobs, analyze } = setup([imported]);
	compute.mockResolvedValue({ ok: false, error: 'Invalid sample or time order.' });
	expect(await analyze('imported')).toEqual({
		ok: false,
		error: 'Invalid sample or time order.'
	});
	expect((await repo.get('imported'))?.analysis).toBeUndefined();
	expect(jobs.rows()).toEqual([]);
});

it('stores the measured summary beside the performance, not inside it', async () => {
	const { repo, analyze } = setup([imported]);
	await analyze('imported');
	const stored = await repo.get('imported');
	expect(stored?.summary).toEqual({
		distanceM: null,
		movingSeconds: null,
		elevationGainM: null,
		avgSpeedKmh: null,
		avgHr: 140,
		avgPower: 200,
		workKj: 360,
		source: 'samples'
	});
	expect(stored?.performance).not.toHaveProperty('summary');
});

it('takes distance, moving time and ascent from the linked track', async () => {
	const reader = vi.fn<TrackTotalsReader>(async () => ({
		ok: true,
		value: { distance: 15_000, elevationGain: 120, movingTime: 1_800_000, hasElevation: true }
	}));
	const { repo, analyze } = setup([{ ...imported, trackId: 'track-1' }], [entry], reader);
	await analyze('imported');
	expect(reader).toHaveBeenCalledWith('track-1');
	expect((await repo.get('imported'))?.summary).toMatchObject({
		distanceM: 15_000,
		movingSeconds: 1800,
		elevationGainM: 120,
		avgSpeedKmh: 30,
		avgPower: 200,
		source: 'track'
	});
});

it('reports a track that cannot be read instead of storing a partial summary', async () => {
	const reader: TrackTotalsReader = async () => ({ ok: false, error: 'disk' });
	const { repo, analyze } = setup([{ ...imported, trackId: 'track-1' }], [entry], reader);
	expect(await analyze('imported')).toEqual({ ok: false, error: 'disk' });
	expect((await repo.get('imported'))?.summary).toBeUndefined();
});

it('scores an imported run by hill-adjusted pace with the grade of its own track', async () => {
	const run: Recording = {
		...imported,
		sport: 'run',
		trackId: 'track',
		samples: samples.map((sample) => ({ ...sample, power: null, speedMps: 4 }))
	};
	const pace: ThresholdEntry = {
		...entry,
		id: 'run:2026-06-01',
		sport: 'run',
		ftp: null,
		paceSeconds: 250,
		hr: 160
	};
	const grades = vi.fn<TrackGradesReader>(async () =>
		ok(new Map(samples.map(({ at }) => [at, 0])))
	);
	const known = setup([run], [pace], undefined, grades);
	expect(await known.analyze('imported')).toEqual({ ok: true, value: 'analyzed' });
	expect(grades).toHaveBeenCalledWith('track');
	// Half an hour at threshold pace on the level.
	expect(await known.repo.get('imported')).toMatchObject({ loadMethod: 'rTSS', tss: 50 });

	// A track without altitude says nothing about the grade: heart rate it is.
	const unknown = setup([run], [pace], undefined, async () => ok(new Map()));
	await unknown.analyze('imported');
	expect(await unknown.repo.get('imported')).toMatchObject({ loadMethod: 'hrTSS' });

	const broken = setup([run], [pace], undefined, async () => err('closed'));
	expect(await broken.analyze('imported')).toEqual({ ok: false, error: 'closed' });
	// Rides never need a grade.
	const ride = setup([{ ...imported, trackId: 'track' }], [entry], undefined, grades);
	grades.mockClear();
	await ride.analyze('imported');
	expect(grades).not.toHaveBeenCalled();
});

it('scores a typed swim against the CSS of its day and keeps what the athlete typed', async () => {
	const typed: Recording = {
		id: 'typed-swim-1',
		typed: true,
		sport: 'swim',
		recordedAt: day('2026-06-10'),
		sessionRpe: 7,
		tss: null,
		loadMethod: 'none',
		swim: { poolLength: null, lengths: [], distanceM: 3000, durationSeconds: 3600 },
		summary: {
			distanceM: 3000,
			movingSeconds: 3600,
			elevationGainM: null,
			avgSpeedKmh: 3,
			avgHr: null,
			avgPower: null,
			workKj: null,
			source: 'typed'
		}
	};
	const css: ThresholdEntry = {
		...entry,
		id: 'swim:2026-06-01',
		sport: 'swim',
		ftp: null,
		paceSeconds: 1200
	};
	const later = setup([typed], [css]);
	expect(await later.analyze(typed.id)).toEqual({ ok: true, value: 'analyzed' });
	expect(await later.repo.get(typed.id)).toMatchObject({
		tss: 100,
		loadMethod: 'sTSS',
		sessionRpe: 7,
		summary: typed.summary
	});
	expect(later.compute).not.toHaveBeenCalled();
	const without = setup([typed], []);
	await without.analyze(typed.id);
	expect(await without.repo.get(typed.id)).toMatchObject({ tss: null, loadMethod: 'none' });
});
