// SPDX-License-Identifier: Apache-2.0
/**
 * @file Turns the numbers of a running import into words, such as "About 1 min left".
 */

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

/** The words for each phase. */
const labels: Record<ImportPhase, string> = {
	decoding: 'Reading activity files',
	saving: 'Saving activities'
};

/** Activities per second as people read it: whole numbers when fast, per minute when slow. */
export function formatRate(perSecond: number): string {
	if (perSecond >= 10) return `${Math.round(perSecond)} activities/s`;
	if (perSecond >= 1) return `${Math.round(perSecond * 10) / 10} activities/s`;
	const perMinute = Math.max(1, Math.round(perSecond * 60));
	return `${perMinute} ${perMinute === 1 ? 'activity' : 'activities'}/min`;
}

/** A rough remaining time; estimates are rounded so they do not pretend to precision. */
export function formatRemaining(seconds: number): string {
	if (seconds < 10) return 'A few seconds left';
	const fives = Math.ceil(seconds / 5) * 5;
	if (fives < 60) return `About ${fives} s left`;
	const minutes = Math.max(1, Math.round(seconds / 60));
	if (minutes < 60) return `About ${minutes} min left`;
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return `About ${hours} h${rest ? ` ${rest} min` : ''} left`;
}

/**
 * What the import bar shows for one phase at time `now`. The rate is the phase's average so
 * far (steadier than the latest step), and both rate and estimate stay null until there is
 * work to measure: nothing done yet, too little time elapsed, or the phase already finished.
 */
export function progressView(progress: PhaseProgress, now: number, steps: 1 | 2): ProgressView {
	const { phase, done, total } = progress;
	const step = steps === 2 ? `Step ${phase === 'decoding' ? 1 : 2} of 2: ` : '';
	const elapsedMs = now - progress.startedAt;
	const measurable = done > 0 && elapsedMs >= MIN_ELAPSED_MS;
	const perSecond = measurable ? done / (elapsedMs / 1000) : null;
	return {
		label: step + labels[phase],
		count: `${done} of ${total} ${total === 1 ? 'activity' : 'activities'}`,
		rate: perSecond === null ? null : formatRate(perSecond),
		remaining:
			perSecond === null || done >= total ? null : formatRemaining((total - done) / perSecond)
	};
}
