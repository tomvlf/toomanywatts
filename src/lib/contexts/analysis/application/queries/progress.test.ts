import { expect, it } from 'vitest';
import { MemoryRecordingRepository } from '../../domain/memory';
import { readProgress } from './progress';
it('separates sport history and load methods without assuming missing days are rest', async () => {
	const repo = new MemoryRecordingRepository([
		{ id: 'a', tss: 100, recordedAt: 0 },
		{ id: 'b', sport: 'run', tss: 42, loadMethod: 'rTSS', recordedAt: 0 },
		{ id: 'c', sport: 'run', tss: 7, loadMethod: 'hrTSS', recordedAt: 0 }
	]);
	const run = await readProgress(repo)('run');
	expect(run.ok && run.value.pmc).toMatchObject([
		{ method: 'rTSS', days: [{ ctl: 1, atl: 6 }] },
		{ method: 'hrTSS', days: [{ atl: 1 }] }
	]);
	expect(await readProgress(repo)('ride')).toMatchObject({ value: { records: [{ id: 'a' }] } });
});
