// SPDX-License-Identifier: Apache-2.0
/**
 * @file Writes the backup file that Android's own backup may copy, and reads it back.
 */

import { err, ok } from '$lib/shared-kernel/types';
import type { EncodedBackup } from '../../domain/backup-codec';
import type { PhoneCopyStore } from '../../domain/ports';
import { storageError } from '../errors';
import type { PhoneBackupPlugin } from './phone-backup-plugin';

/** Bytes per call to the native side: small enough to never hold up the screen. */
const PART = 256 * 1024;

/** Bytes as base64 text; the text is built in small slices, as a call takes few arguments. */
function toBase64(bytes: Uint8Array): string {
	let text = '';
	for (let at = 0; at < bytes.length; at += 8192)
		text += String.fromCharCode(...bytes.subarray(at, at + 8192));
	return btoa(text);
}

/** The file that the native side keeps, as the restore reads it. */
export async function readPhoneCopy(plugin: PhoneBackupPlugin): Promise<File> {
	const parts: Uint8Array<ArrayBuffer>[] = [];
	for (let offset = 0; ;) {
		const { data } = await plugin.read({ offset, length: PART });
		const part = Uint8Array.from(atob(data), (sign) => sign.charCodeAt(0));
		if (part.length === 0) break;
		parts.push(part);
		offset += part.length;
	}
	return new File(parts, 'training.json.gz', { type: 'application/gzip' });
}

/** Keep the copy through the native plugin; `encode` makes the backup in its worker. */
export function nativePhoneCopy(
	plugin: PhoneBackupPlugin,
	encode: (exportedAt: string) => Promise<EncodedBackup>
): PhoneCopyStore {
	return {
		/** The choice and the file, straight from the native side. */
		async info() {
			try {
				const { on, bytes, at } = await plugin.info();
				return ok({ on, file: bytes === null || at === null ? null : { bytes, at } });
			} catch (error) {
				return storageError("Reading the copy for Android's backup", error);
			}
		},
		/** The native side keeps it, out of reach of any backup. */
		async choose(on) {
			try {
				await plugin.choose({ on });
				return ok(undefined);
			} catch (error) {
				return storageError("Saving the choice for Android's backup", error);
			}
		},
		/** Asks before every part whether to go on, so a ride or an erase ends it at once. */
		async write(at, stop) {
			try {
				const { bytes } = await encode(new Date(at).toISOString());
				await plugin.begin();
				for (let from = 0; from < bytes.length; from += PART) {
					if (stop()) return err("The copy for Android's backup was stopped.");
					await plugin.append({ data: toBase64(bytes.subarray(from, from + PART)) });
				}
				if (stop()) return err("The copy for Android's backup was stopped.");
				await plugin.commit({ bytes: bytes.length, at });
				return ok(undefined);
			} catch (error) {
				return storageError("Writing the copy for Android's backup", error);
			}
		},
		/** Switches off and takes the file away. */
		async remove() {
			try {
				await plugin.remove();
				return ok(undefined);
			} catch (error) {
				return storageError("Deleting the copy for Android's backup", error);
			}
		}
	};
}
