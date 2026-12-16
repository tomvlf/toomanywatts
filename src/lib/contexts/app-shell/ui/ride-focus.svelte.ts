// SPDX-License-Identifier: Apache-2.0

/**
 * Ride focus (DESIGN.md rule 4): while a session runs, the cockpit fills the screen and the
 * app navigation steps aside. The cockpit turns it on and off; the layout only follows it.
 */
export const rideFocus = $state({ on: false });

export function setRideFocus(on: boolean) {
	rideFocus.on = on;
	if (typeof document === 'undefined') return;
	if (on) document.documentElement.dataset.rideFocus = '';
	else delete document.documentElement.dataset.rideFocus;
}
