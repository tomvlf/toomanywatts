// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { EventBus } from '$lib/shared-kernel/events';
import { fixedClock } from '$lib/shared-kernel/types';
import { MemoryWellnessRepository } from '../../../domain/memory';
import { RecordWellnessCheckIn } from './RecordWellnessCheckIn';

// Half past midnight on the athlete's clock: still the day before in UTC, east of Greenwich.
const at = new Date(2026, 0, 8, 0, 30).getTime();

it('saves today under the local date, replaces an earlier same-day check-in and keeps skipped items null', async () => {
	const repo = new MemoryWellnessRepository();
	const bus = new EventBus();
	const checked = vi.fn();
	bus.on('WellnessCheckedIn', checked);
	const record = RecordWellnessCheckIn(repo, fixedClock(at), bus);
	await record({ sleep: 2, fatigue: 2, stress: 2, soreness: 2 });
	const result = await record({ sleep: 3, fatigue: null, stress: 4, soreness: 6 });
	expect(result).toEqual({
		ok: true,
		value: { id: '2026-01-08', at, sleep: 3, fatigue: null, stress: 4, soreness: 6 }
	});
	expect(await repo.list()).toEqual([result.ok && result.value]);
	expect(checked).toHaveBeenLastCalledWith({ id: '2026-01-08', at });
});

it.each([
	[{ sleep: 0, fatigue: null, stress: null, soreness: null }, /Sleep must be a whole number/],
	[{ sleep: null, fatigue: 2.5, stress: null, soreness: null }, /Fatigue must be/],
	[{ sleep: null, fatigue: null, stress: null, soreness: 8 }, /Soreness must be/],
	[{ sleep: null, fatigue: null, stress: null, soreness: null }, /at least one/]
])('rejects %j without saving or emitting', async (answers, error) => {
	const repo = new MemoryWellnessRepository();
	const bus = new EventBus();
	const checked = vi.fn();
	bus.on('WellnessCheckedIn', checked);
	const result = await RecordWellnessCheckIn(repo, fixedClock(at), bus)(answers);
	expect(result).toMatchObject({ ok: false, error: expect.stringMatching(error) });
	expect(await repo.list()).toEqual([]);
	expect(checked).not.toHaveBeenCalled();
});
