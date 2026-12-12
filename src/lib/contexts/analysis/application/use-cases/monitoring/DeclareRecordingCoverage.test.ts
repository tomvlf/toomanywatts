// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryRecordingCoverageRepository } from '../../../domain/memory';
import { DeclareRecordingCoverage } from './DeclareRecordingCoverage';

const at = Date.parse('2026-01-08T10:00:00Z');

it('stores the start as UTC midnight and withdraws it with null', async () => {
	const repo = new MemoryRecordingCoverageRepository();
	const bus = new EventBus();
	const declared = vi.fn();
	bus.on('RecordingCoverageDeclared', declared);
	const declare = DeclareRecordingCoverage(repo, fixedClock(at), bus);
	const since = Date.parse('2026-01-08T00:00:00Z');
	expect(await declare('2026-01-08')).toEqual({
		ok: true,
		value: { id: 'recording-coverage', since, declaredAt: at }
	});
	expect(declared).toHaveBeenLastCalledWith({ since, at });
	expect(await declare(null)).toEqual({ ok: true, value: null });
	expect(await repo.get()).toEqual({ ok: true, value: null });
	expect(declared).toHaveBeenLastCalledWith({ since: null, at });
});

it.each([
	['2026-01-09', /today or an earlier/],
	['2026-02-30', /valid start date/],
	['8 Jan 2026', /valid start date/]
])('rejects %s without changing the declaration', async (since, error) => {
	const existing = { id: 'recording-coverage' as const, since: 0, declaredAt: 1 };
	const repo = new MemoryRecordingCoverageRepository(existing);
	const bus = new EventBus();
	const declared = vi.fn();
	bus.on('RecordingCoverageDeclared', declared);
	const result = await DeclareRecordingCoverage(repo, fixedClock(at), bus)(since);
	expect(result).toMatchObject({ ok: false, error: expect.stringMatching(error) });
	expect(await repo.get()).toEqual({ ok: true, value: existing });
	expect(declared).not.toHaveBeenCalled();
});
