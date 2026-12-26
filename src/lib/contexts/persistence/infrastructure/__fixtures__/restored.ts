// SPDX-License-Identifier: Apache-2.0
import { aggregateStores, snapshotsStore } from '../../domain/model';
import type { AggregateStore, BackupRow, RestoreSource, Snapshot } from '../../domain/model';

/** Every row a verified backup hands over, gathered per store. */
export async function restored(source: RestoreSource) {
	const data = Object.fromEntries(
		aggregateStores.map((name): [AggregateStore, BackupRow[]] => [name, []])
	) as Record<AggregateStore, BackupRow[]>;
	const snapshots: Snapshot[] = [];
	for (let batch = await source.next(); batch; batch = await source.next())
		if (batch.store === snapshotsStore) snapshots.push(...batch.rows);
		else data[batch.store].push(...batch.rows);
	return { data, snapshots };
}
