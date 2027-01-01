// SPDX-License-Identifier: Apache-2.0
/**
 * @file Saves a file in the Android app, where a download link does nothing: the athlete chooses a
 * place on the phone's own screen. The Java side is `FileSaverPlugin.java`.
 */

import { toBase64 } from '$lib/shared-kernel/base64';

/** The native file saver, as the Android shell offers it in `Capacitor.Plugins`. */
export interface FileSaverPlugin {
	/** Let the athlete choose a place; false when they went back. */
	choose(options: { name: string; type: string }): Promise<{ chosen: boolean }>;
	/** Add the next part, in base64. */
	append(options: { data: string }): Promise<void>;
	/** Close the finished file. */
	finish(): Promise<void>;
	/** Delete a file that could not be made whole. */
	cancel(): Promise<void>;
}

/** The plugin of the Android app, or undefined in a browser. */
export const fileSaverPlugin = (global: unknown = globalThis): FileSaverPlugin | undefined =>
	(global as { Capacitor?: { Plugins?: { FileSaver?: FileSaverPlugin } } }).Capacitor?.Plugins
		?.FileSaver;

/** Bytes per call to the native side: small enough to never hold up the screen. */
const PART = 256 * 1024;

/**
 * Save a file and answer its name; going back throws an AbortError, as in the browser.
 */
export async function saveFile(
	content: Blob | Response,
	options: { fileName: string },
	plugin: FileSaverPlugin
): Promise<string> {
	const type =
		(content instanceof Response ? content.headers.get('content-type') : content.type) ||
		'application/octet-stream';
	const { chosen } = await plugin.choose({ name: options.fileName, type });
	if (!chosen) throw new DOMException('Saving was cancelled.', 'AbortError');
	try {
		const bytes = new Uint8Array(await content.arrayBuffer());
		for (let at = 0; at < bytes.length; at += PART)
			await plugin.append({ data: toBase64(bytes.subarray(at, at + PART)) });
		await plugin.finish();
	} catch (error) {
		await plugin.cancel().catch(() => undefined);
		throw error;
	}
	return options.fileName;
}
