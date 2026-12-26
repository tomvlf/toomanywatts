// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers whether the page may fill the whole screen, which the Coach page does.
 */

/**
 * Bleed state: while a plan shows on the Coach page, the page is full bleed — it fills the
 * screen beside the sidebar, or above the tab bar on phones.
 * The Coach route turns it on and off; the layout only follows it.
 */
export const bleed = $state({ on: false });

/** Turn bleed on or off; the Coach route calls this when a plan shows or leaves. */
export function setBleed(on: boolean) {
	bleed.on = on;
}
