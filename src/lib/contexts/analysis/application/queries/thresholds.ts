// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { ThresholdHistoryRepository } from '../../domain/ports';
import {
	resolveThresholds,
	type ResolvedThresholds,
	type ThresholdEntry
} from '../../domain/thresholds';

/** One sport's threshold history, newest first. */
export const readThresholdHistory =
	(repo: ThresholdHistoryRepository) =>
	async (sport: SportId): Promise<Result<ThresholdEntry[]>> => {
		try {
			const key = sportId(sport);
			return ok(
				(await repo.list())
					.filter((entry) => sportId(entry.sport) === key)
					.sort((a, b) => b.effectiveFrom - a.effectiveFrom)
			);
		} catch (error) {
			return err(`Cannot read your threshold history: ${String(error)}`);
		}
	};

/** The thresholds in effect for one sport at one moment, per value, with their entries. */
export const readThresholdsInEffect =
	(repo: ThresholdHistoryRepository) =>
	async (sport: SportId, at: number): Promise<Result<ResolvedThresholds>> => {
		try {
			return ok(resolveThresholds(await repo.list(), sport, at));
		} catch (error) {
			return err(`Cannot read your threshold history: ${String(error)}`);
		}
	};
