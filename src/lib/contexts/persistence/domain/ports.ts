import type { Reader } from '$lib/shared-kernel/types';
export interface DatabasePort<T> extends Reader<T> {
	appendMissing(rows: readonly T[]): Promise<void>;
}
