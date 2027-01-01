// SPDX-License-Identifier: Apache-2.0
/**
 * @file What pages may know about the link with Intervals.icu.
 */

export type { IntervalsConnection, OAuthClientConfig, UploadRecord } from '../domain/model';
export type { UploadOutcome } from './use-cases/UploadActivity';
export type { HistoryImport, ImportProgress } from './use-cases/ImportHistory';
export type { ImportStatus, ImportMonths } from './queries/history';
export type { PlannedView, PlannedWorkout } from './queries/planned';
export type { ThresholdImport } from './use-cases/ImportThresholds';
export type { ThresholdChange } from '../domain/thresholds';
export type { PlannedCalendar } from '../domain/planned';
export { PLAN_ELSEWHERE } from '../domain/sync';
export type { SyncOutcome, SyncStatus } from '../domain/sync';
export type { PlanSyncOutcome } from './use-cases/SyncPlanToIntervals';
export type { PlanImportOutcome } from './use-cases/ImportPlanFromIntervals';
export type { PlanSyncState } from '../domain/ports';
