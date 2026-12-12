export type Snapshot = { id: string; sha256: string };

export interface StorageEstimate {
	usageBytes: number | null;
	quotaBytes: number | null;
}

export interface StorageQuota extends StorageEstimate {
	persistent: boolean;
}
