import type { DatabasePort } from './ports';
import { memoryReader } from '$lib/shared-kernel/types';
export function memoryStore<T extends { id: string }>(): DatabasePort<T> {
	const items: T[] = [];
	return {
		...memoryReader(items),
		async appendMissing(rows) {
			for (const row of rows) if (!items.some((item) => item.id === row.id)) items.push(row);
		}
	};
}
