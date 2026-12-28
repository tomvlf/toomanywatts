// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, fixedClock, ok, type Result } from '$lib/shared-kernel/types';
import type { RemoteWellness } from '../../domain/wellness';
import {
	memoryConnectionStore,
	memoryMorningReadings,
	scriptedIntervalsGateway
} from '../../domain/ports';
import { ImportWellness } from './ImportWellness';

const clock = fixedClock(new Date(2026, 11, 19, 8).getTime());
const connected = () =>
	memoryConnectionStore({
		athleteId: 'i1',
		athleteName: 'A',
		connectedAt: 0,
		keyHint: 'abcd',
		credential: { kind: 'apiKey', key: 'secret-abcd' }
	});
const night = {
	day: '2026-12-19',
	restingHr: 48,
	hrv: 62,
	sleepSeconds: 27_000,
	sleepScore: 81
};

it('asks for 60 days on the first run, then from the newest stored day', async () => {
	const { gateway, calls } = scriptedIntervalsGateway({ wellness: ok([night]) });
	const { readings, recorded } = memoryMorningReadings();
	const run = ImportWellness({
		gateway,
		store: connected(),
		morning: readings,
		clock,
		riding: () => false
	});
	expect(await run()).toEqual(ok(['2026-12-19']));
	expect(recorded).toEqual([night]);
	await run();
	expect(calls.wellness).toEqual([
		['2026-10-21', '2026-12-19'],
		['2026-12-19', '2026-12-19']
	]);
});

it('waits for a ride, needs a connection and reports a failed request as it is', async () => {
	const { readings } = memoryMorningReadings('2026-12-10');
	const deps = (wellness: Result<readonly RemoteWellness[]> = ok([night])) => ({
		gateway: scriptedIntervalsGateway({ wellness }).gateway,
		store: connected(),
		morning: readings,
		clock,
		riding: () => false
	});
	expect((await ImportWellness({ ...deps(), riding: () => true })()).ok).toBe(false);
	expect((await ImportWellness({ ...deps(), store: memoryConnectionStore() })()).ok).toBe(false);
	expect(
		await ImportWellness(deps(err('Intervals.icu is rate limiting; try again later.')))()
	).toEqual(err('Intervals.icu is rate limiting; try again later.'));
	const unreadable = {
		newestDay: async () => err('disk'),
		record: async () => ok([])
	};
	expect(await ImportWellness({ ...deps(), morning: unreadable })()).toEqual(err('disk'));
	const brokenStore = {
		read: () => err('disk'),
		write: () => ok(undefined),
		clear: () => ok(undefined)
	};
	expect(await ImportWellness({ ...deps(), store: brokenStore })()).toEqual(err('disk'));
});
