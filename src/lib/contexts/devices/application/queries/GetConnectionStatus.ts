// SPDX-License-Identifier: Apache-2.0
/**
 * @file Answers "which devices are connected, and which do we know?".
 */

import type { ConnectionBoard } from '../../domain/services/connection-board';
import type { DeviceRegistry } from '../../domain/ports';
import type { ConnectionDto, SavedDevice } from '../dto';

/** Read model for Settings and riding: live connection rows plus remembered devices. */
export const GetConnectionStatus = ({
	board,
	registry
}: {
	/** The live connections. */
	board: ConnectionBoard;
	/** The remembered devices. */
	registry: DeviceRegistry;
}) => ({
	/** Snapshot all tracked protocols, including disconnected rows with their last error. */
	list: (): ConnectionDto[] => board.list(),
	/** Deliver current rows immediately and on every board update; return the view's unsubscribe. */
	subscribe: (listener: (rows: ConnectionDto[]) => void) => board.subscribe(listener),
	/** Read remembered identities separately: a saved device need not be present or connected. */
	saved: (): Promise<SavedDevice[]> => registry.list()
});
