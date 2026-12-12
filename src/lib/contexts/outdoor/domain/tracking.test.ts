// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { ok } from '$lib/shared-kernel/types';
import { scriptedLocations, type Fix } from './ports';
import { tracker } from './tracking';

const fix = (second: number, speedMps: number | null = 0.5): Fix => ({
	at: second * 1000,
	speedMps,
	lat: 0,
	lng: second / 10000,
	accuracy: 2,
	elevation: 5
});

it('pauses only after five sustained seconds below the descriptor threshold across batches', () => {
	const fixes = Array.from({ length: 6 }, (_, i) => fix(i));
	const ride = tracker();
	expect(ride({ sport: 'ride', fixes: fixes.slice(0, 5) })).toMatchObject({
		value: fixes.slice(0, 5).map(() => ({ paused: false }))
	});
	expect(ride({ sport: 'ride', fixes: [fix(5), fix(6, 1)] })).toMatchObject({
		value: [{ paused: true }, { paused: false }]
	});
	const run = tracker()({ sport: 'run', fixes });
	expect(run.ok && run.value.every((p) => !p.paused)).toBe(true);
});

it('does not bridge a GPS gap or invent grade, and rejects invalid input', () => {
	const record = tracker();
	expect(
		record({
			sport: 'run',
			fixes: [fix(0, null), fix(1, null), { ...fix(8, null), elevation: null }]
		})
	).toMatchObject({
		value: [{ speedMps: null }, { grade: 0 }, { grade: null, paused: false, speedMps: null }]
	});
	expect(record({ sport: 'run', fixes: [fix(7)] }).ok).toBe(false);
	expect(record({ sport: 'missing', fixes: [] }).ok).toBe(false);
});

it('maintains a moving grade baseline across long steady tracks', () => {
	const batch = tracker()({ sport: 'run', fixes: Array.from({ length: 80 }, (_, i) => fix(i)) });
	expect(batch.ok && batch.value.slice(1).every((p) => p.grade === 0)).toBe(true);
});

it('stops delivering location samples on cleanup', () => {
	const stream = scriptedLocations();
	const received: unknown[] = [];
	const stop = stream.watch((sample) => received.push(sample));
	stream.send(ok(fix(0)));
	if (stop.ok) stop.value();
	stream.send(ok(fix(1)));
	expect(received).toEqual([ok(fix(0))]);
});
