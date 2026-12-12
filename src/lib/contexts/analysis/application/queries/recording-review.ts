import type { ID, Result } from '$lib/shared-kernel/types';
import type { RecordingReviewDto } from '../dto';

export type ReadRecordingForCoaching = (id: ID) => Promise<Result<RecordingReviewDto | null>>;
