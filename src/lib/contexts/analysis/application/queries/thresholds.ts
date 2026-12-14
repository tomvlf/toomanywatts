// SPDX-License-Identifier: Apache-2.0
import { err, ok, type Result } from '$lib/shared-kernel/types';
import { sportId, type SportId } from '$lib/shared-kernel/sports';
import type { RecordingRepository, ThresholdHistoryRepository } from '../../domain/ports';
import { suggestFtpHistory, type FtpSuggestion } from '../../domain/ftp-estimate';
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

/**
 * Proposed FTP entries for the time before the first typed FTP of a sport, from the
 * 20-minute bests the background analysis stored. Reads recording summaries only, never
 * samples; simulations and undated recordings never count. Nothing is saved here.
 */
export const readFtpSuggestions =
	(recordings: RecordingRepository, repo: ThresholdHistoryRepository) =>
	async (sport: SportId): Promise<Result<FtpSuggestion[]>> => {
		const key = sportId(sport);
		try {
			const [rows, entries] = await Promise.all([recordings.list(), repo.list()]);
			const efforts = rows.flatMap((row) =>
				!row.simulated && sportId(row.sport ?? 'ride') === key && typeof row.recordedAt === 'number'
					? [
							{
								recordingId: row.id,
								at: row.recordedAt,
								watts:
									row.performance?.powerCurve?.find(({ seconds }) => seconds === 1200)?.value ??
									null
							}
						]
					: []
			);
			return ok(
				suggestFtpHistory(
					efforts,
					entries.filter((entry) => sportId(entry.sport) === key)
				)
			);
		} catch (error) {
			return err(`Cannot read your activities: ${String(error)}`);
		}
	};
