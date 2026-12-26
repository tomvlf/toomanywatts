// SPDX-License-Identifier: Apache-2.0
/**
 * @file Remembers whether a ride is on screen, so the menu can step aside.
 */

/**
 * Ride focus (DESIGN.md rule 4): while a session runs, the cockpit fills the screen and the
 * app navigation steps aside. The cockpit turns it on and off; the layout only follows it.
 */
export const rideFocus = $state({ on: false });

/** Turn ride focus on or off; the cockpit calls this when a session starts and ends. */
export function setRideFocus(on: boolean) {
	rideFocus.on = on;
	if (typeof document === 'undefined') return;
	if (on) document.documentElement.dataset.rideFocus = '';
	else delete document.documentElement.dataset.rideFocus;
}
