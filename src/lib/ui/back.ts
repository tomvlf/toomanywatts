// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes the Back button of the phone close an open panel first, as people expect.
 */

import type { BeforeNavigate } from '$app/navigation';

/** The part of a navigation this module reads and stops. */
export type LeavingPage = Pick<BeforeNavigate, 'type' | 'cancel'> & { delta?: number };

/**
 * The sheet that Back closes: the open modal dialog that stands last in the page. A dialog that
 * the address opens (Settings) carries `data-in-address`; the router already closes that one.
 */
function openSheet(root: ParentNode) {
	const open = root.querySelectorAll<HTMLDialogElement>('dialog[open]:not([data-in-address])');
	return open.item(open.length - 1);
}

/**
 * Back closes an open sheet instead of leaving the page under it. Call it from beforeNavigate;
 * it returns whether it kept the page. The sheet is asked to close the way Escape asks, so its
 * own cancel handler still decides.
 */
export function closeSheetOnBack(navigation: LeavingPage, root: ParentNode = document): boolean {
	if (navigation.type !== 'popstate' || (navigation.delta ?? -1) > 0) return false;
	const sheet = openSheet(root);
	if (!sheet) return false;
	navigation.cancel();
	if (sheet.dispatchEvent(new Event('cancel', { cancelable: true }))) sheet.close();
	return true;
}
