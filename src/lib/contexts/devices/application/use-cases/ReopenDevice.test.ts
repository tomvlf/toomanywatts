// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { ID } from '$lib/shared-kernel/types';
import type { Protocol } from '../../domain/model';
import { fixture } from './ConnectDevice.test';
import { ReopenDevice } from './ReopenDevice';

const simulator = 'simulator' as ID;

/** The simulator behind a gateway that says whether the browser still permits the device. */
function reopening(permitted: boolean | undefined, cancelled = false) {
	const { sim, deps, board } = fixture();
	let picks = 0;
	const gateway = {
		...sim,
		...(permitted === undefined ? {} : { permitted: async () => permitted }),
		async *scan() {
			picks++;
			if (cancelled) throw new Error('User cancelled the requestDevice() chooser.');
			yield* sim.scan();
		}
	};
	const gateways = (protocol: Protocol) => (protocol === 'simulator' ? gateway : undefined);
	return { reopen: ReopenDevice({ ...deps, gateways }), board, picks: () => picks };
}

it('opens a device the browser still permits without a picker', async () => {
	const { reopen, board, picks } = reopening(true);
	expect(await reopen('simulator', simulator)).toMatchObject({ ok: true });
	expect(board.get('simulator')?.state).toBe('connected');
	expect(picks()).toBe(0);
});

it('opens a gateway that never needs a permission without asking', async () => {
	const { reopen, picks } = reopening(undefined);
	expect(await reopen('simulator', simulator)).toMatchObject({ ok: true });
	expect(picks()).toBe(0);
});

it('opens the picker when the browser forgot the device, and connects what was picked', async () => {
	const { reopen, board, picks } = reopening(false);
	expect(await reopen('simulator', simulator)).toMatchObject({ ok: true });
	expect(picks()).toBe(1);
	expect(board.get('simulator')?.state).toBe('connected');
});

it('connects nothing after a cancelled picker or for a protocol this browser lacks', async () => {
	const { reopen, board } = reopening(false, true);
	expect(await reopen('simulator', simulator)).toEqual({
		ok: false,
		error: 'User cancelled the requestDevice() chooser.'
	});
	expect(board.get('simulator')).toBeUndefined();
	expect((await reopen('ftms', 'gone' as ID)).ok).toBe(false);
});
