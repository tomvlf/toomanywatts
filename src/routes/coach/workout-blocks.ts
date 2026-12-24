// SPDX-License-Identifier: Apache-2.0
import type { application as openApplication } from '$lib/composition';
import { workoutProfile } from '$lib/contexts/workouts/module';
import { tileGeometry } from '$lib/contexts/workouts/ui/viz/tile';

/** A planned workout as the week sheet draws it; null blocks mean no profile could be read. */
export type WorkoutBlocks = Readonly<{
	title: string | null;
	blocks: { minutes: number; from: number; to: number }[] | null;
}>;

/** The lowest a block is drawn, so an easy one still shows. */
const FLOOR = 27;

/**
 * Title and effort blocks of a planned workout by stable ID, read once each. Percent targets
 * draw at their percent; watts and pace at the tile's height, full strength from zone 3; a
 * block without any target at the floor. A failed read is not kept, so the next look retries.
 */
export function workoutBlockReader(application: typeof openApplication) {
	const reads = new Map<string, Promise<WorkoutBlocks>>();
	return (id: string): Promise<WorkoutBlocks> => {
		const known = reads.get(id);
		if (known) return known;
		const read = readBlocks(application, id).catch(() => ({ title: null, blocks: null }));
		reads.set(id, read);
		void read.then(({ title, blocks }) => {
			if (title === null || blocks === null) reads.delete(id);
		});
		return read;
	};
}

async function readBlocks(application: typeof openApplication, id: string): Promise<WorkoutBlocks> {
	const [app, profile] = await Promise.all([application(), workoutProfile(id)]);
	const found = await app.get(id);
	const title = found.ok ? found.value.name : null;
	if (!profile.ok) return { title, blocks: null };
	const tiles = tileGeometry(profile.value, 300, 100);
	const blocks = profile.value.segments.map((segment, index) => {
		const minutes = (segment.end - segment.start) / 60;
		if (segment.from.percent !== null || segment.to.percent !== null) {
			const from = Math.max(FLOOR, segment.from.percent ?? segment.to.percent ?? FLOOR);
			return { minutes, from, to: Math.max(FLOOR, segment.to.percent ?? from) };
		}
		if (segment.fromValue === null && segment.toValue === null)
			return { minutes, from: FLOOR, to: FLOOR };
		const floor = segment.zone !== null && segment.zone >= 3 ? 80 : FLOOR;
		const { points } = tiles[index];
		return {
			minutes,
			from: Math.max(floor, 100 - points[1][1]),
			to: Math.max(floor, 100 - points[2][1])
		};
	});
	return { title, blocks };
}
