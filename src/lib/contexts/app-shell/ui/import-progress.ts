// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns the numbers of a running import into words, such as "About 1 min left".
 * The words come from the messages catalog, read inside each function body so a language
 * switch speaks the new words.
 */

import { formatNumber } from '$lib/shared-kernel/format';
import { messages } from './messages';

/**
 * The two measured phases of an import: decoding the archive's activity files in the codec
 * worker, then storing each decoded entry. A single activity file skips straight to saving.
 */
export type ImportPhase = 'decoding' | 'saving';

/** The latest progress of one phase and when (ms, same clock as `now`) that phase began. */
export type PhaseProgress = Readonly<{
	/** Reading the files or saving them. */
	phase: ImportPhase;
	/** How many are finished. */
	done: number;
	/** How many there are. */
	total: number;
	/** When this phase began. */
	startedAt: number;
}>;

/** What the import progress bar shows, already in words. */
export type ProgressView = Readonly<{
	/** Heading for the bar, e.g. "Step 1 of 2: Reading activity files". */
	label: string;
	/** "120 of 800 activities". */
	count: string;
	/** "14 activities/s"; null until enough work is done to measure honestly. */
	rate: string | null;
	/** "About 1 min left"; null while the rate is unknown or the phase is complete. */
	remaining: string | null;
}>;

/** No rate or estimate before this much of a phase has elapsed: early rates swing wildly. */
export const MIN_ELAPSED_MS = 1000;

/** Activities per second as people read it: whole numbers when fast, per minute when slow. */
export function formatRate(perSecond: number): string {
	const m = messages();
	if (perSecond >= 10) return m.import_rate_s(formatNumber(perSecond));
	if (perSecond >= 1) return m.import_rate_s(formatNumber(perSecond, 1));
	const perMinute = Math.max(1, Math.round(perSecond * 60));
	return m.import_rate_min(perMinute);
}

/** A rough remaining time; estimates are rounded so they do not pretend to precision. */
export function formatRemaining(seconds: number): string {
	const m = messages();
	if (seconds < 10) return m.import_seconds_left;
	const fives = Math.ceil(seconds / 5) * 5;
	if (fives < 60) return m.import_about_s_left(fives);
	const minutes = Math.max(1, Math.round(seconds / 60));
	if (minutes < 60) return m.import_about_min_left(minutes);
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return rest ? m.import_about_h_min_left(hours, rest) : m.import_about_h_left(hours);
}

/**
 * What the import bar shows for one phase at time `now`. The rate is the phase's average so
 * far (steadier than the latest step), and both rate and estimate stay null until there is
 * work to measure: nothing done yet, too little time elapsed, or the phase already finished.
 */
export function progressView(progress: PhaseProgress, now: number, steps: 1 | 2): ProgressView {
	const m = messages();
	const { phase, done, total } = progress;
	const phaseWord = phase === 'decoding' ? m.import_phase_reading : m.import_phase_saving;
	const elapsedMs = now - progress.startedAt;
	const measurable = done > 0 && elapsedMs >= MIN_ELAPSED_MS;
	const perSecond = measurable ? done / (elapsedMs / 1000) : null;
	return {
		label: steps === 2 ? m.import_step(phase === 'decoding' ? 1 : 2, phaseWord) : phaseWord,
		count: m.import_count(done, total),
		rate: perSecond === null ? null : formatRate(perSecond),
		remaining:
			perSecond === null || done >= total ? null : formatRemaining((total - done) / perSecond)
	};
}
