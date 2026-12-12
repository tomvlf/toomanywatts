import type { SnapshotStore } from '../../domain/ports';

/** Remove the selected recovery copy, passing stale-ID errors back to Settings. */
export const DeleteSnapshot = (store: SnapshotStore) => (id: string) => store.delete(id);
