// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { type ConnectionStore, type RemoteFtpStore, type RideThresholds } from '../../domain/ports';
import {
	memoryConnectionStore,
	memoryRemoteFtp,
	memoryRideThresholds,
	scriptedIntervalsGateway
} from '../../domain/memory';
import { ImportThresholds } from './ImportThresholds';

const connection = {
	athleteId: 'i1',
	athleteName: null,
	connectedAt: 0,
	keyHint: 'k',
	credential: { kind: 'apiKey', key: 'k' } as const
};
/** Noon local time on 17 Dec 2026; UTC and local agree on the day. */
const now = new Date(2026, 11, 17, 12).getTime();

function setup(
	options: {
		answer?: Parameters<typeof scriptedIntervalsGateway>[0];
		store?: ConnectionStore;
		thresholds?: RideThresholds;
		riding?: boolean;
		at?: number;
		remoteFtp?: RemoteFtpStore;
	} = {}
) {
	const { gateway, calls } = scriptedIntervalsGateway(options.answer);
	const memory = memoryRideThresholds([
		{ day: '2026-12-01', ftp: 250, paceSeconds: null, hr: 170, weightKg: null }
	]);
	const run = ImportThresholds({
		gateway,
		store: options.store ?? memoryConnectionStore(connection),
		thresholds: options.thresholds ?? memory.thresholds,
		remoteFtp: options.remoteFtp ?? memoryRemoteFtp(),
		clock: { now: () => options.at ?? now },
		riding: () => options.riding ?? false
	});
	return { run, calls, entries: memory.entries };
}

it('saves FTP from today and the latest weighing from its day', async () => {
	const { run, calls, entries } = setup({
		answer: { ftp: ok(265), weight: ok({ day: '2026-12-16', kg: 71.2 }) }
	});
	expect(await run()).toEqual(
		ok({
			ftp: { kind: 'saved', value: 265, day: '2026-12-17' },
			weight: { kind: 'saved', value: 71.2, day: '2026-12-16' }
		})
	);
	expect(calls.weight).toEqual([['2026-09-18', '2026-12-17']]);
	expect(entries.get('2026-12-17')).toEqual({
		day: '2026-12-17',
		ftp: 265,
		paceSeconds: null,
		hr: null,
		weightKg: null
	});
	expect(entries.get('2026-12-16')?.weightKg).toBe(71.2);
});

it('never dates a value after the UTC day Analysis accepts', async () => {
	// 00:30 on 18 Dec in UTC+1 is still 17 Dec in UTC.
	const at = Date.parse('2026-12-17T23:30:00Z');
	const { run } = setup({
		at,
		answer: { ftp: ok(260), weight: ok({ day: '2026-12-18', kg: 70 }) }
	});
	const result = await run();
	if (!result.ok) throw Error(result.error);
	const utc = '2026-12-17';
	expect(result.value.ftp).toMatchObject({ day: utc });
	expect(result.value.weight).toMatchObject({ day: utc });
});

it('reports gateway and storage failures, and sends nothing during a ride', async () => {
	expect(await setup({ answer: { ftp: err('refused') } }).run()).toEqual(err('refused'));
	expect(await setup({ answer: { weight: err('down') } }).run()).toEqual(err('down'));
	const unreadable = { ...memoryRideThresholds().thresholds, history: async () => err('io') };
	expect(await setup({ thresholds: unreadable }).run()).toEqual(err('io'));
	const noWeight = { ...memoryRideThresholds().thresholds, weightOn: async () => err('io2') };
	expect(
		await setup({
			thresholds: noWeight,
			answer: { weight: ok({ day: '2026-12-01', kg: 70 }) }
		}).run()
	).toEqual(err('io2'));
	const refusing = {
		...memoryRideThresholds().thresholds,
		record: async () => err('FTP must be from 30 to 2500 W.')
	};
	expect(await setup({ thresholds: refusing, answer: { ftp: ok(9999) } }).run()).toEqual(
		err('Intervals.icu values were not saved: FTP must be from 30 to 2500 W.')
	);
	for (const options of [
		{ riding: true },
		{ store: memoryConnectionStore() },
		{ store: { ...memoryConnectionStore(), read: () => err('blocked') } }
	])
		expect((await setup(options).run()).ok).toBe(false);
});

it('takes an FTP over once: a value typed here later stays until it changes there', async () => {
	const remoteFtp = memoryRemoteFtp();
	const memory = memoryRideThresholds();
	const typed = { day: '2026-12-17', ftp: 270, paceSeconds: null, hr: null, weightKg: null };
	// Forced runs, as the athlete's own Update does, always fetch.
	const sync = (ftp: number) =>
		setup({ remoteFtp, thresholds: memory.thresholds, answer: { ftp: ok(ftp) } }).run({
			force: true
		});
	await sync(250);
	expect(memory.entries.get('2026-12-17')?.ftp).toBe(250);
	memory.entries.set(typed.day, typed);
	expect(await sync(250)).toMatchObject(ok({ ftp: { kind: 'unchanged', value: 250 } }));
	expect(memory.entries.get('2026-12-17')?.ftp).toBe(270);
	await sync(255);
	expect(memory.entries.get('2026-12-17')?.ftp).toBe(255);
});

it('reuses a fresh FTP marker in the background and fetches when forced, stale or another athlete', async () => {
	const memory = memoryRideThresholds([
		{ day: '2026-12-01', ftp: 250, paceSeconds: null, hr: 170, weightKg: null }
	]);
	const marker = { athleteId: 'i1', watts: 250, fetchedAt: now - 1000 };
	// Fresh marker: no FTP request, the marker value reports unchanged.
	const fresh = setup({
		remoteFtp: memoryRemoteFtp(marker),
		thresholds: memory.thresholds,
		answer: { ftp: ok(999), weight: ok(null) }
	});
	expect(await fresh.run()).toMatchObject(ok({ ftp: { kind: 'unchanged', value: 250 } }));
	expect(fresh.calls.ftp).toEqual([]);
	expect(fresh.calls.weight).toHaveLength(1); // the weight is still fetched every run
	// Forced: fetches even with a fresh marker.
	expect((await fresh.run({ force: true })).ok).toBe(true);
	expect(fresh.calls.ftp).toHaveLength(1);
	// Stale marker: fetched again in the background.
	const stale = setup({
		remoteFtp: memoryRemoteFtp({ ...marker, fetchedAt: now - 7 * 3_600_000 }),
		thresholds: memoryRideThresholds().thresholds,
		answer: { ftp: ok(260), weight: ok(null) }
	});
	expect((await stale.run()).ok).toBe(true);
	expect(stale.calls.ftp).toHaveLength(1);
	// A marker without fetchedAt (saved before the change) or of another athlete: fetches.
	for (const remoteFtp of [
		memoryRemoteFtp({ athleteId: 'i1', watts: 250 }),
		memoryRemoteFtp({ ...marker, athleteId: 'i2' })
	])
		expect((await setup({ remoteFtp, answer: { ftp: ok(260) } }).run()).ok).toBe(true);
});

it('reports an unusable note of the last seen FTP', async () => {
	const unreadable = { ...memoryRemoteFtp(), read: () => err('blocked') };
	const full = { ...memoryRemoteFtp(), write: () => err('quota') };
	expect(await setup({ remoteFtp: unreadable }).run()).toEqual(err('blocked'));
	expect(await setup({ remoteFtp: full, answer: { ftp: ok(260) } }).run()).toEqual(err('quota'));
});
