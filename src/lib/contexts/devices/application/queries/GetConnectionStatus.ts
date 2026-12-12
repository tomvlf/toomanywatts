import type { ConnectionBoard } from '../../domain/services/connection-board';
import type { DeviceRegistry } from '../../domain/ports';
import type { ConnectionDto, SavedDevice } from '../dto';

/** Read model for Settings and riding: live connection rows plus remembered devices. */
export const GetConnectionStatus = ({
	board,
	registry
}: {
	board: ConnectionBoard;
	registry: DeviceRegistry;
}) => ({
	list: (): ConnectionDto[] => board.list(),
	subscribe: (listener: (rows: ConnectionDto[]) => void) => board.subscribe(listener),
	saved: (): Promise<SavedDevice[]> => registry.list()
});
