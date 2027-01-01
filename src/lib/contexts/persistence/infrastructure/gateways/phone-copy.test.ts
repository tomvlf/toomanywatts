// SPDX-License-Identifier: Apache-2.0
import { expect, it, vi } from 'vitest';
import { err, ok } from '$lib/shared-kernel/types';
import { phoneBackupPlugin, type PhoneBackupPlugin } from './phone-backup-plugin';
import { nativePhoneCopy, readPhoneCopy } from './phone-copy';

/** The native side, in memory. */
function nativeSide() {
	let draft = Buffer.alloc(0);
	let file: Buffer | null = null;
	let on = false;
	let time = 0;
	const plugin: PhoneBackupPlugin = {
		info: async () => ({ on, bytes: file?.length ?? null, at: file && time }),
		choose: async (choice) => void (on = choice.on),
		begin: async () => void (draft = Buffer.alloc(0)),
		append: async ({ data }) => void (draft = Buffer.concat([draft, Buffer.from(data, 'base64')])),
		async commit({ bytes, at }) {
			if (draft.length !== bytes) throw new Error('The backup file is incomplete.');
			file = draft;
			time = at;
		},
		async remove() {
			file = null;
			on = false;
		},
		read: async ({ offset, length }) => ({
			data: (file ?? Buffer.alloc(0)).subarray(offset, offset + length).toString('base64')
		})
	};
	return plugin;
}
const content = Uint8Array.from({ length: 600_001 }, (_, index) => (index * 31) % 256);
const encode = async () => ({ bytes: content, records: 1, sha256: 'x' });

it('hands the file over in parts and reads the same bytes back', async () => {
	const plugin = nativeSide();
	const append = vi.spyOn(plugin, 'append');
	const encoded = vi.fn(encode);
	const copy = nativePhoneCopy(plugin, encoded);
	expect(await copy.info()).toEqual(ok({ on: false, file: null }));
	expect(await copy.choose(true)).toEqual(ok(undefined));
	expect(await copy.write(7, () => false)).toEqual(ok(undefined));
	expect(encoded).toHaveBeenCalledWith('1970-01-01T00:00:00.007Z');
	expect(append).toHaveBeenCalledTimes(3);
	expect(await copy.info()).toEqual(ok({ on: true, file: { bytes: content.length, at: 7 } }));
	const file = await readPhoneCopy(plugin);
	expect(Buffer.from(await file.arrayBuffer()).equals(Buffer.from(content))).toBe(true);
	expect(await copy.remove()).toEqual(ok(undefined));
	expect(await copy.info()).toEqual(ok({ on: false, file: null }));
});

it('keeps the old file when it is told to stop', async () => {
	const plugin = nativeSide();
	const copy = nativePhoneCopy(plugin, encode);
	const commit = vi.spyOn(plugin, 'commit');
	const stopped = err("The copy for Android's backup was stopped.");
	expect(await copy.write(7, () => true)).toEqual(stopped);
	let parts = 0;
	expect(await copy.write(7, () => ++parts > 3)).toEqual(stopped);
	expect(commit).not.toHaveBeenCalled();
});

it('reports a native failure in words', async () => {
	const broken = () => Promise.reject(new Error('no space'));
	const copy = nativePhoneCopy(
		{ ...nativeSide(), info: broken, choose: broken, begin: broken, remove: broken },
		encode
	);
	for (const result of [await copy.info(), await copy.write(7, () => false), await copy.remove()])
		expect(result).toMatchObject({ ok: false, error: expect.stringContaining('no space') });
});

it('finds the plugin only where the shell offers it', () => {
	const plugin = nativeSide();
	expect(phoneBackupPlugin({})).toBeUndefined();
	expect(phoneBackupPlugin({ Capacitor: { Plugins: { PhoneBackup: plugin } } })).toBe(plugin);
});
