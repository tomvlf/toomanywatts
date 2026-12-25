// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { fixedClock } from '$lib/shared-kernel/types';
import { EventBus } from '$lib/shared-kernel/events';
import {
	MemoryAnalysisJobRepository,
	MemoryRecordingRepository,
	MemoryThresholdHistoryRepository,
	memoryRecordingAnalysisWriter,
	memoryRecordingSamples
} from '../../../domain/memory';
import type { Observation, Recording } from '../../../domain/model';
import type { MorningReading } from '../../../domain/morning';
import { computePerformance } from '../../../domain/performance/compute';
import { RunAnalysisQueue, type AnalysisQueue } from '../jobs/RunAnalysisQueue';
import { AnalyzeRecording } from './AnalyzeRecording';
import { HeartRateScoring } from './RescoreHeartRate';

const start = Date.parse('2026-06-10T08:00:00Z');
/** An easy hour at 130 bpm with two hard minutes, so the peak is known. */
const samples = (peak: number): Observation[] =>
	Array.from({ length: 3600 }, (_, i) => ({
		at: i * 1000,
		power: null,
		speedMps: null,
		grade: null,
		hr: i < 120 ? peak : 130,
		cadence: null
	}));
const ride = (id: string, peak: number): Recording => ({
	id,
	sport: 'ride',
	recordedAt: start,
	durationMinutes: 60,
	samples: samples(peak)
});
const reading = (day: number, restingHr: number): MorningReading => ({
	id: `2026-06-${String(day).padStart(2, '0')}`,
	source: 'intervals.icu',
	at: 0,
	restingHr,
	hrv: null,
	sleepSeconds: null,
	sleepScore: null
});

function setup(mornings: MorningReading[]) {
	const recordings = new MemoryRecordingRepository([ride('a', 184), ride('b', 186)]);
	const jobs = new MemoryAnalysisJobRepository(() => ({ performance: ['a', 'b'], terrain: [] }));
	const morning = { list: async () => mornings };
	const scoring = HeartRateScoring({ recordings, morning, queue: () => queue });
	const queue: AnalysisQueue = RunAnalysisQueue({
		jobs,
		recordings,
		run: {
			performance: AnalyzeRecording({
				recordings,
				samples: memoryRecordingSamples(recordings),
				thresholds: new MemoryThresholdHistoryRepository([
					{
						id: 'ride:2026-01-01',
						sport: 'ride',
						effectiveFrom: Date.parse('2026-01-01T00:00:00Z'),
						ftp: null,
						paceSeconds: null,
						hr: 165,
						enteredAt: 0
					}
				]),
				writer: memoryRecordingAnalysisWriter(recordings, jobs),
				compute: async (input) => computePerformance(input),
				clock: fixedClock(start),
				heartRange: scoring.current
			})
		},
		clock: fixedClock(start),
		bus: new EventBus(),
		pauseBetween: async () => {}
	});
	return { recordings, queue, scoring };
}

it('scores by threshold first, then once more with the range the activities showed', async () => {
	const { recordings, queue, scoring } = setup(
		Array.from({ length: 10 }, (_, day) => reading(day + 1, 50))
	);
	await queue.kick();
	const before = (await recordings.get('a'))!;
	expect(before.analysis?.heartRange).toBeUndefined();

	expect(await scoring.rescore()).toEqual({ ok: true, value: 2 });
	await queue.kick();
	const after = (await recordings.get('a'))!;
	expect(after.analysis?.heartRange).toEqual({ resting: 50, max: 184 });
	expect(after.loadMethod).toBe('hrTSS');
	expect(after.tss!).toBeLessThan(before.tss! - 15);

	// The same range again changes nothing, so this ends.
	expect(await scoring.rescore()).toEqual({ ok: true, value: 0 });
});

it('keeps the threshold score without resting heart rate', async () => {
	const { recordings, queue, scoring } = setup([]);
	await queue.kick();
	expect(await scoring.rescore()).toEqual({ ok: true, value: 0 });
	expect((await recordings.get('a'))!.tss).toBeGreaterThan(60);
});

it('reports a failed read and tries again', async () => {
	let fail = true;
	const scoring = HeartRateScoring({
		recordings: new MemoryRecordingRepository([]),
		morning: {
			list: async () => {
				if (fail) throw new Error('blocked');
				return [];
			}
		},
		queue: () => {
			throw new Error('nothing to queue');
		}
	});
	expect(await scoring.current()).toMatchObject({ ok: false });
	fail = false;
	expect(await scoring.current()).toEqual({ ok: true, value: null });
});
