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

/** How long one length or rest took, in seconds; null when the watch did not say. */
export const lengthSeconds = ({ seconds, startedAt, endedAt }: SwimLength): number | null =>
	seconds ?? (startedAt !== null && endedAt !== null ? (endedAt - startedAt) / 1000 : null);

/** The distance and time really swum: the lengths without the rests. */
export function swumTotals(
	lengths: readonly SwimLength[]
): Readonly<{ metres: number; seconds: number }> | null {
	let metres = 0;
	let total = 0;
	for (const length of lengths) {
		if (length.rest) continue;
		const seconds = lengthSeconds(length);
		if (seconds === null || seconds <= 0 || length.metres === null) return null;
		metres += length.metres;
		total += seconds;
	}
	return total > 0 && metres > 0 ? { metres, seconds: total } : null;
}

/** One length on the clock of the swim: the whole seconds since the start that it covers. */
export type PlacedLength = Readonly<{ length: SwimLength; from: number; to: number }>;

/**
 * Puts the lengths and rests on whole seconds since the start. Watches round their times, so a
 * length may begin a moment before the one before it ended: it then starts where that one
 * stopped. A length whose time is unknown is left out.
 */
export function placeLengths(lengths: readonly SwimLength[], startedAt: number): PlacedLength[] {
	let cursor = 0;
	return lengths.flatMap((length) => {
		const from =
			length.startedAt === null
				? cursor
				: Math.max(cursor, Math.round((length.startedAt - startedAt) / 1000));
		const seconds = lengthSeconds(length);
		if (seconds === null || seconds <= 0) return [];
		cursor = Math.max(from, Math.round(from + seconds));
		return [{ length, from, to: cursor }];
	});
}

/** A stretch swum without a rest, and the rest after it. */
export type SwimRepeat = Readonly<{
	/** From where to where it ran, in seconds since the start. */
	from: number;
	to: number;
	/** The time in the water, in seconds. */
	seconds: number;
	/** Null when the watch did not know the distance of one of its lengths. */
	metres: number | null;
	/** The rest before the next stretch, in seconds; null after the last one. */
	rest: number | null;
}>;

/** The stretches between the rests, as the swimmer swam them. */
export function swimRepeats(lengths: readonly SwimLength[], startedAt: number): SwimRepeat[] {
	const repeats: SwimRepeat[] = [];
	let rest: number | null = null;
	for (const { length, from, to } of placeLengths(lengths, startedAt)) {
		const seconds = lengthSeconds(length)!;
		if (length.rest) {
			rest = (rest ?? 0) + seconds;
			continue;
		}
		const last = repeats.at(-1);
		if (last && rest === null) {
			const metres =
				last.metres === null || length.metres === null ? null : last.metres + length.metres;
			repeats[repeats.length - 1] = { ...last, to, seconds: last.seconds + seconds, metres };
			continue;
		}
		if (last) repeats[repeats.length - 1] = { ...last, rest };
		repeats.push({ from, to, seconds, metres: length.metres, rest: null });
		rest = null;
	}
	return repeats;
}

/** A best time over one fixed distance. */
export type SwimEffort = Readonly<{ metres: number; seconds: number }>;

/** The fastest time for a distance inside one continuous block of lengths. */
function blockEffort(lengths: readonly SwimLength[], metres: number): number | null {
	const distances = [0];
	const times = [0];
	for (const length of lengths) {
		const seconds = lengthSeconds(length);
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
		return times[index] + ((target - distances[index]) * lengthSeconds(length)!) / length.metres!;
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
