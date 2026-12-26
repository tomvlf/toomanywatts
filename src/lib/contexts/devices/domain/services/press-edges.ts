// SPDX-License-Identifier: Apache-2.0
/**
 * @file Makes one press out of the many messages a controller sends while a button is held.
 */

import type { ControllerPress } from '../model';

/**
 * OpenBikeControl's Gear Set button carries a gear, not a press: 0x02 is gear 1, 0x03 gear 2,
 * and so on (openbikecontrol.org/protocol). 0x00 and 0x01 mean no change.
 */
export const GEAR_SET_BUTTON = 0x03;

/**
 * Turn raw button states into presses. A controller resends the whole state, so only the
 * change counts: a button going from released to pressed (value 1), or a new Gear Set gear
 * (value = the 1-based gear the controller asks for).
 * Releases, repeats and analog positions of other buttons are dropped. Starts fresh per link.
 */
export function pressEdges() {
	const last = new Map<number, number>();
	return (changes: readonly Readonly<{ id: number; state: number }>[]): ControllerPress[] => {
		const presses: ControllerPress[] = [];
		for (const { id, state } of changes) {
			const before = last.get(id) ?? 0;
			last.set(id, state);
			if (state === before) continue;
			if (id === GEAR_SET_BUTTON) {
				if (state >= 2) presses.push({ button: id, value: state - 1 });
			} else if (state === 1) presses.push({ button: id, value: 1 });
		}
		return presses;
	};
}
