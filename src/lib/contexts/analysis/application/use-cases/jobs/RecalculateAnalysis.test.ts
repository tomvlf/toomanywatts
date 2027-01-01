// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock, ok } from '$lib/shared-kernel/types';
import { MemoryAnalysisJobRepository, MemoryRecordingRepository } from '../../../domain/memory';
import { memoryHeatmapOverviewRepository } from '../../../domain/memory';
import { jobVersion, pendingJob } from '../../../domain/jobs';
import { RecalculateAnalysis } from './RecalculateAnalysis';
import { RunAnalysisQueue } from './RunAnalysisQueue';

const done = (kind: 'performance' | 'terrain', id: string) => ({
	...pendingJob(kind, id, 0),
	state: 'done' as const,
	version: jobVersion(kind)
});

function setup() {
	const jobs = new MemoryAnalysisJobRepository(
		() => ({ performance: ['r1', 'r2'], terrain: ['t1'] }),
		[done('performance', 'r1'), done('performance', 'r2'), done('terrain', 't1')]
	);
	const queue = RunAnalysisQueue({
		jobs,
		recordings: new MemoryRecordingRepository(),
		// Jobs stay pending here: the test checks what was queued, not the analysis.
		run: { performance: async () => ok('deferred'), terrain: async () => ok('deferred') },
		clock: fixedClock(1),
		bus: new EventBus(),
		pauseBetween: async () => {}
	});
	const heatmap = memoryHeatmapOverviewRepository();
	const clearHeatmap = vi.spyOn(heatmap, 'clear');
	const estimateFtp = vi.fn(async () => ok(3));
	const recalculate = RecalculateAnalysis({ queue, heatmap, estimateFtp });
	return { jobs, clearHeatmap, recalculate, estimateFtp };
}

it('requeues load only, keeping the heatmap', async () => {
	const { jobs, clearHeatmap, recalculate } = setup();
	expect(
		await recalculate({ ftp: false, performance: true, terrain: false, heatmap: false })
	).toEqual(ok({ ftpChanged: 0, performance: 2, terrain: 0, named: 0, heatmap: false }));
	expect(
		jobs
			.rows()
			.filter((job) => job.state === 'pending')
			.map((job) => job.id)
	).toEqual(['performance:r1', 'performance:r2']);
	expect(clearHeatmap).not.toHaveBeenCalled();
});

it('requeues terrain and drops the heatmap cache', async () => {
	const { jobs, clearHeatmap, recalculate } = setup();
	expect(await recalculate({ ftp: true, performance: true, terrain: true, heatmap: true })).toEqual(
		ok({ ftpChanged: 3, performance: 2, terrain: 1, named: 0, heatmap: true })
	);
	expect(jobs.rows().every((job) => job.state === 'pending')).toBe(true);
	expect(clearHeatmap).toHaveBeenCalledOnce();
});

it('asks for a choice before requeueing', async () => {
	const { jobs, recalculate } = setup();
	expect(
		await recalculate({ ftp: false, performance: false, terrain: false, heatmap: false })
	).toEqual({
		ok: false,
		error: 'Choose at least one thing to recalculate.'
	});
	expect(jobs.rows().some((job) => job.state === 'pending')).toBe(false);
});

it('stops before requeueing when the FTP cannot be estimated', async () => {
	const { jobs, estimateFtp, recalculate } = setup();
	estimateFtp.mockResolvedValueOnce({ ok: false, error: '2 rides are not analyzed yet.' });
	expect(
		await recalculate({ ftp: true, performance: true, terrain: false, heatmap: false })
	).toEqual({ ok: false, error: '2 rides are not analyzed yet.' });
	expect(jobs.rows().some((job) => job.state === 'pending')).toBe(false);
});
