// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { application, bus, loadOnce } from './composition';

/** The queue's holds, observed through the real queue the composition root builds. */
const holds = vi.hoisted(() => ({ paused: [] as string[], resumed: [] as string[] }));

vi.mock('./contexts/analysis/application/use-cases/jobs/RunAnalysisQueue', async (load) => {
	const actual =
		await load<typeof import('./contexts/analysis/application/use-cases/jobs/RunAnalysisQueue')>();
	return {
		...actual,
		RunAnalysisQueue: (deps: Parameters<typeof actual.RunAnalysisQueue>[0]) => {
			const queue = actual.RunAnalysisQueue(deps);
			return {
				...queue,
				pause: (reason: Parameters<typeof queue.pause>[0]) => {
					holds.paused.push(reason);
					queue.pause(reason);
				},
				resume: (reason: Parameters<typeof queue.resume>[0]) => {
					holds.resumed.push(reason);
					queue.resume(reason);
				}
			};
		}
	};
});

// An FTP estimate that throws instead of returning a Result.
vi.mock('./contexts/analysis/application/use-cases/thresholds/EstimateFtp', async (load) => {
	const actual =
		await load<typeof import('./contexts/analysis/application/use-cases/thresholds/EstimateFtp')>();
	return {
		...actual,
		EstimateFtpHistory: () => () => Promise.reject(new Error('estimator crashed'))
	};
});

it('releases the import hold and reports the failure when the FTP estimate throws', async () => {
	await application();
	const reported: string[] = [];
	const stop = bus.on('BackgroundTaskFailed', ({ message }) => reported.push(message));
	bus.emit('ImportStarted', { total: 0 });
	bus.emit('ImportFinished', { imported: 0, duplicates: 0, skipped: 0, failed: 0, efforts: [] });
	await vi.waitFor(() => expect(holds.resumed).toContain('import'));
	stop();
	expect(holds.paused).toContain('import');
	expect(reported).toContain('Cannot estimate FTP: estimator crashed');
});

it('retries a load that failed instead of caching the rejection', async () => {
	let calls = 0;
	const load = loadOnce(async () => {
		calls++;
		if (calls === 1) throw new Error('offline');
		return 'ready';
	});
	await expect(load()).rejects.toThrow('offline');
	await expect(load()).resolves.toBe('ready');
	await expect(load()).resolves.toBe('ready');
	expect(calls).toBe(2);
});

it('shares one in-flight load between concurrent callers', async () => {
	let calls = 0;
	const load = loadOnce(async () => ++calls);
	expect(await Promise.all([load(), load()])).toEqual([1, 1]);
});

it('estimates the FTP again after an activity was deleted', async () => {
	await application();
	const reported: string[] = [];
	const stop = bus.on('BackgroundTaskFailed', ({ message }) => reported.push(message));
	bus.emit('ActivityDeleted', { id: 'faulty', at: 0 });
	await vi.waitFor(() => expect(reported).toContain('Cannot estimate FTP: estimator crashed'));
	stop();
});
