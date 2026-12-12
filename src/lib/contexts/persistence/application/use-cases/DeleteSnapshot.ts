import type { SnapshotStore } from '../../domain/ports';

export const DeleteSnapshot = (store: SnapshotStore) => (id: string) => store.delete(id);
