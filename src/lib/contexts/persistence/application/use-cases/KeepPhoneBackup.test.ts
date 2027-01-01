// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { memoryPhoneCopy } from '../../domain/memory';
import { phoneBackupLimit, type PhoneCopy } from '../../domain/model';
import { KeepPhoneBackup } from './KeepPhoneBackup';

const HOUR = 3_600_000;
const receipt = { records: 2, snapshots: 0, checkpointId: 'before' };

function setup({ on = false, file = null as PhoneCopy | null } = {}) {
	const world = { now: 1_000 * HOUR, riding: false };
	const copy = memoryPhoneCopy(on, file);
	const write = vi.spyOn(copy, 'write');
	const importCopy = vi.fn(async (word: string) =>
		word === 'RESTORE' ? ok(receipt) : err('Type RESTORE to restore a backup.')
	);
	const phone = KeepPhoneBackup({
		copy,
		clock: { now: () => world.now },
		riding: () => world.riding,
		importCopy
	});
	/** The state and whether there is a file. */
	const state = async () => {
		const status = await phone.status();
		return status.ok ? [status.value.state, status.value.copy !== null] : status.error;
	};
	return { world, copy, write, phone, state };
}

it('keeps no file until the athlete says yes, and none after they say no', async () => {
	const { phone, state, write } = setup();
	expect(await phone.refresh()).toEqual(ok(undefined));
	expect(write).not.toHaveBeenCalled();
	expect(await state()).toEqual(['off', false]);
	expect(await phone.turnOn()).toEqual(ok(undefined));
	expect(await state()).toEqual(['on', true]);
	expect(await phone.turnOff()).toEqual(ok(undefined));
	expect(await state()).toEqual(['off', false]);
});

it('renews the file when it is a day old, never in a ride', async () => {
	const { world, phone, write } = setup();
	await phone.turnOn();
	world.now += 19 * HOUR;
	await phone.refresh();
	expect(write).toHaveBeenCalledTimes(1);
	world.now += HOUR;
	world.riding = true;
	await phone.refresh();
	expect(write).toHaveBeenCalledTimes(1);
	world.riding = false;
	await phone.refresh();
	expect(write).toHaveBeenCalledTimes(2);
	// A clock that was set back must not keep the old file for years.
	world.now -= 100 * HOUR;
	await phone.refresh();
	expect(write).toHaveBeenCalledTimes(3);
});

it('is off again when the first file fails, and says why', async () => {
	const { phone, state, write } = setup();
	write.mockResolvedValue(err('Disk full.'));
	expect(await phone.turnOn()).toEqual(err('Disk full.'));
	expect(await state()).toEqual(['off', false]);
});

it('reports a renewal that fails, but not one that a ride stops', async () => {
	const { world, phone, write } = setup({ on: true });
	write.mockResolvedValueOnce(err('Disk full.'));
	expect(await phone.refresh()).toEqual(err('Disk full.'));
	write.mockImplementationOnce(async () => {
		world.riding = true;
		return err('Stopped.');
	});
	expect(await phone.refresh()).toEqual(ok(undefined));
	expect(await phone.turnOn()).toEqual(err('Finish the ride first.'));
});

it('switching off waits for a file that is being made, and leaves none', async () => {
	const { copy, phone, state, write } = setup({ on: true });
	let finish = () => {};
	write.mockImplementationOnce(async (_at, stop) => {
		await new Promise<void>((resolve) => (finish = resolve));
		return stop() ? err('Stopped.') : ok(undefined);
	});
	const renewal = phone.refresh();
	await vi.waitFor(() => expect(write).toHaveBeenCalled());
	const off = phone.turnOff();
	finish();
	expect(await off).toEqual(ok(undefined));
	expect(await renewal).toEqual(ok(undefined));
	expect(await copy.info()).toEqual(ok({ on: false, file: null }));
	expect(await state()).toEqual(['off', false]);
});

it('offers a copy from another phone and never overwrites it', async () => {
	const file = { bytes: phoneBackupLimit + 1, at: 5 };
	const { phone, state, write } = setup({ file });
	expect(await phone.status()).toEqual(ok({ state: 'found', copy: file, tooLarge: true }));
	expect(await phone.refresh()).toEqual(ok(undefined));
	expect(await phone.turnOn()).toEqual(err('Restore or delete the copy on this phone first.'));
	expect(write).not.toHaveBeenCalled();
	expect((await phone.restore('restore')).ok).toBe(false);
	expect(await state()).toEqual(['found', true]);
	expect(await phone.restore('RESTORE')).toEqual(ok(receipt));
	expect(await state()).toEqual(['on', true]);
});

it('says so when the native side fails', async () => {
	const { copy, phone, write } = setup();
	const choose = vi.spyOn(copy, 'choose').mockResolvedValueOnce(err('Blocked.'));
	expect(await phone.turnOn()).toEqual(err('Blocked.'));
	expect(choose).toHaveBeenCalledOnce();
	vi.spyOn(copy, 'info').mockResolvedValue(err('No file.'));
	expect(await phone.status()).toEqual(err('No file.'));
	expect(await phone.turnOn()).toEqual(err('No file.'));
	expect(await phone.refresh()).toEqual(err('No file.'));
	expect(write).not.toHaveBeenCalled();
});
