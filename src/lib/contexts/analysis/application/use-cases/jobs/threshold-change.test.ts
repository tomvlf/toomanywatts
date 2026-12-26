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
import { computePerformance } from '../../../domain/performance/compute';
import { AnalyzeRecording } from '../performance/AnalyzeRecording';
import { RunAnalysisQueue } from './RunAnalysisQueue';
it('threshold change during a running job is not lost', async () => {
	const at = Date.parse('2026-06-10T08:00:00Z');
	const samples = Array.from({ length: 1800 }, (_, i) => ({
		at: i * 1000,
		power: 200,
		speedMps: null,
		grade: null,
		hr: null,
		cadence: null
	}));
	const recordings = new MemoryRecordingRepository([
		{ id: 'a', sport: 'ride', recordedAt: at, durationMinutes: 30, samples }
	]);
	const jobs = new MemoryAnalysisJobRepository(() => ({ performance: ['a'], terrain: [] }));
	const entry = (ftp: number) => ({
		id: 'ride:2026-01-01',
		sport: 'ride',
		effectiveFrom: Date.parse('2026-01-01'),
		ftp,
		paceSeconds: null,
		hr: null,
		enteredAt: 0
	});
	const thresholds = new MemoryThresholdHistoryRepository([entry(200)]);
	let changed = false;
	const queue = RunAnalysisQueue({
		jobs,
		recordings,
		clock: fixedClock(at),
		bus: new EventBus(),
		pauseBetween: async () => {},
		run: {
			performance: AnalyzeRecording({
				recordings,
				samples: memoryRecordingSamples(recordings),
				thresholds,
				writer: memoryRecordingAnalysisWriter(recordings, jobs),
				clock: fixedClock(at),
				compute: async (input) => {
					if (!changed) {
						changed = true;
						await thresholds.save(entry(250));
						await queue.requeueAfterThresholds('ride', 0);
						void queue.kick();
					}
					return computePerformance(input);
				}
			})
		}
	});
	await queue.kick();
	expect((await recordings.get('a'))!.tss).toBeCloseTo(32, 1);
});
