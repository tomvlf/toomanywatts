// SPDX-License-Identifier: Apache-2.0
/** @file Pool lengths and best distance efforts, with rest excluded. */
/** One measured pool length; missing readings stay null. */
export type SwimLength = Readonly<{
	startedAt: number | null;
	endedAt: number | null;
	seconds: number | null;
	metres: number | null;
	strokes: number | null;
	rest: boolean;
}>;

/** The pool and distance details kept with a swim. */
export type SwimDetails = Readonly<{
	poolLength: number | null;
	lengths: readonly SwimLength[];
	distanceM: number | null;
	durationSeconds: number | null;
}>;

/** A best time over one fixed distance. */
export type SwimEffort = Readonly<{ metres: number; seconds: number }>;

/** The fastest time for a distance inside one continuous block of lengths. */
function blockEffort(lengths: readonly SwimLength[], metres: number): number | null {
	const distances = [0];
	const times = [0];
	for (const length of lengths) {
		const seconds =
			length.seconds ??
			(length.startedAt !== null && length.endedAt !== null
				? (length.endedAt - length.startedAt) / 1000
				: null);
		if (
			length.metres === null ||
			length.metres <= 0 ||
			seconds === null ||
			seconds <= 0 ||
			!Number.isFinite(length.metres) ||
			!Number.isFinite(seconds)
		)
			return null;
		distances.push(distances.at(-1)! + length.metres);
		times.push(times.at(-1)! + seconds);
	}
	const total = distances.at(-1)!;
	if (total < metres) return null;
	/** Interpolates the elapsed time at a distance within the block. */
	const atDistance = (target: number): number => {
		let low = 0;
		let high = lengths.length;
		while (low < high) {
			const middle = Math.ceil((low + high) / 2);
			if (distances[middle] <= target) low = middle;
			else high = middle - 1;
		}
		const index = Math.min(low, lengths.length - 1);
		const length = lengths[index];
		const seconds = length.seconds ?? (length.endedAt! - length.startedAt!) / 1000;
		return times[index] + ((target - distances[index]) * seconds) / length.metres!;
	};
	let best = Infinity;
	for (let boundary = 0; boundary <= lengths.length; boundary++) {
		if (distances[boundary] >= metres)
			best = Math.min(best, times[boundary] - atDistance(distances[boundary] - metres));
		if (distances[boundary] + metres <= total)
			best = Math.min(best, atDistance(distances[boundary] + metres) - times[boundary]);
	}
	return Number.isFinite(best) ? Math.round(best * 1000) / 1000 : null;
}

/** Finds best efforts over active blocks; no effort crosses rest. */
export function swimDistanceEfforts(
	details: Pick<SwimDetails, 'lengths'>,
	distances: readonly number[] = [100, 200, 400, 800, 1500]
): SwimEffort[] {
	const blocks: SwimLength[][] = [[]];
	for (const length of details.lengths) {
		if (length.rest) {
			if (blocks.at(-1)!.length) blocks.push([]);
		} else blocks.at(-1)!.push(length);
	}
	return distances.flatMap((metres) => {
		let best: number | null = null;
		for (const block of blocks) {
			if (!block.length) continue;
			const seconds = blockEffort(block, metres);
			if (seconds !== null && (best === null || seconds < best)) best = seconds;
		}
		return best === null ? [] : [{ metres, seconds: best }];
	});
}

/** Keeps optional pool details without inventing missing values. */
export function swimDetails(input: {
	poolLength?: number | null;
	lengths?: readonly SwimLength[];
	distanceM?: number | null;
	durationSeconds?: number | null;
}): SwimDetails | undefined {
	if (
		input.poolLength == null &&
		!input.lengths?.length &&
		input.distanceM == null &&
		input.durationSeconds == null
	)
		return undefined;
	return {
		poolLength: input.poolLength ?? null,
		lengths: input.lengths ?? [],
		distanceM: input.distanceM ?? null,
		durationSeconds: input.durationSeconds ?? null
	};
}
