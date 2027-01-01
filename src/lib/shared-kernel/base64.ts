// SPDX-License-Identifier: Apache-2.0
/** @file Turns bytes into the plain text that the Android app can hand over. */

/** Bytes as base64 text; the text is built in small slices, as a call takes few arguments. */
export function toBase64(bytes: Uint8Array): string {
	let text = '';
	for (let at = 0; at < bytes.length; at += 8192)
		text += String.fromCharCode(...bytes.subarray(at, at + 8192));
	return btoa(text);
}
