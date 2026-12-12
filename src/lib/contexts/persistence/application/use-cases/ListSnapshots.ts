import type { SnapshotStore } from '../../domain/ports';

export const ListSnapshots = (store: SnapshotStore) => () => store.list();
