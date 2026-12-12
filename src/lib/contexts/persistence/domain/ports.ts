import type { Reader } from '$lib/shared-kernel/types';
export interface DatabasePort<T> extends Reader<T> {
	appendMissing(rows: readonly T[]): Promise<void>;
}
export interface RecordStorePort<T extends { id: string }> extends Reader<T> {
	putAll(rows: readonly T[]): Promise<void>;
	remove(id: string): Promise<void>;
}
