// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { err, ok, type Result } from '$lib/shared-kernel/types';
import type { HeatmapRefresh } from './RefreshHeatmaps';
import { ScheduleHeatmapRefresh } from './ScheduleHeatmapRefresh';

/** A refresh the test finishes by hand, counting how often it started. */
function rig() {
	const finishers: ((result: Result<HeatmapRefresh>) => void)[] = [];
	const bus = new EventBus();
	const built: number[] = [];
	bus.on('HeatmapRefreshed', ({ built: count }) => built.push(count));
	const reports: string[] = [];
	const scheduler = ScheduleHeatmapRefresh({
		refresh: () => new Promise((resolve) => finishers.push(resolve)),
		bus,
		report: (message) => reports.push(message)
	});
	const finish = async (result: Result<HeatmapRefresh> = ok({ sports: 1, built: 1 })) => {
		finishers.at(-1)!(result);
		await scheduler.settled();
		await Promise.resolve();
	};
	return { scheduler, finishers, built, reports, finish };
}

describe('ScheduleHeatmapRefresh', () => {
	it('runs one refresh at a time and reruns once for any requests meanwhile', async () => {
		const { scheduler, finishers, built, finish } = rig();
		scheduler.request();
		scheduler.request();
		scheduler.request();
		expect(finishers).toHaveLength(1);
		await finish();
		expect(finishers).toHaveLength(2);
		await finish(ok({ sports: 1, built: 0 }));
		expect(finishers).toHaveLength(2);
		// An unchanged index is not announced.
		expect(built).toEqual([1]);
	});

	it('holds requests while a ride or an import runs, and runs once all are lifted', async () => {
		const { scheduler, finishers } = rig();
		scheduler.pause('ride');
		scheduler.pause('import');
		scheduler.request();
		scheduler.request();
		scheduler.resume('import');
		expect(finishers).toHaveLength(0);
		scheduler.resume('ride');
		expect(finishers).toHaveLength(1);
	});

	it('lifts a pause without refreshing when nothing asked', () => {
		const { scheduler, finishers } = rig();
		scheduler.pause('ride');
		scheduler.resume('ride');
		expect(finishers).toHaveLength(0);
	});

	it('lets a page read wait for the refresh running now', async () => {
		const { scheduler, finishers } = rig();
		await expect(scheduler.settled()).resolves.toBeUndefined();
		scheduler.request();
		let done = false;
		const waiting = scheduler.settled().then(() => (done = true));
		await Promise.resolve();
		expect(done).toBe(false);
		finishers[0](ok({ sports: 1, built: 1 }));
		await waiting;
		expect(done).toBe(true);
	});

	it('reports a failed or thrown refresh and tries again on the next request', async () => {
		const { scheduler, finishers, reports, finish } = rig();
		scheduler.request();
		await finish(err('Storage full.'));
		expect(reports).toEqual(['Cannot prepare the heatmap: Storage full.']);

		const thrown = ScheduleHeatmapRefresh({
			refresh: () => Promise.reject(new Error('worker gone')),
			bus: new EventBus(),
			report: (message) => reports.push(message)
		});
		thrown.request();
		await thrown.settled();
		expect(reports.at(-1)).toBe('Cannot prepare the heatmap: worker gone');

		scheduler.request();
		expect(finishers).toHaveLength(2);
	});
});
