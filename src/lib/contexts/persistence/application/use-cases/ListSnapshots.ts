// SPDX-License-Identifier: Apache-2.0
import type { SnapshotStore } from '../../domain/ports';

/** Refresh the recovery picker without exposing compressed training data to the UI. */
export const ListSnapshots = (store: SnapshotStore) => () => store.list();
