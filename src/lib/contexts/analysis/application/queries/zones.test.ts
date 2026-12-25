// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { MemoryThresholdHistoryRepository } from '../../domain/memory';
import type { ThresholdEntry } from '../../domain/thresholds';
import { fixedClock } from '$lib/shared-kernel/types';
import { readCurrentZones } from './zones';

const day = (date: string) => Date.parse(`${date}T00:00:00Z`);
const entry = (
	sport: string,
	date: string,
	values: { ftp?: number; paceSeconds?: number; hr?: number }
): ThresholdEntry => ({
	id: `${sport}:${date}`,
	sport,
	effectiveFrom: day(date),
	ftp: values.ftp ?? null,
	paceSeconds: values.paceSeconds ?? null,
	hr: values.hr ?? null,
	enteredAt: 0
});

const repo = new MemoryThresholdHistoryRepository([
	entry('ride', '2026-01-01', { ftp: 240, hr: 170 }),
	entry('ride', '2026-05-01', { ftp: 260 }),
	entry('ride', '2026-09-01', { hr: 999 }),
	entry('run', '2026-02-01', { paceSeconds: 270 })
]);
const read = readCurrentZones(repo, fixedClock(day('2026-06-01')));

it('derives heart rate zones from the threshold heart rate in effect now', async () => {
	const zones = await read('ride');
	expect(zones.ok && zones.value.heartRate?.threshold).toBe(170);
	expect(zones.ok && zones.value.heartRate?.zones[4]).toMatchObject({ id: '5a', low: 170 });
	// The FTP in effect is the newer 260 W, whose zone 4 starts above 90%.
	expect(zones.ok && zones.value.power?.threshold).toBe(260);
	expect(zones.ok && zones.value.power?.zones[3]).toMatchObject({ id: '4', low: 235 });
	// A ride has no pace zones.
	expect(zones.ok && zones.value.pace).toBeNull();
});

it('derives pace zones for a pace sport and leaves heart rate empty without a threshold', async () => {
	const zones = await read('run');
	expect(zones.ok && zones.value.pace?.threshold).toBe(270);
	expect(zones.ok && zones.value.pace?.zones[3]).toMatchObject({ id: '4', low: 286, high: 270 });
	expect(zones.ok && zones.value.heartRate).toBeNull();
	expect(zones.ok && zones.value.power).toBeNull();
});

it('has no zones before the first threshold and rejects an unknown sport', async () => {
	const early = await readCurrentZones(repo, fixedClock(day('2025-12-01')))('ride');
	expect(early.ok && early.value).toEqual({
		sport: 'ride',
		tables: { heartRate: true, pace: false, power: true },
		heartRate: null,
		power: null,
		pace: null
	});
	expect((await read('curling')).ok).toBe(false);
});

it('reports a storage failure instead of empty zones', async () => {
	const broken = {
		...repo,
		list: async () => {
			throw new Error('disk gone');
		}
	} as unknown as MemoryThresholdHistoryRepository;
	const zones = await readCurrentZones(broken, fixedClock(day('2026-06-01')))('ride');
	expect(zones.ok ? '' : zones.error).toContain('disk gone');
});
