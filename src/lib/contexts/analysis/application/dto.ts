import type { ID } from '$lib/shared-kernel/types';

export type RecordingReviewDto = Readonly<{
	id: ID;
	durationMinutes: number | null;
	tss: number | null;
}>;
